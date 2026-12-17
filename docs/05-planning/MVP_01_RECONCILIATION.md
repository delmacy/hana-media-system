# MVP-01 · Reconciliação do produto

Em 16/12/2026, a referência de entrega foi [main em 505bdba](https://github.com/delmacy/hana-media-system/commit/505bdbae4c36263fe47469e80d274653de7414cf). A [matriz de escopo](SCOPE_COMPARISON.md) registra 27 capacidades parciais, duas sem implementação demonstrada, uma decisão pendente e três fora do MVP. Essas contagens não medem percentual de conclusão.

O próximo resultado comercial verificável é uma jornada com autenticação, oferta, pagamento simulado, concessão de acesso e reprodução, seguida de expiração e negativa de acesso. O [GATE-04](SCOPE_TRACKING.md) continua em andamento. A [PR #74](https://github.com/delmacy/hana-media-system/pull/74) trouxe simulações de pagamento e mídia. Ainda não há evidência de venda real ou homologação da CDN. Nenhum rascunho foi contado como entrega.

## Inventário dos dez rascunhos

Os commits identificam as versões examinadas. Repetir a comparação se a base ou a ponta mudar.

| PR e commit | Base no GitHub | Decisão de planejamento |
|---|---|---|
| [#1](https://github.com/delmacy/hana-media-system/pull/1) `0bd2f21b` | main | Conflitos em cinco documentos. Comparar os quatro modelos de issue ausentes na main com o fluxo atual e avaliar o plano histórico de EP-00 separadamente. Não restaurar instruções antigas por inteiro. |
| [#76](https://github.com/delmacy/hana-media-system/pull/76) `64d276f4` | main | Mock LivePix v2. Só integrar se o contrato for necessário. Conferir também a alteração no mock de pagamento da #109. Não habilitar pagamentos reais. |
| [#78](https://github.com/delmacy/hana-media-system/pull/78) `73b12c9b` | main | Separar a amostra longa opcional dos controles de reprodução. Há quatro conflitos com #82 e com a ponta #87. |
| [#80](https://github.com/delmacy/hana-media-system/pull/80) `64b6b539` | main | Registro histórico. Manter o trabalho visual em GitHub Pages. Preservar a base da #82 até haver substituição validada. |
| [#82](https://github.com/delmacy/hana-media-system/pull/82) `18f66b3a` | #80 | Portar apenas as mudanças necessárias ao player. Revisar o teste de registro, os links e o espaço em branco final de PROTOTYPE_REGISTRY.md. |
| [#84](https://github.com/delmacy/hana-media-system/pull/84) `5e1568da` | #82 | Anéis de progresso são um experimento. Preservar a escolha entre cartões e anéis para decisão visual. |
| [#86](https://github.com/delmacy/hana-media-system/pull/86) `803d66f7` | #84 | Reaproveitar os testes de botões após reconciliar dependências de UI. Preservar a validação de agentes da #110 nos workflows. |
| [#87](https://github.com/delmacy/hana-media-system/pull/87) `92ab9e3f` | #86 | Testar navegação e filtros contra o conjunto integrado, incluindo teclado e telas pequenas. |
| [#108](https://github.com/delmacy/hana-media-system/pull/108) `365f3ffa` | main | Primeira candidata. Atualizar a base e repetir o CI com PostgreSQL. Os tempos já constam como aprovados no documento da própria PR. |
| [#109](https://github.com/delmacy/hana-media-system/pull/109) `ce7ba4d7` | #108 | As 22 mudanças de arquivo misturam responsabilidades. Separar validação administrativa, pagamentos, ofertas, fila, biblioteca e notificações. Sem checks vinculados na consulta. Corrigir a linha vazia final de commercial-offers.ts. |

## Por que as duas frentes precisam de testes diferentes

**Identidade.** A #108 cobre 90 dias de inatividade e 180 dias absolutos para consumidor e 8 horas para administrador. Ver o [contrato em revisão](https://github.com/delmacy/hana-media-system/blob/365f3ffa626e731a630cac07692e85524b49b45a/docs/03-engineering/IDENTITY_AND_ACCESS.md). A consulta de autorização da #109 já rejeita sessões expiradas e revogadas. O teste atual revoga o papel do usuário. Falta provar a negativa com o papel ainda válido e a própria sessão inválida.

**Player.** A simulação `git merge-tree --write-tree --name-only 73b12c9b 18f66b3a` apontou conflitos em `universal-player.tsx`, `playback.css`, `playback.test.ts` e `consumer-flows.spec.ts`. A comparação da #78 com a #87 repetiu os quatro conflitos. Excluir a base #80 na simulação `git merge-tree --write-tree --name-only --merge-base=64b6b539 505bdba 92ab9e3f` conflitou em COMPONENT_REGISTRY.md e FIGMA_REGISTRY.md. O teste de protótipos da #82 lê o registro histórico. O MCP do Figma não é necessário. Essas simulações não alteraram as branches.

## Fila de execução proposta

Cada item é uma entrega separada. O coordenador confirma o SHA vigente, permissões, dependências, orçamento, caminhos e testes no [pacote de trabalho](WORK_PACKET_TEMPLATE.md) antes de despachar. Para mudanças de produto, uma worktree por pacote de escrita, no máximo dois executores e um servidor local. As prioridades não autorizam merge, mudança de produto ou implantação automática.

| Ordem e dono | Dependência | Entrega e critério de aceite |
|---|---|---|
| ID-01 · Identidade (AGT-007) | #108 atualizada contra a main | Verificar limites com relógio controlado. Aceitar imediatamente antes e negar no instante exato do vencimento. Registrar o teste PostgreSQL executado sem skip. |
| ID-02 · hana-data-relational | ID-01 e autorização da #109 em base isolada | Em admin-access.test.ts, manter MFA, papel e recurso válidos. Demonstrar controle positivo e negativa por expiração. |
| ID-03 · hana-data-relational | ID-02 | Demonstrar negativa por revogação da sessão antes de expirar, sem revogar o papel. |
| PAY-01 · Processamento financeiro (AGT-007) | Contrato de pagamento simulado e ID-01 | Provar que repetir o mesmo evento verificado não duplica o efeito financeiro. Sem chamar fornecedor real. |
| PAY-02 · hana-data-relational | PAY-01 e política aprovada | Provar que valor divergente não gera concessão e que a transação é revertida em falha. |
| UI-01 · hana-spec-guardian | Rotas de protótipos atuais | Reconciliar o teste de inventário e os dois registros com GitHub Pages. Verificar links e ausência de dependência operacional de Figma. |
| UI-02 · hana-frontend-player | UI-01 | Preservar controles, bloqueio acessível e playlist da #82. Testar teclado e larguras de 390, 800 e 1440 px. |
| UI-03 · hana-frontend-player | UI-02 | Incorporar a amostra opcional da #78 com atribuição, seleção, legendas e intervalos de bytes. Provar que a rota de desenvolvimento fica indisponível em produção. |
| QA-01 · hana-qa | ID-03, PAY-02 e playback autorizado | Executar a jornada WP-04-09 com fixtures, provar concessão após confirmação e negativa após expiração. Não declarar GATE-04 aceito antes da evidência completa. |

### Roteamento dos pacotes

Verificar os perfis disponíveis no SHA de execução. Com a [separação da PR #112](https://github.com/delmacy/hana-media-system/pull/112), ID-01 usa `hana-backend-identity` e PAY-01 usa `hana-backend-payments`. Se a base ainda não tiver esses perfis, revalidar o pacote antes de despachar. Não reusar uma atribuição genérica.

Os testes ID-02 e ID-03 ficam em `packages/database/src/admin-access.test.ts`, sob responsabilidade de Dados. Autorização define os cenários e QA verifica as evidências, ambos em leitura. Em PAY-01 o gateway só fornece o evento normalizado e verificado. Reservar ajustes de adaptador e de persistência em tarefas separadas. PAY-02 valida a transação em SQL. Não dividir a atomicidade da operação financeira.

## Medição da revisão paralela

Run Orca `run_18e566fd5ba5`. Ambas as tarefas começaram às 22h47min11s de Brasília, na mesma worktree e somente em leitura. Não houve nova tentativa. O coordenador comparou os achados com o código e corrigiu a interpretação sobre os prazos em #108.

| Especialista | Tarefa | Duração aproximada | Entrada | Entrada em cache | Saída |
|---|---|---:|---:|---:|---:|
| Identidade | `task_5474b8e90573` | 92 s | 296.846 | 254.699 | 4.294 |
| Player | `task_4fc29c6b4bff` | 156 s | 466.407 | 406.298 | 6.621 |

Tempo até os dois resultados de aproximadamente 156 s. Os contadores acumulados das duas sessões Codex registraram 102.256 tokens de entrada fora do cache e 10.915 de saída. Cache é parte da entrada. Esses dados não medem cobrança, quota restante ou ganho de velocidade frente a uma execução sequencial. Para reduzir repetição, a próxima revisão deve receber uma lista curta de arquivos e diffs relevantes por SHA.

Os especialistas não executaram testes funcionais das branches. A validação das evidências do painel e os checks desta mudança documental são separados dos testes de produto dos rascunhos.
