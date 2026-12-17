// A role has either exclusive subtrees, literal files or anchored file rules.
// Directory reservations must never cover a nested responsibility of another role.
const scope = (roots = [], files = [], patterns = []) => ({roots, files, patterns});
const docs = 'docs/04-infrastructure/';
const design = 'docs/02-design/';
const tests = name => 'apps/web/app/' + name + '.test.ts';
// Reserve the domain folder and its flat <domain>-*.ts files for the same owner.
// Keep HTTP routing explicit. A new domain must not fall through to the API owner.
const backend = (directory, stems, files = []) => scope(
  ['apps/api/src/' + directory], files,
  [new RegExp('^apps/api/src/(?:' + stems.join('|') + ')(?:-[a-z0-9][a-z0-9-]*)?(?:\\.[a-z0-9-]+)*\\.ts$')]
);
const graph = /^packages\/database\/src\/(?:catalog-projection|metadata-import|zz-metadata-import)(?:\.test)?\.ts$/;

export const scopes = new Map(Object.entries({
  'hana-frontend-primitives': scope(['packages/ui/primitives'], [tests('primitives')]),
  'hana-frontend-components': scope(['packages/ui/composites','packages/ui/gallery'],
    [tests('cards'), tests('gallery'), design+'COMPONENT_REGISTRY.md']),
  'hana-frontend-design-system': scope(['packages/ui/tokens'], [tests('tokens'), design+'DESIGN_SYSTEM.md']),
  'hana-frontend-interactions': scope([], [tests('engines'), 'apps/web/features/catalog/pce-return.ts'],
    [/^packages\/ui\/engines\/(?:pce|hsp|hsp-dom)(?:\.test)?\.ts$/]),
  'hana-frontend-state': scope(['apps/web/state'], ['packages/ui/engines/navigation-context.ts'],
    [/^apps\/web\/features\/(?!playback\/)[\w-]+\/[\w-]+-model(?:\.test)?\.ts$/]),
  'hana-frontend-api': scope(['apps/web/api-client']),
  'hana-frontend-player': scope(['apps/web/features/playback'], [tests('playback'), 'packages/ui/engines/playback.ts']),
  'hana-frontend-journeys': scope(['packages/ui/templates', 'prototypes/hana/sources','prototypes/hana/shared'],
    [tests('shell'),tests('page'),design+'NAVIGATION_MAP.md',design+'SCREEN_SPECIFICATIONS.md'], [
      /^apps\/web\/app\/(?!api\/)(?:[\w-]+\/|\[slug\]\/)*(?:page|layout|loading|error|not-found)\.tsx$/,
      /^apps\/web\/features\/(?:catalog|library|search|work-hub)\/(?:[\w-]+-experience\.tsx|[\w-]+\.css|fixtures\.ts)$/,
      /^apps\/web\/app\/(?:catalog|library|search|work-hub)\.test\.ts$/
    ]),
  'hana-frontend-visual-qa': scope(['tests/visual','docs/02-design/evidence'], ['scripts/check-scope-ui.mjs']),
  'hana-devops': scope(['.github/workflows','.github/actions','scripts/ci','scripts/release'], [docs+'DEPLOYMENT.md']),
  'hana-infrastructure': scope(['infra/environments','infra/network','infra/containers'],
    ['compose.yaml','Dockerfile',docs+'INFRASTRUCTURE.md',docs+'NETWORK_TOPOLOGY.md'],
    [/^apps\/(?:api|web|worker)\/Dockerfile$/]),
  'hana-observability': scope(['infra/observability','tests/observability'], [docs+'PERFORMANCE_BUDGET.md']),
  'hana-recovery': scope(['infra/recovery','tests/recovery'], [docs+'DISASTER_RECOVERY.md']),
  'hana-backend-api': scope(['packages/contracts/src','apps/web/app/api','apps/api/src/http'],
    ['docs/03-engineering/API_CONTRACTS.md'],
    [/^apps\/api\/src\/(?:api-error\.filter|catalog|catalog-to-player|health|main)(?:\.test)?\.ts$/]),
  'hana-backend-identity': backend('identity', ['identity','authentication','session'],
    ['docs/03-engineering/IDENTITY_AND_ACCESS.md']),
  'hana-backend-authorization': backend('authorization', ['authorization','permission','admin-access']),
  'hana-backend-commerce': backend('commerce', ['commerce','commercial','offer','pricing']),
  'hana-backend-subscriptions': backend('subscriptions', ['subscription','renewal']),
  'hana-backend-payments': backend('payments', ['payment','checkout','reconciliation','refund'],
    ['docs/03-engineering/PAYMENT_ARCHITECTURE.md']),
  'hana-backend-entitlements': backend('entitlements', ['entitlement','playback-access']),
  'hana-data-graph': scope(['packages/database/graph'], ['docs/03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md'], [graph]),
  'hana-data-relational': scope(['packages/database/migrations'], ['docs/03-engineering/DATA_ARCHITECTURE.md'],
    [/^packages\/database\/src\/(?!(?:catalog-projection|metadata-import|zz-metadata-import)(?:\.test)?\.ts$)[\w.-]+\.ts$/]),
  'hana-integration-gateways': scope(['packages/integrations/src']),
  'hana-worker-pipelines': scope(['apps/worker/src']),
  'hana-qa': scope(['tests/e2e','tests/integration','tests/contract','apps/web/component-tests'],
    ['docs/05-planning/TESTING_STRATEGY.md','playwright.config.ts','apps/web/app/prototype-registry.test.ts']),
  'hana-product-manager': scope(['docs/05-planning/backlog'], ['docs/05-planning/DELIVERY_ROADMAP.md']),
  'hana-project-manager': scope(['docs/05-planning/sprints'], ['docs/05-planning/IMPLEMENTATION_PLAN.md']),
  'hana-documentation-manager': scope(['docs/05-planning/metrics'], [
    'docs/05-planning/DOCUMENTATION_INDEX.md','docs/05-planning/REQUIREMENTS_TRACEABILITY.md',
    'docs/02-design/PROTOTYPE_REGISTRY.md','docs/02-design/FIGMA_REGISTRY.md',
    'docs/03-engineering/LOCAL_PLAYER_SAMPLES.md','docs/05-planning/SCOPE_TRACKING.md','docs/05-planning/scope-status.json',
    'docs/05-planning/SCOPE_COMPARISON.md','docs/05-planning/SCOPE_DASHBOARD.html']),
  'hana-architect': scope(['docs/03-engineering/proposals'], ['docs/03-engineering/SYSTEM_ARCHITECTURE.md']),
  'hana-code-security-review': scope(),
  'hana-context-manager': scope(),
  'hana-engineering-coordinator': scope(),
  'hana-spec-guardian': scope()
}));

export const within = (file, root) => file === root || file.startsWith(root + '/');
export function validPath(file) {
  return typeof file === 'string' && file.length > 0 && !/[\\:*?"<>|\x00-\x1f\x7f]/.test(file)
    && file.split('/').every((part, i) => part && part.trim() === part && !part.endsWith('.')
      && (!part.startsWith('.') || (i === 0 && part === '.github'))
      && (!/[\[\]]/.test(part) || part === '[slug]')
      && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)
      && !/^(AGENTS\.md|SKILL\.md)$/i.test(part));
}

export function permitted(skill, file) {
  const rule = scopes.get(skill);
  if (!rule || !validPath(file)) return false;
  return rule.roots.some(root => within(file, root))
    || rule.files.includes(file) || rule.patterns.some(pattern => pattern.test(file));
}

export function requiredLocks(paths) {
  const pairs = [
    ['.github/workflows', 'ci'], ['.github/actions','ci'],
    ['packages/ui/tokens','design-tokens'], ['docs/02-design/COMPONENT_REGISTRY.md','ui-registry'],
    ['packages/contracts/src','contracts'], ['packages/database/migrations','migrations']
  ];
  return [...new Set(pairs.filter(([root]) => paths.some(p => within(p, root))).map(([,lock]) => lock))];
}
