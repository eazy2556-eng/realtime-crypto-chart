// ───────── 미국·한국 주식 (Yahoo Finance 시세) ─────────
// 종목 ID = '나라:stock:Yahoo 기호'  예) us:stock:AAPL, us:stock:^GSPC, kr:stock:005930.KS
// Yahoo는 브라우저에서 바로 부를 수 없어서(CORS) Cloudflare Worker 중계 서버(proxy/worker.js)를 거친다.
// 가격은 Yahoo 실시간 스트림(웹소켓)으로 체결될 때마다 받고, 봉·거래량은 장중 5초마다 새로 받아 맞춘다. 정규장 시세만 쓴다 (장 전·후 거래 제외)
// Yahoo가 주는 값 자체의 늦기(Yahoo 안내 기준): 미국 주식·S&P·다우·나스닥 지수·환율은 실시간, 한국 주식(.KS·.KQ)은 20분, VIX는 15분, 금·유가 선물은 30분
// 그래서 한국 종목은 지금 값과 오늘 분봉을 네이버 금융에서 받아 덮는다 (지연 없음. 아래 '한국 주식 실시간')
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
async function stGet(path, p, ms) { // ms를 주면 그 안에 답이 없을 때 끊는다
  const r = await fetch(`${ST_PROXY}/${path}?${qs(p)}`, ms ? { signal: AbortSignal.timeout(ms) } : undefined);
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
function stBucket(x, iv, m) { // 시각(ms)이 들어갈 봉의 시작 시각
  const ms = ST_MS[iv];
  if (ms) {
    const p = m.currentTradingPeriod && m.currentTradingPeriod.regular, phase = p ? ((p.start * 1000) % ms + ms) % ms : 0; // 미국 1시간봉은 9:30(ET) 시작이라 정시가 아니다
    return phase + Math.floor((x - phase) / ms) * ms;
  }
  x = Math.floor((x + (m.gmtoffset || 0) * 1000 + 2 * 36e5) / DAY) * DAY; // 2시간 여유: 서머타임으로 자정이 1시간 밀린 주봉도 같은 날짜로
  if (iv === '1w') x -= ((new Date(x).getUTCDay() + 6) % 7) * DAY;
  else if (iv === '1M') { const d = new Date(x); x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }
  return x;
}
function stBars(r, iv) {
  const t = r.timestamp || [], q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {}, out = [];
  const O = q.open || [], H = q.high || [], L = q.low || [], Cl = q.close || [], V = q.volume || [];
  const m = r.meta;
  for (let i = 0; i < t.length; i++) {
    const o = O[i], h = H[i], l = L[i], c = Cl[i];
    if (o == null || h == null || l == null || c == null) continue;
    const x = stBucket(t[i] * 1000, iv, m);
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
// ── 한국 주식 실시간 (네이버 금융) ──
// Yahoo는 한국 시세를 20분 늦게 준다. 그래서 한국 종목은 지금 값과 오늘 분봉을 네이버 금융에서 받아(중계 서버의 kr/quote·kr/min) Yahoo 봉 위에 덮는다.
// 어제까지의 봉은 Yahoo 그대로다. 정규장(09:00~15:30) 값만 쓰고 시간외 거래는 버린다. 네이버를 못 받으면 Yahoo 값(20분 늦음)으로 돈다
// 차트에 띄운 종목은 호가(매도·매수 5단계)도 시세와 같은 요청에 실어 받는다 (kr/quote의 book. 지수는 호가가 없다)
const KST = 9 * 36e5, KR_IDX_CODE = { '^KS11': 'KOSPI', '^KQ11': 'KOSDAQ', '^KS200': 'KPI200' };
const krCode = s => KR_IDX_CODE[s] || (/^[0-9][0-9A-Z]{5}\.(KS|KQ)$/.test(s) ? s.slice(0, 6) : null); // 네이버 종목 코드 (못 받는 종목은 null)
const krParts = ms => { const d = new Date(ms + KST); return { day: d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(), hm: d.getUTCHours() * 100 + d.getUTCMinutes(), wd: d.getUTCDay() }; }; // 한국 시간의 날짜·시각(HHmm)·요일
const krEnd = s => KR_IDX_CODE[s] ? 1535 : 1530; // 정규장 끝(HHmm): 종목은 15:30 마감 동시호가 체결까지, 지수는 마지막 값이 15:30을 조금 넘겨서 나온다
const krInSession = (ms, s) => { const hm = krParts(ms).hm; return hm >= 900 && hm <= krEnd(s); }; // 정규장 체결 시각인가
const krWindow = ms => { const p = krParts(ms); return p.wd >= 1 && p.wd <= 5 && p.hm >= 900 && p.hm <= 1536; }; // 네이버에 물어볼 시간인가 (평일 장 시간)
const krOpenMs = ms => Math.floor((ms + KST) / DAY) * DAY - KST + 9 * 36e5; // 그날 09:00(한국 시간)
const krStamp = ms => { const p = krParts(ms); return String(p.day) + String(p.hm).padStart(4, '0'); };
const KR_BT = new Map(); // 기호+봉 단위 → 처음 받을 때 덮어 둔 마지막 봉의 시각
const KR_DAY = new Map(); // 기호 → 네이버에서 오늘 분봉을 받은 날(YYYYMMDD). 그날의 분·시간봉은 Yahoo 것으로 바꾸지 않는다
async function krMinutes(s, from, to) { // 그날 1분봉 (정규장만)
  const j = await stGet('kr/min', { code: krCode(s), from: krStamp(from), to: krStamp(to) }, 8000), out = [];
  if (!j || !Array.isArray(j.b)) throw new Error((j && j.error) || '한국 분봉을 받지 못했어요');
  const end = krEnd(s);
  for (const [k, o, h, l, c, v] of j.b) {
    const hm = k % 10000, d = Math.floor(k / 10000);
    if (hm < 900 || hm > end) continue;
    out.push({ t: Date.UTC(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, d % 100, Math.floor(hm / 100), hm % 100) - KST, o, h, l, c, v });
  }
  return out;
}
function krAgg(mins, iv, m) { // 1분봉을 차트의 봉 단위로 묶는다 (Yahoo 봉과 같은 격자)
  const out = [];
  for (const x of mins) {
    const t = stBucket(x.t, iv, m), b = out[out.length - 1];
    if (b && b.t === t) { if (x.h > b.h) b.h = x.h; if (x.l < b.l) b.l = x.l; b.c = x.c; b.v += x.v; }
    else out.push({ t, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v });
  }
  return out;
}
// 가장 최근 쪽 봉 묶음에 오늘 것을 덮는다: 분·시간봉은 오늘 봉을 통째로 바꾸고, 일·주·월봉은 오늘 치만 다시 넣는다
async function krPatch(s, iv, bars, m) {
  const now = Date.now(), t0 = krOpenMs(now);
  if (now < t0) return bars;
  const mins = await krMinutes(s, t0, Math.min(now, t0 + 6.6 * 36e5) + 6e4);
  if (!mins.length) return bars;
  KR_DAY.set(s, krParts(now).day);
  if (ST_MS[iv]) { const add = krAgg(mins, iv, m); return bars.filter(b => b.t < add[0].t).concat(add); }
  const d = { o: mins[0].o, h: Math.max(...mins.map(x => x.h)), l: Math.min(...mins.map(x => x.l)), c: mins[mins.length - 1].c, v: mins.reduce((a, x) => a + x.v, 0) };
  const t = stBucket(t0, iv, m), last = bars[bars.length - 1];
  if (!last || t > last.t) bars.push({ t, ...d });
  else if (t === last.t) {
    if (iv === '1d') bars[bars.length - 1] = { t, ...d };
    else { // 주·월봉: Yahoo가 넣어 둔 오늘 치 거래량을 빼고 네이버 것을 더한다
      const yv = krParts((m.regularMarketTime || 0) * 1000).day === krParts(now).day ? m.regularMarketVolume || 0 : 0;
      bars[bars.length - 1] = { t, o: last.o, h: Math.max(last.h, d.h), l: Math.min(last.l, d.l), c: d.c, v: Math.max(0, last.v - yv) + d.v };
    }
  }
  return bars;
}
async function krToday(s, iv, bars, m, end) { // 가장 최근 쪽을 받을 때만 덮는다 (지난 쪽을 더 받을 때는 그대로)
  if (end || !krCode(s)) return bars;
  try { bars = await krPatch(s, iv, bars, m); } catch (e) { console.warn(e); }
  if (bars.length) KR_BT.set(s + iv, bars[bars.length - 1].t);
  return bars;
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
        return { bars: await krToday(s, iv, stBars(r, iv).filter(b => !end || b.t <= end), r.meta, end), more: false };
      }
      const now = Date.now(), lim = sp[0] ? Math.ceil((now - sp[0] * DAY) / 1000) : 0;
      const p2 = end ? Math.floor(end / 1000) + 1 : Math.floor(now / 1000) + 60, p1 = Math.max(lim, p2 - Math.round(sp[1] * 86400));
      if (p1 >= p2) return { bars: [], more: false };
      const r = await stChart(s, { interval: yi, period1: p1, period2: p2 }), bars = stBars(r, iv), first = r.meta.firstTradeDate;
      return { bars: await krToday(s, iv, bars, r.meta, end), more: p1 > lim && (first ? p1 > first : bars.length > 0) };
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
      if (mk === 'kr' && krWindow(Date.now())) try { // 장중에는 네이버의 지금 값으로 덮는다 (오늘 정규장 체결만)
        const codes = new Map(list.map(s => [krCode(s), s]).filter(x => x[0])), keys = [...codes.keys()];
        for (let i = 0; i < keys.length; i += 100) {
          const j = await stGet('kr/quote', { codes: keys.slice(i, i + 100).join(',') }, 8000);
          for (const [c, v] of Object.entries((j && j.q) || {})) {
            const s = codes.get(c), t = v[6];
            if (!s || !t || krParts(t).day !== krParts(j.at).day || !krInSession(t, s)) continue;
            const x = out.find(y => y.native === s);
            if (!x) out.push({ native: s, c: v[0], o: v[1] != null ? v[1] : v[0], qv: 0, t: Math.floor(t / 1000) });
            else if (t / 1000 >= x.t) { x.c = v[0]; x.t = Math.floor(t / 1000); if (v[1] != null) x.o = v[1]; }
          }
        }
      } catch (e) { console.warn(e); }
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
// ── Yahoo 실시간 스트림 ──
// 체결될 때마다 Yahoo가 가격과 시각을 밀어 준다. 웹소켓이라 브라우저에서 바로 연결한다 (중계 서버를 거치지 않는다)
// 메시지 하나 = { message: base64로 싼 protobuf(PricingData) }. 쓰는 칸: 1 기호, 2 가격(float), 3 시각(ms), 7 장 구분(0 장 전 · 1 정규장 · 2 장 후)
// 주식은 거래량과 봉이 오지 않아서 그건 아래 시세 받기(StockFeed.poll)가 맞춘다. 연결이 안 되면 시세 받기만으로 돈다
const ST_WS_URL = 'wss://streamer.finance.yahoo.com/?version=2';
const stRound = (p, prec) => +(+p.toPrecision(7)).toFixed(prec); // float32(유효 숫자 7자리)로 와서 끝자리에 붙는 잡값을 버린다
function stDecode(b64) {
  const bin = atob(b64), n = bin.length, u = new Uint8Array(n);
  for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
  const dv = new DataView(u.buffer), o = { id: '', p: null, t: 0, mh: -1 };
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
const StStream = { // 연결 하나를 미국·한국 주식이 같이 쓴다
  ws: null, feeds: new Set(), subs: new Set(), timer: null, fails: 0, at: 0,
  sync() { // 받을 종목이 바뀌었을 때: 연결돼 있으면 달라진 종목만 구독을 바꾼다
    const want = new Set(), ws = this.ws;
    for (const f of this.feeds) for (const a of f.want.values()) want.add(a.native);
    if (!want.size) return this.stop();
    if (!ws) return this.open();
    if (ws.readyState !== 1) return;
    const add = [...want].filter(s => !this.subs.has(s)), del = [...this.subs].filter(s => !want.has(s));
    try {
      if (add.length) ws.send(JSON.stringify({ subscribe: add }));
      if (del.length) ws.send(JSON.stringify({ unsubscribe: del }));
      this.subs = want;
    } catch {}
  },
  open() {
    clearTimeout(this.timer);
    let ws;
    try { ws = new WebSocket(ST_WS_URL); } catch { return this.retry(); }
    this.ws = ws; this.subs = new Set();
    ws.onopen = () => { if (this.ws === ws) { this.fails = 0; this.at = Date.now(); this.sync(); } };
    ws.onmessage = ev => {
      if (this.ws !== ws || typeof ev.data !== 'string') return;
      this.at = Date.now();
      let x;
      try { x = stDecode(ev.data[0] === '{' ? JSON.parse(ev.data).message : ev.data); } catch { return; }
      if (!x.id || x.p == null || !(x.t > 0)) return;
      for (const f of this.feeds) f.tick(x);
    };
    ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.retry(); } };
  },
  retry() { clearTimeout(this.timer); if (this.feeds.size) this.timer = setTimeout(() => this.sync(), Math.min(60000, 2000 * Math.pow(2, this.fails++))); },
  stop() { clearTimeout(this.timer); const ws = this.ws; this.ws = null; this.subs = new Set(); if (ws) try { ws.close(); } catch {} },
  kick() { if (!this.ws || this.ws.readyState > 1) { this.fails = 0; this.ws = null; this.sync(); } }, // 화면으로 돌아왔을 때: 끊겨 있으면 바로 다시 연결
  silent() { return !!this.ws && this.ws.readyState === 1 && Date.now() - this.at > 180000; }, // 연결은 돼 있는데 3분째 아무것도 안 온다
};
// 봉·거래량·장 상태는 주기적으로 받아서 거래소 메시지처럼 넘긴다: 장중 5초, 장 마감 뒤 30초, 창이 가려졌을 때 60초. 가격은 그 사이에 스트림이 채운다
// Yahoo는 같은 순간에도 서버마다 조금 지난 값을 줄 때가 있어서, 종목마다 가장 최근 시각의 값만 쓴다 (가격이 거꾸로 가지 않게)
class StockFeed {
  constructor(key, vk) {
    Object.assign(this, { key, vk, want: new Map(), closed: false, timer: null, busy: false, again: false, live: false, nudged: 0, seen: new Map(), kt: new Map(), vol: new Map(), last: new Map(), bt: new Map() });
    Object.assign(this, { krT: null, krBusy: false, krOk: 0, krFresh: false, krDay: 0, krFails: 0, krMinAt: 0, kvol: new Map() }); // 한국 종목을 네이버에서 받는 상태
    StStream.feeds.add(this);
  }
  set(map) { this.want = map; StStream.sync(); this.poll(); this.krMinAt = 0; this.krPoll(); }
  kick() { StStream.kick(); this.poll(); this.krPoll(); }
  close() { this.closed = true; clearTimeout(this.timer); clearTimeout(this.krT); StStream.feeds.delete(this); StStream.sync(); }
  nudge() { const now = Date.now(); if (now - this.nudged > 10000) { this.nudged = now; this.poll(); } } // 시세를 바로 다시 받는다 (10초에 한 번까지)
  // 스트림(또는 한국 종목은 네이버 시세)으로 온 체결 하나. 정규장 값이고 이미 아는 값보다 지난 것이 아닐 때만 쓴다
  tick(x) {
    if (this.closed || x.mh !== 1) return;
    const s = x.id, vk = this.vk;
    let kl = null, tr = false, tk = false, mi = false;
    for (const a of this.want.values()) if (a.native === s) { if (a.kind === 'kline') kl = a; else if (a.kind === 'trade') tr = true; else if (a.kind === 'ticker') tk = true; else if (a.kind === 'mini') mi = true; }
    if (!kl && !tr && !tk && !mi) return;
    const t = Math.floor(x.t / 1000), p0 = this.seen.get(s), m = ST_META.get(s);
    if (p0 && t < p0.t) return;
    const c = stRound(x.p, stPrec(s, m));
    let nb = null;
    if (kl) { // 차트에 띄운 종목: 마지막으로 받은 봉과 같은 칸이거나 장중에 새로 시작한 칸일 때만 넣는다. 아니면 버리고 시세를 다시 받는다
      const key = s + kl.iv, hb = KR_BT.get(key), per = stPeriod(s);
      let bt = this.bt.get(key);
      if (hb != null && (bt == null || hb > bt)) bt = hb; // 한국 종목은 처음 받을 때 오늘 봉을 덮어 두었다
      const b = m && bt != null ? stBucket(x.t, kl.iv, m) : null;
      if (b == null || b < bt || (b > bt && !(x.kr || (per && t >= per.start && t <= per.end + 120)))) return this.nudge(); // 네이버 값은 오늘 정규장 체결만 걸러서 온다
      if (b > bt) { this.bt.set(key, b); nb = { t: b, o: c, h: c, l: c, c, v: 0 }; } // 새 봉의 첫 체결 (거래량과 정확한 값은 다음 시세 받기가 채운다)
      if (!this.live) this.nudge(); // 장이 막 열렸을 때: 장 상태를 바로 다시 본다
    }
    const o = p0 && p0.o != null ? p0.o : x.prev != null ? x.prev : null, prev = this.last.get(s), v = m ? m.regularMarketVolume : null;
    let q = 0; // 그사이 늘어난 거래량: 네이버 시세에만 온다 (Yahoo 스트림에는 체결량이 없다)
    if (x.kr && x.v != null) { const pv = this.kvol.get(s); if (pv != null && x.v > pv) q = x.v - pv; this.kvol.set(s, x.v); }
    this.seen.set(s, { t, c, o });
    if (nb) WSM.onEvent({ vk, native: s, kind: 'kline', iv: kl.iv, bar: nb, E: x.t });
    if (mi) WSM.onEvent({ vk, native: s, kind: 'mini', c, o: o != null ? o : c });
    if (tk && m) {
      const k = stTick(m, c, o != null ? o : c);
      if (x.kr) { if (x.hi != null) k.h = Math.max(x.hi, c); if (x.lo != null) k.l = Math.min(x.lo, c); if (x.v != null) { k.v = x.v; k.q = x.v * c; } } // 오늘 고가·저가·거래량도 지금 값으로
      WSM.onEvent({ vk, native: s, kind: 'ticker', ...k });
    }
    if (!tr || (prev && t < prev.t)) return;
    this.last.set(s, { t, c });
    if (v != null && v > (this.vol.get(s) || 0)) this.vol.set(s, v); // 그사이 늘어난 거래량은 봉에 이미 들어 있다 (나중에 한꺼번에 더하지 않게)
    if (prev && (prev.c !== c || nb || q)) WSM.onEvent({ vk, native: s, kind: 'trade', T: x.t, p: c, q, sell: c < prev.c, noNew: true });
  }
  // ── 한국 종목: 네이버에서 지금 값을 받는다 ──
  // 장중에는 1초마다 시세(받을 종목 전부와 차트 종목의 호가를 한 번에)를, 9초마다 차트에 띄운 종목의 분봉을 받는다. 창이 가려졌을 때는 60초마다, 평일 장 시간이 아니면 30초마다 시계만 본다
  // (1초마다 = 한 사람이 장 내내 켜 두면 하루 2만 3천 번. 중계 서버의 무료 한도가 하루 10만 번이라 더 줄이지 않는다)
  krOn() { const now = Date.now(); return this.vk === 'kr:stock' && now - this.krOk < 90000 && krWindow(now) && this.krDay === krParts(now).day; } // 오늘 장이 열렸고 네이버 값이 들어오고 있나
  async krPoll() {
    if (this.vk !== 'kr:stock' || this.closed || this.krBusy) return;
    clearTimeout(this.krT);
    const codes = new Map();
    let bk = null; // 호가를 받을 종목: [네이버 코드, 기호]
    for (const a of this.want.values()) { const c = krCode(a.native); if (!c) continue; codes.set(c, a.native); if (a.kind === 'book' && !KR_IDX_CODE[a.native]) bk = [c, a.native]; }
    let ok = true;
    const began = Date.now();
    if (codes.size && krWindow(Date.now())) {
      this.krBusy = true;
      try {
        const p = { codes: [...new Set([...codes.keys(), 'KOSPI', 'KOSDAQ'])].join(',') };
        if (bk) p.book = bk[0];
        const j = await stGet('kr/quote', p, 8000);
        if (!j || !j.q) throw new Error((j && j.error) || '한국 시세를 받지 못했어요');
        const at = j.at || Date.now(), day = krParts(at).day;
        let newest = 0;
        for (const [c, v] of Object.entries(j.q)) {
          const s = codes.get(c), t = v[6];
          if (t > newest) newest = t; // 지수까지 통틀어 가장 최근 체결 시각
          if (!s || !t || krParts(t).day !== day || !krInSession(t, s)) continue; // 오늘 정규장 체결만 쓴다 (시간외 값은 버린다)
          this.tick({ id: s, p: v[0], t, mh: 1, kr: true, prev: v[1], op: v[2], hi: v[3], lo: v[4], v: v[5] });
        }
        this.krOk = Date.now(); this.krFails = 0;
        this.krFresh = at - newest < 120000 && krInSession(newest, '^KS11'); // 방금 체결이 있었나 (서버 시각으로 견준다)
        if (this.krFresh || [...codes.values()].some(s => KR_DAY.get(s) === day)) this.krDay = day; // 오늘 장이 열렸다: 방금 체결이 있었거나 오늘 분봉을 받아 두었다 (휴장일에는 둘 다 없다)
        if (this.krDay === day) {
          if (!this.live) { this.live = true; WSM.status(this, 'live'); }
          const bv = bk && j.book && j.book[bk[0]];
          if (bv && this.krFresh && krInSession(at, bk[1]) && this.want.has(JSON.stringify({ kind: 'book', native: bk[1] }))) WSM.onEvent({ vk: this.vk, native: bk[1], kind: 'book', asks: bv.a, bids: bv.b }); // 정규장 호가만 (그사이 다른 종목으로 바꿨으면 버린다)
          await this.krBars(j.q);
        }
      } catch (e) { ok = false; if (!this.krFails++) console.warn(e); }
      this.krBusy = false;
    }
    if (this.closed) return;
    this.krT = setTimeout(() => this.krPoll(), !krWindow(Date.now()) ? 30000 : !ok ? Math.min(300000, 15000 * Math.pow(2, this.krFails - 1)) : document.hidden ? 60000 : this.krFresh ? Math.max(250, 1000 - (Date.now() - began)) : this.krDay === krParts(Date.now()).day ? 5000 : krParts(Date.now()).hm < 910 ? 20000 : 300000); // 체결이 이어지는 동안은 1초(받는 데 걸린 시간은 뺀다), 마감 동시호가처럼 체결이 잠깐 없을 때는 5초, 휴장일(오늘 체결이 없음)에는 5분
  }
  // 차트에 띄운 종목의 봉: 분·시간봉은 네이버 1분봉을 묶고(지난 칸과 지금 칸, 9초마다), 일봉은 시세에 같이 온 시가·고가·저가·거래량으로 만든다
  async krBars(q) {
    const now = Date.now();
    for (const a of [...this.want.values()]) {
      const s = a.native, c = krCode(s), m = ST_META.get(s), v = c && q[c];
      if (a.kind !== 'kline' || !c || !m) continue;
      let bars = null;
      if (a.iv === '1d') { if (v && v[2] != null && v[3] != null && v[4] != null && krInSession(v[6], s)) bars = [{ t: stBucket(v[6], '1d', m), o: v[2], h: v[3], l: v[4], c: v[0], v: v[5] || 0 }]; }
      else if (ST_MS[a.iv] && now - this.krMinAt >= 9000) {
        this.krMinAt = now;
        bars = krAgg(await krMinutes(s, Math.max(krOpenMs(now), stBucket(now, a.iv, m) - ST_MS[a.iv]), now + 6e4), a.iv, m).slice(-2);
      }
      if (!bars || !bars.length || this.closed) continue;
      const key = s + a.iv;
      KR_DAY.set(s, krParts(now).day);
      this.bt.set(key, Math.max(bars[bars.length - 1].t, this.bt.get(key) || 0));
      for (const bar of bars) WSM.onEvent({ vk: this.vk, native: s, kind: 'kline', iv: a.iv, bar, E: now });
    }
  }
  async poll() {
    if (this.closed) return;
    if (this.busy) { this.again = true; return; }
    clearTimeout(this.timer);
    this.busy = true; this.again = false;
    const vk = this.vk, w = [...this.want.values()], kl = w.filter(a => a.kind === 'kline' && ST_IV[a.iv]);
    const tk = w.filter(a => a.kind === 'ticker' || a.kind === 'mini' || a.kind === 'trade'), metas = new Map(), quote = new Map();
    const krOn = this.krOn(), late = s => krOn && !!krCode(s); // 네이버에서 실시간으로 받는 종목: Yahoo의 20분 늦은 봉·시세는 내보내지 않는다 (장 시간 같은 정보만 쓴다)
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
        if (late(a.native)) return;
        let bars = stBars(r, a.iv).slice(-2);
        if (ST_MS[a.iv] && KR_DAY.get(a.native) === krParts(Date.now()).day) { const t0 = krOpenMs(Date.now()); bars = bars.filter(b => b.t < t0); } // 오늘 분·시간봉은 네이버 것을 둔다 (Yahoo는 15시 이후가 없고 끝 봉이 종가 하나뿐이다)
        if (bars.length) this.bt.set(a.native + a.iv, Math.max(bars[bars.length - 1].t, this.bt.get(a.native + a.iv) || 0));
        for (const bar of bars) WSM.onEvent({ vk, native: a.native, kind: 'kline', iv: a.iv, bar, E: t ? t * 1000 : undefined }); // E = Yahoo 값의 시각. 그 뒤에 스트림으로 온 체결가는 유지된다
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
      if (!q || late(a.native)) continue;
      const o = q.o != null ? q.o : q.c, m = metas.get(a.native) || ST_META.get(a.native);
      if (a.kind === 'mini') WSM.onEvent({ vk, native: a.native, kind: 'mini', c: q.c, o });
      else if (a.kind === 'ticker') {
        const p = this.seen.get(a.native);
        if (m && p && (m.regularMarketTime || 0) < p.t && KR_DAY.get(a.native) === krParts(Date.now()).day) continue; // 한국 종목: Yahoo가 네이버로 받은 마지막 체결을 따라올 때까지(장 마감 뒤 20분쯤) 오늘 고가·저가·거래량을 되돌리지 않는다
        if (m) WSM.onEvent({ vk, native: a.native, kind: 'ticker', ...stTick(m, q.c, o) });
      }
      else { // 체결 목록·가격 알림용: 시각이 새로 바뀌면 그사이 늘어난 거래량을 체결 하나로 넘긴다 (봉은 새로 만들지 않음)
        const prev = this.last.get(a.native), v = m ? m.regularMarketVolume : null, pv = this.vol.get(a.native);
        if (prev && (q.t < prev.t || (q.t === prev.t && q.c === prev.c))) continue; // 같은 시각인데 값이 다르면 받아 온 값을 쓴다 (스트림이 그 초의 앞선 체결을 줬을 때)
        this.last.set(a.native, { t: q.t, c: q.c });
        const dv = v != null && pv != null && v > pv ? v - pv : 0;
        if (v != null && (pv == null || v > pv)) this.vol.set(a.native, v);
        if (!prev || (prev.c === q.c && !dv)) continue;
        WSM.onEvent({ vk, native: a.native, kind: 'trade', T: q.t * 1000, p: q.c, q: dv, sell: q.c < prev.c, noNew: true });
      }
    }
    // 장이 열렸나: 차트 종목은 장 시간으로, 관심 종목만 받을 때는 최근 5분 안에 시세가 바뀌었는지로 본다
    const main = kl[0] && kl[0].native, now = Date.now() / 1000, open = krOn || (main ? stOpen(main) : syms.some(s => { const q = this.seen.get(s); return stOpen(s) || (q && now - q.t < 300); }));
    WSM.status(this, ok ? (open ? 'live' : 'closed') : 'reconnecting');
    this.live = open;
    if (open && StStream.silent()) { StStream.stop(); StStream.sync(); } // 장중인데 스트림이 조용하면 다시 연결한다
    this.busy = false;
    if (this.closed) return;
    if (this.again) return this.poll();
    this.timer = setTimeout(() => this.poll(), !ok ? 10000 : document.hidden ? 60000 : open && !krOn ? 5000 : 30000);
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
