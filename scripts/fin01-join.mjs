import { readFileSync } from "node:fs";

const eligibility = readFileSync(new URL("./fin01-eligibility.sql", import.meta.url), "utf8");

// Internal test worker only. The receiver authenticates the update and supplies
// the trusted bot/channel configuration. Never accept a channel adapter from HTTP.
export async function handleSandboxJoin(pool, checkoutId, channel, { userId, channelId }) {
  if (process.env.NODE_ENV !== "test" || process.env.APP_ENV === "production" ||
      process.env.HANA_MERCADO_PAGO_CONTEXT !== "sandbox" || channel.environment !== "test" ||
      channel.id !== channelId || !/^-100[1-9][0-9]+$/.test(channelId) ||
      !/^[1-9][0-9]*$/.test(channel.botId) || !/^[1-9][0-9]*$/.test(userId)) return "denied";
  const allowed = async () => {
    const result = await pool.query(eligibility, [checkoutId, "bot:" + channel.botId, userId]);
    return result.rowCount === 1;
  };
  if (!await allowed()) return "denied";
  if (await channel.isMember(userId)) return "already-member";
  if (!await allowed()) return "denied";
  // Do not retry an ambiguous approval. Recheck membership before any new attempt.
  await channel.approve(userId);
  return await channel.isMember(userId) ? "approved" : "unconfirmed";
}
