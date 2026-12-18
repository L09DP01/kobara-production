# Customer error boundary and modal hardening

## Customer-facing messages

Payment link initialization, unified checkout, Stripe dialogs, PayPal checkout errors, the isolated modal and SDK errors must use controlled customer messages rather than rendering upstream messages. Known card-input errors have actionable French text; unknown failures use a generic message that asks the customer to verify the order before retrying.

Internal Stripe stage codes and correlation traces remain in server diagnostics, not the public Stripe error response. Machine-readable API error codes are retained where needed by integrations. They are not customer display strings.

Telegram notifications no longer interpolate raw withdrawal/provider/database/OTP errors. User-controlled names, references and recipient fields in payment/withdrawal notifications are escaped for Telegram HTML. This change does not send a broadcast or change notification eligibility.

WooCommerce 2.0.1 maps all transport and upstream errors to a controlled catalogue. The gateway independently chooses its customer notice from a local code, never arbitrary API text. Logs contain only a fixed message and HTTP status, not request headers, API keys, response bodies or customer data. Checkout redirects require an HTTPS URL without embedded credentials.

## Modal security

- Cross-origin Kobara iframe; no merchant CSS/HTML injection or modal appearance options.
- CSP frame ancestors restricted to the session origin and a server-enforced iframe sandbox.
- No inline scripts, objects, custom form actions or indexing.
- Session credentials removed from visible fragment immediately; Stripe return query parameters also cleared.
- Network requests are time-bounded. Unknown server/provider payloads cannot become visible error text.
- PostMessage origin/source/session checks and authoritative backend status verification are preserved.
- Closing the modal never emits success on its own.

## Verification scope

Tests exercise unknown errors, malicious messages, Telegram escaping, short technical withdrawal errors, modal URL cleaning and simulated upstream error responses. Plugin PHP tests use transport fixtures, not real payments. Existing withdrawal and Telegram tests are rerun. Browser SDK protocol tests remain fixtures; real Stripe/3DS/wallet acceptance still requires Sandbox credentials, configured domains and compatible devices.

No production configuration, provider credentials, balances or payment state transitions were changed by the error presentation updates. This is a targeted audit of customer payment surfaces and Telegram/plugin flows, not a claim that every endpoint in the entire platform has been exhaustively audited.
