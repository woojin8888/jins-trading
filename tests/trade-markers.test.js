import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDrawings,tradeNumber,tradeLabel} from '../src/drawing-model.js';
const point={time:Date.parse('2026-12-10'),price:221000,dateOnly:true,interval:'D'};
const row={id:'trade-1',type:'trade',points:[point],tradeSide:'BUY',quantity:12.5};
const normalize=items=>normalizeDrawings({version:1,items}).items;
test('trade annotations retain actual daily date, price, side and quantity',()=>{
 const saved=normalize([row])[0];assert.deepEqual(saved.points,[point]);assert.equal(saved.tradeSide,'BUY');assert.equal(saved.quantity,12.5);assert.equal(saved.color,'#2563eb');assert.deepEqual(tradeLabel(saved),['BUY','221,000 × 12.5주']);
 assert.equal(normalize([{...row,tradeSide:'SELL'}])[0].color,'#dc2626');
});
test('invalid annotations never become trade records and legacy pins survive',()=>{
 for(const change of [{quantity:0},{quantity:-1},{tradeSide:'INVALID'},{points:[{...point,price:0}]},{points:[{...point,interval:'W'}]}])assert.equal(normalize([{...row,...change}]).length,0);
 assert.equal(normalize([{id:'old',type:'pin',points:[point],text:'memo'}])[0].text,'memo');
 assert.equal(tradeNumber('1,250.5'),1250.5);assert.equal(tradeNumber(''),null);assert.equal(tradeNumber('-3'),null);
});
