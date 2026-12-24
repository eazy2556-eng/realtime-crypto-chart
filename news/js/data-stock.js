// ───────── 주식 시세 (미국·한국): Yahoo Finance를 주식 중계 서버(Cloudflare Worker)로 받아 온다 ─────────
// 실시간 스트림이 없어서 장중에는 1분마다, 장 밖에서는 15분마다 새로 받는다. 한 번에 20종목씩 (Yahoo spark 제한)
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
// 차트 앱에서 열 종목 ID: 지수는 그 지수를 따라가는 선물, 주식은 차트 앱이 주식을 지원할 때만 (설정 chartStocks)
Stk.sid = sym => Mkt.IDX_CHART[sym] || (MB.CONFIG.chartStocks && !/^\^|=/.test(sym) ? Stk.mkOf(sym) + ':stock:' + sym : null);
Stk.remember = function (sym, ko, ex) { // 목록 밖 종목을 열었을 때
  if (Stk.by.has(sym)) return;
  const e = { sym, ko: ko || sym, mk: Stk.mkOf(sym), sec: '', sh: 0, al: [], dyn: true, ex: ex || '' };
  Stk.by.set(sym, e);
  Stk.extra[sym] = { ko: e.ko, ex: e.ex };
  const ks = Object.keys(Stk.extra); if (ks.length > 120) delete Stk.extra[ks[0]];
  store.set('stkExtra', Stk.extra);
};
const relayOk = () => !!MB.CONFIG.relay;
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
        if (!cl.length) { if (isN(prev)) Stk.q.set(s, { p: prev, prev, ch: 0, sp: [], t: 0 }); continue; }
        const price = cl[cl.length - 1];
        Stk.q.set(s, { p: price, prev, ch: prev ? (price / prev - 1) * 100 : NaN, sp: cl, t: x.timestamp && x.timestamp.length ? x.timestamp[x.timestamp.length - 1] * 1000 : 0 });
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
  setInterval(() => {
    if (document.hidden) return;
    const s = MB.Mkt.sessions(), now = Date.now();
    const every = st => st === 'open' ? 60000 : st === 'pre' || st === 'post' ? 3 * MIN : 15 * MIN;
    if (now - Stk.at.us >= every(s.us.st)) loadMk('us');
    if (now - Stk.at.kr >= every(s.kr.st)) loadMk('kr');
  }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - Math.min(Stk.at.us, Stk.at.kr) > 5 * MIN) Stk.reload(); });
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
