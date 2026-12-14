import {assetSearch,knownAsset,MARKET_IDS} from '../src/instruments.js';
import {canonicalMarketSymbol,validMarketSymbol} from '../src/market-selection.js';
import {koreanStock} from './rankings.js';
import {searchKoreanStocks} from './korean-directory.js';
import etfs from './korean-etfs.json' with {type:'json'};

const US_NAMES=[['NVDA','엔비디아','NVIDIA'],['AAPL','애플','APPLE'],['MSFT','마이크로소프트','MICROSOFT'],['TSLA','테슬라','TESLA'],['AMZN','아마존','AMAZON'],['GOOGL','알파벳 A · 구글','GOOGLE ALPHABET 구글 알파벳'],['GOOG','알파벳 C · 구글','GOOGLE ALPHABET 구글 알파벳'],['META','메타 플랫폼스','META FACEBOOK 페이스북'],['NFLX','넷플릭스','NETFLIX'],['AVGO','브로드컴','BROADCOM'],['AMD','AMD · 에이엠디','ADVANCED MICRO DEVICES 에이엠디'],['PLTR','팔란티어','PALANTIR'],['IONQ','아이온큐','IONQ'],['CPNG','쿠팡','COUPANG'],['RKLB','로켓랩','ROCKET LAB'],
["RIVN","리비안","RIVIAN 리비안오토모티브"],
["LCID","루시드","LUCID 루시드그룹"],
["F","포드","FORD"],
["GM","제너럴모터스","GENERAL MOTORS 지엠"],
["PANW","팔로알토 네트웍스","PALO ALTO NETWORKS 팔로알토 팔로알토네트워크"],
["CRWD","크라우드스트라이크","CROWDSTRIKE 크라우드 스트라이크"],
["FTNT","포티넷","FORTINET"],
["NET","클라우드플레어","CLOUDFLARE"],
["QLYS","퀄리스","QUALYS 콸리스"],
["TENB","테너블","TENABLE"],
["RBRK","루브릭","RUBRIK"],
["OKTA","옥타","OKTA"],
["ZS","지스케일러","ZSCALER 제트스케일러"],
["GEN","젠 디지털","GEN DIGITAL"],
["MSI","모토로라 솔루션스","MOTOROLA SOLUTIONS"],
["CDW","CDW","씨디더블유"],
["ORCL","오라클","ORACLE"],
["CRM","세일즈포스","SALESFORCE"],
["SNOW","스노우플레이크","SNOWFLAKE 스노우 플레이크"],
["APP","앱러빈","APPLOVIN 앱러빈"],
["INTU","인튜이트","INTUIT"],
["NOW","서비스나우","SERVICENOW 서비스 나우"],
["ADBE","어도비","ADOBE"],
["IBM","IBM","아이비엠"],
["DELL","델 테크놀로지스","DELL 델테크놀로지"],
["HPE","휴렛팩커드 엔터프라이즈","HEWLETT PACKARD ENTERPRISE"],
["INTC","인텔","INTEL"],
["MU","마이크론 테크놀로지","MICRON 마이크론"],
["MRVL","마벨 테크놀로지","MARVELL 마벨"],
["AMAT","어플라이드 머티어리얼즈","APPLIED MATERIALS 어플라이드"],
["LRCX","램리서치","LAM RESEARCH 램 리서치"],
["KLAC","KLA","케이엘에이"],
["ASML","ASML","에이에스엠엘"],
["TSM","TSMC","티에스엠씨 대만반도체"],
["ARM","암 홀딩스","ARM 암홀딩스"],
["CRDO","크레도 테크놀로지","CREDO 크레도"],
["ALAB","아스테라 랩스","ASTERA LABS 아스테라랩스"],
["COHR","코히런트","COHERENT"],
["LITE","루멘텀","LUMENTUM 루멘툼"],
["AAOI","어플라이드 옵토일렉트로닉스","APPLIED OPTOELECTRONICS"],
["LSCC","래티스 세미컨덕터","LATTICE 래티스"],
["MCHP","마이크로칩 테크놀로지","MICROCHIP 마이크로칩"],
["NXPI","NXP 세미컨덕터","엔엑스피"],
["TXN","텍사스 인스트루먼트","TEXAS INSTRUMENTS"],
["QCOM","퀄컴","QUALCOMM"],
["SMCI","슈퍼마이크로컴퓨터","SUPER MICRO 슈퍼마이크로"],
["VRT","버티브","VERTIV"],
["IREN","아이렌","IREN"],
["NBIS","네비우스","NEBIUS"],
["CRWV","코어위브","COREWEAVE"],
["APLD","어플라이드 디지털","APPLIED DIGITAL"],
["BE","블룸에너지","BLOOM ENERGY"],
["PLUG","플러그파워","PLUG POWER"],
["SMR","뉴스케일파워","NUSCALE POWER"],
["OKLO","오클로","OKLO"],
["COIN","코인베이스","COINBASE"],
["MSTR","스트래티지","STRATEGY 마이크로스트래티지 마이크로스트레티지"],
["CRCL","서클 인터넷 그룹","CIRCLE 서클"],
["HOOD","로빈후드","ROBINHOOD"],
["SOFI","소파이","SOFI"],
["SHOP","쇼피파이","SHOPIFY"],
["UBER","우버","UBER"],
["ABNB","에어비앤비","AIRBNB 에어비엔비"],
["DASH","도어대시","DOORDASH"],
["SPOT","스포티파이","SPOTIFY"],
["DIS","월트디즈니","DISNEY 디즈니"],
["TTWO","테이크투 인터랙티브","TAKE TWO 테이크투"],
["V","비자","VISA"],
["MA","마스터카드","MASTERCARD"],
["JPM","JP모건","JPMORGAN 제이피모건"],
["GS","골드만삭스","GOLDMAN SACHS"],
["BAC","뱅크오브아메리카","BANK OF AMERICA"],
["WFC","웰스파고","WELLS FARGO"],
["C","씨티그룹","CITIGROUP 시티그룹"],
["BRK-B","버크셔 해서웨이 B","BERKSHIRE HATHAWAY 버크셔"],
["COST","코스트코","COSTCO"],
["WMT","월마트","WALMART"],
["MCD","맥도날드","MCDONALDS"],
["SBUX","스타벅스","STARBUCKS"],
["NKE","나이키","NIKE"],
["KO","코카콜라","COCA COLA"],
["PEP","펩시코","PEPSICO 펩시"],
["PG","프록터 앤드 갬블","PROCTER GAMBLE 피앤지"],
["CAT","캐터필러","CATERPILLAR"],
["GE","GE 에어로스페이스","GENERAL ELECTRIC 지이"],
["BA","보잉","BOEING"],
["LMT","록히드 마틴","LOCKHEED MARTIN"],
["RTX","RTX","레이시온"],
["LLY","일라이 릴리","ELI LILLY 일라이릴리"],
["NVO","노보 노디스크","NOVO NORDISK"],
["JNJ","존슨앤드존슨","JOHNSON JOHNSON 존슨앤존슨"],
["PFE","화이자","PFIZER"],
["MRK","머크","MERCK"],
["ABBV","애브비","ABBVIE"],
["GILD","길리어드 사이언스","GILEAD 길리어드"],
["REGN","리제네론","REGENERON"],
["BIIB","바이오젠","BIOGEN"],
["INSM","인스메드","INSMED"],
["KYMR","키메라 테라퓨틱스","KYMER A KYMERA 키메라"],
["TMO","써모 피셔 사이언티픽","THERMO FISHER 써모피셔"],
["DHR","다나허","DANAHER"],
["RVTY","레비티","REVVITY"],
["WAT","워터스","WATERS"],
["BRKR","브루커","BRUKER"],
["AZTA","아젠타","AZENTA"],
["LH","랩코프","LABCORP"],
["UNH","유나이티드헬스","UNITEDHEALTH"],
["CVS","CVS 헬스","씨브이에스"],
["WELL","웰타워","WELLTOWER"],
["XOM","엑슨모빌","EXXON MOBIL"],
["CVX","셰브론","CHEVRON 쉐브론"],
["LIN","린데","LINDE"],
["AES","AES","에이이에스"],
["ASTS","AST 스페이스모바일","AST SPACEMOBILE 에이에스티"],
["ACHR","아처 에비에이션","ARCHER AVIATION"],
["JOBY","조비 에비에이션","JOBY AVIATION"],
["SOUN","사운드하운드 AI","SOUNDHOUND"],
["BBAI","빅베어 AI","BIGBEAR"],
["RGTI","리게티 컴퓨팅","RIGETTI 리게티"],
["QBTS","디웨이브 퀀텀","D WAVE 디웨이브"]];
const normalize=value=>String(value||'').normalize('NFKC').replace(/\s/g,'').toUpperCase();
const cache=new Map();
function searchRank(row,q){const exact=[row.symbol,row.ticker,row.name,...(row.searchNames||[])].map(normalize);return exact.includes(q)?0:exact.some(value=>value.startsWith(q))?1:2;}
function finish(rows,q){const unique=[...new Map(rows.map(row=>[row.market+':'+row.symbol,row])).values()];return unique.sort((a,b)=>searchRank(a,q)-searchRank(b,q)).slice(0,25).map(({searchNames,...row})=>row);}

export function classifySearchQuote(quote){
  const symbol=quote?.symbol;if(typeof symbol!=='string'||!['EQUITY','ETF','INDEX','CURRENCY','FUTURE'].includes(quote.quoteType))return null;
  const asset=knownAsset(symbol);let market=asset?.market;
  if(!market&&/\.(KS|KQ)$/.test(symbol))market=quote.quoteType==='ETF'?'etfkr':'kr';
  if(!market)market=MARKET_IDS.filter(id=>!['us','etf','kr','etfkr','indices','fx','commodities'].includes(id)).find(id=>validMarketSymbol(symbol,id));
  if(!market&&['EQUITY','ETF'].includes(quote.quoteType))market=quote.quoteType==='ETF'?'etf':'us';
  if(!market||!validMarketSymbol(symbol,market))return null;
  try{if(canonicalMarketSymbol(symbol,market)!==symbol)return null;}catch{return null;}
  const native=market==='kr'?koreanStock(symbol.slice(0,6)):null;
  if(native&&!symbol.endsWith(native.exchange==='KOSDAQ'?'.KQ':'.KS'))return null;
  return {market,symbol,ticker:market==='kr'||market==='etfkr'?symbol.slice(0,6):symbol,name:[native?.name,market==='etfkr'?etfs.names[symbol.slice(0,6)]:null,asset?.name,quote.longname,quote.shortname,symbol].find(value=>typeof value==='string'&&value).slice(0,200),exchange:native?.exchange||quote.exchDisp||quote.exchange,kind:asset?.kind||(quote.quoteType==='ETF'?'etf':quote.quoteType==='INDEX'?'index':'stock')};
}

// Naver's public autocomplete resolves Korean company names to Reuters codes.
 // Confirm the exact returned US ticker and instrument type through Yahoo;
 // never treat an arbitrary Korean name or an ETF as an invented stock.
async function koreanUSSearch(text){
  try{
    const params=new URLSearchParams({query:text,target:'stock'});
    const response=await fetch('https://m.stock.naver.com/front-api/search/autoComplete?'+params,{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},signal:AbortSignal.timeout(3000)});
    if(!response.ok)return [];
    const json=await response.json(),items=json?.result?.items;
    if(!Array.isArray(items))return [];
    const candidates=new Map();
    for(const item of items){
      const match=/^([A-Z][A-Z0-9.\-]{0,11})\.(OQ|O|N|A)$/.exec(String(item?.reutersCode||item?.code||'').toUpperCase());
      if(!match||typeof item.name!=='string'||!normalize(item.name).includes(normalize(text))||!String(item.url||'').startsWith('/worldstock/'))continue;
      const symbol=match[1].replaceAll('.','-');if(!validMarketSymbol(symbol,'us'))continue;
      candidates.set(symbol,{symbol,name:item.name.slice(0,200)});
      if(candidates.size>=6)break;
    }
    const results=await Promise.allSettled([...candidates.values()].map(async item=>{
      const query=new URLSearchParams({q:item.symbol,quotesCount:'8',newsCount:'0',enableFuzzyQuery:'false'});
      const r=await fetch('https://query1.finance.yahoo.com/v1/finance/search?'+query,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(3000)});
      if(!r.ok)return null;
      const body=await r.json(),row=(body.quotes||[]).map(classifySearchQuote).find(x=>x&&x.symbol===item.symbol&&['us','etf'].includes(x.market));
      return row?{...row,name:item.name}:null;
    }));
    return results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
  }catch{return [];}
}
export async function searchAllInstruments(query){
  if(typeof query!=='string'||query.length>60)throw Error('검색어는 60자 이하로 입력하세요.');
  const text=query.trim().replace(/^(?:NASDAQ|NYSE|AMEX|KRX|KOSPI|KOSDAQ):/i,''),q=normalize(text);if(!q)return {rows:[],total:0};
  const cached=cache.get(q);if(cached&&Date.now()-cached.at<60000)return cached.value;
  const korean=searchKoreanStocks(text).rows;
  const koreanEtfs=Object.entries(etfs.names).filter(([code,name])=>code.includes(q.replace('.KS',''))||normalize(name).includes(q)).map(([code,name])=>({market:'etfkr',symbol:code+'.KS',ticker:code,name,exchange:'KRX',kind:'etf'})).sort((a,b)=>searchRank(a,q)-searchRank(b,q)).slice(0,25);
  const american=US_NAMES.filter(([symbol,name,aliases])=>normalize(symbol+' '+name+' '+aliases).includes(q)).map(([symbol,name,aliases])=>({market:'us',symbol,ticker:symbol,name,exchange:'미국',kind:'stock',searchNames:[aliases]}));
  const local=[...korean,...koreanEtfs,...american,...assetSearch(text)];
  const exactLocal=local.some(row=>searchRank(row,q)===0);
  if(local.length&&(/[가-힣]/.test(text)||exactLocal))return {rows:finish(local,q),source:'미국·한국·ETF·주요 자산 통합 검색 · 내장 종목 목록'};
  if(/[가-힣]/.test(text)){
    const foreign=await koreanUSSearch(text);
    if(foreign.length){const value={rows:finish([...local,...foreign],q),source:'미국·한국 통합 검색 · 네이버 종목명 및 Yahoo 종목 확인'};cache.set(q,{at:Date.now(),value});while(cache.size>100)cache.delete(cache.keys().next().value);return value;}
  }
  let remote=[],warning='';
  try{
    const response=await fetch('https://query1.finance.yahoo.com/v1/finance/search?'+new URLSearchParams({q:text,quotesCount:'30',newsCount:'0',enableFuzzyQuery:'false'}),{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw Error('search unavailable');const data=await response.json();remote=(data.quotes||[]).map(classifySearchQuote).filter(Boolean);
  }catch{if(!local.length)throw Error('통합 검색 제공처에 연결하지 못했습니다. 종목 코드를 직접 입력하거나 다시 시도하세요.');warning='외부 검색에 연결하지 못해 내장 종목 목록을 표시합니다.';}
  const value={rows:finish([...remote,...local],q),source:'미국·한국·해외 시장 통합 검색 · Yahoo Finance 및 내장 목록',warning};
  cache.set(q,{at:Date.now(),value});while(cache.size>100)cache.delete(cache.keys().next().value);
  return value;
}
