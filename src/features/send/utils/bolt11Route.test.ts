import {describe,expect,it} from 'vitest';
import {chooseBolt11Route} from './bolt11Route';

describe('BOLT11 quoted route selection',()=>{
  it.each([
    [2,8,{fee:2,preferSpark:false}],
    [8,2,{fee:2,preferSpark:true}],
    [2,2,{fee:2,preferSpark:false}],
    [8,0,{fee:0,preferSpark:true}],
    [0,8,{fee:0,preferSpark:false}],
    [3,null,{fee:3,preferSpark:false}],
    [undefined,3,{fee:3,preferSpark:true}],
    [3,-1,{fee:3,preferSpark:false}],
    [NaN,2,{fee:2,preferSpark:true}],
    [undefined,undefined,null],
    [-1,Infinity,null],
    [0.5,Number.MAX_SAFE_INTEGER+1,null],
  ] as const)('selects only a valid quote (%s, %s)',(lightning,spark,expected)=>{
    expect(chooseBolt11Route(lightning,spark)).toEqual(expected);
  });
});
