import { finishNotification, leaseNotification, type NotificationLease } from "@hana/database";
import { assertProviderAllowed, type ChannelProvider, type ProviderEnvironment } from "@hana/integrations";
import type { Pool } from "pg";

export type NotificationDispatchOptions = {
  readonly environment: ProviderEnvironment;
  readonly providerName: string;
  readonly provider: ChannelProvider;
  readonly leaseMs: number;
  readonly maxAttempts: number;
  readonly retryDelayMs: number;
  /** Resolve verified recipient and approved template at dispatch time. Secrets are not stored in the outbox. */
  readonly resolve: (lease: NotificationLease) => Promise<{ recipient: string; message: string }>;
};

/** Process one item. Provider acceptance is distinct from delivery. A crash after send can cause a retry. */
export async function dispatchOneNotification(pool: Pool, options: NotificationDispatchOptions): Promise<boolean> {
  assertProviderAllowed(options.environment, options.providerName);
  if (!Number.isSafeInteger(options.retryDelayMs) || options.retryDelayMs < 0) throw new TypeError("Invalid retry delay");
  const lease = await leaseNotification(pool, options.leaseMs, options.maxAttempts);
  if (!lease) return false;
  let deliveryId: string;
  try {
    const message = await options.resolve(lease);
    const result = await options.provider.send(message.recipient, message.message);
    deliveryId = result.deliveryId;
  } catch {
    await finishNotification(pool, lease, { retryAfterMs: lease.attempts >= options.maxAttempts ? null : options.retryDelayMs });
    return true;
  }
  await finishNotification(pool, lease, { deliveryId });
  return true;
}
