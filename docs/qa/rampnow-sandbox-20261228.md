# Rampnow sandbox acceptance status (28 December 2026)

## Partner response and API checks

The provider requested a sandbox card test using the previously approved customer email and fictitious card details. The signed sandbox API returned positive BTC card quotes for INR, EUR and USD. A fresh INR 5,000 card Intent order was created once, using a unique merchant reference and the retained disposable recipient. The order ID and sandbox redirect were retained in the protected preview result and the provider independently returned the same order on a signed GET. Order and payment status initially remained unknown and filled BTC was zero. The earlier INR UPI order also remained unknown.

No personal KYC, real card, real payment, mainnet transfer or production checkout enablement was performed. The provider's sandbox configuration advertises Bitcoin's mainnet-style chain identifier and does not identify a Bitcoin testnet; the provided sandbox documentation requires testnet settlement. A positive quote and hosted redirect alone establish neither settlement nor spendable wallet receipt.

## Webhook diagnostics

Several signed callback deliveries returned HTTP 400 because the merchant external order reference failed validation. The isolated sandbox receiver now classifies invalid string references using fixed format labels (empty, whitespace-only, too long, invalid characters). It never logs the reference, changes the rejection conditions, stores an uncorrelated state, or credits a wallet. A callback observed after the receiver deployment confirmed an empty merchant reference with a valid signature.

The provider has been asked to identify whether the empty-reference callbacks originate from unrelated widget/dashboard orders or from an Intent order whose reference was lost. Keep rejecting uncorrelated callbacks until the authenticated order binding can be verified. Do not infer that the new card order generated the empty-reference events.

## Evidence and next acceptance gates

- The local sandbox API, webhook, callback, delivery-check and receiver packaging regression suites passed (79 tests).
- Verify hosted checkout accessibility and confirmed simulator support for the INR card route before any test-card submission. The Cloudflare human verification remains pending.
- Verify sandbox-only payment success, exact external order reference and order UID in the signed callback, and matching status in signed GET. Confirm the Bitcoin test network and observe the retained test recipient independently before claiming receipt.
- Keep the customer-facing integrated purchase and recurring-purchase controls disabled until the relevant security and release gates pass. The public external hosted checkout is a separate flow.
