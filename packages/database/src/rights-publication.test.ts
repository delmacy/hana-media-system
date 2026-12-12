import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { authorEpisodeRights, createPublicationPlan, isEpisodePublishedAndRightsValid, publishPlan, publishProgressiveEpisode, revokeEpisodeRights, suspendPublicationItem } from "./content-publication.js";

test("SQL rights are required for atomic publication and are rechecked for availability", { skip: !process.env.DATABASE_URL, timeout: 20_000 }, async (t) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const actorId = randomUUID();
  const workId = randomUUID();
  const seasonId = randomUUID();
  const episodeIds = [randomUUID(), randomUUID(), randomUUID()];
  const assetIds = episodeIds.map(() => randomUUID());
  const rightIds = episodeIds.map(() => randomUUID());
  const planIds = [randomUUID(), randomUUID()];
  const context = { scope: "web-playback", territory: "BR", channel: "web" };
  const actor = { actorId, reason: "Synthetic publication regression" };
  try {
    await pool.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1, 1)", [workId]);
    await pool.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", [seasonId, workId]);
    for (let index = 0; index < episodeIds.length; index++) {
      await pool.query("INSERT INTO catalog_episode_ref(episode_id, season_id, source_revision) VALUES ($1, $2, 1)", [episodeIds[index], seasonId]);
      await pool.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, is_active) VALUES ($1, $2, 'episode-video', 'local', $3, 'ready', true)", [assetIds[index], episodeIds[index], `staging/${assetIds[index]}.mp4`]);
    }
    const validFrom = new Date(Date.now() - 60_000);
    const validTo = new Date(Date.now() + 60_000);
    for (const index of [0, 2]) {
      await authorEpisodeRights(pool, { ...actor, id: rightIds[index], workId, episodeId: episodeIds[index], scope: context.scope, territory: index === 2 ? "US" : context.territory, channel: context.channel, status: "valid", validFrom: index === 2 ? new Date(Date.now() - 120_000) : validFrom, validTo: index === 2 ? new Date(Date.now() - 60_000) : validTo, licenseRef: `synthetic-license-${index}`, evidenceRef: `synthetic-evidence-${index}` });
      await pool.query("INSERT INTO media_validation(id, asset_id, technical_status, rights_review_ref, reviewer_id) VALUES ($1, $2, 'validated', $3, $4)", [randomUUID(), assetIds[index], rightIds[index], actorId]);
    }

    await createPublicationPlan(pool, { ...actor, id: planIds[0], workId, mode: "integral", expectedEpisodeIds: episodeIds, operationKey: `integral-${planIds[0]}` });
    await assert.rejects(publishPlan(pool, { ...actor, planId: planIds[0], rights: context }), /lacks a ready active asset, technical validation, or explicit current rights/);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM publication_item WHERE plan_id = $1 AND state = 'published'", [planIds[0]])).rows[0].count, 0, "integral publication must roll back as a whole");

    await createPublicationPlan(pool, { ...actor, id: planIds[1], workId, mode: "progressive", expectedEpisodeIds: [episodeIds[0], episodeIds[2]], operationKey: `progressive-${planIds[1]}` });
    await assert.rejects(publishProgressiveEpisode(pool, { ...actor, planId: planIds[1], episodeId: episodeIds[2], rights: context }), /lacks a ready active asset, technical validation, or explicit current rights/);
    await assert.rejects(publishProgressiveEpisode(pool, { ...actor, planId: planIds[1], episodeId: episodeIds[0], rights: { ...context, territory: "US" } }), /lacks a ready active asset, technical validation, or explicit current rights/);
    assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId: planIds[1], episodeId: episodeIds[0], rights: context }), true);
    assert.equal(await isEpisodePublishedAndRightsValid(pool, episodeIds[0], context), true);
    assert.equal((await pool.query("SELECT state FROM catalog_work_editorial WHERE work_id = $1", [workId])).rows[0].state, "published", "publication and editorial state transition must be atomic");
    assert.equal(await revokeEpisodeRights(pool, { ...actor, rightsId: rightIds[0] }), true);
    assert.equal(await revokeEpisodeRights(pool, { ...actor, rightsId: rightIds[0] }), false, "rights revocation is idempotent");
    assert.equal(await isEpisodePublishedAndRightsValid(pool, episodeIds[0], context), false, "availability must recheck SQL rights after publication");
    await suspendPublicationItem(pool, { ...actor, planId: planIds[1], episodeId: episodeIds[0] });
    assert.equal((await pool.query("SELECT state FROM publication_item WHERE plan_id = $1 AND episode_id = $2", [planIds[1], episodeIds[0]])).rows[0].state, "suspended");
    t.diagnostic("expired and mismatched rights denial, atomic integral denial, progressive publication, audited idempotent revocation, and suspension exercised against PostgreSQL");
  } finally {
    await pool.query("DELETE FROM publication_event WHERE plan_id = ANY($1::uuid[])", [planIds]);
    await pool.query("DELETE FROM publication_item WHERE plan_id = ANY($1::uuid[])", [planIds]);
    await pool.query("DELETE FROM publication_plan WHERE id = ANY($1::uuid[])", [planIds]);
    await pool.query("DELETE FROM media_validation WHERE asset_id = ANY($1::uuid[])", [assetIds]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1", [actorId]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE target_id = $1 AND action = 'catalog.work-editorial.published'", [workId]);
    await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [workId]);
    await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id = ANY($1::uuid[])", [rightIds]);
    await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id = ANY($1::uuid[])", [rightIds]);
    await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id = ANY($1::uuid[])", [rightIds]);
    await pool.query("DELETE FROM content_rights WHERE id = ANY($1::uuid[])", [rightIds]);
    await pool.query("DELETE FROM media_asset WHERE id = ANY($1::uuid[])", [assetIds]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = ANY($1::uuid[])", [episodeIds]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [seasonId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [workId]);
    await pool.end();
  }
});
