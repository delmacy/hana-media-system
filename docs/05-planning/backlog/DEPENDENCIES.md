# Dependências dos pacotes

Gerado por `node scripts/render-planning.cjs` a partir do [plano](../IMPLEMENTATION_PLAN.md) e da [reconciliação](../MVP_01_RECONCILIATION.md). Atualizar as fontes e regenerar as duas vistas.

Referências expandidas ajudam a localizar impactos. A condição original prevalece para dependências parciais, incrementais, decisões e gates. Não usar esta tabela para disparo automático.

| Pacote | Referências | Condição original |
|---|---|---|
| WP-00-01 | — | GOV-001 e docs aprovados |
| WP-00-02 | WP-00-01 | 00-01 |
| WP-00-03 | WP-00-01, WP-00-02 | 00-01/02 |
| WP-00-04 | WP-00-01, WP-00-02 | 00-01/02 |
| WP-00-05 | WP-00-01, WP-00-06 | 00-01, contratos mínimos 00-06 |
| WP-00-06 | WP-00-01 | 00-01 |
| WP-00-07 | WP-00-01, WP-00-02, WP-00-03, WP-00-04 | 00-01, 00-02/03/04 conforme teste |
| WP-00-08 | WP-00-01, WP-00-05, WP-00-07 | 00-01; incremental 00-05/07 |
| WP-00-09 | WP-00-05, WP-00-06, WP-00-07 | 00-05/06/07 |
| WP-00-10 | WP-00-01, WP-00-02, WP-00-03, WP-00-04, WP-00-05, WP-00-06, WP-00-07, WP-00-08, WP-00-09 | 00-01..09 |
| WP-01-01 | WP-00-05, WP-00-06 | 00-05/06 |
| WP-01-02 | WP-01-01 | 01-01 |
| WP-01-03 | WP-01-01, WP-01-02 | 01-01/02 |
| WP-01-04 | WP-01-02, WP-01-03 | 01-02/03 |
| WP-01-05 | WP-01-02, WP-01-03 | 01-02/03 |
| WP-01-06 | WP-01-03, WP-01-04 | 01-03/04 |
| WP-01-07 | WP-01-06 | 01-06 |
| WP-02-01 | WP-01-04, WP-01-06, WP-01-07 | 01-04/06/07 |
| WP-02-02 | WP-02-01 | 02-01 |
| WP-02-03 | WP-02-02, WP-00-09 | 02-02, 00-09 |
| WP-02-04 | WP-02-01 | 02-01, contrato catálogo |
| WP-02-05 | WP-02-02, WP-02-03 | 02-02/03 |
| WP-02-06 | WP-02-01 | decisão FO-07, 02-01 |
| WP-02-07 | WP-02-01, WP-02-02, WP-02-03, WP-02-04, WP-02-05 | 02-01..05 e fatias EP-03/04 |
| WP-03-01 | WP-00-03, WP-00-04, WP-00-06 | 00-03/04/06 |
| WP-03-02 | WP-03-01 | 03-01 |
| WP-03-03 | WP-03-01, WP-03-02 | 03-01/02 |
| WP-03-04 | WP-03-01, WP-03-02, WP-01-05 | 03-01/02, 01-05 |
| WP-03-05 | WP-03-04, WP-00-09 | 03-04, 00-09 |
| WP-03-06 | WP-03-02, WP-03-04, WP-00-09 | 03-02/04, 00-09 |
| WP-03-07 | WP-03-04, WP-03-06 | 03-04/06 |
| WP-03-08 | WP-03-03, WP-03-07, WP-01-05, WP-01-06 | 03-03/07, 01-05/06 |
| WP-03-09 | WP-03-03, WP-03-06, WP-03-07, WP-03-08, WP-02-03 | 03-03/06/07/08, 02-03 |
| WP-04-01 | WP-00-03, WP-00-05, WP-00-06, WP-00-09 | 00-03/05/06/09 |
| WP-04-02 | WP-04-01, WP-01-05 | 04-01, 01-05 |
| WP-04-03 | WP-00-03, WP-00-06, WP-04-02 | 00-03/06, 04-02 |
| WP-04-04 | WP-04-01, WP-04-03, WP-00-09 | 04-01/03, 00-09 |
| WP-04-05 | WP-04-04, WP-03-02, WP-03-07, WP-02-03 | 04-04, 03-02/07, 02-03 |
| WP-04-06 | WP-04-01, WP-04-05, WP-03-02, WP-02-05 | 04-01/05, 03-02, 02-05 |
| WP-04-07 | WP-04-01, WP-04-04, WP-04-05, WP-00-09 | 04-01/04/05, 00-09 |
| WP-04-08 | WP-04-03, WP-04-04, WP-04-05, WP-04-06, WP-04-07 | 04-03..07 |
| WP-04-09 | WP-04-01, WP-04-02, WP-04-03, WP-04-04, WP-04-05, WP-04-06, WP-04-07, WP-04-08, WP-03-09, WP-02-07 | 04-01..08, 03-09, 02-07 |
| WP-05-01 | WP-00-10 | 00-10, app integrável |
| WP-05-02 | WP-03-09, WP-05-01 | 03-09, 05-01 |
| WP-05-03 | WP-03-05 | 03-05 |
| WP-05-04 | WP-04-07, WP-05-01 | 04-07, 05-01 |
| WP-05-05 | WP-04-07, WP-05-01 | 04-07, 05-01 |
| WP-05-06 | WP-04-09, WP-05-01 | 04-09, 05-01 |
| WP-05-07 | WP-02-07, WP-05-02 | 02-07, 05-02 |
| WP-05-08 | WP-05-01, WP-05-02, WP-05-03, WP-05-04, WP-05-05, WP-05-06, WP-05-07 | 05-01..07 aplicáveis |
| WP-06-01 | WP-05-01 | fatias implementadas, 05-01 |
| WP-06-02 | WP-03-09, WP-04-09 | 03-09/04-09, staging |
| WP-06-03 | — | ambos SGBDs, staging |
| WP-06-04 | WP-05-02, WP-05-04, WP-05-05, WP-05-07 | 05-02/04/05/07 aplicáveis |
| WP-06-05 | WP-05-06 | 05-06, direitos e acervo autorizado |
| WP-06-06 | WP-06-01, WP-06-02, WP-06-03, WP-06-04, WP-06-05, WP-05-08 | 06-01..05 e 05-08 |
| WP-07-01 | — | GATE-06, compra autorizada |
| WP-07-02 | WP-07-01 | 07-01 |
| WP-07-03 | WP-07-02 | 07-02, licenças/contratos |
| WP-07-04 | WP-07-03 | 07-03 |
