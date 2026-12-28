import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createWebhookHandler, config} from '../api/rampnow/webhook.js';
import {rampnowSignature} from '../server/rampnow.mjs';
import {createRampnowStore, normalizeRampnowEvent, rampnowEventValidationIssues, sandboxRampnowConfig} from '../server/rampnowStore.mjs';

const env = {VERCEL_ENV: 'preview', RAMPNOW_ENVIRONMENT: 'sandbox', RAMPNOW_API_SECRET: 'test-only-secret',
  RAMPNOW_REDIS_REST_URL: 'https://sandbox-storage.invalid', RAMPNOW_REDIS_REST_TOKEN: 'test-only-token'};
const now = () => Date.parse('2026-10-28T12:00:00Z');

test('alternate sandbox credentials require explicit source and never mix pairs or fall back', () => {
  const alternate = {VERCEL_ENV: 'preview', RAMPNOW_ENVIRONMENT: 'sandbox',
    UPSTASH_REDIS_REST_URL: 'https://dedicated-test.invalid', UPSTASH_REDIS_REST_TOKEN: 'test-token'};
  assert.throws(() => sandboxRampnowConfig(alternate), /STORE_UNAVAILABLE/);
  assert.deepEqual(sandboxRampnowConfig({...alternate, RAMPNOW_STORAGE_SOURCE: 'upstash_sandbox'}),
    {url: 'https://dedicated-test.invalid/', token: 'test-token'});
  for (const patch of [{RAMPNOW_STORAGE_SOURCE: 'unknown'}, {UPSTASH_REDIS_REST_TOKEN: undefined},
    {VERCEL_ENV: 'production'}, {RAMPNOW_ENVIRONMENT: 'production'}]) {
    assert.throws(() => sandboxRampnowConfig({...env, ...alternate, RAMPNOW_STORAGE_SOURCE: 'upstash_sandbox', ...patch}));
  }
});
const event = () => ({eventUid: 'event-1', eventType: 'ramp_order.status_change', payload: {
  orderUid: 'order-1', externalOrderUid: 'intent-1', orderType: 'buy', orderStatus: 'created',
  srcCurrency: 'INR', srcChain: 'fiat', dstCurrency: 'BTC', dstChain: 'bitcoin',
  dstFillAmount: '0', updateTime: '2026-10-28T12:00:00Z', walletAddress: 'private-address',
  email: 'private@example.invalid', cryptoAccountDetail: {identity: 'private-identity'}, transactionHash: 'private-reference',
}});
function request(body = Buffer.from(JSON.stringify(event())), overrides = {}) {
  const req = Readable.from([body.subarray(0, 7), body.subarray(7)]);
  const ts = String(now() / 1000);
  return Object.assign(req, {method: 'POST', headers: {'content-length': String(body.length),
    'x-rampnow-timestamp': ts, 'x-rampnow-sign': rampnowSignature(env.RAMPNOW_API_SECRET, ts, 'POST', '/api/rampnow/webhook', body)}, ...overrides});
}
function response() {
  return {headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(value) { this.body = JSON.parse(value); }};
}
async function call(req, options = {}) {
  let stored = 0; const logs = [];
  const handler = createWebhookHandler({env, now, logResult: record => logs.push(record), storeFactory: () => ({async ingest(value) {
    normalizeRampnowEvent(value); stored++; return 'QUARANTINED';
  }}), ...options});
  const res = response(); await handler(req, res); return {...res, stored, logs};
}

test('webhook result logs distinguish signature, schema, storage and durable success without private data', async () => {
  const invalidSignature = request(); invalidSignature.headers['x-rampnow-sign'] = '0'.repeat(64);
  const valid = request();
  valid.url = '/api/rampnow/webhook?private-url-secret';
  valid.headers.cookie = 'private-cookie-secret';
  const results = [
    [await call(invalidSignature), 401, 'INVALID_SIGNATURE', false],
    [await call(request(Buffer.from('{invalid-json'))), 400, 'INVALID_EVENT', true, {failureStage: 'json'}],
    [await call(request(), {storeFactory: () => ({async ingest() { throw new Error('private-store-secret'); }})}), 503, 'WEBHOOK_UNAVAILABLE', true],
    [await call(valid), 200, 'EVENT_STORED', true],
    [await call(request(), {env: {...env, RAMPNOW_API_SECRET: ''}}), 503, 'WEBHOOK_UNAVAILABLE', false],
    [await call(request(undefined, {method: 'GET'})), 405, 'METHOD_NOT_ALLOWED', false],
    [await call(request(Buffer.alloc(65537))), 413, 'BODY_TOO_LARGE', false],
  ];
  for (const [result, status, code, signatureVerified, diagnostics = {}] of results) {
    assert.equal(result.statusCode, status);
    assert.deepEqual(result.logs, [{component: 'rampnow_webhook', status, code, signatureVerified, ...diagnostics}]);
    const text = JSON.stringify(result.logs);
    for (const value of [env.RAMPNOW_API_SECRET, env.RAMPNOW_REDIS_REST_TOKEN,
      'private-address', 'private@example.invalid', 'private-identity', 'private-reference',
      'private-url-secret', 'private-cookie-secret', 'private-store-secret', 'order-1', 'event-1',
      request().headers['x-rampnow-sign']]) assert.equal(text.includes(value), false);
  }
});

test('signed rejection diagnostics distinguish UTF-8, JSON and fixed schema fields without retaining values', async () => {
  const utf8 = await call(request(Buffer.from([0xff])));
  assert.equal(utf8.statusCode, 400); assert.equal(utf8.logs[0].failureStage, 'utf8');
  assert.equal(utf8.logs[0].validationIssues, undefined);
  const input = event();
  input.eventUid = 'private-event-value/';
  input.payload.externalOrderUid = null;
  input.payload.updateTime = '2026-02-29T12:00:00.123456Z';
  input.payload.dstFillAmount = 0;
  const bytes = Buffer.from(JSON.stringify(input));
  const result = await call(request(bytes));
  assert.equal(result.statusCode, 400); assert.equal(result.stored, 0);
  assert.deepEqual(result.logs, [{component: 'rampnow_webhook', status: 400, code: 'INVALID_EVENT', signatureVerified: true,
    failureStage: 'ingest', failureKind: 'schema', validationIssues: [
      {field: 'eventUid', type: 'string'}, {field: 'externalOrderUid', type: 'null'},
      {field: 'updateTime', type: 'string', format: 'utc_submillisecond'}, {field: 'dstFillAmount', type: 'number'},
    ]}]);
  const logs = JSON.stringify(result.logs);
  for (const value of ['private-event-value', input.payload.updateTime, 'private-address', 'private@example.invalid',
    'private-identity', 'private-reference', 'order-1', 'intent-1', env.RAMPNOW_API_SECRET]) assert.equal(logs.includes(value), false);
  const unsigned = request(bytes); unsigned.headers['x-rampnow-sign'] = '0'.repeat(64);
  assert.deepEqual((await call(unsigned)).logs, [{component: 'rampnow_webhook', status: 401, code: 'INVALID_SIGNATURE', signatureVerified: false}]);
});

test('schema diagnostics preserve every existing rejection predicate and valid input', () => {
  const cases = [
    [null, [{field: 'event', type: 'null'}]],
    [[], [{field: 'event', type: 'array'}]],
    [{...event(), eventUid: '../private'}, [{field: 'eventUid', type: 'string'}]],
    [{...event(), eventType: 'private'}, [{field: 'eventType', type: 'string'}]],
    [{...event(), payload: 'private'}, [{field: 'payload', type: 'string'}]],
    ...Object.entries({orderUid: '', externalOrderUid: undefined, orderType: 'private', orderStatus: 'private/value',
      dstFillAmount: '-1', srcCurrency: 'private', dstCurrency: 'private', srcChain: 'private/path', dstChain: 'private/path'})
      .map(([field, value]) => [{...event(), payload: {...event().payload, [field]: value}}, [{field, type: typeof value}]]),
    [{...event(), payload: {...event().payload, updateTime: '2026-10-28T12:00:00+00:00'}},
      [{field: 'updateTime', type: 'string', format: 'iso_offset'}]],
    [{...event(), payload: {...event().payload, updateTime: 'private-time'}},
      [{field: 'updateTime', type: 'string', format: 'other'}]],
    [{...event(), payload: {...event().payload, orderStatus: 'completed'}}, [{field: 'dstFillAmount', type: 'string'}]],
  ];
  for (const [input, issues] of cases) {
    assert.deepEqual(rampnowEventValidationIssues(input), issues);
    assert.throws(() => normalizeRampnowEvent(input), /RAMPNOW_EVENT_INVALID/);
  }
  for (const updateTime of ['2026-10-28T12:00:00Z', '2026-10-28T12:00:00.1Z', '2026-10-28T12:00:00.123Z',
    '2026-10-28T12:00:00.123456Z', '2026-10-28T12:00:00.123456789Z']) {
    const input = {...event(), payload: {...event().payload, updateTime}};
    assert.deepEqual(rampnowEventValidationIssues(input), []);
    assert.equal(normalizeRampnowEvent(input).payload.updateTime, updateTime);
  }
});

test('signed callbacks accept nanosecond timestamps only after durable ingestion', async () => {
  const input = event(); input.payload.updateTime = '2026-10-28T12:00:00.123456789Z';
  const result = await call(request(Buffer.from(JSON.stringify(input))));
  assert.equal(result.statusCode, 200); assert.equal(result.stored, 1);
  const failed = await call(request(Buffer.from(JSON.stringify(input))), {
    storeFactory: () => ({async ingest() { throw new Error('storage failed'); }}),
  });
  assert.equal(failed.statusCode, 503); assert.equal(failed.stored, 0);
});

test('missing or malformed signed merchant references remain rejected with value-free diagnostics', async () => {
  for (const [reference, format] of [
    ['', 'empty'], [' \t', 'whitespace_only'], ['x'.repeat(129), 'too_long'],
    ['private-buyer@example.invalid', 'invalid_characters'], ['../other', 'invalid_characters'],
  ]) {
    const input = event(); input.payload.externalOrderUid = reference;
    const result = await call(request(Buffer.from(JSON.stringify(input))));
    assert.equal(result.statusCode, 400);
    assert.equal(result.stored, 0);
    assert.deepEqual(result.logs[0].validationIssues, [{field: 'externalOrderUid', type: 'string', format}]);
    assert.equal(result.logs[0].signatureVerified, true);
    if (reference.trim()) assert.equal(JSON.stringify(result.logs).includes(reference), false);
    assert.throws(() => normalizeRampnowEvent(input), /RAMPNOW_EVENT_INVALID/);
  }
  const valid = event(); valid.payload.externalOrderUid = 'gys-inr-btc-card-20261228-01';
  const result = await call(request(Buffer.from(JSON.stringify(valid))));
  assert.equal(result.statusCode, 200); assert.equal(result.stored, 1);
  assert.equal(result.logs[0].validationIssues, undefined);
});

test('webhook logging failure cannot alter signature rejection or a durable acknowledgement', async () => {
  const logResult = () => { throw new Error('unavailable logger'); };
  const accepted = await call(request(), {logResult});
  assert.equal(accepted.statusCode, 200); assert.equal(accepted.stored, 1);
  const req = request(); req.headers['x-rampnow-sign'] = '0'.repeat(64);
  const rejected = await call(req, {logResult});
  assert.equal(rejected.statusCode, 401); assert.equal(rejected.stored, 0);
});

test('webhook success logging follows durable storage, never preceding it', async () => {
  let entered; const started = new Promise(resolve => { entered = resolve; });
  let persist; const persisted = new Promise(resolve => { persist = resolve; });
  const logs = []; const res = response();
  const handler = createWebhookHandler({env, now, logResult: record => logs.push(record),
    storeFactory: () => ({async ingest() { entered(); await persisted; }})});
  const pending = handler(request(), res);
  await started;
  assert.deepEqual(logs, []); assert.equal(res.body, undefined);
  persist(); await pending;
  assert.deepEqual(logs, [{component: 'rampnow_webhook', status: 200, code: 'EVENT_STORED', signatureVerified: true}]);
  assert.deepEqual(res.body, {code: 'EVENT_STORED'});
});

test('webhook accepts exact signed stream only after durable storage without exposing settlement', async () => {
  assert.equal(config.api.bodyParser, false);
  const result = await call(request());
  assert.equal(result.statusCode, 200); assert.equal(result.stored, 1);
  assert.deepEqual(result.body, {code: 'EVENT_STORED'});
  assert.equal(result.headers['Cache-Control'], 'no-store');
});

test('public sandbox intake requires the exact isolated project and explicit role', async () => {
  const isolated = {...env, VERCEL_ENV: 'production', RAMPNOW_DEPLOYMENT_ROLE: 'sandbox_webhook_receiver',
    VERCEL_PROJECT_ID: 'prj_A4rcsAjtYNd6RgdyJoo8zrTLFa1P'};
  const accepted = await call(request(), {env: isolated});
  assert.equal(accepted.statusCode, 200);
  assert.equal(accepted.stored, 1);
  for (const patch of [{RAMPNOW_DEPLOYMENT_ROLE: undefined}, {VERCEL_PROJECT_ID: undefined},
    {VERCEL_PROJECT_ID: 'prj_kVMt4cd9k0WsufaoRCVCH2bpPtWa'}, {RAMPNOW_ENVIRONMENT: 'production'},
    {VERCEL_ENV: 'development'}]) {
    const rejected = await call(request(), {env: {...isolated, ...patch}});
    assert.equal(rejected.statusCode, 503);
    assert.equal(rejected.stored, 0);
  }
});

test('webhook rejects production, missing environment and missing dedicated store without ingest', async () => {
  for (const patch of [{VERCEL_ENV: 'production'}, {RAMPNOW_ENVIRONMENT: 'production'}, {RAMPNOW_ENVIRONMENT: undefined},
    {RAMPNOW_REDIS_REST_TOKEN: undefined, KV_REST_API_TOKEN: 'do-not-use'}, {RAMPNOW_API_SECRET: ''}]) {
    const result = await call(request(), {env: {...env, ...patch}});
    assert.equal(result.statusCode, 503); assert.equal(result.stored, 0);
  }
  for (const endpoint of ['http://storage.invalid', 'https://user:password@storage.invalid', 'https://storage.invalid/path', 'https://storage.invalid/?token=private']) {
    assert.throws(() => sandboxRampnowConfig({...env, RAMPNOW_REDIS_REST_URL: endpoint}), /STORE_UNAVAILABLE/);
  }
});

test('webhook verifies signature and replay window before parsing JSON', async () => {
  for (const patch of [{'x-rampnow-sign': '0'.repeat(64)}, {'x-rampnow-timestamp': String(now() / 1000 - 301)},
    {'x-rampnow-sign': ['a'.repeat(64)]}]) {
    const req = request(Buffer.from('{invalid-json')); Object.assign(req.headers, patch);
    const result = await call(req); assert.equal(result.statusCode, 401); assert.equal(result.stored, 0);
  }
  const altered = request(Buffer.from(JSON.stringify({...event(), eventUid: 'tampered'})));
  altered.headers['x-rampnow-sign'] = request().headers['x-rampnow-sign'];
  assert.equal((await call(altered)).statusCode, 401);
});

test('signature uses configured endpoint path, not proxy-rewritten request URL', async () => {
  const req = request(); req.url = '/rewritten?attacker=1';
  assert.equal((await call(req)).statusCode, 200);
});

test('signed malformed JSON and invalid event do not reach successful acknowledgement', async () => {
  for (const body of [Buffer.from('{invalid-json'), Buffer.from('{"eventType":"another_event"}'), Buffer.from([0xff, 0xfe])]) {
    const result = await call(request(body)); assert.equal(result.statusCode, 400); assert.equal(result.stored, 0);
  }
});

test('body limit applies to declared and streaming bytes; parsed body is never used', async () => {
  const huge = Buffer.alloc(65537, 0x61);
  for (const req of [request(huge), request(huge, {headers: {}}), {method: 'POST', headers: {}, body: event()}]) {
    const result = await call(req); assert.ok([400, 413].includes(result.statusCode)); assert.equal(result.stored, 0);
  }
  const req = request();
  Object.defineProperty(req, 'body', {get() { assert.fail('Vercel lazy JSON parser must never be accessed'); }});
  assert.equal((await call(req)).statusCode, 200);
});

test('method rejection and persistence failure never produce 2xx or private error output', async () => {
  assert.equal((await call(request(undefined, {method: 'GET'}))).statusCode, 405);
  const result = await call(request(), {storeFactory: () => ({async ingest() { throw new Error('private redis token and body'); }})});
  assert.equal(result.statusCode, 503); assert.deepEqual(result.body, {code: 'WEBHOOK_UNAVAILABLE'});
});

test('quarantine normalization excludes every address, identity and payout field', () => {
  const normalized = normalizeRampnowEvent(event());
  const text = JSON.stringify(normalized);
  for (const privateValue of ['private-address', 'private@example.invalid', 'private-identity', 'private-reference', 'walletAddress']) assert.equal(text.includes(privateValue), false);
  assert.equal(normalized.payload.orderStatus, 'created');
  assert.equal(Object.hasOwn(normalized, 'phase'), false);
});

test('malformed event IDs, timestamps, route strings and fill amounts fail validation', () => {
  for (const patch of [{externalOrderUid: '../other'}, {orderType: 'payout'}, {updateTime: '2026-10-28'},
    {srcChain: 'https://malicious.invalid'}, {dstFillAmount: '-1'}, {orderStatus: 'completed', dstFillAmount: '0'}]) {
    const input = event(); Object.assign(input.payload, patch);
    assert.throws(() => normalizeRampnowEvent(input), /EVENT_INVALID/);
  }
});

test('store sanitizes failed HTTP, malformed, oversized and network responses without retries', async () => {
  for (const fetchResult of [() => new Response('private upstream body', {status: 500}),
    () => new Response('{'), () => Response.json({error: 'private redis error'}),
    () => Response.json({result: 'x'.repeat(70000)}), () => { throw new Error('private network details'); }]) {
    let count = 0;
    const store = createRampnowStore({env, now, fetchImpl: async (url, options) => {
      count++; assert.equal(url, 'https://sandbox-storage.invalid/'); assert.equal(options.redirect, 'error');
      return fetchResult();
    }});
    await assert.rejects(store.ingest(event()), error => error.message === 'RAMPNOW_STORE_UNAVAILABLE');
    assert.equal(count, 1);
  }
});
