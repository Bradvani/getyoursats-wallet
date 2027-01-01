import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {forecast,model,report} from '../scripts/sats-tap-report.mjs';

const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const trust={key:publicKey.export({format:'pem',type:'spki'}),issuer:'fixture',account:'qa',month:'2026-01'};
const trade={type:'trade',id:'a',date:'2026-01-02',trader:'privateAlias',referral:'source1',volume:100000,gross:25,deductions:1,paid:10,settlement:'batch1'};
const statement={schema:'gys.statement.v1',issuer:'fixture',account:'qa',month:'2026-01',currency:'USD',complete:true,totalVolume:100000,totalNet:24,totalPaid:10,rows:[trade,{...trade,id:'b',date:'2025-12-31'},{id:'c',type:'deposit',date:'2026-01-02',expected:5000,actual:null}]};
function render(s,config=trust){const b=Buffer.from(JSON.stringify(s));return report(b,sign(null,b,privateKey),config);}
test('scenarios are clearly hypothetical and include costs',()=>{
  assert.equal(forecast(1000000).net,-158625);
  assert.equal(model().split('\n').filter(x=>x.startsWith('| $')).length,9);
});
test('verified summary, prior-year retention and pending transfers',()=>{
  const out=render(statement);
  assert.match(out,/100.0%/); assert.match(out,/\$0.14/);
  assert.match(out,/deposit \| 5000 \| 0 \| 1/); assert.doesNotMatch(out,/privateAlias/);
});
test('reject forged, duplicated, mis-scoped, malformed and inconsistent entries',()=>{
  assert.throws(()=>report(Buffer.from('{}'),Buffer.alloc(64),trust));
  for(const row of [trade,{...trade,id:'d',paid:30},{...trade,id:'e',date:'2026-02-31'},{...trade,id:'f',gross:0.3}]) assert.throws(()=>render({...statement,rows:[trade,row]}));
  assert.throws(()=>render(statement,{...trust,account:'unknown'}));
  assert.throws(()=>render({...statement,totalPaid:11}));
});
