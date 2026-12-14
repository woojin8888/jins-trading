import {CHART_TIME_ZONE} from './chart-timezone.js';
import React,{useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,ArrowUpDown,ArrowLeftRight,Move,ChevronDown,Circle,Eye,EyeOff,Minus,MousePointer2,Redo2,Square,Trash2,TrendingUp,Type,Undo2,X} from 'lucide-react';
import {anchorAtLogical,DRAWING_LABELS,drawingStorageKey,logicalAtTime,normalizeDrawings,projectDrawing,timeStamp,translateDrawing,drawingTimeMap,chartAnchorTime,isMeasurement,isLine,lineDash,isSinglePoint,isTextDrawing,tradeNumber,tradeColor,tradeLabel,touchDrawingMoved,drawingPointerPosition} from './drawing-model.js';
import {measurementContext,measurementDetails,measurementGeometry,translateMeasurement} from './measurement-model.js';
import {useCloudDocument} from './cloud-document.js';
function ArrowTextIcon({size=15}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 20L12 11M6 11h6v6M13 3h8M17 3v7"/></svg>}
function PinIcon({size=15}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 22C9 17 5 12 5 8a7 7 0 1 1 14 0c0 4-4 9-7 14Z"/><circle cx="12" cy="8" r="2"/></svg>}
const EMPTY={version:1,items:[]},ICONS={horizontal:Minus,trend:TrendingUp,rectangle:Square,ellipse:Circle,arrow:ArrowUpRight,arrowText:ArrowTextIcon,pin:PinIcon,text:Type};
const MEASURE_ICONS={priceRange:ArrowUpDown,dateRange:ArrowLeftRight,datePriceRange:Move};
function readDocument(key){try{return {key,doc:normalizeDrawings(JSON.parse(localStorage.getItem(drawingStorageKey(key))||'null')),past:[],future:[]};}catch{return {key,doc:EMPTY,past:[],future:[]};}}
export function useDrawings(key,{temporary=false}={}){
  const [owner,market,symbol]=key.split(':'),stored=useCloudDocument({userId:temporary||owner==='guest'?null:owner,authReady:!temporary,documentKey:`drawings:${market}:${symbol}`,normalize:normalizeDrawings,initial:()=>temporary?EMPTY:readDocument(key).doc,legacyKey:temporary?undefined:drawingStorageKey(key)});
  const [temporaryDoc,setTemporaryDoc]=useState(EMPTY);
  const cloud=temporary?{value:temporaryDoc,setValue:setTemporaryDoc,ready:true,error:'',status:'리플레이 임시 도형 · 종료하면 사라짐',retry:()=>{}}:stored;
  const [history,setHistory]=useState({past:[],future:[]}),[tool,setTool]=useState('select'),[selectedId,setSelectedId]=useState(null),[color,setColor]=useState('#7c3aed'),[width,setWidth]=useState(2),[text,setText]=useState('메모'),[fontSize,setFontSize]=useState(null),[lineLabel,setLineLabel]=useState(''),[lineStyle,setLineStyle]=useState('solid'),[hidden,setHidden]=useState(false),[tradeDraft,setTradeDraft]=useState(null);
  useLayoutEffect(()=>{setHistory({past:[],future:[]});setTool('select');setSelectedId(null);setLineLabel('');setLineStyle('solid');setTradeDraft(null);},[key]);
  const doc=cloud.value,selected=doc.items.find(row=>row.id===selectedId);
  function commit(update){if(!cloud.ready)return;const next=normalizeDrawings(typeof update==='function'?update(doc):update);setHistory(h=>({past:[...h.past,doc].slice(-40),future:[]}));cloud.setValue(next);}
  function patch(id,values){commit(previous=>({...previous,items:previous.items.map(row=>row.id===id?{...row,...values}:row)}));}
  function remove(){if(selectedId){commit(previous=>({...previous,items:previous.items.filter(row=>row.id!==selectedId)}));setSelectedId(null);}}
  function undo(){if(!cloud.ready||!history.past.length)return;cloud.setValue(history.past.at(-1));setHistory(h=>({past:h.past.slice(0,-1),future:[doc,...h.future].slice(0,40)}));setSelectedId(null);}
  function redo(){if(!cloud.ready||!history.future.length)return;cloud.setValue(history.future[0]);setHistory(h=>({past:[...h.past,doc].slice(-40),future:h.future.slice(1)}));setSelectedId(null);}
  return {doc,tool,setTool,tradeDraft,setTradeDraft,selectedId,setSelectedId,selected,color,width,text,setText,fontSize,setFontSize:value=>{setFontSize(value);if(selected&&(isTextDrawing(selected.type)||isLine(selected.type)))patch(selected.id,{fontSize:value});},lineLabel,lineStyle,setNewLineLabel:setLineLabel,setNewLineStyle:setLineStyle,hidden,setHidden,error:cloud.error,ready:cloud.ready,sync:cloud.status,retry:cloud.retry,commit,patch,remove,undo,redo,canUndo:!!history.past.length,canRedo:!!history.future.length,
    setColor:value=>{setColor(value);if(selected)patch(selected.id,{color:value});},setWidth:value=>{setWidth(value);if(selected)patch(selected.id,{width:value});}};
}
function tradeEditDraft(row){
 return {id:row.id,point:row.points[0],side:row.tradeSide,price:String(row.points[0].price),quantity:String(row.quantity)};
}
function TradeEditor({drawing:d}){
 const draft=d.tradeDraft;if(!draft)return null;
 const price=tradeNumber(draft.price),quantity=tradeNumber(draft.quantity),valid=price!==null&&quantity!==null&&['BUY','SELL'].includes(draft.side);
 const update=(field,value)=>d.setTradeDraft({...draft,[field]:value});
 function save(event){
  event.preventDefault();if(!valid||!d.ready||(!draft.id&&d.doc.items.length>=200))return;
  const row={id:draft.id||crypto.randomUUID(),type:'trade',points:[{...draft.point,price}],tradeSide:draft.side,quantity,color:tradeColor(draft.side),width:2,text:'',visible:true};
  if(draft.id)d.patch(row.id,row);else d.commit(previous=>({...previous,items:[...previous.items,row]}));
  d.setSelectedId(row.id);d.setTradeDraft(null);d.setTool('select');
 }
 const inputStyle={minWidth:0,width:'100%',boxSizing:'border-box',fontSize:16,padding:'5px 7px',border:'1px solid #dce4ed',borderRadius:5};
 return <form onSubmit={save} aria-label="매매 기록" style={{padding:'8px',border:'1px solid #dce4ed',borderRadius:6,margin:'5px 0',background:'#fff',display:'flex',flexDirection:'column',gap:6}} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();d.setTradeDraft(null);}}}>
  <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}><b>{new Date(draft.point.time).toISOString().slice(0,10)} · {draft.id?'매매 수정':'매매 기록'}</b>{['BUY','SELL'].map(side=><button key={side} type="button" aria-pressed={draft.side===side} onClick={()=>update('side',side)} style={{padding:'5px 12px',borderRadius:5,border:'1px solid '+tradeColor(side),background:draft.side===side?tradeColor(side):'#fff',color:draft.side===side?'#fff':tradeColor(side),fontWeight:700}}>{side==='BUY'?'BUY · 매수':'SELL · 매도'}</button>)}</div>
  <div style={{display:'flex',gap:6,alignItems:'flex-end',flexWrap:'wrap'}}><label style={{flex:'1 1 100px',minWidth:0,fontSize:11}}>체결가 (종목 통화)<input aria-label="체결가" inputMode="decimal" value={draft.price} onChange={e=>update('price',e.target.value)} style={inputStyle}/></label><label style={{flex:'1 1 82px',minWidth:0,fontSize:11}}>수량 (주)<input aria-label="체결 수량" inputMode="decimal" value={draft.quantity} onChange={e=>update('quantity',e.target.value)} style={inputStyle}/></label><button type="submit" disabled={!valid||!d.ready||(!draft.id&&d.doc.items.length>=200)} style={{padding:'8px',borderRadius:5,border:'1px solid #dce4ed',color:valid?'#fff':'#64748b',background:valid?'#475569':'#f1f5f9'}}>저장</button><button type="button" onClick={()=>d.setTradeDraft(null)}>취소</button>{draft.id&&<button type="button" onClick={()=>{d.commit(previous=>({...previous,items:previous.items.filter(r=>r.id!==draft.id)}));d.setSelectedId(null);d.setTradeDraft(null);}}>삭제</button>}</div>
  <small style={{color:'#64748b'}}>직접 입력한 매매 기록이며 실제 주문은 실행하지 않습니다.</small>
 </form>;
}
export function DrawingToolbar({drawing,legendExpanded=false,onLegendToggle,legendCount=0,indicatorControlsRef,allowTrade=true}){
  const d=drawing,[expanded,setExpanded]=useState(false),[toolsExpanded,setToolsExpanded]=useState(false),toolsId=useId();
  const selectedLine=isLine(d.selected?.type)?d.selected:null,lineEditing=!!selectedLine||isLine(d.tool);
  const selectedText=isTextDrawing(d.selected?.type)?d.selected:null,textEditing=!!selectedText||isTextDrawing(d.tool),fontEditing=lineEditing||textEditing;
  function chooseTool(type,style='solid'){if(window.matchMedia('(pointer: coarse), (max-width: 700px)').matches)setToolsExpanded(false);d.setTradeDraft(null);d.setSelectedId(null);d.setTool(type);if(type==='pin')d.setText('');else if(type==='arrowText'||type==='text')d.setText('메모');if(isLine(type)){d.setNewLineStyle(style);d.setNewLineLabel('');}}
  return <div className="drawing-toolbar"><div className="drawing-toolbar-heading"><button type="button" className="trade-record-trigger" aria-label="BUY SELL 매매 기록" aria-pressed={d.tool==='trade'} title={allowTrade?'일봉을 선택해 매매 기록을 추가하세요':'일봉에서 이용할 수 있습니다'} disabled={!allowTrade||!d.ready||d.hidden||d.doc.items.length>=200} onClick={()=>{if(d.tool==='trade')d.setTool('select');else chooseTool('trade');}}><span style={{color:'#2563eb'}}>B</span>/<span style={{color:'#dc2626'}}>S</span> 매매 기록</button><button className="drawing-tools-toggle" aria-expanded={toolsExpanded} aria-controls={toolsId} onClick={()=>setToolsExpanded(value=>!value)}><MousePointer2 size={15}/>그리기·측정 도구 <span>{toolsExpanded?'접기':'펼치기'}</span><ChevronDown size={13} style={{transform:toolsExpanded?'rotate(180deg)':undefined}}/></button><button className="indicator-info-toggle" aria-expanded={legendExpanded} disabled={!legendCount} onClick={onLegendToggle}>지표 정보 {legendCount}개 {legendExpanded?'접기':'펼치기'}</button><div className="pine-template-toolbar-slot" ref={indicatorControlsRef}/><button type="button" className="drawing-active-tool" data-idle={d.tool==='select'} disabled={d.tool==='select'} title="선택한 도구 해제" aria-label="그리기 취소" onClick={()=>d.setTool('select')}><span className="drawing-active-desktop">{d.tool==='trade'?'일봉을 선택하세요':(DRAWING_LABELS[d.tool]||'')+' 선택 중'} · 해제</span><span className="drawing-active-touch">취소</span></button></div>{d.selected?.type==='trade'&&!d.tradeDraft&&<button type="button" className="indicator-info-toggle" onClick={()=>d.setTradeDraft(tradeEditDraft(d.selected))}>선택한 매매 수정</button>}<TradeEditor drawing={d}/><div className="drawing-toolbar-content" id={toolsId} hidden={!toolsExpanded}><div className="drawing-tool-buttons" role="toolbar" aria-label="차트 그리기 도구"><button className={d.tool==='select'?'active':''} aria-label="도형 선택·차트 이동" title="도형 선택·차트 이동" aria-pressed={d.tool==='select'} onClick={()=>d.setTool('select')}><MousePointer2 size={15}/><span>선택</span></button>{Object.entries({...ICONS,...MEASURE_ICONS}).map(([type,Icon])=><button key={type} className={d.tool===type&&!(type==='horizontal'&&d.lineStyle==='dotted')?'active':''} aria-label={DRAWING_LABELS[type]} title={DRAWING_LABELS[type]} aria-pressed={d.tool===type&&!(type==='horizontal'&&d.lineStyle==='dotted')} disabled={!d.ready||d.doc.items.length>=200||d.hidden} onClick={()=>chooseTool(type)}><Icon size={15}/><span>{type==='horizontal'?'수평선':DRAWING_LABELS[type]}</span></button>)}<button className={d.tool==='horizontal'&&d.lineStyle==='dotted'?'active':''} aria-label="수평 점선" title="수평 점선" aria-pressed={d.tool==='horizontal'&&d.lineStyle==='dotted'} disabled={!d.ready||d.doc.items.length>=200||d.hidden} onClick={()=>chooseTool('horizontal','dotted')}><svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true"><path d="M1 7.5H14" stroke="currentColor" strokeWidth="2" strokeDasharray="2 3" strokeLinecap="round"/></svg><span>점선</span></button></div>
    <div className="drawing-style-controls"><label className="drawing-color">색<input type="color" value={d.selected?.color||d.color} aria-label="그리기 색상" onChange={e=>d.setColor(e.target.value)}/></label><label>두께<select aria-label="그리기 두께" value={d.selected?.width||d.width} onChange={e=>d.setWidth(Number(e.target.value))}>{[1,2,3,4].map(n=><option key={n} value={n}>{n}px</option>)}</select></label><button className="icon-button" disabled={!d.canUndo} aria-label="그리기 실행 취소" title="실행 취소 Ctrl+Z" onClick={d.undo}><Undo2 size={15}/></button><button className="icon-button" disabled={!d.canRedo} aria-label="그리기 다시 실행" title="다시 실행 Ctrl+Shift+Z" onClick={d.redo}><Redo2 size={15}/></button><button className="icon-button" aria-label={d.hidden?'그리기 모두 표시':'그리기 모두 숨김'} title={d.hidden?'모두 표시':'모두 숨김'} onClick={()=>{d.setHidden(!d.hidden);d.setTool('select');}}>{d.hidden?<EyeOff size={15}/>:<Eye size={15}/>}</button><button className="icon-button" disabled={!d.selected} aria-label="선택한 그리기 삭제" title="선택한 그리기 삭제 · Delete" onClick={d.remove}><Trash2 size={15}/></button><button className="drawing-list-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>도형 {d.doc.items.length}<ChevronDown size={13}/></button></div>
    {lineEditing&&<div className="drawing-style-controls"><label>선 스타일<select aria-label="선 스타일" value={selectedLine?.lineStyle||(selectedLine?'solid':d.lineStyle)} onChange={e=>selectedLine?d.patch(selectedLine.id,{lineStyle:e.target.value}):d.setNewLineStyle(e.target.value)}><option value="solid">실선</option><option value="dashed">긴 점선</option><option value="dotted">점선</option></select></label></div>}
    {lineEditing&&<label className="drawing-text-input">선 중앙 글자<input aria-label="선 중앙 글자" value={selectedLine?(selectedLine.lineLabel||''):d.lineLabel} maxLength={120} onChange={e=>selectedLine?d.patch(selectedLine.id,{lineLabel:e.target.value}):d.setNewLineLabel(e.target.value)} placeholder="예: 지지, 저항, 전고점 (선택 사항)"/></label>}
    {fontEditing&&<div className="drawing-style-controls"><label>글자 크기<select aria-label="글자 크기" value={d.selected?(d.selected.fontSize??(isLine(d.selected.type)?12:14)):(d.fontSize??(lineEditing?12:14))} onChange={e=>d.setFontSize(Number(e.target.value))}>{Array.from({length:25},(_,i)=>i+8).map(n=><option key={n} value={n}>{n}px</option>)}</select></label></div>}
    {textEditing&&<label className="drawing-text-input">텍스트<textarea aria-label="차트 텍스트 내용" rows={3} style={{width:'100%',minWidth:0,resize:'vertical',fontSize:16}} value={selectedText?selectedText.text:d.text} maxLength={200} onChange={e=>selectedText?d.patch(selectedText.id,{text:e.target.value}):d.setText(e.target.value)} placeholder="차트 메모 · Enter로 줄바꿈"/></label>}
    {expanded&&<div className="drawing-object-list"><p>이 종목의 그리기 · {d.sync}</p>{!d.doc.items.length?<span>도구를 선택해 차트에 그려보세요.</span>:<><button className="clear-drawings" onClick={()=>{d.commit(EMPTY);d.setSelectedId(null);}}>이 종목 전체 삭제 (실행 취소 가능)</button>{d.doc.items.map((row,index)=><div key={row.id}><button className={d.selectedId===row.id?'active':''} onClick={()=>{d.setTool('select');d.setSelectedId(row.id);}}><i style={{background:row.color}}/>{DRAWING_LABELS[row.type]} {index+1}{row.type==='trade'&&' · '+tradeLabel(row).join(' ')}{isTextDrawing(row.type)&&row.text&&` · ${row.text.slice(0,24)}`}{isLine(row.type)&&row.lineLabel&&` · ${row.lineLabel.slice(0,24)}`}</button><button className="icon-button" aria-label={`${index+1}번 도형 ${row.visible?'숨김':'표시'}`} onClick={()=>d.patch(row.id,{visible:!row.visible})}>{row.visible?<Eye size={13}/>:<EyeOff size={13}/>}</button><button className="icon-button" aria-label={`${index+1}번 도형 삭제`} onClick={()=>{d.commit(previous=>({...previous,items:previous.items.filter(item=>item.id!==row.id)}));if(d.selectedId===row.id)d.setSelectedId(null);}}><X size={13}/></button></div>)}</>}</div>}
    <div className="drawing-hint" role="status">{!d.ready?'그리기 불러오는 중':d.hidden?'그리기 숨김 상태':d.tool==='select'?'도형을 선택해 끝점을 끌거나 전체를 이동하세요. Delete 삭제 · Ctrl+Z 실행 취소':d.tool==='trade'?'기록할 일봉을 클릭하세요.':d.tool==='horizontal'?'차트의 가격 위치를 클릭해 지지·저항선을 놓으세요.':d.tool==='text'?'내용을 입력한 뒤 차트에서 표시할 위치를 클릭하세요.':d.tool==='pin'?'차트에서 핀을 표시할 위치를 클릭하세요.':d.tool==='arrowText'?'메모 위치 클릭 → 화살표가 가리킬 위치 클릭':'시작점 클릭 → 끝점 클릭으로 완성합니다. Esc 취소'}{d.error&&<span className="error-text">{d.error} <button onClick={d.retry}>다시 시도</button></span>}{d.doc.items.length>=200&&<span>종목당 최대 200개입니다.</span>}</div>
  </div></div>;
}
function MeasurementShape({row,plotWidth,plotHeight,markerId,hit}){
  const geometry=measurementGeometry(row,plotWidth,plotHeight),{left,top,width,height,arrows,caps,label}=geometry;
  if(hit){const y=row.type==='dateRange'?(row.points[0].y+row.points[1].y)/2-9:top-(height<14?7:0);return <rect x={left-(width<14?7:0)} y={y} width={Math.max(14,width)} height={row.type==='dateRange'?18:Math.max(14,height)} fill="transparent" pointerEvents="all"/>;}
  return <g className="measurement-shape" data-measurement-type={row.type} pointerEvents="none">
    {row.type!=='dateRange'&&<rect x={left} y={top} width={width} height={height} fill={row.color} fillOpacity=".06" stroke={row.type==='datePriceRange'?row.color:'none'} strokeDasharray="4 3"/>}
    {caps.map((line,index)=><line key={'cap'+index} x1={line[0]} y1={line[1]} x2={line[2]} y2={line[3]} stroke={row.color} strokeWidth={row.width}/>)}
    {arrows.map((line,index)=><line key={'arrow'+index} x1={line[0]} y1={line[1]} x2={line[2]} y2={line[3]} stroke={row.color} strokeWidth={row.width} markerStart={`url(#${markerId}-measurement)`} markerEnd={`url(#${markerId}-measurement)`}/>)}
    <g className="measurement-label" role="img" aria-label={`${DRAWING_LABELS[row.type]} · ${label.lines.join(' · ')}`}><title>{label.lines.join('\n')}</title><rect x={label.x} y={label.y} width={label.width} height={label.height} rx="4" fill="#fff" fillOpacity=".96" stroke={row.color} strokeOpacity=".65"/>{label.lines.map((line,index)=><text key={index} x={label.x+8} y={label.y+16+index*15} fontSize="11" fontFamily="sans-serif" fill={line.startsWith('차이 ')?row.measurement.difference>=0?'#e5484d':'#2878eb':'#42536b'} textLength={[...line].length*6.8>label.width-16?Math.max(1,label.width-16):undefined} lengthAdjust="spacingAndGlyphs">{line}</text>)}</g>
  </g>;
}
const fontFor=(row,fallback=14)=>row.fontSize??fallback;
const lineFont=row=>'600 '+fontFor(row,12)+'px sans-serif';
let lineLabelMeasureContext;
function lineLabelGeometry(row,plotWidth,ctx){
  const text=row.lineLabel?.trim();if(!text)return null;
  const a=row.points[0],b=row.points[1]||a,x=row.type==='horizontal'?plotWidth/2:(a.x+b.x)/2,y=row.type==='horizontal'?a.y:(a.y+b.y)/2;
  const measure=ctx||(lineLabelMeasureContext??=typeof document!=='undefined'?document.createElement('canvas').getContext('2d'):null);
  const size=fontFor(row,12);let natural=[...text].length*size;
  if(measure){measure.save();measure.font=lineFont(row);natural=measure.measureText(text).width;measure.restore();}
  const width=Math.min(natural,Math.max(1,plotWidth-16)),gap=width+10;
  const height=size+6;return {text,x,y,width,natural,left:x-gap/2,top:y-height/2,gap,height};
}
function LineLabel({row,label}){
  if(!label)return null;
  return <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fontFamily="sans-serif" fontSize={fontFor(row,12)} fontWeight="600" fill={row.color} stroke="#fff" strokeWidth={2} paintOrder="stroke" pointerEvents="none" textLength={label.natural>label.width?label.width:undefined} lengthAdjust="spacingAndGlyphs">{label.text}</text>;
}
function LabeledLine({row,props,x1,y1,x2,y2,plotWidth,plotHeight,markerId,hit}){
  const label=hit?null:lineLabelGeometry(row,plotWidth),maskId=markerId+'-line-label';
  return <g>{label&&<defs><mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={plotWidth} height={plotHeight}><rect width={plotWidth} height={plotHeight} fill="#fff"/><rect x={label.left} y={label.top} width={label.gap} height={label.height} fill="#000"/></mask></defs>}<line {...props} x1={x1} y1={y1} x2={x2} y2={y2} mask={label?`url(#${maskId})`:undefined}/><LineLabel row={row} label={label}/></g>;
}
function textGeometry(row,plotWidth,plotHeight){
 const a=row.points[0],b=row.points[1]||a,size=fontFor(row),lines=String(row.text||'').split(/\r?\n/),lineHeight=size*1.25;
 const measure=lineLabelMeasureContext??=typeof document!=='undefined'?document.createElement('canvas').getContext('2d'):null;
 if(measure){measure.save();measure.font='550 '+size+'px sans-serif';}
 const natural=Math.max(1,...lines.map(line=>measure?measure.measureText(line).width:[...line].length*size));
 if(measure)measure.restore();
 const bubble=row.type==='arrowText',pad=bubble?7:0,width=Math.min(natural,Math.max(1,plotWidth-2*pad-12)),height=lines.length*lineHeight;
 let x=a.x,y=a.y;
 if(bubble){x=a.x+(b.x>=a.x?-width-pad-8:pad+8);y=a.y-(height-size)/2+size*.35;}
 if(row.type==='pin'){x=a.x+10;y=a.y-20;}
 x=Math.max(pad+4,Math.min(x,plotWidth-width-pad-4));y=Math.max(size+pad+4,Math.min(y,plotHeight-height+size-pad-4));
 const box=bubble?{x:x-pad,y:y-size-pad,width:width+2*pad,height:height+2*pad}:null;
 const lineWidths=lines.map(line=>{if(!measure)return [...line].length*size;measure.save();measure.font='550 '+size+'px sans-serif';const w=measure.measureText(line).width;measure.restore();return w;});
 return {x,y,size,lines,lineHeight,width,height,box,lineWidths};
}
// A short speech-bubble tail connects the label to the same arrow object.
function bubbleTail(g,a,b){
 const box=g.box,cx=box.x+box.width/2,cy=box.y+box.height/2,dx=b.x-cx,dy=b.y-cy;
 const side=Math.abs(dx)/Math.max(1,box.width)>=Math.abs(dy)/Math.max(1,box.height);
 if(side){const sign=dx>=0?1:-1,x=sign>0?box.x+box.width:box.x,y=Math.max(box.y+8,Math.min(a.y,box.y+box.height-8));return [[x,y-4],[x+sign*7,y],[x,y+4]];}
 const sign=dy>=0?1:-1,y=sign>0?box.y+box.height:box.y,x=Math.max(box.x+8,Math.min(a.x,box.x+box.width-8));return [[x-4,y],[x,y+sign*7],[x+4,y]];
}
function AnnotationText({row,plotWidth,plotHeight,hit}){
 if(!row.text?.trim())return null;
 const g=textGeometry(row,plotWidth,plotHeight);
 const tail=g.box?bubbleTail(g,row.points[0],row.points[1]||row.points[0]):null,box=g.box;
 if(hit)return <rect x={box?.x??g.x-4} y={box?.y??g.y-g.size} width={box?.width??g.width+8} height={box?.height??g.height+8} fill="transparent" pointerEvents="all"/>;
 return <g pointerEvents="none">{box&&<><rect {...box} rx={6} fill="#fff" fillOpacity=".96" stroke={row.color} strokeWidth={1.25}/><path d={`M${tail.map(p=>p.join(',')).join(' L')}`} fill="#fff" stroke={row.color} strokeWidth={1.25} strokeLinejoin="round"/><line x1={tail[0][0]} y1={tail[0][1]} x2={tail[2][0]} y2={tail[2][1]} stroke="#fff" strokeWidth={1.5}/></>}<text x={g.x} y={g.y} fill={row.color} fontFamily="sans-serif" fontSize={g.size} fontWeight="550" paintOrder="stroke" stroke={box?'none':'#fff'} strokeWidth={box?0:3} xmlSpace="preserve">{g.lines.map((line,i)=><tspan key={i} x={g.x} y={g.y+i*g.lineHeight} textLength={g.lineWidths[i]>g.width?g.width:undefined} lengthAdjust="spacingAndGlyphs">{line||' '}</tspan>)}</text></g>;
}
function tradeGeometry(row,plotWidth,plotHeight){
 const a=row.points[0],lines=row.tradeDisplay||tradeLabel(row),w=Math.min(Math.max(1,plotWidth-8),Math.max(80,Math.ceil(lines[1].length*7+14))),h=35;
 const x=Math.max(4,Math.min(a.x-w/2,plotWidth-w-4)),above=row.tradeSide==='SELL',preferred=above?a.y-h-12:a.y+12;
 const y=Math.max(2,Math.min(preferred,plotHeight-h-2)),edgeY=Math.abs(a.y-y)<Math.abs(a.y-(y+h))?y:y+h,edgeX=Math.max(x+4,Math.min(a.x,x+w-4));
 return {a,lines,x,y,w,h,edgeX,edgeY};
}
function TradeShape({row,plotWidth,plotHeight,hit}){
 const g=tradeGeometry(row,plotWidth,plotHeight);
 if(g.a.x<0||g.a.x>plotWidth||g.a.y<0||g.a.y>plotHeight)return null;
 if(hit)return <g><rect x={g.x} y={g.y} width={g.w} height={g.h} rx={5} fill="transparent" pointerEvents="all"/><circle cx={g.a.x} cy={g.a.y} r={7} fill="transparent" pointerEvents="all"/></g>;
 return <g pointerEvents="none"><line x1={g.a.x} y1={g.a.y} x2={g.edgeX} y2={g.edgeY} stroke={row.color} strokeWidth={1.5}/><circle cx={g.a.x} cy={g.a.y} r={3.5} fill={row.color} stroke="#fff"/><rect x={g.x} y={g.y} width={g.w} height={g.h} rx={5} fill="#fff" fillOpacity=".97" stroke={row.color}/><text x={g.x+g.w/2} y={g.y+13} textAnchor="middle" fontSize={11} fontWeight={700} fill={row.color}>{g.lines[0]}</text><text x={g.x+g.w/2} y={g.y+27} textAnchor="middle" fontSize={10} fill={row.color} textLength={g.lines[1].length*6>g.w-8?Math.max(1,g.w-8):undefined} lengthAdjust="spacingAndGlyphs">{g.lines[1]}</text></g>;
}
function Shape({row,plotWidth,plotHeight,markerId,hit=false}){
  if(row.type==='trade')return <TradeShape row={row} plotWidth={plotWidth} plotHeight={plotHeight} hit={hit}/>;
  if(isMeasurement(row.type))return <MeasurementShape row={row} plotWidth={plotWidth} plotHeight={plotHeight} markerId={markerId} hit={hit}/>;
  const a=row.points[0],b=row.points[1]||a,props={fill:'none',stroke:hit?'transparent':row.color,strokeWidth:hit?Math.max(14,row.width):row.width,vectorEffect:'non-scaling-stroke',strokeDasharray:!hit&&isLine(row.type)?lineDash(row.lineStyle).join(' ')||undefined:undefined,pointerEvents:hit?'stroke':'none'};
  if(row.type==='horizontal')return <g><LabeledLine row={row} props={props} x1={0} y1={a.y} x2={plotWidth} y2={a.y} plotWidth={plotWidth} plotHeight={plotHeight} markerId={markerId} hit={hit}/>{!hit&&<text x={plotWidth-6} y={a.y-5} textAnchor="end" fontSize={11} fill={row.color} stroke="#fff" strokeWidth={3} paintOrder="stroke" pointerEvents="none">{row.priceLabel||row.points[0].priceLabel}</text>}</g>;
  if(row.type==='trend')return <LabeledLine row={row} props={props} x1={a.x} y1={a.y} x2={b.x} y2={b.y} plotWidth={plotWidth} plotHeight={plotHeight} markerId={markerId} hit={hit}/>;
  if(row.type==='arrow'||row.type==='arrowText'){const tail=row.type==='arrowText'&&row.text?.trim()?bubbleTail(textGeometry(row,plotWidth,plotHeight),a,b)[1]:[a.x,a.y];return <g><line {...props} x1={tail[0]} y1={tail[1]} x2={b.x} y2={b.y} markerEnd={!hit?`url(#${markerId})`:undefined}/>{row.type==='arrowText'&&<AnnotationText row={row} plotWidth={plotWidth} plotHeight={plotHeight} hit={hit}/>}</g>;}
  if(row.type==='pin')return <g>{hit?<circle cx={a.x} cy={a.y-8} r={16} fill="transparent" pointerEvents="all"/>:<g transform={`translate(${a.x},${a.y})`} pointerEvents="none"><path d="M0 0C-3 -5 -8 -10 -8 -15a8 8 0 1 1 16 0C8 -10 3 -5 0 0Z" fill={row.color} stroke="#fff" strokeWidth={1.5}/><circle cx={0} cy={-15} r={2.5} fill="#fff"/></g>}<AnnotationText row={row} plotWidth={plotWidth} plotHeight={plotHeight} hit={hit}/></g>;
  if(row.type==='rectangle')return <rect {...props} x={Math.min(a.x,b.x)} y={Math.min(a.y,b.y)} width={Math.max(1,Math.abs(a.x-b.x))} height={Math.max(1,Math.abs(a.y-b.y))} fill={hit?'transparent':row.color} fillOpacity={hit?1:.07} pointerEvents={hit?'all':'none'}/>;
  if(row.type==='ellipse')return <ellipse {...props} cx={(a.x+b.x)/2} cy={(a.y+b.y)/2} rx={Math.max(1,Math.abs(a.x-b.x)/2)} ry={Math.max(1,Math.abs(a.y-b.y)/2)} fill={hit?'transparent':row.color} fillOpacity={hit?1:.07} pointerEvents={hit?'all':'none'}/>;
  return <AnnotationText row={row} plotWidth={plotWidth} plotHeight={plotHeight} hit={hit}/>;
}
export function paintDrawing(ctx,row,plotWidth,plotHeight=ctx.canvas.height){
  const a=row.points[0],b=row.points[1]||a;ctx.save();ctx.strokeStyle=row.color;ctx.fillStyle=row.color;ctx.lineWidth=row.width;ctx.beginPath();
  if(row.type==='trade'){
    const g=tradeGeometry(row,plotWidth,plotHeight);if(g.a.x<0||g.a.x>plotWidth||g.a.y<0||g.a.y>plotHeight){ctx.restore();return;}
    ctx.moveTo(g.a.x,g.a.y);ctx.lineTo(g.edgeX,g.edgeY);ctx.stroke();ctx.beginPath();ctx.arc(g.a.x,g.a.y,3.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.roundRect(g.x,g.y,g.w,g.h,5);ctx.fillStyle='#fff';ctx.fill();ctx.stroke();ctx.fillStyle=row.color;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.font='700 11px sans-serif';ctx.fillText(g.lines[0],g.x+g.w/2,g.y+13,Math.max(1,g.w-8));ctx.font='10px sans-serif';ctx.fillText(g.lines[1],g.x+g.w/2,g.y+27,Math.max(1,g.w-8));ctx.restore();return;
  }
  if(isMeasurement(row.type)){
    const g=measurementGeometry(row,plotWidth,plotHeight);
    if(row.type!=='dateRange'){ctx.globalAlpha=.06;ctx.fillRect(g.left,g.top,g.width,g.height);ctx.globalAlpha=1;if(row.type==='datePriceRange'){ctx.setLineDash([4,3]);ctx.strokeRect(g.left,g.top,g.width,g.height);ctx.setLineDash([]);}}
    for(const [x1,y1,x2,y2] of [...g.caps,...g.arrows]){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
    for(const [x1,y1,x2,y2] of g.arrows){const angle=Math.atan2(y2-y1,x2-x1),size=4;for(const [x,y,direction] of [[x2,y2,angle],[x1,y1,angle+Math.PI]]){ctx.beginPath();ctx.moveTo(x-size*Math.cos(direction-.45),y-size*Math.sin(direction-.45));ctx.lineTo(x,y);ctx.lineTo(x-size*Math.cos(direction+.45),y-size*Math.sin(direction+.45));ctx.stroke();}}
    ctx.fillStyle='#fff';ctx.globalAlpha=.96;ctx.fillRect(g.label.x,g.label.y,g.label.width,g.label.height);ctx.globalAlpha=1;ctx.strokeRect(g.label.x,g.label.y,g.label.width,g.label.height);ctx.font='11px sans-serif';g.label.lines.forEach((line,index)=>{ctx.fillStyle=line.startsWith('차이 ')?row.measurement.difference>=0?'#e5484d':'#2878eb':'#42536b';ctx.fillText(line,g.label.x+8,g.label.y+16+index*15,Math.max(1,g.label.width-16));});ctx.restore();return;
  }
  const label=isLine(row.type)?lineLabelGeometry(row,plotWidth,ctx):null;
  if(label){ctx.save();ctx.beginPath();ctx.rect(0,0,plotWidth,plotHeight);ctx.rect(label.left,label.top,label.gap,label.height);ctx.clip('evenodd');ctx.beginPath();}
  if(isLine(row.type))ctx.setLineDash(lineDash(row.lineStyle));
  if(row.type==='horizontal'){ctx.moveTo(0,a.y);ctx.lineTo(plotWidth,a.y);if(row.priceLabel){ctx.font='11px sans-serif';ctx.textAlign='right';ctx.fillText(row.priceLabel,plotWidth-6,a.y-5);}}
  else if(row.type==='trend'||row.type==='arrow'||row.type==='arrowText'){const tail=row.type==='arrowText'&&row.text?.trim()?bubbleTail(textGeometry(row,plotWidth,plotHeight),a,b)[1]:[a.x,a.y];ctx.moveTo(...tail);ctx.lineTo(b.x,b.y);if(row.type==='arrow'||row.type==='arrowText'){const angle=Math.atan2(b.y-tail[1],b.x-tail[0]),size=10+row.width;ctx.moveTo(b.x-size*Math.cos(angle-.45),b.y-size*Math.sin(angle-.45));ctx.lineTo(b.x,b.y);ctx.lineTo(b.x-size*Math.cos(angle+.45),b.y-size*Math.sin(angle+.45));}}
  else if(row.type==='rectangle')ctx.rect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  else if(row.type==='ellipse')ctx.ellipse((a.x+b.x)/2,(a.y+b.y)/2,Math.abs(a.x-b.x)/2,Math.abs(a.y-b.y)/2,0,0,Math.PI*2);
  else if(row.type==='pin'){ctx.moveTo(a.x,a.y);ctx.bezierCurveTo(a.x-3,a.y-5,a.x-8,a.y-10,a.x-8,a.y-15);ctx.arc(a.x,a.y-15,8,Math.PI,0);ctx.bezierCurveTo(a.x+8,a.y-10,a.x+3,a.y-5,a.x,a.y);ctx.closePath();ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();ctx.beginPath();ctx.arc(a.x,a.y-15,2.5,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.beginPath();ctx.fillStyle=row.color;}
  ctx.stroke();if(row.type==='rectangle'||row.type==='ellipse'){ctx.globalAlpha=.07;ctx.fill();}if(label){ctx.restore();ctx.setLineDash([]);ctx.font=lineFont(row);ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeText(label.text,label.x,label.y,label.width);ctx.fillText(label.text,label.x,label.y,label.width);}if(isTextDrawing(row.type)&&row.text?.trim()){const g=textGeometry(row,plotWidth,plotHeight);if(g.box){const box=g.box,tail=bubbleTail(g,a,b);ctx.beginPath();ctx.roundRect(box.x,box.y,box.width,box.height,6);ctx.fillStyle='#fff';ctx.globalAlpha=.96;ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle=row.color;ctx.lineWidth=1.25;ctx.stroke();ctx.beginPath();ctx.moveTo(...tail[0]);ctx.lineTo(...tail[1]);ctx.lineTo(...tail[2]);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(...tail[0]);ctx.lineTo(...tail[2]);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();}
 ctx.font='550 '+g.size+'px sans-serif';ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.fillStyle=row.color;g.lines.forEach((line,i)=>{if(!g.box)ctx.strokeText(line,g.x,g.y+i*g.lineHeight,g.width);ctx.fillText(line,g.x,g.y+i*g.lineHeight,g.width);});}ctx.restore();
}
export function DrawingLayer({api,drawing}){
  const d=drawing,svg=useRef(null),dRef=useRef(d),gesture=useRef(null),tap=useRef(null),[draft,setDraft]=useState(null),[hover,setHover]=useState(null),[moving,setMoving]=useState(null),[labelOffsets,setLabelOffsets]=useState({}),[revision,setRevision]=useState(0),id=useId().replace(/:/g,'');dRef.current=d;
  useEffect(()=>{tap.current=null;setDraft(null);setHover(null);},[d.tool]);
  useEffect(()=>{if(!api)return;const listener=()=>setRevision(n=>n+1);api.drawingListeners.add(listener);listener();return()=>api.drawingListeners.delete(listener);},[api]);
  useEffect(()=>{
    function keydown(e){if(!svg.current?.closest('.chart-drawing-workspace')?.contains(document.activeElement)||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;const value=dRef.current;if(e.key==='Escape'){setDraft(null);setMoving(null);gesture.current=null;value.setTool('select');value.setSelectedId(null);}else if(e.key==='Delete'||e.key==='Backspace'){if(value.selectedId){e.preventDefault();value.remove();}}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)value.redo();else value.undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();value.redo();}}
    document.addEventListener('keydown',keydown);return()=>document.removeEventListener('keydown',keydown);
  },[]);
  const times=useMemo(()=>api?.data.map(bar=>timeStamp(bar.time))||[],[api,api?.data]);
  const timeMap=useMemo(()=>drawingTimeMap(api?.data||[],api?.timeZone||'UTC',api?.interval),[api,api?.data,api?.timeZone,api?.interval]);
  const measureContext=useMemo(()=>measurementContext(api?.data||[],api?.timeZone||'UTC',api?.candles.options().priceFormat.precision??2,CHART_TIME_ZONE,api?.interval),[api,api?.data,api?.timeZone,api?.interval]);
  if(!api||api.disposed||!api.data.length)return null;
  const plotWidth=Math.max(0,api.chart.timeScale().width()),height=api.chart.panes()[0].getHeight();
  function project(point){const logical=logicalAtTime(chartAnchorTime(point,timeMap),times),x=api.chart.timeScale().logicalToCoordinate(logical),y=api.candles.priceToCoordinate(point.price);return x===null||y===null?null:{x,y};}
  function eventPosition(event){return drawingPointerPosition(event.clientX,event.clientY,svg.current.getBoundingClientRect(),plotWidth,height);}
  function anchorPosition(position,type=d.tool,{clamp=true}={}){if(!position)return null;const x=clamp?Math.max(0,Math.min(plotWidth,position.x)):position.x,y=clamp?Math.max(0,Math.min(height,position.y)):position.y,logical=api.chart.timeScale().coordinateToLogical(x),price=api.candles.coordinateToPrice(y);if(logical===null)return null;const measured=isMeasurement(type),position=measured?Math.max(0,Math.min(times.length-1,Math.round(logical))):logical>=0&&logical<=times.length-1?Math.round(logical):logical,point=anchorAtLogical(position,price,times,{allowSigned:measured});return point?{...point,dateOnly:typeof api.data[0].time==='string',interval:api.interval}:null;}
  function anchor(event,type=d.tool){return anchorPosition(eventPosition(event),type);}
  function create(event){
    if(!d.ready||event.button!==0)return;if(d.tool==='select'){d.setSelectedId(null);return;}event.preventDefault();event.stopPropagation();svg.current.focus({preventScroll:true});
    if(d.tool==='trade'){
      if(api.interval!=='D'||d.doc.items.length>=200)return;
      const position=eventPosition(event),logical=position?api.chart.timeScale().coordinateToLogical(position.x):null,index=Math.round(logical);
      const bar=Number.isFinite(logical)&&Math.abs(logical-index)<=.5?api.data[index]:null;
      if(typeof bar?.time!=='string'||!Number.isFinite(bar.close)||bar.close<=0)return;
      d.setTradeDraft({point:{time:timeStamp(bar.time),price:bar.close,dateOnly:true,interval:'D'},side:'BUY',price:String(bar.close),quantity:''});d.setSelectedId(null);d.setTool('select');return;
    }
    const point=anchor(event);if(!point)return;
    if(d.tool==='text'&&!d.text.trim())return;
    if(isSinglePoint(d.tool)||draft){const row={id:crypto.randomUUID(),type:d.tool,points:draft?[draft,point]:[point],color:d.color,width:d.width,text:isTextDrawing(d.tool)?d.text.trim():'',visible:true,...((isTextDrawing(d.tool)||isLine(d.tool))&&d.fontSize!==null?{fontSize:d.fontSize}:{}),...(isLine(d.tool)?{lineLabel:d.lineLabel.trim(),lineStyle:d.lineStyle}:{})};d.commit(previous=>({...previous,items:[...previous.items,row]}));d.setSelectedId(row.id);d.setTool('select');setDraft(null);setHover(null);}else {setDraft(point);setHover(point);}
  }
  function beginPointer(event){
    if(event.pointerType!=='touch'){create(event);return;}
    if(event.isPrimary===false){tap.current=null;return;}
    if(!d.ready||d.tool==='select')return;
    event.preventDefault();event.stopPropagation();
    tap.current={pointer:event.pointerId,start:{x:event.clientX,y:event.clientY}};
    svg.current.setPointerCapture(event.pointerId);
  }
  function finishPointer(event,cancel=false){
    const pending=tap.current;
    if(pending?.pointer===event.pointerId){
      tap.current=null;
      if(!cancel&&!touchDrawingMoved(pending.start,{x:event.clientX,y:event.clientY}))create(event);
      if(svg.current.hasPointerCapture(event.pointerId))svg.current.releasePointerCapture(event.pointerId);
      return;
    }
    endMove(event,cancel);
  }
  function startLabelMove(event,row){if(!d.ready||d.tool!=='select'||event.button!==0)return;event.preventDefault();event.stopPropagation();const label=measurementGeometry(row,plotWidth,height).label;const base=measurementGeometry({...row,labelOffset:null},plotWidth,height).label;gesture.current={labelId:row.id,pointer:event.pointerId,x:event.clientX,y:event.clientY,dx:label.x-base.x,dy:label.y-base.y};svg.current.setPointerCapture(event.pointerId);}
  function startMove(event,row,index){if(!d.ready||d.tool!=='select'||event.button!==0||event.isPrimary===false)return;event.preventDefault();event.stopPropagation();svg.current.focus({preventScroll:true});const wasSelected=d.selectedId===row.id;d.setSelectedId(row.id);if(row.type==='trade'){d.setTradeDraft(tradeEditDraft(row));return;}const touch=event.pointerType==='touch';if(touch&&!wasSelected)return;const start=anchor(event,row.type),position=eventPosition(event);if(!start||!position)return;gesture.current={row,start,index,pointer:event.pointerId,touch,position,clientStart:{x:event.clientX,y:event.clientY},projected:row.points.map(project)};svg.current.setPointerCapture(event.pointerId);}
  function movedRow(g,event){
    if(g.touch){
      if(!touchDrawingMoved(g.clientStart,{x:event.clientX,y:event.clientY}))return null;
      const pos=eventPosition(event);if(!pos)return null;
      if(g.row.type==='trend'&&g.projected.every(Boolean)){
        const dx=pos.x-g.position.x,dy=pos.y-g.position.y;
        const points=g.row.points.map((point,i)=>g.index!==null&&g.index!==i?point:anchorPosition({x:g.projected[i].x+dx,y:g.projected[i].y+dy},g.row.type,{clamp:false}));
        return points.every(Boolean)?{...g.row,points}:null;
      }
    }
    const point=anchor(event,g.row.type);if(!point)return null;
    const {row,start,index}=g;
    return index===null?isMeasurement(row.type)?translateMeasurement(row,start,point,measureContext):translateDrawing(row,point.time-start.time,point.price-start.price):{...row,points:row.points.map((p,i)=>i===index?point:p)};
  }
  function move(event){
    const g=gesture.current;if(g?.labelId){if(event.pointerId!==g.pointer)return;setLabelOffsets(previous=>({...previous,[g.labelId]:{x:g.dx+event.clientX-g.x,y:g.dy+event.clientY-g.y}}));return;}
    const point=anchor(event,gesture.current?.row.type||d.tool);if(!point)return;
    if(gesture.current){if(gesture.current.pointer!==event.pointerId)return;setMoving(movedRow(gesture.current,event));}else if(d.tool!=='select'&&event.pointerType!=='touch')setHover(point);
  }
  function endMove(event,cancel=false){if(!gesture.current)return;if(gesture.current.labelId){const g=gesture.current;if(event.pointerId!==g.pointer)return;if(cancel)setLabelOffsets(previous=>({...previous,[g.labelId]:{x:g.dx,y:g.dy}}));gesture.current=null;if(svg.current.hasPointerCapture(event.pointerId))svg.current.releasePointerCapture(event.pointerId);return;}const g=gesture.current;if(g.pointer!==event.pointerId)return;gesture.current=null;if(!cancel){const next=movedRow(g,event);if(next&&JSON.stringify(next.points)!==JSON.stringify(g.row.points))d.patch(g.row.id,{points:next.points});}setMoving(null);if(svg.current.hasPointerCapture(event.pointerId))svg.current.releasePointerCapture(event.pointerId);}
  function decorate(row){return {...row,...(row.type==='trade'?{tradeDisplay:tradeLabel(row)}:{}),labelOffset:labelOffsets[row.id],priceLabel:row.points[0].price.toLocaleString('ko-KR',{maximumFractionDigits:2}),...(isMeasurement(row.type)?{measurement:measurementDetails(row,measureContext)}:{})};}
  const rows=d.hidden?[]:d.doc.items.filter(row=>row.visible).map(row=>projectDrawing(decorate(moving?.id===row.id?moving:row),project)).filter(Boolean),preview=d.tool!=='select'&&d.tool!=='trade'&&hover?projectDrawing(decorate({id:'preview',type:d.tool,points:draft?[draft,hover]:isSinglePoint(d.tool)?[hover]:[hover,hover],color:d.color,width:d.width,text:d.text,...(d.fontSize!==null?{fontSize:d.fontSize}:{}),...(isLine(d.tool)?{lineLabel:d.lineLabel,lineStyle:d.lineStyle}:{})}),project):null;
  // Reproject all anchors after each chart viewport notification, including price-axis drags.
  void revision;
  api.projectDrawing=point=>project(point);api.renderedDrawings=rows;
  return <svg ref={svg} className={`chart-drawing-layer ${d.tool!=='select'?'is-drawing':''}`} width={plotWidth} height={height} viewBox={`0 0 ${plotWidth} ${height}`} tabIndex={-1} role="group" aria-label="차트 그리기 영역" onPointerDown={beginPointer} onPointerMove={move} onPointerUp={e=>finishPointer(e)} onPointerCancel={e=>finishPointer(e,true)} onLostPointerCapture={e=>{if(tap.current?.pointer===e.pointerId)tap.current=null;if(gesture.current?.pointer===e.pointerId){gesture.current=null;setMoving(null);}}} onPointerLeave={()=>{if(!draft&&!gesture.current)setHover(null);}}>
    {rows.map(row=><g key={row.id}><defs><marker id={`${id}-${row.id}`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto-start-reverse"><path d="M 0 0 L 9 4.5 L 0 9 Z" fill={row.color}/></marker><marker id={`${id}-${row.id}-measurement`} markerUnits="userSpaceOnUse" markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto-start-reverse"><path d="M0 0 L5 2.5 L0 5 Z" fill={row.color}/></marker></defs><Shape row={row} plotWidth={plotWidth} plotHeight={height} markerId={`${id}-${row.id}`}/><g className="drawing-hit" onPointerDown={e=>startMove(e,d.doc.items.find(item=>item.id===row.id),null)}><Shape row={row} plotWidth={plotWidth} plotHeight={height} markerId={`${id}-${row.id}`} hit/></g>{d.selectedId===row.id&&row.type!=='trade'&&row.points.map((p,index)=><circle key={index} cx={p.x} cy={p.y} r={isMeasurement(row.type)?3:5} fill="#fff" stroke={row.color} strokeWidth={isMeasurement(row.type)?1.5:2} pointerEvents="all" className="drawing-anchor" onPointerDown={e=>startMove(e,d.doc.items.find(item=>item.id===row.id),index)}/>)}</g>)}
    {d.tool==='select'&&rows.filter(row=>isMeasurement(row.type)).map(row=>{const {label}=measurementGeometry(row,plotWidth,height);return <rect key={'label-hit-'+row.id} x={label.x} y={label.y} width={label.width} height={label.height} rx={4} fill="transparent" pointerEvents="all" style={{cursor:'grab',touchAction:'none'}} onPointerDown={event=>startLabelMove(event,row)}/>;})}
    {preview&&<g opacity=".65" pointerEvents="none"><defs><marker id={`${id}-preview`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto-start-reverse"><path d="M 0 0 L 9 4.5 L 0 9 Z" fill={d.color}/></marker><marker id={`${id}-preview-measurement`} markerUnits="userSpaceOnUse" markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto-start-reverse"><path d="M0 0 L5 2.5 L0 5 Z" fill={d.color}/></marker></defs><Shape row={preview} plotWidth={plotWidth} plotHeight={height} markerId={`${id}-preview`}/><circle cx={preview.points[0].x} cy={preview.points[0].y} r={isMeasurement(preview.type)?3:4} fill="#fff" stroke={d.color}/></g>}
    {draft&&<text x={12} y={height-14} fontSize={12} fill="#52637c" pointerEvents="none">끝점을 클릭하세요 · Esc 취소</text>}
  </svg>;
}
