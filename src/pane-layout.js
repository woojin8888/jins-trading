// Fullscreen defaults are proportional, so they work at desktop and phone heights.
export function focusPaneWeights(ids){
  const auxiliary=ids.filter(id=>id!=='volume').length;
  const auxiliaryTotal=Math.min(32,auxiliary*8);
  const volume=ids.includes('volume')?14:0;
  return [100-auxiliaryTotal-volume,...ids.map(id=>id==='volume'?volume:auxiliaryTotal/auxiliary)];
}
export function defaultPaneWeights(ids){
  return [360,...ids.map(()=>120)];
}
export function samePaneIds(a,b){
  return a.length===b.length&&a.every((id,index)=>id===b[index]);
}
