import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMarketOverviewHandler,parseSupply,parseFallbackSupply,parseSentiment,parseChange} from '../server/marketOverview.mjs';
const now=1793400000000;
const supply={totalbc:2010000012345678,timestamp:now-1000};
const sentiment={data:[{value:'30',value_classification:'Fear',timestamp:String(now/1000-3600)}],metadata:{error:null}};
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},end(v){this.body=JSON.parse(v);}});
test('supply validates integer satoshis and preserves upstream time',()=>{
  assert.deepEqual(parseSupply(supply,now),{btc:20100000.12345678,updatedAt:now-1000,source:'blockchain.com'});
  for(const totalbc of [-1,0,NaN,21e14+1,'20100000',1.5])assert.throws(()=>parseSupply({...supply,totalbc},now));
  for(const timestamp of [now+61000,now-21600001,0,NaN])assert.throws(()=>parseSupply({...supply,timestamp},now));
});
test('sentiment accepts zero but rejects bad numbers, unknown classifications and stale daily data',()=>{
  assert.equal(parseSentiment(sentiment,now).value,30);
  const point=sentiment.data[0];
  assert.equal(parseSentiment({data:[{...point,value:'0'}]},now).value,0);
  for(const value of ['101','30x','-1','NaN',null,30])assert.throws(()=>parseSentiment({data:[{...point,value}]},now));
  assert.throws(()=>parseSentiment({data:[{...point,value_classification:'Buy now'}]},now));
  assert.throws(()=>parseSentiment(sentiment,now+172800001));
});
test('feeds fail independently, use fixed destinations and do not forward user input',async()=>{
  const calls=[];
  const handler=createMarketOverviewHandler({now:()=>now,fetchImpl:async(url,options)=>{
    calls.push([url,options]);
    if(url.includes('alternative'))throw new Error('offline');
    return Response.json(supply);
  }});
  const res=response();await handler({method:'GET',query:{currency:'INR',wallet:'sensitive'}},res);
  assert.equal(res.statusCode,200);assert.equal(res.body.supply.btc,20100000.12345678);assert.equal(res.body.sentiment,null);
  assert.equal(calls.length,4);assert.ok(calls.every(([url,options])=>!url.includes('sensitive')&&!options.body));
});
test('concurrent requests share cache; expiry retries without stamping old data as fresh',async()=>{
  let time=now,calls=0;
  const handler=createMarketOverviewHandler({now:()=>time,fetchImpl:async url=>{calls++;return Response.json(url.includes('alternative')?sentiment:supply);}});
  const responses=await Promise.all(Array.from({length:6},async()=>{const r=response();await handler({method:'GET'},r);return r;}));
  assert.equal(calls,4);assert.ok(responses.every(r=>r.body.supply.updatedAt===now-1000));
  time+=300001;await handler({method:'GET'},response());assert.equal(calls,8);
  time+=172800001;const r=response();await handler({method:'GET'},r);
  assert.equal(r.statusCode,503);assert.deepEqual(r.body,{supply:null,sentiment:null,change:null});
});
test('oversized upstream responses and unsupported methods fail closed',async()=>{
  let calls=0;
  const handler=createMarketOverviewHandler({now:()=>now,fetchImpl:async()=>{calls++;return new Response('x'.repeat(70000));}});
  const post=response();await handler({method:'POST'},post);assert.equal(post.statusCode,405);assert.equal(calls,0);
  const get=response();await handler({method:'GET'},get);assert.equal(get.statusCode,503);
});

test('price movement retains source time and rejects missing, stale or invalid values',()=>{
 const point={usd_24h_change:-2.4,last_updated_at:now/1000-60};
 assert.deepEqual(parseChange({bitcoin:point},now),{percent:-2.4,updatedAt:now-60000,source:'coingecko.com'});
 for(const usd_24h_change of [null,'2.4',NaN,Infinity,-101])assert.throws(()=>parseChange({bitcoin:{...point,usd_24h_change}},now));
 assert.throws(()=>parseChange({bitcoin:point},now+900001));
});

const fallback = [{id:'bitcoin',circulating_supply:20124390.625,last_updated:new Date(now-1000).toISOString()}];
test('CoinGecko fallback validates Bitcoin identity, BTC units and source timestamp',()=>{
  assert.deepEqual(parseFallbackSupply(fallback,now),{btc:20124390.625,updatedAt:now-1000,source:'coingecko.com'});
  for (const point of [
    {...fallback[0],id:'ether'}, {...fallback[0],circulating_supply:'20124390'},
    {...fallback[0],circulating_supply:21000001}, {...fallback[0],circulating_supply:0},
    {...fallback[0],last_updated:new Date(now-21600001).toISOString()},
    {...fallback[0],last_updated:new Date(now+61000).toISOString()},
    {...fallback[0],last_updated:'invalid'},
  ]) assert.throws(()=>parseFallbackSupply([point],now));
});
test('production incident: stale Blockchain.com data does not suppress valid fallback data',async()=>{
  const handler=createMarketOverviewHandler({now:()=>now,fetchImpl:async url=>{
    if(url.includes('blockchain'))return Response.json({...supply,timestamp:now-7*86400000});
    if(url.includes('/coins/markets'))return Response.json(fallback);
    if(url.includes('alternative'))return Response.json(sentiment);
    return Response.json({bitcoin:{usd_24h_change:-1.59,last_updated_at:now/1000-1}});
  }});
  const res=response();await handler({method:'GET'},res);
  assert.equal(res.statusCode,200);assert.equal(res.body.supply.source,'coingecko.com');
  assert.equal(res.body.supply.btc,20124390.625);
  assert.equal(res.body.change.percent,-1.59);assert.equal(res.body.sentiment.value,30);
});
test('both supply feeds failing retains last fresh observation, then expires it',async()=>{
  let time=now,offline=false;
  const handler=createMarketOverviewHandler({now:()=>time,fetchImpl:async url=>{
    if(offline)throw new Error('offline');
    if(url.includes('/coins/markets'))return Response.json(fallback);
    throw new Error('offline');
  }});
  const initial=response();await handler({method:'GET'},initial);
  offline=true;time+=31000;
  const retained=response();await handler({method:'GET'},retained);
  assert.deepEqual(retained.body.supply,initial.body.supply);
  time=now+21600000;
  const expired=response();await handler({method:'GET'},expired);
  assert.equal(expired.statusCode,503);assert.equal(expired.body.supply,null);
});
