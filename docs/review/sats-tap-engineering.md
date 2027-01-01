# Sats Tap engineering record · 24 December 2026

## Release boundary

Continue PR 112 in Bradvani/getyoursats-wallet. The original a7754f7 simulator kept one position in memory, closed at spot, lacked history and discarded the practice account on exit. Its combined fee disclosure is a separate workstream. No conversion, ramp, recurring purchase, wallet permission or signing change belongs to this update.

The wallet menu requires VITE_SATS_TAP_PRACTICE=true. The separate protected review build uses npx vite build -c sats-tap.config.mjs and /sats-tap.html. Only the terminal, React, number formatter and public /api/market-rates handler are required. It does not boot the wallet. No live mode flag or live credentials exist. Vercel preview builds can be removed independently. For wallet rollback unset the practice flag and redeploy. Do not erase local accounts. Preview and wallet have separate browser origins and therefore separate practice histories.

## Simulation contract

- One device-local virtual account per origin. One exclusive Web Lock. No cross-device sync. Local storage can be edited, shared by users of the same browser or cleared. It must never be accepted as evidence of income, identity, collateral or entitlements. Reset preserves leverage caps and pauses. Reopen after a failed lock. Data corruption blocks overwrites.
- Integer sats, cents and inverse P&L with BigInt intermediates. 1,000 sats minimum plus entry cost. Default 2×, maximum 100×. Exposure fixed at entry, margin adjustable separately. Market slippage of 2 bps against the trader, 10 bps per fill, maintenance 50 bps plus exit reserve. Each complete 8 hours from entry applies 1 bp funding, long pays short. These are model parameters. No venue parity claim.
- Up to 20 positions and orders combined. Orders reserve funds immediately. A resting limit fills at its limit on a crossing sample. Liquidation precedes stop, trailing stop and target on that observation. No order book, size impact, queue priority or partial fill model. Partial exits are user-directed. Trade IDs deduplicate local entry. History exports and practice cards contain no wallet identifiers.
- Existing indicative BTC rates checked every 10 seconds while visible. Two-minute expiry, feed failures disable entries and closes without a valid fallback. OHLC is aggregated only from observations. No backfill, volume or claim of tick data. A quiet first chart grows from the first sample. Missed movements are not reconstructed. Require licensed historical candles and a sequence-checked stream before representing venue fills. Validate source, event time and cursors, backfill holes and replay in timestamp order. Never use spot as a live venue mark.
- Local test scope includes Vitest, reporting tests, strict TypeScript, ESLint, production-mode standalone build and headless Chromium using a controlled response at 320, 375, 768 and 1280 CSS pixels. Exercise review, confirm, second-tab lock, reload, half close and full close. Remaining checks include real Safari, installed PWA, Samsung Internet, low-end Android, background recovery, offline quota, accessibility review and localization. UI currently English with wallet fiat equivalent.

## Live boundary and failure handling

All remaining items below are design requirements. No live provider account, invoice, withdrawal, auth grant, order or reconciliation worker is installed.

1. Require partner distribution rights, country-by-country counsel review, data licence, age and server eligibility checks, partner-hosted onboarding and explicit custody acceptance. Default deny on missing or expired evidence. Maintain separate controls for opening, closing and withdrawals. Test suspension without cutting off safe withdrawals. Use no pooled account.
2. Issue short-lived account-bound sessions. Store delegated scopes server-side using a managed secret store. No master or wallet credentials. Separate read, order and withdrawal privileges. Treat terminal code sharing the wallet origin as trusted wallet code for review. Isolate real execution behind a separate origin and a narrow message contract.
3. Bind an expiring intent to account, amount, asset, fees, venue, direction and destination. Show wallet balance and all costs, verify invoice network, payee, amount, hash and expiry, then use the existing passkey payment gateway exactly once. No auto top-up. For withdrawals issue a fresh wallet invoice and confirm it against the intended wallet and partner withdrawal record. Never credit from a client callback.
4. Persist unique intent and provider IDs before dispatch. Transition prepared → authorised → submitted → settled or definitive failure. Unknown outcomes block retries pending provider lookup. Require signed webhook verification over raw bytes, timestamp bounds and unique event IDs. Reconcile to provider fills, funding, fees and Lightning payment hashes. Record partial fills independently. An order cancel is final only after fill reconciliation. No destructive rollback of outstanding records.
5. Require supervised sandbox tests for expiry, replay, timeouts, partials, outages, reconciliation after restart, jurisdiction changes, revocation, rate limits, closure-only mode and emergency recovery. Independent security assessment, payment operations review and explicit approval precede any restricted live beta.

## Commercial and distribution dependencies

See [venue review and unsent proposal](sats-tap-providers.md) and [model and reporting](sats-tap-economics.md). Initial outreach authorised and delivered. Further negotiation pending. Prefer educational practice cards and opt-in journals before any referral channel. Keep ChainReaction education distinct from a trading solicitation. No leverage rewards. Validate retention through opt-in aggregate measurement before paid acquisition.

## Verification log

- Standalone preview [review URL](https://getyoursats-wallet-iqqgnkvd2-bradvani-8798.vercel.app/sats-tap.html) uses the existing protected Vercel wallet project. HTML, compiled JS, CSS and BTC rate response returned 200 through Vercel. The preview uses a minimal dependency manifest and the existing server rate handler. It does not replace the primary build.
- Local Vitest using the repository's happy-dom setup passed 35 practice tests. Node 24 ran three report tests and four offline SQLite settlement scenarios. Run node --test tests/sats-tap-*.test.mjs. The latter is an acceptance model with synthetic authenticated facts, not connected payment code. It covers amount/account/expiry binding, duplicate reservation, timeout across reopen, delayed withdrawal during suspension, failure and dispute.
- Additional touch-emulated Chromium checks passed theme switch, zoom, fullscreen, cancellation, review invalidation, short position, outage freeze, recovery and PNG export. No trades, payments or counterparty messages were initiated.

## LN Markets compatibility · 24 December 2026

Outreach delivered to LN Markets support for routing to partnerships. No approval, pilot account or fee agreement yet. The provider document contains the earlier proposal draft. The sent introduction opened at 30% of eligible fees.

Run `node scripts/sats-tap-signet.mjs` with Node 24. This one-shot local diagnostic uses the [v3 Signet API](https://docs.lnmarkets.com/en/api/). It checks the BTC/USD inverse contract, isolated margin availability, tick and quantity fields, [ticker](https://docs.lnmarkets.com/en/api/perp-data/perp.getTicker/) freshness, size buckets and [one-minute candles](https://docs.lnmarkets.com/en/api/perp-data/perp.getCandles/). It does not persist or redistribute prices. No scheduled collection, browser connection, execution, wallet import or mainnet fallback. Two local runs passed against the public sandbox. The observed 100× market ceiling is not a user entitlement.

Run `node --test tests/sats-tap-signet.test.mjs` offline. Five tests cover public defaults, request signing with synthetic credentials, missing credentials, response integrity and error redaction.

For an authorised test account only, inject LNM_SIGNET_KEY, LNM_SIGNET_SECRET and LNM_SIGNET_PASSPHRASE into the local process from a secret manager. Use Signet read access limited to Lightning deposit and withdrawal history. Never put keys in chat, browser variables, source files or the deployed wallet. Run `node scripts/sats-tap-signet.mjs --history-check`. It requests a single item per direction and verifies response envelopes and available records. No order, deposit, withdrawal or transfer permission is required. Real authenticated reads remain untested. Remove the credentials after testing.

Keep [API and data permissions](https://cdn.lnmarkets.com/documents/tos/2.1.html) separate from reachability. Await written distribution rights, data licence and delegated account design before any user-facing venue integration. No feed or credentials are exposed to the practice preview. The next technical review should establish the Signet stream URL, per-user auth, unsupported territories, settlement evidence and partner attribution.

## 29 December 2026 | Pilot follow-up and order recovery

The follow-up reached LN Markets support. Requested a technical owner and confirmation of delegated Signet trading without withdrawal authority or shared API secrets. No commercial approval yet.

Run `node --test tests/sats-tap-*.test.mjs`. The offline reducer in scripts/sats-tap-orders.mjs matches a previously recorded intent against authenticated, normalised fills and a current venue snapshot. Quantities are integral contract steps. An uncertain outcome returns a lookup path for the original [v3 client ID](https://docs.lnmarkets.com/en/api/). A cancellation may release only the unfilled reservation after totals reconcile. Never treat a conflict as a fill. Reject inconsistent evidence and suspend further action pending investigation.

This model does not submit requests or release funds. Before integration, verify actual venue fill semantics, account binding, snapshot ordering and durable event ingestion. Synthetic partial fills test a general failure mode and do not establish that the venue supports partial fills.

## 30 December 2026 | Lightning history and delegated pilot

LN Markets confirmed API delegation and direct Lightning deposits and withdrawals. Subaccounts and referrals are planned. No agreed fee share, approved distribution territory or market data licence. Keep partner revenue at zero in the base case. Before a pilot obtain written approval covering embedded use, India eligibility, per-user credential issuance and revocation, order-only access and provider-hosted withdrawals.

The Signet history diagnostic checks one record per direction when available. Use only account:deposits:read and account:withdrawals:read. Empty results establish no record compatibility. See [deposits](https://docs.lnmarkets.com/en/api/deposits/account.getLightningDeposits/) and [withdrawals](https://docs.lnmarkets.com/en/api/withdrawals/account.getLightningWithdrawals/).

The offline reconcileLightning helper requires an existing venue ID, payment hash, amount in sats, direction and trusted account context. Processed withdrawals require a known fee within the approved cap in sats. No matching record means unknown, including when a page is incomplete. Duplicate or conflicting matches require investigation. No state permits automatic retries or credit. Independently confirm wallet settlement. Verify actual pending fields, fees, pagination and account binding with authorised Signet fixtures before connecting the helper. No live calls or wallet changes.

### Pilot follow-up and paginated evidence

The 30 December follow-up was delivered to LN Markets support for ticket 174347439. Delegation scopes, revocation, embedded market data rights, dedicated Signet access and India eligibility await confirmation.

Offline reconcileLightningPages accepts up to 20 pages of 1,000 records for one account and direction. Attach the request cursor (null initially) and trusted account and direction to each response. The model assumes strictly decreasing date cursors for newest-first results. Verify this assumption on Signet. Incomplete history yields unknown even on an early match. Conflicts across pages stop reconciliation. The one-record diagnostic remains unchanged.

### 30 December 2026 | Signet sizing and read-only recovery

Run `node scripts/sats-tap-signet.mjs --preview long 10000 2` or replace long with short. This local diagnostic uses anonymous Signet requests. Both directions passed against public Signet data. It never sends the budget or side to the venue. The estimate uses the relevant ask or bid, rounds USD quantity down to whole contract steps and rounds the estimated sat margin up. Exact tier boundaries and ambiguous sizes fail closed. Remaining sats exclude fees, funding and slippage. Verify rounding, account limits and tier semantics against authorised sandbox trades before relying on these estimates. No signed orders or user-facing quotes.

The server-side diagnostic readSignetTransfer(intent, options) accepts a persisted intent with direction, account, id, paymentHash, amount and withdrawal maxFee. Supply options.binding with account and key from trusted provisioning alongside Signet read credentials in options.env. Never derive this mapping from client input. Provisioning and account ownership verification remain external. The reader fixes the end time across up to 20 signed GETs of 100 rows each. A complete search means pagination ended for the request window only. Missing results and truncation remain unknown. Transport and validation errors must leave the intent unresolved. No automatic retry or ledger update. Private reads tested with synthetic responses only.

## 1 January 2027 | Practice release candidate

The separate conversion disclosure lives in #121. It is disabled by default. No provider collection changes here.

Use Try scenario for an isolated, deterministic practice account with 240 initial synthetic minutes. While visible, the scenario advances one simulated minute every 10 seconds. Pause auto stops automatic steps. Next minute remains available and restarts the interval when running. Only the active account samples prices. Returning to spot resumes from the next observed price. The standalone file build runs only the scenario. Browser storage and Web Locks are required. Synthetic open prices use the preceding close. No simulated sample becomes a wallet price. The archive accepts your own ascending BTC/USD minute CSV for chart inspection only. No automatic historical data service, redistribution or push notification is configured.

Tap limit and select a chart price, then copy it into the ticket. The chosen side stays unchanged and review is mandatory. RSI, EMA, MACD and Bollinger bands restart after a gap. Alerts run on samples. Exit statistics count partial exits individually. Gross losing exits accumulate against the optional daily cap until midnight UTC. A pause cancels remaining resting entries. It cannot prevent losses on existing positions or fills at the triggering sample.

The offline policy model in scripts/sats-tap-policy.mjs tests assumed verified approvals and revocation, fee caps, withdrawal-only and reduce-only controls. It cannot authenticate users, enforce server-side permissions or send payments. Live execution remains disabled.

Focused checks passed locally with 40 practice tests, 34 Node diagnostics and two separate disclosure tests. Standalone TypeScript, feature lint and production-mode preview build passed. Chromium emulation covered 320, 375, 760 landscape and 1280 CSS pixels for local file and served scenarios. Physical-device QA, provider authorisation and independent review remain open.

## 2 January 2027 | Standalone chart startup

Build with `npx vite build -c sats-tap.config.mjs`, then run `node scripts/sats-tap-package.mjs` to generate dist/Sats-Tap-Practice.html. The packaged terminal always uses the synthetic scenario, including when shown via HTTPS. A static chart remains visible if scripts cannot run. The served standalone preview starts in the scenario and can switch to spot. The integrated wallet keeps spot as its default and offers a separate simulated chart when the feed is unavailable. No synthetic observations enter the spot account.

When Web Locks or browser storage are unavailable, a temporary scenario can run without persistence. Existing locks and unreadable saved sessions stay protected. The temporary scenario is discarded on exit.
