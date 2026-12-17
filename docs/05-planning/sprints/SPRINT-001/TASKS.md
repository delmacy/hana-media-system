# Tarefas da Sprint 001

Run Orca `run_c67c05beee0f`. [ID-01 · WP-04-01](https://github.com/delmacy/hana-media-system/issues/113) e [UI-01 · WP-02-03](https://github.com/delmacy/hana-media-system/issues/114). As cinco tarefas técnicas foram concluídas pelo coordenador em 17/12. Conferir o [resultado por issue](DELIVERY.md) e as [evidências](TEST_EVIDENCE.md).

| ID | Tarefa Orca | Perfil | Depende de | Resultado |
|---|---|---|---|---|
| ID-01A | task_2d3d2cf612ee | hana-backend-identity | — | Conferir o contrato de expiração da #108 atualizada sobre a main. Somente leitura. Registrar base, ponta, prazos, relógio e casos de fronteira. |
| ID-01B | task_809d900e8da5 | hana-data-relational | ID-01A | Testar no PostgreSQL descartável o instante anterior e o exato vencimento em packages/database/src/identity-sessions.test.ts. Registrar evidência sem skip, incluindo os dois tipos de sessão. |
| UI-01A | task_f2a00630411f | hana-spec-guardian | — | Comparar as rotas PG da referência atual do GitHub Pages com #81 e #82. Somente leitura. Listar SHA, lacunas, divergências e escopo elegível. |
| UI-01B | task_95862426404c | hana-documentation-manager | UI-01A | Atualizar apenas PROTOTYPE_REGISTRY.md e FIGMA_REGISTRY.md em docs/02-design. Rastrear IDs, fontes e divergências. Figma apenas histórico. |
| UI-01C | task_1af028e90208 | hana-qa | UI-01B | Validar inventário, duplicidades, rotas ausentes, classificação e links em apps/web/app/prototype-registry.test.ts. Provar funcionamento sem MCP Figma. |

## Bloqueios iniciais

- ID-01A — A #108 está atrás da main. Reconciliar a base e repetir CI antes da execução.
- UI-01A — Fixar SHA da referência Pages e separar a fatia da #82 das PRs empilhadas antes de iniciar.

Na abertura, os outros três itens aguardavam os predecessores. As dependências foram resolvidas na execução direta do coordenador. Não houve dispatch ou uso de agentes adicionais. A pendência de integração de ID-01 permanece em #113.
