import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { checkSignet, reconcileLightning, reconcileLightningPages, validate } from '../scripts/sats-tap-signet.mjs';
const now = Date.UTC(2026, 0, 1, 1, 0, 5);
const clock = () => now;
const iso = (ms) => new Date(now + ms).toISOString();
const pair = { instrument: 'inverse_perp', pair: 'btc_usd' };
function fixtures() {
  const markets = [
    {
      ...pair,
      status: 'released',
      baseAsset: 'btc',
      quoteAsset: 'usd',
      quantityUnit: 'usd',
      tickSize: 0.5,
      quantityStep: 1,
      fundingIntervalHours: 8,
      marginModes: ['isolated'],
      maxLeverage: 150,
    },
  ];
  const ticker = {
    ...pair,
    mark: 50,
    lastPrice: 51,
    time: iso(-500),
    fundingTime: iso(3600000),
    fundingRate: 0,
    prices: [{ minSize: 0, maxSize: 50, bidPrice: 49, askPrice: 50 }],
  };
  const candles = {
    ...pair,
    data: [0, 1, 2].map((i) => ({
      time: iso(-5000 - i * 60000),
      open: 49,
      high: 50,
      low: 48,
      close: 50,
      volume: 0,
    })),
  };
  return [markets, ticker, candles];
}
const env = { LNM_SIGNET_KEY: 'demo', LNM_SIGNET_SECRET: 'fixture', LNM_SIGNET_PASSPHRASE: 'example' };
function mock(calls) {
  const data = fixtures();
  return async (url, options) => {
    calls.push({ url, options });
    return Response.json(data[calls.length - 1] ?? { data: [], nextCursor: null });
  };
}
test('defaults to three anonymous GETs only even with env credentials', async () => {
  const calls = [];
  const result = await checkSignet({ env, clock, request: mock(calls) });
  assert.equal(result.execution, 'disabled');
  assert.equal(result.leverageCeiling, 100);
  assert.equal(calls.length, 3);
  for (const { url, options } of calls) {
    assert.equal(url.origin, 'https://api.signet.lnmarkets.com');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(Object.keys(options.headers), ['Accept']);
  }
});
test('explicit history mode signs only the two read paths including query', async () => {
  const calls = [];
  const result = await checkSignet({ env, clock, request: mock(calls), history: true });
  assert.equal(calls.length, 5);
  assert.equal(result.lightningHistory, 'pass');
  for (const [i, dir] of ['deposits', 'withdrawals'].entries()) {
    const { url, options } = calls[i + 3];
    const path = '/v3/account/' + dir + '/lightning?limit=1';
    assert.equal(url.href, 'https://api.signet.lnmarkets.com' + path);
    assert.equal(options.method, 'GET');
    assert.equal(
      options.headers['LNM-ACCESS-SIGNATURE'],
      createHmac('sha256', 'fixture')
        .update(now + 'get' + path)
        .digest('base64'),
    );
  }
});
test('missing private credentials stop before network access', async () => {
  const calls = [];
  await assert.rejects(checkSignet({ env: {}, request: mock(calls), history: true }), /credentials/);
  assert.equal(calls.length, 0);
});
test('rejects bad market identity, stale timestamps, crossed quotes and candle gaps', () => {
  for (const change of [
    ([m]) => (m[0].pair = 'eth_usd'),
    ([m]) => (m[0].marginModes = ['cross']),
    ([, t]) => (t.time = iso(-60000)),
    ([, t]) => (t.fundingTime = iso(-5)),
    ([, t]) => (t.prices[0].bidPrice = 100),
    ([, t]) => (t.prices[0].minSize = 10),
    ([, , p]) => p.data.splice(1, 1),
    ([, , p]) => (p.data[1].low = 55),
  ]) {
    const data = fixtures();
    change(data);
    assert.throws(() => validate(...data, now));
  }
});
test('does not expose upstream response body or transport error', async () => {
  for (const request of [
    async () => {
      throw Error('private');
    },
    async () => new Response('private', { status: 403 }),
    async () => new Response('private'),
  ]) {
    await assert.rejects(checkSignet({ request }), (e) => !e.message.includes('private'));
  }
});

const deposit = { account: 'A', direction: 'deposits', id: 'test', amount: 5000, paymentHash: 'ab'.repeat(32) };
const withdrawal = { ...deposit, direction: 'withdrawals', maxFee: 100 };
const record = { id: 'test', amount: 5000, paymentHash: 'AB'.repeat(32), createdAt: iso(-1000) };
test('missing or pending deposits never authorise a retry or credit', () => {
  for (const [rows, state] of [[[], 'unknown'], [[record], 'pending'],
    [[{ ...record, settledAt: iso(0) }], 'venue-settled']]) {
    assert.deepEqual(reconcileLightning(deposit, deposit, rows), { state, retryAllowed: false, creditAllowed: false });
  }
});
test('even a processed withdrawal needs independent wallet evidence', () => {
  for (const status of ['processing', 'processed', 'failed']) {
    assert.deepEqual(reconcileLightning(withdrawal, withdrawal, [{ ...record, status, fee: 10 }]),
      { state: status, retryAllowed: false, creditAllowed: false });
  }
  for (const fee of [undefined, -1, 101, 0.1]) {
    assert.throws(() => reconcileLightning(withdrawal, withdrawal, [{ ...record, status: 'processed', fee }]));
  }
});
test('rejects crossed accounts, wrong routes, conflicts and duplicate evidence', () => {
  for (const context of [withdrawal, { ...deposit, account: 'B' }])
    assert.throws(() => reconcileLightning(deposit, context, [record]));
  for (const change of [{ id: 'other' }, { amount: 10 }, { paymentHash: 'aa'.repeat(32) },
    { settledAt: iso(-2000) }, { settledAt: 'invalid' }, { status: 'processed' }])
    assert.throws(() => reconcileLightning(deposit, deposit, [{ ...record, ...change }]));
  assert.throws(() => reconcileLightning(deposit, deposit, [record, record]));
});
test('history diagnostic rejects malformed records without logging private data', async () => {
  const calls = [];
  const request = mock(calls);
  await assert.rejects(checkSignet({ env, clock, history: true,
    request: (url, opts) => calls.length < 3 ? request(url, opts) :
      Response.json({ data: [{ ...record, paymentHash: 'private' }], nextCursor: null }),
  }), { message: 'Invalid Lightning history record' });
});

const first = { account: 'A', direction: 'deposits', cursor: null, nextCursor: iso(-500), data: [] };
const last = { ...first, cursor: first.nextCursor, nextCursor: null, data: [record] };
test('finds a transfer on a later page without granting credit', () => {
  assert.deepEqual(reconcileLightningPages(deposit, [first, last]),
    { state: 'pending', retryAllowed: false, creditAllowed: false });
});
test('truncated history cannot confirm settlement even with an early match', () => {
  const partial = { ...first, data: [{ ...record, settledAt: iso(0) }] };
  assert.equal(reconcileLightningPages(deposit, [partial]).state, 'unknown');
  assert.throws(() => reconcileLightningPages(deposit, [partial, last]));
});
test('rejects account or direction changes, broken cursors and extra pages', () => {
  for (const change of [{ account: 'B' }, { direction: 'withdrawals' }, { cursor: null },
    { nextCursor: first.nextCursor }, { nextCursor: iso(0) }, { nextCursor: 'bad' }])
    assert.throws(() => reconcileLightningPages(deposit, [first, { ...last, ...change }]));
  assert.throws(() => reconcileLightningPages(deposit, [first, last, first]));
});
