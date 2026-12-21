# Payment documentation audit

The public documentation was compared with the repository's payment creation and read handlers, checkout session and widget routes, public browser SDK, hosted checkout, validators, and card quote. This change does not update the deployed site, payment handlers, settings, provider integrations or financial records.

| Finding | Documentation resolution |
| --- | --- |
| Checkout creation was sometimes presented as confirmation. | Document the returned checkout URL, server read, signed webhooks and idempotent delivery separately. |
| Legacy redirect widget and embedded SDK shared a description. | Document both explicitly; the versioned SDK opens the proprietary modal. |
| Wallets were described as top-level and always available if configured. | Describe per-session and per-browser discovery and the grouped card modal. |
| Historical errors assumed a uniform nested error envelope. | Document route-specific error shapes and identify where stable codes are missing. |
| The OpenAPI artifact omitted public reads, sessions and widget configuration. | Regenerate it from public routes and the existing validator-based generator. |
| Sandbox documentation generalized Live-only creation to all routes. | Distinguish Live historical creation from Test-capable reads and sessions. |
| Public documentation listed resource expansions without an implementation. | Remove the expansion contract. |
| Docs assistant gives OpenAPI precedence and embeds the Markdown corpus. | Regenerate both inputs rather than changing the assistant route or prompt. |

## Not implemented, not verified, or requiring separate approval

- The source fallback is 350 basis points plus 80 cents, not 100 cents. Effective production overrides were not observed. Verify production settings before publishing a 1 USD fixed fee as fact.
- The list route queries by merchant without an explicit environment filter in its handler. Do not use the list as authoritative environment-specific verification; use the scoped single-payment endpoint. Changing list isolation is outside this documentation task.
- No verified public REST contract for creating Sandbox payments, managing reusable payment links or managing webhook endpoints; do not infer routes from dashboard features.
- Decline reasons, invalid amounts, currency errors, card minimums and session expiration are not uniformly exposed as stable merchant-facing codes. The SDK does not support payment creation, arbitrary modal branding, or cancellation of an in-flight charge through a browser callback.
- The production assistant's deployed model, answer quality, package releases, plugin install flows, payment sandbox and physical device eligibility were not exercised. No live financial calls were made.
