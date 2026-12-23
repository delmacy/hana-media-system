import { setTimeout as delay } from "node:timers/promises";

export type QueueCycle = (signal: AbortSignal) => Promise<number>;

/** Finish the current receipt on shutdown. A transient store outage must not spin. */
export async function runQueue(cycle: QueueCycle, signal: AbortSignal,
  report: (event: "unavailable" | "resumed") => void, idleMs = 1000): Promise<void> {
  if (!Number.isSafeInteger(idleMs) || idleMs < 1 || idleMs > 30000) throw new RangeError("Invalid poll interval");
  let failures = 0;
  while (!signal.aborted) {
    try {
      const processed = await cycle(signal);
      if (failures) report("resumed");
      failures = 0;
      if (processed > 0) continue;
    } catch {
      if (!failures) report("unavailable");
      failures = Math.min(failures + 1, 5);
    }
    try {
      await delay(Math.min(30000, idleMs * (2 ** failures)), undefined, {signal});
    } catch (error) {
      if (!signal.aborted) throw error;
    }
  }
}
