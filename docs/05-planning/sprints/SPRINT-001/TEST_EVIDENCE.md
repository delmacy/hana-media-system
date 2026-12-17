# Evidências da Sprint 001

Resultados em 17/12/2026. Base comum após [#115](https://github.com/delmacy/hana-media-system/pull/115) · [b4c73338](https://github.com/delmacy/hana-media-system/commit/b4c73338cadb0cdf267b0a59e9455b23239a8098).

| Tarefa | Verificação | Resultado |
|---|---|---|
| ID-01A | Atualização de [#108](https://github.com/delmacy/hana-media-system/pull/108) em [409e132f](https://github.com/delmacy/hana-media-system/commit/409e132fcbde65a3830ef5c64df9e0862c557474). Conferência do contrato e da consulta SQL. | Cinco checks verdes. Comparadores estritos para inatividade, duração máxima e administrador. |
| ID-01B | [b4139fa9](https://github.com/delmacy/hana-media-system/commit/b4139fa943e3e949b4a7b2c60aca1903fa1dbdee) · [Actions 49967090472](https://github.com/delmacy/hana-media-system/actions/runs/49967090472) · [Actions 49967090556](https://github.com/delmacy/hana-media-system/actions/runs/49967090556) | PostgreSQL descartável no job lint-type-test-build. O log de npm test confirma o teste “PostgreSQL enforces idle, absolute and admin limits at the exact millisecond” executado sem skip. |
| UI-01A | [Publicação 8588808117](https://github.com/delmacy/hana-media-system/actions/runs/49711412336/job/153133166191) · [358b4250](https://github.com/delmacy/hana-media-system/commit/358b4250e3ccfc766d1af50996e3a025d7cc32b0) | GET de legacy.html com 34 registros, 34 IDs únicos e leitura do fragmento de URL. Comparação da lista no commit publicado com NAV-001. |
| UI-01B | [778ca94a](https://github.com/delmacy/hana-media-system/commit/778ca94a1e3fcf6f32e06cb999bdfdaea3734013) | Dois registros. 34 IDs canônicos e 42 frames históricos. Sem dependência operacional do MCP. |
| UI-01C | [78089b86](https://github.com/delmacy/hana-media-system/commit/78089b86d9c09305265645847350d3b053e60244) · [Actions 49967514957](https://github.com/delmacy/hana-media-system/actions/runs/49967514957) · [Actions 49967515048](https://github.com/delmacy/hana-media-system/actions/runs/49967515048) | Dois testes locais passaram sem skip. Quatro simulações negativas detectaram ausência, duplicidade, destino incorreto e classe alterada. Cinco checks verdes. |

## Como reproduzir

- Na ponta de identidade, executar o fluxo PR checks com os serviços descartáveis e dados sintéticos. Conferir no log o teste específico. Para cada limite, aceitar a consulta um milissegundo antes e negar no instante exato. Consumidor com 90 dias de inatividade ou 180 dias absolutos. Administração com oito horas.
- Na ponta de UI, executar `node --test apps/web/app/prototype-registry.test.ts` e conferir a publicação separadamente. A suíte não depende de acesso externo.
- A validação de caminhos antes e depois das três tarefas de escrita passou. O coordenador conferiu os resultados. Não houve revisão humana nem homologação visual completa.
