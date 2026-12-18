# Merchant payment integration delivery record

## Implementation

- Versioned script: `https://kobara.app/v1/kobara.js`. The legacy `public/kobara-checkout.js` is unchanged.
- Session creation attaches to an existing server-created payment. Amount and currency are read from that payment, using the existing major-unit convention.
- Session read, method discovery and confirm endpoints validate browser credentials and exact origins. Confirm prepares navigation, not financial success.
- `GET /v1/payments/{paymentId}` provides backend verification with secret-key authentication, `payments:read`, merchant ownership and environment checks.
- Official Stripe Elements are used in a dedicated Kobara iframe. Only that route is exempt from X-Frame-Options DENY; it sets session-specific CSP frame ancestors. The merchant cannot configure the modal appearance.
- SDK messages require the expected origin, source window and session. Backend status is queried before any success event. Bounded verification leaves uncertainty pending.
- `/dashboard/developers/widgets` manages multiple widgets: name, ID, enabled method subset/order, color, radius, layout, theme and active state. Settings apply at the next mount.
- Domains are declared in card activation configuration. Admin approval atomically writes profile revision and origins. Domain changes require renewed approval.
- Redirect providers use the existing hosted checkout with method preselection, not a new provider integration.
- Existing financial processing, Connect routing, settlement, refunds, disputes and webhook delivery are reused.

## Migrations and configuration

Apply after the existing Stripe migrations, in order:

1. `20261218180000_checkout_sessions.sql`
2. `20261218181000_card_domain_review.sql`
3. `20261218182000_payment_widgets.sql`

Set server-only `CHECKOUT_SESSION_SECRET` to a new independent random secret of at least 32 characters. Existing Stripe environment variables remain unchanged. Register `kobara.app` for iframe wallets as well as hosted checkout domains, in each Stripe environment used.

New session/read routes opt in to Sandbox key authentication, preserving scopes, revocation, merchant and developer connection checks. Historical payment creation still rejects Sandbox keys; no Live API behavior is loosened.

No remote migration, provider activation, real charge, push, merge or deployment was performed.

## Verification

- Unit tests exercise tokens, exact origins, allowed method filtering and status expiry.
- PGlite executes RLS migration and atomic domain review. Invalid domains and stale revisions leave existing data unchanged.
- Widget schemas reject arbitrary CSS and modal customization fields.
- Chrome protocol fixtures test mounting, iframe CSS isolation, forged message rejection and closure without success at desktop and mobile widths.
- Browser fixtures do not call Stripe or validate a real payment, 3DS, wallet or provider redirect.
- Local build and lint results are reported separately.

## Still requiring acceptance or further work

- Real Sandbox card, decline, retry, 3DS, refund/dispute and webhook acceptance with authorized credentials.
- Apple Pay and Google Pay on compatible devices after Stripe domain registration.
- Merchant-origin/iframe API tests against an isolated database with migrations applied.
- Credentialed execution of Node/PHP/Python end-to-end examples before labelling them verified.
- Unified amount-based session creation and public-key provisioning are not implemented or advertised as working. The reference documents the two-step existing-payment/session flow.
- Per-widget merchant logo/name and redirect URL overrides are not implemented. Verified merchant details and payment-level URLs remain authoritative. The primary widget language is French.

Developer reference: `src/content/docs/payment-sdk.md`. This is an integration candidate requiring Sandbox acceptance, not authorization to process Live payments.
