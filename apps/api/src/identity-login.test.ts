import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { ChannelMock } from "@hana/integrations";
import { getActiveAuthSession, migratePostgres } from "@hana/database";
import { IdentityLoginService, type LoginChallengePolicy, type LoginChannelIdentity, type LoginRateLimit } from "./identity-login.js";

const policy: LoginChallengePolicy = {
  serverKey: Buffer.alloc(32, 0x5a),
  challengeTtlMs: 5 * 60_000,
  sessionTtlMs: 30 * 60_000,
  maxAttempts: 2,
  codeDigits: 6,
};

const allowedRateLimit: LoginRateLimit = { allow: async () => true };
const knownIdentity = (subject = "synthetic-telegram-identity"): LoginChannelIdentity => ({
  provider: "telegram",
  namespace: "bot:ci-synthetic",
  subject,
  recipient: "synthetic-recipient",
  requestContext: "synthetic-context",
});

function mockCode(channel: ChannelMock): string {
  const message = channel.messages.at(-1)?.message;
  const match = message?.match(/([0-9]{6})$/);
  assert.ok(match, "mock delivery should contain a six digit synthetic proof");
  return match[1];
}

test("mock login rejects production mock configuration and requires explicit policy", () => {
  const channel = new ChannelMock();
  const emptyPool = {} as Pool;
  assert.throws(() => new IdentityLoginService(emptyPool, channel, "mock", "production", allowedRateLimit, policy), /forbidden in production/);
  assert.throws(() => new IdentityLoginService(emptyPool, channel, "telegram", "test", allowedRateLimit, policy), /Only the mock channel adapter/);
  assert.throws(() => new IdentityLoginService(emptyPool, channel, "mock", "test", allowedRateLimit, { ...policy, challengeTtlMs: 0 }), /lifetime must be configured/);
});

test("login challenges use neutral responses, opaque references, and atomic digest-only sessions", { skip: !process.env.DATABASE_URL }, async (t) => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID();
  const channel = new ChannelMock();
  const identity = knownIdentity();
  const service = new IdentityLoginService(pool, channel, "mock", "test", allowedRateLimit, policy);
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    await pool.query(
      "INSERT INTO identity.external_identities(account_id, provider, provider_namespace, subject, verified_at, status) VALUES ($1, $2, $3, $4, now(), 'active')",
      [accountId, identity.provider, identity.namespace, identity.subject],
    );

    const requested = await service.requestChallenge(identity);
    assert.deepEqual(Object.keys(requested).sort(), ["accepted", "challengeId"]);
    assert.equal(requested.accepted, true);
    assert.equal(channel.messages.length, 1);
    assert.equal(channel.messages[0]?.recipient, identity.recipient);
    const storedTarget = await pool.query("SELECT target_ref FROM identity.auth_challenges WHERE id = $1", [requested.challengeId]);
    assert.notEqual(storedTarget.rows[0]?.target_ref, identity.subject, "persistent target reference must not expose the provider subject");
    const code = mockCode(channel);

    const unknown = await service.requestChallenge(knownIdentity("synthetic-unlinked-identity"));
    assert.deepEqual(Object.keys(unknown).sort(), ["accepted", "challengeId"]);
    assert.equal(unknown.accepted, true);
    assert.equal(channel.messages.length, 2, "known and unknown identities receive the same channel behavior");
    assert.equal(await service.verifyChallenge({ ...knownIdentity("synthetic-unlinked-identity"), challengeId: unknown.challengeId, code: mockCode(channel) }), null, "a valid challenge cannot create a session without an active linked identity");

    assert.equal(await service.verifyChallenge({ ...knownIdentity("different-target"), challengeId: requested.challengeId, code }), null, "challenge is bound to an opaque provider identity reference");
    const purposeRequest = await service.requestChallenge(identity);
    const purposeCode = mockCode(channel);
    await pool.query("UPDATE identity.auth_challenges SET purpose = 'identity-link' WHERE id = $1", [purposeRequest.challengeId]);
    assert.equal(await service.verifyChallenge({ ...identity, challengeId: purposeRequest.challengeId, code: purposeCode }), null, "challenge cannot be exchanged for a different purpose");

    const session = await service.verifyChallenge({ ...identity, challengeId: requested.challengeId, code });
    assert.ok(session);
    assert.equal(session.accountId, accountId);
    assert.deepEqual(await getActiveAuthSession(pool, createHash("sha256").update(session.token).digest()), { id: session.sessionId, accountId, deviceId: null, kind: "consumer" });
    assert.equal(await service.verifyChallenge({ ...identity, challengeId: requested.challengeId, code }), null, "challenge replay cannot issue a second session");

    const concurrentRequest = await service.requestChallenge(identity);
    const concurrentCode = mockCode(channel);
    const concurrent = await Promise.all([
      service.verifyChallenge({ ...identity, challengeId: concurrentRequest.challengeId, code: concurrentCode }),
      service.verifyChallenge({ ...identity, challengeId: concurrentRequest.challengeId, code: concurrentCode }),
    ]);
    assert.equal(concurrent.filter(Boolean).length, 1, "only one concurrent request can consume and create a session");

    const attemptRequest = await service.requestChallenge(identity);
    const attemptCode = mockCode(channel);
    const wrongCode = attemptCode === "000000" ? "000001" : "000000";
    assert.equal(await service.verifyChallenge({ ...identity, challengeId: attemptRequest.challengeId, code: wrongCode }), null);
    const attempts = await pool.query("SELECT attempts FROM identity.auth_challenges WHERE id = $1", [attemptRequest.challengeId]);
    assert.equal(attempts.rows[0]?.attempts, 1, "incorrect proof increments persisted attempts");
    const afterOneError = await service.verifyChallenge({ ...identity, challengeId: attemptRequest.challengeId, code: attemptCode });
    assert.ok(afterOneError, "the configured remaining attempt may still consume the challenge");

    const limitedChannel = new ChannelMock();
    const limitedService = new IdentityLoginService(pool, limitedChannel, "mock", "test", { allow: async () => false }, policy);
    const limited = await limitedService.requestChallenge(identity);
    assert.equal(limited.accepted, true);
    assert.equal(limitedChannel.messages.length, 0, "rate-limit denial does not send a challenge");
    assert.equal(await limitedService.verifyChallenge({ ...identity, challengeId: limited.challengeId, code: "000000" }), null);

    const unavailableChannel = new ChannelMock("unavailable");
    const unavailableService = new IdentityLoginService(pool, unavailableChannel, "mock", "test", allowedRateLimit, policy);
    const unavailable = await unavailableService.requestChallenge(identity);
    const canceled = await pool.query("SELECT consumed_at FROM identity.auth_challenges WHERE id = $1", [unavailable.challengeId]);
    assert.ok(canceled.rows[0]?.consumed_at, "undelivered challenge is invalidated");

    const rollbackService = new IdentityLoginService(pool, channel, "mock", "test", allowedRateLimit, { ...policy, sessionTtlMs: Number.MAX_SAFE_INTEGER });
    const rollbackRequest = await rollbackService.requestChallenge(identity);
    const rollbackCode = mockCode(channel);
    const sessionCountBefore = await pool.query("SELECT count(*)::int AS count FROM identity.sessions WHERE account_id = $1", [accountId]);
    await assert.rejects(rollbackService.verifyChallenge({ ...identity, challengeId: rollbackRequest.challengeId, code: rollbackCode }), /Session expiry is invalid/);
    const rollbackState = await pool.query("SELECT consumed_at FROM identity.auth_challenges WHERE id = $1", [rollbackRequest.challengeId]);
    const sessionCountAfter = await pool.query("SELECT count(*)::int AS count FROM identity.sessions WHERE account_id = $1", [accountId]);
    assert.equal(rollbackState.rows[0]?.consumed_at, null, "failed session creation rolls back challenge consumption");
    assert.equal(sessionCountAfter.rows[0]?.count, sessionCountBefore.rows[0]?.count, "failed session creation persists no partial session");

    const rawCredentialColumns = await pool.query<{ table_name: string; column_name: string }>(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'identity' AND column_name IN ('code', 'otp', 'token', 'session_token')",
    );
    assert.equal(rawCredentialColumns.rowCount, 0);
    t.diagnostic("known/unlinked identity handling, opaque target binding, HMAC proof, mock failure, rate gate, concurrent consume/session creation and replay denial exercised against PostgreSQL");
  } finally {
    await pool.query("DELETE FROM identity.sessions WHERE account_id = $1", [accountId]);
    await pool.query("DELETE FROM identity.auth_challenges WHERE account_id = $1", [accountId]);
    await pool.query("DELETE FROM identity.external_identities WHERE account_id = $1", [accountId]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    await pool.end();
  }
});

test("explicit enrollment only creates a new verified consumer once", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const namespace = "ci:" + randomUUID();
  const channel = new ChannelMock();
  const signup = new IdentityLoginService(pool, channel, "mock", "test", allowedRateLimit,
    { ...policy, previewRegistration: true });
  const identity = { provider: "whatsapp", namespace, subject: "+15550100012",
    recipient: "+15550100012", requestContext: "synthetic-context", register: true as const };
  const {register: _, ...login} = identity;
  const issued: string[] = [];
  const at = new Date();
  async function request() {
    const {challengeId} = await signup.requestChallenge(identity, at);
    issued.push(challengeId);
    return { ...identity, challengeId, code: mockCode(channel) };
  }
  const bindings = () => pool.query("SELECT account_id FROM identity.external_identities WHERE provider_namespace=$1", [namespace]);
  try {
    const disabled = new IdentityLoginService(pool, channel, "mock", "test", allowedRateLimit, policy);
    await assert.rejects(disabled.requestChallenge(identity), /unavailable/);
    await assert.rejects(signup.requestChallenge({...identity, recipient:"+15550100013"}), /unavailable/);
    await assert.rejects(signup.requestChallenge({...identity, provider:"telegram"}), /unavailable/);
    const expired = await request();
    assert.equal(await signup.verifyChallenge(expired, new Date(+at + policy.challengeTtlMs)), null);
    const one = await request();
    const two = await request();
    assert.equal(await signup.verifyChallenge({...login, challengeId:one.challengeId, code:one.code},at),null);
    assert.equal(await signup.verifyChallenge({...one,code:one.code==="000000"?"111111":"000000"},at),null);
    assert.equal((await bindings()).rowCount,0);
    const results = await Promise.all([one,two].map(data => signup.verifyChallenge(data,at)));
    const registered = results.find(Boolean);
    assert.ok(registered);
    assert.equal(results.filter(Boolean).length,1);
    assert.equal((await bindings()).rowCount,1);
    assert.equal(await signup.verifyChallenge(one,at),null);
    assert.equal(await signup.verifyChallenge(two,at),null);
    assert.equal(await signup.verifyChallenge(await request(),at),null);
    const access = await signup.requestChallenge(login,at);
    issued.push(access.challengeId);
    const signedIn = await signup.verifyChallenge({...login,...access,code:mockCode(channel)},at);
    assert.equal(signedIn?.accountId,registered.accountId);
    await pool.query("UPDATE identity.accounts SET status='suspended' WHERE id=$1",[registered.accountId]);
    assert.equal(await signup.verifyChallenge(await request(),at),null);
    await pool.query("UPDATE identity.external_identities SET status='unlinked' WHERE account_id=$1",[registered.accountId]);
    assert.equal(await signup.verifyChallenge(await request(),at),null);
    assert.equal((await bindings()).rowCount,1);
  } finally {
    const accounts=(await bindings()).rows.map(row=>row.account_id);
    await pool.query("DELETE FROM identity.auth_challenges WHERE id=ANY($1::uuid[])",[issued]);
    await pool.query("DELETE FROM identity.sessions WHERE account_id=ANY($1::uuid[])",[accounts]);
    await pool.query("DELETE FROM identity.external_identities WHERE provider_namespace=$1",[namespace]);
    await pool.query("DELETE FROM identity.accounts WHERE id=ANY($1::uuid[])",[accounts]);
    await pool.end();
  }
});

test("email recovery requires prior proof, refuses takeover and revokes previous sessions once", {skip:!process.env.DATABASE_URL},async()=>{
  await migratePostgres(process.env.DATABASE_URL!);
  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  const channel=new ChannelMock();
  const namespace="ci:"+randomUUID();
  const service=new IdentityLoginService(pool,channel,"mock","test",allowedRateLimit,{...policy,previewRegistration:true});
  const subjects=[randomUUID(),randomUUID()].map(accountId=>({accountId,sessionId:randomUUID()}));
  const [owner,other]=subjects;
  const at=new Date();
  const ids:string[]=[];
  async function issue(emailProof:NonNullable<LoginChannelIdentity["emailProof"]>,email="alice@example.invalid"){
    const target={provider:"email",namespace,subject:email,recipient:email,emailProof,requestContext:"browser"};
    const {challengeId}=await service.requestChallenge(target,at);
    ids.push(challengeId);
    return {...target,code:mockCode(channel),challengeId};
  }
  try{
    for(const actor of subjects){
      await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[actor.accountId]);
      await pool.query(`INSERT INTO identity.sessions(id,account_id,token_digest,created_at,expires_at)
        VALUES($1,$2,$3,$4,$5)`,[actor.sessionId,actor.accountId,createHash("sha256").update(actor.sessionId).digest(),at,new Date(+at+600000)]);
    }
    assert.equal(await service.verifyChallenge(await issue("recover"),at),null);
    const proof=await issue(owner);
    assert.equal(await service.verifyChallenge({...proof,emailProof:"recover"},at),null);
    assert.equal(await service.verifyChallenge({...proof,emailProof:other},at),null);
    const session=await service.verifyChallenge(proof,at);
    assert.equal(session?.accountId,owner.accountId);
    assert.equal(await service.verifyChallenge(await issue(other),at),null);
    assert.equal(await service.verifyChallenge(await issue({...owner,sessionId:session!.sessionId},"new@example.invalid"),at),null);
    const recovery=await issue("recover");
    const accepted=(await Promise.all([1,2].map(()=>service.verifyChallenge(recovery,at)))).filter(Boolean);
    assert.equal(accepted.length,1);
    assert.equal(accepted[0]?.accountId,owner.accountId);
    const sessions=await pool.query("SELECT id FROM identity.sessions WHERE account_id=$1 AND revoked_at IS NULL",[owner.accountId]);
    assert.deepEqual(sessions.rows,[{id:accepted[0]?.sessionId}]);
    const pending=await issue("recover");
    await pool.query("UPDATE identity.accounts SET status='suspended' WHERE id=$1",[owner.accountId]);
    assert.equal(await service.verifyChallenge(pending,at),null);
    assert.equal((await pool.query("SELECT FROM operations.audit WHERE actor=$1",[owner.accountId])).rowCount,2);
  }finally{
    const accounts=subjects.map(a=>a.accountId);
    await pool.query("DELETE FROM operations.audit WHERE actor=ANY($1::uuid[])",[accounts]);
    await pool.query("DELETE FROM identity.auth_challenges WHERE id=ANY($1::uuid[])",[ids]);
    await pool.query("DELETE FROM identity.sessions WHERE account_id=ANY($1::uuid[])",[accounts]);
    await pool.query("DELETE FROM identity.external_identities WHERE provider_namespace=$1",[namespace]);
    await pool.query("DELETE FROM identity.accounts WHERE id=ANY($1::uuid[])",[accounts]);
    await pool.end();
  }
});
