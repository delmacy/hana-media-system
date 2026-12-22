# Configuração do sandbox Mercado Pago

O HANA usa Checkout Pro hospedado e o endpoint `POST /api/v1/webhooks/mercado-pago`. O fluxo só é ativado quando `PAYMENT_PROVIDER=mercado-pago`; o padrão continua sendo o adapter mock.

## Preparação no Mercado Pago

1. Acesse o portal de desenvolvedores e crie uma aplicação de teste.
2. Crie um usuário vendedor e um usuário comprador de teste separados.
3. Gere o Access Token de teste do vendedor. Nunca use o token de produção no ambiente local.
4. Configure notificações de pagamento para o endpoint HTTPS público do ambiente de teste e copie o segredo de assinatura (`x-signature`).
5. Use o comprador de teste e os meios de pagamento de teste documentados pelo Mercado Pago; não use cartão real.

Referências oficiais:

- [Checkout Pro](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/overview)
- [Notificações de pagamento](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/payment-notifications)
- [Assinaturas](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview)
- [Credenciais](https://www.mercadopago.com.br/developers/pt/docs/your-integrations/credentials)

## Variáveis locais

Copie os nomes de `.env.example` para `.local/cloud.env` ou para o secret store do ambiente. Preencha os valores somente localmente:

```dotenv
PAYMENT_PROVIDER=mercado-pago
HANA_MERCADO_PAGO_CONTEXT=sandbox
HANA_MERCADO_PAGO_API_BASE_URL=https://api.mercadopago.com
HANA_MERCADO_PAGO_CHECKOUT_ORIGIN=https://sandbox.mercadopago.com
HANA_MERCADO_PAGO_ACCESS_TOKEN=<token-de-teste-do-vendedor>
HANA_MERCADO_PAGO_WEBHOOK_SECRET=<segredo-do-webhook>
HANA_MERCADO_PAGO_NOTIFICATION_URL=https://<host-publico>/api/v1/webhooks/mercado-pago
HANA_MERCADO_PAGO_SUCCESS_URL=https://<host-publico>/pagamento/sucesso
HANA_MERCADO_PAGO_FAILURE_URL=https://<host-publico>/pagamento/falha
HANA_MERCADO_PAGO_PENDING_URL=https://<host-publico>/pagamento/pendente
```

O host precisa ser HTTPS e acessível pelo Mercado Pago. Para desenvolvimento local, use um túnel HTTPS temporário autorizado; não exponha PostgreSQL, Neo4j ou o painel administrativo. O callback não aceita cookies, não confia no redirect do navegador e consulta o pagamento autenticado antes de conceder entitlement.

## Gate de sandbox

O sandbox só passa quando houver evidência do mesmo commit para:

- preferência criada com idempotência;
- comprador de teste redirecionado para Checkout Pro;
- webhook com assinatura válida recebido duas vezes sem duplicar efeitos;
- valor, moeda, referência e metadata divergentes rejeitados;
- pagamento aprovado persistido no inbox e ativado uma única vez;
- pagamento pendente/recusado sem entitlement;
- logs sem token, segredo, cartão ou URL privada.

Isso não aprova cobrança real nem produção. O gate comercial continua separado da homologação do provedor.
