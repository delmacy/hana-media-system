# Contribuição

Leia [AGENTS.md](AGENTS.md), [GOV-001](docs/05-planning/AGENT_GOVERNANCE.md) e [QA-001](docs/05-planning/TESTING_STRATEGY.md). Em conflito, prevalecem as decisões aprovadas; registrar dúvida e bloquear a parte afetada.

## Fluxo
1. Verifique duplicidade de issue/PR, base SHA, dependências e instruções locais.
2. Refine work packet com referências, paths permitidos/excluídos, papel, risco, critérios e testes. READY somente com dependências resolvidas.
3. Use branch por tarefa: feature/<task-id>-slug, fix/<task-id>-slug ou docs/<task-id>-slug. Nunca push direto em main, force-push ou reset destrutivo. Convenção de commits proposta: Conventional Commits.
4. Faça alteração mínima completa, com testes e regressão; coordene schemas, contratos e workflows compartilhados.
5. Abra PR com evidências reais, revisão independente e riscos. Não autoaprovar nem contornar checks. Merge somente autorizado.
6. Handoff com task/status, base/head SHA, PR, arquivos, comandos/resultados, riscos e próxima ação.

## Qualidade e segurança
CI executável acompanha primeiro código. Rodar lint, typecheck, build e testes aplicáveis; bancos reais descartáveis com fixtures sintéticas, fornecedores externos mockados. Falha, cancelamento ou skip indevido bloqueia gate obrigatório. NOT_TESTED não é PASS. Não usar dados reais, segredos, mídia privada ou credenciais em Git/logs. Sem cobrança, publicação, deploy, contratação ou alteração de proteção sem autorização. Mocks não podem ser habilitados em produção.

## Mudanças
Alteração de requisito, arquitetura, contrato, autoridade de dados, segurança ou migração destrutiva exige proposta com impacto, testes e aprovação. Correções editoriais sem mudança semântica seguem PR normal. DONE exige critérios, evidências, revisão, CI e integração autorizada; staging e produção são estados separados.
