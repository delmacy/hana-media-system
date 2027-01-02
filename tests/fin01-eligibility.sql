-- Run after preparing fin01 from scripts/fin01-eligibility.sql in the same psql
-- session, against a fresh fin01_test database with the HANA migrations applied.
\set ON_ERROR_STOP on

BEGIN;

DO $$
BEGIN
  IF current_database() <> 'fin01_test' THEN
    RAISE EXCEPTION 'FIN-01 fixtures require a disposable fin01_test database';
  END IF;
END
$$;

INSERT INTO identity.accounts (id, status) VALUES
  ('33333333-0000-4000-8000-000000000001', 'active'),
  ('33333333-0000-4000-8000-000000000002', 'active');
INSERT INTO identity.external_identities
  (account_id, provider, provider_namespace, subject, status, verified_at)
VALUES
  ('33333333-0000-4000-8000-000000000001', 'telegram', 'bot:100', '200', 'active', now()),
  ('33333333-0000-4000-8000-000000000002', 'telegram', 'bot:100', '201', 'active', now());
INSERT INTO public.catalog_universe (id, code, name, theme_key, visibility, status)
VALUES ('33333333-0000-4000-8000-000000000003', 'doramas', 'Doramas', 'test', 'private', 'active');
INSERT INTO commercial.pass_group (id, code, name, quantity_rule, active)
VALUES ('33333333-0000-4000-8000-000000000004', 'SINGLE', 'Single', 'one', TRUE);
INSERT INTO commercial.offer_version
  (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
VALUES
  ('33333333-0000-4000-8000-000000000005', '33333333-0000-4000-8000-000000000004',
    1, 990, 'BRL', 'monthly', 1, now() - interval '6 months', 'active'),
  ('33333333-0000-4000-8000-000000000006', '33333333-0000-4000-8000-000000000004',
    2, 991, 'BRL', 'monthly', 1, now() - interval '6 months', 'active');
INSERT INTO commercial.offer_universe_eligibility (offer_version_id, universe_id, available)
SELECT id, '33333333-0000-4000-8000-000000000003', TRUE FROM commercial.offer_version;

CREATE FUNCTION pg_temp.fin01_order(
  starts_at timestamptz, ends_at timestamptz,
  payment_provider text DEFAULT 'mercado-pago', payment_context text DEFAULT 'sandbox',
  price bigint DEFAULT 990
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  order_id uuid := gen_random_uuid();
  inbox_id uuid := gen_random_uuid();
  payment_id uuid := gen_random_uuid();
  subscription_id uuid := gen_random_uuid();
  account_id constant uuid := '33333333-0000-4000-8000-000000000001';
  universe_id constant uuid := '33333333-0000-4000-8000-000000000003';
  offer_id uuid;
  payment_ref text := replace(payment_id::text, '-', '');
BEGIN
  SELECT id INTO STRICT offer_id FROM commercial.offer_version WHERE amount_minor = price;
  INSERT INTO commercial.checkout_intent
    (id, account_id, offer_version_id, amount_minor, currency, order_key, provider, provider_context,
     status, universe_id, confirmed_at, period_starts_at, period_ends_at)
  VALUES (order_id, account_id, offer_id, price, 'BRL', order_id::text, payment_provider, payment_context,
    'paid', universe_id, starts_at, starts_at, ends_at);
  INSERT INTO commercial.payment_inbox
    (id, checkout_intent_id, provider, provider_context, event_key, provider_payment_ref,
     confirmed_at, state, processed_at)
  VALUES (inbox_id, order_id, payment_provider, payment_context, inbox_id::text, payment_ref,
    starts_at, 'processed', now());
  INSERT INTO commercial.payment_transaction
    (id, checkout_intent_id, payment_inbox_id, account_id, provider, provider_context,
     provider_payment_ref, amount_minor, currency, confirmed_at)
  VALUES (payment_id, order_id, inbox_id, account_id, payment_provider, payment_context,
    payment_ref, price, 'BRL', starts_at);
  INSERT INTO commercial.subscription
    (id, checkout_intent_id, payment_transaction_id, account_id, offer_version_id, universe_id,
     confirmed_at, period_starts_at, period_ends_at, state)
  VALUES (subscription_id, order_id, payment_id, account_id, offer_id, universe_id,
    starts_at, starts_at, ends_at, 'active');
  INSERT INTO commercial.entitlement
    (id, subscription_id, account_id, universe_id, period_starts_at, period_ends_at, state)
  VALUES (gen_random_uuid(), subscription_id, account_id, universe_id, starts_at, ends_at, 'active');
  RETURN order_id;
END
$$;

CREATE FUNCTION pg_temp.fin01_expect(
  scenario text, expected_deadline timestamptz, order_id uuid,
  bot_namespace text DEFAULT 'bot:100', telegram_user_id text DEFAULT '200'
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  actual_deadline timestamptz;
BEGIN
  BEGIN
    EXECUTE format('EXECUTE fin01(%L, %L, %L)', order_id, bot_namespace, telegram_user_id)
      INTO STRICT actual_deadline;
    IF actual_deadline IS NULL THEN
      RAISE EXCEPTION '% returned a null deadline', scenario;
    END IF;
  EXCEPTION WHEN no_data_found THEN
    actual_deadline := NULL;
  END;
  IF actual_deadline IS DISTINCT FROM expected_deadline THEN
    RAISE EXCEPTION '% expected %, got %', scenario, expected_deadline, actual_deadline;
  END IF;
END
$$;

SELECT pg_temp.fin01_order(now() - interval '1 day', now() + interval '1 day') AS valid_order \gset
SELECT pg_temp.fin01_expect('linked user and paid sandbox order', now() + interval '1 day', :'valid_order');
SELECT pg_temp.fin01_expect('different user with a valid link', NULL, :'valid_order', 'bot:100', '201');
SELECT pg_temp.fin01_expect('different bot', NULL, :'valid_order', 'bot:101');
SELECT pg_temp.fin01_expect('missing order', NULL, gen_random_uuid());
SELECT pg_temp.fin01_expect('missing subject', NULL, :'valid_order', 'bot:100', NULL);
SELECT pg_temp.fin01_expect('expired pass', NULL, pg_temp.fin01_order(now() - interval '1 month', now()));
SELECT pg_temp.fin01_expect('future pass', NULL, pg_temp.fin01_order(now() + interval '1 day', now() + interval '1 month'));
SELECT pg_temp.fin01_expect('production payment', NULL, pg_temp.fin01_order(now() - interval '1 day', now() + interval '1 day', 'mercado-pago', 'production'));
SELECT pg_temp.fin01_expect('mock payment', NULL, pg_temp.fin01_order(now() - interval '1 day', now() + interval '1 day', 'mock'));
SELECT pg_temp.fin01_expect('different price', NULL, pg_temp.fin01_order(now() - interval '1 day', now() + interval '1 day', 'mercado-pago', 'sandbox', 991));

SAVEPOINT fixture;
UPDATE identity.external_identities SET unlinked_at = now() WHERE subject = '200';
SELECT pg_temp.fin01_expect('unlinked Telegram identity', NULL, :'valid_order');
ROLLBACK TO fixture;

INSERT INTO identity.external_identities
  (account_id, provider, provider_namespace, subject, status, verified_at)
VALUES ('33333333-0000-4000-8000-000000000001', 'telegram', 'bot:100', '202', 'active', now());
SELECT pg_temp.fin01_expect('competing Telegram link for the same bot and account', NULL, :'valid_order');
ROLLBACK TO fixture;

UPDATE identity.accounts SET status = 'suspended' WHERE id = '33333333-0000-4000-8000-000000000001';
SELECT pg_temp.fin01_expect('suspended account', NULL, :'valid_order');
ROLLBACK TO fixture;

UPDATE commercial.checkout_intent SET status = 'pending' WHERE id = :'valid_order';
SELECT pg_temp.fin01_expect('pending order', NULL, :'valid_order');
ROLLBACK TO fixture;

UPDATE commercial.checkout_intent SET provider_context = 'production' WHERE id = :'valid_order';
SELECT pg_temp.fin01_expect('order and inbox context divergence', NULL, :'valid_order');
ROLLBACK TO fixture;

UPDATE commercial.payment_inbox SET state = 'pending' WHERE checkout_intent_id = :'valid_order';
SELECT pg_temp.fin01_expect('unprocessed payment evidence', NULL, :'valid_order');
ROLLBACK TO fixture;

UPDATE commercial.checkout_intent SET period_ends_at = now() + interval '2 days' WHERE id = :'valid_order';
SELECT pg_temp.fin01_expect('order and subscription period divergence', NULL, :'valid_order');
ROLLBACK TO fixture;

UPDATE commercial.entitlement SET state = 'revoked'
WHERE subscription_id = (SELECT id FROM commercial.subscription WHERE checkout_intent_id = :'valid_order');
SELECT pg_temp.fin01_expect('revoked entitlement', NULL, :'valid_order');
ROLLBACK TO fixture;

INSERT INTO commercial.payment_audit (id, idempotency_key, action, target_type, target_id)
VALUES (gen_random_uuid(), 'synthetic-refund', 'payment.review.required', 'checkout_intent', :'valid_order');
SELECT pg_temp.fin01_expect('reported refund or dispute', NULL, :'valid_order');

ROLLBACK;
