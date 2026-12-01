import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDrawings,lineDash,projectDrawing,translateDrawing} from '../src/drawing-model.js';
const anchor={time:1795046400000,price:100};
const original={id:'support',type:'horizontal',points:[anchor],width:2,color:'#7c3aed',text:'메모',visible:true};
test('legacy lines remain solid and unlabeled',()=>{
 const row=normalizeDrawings({version:1,items:[original]}).items[0];
 assert.deepEqual(row,original);assert.deepEqual(lineDash(row.lineStyle),[]);
});
test('line labels and styles survive storage, projection and moving',()=>{
 for(const type of ['horizontal','trend']){
  const input={...original,type,points:type==='horizontal'?[anchor]:[anchor,{...anchor,time:anchor.time+86400000,price:110}],lineLabel:'저항',lineStyle:'dotted'};
  const row=normalizeDrawings({version:1,items:[input]}).items[0];
  assert.deepEqual(row,input);assert.deepEqual(lineDash(row.lineStyle),[2,5]);
  assert.equal(projectDrawing(row,p=>({x:p.time,y:p.price})).lineLabel,'저항');
  assert.equal(translateDrawing(row,0,10).lineStyle,'dotted');
 }
 assert.deepEqual(lineDash('dashed'),[8,5]);
});
test('invalid styles are discarded and labels are bounded',()=>{
 const row=normalizeDrawings({version:1,items:[{...original,lineStyle:'invalid',lineLabel:'x'.repeat(200)}]}).items[0];
 assert.equal(row.lineStyle,undefined);assert.equal(row.lineLabel.length,120);
});
