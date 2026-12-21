# INT-01 · Configuração e homologação da identidade HANA

[Plano de integrações](../05-planning/MVP_INTEGRACOES_CANAIS.md) · [Política de acesso](../03-engineering/IDENTITY_AND_ACCESS.md) · [Canais](../03-engineering/CHANNEL_GATEWAY.md)

## Limites

Um frontend Next.js de consumo para site, Mini App Telegram e navegador do WhatsApp. Um site de administração em hostname distinto. Preservar no proxy o Host real, rejeitar hosts desconhecidos e publicar apenas as rotas necessárias. Fora de localhost usar HTTPS. As rotas do operador negam enquadramento. Um link do site administrativo ainda pode ser aberto manualmente em um navegador embutido de nível superior. A origem dedicada, os fatores de autenticação e os grants determinam o acesso. Não usar identificação do navegador para autorizar.

A integração pressupõe conta de consumidor ativa e identidade WhatsApp já verificada no namespace configurado. Não cria conta por coincidência de telefone, pagamento ou nome. O primeiro vínculo do Telegram exige prova assinada e OTP da conta. Não há bot de comandos nem envio de SMS. O aplicativo autenticador do operador funciona independentemente do bot e do número do cliente.

## Pré-requisitos por ambiente

1. Em homologação, aplicar as migrações 22 e 23 sobre a 21 pelo migrador do projeto. A primeira registra consumo de provas, último passo TOTP e situação do envio. A segunda deduplica os eventos de entrega. O novo vínculo ao contexto muda o digest de OTP. Aguardar cinco minutos para esvaziar desafios antigos ou solicitar outro código após a troca de versão.
2. Usar nomes de host separados e origens completas sem barra final. Em cada ambiente, manter segredos independentes em cofre. Não usar variáveis públicas, parâmetros de URL para credenciais, arquivos do repositório ou logs. Desabilitar registro de query de verificação do webhook, corpo, autorização, cookies e cabeçalhos internos no proxy.
3. Aplicar autorização mínima no banco às contas de operação já criadas e verificadas. Nenhuma migração cria um administrador habilitado. Conferir relógio do servidor e recuperação do acesso antes da ativação.
4. Manter integrações externas desligadas no CI. Configurar bot, número, modelo, credenciais e uma conta vinculada exclusivos de homologação. Não reutilizar credenciais ou conversas de produção.

| Processo | Variáveis | Finalidade |
| --- | --- | --- |
| Next | HANA_WEB_ORIGIN, HANA_ADMIN_ORIGIN, HANA_IDENTITY_API_URL | Site cliente, site administrativo e origem interna do Nest. A origem de produção deve usar HTTPS. |
| Next e Nest | HANA_WEB_API_SECRET, HANA_OPERATOR_API_SECRET, HANA_OPERATIONS_ENABLED | Dois segredos diferentes, com 43 a 128 caracteres Base64URL. Apenas o valor 1 ativa a operação. Nunca compartilhar a chave de cliente com a operação. |
| Nest | DATABASE_URL, HANA_LOGIN_KEY | PostgreSQL e chave aleatória de 32 bytes em Base64URL sem preenchimento. Usada para digests e correlação dos recibos. |
| Nest | HANA_WHATSAPP_ENABLED, HANA_WHATSAPP_NAMESPACE, HANA_WHATSAPP_SENDER_ID | Valor 1 ativa o envio. Namespace estável da identidade, ID do número no serviço do provedor. |
| Nest | HANA_WHATSAPP_GRAPH_VERSION, HANA_WHATSAPP_TOKEN, HANA_WHATSAPP_TEMPLATE, HANA_WHATSAPP_LANGUAGE | Versão da API configurada para a conta, segredo, nome e idioma do template de autenticação aprovado, com botão de copiar código no índice zero. |
| Nest | HANA_WHATSAPP_RECEIPTS_ENABLED, HANA_META_APP_SECRET, HANA_META_VERIFY_TOKEN, HANA_WHATSAPP_BUSINESS_ID | Valor 1 ativa confirmações. Segredo do aplicativo, token de verificação independente e ID da conta empresarial. Conferir o remetente em cada evento. |
| Nest | HANA_TELEGRAM_ENABLED, HANA_TELEGRAM_BOT_TOKEN | Valor 1 ativa a troca de prova. O token fica apenas no Nest. Usar namespace bot seguido de dois-pontos e o ID numérico. |
| Nest | HANA_OPERATOR_CREDENTIALS_FILE | Caminho absoluto de arquivo privado externo ao repositório, montado para leitura apenas no serviço de identidade. |

### Operador

O [utilitário de provisionamento](../../scripts/provision-operators.mjs) usa a API compilada. Executar em ambiente controlado com Node, fora do Next. Fornecer pela entrada padrão um vetor JSON produzido pelo cofre com os campos account, login, password e seed por operador. A conta é um UUID existente. O identificador usa de 3 a 64 caracteres minúsculos, dígitos, ponto, hífen e sublinhado, começando com letra ou número. Usar senha exclusiva de 15 a 128 caracteres e semente aleatória individual de 20 bytes representada por 32 caracteres Base32 maiúsculos sem preenchimento. Cadastrar separadamente no aplicativo autenticador com TOTP de seis dígitos, SHA-1 e intervalo de 30 segundos.

O comando `node scripts/provision-operators.mjs /caminho-privado/operadores.json` exige um pipe de entrada e cria arquivo novo com permissões restritas. Não incluir entrada literal no histórico do terminal. Não sobrescreve arquivo existente. O arquivo contém sal, verificador scrypt e semente TOTP em formato utilizável pelo servidor. É um segredo de alto impacto. Controlar acesso ao arquivo e à cópia de recuperação. O utilitário não concede permissões e não envia a semente ao operador. Provisioná-la por processo seguro e independente da senha.

Entrar em /operador na origem administrativa. Para operações de escrita, revalidar após cinco minutos. A revalidação não estende o prazo máximo de oito horas. O mesmo passo do aplicativo não pode ser reutilizado. A janela admite um passo anterior ou posterior para diferença de relógio. Ao substituir ou perder o autenticador, desabilitar o operador, revogar suas sessões, verificar identidade por canal administrativo e trocar os fatores antes de reabilitar. Não há redefinição pública.

### Cliente

- **Site**. Acessar /login. Verificar desafio único, erro, intervalo de reenvio e saída. O desafio vincula identidade, contexto, propósito e, no primeiro vínculo Telegram, a prova assinada.
- **WhatsApp**. Usar /whatsapp com parâmetro opcional voltar apontando para rota de cliente permitida. O link é apenas navegação. No navegador interno ou externo verificar o OTP, o retorno à biblioteca e a persistência da própria sessão. Validar também cookies bloqueados. O HANA não decide qual navegador o WhatsApp abrirá.
- **Entrega**. Configurar GET e POST em /api/webhooks/whatsapp no Nest. GET confirma a inscrição. POST verifica assinatura do corpo bruto pelo segredo da aplicação, conta e número. Eventos de envio, entrega, leitura e falha são independentes e deduplicados. Falha invalida o código aberto, mesmo com reenvio tardio de um evento positivo. Não criar sessão por webhook. Aceite da mensagem não comprova entrega. A primeira versão faz uma tentativa por desafio e não reenvia automaticamente em timeout.
- **Telegram**. Configurar o Mini App para abrir a origem do cliente em /telegram. A entrada lê initData da ponte ou tgWebAppData do fragmento e remove o fragmento. A validade é de cinco minutos com até quinze segundos de adiantamento. Se já houver vínculo ativo, o botão troca a prova por sessão. Sem vínculo, o cliente confere o perfil, consente e informa o OTP da sua conta existente. Testar cancelamento, reabertura, dados expirados, conta suspensa, concorrência, replay e troca de aparelho. Não persistir initData no navegador nem usar initDataUnsafe.

### Saída de homologação

Registrar somente ambiente, versão, aparelho, resultado e horário. Conferir navegadores desktop e Android/iOS reais, encerramento e retomada dos aplicativos, indisponibilidade de rede, permissões do bot e template aprovado. Testar logout separado, bloqueio por origem e desativação do operador. Confirmar limites de envio e retenção dos digests. Limpeza periódica das provas vencidas e eventos de entrega continua pendente de política operacional. Não ativar cadastro ou recuperação por simples posse de telefone.

Em caso de falha, desligar os indicadores dos provedores afetados, bloquear a origem administrativa quando necessário e revogar sessões comprometidas. A desativação do envio impede novos códigos e não encerra sessões já emitidas. Manter o histórico de migrações e registros de auditoria. A ativação em produção depende de homologação e autorização específicas.


## Catálogo persistente reconciliado

Com `HANA_OPERATIONS_ENABLED=1`, `/admin` e `/api/admin/*` também exigem a origem
`HANA_ADMIN_ORIGIN`. A árvore usa o cookie de operador e a sessão registrada após
MFA. A API verifica operador ativo, `catalog:read` nas consultas, `catalog:write`
nas alterações e prova recente para escrever. A concessão legada `catalog_editor`
não substitui MFA nesse modo; o formulário de código de sessão fica desativado.
A saída da árvore revoga a mesma sessão operacional. `HANA_ADMIN_API_ORIGIN`
continua apontando para o Nest interno.

O ambiente local existente pode manter operações desligadas e seu canal de
catálogo com `HANA_ADMIN_WEB_ORIGIN`. Isso não representa homologação de acesso
operacional público. `HANA_PERSISTENT_ADMIN=1` mantém o painel e a árvore; as
ferramentas complementares ficam em `/operador`. Não criar concessões de operador
nem ativar provedores automaticamente ao aplicar migrações.

A regressão `HANA_TEST_OPERATOR_CATALOG=1 node scripts/test-persistent-admin.mjs`
usa sessão sintética em banco descartável e verifica origem, grants, prova recente,
revogação e recusa do código legado. A jornada de MFA e canais propriamente dita
é exercitada por `scripts/check-web-identity.mjs` com fornecedores sintéticos.
