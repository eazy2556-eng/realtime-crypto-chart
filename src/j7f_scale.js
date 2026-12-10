
// ───────── 가격 축 늘이기·줄이기 ─────────
// 오른쪽 가격 축을 위로 끌면 늘이고 아래로 끌면 줄인다. 휠도 되고, 더블클릭(두 번 탭)하면 자동 맞춤으로.
// 라이브러리 기본 기능은 퍼센트 축과 휴대폰에서 안 돼서, 자동 맞춤 범위를 직접 정하는 방식으로 만든다.
// 직접 늘인 동안에는 차트 안을 마우스로 위아래로 끌어 가격 범위를 옮길 수 있다.
const TOUCHES = new Set(); // 지금 메인 차트를 누르고 있는 손가락
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => TOUCHES.delete(e.pointerId), true);
const PZR = new Map(); // 차트 → { min, max } (직접 정한 가격 범위, 여백 제외). 없으면 자동 맞춤
function pzProvider(c, role, base) { // role: 'anchor'(범위를 정하는 시리즈) · 'other'(직접 정한 동안 자동 맞춤에서 빠짐)
  return orig => {
    const r = PZR.get(c);
    if (!r) return base ? base(orig) : orig();
    if (role === 'other') return null;
    return { priceRange: { minValue: r.min, maxValue: r.max } };
  };
}
function pzSeriesOf(c) {
  if (c === chart) return mainSeries;
  for (const R of RT.values()) if (R.chart === c && !R.inst.hidden) for (const pl of R.plots) { const s = R.series[pl.k]; if (s && (s.options().priceScaleId || 'right') === 'right') return s; }
  return null;
}
// 차트 칸 폭 (가격 축 제외). 아래 창이 있어 시간축을 숨기면 timeScale().width()가 0이 되므로 가격 축 폭으로 구한다
function paneW(c) { return c.chartElement().clientWidth - c.priceScale('right').width(); }
function pzHeight(c) { const el = c.chartElement(); return el.clientHeight - (c.timeScale().options().visible ? c.timeScale().height() : 0); }
const pzLog = c => c === chart && prefs.scale === 'log';
const pzIn = (c, v) => pzLog(c) ? Math.log(Math.max(v, 1e-12)) : v, pzOut = (c, v) => pzLog(c) ? Math.exp(v) : v;
function pzBase(c) { // 지금 보이는 범위 (위아래 여백을 뺀 자동 맞춤 범위로 환산)
  const s = pzSeriesOf(c);
  if (!s) return null;
  const H = pzHeight(c), m = c.priceScale('right').options().scaleMargins || { top: .1, bottom: .1 };
  const a = s.coordinateToPrice(H * m.top), b = s.coordinateToPrice(H * (1 - m.bottom));
  if (a == null || b == null || !isFinite(a) || !isFinite(b) || a === b) return null;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}
function pzScale(c, r, k) { // 가운데를 기준으로 k배
  const lo = pzIn(c, r.min), hi = pzIn(c, r.max), mid = (lo + hi) / 2, half = (hi - lo) / 2 * k;
  if (!(half > 0) || !isFinite(half)) return r;
  return { min: pzOut(c, mid - half), max: pzOut(c, mid + half) };
}
// 가격 축 설정을 다시 적용하면 차트 전체를 무겁게 다시 그려서, 시간축을 제자리에 다시 두는 가벼운 갱신으로
// 가격 범위만 다시 계산하게 한다. 한 화면(프레임)에 한 번만
const pzQ = new Set();
let pzRaf = 0;
function pzKick(c) {
  pzQ.add(c);
  if (pzRaf) return;
  pzRaf = requestAnimationFrame(() => {
    pzRaf = 0;
    for (const x of pzQ) { try { const ts = x.timeScale(); ts.scrollToPosition(ts.scrollPosition(), false); } catch {} }
    pzQ.clear();
  });
}
function pzSet(c, r) {
  const had = PZR.has(c);
  if (r) PZR.set(c, r); else if (had) PZR.delete(c); else return;
  pzKick(c);
  if (c === chart && had !== !!r) syncPzPill();
}
function pzResetAll() { for (const c of [...PZR.keys()]) pzSet(c, null); }
function syncPzPill() { $('#pzAuto').hidden = !PZR.has(chart); }
$('#pzAuto').addEventListener('click', () => pzSet(chart, null));

// 마우스·터치가 어느 차트의 가격 축 위인지
function pzTarget(e) {
  const el = e.target.closest && e.target.closest('.chart-area .chart');
  if (!el) return null;
  const c = el === $('#mainChart') ? chart : ([...PANES.values()].find(P => P.el.contains(el)) || {}).chart;
  if (!c || !pzSeriesOf(c)) return null;
  const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, H = pzHeight(c);
  return { c, el, x, y, H, onAxis: x > paneW(c) && y >= 0 && y <= H };
}
let pzLastTap = { t: 0, c: null };
$('.chart-area').addEventListener('pointerdown', e => {
  if (e.button !== 0 || RP.picking) return;
  const t = pzTarget(e);
  if (!t) return;
  if (t.onAxis) { // 가격 축 끌기
    const now = performance.now();
    if (now - pzLastTap.t < 320 && pzLastTap.c === t.c) { pzLastTap = { t: 0, c: null }; e.preventDefault(); pzSet(t.c, null); return; } // 두 번 누르면 자동 맞춤
    pzLastTap = { t: now, c: t.c };
    const base = PZR.get(t.c) || pzBase(t.c);
    if (!base) return;
    e.preventDefault(); e.stopPropagation();
    const top = t.el.getBoundingClientRect().top, H = t.H, y0 = H - t.y, pad = (H - 1) * .2;
    const move = ev => {
      const y = Math.max(0, H - (ev.clientY - top));
      pzSet(t.c, pzScale(t.c, base, Math.max(.05, (y0 + pad) / (y + pad)))); // 라이브러리와 같은 계산 (위로 끌면 늘어남)
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return;
  }
  // 차트 안을 마우스로 끌면 위아래로도 자유롭게 옮긴다 (좌우는 차트가 알아서). 자동 맞춤 중이면 위아래로 12px 넘게,
  // 옆보다 위아래로 더 크게 끌 때 그 자리 범위를 직접 정한 범위로 바꿔 옮긴다 ("자동 맞춤" 버튼·가격 축 더블클릭으로 되돌림).
  // 끈 거리(픽셀)만큼 옮긴다. 예전처럼 커서 아래 가격을 매번 다시 읽으면 옮긴 범위가 되먹임돼 절반만 움직이거나 떨렸다.
  // 휴대폰: 메인 캔들 차트에서는 손가락으로도 위아래·좌우로 자유롭게 옮긴다 (페이지 스크롤 대신).
  // 아래 지표 창은 위아래로 쓸면 페이지가 스크롤되게 그대로 둔다. 두 손가락(확대·축소)이 되면 손을 뗀다
  const touch = e.pointerType === 'touch';
  if (touch && t.c !== chart) return;
  if (S.tool !== 'cursor' || e.shiftKey || t.y > t.H) return; // 아래 시간축 위에서는 하지 않는다
  if (touch) { TOUCHES.add(e.pointerId); if (TOUCHES.size > 1) return; }
  // 위아래로 옮기기 시작하면 그 끌기의 좌우 이동도 여기서 맡는다. 가격 범위를 다시 계산하게 하는 갱신(시간축 제자리 두기)이
  // 라이브러리가 하던 끌기를 끊어서, 라이브러리 끌기는 잠시 끄고 좌우·위아래를 한곳에서 같이 옮긴다 (도형 끌기와 같은 방식)
  const c = t.c, ts = c.timeScale(), x0 = e.clientX, y0 = e.clientY, manual = PZR.has(c);
  let base = null, xOn = 0, posOn = 0, pxPerBar = 0;
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (DW.drag) return; // 도형을 옮기는 중
    if (touch && TOUCHES.size > 1) return up(); // 두 손가락 확대·축소는 차트에 맡긴다
    if (!(ev.buttons & 1)) return up(); // 창 밖에서 버튼을 뗀 경우
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!base) {
      if (manual ? Math.abs(dy) < 2 : Math.abs(dy) < 12 || Math.abs(dy) < Math.abs(dx) / 2) return;
      base = PZR.get(c) || pzBase(c); // 누른 곳부터 끈 거리 전부를 옮겨, 잡은 자리가 커서를 따라오게
      pxPerBar = ts.options().barSpacing; // 지금 봉 간격 (확대·축소하면 바뀐다)
      if (!base || !(pxPerBar > 0)) { base = null; return up(); }
      xOn = dx; posOn = ts.scrollPosition();
      c.applyOptions({ handleScroll: Object.assign({}, hsOf(c), { pressedMouseMove: false, horzTouchDrag: false, vertTouchDrag: false }) });
    }
    const ps = c.priceScale('right').options(), mg = ps.scaleMargins || { top: .1, bottom: .1 }, span = pzHeight(c) * (1 - mg.top - mg.bottom);
    if (!(span > 0)) return;
    const lo = pzIn(c, base.min), hi = pzIn(c, base.max), d = dy * (hi - lo) / span * (ps.invertScale ? -1 : 1);
    PZR.set(c, { min: pzOut(c, lo + d), max: pzOut(c, hi + d) }); // 아래로 끌면 위쪽 가격이 보인다
    if (c === chart) syncPzPill();
    ts.scrollToPosition(posOn - (dx - xOn) / pxPerBar, false); // 오른쪽으로 끌면 예전 봉이 보인다. 이 갱신으로 가격 범위도 다시 계산된다
  };
  const up = () => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (base) c.applyOptions({ handleScroll: hsOf(c) });
    base = null;
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}, true);
$('.chart-area').addEventListener('wheel', e => { // 가격 축 위에서 휠: 늘이기·줄이기
  const t = pzTarget(e);
  if (!t || !t.onAxis) return;
  const base = PZR.get(t.c) || pzBase(t.c);
  if (!base) return;
  e.preventDefault(); e.stopPropagation();
  pzSet(t.c, pzScale(t.c, base, e.deltaY > 0 ? 1.1 : 1 / 1.1));
}, { capture: true, passive: false });
$('.chart-area').addEventListener('dblclick', e => { const t = pzTarget(e); if (t && t.onAxis) { e.preventDefault(); pzSet(t.c, null); } }, true);
