# Contribuindo

## Antes de começar

Leia [AGENTS.md](AGENTS.md), a especificação da tarefa e seus documentos referenciados. Confirme estado do Git, commit base, escopo, IDs de requisito/decisão, dependências, componentes, critérios de aceite e testes. Se uma regra necessária estiver pendente ou conflitante, marque a tarefa afetada como BLOCKED e registre a pergunta; não adivinhe.

## Branches e Pull Requests

- Use branch curta e específica a partir da base autorizada; não faça push direto para `main`.
- Abra PR pequeno com escopo, referências, dependências, riscos, compatibilidade/migrations e critérios verificáveis.
- Revisão independente é recomendada quando disponível, mas não bloqueia merges até a conclusão do MVP. O responsável autorizado pode integrar via PR após todos os checks de CI passarem. Não aprove o próprio PR.
- A `main` exige PR atualizada e checks aprovados no GitHub Actions, com zero aprovações humanas obrigatórias durante o MVP, conforme [GOV-MAIN-001](DECISION_LOG.md). Mantenha o fluxo por branch/PR e confira os checks antes de integrar; a política será reavaliada após o MVP.
- Nunca force push, resete ou remova trabalho alheio.

## Código, dados e testes

- Preserve requisitos aprovados e IDs existentes. Mudança de produto, arquitetura, contrato, dados canônicos, direitos, segurança ou migração destrutiva exige proposta registrada e aprovação antes de implementar.
- Integrações externas começam mockadas atrás de contratos/adapters. Mocks não concedem acesso nem são habilitados em produção.
- Toda funcionalidade inclui testes automatizados novos/atualizados e regressão pertinente. Bugs devem ter teste reprodutor quando viável.
- Rode comandos reais relevantes e reporte resultados; não declare PASS sem executar. Não desative testes ou gates para aprovar uma PR.
- Use dados sintéticos; nunca inclua segredos, PII, mídia privada ou credenciais em Git, logs ou artefatos.
- Não contrate infraestrutura, cobre, publique mídia, faça deploy ou restaure produção sem autorização explícita.

## PR pronto

Quando uma entrega alterar o estágio de uma capacidade ou gate, revise o [snapshot de escopo versus implementação](docs/05-planning/SCOPE_TRACKING.md). Mantenha fonte JSON, matriz e painel sincronizados com `node scripts/render-scope.mjs`; o CI verifica a consistência, mas a avaliação de completude e evidência exige revisão.

Use o template em `.github/PULL_REQUEST_TEMPLATE.md`. Declare testes executados e resultados, inclusive falhas/bloqueios; inclua evidência da Actions quando disponível. Uma tarefa só está concluída quando critérios e checks requeridos passam e a integração é autorizada.
