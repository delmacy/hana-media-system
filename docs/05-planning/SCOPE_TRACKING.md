# Como comparar escopo e execução

**Tarefa:** [#71](https://github.com/delmacy/hana-media-system/issues/71). **Referências:** PROD-002, PLN-001/002/003, GOV-001, QA-001. **Base inicial:** `547b287280b6bbdf54e4d901236f210e441e57cf`.

Use o [painel local](SCOPE_DASHBOARD.html) para filtrar por área, escopo, estado ou texto. Use a [matriz Markdown](SCOPE_COMPARISON.md) para leitura no GitHub e comparação entre commits. Ambos são gerados do [snapshot JSON](scope-status.json), única fonte editável destes dois relatórios. Não precisam de servidor, Docker ou banco; abra o HTML diretamente no navegador. Nenhum dado externo é carregado; links de evidência levam ao GitHub somente quando acionados.

A [reconciliação MVP-01](MVP_01_RECONCILIATION.md) separa rascunhos, dependências e critérios de aceite do produto já integrado.

## O que cada elemento responde

| Elemento | Pergunta |
|---|---|
| Previsto | O que o requisito exige no lançamento? |
| Implementado | Qual parte tem código ou aceite documentado e em qual ambiente? |
| Falta / próxima ação | O que impede considerar a capacidade entregue? |
| WP | Onde executar a lacuna no plano aprovado? |
| Evidências | Onde consultar implementação, teste, PR ou aceite? |
| Quadro de gates | Que etapa foi aceita, com que limites, e qual ainda falta? |

O snapshot cobre os 13 FO, 11 BO e 9 INF de PLN-002. Não é inventário de todos os critérios atômicos, dos 60 WPs ou de todos os CS/PG/BLK. Esses relacionamentos permanecem em [REQUIREMENTS_TRACEABILITY](REQUIREMENTS_TRACEABILITY.md). Aceite de gate em DEV/CI não conclui integralmente um requisito de lançamento. Por isso uma capacidade pode estar PARCIAL mesmo com GATE-01 ou GATE-03 aceito. Contagens são linhas de inventário, sem peso, esforço ou porcentagem de produto pronto.

PARCIAL indica implementação de uma parte verificável. NAO_INICIADO indica ausência de evidência de execução da capacidade completa; pode haver documentação ou mocks de fundação. PENDENTE indica decisão de escopo, e FORA_MVP identifica evolução excluída do lançamento. Nas linhas mistas MVP/POST-MVP, somente a parcela essencial participa do lançamento. A presença de arquivo de teste não prova resultado: consulte a execução de CI e os aceites vinculados. O CI do baseline foi verificado como sucesso; nenhuma execução nova de teste de produto é inferida pela geração do painel.

## Lacunas da EP-04 para orientar a próxima execução

| Pacote | Já evidenciado no baseline | Falta / dependência |
|---|---|---|
| WP-04-01 Identity & Sessions | PRs #56, #58, #60, #62, #64, #66, #68: schema, desafios, sessões, login interno mock e rate limit | UI/API, vínculo e recuperação; definir parâmetros e políticas de identidade |
| WP-04-02 Roles & Admin Support | Shell administrativo e fundação de sessões | Papéis, MFA, autorização por recurso, auditoria e suporte; decisões de ARQ-07 |
| WP-04-03 Commercial Manager | PR #70: somente schema comercial v14 e teste | Serviço/UI de ofertas e publicação, versionamento imutável após publicação, autorização e auditoria |
| WP-04-04 Subscription & Payment | Contratos e mocks de fundação | Checkout, eventos verificados, persistência/atomicidade e conciliação; regras de ARQ-09 |
| WP-04-05 Entitlement & Playback | Rights/publicação e mídia protegida EP-03 | Entitlement comercial transacional, vigência e revogação; depende de WP-04-04 |
| WP-04-06 Progress & Library | Preview local EP-02 | Persistência por conta, seek/replay, concorrência e sincronização; regras de progresso pendentes |
| WP-04-07 Channel Mock & Notifications | Mocks e desafio de login simulado | Fluxos de comandos, outbox, retry e prova de identidade integrados |
| WP-04-08 Financial/Operational Review | Health, auditoria de acervo e telemetria mínima de busca | Operação financeira, divergências, suporte e eventos essenciais com privacidade |
| WP-04-09 Commercial-to-Player | Sem jornada comercial completa aceita | Login → oferta → PaymentMock verificado → entitlement → playback → progresso → expiração/cancelamento → negar/regularizar |

Fontes das decisões: [IDENTITY_AND_ACCESS §14](../03-engineering/IDENTITY_AND_ACCESS.md), [PAYMENT_ARCHITECTURE](../03-engineering/PAYMENT_ARCHITECTURE.md), [DATA_ARCHITECTURE](../03-engineering/DATA_ARCHITECTURE.md) e [IMPLEMENTATION_PLAN §7](IMPLEMENTATION_PLAN.md). A lacuna bloqueia somente a fatia dependente. Não exige escolha de fornecedor real para construir PaymentMock. Este relatório não aprova políticas pendentes.

## Atualização por entrega

1. Ler o escopo e os aceites no commit integrado; registrar SHA completo e data de avaliação no JSON.
2. Revisar as linhas afetadas, seus consumidores e gates. Registrar evidências e a lacuna restante; só alterar escopo após decisão no documento proprietário.
3. Verificar o CI do SHA e atualizar `ci`. Sucesso de CI não encerra automaticamente uma linha nem um gate.
4. Executar `node scripts/render-scope.mjs` e `node scripts/render-scope.mjs --check` na raiz.
5. Incluir JSON e arquivos gerados na PR. Registrar limites locais, mocks/fixtures e execução real. Revisar o diff da matriz para ver o avanço entre snapshots.

O check valida os 33 IDs sem duplicatas, campos, estados, caminhos de evidência e sincronismo dos arquivos gerados. Não interpreta código nem certifica aceite, atualidade do snapshot ou sucesso de URLs remotas. Nova implementação após a data/base exige revisão humana do snapshot; não recalcular status a partir de quantidade de commits ou testes verdes. Gates aceitos continuam tendo seus documentos de aceite como autoridade. Mudanças de regras continuam em BUSINESS_RULES/DECISION_LOG, conforme governança.

O job browser-e2e também executa `node scripts/check-scope-ui.mjs`: testa filtros combinados, nenhum resultado, reset, busca sem acentos, abertura de evidência por teclado, links para o commit base e ausência de overflow em 390 px. Localmente requer as dependências do workspace e o Chromium do Playwright. Mudança apenas de evidência não requer repetir testes de produto fora dos checks obrigatórios.
