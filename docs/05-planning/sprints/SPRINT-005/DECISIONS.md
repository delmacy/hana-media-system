# S005-v1 · #138 · Piloto aprovado em 17/12/2026

## Ordem, responsáveis e limites aprovados

Minutos acumulados de agentes, inclusive trabalho paralelo. Uma sprint, um servidor, até dois executores Codex, quatro itens liberados contando os ativos. Worktree isolada por pacote, locks de arquivos e integração serial. Cada dependência exige evidência na base integrada.

| Nó | Responsável e entrega | Depende de | Min |
|---|---|---|---:|
| G0 | Coordenação e Guardião validam o piloto, base, pacotes e regras | Aprovação única | 30 |
| 01 | API congela contrato e exemplos | G0 | 20 |
| 02 | Identidade resolve sessão de consumidor e testa rejeições | 01 | 35 |
| 03 | Dados relacionais consultam vigência em PostgreSQL e testam isolamento | 01 | 45 |
| 04 | Entitlements aplica a regra de vigência e testa limites | 03 | 30 |
| 05 | API integra rota, erros, testes HTTP e demonstração | 02, 04 | 50 |
| 06 | QA independente reproduz a demonstração e regressões | 05 | 15 |
| 07 | Segurança revisa autenticação, isolamento e exposição | 05 | 15 |
| G1 | Guardião, coordenação, revalidações e fechamento | Transversal, fecha após 06 e 07 | 30 |
| R | Reserva exclusiva de correções | Por incidente validado | 60 |
| **Total** | **180 implementação + 90 governança e revisão + 60 correções** | | **330** |

G1 é consumido ao longo da sprint. Reservar 5 min para fechamento. Repetições de QA e segurança saem de G1. Sem transferir sobras. A 004 consumiu 141 de 465 min, dos quais 24 de 25 min do Guardião. O teto novo é um limite aprovado, não uma estimativa de duração nem saldo herdado.

### Arquivos previstos por especialidade

Os 11 caminhos abaixo passaram pela função permitted de scripts/agent-scopes.mjs. Isso não valida pacotes completos, locks ou a implementação. Onde há pares, incluir o arquivo .ts e o respectivo .test.ts.

- 01 · hana-backend-api — `packages/contracts/src/my-pass.ts` e `docs/03-engineering/API_CONTRACTS.md`.
- 02 · hana-backend-identity — par `apps/api/src/session-consumer`.
- 03 · hana-data-relational — par `packages/database/src/entitlement-status` e `packages/database/src/index.ts`.
- 04 · hana-backend-entitlements — par `apps/api/src/entitlement-status`.
- 05 · hana-backend-api — `apps/api/src/main.ts` e par `apps/api/src/http/my-pass`.
- 06, 07 e Guardião apenas verificam. Qualquer edição volta ao dono do arquivo. G0 trata documentação e controles operacionais em PR separado, com proprietário e caminhos de governança conferidos antes da escrita. Nunca dar aos executores permissão para editar os próprios controles.

## Uma decisão do PO por sprint

A 004 exigia outra autorização depois da primeira tentativa. Aumentar attempts sozinho deixa sem resposta quem valida a correção, quem paga pelo retrabalho e em qual versão as provas valem. Para a 005, delegar a decisão técnica ao Guardião e a liberação ao coordenador. A fila continua sem retentativa cega. O PO mantém as decisões de produto, risco e orçamento.

1. **G0 antes do produto.** Versionar S005-v1 em docs/05-planning/backlog, regras temporárias, limites e testes de governança em PR próprio. Separar prontidão de aceite. Antes da execução, verificar requisitos, dependências integradas, proprietário, caminhos, orçamento e teste previsto. Exigir código e testes executados somente depois. Se o mecanismo atual não impuser os limites, usar registro supervisionado e conferência manual do coordenador e Guardião a cada liberação. Sem controle verificável, bloquear.
2. **Registrar uma vez.** Vincular autorização, versão, nó original, base, head, causa, evidência, dono, arquivos, critério de aceite, teste de regressão, tentativas e minutos. Recalcular dependências com a main atual. Um BLOCKED antigo só muda com prova da integração. Para relatório inválido, pedir uma reemissão pelo autor por achado e SHA, sem alterar código ou inventar veredito. Usar ID e veredito no assunto e uma linha `HANA_GIT baseSha headSha` no corpo com os hashes reais.
3. **Corrigir sem interromper o PO.** Até uma execução inicial e duas correções por nó de implementação, com nova validação independente por correção. Máximo de 15 min por correção por nó, até 60 no conjunto. O coordenador reserva saldo antes de liberar, desconta tempo real e devolve apenas o não usado à mesma reserva. Identificador único por sprint, nó e rodada. Impedir dupla reserva concorrente. Nova issue, PR, SHA ou divisão de tarefa não reinicia contadores.
4. **Preservar responsabilidades.** Correção conjunta reserva todos os donos de uma vez e consome uma rodada de cada nó afetado. Exigir reprodução, teste que falha antes e passa depois e preservação dos critérios. Permitir ajustar fixture obsoleta com prova de cobertura equivalente. Permitir fechar uma brecha já coberta pelo requisito de isolamento. Incidente real, novo privilégio ou mudança de requisito sai da delegação.
5. **Revalidar sem pedir voto.** Mudança de SHA invalida pareceres afetados. Repetir QA e segurança uma vez por parecer afetado no novo SHA, dentro de G1. Não aumentar modelo ou esforço automaticamente. Não liberar merge com CI pendente ou vermelho, parecer vencido, conflito, escopo excedido ou evidência ausente. Conferir os checks obrigatórios de cada PR e da main após integração. Para o PR final de produto exigir QA e segurança no candidato exato antes do merge. Confirmar o resultado integrado antes de fechar.
6. **Parar com critério.** Escalar ao PO se mudar escopo, contrato aprovado, risco ou orçamento, faltar saldo, houver duas tentativas sem progresso material ou for necessária R3. Progresso exige evidência nova de redução do defeito. Se faltar evidência, primeiro bloquear e tentar recuperá-la dentro dos limites. Agrupar exceções compatíveis em uma decisão com custo e recomendação. Suspender imediatamente em caso de risco real. Nunca dispensar CI, testes, revisão ou controles de segurança.
7. **Encerrar.** Registrar custos por nó e causa, correções, interrupções técnicas do PO, resultados e pendências. Meta de zero pedidos rotineiros e no máximo uma interrupção técnica no piloto. Revisar o processo se ultrapassar essa meta. Encerrar a delegação no fechamento ou interrupção da 005. Sem início automático da 006.


## Operação

Aplicar conferência supervisionada, registro local de reservas e validação por pacote. O DAG descreve dependências lógicas. Para 06/07 usar o candidato de 05 testado em CI antes do merge. A base de revisão é o commit exato do candidato. O simulador é um teste de decisão com entradas sintéticas. Execute `node simulacao.cjs` nesta pasta.
