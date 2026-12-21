# HANA Media System — Identity and Access

**ID:** ARQ-07
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline consolidada de engenharia; parâmetros de segurança e políticas comerciais propostas, a validar antes da implementação correspondente.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [Business Model](../01-product/BUSINESS_MODEL.md), [Backend Architecture](BACKEND_ARCHITECTURE.md), [Data Architecture](DATA_ARCHITECTURE.md), [Media Architecture](MEDIA_ARCHITECTURE.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Navigation Map](../02-design/NAVIGATION_MAP.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md).

## Atualização de implementação · INT-01

O [plano do MVP](../05-planning/MVP_INTEGRACOES_CANAIS.md) estabelece um site de cliente compartilhado pelo navegador, WhatsApp e Mini App Telegram e origem exclusiva do operador. A primeira entrega implementa OTP pela Cloud API, prova do Mini App, vínculo explícito e senha administrativa com TOTP. A [configuração de homologação](../04-infrastructure/IDENTIDADE_CANAIS.md) distingue a implementação atual das propostas e dos fluxos ainda pendentes descritos abaixo.

## 1. Escopo e invariantes

Identidade própria do HANA, autenticação sem senha do consumidor, conta UUID permanente, canais externos como identidades verificadas e meios de entrega de desafios. Um usuário mantém biblioteca, progresso, assinatura e direitos independentemente do canal. Telefone não é PK; posse de número, chat ID informado, checkout ou dado client-side não prova titularidade de conta. Uma sessão autenticada não equivale a assinatura; assinatura não equivale a direito efetivo de uma obra. Acesso exige autorização backend, publicação, direitos de conteúdo e entitlement vigente ou gratuidade explicitamente autorizada. Não compartilhar segredo de fornecedor com browser. Não introduzir IAM distribuído ou provedor de autenticação adicional por antecipação.

Web/PWA prioritários; WhatsApp por link/desafio mediante Cloud API homologada; Telegram por bot e Mini App; TV por vínculo de dispositivo quando homologada. Mocks desde DEV/CI; mesma regra de autenticação, sem bypass em produção. MFA administrativo recomendado como condição de lançamento. Limites de dispositivos, simultaneidade, recuperação e política de gratuidade ainda não aprovados.

## 2. Domínios e contratos

CS-01 Identity: Account, ExternalIdentity, AuthChallenge. CS-02 Authorization: Session, Device, Role, Permission. CS-06/07/09: oferta, assinatura e transação financeira. CS-08 Entitlement: direitos efetivos de conta/universo. CS-10 Playback: sessão/autorização temporária de episódio. CS-15/16 Notification/Integration: meios de envio, recebimento e normalização. CS-17 Audit: ações sensíveis; CS-18 Telemetry: eventos mínimos. Preservar SVC-CS01-001 IdentityChallengeService, SVC-CS01-002 ExternalIdentityService, SVC-CS02-001 SessionService, SVC-CS02-002 AccessPolicyService, SVC-CS08-001 EntitlementService e SVC-CS10-001 PlaybackAuthorizationService. Channel Gateway chama os mesmos casos de uso, não mantém conta paralela.

```mermaid
flowchart TD
 WA[WhatsApp / login link] --> ID[Identity]
 TG[Telegram bot / Mini App] --> ID
 WEB[Web / PWA] --> ID
 TV[TV / device code] --> ID
 ID --> ACC[Account UUID]
 ACC --> SES[Session / Device]
 ACC --> SUB[Subscription]
 SUB --> ENT[Entitlement]
 SES --> AUTH[Playback authorization]
 ENT --> AUTH
 R[Catalog / rights / media] --> AUTH
 AUTH --> CDN[Bunny signed resource]
```

Entidades canônicas em DATA_ARCHITECTURE: ENT-IDN-001 a 005, ENT-ACC-001 a 005, ENT-BIL-002. Account não contém booleano premium como fonte de verdade. ExternalIdentity unique ativa por provider/namespace/subject, vínculo com data/verificação/status. AuthChallenge contém purpose, target, digest, expires_at, attempts, consumed_at e contexto; Device e Session distintos; PlaybackSession distinta de Session de login. Roles/permissions não são passes comerciais. Propriedade de dados por domínio.

## 3. Modelo de autenticação

Passwordless para consumidor por desafio temporário (OTP ou magic link) emitido pelo HANA e enviado por canal verificado/eligível. Telegram Mini App pode usar prova oficial initData validada no servidor. A autenticação e a criação de conta devem ser operações distinguíveis: nova identidade não vinculada pode iniciar cadastro explícito conforme política de risco; nunca localizar conta existente por coincidência de nome, telefone não verificado, Telegram username, dados de checkout ou declaração do cliente.

Fluxo Web: escolher canal disponível e informar identificador quando necessário -> solicitar desafio -> backend valida rate limit/risco -> envia código/link pelo adapter -> verificar prova -> resolver identidade -> criar sessão nova e revogar pré-sessão -> redirecionar a destino interno validado. Resposta inicial neutra, não revelar existência da conta; informação de canal indisponível sem expor identidade alheia. OTP e links não substituem MFA em operações administrativas de alto risco.

## 4. Desafios, OTP e magic links

Parâmetros iniciais para teste, NÃO política comercial/segurança final:
| Parâmetro | Proposta |
|---|---|
| OTP | 6 dígitos aleatórios criptograficamente seguros |
| Validade OTP | 5 min |
| Tentativas | 5 por desafio, mais limites agregados por identidade/IP/contexto |
| Reenvio | intervalo mínimo 60 s, limites por janela e custo |
| Magic link | segredo aleatório >=128 bits de entropia, uso único, validade inicial 5 min |
| Sessão consumidor | 90 dias de inatividade, validade máxima de 180 dias e renovação com uso até o limite absoluto. Política aprovada. |
| Sessão administrativa | 8 horas de validade máxima, com MFA e reautenticação para operações sensíveis. Política aprovada. |

OTP de baixa entropia protegido com digest autenticado por segredo server-side (HMAC ou mecanismo equivalente), contexto/purpose/challengeId, comparação segura; não guardar OTP em texto claro, logs, telemetria ou fixture de produção. Token de alta entropia persistido por digest. Controle atômico de consumo, tentativas e criação de sessão; duas requisições simultâneas não consomem o mesmo desafio duas vezes. Reenvio invalida desafios anteriores conforme política sem resetar limites agregados. Expiração avaliada no instante de verificação, não depender de cron. Desafio vinculado ao propósito e conta/identidade/fluxo correto; login não autoriza vincular canal, alterar número ou recuperar admin.

Magic link: URL HTTPS com segredo temporário, sem PII. GET inicial e previews de mensageiro não consomem token, não criam sessão automaticamente; página de confirmação POST com proteção CSRF/origin adequada e token de uso único. Não carregar scripts/analytics/recursos de terceiros na página de troca; Cache-Control no-store, Referrer-Policy no-referrer, redigir URL nos logs e remover segredo do histórico/URL após troca. Destino pós-login interno allowlisted, sem open redirect. Fluxo iniciado pelo bot pode abrir em outro browser mediante confirmação explícita, sem exigir cookie do dispositivo de origem que não existe; fluxo iniciado pelo site vinculado à intenção/nonce quando compatível, não login CSRF. Nunca aceitar token reutilizado, expirado, de outro propósito ou ambiente.

## 5. WhatsApp

Adapter oficial Cloud API como referência de integração, sujeito a elegibilidade, templates, consentimentos e configuração. Dois fluxos previstos:
- Usuário envia comando logar em conversa com número HANA -> webhook autenticado -> normalização e dedupe -> desafio destinado à identidade WhatsApp observada pelo servidor -> resposta com link temporário conforme política do canal -> confirmação no site -> sessão HANA.
- Usuário acessa site -> informa telefone em formato normalizado E.164 -> seleciona WhatsApp se disponível -> challenge/OTP por mecanismo de autenticação permitido -> verificação backend.

Não confundir mensagem enviada com entregue, nem envio de OTP com verificação. Provedor retorna IDs de comunicação; HANA registra estado e trata erros. Webhook não autentica conta somente porque payload declara telefone; validar origem e mapear identidade de canal conforme contrato. Não assumir que número pessoal existente ou cadastro CPF terá aprovação. Templates, custos, limites e regras atuais em CHANNEL_GATEWAY; usar sandbox/número de teste antes da produção. Se não homologado, não exibir método inoperante. Não pedir acesso ao WhatsApp pessoal, automação não oficial ou leitura de contatos.

## 6. Telegram

Bot: /logar em conversa privada, update verificado -> resolver sender Telegram user ID (não chat ID de grupo ou username) -> desafio vinculado -> link temporário de uso único. Não enviar credenciais em grupo. Se usuário ainda não vinculou bot/conta, fluxo explícito de vinculação/cadastro; não supor que bot possa enviar mensagens para qualquer número/usuário sem interação/permissão. Login por código enviado a número via serviço Telegram Gateway é opção distinta do Bot API, custos/eligibilidade/implementação pendentes; não requisito inicial.

Mini App: enviar Telegram.WebApp.initData bruto ao backend por HTTPS; validar assinatura/hash com algoritmo oficial e chave apropriada, verificar auth_date dentro de janela curta definida, contexto do bot e impedir replay indevido (troca por sessão HANA, nonce/dedupe conforme fluxo). Não confiar em initDataUnsafe, user ID fornecido fora de prova ou username. A prova identifica conta Telegram, não comprova telefone ou conta HANA preexistente por si. Resolver ExternalIdentity; se não vinculada, permitir cadastro ou vinculação explícita com comprovação adicional da conta HANA. Não expor bot token no frontend. Testar WebView/cookies/back, ambientes isolados e payload inválido/antigo. Não presumir disponibilidade de recursos nativos. Referência oficial: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app .

## 7. Vinculação, alteração e recuperação de identidade

Vinculação exige sessão HANA válida e recente/reauth quando sensível + prova independente da nova identidade. Confirmar finalidade e destino; vincular atomicamente, constraint de unicidade ativa; se identidade pertence a outra conta, bloquear e encaminhar resolução segura, nunca mesclar automaticamente históricos/assinaturas. Desvinculação exige reauth e verificação de que resta método de recuperação suficiente; notificar canais anteriores quando legítimo. Não alterar identidade primária por webhook não solicitado.

Telefone reciclado/SIM swap: prova de controle atual de número isoladamente não garante titularidade histórica. Avaliar troca de dispositivo, inatividade e contexto de risco sem fingerprint invasivo. Para recuperação/alteração de número ou contexto de risco, exigir prova adicional (sessão/dispositivo previamente confiável, canal alternativo verificado, passkey/código de recuperação ou processo assistido controlado). Não conceder acesso a conta antiga apenas por novo controle do telefone. Posse do mesmo número e risco desconhecido são limitações que precisam ser tratadas antes da abertura comercial. Se nenhuma prova suficiente disponível, bloquear recuperação automática; suporte não pode sobrescrever identidade baseado só em recibo, nome, print ou alegação. O responsável do produto aprovou recuperação por e-mail verificado. O cadastro de e-mail é opcional e recomendado. Sem e-mail verificado, orientar a vinculação enquanto houver sessão válida; recuperação alternativa e escalonamento seguro permanecem a definir. Notificar alterações sensíveis, revogar sessões comprometidas e registrar auditoria; não excluir histórico/assinatura por falha de autenticação. Proteger PII de recuperação e evitar coleta excessiva de documentos. Nenhuma promessa de recuperação em toda situação.

## 8. Sessões e dispositivos

Preferência inicial: sessão opaca server-side persistida no PostgreSQL, token aleatório >=128 bits de entropia e digest, cookies HttpOnly/Secure/SameSite apropriado, TLS, escopo de domínio/path mínimo; considerar prefixo __Host- quando compatível. Não usar localStorage para token de autenticação. A expiração da sessão administrativa impede novas operações até nova autenticação. Uploads e downloads já autorizados podem concluir com autorizações específicas por recurso e prazo próprio. Jobs de processamento continuam no servidor. Revogação por segurança deve impedir novas autorizações e interromper transferências quando o provedor permitir. Cookies cross-site/WebView exigem análise de CSRF, contexto e compatibilidade; se necessário, definir mecanismo alternativo seguro, não afrouxar proteção genericamente. Sessão nova após autenticação e mudança de privilégio, rotação, idle e absolute expiry, revogação server-side imediata para novas requisições, limpeza de cache e cookies no logout. Reautenticação para vínculo, recuperação, MFA, cancelamento/alterações sensíveis conforme risco. Consultar sessão/role atuais; não confiar em JWT longo contendo autorização obsoleta. Rate limit, CSRF (token e/ou verificação origin conforme fluxo), XSS/CSP e proteção de sessão conforme SECURITY.

Device: registro lógico rotulável, plataforma, last_seen; não ID de hardware obrigatório, IP não identifica pessoa, reinstalação/browser diferente pode gerar novo registro. PG-011 mostra dispositivos e sessões, última atividade aproximada e ação revogar; não exibir IP/dados pessoais desnecessários. Dispositivo reconhecido não é prova suficiente de identidade por si. Revogar uma sessão ou todas mediante autorização; revogação de device afeta sessões vinculadas conforme política; separar logout local de logout global. PWA e Mini App podem manter cookies/contextos diferentes, não prometer sessão compartilhada automaticamente.

Decisão aprovada pelo responsável do produto: até 3 reproduções simultâneas por conta, incluindo TV, celular e notebook. Não aplicar limite rígido de dispositivos cadastrados. Sessões de login e reproduções simultâneas são contadas separadamente. A interface deve permitir consultar e revogar sessões. O produto deve manter o usuário conectado em dispositivos habituais por períodos longos, com nova autenticação ocasional e quando houver risco ou revogação, seguindo a experiência de uso da Netflix. Os prazos técnicos de inatividade e validade máxima permanecem a definir. A Netflix não publica um prazo fixo de sessão. Expiração de dispositivos e tratamento detalhado da troca de tela permanecem a definir.

### Continuidade de transferências autorizadas

O logout ou a expiração da sessão administrativa não cancela uploads ou downloads em andamento. A operação mantém seu identificador e estado persistidos, independentemente da sessão de login. Ao entrar novamente, um administrador autorizado consulta a fila e vê o progresso e o resultado das operações. A transferência usa a autorização específica do recurso enquanto válida. Novas autorizações ou renovações exigem sessão válida e permissão atual. Revogação explícita por segurança segue as capacidades do provedor.

## 9. Vinculação de TV/dispositivo (condicional à homologação)

Dispositivo inicia fluxo -> recebe device secret de alta entropia e user code curto com expiração -> exibe código/QR contendo apenas URL oficial e referência de confirmação -> consumidor autenticado abre site/celular, confere dispositivo/contexto e confirma -> backend vincula autorização a esse fluxo específico -> dispositivo consulta com device secret e recebe sessão uma única vez -> expira desafio. Não colocar token de sessão no QR, não autenticar automaticamente por escanear. Rate limit de tentativa e polling, intervalo proposto >=5s com backoff, validade proposta 5–10min, cancelar/expirar, negar dupla troca. User code não é suficiente para resgatar sessão no dispositivo, device secret não é exibido. Prevenir phishing/consentimento enganoso e troca de dispositivo; mostrar destino verificável. Capacidade de navegador/TV e suporte a cookies/player condicionam release. Não criar app nativo ou device flow universal por antecipação.

## 10. Authorization e papéis administrativos

RBAC por ação e recurso, menor privilégio, deny by default. Autenticação de operador não concede administração. Separar papéis administrativos das concessões comerciais; mesma base de identidade pode servir usuário/admin, mas sessão administrativa exige garantia de autenticação adequada, reauth e controles próprios. Proposta inicial de papéis:
| Papel | Responsabilidades | Restrições |
|---|---|---|
| Owner / Admin | governança, roles, configurações e operações autorizadas | MFA, auditoria, reauth para ações críticas |
| Catalog Editor | ficha, metadados, episódios | sem aprovar pagamento ou direitos por conta própria |
| Media Operator | lote, upload, retry, validação técnica | sem publicar irrestritamente ou alterar oferta |
| Curator / Publisher | curadoria, planos e publicação com rights check | sem contornar QC/direitos |
| Commercial Manager | versionar passes, ofertas e condições | sem alterar fatos financeiros |
| Finance Operator | consulta, conciliação, reprocessamento autorizado | sem marcar pagamento falso ou editar valor confirmado |
| Support Operator | consulta mínima, auxílio de recuperação/revogação conforme política | sem ler tokens, OTP ou assumir conta |
| Analyst / Viewer | leitura autorizada de dados operacionais | sem mutações; analytics avançado POST-MVP |

Papéis propostos, combinação por pessoa no MVP possível sem relaxar permissão por ação. Separação de funções proporcional à equipe; ações sensíveis (grant/revoke role, alterar preço, suspender conteúdo, recuperação de conta, reprocessamento financeiro) exigem motivo/audit, reauth e aprovação adicional se política determinar. Não implementar workflow de aprovação duplo para cada CRUD sem necessidade. MFA administrativo com passkey/WebAuthn ou TOTP e recuperação segura como alternativas a validar; não depender apenas de OTP via mensageiro. Bootstrap primeiro admin por procedimento controlado fora de seeds públicos; sem senha padrão, segredo no Git ou cadastro admin aberto. Service accounts de jobs/integrations com privilégios mínimos e credenciais distintas. Não disponibilizar impersonation irrestrito.

## 11. Entitlement e autorização de reprodução

UC-CS10-001 AuthorizePlayback consulta: sessão válida -> account status -> estado editorial/publicação -> asset ativo validado -> ContentRights vigentes para escopo/território/canal -> entitlement válido para universo associado ou gratuidade explicitamente configurada -> limite de reprodução se aprovado -> emitir autorização temporária escopada a recurso. Qualquer falha crítica: negar sem fallback público. Biblioteca/salvo/progresso/checkout não concedem direito. Assinatura cancelada pode permanecer válida até término contratado; carência, estorno, downgrade/troca de universo e Full pendentes de PAYMENT_ARCHITECTURE e regras comerciais. Entitlement é independente e pode ter origens sobrepostas válidas; revogar uma origem não revoga outras. Vigência [from,to), revalidada na autorização mesmo que job atrasado. Não codificar política de limite ou preço como constante dispersa.

PlaybackSession: referência conta/dispositivo/sessão/episódio, authorized_at, expiry, last_seen, revoke; coordenação de simultaneidade por lease/heartbeat e transação/lock por conta quando regra definida, evitando duas solicitações concorrentes ultrapassarem limite. TTL de lease não equivale a TTL do token CDN. Não encerrar por falha momentânea sem grace técnica definida. Alternativas quando limite atingido: avisar, permitir encerrar sessão anterior com confirmação ou aguardar expiração; política a aprovar. Token CDN temporário proposta 10–30 min conforme MEDIA_ARCHITECTURE, renovar só após revalidação. Revogação de sessão/entitlement impede novas autorizações, não garante invalidação instantânea de URL já emitida. Testar playlist/segments/originals/fallbacks protegidos. Não prometer proteção absoluta contra compartilhamento/cópia.

## 12. Segurança, abuso e privacidade

Rate limits combinados por fluxo, conta/identificador normalizado, origem/IP e volume global, com limites de custo por canal; não depender só de IP (NAT/móvel), nem bloquear conta permanentemente a partir de tentativa de terceiro. Respostas neutras e tempos razoavelmente uniformes para reduzir enumeração. Controle de tentativas persistente/atômico, replay, autenticação de webhooks conforme fornecedor, TLS, secrets segregados, proteção CSRF/XSS e headers. Log de sucesso/falha com correlation ID, razão técnica não sensível e contexto minimizado; não registrar token, OTP, initData bruto ou conteúdo de mensagem sem finalidade. Alertas de abuso e troca de identidade; não coletar geolocalização precisa ou fingerprint invasivo para impedir compartilhamento. Política de risco e retenção LGPD a detalhar em SECURITY, com direitos de titular e tratamento de incidentes. Proteger recuperação e suporte tanto quanto login. Telemetria não é autoridade de identidade.

## 13. Frontend e contratos

PG-007 Login (BLK-021 AuthPanel, INP-007 OTPInput), PG-008 Vinculação (BLK-022 LinkDevicePanel), PG-009 Conta (BLK-023 AccountPanel), PG-011 Dispositivos (BLK-024 DeviceSessionList), PG-010 Assinatura, PG-004 Player (OVL-004 AccessGate). TPL-004 AuthShell, TPL-001 ConsumerShell. Estados: solicitando, aguardando, reenviar disponível, código inválido/expirado, bloqueio temporário, canal indisponível, confirmação, sessão expirada, recuperação necessária. Feedback acessível sem mostrar conta alheia. UI preserva destino interno, nunca decide acesso. Não mostrar métodos indisponíveis ou futuros.

Endpoints conceituais /api/v1: POST /auth/challenges; POST /auth/verify; POST /auth/link; POST /auth/telegram/exchange; POST /auth/logout; GET /me; GET /me/sessions; DELETE /me/sessions/:id; POST /me/identities/link/challenge; POST /me/identities/link/confirm; POST /playback/authorizations. Device flow condicional: initiate/confirm/poll/exchange. Nomes e DTOs finais em API_CONTRACTS; validação, autorização, erro estruturado sem PII, limite de corpo, idempotência onde aplicável. Webhooks por provider em /api/webhooks; não aceitar chamadas públicas de simulação em produção.

## 14. Mocks, testes e gates

DEV/CI: simuladores WhatsApp/Telegram e outbox de teste, códigos de desafio reais do ambiente não produtivo, fixtures initData assinadas com chave de teste, relógio controlável, PostgreSQL descartável. Simular entrega, falha, expiração, reenvio, duplicidade, retry e vínculo; não criar magic code universal, bypass de sessão ou role admin por header. Produção falha fechada se integração habilitada configurada como mock. Secrets e dados reais não entram em CI.

Testes mínimos: OTP incorreto/expirado/repetido, limite agregado e reenvio, magic link preview não consome, consumo concorrente, login CSRF/open redirect, sessão fixation/revogação, initData adulterado/antigo/replay, identidade já vinculada, mudança de número e recuperação suspeita, role insuficiente, acesso a dados de outro usuário, dispositivo code expirado/dupla troca, sessão revogada durante playback, entitlement expirado, direito de conteúdo revogado, concorrência de streams conforme política, tokens CDN expirados, mock desabilitado em produção. Testar canal oficial e Mini App reais em staging, compatibilidade cookies/links, custos de autenticação, rate limits e recuperação; não alegar aprovação Meta/Telegram ou segurança certificada sem evidência.

Gate: autenticação funcional, recuperação alternativa segura definida, MFA admin homologada, autorização por recurso, mock não produtivo, fluxos negativos aprovados, política comercial de dispositivos/streams aprovada, auditoria e suporte documentados. Ações e testes rastreáveis a CS/SVC/UC/ENT/PG/BLK, PR e release.

## 15. Referências externas e pendências

Referências consultadas em 2026-12-11:
- Telegram Mini Apps: https://core.telegram.org/bots/webapps
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- OWASP Forgot Password Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html

Aprovado: conta central UUID, autenticação sem senha, WhatsApp/Telegram e continuidade, mocks, autorização HANA/Bunny separada. Também aprovados: e-mail opcional e recomendado, recuperação por e-mail verificado e até 3 reproduções simultâneas por conta sem limite rígido de dispositivos cadastrados. Também aprovados: sessão de cliente com 90 dias de inatividade e máximo de 180 dias, sessão administrativa de até 8 horas com MFA e continuidade de transferências autorizadas. Propostas: parâmetros OTP/link, sessão opaca, fatores de MFA, papéis, device flow. Pendentes: recuperação sem e-mail, mudança de telefone, fatores de MFA, rate limits, disponibilidade de canal/Telegram Gateway, política de gratuidade, contagem e troca de tela, papel e granularidade, retenção/privacidade, parâmetros CDN. Resolver antes da implementação/homologação da fatia, não inventar decisão comercial. EP-00 contratos/mocks, EP-04 identidade/entitlement e canais simulados, EP-05 integrações reais, EP-06/07 segurança/homologação/release. Nenhuma conta, credencial, integração, teste ou política operacional foi ativada por este documento.
