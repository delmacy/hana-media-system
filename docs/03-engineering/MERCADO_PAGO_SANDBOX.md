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
