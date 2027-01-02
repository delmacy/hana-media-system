# Mercado Pago no Windows

O HANA se conecta diretamente a `https://api.mercadopago.com`. Para verificar a conexão e a conta do vendedor, basta ter o Node.js 24 e o token de teste. O checkout, o banco de dados e a entrega das notificações podem ser avaliados separadamente.

## 1. Conferir o acesso sem criar cobrança

Abra o CMD na raiz do projeto. Para criar a configuração local sem sobrescrever um arquivo existente, execute o comando abaixo.

```cmd
if not exist .env copy .env.example .env
notepad .env
```

Em **Credenciais de teste** da aplicação, copie o Access Token do vendedor para `HANA_MERCADO_PAGO_ACCESS_TOKEN` e o User ID desse vendedor para `MERCADOPAGO_USER_ID`. Mantenha `HANA_MERCADO_PAGO_CONTEXT=sandbox`. Guarde o arquivo somente no seu computador. Não envie o token em mensagens ou capturas de tela.

Execute esta consulta de leitura no CMD. Ela mostra apenas o status HTTP e duas verificações da conta.

```cmd
node --env-file=.env -e "fetch('https://api.mercadopago.com/users/me',{headers:{Authorization:'Bearer '+process.env.HANA_MERCADO_PAGO_ACCESS_TOKEN},redirect:'error',signal:AbortSignal.timeout(10000)}).then(async r=>{const u=r.ok?await r.json():{};console.log({http:r.status,vendedor:String(u.id)===process.env.MERCADOPAGO_USER_ID,teste:u.test_data?.test_user===true})}).catch(e=>console.error(e.cause?.code||e.name))"
```

Espere `http: 200`, `vendedor: true` e `teste: true`. Se algum campo divergir, pare antes do checkout. Para 401, confira o token. Para 403, confira a permissão e a rede de origem. Um erro de conexão ou de certificado precisa ser investigado no computador. Não desative a validação TLS.

## Cartões de teste no Windows, sem Docker

No PowerShell na raiz do projeto, com Node.js 24 atualizado e o Edge instalado, execute a preparação uma vez se a API ainda não foi compilada.

```powershell
npm ci
npm run build -w @hana/config -w @hana/contracts -w @hana/integrations -w @hana/database -w @hana/api
```

**Teste automático offline**. Execute `npm run test:mp` para validar os campos, as proteções e os oito cenários em um formulário simulado. O teste intercepta as chamadas ao provedor e não lê o `.env`. No Linux, instale o Chromium do Playwright. O CI também testa o webhook, o passe e a reprodução com PostgreSQL descartável em `tests/integration/mercado-pago.test.mjs`.

**Preenchimento no sandbox**. Use o arquivo da etapa 1 com as URLs de retorno e notificação HTTPS da amostra, descomente `PAYMENT_PROVIDER=mercado-pago` e mantenha `HANA_MERCADO_PAGO_CONTEXT=sandbox`. Para o checkout brasileiro, configure `HANA_MERCADO_PAGO_CHECKOUT_ORIGIN=https://sandbox.mercadopago.com.br`. Execute um cenário por vez.

```powershell
npm run test:mp:sandbox
npm run test:mp:sandbox -- CONT visa
npm run test:mp:sandbox -- FUND master
```

Cada execução consulta o vendedor de teste brasileiro, cria uma preferência avulsa de R$ 9,90 e abre um perfil temporário do navegador. Selecione cartão de crédito ou débito conforme a bandeira. O teste aguarda até 90 segundos e preenche os campos reconhecidos com dados fictícios do painel **Developers → Cartões de teste**. O padrão é `APRO master`. Também há `visa`, `amex` e `elo` (débito pré-pago). Use apenas uma conta de comprador de teste se o provedor pedir identificação.

O comando mostra a etapa atual com o prefixo `[HANA]`. Em caso de erro, compartilhe apenas a etapa e a mensagem de diagnóstico. O link de checkout e o arquivo `.env` devem permanecer privados. Se o checkout abrir outra aba ou janela no mesmo perfil temporário, mantenha aberta a aba do cartão. O teste acompanha a mudança mesmo que a aba inicial feche. Aguarde a mensagem `[HANA] Preenchimento na nova aba do Checkout Pro`. O prazo de 90 segundos vale para a sessão inteira.

O teste só preenche páginas de checkout no domínio brasileiro de sandbox. Ignora abas de outros domínios, links com outro identificador de preferência e quadros removidos pelo provedor. Cada aba precisa identificar o cartão de teste antes do preenchimento do CPF. Fechar todas as abas do checkout antes da conclusão interrompe o teste.

| Código do titular | Resultado a simular |
|---|---|
| APRO | Aprovação |
| CONT | Pendência |
| OTHE | Recusa geral |
| CALL | Pedido de autorização |
| FUND | Saldo insuficiente |
| SECU | Código de segurança inválido |
| EXPI | Validade inválida |
| FORM | Erro de formulário |

O teste não clica em pagar, não resolve verificações de identidade e não salva o link ou o perfil. Feche o navegador após conferir os campos. Se a interface mudar ou bloquear a automação, o comando informa os campos ausentes ou interrompe o teste. O nome do titular só seleciona a simulação. A preferência isolada não cria um pedido no HANA nem concede um passe. A homologação de pagamento e webhook exige a jornada integrada das etapas seguintes.

## 2. Iniciar a API do HANA

Instale npm 11 ou superior e Docker Desktop com contêineres Linux. Defina senhas locais aleatórias e distintas em `POSTGRES_PASSWORD` e `NEO4J_PASSWORD`. Adicione as linhas abaixo ao mesmo `.env`, substituindo os dois marcadores pelos valores correspondentes. Na URL, codifique caracteres reservados da senha. O Node não expande referências a outras variáveis dentro do arquivo.

```dotenv
DATABASE_URL=postgresql://hana:<senha-postgres>@127.0.0.1:5432/hana
GRAPH_URI=bolt://127.0.0.1:7687
GRAPH_USER=neo4j
GRAPH_PASSWORD=<senha-neo4j>
```

Mantenha `PAYMENT_PROVIDER` comentado no primeiro teste. Com os valores padrão de banco e usuário da amostra, execute na raiz do projeto.

```cmd
npm ci
npm run build
docker compose --env-file .env up -d --wait
node --env-file=.env packages/database/dist/migrate.js
node --env-file=.env apps/api/dist/main.js
```

Em outro CMD, execute `curl.exe -i http://127.0.0.1:3001/health/ready`. O HTTP 200 indica que a API e os bancos estão disponíveis. A consulta da etapa 1 verifica o Mercado Pago de forma independente. Mantenha os bancos restritos a 127.0.0.1.

## 3. Habilitar o Checkout Pro de teste

O Single Pass Doramas usa uma compra avulsa de um mês em `POST /checkout/preferences`, sem renovação automática. Não é preciso criar um plano de assinatura no painel. A disponibilidade de Pix e do pagamento como convidado depende da tela apresentada pelo Mercado Pago.

1. Configure notificações de pagamento na aplicação de teste. Use uma URL HTTPS acessível pelo Mercado Pago para `/api/v1/webhooks/mercado-pago`. Apenas o endpoint de notificação precisa receber chamadas do provedor. Proteja o painel, os bancos e as demais rotas internas.
2. No `.env`, preencha `HANA_MERCADO_PAGO_WEBHOOK_SECRET` com o segredo de assinatura e `HANA_MERCADO_PAGO_NOTIFICATION_URL` com a URL cadastrada. Aponte as URLs de sucesso, falha e pendência da amostra para o frontend HTTPS de teste. Preserve os caminhos `/pagamento/sucesso`, `/pagamento/falha` e `/pagamento/pendente`.
3. Descomente `PAYMENT_PROVIDER=mercado-pago` e reinicie a API. Para usar a interface, configure a [identidade web](WEB_IDENTITY.md), incluindo `HANA_WEB_ORIGIN`, `HANA_IDENTITY_API_URL` e um `HANA_WEB_API_SECRET` privado e compartilhado entre Next.js e API.
4. Um banco recém-migrado ainda precisa de uma conta HANA autenticada e de uma oferta SINGLE vigente em BRL, elegível para Doramas e mapeada como `synced` para `mercado-pago` no contexto `sandbox`. O servidor local padrão não envia códigos de login. Use somente um comprador de teste diferente do vendedor e meios de pagamento de teste.

O retorno do navegador abre a página de pedidos. A API valida a assinatura do webhook e consulta o pagamento em `GET /v1/payments/{id}` antes de liberar o passe. Cada episódio continua sujeito aos direitos de exibição.

## Evidências para homologação

- Preferência criada com idempotência e comprador de teste redirecionado para o Checkout Pro.
- Webhook válido recebido duas vezes com uma única ativação.
- Pagamentos pendentes ou recusados e divergências de vendedor, ambiente, valor, moeda, referência ou metadados sem liberação.
- Vigência conferida na conta correta e reprodução autorizada somente para episódios elegíveis.
- Registros sem credenciais, dados de cartão ou URLs privadas.

O teste automatizado em `tests/integration/mercado-pago.test.mjs` usa PostgreSQL descartável e respostas simuladas do provedor. A homologação externa exige evidência do mesmo commit no sandbox. Produção requer aprovação separada.

## Documentação oficial

- [Checkout Pro](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/overview)
- [Notificações de pagamento](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/payment-notifications)
- [Credenciais](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/credentials)

## Recuperação e jornada de DEV · PLN-007 D01, E01 e E02

O [comando interno de conciliação](../../apps/api/src/http/mercado-pago-webhook.ts) recebe o UUID de um pedido HANA pendente de sandbox. Não existe rota pública para dispará-lo. A busca do vendedor por referência externa identifica um candidato. Sem resultado, a consulta aguarda. Resultado múltiplo ou incompleto exige revisão. Apenas uma nova leitura autenticada do recurso individual, correspondente ao pedido, permite aplicar a mesma validação do webhook. Pedido já processado não é reaplicado. O ensaio intercepta ambas as consultas no processo de teste e bloqueia TCP externo.

Pagamento já confirmado com indicação de reembolso, mediação ou contestação gera um registro de revisão por fato verificado e aparece nas divergências do painel financeiro. Vendedor, ambiente, referência, moeda, valor, conta, oferta e ID da transação precisam coincidir. O evento não apaga fatos contábeis, cria outro passe ou reativa acesso revogado. A política de efeito financeiro, prazos e retirada de acesso por estorno continua pendente de decisão. A execução periódica e a validação no provedor externo ainda não estão ativas.

- `NODE_ENV=test npm run test:dev` cobre aprovação, pendências, recusas, duplicação, notificação perdida, resultado ambíguo e revisão financeira com PostgreSQL local.
- Após o build, executar `node scripts/check-cinema-build.mjs` e `NODE_ENV=test node scripts/check-web-identity.mjs` com bancos descartáveis. Na jornada integrada, o cliente autenticado cria o pedido pelo navegador. O retorno sem confirmação não concede acesso. O handler recebe uma notificação assinada localmente com resposta sintética do vendedor, autoriza uma única vez e permite retomar a reprodução no segundo dispositivo. Expiração simulada e retirada de licença impedem acesso subsequente.

## FIN-01 · Conciliação manual e elegibilidade para canal de teste

Crie o pedido pela rota autenticada do HANA conforme a etapa 3. Use o UUID de `protocol` da resposta. A preferência avulsa do preenchimento de cartão não substitui esse pedido. Confira que o comprador também é uma conta de teste. Nunca use cartões salvos de uma conta pessoal.

Após compilar a API e suas dependências, configure o PostgreSQL local isolado e o vendedor de teste. Na raiz do projeto, execute o comando abaixo substituindo o argumento pelo UUID.

```sh
node --env-file=.env scripts/reconcile-mercado-pago-sandbox.mjs UUID_DO_PEDIDO
```

O comando consulta o vendedor e só encaminha pedidos pendentes de 990 centavos em BRL no sandbox. `waiting` mantém o acesso bloqueado. `review` exige análise da divergência. `applied` indica que a API processou o resultado. `unchanged` indica que o pedido já saiu de pendente. Nenhuma dessas respostas isoladamente autoriza a entrada em um canal. A validação de entrega e assinatura do webhook é independente da conciliação por consulta.

O [adaptador de teste](../../scripts/fin01-join.mjs) recebe um pedido de entrada já autenticado e um canal configurado pelo servidor. A [consulta de elegibilidade](../../scripts/fin01-eligibility.sql) confere o usuário numérico, namespace do bot, conta, pedido, transação, passe vigente e ausência de revisão financeira. O adaptador confere associação antes e depois da aprovação. Falhas de rede e estado ambíguo exigem reconciliação. O adaptador ainda não está ligado a um receptor de eventos real, nem implementa remoção após expiração ou exclusão mútua entre workers.

### Regressão

- `node --test scripts/reconcile-mercado-pago-sandbox.test.mjs` testa o comando isoladamente.
- `npm run test:dev` com banco descartável exercita o checkout e os efeitos do pagamento. O transporte do Mercado Pago e a associação ao canal são simulados.
- Para testar as negativas de SQL em um banco descartável **vazio** chamado `fin01_test` com as migrações aplicadas, use o comando abaixo na raiz do projeto em Bash. A transação das fixtures termina em rollback.

```bash
{ echo 'PREPARE fin01(uuid,text,text) AS'; cat scripts/fin01-eligibility.sql tests/fin01-eligibility.sql; } | psql -X -v ON_ERROR_STOP=1 -d fin01_test
```

### FIN-01 — compra entre contas de teste

Na homologação de R$ 9,90, o Checkout Pro retornou `live_mode=true` para uma compra simulada entre contas de teste. O webhook continua recusando esse caso em sandbox. Para conciliar localmente, preserve o identificador da preferência original do checkout e forneça-o na variável de ambiente `HANA_MP_SANDBOX_PREFERENCE_ID` somente durante a execução do comando de conciliação. Não registre a URL ou o identificador no Git.

A verificação exige `NODE_ENV=test`, `APP_ENV=test`, banco local de laboratório e contexto sandbox. O servidor confere na API do Mercado Pago a conta vendedora de teste, os dados do comprador de teste, o descritor simulado, a preferência, a ordem comercial e o pagamento aprovado. Em caso de divergência, investigue sem repetir o pagamento. A conciliação manual não valida a entrega de notificações HTTPS.
