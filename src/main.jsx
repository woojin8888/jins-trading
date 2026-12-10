import React,{StrictMode,Suspense,lazy,useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {useChartFullscreen} from './useChartFullscreen.js';
import {Activity,ArrowDownRight,ArrowUpRight,BarChart3,Check,CheckCheck,ChevronDown,ChevronRight,Cloud,Download,Expand,Globe2,Info,LayoutGrid,LineChart,LoaderCircle,LogIn,Maximize2,Minimize2,LogOut,Plus,RefreshCw,Search,Settings2,SlidersHorizontal,Star,StickyNote,TrendingUp,X} from 'lucide-react';
const QuoteInfo=lazy(()=>import('./QuoteInfo.jsx'));
import {formatQuoteTime,latestQuoteHistory,quoteFreshness,quoteComparison,volumeComparison} from './quote-info.js';
import ChartFocusBar from './ChartFocusBar.jsx';
import MarketCapBadge,{useMarketCap} from './MarketCapBadge.jsx';
import TimeframeButtons from './TimeframeButtons.jsx';
import {CHART_TIME_ZONE} from './chart-timezone.js';
import {useMarketClock} from './useMarketClock.js';
import {startQuoteRefresh} from './quote-refresh.js';
const loadChart=()=>import('./Chart.jsx');
const Chart=lazy(loadChart);
// Warm the chart module while the linked symbol's history is being fetched.
if(typeof window!=='undefined'&&new URLSearchParams(window.location.search).has('symbol'))loadChart().catch(()=>{});
const TreasuryRatesPage=lazy(()=>import('./TreasuryRatesPage.jsx'));
import {aggregate,mean,vcp} from './analysis.js';
import {dailyAtrSummary} from './atr-summary.js';
import {marketData,supabase,useAccount} from './backend.js';
import './styles.css';
const IndicatorManager=lazy(()=>import('./IndicatorManager.jsx'));
import {useChartPreferences} from './useChartPreferences.js';
import MarketBrowser from './MarketBrowser.jsx';
import VolumeReadout from './VolumeReadout.jsx';
import {uploadedMinervini} from './pine-minervini.js';
import {isIntraday,timeframeLabel,formatBarTime,completedAnalysisBars} from './timeframes.js';
import {useCloudDocument} from './cloud-document.js';
import {defaultWorkspace,normalizeWorkspace} from './workspace-model.js';
import MultiChart,{LayoutControls,useChartSync} from './MultiChart.jsx';
import Alerts,{useAlerts} from './Alerts.jsx';
import AdvancedScreener from './AdvancedScreener.jsx';
import Watchlists from './Watchlists.jsx';
import {MovingAverageQuickEditor} from './ChartStyleEditors.jsx';
import SymbolSearch from './SymbolSearch.jsx';
import {marketFromSearch} from './market-selection.js';
import {stockFromSearch,linkedWorkspaceView,fullscreenFromSearch} from './stock-deep-link.js';
import {MARKETS,ASSETS,defaultSymbols,marketLabel,benchmarkFor,knownAsset,formatPrice,currencyLabel,expectedCurrencies,assetKind,volumeUnit,hasVolume,quoteUnit,isIndexAggregateVolume} from './instruments.js';
import MarketSelect from './MarketSelect.jsx';
import AssetBrowser from './AssetBrowser.jsx';
import {formatVolume} from './technical-math.js';
import ReplayControls from './ReplayControls.jsx';
import {createReplaySession,replaySnapshot,replayStep} from './bar-replay.js';
import {exportChartCSV,chartCSVFilename} from './chart-csv.js';

const DEFAULTS=defaultSymbols();
const quoteMarket=(symbol,fallback)=>knownAsset(symbol)?.market||fallback;
const EMPTY_BARS=[];
const IDEAS={us:[{symbol:'NVDA',name:'NVIDIA'},{symbol:'AAPL',name:'Apple'},{symbol:'MSFT',name:'Microsoft'},{symbol:'TSLA',name:'Tesla'},{symbol:'AMZN',name:'Amazon'},{symbol:'META',name:'Meta Platforms'}],kr:[{symbol:'005930.KS',name:'삼성전자'},{symbol:'000660.KS',name:'SK하이닉스'},{symbol:'035420.KS',name:'NAVER'},{symbol:'005380.KS',name:'현대차'},{symbol:'373220.KS',name:'LG에너지솔루션'}]};
const money=(n,market)=>Number.isFinite(n)?n.toLocaleString('ko-KR',{maximumFractionDigits:market==='kr'?0:2}):'—';
const pct=n=>Number.isFinite(n)?`${n>0?'+':''}${n.toFixed(2)}%`:'—';
const compact=n=>!Number.isFinite(n)?'—':Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(n);
const tone=n=>n>=0?'positive':'negative';
const safe=promise=>promise.catch(()=>{});

// Compact, local-only arithmetic. Inputs are scoped to the selected symbol.
function stopCalculatorValues({average,mode,stopPercent,stopPrice}){
 const parse=value=>{const text=String(value??'').trim().replace(/,/g,'');return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)?Number(text):NaN;};
 const entry=parse(average),raw=mode==='price'?stopPrice:stopPercent,value=parse(raw);
 if(average&&(!Number.isFinite(entry)||entry<=0||entry>1e12))return {error:'평단가는 0보다 큰 가격으로 입력해 주세요.'};
 if(raw&&(mode==='price'?(!Number.isFinite(value)||value<=0||value>1e12):(!Number.isFinite(value)||Math.abs(value)>=100)))return {error:mode==='price'?'손절가는 0보다 큰 가격으로 입력해 주세요.':'손절률은 절댓값 100% 미만으로 입력해 주세요.'};
 if(!average||!raw||!Number.isFinite(entry)||!Number.isFinite(value))return {};
 const stop=mode==='price'?value:entry*(1-Math.abs(value)/100),change=(stop/entry-1)*100;
 if(!Number.isFinite(stop)||stop<=0||!Number.isFinite(change))return {error:'입력한 가격과 비율을 확인해 주세요.'};
 return {stop,change};
}
function StopCalculator({currency,asOfLabel}){
 const [draft,setDraft]=useState({average:'',stopPercent:'',stopPrice:'',mode:'percent'});
 const result=stopCalculatorValues(draft),format=value=>Number.isFinite(value)?Number(value.toPrecision(12)).toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:8}):'';
 const displayPercent=draft.mode==='percent'?draft.stopPercent:format(result.change);
 const displayPrice=draft.mode==='price'?draft.stopPrice:format(result.stop);
 const update=(field,value)=>setDraft(old=>({...old,[field]:value,...(field==='stopPercent'?{mode:'percent'}:field==='stopPrice'?{mode:'price'}:{})}));
 const field=(name,label,value,placeholder,unit)=><label style={{display:'flex',flexDirection:'column',gap:3,minWidth:0,flex:'1 1 94px',maxWidth:136,fontSize:11,color:'#53657d'}}><span>{label} <span style={{color:'#8b96a6',fontSize:10}}>{unit}</span></span><input aria-label={label} inputMode="decimal" type="text" autoComplete="off" value={value} onChange={e=>update(name,e.target.value)} placeholder={placeholder} style={{boxSizing:'border-box',width:'100%',minWidth:0,border:'1px solid #dce4ed',borderRadius:5,padding:'5px 7px',fontSize:13,color:'#26384e',background:'#fff',fontVariantNumeric:'tabular-nums'}}/></label>;
 return <div aria-label="평단가 손절 계산기" style={{marginLeft:'auto',minWidth:0,maxWidth:'100%',display:'flex',flexDirection:'column',alignItems:'flex-end',gap:4}}>
  <div style={{display:'flex',flexWrap:'wrap',alignItems:'flex-end',justifyContent:'flex-end',gap:7,maxWidth:'100%'}} title="평단가와 손절률 또는 손절가를 입력하면 나머지 값이 자동 계산됩니다. 수수료·세금·호가 보정 제외.">
   {field('average','평단가',draft.average,'입력',currency)}
   {field('stopPercent','손절%',displayPercent,'예: 7','%')}
   {field('stopPrice','손절가',displayPrice,'자동 계산',currency)}
   <button type="button" onClick={()=>setDraft({average:'',stopPercent:'',stopPrice:'',mode:'percent'})} title="계산기 초기화" aria-label="손절 계산기 초기화" style={{height:30,border:'1px solid #dce4ed',borderRadius:5,background:'#fff',color:'#64748b',padding:'3px 7px',fontSize:11}}>초기화</button>
  </div>
  {result.error&&<span role="alert" style={{color:'#b42318',fontSize:11}}>{result.error}</span>}
  <span style={{fontSize:11,color:'#8793a4',textAlign:'right'}}>{asOfLabel}</span>
 </div>;
}
function Modal({title,onClose,children,wide=false,container}){
  const ref=useRef(null),id=useId();
  useEffect(()=>{const previous=document.activeElement,dialog=ref.current;dialog.showModal();return()=>{dialog.close();previous?.focus();};},[container]);
  const content=<dialog ref={ref} className={wide?'modal indicator-modal':'modal'} aria-labelledby={id} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-head"><h2 id={id}>{title}</h2><button className="icon-button" aria-label="닫기" onClick={onClose}><X size={20}/></button></div>{children}</dialog>;
  return container?createPortal(content,container):content;
}
function Auth({onClose,container}){
  const [signup,setSignup]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  async function submit(e){e.preventDefault();if(!supabase){setError('로그인 연결이 준비되지 않았습니다.');return;}setBusy(true);setError('');setMessage('');try{const {data,error}=signup?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});if(error)throw error;if(data.session)onClose();else setMessage('가입 확인 메일을 보냈습니다. 메일에서 인증한 뒤 이 화면에서 로그인해 주세요.');}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <Modal container={container} title={signup?'진스트레이딩 시작하기':'Jin’s Trading 로그인'} onClose={onClose}><p className="muted">이 브라우저에서는 로그인 상태를 유지하고, 다시 방문하면 자동으로 연결합니다.</p><form onSubmit={submit} className="auth-form"><label>이메일<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required autoFocus/></label><label>비밀번호<input type="password" minLength={8} autoComplete={signup?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="error-text" role="alert">{error}</p>}{message&&<p className="success-text" role="status">{message}</p>}<button className="primary" disabled={busy}>{busy?<LoaderCircle className="spin" size={16}/>:<LogIn size={16}/>} {signup?'회원가입':'로그인'}</button><button type="button" className="text-button" onClick={()=>{setSignup(!signup);setError('');setMessage('');}}>{signup?'이미 계정이 있어요 · 로그인':'처음이신가요? 회원가입'}</button></form></Modal>;
}
function Note({market,symbol,account}){
  const existing=account.notes.find(r=>r.market===market&&r.symbol===symbol)?.content||'',[draft,setDraft]=useState(existing),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
  useEffect(()=>{setDraft(existing);setSaved(false);},[existing]);
  async function save(){setBusy(true);try{await account.saveNote(market,symbol,draft);setSaved(true);}catch{}finally{setBusy(false);}}
  return <section className="note-panel"><div className="section-heading"><h3><StickyNote size={15}/> 종목 메모</h3><small>{!account.authReady?'로그인 확인 중…':account.session?'계정에 저장':'이 브라우저에 저장'}</small></div><textarea aria-label="종목 메모" value={draft} maxLength={10000} onChange={e=>{setDraft(e.target.value);setSaved(false);}} placeholder="매수 근거, 관심 가격, 관찰 포인트를 기록하세요." rows={3}/><div className="note-bottom"><small>{draft.length.toLocaleString()} / 10,000</small><button disabled={!account.ready||busy} onClick={save}>{saved?<Check size={13}/>:<StickyNote size={13}/>} {saved?'저장됨':busy?'저장 중…':'메모 저장'}</button></div></section>;
}
export function App(){
  const [requestedMarket,setRequestedMarket]=useState(()=>marketFromSearch(globalThis.location?.search||''));
  const [requestedStock,setRequestedStock]=useState(()=>stockFromSearch(globalThis.location?.search||''));
  const [requestedFullscreen]=useState(()=>fullscreenFromSearch(globalThis.location?.search||''));
  const account=useAccount(),now=useMarketClock();
  const {preferences,setField,storageError,ready:preferencesReady,sync:preferencesSync,retry:retryPreferences}=useChartPreferences(account);
  const workspaceCloud=useCloudDocument({userId:account.session?.user.id,authReady:account.authReady,documentKey:'workspace',initial:defaultWorkspace,normalize:normalizeWorkspace});
  const workspace=workspaceCloud.value,setWorkspace=workspaceCloud.setValue,hub=useChartSync(),alerts=useAlerts(account);
  const [quickAverage,setQuickAverage]=useState(null),[alertTarget,setAlertTarget]=useState(null);
  const [settingsStudy,setSettingsStudy]=useState(null);
  const quickRow=preferences.movingAverages.find(ma=>ma.id===quickAverage);
  const {studies,movingAverages,volume,profile,showRS,showVolume,showProfile,autoRefresh,rsMode,showTickerWatermark,logScale}=preferences;
  const setShowRS=value=>setField('showRS',value),setShowVolume=value=>setField('showVolume',value),setShowProfile=value=>setField('showProfile',value);
  const [market,setMarket]=useState(requestedMarket||'us'),[symbols,setSymbols]=useState(()=>requestedStock?{...DEFAULTS,[requestedStock.market]:requestedStock}:DEFAULTS),[page,setPage]=useState('chart'),[history,setHistory]=useState(null),[benchmark,setBenchmark]=useState(null),[benchmarkSymbol,setBenchmarkSymbol]=useState(benchmarkFor(requestedMarket||'us')),[benchError,setBenchError]=useState(''),[universeState,setUniverse]=useState(null),[listError,setListError]=useState(''),[busy,setBusy]=useState(true),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[hover,setHover]=useState(null),[interval,setInterval]=useState('D'),[range,setRange]=useState('180'),[auth,setAuth]=useState(false),[settings,setSettings]=useState(false),[settingsTab,setSettingsTab]=useState('averages'),[help,setHelp]=useState(false),[rightTab,setRightTab]=useState('market'),[group,setGroup]=useState('전체'),[refreshList,setRefreshList]=useState(0);
  const universe=universeState?.market===market&&universeState.board===(market==='kr'?workspace.board:'all')?universeState:null;
  const chartPanel=useRef(null),chartApi=useRef(null),historyTarget=useRef(''),benchmarkTarget=useRef(''),universeTarget=useRef(''),selected=symbols[market],symbol=selected.symbol;
  const fullscreen=useChartFullscreen(chartPanel,page==='chart',requestedFullscreen);
  const [fullscreenTools,setFullscreenTools]=useState(false),[linkedSingleChart,setLinkedSingleChart]=useState(requestedFullscreen);
  // A linked stock gets the entire viewport without overwriting a saved grid.
  const chartWorkspace=fullscreen.active&&linkedSingleChart?{...workspace,layout:1}:workspace;
  function changeChartLayout(update){
    const next=typeof update==='function'?update(chartWorkspace):update;
    if(next.layout!==chartWorkspace.layout)setLinkedSingleChart(false);
    setWorkspace(update);
  }
  useEffect(()=>{if(!fullscreen.active)setFullscreenTools(false);},[fullscreen.active]);
  const dialogContainer=fullscreen.active?chartPanel.current:undefined;
  const [indices,setIndices]=useState([]),[rankingQuotes,setRankingQuotes]=useState({});
  const [intradayState,setIntradayState]=useState({key:'',history:null,benchmark:null,busy:false,error:'',benchError:''});
  const intraday=isIntraday(interval),intradayKey=`${market}:${symbol}:${interval}:${benchmarkSymbol}`;
  const [replay,setReplay]=useState(null),[toolError,setToolError]=useState('');
  const replayKey=`${market}:${symbol}:${interval}:${benchmarkSymbol}`,replayActive=page==='chart'&&replay?.key===replayKey,activeRightTab=replayActive?'analysis':rightTab;
  useEffect(()=>{if(replay&&(replay.key!==replayKey||page!=='chart'))setReplay(null);},[replayKey,page]);
  useEffect(()=>{if(!replayActive||!replay.playing)return;const timer=window.setInterval(()=>{if(document.visibilityState==='visible')setReplay(s=>s?.key===replayKey&&s.playing?replayStep(s):s);},1000/replay.speed);return()=>window.clearInterval(timer);},[replayActive,replay?.playing,replay?.speed,replayKey]);
  const [dailyCheck,setDailyCheck]=useState({key:'',state:'pending'});
  const acceptedHistory=useRef(null);
  const linkedCompact=requestedFullscreen&&!!requestedStock&&fullscreen.active&&!fullscreenTools;
  const deferExtras=requestedFullscreen&&!!requestedStock&&!fullscreenTools&&(!history||linkedCompact);
  const marketCap=useMarketCap(market,symbol,attempt,!replayActive&&(!requestedFullscreen||!!history));
  const receiveQuotes=useCallback(rows=>setRankingQuotes(previous=>({...previous,...Object.fromEntries(rows.map(row=>[row.symbol,{...row,market}]))})),[market]);
  useEffect(()=>{document.title="Jin's Trading · 진스트레이딩";},[]);
  useEffect(()=>{
    const controller=new AbortController(),signal=controller.signal,key=market+':'+symbol,params={action:'history',market,symbol,range:'10y'};
    setDailyCheck({key,state:'pending'});setBusy(true);if(historyTarget.current!==key){setHistory(null);setHover(null);historyTarget.current=key;}setError('');
    function accept(data,final=false){
      if(signal.aborted)return false;
      const old=acceptedHistory.current?.key===key?acceptedHistory.current:null;
      // A refresh must not temporarily replace a complete long history with a
      // short preview, or move the latest displayed session backwards.
      if(old){
        const prior=old.data,oldDate=prior.bars?.at(-1)?.time||'',newDate=data.bars?.at(-1)?.time||'';
        const oldQuote=Date.parse(prior.quote?.asOf),newQuote=Date.parse(data.quote?.asOf);
        if(!final)return false;
        if(newDate<oldDate)throw Error('제공처가 이전 거래일을 반환해 최신 차트를 유지합니다.');
        if(Number.isFinite(oldQuote)&&(!Number.isFinite(newQuote)||newQuote<oldQuote)){
          // Independent requests can return identical OHLCV with slightly
          // different quote timestamps. Keep the freshest confirmed quote
          // without discarding the full historical response in this case.
          const a=prior.bars?.at(-1),b=data.bars?.at(-1),q=prior.quote,p=data.quote;
          const identical=!!a&&!!b&&oldDate===newDate&&prior.symbol===data.symbol&&prior.currency===data.currency&&prior.timeZone===data.timeZone&&q?.provider===p?.provider&&q?.providerSymbol===p?.providerSymbol&&q?.sessionDate===p?.sessionDate&&q?.sessionDate===newDate&&Number.isFinite(q?.price)&&q.price===p?.price&&['open','high','low','close','volume'].every(k=>Number.isFinite(a[k])&&a[k]===b[k]);
          if(!identical)throw Error('전체 조회의 시세가 이전 자료입니다. 최신 차트를 유지합니다.');
          const quality={...data.quality};
          for(const field of ['marketOpen','sessionOpen','confirmationPending','expectedSessionDate','missingLatestSession','priceMismatch'])if(prior.quality?.[field]!==undefined)quality[field]=prior.quality[field];
          data={...data,quote:q,quality};
        }
        if(final&&old.final&&data.quality?.preview)return false;
        if(final&&old.final&&prior.bars?.length>500&&data.bars?.length<=500&&/최대 500봉/.test(data.source||''))throw Error('전체 일봉 조회 실패 · 기존 전체 차트를 유지합니다.');
      }
      acceptedHistory.current={key,data,final};setHistory(data);
      if(final)setDailyCheck({key,state:'complete'});
      if(data.symbol!==symbol)setSymbols(previous=>({...previous,[market]:{...previous[market],symbol:data.symbol}}));
      return true;
    }
    function fail(e){if(!signal.aborted){setError(e.message);setDailyCheck({key,state:'failed',detail:e.message});}}
    async function fullHistory(refresh){
      const prior=acceptedHistory.current?.key===key?acceptedHistory.current.data:null;
      if(market==='kr'&&prior?.quote?.provider==='네이버페이 증권'){
        try{return await marketData({...params,provider:'naver'},signal,refresh);}catch(e){if(signal.aborted)throw e;}
      }
      return marketData(params,signal,refresh);
    }
    async function load(){
      // A linked chart is useful as soon as any verified provider returns bars.
      // Full verification starts immediately and must never be overwritten by a late preview.
      if(requestedFullscreen&&requestedStock){
        let fullAccepted=false,previewAccepted=false,fullFailure=null;
        const refresh=attempt>0;
        const preview=acceptedHistory.current?.key===key?Promise.resolve():marketData({...params,range:'2y',quick:'1'},signal,refresh).then(data=>{
          if(signal.aborted||fullAccepted||!data?.bars?.length)return;
          previewAccepted=accept({...data,quality:{...data.quality,verificationPending:true,preview:true}},false);
          if(previewAccepted)setBusy(false);
        }).catch(()=>{});
        const full=fullHistory(refresh).then(data=>{
          if(signal.aborted)return;
          if(!data?.bars?.length)throw Error('유효한 일봉이 없습니다.');
          fullAccepted=accept(data,true);setBusy(false);
        }).catch(e=>{fullFailure=e;});
        await Promise.all([preview,full]);
        if(!signal.aborted){
          if(fullFailure&&!fullAccepted&&market==='kr'&&acceptedHistory.current?.key===key&&acceptedHistory.current.data.quote?.provider==='네이버페이 증권'){
            try{fullAccepted=accept(await marketData({...params,provider:'naver'},signal,true),true);if(fullAccepted)fullFailure=null;}catch(e){fullFailure=e;}
          }
          if(fullFailure&&!fullAccepted)fail(fullFailure);
          else if(!fullAccepted&&!previewAccepted)fail(Error('차트 데이터를 확인하지 못했습니다.'));
          setBusy(false);
        }
        return;
      }
      try{accept(await fullHistory(attempt>0),true);}
      catch(e){fail(e);}finally{if(!signal.aborted)setBusy(false);}
    }
    load();return()=>controller.abort();
  },[market,symbol,attempt,requestedFullscreen,requestedStock]);
  useEffect(()=>{if(intraday||rsMode!=='benchmark'||!showRS)return;const controller=new AbortController();if(benchmarkTarget.current!==market+':'+benchmarkSymbol){setBenchmark(null);benchmarkTarget.current=market+':'+benchmarkSymbol;}setBenchError('');marketData({action:'history',market:quoteMarket(benchmarkSymbol,market),symbol:benchmarkSymbol,range:'10y'},controller.signal,attempt>0).then(data=>{if(!controller.signal.aborted)setBenchmark(data);}).catch(e=>{if(!controller.signal.aborted)setBenchError(e.message);});return()=>controller.abort();},[market,benchmarkSymbol,attempt,rsMode,showRS,intraday]);
  useEffect(()=>{
    if(!intraday)return;const controller=new AbortController();
    setIntradayState(previous=>previous.key===intradayKey?{...previous,busy:true,error:'',benchError:''}:{key:intradayKey,history:null,benchmark:null,busy:true,error:'',benchError:''});
    const fetchBar=target=>marketData({action:'history',market:target===symbol?market:quoteMarket(target,market),symbol:target,interval},controller.signal,attempt>0);
    fetchBar(symbol).then(data=>{if(!controller.signal.aborted)setIntradayState(previous=>({...previous,history:data,error:'',busy:false}));}).catch(error=>{if(!controller.signal.aborted)setIntradayState(previous=>({...previous,error:error.message,busy:false}));});
    if(rsMode==='benchmark'&&showRS)fetchBar(benchmarkSymbol).then(data=>{if(!controller.signal.aborted)setIntradayState(previous=>({...previous,benchmark:data,benchError:''}));}).catch(error=>{if(!controller.signal.aborted)setIntradayState(previous=>({...previous,benchError:error.message}));});
    return()=>controller.abort();
  },[intraday,intradayKey,market,symbol,interval,benchmarkSymbol,attempt,rsMode,showRS]);
  useEffect(()=>{if(deferExtras)return;const controller=new AbortController();if(universeTarget.current!==market+':'+workspace.board){setUniverse(null);universeTarget.current=market+':'+workspace.board;}setListError('');marketData({action:'universe',market,board:market==='kr'?workspace.board:'all'},controller.signal,refreshList>0).then(data=>{if(!controller.signal.aborted)setUniverse(data);}).catch(e=>{if(!controller.signal.aborted)setListError(e.message);});return()=>controller.abort();},[market,workspace.board,refreshList,deferExtras]);
  useEffect(()=>{if(deferExtras)return;const controller=new AbortController();setIndices(previous=>previous[0]?.market===market?previous:[]);const list=market==='us'?[['^GSPC','S&P 500'],['^NDX','NASDAQ 100'],['^DJI','DOW 30']]:market==='kr'?[['^KS11','KOSPI'],['^KQ11','KOSDAQ']]:!MARKETS[market].scanner?ASSETS.filter(a=>a.market===market).slice(0,4).map(a=>[a.symbol,a.name]):[[benchmarkFor(market),knownAsset(benchmarkFor(market))?.name||benchmarkFor(market)]];Promise.allSettled(list.map(async([s,label])=>{const h=await marketData({action:'history',market:quoteMarket(s,market),symbol:s},controller.signal,attempt>0);const last=h.bars.at(-1);return {label,market,symbol:s,assetMarket:quoteMarket(s,market),currency:h.currency,precision:h.quote?.precision,price:h.quote?.price??null,change:h.quote?.changePercent??null,date:last.time,asOf:h.quote?.asOf,warning:h.quality?.missingLatestSession||!Number.isFinite(h.quote?.price)};})).then(results=>{if(!controller.signal.aborted)setIndices(results.map((r,i)=>r.status==='fulfilled'?r.value:{label:list[i][1],market,error:true}));});return()=>controller.abort();},[market,attempt,deferExtras]);
  useEffect(()=>{if(!autoRefresh||!preferencesReady||replayActive)return;return startQuoteRefresh(()=>{setAttempt(n=>n+1);setRefreshList(n=>n+1);});},[autoRefresh,preferencesReady,replayActive]);
  const row=universe?.rows.find(r=>r.symbol===symbol),name=market==='kr'?(history?.koreanName||rankingQuotes[symbol]?.name||row?.name||(/[가-힣]/.test(selected.name)?selected.name:null)||history?.name||selected.name):(history?.name||row?.name||selected.name);
  const intradayMatch=intradayState.key===intradayKey,liveChartHistory=intraday?(intradayMatch?intradayState.history:null):history,liveChartBenchmark=intraday?(intradayMatch?intradayState.benchmark:null):benchmark,viewBusy=intraday?(!intradayMatch||intradayState.busy):busy,chartError=intraday?(intradayMatch?intradayState.error:''):error,chartBenchError=intraday?(intradayMatch?intradayState.benchError:''):benchError;
  const replayView=useMemo(()=>replayActive?replaySnapshot(replay.session,replay.cursor):null,[replayActive,replay?.session,replay?.cursor]);
  const chartHistory=replayActive?replay.session.chart:liveChartHistory,chartBars=replayView?.chartBars||chartHistory?.bars||EMPTY_BARS,benchmarkBars=replayView?.benchmark||liveChartBenchmark?.bars||EMPTY_BARS,bars=replayView?.dailyBars||history?.bars||EMPTY_BARS,current=bars.at(-1);

  const displayBars=useMemo(()=>aggregate(chartBars,interval),[chartBars,interval]),displayCurrent=displayBars.at(-1),chartTimeZone=CHART_TIME_ZONE,exchangeTimeZone=chartHistory?.timeZone||MARKETS[market].timeZone;
  const confirmedBars=useMemo(()=>replayActive?displayBars:completedAnalysisBars(displayBars,interval,chartHistory?.quality?.sessionOpen,{timeZone:exchangeTimeZone,now,assetType:assetKind(symbol)}),[displayBars,interval,chartHistory?.quality?.sessionOpen,exchangeTimeZone,now,symbol,replayActive]);
  const analysis=useMemo(()=>uploadedMinervini(confirmedBars),[confirmedBars]);
  const currency=chartHistory?.currency||expectedCurrencies(symbol)[0]||MARKETS[market].currency,precision=chartHistory?.quote?.precision??(assetKind(symbol)==='fx'?5:2),unit=knownAsset(symbol)?.unit;
  const headlineHistory=latestQuoteHistory([history,chartHistory]),quotePrice=replayView?.price??headlineHistory?.quote?.price;
  const focusFreshness=quoteFreshness(headlineHistory||chartHistory,now),focusQuality=chartHistory?.quality||{},focusComparison=quoteComparison(headlineHistory||chartHistory,rankingQuotes[symbol]||row),focusVolume=volumeComparison(history||chartHistory,rankingQuotes[symbol]||row),focusWarning=!!chartHistory&&(!!chartError||!!error||focusFreshness.invalidTime||focusFreshness.providerDelayed||focusFreshness.viewStale||focusQuality.verificationPending||focusQuality.missingLatestSession||history?.quality?.missingDailyDates?.length>0||focusQuality.priceMismatch||focusQuality.dataGap||focusQuality.missingSourceBars>0||focusQuality.incompleteGroups>0||focusQuality.providerSessionDiffers||['currency-mismatch','symbol-mismatch','different-price'].includes(focusComparison.status)||focusVolume?.different);

  const dailyVerification=useMemo(()=>{
    if(replayActive)return null;
    const key=market+':'+symbol,check=dailyCheck.key===key?dailyCheck:{state:'pending'},q=history?.quality||{},freshness=quoteFreshness(history,now);
    const dates=Array.isArray(q.missingDailyDates)?q.missingDailyDates:[],past=dates.filter(d=>d!==q.expectedSessionDate&&d!==q.latestBarDate);
    const coverage=q.independentCoverage,historyIssues=[q.coverageLimited?'요청 기간보다 짧은 자료':null,q.independentCoverageUnchecked?(coverage?.state==='different'?'거래일 대조 차이 · 누락 '+coverage.missing.length+'일 · 추가 '+coverage.extra.length+'일':'독립 거래일 대조 응답 없음'):null,past.length?'과거 누락 날짜: '+past.join(', '):null,!Array.isArray(q.missingDailyDates)&&q.invalidBarCount>0?'유효하지 않은 일봉 있음':null,(/최대 500봉/.test(history?.source||'')||q.preview)?'초기 표시 자료 · 전체 기간 미확인':null].filter(Boolean);
    const historical=historyIssues.length?{state:'warning',label:past.length?'과거 일봉 '+past.length+'개 누락':'과거 자료 확인 필요',detail:historyIssues.join(' · ')+' · 일부 지표에 영향 가능',retry:false}:check.state==='complete'?{state:'complete',label:'과거 일봉 조회 완료',detail:coverage?.state==='matched'?'거래일 목록 일치 · OHLCV 독립 대조 미실시':'제공처가 보고한 누락 없음 · 전체 OHLCV 독립 검증을 뜻하지 않음'}:null;
    const result=(state,label,detail)=>({state,label,detail,historical});
    const last=history?.bars?.at(-1),quote=history?.quote;
    if(!last||!q.latestBarDate)return result(check.state==='pending'?'pending':'failed',check.state==='pending'?'최신 일봉 확인 중':'최신 일봉 미확인',check.detail||'유효한 최신 일봉 조회 대기');
    if(q.missingLatestSession||dates.includes(q.expectedSessionDate))return result('failed','최신 일봉 누락','제공처 최신 거래일의 실제 봉이 없습니다.');
    if(q.priceMismatch)return result('failed','최신 일봉 불일치','최근 봉 종가와 제공처 시세가 다릅니다.');
    if(check.state==='failed')return result('warning','최신 시세 재조회 실패',check.detail||'마지막 자료 유지 중');
    if(check.state==='pending'||q.verificationPending)return result('pending','최신 일봉 확인 중','추가 조회 중 · 자동 반영');
    if(freshness.invalidTime||freshness.providerDelayed||freshness.viewStale||!quote?.sessionDate||last.time!==quote.sessionDate||!Number.isFinite(quote.price)||!Number.isFinite(last.close)||Math.abs(last.close-quote.price)>10**-(quote.precision??2)+1e-8)return result('warning','최신 시세 확인 필요','시세 시각 또는 최근 봉과의 일치 여부 확인 필요');
    if(q.confirmationPending)return result('warning','마감 확인 대기','제공처의 마감 확정 자료 대기 중');
    if(q.sessionOpen||q.marketOpen===true)return result('complete','장중 일봉 정상','제공처 거래일·종가 일치 · 장중 값 변동 가능');
    return result('complete','최신 일봉 정상','제공처 거래일·종가 일치 · 독립 OHLCV 검증을 뜻하지 않음');
  },[replayActive,market,symbol,dailyCheck,history,now]);
  const atrSummary=useMemo(()=>dailyAtrSummary(bars,{currency,forming:history?.quality?.sessionOpen===true,replay:replayActive,stale:!replayActive&&!!error}),[bars,currency,history?.quality?.sessionOpen,replayActive,error]);
  const change=replayView?replayView.changePercent:headlineHistory?.quote?.changePercent??null,atrValue=Number.isFinite(atrSummary.percent)?atrSummary:null,vcpValue=useMemo(()=>vcp(bars),[bars]);
  const watched=account.watchlist.some(r=>r.market===market&&r.symbol===symbol),watchlist=account.watchlist.filter(r=>r.market===market);
  const volumeRatio=current&&current.volume!==null&&bars.length>=21&&bars.slice(-21,-1).every(b=>b.volume!==null)?current.volume/mean(bars.slice(-21,-1).map(b=>b.volume)):null;
  // Keep keyboard navigation scoped to the list whose stock button was selected.
  useEffect(()=>{
    const lists='.ranking-list,.asset-browser,.watch-list,.shared-watchlist';
    const buttons='.ranking-security,.asset-identity,.managed-watch-identity > button,.shared-watchlist-row > button';
    function focusStock(event){
      const button=event.target.closest?.(buttons);
      if(button&&button.closest(lists)&&!button.disabled)button.focus({preventScroll:true});
    }
    function navigate(event){
      if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
      if(event.target.closest?.('input,textarea,select,[contenteditable="true"],dialog'))return;
      const button=event.target.closest?.(buttons),list=button?.closest(lists);
      if(!list)return;
      const rows=Array.from(list.querySelectorAll(buttons)).filter(row=>!row.disabled&&row.getClientRects().length);
      const index=rows.indexOf(button);if(index<0)return;
      event.preventDefault();
      const next=rows[index+(event.key==='ArrowDown'?1:-1)];if(!next)return;
      next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'});next.click();
    }
    document.addEventListener('click',focusStock,true);document.addEventListener('keydown',navigate);
    return()=>{document.removeEventListener('click',focusStock,true);document.removeEventListener('keydown',navigate);};
  },[]);
  const restoredWorkspace=useRef(null);
  useEffect(()=>{const owner=account.session?.user.id||'guest';if(!account.authReady||!workspaceCloud.ready||restoredWorkspace.current===owner)return;restoredWorkspace.current=owner;const savedView=workspace.main,linked=requestedStock?.market===market&&market==='kr'&&/^\d[A-Z0-9]{5}(\.(KS|KQ))?$/.test(symbol)&&symbol.slice(0,6)===requestedStock.symbol.slice(0,6)?{...requestedStock,symbol}:requestedStock,view=linkedWorkspaceView(savedView,requestedMarket,linked);if(view.market!==market||view.symbols[view.market].symbol!==symbol){setHistory(null);setBenchmark(null);setBusy(true);setHover(null);}setMarket(view.market);setSymbols(view.symbols);setInterval(view.interval);setRange(view.range);setBenchmarkSymbol(view.benchmarkSymbol);},[account.authReady,account.session?.user.id,workspaceCloud.ready]);
  function saveMain(patch){setWorkspace(w=>({...w,main:{market,symbols,interval,range,benchmarkSymbol,...patch}}));}
  function changeRange(value){setRange(value);saveMain({range:value});}
  function clearLinkedStock(){setRequestedStock(null);try{const url=new URL(window.location.href);for(const key of ['symbol','ticker','name','exchange'])url.searchParams.delete(key);window.history.replaceState(window.history.state,'',url);}catch{}}
  function switchMarket(value){if(value===market)return;clearLinkedStock();setRequestedMarket(value);try{const url=new URL(window.location.href);url.searchParams.set('market',value);window.history.replaceState(window.history.state,'',url);}catch{}saveMain({market:value,benchmarkSymbol:benchmarkFor(value)});setHistory(null);setBusy(true);setHover(null);setMarket(value);setBenchmarkSymbol(benchmarkFor(value));setGroup('전체');setAttempt(0);}
  function selectStock(stock){clearLinkedStock();const target=stock.market||market;saveMain({market:target,symbols:{...symbols,[target]:stock},benchmarkSymbol:target===market?benchmarkSymbol:benchmarkFor(target)});if(target!==market||stock.symbol!==symbol){setHistory(null);setBenchmark(null);setBusy(true);}if(target!==market){setRequestedMarket(target);try{const url=new URL(window.location.href);url.searchParams.set('market',target);window.history.replaceState(window.history.state,'',url);}catch{}setMarket(target);setBenchmarkSymbol(benchmarkFor(target));}setSymbols(s=>({...s,[target]:stock}));setPage('chart');setAttempt(0);setHover(null);}

  function changeInterval(value){saveMain({interval:value,range:isIntraday(value)?'5':'180'});setInterval(value);setRange(isIntraday(value)?'5':'180');setHover(null);}
  function startReplay(){
    try{const session=createReplaySession({chart:liveChartHistory,daily:history,benchmark:liveChartBenchmark,interval,now});setReplay({key:replayKey,id:crypto.randomUUID(),session,cursor:Math.max(0,session.frames.length-121),playing:false,speed:1});setHover(null);setAlertTarget(null);setQuickAverage(null);setToolError('');}catch(e){setToolError(e.message);}
  }
  function stopReplay(){setReplay(null);setHover(null);setAttempt(n=>n+1);setRefreshList(n=>n+1);}
  function stepReplay(delta){setReplay(s=>({...replayStep(s,delta),playing:false}));setHover(null);}
  function downloadCSV(){
    try{const mode=replayActive?'replay':'chart',text=exportChartCSV({bars:displayBars,market,symbol,interval,timeZone:chartTimeZone,currency,volumeUnit:volumeUnit(symbol),confirmedTimes:confirmedBars.map(b=>b.time),mode,source:chartHistory?.source});const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=chartCSVFilename(symbol,interval,mode);a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);setToolError('');}catch(e){setToolError('CSV 내보내기 실패: '+e.message);}
  }
  function editIndicator(id){if(id?.startsWith('ma-'))setQuickAverage(id);else openStudies(id==='volume'||id==='volumeProfile'?'volume':id==='averages'?'averages':'all',studies.some(study=>study.id===id)?id:null);}
  function openAlert(target){if(replayActive)return;setAlertTarget(target);}
  function openStudies(tab='all',studyId=null){setSettingsTab(tab);setSettingsStudy(studyId);setSettings(true);}
  function showFocusData(){setFullscreenTools(true);const details=chartPanel.current?.querySelector('.primary-chart .quote-provenance');if(details)details.open=true;}
  function removeStudy(id){if(id==='volume')setShowVolume(false);else if(id==='volumeProfile')setShowProfile(false);else if(id==='rs')setShowRS(false);else if(movingAverages.some(ma=>ma.id===id))setField('movingAverages',previous=>previous.map(ma=>ma.id===id?{...ma,visible:false}:ma));else setField('studies',previous=>previous.filter(study=>study.id!==id));}

  return <div className="app-shell">
    <header className="top-header"><a className="brand" href="/" aria-label="Jin's Trading 진스트레이딩 홈"><img src="/logo.svg" alt="" width="34" height="34"/><div>Jin's <strong>Trading</strong><span>진스트레이딩</span></div></a><div className="header-divider"/><nav className="header-nav" aria-label="주 메뉴"><button className={page==='chart'?'selected':''} onClick={()=>setPage('chart')}>차트 워크스페이스</button><button className={page==='screener'?'selected':''} onClick={()=>setPage('screener')}>종목 스크리너</button></nav><div className="header-end"><span className="sync-status" title={account.error||account.sync}><span className={account.error?'status-dot error':'status-dot'}/>{account.sync}</span>{!account.authReady?<button className="login-button" disabled aria-live="polite"><LoaderCircle size={14} className="spin"/><span>{account.authError?'로그인 다시 연결 중':'로그인 확인 중'}</span></button>:account.session?<button className="login-button" title={account.session.user.email} onClick={()=>safe(supabase.auth.signOut({scope:'local'}))}><LogOut size={14}/><span>로그아웃</span></button>:<button className="login-button" onClick={()=>setAuth(true)}><LogIn size={14}/><span>로그인</span></button>}<button className="icon-button" aria-label="차트 설정" onClick={()=>openStudies('averages')}><Settings2 size={18}/></button></div></header>
    {!replayActive&&<div className="market-ticker"><div className="market-caption"><Globe2 size={13}/><span>MARKET OVERVIEW</span></div>{indices.length?indices.map(item=><button className="index-quote" key={item.label} onClick={()=>selectStock({market:item.assetMarket,symbol:item.symbol,name:item.label})} disabled={item.error||!item.symbol} title={`Yahoo Finance · 가격 제공 ${formatQuoteTime(item.asOf)}${item.warning?' · 최신 일봉 누락':''}`}><b>{item.label}</b><span>{formatPrice(item.price,item.currency,item.precision??2)}</span><span className={tone(item.change)}>{pct(item.change)}</span></button>):<span className="muted ticker-loading">시장 지수 조회 중…</span>}<span className="ticker-note">실제 시세 · 제공처 세션 · 지연 가능</span></div>}
    <div className="workspace-shell"><aside className="tool-rail" aria-label="워크스페이스 탐색"><button className={page==='chart'?'active':''} aria-label="차트" title="차트" onClick={()=>setPage('chart')}><LineChart size={21}/></button><button className={page==='screener'?'active':''} aria-label="종목 스크리너" title="종목 스크리너" onClick={()=>setPage('screener')}><LayoutGrid size={20}/></button><button className={activeRightTab==='watch'?'active':''} aria-label="관심종목" title="관심종목" disabled={replayActive} onClick={()=>{setPage('chart');setRightTab('watch');}}><Star size={20}/></button><div className="rail-line"/><button aria-label="지표 설정" title="지표 설정" onClick={()=>openStudies('averages')}><SlidersHorizontal size={20}/></button><button className="rail-bottom" aria-label="지표 계산 안내" title="지표 계산 안내" onClick={()=>setHelp(true)}><Info size={20}/></button></aside>
    <main className="workspace">
      <div className="workspace-heading"><div><div className="eyebrow">YOUR EDGE, IN FOCUS</div><h1>{page==='chart'?'차트 워크스페이스':'종목 스크리너'}<span>{marketLabel(market)}</span></h1></div><div className="workspace-chart-actions">{page==='chart'&&<button className="chart-expand-main" aria-label="차트 크게 보기" title="차트를 화면 가득 보기" aria-busy={fullscreen.pending} onClick={fullscreen.toggle}><Maximize2 size={17}/>차트 크게 보기</button>}<div className="market-segment"><button className={market==='us'?'active':''} onClick={()=>switchMarket('us')}>🇺🇸 미국장</button><button className={market==='kr'?'active':''} onClick={()=>switchMarket('kr')}>🇰🇷 한국장</button><MarketSelect value={market} onChange={switchMarket} label="시장·자산 선택"/></div></div></div>
      {(storageError||workspaceCloud.error)&&<div className="inline-error" role="alert">설정 동기화: {storageError||workspaceCloud.error}<button onClick={()=>{retryPreferences();workspaceCloud.retry();}}>다시 시도</button></div>}
      {account.error&&<div className="inline-error" role="alert"><Cloud size={16}/>{account.error} · 저장 상태를 확인해 주세요.</div>}
      {page==='chart'?<div className="chart-layout"><div className="chart-column">
        <div ref={chartPanel} className={`charts-container ${fullscreen.active?'is-fullscreen':''} ${fullscreenTools?'fullscreen-tools-visible':''}`} aria-label={fullscreen.active?'전체화면 주식 차트':'주식 차트'} data-layout={replayActive?1:chartWorkspace.layout}>{fullscreen.active&&<ChartFocusBar marketCap={marketCap} symbol={symbol} name={name} displayName={['kr','etfkr'].includes(market)||['^KS11','^KQ11'].includes(symbol)?name:undefined} price={formatPrice(quotePrice,currency,precision)} unit={quoteUnit(symbol,currency)} timeframe={timeframeLabel(interval)} asOf={replayActive?formatBarTime(replayView.frame.time,chartTimeZone):formatQuoteTime(headlineHistory?.quote?.asOf)} barTime={formatBarTime(displayCurrent?.time,chartTimeZone)+(intraday?' KST':'')} replay={replayActive} warning={focusWarning} loading={!chartHistory} busy={viewBusy} toolsVisible={fullscreenTools} pending={fullscreen.pending} onTools={()=>setFullscreenTools(value=>!value)} onData={showFocusData} onClose={fullscreen.toggle} onStudies={()=>openStudies('all')} onLatest={()=>chartApi.current?.latest()} onRefresh={()=>{setAttempt(n=>n+1);setRefreshList(n=>n+1);}}/>}<LayoutControls value={replayActive?{...chartWorkspace,layout:1}:chartWorkspace} onChange={changeChartLayout} ready={workspaceCloud.ready&&!replayActive} sync={replayActive?'리플레이 · 단일 차트':workspaceCloud.status}/><div className="chart-multigrid" data-layout={replayActive?1:chartWorkspace.layout}><section className="chart-panel primary-chart"><div className="chart-toolbar"><MarketSelect value={market} onChange={switchMarket}/><SymbolSearch market={market} onSelect={selectStock} suggestions={universe?.rows||IDEAS[market]||[DEFAULTS[market]]}/><div className="toolbar-separator"/><button className="toolbar-button" onClick={()=>openStudies('all')}><Activity size={15}/><span>지표 추가</span><ChevronDown size={12}/></button><button className="toolbar-button" aria-pressed={replayActive} disabled={!liveChartHistory||viewBusy} onClick={replayActive?stopReplay:startReplay}>{replayActive?'리플레이 종료':'리플레이'}</button><button className="toolbar-button" disabled={!displayBars.length} onClick={downloadCSV}>CSV</button><div className="toolbar-spacer"/><button className="toolbar-button alert-open" disabled={replayActive||!chartHistory||chartHistory.symbol!==symbol} onClick={()=>openAlert({market,symbol,name,price:quotePrice})}>알림 {alerts.notifications.filter(n=>!n.read_at).length||''}</button><button className="icon-button" aria-label="차트 새로고침" title="차트 새로고침" disabled={viewBusy||replayActive} onClick={()=>{setAttempt(x=>x+1);setRefreshList(x=>x+1);}}><RefreshCw size={16} className={viewBusy?'spin':''}/></button><button className="icon-button desktop-only" aria-label="차트 이미지 다운로드" title="차트 이미지 다운로드" disabled={!history} onClick={()=>chartApi.current?.screenshot()}><Download size={16}/></button><button className="icon-button" aria-label="차트 전체 구간 보기" title="차트 전체 구간 보기" onClick={()=>chartApi.current?.reset()}><Expand size={16}/></button><button className="icon-button chart-fullscreen-button" aria-label={fullscreen.active?'전체화면 닫기':'차트 전체화면'} title={fullscreen.active?'전체화면 닫기 · Esc':'차트 전체화면 · Alt+Enter'} aria-pressed={fullscreen.active} aria-busy={fullscreen.pending} onClick={fullscreen.toggle}>{fullscreen.active?<Minimize2 size={17}/>:<Maximize2 size={17}/>}<span>{fullscreen.active?'닫기':'크게 보기'}</span></button></div>
        <TimeframeButtons value={interval} onChange={changeInterval} logScale={logScale} onLogScaleChange={value=>setField('logScale',value)}/>
        {isIndexAggregateVolume(symbol)&&<div className="index-volume-note">Yahoo Finance 제공처 집계 거래량 · 지수 구성종목별 거래량·집계 단위는 미확인입니다. 0 또는 미제공 값은 거래량 미확인(—)으로 표시하며 지수 매물대에는 사용하지 않습니다.</div>}
        {toolError&&<p className="inline-error" role="alert">{toolError}</p>}{replayActive&&<ReplayControls value={replay} onChange={update=>{setReplay(update);setHover(null);}} onExit={stopReplay} onStep={stepReplay}/>}
        {!replayActive&&history?.quality?.missingDailyDates?.length>0&&<div className="daily-gap-notice" role="status">제공처 일봉 미제공 {history.quality.missingDailyDates.length}일: {history.quality.missingDailyDates.slice(-5).join(', ')}{history.quality.missingDailyDates.length>5?' 외':''}. 해당 날짜는 가상 봉으로 채우지 않았습니다.</div>}
        <div className="quote-section"><div className="security-heading"><div className="ticker-avatar">{symbol.replace(/\..*/,'').slice(0,2)}</div><div><h2>{['kr','etfkr','indices','fx','commodities'].includes(market)?name:symbol}<span>{marketLabel(market)}</span></h2><p>{market==='kr'?symbol.replace(/\.(KS|KQ)$/,'')+' · '+(symbol.endsWith('.KQ')?'코스닥':'코스피'):name+' · '+currencyLabel(currency)}</p></div><button className={`watch-button ${watched?'saved':''}`} disabled={!account.ready} aria-pressed={watched} onClick={()=>safe(account.toggleWatch({market,symbol,name}))}><Star size={15} fill={watched?'currentColor':'none'}/><span>{watched?'관심종목':'관심 추가'}</span></button></div><div className="quote-price"><strong>{formatPrice(quotePrice,currency,precision)}<small className="quote-unit">{quoteUnit(symbol,currency)}</small></strong><span className={tone(change)}>{change!==null&&(change>=0?<ArrowUpRight size={17}/>:<ArrowDownRight size={17}/>)}{replayActive?'전봉 대비 ':''}{pct(change)}</span><MarketCapBadge model={marketCap}/>{!replayActive&&['stock','etf'].includes(assetKind(symbol))?<StopCalculator key={market+':'+symbol} currency={currency} asOfLabel={'정규장 최신 시세 · '+formatQuoteTime(headlineHistory?.quote?.asOf)}/>:<small>{replayActive?'리플레이 · 과거 봉 종가':assetKind(symbol)==='stock'||assetKind(symbol)==='etf'?'정규장 최신 시세':'제공처 최신 시세'} · {replayActive?formatBarTime(replayView.frame.time,chartTimeZone):formatQuoteTime(headlineHistory?.quote?.asOf)}</small>}</div><div className="ohlc-readout"><span>{hover?.time?formatBarTime(hover.time,chartTimeZone):'최근 '+timeframeLabel(interval)+'봉 · '+formatBarTime(displayCurrent?.time,chartTimeZone)}</span>{[['시',(hover||displayCurrent)?.open],['고',(hover||displayCurrent)?.high],['저',(hover||displayCurrent)?.low],['종',(hover||displayCurrent)?.close]].map(([label,value])=><span key={label}>{label} <b>{formatPrice(value,currency,precision)}</b></span>)}<span>거래량 <b>{formatVolume((hover||displayCurrent)?.volume,volume.format,volumeUnit(symbol))}</b></span></div></div>
        {!replayActive&&chartHistory&&<Suspense fallback={<p className="quote-loading">시세 기준 확인 중…</p>}><QuoteInfo history={chartHistory} quoteHistory={headlineHistory} dailyHistory={history} listQuote={rankingQuotes[symbol]||row} stale={!!chartError||!!error} autoRefresh={autoRefresh}/></Suspense>}
        {showVolume&&<VolumeReadout symbol={symbol} unit={volumeUnit(symbol)} timeZone={chartTimeZone} bars={displayBars} hover={hover} settings={volume} onSettings={()=>openStudies('volume')}/>}
        {intraday&&chartHistory?.coverage&&<p className="intraday-coverage">{timeframeLabel(interval)}봉 · {interval==='4h'?(chartHistory.quality?.providerSessions?'연속 실제 1시간봉 최대 4개 집계 · ':'정규장 시작 기준 1시간봉 집계 · '):''}제공 범위 {formatBarTime(chartBars[0]?.time,chartTimeZone)} ~ {formatBarTime(chartBars.at(-1)?.time,chartTimeZone)} · {chartTimeZone}{chartHistory.quality?.incompleteGroups?` · 누락이 있는 집계 ${chartHistory.quality.incompleteGroups}개 제외`:''}{chartHistory.quality?.invalidBarCount?` · 유효하지 않은 원본 ${chartHistory.quality.invalidBarCount}봉 제외`:''}{chartHistory.quality?.providerSessionDiffers?' · 제공처의 한국 세션 표기가 실제 마감과 다를 수 있음':''}</p>}
        <div className="chart-legend">{movingAverages.map(ma=><button key={ma.id} className={ma.visible?'enabled':'disabled'} aria-pressed={ma.visible} onClick={()=>setField('movingAverages',previous=>previous.map(row=>row.id===ma.id?{...row,visible:!row.visible}:row))}><i style={{background:ma.color,height:ma.width}}/>{ma.type.toUpperCase()} {ma.period}</button>)}<button className="ma-quick-settings" onClick={()=>openStudies('averages')}><Settings2 size={12}/>선 설정</button><span className="legend-spacer"/><span><i className="live-dot"/>{(timeframeLabel(interval)+'봉')} 데이터</span></div>
        {viewBusy&&!chartHistory?<div className="chart-empty"><LoaderCircle size={28} className="spin"/><b>{symbol} 차트를 불러오고 있습니다</b><span>가격과 거래량을 확인하는 중입니다.</span></div>:chartError&&!chartHistory?<div className="chart-empty error-state" role="alert"><Info size={28}/><b>차트를 불러오지 못했습니다</b><p>{chartError}</p><button onClick={()=>setAttempt(x=>x+1)}><RefreshCw size={14}/> 다시 시도</button></div>:<Suspense fallback={<div className="chart-empty"><LoaderCircle className="spin"/>차트를 준비하고 있습니다…</div>}><Chart focusMode={fullscreen.active} dailyVerification={dailyVerification} onRetryVerification={()=>setAttempt(n=>n+1)} atrSummary={atrSummary} logScale={logScale} pricePrecision={precision} volumeUnit={volumeUnit(symbol)} key={replayActive?'replay-'+replay.id:intraday?'intraday':'daily'} replay={replayActive} symbol={symbol} showTickerWatermark={showTickerWatermark} rsMode={rsMode} rsAsOf={analysis.asOf} timeZone={exchangeTimeZone} drawingKey={`${account.session?.user.id||'guest'}:${market}:${symbol}`} bars={chartBars} benchmark={benchmarkBars} interval={interval} range={range} showRS={showRS} showVolume={showVolume} showProfile={showProfile} movingAverages={movingAverages} volumeSettings={volume} profileSettings={profile} studies={studies} onRemoveStudy={removeStudy} onEditStudies={editIndicator} onAlert={replayActive?null:price=>openAlert({market,symbol,name,price})} syncHub={replayActive?null:hub} syncId="main" syncOptions={workspace} onHover={setHover} onReady={api=>{chartApi.current=api;}}/></Suspense>}
        <div className="range-bar"><div>{(intraday?[['1','1일'],['5','5일'],['30','1개월'],['ALL','제공 전체']]:[['30','1개월'],['90','3개월'],['180','6개월'],['365','1년'],['ALL','전체']]).map(([value,label])=><button key={value} className={range===value?'active':''} onClick={()=>changeRange(value)}>{label}</button>)}</div><a href="https://www.tradingview.com/lightweight-charts/" target="_blank" rel="noreferrer">차트 제공: TradingView</a></div>
        {dailyVerification?.state==='failed'&&chartHistory&&<p className="inline-error" role="status">일봉 검증 실패 · 이전 자료 표시 중 · {dailyVerification.detail}</p>}
        <div className="indicator-toggles"><button className={showVolume?'active':''} aria-pressed={showVolume} onClick={()=>setShowVolume(x=>!x)}><BarChart3 size={14}/> 거래량 {showVolume&&<Check size={12}/>}</button><button className={showRS?'active':''} aria-pressed={showRS} onClick={()=>setShowRS(x=>!x)}><TrendingUp size={14}/> RS {showRS&&<Check size={12}/>}</button><button className={showProfile&&!isIndexAggregateVolume(symbol)?'active':''} aria-pressed={showProfile&&!isIndexAggregateVolume(symbol)} disabled={isIndexAggregateVolume(symbol)} title={isIndexAggregateVolume(symbol)?'가격별 지수 체결량이 없어 지수 매물대에는 사용하지 않습니다.':undefined} onClick={()=>setShowProfile(x=>!x)}><SlidersHorizontal size={14}/> 거래량 프로파일 {showProfile&&<Check size={12}/>}</button><button className={autoRefresh?'active':''} aria-pressed={autoRefresh} disabled={replayActive} onClick={()=>setField('autoRefresh',previous=>!previous)}><RefreshCw size={13}/>{replayActive?'리플레이 중 갱신 일시정지':'1분 자동 갱신'} {!replayActive&&autoRefresh&&<Check size={12}/>}</button><label className="watermark-toggle"><input type="checkbox" checked={showTickerWatermark} onChange={e=>setField('showTickerWatermark',e.target.checked)}/>워터마크 티커</label><select aria-label="RS 계산 방식" value={rsMode} onChange={e=>setField('rsMode',e.target.value)}><option value="uploaded">업로드 코드 RS</option><option value="benchmark">지수 대비 RS · 시작 100</option></select><select disabled={rsMode!=='benchmark'} aria-label="RS 비교 지수" value={benchmarkSymbol} onChange={e=>{setBenchmarkSymbol(e.target.value);saveMain({benchmarkSymbol:e.target.value});}}>{(market==='us'?[['SPY','S&P 500 · SPY'],['QQQ','NASDAQ 100 · QQQ']]:market==='kr'?[['^KS11','KOSPI'],['^KQ11','KOSDAQ']]:[[benchmarkFor(market),knownAsset(benchmarkFor(market))?.name||benchmarkFor(market)]]).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div><p className="chart-sync-note">{!hasVolume(symbol)&&'이 자산은 신뢰할 수 있는 거래량이 없어 거래량·매물대를 계산하지 않습니다. '}{assetKind(symbol)==='future'&&'최근월물 선물 가격이며 현물과 다르고 계약 교체 시 가격 차이가 생길 수 있습니다. '}추가한 지표는 선택한 봉 주기·커서 날짜와 연동됩니다. 업로드 RS·미너비니는 선택 주기의 마지막 확정 봉 기준입니다. 주·월봉은 일봉 장마감만으로 확정하지 않습니다. ATR·VCP는 일봉 기준입니다. 미너비니·VCP는 주식용 수식을 그대로 적용한 참고값입니다. 시세는 제공처에 따라 지연될 수 있습니다.</p>{chartError&&chartHistory&&<div className="inline-error" role="alert">새 데이터 조회 실패: {chartError} · 마지막으로 받은 차트를 유지합니다.</div>}{chartBenchError&&showRS&&rsMode==='benchmark'&&<div className="inline-error">RS 비교 데이터 조회 실패: {chartBenchError}</div>}{showProfile&&<p className="profile-hint">매물대는 선택한 봉의 고저 범위에 거래량을 배분한 추정치입니다. POC는 최대 거래량 구간, VAH·VAL은 설정한 가치 영역의 상단·하단입니다. 지표 추가의 거래량·매물대 탭에서 구간·색상·표시를 바꿀 수 있습니다.</p>}
        </section>{!replayActive&&<MultiChart focusMode={fullscreen.active} workspace={chartWorkspace} setWorkspace={setWorkspace} market={market} stock={{market,symbol,name}} preferences={preferences} account={account} onEdit={editIndicator} onRemove={removeStudy} benchmarkSymbol={benchmarkSymbol} onAlert={openAlert} refreshTick={attempt} hub={hub}/>}</div></div>
        <div className="metric-grid"><Metric label={replayActive?'ATR · 과거 확정 일봉':'ATR (14일)'} value={atrValue?`${atrValue.percent.toFixed(2)}%`:'—'} detail={atrValue?`변동폭 ${formatPrice(atrValue.value,currency,precision)}`:'15개 이상 일봉 필요'} icon={<Activity size={15}/>} color="blue"/><Metric label="업로드 RS · 확정봉" value={Number.isFinite(analysis.rs)?analysis.rs.toFixed(2):'—'} detail={`${timeframeLabel(interval)}봉 · ${formatBarTime(analysis.asOf,chartTimeZone)}`} icon={<TrendingUp size={15}/>} color="violet"/><Metric label="거래량 / 20일 평균" value={Number.isFinite(volumeRatio)?`${volumeRatio.toFixed(2)}×`:'—'} detail={replayActive?`확정 일봉 ${current?.time||'미제공'} · 직전 20일 대비`:'당일 일봉 · 직전 20일 대비'} icon={<BarChart3 size={15}/>} color="teal"/><Metric label="VCP 관찰" value={vcpValue?vcpValue.candidate?'수축 후보':'관찰 중':'—'} detail={vcpValue?vcpValue.contracting?'가격 변동폭 감소':'최근 60거래일 수축 비교':'60개 이상 일봉 필요'} icon={<Activity size={15}/>} color="orange"/></div>
        {!replayActive&&<Note key={`${account.session?.user.id||'guest'}:${market}:${symbol}`} market={market} symbol={symbol} account={account}/>}
      </div><aside className="analysis-column"><div className="sidebar-tabs"><button className={activeRightTab==='market'?'active':''} disabled={replayActive} onClick={()=>setRightTab('market')}>종목 목록</button><button className={activeRightTab==='analysis'?'active':''} onClick={()=>setRightTab('analysis')}>조건 분석</button><button className={activeRightTab==='watch'?'active':''} disabled={replayActive} onClick={()=>setRightTab('watch')}>관심종목 <span>{watchlist.length}</span></button></div>
      {activeRightTab==='market'?!MARKETS[market].scanner?<AssetBrowser key={market} market={market} onSelect={selectStock} symbol={symbol} watchlist={watchlist} onWatch={stock=>safe(account.toggleWatch(stock))} ready={account.ready} onQuotes={receiveQuotes} refreshTick={refreshList}/>:<MarketBrowser board={workspace.board} onBoard={board=>setWorkspace(w=>({...w,board}))} boardReady={workspaceCloud.ready} market={market} refreshTick={refreshList} onSelect={selectStock} symbol={symbol} watchlist={watchlist} onWatch={stock=>safe(account.toggleWatch(stock))} ready={account.ready} onQuotes={receiveQuotes}/>:activeRightTab==='analysis'?<><section className="minervini-panel"><div className="section-heading"><h3>미너비니 트렌드 템플릿</h3><button className="icon-button" aria-label="미너비니 계산 기준" onClick={()=>setHelp(true)}><Info size={14}/></button></div><div className="score-display"><div><strong>{analysis.score}<span>/ 8</span></strong><p>조건 충족</p></div><span className={analysis.score===8?'score-pill passed':'score-pill'}>{analysis.score===8?'ALL CONDITIONS MET':'TREND CHECK'}</span></div><div className="score-track">{analysis.checks.map((c,i)=><i key={i} className={c.pass===true?'pass':c.pass===null?'unknown':''}/>)}</div><div className="condition-list">{analysis.checks.map((c,i)=><div key={c.label}><span className={`condition-number ${c.pass===true?'pass':c.pass===null?'unknown':''}`}>{c.pass===true?<Check size={12}/>:i+1}</span><span>{c.label}</span><b className={c.pass===true?'positive':'muted'}>{c.pass===true?'충족':c.pass===null?'미확인':'미충족'}</b></div>)}</div><p className="analysis-disclaimer">업로드 코드 기준 · {timeframeLabel(interval)}봉 · 확정 {formatBarTime(analysis.asOf,chartTimeZone)}. RS는 13·26·39·52봉 전 종가의 가중 비율이며 백분위가 아닙니다. 거래량 TOP100 백분위는 스크리너에 별도 표시합니다.</p></section><section className="vcp-panel"><div className="section-heading"><h3>VCP 변동성 수축</h3><span className="small-badge">60D</span></div><p className="muted">최근 20거래일씩 세 구간 비교</p><div className="vcp-bars">{(vcpValue?.ranges||[0,0,0]).map((value,i)=><div key={i}><span>{vcpValue?`${value.toFixed(1)}%`:'—'}</span><div><i style={{height:`${Math.max(5,value/Math.max(1,...(vcpValue?.ranges||[]))*58)}px`}}/></div><small>{['1차 구간','2차 구간','최근 구간'][i]}</small></div>)}</div><div className="vcp-result"><span>가격 변동폭 감소</span><b className={vcpValue?.contracting?'positive':'muted'}>{vcpValue?vcpValue.contracting?'확인':'미확인':'자료 부족'}</b></div><div className="vcp-result"><span>평균 거래량 감소</span><b className={vcpValue?.drying?'positive':'muted'}>{vcpValue?vcpValue.drying?'확인':'미확인':'자료 부족'}</b></div><p className="analysis-disclaimer">고정 구간을 비교한 탐색 보조 지표이며, VCP 패턴 확정을 의미하지 않습니다.</p></section></>:<Watchlists market={market} symbol={symbol} stock={{market,symbol,name}} account={account} workspace={workspace} setWorkspace={setWorkspace} ready={workspaceCloud.ready} onSelect={selectStock} quotes={{...Object.fromEntries((universe?.rows||[]).map(r=>[r.symbol,r])),...rankingQuotes}} onLogin={()=>setAuth(true)}/>}

      <div className="sidebar-foot"><img src="/logo.svg" alt="" width="23" height="23"/><div><b>Jin's Trading</b><span>매매의 기준을 더 선명하게.</span></div></div></aside></div>:!MARKETS[market].scanner?<AssetBrowser key={market} market={market} onSelect={selectStock} symbol={symbol} watchlist={watchlist} onWatch={stock=>safe(account.toggleWatch(stock))} ready={account.ready} refreshTick={refreshList}/>:<AdvancedScreener board={workspace.board} onBoard={board=>setWorkspace(w=>({...w,board}))} market={market} universe={universe} listError={listError} watchlist={watchlist} account={account} onSelect={selectStock} onRefresh={()=>setRefreshList(n=>n+1)} workspace={workspace} setWorkspace={setWorkspace} ready={workspaceCloud.ready}/>}

      <footer><span>© {new Date().getFullYear()} Jin's Trading · 진스트레이딩</span><span>{history?.source||'Yahoo Finance · TradingView'} · 시세가 지연될 수 있습니다.</span><a className="source-notice" href="https://github.com/woojin8888/jins-trading/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer">오픈소스 고지</a><button onClick={()=>setHelp(true)}>지표 계산 안내 <Info size={12}/></button></footer>
    </main></div>
    {quickRow&&<Modal container={dialogContainer} title={`${quickRow.type.toUpperCase()} ${quickRow.period} · 선 설정`} onClose={()=>setQuickAverage(null)}><fieldset disabled={!preferencesReady}><MovingAverageQuickEditor row={quickRow} onChange={patch=>setField('movingAverages',rows=>rows.map(ma=>ma.id===quickRow.id?{...ma,...patch}:ma))}/></fieldset><p className="muted">{preferencesSync}</p><button onClick={()=>setQuickAverage(null)}>완료</button></Modal>}
    {alertTarget&&<Modal container={dialogContainer} title="가격 · 지표 알림" wide onClose={()=>setAlertTarget(null)}><Alerts alerts={alerts} target={alertTarget} account={account} onLogin={()=>{setAlertTarget(null);setAuth(true);}} onSelect={row=>{if(row.market!==market||row.symbol!==symbol){setHistory(null);setBenchmark(null);setBusy(true);setHover(null);}if(row.market!==market){setMarket(row.market);setBenchmarkSymbol(benchmarkFor(row.market));}setSymbols(s=>({...s,[row.market]:{symbol:row.symbol,name:row.symbol}}));setPage('chart');setAlertTarget(null);}}/></Modal>}
    {auth&&<Auth container={dialogContainer} onClose={()=>setAuth(false)}/>}
    {settings&&<Modal container={dialogContainer} title="이동평균선 · 보조지표 설정" wide onClose={()=>setSettings(false)}><Suspense fallback={<p className="muted">지표 목록을 준비하고 있습니다…</p>}><fieldset disabled={!preferencesReady}><IndicatorManager preferences={preferences} setField={setField} storageError={storageError} initialCategory={settingsTab} initialStudy={settingsStudy} onDone={()=>setSettings(false)}/></fieldset></Suspense></Modal>}
    {help&&<Modal container={dialogContainer} title="지표 계산 안내" onClose={()=>setHelp(false)}><div className="method-content"><h3>이동평균선과 거래량</h3><p>선 설정에서 SMA·EMA·WMA·RMA·VWMA·HMA, 기간·기준 가격·색상·1~4px 두께를 선택합니다. 기본 20봉선은 검정색 3px입니다. 거래량은 Yahoo 제공처의 정규장 봉 집계이며 다른 출처와 수치가 다를 수 있습니다. 한글 축약·정확한 주수·K/M 표시를 선택할 수 있고, 우측 축·수평선·거래량 평균선·커서 수치가 같은 봉에 연동됩니다.</p><h3>사용자 보조지표</h3><p>지표 추가에서 이동평균·볼린저·돈치안·켈트너 채널과 RSI·MACD·ATR·스토캐스틱·OBV·DMI·CCI·MFI·Williams %R·ROC·CMF 등을 선택합니다. 거래량·매물대도 같은 목록에서 넣고 뺄 수 있습니다. 기간과 색상은 수정할 수 있고 동일 지표를 여러 개 추가할 수 있습니다. 사용자 지표는 선택한 일·주·월봉 OHLCV로 다시 계산되며 확대·이동·커서 시간축을 공유합니다. 커서를 차트 밖으로 옮기면 최근 봉 수치로 돌아갑니다.</p><p>누적 VWAP은 조회한 봉 전체를 누적한 값으로 장중 세션 VWAP과 다릅니다. OBV·VWAP은 거래량 자료가 없으면 계산하지 않습니다. 워밍업에 필요한 봉 수가 부족하면 수치는 —로 표시됩니다. 로그인하면 설정을 계정에 저장하고, 로그인 전에는 브라우저에 저장합니다. 1분 자동 갱신을 켜도 제공처의 시세 지연이 없어지지는 않습니다.</p><h3>ATR% · 변동성</h3><p>차트 위 ATR% 버튼을 누르면 일봉 추이와 기준일·계산 내역을 봅니다. 14거래일 Wilder ATR을 최근 종가로 나누고 100을 곱합니다. ATR·VCP 카드는 일봉 기준이며, 업로드 미너비니·RS는 선택한 봉 주기를 사용합니다.</p><h3>미너비니 8조건 · 업로드 RS</h3><p>업로드 코드의 50·150·200봉 이동평균, 22봉 전 200봉선 비교, 기본 260봉 고저 범위, 저가 대비 25% 이상, 고가에서 25% 이내, RS &gt; 70 조건을 사용합니다. RS = (0.4×C/C[13] + 0.2×C/(2C[26]) + 0.2×C/(3C[39]) + 0.2×C/(4C[52]))×100 입니다. 업로드 Pine의 분모를 그대로 유지하며, 0~100 백분위나 지수 비교가 아닙니다. 13·26·39·52는 개월이 아닌 선택한 주기의 봉 수입니다. 표와 RS 카드는 마지막 확정 봉 기준입니다. 주식·ETF·지수 주봉은 해당 주가 지난 주말부터, FX·선물 주봉은 다음 주부터, 월봉은 다음 달부터 확정으로 계산합니다. 휴장일 달력이 없어 조기 확정을 추정하지 않습니다. TOP100 백분위는 기존 스크리너에 별도로 남아 있습니다.</p><h3>RS 선차트</h3><p>종목 종가 ÷ 선택 지수(또는 추종 ETF) 종가를 공통 시간의 첫 봉 기준 100으로 환산합니다. 주가와 거래일을 맞추며 배당 보정은 하지 않습니다.</p><h3>거래량 프로파일 · VCP</h3><p>매물대는 화면에 보이는 구간 또는 최근 N봉의 거래량을 고저 범위에 배분한 추정치입니다. 가치 영역은 POC를 포함해 설정 비율 이상이 되는 인접 구간이며, TradingView의 하위 주기 자료 기반 매물대와 수치가 다를 수 있습니다. VCP는 최근 60거래일을 20일씩 나누어 가격 변동폭과 평균 거래량의 연속 감소를 비교하는 보조 지표입니다.</p><h3>리플레이·차트 CSV</h3><p>상단 리플레이에서 확정된 과거 봉을 날짜·슬라이더·전후 봉·1/2/5배속으로 재생합니다. 지표와 매물대는 공개한 봉까지만 계산합니다. 분봉의 일봉 카드는 그 거래일 이전의 확정 일봉 기준이며 가격 변화율은 전봉 대비입니다. 기존 시세·메모·도형·분할은 숨기고 임시 도형을 사용합니다. 기존 서버 알림은 계속 동작합니다. 종료 시 현재 시세를 다시 조회합니다. CSV는 선택 주기 OHLCV·시간대·확정 여부·출처를 내보내며 재생 중에는 공개한 구간만 포함합니다. 모의 체결이나 전략 백테스트는 아닙니다.</p><h3>저장과 동기화</h3><p>로그인 전 데이터는 이 브라우저에 저장됩니다. 로그인하면 계정의 데이터를 불러옵니다. 브라우저 데이터는 자동으로 계정에 합치지 않습니다. 자료 미제공·조회 실패는 0이나 임의 값으로 대체하지 않습니다.</p></div></Modal>}

  </div>;
}
function Metric({label,value,detail,icon,color}){return <section className={`metric-card ${color}`}><div>{label}<span>{icon}</span></div><strong>{value}</strong><small>{detail}</small></section>;}
if(typeof document!=='undefined'&&document.getElementById('root'))createRoot(document.getElementById('root')).render(<StrictMode>{new URLSearchParams(window.location.search).get('market')==='treasuries'?<Suspense fallback={<p>재무부 일별 금리 준비 중…</p>}><TreasuryRatesPage/></Suspense>:<App/>}</StrictMode>);
