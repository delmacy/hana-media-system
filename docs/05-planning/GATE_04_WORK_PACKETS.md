# Pacotes de execução do GATE-04

Base inicial `365f3ff`, dependente do PR #108. Referências [plano](IMPLEMENTATION_PLAN.md), [identidade](../03-engineering/IDENTITY_AND_ACCESS.md), [pagamentos](../03-engineering/PAYMENT_ARCHITECTURE.md), [rastreabilidade](REQUIREMENTS_TRACEABILITY.md). A integração desta branch depende da identidade. Os estados abaixo descrevem o trabalho desta branch.

| Tarefa | Dependências | Escopo e aceite | Estado |
|---|---|---|---|
| G04-A | WP-04-01 / PR #108 | Integrar políticas aprovadas de sessão e continuidade de transferências; CI de identidade | Dependência externa |
| G04-B | G04-A, WP-04-03 | Criar versões de oferta em rascunho com auditoria e revisão concorrente; testar rollback e ausência de venda | Implementado nesta branch, sujeito ao CI |
| G04-C | G04-A, WP-04-02 | MFA, autorização por recurso e suporte com motivo; negar conta comum e sessão expirada | Parcial: avaliação interna de permissões e sessão com prova MFA; fatores, provisionamento e suporte pendentes |
| G04-D | G04-B/C, WP-04-03 | Validar/publicar ofertas e mapear provedor; preservar contratos anteriores | Pendente |
| G04-E | G04-D, WP-04-04 | Checkout mock, inbox verificada e transações idempotentes; confirmar valor/moeda e replay | Parcial: persistência de fatos normalizados e deduplicação; checkout, verificação de entrada e transições pendentes |
| G04-F | G04-E, WP-04-05 | Conceder/revogar acesso em transação e autorizar reprodução com direitos vigentes | Pendente |
| G04-G | G04-F, WP-04-06 | Persistir progresso, salvos e histórico por conta; testar concorrência e isolamento | Parcial: persistência interna com revisão; autorização, API e política de seek pendentes |
| G04-H | G04-A, WP-04-07 | Notificações duráveis com outbox, retry e canais simulados | Parcial: outbox e função de despacho testáveis; composição do worker e canais pendentes |
| G04-I | G04-C/E/F/H, WP-04-08 | Consultas financeiras e operacionais auditadas, reconciliação e métricas mínimas | Pendente |
| G04-J | G04-A até I, WP-04-09 / WP-02-07 | Ligar frontend às APIs; testar login, compra simulada, reprodução, progresso, expiração e negação | Pendente |
| G04-K | G04-A, WP-03-06 / WP-04-02 | Persistir operações de mídia e fila independente do logout; reabrir painel após login | Parcial: fila e progresso persistidos; autorização, transporte e painel pendentes |

O GATE-04 exige jornada comercial com bancos reais e provedor mock. O GATE-02B exige telas integradas. Homologação de fornecedores pertence ao GATE-05. Nenhuma contratação ou publicação produtiva está autorizada.

As funções de persistência desta branch são internas. As rotas futuras devem obter a conta pela sessão e verificar permissões e autorização de reprodução. O despacho de notificações exige resolução de destinatário verificado e template aprovado. A aceitação pelo provedor não comprova entrega. Uma falha após envio e antes de gravar a aceitação pode gerar repetição; a mitigação depende de idempotência do provedor. As transferências persistem estado sem vínculo com a sessão, mas ainda faltam transporte, autorização por recurso e painel.

O avaliador administrativo não cria sessões MFA nem atribui papéis. A prova de MFA deverá ser registrada pela fronteira de identidade após validação do fator aprovado. O inbox financeiro recebe somente fatos de adaptadores autenticados e não concede direitos.
