// ───────── 도미넌스 (계산값) ─────────
// 코인 하나(또는 묶음)의 시가총액 ÷ 코인 전체 시가총액. 트레이딩뷰 CRYPTOCAP처럼 시가총액 상위 125개 코인의 합을 전체로 본다.
// 무료로 과거 도미넌스를 주는 곳이 없어서 직접 계산한다:
//  · 유통량·현재 시가총액: CoinGecko(안 되면 CoinLore) 상위 코인 목록. 30분마다 새로 받고 브라우저에 저장해 둔다
//  · 가격: 시가총액 상위 코인 중 바이낸스 현물에 있는 코인 최대 20개(비스테이블 시가총액의 약 95%)의 캔들 × 지금 유통량
//  · 나머지 코인(꼬리): 지금 시가총액 × BTC·ETH를 뺀 알트 묶음의 움직임
//  · 스테이블코인: 전체는 DefiLlama 일별 공급량, USDT·USDC는 CoinGecko 1년 일별 시가총액 (그 전은 아래 매달 표로)
// 봉의 시가·종가는 구성 코인의 시가·종가로, 고가·저가는 구성 코인의 고가끼리·저가끼리 함께 움직였다고 보고 구한다.
// 실시간은 바이낸스 체결 스트림(구성 코인 캔들·24시간 시세)으로 다시 계산한다. 코인마켓캡 기록과 견주면 몇 주~몇 달은 거의 같게 움직이고,
// 1년 넘게 거슬러 가면 지금 유통량·지금 상위 코인으로 계산하는 탓에 오차가 커진다.
const DOM_DEF = {
  'BTC.D': { name: '비트코인 도미넌스', coin: 'BTC', top: q => q === 'BTCD' || q.startsWith('BTCDOMI') || /비트/.test(q), near: q => q === 'BTC' },
  'ETH.D': { name: '이더리움 도미넌스', coin: 'ETH', top: q => q === 'ETHD' || q.startsWith('ETHDOMI') || /이더/.test(q), near: q => q === 'ETH' },
  'USDT.D': { name: '테더 도미넌스', coin: 'USDT', top: q => q.startsWith('USDTD') || q === 'USDT' || /테더/.test(q) },
  'USDC.D': { name: 'USDC 도미넌스', coin: 'USDC', top: q => q.startsWith('USDCD'), near: q => q === 'USDC' },
  'OTHERS.D': { name: '알트 도미넌스 (상위 10개 제외)', coin: 'OTHERS', others: true, top: q => q.startsWith('OTHER') || /아더|알트/.test(q) },
  'XRP.D': { name: '리플 도미넌스', coin: 'XRP', top: q => q === 'XRPD', near: q => q === 'XRP' },
  'BNB.D': { name: 'BNB 도미넌스', coin: 'BNB', top: q => q === 'BNBD', near: q => q === 'BNB' },
  'SOL.D': { name: '솔라나 도미넌스', coin: 'SOL', top: q => q === 'SOLD', near: q => q === 'SOL' },
  'DOGE.D': { name: '도지 도미넌스', coin: 'DOGE', top: q => q === 'DOGED', near: q => q === 'DOGE' },
};
// 같은 코인의 다른 모양(감싼·스테이킹·브리지 토큰)과 주식·채권·대출 같은 실물자산 토큰은 빼고 센다
const DOM_SKIP = /wrapped|bridged|staked|restaked|binance-peg|-peg-|\bweth\b|wbtc|steth|wsteth|weeth|cbbtc|wbeth|jitosol|bnsol|msol|susde|susds|sdai|savings|tokeni[sz]ed|xstock|heloc|treasur|t-bill|tbill|\bbond|fund|buidl|usdy|ousg|benji|onyc|credit|loan/i;
const DOM_STABLE = new Set(['USDT', 'USDC', 'USDE', 'DAI', 'USDS', 'FDUSD', 'PYUSD', 'USD1', 'TUSD', 'USDD', 'RLUSD', 'USDG', 'GHO', 'FRAX', 'USD0', 'BUSD', 'LUSD', 'CRVUSD', 'USDF', 'USDTB', 'USDX', 'EURC', 'BFUSD', 'USDB', 'USDA', 'DOLA', 'USR', 'AUSD', 'USDO', 'USDN', 'OUSD', 'USDGO']);
const DOM_BN = ['https://api.binance.com', 'https://data-api.binance.vision'];
const DOM = { meta: null, metaAt: 0, metaP: null, st: undefined, stP: null, kc: new Map(), tk: null, tkAt: 0, tkP: null };
const domCheck = native => { if (!DOM_DEF[native]) { const e = new Error('존재하지 않는 도미넌스예요'); e.fatal = true; throw e; } };

// 상위 코인 목록 [{ id, sym, name, cap, price }]
async function domCoinList() {
  try {
    const d = await getJSON('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=200&page=1');
    return d.map(c => ({ id: c.id, sym: String(c.symbol).toUpperCase(), name: c.name, cap: +c.market_cap, price: +c.current_price }));
  } catch (e) { // 무료 CoinGecko는 1분에 몇 번만 받아 준다 → CoinLore로
    const pages = await Promise.all([0, 100].map(s => getJSON(`https://api.coinlore.net/api/tickers/?start=${s}&limit=100`)));
    return pages.flatMap(p => p.data).map(c => ({ id: c.nameid, sym: String(c.symbol).toUpperCase(), name: c.name, cap: +c.market_cap_usd, price: +c.price_usd }));
  }
}
// 계산에 쓸 묶음: 구성 코인(바이낸스 가격), 스테이블, 꼬리, 상위 10개
async function domMeta() {
  if (DOM.meta && Date.now() - DOM.metaAt < 30 * 60e3) return DOM.meta;
  if (DOM.metaP) return DOM.metaP;
  DOM.metaP = (async () => {
    let list = null;
    try { list = await domCoinList(); store.set('bc:domList', { at: Date.now(), list }); }
    catch (e) { const c = store.get('bc:domList', null); if (c && Array.isArray(c.list)) list = c.list; else if (DOM.meta) return DOM.meta; else throw new Error('코인 시가총액 목록을 불러오지 못했어요'); }
    const prices = await getJSON(DOM_BN.map(h => h + '/api/v3/ticker/price'));
    const bp = new Map(prices.map(x => [x.symbol, +x.price]));
    const all = list.filter(c => c.cap > 0 && c.price > 0 && !DOM_SKIP.test(c.id || '') && !DOM_SKIP.test(c.name || '')).sort((a, b) => b.cap - a.cap).slice(0, 125);
    const isSt = c => DOM_STABLE.has(c.sym) || (/USD/.test(c.sym) && Math.abs(c.price - 1) < 0.03);
    const non = all.filter(c => !isSt(c)), st = all.filter(isSt), nonCap = non.reduce((a, c) => a + c.cap, 0);
    const comps = [];
    let cov = 0;
    for (const c of non) {
      const pair = c.sym + 'USDT', p = bp.get(pair);
      if (p && Math.abs(p / c.price - 1) < 0.1) { comps.push({ sym: c.sym, pair, s: c.cap / c.price, cap: c.cap }); cov += c.cap; } // 이름만 같은 다른 코인은 가격으로 거른다
      if (comps.length >= 20 || cov >= nonCap * 0.97) break;
    }
    if (!comps.length || comps[0].sym !== 'BTC') throw new Error('비트코인 가격을 찾지 못했어요');
    const stCap = s => (st.find(c => c.sym === s) || { cap: 0 }).cap;
    const otherSt = st.filter(c => c.sym !== 'USDT' && c.sym !== 'USDC').reduce((a, c) => a + c.cap, 0);
    const total = all.reduce((a, c) => a + c.cap, 0), compCap = comps.reduce((a, c) => a + c.cap, 0), allSt = st.reduce((a, c) => a + c.cap, 0);
    const meta = {
      comps, alts: comps.filter(c => c.sym !== 'BTC' && c.sym !== 'ETH'), bySym: new Map(all.map(c => [c.sym, c])),
      usdt: stCap('USDT'), usdc: stCap('USDC'), otherSt, tail: Math.max(0, total - compCap - allSt),
      top10: all.slice(0, 10).map(c => ({ sym: c.sym, cap: c.cap, stable: isSt(c) })),
    };
    DOM.meta = meta; DOM.metaAt = Date.now(); DOM.tk = null;
    return meta;
  })().finally(() => { DOM.metaP = null; });
  return DOM.metaP;
}
// 스테이블코인 기록 { all: 전체 일별, usdt, usdc: 1년 일별 } (못 받은 것은 지금 값으로 고정)
// DefiLlama의 코인별 기록은 브라우저 접근 헤더가 두 번 와서 막히므로 USDT·USDC는 CoinGecko에서 받고 브라우저에 12시간 저장한다
async function domStables() {
  if (DOM.st !== undefined) return DOM.st;
  if (DOM.stP) return DOM.stP;
  DOM.stP = (async () => {
    const all = await getJSON('https://stablecoins.llama.fi/stablecoincharts/all')
      .then(d => d.map(x => [+x.date * 1000, +((x.totalCirculatingUSD || {}).peggedUSD || 0)]).filter(x => x[1] > 0), e => { console.warn('스테이블코인 전체 기록', e); return null; });
    let cs = store.get('bc:domSt', null);
    if (!cs || !Array.isArray(cs.usdt) || Date.now() - cs.at > 12 * 3600e3) {
      try {
        const g = id => getJSON(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=365&interval=daily`).then(d => d.market_caps.filter(x => x[1] > 0));
        const [usdt, usdc] = await Promise.all([g('tether'), g('usd-coin')]);
        cs = { at: Date.now(), usdt, usdc };
        store.set('bc:domSt', cs);
      } catch (e) { console.warn('USDT·USDC 기록', e); }
    }
    if (!all && !cs) return null;
    return { all, usdt: cs && cs.usdt, usdc: cs && cs.usdc };
  })().then(v => { DOM.st = v; DOM.stP = null; return v; });
  return DOM.stP;
}
// 시각 t의 값: 일별 기록을 이어 그리고, 맨 끝 값이 지금 시가총액과 같게 비율을 맞춘다
function domStAt(h, now, t) {
  if (!h || !h.length) return now;
  const n = h.length, k = now / h[n - 1][1];
  if (t <= h[0][0]) return h[0][1] * k;
  if (t >= h[n - 1][0]) return now;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (h[m][0] <= t) lo = m; else hi = m; }
  return (h[lo][1] + (h[hi][1] - h[lo][1]) * (t - h[lo][0]) / (h[hi][0] - h[lo][0])) * k;
}
// USDT·USDC 매달 1일 공급량 (십억 달러, 2019-01 ~ 2026-12, DefiLlama에서 2026-12-10에 뽑음). 1년보다 오래된 날짜에 쓴다.
// 지난 기록은 바뀌지 않으므로 코드에 넣어 둔다 (DefiLlama 코인별 기록은 브라우저에서 막히고, 막히지 않는 주소는 22MB라 너무 크다)
const DOM_MON = (() => {
  const usdt = [0,0,0.1,0.1,0.4,0.6,1,1.5,1.7,2.1,2.7,2.8,3.2,4.3,4.3,4.3,7.7,9.1,9.6,10.8,12.6,14.4,15.8,18.4,20,26.2,35.5,42.2,52,62.8,63.2,62.9,66,70,69.8,74.7,79.2,78.2,79.5,82.1,83.7,72.5,66.3,66.7,67.6,67.9,69.4,65.4,66.2,67.8,71,79.8,81.8,83.3,83.6,84.7,83.2,84.1,85.2,90.1,92,96.8,99.5,105.1,111,112.3,113.1,115,119.1,120.2,121.3,136.1,137.1,139.6,142.3,144.5,149.1,153.5,158.3,164.1,168,174.9,183.4,184.6,187,185.1,183.5,184.2,189.5,188,184.4,183.3,183.3,183.8,179.6,173.1];
  const usdc = [0.3,0.3,0.2,0.2,0.3,0.3,0.4,0.4,0.5,0.4,0.5,0.5,0.5,0.4,0.4,0.7,0.7,0.7,1,1.1,1.5,2.5,2.9,3,3.9,5.9,9,10.8,14,22.1,24.5,26.5,26.2,29,30.2,34.6,38,50,53.5,52.1,49.1,54,55,53.7,51.6,46.6,42.7,42.7,44.1,41.9,42,32.3,30.4,28.7,27.2,26.2,25.9,24.8,24.2,23.8,23.9,25.8,27.6,31.8,32.8,32.1,31.8,33,34.4,35.3,34.4,39.9,43.9,53.3,56.4,60.1,61.5,60.6,61.2,63.8,72,73.6,75.5,76.1,75.3,70.1,75.2,77.1,77.3,75.9,73.5,72,73.7,74.1,71.9,69.3];
  const pts = a => a.map((v, i) => [Date.UTC(2019, i, 1), v * 1e9]);
  return { usdt: pts(usdt), usdc: pts(usdc) };
})();
const domMonAt = (h, t) => domStAt(h, h[h.length - 1][1], t); // 표 값 그대로 이어 그린다
// 시각 t의 USDT·USDC·나머지 스테이블 시가총액
function domStCaps(meta, st, t) {
  const allNow = meta.usdt + meta.usdc + meta.otherSt, all = st && st.all ? domStAt(st.all, allNow, t) : null;
  const one = (h, now, mon) => {
    if (h && h.length && t >= h[0][0]) return domStAt(h, now, t);
    const t0 = h && h.length ? h[0][0] : Date.now(), v0 = h && h.length ? domStAt(h, now, t0) : now, m0 = domMonAt(mon, t0);
    return m0 > 0 ? domMonAt(mon, t) * v0 / m0 : v0; // 1년 전보다 앞은 매달 표를 1년 전 값에 맞춰 이어 붙인다
  };
  const u = one(st && st.usdt, meta.usdt, DOM_MON.usdt), uc = one(st && st.usdc, meta.usdc, DOM_MON.usdc);
  return { u, uc, o: all == null ? meta.otherSt : Math.max(0, all - u - uc) };
}
// 가격 한 벌(px: 바이낸스 종목 → 가격)로 전체 시가총액과 코인별 시가총액
function domVals(meta, st, px, t) {
  let altK = 0, altN = 0;
  for (const c of meta.alts) { const p = px.get(c.pair); if (p != null) { altK += p * c.s; altN += c.cap; } }
  const r = altN ? altK / altN : 1, capOf = new Map();
  let T = meta.tail * r;
  for (const c of meta.comps) { const p = px.get(c.pair), v = p != null ? p * c.s : c.cap * r; capOf.set(c.sym, v); T += v; }
  const { u, uc, o } = domStCaps(meta, st, t);
  capOf.set('USDT', u); capOf.set('USDC', uc);
  return { T: T + u + uc + o, capOf, r, ok: meta.otherSt ? o / meta.otherSt : 1 };
}
function domValue(meta, native, v) {
  const d = DOM_DEF[native], cap = sym => {
    if (v.capOf.has(sym)) return v.capOf.get(sym);
    const c = meta.bySym.get(sym);
    return !c ? 0 : DOM_STABLE.has(sym) ? c.cap * v.ok : c.cap * v.r;
  };
  if (d.others) { let top = 0; for (const x of meta.top10) top += cap(x.sym); return 100 * (v.T - top) / v.T; }
  return 100 * cap(d.coin) / v.T;
}
// 시각 t의 봉: 구성 코인 봉(maps[i]: t → {o,h,l,c})의 시가끼리·고가끼리·저가끼리·종가끼리 계산
function domBar(meta, st, native, t, maps) {
  const D = {};
  for (const k of ['o', 'h', 'l', 'c']) {
    const px = new Map();
    meta.comps.forEach((c, i) => { const b = maps[i] && maps[i].get(t); if (b) px.set(c.pair, b[k]); });
    D[k] = domValue(meta, native, domVals(meta, st, px, t));
  }
  return { t, o: D.o, h: Math.max(D.o, D.h, D.l, D.c), l: Math.min(D.o, D.h, D.l, D.c), c: D.c, v: 0 };
}
// 구성 코인 캔들 (잠깐 저장해 같은 요청을 한 번만: 메인 차트·실시간 시작·신호 비서·여러 도미넌스가 함께 쓴다)
function domCompKlines(pair, iv, end) {
  const key = pair + '|' + iv + '|' + (end || ''), hit = DOM.kc.get(key);
  if (hit && Date.now() - hit.at < (end ? 300e3 : 15e3)) return hit.p;
  const p = VENUES['binance:spot'].klines(pair, iv, end);
  DOM.kc.set(key, { at: Date.now(), p });
  p.catch(() => DOM.kc.delete(key));
  if (DOM.kc.size > 600) for (const [k, x] of DOM.kc) if (Date.now() - x.at > 300e3) DOM.kc.delete(k);
  return p;
}
// 구성 코인 24시간 시세 → 도미넌스별 { c: 지금, o: 24시간 전 }
async function domTickers() {
  if (DOM.tk && Date.now() - DOM.tkAt < 5000) return DOM.tk;
  if (DOM.tkP) return DOM.tkP;
  DOM.tkP = (async () => {
    const [meta, st] = await Promise.all([domMeta(), domStables()]);
    const d = await getJSON(DOM_BN.map(h => `${h}/api/v3/ticker/24hr?${qs({ type: 'MINI', symbols: JSON.stringify(meta.comps.map(c => c.pair)) })}`));
    const now = new Map(d.map(x => [x.symbol, +x.lastPrice])), open = new Map(d.map(x => [x.symbol, +x.openPrice])), t = Date.now();
    const vn = domVals(meta, st, now, t), vo = domVals(meta, st, open, t - DAY), out = new Map();
    for (const n of Object.keys(DOM_DEF)) out.set(n, { c: domValue(meta, n, vn), o: domValue(meta, n, vo) });
    DOM.tk = out; DOM.tkAt = Date.now();
    return out;
  })().finally(() => { DOM.tkP = null; });
  return DOM.tkP;
}
function domVenue() {
  return {
    ex: 'cap', mk: 'dom', iv: BN_IV.slice(1),
    async klines(native, iv, end) {
      domCheck(native);
      const [meta, st] = await Promise.all([domMeta(), domStables()]);
      const res = await Promise.all(meta.comps.map(c => domCompKlines(c.pair, iv, end).catch(() => null)));
      if (!res[0]) throw new Error('비트코인 캔들을 받지 못했어요');
      const maps = res.map(r => r && new Map(r.bars.map(b => [b.t, b])));
      return { bars: res[0].bars.map(b => domBar(meta, st, native, b.t, maps)), more: res[0].more };
    },
    async info(native) { domCheck(native); return { base: native, quote: '', tick: 0.001, prec: 3, qtyPrec: 0, mult: 1 }; },
    async ticker(native) { domCheck(native); const x = (await domTickers()).get(native); return { c: x.c, o: x.o, h: Math.max(x.c, x.o), l: Math.min(x.c, x.o), v: 0, q: 0 }; },
    async tickers(natives) { const all = await domTickers(); return [...all].filter(([n]) => !natives || natives.includes(n)).map(([native, x]) => ({ native, c: x.c, o: x.o, qv: 0 })); },
    async precs(natives) { return Object.fromEntries(natives.map(n => [n, 3])); },
    time() { return VENUES['binance:spot'].time(); },
    split: native => [native, ''],
    disp: native => native,
    ws: { key: 'cap-dom', urls: [], feed: key => new DomFeed(key), topic: (kind, native, iv) => ({ kind, native, iv: kind === 'kline' ? iv : undefined }), sub: () => [] },
  };
}
// 실시간: 구성 코인의 바이낸스 캔들·24시간 시세 스트림을 받아 도미넌스를 다시 계산해 거래소 메시지처럼 넘긴다
class DomFeed {
  constructor(key) { Object.assign(this, { key, want: new Map(), ws: null, opened: false, closed: false, streams: '', iv: null, kb: new Map(), tk: new Map(), fails: 0, retryT: null, emitT: null, last: new Map(), gen: 0 }); }
  set(map) { this.want = map; this.sync(); }
  async sync() {
    if (this.closed) return;
    const gen = ++this.gen;
    let meta;
    try { meta = await domMeta(); await domStables(); } catch (e) { console.warn(e); return this.retry(); }
    if (gen !== this.gen || this.closed) return;
    this.meta = meta;
    const w = [...this.want.values()], kl = w.find(a => a.kind === 'kline'), needT = w.some(a => a.kind !== 'kline');
    const iv = kl ? kl.iv : null, ss = [];
    for (const c of meta.comps) { const s = c.pair.toLowerCase(); if (iv) ss.push(`${s}@kline_${iv}`); if (needT) ss.push(`${s}@miniTicker`); }
    if (iv !== this.iv) { this.iv = iv; this.kb = new Map(); }
    const key = ss.join('/');
    if (key !== this.streams || !this.ws) { this.streams = key; this.open(); }
    // 시작 값: 캔들은 마지막 봉, 시세는 24시간 시세 (스트림이 오기 전에도 계산되게)
    if (iv) await Promise.all(meta.comps.map(c => domCompKlines(c.pair, iv, null).then(r => { const b = r.bars[r.bars.length - 1]; const o = this.kb.get(c.pair); if (b && (!o || o.t <= b.t)) this.kb.set(c.pair, b); }, () => {})));
    if (needT) try {
      const d = await getJSON(DOM_BN.map(h => `${h}/api/v3/ticker/24hr?${qs({ type: 'MINI', symbols: JSON.stringify(meta.comps.map(c => c.pair)) })}`));
      for (const x of d) if (!this.tk.has(x.symbol)) this.tk.set(x.symbol, { c: +x.lastPrice, o: +x.openPrice });
    } catch (e) { console.warn(e); }
    if (gen === this.gen) this.emit();
  }
  open() {
    this.dropWs();
    if (!this.streams || this.closed) return;
    WSM.status(this, this.opened ? 'reconnecting' : 'connecting');
    let ws;
    try { ws = new WebSocket('wss://stream.binance.com:9443/stream?streams=' + this.streams); } catch { this.fails++; return this.retry(); }
    this.ws = ws;
    ws.onopen = () => { this.fails = 0; this.opened = true; WSM.status(this, 'live'); };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      const d = m.data;
      if (!d) return;
      if (d.e === 'kline') { const k = d.k, o = this.kb.get(d.s); if (!o || o.t <= k.t) this.kb.set(d.s, { t: k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c }); }
      else if (d.e === '24hrMiniTicker') this.tk.set(d.s, { c: +d.c, o: +d.o });
      if (!this.emitT) this.emitT = setTimeout(() => { this.emitT = null; this.emit(); }, 300); // 한 번에 몰아서 계산
    };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.fails++; this.retry(); };
    ws.onerror = () => {};
  }
  emit() {
    const meta = this.meta, st = DOM.st;
    if (!meta || this.closed) return;
    const w = [...this.want.values()];
    if (this.iv && this.kb.size) { // 지금 봉: 가장 최근 봉 시각에 아직 새 봉이 안 온 코인은 마지막 종가로 채운다
      let t = 0;
      for (const b of this.kb.values()) if (b.t > t) t = b.t;
      const maps = meta.comps.map(c => { const b = this.kb.get(c.pair); return b ? new Map([[t, b.t === t ? b : { t, o: b.c, h: b.c, l: b.c, c: b.c }]]) : null; });
      for (const a of w) if (a.kind === 'kline' && DOM_DEF[a.native]) WSM.onEvent({ vk: 'cap:dom', native: a.native, kind: 'kline', iv: this.iv, bar: domBar(meta, st, a.native, t, maps) });
    }
    const tick = w.filter(a => (a.kind === 'ticker' || a.kind === 'mini' || a.kind === 'trade') && DOM_DEF[a.native]);
    if (tick.length && this.tk.size) {
      const now = new Map(), open = new Map(), t = Date.now();
      for (const [s, x] of this.tk) { now.set(s, x.c); open.set(s, x.o); }
      const vn = domVals(meta, st, now, t), vo = domVals(meta, st, open, t - DAY);
      for (const a of tick) {
        const c = domValue(meta, a.native, vn), o = domValue(meta, a.native, vo);
        if (!isFinite(c)) continue;
        if (a.kind === 'trade') { // 값이 바뀔 때만 체결처럼 넘긴다 (가격 알림·체결 목록)
          const prev = this.last.get(a.native);
          if (prev != null && Math.abs(prev - c) < 0.0005) continue;
          this.last.set(a.native, c);
          WSM.onEvent({ vk: 'cap:dom', native: a.native, kind: 'trade', T: t, p: +c.toFixed(3), q: 0, sell: prev != null && c < prev });
        } else WSM.onEvent({ vk: 'cap:dom', native: a.native, kind: a.kind, c, o, h: Math.max(c, o), l: Math.min(c, o), v: 0, q: 0 });
      }
    }
  }
  retry() {
    if (this.closed) return;
    WSM.status(this, this.opened ? 'reconnecting' : 'connecting');
    clearTimeout(this.retryT);
    this.retryT = setTimeout(() => { this.ws ? this.sync() : (this.streams ? this.open() : this.sync()); }, Math.min(15000, 800 * Math.pow(1.7, this.fails)));
  }
  dropWs() { if (this.ws) { const w = this.ws; this.ws = null; try { w.close(); } catch {} } }
  close() { this.closed = true; clearTimeout(this.retryT); clearTimeout(this.emitT); this.dropWs(); }
  kick() { if (!this.ws) { this.fails = 0; this.sync(); } }
}
VENUES['cap:dom'] = Object.assign(domVenue(), { key: 'cap:dom', label: '도미넌스 (계산)' });
