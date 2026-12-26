// ───────── 뼈대: 메뉴 · 화면 바꾸기 · 오른쪽 패널(내 차트 등) · 검색 · 테마 · 공용 누르기 처리 ─────────
'use strict';
const NAV = [['news', '뉴스', 'news'], ['market', '시장', 'market'], ['calendar', '캘린더', 'cal'], ['chart', '차트', 'chart'], ['scrap', '스크랩', 'scrap'], ['alerts', '알림', 'bell']];
const VIEWS = { news: MB.NewsView, market: MB.MarketView, coin: MB.CoinView, stock: MB.StockView, calendar: MB.CalView, chart: MB.ChartView, scrap: MB.ScrapView, alerts: MB.AlertsView, search: MB.SearchView };
const VIEW_LABEL = { news: '뉴스', market: '시장', coin: '종목', stock: '종목', calendar: '캘린더', chart: '차트', scrap: '스크랩', alerts: '알림', search: '검색' };
let curView = null, curName = '', curArg = '';
function drawNav() {
  const n = User.unread();
  $('#nav').innerHTML = NAV.map(([k, l, ic]) => `<a href="#/${k}" data-nav="${k}" ${curName === k || (k === 'market' && (curName === 'coin' || curName === 'stock')) ? 'aria-current="page"' : ''}>${icon(ic, 22)}<span>${l}</span>${k === 'alerts' && n ? `<span class="badge num">${n > 99 ? '99+' : n}</span>` : ''}</a>`).join('');
}
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, ''), i = h.indexOf('?'), path = i < 0 ? h : h.slice(0, i), seg = path.split('/').filter(Boolean);
  let arg = ''; try { arg = seg[1] ? decodeURIComponent(seg[1]) : ''; } catch {}
  return { name: VIEWS[seg[0]] ? seg[0] : 'news', arg, q: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) };
}
function route() {
  const r = parseRoute(), V = VIEWS[r.name];
  UI.closePop(); closeSearch();
  if (ND.open && !(r.name === 'news' && r.arg)) MB.closeNews(true);
  const one = r.name === 'coin' || r.name === 'stock'; // 종목 화면: 다른 종목으로 가면 새로 그린다
  if (curView === V && V.update && !one) V.update(r);
  else if (!(curView === V && one && r.arg.toUpperCase() === curArg)) {
    if (curView) { try { curView.unmount(); } catch (e) { console.error(e); } }
    const el = $('#view'); el.innerHTML = ''; el.removeAttribute('style');
    curView = V; $('#main').scrollTop = 0;
    try { V.mount(el, r); } catch (e) { console.error(e); el.innerHTML = '<div class="empty"><b>화면을 그리지 못했어요</b>새로고침해 주세요</div>'; }
  }
  curName = r.name; curArg = r.arg.toUpperCase();
  if (r.name !== 'search' && $('#q').value && document.activeElement !== $('#q')) { $('#q').value = ''; $('#qClear').hidden = true; }
  document.title = `마켓 보드 — ${r.name === 'coin' && r.arg ? Mkt.koName(curArg) : r.name === 'stock' && r.arg ? Stk.name(curArg) : VIEW_LABEL[r.name]}`;
  drawNav(); drawRail(); panelForRoute();
}

// ───────── 오른쪽 패널 ─────────
const PANEL_TABS = [['chart', '내 차트', 'chart'], ['news', '뉴스', 'news'], ['market', '시장', 'market'], ['watch', '관심', 'heart'], ['cal', '캘린더', 'cal'], ['scrap', '스크랩', 'scrap']];
const Panel = { open: false, tab: 'chart', frame: null, sid: null, label: '', pend: [], auto: false, newsTab: 'all' };
const isNarrow = () => innerWidth <= 860;
function drawRail() {
  $('#rail').innerHTML = `<button type="button" data-rail="toggle" aria-label="우측 패널 ${Panel.open ? '접기' : '펼치기'}" aria-expanded="${Panel.open}">${icon(Panel.open ? 'panelR' : 'panel', 20)}</button><span class="sep"></span>`
    + PANEL_TABS.filter(([k]) => !(k === 'news' && curName === 'news') && !(k === 'chart' && curName === 'chart')).map(([k, l, ic]) => `<button type="button" data-rail="${k}" aria-pressed="${Panel.open && Panel.tab === k}">${icon(ic, 20)}<span>${l.replace('내 ', '')}</span></button>`).join('');
}
function setPanelW(w) { w = clamp(Math.round(w), 340, Math.max(340, Math.min(980, innerWidth - 560))); User.prefs.panel.w = w; $('#app').style.setProperty('--pw', w + 'px'); }
function openPanel(tab, quiet) {
  if (tab) Panel.tab = tab;
  if (Panel.tab === 'news' && curName === 'news') Panel.tab = 'market';
  if (Panel.tab === 'chart' && curName === 'chart') Panel.tab = 'news';
  Panel.open = true; Panel.narrowOpen = isNarrow(); $('#panel').hidden = false;
  if (!quiet) { User.prefs.panel.open = true; User.prefs.panel.tab = Panel.tab; User.savePrefs(); }
  drawPanel(); drawRail();
}
function closePanel(quiet) { Panel.open = false; $('#panel').hidden = true; if (!quiet) { User.prefs.panel.open = false; User.savePrefs(); } drawRail(); }
// 차트 화면(전체)에서는 패널의 차트를 같이 띄우지 않는다 (같은 차트가 둘이 되지 않게)
function panelForRoute() {
  if (curName === 'chart' && Panel.open && Panel.tab === 'chart') { Panel.auto = true; closePanel(true); }
  else if (curName !== 'chart' && Panel.auto) { Panel.auto = false; if (!isNarrow()) openPanel('chart', true); }
  else if (Panel.open && Panel.tab === 'news' && curName === 'news') openPanel('market', true);
}
function chartLayer() {
  let L = $('#panelChart');
  if (L) return L;
  L = document.createElement('div'); L.id = 'panelChart'; L.className = 'panel-body flush'; L.style.display = 'flex'; L.style.flexDirection = 'column';
  L.innerHTML = `<div class="chart-bar"><div class="tags" id="chartTags"></div></div><div style="flex:1;min-height:0"><iframe title="내 차트" allow="fullscreen; clipboard-write"></iframe></div>`;
  $('#panel').insertBefore(L, $('#panelBody'));
  Panel.frame = $('iframe', L);
  Panel.frame.addEventListener('load', () => { Panel.loaded = true; setTimeout(readChartLabel, 2500); setTimeout(readChartLabel, 6000); });
  Panel.frame.src = `${MB.CONFIG.chart}?embed=1&slot=${MB.CONFIG.chartSlot || 3}`;
  return L;
}
// 차트 앱은 시세를 받기 시작하면 창 제목을 "BTCUSDT 48,455.21 ▲ +2.34%"처럼 바꾼다. 그걸로 준비됐는지와 지금 종목을 안다
function chartTitle() { try { return Panel.frame.contentDocument.title || ''; } catch { return ''; } }
const chartReady = () => Panel.loaded && /\d/.test(chartTitle());
function readChartLabel() { const t = chartTitle(); if (/\d/.test(t)) { Panel.label = t.split(' ')[0]; if (Panel.open && Panel.tab === 'chart') $('#panelTitle').textContent = '내 차트 · ' + Panel.label; } }
// 차트 앱의 멀티 차트 약속을 그대로 쓴다: 부모가 { bc:'go', sym } 을 보내면 그 종목으로 바꾼다.
// 차트가 아직 뜨는 중이면 준비될 때까지 기다렸다가 보내고, 놓쳤을 때를 대비해 두 번 더 보낸다(같은 종목이면 차트가 무시한다)
function flushChart() {
  for (const t of Panel.pend) clearTimeout(t);
  Panel.pend = [];
  if (!Panel.sid || !Panel.frame) return;
  const sid = Panel.sid, t0 = Date.now();
  const post = () => { try { Panel.frame.contentWindow.postMessage({ bc: 'go', sym: sid, iv: null }, location.origin === 'null' ? '*' : location.origin); } catch {} };
  const wait = () => {
    if (Panel.sid !== sid) return;
    if (chartReady() || Date.now() - t0 > 12000) { for (const ms of [0, 500, 1500]) Panel.pend.push(setTimeout(post, ms)); Panel.pend.push(setTimeout(readChartLabel, 2600)); Panel.pend.push(setTimeout(readChartLabel, 5000)); }
    else Panel.pend.push(setTimeout(wait, 300));
  };
  wait();
}
// 차트 안에서 종목을 바꾸면 차트가 알려 온다 → 제목만 다시 읽는다
window.addEventListener('message', e => { if (Panel.frame && e.source === Panel.frame.contentWindow && e.data && e.data.bc === 'moved') { setTimeout(readChartLabel, 900); setTimeout(readChartLabel, 3000); } });
MB.showChart = function (sid) {
  if (ND.open) MB.closeNews();
  if (curName === 'chart') location.hash = '#/news';
  Panel.sid = sid; Panel.auto = false;
  openPanel('chart');
  flushChart();
};
function drawChartTags() {
  const box = $('#chartTags'); if (!box) return;
  const syms = [...new Set([...User.group().syms, ...User.recentCoins, 'BTC', 'ETH', 'SOL', 'XRP'])].filter(s => A.known(s) && A.chart(s) && !Mkt.IDX_CHART[A.sym(s)]).slice(0, 10);
  box.innerHTML = syms.map(s => `<button type="button" class="tag" data-chart="${esc(A.chart(s))}"><b>${esc(A.isStock(s) ? A.name(s) : s)}</b><span class="num ${cls(A.pct(s))}" data-f="pct" data-sym="${esc(s)}">${A.has(s) ? fmtPct(A.pct(s)) : ''}</span></button>`).join('')
    + `<button type="button" class="tag" data-chart="cap:dom:BTC.D"><b>BTC.D</b></button><button type="button" class="tag" data-chart="bitget:perp:NDX100USDT"><b>나스닥</b></button><button type="button" class="tag" data-chart="bitget:perp:SP500USDT"><b>S&amp;P 500</b></button>`;
}
function drawPanel() {
  if (!Panel.open) return;
  const tab = Panel.tab, body = $('#panelBody'), isChart = tab === 'chart';
  const L = isChart ? chartLayer() : $('#panelChart');
  if (L) L.style.display = isChart ? 'flex' : 'none';
  body.hidden = isChart;
  $('#panelTitle').textContent = isChart ? '내 차트' + (Panel.label ? ' · ' + Panel.label : '') : PANEL_TABS.find(x => x[0] === tab)[1];
  $('#panelActs').innerHTML = (isChart ? `<a class="icon-btn" href="#/chart" title="차트 앱 전체를 크게 보기" aria-label="크게 보기">${icon('expand', 17)}</a><a class="icon-btn" href="${esc(MB.CONFIG.chart)}" target="_blank" rel="noopener" title="새 창에서 차트 앱 열기" aria-label="새 창에서 열기">${icon('ext', 17)}</a>`
    : tab === 'news' ? `<a class="icon-btn" href="#/news" aria-label="뉴스 화면으로" title="뉴스 화면으로">${icon('expand', 17)}</a>` : tab === 'market' || tab === 'watch' ? `<a class="icon-btn" href="#/market" aria-label="시장 화면으로" title="시장 화면으로">${icon('expand', 17)}</a>` : tab === 'cal' ? `<a class="icon-btn" href="#/calendar" aria-label="캘린더 화면으로" title="캘린더 화면으로">${icon('expand', 17)}</a>` : `<a class="icon-btn" href="#/scrap" aria-label="스크랩 화면으로" title="스크랩 화면으로">${icon('expand', 17)}</a>`)
    + `<button type="button" class="icon-btn" data-rail="toggle" aria-label="패널 닫기">${icon('x', 17)}</button>`;
  if (isChart) return drawChartTags();
  const now = Date.now();
  if (tab === 'news') {
    const items = News.query({ tab: Panel.newsTab }).slice(0, 50);
    body.innerHTML = `<div class="chips" style="margin-bottom:8px">${[['all', '전체'], ['brk', '속보'], ['kr', '국내'], ['us', '해외'], ['coin', '코인'], ['mine', '관심']].map(([k, l]) => `<button type="button" class="chip" data-pnews="${k}" aria-pressed="${Panel.newsTab === k}">${l}</button>`).join('')}</div>`
      + (items.length ? `<div class="card" style="overflow:hidden">${items.map(UI.newsCompact).join('')}</div>` : '<div class="empty">뉴스가 없어요</div>');
  } else if (tab === 'market') {
    const top = [...new Set(['BTC', 'ETH', ...MB.rankList('vol')])].slice(0, 8), ups = top.filter(s => Mkt.pct(s) > 0).length;
    const stk = (mk, name) => { const l = MB.stockRank(mk, 'cap', 'all', 6); return l.length ? `<div class="p-sum" style="margin-top:14px"><b style="color:var(--fg-strong)">${name}</b><span class="up">↑${l.filter(x => Stk.pct(x) > 0).length}</span><span class="down">↓${l.filter(x => Stk.pct(x) < 0).length}</span><span class="sp"></span><span>큰 종목순 · ${hhmm(Stk.at[mk] || Date.now())}</span></div>${l.map(UI.stockMini).join('')}` : ''; };
    body.innerHTML = UI.sessions().replace('class="sessions card"', 'class="sessions card" style="margin-bottom:10px;gap:10px 16px;font-size:12.500px"')
      + (MB.CONFIG.relay && Object.keys(Mkt.idx).length ? `<div class="p-sum"><b style="color:var(--fg-strong)">지수·환율</b><span class="sp"></span><span>Yahoo · ${hhmm(Mkt.idxAt)}</span></div>${Mkt.IDX.filter(x => Mkt.IDX_MAIN.includes(x[0])).map(([s, n]) => UI.idxCard(s, n, true)).join('')}` : '') + stk('kr', '국내 증시') + stk('us', '미국 증시')
      + `<div class="p-sum" style="margin-top:14px"><b style="color:var(--fg-strong)">코인</b><span class="up">↑${ups}</span><span class="down">↓${top.length - ups}</span><span class="sp"></span><span>거래대금 상위</span></div>${top.map(UI.coinMini).join('')}`;
  } else if (tab === 'watch') body.innerHTML = MB.watchHtml(true);
  else if (tab === 'cal') {
    const f = { country: 'ALL', imp: 2 }, evs = Cal.range(dayStart(now), dayStart(now) + 8 * DAY, f);
    body.innerHTML = `<div class="p-sum"><span>앞으로 8일 · 레벨 2 이상 · 전 세계</span></div>` + (Cal.status === 'loading' ? '<div class="spin"></div>' : UI.evList(evs, now, '예정된 주요 일정이 없어요'));
  } else if (tab === 'scrap') {
    const items = MB.scrapItems('saved');
    body.innerHTML = items.length ? `<div class="card" style="overflow:hidden">${items.map(UI.newsCompact).join('')}</div>` : '<div class="empty"><b>아직 스크랩한 뉴스가 없어요</b>기사를 열고 책갈피 단추를 눌러 보세요</div>';
  }
  MB.paintLive();
}
const redrawPanel = throttle(() => { if (Panel.open && Panel.tab !== 'chart') drawPanel(); else if (Panel.open) drawChartTags(); }, 1500);
for (const ev of ['news', 'mkt:idx', 'mkt:syms', 'cal', 'scrap', 'watch', 'mkt:cg', 'stk']) bus.on(ev, redrawPanel);
$('#rail').addEventListener('click', e => { const b = e.target.closest('[data-rail]'); if (!b) return; const k = b.dataset.rail; if (k === 'toggle') Panel.open ? closePanel() : openPanel(); else if (Panel.open && Panel.tab === k) closePanel(); else openPanel(k); });
$('#panel').addEventListener('click', e => {
  const t = e.target.closest('[data-rail="toggle"]'); if (t) return closePanel();
  const pn = e.target.closest('[data-pnews]'); if (pn) { Panel.newsTab = pn.dataset.pnews; return drawPanel(); }
  const a = e.target.closest('[data-act]'); if (a) MB.watchAct(a.dataset.act, a.dataset.v, a);
});
(function gripDrag() {
  const g = $('#panelGrip'); let x0 = 0, w0 = 0;
  const move = e => setPanelW(w0 + (x0 - e.clientX));
  const up = () => { document.body.classList.remove('dragging'); g.classList.remove('on'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); User.savePrefs(); };
  g.addEventListener('pointerdown', e => { e.preventDefault(); x0 = e.clientX; w0 = $('#panel').offsetWidth; document.body.classList.add('dragging'); g.classList.add('on'); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); });
  g.addEventListener('dblclick', () => { setPanelW(460); User.savePrefs(); });
})();

// ───────── 검색 ─────────
const SB = { open: false, sel: -1 };
function closeSearch() { if (!SB.open) return; SB.open = false; $('#qPop').hidden = true; $('#searchbox').classList.remove('open'); $('#q').setAttribute('aria-expanded', 'false'); }
function drawSearch() {
  const inp = $('#q'), q = inp.value.trim(), pop = $('#qPop');
  $('#qClear').hidden = !inp.value;
  let h = '';
  const coinRow = id => `<div class="qrow" role="option" tabindex="-1" data-coin="${esc(id)}">${UI.coinIcon(id)}<span class="nm"><b>${mark(A.name(id), q)}</b><small>${mark(A.code(id), q.toUpperCase())}${A.isStock(id) ? ' · ' + esc(Stk.exName(id.slice(2))) : ''}</small></span><span class="px"><b class="num" data-f="px" ${A.isStock(id) ? '' : 'data-pre="$"'} data-sym="${esc(id)}">${A.price(id)}</b></span><span class="num ${cls(A.pct(id))}" style="width:64px;text-align:right" data-f="pct" data-sym="${esc(id)}">${A.has(id) ? fmtPct(A.pct(id)) : ''}</span>${UI.heart(id)}</div>`;
  if (!q) {
    if (User.recentQ.length) h += `<h4>최근 검색</h4><div class="chips" style="padding:2px 8px 6px;flex-wrap:wrap">${User.recentQ.map(x => `<span class="chip" role="option" tabindex="-1" data-q="${esc(x)}">${esc(x)}<button type="button" data-del-q="${esc(x)}" aria-label="${esc(x)} 최근 검색에서 삭제" style="display:grid;color:var(--muted)">${icon('x', 12)}</button></span>`).join('')}</div>`;
    const rc = User.recentCoins.filter(s => A.isStock(s) ? !!Stk.info(s.slice(2)) : Mkt.syms.has(s)).slice(0, 5);
    if (rc.length) h += `<h4>최근 본 종목</h4>` + rc.map(coinRow).join('');
    if (!h) h = `<h4>이렇게 찾아보세요</h4><div class="chips" style="padding:2px 8px 6px;flex-wrap:wrap">${['삼성전자', '엔비디아', '코스피', '비트코인', '금리', '반도체', '환율'].map(x => `<span class="chip" role="option" tabindex="-1" data-q="${x}">${x}</span>`).join('')}</div>`;
  } else {
    const quick = MB.searchQuick(q), coins = MB.searchAssets(q, 6), news = News.query({ q }).slice(0, 4);
    if (quick.length) h += `<h4>차트에서 바로 보기</h4>` + quick.map(x => `<div class="qrow" role="option" tabindex="-1" data-chart="${esc(x.sid)}"><span class="coin-ic">${icon('chart', 16)}</span><span class="nm"><b>${esc(x.label)}</b><small>내 차트에서 열기</small></span></div>`).join('');
    if (coins.length) h += `<h4>종목</h4>` + coins.map(coinRow).join('');
    if (news.length) h += `<h4>뉴스</h4>` + news.map(it => `<div class="qrow news" role="option" tabindex="-1" data-news="${esc(it.id)}"><span class="nm"><b>${mark(MB.titleOf(it), q)}</b><small>${UI.src(it)} ${esc(UI.catOf(it))} · ${ago(it.t)}</small></span></div>`).join('');
    if (!quick.length && !coins.length && !news.length) h += `<div class="empty" style="padding:26px">검색 결과가 없어요</div>`;
    h += `<button type="button" class="qall" data-q="${esc(q)}" data-all="1">‘${esc(q)}’ 검색 결과 모두 보기 ${icon('chevR', 14)}</button>`;
  }
  h += `<div class="qhint"><span><kbd>↵</kbd>${q ? '검색 결과 보기' : '검색하기'}</span><span><kbd>ESC</kbd>지우기</span><span><kbd>↑</kbd><kbd>↓</kbd>탐색하기</span></div>`;
  pop.innerHTML = h; SB.sel = -1;
  if (!SB.open) { SB.open = true; pop.hidden = false; $('#searchbox').classList.add('open'); inp.setAttribute('aria-expanded', 'true'); }
}
function goSearch(q) { q = q.trim(); if (!q) return; closeSearch(); $('#q').blur(); location.hash = '#/search?q=' + encodeURIComponent(q); }
(function searchInit() {
  const inp = $('#q'), box = $('#searchbox'), draw = debounce(drawSearch, 110);
  inp.addEventListener('focus', drawSearch);
  inp.addEventListener('input', draw);
  inp.addEventListener('keydown', e => {
    const rows = $$('.qrow, .qall, .chip[data-q]', $('#qPop'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!rows.length) return; SB.sel = (SB.sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length + (SB.sel < 0 && e.key === 'ArrowUp' ? 1 : 0)) % rows.length; rows.forEach((r, i) => r.classList.toggle('sel', i === SB.sel)); rows[SB.sel].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); if (SB.sel >= 0 && rows[SB.sel]) rows[SB.sel].click(); else goSearch(inp.value); }
    else if (e.key === 'Escape') { e.preventDefault(); if (inp.value) { inp.value = ''; drawSearch(); } else { closeSearch(); inp.blur(); } }
  });
  $('#qClear').addEventListener('click', () => { inp.value = ''; inp.focus(); drawSearch(); });
  $('#qPop').addEventListener('click', e => {
    const d = e.target.closest('[data-del-q]'); if (d) { e.stopPropagation(); User.delQuery(d.dataset.delQ); return drawSearch(); }
    const q = e.target.closest('[data-q]'); if (q) { e.stopPropagation(); inp.value = q.dataset.q; return goSearch(q.dataset.q); }
    if (e.target.closest('[data-heart]')) return; // 하트는 창을 닫지 않는다
    if (e.target.closest('[data-coin],[data-news],[data-chart]')) { if (inp.value.trim()) User.sawQuery(inp.value); setTimeout(closeSearch, 0); }
  });
  document.addEventListener('pointerdown', e => { if (SB.open && !box.contains(e.target)) closeSearch(); });
  document.addEventListener('keydown', e => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input,textarea,[contenteditable]') && !ND.open) { e.preventDefault(); inp.focus(); inp.select(); } });
})();

// ───────── 어디서든 통하는 누르기 ─────────
document.addEventListener('click', e => {
  const t = e.target;
  if (!t.closest) return;
  const heart = t.closest('[data-heart]'); if (heart) { e.preventDefault(); User.toggleWatch(heart.dataset.heart); return; }
  const rm = t.closest('[data-remind]'); if (rm) { User.toggleRemind(rm.dataset.remind); rm.setAttribute('aria-pressed', User.remind.has(rm.dataset.remind)); return; }
  const ch = t.closest('[data-chart]'); if (ch) { e.preventDefault(); MB.showChart(ch.dataset.chart); return; }
  const c = t.closest('[data-coin]'); if (c) { e.preventDefault(); if (ND.open) MB.closeNews(); setTimeout(() => { location.hash = A.href(c.dataset.coin); }, 0); return; } // 코인은 #/coin/BTC, 주식·지수는 #/stock/AAPL
  const n = t.closest('[data-news]');
  if (n && !t.closest('#modal')) {
    e.preventDefault();
    let ids = null;
    if (n.dataset.ctx === 'top') ids = n.closest('#nvTop') && NV.topIds ? NV.topIds : News.top.map(x => x.id);
    else if (n.closest('#nvList')) ids = NV.ids;
    else if (n.parentElement) ids = $$('[data-news]', n.parentElement).map(x => x.dataset.news);
    MB.openNews(n.dataset.news, ids);
  }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"],[role="link"],[role="option"]') && !e.target.matches('button,a,input')) { e.preventDefault(); e.target.click(); } });
bus.on('watch', () => { for (const el of $$('[data-heart]')) el.setAttribute('aria-pressed', User.isWatched(el.dataset.heart)); });
bus.on('notis', drawNav);

// ───────── 테마 · 연결 상태 ─────────
const THEME_LABEL = { system: '시스템 설정', dark: '어두운 테마', light: '밝은 테마' };
function applyTheme() {
  const t = User.prefs.theme || 'system', real = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  document.documentElement.dataset.theme = real;
  const b = $('#themeBtn'); b.innerHTML = icon(t === 'system' ? 'auto' : t === 'dark' ? 'moon' : 'sun', 18); b.setAttribute('aria-label', `테마: ${THEME_LABEL[t]} (누르면 바뀌어요)`); b.title = `테마: ${THEME_LABEL[t]}`;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = real === 'light' ? '#f6f7fb' : '#131722';
  bus.emit('theme');
}
$('#themeBtn').addEventListener('click', () => { const o = ['system', 'dark', 'light'], t = o[(o.indexOf(User.prefs.theme || 'system') + 1) % 3]; User.setPref('theme', t); applyTheme(); toast('테마: ' + THEME_LABEL[t]); });
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if ((User.prefs.theme || 'system') === 'system') applyTheme(); });
function drawConn() {
  const ok = Mkt.wsOk, n = News.status, el = $('#conn');
  el.dataset.st = !ok ? 'wait' : n === 'error' ? 'err' : 'ok';
  $('#connText').textContent = !ok ? '시세 연결 중…' : n === 'error' ? '뉴스 연결 안 됨' : n === 'stale' ? '시세 실시간 · 뉴스 지연' : '실시간';
  el.title = `코인 시세: 바이낸스 ${ok ? '실시간 연결' : '연결 중'}\n주식 시세: ${!MB.CONFIG.relay ? '꺼짐' : Stk.at.us || Stk.at.kr ? (Stk.live.ok ? `Yahoo 실시간 연결 (미국 주식은 2~3초 늦음) · 한국 주식은 ${Stk.krLive() ? '네이버 금융 실시간' : '장중에 네이버 금융 실시간'}` : 'Yahoo · ' + ago(Math.max(Stk.at.us, Stk.at.kr)) + ' 받음 (실시간 연결이 끊겨 1분마다 받는 중)') : Stk.err ? '연결 안 됨' : '받는 중'}\n뉴스: ${News.at ? '수집 ' + ago(News.at) : '받는 중'}${News.directAt ? ' · 직접 받기 ' + ago(News.directAt) : ''}`;
}
bus.on('mkt:conn', drawConn); bus.on('news:status', drawConn); bus.on('stk', drawConn); bus.on('stk:conn', drawConn);
// 창이 좁아지면(휴대폰 폭) 넓을 때 열어 둔 패널이 화면을 다 덮지 않게 접고, 다시 넓어지면 되돌린다
window.addEventListener('resize', debounce(() => {
  if (isNarrow()) { if (Panel.open && !Panel.narrowOpen) closePanel(true); }
  else { if (!Panel.open && User.prefs.panel.open && curName !== 'chart') openPanel(User.prefs.panel.tab || 'chart', true); if (Panel.open) setPanelW(User.prefs.panel.w || 460); }
}, 200));

// ───────── 시작 ─────────
window.addEventListener('hashchange', route);
(function start() {
  applyTheme();
  const P = User.prefs.panel || (User.prefs.panel = { open: null, tab: 'chart', w: 460 });
  setPanelW(P.w || 460);
  Panel.tab = P.tab || 'chart';
  route();
  if (!isNarrow() && (P.open === true || (P.open == null && innerWidth >= 1360))) openPanel(Panel.tab, true);
  drawConn();
  News.start(); Mkt.start(); Cal.start(); Stk.start();
})();
