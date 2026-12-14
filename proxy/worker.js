// 주식 시세 중계 서버 (Cloudflare Worker)
// Yahoo Finance는 브라우저에서 바로 부를 수 없어서(CORS 머리글 없음) 이 서버가 대신 받아 그대로 돌려준다.
// 차트·여러 종목 시세·종목 검색 주소만 허용하고, 차트 사이트(GitHub Pages)와 내 컴퓨터에서 연 차트만 읽을 수 있게 한다.
const ALLOW = [/^https:\/\/eazy2556-eng\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, /^null$/];
const CHART = /^v8\/finance\/chart\/\^?[A-Za-z0-9][A-Za-z0-9.=-]{0,19}$/;
const OTHER = new Set(['v8/finance/spark', 'v1/finance/search']);
export default {
  async fetch(req) {
    const u = new URL(req.url), origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ALLOW.some(r => r.test(origin)) ? origin : 'https://eazy2556-eng.github.io', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Vary': 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'GET') return new Response('GET만 됩니다', { status: 405, headers: cors });
    let path;
    try { path = decodeURIComponent(u.pathname).replace(/^\/+/, ''); } catch { path = ''; }
    if (!CHART.test(path) && !OTHER.has(path)) return new Response('허용하지 않는 주소', { status: 403, headers: cors });
    const target = 'https://query1.finance.yahoo.com/' + path.split('/').map(encodeURIComponent).join('/') + u.search;
    // 캐시하지 않는다: 캐시를 거치면 지난 시세가 섞여 가격이 거꾸로 가는 일이 있었다
    const r = await fetch(target, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' }, cf: { cacheTtl: 0 } });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  },
};
