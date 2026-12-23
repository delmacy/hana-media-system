import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readTelegram } from "../../apps/api/dist/telegram-login.js";
import { calculateSubscriptionPeriod, isSubscriptionPeriodActive } from "../../apps/api/dist/subscription-period.js";
import { scenario } from "./scenario.mjs";

test("DEV rejects production and fails even if an adapter catches blocked network access", () => {
  const preload = new URL("./loopback-only.mjs", import.meta.url).href;
  for (const [environment, source, message] of [
    ["production", "", /requires a test environment/],
    ["test", 'try { await fetch("https://provider.invalid/"); } catch (error) { console.error(error.cause?.message); }', /External TCP blocked/],
    ["test", 'import { connect } from "node:net"; connect(443, "provider.invalid")', /External TCP blocked/],
  ]) {
    const result = spawnSync(process.execPath, ["--import", preload, "--input-type=module", "-e", source],
      { encoding: "utf8", env: { NODE_ENV: "test", APP_ENV: environment } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }
});

test("DEV replays the same monthly approval across leap day and denies the exact end", async () => {
  const { payments, order, now, advance } = scenario();
  const { reference } = await payments.createCheckout(order);
  const approved = await payments.emitPaymentWebhook(reference);
  assert.equal(payments.verifyPaymentWebhook(approved, order).verified, true);
  const period = calculateSubscriptionPeriod(approved.resource.confirmedAt, "America/Sao_Paulo");
  assert.equal(period.endsAt, "2028-02-29T15:00:00.000Z");
  advance(Date.parse(period.endsAt) - now().getTime() - 1);
  assert.ok(isSubscriptionPeriodActive(period, now().toISOString()));
  advance(1);
  assert.equal(isSubscriptionPeriodActive(period, now().toISOString()), false);
  assert.deepEqual(await payments.emitPaymentWebhook(reference), approved);
});

test("DEV synthetic identity and media fixtures reset between scenarios", async () => {
  const { work, metadata, media, channel, launchTelegram, now, advance } = scenario();
  const token = "100001:" + randomBytes(32).toString("hex");
  const launch = launchTelegram(token);
  assert.equal(readTelegram(launch, token, now()).subject, "9001");
  advance(300000);
  assert.throws(() => readTelegram(launch, token, now()));
  await channel.send("synthetic", "test");
  assert.equal(scenario().channel.messages.length, 0);
  assert.equal((await metadata.lookup(work.id)).title, work.title);
  const register = () => Promise.all(work.episodes.map(ep => media.createAsset(ep.mediaId)));
  const batch = await register();
  assert.equal(new Set(batch.map(asset => asset.assetId)).size, 3);
  assert.deepEqual(await register(), batch);
  assert.ok(work.attachments.some(file => file.target === null));
  assert.ok(work.attachments.some(file => Date.parse(file.until) < now().getTime()));
});
