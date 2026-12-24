# Sats Tap and conversion revenue

Both settings default off. There are no new payment permissions, storage keys or backend endpoints.

## USDC and USDT

1. Match the production API key in Breez Partner Portal Settings without recording credentials in the release ticket. Verify company control of the intended USDC Solana or USDB Spark payout address with the owner.
2. Confirm the scope of the key across apps, sends, receives, token conversions and bridges before switching on the portal fee. If other products use this key, isolate the rollout first. Verify 0.25% on a separate test key before production.
3. Compare prepared quotes for the same route before and after activation. The provider includes the partner fee in serviceFeeAmount. Do not adjust the quoted debit. Verify the fee in each enabled flow including token conversions. Confirm the checkout shows an inclusive charge before approval.
4. Set VITE_CONFIRMED_BREEZ_FEE_BPS=25 for builds using the verified setting. This only changes cross-chain send and receive copy. Compare a provider-confirmed eligible settlement with the portal ledger. For a $100 fee base after provider costs, expect $0.25 gross and approximately $0.20 credited after Flashnet's share. Record rounding and payout costs separately.
5. To disable, reconcile and claim eligible balances before resetting the portal rate to zero. Check any residual forfeiture with the owner first. Unset the display flag and rebuild. Rolling back the app alone does not stop collection.

https://sdk-doc-spark.breez.technology/guide/cross_chain_partner_fees.html

## Sats Tap

Enable VITE_SATS_TAP_PRACTICE=true on an internal preview. Use the side menu to open practice. Test long and short, stale quotes, closing and resetting. Data comes from the wallet indicative rates, typically refreshed once a minute. The simulator has one isolated position and 100,000 virtual sats per session. It uses an inverse price ratio, rounds P&L to sats and rounds each illustrative 0.1% fee up. It has no continuous liquidation monitoring, trading wallet or live venue connection.

Before any live implementation, obtain written embedded distribution and market data rights, supported territories, partner-hosted eligibility checks, individual account authorization without sharing API secrets, sandbox access and fee attribution terms. Specify net fee basis, rebates, reversals, payout frequency and signed reports. Reconcile by unique fill ID. No commercial rate is assumed.

Keep trading balances separate from wallet funds. Require explicit user confirmation of Lightning transfers, invoice verification and persistent reconciliation of ambiguous outcomes before retry. Test order idempotency, partial fills, stale quotes, liquidation and withdrawal failures. Require independent review of the live integration and jurisdictional clearance before release.

Hypermid remains separate. Target 0.35% on purchases and sales and 0.25% on recurring buys. Do not stack both commissions.

## Release decisions

Use USDC on Solana for payouts. Enter the owner-supplied public address only in the partner portal. Verify the production build supports Breez Spark 0.27+ before activation. The local 0.1.0 package stamp alone cannot prove compatibility. Check the upstream revision or a tested release such as the upgrade proposed in PR #100.

Verify sats to USDC, sats to USDT, both reverse directions and each direct stablecoin pair independently. For each, record route availability, provider, quoted service charge, settled amount and partner ledger credit. Unsupported pairs stay unavailable. Available routes without collection stay open with zero GYS charge. Never synthesize a direct swap from two separately charged transactions. Do not apply the conversion rate to ordinary Lightning transfers.

## LN Markets partner review

Prioritize LN Markets for a BTC/USD inverse pilot. Its Lightning account, isolated margin and sats accounting fit Sats Tap. Its terms transfer custody at deposit and require written permission for intermediary activity. A public trading API is insufficient approval. Keep real orders and fund movements disabled.

Request written confirmation of embedded distribution, eligible markets including India, sandbox access, per-user delegated permissions, attribution for both sides of each trade, net fee share after discounts, ledger exports, settlement schedule and termination rights. Require independent withdrawal access if GYS is unavailable. Never pool customer balances or ask users for withdrawal API secrets.

- https://docs.lnmarkets.com/en/perps/
- https://docs.lnmarkets.com/en/api/
- https://cdn.lnmarkets.com/documents/tos/2.1.html
