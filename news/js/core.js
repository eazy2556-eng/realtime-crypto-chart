// ───────── 공용 도구 ─────────
'use strict';
const MB = window.MB = {};
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isN = v => typeof v === 'number' && isFinite(v);

// 저장소: 이 사이트 것만 'mb:' 꼬리표를 붙여 차트 앱(bc:)과 섞이지 않게 한다
const store = {
  get(k, d) { try { const v = localStorage.getItem('mb:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mb:' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('mb:' + k); } catch {} },
};
// 알림판: 데이터가 바뀌면 화면들이 알아서 다시 그리게
const bus = {
  m: new Map(),
  on(ev, fn) { (this.m.get(ev) || this.m.set(ev, new Set()).get(ev)).add(fn); return () => this.m.get(ev).delete(fn); },
  emit(ev, d) { for (const fn of this.m.get(ev) || []) { try { fn(d); } catch (e) { console.error('[bus]', ev, e); } } },
};
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function throttle(fn, ms) { let last = 0, t = null, la; return (...a) => { la = a; const now = Date.now(), wait = ms - (now - last); if (wait <= 0) { last = now; fn(...la); } else if (!t) t = setTimeout(() => { t = null; last = Date.now(); fn(...la); }, wait); }; }
async function getJson(url, ms = 15000, opts) {
  const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined, cache: 'no-store' }, opts || {}));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ───────── 시각·숫자 표기 ─────────
function ago(t, now = Date.now()) {
  const d = now - t;
  if (d < MIN) return '방금 전';
  if (d < HOUR) return Math.floor(d / MIN) + '분 전';
  if (d < 12 * HOUR) return Math.floor(d / HOUR) + '시간 전';
  const a = new Date(t), b = new Date(now);
  if (a.toDateString() === b.toDateString()) return pad(a.getHours()) + ':' + pad(a.getMinutes());
  return `${a.getMonth() + 1}.${a.getDate()} ${pad(a.getHours())}:${pad(a.getMinutes())}`;
}
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fullTime = t => { const d = new Date(t); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const dayLabel = t => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; };
const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
function fmtPrice(p) {
  if (!isN(p)) return '—';
  const a = Math.abs(p);
  const d = a >= 1000 ? 2 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8;
  return p.toLocaleString('en-US', { minimumFractionDigits: a >= 1 ? 2 : Math.min(d, 4), maximumFractionDigits: d });
}
const fmtPct = (x, d = 2) => isN(x) ? (x > 0 ? '+' : '') + x.toFixed(d) + '%' : '—';
const cls = x => !isN(x) || x === 0 ? 'flat' : x > 0 ? 'up' : 'down';
function fmtUsd(v, d = 1) { // $1.2K · $3.4M · $5.6B · $7.8T
  if (!isN(v)) return '—';
  const a = Math.abs(v), u = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'K'] : [1, ''];
  return '$' + (v / u[0]).toFixed(u[1] ? d : 0) + u[1];
}
function fmtKrw(v) { // 1.2조 · 3,400억 · 5,600만
  if (!isN(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(a >= 1e13 ? 0 : 1) + '조';
  if (a >= 1e8) return Math.round(v / 1e8).toLocaleString('ko-KR') + '억';
  if (a >= 1e4) return Math.round(v / 1e4).toLocaleString('ko-KR') + '만';
  return Math.round(v).toLocaleString('ko-KR');
}
const fmtNum = (v, d = 0) => isN(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—';

// ───────── 작은 그림 ─────────
// 값 배열 → 꺾은선 SVG (오르면 초록, 내리면 빨강). base를 주면 그 값(전일 종가 등)과 견줘 색을 정한다
function spark(vals, w = 72, h = 28, base) {
  const v = (vals || []).filter(isN);
  if (v.length < 2) return `<svg class="spark" width="${w}" height="${h}" aria-hidden="true"></svg>`;
  let lo = Math.min(...v), hi = Math.max(...v);
  if (isN(base)) { lo = Math.min(lo, base); hi = Math.max(hi, base); }
  const span = hi - lo || 1, n = v.length, X = i => (i / (n - 1) * (w - 2) + 1).toFixed(1), Y = x => (h - 2 - (x - lo) / span * (h - 4)).toFixed(1);
  const pts = v.map((x, i) => X(i) + ',' + Y(x)).join(' ');
  const up = v[n - 1] >= (isN(base) ? base : v[0]), c = up ? 'var(--up)' : 'var(--down)', id = 'sg' + (spark.n = (spark.n || 0) + 1);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".28"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>`
    + `<polygon points="1,${h} ${pts} ${w - 1},${h}" fill="url(#${id})"/><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
const ICON = {
  news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2V5z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  market: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="M7.5 15l3.5-4 3 2.5L19 8"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M9 14.5l2 2 4-4"/>',
  chart: '<path d="M7 4v16M17 3v18"/><rect x="5" y="8" width="4" height="7" rx=".8"/><rect x="15" y="6" width="4" height="9" rx=".8"/>',
  scrap: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<circle cx="6.5" cy="12" r="2.2"/><circle cx="17" cy="6" r="2.2"/><circle cx="17" cy="18" r="2.2"/><path d="M8.5 11l6.5-4M8.5 13l6.5 4"/>',
  refresh: '<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19 4.5V8h-3.5"/>',
  chevL: '<path d="M14.5 6l-6 6 6 6"/>', chevR: '<path d="M9.5 6l6 6-6 6"/>', chevD: '<path d="M6 9.5l6 6 6-6"/>', chevU: '<path d="M6 14.5l6-6 6 6"/>',
  ext: '<path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>',
  list: '<path d="M8 7h11M8 12h11M8 17h11"/><circle cx="4.5" cy="7" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="17" r=".9"/>',
  grid: '<rect x="4.5" y="4.5" width="6" height="6" rx="1"/><rect x="13.5" y="4.5" width="6" height="6" rx="1"/><rect x="4.5" y="13.5" width="6" height="6" rx="1"/><rect x="13.5" y="13.5" width="6" height="6" rx="1"/>',
  map: '<rect x="4" y="4.5" width="9" height="15" rx="1"/><rect x="15" y="4.5" width="5" height="6.5" rx="1"/><rect x="15" y="13" width="5" height="6.5" rx="1"/>',
  panel: '<path d="M13 6l-6 6 6 6M19 6l-6 6 6 6"/>', panelR: '<path d="M11 6l6 6-6 6M5 6l6 6-6 6"/>',
  fire: '<path d="M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.3 1.6 1 2.4 1.8 2.6C10.300 8.500 11 5.500 12 3z"/>',
  sun: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2.5M12 18.500V21M3 12h2.5M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
  moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>', auto: '<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M9 20h6M12 16v4"/>',
  gear: '<circle cx="12" cy="12" r="2.800"/><path d="M12 3.500v2.200M12 18.300v2.200M3.500 12h2.200M18.300 12h2.200M6 6l1.600 1.600M16.400 16.400L18 18M6 18l1.600-1.600M16.400 7.600L18 6"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>', more: '<circle cx="12" cy="5.500" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="12" cy="18.500" r="1.300"/>',
  globe: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.500 2.500 2.500 13.500 0 16M12 4c-2.500 2.500-2.500 13.500 0 16"/>',
};
const icon = (n, size = 18, extra = '') => `<svg class="ic ${extra}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] || ''}</svg>`;

// ───────── 알림 조각(토스트)·복사 ─────────
function toast(msg, kind) {
  const box = $('#toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.textContent = msg;
  box.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, 2600);
}
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); return true; }
  catch { try { const a = document.createElement('textarea'); a.value = s; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } }
}
// 글자 속에서 찾은 낱말을 강조한다 (검색 결과)
function mark(text, q) {
  const t = String(text || '');
  if (!q) return esc(t);
  const i = t.toLowerCase().indexOf(q.toLowerCase());
  return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length));
}
Object.assign(MB, { store, bus, CONFIG: Object.assign({ repo: '', feedBranch: 'feed', feedUrl: '', chart: '../binance-chart.html', chartSlot: 3, relay: '', chartStocks: false }, window.MB_CONFIG || {}) });
