# Commercial sensitivity and internal reporting

These are planning assumptions. No venue has agreed to these terms. Actual revenue is unavailable.

Assume each $1M of eligible executed turnover generates $1,000 in venue fees (10 bps, each fill counted once). Deduct 10% in rebates before sharing 20%, 25% or 30% with GYS. Allow 5% of that commission for partner deductions. Infrastructure costs $1,500 per month plus $10 per $1M, payments $50 per $1M and acquisition $240 per $1M (20 new traders at $12 each). Values are rounded to cents. Engineering, taxes, legal reviews and incident costs are excluded.

**The acquisition assumption makes every scenario loss-making.** At a 25% share GYS keeps $213.75 per $1M after partner deductions. That leaves $153.75 for acquisition before fixed costs, below the $240 assumption. With organic distribution and zero incremental acquisition spend the modeled break-even is about $9.76M per month at 25%. Measure actual cost per retained user before paying for traffic. Require auditable rebate tiers and chargeback rules. Avoid incentives tied to excessive trading.

The two gross commission columns implicit at 20% and 30% equal 0.8 and 1.2 times the displayed 25% gross. Deductions scale with share. Generate with `node scripts/sats-tap-report.mjs model`.

## Scenario only · USD per month

| Volume | Venue fees | Rebates | Gross at 25% | Deductions | Infrastructure | Payments | Acquisition | Net 20% | Net 25% | Net 30% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| $100,000.00 | $100.00 | $10.00 | $22.50 | $1.13 | $1,501.00 | $5.00 | $24.00 | -$1,512.90 | -$1,508.63 | -$1,504.35 |
| $1,000,000.00 | $1,000.00 | $100.00 | $225.00 | $11.25 | $1,510.00 | $50.00 | $240.00 | -$1,629.00 | -$1,586.25 | -$1,543.50 |
| $5,000,000.00 | $5,000.00 | $500.00 | $1,125.00 | $56.25 | $1,550.00 | $250.00 | $1,200.00 | -$2,145.00 | -$1,931.25 | -$1,717.50 |
| $10,000,000.00 | $10,000.00 | $1,000.00 | $2,250.00 | $112.50 | $1,600.00 | $500.00 | $2,400.00 | -$2,790.00 | -$2,362.50 | -$1,935.00 |
| $25,000,000.00 | $25,000.00 | $2,500.00 | $5,625.00 | $281.25 | $1,750.00 | $1,250.00 | $6,000.00 | -$4,725.00 | -$3,656.25 | -$2,587.50 |
| $50,000,000.00 | $50,000.00 | $5,000.00 | $11,250.00 | $562.50 | $2,000.00 | $2,500.00 | $12,000.00 | -$7,950.00 | -$5,812.50 | -$3,675.00 |
| $100,000,000.00 | $100,000.00 | $10,000.00 | $22,500.00 | $1,125.00 | $2,500.00 | $5,000.00 | $24,000.00 | -$14,400.00 | -$10,125.00 | -$5,850.00 |
| $500,000,000.00 | $500,000.00 | $50,000.00 | $112,500.00 | $5,625.00 | $6,500.00 | $25,000.00 | $120,000.00 | -$66,000.00 | -$44,625.00 | -$23,250.00 |
| $1,000,000,000.00 | $1,000,000.00 | $100,000.00 | $225,000.00 | $11,250.00 | $11,500.00 | $50,000.00 | $240,000.00 | -$130,500.00 | -$87,750.00 | -$45,000.00 |

## Internal dashboard

Run `node scripts/sats-tap-report.mjs` for the default unavailable state. No authenticated feed is connected. The Markdown dashboard is a local finance tool. Keep statements and outputs off the public site. Proposed input contract only, subject to provider approval.

- In a controlled finance environment pin the independently verified provider public key PEM path in GYS_STATEMENT_KEY and bind GYS_STATEMENT_ISSUER and GYS_STATEMENT_ACCOUNT. Never use a key supplied with an incoming statement. Use `node scripts/sats-tap-report.mjs statement data.json signature.bin YYYY-MM` for one complete month. The raw detached Ed25519 signature must cover the exact JSON bytes. Never sign a practice export to create a statement.
- The JSON object contains schema gys.statement.v1, issuer, account, month YYYY-MM, currency USD, complete true, totalVolume, totalNet, totalPaid and rows. Include both the requested UTC month and complete preceding month for retention. Totals cover the requested month only. Monetary fields are integer USD cents unless specified as sats. Provider supplies the USD conversion basis. Each row has unique id, ISO date YYYY-MM-DD and type. Identifiers contain only ASCII letters, digits, underscores and hyphens.
- Trade rows use type trade and include pseudonymous trader, referral, volume, gross (commission after rebates), deductions, paid and settlement identifier for paid amounts. Count filled turnover only. Net commissions subtract partner deductions. Paid and due are provider ledger states. Revenue per trader uses net commissions before operating costs.
- Deposit and withdrawal rows use type deposit or withdrawal with expected and actual integer sats after disclosed fees. A null actual means pending. The report flags discrepancies within provider data. Match payment hashes against independently reconciled wallet receipts and verify commission payouts separately before booking revenue. No independent wallet reconciliation or payout authorization is implemented.
- Before automation require signature key rotation, access controls, immutable statement versioning, correction handling, duplicate protection across statement revisions and independent cash reconciliation. No live API, user trading permissions or withdrawal rights are needed to run this report.
