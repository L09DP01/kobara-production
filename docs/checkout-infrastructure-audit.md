# Merchant checkout infrastructure audit (initial state)

**Superseded implementation status:** see `docs/payment-sdk-delivery.md` for the work completed after this initial audit. Statements below describing missing SDK/modal features record the starting point, not the current implementation.

## Existing implementation

- `public/kobara-checkout.js` mounts redirect links for card, Apple Pay, Google Pay and PayPal. It is not a secure modal SDK and has no authenticated checkout session transport.
- `src/components/payments/StripeCheckout.tsx` uses official Stripe Elements in a Kobara dialog. PaymentIntent creation and conversion remain server-side.
- `/api/payments/stripe` verifies same-origin requests, current method eligibility, payment state, account approval, environment, conversion and idempotency.
- Global `X-Frame-Options: DENY` prevents the existing checkout from being embedded. This protection remains unchanged.
- `/api/v1/payments` and its authenticator currently accept Live secret keys only. They must not be described as Sandbox-compatible.
- Merchant method eligibility, webhooks, Stripe event reconciliation, refunds and dispute accounting already exist. This task must extend them, not duplicate financial processing.

## Implemented session foundation

Migration: `supabase/migrations/20261218180000_checkout_sessions.sql`.

No migration has been applied remotely. No provider credentials or live transactions were used.

`POST /v1/checkout/sessions` attaches a session to an **existing server-created payment**. It does not yet implement the proposed amount-based creation contract. Use a secret key with `payments:create`; the current production authenticator enforces its existing Live requirements.

Request fields are `payment_id`, `origin`, `order_reference` and `payment_methods`. Amount and currency cannot be supplied here and come exclusively from the associated payment. `origin` must exactly match an existing `kobara_checkout_origins` entry for that merchant and environment. A repeat with the same payment, origin and configuration returns the same session; changed configuration returns `SESSION_CONFLICT`.

Set `CHECKOUT_SESSION_SECRET` to an independently generated secret of at least 32 characters. Keep it server-side. Rotation invalidates previously issued browser credentials. Never put this value in frontend environment variables or source control.

The browser receives only a session ID, scoped client token, payment ID and expiration. Storage contains only the token hash. This token is a temporary credential; do not place it in URL query parameters, analytics or logs.

`GET /v1/checkout/sessions/{id}` and `GET /v1/checkout/sessions/{id}/payment-methods` require `Authorization: Bearer CLIENT_TOKEN` and an exact authorized `Origin`. They return minimal session data or currently enabled methods. They never credit balances or infer success from browser state. Financial status is read from the associated payment and environment.

The new session endpoints are an internal foundation, not yet a complete merchant SDK release. Do not publish the proposed `confirm`, widget configuration or amount-based creation endpoints as available.

## Still required before release

- Dedicated Sandbox authentication and session creation path without loosening the existing Live API.
- Versioned browser SDK with verified public-key lifecycle and bounded verification polling.
- Isolated, token-authorized Kobara iframe with session-specific frame ancestors, strict source/origin checks and no merchant-controlled modal appearance.
- Provider initiation adapter reusing existing orchestration and preventing parallel provider attempts.
- Widget persistence, management UI, public configuration endpoints and widget-specific method ordering.
- Read-only modal preview and documented customization boundaries.
- End-to-end sandbox tests including 3DS, compatible wallets, provider redirects and webhook deliveries.
- Executed Node.js, PHP and Python integration examples against the final contract.

Do not change the global frame protection or expose session secrets to work around missing integration pieces. No release, main merge or production deployment is authorized by this implementation task.
