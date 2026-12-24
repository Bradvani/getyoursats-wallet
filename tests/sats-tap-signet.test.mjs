import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { checkSignet, validate } from '../scripts/sats-tap-signet.mjs';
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
