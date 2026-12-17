# HANA Media System — Payment Architecture

**ID:** ARQ-09
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de engenharia consolidada. Políticas comerciais pendentes, provedor, custos e contratos externos sujeitos a decisão e homologação.
**Referências:** [Business Model](../01-product/BUSINESS_MODEL.md), [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Backend Architecture](BACKEND_ARCHITECTURE.md), [Data Architecture](DATA_ARCHITECTURE.md), [Identity and Access](IDENTITY_AND_ACCESS.md), [Channel Gateway](CHANNEL_GATEWAY.md), [Media Architecture](MEDIA_ARCHITECTURE.md), [Screen Specifications](../02-design/SCREEN_SPECIFICATIONS.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md).

## 1. Objetivo e invariantes

Construir núcleo comercial/financeiro próprio, desacoplado do fornecedor de checkout e cobrança. O provedor é fonte dos fatos externos de cobrança/liquidação confirmados; HANA é autoridade interna sobre ofertas, contratos, assinatura e entitlement, com fatos reconciliados. Checkout, pagamento, assinatura, direito de acesso e autorização de playback são conceitos distintos. Nenhum callback de browser, mensagem, flag client-side, captura de tela ou evento não verificado concede acesso. Oferta publicada versionada; alteração comercial não modifica silenciosamente contratos existentes. Não armazenar PAN, CVV ou credenciais de cartão; preferir checkout hospedado pelo fornecedor e tokenização quando aplicável. Não prometer ausência de obrigações PCI, fiscais ou legais pela escolha do checkout.

MVP: Single Pass Doramas, Commercial Manager, contratação, recorrência conforme fornecedor homologado, histórico de transações, cancelamento, regularização, conciliação, taxas e estornos quando disponíveis, concessão/revogação de entitlement, suporte operacional básico. Dashboard analítico, ERP/contabilidade completa, preços por IA, campanhas avançadas, planos anuais/familiares, afiliados e marketplace são posteriores. Hostinger, PostgreSQL, NestJS modular, worker e adapters conforme arquitetura. Mocks em DEV/CI antes de contratação de provedor. Nenhum fornecedor definitivo selecionado.

## 2. Modelo comercial canônico

| Grupo | Código | Quantidade | Preço inicial em centavos BRL | Disponibilidade MVP |
|---|---|---|---:|---|
| Single | HANA_PASS_01 | 1 | 990 | ativo, Doramas |
| Duo | HANA_PASS_02 | 2 | 1790 | indisponível |
| Triple | HANA_PASS_03 | 3 | 2190 | indisponível |
| Full | HANA_PASS_FULL | integral | 2499 | indisponível |

Quatro grupos/preços aprovados em BUSINESS_MODEL; preço não comprova viabilidade. Apenas Single no lançamento. Progressão proposta 1/2/3/4+ universos ativos libera Single/Duo/Triple/Full respectivamente; regras finais de elegibilidade e valor adicional antes da expansão. Passes parciais selecionam universos distintos e elegíveis, não SKU por combinação. Full abrange universos premium conforme condições e direitos, política de novos universos e transição pendente. Não implementar seleção multiuniverso complexa antes de necessidade; modelo preserva distinção. Ficha pública e descoberta autorizada independem de contratação; política de mídia integral gratuita ainda pendente.

Entidades e IDs preservados de DATA_ARCHITECTURE: ENT-COM-001 PassGroup, ENT-COM-002 OfferVersion, ENT-COM-003 OfferUniverseEligibility, ENT-COM-004 ProviderOfferMapping; ENT-BIL-001 CheckoutIntent, ENT-BIL-002 Subscription, ENT-BIL-003 SubscriptionUniverse, ENT-BIL-004 SubscriptionEvent, ENT-BIL-005 PaymentTransaction, ENT-BIL-006 PaymentFee, ENT-BIL-007 ReconciliationRecord; ENT-ACC-004 Entitlement, ENT-ACC-005 PlaybackSession. Identidades internas UUID, dinheiro inteiro unidade mínima ou numeric exato, moeda explícita, sem float. Não fazer booleano premium em Account a autoridade.

## 3. Arquitetura e serviços

```mermaid
flowchart TD
 BO[Commercial Manager] --> C[CS-06 Commercial]
 FO[HANA Web Checkout] --> S[CS-07 Subscription]
 C --> S
 S --> P[CS-09 Payment Integration]
 P --> G[PaymentProvider adapter]
 G --> EX[Hosted checkout / provider]
 EX -->|Webhook| IN[(Durable inbox)]
 IN --> W[Worker / Reconciliation]
 W --> P
 P --> TX[Transactional coordination]
 TX --> S
 TX --> E[CS-08 Entitlement]
 TX --> O[(Outbox / Audit)]
 E --> PB[CS-10 Playback authorization]
 O --> N[CS-15 Notifications]
```

Preservar SVC-CS06-001 OfferService, SVC-CS07-001 SubscriptionService, SVC-CS08-001 EntitlementService, SVC-CS09-001 PaymentEventService, SVC-CS09-002 ReconciliationService, UC-CS07-001 ApplyVerifiedPayment, JOB-CS09-001, EVT-CS09-001, EVT-CS07-001, EVT-CS08-001. Propostas de componentes complementares, não novos CS/microsserviços:
| ID proposto | Componente | Responsabilidade |
|---|---|---|
| PAY-001 | OfferVersionManager | Validar e versionar condições |
| PAY-002 | ProviderOfferSynchronizer | Sincronizar mapeamentos externos |
| PAY-003 | CheckoutOrchestrator | Intenção, contexto e checkout |
| PAY-004 | PaymentProviderAdapter | Contrato de fornecedor |
| PAY-005 | FinancialWebhookReceiver | Verificação e inbox |
| PAY-006 | PaymentEventProcessor | Aplicar fatos e transições |
| PAY-007 | SubscriptionLifecycleManager | Vigência, cancelamento, regularização |
| PAY-008 | EntitlementCoordinator | Concessões e revogações transacionais |
| PAY-009 | FinancialReconciliation | Divergência, consulta e resolução |
| PAY-010 | PaymentMockAdapter | Simulador determinístico |

CS-09 possui fatos financeiros, CS-07 contratos, CS-06 ofertas, CS-08 direitos. Casos de uso coordenam transações entre módulos proprietários. Não copiar regras em bots, frontend ou worker. Não criar biblioteca universal de pagamentos para outros projetos como condição MVP.

## 4. HANA Commercial Manager

PG-108, BLK-116 OfferManager, CARD-005 PassCard, ELM-015 PriceDisplay, componentes compartilhados de formulário/tabela/auditoria. Administrador autorizado consulta PassGroup e OfferVersion; configura nome, quantidade ou modalidade integral, preço, moeda, periodicidade, elegibilidade, vigência, disponibilidade. Validar dados, preview antes/depois, efeito em novas vendas vs contratos atuais, motivo e auditoria. Publicação de oferta exige configuração comercial válida e mapeamento externo consistente quando aplicável. Não precificar automaticamente por capacidade de pagamento ou comportamento.

Fluxo: draft -> validated -> sync_pending -> published/active -> retired (proposta); falha de sincronização mantém rascunho/estado bloqueado, oferta anterior válida não alterada indevidamente. OfferVersion imutável em termos contratuais após publicação; corrigir por nova versão e eventual fluxo contratual específico. Não desativar cobrança recorrente externa de contratos antigos só porque oferta saiu de novas vendas. ProviderOfferMapping por versão/namespace e estado de sincronização; fornecedor pode exigir novo plano/produto, não presumir edição segura de preço. Configuração interna só se torna vendável após evidência de consistência. Reconciliar criação remota com falha local, não criar plano duplicado cegamente. Ativação programada usa timezone e período de vigência, valida novamente. Desativar novas contratações não revoga entitlement existente. Nome exibido atual pode diferir de snapshot contratual; preservar o que cliente aceitou.

Mudança de preço/benefícios de contrato vigente depende de condições legais/contratuais, comunicação/consentimento quando aplicável, política aprovada, operação própria e sincronização. Não migrar assinaturas automaticamente em lote por edição de preço. Não vender oferta mais cara sem benefício adicional real. Preço do CARD-005 e checkout vem do backend, não constante. UI não permite editar fatos de pagamento, impor acesso arbitrário ou ocultar condições de cancelamento.

## 5. PaymentProvider — contrato de integração

Interface conceitual, não API final:
- capabilities(): hostedCheckout, recurringCard, recurringPix/mandate, oneTimePix, offerMapping, cancellationTiming, refunds, disputeEvents, settlementReports, sandbox etc.;
- ensureOfferMapping(offerVersion, operationRef);
- createCheckout(intent, returnContext) -> provider ref, URL/descriptor e validade;
- getPayment(providerRef), getSubscription(providerRef), listTransactions/querySettlement quando suportado;
- requestCancellation(subscriptionRef, timing, operationRef);
- requestRefund(transactionRef, amount, operationRef) apenas se política/permissão aprovada;
- verifyAndNormalizeWebhook(rawRequest) -> verified normalized events;
- reconcile(reference, since/cursor).

Nem todos fornecedores oferecem mesmos recursos. Capabilities explícitas e operações unsupported; não fingir recorrência Pix quando fornecedor só oferece cobrança manual mensal. Adaptadores encapsulam SDK/API, autenticação e status externos, timeouts, retries seguros, rate limits, erros tipados invalid/unauthorized/unsupported/transient/permanent/uncertain. Idempotency key externa quando suportada; persistir intenção e reconciliar resultado incerto antes de tentar novamente. Sem secrets, token de pagamento ou dados brutos de cartão no frontend/logs. Provider namespaces (conta comercial, ambiente), IDs externos como referência, não identidade canônica.

## 6. Seleção do fornecedor

Candidatos Hotmart (referência inicial), Asaas, Mercado Pago e alternativas compatíveis. Não há ranking, tarifas ou capacidades confirmadas nesta revisão. Comparação e evidências antes de contratação:

Para teste de contrato, `LivePixPaymentMock` reproduz solicitações avulsas (`amount` em centavos, `currency`, `redirectUrl` -> `data.reference`/`data.redirectUrl`), detalhes (`id`, `proof`, `reference`, `amount`, `currency`, `createdAt`) e webhook (`userId`, `clientId`, `event: new`, `resource.id/reference/type`). Confere app/usuário/referência e os detalhes consultados; deduplica por `resource.id`. A API pública documenta OAuth2, validação de `clientId` e idempotência; seu webhook descrito não especifica assinatura criptográfica. O mock não reproduz OAuth, não chama LivePix e não inventa assinatura. Ele cobre pagamento único e não comprova recorrência, termos, taxas, elegibilidade ou suitability de LivePix para o HANA. Referência: [documentação oficial LivePix API v2](https://docs.livepix.gg/api).
| Critério | Pergunta/gate |
|---|---|
| Elegibilidade | Aceita atividade, titularidade, CPF/CNPJ e conteúdo licenciado nas condições reais? |
| Recorrência | Cartão, Pix Automático/recorrente se disponível, mandato, retries, cancelamento e reativação? |
| Checkout | Hospedado, mobile, acessibilidade, retorno seguro, identificação de referência HANA? |
| Versionamento | Criar/retirar ofertas, preservar contratos antigos, mapear preço e vigência? |
| Eventos | Autenticidade verificável, eventos de cobrança/estorno/disputa e reconciliação? |
| Custo | Taxa percentual + fixa, recorrência, saque, estorno, antecipação, chargeback, tributos? |
| Caixa | Prazo de liquidação, reservas, bloqueios e relatórios de saldo/repasse? |
| Operação | Sandbox, idempotência, limites, suporte, exportação, cancelamento e migração? |
| Conformidade | Proteção de dados, requisitos contratuais e políticas do canal? |

Verificar documentação oficial, contrato e preços atuais; comparar com ticket R$9,90 e perfis de pagamento reais. Não assumir Pix Automático suportado em todos produtos ou disponível a qualquer pessoa física. Migração de fornecedor não implica portabilidade de cartões, tokens ou mandatos; pode exigir recontratação/consentimento. Adapter reduz acoplamento, não elimina dependência comercial. Não implementar múltiplos gateways de produção inicialmente; escolher um após teste sandbox e validação econômica.

## 7. Jornada de checkout

1. Visitante explora catálogo público autorizado -> autenticação HANA -> escolher oferta publicada e universo elegível (Doramas no MVP).
2. Backend valida sessão, oferta/versão/periodicidade, condições apresentadas e seleção, existência de assinatura ou checkout em curso conforme regra; cria CheckoutIntent com conta, versão, snapshot/valor/moeda, correlationId, idempotency key e status.
3. Adapter cria/reutiliza checkout hospedado. Persistir referência externa e URL/descriptor de validade limitada; destino interno validado. Se chamada externa falhar ambiguamente, reconciliar antes de recriar. Usuário não altera valor/offerVersion pelo frontend.
4. Exibir pagamento pendente; retorno de checkout é apenas sinal de navegação, não prova de pagamento.
5. Backend recebe evento autenticado e/ou confirma por API do fornecedor. Validar merchant namespace, referência, conta/intenção, status efetivo, montante, moeda, versão/ciclo e event semantics. Dados divergentes entram em reconciliação, sem conceder acesso.
6. Transação interna: fato financeiro, assinatura, entitlement, outbox e auditoria quando aplicáveis. Confirmar acesso somente após commit válido.
7. PG-019 CheckoutStatus consulta estado real do backend com polling limitado/backoff; UX para pendente, recusado, expirado e confirmado, não criar cobrança nova por refresh. PG-010 SubscriptionSummary/PassSelector, retorno seguro à obra e revalidação de acesso.

Contratação explícita com preço, periodicidade, renovação, conteúdo incluído, restrições, cancelamento e condições. Registrar versão de termos/aceite quando pertinente, data e contexto mínimo; política jurídica a validar. Checkout iniciado em canal externo deve obedecer regras daquele canal, não redirecionar para contornar pagamento obrigatório. HANA não coleta dados completos de cartão.

## 8. Ciclo de vida da assinatura

Eixos distintos: estado do contrato, período vigente, estado de renovação, fato financeiro e entitlement. Status conceituais de DATA_ARCHITECTURE pending/active/past_due/canceled/expired/suspended; cancel_at_period_end representa cancelamento de renovação mantendo período quando permitido; não confundir cancelada com perda imediata de direito. Nomes finais e transições em BUSINESS_RULES/STATE_MACHINES.

| Evento | Transição conceitual | Acesso |
|---|---|---|
| checkout criado | pending | não concede |
| pagamento inicial confirmado | active + vigência válida | concede conforme oferta/direitos |
| renovação confirmada | estender/atualizar período | mantém/renova direito |
| renovação pendente/recusada | past_due ou estado de cobrança separado | período já pago preservado conforme contrato; carência pendente |
| cancelar renovação | cancel_at_period_end ou equivalente externo confirmado | até fim contratado se aplicável |
| fim da vigência | expired/ineffective | negar novas autorizações sem outra concessão válida |
| pagamento regularizado | active após confirmação/reconciliação | restaurar conforme novo período |
| estorno/chargeback | fato financeiro compensatório + revisão de efeito contratual | regra pendente, não manter indevidamente nem revogar outras origens |
| suspensão autorizada | suspended com motivo/audit | conforme política, impedir novas autorizações quando aplicável |

Períodos [start,end), timezone e calendário conforme cobrança; mês não é sempre 30 dias. Usar período confirmado/contratado e semântica do provedor, não somar 30 dias cegamente nem renovar duas vezes por webhook duplicado. Trial, carência, cobrança parcial, prorrata e regras de estorno não aprovados. Proposta de trabalho para MVP: sem carência automática até regra definida, preservar período pago quando permitido, acesso novo só após confirmação; NÃO ativar como política comercial definitiva sem aprovação. Falha de comunicação não muda estado financeiro. Expiração verificada no ato da autorização, independentemente de cron.

## 9. Alterações, cancelamento e regularização

Regras comerciais propostas em BUSINESS_MODEL: upgrade durante vigência, downgrade e troca de universos na próxima renovação, histórico preservado, Full com novos universos conforme condições. MVP de universo único não exige implementar toda flexibilidade agora. Definir política de cobrança/prorrata, calendário, seleção, consentimento, compatibilidade do provedor e conflitos antes de ativar. Não codificar mudança de benefício sem cobrança/consentimento aplicável. Usar operação versionada, estado pending até confirmação quando necessário.

Cancelamento: ação acessível ao assinante; registrar solicitação, idempotency key, timing desejado e referência externa; solicitar cancelamento ao provedor, confirmar estado e comunicar resultado real. Se resposta incerta, mostrar pendente e reconciliar, não afirmar sucesso antes de confirmação. Não dificultar cancelamento deliberadamente; informar próximo vencimento e fim do acesso conforme contrato e regras aplicáveis. Se fornecedor cancelar externamente, importar fato verificado. Não confundir cancelamento da renovação com estorno. Reativação respeita possibilidade do fornecedor, novo aceite/checkout se necessário, não reutilizar mandato revogado. Preservar biblioteca, identidade e progresso conforme retenção. Estornos, chargebacks e direito de arrependimento/obrigações aplicáveis exigem política validada antes da produção; não definir prazos legais neste documento. Reembolso parcial e disputa não implicam automaticamente a mesma transição do reembolso integral. Ações de operador com motivo e trilha de auditoria; não editar transação confirmada em formulário genérico.

## 10. Webhooks, processamento financeiro e integridade

O `PaymentMock` usa em testes o envelope de notificação real documentado pelo Mercado Pago (`id`, `live_mode`, `type`, `date_created`, `user_id`, `api_version`, `action`, `data.id`) e sua forma `x-signature`, com recursos e segredo inteiramente sintéticos para simular verificação, valor/moeda, duplicidade e replay. O exemplo serve como fixture de contrato de um candidato; Mercado Pago não está selecionado, a assinatura local não reproduz a validação oficial e o evento mock não constitui confirmação de pagamento real. Ao selecionar gateway, criar adapter e fixtures específicos conforme seus schemas, assinatura e consulta autenticada. Referência oficial do formato: [notificações de pagamento](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/payment-notifications).

Rota proposta /api/webhooks/payment (ou /api/webhooks/payment/:provider quando necessário), HTTPS, autenticação/assinatura conforme fornecedor, raw body se requerido, verificação de configuração distinta de evento. Verificar origem, schema, limites e replay conforme capacidade. Quando evento não fornece comprovação suficiente, tratar como sinal e consultar API autenticada antes de qualquer efeito. Persistir InboxEvent antes de ACK; rejeitar evento inválido sem efeito. Eventos múltiplos, duplicados, fora de ordem e recebidos com atraso. Deduplicação de envelope por provider/merchant/event ID, e de efeito financeiro por referência de transação/ciclo/tipo/identificador conforme semântica; dois eventos diferentes podem representar o mesmo pagamento.

UC-CS07-001 ApplyVerifiedPayment:
- worker/handler obtém evento e fato verificado, correlaciona intent/assinatura/conta/versão e valor/moeda;
- trava agregado ou usa controle otimista e constraints; em transação curta aplica transição válida, grava PaymentTransaction e SubscriptionEvent, atualiza Subscription e Entitlement, registra outbox e audit; marca processamento conforme mecanismo transacional;
- commit integral; efeitos externos posteriores pelo worker, idempotentes;
- retry/reconciliação em falha transitória, revisão em inconsistência; não manter lock enquanto consulta provedor.

Não usar timestamp de chegada para ordenar fatos. Priorizar estado efetivo e identificador de ciclo, sequência/versão do provedor quando disponível, consulta autorizada para resolver divergência. Nunca reativar acesso com confirmação antiga que já foi estornada/revogada sem reconciliar. Reprocessamento deve sobreviver ao crash antes/depois do commit; at least once, não prometer exactly once. PaymentTransaction append-oriented para fatos confirmados, estorno/disputa/ajuste referenciando original; observações pendentes podem ter status atualizado conforme contrato, sem reescrever fato financeiro confirmado. Taxa desconhecida não é zero. Não armazenar payload sensível indiscriminadamente.

## 11. Entitlement e autorização

Entitlement tem conta, universo, origem rastreável, vigência, estado e revogação. Assinatura/seleção determinam origem conforme versão contratada e regras; grants sobrepostos legítimos podem coexistir. Revogar uma origem não revoga outras. Não depender de notificação enviada para conceder direito; alteração crítica coordenada na transação financeira. Acesso a obra associada a universo exige política de direitos/território/canal e publicação válida, além da concessão efetiva. Checkout pendente, item salvo ou sessão autenticada não substituem entitlement. Conteúdo público/promoção exige política explícita; não inventar free trial. Verificar validade temporal a cada nova autorização/renovação de playback. Tokens CDN já emitidos podem sobreviver até TTL, conforme MEDIA_ARCHITECTURE; não prometer revogação instantânea. Mudança de universo preserva histórico e respeita contratos anteriores. Limite aprovado de até 3 reproduções simultâneas por conta, sem limite rígido de dispositivos cadastrados. Contagem e troca de tela permanecem a definir. Pagamento de um usuário nunca concede acesso a conta errada por e-mail/telefone não verificado.

## 12. Conciliação e operação financeira

JOB-CS09-001 consulta eventos pendentes, referências incertas, pagamentos sem vínculo, divergências de status, valores/moeda, ciclos, estornos/disputas, taxas e liquidações quando API/relatório permitir. Rodar periodicamente e sob demanda autorizada, com cursor, janela sobreposta/dedupe, limites e checkpoints. Frequência a medir. Não conciliar por nome ou valor isolados; correspondência por referências confiáveis. ReconciliationRecord registra esperado/observado, fonte/data, motivo, estado, resolução e ator. Fila de exceções: unmatched, duplicate, amount_mismatch, stale_event, provider_unavailable, settlement_discrepancy, orphan_checkout (propostas). Ações: consultar novamente, reprocessar evento verificado, corrigir vínculo com prova e autorização, iniciar compensação pelo fluxo próprio; não botão "marcar pago" sem evidência. Histórico de ajustes, autorização Finance Operator, auditoria, segregação de função proporcional à equipe.

Distinguir valor bruto confirmado, taxa, valor líquido informado, estorno/chargeback, valor a receber, data de previsão e liquidação efetiva. Faturamento, receita reconhecida, caixa e saldo do provedor não são sinônimos. PG-110 Ledger operacional não é escrituração contábil nem ERP; não calcular lucro a partir apenas de pagamento menos taxa. Exportação CSV conforme necessidade, escopo autorizado, escaping contra formula injection, PII minimizada. Integridade de saldo/repasse depende do relatório do fornecedor e conciliação, não inventar dados.

## 13. Backoffice e Front Office

| Página | Composição canônica | Responsabilidade |
|---|---|---|
| PG-010 | BLK-025 PassSelector, CARD-005, BLK-026 SubscriptionSummary, CARD-009 | oferta e assinatura |
| PG-019 | BLK-027 CheckoutStatus | retorno pendente/confirmado/recusado |
| PG-108 | BLK-116 OfferManager, CARD-005, BLK-104 FormPanel | Commercial Manager |
| PG-109 | BLK-117 SubscriptionTable, BLK-103 DataTable, CARD-009 | consulta e operações autorizadas |
| PG-110 | BLK-118 TransactionLedger, BLK-119 ReconciliationPanel, CARD-010 | financeiro e conciliação |
| PG-112 | BLK-121 JobMonitor, BLK-122 AuditLog | erros e auditoria |

Preservar IDs de COMPONENT_REGISTRY, compor componentes em páginas. Estados loading/empty/error/pending/expired/blocked, explicação e recuperação, confirmação de ação sensível e acessibilidade. Não exibir sucesso por retorno de browser. Não mostrar ofertas futuras como compráveis. Exibir período vigente, status de renovação e fim de acesso separadamente. Tabela financeira com filtros período/status/referência/provedor, paginação e totais somente de escopo definido, valores exatos, moeda e taxa desconhecida identificada. Nenhum gráfico BI obrigatório no MVP. Comercial e financeiro são parte do núcleo aprovado, não dashboard pós-MVP.

## 14. Contratos API e segurança

Endpoints conceituais /api/v1:
- GET /commercial/offers (somente ofertas elegíveis/publicadas para consumidor)
- POST /subscriptions/checkout (sessão, oferta, seleção e idempotency)
- GET /me/subscription, GET /me/checkouts/:id (escopo da conta)
- POST /me/subscription/cancel, POST /me/subscription/reactivate (conforme capacidade e regras)
- GET /admin/offers, POST /admin/offers/versions, POST /admin/offers/versions/:id/publish
- GET /admin/subscriptions, GET /admin/financial/transactions
- GET /admin/financial/reconciliation, POST /admin/financial/reconciliation/:id/reprocess
- POST /admin/financial/refunds (somente se política e autorização implementadas).
Rotas e contratos finais em API_CONTRACTS. Separar DTOs de domínio/fornecedor, erros tipados, validação de valor no servidor, accountId derivado da sessão, proteção IDOR, CSRF, rate limit e idempotency. Webhook rota fora /api/v1, secret e verificação por fornecedor. Checkout URL HTTPS de host permitido, return URL interna validada, state/nonce conforme mecanismo. Não logar PAN/CVV, tokens, PII desnecessária ou segredos. MFA admin/reauth e menor privilégio para mudança comercial, reprocessamento e estorno. LGPD, retenção e conformidade fiscal/consumerista em SECURITY/OPERATIONS/BUSINESS_RULES com validação adequada. Não considerar checkout terceirizado garantia de conformidade.

## 15. Pagamentos por canal

Web/PWA HANA é canal comercial de referência, checkout hospedado se aprovado. WhatsApp encaminha a fluxos permitidos e comunica estados operacionais conforme templates/consentimento; mensagem não confirma pagamento. Telegram Bot/Mini App: vendas de bens e serviços digitais dentro do ambiente sujeitas a regras Telegram Stars vigentes; não implementar checkout externo interno para contornar política. Acesso a assinatura contratada independentemente fora do Telegram e comunicação/gerenciamento devem ser avaliados conforme política oficial, não presumir autorização automática. Se fluxo comercial incompatível, limitar capacidade daquele canal ou implementar alternativa oficialmente permitida após decisão; não ativar pagamento sem homologação. Não selecionar Stars como meio padrão sem aprovação. Ver ARQ-08. Referências a validar: https://core.telegram.org/bots/payments-stars ; https://developers.facebook.com/docs/whatsapp/ . Políticas atuais não verificadas neste documento.

## 16. Payment Simulator e ambientes

DEV/CI: PaymentMockAdapter determinístico, checkout simulado em área restrita, sem cobrança real. Casos de sucesso, pending, recusa, expiração, renovação, cancelamento, estorno integral/parcial, chargeback, duplicata e evento fora de ordem, divergência valor/moeda, timeout após criação externa, falha de sincronização de oferta, atraso de liquidação, taxa desconhecida, indisponibilidade. Relógio controlável e fixtures sintéticas; gerar envelopes assinados com chaves de teste quando pertinente. Exercitar inbox, worker, transação, entitlement e auditoria reais; não setar premium por botão de mock ou bypass de autenticação. Operador de teste pode emitir evento simulado, não mutar diretamente fatos de produção. Não expor simulador em produção, fail closed para adapter mock habilitado. Staging inicial mock isolado; depois sandbox de fornecedor, credenciais/merchant/URLs separados; piloto real controlado somente autorizado e após regras. CI sem dados reais, cartões reais ou segredos produtivos.

## 17. FinOps e viabilidade do Single Pass

Preço inicial R$9,90 aprovado, margem precisa validação. Medir custo de pagamento percentual + fixo por cobrança, impacto de tentativas/estornos/disputas, prazo de liquidação/reservas, custo audiovisual, mensagens, royalties/licenças, tributos e operação. Fórmula ilustrativa para uma cobrança confirmada: valor após taxa = preço - preço * taxa percentual - taxa fixa; margem de contribuição subtrai ainda demais custos variáveis pertinentes. Taxa hipotética 5% + R$0,50 sobre R$9,90 -> R$8,905 antes de arredondamento do fornecedor, aproximadamente R$8,90–8,91; não cotação ou lucro. Taxa fixa pesa proporcionalmente mais no ticket baixo. Verificar política real de arredondamento, estornos e tributos. Não precificar supondo que toda venda terá mesma taxa, mesma hora de consumo ou liquidação imediata. Avaliar receita/custos por coorte e cenários de heavy users, não extrapolar de preço sozinho. MRR, churn, CAC, LTV e dashboards são evolução; registrar fatos essenciais agora. Alertas de divergência, falha de cobrança, backlog e custos; sem BI avançado.

## 18. Testes, homologação e gates

Unitários: oferta/elegibilidade/versão, valores exatos, transições, vigência, concessões/revogação, condições pendentes não ativadas. Integração PostgreSQL: criação concorrente de checkout, idempotência de eventos/efeitos, concorrência de renovação e cancelamento, atomicidade PaymentTransaction+Subscription+Entitlement+Outbox, crash antes/depois do commit, grants sobrepostos e expiração sem cron, revisão de divergências. Contratos: adapter mock/sandbox, autenticidade de webhook, códigos/erros/capacidades, sem confirmação por browser. UI: preço correto e oferta desativada, loading/error/pending, cancelar e recuperar, estados financeiros distintos, autorização de operador. E2E: login -> oferta -> checkout mock -> fato verificado -> entitlement -> playback -> renovação/recusa/cancelamento/expiração -> revogação -> regularização; dados de progresso preservados. Negativos: evento falso, valor errado, duplicata, evento antigo após estorno, conta divergente, acesso sem direito, operação admin sem permissão, tentativa de mock produção, token/log sensível.

Staging real: verificar elegibilidade/contrato e documentação atual, checkout hospedado, webhook e consulta, recorrência efetivamente suportada, cancelamento/estorno, testes de tarifa e relatórios, conciliação, fluxo de recuperação, proteção de dados, regras de canal. Não considerar mock comprovação de integração. Gate comercial: provedor homologado, política de cobrança/carência/cancelamento/estorno/recuperação e termos definidos, direitos autorizados, margem e caixa avaliados, transações e acesso consistentes, suporte/auditoria/restore testados. Nenhum pagamento real antes de autorização operacional.

## 19. Decisões e sequência

Aprovado: família HANA Pass e preços iniciais, Single Doramas no MVP, Commercial Manager para alterar pacote/valor sem deploy, ofertas versionadas e contratos preservados, gateway desacoplado, entitlement central, mock-first, dashboard pós-MVP. Propostas: PAY IDs, estado de oferta/checkout, contratos/endpoints, checkout hospedado, fluxos de conciliação, política provisória de não conceder sem confirmação e não carência automática, ferramentas e testes. Pendentes: fornecedor e tarifas reais, CPF/CNPJ/elegibilidade, cartão/Pix e recorrência, política legal e contratual de reajuste, prorrata, troca/downgrade/upgrade, carência, inadimplência, cancelamento/estorno/disputa/reativação, períodos e limites, conteúdo gratuito, Full, pagamento permitido por canal, retenção e prazos de liquidação. Resolver antes das fatias correspondentes e registrar BUSINESS_RULES/API_CONTRACTS. EP-00 mocks/contratos; EP-04 comercial/financeiro/entitlement; EP-05 sandbox e fornecedor real; EP-06/07 homologação e lançamento. Nenhuma conta comercial, checkout, cobrança, credencial, integração ou teste foi criado por este documento.
