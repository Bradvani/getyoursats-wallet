import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileOrder as reconcile} from '../scripts/sats-tap-orders.mjs';

const order = {account:'fixture',clientId:'one',market:'inverse_perp:btc_usd',side:'long',quantity:10};
const fill = {...order,fillId:'f1',quantity:4,feeSats:7,priceCents:5000000};
const rest = {...fill,fillId:'f2',quantity:6,feeSats:9};
const snapshot = (state,filled) => ({...order,state,filled});

test('unknown submission provides a read path for the original ID only',()=>{
  assert.deepEqual(reconcile(order,[]),{status:'unknown',filled:0,feeSats:0,unmatchedQuantity:10,
    releaseUnfilledReservation:false,lookup:'/perp/isolated/trade?clientId=one'});
  assert.throws(()=>reconcile({...order,clientId:'id&label=other'},[]));
});
test('cancel before last fill delivery holds reservation until matched',()=>{
  const cancelled=snapshot('cancelled',4);
  assert.equal(reconcile(order,[],cancelled).releaseUnfilledReservation,false);
  const result=reconcile(order,[fill],cancelled);
  assert.equal(result.unmatchedQuantity,6);
  assert.equal(result.releaseUnfilledReservation,true);
  assert.equal(result.filled,4);
  assert.equal(result.status,'cancelled');
});
test('a late fill beyond a cancellation snapshot requires another lookup',()=>{
  const r=reconcile(order,[fill,rest],snapshot('cancelled',4));
  assert.equal(r.status,'unknown');
  assert.equal(r.releaseUnfilledReservation,false);
});
test('reordered and duplicate events never double count',()=>{
  const s=snapshot('filled',10);
  const r=reconcile(order,[rest,fill,rest],s);
  assert.deepEqual(r,reconcile(order,[fill,rest],s));
  assert.equal(r.feeSats,16);
  assert.equal(r.status,'filled');
  assert.equal(r.lookup,null);
});
test('rejects mismatched identity, conflicting replay, overfills and invalid amounts',()=>{
  for(const patch of [{account:'b'},{side:'short'},{market:'other'},{clientId:'two'},
    {feeSats:8},{quantity:3},{priceCents:1},{fillId:'f3',quantity:7},{quantity:2.2},{feeSats:-1}])
    assert.throws(()=>reconcile(order,[fill,{...fill,...patch}]));
  assert.throws(()=>reconcile(order,[],{...snapshot('cancelled',0),account:'b'}));
  assert.throws(()=>reconcile(order,[fill],snapshot('rejected',0)));
});
test('partial fills stay open and rejection without fills is final',()=>{
  assert.equal(reconcile(order,[fill],snapshot('open',4)).status,'partial');
  assert.equal(reconcile(order,[],snapshot('rejected',0)).releaseUnfilledReservation,true);
  assert.equal(reconcile(order,[fill],snapshot('filled',10)).status,'unknown');
});
