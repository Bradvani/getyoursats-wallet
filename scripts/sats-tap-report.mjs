// Server-side only. Never import ledger data or verification keys into the wallet.
import {verify,createPublicKey} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const volumes = [100000,1000000,5000000,10000000,25000000,50000000,100000000,500000000,1000000000];
const dollars = cents => (cents<0?'-$':'$')+(Math.abs(cents)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const round = (n,d) => Math.round(n/d);
export function forecast(volume,share=25){
  if(!volumes.includes(volume)||![20,25,30].includes(share)) throw Error('Unsupported scenario');
  const fees=volume/10; // 10 bps in cents
  const rebates=round(fees,10);
  const gross=round((fees-rebates)*share,100);
  const deductions=round(gross*5,100);
  const infrastructure=150000+round(volume,1000);
  const payments=round(volume,200);
  const acquisition=round(volume*24,1000);
  return {fees,rebates,gross,deductions,infrastructure,payments,acquisition,net:gross-deductions-infrastructure-payments-acquisition};
}

function check(valid){ if(!valid) throw Error('Invalid or unreconciled provider statement'); }
function count(n){return Number.isSafeInteger(n)&&n>=0;}
function tag(s){return typeof s==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(s);}
function add(a,b){check(count(a+b));return a+b;}
function bucket(){return {volume:0,gross:0,net:0,paid:0,traders:new Set()};}
function get(map,key){if(!map.has(key)) map.set(key,bucket());return map.get(key);}
function summarize(b){
  return [dollars(b.volume),b.traders.size,dollars(b.gross),dollars(b.net),dollars(b.paid),dollars(b.net-b.paid),b.traders.size?dollars(round(b.net,b.traders.size)):'n/a'];
}
function table(title,fields,rows){
  return ['## '+title,'','| '+fields.join(' | ')+' |','| '+fields.map(()=>'---').join(' | ')+' |',
    ...rows.map(row=>'| '+row.join(' | ')+' |'),'',...(rows.length?[]:['No records in this statement.',''])].join('\n');
}
export function model(){
  return table('Scenario only · USD per month',['Volume','Venue fees','Rebates','Gross at 25%','Deductions','Infrastructure','Payments','Acquisition','Net 20%','Net 25%','Net 30%'],volumes.map(v=>{
    const r=forecast(v);
    return [v*100,r.fees,r.rebates,r.gross,r.deductions,r.infrastructure,r.payments,r.acquisition,...[20,25,30].map(s=>forecast(v,s).net)].map(dollars);
  }));
}

// Detached signature binds the exact original bytes, scope and reporting period.
// No default issuer or bundled public key. Do not trust keys supplied in a statement.
export function report(bytes,signature,trust){
  const {key,issuer,account,month}=trust;
  check(tag(issuer)&&tag(account)&&/^\d{4}-(0[1-9]|1[012])$/.test(month));
  const publicKey=createPublicKey(key);
  check(publicKey.asymmetricKeyType==='ed25519'&&verify(null,bytes,publicKey,signature));
  const s=JSON.parse(bytes.toString('utf8'));
  check(s.schema==='gys.statement.v1'&&s.issuer===issuer&&s.account===account&&s.month===month&&s.currency==='USD'&&s.complete===true&&Array.isArray(s.rows));
  const start=new Date(month+'-01T00:00:00Z');
  start.setUTCMonth(start.getUTCMonth()-1);
  const prev=start.toISOString().slice(0,7);
  const previous=new Set(), ids=new Set(),daily=new Map(),refs=new Map(),total=bucket();
  const moves={deposit:[0,0,0,0],withdrawal:[0,0,0,0]};
  for(const r of s.rows){
    check(tag(r.id)&&!ids.has(r.id)&&typeof r.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date);
    ids.add(r.id);
    const period=r.date.slice(0,7);
    check(period===prev||period===month);
    if(r.type==='trade'){
      check(tag(r.trader)&&tag(r.referral)&&count(r.volume)&&r.volume>0&&count(r.gross)&&count(r.deductions)&&r.deductions<=r.gross&&count(r.paid)&&r.paid<=r.gross-r.deductions&&(!r.paid||tag(r.settlement)));
      if(period===prev){previous.add(r.trader);continue;}
      for(const b of [total,get(daily,r.date),get(refs,r.referral)]){
        b.volume=add(b.volume,r.volume);
        b.gross=add(b.gross,r.gross);
        b.net=add(b.net,r.gross-r.deductions);
        b.paid=add(b.paid,r.paid);
        b.traders.add(r.trader);
      }
    } else {
      check((r.type==='deposit'||r.type==='withdrawal')&&count(r.expected)&&r.expected>0&&(r.actual===null||count(r.actual)));
      if(period===prev) continue;
      const m=moves[r.type];
      m[0]=add(m[0],r.expected); m[1]=add(m[1],r.actual??0);
      if(r.actual===null)m[2]++;
      else if(r.actual!==r.expected)m[3]++;
    }
  }
  check(s.totalVolume===total.volume&&s.totalNet===total.net&&s.totalPaid===total.paid);
  const retained=[...previous].filter(t=>total.traders.has(t)).length;
  const fields=['Executed USD','Traders','Gross','Net','Paid','Due','Net / trader'];
  const group=(title,label,map)=>table(title,[label,...fields],[...map.keys()].sort().map(k=>[k,...summarize(map.get(k))]));
  return ['# Sats Tap · '+issuer+' · '+month+' UTC',table('Monthly commissions',['Month',...fields],[[month,...summarize(total)]]),
    'Returning from '+prev+' · '+(previous.size?retained+'/'+previous.size+' ('+(100*retained/previous.size).toFixed(1)+'%)':'n/a'),
    group('Daily commissions','Day',daily),group('Attribution','Referral',refs),
    table('Provider transfer reconciliation',['Direction','Expected sats','Reported sats','Pending count','Mismatch count'],Object.entries(moves).map(([k,v])=>[k,...v]))].join('\n\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,data,sig,month]=process.argv.slice(2);
  if(mode==='model') console.log(model());
  else if(mode==='statement'&&process.env.GYS_STATEMENT_KEY){
    console.log(report(readFileSync(data),readFileSync(sig),{month,key:readFileSync(process.env.GYS_STATEMENT_KEY),issuer:process.env.GYS_STATEMENT_ISSUER,account:process.env.GYS_STATEMENT_ACCOUNT}));
  } else console.log('Revenue unavailable. No verified provider statement configured.');
}
