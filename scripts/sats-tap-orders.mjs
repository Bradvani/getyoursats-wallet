// Offline order reconciliation. Inputs must already be authenticated, normalised
// and scoped to the venue account. No network, credentials or dispatch capability.
const check = (ok) => { if (!ok) throw Error('Inconsistent order evidence'); };
const validId = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s);
const units = (n) => Number.isSafeInteger(n) && n >= 0;
const market = 'inverse_perp:btc_usd';

// For a locally persisted order whose submission outcome is uncertain.
// A conflict or timeout never permits a fresh submission from this module.
export function reconcileOrder(intent, fills, snapshot = null) {
  check(intent && validId(intent.account) && validId(intent.clientId) &&
    intent.market === market && ['long','short'].includes(intent.side) &&
    units(intent.quantity) && intent.quantity > 0 && Array.isArray(fills));
  const matches = (x) => x && x.account === intent.account && x.clientId === intent.clientId &&
    x.market === intent.market && x.side === intent.side;
  const unique = new Map();
  let filled = 0, fees = 0;
  for (const f of fills) {
    check(matches(f) && validId(f.fillId) && units(f.quantity) && f.quantity > 0 &&
      units(f.feeSats) && units(f.priceCents) && f.priceCents > 0);
    const prior = unique.get(f.fillId);
    if (prior) {
      check(prior.quantity === f.quantity && prior.feeSats === f.feeSats && prior.priceCents === f.priceCents);
      continue;
    }
    unique.set(f.fillId, f);
    filled += f.quantity;
    fees += f.feeSats;
    check(units(fees) && filled <= intent.quantity);
  }
  let status = 'unknown';
  if (snapshot !== null) {
    check(matches(snapshot) && snapshot.quantity === intent.quantity &&
      units(snapshot.filled) && snapshot.filled <= intent.quantity &&
      ['open','filled','cancelled','rejected'].includes(snapshot.state));
    if (snapshot.state === 'filled') check(snapshot.filled === intent.quantity);
    if (snapshot.state === 'rejected') check(snapshot.filled === 0 && filled === 0);
    if (snapshot.state === 'cancelled') check(snapshot.filled < intent.quantity);
    if (snapshot.state === 'open') check(snapshot.filled < intent.quantity);
    if (snapshot.filled === filled) {
      status = snapshot.state === 'open' && filled ? 'partial' : snapshot.state;
    }
  }
  const terminal = ['filled','cancelled','rejected'].includes(status);
  return {
    status, filled, feeSats: fees, unmatchedQuantity: intent.quantity - filled,
    releaseUnfilledReservation: terminal && filled < intent.quantity,
    lookup: terminal ? null : '/perp/isolated/trade?clientId=' + encodeURIComponent(intent.clientId),
  };
}
