// ───────── 주식 시세 (미국·한국): Yahoo Finance를 주식 중계 서버(Cloudflare Worker)로 받아 온다 ─────────
// 전일 종가·스파크라인은 장중 1분마다, 장 밖에서는 15분마다 새로 받는다. 한 번에 20종목씩 (Yahoo spark 제한)
// 그 사이의 가격은 Yahoo 실시간 스트림(웹소켓)이 체결될 때마다 고친다 (맨 아래)
// 한국 종목·지수는 Yahoo가 20분 늦게 줘서, 장중의 지금 값은 네이버 금융에서 1초마다 받는다 (맨 아래 '한국 주식 실시간')
'use strict';
const Stk = MB.Stk = { list: [], by: new Map(), q: new Map(), meta: new Map(), at: { us: 0, kr: 0 }, err: '', busy: { us: false, kr: false }, extra: store.get('stkExtra', {}) };
Stk.mkOf = sym => /\.(KS|KQ)$/.test(sym) || /^\^K[SQ]/.test(sym) ? 'kr' : 'us';
(function init() {
  const add = (arr, mk) => { for (const [sym, ko, sec, sh, ...al] of arr) { const e = { sym, ko, mk, sec, sh, al, etf: sec === 'etf' }; Stk.list.push(e); Stk.by.set(sym, e); } };
  add(US_STOCKS, 'us'); add(KR_STOCKS, 'kr');
  // 지수·환율·원자재도 같은 방식으로 이름을 찾고 상세 화면을 연다 (시세는 data-market.js가 받는다)
  for (const [sym, name, grp] of Mkt.IDX) Stk.by.set(sym, { sym, ko: name, mk: grp === 'kr' ? 'kr' : 'us', sec: 'index', sh: 0, al: [], idx: true, grp });
  // 검색으로 열어 본 목록 밖 종목 (이름만 기억해 둔다)
  for (const sym in Stk.extra) if (!Stk.by.has(sym)) Stk.by.set(sym, Object.assign({ sym, mk: Stk.mkOf(sym), sec: '', sh: 0, al: [], dyn: true }, Stk.extra[sym]));
})();
Stk.info = sym => Stk.by.get(sym) || null;
Stk.name = sym => { const e = Stk.by.get(sym); return e ? e.ko : sym; };
Stk.code = sym => sym.replace(/\.(KS|KQ)$/, '').replace(/^\^/, '');
Stk.get = sym => Stk.q.get(sym) || null;
Stk.pct = sym => { const q = Stk.q.get(sym); return q ? q.ch : NaN; };
// Yahoo가 밝힌 거래소별 시세 늦기(분). 0 = 실시간, null = 안내에 없음 (help.yahoo.com 'Exchanges and data providers', 2026-12 확인)
const YH_DELAY = { '^GSPC': 0, '^DJI': 0, '^IXIC': 0, '^NDX': 0, '^SOX': 0, '^VIX': 15, '^TNX': 15, '^N225': 30, '^HSI': 15, '000001.SS': 30, 'GC=F': 30, 'CL=F': 30, 'DX-Y.NYB': 30 };
Stk.delayMin = function (sym) {
  if (/\.(KS|KQ)$|^\^K[SQ]/.test(sym)) return 20;
  if (/=X$/.test(sym)) return 0;
  if (sym in YH_DELAY) return YH_DELAY[sym];
  return /^\^|=F$|\.[A-Z]{1,3}$/.test(sym) ? null : 0; // 그 밖의 지수·선물·다른 나라 종목은 모른다. 나머지는 미국 주식·ETF
};
Stk.delayText = function (sym) {
  if (krCode(sym)) return Stk.krLive() ? '네이버 금융 실시간 시세' : '장중에는 네이버 금융 실시간 시세 · 지금은 Yahoo 값(20분 지연)';
  const d = Stk.delayMin(sym);
  return d === 0 ? 'Yahoo 실시간 시세 (2~3초 늦음)' : d ? `Yahoo 시세 · ${d}분 지연` : 'Yahoo 시세 (늦을 수 있어요)';
};
Stk.fmt = function (sym, p) {
  if (!isN(p)) return '—';
  const e = Stk.by.get(sym);
  if (sym === '^TNX') return p.toFixed(3) + '%';
  if ((e && e.idx) || /^\^|=X$|=F$/.test(sym)) return fmtNum(p, p < 20 ? 3 : 2);
  if (Stk.mkOf(sym) === 'kr') return Math.round(p).toLocaleString('ko-KR') + '원';
  return '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(p) < 1 ? 4 : 2 }); // 주식은 소수 둘째 자리까지 (1달러 밑은 넷째 자리까지)
};
const EX_KO = { NMS: '나스닥', NGM: '나스닥', NCM: '나스닥', NYQ: '뉴욕증권거래소', ASE: 'NYSE American', PCX: 'NYSE Arca', BTS: 'Cboe', KSC: '코스피', KOE: '코스닥', CCY: '외환', CMX: '뉴욕상품거래소', NYM: '뉴욕상업거래소' };
const IDX_GRP = { kr: '한국 지수', us: '미국 지수', world: '해외 지수', fx: '환율·금리', cm: '원자재' };
Stk.exName = function (sym) {
  const e = Stk.by.get(sym), m = Stk.meta.get(sym);
  if (e && e.idx) return IDX_GRP[e.grp] || '지수';
  if (/\.KS$/.test(sym)) return '코스피';
  if (/\.KQ$/.test(sym)) return '코스닥';
  if (m) return EX_KO[m.exchangeName] || m.fullExchangeName || '미국 주식';
  return (e && e.ex) || '미국 주식';
};
// 칸 크기·큰 종목순에 쓰는 어림 시가총액 (주식 수 어림값 × 현재가). 화면에 숫자로 보여 주지 않는다
Stk.weight = sym => { const e = Stk.by.get(sym), q = Stk.q.get(sym); return e && e.sh > 0 && q ? e.sh * q.p : 0; };
// 차트 앱에서 열 종목 ID. 차트 앱이 주식을 열 수 있으면(설정 chartStocks) 주식·지수·환율을 그 종목 그대로 연다: us:stock:AAPL, kr:stock:005930.KS, kr:stock:^KS11
// (기호 모양은 차트 앱의 SID_RE와 같아야 한다.) 열 수 없으면 S&P 500·나스닥만 그 지수를 따라가는 선물로 대신한다
Stk.sid = sym => MB.CONFIG.chartStocks && /^\^?[A-Z0-9][A-Z0-9.=-]{0,19}$/.test(sym) ? Stk.mkOf(sym) + ':stock:' + sym : (Mkt.IDX_CHART[sym] || null);
Stk.remember = function (sym, ko, ex) { // 목록 밖 종목을 열었을 때
  if (Stk.by.has(sym)) return;
  const e = { sym, ko: ko || sym, mk: Stk.mkOf(sym), sec: '', sh: 0, al: [], dyn: true, ex: ex || '' };
  Stk.by.set(sym, e);
  Stk.extra[sym] = { ko: e.ko, ex: e.ex };
  const ks = Object.keys(Stk.extra); if (ks.length > 120) delete Stk.extra[ks[0]];
  store.set('stkExtra', Stk.extra);
  liveSync();
};
const relayOk = () => !!MB.CONFIG.relay;
// 받아 온 값으로 바꿀 때 스트림으로 온 가격을 그대로 두는 경우:
//  · 방금(30초 안) 온 가격 — 받아 온 값이 몇 초 더 늦다
//  · 장이 끝난 뒤 Yahoo가 다시 알려 준 정규장 종가(마지막 봉과 같거나 뒤의 시각) — 받아 온 봉의 종가는 마감 동시호가가 빠져 조금 다를 때가 있다
//  · 한국 종목: 네이버에서 실시간으로 받고 있는 동안 — Yahoo 값은 20분 늦다
Stk.merge = function (sym, nq) {
  const o = Stk.q.get(sym);
  if (!o || !o.lr || !isN(o.p)) return nq;
  if (Date.now() - o.lr > 30000 && !(o.kl && Stk.krLive()) && !(o.lt >= (nq.t || 0) && MB.Mkt.sessions()[Stk.mkOf(sym)].st !== 'open')) return nq;
  nq.p = o.p; nq.lt = o.lt; nq.lr = o.lr; nq.kl = o.kl;
  if (isN(nq.prev) && nq.prev) nq.ch = (nq.p / nq.prev - 1) * 100;
  if (nq.sp && nq.sp.length) nq.sp[nq.sp.length - 1] = nq.p;
  return nq;
};
async function loadSyms(syms) {
  const parts = [];
  for (let i = 0; i < syms.length; i += 20) parts.push(syms.slice(i, i + 20));
  let ok = 0;
  // 세 묶음씩 나란히 받는다 (중계 서버에 한꺼번에 몰리지 않게)
  for (let i = 0; i < parts.length; i += 3) await Promise.all(parts.slice(i, i + 3).map(async p => {
    try {
      const d = await getJson(`${MB.CONFIG.relay}/v8/finance/spark?symbols=${encodeURIComponent(p.join(','))}&range=1d&interval=5m`, 20000);
      for (const s of p) {
        const x = d && d[s];
        if (!x || !Array.isArray(x.close)) continue;
        const cl = x.close.filter(isN), prev = isN(x.chartPreviousClose) ? x.chartPreviousClose : x.previousClose;
        // 장이 막 열려 아직 봉이 없을 때: 전일 종가를 지금 값(0%)으로 두었다가 첫 봉이 오면 바뀐다
        if (!cl.length) { if (isN(prev)) Stk.q.set(s, Stk.merge(s, { p: prev, prev, ch: 0, sp: [], t: 0 })); continue; }
        const price = cl[cl.length - 1];
        Stk.q.set(s, Stk.merge(s, { p: price, prev, ch: prev ? (price / prev - 1) * 100 : NaN, sp: cl, t: x.timestamp && x.timestamp.length ? x.timestamp[x.timestamp.length - 1] * 1000 : 0 }));
      }
      ok++;
    } catch (e) { Stk.err = String(e.message || e); }
  }));
  if (ok) Stk.err = '';
  return ok;
}
Stk.loadSyms = async syms => { if (!relayOk() || !syms.length) return; await loadSyms(syms); bus.emit('stk'); };
async function loadMk(mk) {
  if (!relayOk() || Stk.busy[mk]) return;
  Stk.busy[mk] = true;
  try {
    const watched = [...MB.User.allWatched()].filter(id => id.startsWith('s:')).map(id => id.slice(2)).filter(s => Stk.mkOf(s) === mk && !(Stk.by.get(s) && Stk.by.get(s).idx));
    const syms = [...new Set(Stk.list.filter(e => e.mk === mk).map(e => e.sym).concat(watched))];
    if (await loadSyms(syms)) Stk.at[mk] = Date.now();
  } finally { Stk.busy[mk] = false; }
  bus.emit('stk');
}
Stk.reload = () => Promise.all([loadMk('us'), loadMk('kr')]);
// 차트·상세용: 봉과 종목 정보(52주 범위·거래량·장 시간)
Stk.chart = async function (sym, range, interval) {
  const d = await getJson(`${MB.CONFIG.relay}/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`, 20000);
  const r = d && d.chart && d.chart.result && d.chart.result[0];
  if (!r || !r.meta) throw new Error((d && d.chart && d.chart.error && d.chart.error.description) || '시세를 받지 못했어요');
  Stk.meta.set(sym, r.meta);
  const t = r.timestamp || [], q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {}, bars = [];
  for (let i = 0; i < t.length; i++) {
    const o = q.open && q.open[i], h = q.high && q.high[i], l = q.low && q.low[i], c = q.close && q.close[i];
    if (!isN(o) || !isN(h) || !isN(l) || !isN(c)) continue;
    const b = { t: t[i] * 1000, o, h, l, c, v: (q.volume && q.volume[i]) || 0 }, last = bars[bars.length - 1];
    if (last && b.t <= last.t) { if (b.t === last.t) bars[bars.length - 1] = b; continue; }
    bars.push(b);
  }
  return { meta: r.meta, bars };
};
// 이름·기호로 찾기 (목록 밖 종목). Yahoo 검색은 영어·숫자만 받는다
const US_EX = new Set(['NMS', 'NYQ', 'NGM', 'NCM', 'ASE', 'PCX', 'BTS']), KR_EX = new Set(['KSC', 'KOE']);
Stk.canSearch = q => relayOk() && /^[A-Za-z0-9 .&'-]{2,30}$/.test(q.trim());
Stk.search = async function (q) {
  q = q.trim();
  if (!Stk.canSearch(q)) return [];
  try {
    const d = await getJson(`${MB.CONFIG.relay}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`, 12000);
    return (d.quotes || []).filter(x => x.symbol && ['EQUITY', 'ETF'].includes(x.quoteType) && (US_EX.has(x.exchange) || KR_EX.has(x.exchange)))
      .map(x => ({ sym: x.symbol, name: x.shortname || x.longname || x.symbol, ex: EX_KO[x.exchange] || x.exchDisp || '', type: x.quoteType }));
  } catch { return []; }
};
Stk.start = function () {
  if (!relayOk()) return;
  Stk.reload();
  liveOpen();
  krPoll();
  bus.on('watch', liveSync);
  setInterval(() => {
    if (document.hidden) return;
    const s = MB.Mkt.sessions(), now = Date.now();
    const every = st => st === 'open' ? 60000 : st === 'pre' || st === 'post' ? 3 * MIN : 15 * MIN;
    if (now - Stk.at.us >= every(s.us.st)) loadMk('us');
    if (now - Stk.at.kr >= every(s.kr.st)) loadMk('kr');
    if (LIVE.ok && now - LIVE.at > 3 * MIN && (s.us.st === 'open' || s.kr.st === 'open')) { liveStop(); liveOpen(); } // 장중인데 스트림이 조용하면 다시 연결한다
  }, 20000);
  document.addEventListener('visibilitychange', () => {
    clearTimeout(LIVE.hideT);
    if (document.hidden) { LIVE.hideT = setTimeout(liveStop, MIN); return; } // 가려 둔 화면에서는 받지 않는다
    if (!LIVE.ws) { LIVE.fails = 0; liveOpen(); }
    krPoll();
    if (Date.now() - Math.min(Stk.at.us, Stk.at.kr) > 5 * MIN) Stk.reload();
  });
};

// ───────── Yahoo 실시간 스트림 ─────────
// 체결될 때마다 Yahoo가 가격과 시각을 밀어 준다. 웹소켓이라 브라우저에서 바로 연결한다 (중계 서버를 거치지 않는다. 차트 앱의 주식 차트와 같은 방식)
// 메시지 하나 = { message: base64로 싼 protobuf(PricingData) }. 쓰는 칸: 1 기호, 2 가격(float), 3 시각(ms), 7 장 구분(0 장 전 · 1 정규장 · 2 장 후)
// 아는 종목·지수를 모두 구독해 두고 정규장 값만 쓴다. 연결이 안 되면 위의 주기적 받기만으로 돈다
const LIVE = Stk.live = { ws: null, ok: false, at: 0, n: 0, fails: 0, timer: null, hideT: null, subs: new Set(), dirty: false };
const LIVE_URL = 'wss://streamer.finance.yahoo.com/?version=2';
function liveDecode(b64) {
  const bin = atob(b64), n = bin.length, u = new Uint8Array(n);
  for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
  const dv = new DataView(u.buffer), o = { id: '', p: NaN, t: 0, mh: -1 };
  let i = 0;
  const num = () => { let r = 0, m = 1, b; do { b = u[i++]; r += (b & 127) * m; m *= 128; } while (b & 128 && i < n); return r; }; // varint. 시각이 2^32을 넘어서 비트 연산으로 합치지 않는다
  while (i < n) {
    const tag = num(), f = Math.floor(tag / 8), wt = tag % 8;
    if (wt === 0) { const v = num(); if (f === 3) o.t = v % 2 ? -(v + 1) / 2 : v / 2; else if (f === 7) o.mh = v; }
    else if (wt === 5) { if (f === 2 && i + 4 <= n) o.p = dv.getFloat32(i, true); i += 4; }
    else if (wt === 1) i += 8;
    else if (wt === 2) { const len = num(); if (f === 1) o.id = bin.substr(i, len); i += len; }
    else break;
  }
  return o;
}
const livePaint = throttle(() => { if (!document.hidden) { MB.paintLive(); bus.emit('stk:live'); } }, 500);
function liveTick(x) {
  if (x.mh !== 1) return; // 정규장 값만 쓴다 (장 전·후 거래 제외)
  const q = Stk.q.get(x.id);
  if (!q || !isN(x.p) || x.t < (q.lt || q.t || 0)) return; // 모르는 종목이거나 이미 아는 값보다 지난 것
  const p = +x.p.toPrecision(7); // float32(유효 숫자 7자리)로 와서 끝자리에 붙는 잡값을 버린다
  q.lt = x.t; q.lr = Date.now(); LIVE.n++;
  if (p === q.p) return;
  q.p = p;
  if (isN(q.prev) && q.prev) q.ch = (p / q.prev - 1) * 100;
  if (q.sp && q.sp.length) q.sp[q.sp.length - 1] = p;
  LIVE.dirty = true; // 히트맵 색·순위처럼 다시 그려야 하는 것은 화면이 15초마다 본다
  livePaint();
}
function liveSyms() {
  const out = new Set(Stk.by.keys());
  for (const id of MB.User.allWatched()) if (id.startsWith('s:')) out.add(id.slice(2));
  return [...out].filter(s => /^\^?[A-Z0-9][A-Z0-9.=-]{0,19}$/.test(s));
}
function liveSync() { // 구독 종목을 지금 아는 종목에 맞춘다 (달라진 것만 보낸다)
  const ws = LIVE.ws;
  if (!ws || ws.readyState !== 1) return;
  const want = new Set(liveSyms()), add = [...want].filter(s => !LIVE.subs.has(s)), del = [...LIVE.subs].filter(s => !want.has(s));
  try {
    if (add.length) ws.send(JSON.stringify({ subscribe: add }));
    if (del.length) ws.send(JSON.stringify({ unsubscribe: del }));
    LIVE.subs = want;
  } catch {}
}
function liveOpen() {
  clearTimeout(LIVE.timer);
  if (LIVE.ws || document.hidden || !relayOk()) return;
  let ws;
  try { ws = new WebSocket(LIVE_URL); } catch { return liveRetry(); }
  LIVE.ws = ws; LIVE.subs = new Set();
  ws.onopen = () => { if (LIVE.ws !== ws) return; LIVE.fails = 0; LIVE.ok = true; LIVE.at = Date.now(); liveSync(); bus.emit('stk:conn'); };
  ws.onmessage = ev => {
    if (LIVE.ws !== ws || typeof ev.data !== 'string') return;
    LIVE.at = Date.now();
    let x;
    try { x = liveDecode(ev.data[0] === '{' ? JSON.parse(ev.data).message : ev.data); } catch { return; }
    if (x.id && x.t > 0) liveTick(x);
  };
  ws.onclose = () => { if (LIVE.ws !== ws) return; LIVE.ws = null; LIVE.ok = false; bus.emit('stk:conn'); liveRetry(); };
}
function liveRetry() { clearTimeout(LIVE.timer); LIVE.timer = setTimeout(liveOpen, Math.min(60000, 2000 * 2 ** LIVE.fails++)); }
function liveStop() { clearTimeout(LIVE.timer); const ws = LIVE.ws; LIVE.ws = null; LIVE.ok = false; LIVE.subs = new Set(); if (ws) try { ws.close(); } catch {} bus.emit('stk:conn'); }

// ───────── 한국 주식 실시간 (네이버 금융) ─────────
// Yahoo는 한국 시세를 20분 늦게 준다. 그래서 한국 종목·지수의 지금 값은 네이버 금융에서 받는다 (주식 중계 서버의 kr/quote. 한 번에 100종목).
// 평일 장 시간에, 화면이 보이는 동안 1초마다 받아 위의 실시간 값과 같은 길(liveTick)로 넣는다 (가려 둔 화면에서는 받지 않는다. 중계 서버의 하루 요청 한도를 아낀다). 오늘 정규장(09:00~15:30) 체결만 쓰고 시간외 값은 버린다.
// 네이버를 못 받으면 Yahoo 값(20분 지연)으로 돈다. 차트 앱의 주식 차트(src/j5d_stock.js)와 같은 방식이다
const KR = Stk.kr = { ok: 0, day: 0, fresh: false, fails: 0, timer: null, busy: false };
const KR_NV_IDX = { '^KS11': 'KOSPI', '^KQ11': 'KOSDAQ', '^KS200': 'KPI200' }, KST = 9 * HOUR;
const krCode = s => KR_NV_IDX[s] || (/^[0-9][0-9A-Z]{5}\.(KS|KQ)$/.test(s) ? s.slice(0, 6) : null); // 네이버 종목 코드 (한국 종목이 아니면 null)
const krParts = ms => { const d = new Date(ms + KST); return { day: d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(), hm: d.getUTCHours() * 100 + d.getUTCMinutes(), wd: d.getUTCDay() }; }; // 한국 시간의 날짜·시각(HHmm)·요일
const krEnd = s => KR_NV_IDX[s] ? 1535 : 1530; // 정규장 끝: 종목은 15:30 마감 동시호가 체결까지, 지수는 마지막 값이 15:30을 조금 넘겨서 나온다
const krInSession = (ms, s) => { const hm = krParts(ms).hm; return hm >= 900 && hm <= krEnd(s); };
const krWindow = ms => { const p = krParts(ms); return p.wd >= 1 && p.wd <= 5 && p.hm >= 900 && p.hm <= 1536; }; // 네이버에 물어볼 시간인가 (평일 장 시간)
const krOpenMs = ms => Math.floor((ms + KST) / DAY) * DAY - KST + 9 * HOUR; // 그날 09:00(한국 시간)
const krStamp = ms => { const p = krParts(ms); return String(p.day) + String(p.hm).padStart(4, '0'); };
Stk.krLive = () => { const now = Date.now(); return KR.day === krParts(now).day && now - KR.ok < 90000 && krWindow(now); }; // 오늘 장이 열렸고 네이버 값이 들어오고 있나
async function krPoll() {
  clearTimeout(KR.timer);
  if (KR.busy) return;
  let ok = true;
  const was = Stk.krLive(), began = Date.now();
  if (!document.hidden && relayOk() && krWindow(Date.now())) {
    KR.busy = true;
    try {
      const codes = new Map();
      for (const s of liveSyms()) { const c = krCode(s); if (c) codes.set(c, s); }
      const keys = [...codes.keys()];
      let newest = 0, at = 0;
      for (let i = 0; i < keys.length; i += 100) {
        const j = await getJson(`${MB.CONFIG.relay}/kr/quote?codes=${keys.slice(i, i + 100).join(',')}`, 10000);
        if (!j || !j.q) throw new Error((j && j.error) || '한국 시세를 받지 못했어요');
        at = j.at || Date.now();
        const day = krParts(at).day;
        for (const [c, v] of Object.entries(j.q)) {
          const s = codes.get(c), t = v[6];
          if (t > newest) newest = t; // 지수까지 통틀어 가장 최근 체결 시각
          if (!s || !t || krParts(t).day !== day || !krInSession(t, s)) continue; // 오늘 정규장 체결만 쓴다
          let q = Stk.q.get(s);
          if (!q) { if (!isN(v[1])) continue; q = { p: v[1], prev: v[1], ch: 0, sp: [], t: 0 }; Stk.q.set(s, q); if (KR_NV_IDX[s]) Mkt.idx[s] = q; } // Yahoo 값을 아직 못 받은 종목
          if (!isN(q.prev) && isN(v[1])) q.prev = v[1];
          liveTick({ id: s, p: v[0], t, mh: 1 });
          q.kl = Date.now();
        }
      }
      KR.ok = Date.now(); KR.fails = 0;
      KR.fresh = at - newest < 2 * MIN && krInSession(newest, '^KS11'); // 방금 체결이 있었나 (서버 시각으로 견준다)
      if (KR.fresh) KR.day = krParts(at).day; // 오늘 장이 열렸다 (휴장일에는 체결이 없어 여기로 오지 않는다)
    } catch (e) { ok = false; KR.fails++; }
    KR.busy = false;
  }
  if (was !== Stk.krLive()) bus.emit('stk:conn');
  const now = Date.now(), today = KR.day === krParts(now).day;
  KR.timer = setTimeout(krPoll, !krWindow(now) || document.hidden ? 30000 : !ok ? Math.min(5 * MIN, 15000 * 2 ** (KR.fails - 1)) : KR.fresh ? Math.max(250, 1000 - (now - began)) : today ? 5000 : krParts(now).hm < 910 ? 20000 : 5 * MIN); // 체결이 이어지는 동안은 1초마다(받는 데 걸린 시간은 뺀다), 마감 동시호가처럼 잠깐 조용할 때는 5초, 휴장일(오늘 체결이 없음)에는 5분마다
}
// 한국 종목 차트: 오늘 봉을 네이버 1분봉으로 덮는다 (Yahoo 봉은 20분 늦고 15시 이후가 없다). 5분·15분·1시간 봉은 오늘 것을 통째로, 일봉은 오늘 것만
Stk.krBars = async function (sym, iv, bars) {
  const c = krCode(sym), now = Date.now(), t0 = krOpenMs(now), ms = { '5m': 5 * MIN, '15m': 15 * MIN, '60m': HOUR, '1d': 0 }[iv];
  if (!c || !relayOk() || ms === undefined || now < t0 || krParts(now).wd % 6 === 0) return bars;
  try {
    const j = await getJson(`${MB.CONFIG.relay}/kr/min?code=${c}&from=${krStamp(t0)}&to=${krStamp(Math.min(now, t0 + 6.6 * HOUR) + MIN)}`, 10000), end = krEnd(sym), add = [];
    for (const [k, o, h, l, cl, v] of (j && j.b) || []) {
      const hm = k % 10000;
      if (hm < 900 || hm > end) continue;
      const t = t0 + ((Math.floor(hm / 100) - 9) * 60 + hm % 100) * MIN, bt = ms ? t0 + Math.floor((t - t0) / ms) * ms : t0, b = add[add.length - 1];
      if (b && b.t === bt) { if (h > b.h) b.h = h; if (l < b.l) b.l = l; b.c = cl; b.v += v; }
      else add.push({ t: bt, o, h, l, c: cl, v });
    }
    if (!add.length) return bars;
    if (ms) return bars.filter(b => b.t < t0).concat(add);
    const last = bars[bars.length - 1], same = last && krParts(last.t).day === krParts(t0).day;
    return (same ? bars.slice(0, -1) : bars).concat([Object.assign(add[0], { t: same ? last.t : t0 })]);
  } catch { return bars; }
};

// ───────── 코인과 주식을 한 가지 방식으로 다루기 ─────────
// 자산 ID: 코인은 기호 그대로('BTC'), 주식·지수는 's:' + Yahoo 기호('s:AAPL', 's:005930.KS', 's:^KS11')
const A = MB.A = {
  isStock: id => typeof id === 'string' && id.startsWith('s:'),
  sym: id => A.isStock(id) ? id.slice(2) : id,
  name: id => A.isStock(id) ? Stk.name(id.slice(2)) : Mkt.koName(id),
  code: id => A.isStock(id) ? Stk.code(id.slice(2)) : id,
  pct: id => A.isStock(id) ? Stk.pct(id.slice(2)) : Mkt.pct(id),
  has: id => A.isStock(id) ? !!Stk.get(id.slice(2)) : !!Mkt.get(id),
  price(id) { if (A.isStock(id)) { const q = Stk.get(id.slice(2)); return q ? Stk.fmt(id.slice(2), q.p) : ''; } const t = Mkt.get(id); return t ? '$' + fmtPrice(t.c) : ''; },
  href: id => A.isStock(id) ? '#/stock/' + encodeURIComponent(id.slice(2)) : '#/coin/' + encodeURIComponent(id),
  chart: id => A.isStock(id) ? Stk.sid(id.slice(2)) : Mkt.sid(id),
  known: id => A.isStock(id) ? true : (!Mkt.syms.size || Mkt.syms.has(id)),
};
// 기사 꼬리표에 쓰는 이름 (코인은 뉴스 사전의 이름을 먼저 쓴다)
MB.aName = id => A.isStock(id) ? Stk.name(id.slice(2)) : MB.coinName(id);
