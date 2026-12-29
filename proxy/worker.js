// 주식 시세 중계 서버 (Cloudflare Worker)
// Yahoo Finance는 브라우저에서 바로 부를 수 없어서(CORS 머리글 없음) 이 서버가 대신 받아 그대로 돌려준다.
// 차트·여러 종목 시세·종목 검색 주소만 허용하고, 차트 사이트(GitHub Pages)와 내 컴퓨터에서 연 차트만 읽을 수 있게 한다.
// 한국 주식의 지금 값과 오늘 분봉은 네이버 금융에서 받는다 (Yahoo는 한국 시세를 20분 늦게 준다). 아래 kr/quote·kr/min
const ALLOW = [/^https:\/\/eazy2556-eng\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, /^null$/];
const CHART = /^v8\/finance\/chart\/\^?[A-Za-z0-9][A-Za-z0-9.=-]{0,19}$/;
const OTHER = new Set(['v8/finance/spark', 'v1/finance/search']);

// ── 한국 주식 실시간 (네이버 금융) ──
// 네이버 응답은 종목 하나에 2KB가 넘어서 그대로 넘기지 않고 필요한 숫자만 추려서 준다. 시각은 모두 한국 시간
//   kr/quote?codes=005930,000660,KOSPI → { at, q: { '005930': [지금 값, 전일 종가, 시가, 고가, 저가, 거래량, 체결 시각(ms)], … } }  (한 번에 100개까지)
//     &book=005930 을 붙이면 그 종목의 호가(매도·매수 5단계)를 같이 준다: book: { '005930': { a: [[값, 수량], …], b: […] } }  (둘 다 지금 값에 가까운 것부터. 못 받으면 빠진다)
//   kr/min?code=005930&from=202612240900&to=202612241530 → { b: [[YYYYMMDDHHmm, 시가, 고가, 저가, 종가, 거래량], …] }  (하루 안에서만)
// 지금 값은 시간외 거래까지 따라가므로 정규장 값만 쓰려면 받는 쪽이 체결 시각(09:00~15:30)으로 거른다
const KR_CODE = /^[0-9][0-9A-Z]{5}$/, KR_IDX = new Set(['KOSPI', 'KOSDAQ', 'KPI200']), KR_TIME = /^20\d{10}$/;
const NV_HEAD = { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' };
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
async function nvJson(url) {
  const r = await fetch(url, { headers: NV_HEAD, cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('네이버 응답 ' + r.status);
  return r.json();
}
async function krBook(code) { // 호가: 네이버는 매도·매수 모두 비싼 값부터 준다
  const j = await nvJson(`https://m.stock.naver.com/api/stock/${code}/askingPrice`);
  const side = list => (Array.isArray(list) ? list : []).map(x => [num(x.price), num(x.count)]).filter(x => x[0] != null && x[1] != null && x[1] > 0);
  const a = side(j && (j.sellInfo || j.sellInfos)).sort((x, y) => x[0] - y[0]), b = side(j && (j.buyInfos || j.buyInfo)).sort((x, y) => y[0] - x[0]);
  return a.length || b.length ? { a, b } : null;
}
async function krQuote(u) {
  const codes = [...new Set((u.searchParams.get('codes') || '').split(',').filter(Boolean))], bk = u.searchParams.get('book') || '';
  if (!codes.length || codes.length > 100 || codes.some(c => !KR_CODE.test(c) && !KR_IDX.has(c)) || (bk && !KR_CODE.test(bk))) return null;
  const book = bk ? krBook(bk).catch(() => null) : null; // 호가를 못 받아도 시세는 준다
  const stocks = codes.filter(c => !KR_IDX.has(c)), parts = [], q = {};
  for (let i = 0; i < stocks.length; i += 50) parts.push(['stock', stocks.slice(i, i + 50)]);
  if (stocks.length < codes.length) parts.push(['index', codes.filter(c => KR_IDX.has(c))]);
  await Promise.all(parts.map(async ([kind, list]) => {
    const j = await nvJson(`https://polling.finance.naver.com/api/realtime/domestic/${kind}/${list.join(',')}`);
    for (const d of (j && j.datas) || []) {
      const p = num(d.closePriceRaw != null ? d.closePriceRaw : d.closePrice), ch = num(d.compareToPreviousClosePriceRaw != null ? d.compareToPreviousClosePriceRaw : d.compareToPreviousClosePrice);
      if (p == null || !d.itemCode) continue;
      const cmp = d.compareToPreviousPrice && d.compareToPreviousPrice.code, sign = cmp === '4' || cmp === '5' ? -1 : 1, t = Date.parse(d.localTradedAt); // 4 하한 · 5 하락
      q[d.itemCode] = [p, ch == null ? null : +(p - sign * Math.abs(ch)).toFixed(2), num(d.openPriceRaw != null ? d.openPriceRaw : d.openPrice), num(d.highPriceRaw != null ? d.highPriceRaw : d.highPrice), num(d.lowPriceRaw != null ? d.lowPriceRaw : d.lowPrice), num(d.accumulatedTradingVolumeRaw), Number.isFinite(t) ? t : 0];
    }
  }));
  const out = { at: Date.now(), q }, bv = book && await book;
  if (bv) out.book = { [bk]: bv };
  return out;
}
async function krMin(u) {
  const code = u.searchParams.get('code') || '', from = u.searchParams.get('from') || '', to = u.searchParams.get('to') || '';
  if ((!KR_CODE.test(code) && !KR_IDX.has(code)) || !KR_TIME.test(from) || !KR_TIME.test(to) || from > to || from.slice(0, 8) !== to.slice(0, 8)) return null;
  const j = await nvJson(`https://api.stock.naver.com/chart/domestic/${KR_IDX.has(code) ? 'index' : 'item'}/${code}/minute?startDateTime=${from}&endDateTime=${to}`), b = [];
  for (const x of Array.isArray(j) ? j : []) {
    const t = Math.floor((num(x.localDateTime) || 0) / 100), c = num(x.currentPrice); // YYYYMMDDHHmmss → YYYYMMDDHHmm
    if (!t || c == null) continue;
    const o = num(x.openPrice), h = num(x.highPrice), l = num(x.lowPrice);
    b.push([t, o == null ? c : o, h == null ? c : h, l == null ? c : l, c, num(x.accumulatedTradingVolume) || 0]);
  }
  return { b };
}
export default {
  async fetch(req) {
    const u = new URL(req.url), origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ALLOW.some(r => r.test(origin)) ? origin : 'https://eazy2556-eng.github.io', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Vary': 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'GET') return new Response('GET만 됩니다', { status: 405, headers: cors });
    let path;
    try { path = decodeURIComponent(u.pathname).replace(/^\/+/, ''); } catch { path = ''; }
    if (path === 'kr/quote' || path === 'kr/min') {
      const head = { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
      try {
        const out = await (path === 'kr/quote' ? krQuote(u) : krMin(u));
        return out ? new Response(JSON.stringify(out), { headers: head }) : new Response(JSON.stringify({ error: '잘못된 요청' }), { status: 400, headers: head });
      } catch (e) { return new Response(JSON.stringify({ error: String((e && e.message) || e) }), { status: 502, headers: head }); }
    }
    if (!CHART.test(path) && !OTHER.has(path)) return new Response('허용하지 않는 주소', { status: 403, headers: cors });
    const target = 'https://query1.finance.yahoo.com/' + path.split('/').map(encodeURIComponent).join('/') + u.search;
    // 캐시하지 않는다: 캐시를 거치면 지난 시세가 섞여 가격이 거꾸로 가는 일이 있었다
    const r = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' }, cf: { cacheTtl: 0 } });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  },
};
