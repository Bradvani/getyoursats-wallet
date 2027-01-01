# Sats Tap | Venue decision and partner brief

**24 December 2026 · Research and proposed terms · Introduction delivered. No trade made**

Prioritise LN Markets for a permissioned Signet pilot. Keep the wallet’s existing payment paths separate. The strongest alternative for an exchange integration is Bitfinex, subject to proving a complete BTC settlement path. Hyperliquid and Pacifica make attribution easier but introduce different assets and rails. A fee split of zero is the only defensible booked amount until a partner contract and a reconciled statement exist.

## Weighted comparison

Scores measure documented product fit, not solvency or the probability of approval. Each column shows awarded points out of its header weight. Unverified capabilities earn zero. A retired service is excluded outright. References in the profiles below support the inputs.

- BTC (25) awards 10 for native Bitcoin margin and 15 for inverse Bitcoin settlement.
- Lightning (20) awards 10 per direction. Separate exchange wallets need an additional integration test.
- Integration (15) awards 5 each for documented order entry, streaming and a test environment.
- Distribution (15) awards 5 for a published affiliate route, 10 instead for builder attribution and a further 5 for confirmed embedded rights.
- Risk (15) awards 5 each for documented isolated margin, published liquidation rules and a documented user-controlled collateral exit independent of operator solvency.
- Retail fit (10) awards 5 for a confirmed small order unit of USD 10 or less and 5 for a confirmed 100× maximum in the relevant product. Neither implies universal eligibility.

| Candidate | BTC | Lightning | Integration | Distribution | Risk | Retail fit | Total / 100 |
|---|---:|---:|---:|---:|---:|---:|---:|
| LN Markets | 25 | 20 | 15 | 0 | 10 | 10 | **80** |
| Bitfinex | 10 | 20 | 15 | 5 | 10 | 5 | **65** |
| Deribit | 25 | 0 | 15 | 0 | 5 | 5 | **50** |
| Hyperliquid | 0 | 0 | 15 | 10 | 10 | 0 | **35** |
| Pacifica | 0 | 0 | 15 | 10 | 10 | 0 | **35** |
| Aster | 0 | 0 | 15 | 10 | 0 | 0 | **25** |
| Variational Omni | 0 | 0 | 5 | 0 | 10 | 0 | **15** |
| DLC Markets design | 10 | 0 | 0 | 0 | 0 | 0 | **10** |
| Kollider, BitMEX, 10101 | — | — | — | — | — | — | Retired |

A score cannot override licensing, custody, eligibility or safety gates. Active documentation is evidence of an offering, not a live uptime check. No venue has demonstrated a signed GYS white-label agreement, guaranteed spread, minimum fill size for every jurisdiction or verified incident-free history. No live quotes were compared. Confirm each missing field in writing before treating any candidate as launchable.

## Evidence by venue

### LN Markets

[Bitcoin contract](https://lnmarkets.com/markets/bitcoin-perp/) · [Execution and maintenance](https://docs.lnmarkets.com/en/perps/) · [REST and Signet](https://docs.lnmarkets.com/en/api/) · [Stream](https://docs.lnmarkets.com/en/stream/subscriptions/inverse_perp-btc_usd-ticker/) · [Verification](https://docs.lnmarkets.com/en/verification/) · [Terms v2.1](https://cdn.lnmarkets.com/documents/tos/2.1.html)

- The inverse BTC/USD product uses sats for margin and results. Both Lightning directions are available. The Lightning deposit floor is 1,000 sats. One contract represents USD 1. A deposit floor does not establish a minimum order. Query the current instrument step, fees and funding reserve before calculating available leverage. At a hypothetical USD 100,000/BTC, 1,000 sats buys USD 1 of collateral. At 2× the gross exposure is USD 2 before reserves and rounding.
- The venue is principal to the trade. Its basket uses Binance, Bybit and OKX. Unrealised results use mark. Size-specific execution prices govern fills, stops and liquidation. A last-price candle cannot prove that a stop triggered. Maintenance reserves trade fees. Standard published charges start at 10 basis points on each fill and can decline to 6. Funding occurs at 00, 08 and 16 UTC with positive rates paid by longs. Funding is separate from attributable trading fees.
- API v3 offers Signet. Prefer the current perp interface. The legacy futures interface treats a client identifier as a reusable tag. A unique client ID on the newer interface gives conflict detection. After an ambiguous result retrieve the actual order. A conflict alone cannot prove a fill.
- Terms §§3, 5, 9 and 10 require prior approval for intermediary activity, transfer custody on deposit and limit API commercialisation and price redistribution. The licence for personal use does not cover a public practice chart or derived candles. Venue balances are contractual claims without deposit protection. Verification volumes are tiered. Require a provider eligibility response for every live account. No signed rebate, broker status, incident history attestation or guaranteed access to withdrawals has been obtained.

### Other venues

| Venue and evidence | Market mechanics | Integration and decision |
|---|---|---|
| Bitfinex · [Derivatives](https://support.bitfinex.com/hc/en-us/articles/360035475374-Derivatives-Trading-on-Bitfinex) · [Lightning](https://support.bitfinex.com/hc/en-us/articles/360039801053-Lightning-Network-BTC-LN-BTC-Deposits-Withdrawals) · [API](https://docs.bitfinex.com/) · [Paper](https://support.bitfinex.com/hc/en-us/articles/900001525006-Paper-Trading-at-Bitfinex-test-learn-and-simulate-trading-strategies) · [Affiliate](https://www.bitfinex.com/affiliates/) | BTC or USDt collateral in a derivatives wallet. Isolated, up to 100× subject to tiers. Funding can erode collateral and breach maintenance. | Custodial. Intermediate or higher verification in approved locations. REST, WebSocket and paper trading. Verify symbol minimum, actual payout currency, wallet transfers, Lightning limits and whether referrals cover derivatives. [US DOJ on the 2016 theft](https://www.justice.gov/archives/opa/pr/bitfinex-hacker-sentenced-money-laundering-conspiracy-involving-billions-stolen). |
| Deribit · [Contract](https://support.deribit.com/hc/en-us/articles/31424954847133-Inverse-Perpetual) · [Tiers](https://support.deribit.com/hc/en-us/articles/39858424876829-Standard-Margin-Requirements-by-Instrument) · [Liquidations](https://support.deribit.com/hc/en-us/articles/25944769313309-Liquidations) · [API](https://docs.deribit.com/articles/deribit-quickstart) | BTC inverse, USD 10 minimum, 50× in smallest published standard bracket. Funding cap ±0.5%. Incremental position reduction. | Custodial. [KYC](https://support.deribit.com/hc/en-us/articles/25944487291549-Know-Your-Customer-KYC), jurisdiction review, test API and WebSocket. No verified direct Lightning loop. [2022 hot wallet theft](https://insights.deribit.com/exchange-updates/1-november-incident-report-and-next-steps/) of roughly USD 28m. |
| Hyperliquid · [Contracts](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/contract-specifications) · [Tiers](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/margin-tiers) · [Liquidation](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations) · [Builders](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/builder-codes) · [API](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api) | Standard BTC perp uses USDC. Up to 40× at lower tier, 20× above USD 150m. Isolated available. [Hourly funding](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding) and mark-based liquidation. | Signed orders, WebSocket and testnet. Builder fee needs revocable user approval. It is an extra charge, distinct from rebate sharing. Chain, bridge, validator and forced settlement risk. [JELLY intervention](https://t.me/s/hyperliquid_announcements/344) illustrates discretionary delisting. |
| Pacifica · [Margin](https://docs.pacifica.fi/trading-on-pacifica/margin-and-leverage) · [Funding](https://docs.pacifica.fi/trading-on-pacifica/funding-rates) · [Security](https://docs.pacifica.fi/trading-on-pacifica/fund-security) · [Builder](https://docs.pacifica.fi/programs/builder-program) · [Docs](https://docs.pacifica.fi/llms.txt) | USDC account, isolated or cross. Hourly funding. [Liquidation](https://docs.pacifica.fi/trading-on-pacifica/liquidations) escalates from market execution to backstop and auto-deleveraging. [BTC example](https://docs.pacifica.fi/api-documentation/api/rest-api/markets/get-market-info) shows 50× and minimum 10. Refresh both at runtime. | REST, WebSocket and testnet. User-signed fee ceiling with per-order waiver. Bridge, multisig and withdrawal budgets expose operational dependencies. |
| Aster · [V3 API and testnet](https://github.com/asterdex/api-docs) · [Futures](https://github.com/asterdex/api-docs/blob/master/V3%28Recommended%29/EN/aster-finance-futures-api-v3.md) | BTCUSDT market, funding, liquidation streams and per-symbol filters documented. Treat examples as schema only. No confirmed native sats settlement. | Agent wallet, builder commissions, WebSocket and testnet. Some authenticated endpoints require a funded linked wallet. Confirm actual leverage, custody controls, collateral haircuts and liquidation policy before any pilot. |
| Variational Omni · [Margin](https://docs.variational.io/omni/trading/margin) · [Costs](https://docs.variational.io/omni/trading/fees) · [API index](https://docs.variational.io/llms.txt) · [Terms](https://docs.variational.io/legal/terms-of-use) | USDC isolated/cross with maintenance thresholds. RFQ model. Spread monetisation means a share of published zero trading fees generates zero. | Current index lists order and fill specifications. Confirm actual access, stream and sandbox before relying on them. Counterparty pricing, liquidity provider and contract risks. Restricted jurisdictions apply. |

For the four non-Bitcoin settlement systems, require written jurisdiction, KYC, incident and recovery disclosures. Wallet signatures alone cannot establish eligibility. USD-linked claims and tokenised BTC add exchange, bridge, issuer or depeg risk. A nominal sats display cannot remove this exposure.

### Discontinued and emerging paths

[Kollider](https://kollider.substack.com/p/announcing-the-closure-of-kollider) announced its shutdown in 2023. [BitMEX](https://www.bitmex.com/wind-down/) ceased trading in September 2026. [10101](https://10101.finance/blog/10101-is-shutting-down/) wound down in 2024. Preserve independent account recovery and withdrawal access in case an integration ends.

[DLC Markets](https://dlcmarkets.com/whitepaper.pdf) describes Bitcoin OTC derivatives settled through Discreet Log Contracts. [10101’s channel design](https://10101.finance/blog/dlc-channels-demystified/) offers an engineering reference. Bitcoin collateral under conditional settlement can reduce exposure to an exchange failure. Oracle liveness, stale attestations, refund delays, on-chain fees, liquidity and disputed close procedures still matter. No production-ready retail Lightning perpetual endpoint was verified. Keep this as an independently audited longer-term alternative.

## Distribution and compliance decision

**No live territory is approved.** This is a legal review checklist for counsel, not a conclusion about any user’s eligibility.

| Market | Evidence | Release decision |
|---|---|---|
| India | [RBI LRS FAQ](https://rbi.org.in/Commonman/English/Scripts/FAQs.aspx?Id=3347) on overseas margin remittances and [FIU-IND annual report](https://fiuindia.gov.in/pdfs/downloads/AnnualReport2024_25.pdf#page=75) on VDA reporting entities | Keep closed. Obtain written advice on FEMA, overseas margin, the treatment of BTC transfers, derivatives distribution, referral compensation, FIU registration, PMLA, tax and advertising. A BTC transfer cannot be assumed to avoid remittance rules. A provider’s registration would not establish GYS eligibility. |
| UK | [FCA retail restriction](https://www.fca.org.uk/news/press-releases/fca-bans-sale-crypto-derivatives-retail-consumers) | Exclude retail distribution, promotion and acquisition for these products. Separately review educational practice communications. |
| EEA | [ESMA February 2026 statement](https://www.esma.europa.eu/press-news/esma-news/esma-reminds-firms-their-obligations-under-cfd-product-intervention-measures) | Check classification country by country. Where CFD intervention applies, evaluate leverage limits, loss protection, mandatory warnings, incentives and close-out rules before approving any interface. |
| US and other territories | [LN Markets eligibility §3](https://cdn.lnmarkets.com/documents/tos/2.1.html) | Exclude US and its territories, St Vincent and the Grenadines, applicable sanctions exclusions and any other restricted market. Require country-specific written clearance elsewhere. |

Before onboarding, funding and each exposure increase, revalidate the venue’s signed account status, applicable age threshold (at least 18 or higher local majority), residence, location, citizenship, sanctions checks, limits, audience and policy version on the server. Fail closed on expiry, disagreement or unavailable checks. Retain only references necessary for audit. Give restricted users a lawful route to support, reduce exposure and recover funds. Review data transfers, deletion, retention and the rights of excluded users with counsel. Keep ordinary wallet features independent.

## Proposed technical annex

1. **Separation.** Keep practice, trade and wallet ledgers distinct. Practice cannot issue a spending intent. Use partner-hosted onboarding and separate user accounts. Do not collect withdrawal secrets or pool customer money. Obtain expiring scoped grants, store them server-side with rotation and revoke on unlink. Require separate passkey approval binding account, amount, expiry, fees and destination for each transfer.
2. **Prices.** Obtain rights covering display, aggregation, caching, history and simulated trading. Request sequence numbers, timestamp and replay policy. Recover gaps using snapshots and completed candles. Label uncertain stop ordering when a candle crosses multiple triggers. Freeze new trades on stale inputs. Never use spot as proof of a live perpetual fill.
3. **Execution.** Introduce a unique durable intent before calling the venue. Bind it to account and reviewed economics. Track submitted, unknown, partial, filled, rejected and cancelled separately. Deduplicate fills by account and venue fill ID. Reconcile REST state and stream events after reconnect. Do not retry a lost acknowledgement under a fresh identifier. Deny new exposure during suspension and preserve safe cancellation, reduce-only exits and withdrawals.
4. **Lightning.** Match partner account, network, payee, amount, payment hash, expiry and fee cap. A deposit requires the wallet receipt and provider credit. A withdrawal requires a fresh wallet invoice, provider debit and verified wallet receipt. Hold uncertain transfers for reconciliation. Deduplicate webhooks, check signatures against raw bytes, enforce time bounds and reconcile independently. Retain auditable references without invoice secrets.
5. **Market quality test.** After approval, sample both sides at matched times for USD 1, 10, 100, 1,000 and 10,000 notionals across weekdays, weekends, volatility and funding windows. Record unsupported sizes separately. Compare executable bid/ask spread, difference from mark, effective costs including fees and funding, rejection rate, stale time, median and 95th percentile latency. Signet confirms mechanics only. Require permissioned production read-only observations before making liquidity claims.
6. **Commercial proof.** Request immutable attribution per fill including rebates, reversals, currency, settlement reference and partner statement IDs. Reconcile gross eligible fees against fills before multiplying by a contracted rate. Keep projections separate. Reject unexplained differences. Include a kill switch, independent review of tenant isolation, external incident history, financial condition, reserve segregation, insolvency rank, audit rights, withdrawal service levels and an orderly exit drill.

## Initial proposal draft | Revised introduction delivered on 24 December 2026

**Subject — GetYourSats × LN Markets | Lightning-funded BTC/USD pilot**

Hi LN Markets team,

We’re building Sats Tap inside GetYourSats, a self-custodial Bitcoin wallet. We want users to practise with virtual sats first. Eligible adults could then open their own LN Markets account and transfer only the sats they choose to trade. The wallet would never replenish a position automatically.

We’d like to explore a Signet pilot covering a Lightning deposit, an isolated BTC/USD order, a close and a withdrawal to the same user’s wallet. We’d also test lost acknowledgements, account restrictions and withdrawal access during a trading outage.

Could you confirm the following?

- Written permission for embedded distribution, separately licensed practice data and a list of supported markets and client categories, including your position on India.
- Hosted verification, delegated account access, scoped trade permissions, invoice verification, signed event delivery and independent user withdrawals.
- Current lot sizes, funding conventions, fee reserves, liquidation triggers, sandbox parity and size-specific quotes.
- A 20–30% share of eligible trading fees on attributed opening and closing fills, without an added spread. We’d like to agree on tier discounts, exclusions, settlement cadence, clawbacks and sample reconciliation files.
- Operational contacts, incident disclosures, custody arrangements and exit procedures if the partnership ends.

We can bring a practice walkthrough and a proposed acceptance test for the funding and withdrawal flow. Would your product and partnerships teams be available for a technical review?

Bharat  
GetYourSats
