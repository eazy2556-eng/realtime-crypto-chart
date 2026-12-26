// ───────── 주식·지수 상세: 가격 · 범위 · 차트 · 장중 거래량 · 업종과 비교 · 같은 업종 종목 · 종목 정보 · 관련 뉴스 ─────────
// 봉은 Yahoo Finance(주식 중계 서버 경유)에서 장중 1분마다 새로 받고, 그 사이의 가격은 실시간 스트림(data-stock.js)이 고친다
'use strict';
const SV = { el: null, sym: '', iv: '1d', chart: null, series: null, vol: null, maS: {}, bars: [], meta: null, tapeI: 0 };
// [봉 단위, 이름, 받아 올 기간]
const SV_IVS = [['5m', '5분', '5d'], ['15m', '15분', '1mo'], ['60m', '1시간', '3mo'], ['1d', '일', '2y'], ['1wk', '주', '10y']];
const SV_MS = { '5m': 5 * MIN, '15m': 15 * MIN, '60m': HOUR, '1d': 20 * HOUR, '1wk': 7 * DAY }; // 봉 하나가 맡는 시간 (일봉은 장 시작 시각부터라 하루보다 짧게 잡는다)
const svVol = v => !isN(v) || v <= 0 ? '—' : fmtKrw(v) + ((Stk.info(SV.sym) || {}).idx ? '' : '주'); // 지수의 거래량은 단위가 제각각이라 숫자만
const StockView = {
  name: 'stock',
  mount(el, route) {
    SV.el = el; el.className = 'view wide'; SV.sym = (route.arg || '').toUpperCase(); SV.bars = []; SV.meta = Stk.meta.get(SV.sym) || null;
    const sym = SV.sym, id = 's:' + sym, e = Stk.info(sym);
    if (!sym || !MB.CONFIG.relay || !/^[A-Z0-9^.=&-]{1,16}$/.test(sym)) { el.innerHTML = `<div class="empty"><b>종목 정보를 찾을 수 없어요</b>기호를 다시 확인해 주세요<div style="margin-top:14px"><a class="btn" href="#/market">시장으로</a></div></div>`; return; }
    User.sawCoin(id);
    const sid = Stk.sid(sym);
    el.innerHTML = `<div id="svTape"></div><div class="coin-head" id="svHead"></div>`
      + `<div class="two" style="margin-top:18px"><div class="stack">`
      + `<div class="card w"><h3>차트<span class="sp"></span><span class="seg" id="svIv" role="group" aria-label="봉 단위">${SV_IVS.map(([k, l]) => `<button type="button" data-act="iv" data-v="${k}">${l}</button>`).join('')}</span></h3>`
      + `<div style="display:flex;gap:6px;align-items:center;margin:-2px 0 8px;flex-wrap:wrap"><span id="svMa" style="display:flex;gap:6px">${[20, 60, 120].map(n => `<button type="button" class="chip" style="height:26px;padding:0 10px;font-size:12px" data-act="ma" data-v="${n}">MA${n}</button>`).join('')}</span><span class="sub num" id="svOhlc" style="font-size:12px;color:var(--muted);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>`
      + (sid ? `<button type="button" class="btn sm primary" data-chart="${esc(sid)}" title="${/:stock:/.test(sid) ? '내 지표·작도가 있는 내 차트에서 열어요' : '이 지수를 따라가는 선물을 내 차트에서 열어요'}">${icon('chart', 14)}내 차트로 보기</button>` : '') + `</div><div class="mini-chart" id="svChart"></div></div>`
      + `<div class="card w" id="svVol"><h3>장중 거래량<small>최근 거래일 누적 · 지난 20거래일 같은 시각 평균과 비교</small></h3><div class="spin"></div></div>`
      + `<div class="card w" id="svNews"></div></div><div class="stack">`
      + `<div class="card w" id="svCmp"></div><div class="card w" id="svPeers" hidden></div><div class="card w" id="svInfo"></div></div></div>`;
    const quotes = () => { this.head(); this.cmp(); this.peers(); };
    this.offs = [bus.on('stk', quotes), bus.on('mkt:idx', quotes), bus.on('stk:live', () => this.liveBar()), bus.on('stk:conn', () => this.head()), bus.on('news:derived', () => { this.news(); this.tape(); }), bus.on('watch', () => this.head()), bus.on('theme', () => this.buildChart())];
    el.addEventListener('click', this.click = ev => this.onClick(ev));
    this.timers = [setInterval(() => { if (!document.hidden && this.isLive()) { this.loadBars(true); if (!this.inList()) Stk.loadSyms([sym]); } }, 60000), setInterval(() => { SV.tapeI++; this.tape(); }, 6000)];
    this.tape(); this.head(); this.news(); this.cmp(); this.peers(); this.info(); this.buildChart(); this.loadVol();
    if (!Stk.get(sym)) Stk.loadSyms([sym]);
    $('#main').scrollTop = 0;
  },
  unmount() { for (const f of this.offs || []) f(); for (const t of this.timers || []) clearInterval(t); SV.el && SV.el.removeEventListener('click', this.click); this.ro && this.ro.disconnect(); if (SV.chart) { try { SV.chart.remove(); } catch {} SV.chart = null; } SV.el = null; },
  // 시세가 주기적으로 들어오는 목록(종목 목록·지수)에 있는가. 아니면 이 화면이 직접 받는다
  inList() { const e = Stk.info(SV.sym); return !!e && !e.dyn; },
  // 지금 값이 움직이는 때인가 (환율·원자재·해외 지수는 거의 하루 종일 움직인다)
  isLive() { const e = Stk.info(SV.sym) || {}; if (e.idx && e.grp !== 'kr' && e.grp !== 'us') return true; return Mkt.sessions()[Stk.mkOf(SV.sym)].st !== 'closed'; },
  tape() { const b = $('#svTape', SV.el); if (b) { const save = MV.tapeI; MV.tapeI = SV.tapeI; b.innerHTML = UI.tape(); MV.tapeI = save; } },
  quote() { // 지금 값·전일 종가: 주기적으로 받는 시세가 있으면 그것, 없으면 차트와 같이 온 정보
    const q = Stk.get(SV.sym), m = SV.meta;
    const px = q ? q.p : m ? m.regularMarketPrice : NaN, prev = q && isN(q.prev) ? q.prev : m && isN(m.previousClose) ? m.previousClose : NaN;
    return { px, prev, ch: isN(px) && isN(prev) && prev ? (px / prev - 1) * 100 : NaN, t: q ? q.lt || q.t : m && m.regularMarketTime ? m.regularMarketTime * 1000 : 0, sp: q ? q.sp : null };
  },
  head() {
    const b = $('#svHead', SV.el), sym = SV.sym, id = 's:' + sym, e = Stk.info(sym) || {}, m = SV.meta, Q = this.quote();
    if (!b) return;
    const diff = isN(Q.px) && isN(Q.prev) ? Q.px - Q.prev : NaN;
    const rng = (lo, hi, cur) => isN(lo) && isN(hi) && hi > lo ? `<span class="range"><span class="num">${Stk.fmt(sym, lo)}</span><i style="--p:${clamp((cur - lo) / (hi - lo) * 100, 0, 100).toFixed(0)}"></i><span class="num">${Stk.fmt(sym, hi)}</span></span>` : '—';
    let dl = m ? m.regularMarketDayLow : NaN, dh = m ? m.regularMarketDayHigh : NaN;
    if (!isN(dl) && Q.sp && Q.sp.length) { dl = Math.min(...Q.sp); dh = Math.max(...Q.sp); }
    b.innerHTML = `${UI.coinIcon(id, 'lg')}<div class="t"><div class="meta"><span>${esc(Stk.exName(sym))}</span>${!e.idx && SECTORS[e.sec] ? `<span class="tag">${esc(SECTORS[e.sec])}</span>` : ''}${m && m.instrumentType === 'ETF' && !e.etf ? '<span class="tag">ETF</span>' : ''}</div>`
      + `<h1>${esc(Stk.name(sym))}<small>${esc(Stk.code(sym))}</small>${UI.heart(id)}</h1><div class="p"><b class="num" data-f="px" data-sym="${esc(id)}">${Stk.fmt(sym, Q.px)}</b><span class="num ${cls(Q.ch)}" data-f="pct" data-sym="${esc(id)}">${fmtPct(Q.ch)}</span>`
      + (isN(diff) && sym !== '^TNX' ? `<small class="num ${cls(diff)}" style="font-size:13px;font-weight:400">${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Stk.fmt(sym, Math.abs(diff)).replace(/(\.\d\d)\d+$/, '$1')}</small>` : '') + `</div>`
      + `<div class="meta" style="margin-top:4px">${Q.t ? fullTime(Q.t) + ' 기준 · ' : ''}${esc(Stk.delayText(sym))}</div></div>`
      + `<dl class="stat-grid"><dt>1일 범위</dt><dd>${rng(dl, dh, Q.px)}</dd><dt>거래량</dt><dd class="num">${m ? svVol(m.regularMarketVolume) : '—'}</dd>`
      + `<dt>52주 범위</dt><dd>${m ? rng(m.fiftyTwoWeekLow, m.fiftyTwoWeekHigh, Q.px) : '—'}</dd><dt>전일 종가</dt><dd class="num">${Stk.fmt(sym, Q.prev)}</dd></dl>`;
  },
  buildChart() {
    const box = $('#svChart', SV.el);
    if (!box) return;
    if (SV.chart) { try { SV.chart.remove(); } catch {} SV.chart = null; }
    for (const x of $$('#svIv button', SV.el)) x.setAttribute('aria-pressed', x.dataset.v === SV.iv);
    for (const x of $$('#svMa button', SV.el)) { const on = CV.ma.has(+x.dataset.v); x.setAttribute('aria-pressed', on); x.style.boxShadow = on ? `inset 0 -2px 0 ${MA_COL[x.dataset.v]}` : ''; }
    const LC = window.LightweightCharts;
    if (!LC) { box.innerHTML = '<div class="empty">차트 도구를 불러오지 못했어요</div>'; return; }
    box.innerHTML = '';
    const up = cssv('--up'), down = cssv('--down'), line = cssv('--line'), intraday = /m$/.test(SV.iv);
    SV.chart = LC.createChart(box, { width: box.clientWidth, height: box.clientHeight, layout: { background: { type: 'solid', color: 'transparent' }, textColor: cssv('--muted'), fontSize: 11, fontFamily: cssv('--ui') },
      grid: { vertLines: { color: line }, horzLines: { color: line } }, rightPriceScale: { borderColor: line }, timeScale: { borderColor: line, timeVisible: intraday, rightOffset: 4 },
      crosshair: { mode: LC.CrosshairMode.Normal }, localization: { locale: 'ko-KR', timeFormatter: s => { const d = new Date(s * 1000); return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${intraday ? pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) : ''}`; } }, handleScale: { axisPressedMouseMove: { time: true, price: false } } });
    SV.vol = SV.chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false });
    SV.chart.priceScale('v').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    const kr = Stk.mkOf(SV.sym) === 'kr' && !(Stk.info(SV.sym) || {}).idx;
    SV.series = SV.chart.addCandlestickSeries({ upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down, priceFormat: kr ? { type: 'price', precision: 0, minMove: 1 } : { type: 'price', precision: 2, minMove: 0.01 } });
    SV.maS = {};
    for (const n of CV.ma) SV.maS[n] = SV.chart.addLineSeries({ color: MA_COL[n], lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    SV.chart.subscribeCrosshairMove(p => { const d = p && p.seriesData && p.seriesData.get(SV.series); SV.hover = !!(d && d.open !== undefined); this.ohlc(SV.hover ? { o: d.open, h: d.high, l: d.low, c: d.close } : null); });
    this.ro && this.ro.disconnect();
    this.ro = new ResizeObserver(() => { if (SV.chart && box.clientWidth) SV.chart.applyOptions({ width: box.clientWidth, height: box.clientHeight }); });
    this.ro.observe(box);
    if (SV.bars.length) this.setBars(true); else this.loadBars();
  },
  // 스트림으로 온 가격을 마지막 봉에 반영한다. 다음 봉 차례로 넘어갔으면 봉을 새로 받는다 (15초에 한 번까지)
  liveBar() {
    const q = Stk.get(SV.sym), b = SV.bars[SV.bars.length - 1];
    if (!q || !q.lt || !b || !SV.series || q.lt < b.t) return;
    if (q.lt >= b.t + SV_MS[SV.iv]) { if (Date.now() - (SV.liveAt || 0) > 15000) { SV.liveAt = Date.now(); this.loadBars(true); } return; }
    if (q.p === b.c) return;
    b.c = q.p; if (q.p > b.h) b.h = q.p; if (q.p < b.l) b.l = q.p;
    SV.series.update({ time: ltSec(b.t), open: b.o, high: b.h, low: b.l, close: b.c });
    if (!SV.hover) this.ohlc();
  },
  ohlc(b) {
    const el = $('#svOhlc', SV.el); if (!el) return;
    b = b || SV.bars[SV.bars.length - 1];
    if (!b) { el.textContent = ''; return; }
    const ch = (b.c / b.o - 1) * 100, f = v => Stk.fmt(SV.sym, v).replace(/원$/, '');
    el.innerHTML = `시 ${f(b.o)} · 고 ${f(b.h)} · 저 ${f(b.l)} · 종 ${f(b.c)} <span class="${cls(ch)}">${fmtPct(ch)}</span>`;
  },
  async loadBars(quiet) {
    const sym = SV.sym, iv = SV.iv, range = SV_IVS.find(x => x[0] === iv)[2];
    try {
      const d = await Stk.chart(sym, range, iv);
      d.bars = await Stk.krBars(sym, iv, d.bars); // 한국 종목은 오늘 봉을 실시간 값으로 덮는다
      if (!SV.el || SV.sym !== sym || SV.iv !== iv) return;
      const first = !SV.meta;
      SV.bars = d.bars; SV.meta = d.meta;
      if (!Stk.info(sym)) { Stk.remember(sym, d.meta.shortName || d.meta.longName || sym); document.title = `마켓 보드 — ${Stk.name(sym)}`; }
      this.setBars(!quiet);
      this.head(); this.info();
      if (first) this.cmp();
    } catch (e) {
      if (!quiet && $('#svChart', SV.el) && !SV.bars.length) $('#svChart', SV.el).innerHTML = `<div class="empty"><b>차트 데이터를 받지 못했어요</b>${Stk.info(sym) ? '잠시 뒤 다시 시도해 주세요' : '없는 기호이거나 지원하지 않는 종목일 수 있어요'}</div>`;
    }
  },
  setBars(fit) {
    if (!SV.series) return;
    const up = cssv('--up'), down = cssv('--down');
    SV.series.setData(SV.bars.map(b => ({ time: ltSec(b.t), open: b.o, high: b.h, low: b.l, close: b.c })));
    SV.vol.setData(SV.bars.map(b => ({ time: ltSec(b.t), value: b.v, color: (b.c >= b.o ? up : down) + '66' })));
    for (const n in SV.maS) SV.maS[n].setData(smaArr(SV.bars, +n));
    if (fit) SV.chart.timeScale().setVisibleLogicalRange({ from: SV.bars.length - 110, to: SV.bars.length + 3 });
    this.ohlc();
  },
  // 최근 거래일의 누적 거래량을 지난 20거래일의 같은 시각 평균과 견준다 (1시간 봉 기준)
  async loadVol() {
    const sym = SV.sym, box = $('#svVol', SV.el);
    try {
      const d = await Stk.chart(sym, '1mo', '60m');
      d.bars = await Stk.krBars(sym, '60m', d.bars);
      if (SV.sym !== sym || !SV.el) return;
      const off = (d.meta.gmtoffset || 0) * 1000, days = new Map();
      for (const b of d.bars) { const k = Math.floor((b.t + off) / DAY), a = days.get(k) || days.set(k, []).get(k); a.push(b); }
      const keys = [...days.keys()].sort((a, b) => a - b).filter(k => days.get(k).some(b => b.v > 0));
      if (keys.length < 6) throw new Error('자료 부족');
      const trim = a => a.filter((b, i) => b.v > 0 || i < a.length - 1); // 맨 끝에 붙는 거래량 0짜리 '지금 값' 봉은 뺀다
      const today = trim(days.get(keys[keys.length - 1])), prev = keys.slice(-21, -1).map(k => trim(days.get(k)));
      const n = Math.max(...prev.map(a => a.length)), cum = a => { let s = 0; return a.map(b => (s += b.v)); };
      const avgC = new Array(n).fill(0);
      for (const a of prev) { const c = cum(a); for (let i = 0; i < n; i++) avgC[i] += (c[Math.min(i, c.length - 1)] || 0) / prev.length; }
      const todC = cum(today), k = Math.min(todC.length, n), cur = todC[todC.length - 1] || 0, last = today[today.length - 1], live = this.isLive() && Date.now() - last.t < HOUR;
      const frac = live ? clamp((Date.now() - last.t) / HOUR, 0.05, 1) : 1, exp = (k > 1 ? avgC[k - 2] : 0) + (avgC[k - 1] - (k > 1 ? avgC[k - 2] : 0)) * frac, ratio = exp > 0 ? cur / exp * 100 : NaN, full = avgC[n - 1];
      const W = 560, H = 150, max = Math.max(full, cur) * 1.05 || 1, X = i => (i / n * (W - 8) + 4).toFixed(1), Y = v => (H - 18 - v / max * (H - 30)).toFixed(1);
      const avgPts = ['4,' + Y(0)].concat(avgC.map((v, i) => X(i + 1) + ',' + Y(v))).join(' ');
      const endX = X(k - 1 + frac), todPts = ['4,' + Y(0)].concat(todC.slice(0, k).map((v, i) => (i === k - 1 ? endX : X(i + 1)) + ',' + Y(v))).join(' ');
      const ref = prev[prev.length - 1].length >= today.length ? prev[prev.length - 1] : today, lab = i => ref[i] ? hhmm(ref[i].t) : '', dt = new Date(last.t);
      box.hidden = false;
      box.innerHTML = `<h3>장중 거래량<small>${dt.getMonth() + 1}월 ${dt.getDate()}일 누적 · 지난 ${prev.length}거래일 같은 시각 평균과 비교</small></h3><div class="flow"><small>${live ? '지금까지 거래량' : '이날 거래량'}</small><b>${svVol(cur)} · 평소의 <em class="num">${isN(ratio) ? ratio.toFixed(0) + '%' : '—'}</em></b><small>같은 시각 평균 ${svVol(exp)} · 하루 평균 ${svVol(full)}</small></div>`
        + `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" role="img" aria-label="누적 거래량과 평균"><polyline points="${avgPts}" fill="none" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="4 4"/><polygon points="${todPts} ${endX},${Y(0)}" fill="var(--accent-soft)"/><polyline points="${todPts}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`
        + [0, Math.floor(n / 2), n - 1].map((i, j) => `<text x="${X(j === 2 ? n : i)}" y="${H - 3}" font-size="10" fill="var(--muted)" text-anchor="${j === 0 ? 'start' : j === 2 ? 'end' : 'middle'}">${lab(i)}${j === 2 ? '~' : ''}</text>`).join('') + `</svg>`
        + `<div class="legend" style="margin-top:4px"><span><i class="dot" style="background:var(--accent)"></i>${dt.getMonth() + 1}월 ${dt.getDate()}일 누적</span><span><i class="dot" style="background:var(--faint)"></i>평균</span><span class="sp"></span><span>시각은 내 시간대 기준</span></div><p class="muted" style="font-size:12px;margin-top:6px">1시간 봉을 더한 값이라 장 마감 동시호가 등이 빠져, 위의 하루 거래량보다 적게 나올 수 있어요.</p>`;
    } catch { if (box) box.hidden = true; }
  },
  cmp() {
    const box = $('#svCmp', SV.el), sym = SV.sym, e = Stk.info(sym) || {};
    if (!box) return;
    if (e.idx) { // 지수: 같은 묶음의 다른 지수를 나란히
      const g = Mkt.IDX.filter(x => x[2] === e.grp && x[0] !== sym), more = e.grp === 'kr' || e.grp === 'us' ? Mkt.IDX.filter(x => x[2] === (e.grp === 'kr' ? 'us' : 'kr')).slice(0, 3) : Mkt.IDX.filter(x => Mkt.IDX_MAIN.includes(x[0]) && x[2] !== e.grp).slice(0, 4);
      box.innerHTML = `<h3>함께 보는 지표<small>${hhmm(Mkt.idxAt || Date.now())} 기준</small></h3>` + g.concat(more).map(([s, n]) => UI.idxCard(s, n, true)).join('');
      return;
    }
    const mk = Stk.mkOf(sym), Q = this.quote(), me = Q.ch;
    if (!isN(me)) { box.innerHTML = '<h3>업종·지수와 비교</h3><div class="spin"></div>'; return; }
    const st = e.sec && !e.etf ? sectorStats(mk).find(s => s.sec === e.sec) : null, hasSec = !!st && st.n > 1;
    const idxs = mk === 'kr' ? [/\.KQ$/.test(sym) ? ['^KQ11', '코스닥'] : ['^KS11', '코스피']] : [['^GSPC', 'S&P 500'], ['^IXIC', '나스닥']];
    const base = hasSec ? st.ch : (Mkt.idx[idxs[0][0]] || {}).ch, diff = me - base;
    const bar = (label, sub, v) => `<div class="cmp-row"><span><b>${esc(label)}</b><small>${sub}</small></span><span class="cmp-bar"><i style="--p:${clamp(50 + (v || 0) * 8, 3, 97).toFixed(1)};background:${v >= 0 ? 'var(--up)' : 'var(--down)'}"></i></span><span class="num ${cls(v)}" style="text-align:right">${fmtPct(v)}</span></div>`;
    box.innerHTML = `<h3>업종·지수와 비교<small>오늘 등락률</small></h3>`
      + (isN(diff) ? `<div class="flow"><small>오늘의 흐름</small><b>${hasSec ? '업종' : '지수'}보다 <em>${Math.abs(diff) < 0.2 ? '비슷했어요' : diff > 0 ? '강했어요' : '약했어요'}</em></b><small>${hasSec ? esc(SECTORS[e.sec]) + ' 업종' : esc(idxs[0][1])} 대비 ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(2)}%p</small></div>` : '')
      + bar(Stk.name(sym), '이 종목', me) + (hasSec ? bar(SECTORS[e.sec], `${st.n}종목 평균`, st.ch) : '') + idxs.map(([s, n]) => Mkt.idx[s] ? bar(n, '지수', Mkt.idx[s].ch) : '').join('')
      + (hasSec ? `<p class="muted" style="font-size:12.5px;margin-top:10px">${esc(SECTORS[e.sec])} ${st.n}종목 중 <span class="up">${st.up}개 상승</span> · ${st.n - st.up - st.dn}개 보합 · <span class="down">${st.dn}개 하락</span> <span title="이 사이트가 추린 주요 종목만 셉니다">(주요 종목 기준)</span></p>` : '');
  },
  peers() {
    const box = $('#svPeers', SV.el), sym = SV.sym, e = Stk.info(sym) || {};
    if (!box) return;
    if (e.idx || !e.sec) { box.hidden = true; return; }
    const list = stockRank(Stk.mkOf(sym), e.etf ? 'etf' : 'cap', e.sec, 12).filter(s => s !== sym).slice(0, 8);
    box.hidden = !list.length;
    box.innerHTML = `<h3>${e.etf ? '다른 ETF' : '같은 업종 종목'}<small>${esc(SECTORS[e.sec] || '')}${e.etf ? '' : ' · 큰 종목순'}</small></h3>` + list.map(UI.stockMini).join('');
    MB.paintLive();
  },
  info() {
    const box = $('#svInfo', SV.el), sym = SV.sym, e = Stk.info(sym) || {}, m = SV.meta, Q = this.quote();
    if (!box) return;
    if (!m) { box.innerHTML = `<h3>종목 정보</h3><div class="spin"></div>`; return; }
    const far = v => isN(v) && isN(Q.px) && v ? ` <span class="${cls(Q.px / v - 1)}">${fmtPct((Q.px / v - 1) * 100, 1)}</span>` : '';
    const year = m.firstTradeDate ? new Date(m.firstTradeDate * 1000).getFullYear() : 0;
    box.innerHTML = `<h3>${e.idx ? '지표 정보' : '종목 정보'}<small>Yahoo Finance</small></h3><dl class="kv"><dt>${e.idx ? '구분' : '거래소'}</dt><dd>${esc(Stk.exName(sym))}</dd>`
      + (!e.idx && SECTORS[e.sec] ? `<dt>업종</dt><dd>${esc(SECTORS[e.sec])}</dd>` : '') + (m.currency ? `<dt>통화</dt><dd>${esc(m.currency)}</dd>` : '')
      + `<dt>52주 최고</dt><dd class="num">${Stk.fmt(sym, m.fiftyTwoWeekHigh)}${far(m.fiftyTwoWeekHigh)}</dd><dt>52주 최저</dt><dd class="num">${Stk.fmt(sym, m.fiftyTwoWeekLow)}${far(m.fiftyTwoWeekLow)}</dd>`
      + `<dt>전일 종가</dt><dd class="num">${Stk.fmt(sym, Q.prev)}</dd>` + (m.regularMarketVolume > 0 ? `<dt>거래량</dt><dd class="num">${svVol(m.regularMarketVolume)}</dd>` : '')
      + (m.longName ? `<dt>영문 이름</dt><dd style="white-space:normal;max-width:220px">${esc(m.longName)}</dd>` : '') + (year > 1900 ? `<dt>시세 자료 시작</dt><dd class="num">${year}년</dd>` : '') + `</dl>`
      + `<p class="muted" style="font-size:12px;margin-top:10px">52주 최고·최저 옆의 숫자는 지금 값이 그보다 얼마나 떨어져 있는지예요. ${esc(Stk.delayText(sym))}.</p>`;
  },
  news() {
    const box = $('#svNews', SV.el), sym = SV.sym, e = Stk.info(sym) || {};
    if (!box) return;
    let items = News.query({ coin: 's:' + sym }).slice(0, 6), own = items.length > 0;
    // 지수는 종목 꼬리표가 붙는 기사가 없어서 그 시장 뉴스를 보여 준다
    if (!own && e.idx) items = News.query({ tab: e.grp === 'kr' ? 'kr' : 'us' }).slice(0, 6);
    box.innerHTML = `<h3>뉴스<small>${own ? esc(Stk.name(sym)) + ' 관련 최신 뉴스' : e.idx ? (e.grp === 'kr' ? '국내 증시' : '해외 증시') + ' 최신 뉴스' : ''}</small><span class="sp"></span>${own ? `<a class="btn sm ghost" href="#/news?stock=${encodeURIComponent(sym)}">더보기 ${icon('chevR', 14)}</a>` : ''}</h3>`
      + (items.length ? `<div style="margin:0 -16px -14px">${items.map(it => UI.newsRow(it, { compact: true })).join('')}</div>` : '<p class="muted" style="font-size:13px">최근 며칠 사이 이 종목이 제목에 나온 뉴스가 없어요.</p>');
    MB.paintLive();
  },
  onClick(e) {
    const tp = e.target.closest('[data-tape]');
    if (tp) { const n = News.top.length || 1; SV.tapeI = (SV.tapeI + +tp.dataset.tape + n) % n; this.tape(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'iv') { SV.iv = b.dataset.v; SV.bars = []; this.buildChart(); }
    else if (b.dataset.act === 'ma') { const n = +b.dataset.v; if (CV.ma.has(n)) CV.ma.delete(n); else CV.ma.add(n); store.set('coinMa', [...CV.ma]); this.buildChart(); }
  },
};
MB.StockView = StockView;
