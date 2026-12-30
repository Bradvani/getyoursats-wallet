// Local compatibility check, never bundled by the wallet. No execution routes.
import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const origin = 'https://api.signet.lnmarkets.com/v3';
const pair = 'instrument=inverse_perp&pair=btc_usd';
const matches = (x) => x?.instrument === 'inverse_perp' && x.pair === 'btc_usd';
const positive = (x) => Number.isFinite(x) && x > 0;
function requireShape(ok, reason) {
  if (!ok) throw Error(reason);
}
function time(s) {
  return typeof s === 'string' && s.endsWith('Z') ? Date.parse(s) : NaN;
}

export function validate(marketList, ticker, page, now) {
  const list = Array.isArray(marketList) ? marketList.filter(matches) : [];
  const m = list[0];
  requireShape(
    list.length === 1 &&
      m.status === 'released' &&
      m.baseAsset === 'btc' &&
      m.quoteAsset === 'usd' &&
      m.quantityUnit === 'usd' &&
      positive(m.quantityStep) &&
      positive(m.tickSize) &&
      positive(m.fundingIntervalHours) &&
      Array.isArray(m.marginModes) &&
      m.marginModes.includes('isolated') &&
      positive(m.maxLeverage),
    'Unexpected or unavailable BTC/USD contract',
  );
  const at = time(ticker?.time),
    next = time(ticker?.fundingTime);
  requireShape(
    matches(ticker) &&
      positive(ticker.mark) &&
      positive(ticker.lastPrice) &&
      Number.isFinite(ticker.fundingRate) &&
      next > now &&
      next - at <= m.fundingIntervalHours * 3600000 + 5000 &&
      at <= now + 5000 &&
      now - at < 60000,
    'Stale or malformed ticker',
  );
  requireShape(Array.isArray(ticker.prices) && ticker.prices.length > 0, 'Missing execution buckets');
  let edge = 0;
  for (const p of ticker.prices) {
    requireShape(
      p?.minSize === edge &&
        positive(p.maxSize) &&
        p.maxSize > edge &&
        positive(p.bidPrice) &&
        positive(p.askPrice) &&
        p.bidPrice <= p.askPrice,
      'Invalid execution buckets',
    );
    edge = p.maxSize;
  }
  requireShape(
    matches(page) && Array.isArray(page.data) && page.data.length >= 2 && page.data.length <= 6,
    'Invalid candle page',
  );
  let previous;
  for (const c of page.data) {
    const t = time(c?.time);
    requireShape(
      Number.isSafeInteger(t) &&
        t % 60000 === 0 &&
        t <= now &&
        (previous === undefined ? now - t < 120000 : previous - t === 60000) &&
        [c.open, c.high, c.low, c.close].every(positive) &&
        c.high >= Math.max(c.open, c.close) &&
        c.low <= Math.min(c.open, c.close) &&
        Number.isFinite(c.volume) &&
        c.volume >= 0,
      'Invalid or discontinuous candles',
    );
    previous = t;
  }
  return {
    contract: 'pass',
    isolated: true,
    leverageCeiling: Math.min(100, Math.floor(m.maxLeverage)),
    ticker: 'pass',
    candles: 'pass',
  };
}

// Only inspect evidence. Account and direction come from the authenticated
// request context, never from a browser or an untrusted payment callback.
function inspectRow(direction, row) {
  const valid = (ok) => requireShape(ok, 'Invalid Lightning history record');
  valid(row && typeof row.id === 'string' && row.id.trim().length > 0 &&
    Number.isSafeInteger(row.amount) && row.amount > 0 &&
    typeof row.paymentHash === 'string' && /^[a-f0-9]{64}$/i.test(row.paymentHash) &&
    Number.isFinite(time(row.createdAt)));
  if (direction === 'deposits') {
    valid(!('status' in row));
    if (row.settledAt == null) return 'pending';
    valid(time(row.settledAt) >= time(row.createdAt));
    return 'venue-settled';
  }
  valid(direction === 'withdrawals' && !('settledAt' in row) &&
    ['processing', 'processed', 'failed'].includes(row.status));
  if (row.fee != null) valid(Number.isSafeInteger(row.fee) && row.fee >= 0);
  return row.status;
}

export function reconcileLightning(intent, context, rows) {
  const check = (ok) => requireShape(ok, 'Inconsistent Lightning evidence');
  check(intent && context && typeof intent.account === 'string' && intent.account.trim() &&
    intent.account === context.account && intent.direction === context.direction &&
    ['deposits', 'withdrawals'].includes(intent.direction) &&
    typeof intent.paymentHash === 'string' && /^[a-f0-9]{64}$/i.test(intent.paymentHash) &&
    typeof intent.id === 'string' && intent.id.trim() &&
    Number.isSafeInteger(intent.amount) && intent.amount > 0 && Array.isArray(rows));
  let state = 'unknown';
  for (const row of rows) {
    const observed = inspectRow(context.direction, row);
    const sameHash = row.paymentHash.toLowerCase() === intent.paymentHash.toLowerCase();
    if (!sameHash && row.id !== intent.id) continue;
    check(state === 'unknown' && sameHash && row.id === intent.id && row.amount === intent.amount);
    if (observed === 'processed') {
      check(Number.isSafeInteger(intent.maxFee) && intent.maxFee >= 0 &&
        row.fee != null && row.fee <= intent.maxFee);
    }
    state = observed;
  }
  return { state, retryAllowed: false, creditAllowed: false };
}

export async function checkSignet({
  history = false,
  env = process.env,
  request = fetch,
  clock = Date.now,
} = {}) {
  const credentials = history ? [env.LNM_SIGNET_KEY, env.LNM_SIGNET_SECRET, env.LNM_SIGNET_PASSPHRASE] : [];
  if (history)
    requireShape(
      credentials.every((x) => typeof x === 'string' && /^[!-~]{1,1024}$/.test(x)),
      'Missing or invalid Signet credentials',
    );
  async function get(route, privateRead = false) {
    const url = new URL(origin + route);
    const headers = { Accept: 'application/json' };
    if (privateRead) {
      const [key, secret, pass] = credentials;
      const ts = String(clock());
      headers['LNM-ACCESS-KEY'] = key;
      headers['LNM-ACCESS-PASSPHRASE'] = pass;
      headers['LNM-ACCESS-TIMESTAMP'] = ts;
      headers['LNM-ACCESS-SIGNATURE'] = createHmac('sha256', secret)
        .update(ts + 'get' + url.pathname + url.search)
        .digest('base64');
    }
    let response;
    try {
      response = await request(url, {
        method: 'GET',
        headers,
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw Error('Signet request failed at ' + url.pathname);
    }
    requireShape(
      response.ok && !response.redirected && response.body,
      'Signet ' + url.pathname + ' HTTP ' + response.status,
    );
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 1048576) throw Error();
        chunks.push(chunk);
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw Error('Invalid Signet response at ' + url.pathname);
    }
  }
  const [markets, ticker, bars] = await Promise.all([
    get('/markets'),
    get('/perp/ticker?' + pair),
    get('/perp/candles?' + pair + '&range=1m&limit=6'),
  ]);
  const result = validate(markets, ticker, bars, clock());
  if (history) {
    for (const direction of ['deposits', 'withdrawals']) {
      const page = await get('/account/' + direction + '/lightning?limit=1', true);
      requireShape(
        Array.isArray(page?.data) && page.data.length <= 1 && (page.nextCursor === null || Number.isFinite(time(page.nextCursor))),
        'Unexpected Lightning history envelope',
      );
      for (const row of page.data) inspectRow(direction, row);
    }
  }
  return { ...result, lightningHistory: history ? 'pass' : 'not requested', execution: 'disabled' };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    requireShape(
      !args.length || (args.length === 1 && args[0] === '--history-check'),
      'Expected no arguments or --history-check',
    );
    console.log(JSON.stringify(await checkSignet({ history: args.length === 1 })));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}

// Offline only. Each page carries the trusted request context and the cursor
// used to request it. A truncated search cannot rule out conflicting evidence.
export function reconcileLightningPages(intent, pages) {
  const check = (ok) => requireShape(ok, 'Invalid Lightning history sequence');
  check(Array.isArray(pages) && pages.length > 0 && pages.length <= 20);
  const rows = [];
  let cursor = null;
  for (const [index, page] of pages.entries()) {
    check(page && page.account === intent?.account && page.direction === intent?.direction &&
      page.cursor === cursor && Array.isArray(page.data) && page.data.length <= 1000);
    if (page.nextCursor === null) {
      check(index === pages.length - 1);
    } else {
      check(Number.isFinite(time(page.nextCursor)) &&
        (cursor === null || time(page.nextCursor) < time(cursor)));
    }
    rows.push(...page.data);
    cursor = page.nextCursor;
  }
  const result = reconcileLightning(intent, pages[0], rows);
  return cursor === null ? result : { ...result, state: 'unknown' };
}
