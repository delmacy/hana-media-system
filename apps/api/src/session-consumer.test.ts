import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { SESSION_POLICY } from "@hana/database";
import { resolveConsumerSession } from "./session-consumer.js";

type QueryCall = { readonly sql: string; readonly values?: readonly unknown[] };

function poolStub(
  kind: string | null,
  activeSession: { id: string; accountId: string; deviceId: string | null; kind: "consumer" | "admin" } | null,
  calls: QueryCall[],
): Pool {
  return {
    async query(sql: string, values?: readonly unknown[]) {
      calls.push({ sql, values });
      if (sql.startsWith("SELECT session_kind")) {
        return { rows: kind === null ? [] : [{ kind }] };
      }
      if (sql.startsWith("UPDATE identity.sessions")) {
        return { rows: activeSession ? [activeSession] : [] };
      }
      throw new Error("Unexpected SQL in session resolver test");
    },
  } as unknown as Pool;
}

test("rejects missing and malformed opaque credentials without querying storage", async () => {
  const calls: QueryCall[] = [];
  const pool = poolStub("consumer", null, calls);
  for (const token of ["", "short", `${"A".repeat(42)}!`, "_".repeat(43)]) {
    assert.equal(await resolveConsumerSession(pool, token), null);
  }
  assert.equal(calls.length, 0);
});

test("resolves only an active consumer session to its server-derived principal", async () => {
  const calls: QueryCall[] = [];
  const token = randomBytes(32).toString("base64url");
  const now = new Date("2026-12-18T12:00:00.000Z");
  const expected = { id: "session-id", accountId: "account-id", deviceId: "device-id", kind: "consumer" as const };
  const principal = await resolveConsumerSession(poolStub("consumer", expected, calls), token, now);

  assert.deepEqual(principal, { sessionId: expected.id, accountId: expected.accountId, deviceId: expected.deviceId });
  assert.equal(calls.length, 2);
  const digest = createHash("sha256").update(token).digest();
  assert.deepEqual(calls[0]?.values, [digest]);
  assert.match(calls[0]?.sql ?? "", /token_digest = \$1/);
  assert.doesNotMatch(calls[0]?.sql ?? "", /token\s*=|session_token/i);
  assert.deepEqual(calls[1]?.values, [digest, now, SESSION_POLICY.consumerMaxMs, SESSION_POLICY.consumerIdleMs, SESSION_POLICY.adminMaxMs]);
  assert.match(calls[1]?.sql ?? "", /COALESCE\(s\.last_seen_at, s\.created_at\) \+ \$4::bigint/);
});

test("denies unknown and inactive consumer sessions under the existing expiry and idle predicates", async () => {
  const unknownCalls: QueryCall[] = [];
  assert.equal(await resolveConsumerSession(poolStub(null, null, unknownCalls), randomBytes(32).toString("base64url")), null);
  assert.equal(unknownCalls.length, 1);

  const inactiveCalls: QueryCall[] = [];
  assert.equal(await resolveConsumerSession(poolStub("consumer", null, inactiveCalls), randomBytes(32).toString("base64url")), null);
  assert.equal(inactiveCalls.length, 2);
  const activeLookup = inactiveCalls[1]?.sql ?? "";
  assert.match(activeLookup, /a\.status = 'active'/);
  assert.match(activeLookup, /s\.revoked_at IS NULL/);
  assert.match(activeLookup, /s\.expires_at > \$2/);
  assert.match(activeLookup, /s\.created_at \+ \$3::bigint/);
  assert.match(activeLookup, /COALESCE\(s\.last_seen_at, s\.created_at\) \+ \$4::bigint/);
});

test("never touches administrative last_seen_at, including for an active admin token", async () => {
  const calls: QueryCall[] = [];
  const token = randomBytes(32).toString("base64url");
  const pool = poolStub("admin", { id: "admin-session", accountId: "admin-account", deviceId: null, kind: "admin" }, calls);
  assert.equal(await resolveConsumerSession(pool, token), null);
  assert.equal(calls.length, 1);
  assert.ok(calls.every((call) => !/UPDATE identity\.sessions/.test(call.sql)));
});
