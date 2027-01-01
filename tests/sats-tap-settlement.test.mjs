// Offline acceptance model only. No invoice parser, auth, signatures, payment API or venue.
// Run with Node 24. Evidence here represents already authenticated external records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function ledger(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tap-fixture-'));
  const open = () => new DatabaseSync(join(dir, 'journal.sqlite'));
  let db = open();
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec(`CREATE TABLE intent (
 id TEXT PRIMARY KEY, account TEXT NOT NULL, direction TEXT NOT NULL,
 payment_hash TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL CHECK(amount>0),
 expires INTEGER NOT NULL, state TEXT NOT NULL
 ) STRICT;
 CREATE TABLE evidence (
 id TEXT NOT NULL REFERENCES intent(id), source TEXT NOT NULL,
 event TEXT NOT NULL, result TEXT NOT NULL,
 UNIQUE(source,event), PRIMARY KEY(id,source)
 ) STRICT;`);
  const get = (id) => db.prepare('SELECT * FROM intent WHERE id=?').get(id);
  return {
    restart() {
      db.close();
      db = open();
    },
    get,
    prepare(x) {
      assert(['deposit', 'withdrawal'].includes(x.direction));
      assert(Number.isSafeInteger(x.amount));
      db.prepare("INSERT INTO intent VALUES(?,?,?,?,?,?,'prepared')").run(
        x.id,
        x.account,
        x.direction,
        x.hash,
        x.amount,
        x.expires,
      );
    },
    reserve(x, time, controls) {
      // Model a single-writer compare-and-set before a possible network send.
      if (!controls.approved || !controls[x.direction]) return false;
      return (
        db
          .prepare(
            `UPDATE intent SET state='submitted' WHERE state='prepared'
 AND id=? AND account=? AND direction=? AND payment_hash=? AND amount=? AND expires=? AND expires>?`,
          )
          .run(x.id, x.account, x.direction, x.hash, x.amount, x.expires, time).changes === 1
      );
    },
    timeout(id) {
      db.prepare("UPDATE intent SET state='unknown' WHERE id=? AND state='submitted'").run(id);
    },
    observe(x, source, event, result) {
      assert(['wallet', 'venue'].includes(source) && ['settled', 'failed'].includes(result));
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = get(x.id);
        assert(
          row &&
            row.state !== 'prepared' &&
            row.account === x.account &&
            row.amount === x.amount &&
            row.direction === x.direction &&
            row.payment_hash === x.hash,
        );
        const prior = db.prepare('SELECT * FROM evidence WHERE source=? AND event=?').get(source, event);
        if (prior) assert(prior.id === x.id && prior.result === result);
        else db.prepare('INSERT INTO evidence VALUES(?,?,?,?)').run(x.id, source, event, result);
        const facts = db.prepare('SELECT result FROM evidence WHERE id=?').all(x.id);
        if (facts.length === 2) {
          const status = facts[0].result === facts[1].result ? facts[0].result : 'disputed';
          db.prepare('UPDATE intent SET state=? WHERE id=?').run(status, x.id);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}
const transfer = {
  id: 'ref',
  account: 'user-a',
  amount: 2000,
  hash: 'fixture',
  expires: 500,
  direction: 'deposit',
};
const controls = { approved: true, deposit: true, withdrawal: true };
test('approval is bound to the original intent and expiry', (t) => {
  const db = ledger(t);
  db.prepare(transfer);
  for (const patch of [
    { amount: 1 },
    { account: 'user-b' },
    { direction: 'withdrawal' },
    { hash: 'other' },
    { expires: 600 },
  ]) {
    assert(!db.reserve({ ...transfer, ...patch }, 100, controls));
  }
  assert(!db.reserve(transfer, 500, controls));
  assert(!db.reserve(transfer, 100, { ...controls, approved: false }));
  assert.equal(db.get('ref').state, 'prepared');
});
test('lost acknowledgement survives restart without duplicate dispatch or credit', (t) => {
  const db = ledger(t);
  db.prepare(transfer);
  assert(db.reserve(transfer, 100, controls));
  assert.throws(() => db.prepare({ ...transfer, id: 'duplicate' }));
  db.timeout('ref');
  db.restart();
  assert(!db.reserve(transfer, 200, controls));
  db.observe(transfer, 'venue', 'one', 'settled');
  db.observe(transfer, 'venue', 'one', 'settled');
  assert.equal(db.get('ref').state, 'unknown');
  assert.throws(() => db.observe({ ...transfer, amount: 10 }, 'wallet', 'two', 'settled'));
  db.observe(transfer, 'wallet', 'two', 'settled');
  assert.equal(db.get('ref').state, 'settled');
  assert.throws(() => db.observe(transfer, 'venue', 'one', 'failed'));
  db.timeout('ref');
  assert.equal(db.get('ref').state, 'settled');
});
test('trading suspension blocks new deposits while allowing a delayed authorised withdrawal', (t) => {
  const db = ledger(t),
    policy = { ...controls, deposit: false };
  db.prepare(transfer);
  assert(!db.reserve(transfer, 200, policy));
  const out = { ...transfer, id: 'out', hash: 'second', direction: 'withdrawal' };
  db.prepare(out);
  assert(db.reserve(out, 210, policy));
  db.observe(out, 'wallet', 'received', 'settled');
  db.restart();
  assert.equal(db.get('out').state, 'submitted');
  db.observe(out, 'venue', 'paid', 'settled');
  assert.equal(db.get('out').state, 'settled');
});
test('definitive failure and conflicting evidence never credit an account', (t) => {
  const db = ledger(t);
  for (const outcome of ['failed', 'settled']) {
    const x = { ...transfer, id: outcome, hash: outcome };
    db.prepare(x);
    assert(db.reserve(x, 200, controls));
    db.observe(x, 'venue', x.id, 'failed');
    db.observe(x, 'wallet', x.id, outcome);
    assert.equal(db.get(x.id).state, outcome === 'failed' ? 'failed' : 'disputed');
    assert(!db.reserve(x, 300, controls));
  }
});

import { canReserve, canUseGrant } from '../scripts/sats-tap-policy.mjs';
const policy = {
  account: 'user-a',
  venue: 'paper',
  mode: 'active',
  deposit: true,
  withdrawal: true,
  walletDestination: 'own-wallet',
  venueDestination: 'own-venue',
};
const intent = { ...transfer, venue: 'paper', maxFee: 20, destination: 'own-venue' };
const proof = { ...intent, userVerified: true, revoked: false, channel: 'wallet-passkey' };
test('simulated approvals bind costs, destination and account before durable reservation', (t) => {
  const db = ledger(t);
  db.prepare(intent);
  for (const patch of [
    { destination: 'elsewhere' },
    { maxFee: 21 },
    { venue: 'wrong' },
    { revoked: true },
    { userVerified: false },
    { channel: 'venue-hosted' },
    { amount: 100 },
  ])
    assert.equal(canReserve(intent, { ...proof, ...patch }, policy, 100), false);
  assert(!canReserve(intent, proof, policy, 500));
  assert(db.reserve(intent, 100, { deposit: true, approved: canReserve(intent, proof, policy, 100) }));
  db.restart();
  assert(!db.reserve(intent, 101, { deposit: true, approved: canReserve(intent, proof, policy, 101) }));
});
test('withdrawal only requires separate hosted approval and a bound wallet', () => {
  const stopped = { ...policy, mode: 'withdrawal-only' };
  const out = { ...intent, direction: 'withdrawal', destination: 'own-wallet' };
  const auth = { ...proof, ...out, channel: 'venue-hosted' };
  assert(!canReserve(intent, proof, stopped, 100));
  assert(canReserve(out, auth, stopped, 100));
  assert(!canReserve(out, auth, { ...stopped, walletDestination: 'other' }, 100));
  assert(!canReserve(out, { ...auth, channel: 'wallet-passkey' }, stopped, 100));
});
test('revocation and emergency settings constrain the simulated order grant', () => {
  const grant = {
    account: policy.account,
    venue: 'paper',
    expires: 500,
    revoked: false,
    scopes: ['read', 'open', 'reduce'],
  };
  assert(canUseGrant(grant, policy, 'open', 100));
  for (const patch of [
    { account: 'other' },
    { revoked: true },
    { expires: 100 },
    { scopes: ['open', 'withdrawal'] },
  ])
    assert(!canUseGrant({ ...grant, ...patch }, policy, 'open', 100));
  const reduce = { ...policy, mode: 'reduce-only' };
  assert(canUseGrant(grant, reduce, 'reduce', 100));
  assert(!canUseGrant(grant, reduce, 'open', 100));
  assert(!canUseGrant(grant, { ...policy, mode: 'withdrawal-only' }, 'reduce', 100));
  assert(!canUseGrant(grant, policy, 'withdrawal', 100));
});
