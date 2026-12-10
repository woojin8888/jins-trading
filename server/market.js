import {marketCapitalization} from './market-cap.js';
import {treasuryHistory} from './treasury-rates.js';
import {koreanDailyFallback} from './korean-history.js';
import {repairKoreanIndexHistory} from './korean-index-repair.js';
import {repairKoreanStockHistory} from './korean-stock-repair.js';
import {searchAllInstruments} from './unified-search.js';
import {INTRADAY,parseIntraday} from './intraday-data.js';
import {parseDailyHistory,needsLatestSession,mergeLatestSession,historyQuality} from './history-data.js';
import {RANK_SORTS,scanRequest,scanRows,koreanStock} from './rankings.js';
import {searchKoreanStocks,validateBoard,KOREAN_BOARDS} from './korean-directory.js';
import {MARKETS,isMarket,knownAsset,assetKind,hasVolume,volumeUnit,marketLabel} from '../src/instruments.js';
import {canonicalMarketSymbol} from '../src/market-selection.js';
import {searchInstruments,globalAssetRows} from './global-data.js';
import etfs from './korean-etfs.json' with {type:'json'};
const HEADERS={'User-Agent':'Mozilla/5.0','Accept':'application/json'};
const json=(data,status=200,fresh=false)=>Response.json(data,{status,headers:{'Cache-Control':status===200&&!fresh?'public, max-age=0, s-maxage=30':'no-store'}});
export function normalizeSymbol(raw,market){
  const value=String(raw||'').trim().toUpperCase();
  if(market==='kr'){
    if(['^KS11','^KQ11'].includes(value))return value;
  if(!/^\d[A-Z0-9]{5}(\.(KS|KQ))?$/.test(value))throw Error('한국 종목은 6자리 코드로 입력해 주세요. 예: 005930');
    const native=koreanStock(value.slice(0,6));
    return native?value.slice(0,6)+(native.exchange==='KOSDAQ'?'.KQ':'.KS'):value.includes('.')?value:value+'.KS';
  }
  return canonicalMarketSymbol(value,market);
}
async function koreanName(symbol){
  if(knownAsset(symbol)?.name)return knownAsset(symbol).name;
  if(!/^\d[A-Z0-9]{5}\.(KS|KQ)$/.test(symbol))return null;
  const native=koreanStock(symbol.slice(0,6));if(native)return native.name;if(etfs.names[symbol.slice(0,6)])return etfs.names[symbol.slice(0,6)];
  try{const response=await fetch(`https://m.stock.naver.com/api/stock/${symbol.slice(0,6)}/basic`,{headers:HEADERS,signal:AbortSignal.timeout(4500)});if(!response.ok)return null;const data=await response.json();return typeof data.stockName==='string'?data.stockName:null;}catch{return null;}
}
// Recover a closed US session only from a complete, contiguous set of actual
// regular-session 15-minute candles. Never use a quote as an OHLC candle.
export function mergeClosedUSSession(base,intraday,now=Date.now()){
  const quote=base.quote||{},target=quote.sessionDate,start=Date.parse(quote.regularStart)/1000,end=Date.parse(quote.regularEnd)/1000,asOf=Date.parse(quote.asOf)/1000;
  if(!target||base.timeZone!=='America/New_York'||base.meta?.currency!=='USD'||!base.meta?.symbol||intraday?.symbol!==base.meta.symbol||intraday.currency!=='USD'||intraday.timeZone!==base.timeZone||!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>23400||(end-start)%900!==0||!Number.isFinite(asOf)||asOf<end||now/1000<end||asOf>now/1000+60||!Number.isFinite(quote.price)||quote.price<=0||intraday.quote?.sessionDate!==target||Date.parse(intraday.quote?.asOf)/1000<end)return base;
  const existing=base.bars.at(-1);if(existing&&existing.time>target)return base;
  const bars=(intraday.bars||[]).filter(b=>b.time>=start&&b.time<end).sort((a,b)=>a.time-b.time);
  if(bars.length!==(end-start)/900||bars.some((b,i)=>b.time!==start+i*900||b.endTime!==b.time+900||b.sessionStart!==start||b.sessionEnd!==end||!b.complete||![b.open,b.high,b.low,b.close].every(v=>Number.isFinite(v)&&v>0)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||!Number.isSafeInteger(b.volume)||b.volume<0))return base;
  const close=bars.at(-1).close,tick=10**-(quote.precision??2),volume=bars.reduce((s,b)=>s+b.volume,0);
  if(Math.abs(close-quote.price)>tick+1e-8||!Number.isSafeInteger(volume)||volume<=0)return base;
  const candle={time:target,open:bars[0].open,high:Math.max(...bars.map(b=>b.high)),low:Math.min(...bars.map(b=>b.low)),close,volume};
  return {...base,bars:[...base.bars.filter(b=>b.time!==target),candle].sort((a,b)=>a.time.localeCompare(b.time)),latestSessionPatched:true,dailyRepairSource:[base.dailyRepairSource,'Yahoo Finance 정규장 15분봉 전체 집계 · 종가 대조'].filter(Boolean).join(' / '),repairedDailyDates:[...new Set([...(base.repairedDailyDates||[]),target])].sort(),dailyRepairs:[...(base.dailyRepairs||[]),{date:target,source:'Yahoo Finance 정규장 15분봉 전체 집계',verifiedWith:'정규장 종가 및 전체 시간 구간 대조',sourceVolume:volume,aggregation:true}]};
}
// Compare historical trading-date coverage independently of today's live
// quote. No candle or OHLCV values are synthesized or merged here.
export function compareKoreanDailyCoverage(local,reference,range,now=Date.now()){
  if(!local?.bars?.length||!reference?.bars?.length||local.symbol!==reference.symbol||local.currency!=='KRW'||reference.currency!=='KRW'||local.timeZone!=='Asia/Seoul'||reference.timeZone!=='Asia/Seoul')return {state:'unavailable'};
  const today=new Date(now).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),years={'1y':1,'2y':2,'5y':5,'10y':10}[range];
  if(!years)return {state:'unavailable'};
  const cutoff=new Date(today+'T00:00:00Z');cutoff.setUTCFullYear(cutoff.getUTCFullYear()-years);
  const start=cutoff.toISOString().slice(0,10),valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=start&&d<today;
  const localDates=new Set(local.bars.map(b=>b.time).filter(valid));
  // Yahoo sometimes supplies the trading date but no usable OHLC. Count that
  // date for coverage comparison only, and explicitly disclose this distinction.
  const referenceBars=new Set(reference.bars.map(b=>b.time).filter(valid)),dateOnly=(reference.quality?.missingDailyDates||[]).filter(valid),referenceDates=new Set([...referenceBars,...dateOnly]);
  if(!localDates.size||!referenceDates.size)return {state:'unavailable'};
  const missing=[...referenceDates].filter(d=>!localDates.has(d)).sort(),extra=[...localDates].filter(d=>!referenceDates.has(d)).sort();
  return {state:missing.length||extra.length?'different':'matched',start,end:[...localDates].sort().at(-1),localCount:localDates.size,referenceCount:referenceDates.size,missing,extra,referenceDateOnly:dateOnly.filter(d=>!referenceBars.has(d)).length,source:'Yahoo Finance',pricesIndependentlyVerified:false};
}
async function compareLocalCoverage(local,symbol,range,market){
  const candidates=await Promise.allSettled(['query1.finance.yahoo.com','query2.finance.yahoo.com'].map(host=>history(symbol,range,market,{quick:true,hosts:[host],allowFallback:false})));
  const comparisons=candidates.filter(r=>r.status==='fulfilled').map(r=>compareKoreanDailyCoverage(local,r.value,range));
  const coverage=comparisons.find(r=>r.state==='matched')||comparisons.filter(r=>r.state==='different').sort((a,b)=>a.missing.length+a.extra.length-b.missing.length-b.extra.length)[0]||{state:'unavailable'};
  return {...local,quality:{...local.quality,independentCoverageUnchecked:coverage.state!=='matched',independentCoverage:coverage}};
}
async function history(symbol,range='2y',marketForSymbolCheck=null,{quick=false,hosts=['query1.finance.yahoo.com','query2.finance.yahoo.com'],allowFallback=true,fresh=false}={}){
  const nativeName=koreanName(symbol);
  let lastError;
  for(const host of hosts){
    try{
      const response=await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d&events=history&includePrePost=false`,{headers:HEADERS,signal:AbortSignal.timeout(9000),cache:'no-store'});
      if(!response.ok)throw Error(`시세 제공처 응답 ${response.status}`);
      const body=await response.json();let data=parseDailyHistory(body?.chart?.result?.[0],symbol);if(marketForSymbolCheck?.kind==='etf'&&data.meta.instrumentType&&data.meta.instrumentType!=='ETF')throw Error('이 코드는 ETF가 아닙니다. 해당 주식 시장에서 선택하세요.');
      // Yahoo's long daily range can omit the latest day's OHLC while its quote
      // metadata is already current. Fetch actual daily OHLC; never invent a bar.
      if(!quick&&range!=='1d'&&needsLatestSession(data)){
        const recentHosts=[host,...['query1.finance.yahoo.com','query2.finance.yahoo.com'].filter(value=>value!==host)];
        const target=data.quote.sessionDate,day=Date.parse(target+'T00:00:00Z');
        // A one-day range can omit the just-closed US session. Query both
        // recent daily ranges first and then an explicit calendar window.
        // Every replacement still goes through the original symbol, currency,
        // OHLC and quote freshness checks; no quote-only candle is created.
        async function recentDaily(recentHost,query){
          try{
            const latest=await fetch(`https://${recentHost}/v8/finance/chart/${encodeURIComponent(symbol)}?${query}&interval=1d&events=history&includePrePost=false`,{headers:HEADERS,signal:AbortSignal.timeout(6000),cache:'no-store'});
            if(!latest.ok)return null;
            const body=await latest.json(),recent=parseDailyHistory(body?.chart?.result?.[0],symbol);
            if(recent.timeZone!==data.timeZone||!recent.bars.length)return null;
            return recent;
          }catch{return null;}
        }
        const usStock=marketForSymbolCheck?.currency==='USD'&&['stock','etf'].includes(marketForSymbolCheck?.kind)&&data.timeZone==='America/New_York';
        const queries=usStock?['range=5d','range=1d',...(Number.isFinite(day)?['period1='+Math.floor((day-3*86400000)/1000)+'&period2='+Math.floor((day+2*86400000)/1000)]:[])]:['range=1d'];
        for(const query of queries){
          const candidates=await Promise.all(recentHosts.map(recentHost=>recentDaily(recentHost,query)));
          for(const recent of candidates.filter(Boolean).sort((a,b)=>String(b.quote.asOf||'').localeCompare(String(a.quote.asOf||'')))){
            const merged=mergeLatestSession(data,recent);
            if(!needsLatestSession(merged)){data=merged;break;}
            // Keep the newest quote even if a provider has not supplied OHLC.
            if(merged.bars.at(-1)?.time>data.bars.at(-1)?.time)data=merged;
          }
          if(!needsLatestSession(data))break;
        }
        if(usStock&&needsLatestSession(data)&&Date.parse(data.quote.regularEnd)<=Date.now()&&Date.parse(data.quote.asOf)>=Date.parse(data.quote.regularEnd)){
          const sessions=await Promise.all(recentHosts.map(async recentHost=>{
            try{
              const response=await fetch(`https://${recentHost}/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=15m&includePrePost=false&includeTradingPeriods=true`,{headers:HEADERS,signal:AbortSignal.timeout(5000),cache:'no-store'});
              if(!response.ok)return null;
              const body=await response.json();return parseIntraday(body?.chart?.result?.[0],symbol,'15m');
            }catch{return null;}
          }));
          for(const session of sessions.filter(Boolean)){data=mergeClosedUSSession(data,session);if(!needsLatestSession(data))break;}
        }
      }
      if(!data.bars.length)throw Error('유효한 일봉이 없습니다.');
      // The linked chart can display validated provider bars immediately.
      // Flag deferred checks; the client requests the full result afterwards.
      const verificationPending=quick&&(needsLatestSession(data)||data.invalidBarCount>0);
      if(!quick){
        // Check Korean closed-session OHLCV against an actual local daily source
        // even when the Yahoo quote and last close already agree. A matching
        // close alone does not establish that the entire candle is current.
        if(/^\d{6}\.(KS|KQ)$/.test(symbol)&&data.timeZone==='Asia/Seoul'){
          const target=data.quote.sessionDate,now=Date.now(),end=Date.parse(target+'T15:30:00+09:00');
          if(Number.isFinite(end)&&now>=end&&Date.parse(data.quote.asOf)>=end){
            try{
              const local=await koreanDailyFallback(symbol,null,now);
              const candidate=local?.bars?.at(-1),old=data.bars.at(-1),previous=data.bars.filter(b=>b.time<target).slice(-2);
              const closeMatches=Number.isFinite(data.quote.price)&&candidate&&Math.abs(candidate.close-data.quote.price)<=1;
              const contextMatches=previous.length===2&&previous.every(b=>{const ref=local?.bars?.find(x=>x.time===b.time);return ref&&['open','high','low','close'].every(k=>Math.abs(ref[k]-b[k])<=1)&&Number.isFinite(b.volume)&&Math.abs(ref.volume-b.volume)<=Math.max(1,b.volume*.01);});
              if(local?.symbol===symbol&&local.currency==='KRW'&&local.quote?.sessionDate===target&&Date.parse(local.quote.asOf)>=end&&candidate?.time===target&&closeMatches&&contextMatches&&Number.isSafeInteger(candidate.volume)&&candidate.volume>0&&(!old||old.time<=target)){
                const differs=!old||old.time!==target||['open','high','low','close','volume'].some(k=>old[k]!==candidate[k]);
                if(differs){data={...data,bars:[...data.bars.filter(b=>b.time!==target),candidate],latestSessionPatched:true,dailyRepairSource:[data.dailyRepairSource,'네이버페이 증권 정규장 마감 일봉 · 종가 및 주변 OHLCV 대조'].filter(Boolean).join(' / '),repairedDailyDates:[...new Set([...(data.repairedDailyDates||[]),target])].sort(),dailyRepairs:[...(data.dailyRepairs||[]),{date:target,source:'네이버페이 증권 실제 마감 일봉',verifiedWith:'정규장 종가 및 주변 두 거래일 OHLCV 대조',sourceVolume:candidate.volume,comparisonVolume:old?.time===target?old.volume:null,volumeDifferent:old?.time===target&&old.volume!==candidate.volume}]};}
              }
            }catch{/* Preserve provider bars if an independent source cannot be verified. */}
          }
        }
        data=await repairKoreanIndexHistory(data,symbol);data=await repairKoreanStockHistory(data,symbol,Date.now(),{fresh});
      }
      const localizedName=quick?null:await nativeName;
      return {symbol,assetType:assetKind(symbol),volumeUnit:volumeUnit(symbol),unit:knownAsset(symbol)?.unit||'',name:localizedName||data.meta.longName||data.meta.shortName||symbol,koreanName:localizedName,currency:data.meta.currency,bars:data.bars,volumeBasis:data.volumeBasis,asOf:data.bars.at(-1).time,quote:data.quote,timeZone:data.timeZone,quality:{...historyQuality(data),volumeUnavailable:!hasVolume(symbol),...(verificationPending?{verificationPending:true}:{})},fetchedAt:new Date().toISOString(),source:'Yahoo Finance · 제공처 세션 일봉 · 배당 보정 미적용'+(data.volumeBasis?' · 지수 거래량: 제공처 집계 · 단위/구성종목 범위 미확인':'')+(data.dailyRepairSource?' · 누락 일봉 보완: '+data.dailyRepairSource:'')};
    }catch(error){lastError=error;}
  }
  if(allowFallback&&marketForSymbolCheck?.kind==='stock'&&/^\d{6}\.(KS|KQ)$/.test(symbol)){const fallback=await koreanDailyFallback(symbol,await nativeName,Date.now(),{range});if(fallback)return fallback;}
  throw lastError;
}
// Linked Korean stock previews use the existing identity-checked providers
// concurrently. A Naver preview is explicitly provisional and never substitutes
// for the subsequent full verification request.
async function quickKoreanStockHistory(symbol,range,market){
  const candidates=['query1.finance.yahoo.com','query2.finance.yahoo.com'].map(host=>history(symbol,range,market,{quick:true,hosts:[host],allowFallback:false}));
  candidates.push(koreanDailyFallback(symbol,null).then(data=>{
    if(!data?.bars?.length||data.symbol!==symbol)throw Error('한국 종목 대체 시세 미확인');
    return {...data,source:'네이버페이 증권 실제 일봉 · 초기 표시 최대 500봉 · 전체 일봉 추가 확인 중',quality:{...data.quality,verificationPending:true,preview:true}};
  }));
  try{return await Promise.any(candidates);}catch{throw Error('한국 종목 시세 제공처 응답을 확인하지 못했습니다.');}
}
async function intraday(symbol,interval,requestedMarket){
  const config=INTRADAY[interval];let failure;
  for(const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){
    try{const response=await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${config.range}&interval=${config.source}&includePrePost=false&includeTradingPeriods=true`,{headers:HEADERS,signal:AbortSignal.timeout(12000),cache:'no-store'});if(!response.ok)throw Error(`분봉 제공처 응답 ${response.status}`);const body=await response.json(),result=body.chart?.result?.[0];if(!result)throw Error('분봉 자료가 없습니다.');if(requestedMarket?.kind==='etf'&&result.meta?.instrumentType&&result.meta.instrumentType!=='ETF')throw Error('이 코드는 ETF가 아닙니다.');return {...parseIntraday(result,symbol,interval),assetType:assetKind(symbol),volumeUnit:volumeUnit(symbol),unit:knownAsset(symbol)?.unit||'',name:await koreanName(symbol)||result.meta.longName||symbol,fetchedAt:new Date().toISOString()};}catch(error){failure=error;}
  }
  throw failure;
}
async function rankedStocks(market,sort='value',offset=0,board='all'){
  const response=await fetch(`https://scanner.tradingview.com/${MARKETS[market].scanner}/scan`,{method:'POST',headers:{...HEADERS,'Content-Type':'application/json'},body:JSON.stringify(scanRequest(market,sort,offset,board)),signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('종목 목록을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.');
  const body=await response.json(),rows=scanRows(body.data,market);
  if(market==='kr')await Promise.all(rows.filter(row=>!koreanStock(row.ticker)).map(async row=>{const name=await koreanName(row.symbol);if(name)row.name=name;}));
  return {rows,market,board,total:body.totalCount,offset,hasMore:offset+100<body.totalCount,unsupportedCount:(body.data?.length||0)-rows.length,sort,fetchedAt:new Date().toISOString(),source:`TradingView Stock Screener · ${RANK_SORTS[sort].label} · ${MARKETS[market].kind==='etf'?'ETF':'개별주식'}`,currency:MARKETS[market].currency};
}
async function universe(market,board='all'){
  if(!MARKETS[market].scanner)return {market,board:'all',rows:[],total:0,source:'주요 자산 탐색'};
  const result=await rankedStocks(market,'value',0,board),rows=result.rows;
  const scores=rows.filter(r=>Number.isFinite(r.return1y)).map(r=>r.return1y).sort((a,b)=>a-b);
  for(const row of rows)row.rsRating=Number.isFinite(row.return1y)&&scores.length>1?Math.round(1+98*scores.filter(n=>n<row.return1y).length/(scores.length-1)):null;
  return {rows,market,board,total:result.total,fetchedAt:result.fetchedAt,source:`TradingView Stock Screener · ${market==='kr'?KOREAN_BOARDS[board]+' · ':''}${marketLabel(market)} 거래대금 상위 100개 ${MARKETS[market].kind==='etf'?'ETF':'개별주식'}`,rsMethod:'거래대금 TOP100 안의 1년 수익률 백분위. IBD 공식 RS Rating이 아닙니다.'};
}
export async function routeMarket(url){
  const market=url.searchParams.get('market')||'us',reply=(data,status=200)=>json(data,status,url.searchParams.has('fresh'));
  try{
    if(!isMarket(market))return reply({error:'지원하지 않는 시장입니다.'},400);
    const action=url.searchParams.get('action')||'history';
    if(action==='treasury'){try{return reply(await treasuryHistory(url.searchParams.get('symbol'),url.searchParams.get('range')||'2y',{fresh:url.searchParams.has('fresh')}));}catch(error){return reply({error:error.message},error.status===400?400:502);}}
    const board=url.searchParams.get('board')||'all';
    try{validateBoard(market,board);}catch(error){return reply({error:error.message},400);}
    if(action==='assets')return reply(await globalAssetRows(market,Number(url.searchParams.get('offset')||0),{fresh:url.searchParams.has('fresh')}));
    if(action==='search'){try{return reply(await (url.searchParams.get('scope')==='all'?searchAllInstruments(url.searchParams.get('q')||''):searchInstruments(url.searchParams.get('q')||'',market)));}catch(error){return reply({error:error.message},400);}}
    if(action==='universe')return reply(await universe(market,board));
    if(action==='rankings'){
      const sort=url.searchParams.get('sort')||'value',offset=Number(url.searchParams.get('offset')||0);
      try{scanRequest(market,sort,offset,board);}catch(error){return reply({error:error.message},400);}
      return reply(await rankedStocks(market,sort,offset,board));
    }
    if(action==='capitalization'){let symbol;try{symbol=normalizeSymbol(url.searchParams.get('symbol'),market);}catch(error){return reply({error:error.message},400);}return reply(await marketCapitalization(market,symbol,{fresh:url.searchParams.has('fresh')}));}
    if(action!=='history')return reply({error:'지원하지 않는 조회입니다.'},400);
    let symbol;
    try{symbol=normalizeSymbol(url.searchParams.get('symbol'),market);}catch(error){return reply({error:error.message},400);}
    const interval=url.searchParams.get('interval')||'1d';
    if(interval!=='1d'){if(!Object.hasOwn(INTRADAY,interval))return reply({error:'지원하지 않는 분봉 주기입니다.'},400);return reply(await intraday(symbol,interval,MARKETS[market]));}
    const range=url.searchParams.get('range')||'2y';
    if(!['1y','2y','5y','10y'].includes(range))return reply({error:'지원하지 않는 조회 기간입니다.'},400);
    const options={quick:url.searchParams.get('quick')==='1',fresh:url.searchParams.has('fresh')};
    // Explicit same-source retry for a Korean stock initially shown from Naver.
    if(url.searchParams.get('provider')==='naver'){
      if(market!=='kr'||options.quick||!/^\d{6}\.(KS|KQ)$/.test(symbol))return reply({error:'지원하지 않는 제공처 조회입니다.'},400);
      const local=await koreanDailyFallback(symbol,await koreanName(symbol),Date.now(),{range});
      if(!local||local.symbol!==symbol||local.currency!=='KRW')return reply({error:'네이버 장기 일봉 응답을 확인하지 못했습니다.'},502);
      return reply(await compareLocalCoverage(local,symbol,range,MARKETS[market]));
    }
    try{return reply(await (options.quick&&market==='kr'&&/^\d{6}\.(KS|KQ)$/.test(symbol)?quickKoreanStockHistory(symbol,range,MARKETS[market]):options.quick?Promise.any(['query1.finance.yahoo.com','query2.finance.yahoo.com'].map(host=>history(symbol,range,MARKETS[market],{...options,hosts:[host],allowFallback:false}))):history(symbol,range,MARKETS[market],options)));}catch(error){if(market==='kr'&&/^\d[A-Z0-9]{5}(\.KS)?$/.test(url.searchParams.get('symbol')||'')&&symbol.endsWith('.KS'))return reply(await history(symbol.replace('.KS','.KQ'),range,MARKETS[market],options));throw error;}
  }catch(error){console.error('market-data',error.name,error.message);return reply({error:error.name==='TimeoutError'?'시세 조회 시간이 초과되었습니다. 다시 시도해 주세요.':error.message||'시세를 불러오지 못했습니다.'},502);}
}
