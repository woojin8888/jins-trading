import React,{useEffect,useId,useRef,useState} from 'react';
import {Search,ChevronRight} from 'lucide-react';
import {marketData} from './backend.js';
import {assetSearch,marketLabel} from './instruments.js';
import {canonicalMarketSymbol} from './market-selection.js';
import {directSearchTarget} from './symbol-search.js';
const EMPTY=[];
export default function SymbolSearch({market,onSelect,suggestions=EMPTY,label='종목 검색'}){
  const [query,setQuery]=useState(''),[open,setOpen]=useState(false),[active,setActive]=useState(-1),[state,setState]=useState({key:'',rows:[],busy:false,error:''}),[error,setError]=useState(''),[retryTick,setRetryTick]=useState(0);
  const id=useId(),input=useRef(null),request=useRef(null),owner=useRef(market);owner.current=market;
  const text=query.trim(),key=market+':'+text,rows=state.key===key?state.rows:EMPTY,expanded=open&&!!text;
  // Ranking refreshes may replace the suggestions array every minute. They
  // must not invalidate an in-flight search or an explicit Enter submission.
  const latest=useRef({key,text,suggestions});latest.current={key,text,suggestions};
  const lastResume=useRef(0),hiddenAt=useRef(document.visibilityState==='hidden'?Date.now():null);
  function retrySearch(){request.current?.abort();setError('');setOpen(true);setRetryTick(n=>n+1);}
  useEffect(()=>{
    function resume(force=false){
      if(document.visibilityState!=='visible')return;
      const now=Date.now(),wasHidden=hiddenAt.current!==null&&now-hiddenAt.current>=1000;
      hiddenAt.current=null;
      if((!force&&!wasHidden)||now-lastResume.current<1000)return;
      lastResume.current=now;
      if(latest.current.text){request.current?.abort();setError('');setRetryTick(n=>n+1);}
    }
    function visibility(){if(document.visibilityState==='hidden'){hiddenAt.current=Date.now();return;}resume();}
    const focus=()=>resume(),online=()=>resume(true),pageshow=e=>{if(e.persisted)resume(true);};
    document.addEventListener('visibilitychange',visibility);window.addEventListener('focus',focus);window.addEventListener('online',online);window.addEventListener('pageshow',pageshow);
    return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('focus',focus);window.removeEventListener('online',online);window.removeEventListener('pageshow',pageshow);};
  },[]);
  useEffect(()=>{setQuery('');setOpen(false);setError('');setActive(-1);return()=>request.current?.abort();},[market]);
  useEffect(()=>{
    if(!text){setState({key,rows:[],busy:false,error:''});return;}
    const abort=new AbortController();request.current?.abort();request.current=abort;setActive(-1);setState({key,rows:[],busy:true,error:''});
    const timer=setTimeout(()=>{
      marketData({action:'search',market,scope:'all',q:text},abort.signal,true).then(data=>{if(!abort.signal.aborted&&request.current===abort&&latest.current.key===key)setState({key,rows:Array.isArray(data.rows)?data.rows:[],busy:false,error:'',notice:data.warning||''});}).catch(e=>{if(!abort.signal.aborted&&request.current===abort&&latest.current.key===key)setState({key,rows:[],busy:false,error:e.message});});
    },200);return()=>{clearTimeout(timer);abort.abort();};
  },[market,text,retryTick]);
  function choose(stock){onSelect({...stock,market:stock.market||market});setQuery('');setOpen(false);setActive(-1);setError('');input.current?.focus();}
  async function submit(e){
    e.preventDefault();setError('');if(!text)return;if(active>=0&&rows[active]){request.current?.abort();choose(rows[active]);return;}
    const expected=market,abort=new AbortController();request.current?.abort();request.current=abort;setOpen(true);setState({key,rows:[],busy:true,error:''});
    try{const data=await marketData({action:'search',market,scope:'all',q:text},abort.signal,true),normalizedText=text.normalize('NFKC').replace(/\s/g,'').toUpperCase(),matchingSuggestions=latest.current.suggestions.filter(r=>[r.symbol,r.ticker,r.name].some(v=>String(v||'').normalize('NFKC').replace(/\s/g,'').toUpperCase().includes(normalizedText))),available=[...new Map([...matchingSuggestions,...assetSearch(text),...data.rows].map(r=>[(r.market||market)+':'+r.symbol,{...r,market:r.market||market}])).values()];if(abort.signal.aborted||request.current!==abort||owner.current!==expected||latest.current.key!==key)return;
      setState({key,rows:available.slice(0,25),busy:false,error:'',notice:data.warning||''});const normalized=text.normalize('NFKC').replace(/\s/g,'').toUpperCase(),exact=available.find(r=>[r.symbol,r.ticker,r.name].some(v=>v?.replace(/\s/g,'').toUpperCase()===normalized));if(exact){choose(exact);return;}
      if(data.rows.length===1){choose(data.rows[0]);return;}
      if(!data.rows.length){const target=directSearchTarget(text);if(target){choose(target);return;}}
      setError('검색 결과에서 시장과 종목을 확인해 선택하세요.');
    }catch(e){if(!abort.signal.aborted&&request.current===abort&&owner.current===expected&&latest.current.key===key){const target=directSearchTarget(text);if(target){choose(target);return;}if(!['us','kr','etf','etfkr','indices','fx','commodities'].includes(market)){try{const symbol=canonicalMarketSymbol(text,market);choose({symbol,name:symbol,market});return;}catch{}}setError(e.message);setState({key,rows:[],busy:false,error:e.message});}}
  }

  return <div className="symbol-search-container" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}}><form className="symbol-search" onSubmit={submit}><Search size={16}/><input ref={input} aria-label={label} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={id} aria-activedescendant={expanded&&active>=0?`${id}-${active}`:undefined} autoComplete="off" placeholder="시장 구분 없이 종목명·티커 검색" value={query} maxLength={60} onFocus={()=>{setOpen(true);if(text&&state.key===key&&state.error)retrySearch();}} onChange={e=>{request.current?.abort();setQuery(e.target.value);setActive(-1);setOpen(true);setError('');}} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229){if(e.key==='Enter')e.preventDefault();return;}if(e.key==='Escape'){e.stopPropagation();setOpen(false);setActive(-1);}if((e.key==='ArrowDown'||e.key==='ArrowUp')&&rows.length){e.preventDefault();setOpen(true);setActive(i=>(i+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length);}}}/><button type="submit" aria-label={`${label} 실행`}><ChevronRight size={15}/></button></form>
    {expanded&&<div className="symbol-results"><div id={id} role="listbox" aria-label="종목 검색 결과">{rows.map((row,index)=><button type="button" key={(row.market||market)+':'+row.symbol} id={`${id}-${index}`} role="option" tabIndex={-1} aria-selected={active===index} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(row)}><span><b>{row.name||row.ticker||row.symbol}</b><small>{row.ticker||row.symbol}</small></span><em>{marketLabel(row.market||market)}{row.exchange&&row.exchange!=='미국'?' · '+(row.exchange==='KOSPI'?'코스피':row.exchange==='KOSDAQ'?'코스닥':row.exchange):''}</em></button>)}</div>{state.notice&&<p role="status">{state.notice}</p>}{state.busy?<p role="status">종목 검색 중…</p>:state.error?<p className="error-text" role="alert">{state.error} <button type="button" onMouseDown={e=>e.preventDefault()} onClick={retrySearch}>다시 검색</button></p>:!rows.length?<p>검색 결과가 없습니다.{market==='kr'?' 한글 이름이나 종목 코드를 확인하세요.':' 티커를 입력해 검색할 수 있습니다.'}</p>:null}</div>}{error&&<p className="symbol-search-error" role="alert">{error}</p>}
  </div>;
}
