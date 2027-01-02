-- FIN-01. Execute as a bound read-only statement against the HANA test database.
-- $1: HANA checkout UUID. $2: trusted bot namespace (bot:<id>).
-- $3: numeric Telegram user ID from the authenticated bot event.
-- A single row gives the eligibility deadline. Zero rows or a query error deny access.
-- The caller enforces the destination allowlist and evaluates eligibility before granting access.
WITH request AS (
  SELECT $1::uuid AS checkout_id, $2::text AS bot_namespace,
    $3::text AS telegram_user_id, statement_timestamp() AS checked_at
)
SELECT entitlement.period_ends_at AS valid_until
FROM request
JOIN commercial.checkout_intent AS checkout ON checkout.id = request.checkout_id
JOIN identity.accounts AS account ON account.id = checkout.account_id
JOIN identity.external_identities AS telegram
  ON telegram.account_id = account.id
  AND telegram.provider = 'telegram'
  AND telegram.provider_namespace = request.bot_namespace
  AND telegram.subject = request.telegram_user_id
  AND telegram.status = 'active'
  AND telegram.verified_at <= request.checked_at
  AND telegram.unlinked_at IS NULL
JOIN commercial.offer_version AS offer
  ON offer.id = checkout.offer_version_id
  AND offer.amount_minor = checkout.amount_minor
  AND offer.currency = checkout.currency
  AND offer.eligible_count = 1
  AND offer.billing_period IN ('single-pass', 'monthly', 'month')
JOIN commercial.pass_group AS pass_group
  ON pass_group.id = offer.pass_group_id AND pass_group.code = 'SINGLE'
JOIN public.catalog_universe AS universe
  ON universe.id = checkout.universe_id AND universe.code = 'doramas'
JOIN commercial.payment_transaction AS payment
  ON payment.checkout_intent_id = checkout.id
  AND payment.account_id = checkout.account_id
  AND payment.provider = checkout.provider
  AND payment.provider_context = checkout.provider_context
  AND payment.amount_minor = checkout.amount_minor
  AND payment.currency = checkout.currency
  AND payment.confirmed_at = checkout.confirmed_at
JOIN commercial.payment_inbox AS inbox
  ON inbox.id = payment.payment_inbox_id
  AND inbox.checkout_intent_id = checkout.id
  AND inbox.provider = payment.provider
  AND inbox.provider_context = payment.provider_context
  AND inbox.provider_payment_ref = payment.provider_payment_ref
  AND inbox.confirmed_at = payment.confirmed_at
  AND inbox.state = 'processed'
  AND inbox.processed_at IS NOT NULL
JOIN commercial.subscription AS subscription
  ON subscription.checkout_intent_id = checkout.id
  AND subscription.payment_transaction_id = payment.id
  AND subscription.account_id = checkout.account_id
  AND subscription.offer_version_id = checkout.offer_version_id
  AND subscription.universe_id = checkout.universe_id
  AND subscription.confirmed_at = checkout.confirmed_at
  AND subscription.period_starts_at = checkout.period_starts_at
  AND subscription.period_ends_at = checkout.period_ends_at
  AND subscription.state = 'active'
JOIN commercial.entitlement AS entitlement
  ON entitlement.subscription_id = subscription.id
  AND entitlement.account_id = subscription.account_id
  AND entitlement.universe_id = subscription.universe_id
  AND entitlement.period_starts_at = subscription.period_starts_at
  AND entitlement.period_ends_at = subscription.period_ends_at
  AND entitlement.state = 'active'
WHERE request.bot_namespace ~ '^bot:[1-9][0-9]*$'
  AND request.telegram_user_id ~ '^[1-9][0-9]*$'
  AND account.status = 'active'
  AND checkout.status = 'paid'
  AND checkout.provider = 'mercado-pago'
  AND checkout.provider_context = 'sandbox'
  AND checkout.amount_minor = 990
  AND checkout.currency = 'BRL'
  AND checkout.period_starts_at = checkout.confirmed_at
  AND entitlement.period_starts_at <= request.checked_at
  AND request.checked_at < entitlement.period_ends_at
  AND NOT EXISTS (
    SELECT 1
    FROM identity.external_identities AS other_link
    WHERE other_link.account_id = telegram.account_id
      AND other_link.provider = telegram.provider
      AND other_link.provider_namespace = telegram.provider_namespace
      AND other_link.status = 'active'
      AND other_link.id <> telegram.id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM commercial.payment_audit AS financial_review
    WHERE financial_review.target_type = 'checkout_intent'
      AND financial_review.target_id = checkout.id
      AND financial_review.action = 'payment.review.required'
  );
