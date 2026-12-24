// ───────── 종목 상세: 가격 · 범위 · 작은 차트 · 장중 거래량 · 시장과 비교 · 선물 지표 · 관련 뉴스 ─────────
'use strict';
const CV = { el: null, sym: '', iv: '1h', ma: new Set(store.get('coinMa', [20, 60])), chart: null, series: null, vol: null, maS: {}, bars: [], year: null, tapeI: 0 };
const CV_IVS = [['15m', '15분'], ['1h', '1시간'], ['4h', '4시간'], ['1d', '일'], ['1w', '주']];
const MA_COL = { 20: '#f0b90b', 60: '#eb40b5', 120: '#4c9aff' };
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
// 차트 도구는 시간축을 UTC로 그린다. 봉 시각에 내 시간대 차이를 더해 넘겨서 축과 십자선이 내 시각으로 보이게 한다
const ltSec = t => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 1000);
function smaArr(bars, n) { const out = []; let s = 0; for (let i = 0; i < bars.length; i++) { s += bars[i].c; if (i >= n) s -= bars[i - n].c; if (i >= n - 1) out.push({ time: ltSec(bars[i].t), value: s / n }); } return out; }
const CoinView = {
  name: 'coin',
  mount(el, route) {
    CV.el = el; el.className = 'view wide'; CV.sym = (route.arg || '').toUpperCase(); CV.bars = []; CV.year = null;
    const sym = CV.sym;
    if (!sym || (Mkt.syms.size && !Mkt.syms.has(sym))) { el.innerHTML = `<div class="empty"><b>종목 정보를 찾을 수 없어요</b>바이낸스 현물(USDT)에 있는 종목만 볼 수 있어요<div style="margin-top:14px"><a class="btn" href="#/market">시장으로</a></div></div>`; return; }
    User.sawCoin(sym);
    el.innerHTML = `<div id="cvTape"></div><div class="coin-head" id="cvHead"></div>`
      + `<div class="two" style="margin-top:18px"><div class="stack">`
      + `<div class="card w"><h3>차트<span class="sp"></span><span class="seg" id="cvIv" role="group" aria-label="봉 단위">${CV_IVS.map(([k, l]) => `<button type="button" data-act="iv" data-v="${k}">${l}</button>`).join('')}</span></h3>`
      + `<div style="display:flex;gap:6px;align-items:center;margin:-2px 0 8px;flex-wrap:wrap"><span id="cvMa" style="display:flex;gap:6px">${[20, 60, 120].map(n => `<button type="button" class="chip" style="height:26px;padding:0 10px;font-size:12px" data-act="ma" data-v="${n}">MA${n}</button>`).join('')}</span><span class="sub num" id="cvOhlc" style="font-size:12px;color:var(--muted);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>`
      + `<button type="button" class="btn sm primary" data-chart="${esc(Mkt.sid(sym))}">${icon('chart', 14)}내 차트로 보기</button></div><div class="mini-chart" id="cvChart"></div></div>`
      + `<div class="card w" id="cvVol"><h3>장중 거래량<small>오늘 누적 · 지난 20일 같은 시각 평균과 비교</small></h3><div class="spin"></div></div>`
      + `<div class="card w" id="cvNews"></div></div><div class="stack">`
      + `<div class="card w" id="cvCmp"></div><div class="card w" id="cvDeriv" hidden></div><div class="card w" id="cvInfo"></div></div></div>`;
    this.offs = [bus.on('tick', () => this.live()), bus.on('mkt:cg', () => { this.head(); this.info(); }), bus.on('news:derived', () => { this.news(); this.tape(); }), bus.on('watch', () => this.head()), bus.on('theme', () => this.buildChart())];
    el.addEventListener('click', this.click = e => this.onClick(e));
    this.timers = [setInterval(() => { if (!document.hidden) this.loadBars(true); }, 30000), setInterval(() => { if (!document.hidden) this.cmp(); }, 10000), setInterval(() => { CV.tapeI++; this.tape(); }, 6000)];
    this.tape(); this.head(); this.news(); this.cmp(); this.info(); this.buildChart(); this.loadYear(); this.loadVol(); this.loadDeriv();
    $('#main').scrollTop = 0;
  },
  unmount() { for (const f of this.offs || []) f(); for (const t of this.timers || []) clearInterval(t); CV.el && CV.el.removeEventListener('click', this.click); this.ro && this.ro.disconnect(); if (CV.chart) { try { CV.chart.remove(); } catch {} CV.chart = null; } CV.el = null; },
  tape() { const b = $('#cvTape', CV.el); if (b) { const save = MV.tapeI; MV.tapeI = CV.tapeI; b.innerHTML = UI.tape(); MV.tapeI = save; } },
  head() {
    const b = $('#cvHead', CV.el), sym = CV.sym, t = Mkt.get(sym) || {}, p = Mkt.pct(sym), c = Mkt.cg.by.get(sym), y = CV.year;
    if (!b) return;
    const volRank = [...Mkt.tick.entries()].filter(x => !Mkt.isStable(x[0])).sort((a, z) => z[1].q - a[1].q).findIndex(x => x[0] === sym) + 1;
    const rng = (lo, hi, cur) => isN(lo) && isN(hi) && hi > lo ? `<span class="range"><span class="num">$${fmtPrice(lo)}</span><i style="--p:${clamp((cur - lo) / (hi - lo) * 100, 0, 100).toFixed(0)}"></i><span class="num">$${fmtPrice(hi)}</span></span>` : '—';
    b.innerHTML = `${UI.coinIcon(sym, 'lg')}<div class="t"><div class="meta"><span>바이낸스 현물</span>${c && c.rank ? `<span class="tag">시가총액 ${c.rank}위</span>` : ''}${Mkt.fut.has(sym) ? '<span class="tag">선물 있음</span>' : ''}</div>`
      + `<h1>${esc(Mkt.koName(sym))}<small>${esc(sym)} / USDT</small>${UI.heart(sym)}</h1><div class="p"><b class="num" data-f="px" data-pre="$" data-sym="${esc(sym)}">${isN(t.c) ? '$' + fmtPrice(t.c) : '—'}</b><span class="num ${cls(p)}" data-f="pct" data-sym="${esc(sym)}">${fmtPct(p)}</span></div></div>`
      + `<dl class="stat-grid"><dt>1일 범위</dt><dd id="cvDay">${rng(t.l, t.h, t.c)}</dd><dt>거래대금</dt><dd><span class="num" data-f="vol" data-sym="${esc(sym)}">${fmtUsd(t.q)}</span>${volRank ? ` <span class="tag num">${volRank}위</span>` : ''}</dd>`
      + `<dt>52주 범위</dt><dd>${y ? rng(y.lo, y.hi, t.c) : '—'}</dd><dt>시가총액</dt><dd class="num">${c ? fmtUsd(c.cap, 2) : '—'}</dd></dl>`;
  },
  live() {
    if (!CV.el) return;
    const t = Mkt.get(CV.sym);
    if (!t || !CV.series || !CV.bars.length) return;
    const b = CV.bars[CV.bars.length - 1];
    b.c = t.c; b.h = Math.max(b.h, t.c); b.l = Math.min(b.l, t.c);
    try { CV.series.update({ time: ltSec(b.t), open: b.o, high: b.h, low: b.l, close: b.c }); } catch {}
  },
  buildChart() {
    const box = $('#cvChart', CV.el);
    if (!box) return;
    if (CV.chart) { try { CV.chart.remove(); } catch {} CV.chart = null; }
    for (const x of $$('#cvIv button', CV.el)) x.setAttribute('aria-pressed', x.dataset.v === CV.iv);
    for (const x of $$('#cvMa button', CV.el)) { const on = CV.ma.has(+x.dataset.v); x.setAttribute('aria-pressed', on); x.style.boxShadow = on ? `inset 0 -2px 0 ${MA_COL[x.dataset.v]}` : ''; }
    const LC = window.LightweightCharts;
    if (!LC) { box.innerHTML = '<div class="empty">차트 도구를 불러오지 못했어요</div>'; return; }
    box.innerHTML = '';
    const up = cssv('--up'), down = cssv('--down'), line = cssv('--line'), intraday = !/[dw]$/.test(CV.iv);
    CV.chart = LC.createChart(box, { width: box.clientWidth, height: box.clientHeight, layout: { background: { type: 'solid', color: 'transparent' }, textColor: cssv('--muted'), fontSize: 11, fontFamily: cssv('--ui') },
      grid: { vertLines: { color: line }, horzLines: { color: line } }, rightPriceScale: { borderColor: line }, timeScale: { borderColor: line, timeVisible: intraday, rightOffset: 4 },
      crosshair: { mode: LC.CrosshairMode.Normal }, localization: { locale: 'ko-KR', timeFormatter: s => { const d = new Date(s * 1000); return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${intraday ? pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) : ''}`; } }, handleScale: { axisPressedMouseMove: { time: true, price: false } } });
    CV.vol = CV.chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'v', lastValueVisible: false, priceLineVisible: false });
    CV.chart.priceScale('v').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    CV.series = CV.chart.addCandlestickSeries({ upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down });
    CV.maS = {};
    for (const n of CV.ma) CV.maS[n] = CV.chart.addLineSeries({ color: MA_COL[n], lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    CV.chart.subscribeCrosshairMove(p => { const d = p && p.seriesData && p.seriesData.get(CV.series); this.ohlc(d && d.open !== undefined ? { o: d.open, h: d.high, l: d.low, c: d.close } : null); });
    this.ro && this.ro.disconnect();
    this.ro = new ResizeObserver(() => { if (CV.chart && box.clientWidth) CV.chart.applyOptions({ width: box.clientWidth, height: box.clientHeight }); });
    this.ro.observe(box);
    if (CV.bars.length) this.setBars(true); else this.loadBars();
  },
  ohlc(b) {
    const el = $('#cvOhlc', CV.el); if (!el) return;
    b = b || CV.bars[CV.bars.length - 1];
    if (!b) { el.textContent = ''; return; }
    const ch = (b.c / b.o - 1) * 100;
    el.innerHTML = `시 ${fmtPrice(b.o)} · 고 ${fmtPrice(b.h)} · 저 ${fmtPrice(b.l)} · 종 ${fmtPrice(b.c)} <span class="${cls(ch)}">${fmtPct(ch)}</span>`;
  },
  async loadBars(quiet) {
    const sym = CV.sym, iv = CV.iv;
    try {
      const bars = await Mkt.klines(sym, iv, 320);
      if (!CV.el || CV.sym !== sym || CV.iv !== iv) return;
      CV.bars = bars; this.setBars(!quiet);
    } catch { if (!quiet && $('#cvChart', CV.el) && !CV.bars.length) $('#cvChart', CV.el).innerHTML = '<div class="empty">차트 데이터를 받지 못했어요. 잠시 뒤 다시 시도해 주세요</div>'; }
  },
  setBars(fit) {
    if (!CV.series) return;
    const up = cssv('--up'), down = cssv('--down');
    CV.series.setData(CV.bars.map(b => ({ time: ltSec(b.t), open: b.o, high: b.h, low: b.l, close: b.c })));
    CV.vol.setData(CV.bars.map(b => ({ time: ltSec(b.t), value: b.v, color: (b.c >= b.o ? up : down) + '66' })));
    for (const n in CV.maS) CV.maS[n].setData(smaArr(CV.bars, +n));
    if (fit) CV.chart.timeScale().setVisibleLogicalRange({ from: CV.bars.length - 110, to: CV.bars.length + 3 });
    this.ohlc();
  },
  async loadYear() {
    const sym = CV.sym;
    try { const k = await Mkt.klines(sym, '1d', 365); if (CV.sym !== sym || !CV.el) return; CV.year = { hi: Math.max(...k.map(x => x.h)), lo: Math.min(...k.map(x => x.l)) }; this.head(); } catch {}
  },
  // 오늘 누적 거래대금을 지난 20일의 같은 시각 평균과 견준다 (내 시간대 기준 하루)
  async loadVol() {
    const sym = CV.sym, box = $('#cvVol', CV.el);
    try {
      const k = await Mkt.klines(sym, '1h', 24 * 21 + 24);
      if (CV.sym !== sym || !CV.el) return;
      const now = Date.now(), d0 = dayStart(now), days = new Map();
      for (const b of k) { const d = dayStart(b.t), hr = new Date(b.t).getHours(), a = days.get(d) || days.set(d, new Array(24).fill(0)).get(d); a[hr] += b.q; }
      const today = days.get(d0) || new Array(24).fill(0), prev = [...days.entries()].filter(([d]) => d < d0).sort((a, b) => b[0] - a[0]).slice(0, 20).map(x => x[1]);
      if (prev.length < 5) throw new Error('자료 부족');
      const avgH = new Array(24).fill(0); for (const a of prev) for (let i = 0; i < 24; i++) avgH[i] += a[i] / prev.length;
      const cum = a => { let s = 0; return a.map(v => (s += v)); }, avgC = cum(avgH), hr = new Date(now).getHours(), frac = (now - d0 - hr * HOUR) / HOUR;
      const todC = cum(today).slice(0, hr + 1), cur = todC[hr], exp = (hr ? avgC[hr - 1] : 0) + avgH[hr] * frac, ratio = exp > 0 ? cur / exp * 100 : NaN, full = avgC[23];
      const W = 560, H = 150, max = Math.max(full, cur) * 1.05, X = i => (i / 24 * (W - 8) + 4).toFixed(1), Y = v => (H - 18 - v / max * (H - 30)).toFixed(1);
      const avgPts = ['4,' + Y(0)].concat(avgC.map((v, i) => X(i + 1) + ',' + Y(v))).join(' ');
      const todPts = ['4,' + Y(0)].concat(todC.map((v, i) => (i === hr ? X(hr + frac) : X(i + 1)) + ',' + Y(v))).join(' ');
      box.innerHTML = `<h3>장중 거래량<small>오늘 누적 · 지난 20일 같은 시각 평균과 비교</small></h3><div class="flow"><small>지금까지 거래대금</small><b>${fmtUsd(cur, 2)} · 평소의 <em class="num">${isN(ratio) ? ratio.toFixed(0) + '%' : '—'}</em></b><small>같은 시각 평균 ${fmtUsd(exp, 2)} · 하루 평균 ${fmtUsd(full, 2)}</small></div>`
        + `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" role="img" aria-label="오늘 누적 거래대금과 20일 평균"><polyline points="${avgPts}" fill="none" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="4 4"/><polygon points="${todPts} ${X(hr + frac)},${Y(0)}" fill="var(--accent-soft)"/><polyline points="${todPts}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`
        + [0, 6, 12, 18, 24].map(i => `<text x="${X(i)}" y="${H - 3}" font-size="10" fill="var(--muted)" text-anchor="${i === 0 ? 'start' : i === 24 ? 'end' : 'middle'}">${pad(i % 24)}:00</text>`).join('') + `</svg>`
        + `<div class="legend" style="margin-top:4px"><span><i class="dot" style="background:var(--accent)"></i>오늘 누적</span><span><i class="dot" style="background:var(--faint)"></i>20일 평균</span></div>`;
    } catch { if (box) box.hidden = true; }
  },
  cmp() {
    const box = $('#cvCmp', CV.el), sym = CV.sym;
    if (!box) return;
    const top = [...Mkt.tick.entries()].filter(x => !Mkt.isStable(x[0])).sort((a, b) => b[1].q - a[1].q).slice(0, 100).map(x => (x[1].c / x[1].o - 1) * 100).filter(isN).sort((a, b) => a - b);
    if (!top.length) { box.innerHTML = '<h3>시장과 비교</h3><div class="spin"></div>'; return; }
    const med = top[Math.floor(top.length / 2)], me = Mkt.pct(sym), btc = Mkt.pct('BTC'), diff = me - med, up = top.filter(x => x > 0.1).length, dn = top.filter(x => x < -0.1).length;
    const bar = (label, sub, v) => `<div class="cmp-row"><span><b>${esc(label)}</b><small>${sub}</small></span><span class="cmp-bar"><i style="--p:${clamp(50 + v * 5, 3, 97).toFixed(1)};background:${v >= 0 ? 'var(--up)' : 'var(--down)'}"></i></span><span class="num ${cls(v)}" style="text-align:right">${fmtPct(v)}</span></div>`;
    box.innerHTML = `<h3>시장과 비교<small>24시간 등락률 · ${hhmm(Date.now())} 기준</small></h3><div class="flow"><small>오늘의 흐름</small><b>시장보다 <em>${Math.abs(diff) < 0.3 ? '비슷했어요' : diff > 0 ? '강했어요' : '약했어요'}</em></b><small>시장 중앙값 대비 ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(2)}%p</small></div>`
      + bar(sym, '이 종목', me) + (sym !== 'BTC' ? bar('BTC', '비트코인', btc) : '') + bar('시장', '거래대금 상위 100 중앙값', med)
      + `<p class="muted" style="font-size:12.5px;margin-top:10px">상위 100종목 중 <span class="up">${up}개 상승</span> · ${top.length - up - dn}개 보합 · <span class="down">${dn}개 하락</span></p>`;
  },
  async loadDeriv() {
    const sym = CV.sym, box = $('#cvDeriv', CV.el);
    try {
      const d = await Mkt.deriv(sym);
      if (CV.sym !== sym || !CV.el || !isN(d.funding)) return;
      box.hidden = false;
      box.innerHTML = `<h3>선물 지표<small>바이낸스 USDT 무기한</small></h3><dl class="kv"><dt>펀딩비 (8시간)</dt><dd class="num ${cls(d.funding)}">${fmtPct(d.funding, 4)}</dd>`
        + (isN(d.oiUsd) ? `<dt>미결제약정</dt><dd class="num">${fmtUsd(d.oiUsd, 2)}${isN(d.oiCh) ? ` <span class="${cls(d.oiCh)}">${fmtPct(d.oiCh, 1)}</span>` : ''}</dd>` : '')
        + (isN(d.taker) ? `<dt>시장가 매수/매도 비율 (1시간)</dt><dd class="num ${cls(d.taker - 1)}">${d.taker.toFixed(2)}</dd>` : '') + `</dl>`
        + (isN(d.long) ? `<div style="margin-top:12px;font-size:12.5px;color:var(--muted);display:flex;justify-content:space-between"><span>롱 계정 <b class="up num">${d.long.toFixed(1)}%</b></span><span>숏 계정 <b class="down num">${d.short.toFixed(1)}%</b></span></div><div class="split"><i style="width:${d.long.toFixed(1)}%"></i><i style="flex:1"></i></div>` : '')
        + `<p class="muted" style="font-size:12px;margin-top:8px">미결제약정 변화는 지난 24시간 기준이에요.</p>`;
    } catch {}
  },
  info() {
    const box = $('#cvInfo', CV.el), c = Mkt.cg.by.get(CV.sym);
    if (!box) return;
    if (!c) { box.innerHTML = `<h3>종목 정보</h3><p class="muted" style="font-size:13px">시가총액 상위 150위 밖이라 자세한 정보가 없어요.</p>`; return; }
    box.innerHTML = `<h3>종목 정보<small>CoinGecko</small></h3><dl class="kv"><dt>시가총액</dt><dd class="num">${fmtUsd(c.cap, 2)} · ${c.rank || '—'}위</dd><dt>7일 등락률</dt><dd class="num ${cls(c.ch7)}">${fmtPct(c.ch7)}</dd><dt>유통량</dt><dd class="num">${fmtNum(c.circ)} ${esc(CV.sym)}</dd>`
      + `<dt>최대 공급량</dt><dd class="num">${c.max ? fmtNum(c.max) : '정해져 있지 않음'}</dd><dt>완전 희석 가치</dt><dd class="num">${fmtUsd(c.fdv, 2)}</dd><dt>역대 최고가</dt><dd class="num">$${fmtPrice(c.ath)} <span class="${cls(c.athCh)}">${fmtPct(c.athCh, 1)}</span></dd></dl>`;
  },
  news() {
    const box = $('#cvNews', CV.el);
    if (!box) return;
    const items = News.query({ coin: CV.sym }).slice(0, 6);
    CV.newsIds = items.map(x => x.id);
    box.innerHTML = `<h3>뉴스<small>${esc(Mkt.koName(CV.sym))} 관련 최신 뉴스</small><span class="sp"></span>${items.length ? `<a class="btn sm ghost" href="#/news?coin=${encodeURIComponent(CV.sym)}">더보기 ${icon('chevR', 14)}</a>` : ''}</h3>`
      + (items.length ? `<div style="margin:0 -16px -14px">${items.map(it => UI.newsRow(it, { compact: true })).join('')}</div>` : '<p class="muted" style="font-size:13px">최근 7일 안에 이 종목이 제목에 나온 뉴스가 없어요.</p>');
  },
  onClick(e) {
    const tp = e.target.closest('[data-tape]');
    if (tp) { const n = News.top.length || 1; CV.tapeI = (CV.tapeI + +tp.dataset.tape + n) % n; this.tape(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'iv') { CV.iv = b.dataset.v; CV.bars = []; this.buildChart(); }
    else if (b.dataset.act === 'ma') { const n = +b.dataset.v; if (CV.ma.has(n)) CV.ma.delete(n); else CV.ma.add(n); store.set('coinMa', [...CV.ma]); this.buildChart(); }
  },
};
MB.CoinView = CoinView;
