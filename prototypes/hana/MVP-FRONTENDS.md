# HANA · Plano de execução e compatibilidade dos frontends

Corte de 19/12/2026. Referência de design ab3a5d3. Referência da aplicação 5e4792e. Escopo PROD-002, SCR-001, NAV-001, QA-001, FO-01 a FO-12 e BO-02 a BO-08. Dados sintéticos no Pages. O fluxo de homologação da aplicação é independente.

## Ordem de entrega e critérios de aceite

1. **Eliminar versões concorrentes.** Conferir todas as branches, comparar pontas com PRs integradas e identificar diferenças de código. Preservar histórico e a fila do ORCA. Uma única composição gera admin e cliente. Links antigos continuam funcionando. A [PR #185](https://github.com/delmacy/hana-media-system/pull/185) reúne o trabalho Next.js em base atualizada. Validar lint, tipos, build, testes de unidade e componente, E2E, documentação e serviços de integração antes de encerrar as PRs web substituídas. A integração na main fica separada.
2. **PG-006 e PG-004.** Manter salvos, histórico, temporada, episódio e posição por identificador estável. Remover uma obra sem afetar as demais. Separar concluídas, retomar após recarregar, proteger obras indisponíveis e não gravar vídeo local. Testar vazios e troca de perfil de demonstração.
3. **PG-007, 008, 009, 011, 020, 021 e 026.** Exercitar visitante, desafio válido, erro, expiração, reenvio, recuperação, logout, retorno à reprodução e revogação de sessão simulada. Só aceitar destinos de reprodução existentes. Guardar preferências separadas por edição.
4. **PG-010, 019, 022 a 025.** Preservar a apresentação da assinatura. Usar um catálogo comercial comum. No lançamento apenas Doramas e Single a R$ 9,90. Mostrar outras ofertas indisponíveis. Testar recusa, reenvio, confirmação, renovação, vencimento e recuperação de acesso sem duplicar cobranças.
5. **PG-101 a 107.** Verificar atalhos, universo, criação e edição, mídia de episódio, fila e publicação por direitos. Manter PG-103 no catálogo e PG-104/105 na ficha, com controles adicionais do admin. Proteger o cliente da entrega desses comandos.
6. **PG-108 a 112.** Demonstrar versão de oferta, vigência, assinaturas, conciliação, suporte a sessões e reprocessamento. Exigir justificativa para alterações. Manter registro de eventos e impedir operações incompatíveis com o estado da linha. Simular os processos sem editar dados reais.
7. **PG-027 a 033 e estados comuns.** Testar ajuda, relato, privacidade, termos, exclusão local, mapa e rota desconhecida. Conferir navegação e retorno, mensagens de indisponibilidade, recuperação e teclado. Não converter telas futuras em requisitos do lançamento.
8. **Aceite contínuo.** Em cada mudança atualizar o teste do comportamento alterado e testar os consumidores do componente. Verificar os HTML gerados e a ausência de capacidades editoriais no cliente. Exercitar Chromium em larguras 320, 390, 412, 844 e 1366 na suíte conjunta. Publicar somente quando os testes do commit integrado passarem. Validar em aparelho físico separadamente.

## Verificações por alteração

- A [consolidação web #185](https://github.com/delmacy/hana-media-system/pull/185) passou nos testes de [aplicação, componentes e navegação](https://github.com/delmacy/hana-media-system/actions/runs/50567774463) e [links internos](https://github.com/delmacy/hana-media-system/actions/runs/50567774500). PRs #78, #82, #84 e #87 encerradas como substituídas, sem apagar as branches.
- `editions.smoke.mjs` compara seis páginas em cinco tamanhos. `consumer-admin.smoke.mjs` verifica rotas, disposição dos controles, estados, histórico, movimentos, mídia e edição. `publication-flow.mjs` e `playback-authorization.smoke.mjs` exercitam liberação, retirada, expiração, reprodução e avanço automático.
- `mvp-journeys.smoke.mjs` verifica a cobertura administrativa, as páginas compostas, Biblioteca, reabertura e remoção, erros e retomada, checkout, oferta vigente e preço contratado, auditoria e bloqueios da edição cliente.
- Tanto a referência de design como a cópia histórica `prototipo-v2` executam o workflow de protótipos. Somente a referência publica. Atualizar a cópia por avanço direto após conferir que não ganhou mudanças independentes.

## Limite da entrega

O Pages permite avaliar jornadas de ponta a ponta em um único navegador. Identidade, permissões, histórico entre dispositivos, credenciais, mídia licenciada, cobrança, webhooks, suporte e trilha de auditoria de produção dependem dos serviços da aplicação. O Next.js permanece uma aplicação distinta, com rotas de desenvolvimento. Não copiar HTML do laboratório para produção. As alternativas de design continuam disponíveis até decisão visual.

## Inventário anterior às branches desta entrega

Foram examinadas 98 branches. Para as 47 pontas históricas de design com PR integrada foi verificada a igualdade com o SHA de origem da respectiva PR. Squash gera outro SHA na branch destino. Número de commits divergentes por si só não prova que uma melhoria esteja ausente.

| Branch | Referência | Resultado |
|---|---|---|
| `chore/hana-mvp-01` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `chore/hana-sprint-orca-01` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `codex/admin-catalog-ux` | Pages | Integrada na PR #103. Ponta conferida em d04c70528. |
| `codex/catalog-search-panel` | Pages | Integrada na PR #99. Ponta conferida em 8c90a5117. |
| `codex/commercial-foundation` | main | PR #109 fora do escopo visual. Preservada. |
| `codex/design-instructions` | Pages | Integrada na PR #89. Ponta conferida em de0f285bb. |
| `codex/design-preview` | Pages | Integrada na PR #88. Ponta conferida em 9825901f3. |
| `codex/dev-player-sample-library` | main | PR #78. Alterações web consolidadas em #185. |
| `codex/editor-layers` | Pages | Integrada na PR #97. Ponta conferida em ac088c820. |
| `codex/figma-registry` | main | PR #80 fora do escopo visual. Preservada. |
| `codex/frontend-episode-progress` | main | PR #84. Alterações web consolidadas em #185. |
| `codex/frontend-navigation-icons` | main | PR #87. Alterações web consolidadas em #185. |
| `codex/hana-packet-checks` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s003-s3-01` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s003-s3-02` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s003-s3-03` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-01` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-02` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-03` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-04` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-05` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-06-p2` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/hana-s004-s4-06` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/home-edge-country-motion` | Pages | Integrada na PR #91. Ponta conferida em a666d874e. |
| `codex/hub-typing-logo` | Pages | Integrada na PR #98. Ponta conferida em 5031d09e1. |
| `codex/identity-policy` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/livepix-payment-mock` | main | PR #76 fora do escopo visual. Preservada. |
| `codex/menu-label-lift` | Pages | Integrada na PR #94. Ponta conferida em db3f30c11. |
| `codex/pages-ingestion` | Pages | Integrada na PR #105. Ponta conferida em cc0308a95. |
| `codex/pages-player` | Pages | Integrada na PR #107. Ponta conferida em 5f3116ef7. |
| `codex/pages-publication` | Pages | Integrada na PR #106. Ponta conferida em 2a036ed6d. |
| `codex/pages-shared-fronts` | Pages | Integrada na PR #104. Ponta conferida em eee743155. |
| `codex/preview-seasons` | Pages | Integrada na PR #96. Ponta conferida em 6f902e15c. |
| `codex/prototype-player-alignment` | main | PR #82. Alterações web consolidadas em #185. |
| `codex/s005-g0` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `codex/s005-s5-01` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `codex/s005-s5-02` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `codex/s005-s5-03` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `codex/s005-s5-04` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `codex/s005-s5-05` | main | Sem commits exclusivos em relação à base comparada. |
| `codex/scroll-past-menu` | Pages | Integrada na PR #93. Ponta conferida em 3e269c425. |
| `codex/two-step-mobile-menu` | Pages | Integrada na PR #92. Ponta conferida em 70e3c7c5c. |
| `codex/ui-button-interaction-tests` | main | Testes de componentes reaproveitados na #185. |
| `codex/work-hub-menu` | Pages | Integrada na PR #90. Ponta conferida em c0b158530. |
| `codex/work-hub-wallpaper` | Pages | Integrada na PR #95. Ponta conferida em 6b5dcf516. |
| `delmacy/hana-s006-01-playback-contract` | main | Sem commits exclusivos em relação à base comparada. |
| `delmacy/hana-s006-02-playback-access` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `delmacy/hana-s006-03-entitlement` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `delmacy/hana-s006-04a-db-export` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `delmacy/hana-s006-04b-playback-api` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `delmacy/hana-s006-05-r1-http-acceptance` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `delmacy/hana-s006-06-scope-panel` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `delmacy/hana-s007-cat-01` | main | Cliente de API e testes do ORCA. Preservados. |
| `design/catalog-desktop-list` | Pages | Integrada na PR #168. Ponta conferida em 9e52227f1. |
| `design/catalog-list-parallax` | Pages | Integrada na PR #167. Ponta conferida em fc3981d6e. |
| `design/catalog-mobile-comparison` | Pages | Integrada na PR #166. Ponta conferida em 59e79f7e0. |
| `design/central-assinante-v2` | Pages | Integrada na PR #182. Ponta conferida em 3331ebe2a. |
| `design/cinema-menu-default` | Pages | Integrada na PR #165. Ponta conferida em 453b9a9a5. |
| `design/cinema-side-menu` | Pages | Integrada na PR #163. Ponta conferida em a65c0a780. |
| `design/component-audit-v2` | Pages | Integrada na PR #180. Ponta conferida em ba792428c. |
| `design/desktop-parallax` | Pages | Integrada na PR #176. Ponta conferida em ce30e51b8. |
| `design/discovery-30-works` | Pages | Integrada na PR #175. Ponta conferida em 2cdf84e56. |
| `design/hana-dual-frontend` | Pages | Integrada na PR #184. Ponta conferida em 15dcac417. |
| `design/hana-interactive-prototypes` | Pages | Referência do Pages. |
| `design/hana-mobile-parallax` | Pages | Integrada na PR #156. Ponta conferida em 1d64c9243. |
| `design/lab-cards-mobile` | Pages | Integrada na PR #155. Ponta conferida em 8cab805a2. |
| `design/landscape-player-controls` | Pages | Integrada na PR #170. Ponta conferida em 64ba74987. |
| `design/mobile-menu-entry` | Pages | Integrada na PR #164. Ponta conferida em cdb5b9dbc. |
| `design/mobile-player-lab` | Pages | Integrada na PR #169. Ponta conferida em e65d79c14. |
| `design/navigation-components` | Pages | Integrada na PR #179. Ponta conferida em 4b6109e83. |
| `design/novidades-inertia` | Pages | Integrada na PR #181. Ponta conferida em 56267938b. |
| `design/parallax-base-hover` | Pages | Integrada na PR #178. Ponta conferida em b1ca3fcab. |
| `design/player-align-levels` | Pages | Integrada na PR #171. Ponta conferida em 061fc8fab. |
| `design/player-hold-seek` | Pages | Integrada na PR #172. Ponta conferida em cea745b5b. |
| `design/player-rewind-burst` | Pages | Integrada na PR #173. Ponta conferida em f0528c5f5. |
| `design/search-discovery-lab` | Pages | Integrada na PR #174. Ponta conferida em 25b2b353f. |
| `design/season-picker-touch` | Pages | Integrada na PR #183. Ponta conferida em e37958e1d. |
| `design/shared-cinema-menu` | Pages | Integrada na PR #177. Ponta conferida em 3403b1763. |
| `design/thumb-parallax-2x` | Pages | Integrada na PR #159. Ponta conferida em 24df37f4c. |
| `design/v25-work-covers` | Pages | Integrada na PR #158. Ponta conferida em e50d2edaf. |
| `design/work-mobile-lab` | Pages | Integrada na PR #160. Ponta conferida em 39eeede2d. |
| `design/work-rectangular-tabs` | Pages | Integrada na PR #162. Ponta conferida em 8a284847b. |
| `design/work-tab-polish` | Pages | Integrada na PR #161. Ponta conferida em 15ccf0f25. |
| `docs/ep00-foundation-plan` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `docs/fnd-001-foundation-preparation` | main | PR #1 fora do escopo visual. Preservada. |
| `docs/hana-continuity-006` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/hana-pjm-effort` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/hana-s003-authorization` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/hana-s003-close` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/hana-s004-authorization` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/hana-sprint-003-plan` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/s004-v1-planning` | main | Sem commits exclusivos em relação à base comparada. |
| `docs/sprint-001-evidence` | main | Sem commits exclusivos em relação à base comparada. |
| `feat/hana-specialist-boundaries` | main | Sem frontend independente para integrar. Histórico ou trabalho de outra frente. |
| `feat/hana-sprint-planning` | main | Sem commits exclusivos em relação à base comparada. |
| `feat/sprint-001-prototype-inventory` | main | Sem commits exclusivos em relação à base comparada. |
| `main` | main | Aplicação Next.js. Integração independente. |
| `prototipo-v2` | Pages | Integrada na PR #153. Ponta conferida em 3a343fdd5. |
