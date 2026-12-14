// ───────── 미국·한국 주식 (Yahoo Finance 시세) ─────────
// 종목 ID = '나라:stock:Yahoo 기호'  예) us:stock:AAPL, us:stock:^GSPC, kr:stock:005930.KS
// Yahoo는 브라우저에서 바로 부를 수 없어서(CORS) Cloudflare Worker 중계 서버(proxy/worker.js)를 거친다.
// 주식은 공개 실시간 스트림이 없어서 장중에는 5초마다 새로 받는다. 정규장 시세만 쓴다 (장 전·후 거래 제외)
const ST_PROXY = 'https://stock-proxy.stock-proxy.workers.dev';
// 종목 검색에 처음부터 보이는 종목: [Yahoo 기호, 이름, 거래소]
const ST_LIST = {
  us: [
    ['^GSPC', 'S&P 500', '지수'], ['^IXIC', '나스닥 종합', '지수'], ['^NDX', '나스닥 100', '지수'], ['^DJI', '다우존스', '지수'], ['^SOX', '필라델피아 반도체', '지수'], ['^VIX', 'VIX 변동성', '지수'],
  ['AAPL', '애플', 'NASDAQ'], ['MSFT', '마이크로소프트', 'NASDAQ'], ['NVDA', '엔비디아', 'NASDAQ'], ['AMZN', '아마존', 'NASDAQ'], ['GOOGL', '알파벳(구글)', 'NASDAQ'], ['META', '메타', 'NASDAQ'],
  ['TSLA', '테슬라', 'NASDAQ'], ['AVGO', '브로드컴', 'NASDAQ'], ['AMD', 'AMD', 'NASDAQ'], ['NFLX', '넷플릭스', 'NASDAQ'], ['PLTR', '팔란티어', 'NASDAQ'], ['COIN', '코인베이스', 'NASDAQ'],
  ['MSTR', '스트래티지(마이크로스트래티지)', 'NASDAQ'], ['INTC', '인텔', 'NASDAQ'], ['TSM', 'TSMC', 'NYSE'], ['ORCL', '오라클', 'NYSE'], ['CRM', '세일즈포스', 'NYSE'], ['ADBE', '어도비', 'NASDAQ'],
  ['QCOM', '퀄컴', 'NASDAQ'], ['MU', '마이크론', 'NASDAQ'], ['ARM', 'ARM', 'NASDAQ'], ['SMCI', '슈퍼마이크로', 'NASDAQ'], ['IONQ', '아이온큐', 'NYSE'], ['HOOD', '로빈후드', 'NASDAQ'],
  ['JPM', 'JP모건', 'NYSE'], ['V', '비자', 'NYSE'], ['MA', '마스터카드', 'NYSE'], ['BRK-B', '버크셔 해서웨이 B', 'NYSE'], ['WMT', '월마트', 'NASDAQ'], ['KO', '코카콜라', 'NYSE'],
  ['DIS', '디즈니', 'NYSE'], ['NKE', '나이키', 'NYSE'], ['UBER', '우버', 'NYSE'], ['BABA', '알리바바', 'NYSE'], ['LLY', '일라이 릴리', 'NYSE'], ['NVO', '노보 노디스크', 'NYSE'],
  ['SPY', 'SPDR S&P 500 ETF', 'NYSE'], ['QQQ', '인베스코 나스닥 100 ETF', 'NASDAQ'], ['TQQQ', '나스닥 100 3배 ETF', 'NASDAQ'], ['SQQQ', '나스닥 100 -3배 ETF', 'NASDAQ'],
  ['SOXL', '반도체 3배 ETF', 'NYSE'], ['IWM', '러셀 2000 ETF', 'NYSE'], ['DIA', '다우 ETF', 'NYSE'], ['GLD', '금 ETF', 'NYSE'], ['SCHD', '슈왑 배당 ETF', 'NYSE'], ['IBIT', '블랙록 비트코인 ETF', 'NASDAQ'],
  ],
  kr: [
    ['^KS11', '코스피', '지수'], ['^KQ11', '코스닥', '지수'], ['^KS200', '코스피 200', '지수'],
  ['005930.KS', '삼성전자', 'KOSPI'], ['000660.KS', 'SK하이닉스', 'KOSPI'], ['373220.KS', 'LG에너지솔루션', 'KOSPI'], ['207940.KS', '삼성바이오로직스', 'KOSPI'], ['005380.KS', '현대차', 'KOSPI'],
  ['000270.KS', '기아', 'KOSPI'], ['068270.KS', '셀트리온', 'KOSPI'], ['035420.KS', 'NAVER', 'KOSPI'], ['035720.KS', '카카오', 'KOSPI'], ['005490.KS', 'POSCO홀딩스', 'KOSPI'],
  ['051910.KS', 'LG화학', 'KOSPI'], ['006400.KS', '삼성SDI', 'KOSPI'], ['105560.KS', 'KB금융', 'KOSPI'], ['055550.KS', '신한지주', 'KOSPI'], ['012330.KS', '현대모비스', 'KOSPI'],
  ['028260.KS', '삼성물산', 'KOSPI'], ['066570.KS', 'LG전자', 'KOSPI'], ['003670.KS', '포스코퓨처엠', 'KOSPI'], ['096770.KS', 'SK이노베이션', 'KOSPI'], ['034020.KS', '두산에너빌리티', 'KOSPI'],
  ['012450.KS', '한화에어로스페이스', 'KOSPI'], ['329180.KS', 'HD현대중공업', 'KOSPI'], ['009540.KS', 'HD한국조선해양', 'KOSPI'], ['042660.KS', '한화오션', 'KOSPI'], ['010130.KS', '고려아연', 'KOSPI'],
  ['042700.KS', '한미반도체', 'KOSPI'], ['017670.KS', 'SK텔레콤', 'KOSPI'], ['030200.KS', 'KT', 'KOSPI'], ['032830.KS', '삼성생명', 'KOSPI'], ['086790.KS', '하나금융지주', 'KOSPI'],
  ['316140.KS', '우리금융지주', 'KOSPI'], ['323410.KS', '카카오뱅크', 'KOSPI'], ['377300.KS', '카카오페이', 'KOSPI'], ['352820.KS', '하이브', 'KOSPI'], ['011200.KS', 'HMM', 'KOSPI'],
  ['003550.KS', 'LG', 'KOSPI'], ['034730.KS', 'SK', 'KOSPI'], ['018260.KS', '삼성에스디에스', 'KOSPI'], ['009150.KS', '삼성전기', 'KOSPI'], ['010950.KS', 'S-Oil', 'KOSPI'],
  ['015760.KS', '한국전력', 'KOSPI'], ['033780.KS', 'KT&G', 'KOSPI'], ['251270.KS', '넷마블', 'KOSPI'], ['036570.KS', '엔씨소프트', 'KOSPI'], ['259960.KS', '크래프톤', 'KOSPI'],
  ['047810.KS', '한국항공우주', 'KOSPI'], ['064350.KS', '현대로템', 'KOSPI'], ['000810.KS', '삼성화재', 'KOSPI'],
  ['247540.KQ', '에코프로비엠', 'KOSDAQ'], ['086520.KQ', '에코프로', 'KOSDAQ'], ['196170.KQ', '알테오젠', 'KOSDAQ'], ['028300.KQ', 'HLB', 'KOSDAQ'], ['263750.KQ', '펄어비스', 'KOSDAQ'],
  ['293490.KQ', '카카오게임즈', 'KOSDAQ'], ['041510.KQ', '에스엠', 'KOSDAQ'], ['035900.KQ', 'JYP Ent.', 'KOSDAQ'], ['122870.KQ', '와이지엔터테인먼트', 'KOSDAQ'], ['058470.KQ', '리노공업', 'KOSDAQ'],
  ['039030.KQ', '이오테크닉스', 'KOSDAQ'], ['240810.KQ', '원익IPS', 'KOSDAQ'], ['357780.KQ', '솔브레인', 'KOSDAQ'], ['145020.KQ', '휴젤', 'KOSDAQ'], ['214150.KQ', '클래시스', 'KOSDAQ'],
  ['069500.KS', 'KODEX 200', 'ETF'], ['122630.KS', 'KODEX 레버리지', 'ETF'], ['114800.KS', 'KODEX 인버스', 'ETF'], ['252670.KS', 'KODEX 200선물인버스2X', 'ETF'],
  ['229200.KS', 'KODEX 코스닥150', 'ETF'], ['233740.KS', 'KODEX 코스닥150레버리지', 'ETF'], ['360750.KS', 'TIGER 미국S&P500', 'ETF'], ['133690.KS', 'TIGER 미국나스닥100', 'ETF'],
  ],
};
const ST_INFO = new Map(); // 기호 → { name, ex }
for (const mk of ['us', 'kr']) for (const [s, name, ex] of ST_LIST[mk]) ST_INFO.set(s, { name, ex });
const ST_SAVED_KEY = 'stNames.v1'; // 검색으로 연 종목 이름 (목록에 없는 종목)
const stSaved = (() => { try { const o = JSON.parse(localStorage.getItem(ST_SAVED_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } })();
for (const [s, x] of Object.entries(stSaved)) if (!ST_INFO.has(s) && x && typeof x.name === 'string') ST_INFO.set(s, { name: x.name.slice(0, 40), ex: String(x.ex || '').slice(0, 20) });
function stRemember(s, name, ex) {
  if (ST_INFO.has(s) || !name) return;
  ST_INFO.set(s, { name, ex }); stSaved[s] = { name, ex };
  const ks = Object.keys(stSaved);
  if (ks.length > 300) delete stSaved[ks[0]];
  try { localStorage.setItem(ST_SAVED_KEY, JSON.stringify(stSaved)); } catch {}
}
const stMk = s => /\.(KS|KQ)$/.test(s) || /^\^(KS|KQ)/.test(s) ? 'kr' : 'us';
const stIdx = s => s.startsWith('^');
const stCode = s => s.replace(/\.(KS|KQ)$/, '');
const stNorm = s => String(s).toUpperCase().replace(/[\s/\-_.]/g, '');
// 화면 이름: 미국 종목은 기호(AAPL), 한국 종목과 지수는 이름(삼성전자, S&P 500)
function stDisp(s) {
  const x = ST_INFO.get(s);
  if (x && (stIdx(s) || stMk(s) === 'kr')) return x.name;
  return stMk(s) === 'kr' ? stCode(s) : s;
}
const stKeys = s => { const x = ST_INFO.get(s); return [stNorm(stCode(s)), stNorm(s.replace(/^\^/, '')), x ? stNorm(x.name) : ''].filter(Boolean); };
function stPrec(s, m) { // 한국 주식·ETF는 원 단위, 지수와 미국 종목은 Yahoo가 알려 준 자릿수(보통 2)
  if (stMk(s) === 'kr' && !stIdx(s)) return 0;
  const h = m && m.priceHint;
  return Number.isInteger(h) && h >= 0 && h <= 6 ? h : 2;
}
const ST_TV_IDX = { '^GSPC': 'SP:SPX', '^IXIC': 'NASDAQ:IXIC', '^NDX': 'NASDAQ:NDX', '^DJI': 'DJ:DJI', '^SOX': 'NASDAQ:SOX', '^VIX': 'CBOE:VIX', '^KS11': 'KRX:KOSPI', '^KQ11': 'KRX:KOSDAQ', '^KS200': 'KRX:KOSPI200' };
function stTv(s) { // 워터마크에 쓰는 거래소:기호
  if (ST_TV_IDX[s]) return ST_TV_IDX[s];
  if (stMk(s) === 'kr') return `KRX:${stCode(s)}${ST_INFO.has(s) ? ' ' + ST_INFO.get(s).name : ''}`;
  const x = ST_INFO.get(s), ex = x && /^(NASDAQ|NYSE)$/.test(x.ex) ? x.ex : 'US';
  return `${ex}:${s}`;
}

// ── Yahoo에서 받기 ──
// Yahoo 봉 단위와 받을 수 있는 범위: 1분봉은 최근 30일(한 번에 8일까지), 5~30분봉은 60일, 1시간봉은 730일
const ST_IV = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '60m', '1d': '1d', '1w': '1wk', '1M': '1mo' };
const ST_MS = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5 };
const ST_SPAN = { '1m': [29.5, 7], '5m': [59.5, 30], '15m': [59.5, 59], '30m': [59.5, 59], '1h': [729, 240], '1d': [0, 3650] }; // [최대 며칠 전까지, 한 번에 며칠], 주·월봉은 전체를 한 번에 받는다
const ST_LIVE = { '1m': '1d', '5m': '1d', '15m': '1d', '30m': '1d', '1h': '1d', '1d': '5d', '1w': '1mo', '1M': '3mo' }; // 실시간 갱신 때 받는 범위
const ST_META = new Map(); // 기호 → Yahoo가 준 최근 종목 정보 (장 시간·고가·저가·거래량)
async function stGet(path, p) {
  const r = await fetch(`${ST_PROXY}/${path}?${qs(p)}`);
  const j = await r.json().catch(() => null);
  if (!j) throw new Error('HTTP ' + r.status);
  return j;
}
async function stChart(s, p) {
  const j = await stGet('v8/finance/chart/' + encodeURIComponent(s), p), c = j.chart, er = c && c.error;
  if (er) { const e = new Error(er.code === 'Not Found' ? '존재하지 않는 종목이에요' : er.description || '시세를 받지 못했어요'); e.fatal = er.code === 'Not Found'; throw e; }
  const r = c && c.result && c.result[0];
  if (!r || !r.meta) throw new Error('시세를 받지 못했어요');
  ST_META.set(s, r.meta);
  return r;
}
// 오늘 정규장 시간(초). Yahoo는 한국장 끝을 15:00으로 알려 줘서 장 마감 동시호가(15:20~15:30)까지 30분 늘린다
function stPeriod(s) {
  const m = ST_META.get(s), p = m && m.currentTradingPeriod && m.currentTradingPeriod.regular;
  return p ? { start: p.start, end: p.end + (stMk(s) === 'kr' ? 1800 : 0) } : null;
}
// 정규장이 열려 있나: 장 시간 안이고, 마지막 체결이 1시간 안 (휴장일 걸러 내기)
function stOpen(s) {
  const p = stPeriod(s), m = ST_META.get(s), now = Date.now() / 1000;
  return !!p && now >= p.start && now < p.end && now - (m.regularMarketTime || 0) < 3600;
}
function stSession(s) { // { open, left: 장 마감·개장까지 남은 ms (모르면 null) }
  const p = stPeriod(s), now = Date.now();
  if (!p) return { open: false, left: null };
  if (stOpen(s)) return { open: true, left: p.end * 1000 - now };
  return { open: false, left: now < p.start * 1000 ? p.start * 1000 - now : null };
}
// Yahoo 봉을 차트 봉으로: 빈 봉은 버리고, 분·시간봉은 장 시작 시각 격자에, 일·주·월봉은 거래소 날짜 0시(UTC)에 맞춘다
// (마지막 봉은 '지금 시각'으로 오고, 같은 봉이 두 번 올 때도 있어 합친다)
function stBars(r, iv) {
  const t = r.timestamp || [], q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {}, out = [];
  const O = q.open || [], H = q.high || [], L = q.low || [], Cl = q.close || [], V = q.volume || [];
  const m = r.meta, off = (m.gmtoffset || 0) * 1000, ms = ST_MS[iv], p = m.currentTradingPeriod && m.currentTradingPeriod.regular;
  const phase = ms && p ? ((p.start * 1000) % ms + ms) % ms : 0; // 미국 1시간봉은 9:30(ET) 시작이라 정시가 아니다
  for (let i = 0; i < t.length; i++) {
    const o = O[i], h = H[i], l = L[i], c = Cl[i];
    if (o == null || h == null || l == null || c == null) continue;
    let x = t[i] * 1000;
    if (ms) x = phase + Math.floor((x - phase) / ms) * ms;
    else {
      x = Math.floor((x + off + 2 * 36e5) / DAY) * DAY; // 2시간 여유: 서머타임으로 자정이 1시간 밀린 주봉도 같은 날짜로
      if (iv === '1w') x -= ((new Date(x).getUTCDay() + 6) % 7) * DAY;
      else if (iv === '1M') { const d = new Date(x); x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
    }
    const v = V[i] || 0, b = out[out.length - 1];
    if (b && b.t === x) { b.h = Math.max(b.h, h); b.l = Math.min(b.l, l); b.c = c; b.v = Math.max(b.v, v); }
    else if (!b || x > b.t) out.push({ t: x, o, h, l, c, v });
  }
  return out;
}
function stTick(m, c, o) { // 시세: 전일 종가 대비, 오늘 고가·저가·거래량
  c = c != null ? c : m.regularMarketPrice;
  o = o != null ? o : m.chartPreviousClose != null ? m.chartPreviousClose : c;
  const v = m.regularMarketVolume || 0;
  return { c, o, h: Math.max(m.regularMarketDayHigh || c, c), l: Math.min(m.regularMarketDayLow || c, c), v, q: v * c };
}
function stockVenue(mk) {
  const vk = mk + ':stock';
  return {
    ex: mk, mk: 'stock', iv: ['1m', '5m', '15m', '30m', '1h', '1d', '1w', '1M'],
    async klines(s, iv, end) {
      const yi = ST_IV[iv], sp = ST_SPAN[iv];
      if (!yi) throw new Error('지원하지 않는 봉이에요');
      if (!sp) { // 주·월봉은 처음부터 지금까지 한 번에 (range=max로 받으면 Yahoo가 봉 간격을 넓혀 버린다)
        const r = await stChart(s, { interval: yi, period1: 0, period2: Math.floor(Date.now() / 1000) + 60 });
        return { bars: stBars(r, iv).filter(b => !end || b.t <= end), more: false };
      }
      const now = Date.now(), lim = sp[0] ? Math.ceil((now - sp[0] * DAY) / 1000) : 0;
      const p2 = end ? Math.floor(end / 1000) + 1 : Math.floor(now / 1000) + 60, p1 = Math.max(lim, p2 - Math.round(sp[1] * 86400));
      if (p1 >= p2) return { bars: [], more: false };
      const r = await stChart(s, { interval: yi, period1: p1, period2: p2 }), bars = stBars(r, iv), first = r.meta.firstTradeDate;
      return { bars, more: p1 > lim && (first ? p1 > first : bars.length > 0) };
    },
    async info(s) {
      const m = (await stChart(s, { interval: '1d', range: '1d' })).meta, prec = stPrec(s, m);
      return { base: stDisp(s), quote: m.currency || (mk === 'kr' ? 'KRW' : 'USD'), tick: Math.pow(10, -prec), prec, qtyPrec: 0, mult: 1 };
    },
    async ticker(s) { return stTick((await stChart(s, { interval: '1d', range: '1d' })).meta); },
    async tickers(natives) { // 여러 종목 시세: spark로 20개씩 (값은 마지막 가격과 전일 종가)
      const list = natives || ST_LIST[mk].map(x => x[0]), parts = [], out = [];
      for (let i = 0; i < list.length; i += 20) parts.push(list.slice(i, i + 20));
      await Promise.all(parts.map(async p => {
        const j = await stGet('v8/finance/spark', { symbols: p.join(','), range: '1d', interval: '1d' });
        for (const s of p) {
          const x = j && j[s], c = x && x.close && x.close[x.close.length - 1];
          if (c != null) out.push({ native: s, c, o: x.chartPreviousClose || c, qv: 0, t: x.timestamp ? x.timestamp[x.timestamp.length - 1] : 0 });
        }
      }));
      const ord = new Map(list.map((s, i) => [s, i]));
      return out.sort((a, b) => ord.get(a.native) - ord.get(b.native));
    },
    async precs(natives) { return Object.fromEntries(natives.map(s => [s, stPrec(s, ST_META.get(s))])); },
    time() { return VENUES['binance:spot'].time(); },
    split: s => [stDisp(s), ''],
    disp: stDisp,
    tvx: stTv,
    ws: { key: 'stock-' + mk, urls: [], feed: key => new StockFeed(key, vk), topic: (kind, native, iv) => ({ kind, native, iv: kind === 'kline' ? iv : undefined }), sub: () => [] },
  };
}
// 실시간 대신 주기적으로 받아서 거래소 메시지처럼 넘긴다: 장중 5초, 장 마감 뒤 30초, 창이 가려졌을 때 60초
// Yahoo는 같은 순간에도 서버마다 조금 지난 값을 줄 때가 있어서, 종목마다 가장 최근 시각의 값만 쓴다 (가격이 거꾸로 가지 않게)
class StockFeed {
  constructor(key, vk) { Object.assign(this, { key, vk, want: new Map(), closed: false, timer: null, busy: false, again: false, seen: new Map(), kt: new Map(), vol: new Map() }); }
  set(map) { this.want = map; this.poll(); }
  kick() { this.poll(); }
  close() { this.closed = true; clearTimeout(this.timer); }
  async poll() {
    if (this.closed) return;
    if (this.busy) { this.again = true; return; }
    clearTimeout(this.timer);
    this.busy = true; this.again = false;
    const vk = this.vk, w = [...this.want.values()], kl = w.filter(a => a.kind === 'kline' && ST_IV[a.iv]);
    const tk = w.filter(a => a.kind === 'ticker' || a.kind === 'mini' || a.kind === 'trade'), metas = new Map(), quote = new Map();
    const take = (s, t, c, o) => { // 더 최근 값이면 바꾸고, 전일 종가는 아는 쪽 것을 쓴다
      if (c == null) return;
      const q = quote.get(s);
      if (!q || t > q.t) quote.set(s, { t, c, o: o != null ? o : q ? q.o : null });
      else if (q.o == null && o != null) q.o = o;
    };
    let ok = true;
    await Promise.all(kl.map(async a => {
      try {
        const r = await stChart(a.native, { interval: ST_IV[a.iv], range: ST_LIVE[a.iv] }), m = r.meta, t = m.regularMarketTime || 0;
        metas.set(a.native, m);
        take(a.native, t, m.regularMarketPrice, ST_LIVE[a.iv] === '1d' ? m.chartPreviousClose : null); // 하루 범위로 받은 차트만 전일 종가가 맞다
        if (t < (this.kt.get(a.native + a.iv) || 0)) return; // 지난 응답이면 봉을 되돌리지 않는다
        this.kt.set(a.native + a.iv, t);
        for (const bar of stBars(r, a.iv).slice(-2)) WSM.onEvent({ vk, native: a.native, kind: 'kline', iv: a.iv, bar });
      } catch (e) { ok = false; console.warn(e); }
    }));
    // 차트로 값과 전일 종가를 이미 받은 종목은 빼고 여러 종목 시세(spark)를 받는다
    const syms = [...new Set(tk.map(a => a.native))], need = syms.filter(s => { const q = quote.get(s), p = this.seen.get(s); return !q || (q.o == null && !(p && p.o != null)); });
    if (need.length) try { for (const x of await VENUES[vk].tickers(need)) take(x.native, x.t, x.c, x.o); } catch (e) { ok = false; console.warn(e); }
    for (const s of syms) {
      const q = quote.get(s), p = this.seen.get(s);
      if (!q) continue;
      if (p && p.t > q.t) quote.set(s, { t: p.t, c: p.c, o: q.o != null ? q.o : p.o });
      else { if (q.o == null && p) q.o = p.o; this.seen.set(s, { t: q.t, c: q.c, o: q.o }); } // 전일 종가는 앞서 받은 값을 이어 쓴다
    }
    for (const a of tk) {
      const q = quote.get(a.native);
      if (!q) continue;
      const o = q.o != null ? q.o : q.c, m = metas.get(a.native) || ST_META.get(a.native);
      if (a.kind === 'mini') WSM.onEvent({ vk, native: a.native, kind: 'mini', c: q.c, o });
      else if (a.kind === 'ticker') { if (m) WSM.onEvent({ vk, native: a.native, kind: 'ticker', ...stTick(m, q.c, o) }); }
      else { // 체결 목록·가격 알림용: 시각이 새로 바뀌면 그사이 늘어난 거래량을 체결 하나로 넘긴다 (봉은 새로 만들지 않음)
        const prev = this.last && this.last.get(a.native), v = m ? m.regularMarketVolume : null, pv = this.vol.get(a.native);
        if (!this.last) this.last = new Map();
        if (prev && q.t <= prev.t) continue;
        this.last.set(a.native, { t: q.t, c: q.c });
        const dv = v != null && pv != null && v > pv ? v - pv : 0;
        if (v != null && (pv == null || v > pv)) this.vol.set(a.native, v);
        if (!prev || (prev.c === q.c && !dv)) continue;
        WSM.onEvent({ vk, native: a.native, kind: 'trade', T: q.t * 1000, p: q.c, q: dv, sell: q.c < prev.c, noNew: true });
      }
    }
    // 장이 열렸나: 차트 종목은 장 시간으로, 관심 종목만 받을 때는 최근 5분 안에 시세가 바뀌었는지로 본다
    const main = kl[0] && kl[0].native, now = Date.now() / 1000, open = main ? stOpen(main) : syms.some(s => { const q = this.seen.get(s); return stOpen(s) || (q && now - q.t < 300); });
    WSM.status(this, ok ? (open ? 'live' : 'closed') : 'reconnecting');
    this.busy = false;
    if (this.closed) return;
    if (this.again) return this.poll();
    this.timer = setTimeout(() => this.poll(), !ok ? 10000 : document.hidden ? 60000 : open ? 5000 : 30000);
  }
}
for (const mk of ['us', 'kr']) VENUES[mk + ':stock'] = Object.assign(stockVenue(mk), { key: mk + ':stock', label: mk === 'us' ? '미국 주식' : '한국 주식' });

// ── 종목 검색 ──
// 목록에 없는 종목은 Yahoo 검색으로 찾는다 (미국·한국 주식, ETF, 지수). 한글 이름 검색은 Yahoo가 못 해서 목록에서만 찾는다
const ST_US_EXCH = new Set(['NMS', 'NGM', 'NCM', 'NYQ', 'ASE', 'PCX', 'BTS', 'NAS', 'NYS', 'SNP', 'DJI', 'NIM', 'CBO', 'WCB', 'CXI']);
const ST_FIND = { q: '', items: [], timer: null };
function stFind(raw) {
  raw = raw.trim();
  if (raw === ST_FIND.q) return;
  clearTimeout(ST_FIND.timer);
  if (!raw || /[가-힣]/.test(raw)) { ST_FIND.q = raw; ST_FIND.items = []; return; }
  ST_FIND.timer = setTimeout(async () => {
    let items = [];
    try {
      const j = await stGet('v1/finance/search', { q: raw, quotesCount: 12, newsCount: 0, listsCount: 0 });
      for (const x of (j && j.quotes) || []) {
        const s = String(x.symbol || '');
        if (!['EQUITY', 'ETF', 'INDEX'].includes(x.quoteType)) continue;
        const mk = /\.(KS|KQ)$/.test(s) ? 'kr' : !s.includes('.') && ST_US_EXCH.has(x.exchange) ? 'us' : null, sid = `${mk}:stock:${s}`;
        if (mk && SID_RE.test(sid)) items.push({ sid, native: s, stk: true, ysr: true, name: String(x.shortname || x.longname || s).trim().slice(0, 40), exch: String(x.exchDisp || x.exchange || '').slice(0, 20) });
      }
    } catch (e) { console.warn(e); }
    ST_FIND.q = raw; ST_FIND.items = items;
    if (!$('#search').hidden && $('#searchInput').value.trim() === raw) renderSearch();
  }, 350);
}
// 코인 탭에서도 한글 이름(삼성전자)이나 정확한 기호(TSLA, 005930)로 찾으면 주식을 함께 보여 준다
function stItems(q) {
  if (!q || q.length < 2) return [];
  const hangul = /[가-힣]/.test(q), out = [];
  for (const [s, x] of ST_INFO) {
    const at = hangul && stNorm(x.name).startsWith(q) ? 'top' : !hangul && q.length >= 3 && stNorm(stCode(s)) === q ? 'near' : null;
    if (!at) continue;
    const vk = stMk(s) + ':stock';
    if (!TK[vk] && !idxLoading.has(vk)) { idxLoading.add(vk); loadTickers(vk).then(() => { if (!$('#search').hidden) renderSearch(); }, () => {}).finally(() => idxLoading.delete(vk)); }
    out.push({ sid: vk + ':' + s, native: s, at, stk: true, t: TK[vk] && TK[vk].find(y => y.native === s) });
    if (out.length >= 8) break;
  }
  return out;
}
function stRow(x, i, sel, inWatch) {
  const s = x.native, mk = stMk(s), info = ST_INFO.get(s), t = x.t || (x.last != null ? x : null), V = VENUES[mk + ':stock'];
  const name = x.ysr && !info ? (mk === 'kr' ? x.name : s) : stDisp(s);
  const small = stIdx(s) ? '지수' : mk === 'kr' ? stCode(s) : info ? info.name : x.name || '';
  const ex = info && info.ex && info.ex !== '지수' ? info.ex : x.exch || '';
  return `<li role="option" id="so${i}" class="s-row${sel ? ' sel' : ''}" data-s="${esc(x.sid)}" aria-selected="${sel}">
    <span class="coin" style="--h:${hue(name)}">${esc(name.slice(0, 1))}</span>
    <span class="s-name"><span><b>${esc(name)}</b><small> ${esc(small)}</small></span><span class="s-sub">${V.label}${ex ? ' · ' + esc(ex) : ''}${searchMode === 'add' && inWatch.has(x.sid) ? ' · 관심 종목에 있음' : ''}</span></span>
    <span class="s-last num">${t ? fmt(t.last, stPrec(s, ST_META.get(s))) : ''}</span><span class="s-chg num ${t ? (t.pct >= 0 ? 'up' : 'down') : ''}">${t ? fpct(t.pct) : ''}</span></li>`;
}
