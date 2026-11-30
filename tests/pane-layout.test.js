import test from 'node:test';
import assert from 'node:assert/strict';
import {focusPaneWeights,defaultPaneWeights,samePaneIds} from '../src/pane-layout.js';
test('price and overlay volume keep 84% with RS and ATR',()=>{
  assert.deepEqual(focusPaneWeights(['rs','atr']),[84,8,8]);
});
test('separate volume and price keep 84% together',()=>{
  assert.deepEqual(focusPaneWeights(['volume','rs','atr']),[70,14,8,8]);
});
test('more indicators cannot consume the majority of the chart',()=>{
  const weights=focusPaneWeights(['volume','rs','atr','macd','rsi','cci','obv']);
  assert.ok(weights[0]>=54);
  assert.ok(Math.abs(weights.reduce((a,b)=>a+b,0)-100)<1e-9);
  assert.ok(weights.every(x=>x>0));
});
test('missing indicators and normal defaults',()=>{
  assert.deepEqual(focusPaneWeights([]),[100]);
  assert.deepEqual(focusPaneWeights(['volume']),[86,14]);
  assert.deepEqual(defaultPaneWeights(['rs','atr']),[360,120,120]);
  assert.equal(samePaneIds(['rs','atr'],['rs','atr']),true);
  assert.equal(samePaneIds(['rs','atr'],['atr','rs']),false);
});
