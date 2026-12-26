// ───────── 시장 데이터: 바이낸스 실시간 시세 · 코인 정보 · 지수 · 공포탐욕 · 김치 프리미엄 ─────────
'use strict';
const Mkt = MB.Mkt = { tick: new Map(), syms: new Set(), names: {}, cg: { list: [], by: new Map(), at: 0 }, global: null, trending: [], fng: null, kimchi: null, idx: {}, idxAt: 0, idxErr: '', ws: null, wsOk: false, fut: new Set() };
const STABLE = new Set(['USDC', 'FDUSD', 'TUSD', 'USDP', 'DAI', 'BUSD', 'EUR', 'EURI', 'AEUR', 'XUSD', 'USD1', 'BFUSD', 'USDE', 'PYUSD', 'USDS', 'RLUSD', 'FRAX', 'GBP', 'TRY', 'BRL', 'USTC']);
const okSym = s => s.endsWith('USDT') && !/(UP|DOWN|BULL|BEAR)USDT$/.test(s) && !STABLE.has(s.slice(0, -4));
Mkt.get = base => Mkt.tick.get(base) || null;
Mkt.pct = base => { const t = Mkt.tick.get(base); return t && t.o > 0 ? (t.c / t.o - 1) * 100 : NaN; };
Mkt.sid = base => 'binance:spot:' + base + 'USDT'; // 차트 앱의 종목 ID
// 달러에 묶인 것(가격이 1달러 근처에서 거의 안 움직임)은 순위·마켓맵에서 뺀다
Mkt.isStable = base => { if (STABLE.has(base)) return true; const t = Mkt.tick.get(base); return !!t && t.c > 0.97 && t.c < 1.03 && t.l > 0 && t.h / t.l < 1.012; };

// 바이낸스 현물 USDT 종목 전체: 처음 한 번 받고 그 뒤는 웹소켓으로
async function loadTickers() {
  const arr = await getJson('https://api.binance.com/api/v3/ticker/24hr?type=MINI', 20000), now = Date.now();
  for (const x of arr) {
    if (!okSym(x.symbol) || !(+x.lastPrice > 0) || now - x.closeTime > 2 * DAY) continue;
    const b = x.symbol.slice(0, -4);
    Mkt.tick.set(b, { c: +x.lastPrice, o: +x.openPrice, h: +x.highPrice, l: +x.lowPrice, q: +x.quoteVolume });
    Mkt.syms.add(b);
  }
  bus.emit('tick'); bus.emit('mkt:syms');
}
const emitTick = throttle(() => bus.emit('tick'), 700);
function connectWs() {
  let retry = 0;
  const open = () => {
    let ws;
    try { ws = new WebSocket('wss://stream.binance.com:9443/ws/!miniTicker@arr'); } catch { return setTimeout(open, 5000); }
    Mkt.ws = ws;
    ws.onopen = () => { retry = 0; Mkt.wsOk = true; bus.emit('mkt:conn'); };
    ws.onmessage = ev => {
      let arr; try { arr = JSON.parse(ev.data); } catch { return; }
      if (!Array.isArray(arr)) return;
      for (const x of arr) {
        if (!okSym(x.s)) continue;
        const b = x.s.slice(0, -4), t = Mkt.tick.get(b);
        if (t) { t.c = +x.c; t.o = +x.o; t.h = +x.h; t.l = +x.l; t.q = +x.q; }
        else { Mkt.tick.set(b, { c: +x.c, o: +x.o, h: +x.h, l: +x.l, q: +x.q }); Mkt.syms.add(b); }
      }
      emitTick();
    };
    ws.onclose = () => { Mkt.wsOk = false; bus.emit('mkt:conn'); setTimeout(open, Math.min(30000, 1500 * 2 ** retry++)); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  };
  open();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !Mkt.wsOk && Mkt.ws && Mkt.ws.readyState > 1) open(); });
}
// 선물이 있는 종목 (파생 지표를 보여 줄 수 있는지)
async function loadFutures() {
  try { const arr = await getJson('https://fapi.binance.com/fapi/v1/ticker/price', 15000); for (const x of arr) if (x.symbol.endsWith('USDT')) Mkt.fut.add(x.symbol.slice(0, -4)); } catch {}
}
// 우리말 이름: 업비트 종목 목록 (하루에 한 번)
async function loadNames() {
  const c = store.get('names', null);
  if (c && c.at && Date.now() - c.at < DAY && c.map) { Mkt.names = c.map; return; }
  try {
    const arr = await getJson('https://api.upbit.com/v1/market/all?isDetails=false'), map = {};
    for (const x of arr) { const sym = x.market.split('-')[1]; if (!map[sym] || x.market.startsWith('KRW-')) map[sym] = { ko: x.korean_name, en: x.english_name }; }
    Mkt.names = map; store.set('names', { at: Date.now(), map });
  } catch { if (c && c.map) Mkt.names = c.map; }
}
Mkt.koName = sym => { const s = COIN_SEED.find(r => r[0] === sym); return (Mkt.names[sym] && Mkt.names[sym].ko) || (s && s[1]) || (Mkt.cg.by.get(sym) && Mkt.cg.by.get(sym).name) || sym; };
// 시가총액·7일 흐름·아이콘: CoinGecko 상위 150 (10분마다, 저장해 두고 다시 쓴다)
async function loadCg(force) {
  const c = store.get('cg', null);
  if (c && c.list && !Mkt.cg.list.length) setCg(c.list, c.at);
  if (!force && c && Date.now() - c.at < 10 * MIN) return;
  try {
    const arr = await getJson('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=150&page=1&sparkline=true&price_change_percentage=24h,7d', 20000);
    const list = arr.map(x => {
      const sp = (x.sparkline_in_7d && x.sparkline_in_7d.price) || [], step = Math.max(1, Math.floor(sp.length / 42));
      return { sym: String(x.symbol).toUpperCase(), name: x.name, img: x.image, cap: x.market_cap, rank: x.market_cap_rank, vol: x.total_volume, p: x.current_price, ch: x.price_change_percentage_24h, ch7: x.price_change_percentage_7d_in_currency,
        ath: x.ath, athCh: x.ath_change_percentage, circ: x.circulating_supply, max: x.max_supply, fdv: x.fully_diluted_valuation, sp: sp.filter((_, i) => i % step === 0).map(v => +v.toPrecision(5)) };
    });
    setCg(list, Date.now()); store.set('cg', { at: Date.now(), list });
  } catch {}
}
function setCg(list, at) { Mkt.cg.list = list; Mkt.cg.at = at; Mkt.cg.by = new Map(); for (const x of list) if (!Mkt.cg.by.has(x.sym)) Mkt.cg.by.set(x.sym, x); bus.emit('mkt:cg'); }
async function loadGlobal() {
  try {
    const d = (await getJson('https://api.coingecko.com/api/v3/global')).data;
    Mkt.global = { cap: d.total_market_cap.usd, vol: d.total_volume.usd, capCh: d.market_cap_change_percentage_24h_usd, btcD: d.market_cap_percentage.btc, ethD: d.market_cap_percentage.eth };
    store.set('global', Mkt.global);
  } catch { if (!Mkt.global) Mkt.global = store.get('global', null); }
  bus.emit('mkt:macro');
}
async function loadTrending() {
  try { const d = await getJson('https://api.coingecko.com/api/v3/search/trending'); Mkt.trending = (d.coins || []).map(x => ({ sym: String(x.item.symbol).toUpperCase(), name: x.item.name, img: x.item.small, rank: x.item.market_cap_rank })); bus.emit('mkt:cg'); } catch {}
}
async function loadFng() {
  try { const d = await getJson('https://api.alternative.me/fng/?limit=30'); const a = d.data || []; if (a.length) Mkt.fng = { v: +a[0].value, label: a[0].value_classification, hist: a.map(x => +x.value).reverse(), prev: a[1] ? +a[1].value : null }; } catch {}
  bus.emit('mkt:macro');
}
const FNG_KO = { 'Extreme Fear': '극단적 공포', Fear: '공포', Neutral: '중립', Greed: '탐욕', 'Extreme Greed': '극단적 탐욕' };
Mkt.fngKo = l => FNG_KO[l] || l || '';
// 주식 지수·환율·원자재: 차트 사이트의 주식 중계 서버(Cloudflare Worker)를 거쳐 받는다. 안 되면 이 칸만 비운다
// [Yahoo 기호, 이름, 묶음]. 한 번에 받을 수 있는 수가 20개라 20개를 넘기지 않는다
const IDX = [
  ['^KS11', '코스피', 'kr'], ['^KQ11', '코스닥', 'kr'], ['^KS200', '코스피 200', 'kr'],
  ['^GSPC', 'S&P 500', 'us'], ['^IXIC', '나스닥 종합', 'us'], ['^NDX', '나스닥 100', 'us'], ['^DJI', '다우존스', 'us'], ['^RUT', '러셀 2000', 'us'], ['^SOX', '필라델피아 반도체', 'us'], ['^VIX', 'VIX 변동성', 'us'],
  ['^N225', '닛케이 225', 'world'], ['^HSI', '항셍', 'world'], ['000001.SS', '상하이 종합', 'world'], ['^STOXX50E', '유로스톡스 50', 'world'],
  ['KRW=X', '달러/원 환율', 'fx'], ['JPY=X', '달러/엔 환율', 'fx'], ['DX-Y.NYB', '달러 인덱스', 'fx'], ['^TNX', '미 10년물 금리', 'fx'],
  ['GC=F', '금', 'cm'], ['CL=F', 'WTI 유가', 'cm'],
];
Mkt.IDX = IDX;
Mkt.IDX_GROUPS = [['all', '전체'], ['kr', '한국'], ['us', '미국'], ['world', '아시아·유럽'], ['fx', '환율·금리'], ['cm', '원자재']];
Mkt.IDX_MAIN = ['^KS11', '^KQ11', '^GSPC', '^IXIC', '^DJI', '^SOX', 'KRW=X', '^TNX', 'GC=F', 'CL=F']; // 좁은 자리(옆 패널)에 보여 줄 것
// 지수를 차트 앱에서 열 때 쓰는 종목 (지수 가격을 따라가는 무기한 선물)
Mkt.IDX_CHART = { '^GSPC': 'bitget:perp:SP500USDT', '^IXIC': 'bitget:perp:NDX100USDT', '^NDX': 'bitget:perp:NDX100USDT' };
async function loadIdx() {
  const relay = MB.CONFIG.relay;
  if (!relay) return;
  try {
    const d = await getJson(`${relay}/v8/finance/spark?symbols=${encodeURIComponent(IDX.map(x => x[0]).join(','))}&range=1d&interval=5m`, 15000);
    const keep = (sym, q) => MB.Stk && MB.Stk.merge ? MB.Stk.merge(sym, q) : q; // 방금 실시간 스트림으로 온 가격은 그대로 둔다
    for (const [sym] of IDX) {
      const x = d[sym];
      if (!x || !Array.isArray(x.close)) continue;
      const cl = x.close.filter(isN), prev = isN(x.chartPreviousClose) ? x.chartPreviousClose : x.previousClose;
      if (!cl.length) { // 장이 막 열려 아직 봉이 없을 때: 전일 종가를 지금 값으로
        if (isN(prev)) { Mkt.idx[sym] = keep(sym, { p: prev, prev, ch: 0, sp: [], t: 0 }); if (MB.Stk) MB.Stk.q.set(sym, Mkt.idx[sym]); }
        continue;
      }
      Mkt.idx[sym] = keep(sym, { p: cl[cl.length - 1], prev, ch: isN(prev) && prev ? (cl[cl.length - 1] / prev - 1) * 100 : NaN, sp: cl, t: x.timestamp ? x.timestamp[x.timestamp.length - 1] * 1000 : 0 });
      if (MB.Stk) MB.Stk.q.set(sym, Mkt.idx[sym]); // 지수도 종목처럼 찾고 상세 화면을 열 수 있게 같은 곳에 둔다
    }
    Mkt.idxAt = Date.now(); Mkt.idxErr = '';
  } catch (e) { Mkt.idxErr = String(e.message || e); }
  bus.emit('mkt:idx');
  loadKimchi();
}
// 김치 프리미엄: 업비트 BTC 원화 가격 ÷ (바이낸스 BTC 달러 가격 × 달러/원 환율) − 1
async function loadKimchi() {
  try {
    const arr = await getJson('https://api.upbit.com/v1/ticker?markets=KRW-BTC,KRW-USDT'), by = {};
    for (const x of arr) by[x.market] = x.trade_price;
    const btc = Mkt.get('BTC'), fx = Mkt.idx['KRW=X'] && Mkt.idx['KRW=X'].p, usdt = by['KRW-USDT'];
    const rate = isN(fx) && fx > 500 ? fx : usdt; // 환율을 못 받으면 테더 원화 가격으로 대신한다
    if (btc && by['KRW-BTC'] && rate) Mkt.kimchi = { prem: (by['KRW-BTC'] / (btc.c * rate) - 1) * 100, krw: by['KRW-BTC'], usdt, fx: isN(fx) && fx > 500 ? fx : null, usdtPrem: isN(fx) && fx > 500 && usdt ? (usdt / fx - 1) * 100 : null };
  } catch {}
  bus.emit('mkt:macro');
}
// 미국·한국 장 상태 (한국 시간으로 보여 준다). 휴일은 경제 일정의 휴장 표시로 안다
Mkt.sessions = function (now = Date.now()) {
  const part = (tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(now)).map(x => [x.type, x.value])); return { wd: p.weekday, m: (+p.hour % 24) * 60 + +p.minute }; };
  const local = (tz, mins) => { // 그 시장 시각(분)을 내 시각 HH:MM으로
    const p = part(tz), d = new Date(now + (mins - p.m) * MIN); return pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  const hol = c => MB.Cal && MB.Cal.isHoliday(c, now);
  const us = part('America/New_York'), kr = part('Asia/Seoul'), wk = p => p.wd !== 'Sat' && p.wd !== 'Sun';
  let u;
  if (!wk(us) || hol('US')) u = { st: 'closed', label: '휴장' };
  else if (us.m >= 570 && us.m < 960) u = { st: 'open', label: '정규장', range: local('America/New_York', 570) + '~' + local('America/New_York', 960) };
  else if (us.m >= 240 && us.m < 570) u = { st: 'pre', label: '프리마켓', range: local('America/New_York', 240) + '~' + local('America/New_York', 570) };
  else if (us.m >= 960 && us.m < 1200) u = { st: 'post', label: '애프터마켓', range: local('America/New_York', 960) + '~' + local('America/New_York', 1200) };
  else u = { st: 'closed', label: '장 마감', range: '프리마켓 ' + local('America/New_York', 240) };
  let k;
  if (!wk(kr) || hol('KR')) k = { st: 'closed', label: '휴장' };
  else if (kr.m >= 540 && kr.m < 930) k = { st: 'open', label: '정규장', range: local('Asia/Seoul', 540) + '~' + local('Asia/Seoul', 930) };
  else k = { st: 'closed', label: '장 마감', range: '개장 ' + local('Asia/Seoul', 540) };
  return { us: u, kr: k };
};
// 봉 데이터 (작은 차트·거래량 비교용)
Mkt.klines = async function (base, iv, limit) {
  const arr = await getJson(`https://api.binance.com/api/v3/klines?symbol=${base}USDT&interval=${iv}&limit=${limit}`, 15000);
  return arr.map(k => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], q: +k[7] }));
};
// 선물 지표: 펀딩비 · 미결제약정 · 롱숏 비율
Mkt.deriv = async function (base) {
  const s = base + 'USDT', f = 'https://fapi.binance.com', out = {};
  const safe = p => p.catch(() => null);
  const [prem, oi, oiH, ls, taker] = await Promise.all([
    safe(getJson(`${f}/fapi/v1/premiumIndex?symbol=${s}`)), safe(getJson(`${f}/fapi/v1/openInterest?symbol=${s}`)),
    safe(getJson(`${f}/futures/data/openInterestHist?symbol=${s}&period=1h&limit=25`)), safe(getJson(`${f}/futures/data/globalLongShortAccountRatio?symbol=${s}&period=1h&limit=25`)),
    safe(getJson(`${f}/futures/data/takerlongshortRatio?symbol=${s}&period=1h&limit=25`)),
  ]);
  if (prem && prem.lastFundingRate !== undefined) { out.funding = +prem.lastFundingRate * 100; out.nextFunding = prem.nextFundingTime; out.mark = +prem.markPrice; }
  if (oi && prem) out.oiUsd = +oi.openInterest * +prem.markPrice;
  if (Array.isArray(oiH) && oiH.length > 1) { const a = oiH.map(x => +x.sumOpenInterestValue); out.oiHist = a; out.oiCh = (a[a.length - 1] / a[0] - 1) * 100; if (!out.oiUsd) out.oiUsd = a[a.length - 1]; }
  if (Array.isArray(ls) && ls.length) { const x = ls[ls.length - 1]; out.long = +x.longAccount * 100; out.short = +x.shortAccount * 100; out.lsHist = ls.map(y => +y.longShortRatio); }
  if (Array.isArray(taker) && taker.length) { const x = taker[taker.length - 1]; out.taker = +x.buySellRatio; }
  return out;
};
Mkt.start = async function () {
  Mkt.global = store.get('global', null);
  await Promise.all([loadNames(), loadTickers().catch(() => {})]);
  connectWs();
  MB.retagNews && MB.retagNews();
  loadCg(); loadGlobal(); loadFng(); loadTrending(); loadIdx(); loadFutures();
  setInterval(() => { if (!document.hidden) { loadIdx(); } }, 60000);
  setInterval(() => { if (!document.hidden) { loadCg(); loadGlobal(); } }, 5 * MIN);
  setInterval(() => { if (!document.hidden) { loadFng(); loadTrending(); } }, 30 * MIN);
  setInterval(() => { if (!document.hidden && !Mkt.wsOk) loadTickers().catch(() => {}); }, 20000); // 웹소켓이 끊긴 동안에는 가끔 새로 받는다
};
Mkt.reloadCg = () => loadCg(true);
