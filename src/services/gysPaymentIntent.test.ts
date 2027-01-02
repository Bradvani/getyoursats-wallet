import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {Payment} from '@breeztech/breez-sdk-spark';
import {hasPendingGysPaymentIntent,checkGysPaymentIntent,reserveGysPaymentIntent,finishGysPaymentIntent} from './gysPaymentIntent';
import {paymentRecipient} from './paymentCounterparty';

const identity='0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
const intent={id:'8a9aeed5-9b3d-4cb6-8ab5-ceba896b890f',recipient:'alice@getyoursats.com',amount:'100',createdAt:1000};
const missing=vi.fn(async()=>{throw new Error('Not found');});
beforeEach(()=>{
  localStorage.clear();
  let queue=Promise.resolve();
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_key:string,_options:unknown,run:()=>Promise<unknown>)=>{
    const current=queue.then(run);queue=current.then(()=>{},()=>{});return current;
  }}});
});
describe('durable direct payment authorization',()=>{
  it('retains the recipient after the settled intent is cleared',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const payment={id:intent.id,status:'completed',paymentType:'send',method:'spark',details:{type:'spark'},amount:100n} as Payment;
    await finishGysPaymentIntent(identity,intent.id,payment);
    expect(paymentRecipient(payment,identity)).toBe('alice@getyoursats.com');
    await expect(checkGysPaymentIntent(identity,missing)).resolves.toBeUndefined();
  });
  it('settles the matching receipt even when the recipient metadata rewrite fails',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const receipt={id:intent.id,status:'completed',paymentType:'send',method:'spark',details:{type:'spark'},amount:100n} as Payment;
    const denied=vi.fn(()=>{throw new Error('Quota exceeded');});
    const write=vi.spyOn(localStorage,'setItem').mockImplementationOnce(denied);
    try{
      await finishGysPaymentIntent(identity,intent.id,receipt);
      expect(denied).toHaveBeenCalledOnce();
    }finally{
      write.mockRestore();
    }
    expect(hasPendingGysPaymentIntent()).toBe(false);
    expect(paymentRecipient(receipt,identity)).toBe(intent.recipient);
    expect(paymentRecipient({...receipt,amount:101n},identity)).toBeUndefined();
  });
  it('keeps uncertain sends blocked across a new invocation and a different recipient',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    await expect(checkGysPaymentIntent(identity,missing)).rejects.toThrow('Check payment history');
    await expect(reserveGysPaymentIntent(identity,{...intent,id:'another',recipient:'bob@getyoursats.com'},missing)).rejects.toThrow();
  });
  it('accepts only a terminal SDK receipt with the reserved payment ID',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    await finishGysPaymentIntent(identity,intent.id,{id:'other',status:'completed'} as Payment);
    await expect(checkGysPaymentIntent(identity,missing)).rejects.toThrow();
    await finishGysPaymentIntent(identity,intent.id,{id:intent.id,status:'pending'} as Payment);
    await expect(checkGysPaymentIntent(identity,missing)).rejects.toThrow();
    await finishGysPaymentIntent(identity,intent.id,{id:intent.id,status:'completed'} as Payment);
    await expect(checkGysPaymentIntent(identity,missing)).resolves.toBeUndefined();
  });
  it.each(['completed','failed'] as const)('reconciles %s after restart and pauses before a fresh approval',async status=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const found=vi.fn(async()=>({payment:{id:intent.id,status} as Payment}));
    await expect(checkGysPaymentIntent(identity,found)).rejects.toThrow('Check payment history');
    await expect(checkGysPaymentIntent(identity,found)).resolves.toBeUndefined();
    expect(found).toHaveBeenCalledOnce();
  });
  it.each(['completed','failed'] as const)('requires a fresh confirmation when reserve discovers a %s payment',async status=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const next={...intent,id:'retry',recipient:'bob@getyoursats.com'};
    const found=vi.fn(async()=>({payment:{id:intent.id,status} as Payment}));

    await expect(reserveGysPaymentIntent(identity,next,found)).rejects.toThrow('Check payment history');
    expect(found).toHaveBeenCalledExactlyOnceWith({paymentId:intent.id});
    expect(hasPendingGysPaymentIntent()).toBe(false);

    await reserveGysPaymentIntent(identity,next,missing);
    await finishGysPaymentIntent(identity,intent.id,{id:intent.id,status} as Payment);
    expect(hasPendingGysPaymentIntent()).toBe(true);
    await finishGysPaymentIntent(identity,next.id,{id:next.id,status:'completed'} as Payment);
    expect(hasPendingGysPaymentIntent()).toBe(false);
  });
  it('keeps a matching pending SDK lookup blocked until a terminal receipt arrives',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const pending=vi.fn(async()=>({payment:{id:intent.id,status:'pending'} as Payment}));
    await expect(checkGysPaymentIntent(identity,pending)).rejects.toThrow('Check payment history');
    expect(pending).toHaveBeenCalledWith({paymentId:intent.id});
    expect(hasPendingGysPaymentIntent()).toBe(true);
    await expect(reserveGysPaymentIntent(identity,{...intent,id:'retry'},missing)).rejects.toThrow('Check payment history');

    await finishGysPaymentIntent(identity,intent.id,{id:intent.id,status:'completed'} as Payment);
    expect(hasPendingGysPaymentIntent()).toBe(false);
    await expect(checkGysPaymentIntent(identity,missing)).resolves.toBeUndefined();
  });
  it('keeps the reservation when browser locks disappear before reconciliation',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const locks=navigator.locks;
    const lookup=vi.fn(async()=>({payment:{id:intent.id,status:'completed'} as Payment}));
    Object.defineProperty(navigator,'locks',{configurable:true,value:undefined});
    try{
      await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');
      await expect(reserveGysPaymentIntent(identity,{...intent,id:'retry'},lookup)).rejects.toThrow('Check payment history');
      expect(lookup).not.toHaveBeenCalled();
      expect(hasPendingGysPaymentIntent()).toBe(true);
    }finally{
      Object.defineProperty(navigator,'locks',{configurable:true,value:locks});
    }

    await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');
    expect(lookup).toHaveBeenCalledExactlyOnceWith({paymentId:intent.id});
    expect(hasPendingGysPaymentIntent()).toBe(false);
  });
  it('keeps retries and removal blocked when a terminal lookup cannot clear storage',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const found=vi.fn(async()=>({payment:{id:intent.id,status:'completed'} as Payment}));
    const remove=vi.spyOn(localStorage,'removeItem').mockImplementation(()=>{throw new Error('Storage unavailable');});
    try{
      await expect(checkGysPaymentIntent(identity,found)).rejects.toThrow('Storage unavailable');
      await expect(reserveGysPaymentIntent(identity,{...intent,id:'retry'},found)).rejects.toThrow('Storage unavailable');
      expect(hasPendingGysPaymentIntent()).toBe(true);
    }finally{
      remove.mockRestore();
    }
    await expect(checkGysPaymentIntent(identity,found)).rejects.toThrow('Check payment history');
    expect(found).toHaveBeenLastCalledWith({paymentId:intent.id});
    expect(hasPendingGysPaymentIntent()).toBe(false);
    await expect(checkGysPaymentIntent(identity,missing)).resolves.toBeUndefined();
  });
  it('reserves only one of two concurrent confirmations',async()=>{
    const results=await Promise.allSettled([
      reserveGysPaymentIntent(identity,intent,missing),
      reserveGysPaymentIntent(identity,{...intent,id:'second'},missing),
    ]);
    expect(results.map(value=>value.status)).toEqual(['fulfilled','rejected']);
  });
  it('rejects a silently dropped reservation before recording a recipient',async()=>{
    const write=vi.spyOn(localStorage,'setItem').mockImplementationOnce(()=>{});
    try{
      await expect(reserveGysPaymentIntent(identity,intent,missing)).rejects.toThrow('Check payment history');
      expect(hasPendingGysPaymentIntent()).toBe(false);
      const receipt={id:intent.id,status:'completed',paymentType:'send',method:'spark',details:{type:'spark'},amount:100n} as Payment;
      expect(paymentRecipient(receipt,identity)).toBeUndefined();
    }finally{
      write.mockRestore();
    }
    await reserveGysPaymentIntent(identity,intent,missing);
    expect(hasPendingGysPaymentIntent()).toBe(true);
  });
  it('does not treat corrupt or unwritable state as permission to send',async()=>{
    localStorage.setItem('gys:payment-intent:v1:'+identity,'broken');
    await expect(reserveGysPaymentIntent(identity,intent,missing)).rejects.toThrow();
    localStorage.clear();
    const write=vi.spyOn(localStorage,'setItem').mockImplementation(()=>{throw new Error('Quota exceeded');});
    await expect(reserveGysPaymentIntent(identity,intent,missing)).rejects.toThrow();
    write.mockRestore();
  });
  it.each(['completed','failed'] as const)('keeps a newer reservation when a late %s receipt arrives',async status=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const oldReceipt={id:intent.id,status} as Payment;
    const lookup=vi.fn(async()=>({payment:oldReceipt}));
    await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');

    const next={...intent,id:'next',recipient:'bob@getyoursats.com'};
    await reserveGysPaymentIntent(identity,next,missing);
    await finishGysPaymentIntent(identity,intent.id,oldReceipt);

    // A delayed callback and a stale lookup must both leave the newer send blocked.
    await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');
    expect(lookup).toHaveBeenLastCalledWith({paymentId:next.id});
    await expect(reserveGysPaymentIntent(identity,{...intent,id:'third'},missing)).rejects.toThrow('Check payment history');
    await finishGysPaymentIntent(identity,next.id,{id:next.id,status:'completed'} as Payment);
    await expect(checkGysPaymentIntent(identity,missing)).resolves.toBeUndefined();
  });
  it('keeps removal blocked when a late receipt settles only one of two profiles',async()=>{
    const otherIdentity='03'+identity.slice(2);
    const otherIntent={...intent,id:'other-profile',recipient:'bob@getyoursats.com'};
    await reserveGysPaymentIntent(identity,intent,missing);
    await reserveGysPaymentIntent(otherIdentity,otherIntent,missing);

    const receipt={id:intent.id,status:'completed'} as Payment;
    await finishGysPaymentIntent(identity,intent.id,receipt);
    await finishGysPaymentIntent(identity,intent.id,receipt);
    await expect(checkGysPaymentIntent(identity,missing)).resolves.toBeUndefined();
    expect(hasPendingGysPaymentIntent()).toBe(true);
    await expect(checkGysPaymentIntent(otherIdentity,missing)).rejects.toThrow('Check payment history');

    await finishGysPaymentIntent(otherIdentity,otherIntent.id,{id:otherIntent.id,status:'failed'} as Payment);
    expect(hasPendingGysPaymentIntent()).toBe(false);
  });
  it('blocks a second reservation when the same profile returns with different hex casing',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const restored=identity.toUpperCase();
    const lookup=vi.fn(async()=>{throw new Error('Not found');});
    await expect(reserveGysPaymentIntent(restored,{...intent,id:'retry'},lookup)).rejects.toThrow('Check payment history');
    expect(lookup).toHaveBeenCalledWith({paymentId:intent.id});
    await finishGysPaymentIntent(restored,intent.id,{id:intent.id,status:'completed'} as Payment);
    expect(hasPendingGysPaymentIntent()).toBe(false);
  });
  it('preserves an empty pending record and blocks both fallback and a new reservation',async()=>{
    const key='gys:payment-intent:v1:'+identity;
    localStorage.setItem(key,'');
    const lookup=vi.fn(async()=>{throw new Error('No usable ID');});
    await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');
    await expect(reserveGysPaymentIntent(identity,intent,lookup)).rejects.toThrow('Check payment history');
    expect(lookup).not.toHaveBeenCalled();
    expect(localStorage.getItem(key)).toBe('');
    expect(hasPendingGysPaymentIntent()).toBe(true);
  });
  it('blocks fallback and retry while the pending record cannot be read',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const lookup=vi.fn(async()=>({payment:{id:intent.id,status:'completed'} as Payment}));
    const read=vi.spyOn(localStorage,'getItem').mockImplementation(()=>{throw new Error('Storage unavailable');});
    try{
      await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Storage unavailable');
      await expect(reserveGysPaymentIntent(identity,{...intent,id:'retry'},lookup)).rejects.toThrow('Storage unavailable');
      expect(lookup).not.toHaveBeenCalled();
    }finally{
      read.mockRestore();
    }

    expect(hasPendingGysPaymentIntent()).toBe(true);
    await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');
    expect(lookup).toHaveBeenCalledExactlyOnceWith({paymentId:intent.id});
    expect(hasPendingGysPaymentIntent()).toBe(false);
  });
  it('preserves an unresolved send if the browser denies the lock during settlement',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    const receipt={id:intent.id,status:'completed'} as Payment;
    const lock=vi.spyOn(navigator.locks,'request').mockRejectedValueOnce(new Error('Lock denied'));
    try{
      await expect(finishGysPaymentIntent(identity,intent.id,receipt)).rejects.toThrow('Lock denied');
    }finally{
      lock.mockRestore();
    }
    expect(hasPendingGysPaymentIntent()).toBe(true);
    await expect(reserveGysPaymentIntent(identity,{...intent,id:'retry'},missing)).rejects.toThrow('Check payment history');
    const lookup=vi.fn(async()=>({payment:receipt}));
    await expect(checkGysPaymentIntent(identity,lookup)).rejects.toThrow('Check payment history');
    expect(lookup).toHaveBeenCalledExactlyOnceWith({paymentId:intent.id});
    expect(hasPendingGysPaymentIntent()).toBe(false);
  });
  it('serializes a retry behind an in-flight pending lookup and retains the original ID',async()=>{
    await reserveGysPaymentIntent(identity,intent,missing);
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const lookup=vi.fn(async()=>{
      await gate;
      return {payment:{id:intent.id,status:'pending'} as Payment};
    });
    const first=checkGysPaymentIntent(identity,lookup);
    await vi.waitFor(()=>expect(lookup).toHaveBeenCalledOnce());
    const retry=reserveGysPaymentIntent(identity,{...intent,id:'retry'},lookup);
    const outcomes=Promise.allSettled([first,retry]);
    try{
      await new Promise(resolve=>setTimeout(resolve,0));
      expect(lookup).toHaveBeenCalledOnce();
    }finally{
      release();
    }
    expect((await outcomes).map(result=>result.status)).toEqual(['rejected','rejected']);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(lookup).toHaveBeenLastCalledWith({paymentId:intent.id});
    expect(localStorage.getItem('gys:payment-intent:v1:'+identity)).toBe(JSON.stringify(intent));
  });
});
