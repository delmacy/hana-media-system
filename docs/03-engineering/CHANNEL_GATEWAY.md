# HANA Media System — Channel Gateway

**ID:** ARQ-08
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de engenharia; capacidades e políticas dos provedores a homologar antes da produção.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Backend Architecture](BACKEND_ARCHITECTURE.md), [Data Architecture](DATA_ARCHITECTURE.md), [Identity and Access](IDENTITY_AND_ACCESS.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Deployment](../04-infrastructure/DEPLOYMENT.md).

## 1. Objetivo e escopo

WhatsApp e Telegram são canais de entrada, autenticação, navegação e comunicação do HANA; não são sistemas independentes de catálogo, assinatura ou identidade. Um único backend possui regras de negócio e persistência. Web/PWA oferece a experiência central; Telegram Mini App reutiliza o frontend, WhatsApp encaminha por links seguros conforme capacidades reais. Não pressupor que WhatsApp execute Mini App equivalente ao Telegram.

MVP: comandos determinísticos de login, continuar, assinatura, acervo, ajuda; vinculação de identidade segura, links internos, notificações operacionais essenciais, webhooks, retries controlados e simuladores. Comandos e nomes são propostas revisáveis. Não implementar atendimento autônomo por IA, campanhas massivas, chatbot complexo, comunidade, Radar editorial ou integração com canais adicionais no MVP. Provedores oficiais pretendidos: WhatsApp Cloud API (Meta), Telegram Bot API. Não assumir cadastro, número, templates ou credenciais aprovados. Telegram Gateway (verificação por telefone) é serviço distinto, opcional e pendente. Respeitar políticas de bens digitais e pagamentos de cada canal; não construir checkout externo dentro do Telegram para contornar regras de Stars. Provedor financeiro a decidir em PAYMENT_ARCHITECTURE.

## 2. Topologia

```mermaid
flowchart TD
  WA[WhatsApp Cloud API] --> RX[Webhook Receiver]
  TG[Telegram Bot API] --> RX
  RX --> V[Provider verification and normalization]
  V --> IN[(Durable inbox)]
  IN --> W[Worker / Command Router]
  W --> U[Shared HANA Use Cases]
  U --> DB[(PostgreSQL)]
  U --> OUT[(Transactional outbox)]
  OUT --> D[Notification Dispatcher]
  D --> A[Channel adapters]
  A --> WA
  A --> TG
  WA -->|secure link| WEB[HANA Web/PWA]
  TG -->|Mini App or secure link| WEB
```

Channel Gateway é módulo de integração interno ao NestJS (CS-16), não serviço adicional obrigatório. API recebe webhooks e responde após persistência durável; worker executa processamento e envio. CS-15 Notification coordena comunicações; CS-01 Identity/CS-02 Authorization, CS-07 Subscription, CS-12 Library, CS-10 Playback e CS-04/14 Catalog/Search são donos das regras. CS-17/18 audit/telemetry mínimos. SVC-CS16-001 ChannelCommandRouter, SVC-CS15-001 NotificationService, JOB-CS16-001 e JOB-CS15-001 conforme BACKEND_ARCHITECTURE. PostgreSQL inbox/outbox/jobs, sem broker adicional. Não chamar HTTP entre módulos internos.

## 3. Componentes de engenharia

IDs de gateway abaixo são propostas de inventário, não novos CS ou containers:
| ID | Componente | Responsabilidade |
|---|---|---|
| CHG-001 | WebhookReceiver | Entrada HTTPS, limites, verificação por provedor |
| CHG-002 | ChannelEventNormalizer | Converter evento externo em contrato interno |
| CHG-003 | ChannelIdentityResolver | Resolver identidade observada para conta verificada |
| CHG-004 | ChannelCommandRouter | Interpretar comandos, contexto e permissões |
| CHG-005 | ChannelResponseComposer | Montar resposta localizada e ações permitidas |
| CHG-006 | NotificationDispatcher | Escolher canal elegível, enfileirar e acompanhar |
| CHG-007 | WhatsAppAdapter | Cloud API, templates, estados de entrega |
| CHG-008 | TelegramAdapter | Bot API, updates, callbacks, Mini App links |
| CHG-009 | MockChannelAdapter | Eventos e outbox determinísticos de teste |
| CHG-010 | ChannelReconciliation | Falhas ambíguas, entrega, retry e suporte |

Cada componente tem contrato, erros, capacidades, testes e dependências explícitos. Componentes não armazenam regras comerciais paralelas. Gateway não concede entitlement ou identidade por simples recebimento de mensagem. Configuração de runtime validada, sem mock silencioso em produção.

## 4. Portas e contratos de eventos

Porta conceitual ChannelProvider (não contrato final):
- verifyWebhook(requestContext, rawBody) -> verified event envelope ou rejeição;
- normalizeEvent(verifiedEnvelope) -> ChannelEvent[] (um webhook pode conter vários eventos);
- sendMessage(command) -> providerMessageRef e acceptance status;
- queryDelivery(ref) -> status quando suportado;
- getCapabilities() -> tipos de mensagem, templates, callbacks, links, delivery receipts etc.

Verificação de handshake/configuração distinta de eventos. Nem todo provedor oferece consulta de entrega ou idempotency key; capabilities e erros tipados (invalid, unauthorized, unsupported, rate_limited, transient, permanent, uncertain). Adaptadores encapsulam diferenças sem fingir equivalência. Nunca devolver provider secret a frontend.

```typescript
type ChannelEvent = {
  id: string;
  schemaVersion: 1;
  channel: "whatsapp" | "telegram";
  providerNamespace: string;
  providerEventId: string;
  senderExternalId?: string;
  conversationExternalId?: string;
  type: "message" | "command" | "callback" | "delivery_status";
  command?: string;
  text?: string;
  occurredAt?: string;
  receivedAt: string;
  correlationId: string;
};
```

Exemplo conceitual; discriminated union final por tipo, validar schema, limites e contexto. Sender e conversation distintos (Telegram user/chat; WhatsApp sender/phone namespace). Eventos de entrega não são comandos. Callback/action ref opaca, prazo e contexto verificados; não confiar em payload como autorização. Identidade observada somente após validação do webhook, associação a accountId via CS-01. Não aceitar accountId, role, entitlement ou telefone declarado como prova. Dados brutos minimizados, retenção e redaction. IDs de evento específicos por provedor; dedupe por namespace e evento/efeito, inclusive eventos múltiplos na mesma requisição.

## 5. Webhooks e recebimento confiável

Rotas propostas /api/webhooks/whatsapp e /api/webhooks/telegram, HTTPS pelo Traefik, independentes de /api/v1. GET de verificação Meta quando exigido, verify token armazenado secret; POST autenticado conforme documentação vigente (ex.: assinatura HMAC do raw body com app secret no WhatsApp; secret token de webhook no Telegram). Verificação de setup não autentica todos POSTs. Comparação segura, corpo original preservado quando exigido, limites de tamanho, método/content type, rate limit e schema. Não registrar secrets ou raw body indiscriminadamente. Credenciais específicas por ambiente.

Fluxo: receber -> validar origem e formato -> persistir evento(s) em InboxEvent ENT-INT-001 com unicidade provider/namespace/event ID -> confirmar recepção no protocolo apropriado -> worker processa -> registra estado/resultado. Retornar erro quando persistência falhar para permitir retry conforme provedor; eventos inválidos não geram efeitos. Não bloquear webhook por chamadas longas a terceiros. Duplicatas reconhecidas sem executar login/envio duas vezes. Mensagens fora de ordem, callbacks antigos e eventos de status não podem invalidar estado novo sem regra. Eventos não suportados ignorados/registrados de forma segura. Backpressure, fila persistente, timeout, retries limitados e dead-letter/revisão.

## 6. Roteador determinístico de comandos

Comandos iniciais propostos:
| ID | WhatsApp | Telegram | Caso de uso |
|---|---|---|---|
| CMD-001 | logar | /logar | Solicitar desafio/login HANA |
| CMD-002 | continuar | /continuar | Retomar consumo via destino seguro |
| CMD-003 | assinatura | /assinatura | Consultar estado ou acessar gerenciamento permitido |
| CMD-004 | acervo | /acervo | Abrir catálogo HANA |
| CMD-005 | ajuda | /ajuda | Exibir ações disponíveis e suporte |
| CMD-006 | vincular | /vincular | Iniciar vínculo explícito se habilitado |

Telegram /start e /help podem mapear para onboarding/ajuda; parâmetros de deep link opacos e validados, sem dados pessoais ou token durável. Comandos em PT-BR, normalização case/whitespace e aliases explicitamente cadastrados; Telegram command entities e menção ao bot tratadas conforme contexto. Não interpretar texto arbitrário como autorização para ação sensível. Sem LLM no roteamento inicial; mensagens desconhecidas recebem orientação curta ou caminho de suporte, sem disparar sequência infinita.

Router identifica canal e conversa privada permitida -> resolve identidade -> verifica pré-condições -> chama caso de uso compartilhado -> compõe resposta -> outbox. Não retornar detalhes privados em grupos. Para continuar/assinatura, identidade verificada e política de exposição mínima; se não vinculada, oferecer login/vinculação segura. Link de continuar aponta para rota HANA, nunca URL Bunny ou token de mídia; playback revalida sessão/direitos. /acervo pode apontar catálogo público se política permitir. Comando assinatura informa estado verificado com parcimônia e direciona a área de gerenciamento permitida pelo canal; não confirma pagamento com texto ou clique. Não permitir comando de admin, alteração de preço, publicação ou recuperação automática irrestrita pelos bots.

## 7. Fluxos de identidade e navegação

Login iniciado no canal: comando privado -> evento autenticado -> CS-01 cria challenge de uso único com purpose e identidade observada -> resposta autorizada com magic link -> confirmação no site (preview GET não consome) -> troca atômica -> sessão HANA. Login iniciado no site: desafio e envio por canal elegível; WhatsApp OTP via método/template permitido, Telegram bot não pode enviar por telefone arbitrário; Telegram Gateway por telefone somente se posteriormente aprovado/homologado. Novo usuário e conta existente diferenciados por política de identidade; não fundir contas por nome/número reciclado. Vínculo exige sessão HANA e prova independente de nova identidade; ver ARQ-07.

Telegram Mini App: bot/menu/link configurado para frontend HTTPS; enviar initData bruto ao backend e verificar assinatura/auth_date/contexto/replay conforme referência oficial. initDataUnsafe não autoriza. Conta Telegram não prova telefone. Usar mesma API, biblioteca, assinatura e progresso. Platform adapter detecta fullscreen, back, viewport, safe areas e capacidade; fallback web se permitido. WhatsApp: links HTTPS para rotas HANA e, quando suportadas, ações/botões/templates oficiais; não presumir controle sobre WebView, cookies, fullscreen ou interface do aplicativo. Navegação retorna a destino interno allowlisted; evitar open redirects, tokens em referrer/logs e links de longa duração. Não enviar tokens administrativos ou de mídia.

## 8. WhatsApp Cloud API

Adapter oficial Meta, configuração de Business Portfolio/app/phone number ID, token e permissões apropriadas, webhook e templates conforme elegibilidade atual. Número dedicado recomendado, não assumir coexistência com app existente nem aprovação de conta CPF. DEV mock; staging número oficial de teste ou número dedicado de homologação; produção somente após cadastro e revisão das exigências aplicáveis. Tokens com menor privilégio, armazenamento seguro, rotação e monitoramento de expiração. Versão da Graph API fixada e política de upgrade.

Distinguir mensagem de serviço em janela permitida, template de autenticação, utility e marketing conforme classificação vigente; não presumir que todo comando/resposta seja gratuito ou que mensagem de renovação possa ser enviada fora da janela sem template. Respeitar opt-in, opt-out, bloqueios, qualidade do número, limites de envio, aprovação e idioma de templates. Revalidar janela, categorias, tarifação e políticas oficiais antes de homologar; não fixar tarifa ou limite de destinatários no domínio. Mensagens operacionais iniciadas pela empresa só quando permitidas; suprimir campanha não autorizada. Não usar bibliotecas de automação não oficial como substituição silenciosa.

Webhook pode conter mensagens, status e outros eventos; mapear cada entrada com namespace do número/conta. Estados de entrega podem incluir accepted/sent/delivered/read/failed conforme observável; não confundir aceitação com entrega ou leitura. Não presumir recibo de leitura sempre disponível. Erros de template, credencial, número, limite e bloqueio tratados distintamente; retry apenas quando permitido. Não insistir em destinatário que bloqueou/opt-out. OTP não deve ser enviado novamente automaticamente após expiração. Custos por categoria, país/mercado e regras vigentes devem ser verificados e medidos antes de lançamento.

## 9. Telegram Bot API

Bot oficial separado por ambiente, token secreto, webhook HTTPS com secret_token conforme Bot API; verificar header apropriado, namespace do bot e deduplicar update_id. Long polling pode ser ferramenta local de teste, não executar simultaneamente com webhook ativo no mesmo bot. Atualizações e tipos suportados explicitamente configurados. Mensagens em conversa privada para desafios e dados de conta; não inferir identidade por username ou chat ID. Callback query validada, resposta tempestiva quando necessária, sem executar ação duplicada. Tratar bot bloqueado, chat indisponível, rate limit/retry_after, erro transitório e permissão insuficiente.

Bot normalmente depende de interação/autorização prévia do usuário; não assume possibilidade de iniciar conversa por número informado. Não tratar resposta sendMessage como leitura ou entrega comprovada, quando API não expõe esse estado. Deep links e menu Mini App oficiais, URLs e domínios validados. Digital goods/services vendidos em bot/Mini App sujeitos às regras Telegram Stars; não usar links de checkout externo para contornar política. Acesso a assinatura independente já contratada e comunicação de gerenciamento precisam ter fluxo validado conforme regras vigentes, sem assumir aprovação automática. Telegram Gateway de OTP, custos e integração separados do Bot API, opção posterior.

## 10. Notification Dispatcher

Categorias MVP: login/desafio solicitado, confirmação de contratação/renovação quando pertinente, falha de pagamento, mudança relevante de assinatura, alteração sensível de identidade/sessão e suporte operacional. Não enviar marketing, recomendações automáticas, conteúdo novo ou Radar de demanda como obrigação MVP. A publicação de um episódio não implica disparo a toda base de usuários.

NotificationIntent: id, type, accountRef/verified target, channel preference/eligibility, template key/version/locale, correlation, expiry, dedupe key e parâmetros mínimos. Serviço de domínio registra intenção/outbox no mesmo commit quando efeito necessário. Dispatcher seleciona canal conforme identidade verificada, consentimento, capacidade, janela, template e finalidade. Não fazer fallback de OTP para outro canal sem intenção/consentimento adequado. Falha de notificação não desfaz pagamento confirmado nem concessão de direito; usuário pode consultar estado no HANA. Deduplicar por propósito/evento/target. Não enviar mensagens obsoletas (OTP expirado, estado comercial substituído) sem revalidar. Templates versionados, texto PT-BR claro, acessível, links oficiais e valores/condições atuais do backend. Não enviar URLs de mídia privadas, OTP em logs ou detalhes excessivos de pagamento.

Estados conceituais queued/sending/accepted/delivered/read/failed/unknown/canceled conforme capacidades; status ausente não significa falha. Persistir ChannelMessage ENT-INT-004 com provider reference, direction/status, correlation, timestamp e dados mínimos. Retry exponencial com jitter, limite, retry_after quando informado, dead-letter/revisão. Em timeout de envio com resultado incerto, não repetir automaticamente ações sensíveis sem política de dedupe/reconciliação; provider pode não suportar exactly once. Operação manual autorizada e auditada. Limites de volume/custo, circuit breaker ou suspensão controlada por integração quando necessário, sem afetar autenticação por outro método elegível.

## 11. Simulador local e ambientes

| Ambiente | WhatsApp | Telegram | Dados |
|---|---|---|---|
| DEV | Mock adapter | Mock adapter | fixture sintética e outbox local |
| CI | eventos determinísticos | updates/initData de teste | banco descartável |
| Staging inicial | mock isolado | mock isolado | dados sintéticos |
| Staging integrado | número de teste oficial | bot de teste | credenciais separadas |
| Production | Cloud API homologada ou explicitamente desabilitada | Bot API homologada ou explicitamente desabilitada | dados reais mínimos |

Channel Simulator somente DEV/CI/staging autorizado, injeta eventos normalizados/fixtures no mesmo pipeline, pode também simular envelope/verificação de provedor com chaves de teste. Não usar header mágico ou código universal de login. Outbox mostra mensagens de teste, estado, correlation e tentativas; pode simular accepted/delivered/failed/timeout/duplicate/rate limit, relógio e expiração. Não enviar mensagens reais em CI. Simulador de Mini App usa initData fixture assinada com bot token de teste, não bypass de validação. Testar reset seguro, estado por namespace, múltiplas contas, comandos em grupo rejeitados e conflitos de identidade. Gallery de UI pode visualizar conversas simuladas, não é acesso aos mensageiros reais. Não publicar console de mock em produção. Configuração fail closed.

## 12. Segurança e privacidade

Secrets por ambiente e provedor, TLS, verificação de origem, raw body quando necessário, proteção de replay, limites e idempotência. Não expor token de bot, app secret, challenge, initData bruto ou URLs assinadas em logs, browser ou repositório. Rate limits por identidade, IP/contexto e global, evitando enumeração e abuso de custo. Não coletar contatos, conversas pessoais, localização ou dados desnecessários. Consentimento, finalidade e retenção conforme LGPD e políticas de canal; não definir prazo legal sem validação. Logs estruturados com correlation ID e códigos seguros; payload bruto retido somente se justificado, acesso restrito e prazo definido. Ações administrativas de reprocessamento/mudança de configuração auditadas, roles conforme ARQ-07. Identidade, assinatura e playback verificados nos serviços canônicos. Não autorizar conta por origem declarada do payload. Incidentes: revogar/rotacionar segredo comprometido, pausar canal, revisar eventos e sessões afetados, reconciliar e registrar.

## 13. Observabilidade e custos

MVP operacional: volume recebido/aceito, latência de ACK e processamento, backlog e idade da fila, duplicatas, erros por provedor/código, delivery status quando disponível, falha e expiração de login, custo de envio quando disponível, templates rejeitados, token expiry, opt-out. Não contar aceitação como entrega nem inferir leitura do Telegram. Alertas essenciais, logs e consulta operacional; dashboard avançado POST-MVP. Registrar custo por categoria/canal/mercado e período conforme fatura e regras vigentes; não prometer gratuidade ou preço fixo. Considerar abuso de OTP e impacto na margem do Single Pass. Limitar reenvios e campanhas por política, não impedir recuperação legítima sem alternativa. Priorizar login iniciado pelo usuário quando reduzir fricção e custo, condicionado à política oficial.

## 14. Testes e critérios de homologação

DEV/CI: verificar webhook válido/inválido, múltiplos eventos, duplicata, replay, out-of-order, fila persistente, crash entre persistência/ACK/processamento, comando desconhecido, grupo, callback expirado, identidade inexistente/conflitante, OTP expirado, preview de link, sessão revogada, assinatura pendente, entitlement ausente, template não disponível, opt-out, bot bloqueado, rate limit e timeout ambíguo. Verificar efeito único de negócio, separação de regras, não exposição de secrets, logs e payload minimizado. Testes de contrato dos adapters e mock; produção rejeita mocks habilitados.

Staging: número Meta de teste e bot Telegram separados, webhook HTTPS, validação real, recebimento e envio, templates/aprovação quando necessários, Mini App initData e plataforma real, links e cookies, opt-in/opt-out, falhas, regras de pagamento digital e custo de autenticação. Não confundir homologação técnica com aprovação comercial/política. Gate: comandos essenciais funcionam, identidade segura, respostas permitidas, nenhum bypass de pagamento/direitos, custos e limites verificados, suporte/recuperação e operação documentados. Canal não homologado pode permanecer explicitamente desabilitado se escopo comercial permitir; não simular sucesso em produção.

## 15. Referências e decisões pendentes

Referências oficiais para verificação na implementação:
- Meta WhatsApp Business Platform: https://developers.facebook.com/docs/whatsapp/
- Meta Cloud API: https://developers.facebook.com/docs/whatsapp/cloud-api/
- Telegram Bot API: https://core.telegram.org/bots/api
- Telegram Mini Apps: https://core.telegram.org/bots/webapps
- Telegram Stars payments: https://core.telegram.org/bots/payments-stars

Aprovado: canais WhatsApp/Telegram, gateway comum, mocks iniciais, conta universal, regras de negócio centralizadas, Hostinger + Bunny e deploy incremental. Propostas: IDs CHG/CMD, comandos, estratégia de templates/dispatcher, configuração e nomenclatura, filas e estados. Pendentes: elegibilidade Meta, número/portfólio, templates, bot e domínio, API versions, limites/custos vigentes, consentimentos e recuperação alternativa, escolha de pagamento e fluxo permitido por canal, Telegram Gateway opcional. EP-00 mocks/contratos, EP-04 identidade/canais simulados, EP-05 integração real, EP-06/07 homologação e lançamento. Não há bot, número, webhook, template, credencial ou teste real criado por este documento.
