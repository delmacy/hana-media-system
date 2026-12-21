import { SESSION_POLICY } from "@hana/database";
import type { Pool } from "pg";
import type { ConsumerSessionPrincipal } from "./session-consumer";

export const consumerGrants = ["account:read:self", "account:write:self", "sessions:list:self", "sessions:revoke:self", "pass:read:self", "library:read:self", "library:write:self"] as const;
export const actions = {
  service:"account:read:self",serviceChange:"account:write:self",
  library:"library:read:self", workstate:"library:read:self", preferences:"library:read:self", resume:"library:read:self",
  favorite:"library:write:self", settings:"library:write:self", forget:"library:write:self", checkpoint:"library:write:self",
  session: "account:read:self", sessions: "sessions:list:self",
  logout: "sessions:revoke:self", revoke: "sessions:revoke:self",
  others: "sessions:revoke:self", all: "sessions:revoke:self",
} as const;
export type Action = keyof typeof actions;
export function permits(action: string, grants: readonly string[]): action is Action {
  return Object.hasOwn(actions,action) && grants.includes(actions[action as Action]);
}

// Keep the same absolute/idle boundaries used by getActiveAuthSession.
// No browser-supplied account or device identifier takes part in authorization.
export async function listSessions(pool:Pool, actor:ConsumerSessionPrincipal, at:Date) {
  const result=await pool.query<{id:string;seen:Date;expires:Date;label:string|null}>(
    `SELECT id,(SELECT d.label FROM identity.devices d WHERE d.account_id=$1 AND d.device_id=identity.sessions.device_id) AS label,
            COALESCE(last_seen_at,created_at) AS seen,
            LEAST(expires_at, created_at + $3::bigint * interval '1 millisecond',
                  COALESCE(last_seen_at,created_at) + $4::bigint * interval '1 millisecond') AS expires
       FROM identity.sessions
      WHERE account_id=$1 AND session_kind='consumer' AND revoked_at IS NULL
        AND date_trunc('milliseconds',created_at)<=$2 AND expires_at>$2
        AND created_at + $3::bigint * interval '1 millisecond' > $2
        AND COALESCE(last_seen_at,created_at) + $4::bigint * interval '1 millisecond' > $2
      ORDER BY (id=$5) DESC, seen DESC, id`,
    [actor.accountId,at,SESSION_POLICY.consumerMaxMs,SESSION_POLICY.consumerIdleMs,actor.sessionId]);
  return result.rows.map(row=>({id:row.id,...(row.label?{label:row.label}:{}),current:row.id===actor.sessionId,
    lastSeenAt:row.seen.toISOString(),expiresAt:row.expires.toISOString()}));
}

export async function revokeSessions(pool:Pool, actor:ConsumerSessionPrincipal,
  action:"logout"|"revoke"|"others"|"all", target:string|undefined, at:Date) {
  if(action==="revoke" && !target)return 0;
  const selected=action==="logout" ? actor.sessionId : action==="revoke" ? target : null;
  const result=await pool.query(
    `UPDATE identity.sessions SET revoked_at=$2
       WHERE account_id=$1 AND session_kind='consumer' AND revoked_at IS NULL
         AND ($3::uuid IS NULL OR id=$3)
         AND ($4::boolean=false OR id<>$5)
         AND EXISTS (SELECT 1 FROM identity.sessions current_session
           WHERE current_session.id=$5 AND current_session.account_id=$1
             AND current_session.session_kind='consumer' AND current_session.revoked_at IS NULL
             AND current_session.expires_at>$2)`,
    [actor.accountId,at,selected,action==="others",actor.sessionId]);
  return result.rowCount ?? 0;
}
