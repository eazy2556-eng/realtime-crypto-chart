// ───────── 뉴스 화면: 실시간 트렌드 · 탭 · 분류 · 오늘 주요뉴스 · 목록 · 기사 상세 ─────────
'use strict';
const NV = { tab: 'all', cat: 'all', term: null, termLabel: '', q: '', coin: null, period: 'all', from: 0, to: 0, sort: 'new', limit: 40, trendOpen: false, trendTab: 'live', topPage: 0, topAll: false, pending: 0, ids: [], el: null, rollI: 0, rollT: 0,
  srcOff: new Set(store.get('newsSrcOff', [])) };
const NEWS_TABS = [['all', '전체'], ['brk', '속보'], ['kr', '국내 증시'], ['us', '해외 증시'], ['coin', '코인'], ['mine', '관심 뉴스']];
const TOP_TABS = { all: '', kr: '국내 증시', us: '해외 증시', coin: '코인' };
const PERIODS = [['all', '전체'], ['4h', '최근 4시간'], ['24h', '최근 24시간'], ['7d', '최근 7일'], ['custom', '사용자 지정']];
function nvFilter() {
  const now = Date.now(), f = { tab: NV.tab, cat: NV.cat, term: NV.term, q: NV.q, coin: NV.coin, sort: NV.sort };
  if (NV.srcOff.size) f.sources = new Set(Object.keys(News.sources).filter(id => !NV.srcOff.has(id)));
  if (NV.period === '4h') f.from = now - 4 * HOUR; else if (NV.period === '24h') f.from = now - DAY; else if (NV.period === '7d') f.from = now - 7 * DAY;
  else if (NV.period === 'custom') { f.from = NV.from || 0; f.to = NV.to || 0; }
  return f;
}
const NewsView = {
  name: 'news',
  mount(el, route) {
    NV.el = el; el.className = 'view';
    if (route.q.get('q')) { NV.q = route.q.get('q'); NV.term = null; NV.coin = null; }
    if (route.q.get('coin')) { NV.coin = route.q.get('coin'); NV.q = ''; NV.term = null; }
    if (route.q.get('stock')) { NV.coin = 's:' + route.q.get('stock'); NV.q = ''; NV.term = null; }
    if (!route.q.get('q') && !route.q.get('coin') && !route.q.get('stock')) { NV.coin = null; NV.q = ''; } // 주소에 조건이 없으면 지난번 종목·검색 조건은 푼다
    el.innerHTML = `<div id="nvNotice"></div><div id="nvTrOffer"></div><div id="nvTrend"></div><div class="tabs" id="nvTabs" role="tablist"></div><div class="chips" id="nvChips" style="margin-top:12px"></div>`
      + `<section class="sec" id="nvTop"></section><section class="sec"><div class="sec-head" id="nvHead"></div><div class="new-pill" id="nvPill" hidden><button type="button">${icon('chevU', 15)}<span></span></button></div><div id="nvList"></div><div class="more" id="nvMore"></div></section>`;
    this.offs = [bus.on('btr:probe', () => this.trOffer()), bus.on('btr', () => { const b = $('[data-act="btrOn"]', NV.el); if (b && BTr.pct > 0 && BTr.pct < 100) b.textContent = `번역 모델 받는 중 ${BTr.pct}%`; }), bus.on('news', d => this.onNews(d)), bus.on('news:derived', () => { this.trend(); this.top(); }), bus.on('watch', () => { if (NV.tab === 'mine') this.list(); }), bus.on('news:status', () => this.head())];
    el.addEventListener('click', this.click = e => this.onClick(e));
    this.io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting) && NV.limit < NV.total) { NV.limit += 40; this.list(true); } }, { root: $('#main'), rootMargin: '600px' });
    this.io.observe($('#nvMore', el));
    this.all();
    NV.rollT = setInterval(() => this.roll(), 3200);
    if (route.arg) MB.openNews(route.arg);
  },
  update(route) {
    const q = route.q.get('q'), coin = route.q.get('stock') ? 's:' + route.q.get('stock') : route.q.get('coin');
    if (q != null || coin != null) { NV.q = q || ''; NV.coin = coin || null; NV.term = null; NV.limit = 40; this.all(); $('#main').scrollTop = 0; }
    else if (!route.arg && (NV.coin || NV.q)) { NV.coin = null; NV.q = ''; NV.limit = 40; this.all(); }
    if (route.arg) MB.openNews(route.arg);
  },
  unmount() { for (const f of this.offs || []) f(); clearInterval(NV.rollT); this.io && this.io.disconnect(); NV.el && NV.el.removeEventListener('click', this.click); NV.el = null; UI.closePop(); },
  all() { this.notice(); this.trOffer(); this.trend(); this.tabs(); this.chips(); this.top(); this.head(); this.list(); },
  // 번역이 없는 영어 기사가 있고 이 브라우저에 번역 기능이 있으면, 켜 보라고 한 번 권한다
  trOffer() {
    const box = $('#nvTrOffer', NV.el);
    if (!box) return;
    const left = News.list.filter(it => it.lang === 'en' && !it.tk).length;
    // 번역이 안 되는 브라우저에서는 영어로 보이는 까닭을 알려 준다 (번역 엔진은 컴퓨터용 구글 크롬에만 있다)
    if (left && BTr.sup === false && !User.prefs.trHintOff) {
      box.innerHTML = `<div class="notice card"><span class="lab">번역</span><p>영어 기사 ${left}건은 번역 없이 원문으로 보여요. 이 브라우저에는 번역 기능이 없어요. 컴퓨터의 구글 크롬에서 열면 「번역 켜기」로 우리말로 볼 수 있어요.</p><button type="button" data-act="btrRetry">다시 확인</button><button type="button" data-act="btrHintNo">닫기</button></div>`;
      return;
    }
    const n = BTr.sup === true && !User.prefs.trBrowser && !User.prefs.trOfferOff ? left : 0;
    box.innerHTML = n ? `<div class="notice card"><span class="lab">번역</span><p>영어 기사 ${n}건의 제목을 이 브라우저의 번역 기능으로 우리말로 볼 수 있어요. 처음 한 번은 번역 모델을 내려받고, 기사 글자는 밖으로 나가지 않아요.</p><button type="button" class="btn sm primary" data-act="btrOn" style="color:#fff">번역 켜기</button><button type="button" data-act="btrNo">괜찮아요</button></div>` : '';
  },
  notice() {
    const box = $('#nvNotice', NV.el), V = 3; // 안내문을 바꾸면 번호를 올린다
    if (User.prefs.noticeOff >= V) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="notice card"><span class="lab">안내</span><p>뉴스는 각 매체가 공개한 구독 목록(RSS)의 제목·요약만 보여 드려요. 본문은 원문에서 확인하세요. 국내·해외·코인 구분과 종목 꼬리표는 제목에서 자동으로 붙여 틀릴 수 있어요. 투자 권유가 아닙니다.</p><button type="button" data-act="noticeOff">다시 보지 않기</button></div>`;
  },
  trend() {
    const box = $('#nvTrend', NV.el);
    if (!box) return;
    const T = News.trends, live = T.live;
    let h = `<button type="button" class="trend-bar" data-act="trendToggle" aria-expanded="${NV.trendOpen}"><span class="lab"><i></i>실시간 트렌드</span>`
      + `<span class="trend-roll"><div id="nvRoll">${live.length ? live.map(e => `<span class="rk num">${e.rank}</span><b>${esc(e.label)}</b>${mvHtml(e.move)}`).map(x => `<div style="display:flex;gap:10px;align-items:center;height:22px;flex:none">${x}</div>`).join('') : '<span class="muted">낱말을 모으는 중이에요</span>'}</div></span>${icon(NV.trendOpen ? 'chevU' : 'chevD', 18)}</button>`;
    if (NV.trendOpen) {
      const rows = NV.trendTab === 'live' ? live : T.day, max = Math.max(1, ...rows.map(e => NV.trendTab === 'live' ? e.score : e.n));
      h += `<div class="trend-box card"><div class="seg" role="tablist"><button type="button" data-act="trendTab" data-v="live" aria-pressed="${NV.trendTab === 'live'}">실시간</button><button type="button" data-act="trendTab" data-v="day" aria-pressed="${NV.trendTab === 'day'}">통계</button></div>`
        + `<div class="trend-meta">${NV.trendTab === 'live' ? `최근 ${Math.round((T.win || 3 * HOUR) / HOUR)}시간 기사 제목 기준 · 마지막 갱신 ${T.at ? hhmm(T.at) : '—'}` : '오늘 전체 누적'}</div>`
        + (rows.length ? `<div class="trend-list">${rows.map(e => `<button type="button" class="trend-row" data-term="${esc(e.k)}" data-label="${esc(e.label)}" aria-label="${e.rank}위 ${esc(e.label)} 뉴스 보기"><span class="rk num">${e.rank}</span><b>${esc(e.label)}</b><span class="gauge"><i style="width:${Math.max(6, (NV.trendTab === 'live' ? e.score : e.n) / max * 100).toFixed(0)}%"></i></span>${NV.trendTab === 'live' ? mvHtml(e.move) : `<span class="mv num">${e.n}건</span>`}</button>`).join('')}</div>` : '<div class="empty">아직 모인 낱말이 없어요</div>') + '</div>';
    }
    box.innerHTML = h;
    this.roll(true);
  },
  roll(reset) {
    const el = $('#nvRoll', NV.el), n = News.trends.live.length;
    if (!el || !n) return;
    el.style.flexDirection = 'column'; el.style.height = 'auto'; el.style.alignItems = 'flex-start'; el.style.gap = '0';
    if (reset) NV.rollI = NV.rollI % n; else NV.rollI = (NV.rollI + 1) % n;
    el.style.transform = `translateY(${-22 * NV.rollI}px)`;
  },
  tabs() { $('#nvTabs', NV.el).innerHTML = NEWS_TABS.map(([k, l]) => `<button type="button" role="tab" data-act="tab" data-v="${k}" aria-selected="${NV.tab === k}">${l}</button>`).join(''); },
  chips() {
    const base = News.query(Object.assign(nvFilter(), { cat: 'all', sort: 'new' })), cnt = News.catCounts(base);
    let h = NEWS_CATS.filter(([k]) => k === 'all' || cnt[k]).map(([k, l]) => `<button type="button" class="chip" data-act="cat" data-v="${k}" aria-pressed="${NV.cat === k}">${l}</button>`).join('');
    if (NV.term) h += `<button type="button" class="chip" data-act="clearTerm" aria-pressed="true">${icon('fire', 14)}${esc(NV.termLabel)} ${icon('x', 13)}</button>`;
    if (NV.coin) h += `<button type="button" class="chip" data-act="clearCoin" aria-pressed="true">${esc(MB.aName(NV.coin))} 뉴스 ${icon('x', 13)}</button>`;
    if (NV.q) h += `<button type="button" class="chip" data-act="clearQ" aria-pressed="true">‘${esc(NV.q)}’ 검색 ${icon('x', 13)}</button>`;
    $('#nvChips', NV.el).innerHTML = h;
  },
  top() {
    const box = $('#nvTop', NV.el);
    if (!box) return;
    const tabOk = NV.tab in TOP_TABS, top = tabOk ? News.topOf(NV.tab) : [], open = User.prefs.topOpen !== false, filtered = NV.term || NV.q || NV.coin || !tabOk || NV.cat !== 'all';
    NV.topIds = top.map(x => x.id);
    if (!top.length || filtered) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    const per = 2, pages = Math.ceil(top.length / per);
    NV.topPage = clamp(NV.topPage, 0, pages - 1);
    const show = NV.topAll ? top : top.slice(NV.topPage * per, NV.topPage * per + per);
    box.innerHTML = `<div class="sec-head"><h2>${icon('fire', 21)}오늘 주요뉴스</h2>${TOP_TABS[NV.tab] ? `<span class="sub">${TOP_TABS[NV.tab]}</span>` : ''}<button type="button" class="btn sm ghost" data-act="topAll">${NV.topAll ? '접어 보기' : '전체보기'}</button><span class="sp"></span>`
      + (open && !NV.topAll ? `<span class="sub num">${NV.topPage + 1} / ${pages}</span><button type="button" class="icon-btn" data-act="topPrev" aria-label="이전 주요뉴스">${icon('chevL')}</button><button type="button" class="icon-btn" data-act="topNext" aria-label="다음 주요뉴스">${icon('chevR')}</button>` : '')
      + `<button type="button" class="icon-btn" data-act="topToggle" aria-label="주요뉴스 ${open ? '접기' : '펼치기'}">${icon(open ? 'chevU' : 'chevD')}</button></div>`
      + (open ? `<div class="top-grid">${show.map((it, i) => { const n = MB.clusterSize(it); return `<div class="top-card card${i === 0 && !NV.topAll && NV.topPage === 0 ? ' hot' : ''}" role="button" tabindex="0" data-news="${esc(it.id)}" data-ctx="top"><div class="meta">${UI.src(it)}<span class="${News.isBreaking(it) ? 'brk' : 'cat'}">· ${esc(UI.catOf(it))}</span>${UI.langBadge(it)}<span class="sp"></span><time data-t="${it.t}">${ago(it.t)}</time></div><h3>${esc(MB.titleOf(it))}</h3><div class="foot"><div class="tags">${it._assets.slice(0, 2).map(UI.coinTag).join('')}</div>${n > 1 ? `<span class="meta rel">${icon('news', 14)}${it._c.src.size}개 매체 · ${n}건</span>` : ''}</div></div>`; }).join('')}</div>` : '');
  },
  head() {
    const box = $('#nvHead', NV.el);
    if (!box) return;
    const nSrc = Object.keys(News.sources).length, on = nSrc - NV.srcOff.size, pl = PERIODS.find(p => p[0] === NV.period)[1];
    const st = News.status === 'error' ? `<span class="sub down">뉴스를 받지 못했어요</span>` : News.at ? `<span class="sub" title="수집 스크립트가 마지막으로 모은 시각">수집 ${ago(News.at)}</span>` : '';
    box.innerHTML = `<h2>뉴스</h2><span class="sub num" id="nvCount"></span><span class="sp"></span>${st}`
      + `<span class="seg" role="group" aria-label="보기 방식"><button type="button" data-act="view" data-v="list" aria-pressed="${User.prefs.newsView !== 'card'}" aria-label="리스트로 보기">${icon('list', 15)}</button><button type="button" data-act="view" data-v="card" aria-pressed="${User.prefs.newsView === 'card'}" aria-label="카드로 보기">${icon('grid', 15)}</button></span>`
      + (News.hasTr ? `<button type="button" class="btn" data-act="tr" aria-pressed="${!User.prefs.trOff}" title="영어 기사 제목을 번역해서 보기 (끄면 원문)">${icon('globe', 15)}번역</button>` : '')
      + `<button type="button" class="btn" data-act="srcPop" aria-haspopup="true">출처${on < nSrc ? ` <b class="num">${on}/${nSrc}</b>` : ''} ${icon('chevD', 15)}</button>`
      + `<button type="button" class="btn" data-act="sortPop" aria-haspopup="true">${pl} · ${NV.sort === 'hot' ? '화제순' : '최신순'} ${icon('chevD', 15)}</button><button type="button" class="icon-btn" data-act="refresh" aria-label="새로고침">${icon('refresh', 17)}</button>`;
  },
  list(keep) {
    const box = $('#nvList', NV.el);
    if (!box) return;
    const items = News.query(nvFilter());
    NV.total = items.length; NV.ids = items.map(x => x.id);
    const show = items.slice(0, NV.limit), card = User.prefs.newsView === 'card';
    $('#nvCount', NV.el) && ($('#nvCount', NV.el).textContent = items.length ? items.length.toLocaleString() + '건' : '');
    if (!items.length) {
      box.className = 'card';
      box.innerHTML = News.status === 'loading' && !News.list.length ? '<div class="spin"></div>' : `<div class="empty"><b>${NV.tab === 'mine' && !NV.q ? '관심 뉴스가 아직 없어요' : '뉴스가 없어요'}</b>${NV.tab === 'mine' ? '시장에서 하트를 눌러 종목을 담거나, 알림에서 낱말을 추가하면 여기에 모여요' : News.status === 'error' ? '뉴스를 받지 못했어요. 잠시 뒤 새로고침해 주세요' : '조건을 바꿔 보세요'}</div>`;
    } else {
      box.className = card ? 'news-list news-cards' : 'news-list card';
      box.innerHTML = show.map(it => UI.newsRow(it, { fresh: News.fresh.has(it.id), q: NV.q })).join('');
      for (const it of show) News.fresh.delete(it.id);
    }
    $('#nvMore', NV.el).innerHTML = NV.limit < items.length ? '<span class="muted">이전 뉴스 불러오는 중…</span>' : items.length > 40 ? '<span class="muted">마지막 뉴스예요</span>' : '';
    if (!keep) { NV.pending = 0; $('#nvPill', NV.el).hidden = true; }
  },
  onNews(d) {
    if (!NV.el) return;
    this.chips();
    if (d && d.tr) { this.head(); this.trOffer(); this.top(); this.list(true); return; } // 번역이 붙었을 때: 그 자리에서 제목만 바뀐다
    this.trOffer();
    const fresh = d && d.fresh ? d.fresh.length : 0;
    if (fresh && ($('#main').scrollTop > 160 || !$('#modal').hidden)) {
      NV.pending += fresh;
      const pill = $('#nvPill', NV.el); pill.hidden = false; $('span', pill).textContent = `새 뉴스 ${NV.pending}건`;
    } else this.list();
  },
  onClick(e) {
    const t = e.target.closest('[data-term]');
    if (t) { NV.term = t.dataset.term; NV.termLabel = t.dataset.label; NV.q = ''; NV.coin = null; NV.limit = 40; this.chips(); this.top(); this.list(); return; }
    if (e.target.closest('#nvPill')) { $('#main').scrollTop = 0; this.list(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    if (a === 'noticeOff') { User.setPref('noticeOff', 3); this.notice(); }
    else if (a === 'tr') { User.setPref('trOff', !User.prefs.trOff); toast(User.prefs.trOff ? '영어 기사를 원문 제목으로 보여 드려요' : '영어 기사를 번역한 제목으로 보여 드려요'); this.head(); this.top(); this.list(); }
    else if (a === 'btrNo') { User.setPref('trOfferOff', true); this.trOffer(); }
    else if (a === 'btrHintNo') { User.setPref('trHintOff', true); this.trOffer(); }
    else if (a === 'btrRetry') { b.disabled = true; b.textContent = '확인하는 중…'; BTr.probe(12000).then(ok => { if (!ok) toast('이 브라우저에서는 번역 기능이 응답하지 않아요'); }); }
    else if (a === 'btrOn') {
      b.disabled = true; b.textContent = '준비하는 중…';
      toast('번역을 준비하고 있어요. 처음에는 번역 모델을 내려받느라 조금 걸릴 수 있어요');
      User.setPref('trOff', false);
      BTr.run(true).then(n => { User.setPref('trBrowser', true); toast(n ? `영어 기사 ${n}건의 제목을 우리말로 옮겼어요` : '옮길 영어 기사가 없어요', 'ok'); }, e => { toast('이 브라우저에서는 번역을 쓸 수 없어요 (' + String(e && e.message || e).slice(0, 60) + ')', 'err'); }).finally(() => { this.trOffer(); this.head(); });
    }
    else if (a === 'trendToggle') { NV.trendOpen = !NV.trendOpen; this.trend(); }
    else if (a === 'trendTab') { NV.trendTab = v; this.trend(); }
    else if (a === 'tab') { NV.tab = v; NV.cat = 'all'; NV.limit = 40; this.tabs(); this.chips(); this.top(); this.list(); }
    else if (a === 'cat') { NV.cat = v; NV.limit = 40; this.chips(); this.top(); this.list(); }
    else if (a === 'clearTerm') { NV.term = null; this.chips(); this.top(); this.list(); }
    else if (a === 'clearCoin' || a === 'clearQ') { NV.coin = null; NV.q = ''; if (/[?]/.test(location.hash)) history.replaceState(history.state, '', '#/news'); this.chips(); this.top(); this.list(); }
    else if (a === 'topAll') { NV.topAll = !NV.topAll; User.setPref('topOpen', true); this.top(); }
    else if (a === 'topPrev' || a === 'topNext') { const pages = Math.max(1, Math.ceil((NV.topIds || []).length / 2)); NV.topPage = (NV.topPage + (a === 'topNext' ? 1 : pages - 1)) % pages; this.top(); }
    else if (a === 'topToggle') { User.setPref('topOpen', User.prefs.topOpen === false); this.top(); }
    else if (a === 'view') { User.setPref('newsView', v); this.head(); this.list(); }
    else if (a === 'refresh') { b.disabled = true; News.refresh().then(() => { toast('새로 받았어요'); this.head(); this.list(); }).finally(() => { b.disabled = false; }); }
    else if (a === 'srcPop') this.srcPop(b);
    else if (a === 'sortPop') this.sortPop(b);
  },
  srcPop(anchor) {
    const off = new Set(NV.srcOff), ids = Object.keys(News.sources), G = [['econ', '국내 증시·경제 매체'], ['world', '해외 증시 매체 (영문)'], ['coin', '코인 매체'], ['global', '해외 코인 매체 (영문)']];
    const draw = () => `<h4 style="display:flex"><span style="flex:1">출처</span><span class="num">${ids.length - off.size} / ${ids.length}</span></h4><button type="button" class="opt" data-v="*" role="menuitemcheckbox" aria-checked="${!off.size}"><span>모두 선택</span><span class="sp"></span><span class="check">${icon('check', 13)}</span></button><hr>`
      + G.map(([g, gl]) => `<h4>${gl}</h4>` + ids.filter(id => News.sources[id].group === g).map(id => `<button type="button" class="opt" data-v="${id}" role="menuitemcheckbox" aria-checked="${!off.has(id)}"><span class="src" style="--c:${esc(News.sources[id].color || '#787b86')}">${esc(News.sources[id].name)}</span><span class="sp"></span><span class="check">${icon('check', 13)}</span></button>`).join('')).join('')
      + `<hr><button type="button" class="btn primary block" data-v="!apply" style="height:34px">적용</button>`;
    const p = UI.pop(anchor, draw(), (v, btn, el) => {
      if (v === '!apply') { if (off.size >= ids.length) return toast('출처를 하나 이상 골라 주세요', 'err'); NV.srcOff = off; store.set('newsSrcOff', [...off]); UI.closePop(); NV.limit = 40; this.head(); this.chips(); this.list(); return; }
      if (v === '*') { if (off.size) off.clear(); else for (const id of ids) off.add(id); } else if (off.has(v)) off.delete(v); else off.add(v);
      el.innerHTML = draw();
    });
    if (p) p.el.style.minWidth = '230px';
  },
  sortPop(anchor) {
    const d = t => t ? ymd(t) : '';
    const draw = () => `<h4>기간</h4>` + PERIODS.map(([k, l]) => `<button type="button" class="opt" data-v="p:${k}" role="menuitemradio" aria-checked="${NV.period === k}"><span>${l}</span><span class="sp"></span>${NV.period === k ? icon('check', 15) : ''}</button>`).join('')
      + (NV.period === 'custom' ? `<div style="display:flex;gap:6px;align-items:center;padding:4px 8px"><input type="date" id="nvFrom" value="${d(NV.from)}" aria-label="시작 날짜"><span class="muted">~</span><input type="date" id="nvTo" value="${d(NV.to ? NV.to - DAY : 0)}" aria-label="끝 날짜"></div>` : '')
      + `<hr><h4>정렬</h4>` + [['new', '최신순'], ['hot', '화제순 (관련 기사 많은 순)']].map(([k, l]) => `<button type="button" class="opt" data-v="s:${k}" role="menuitemradio" aria-checked="${NV.sort === k}"><span>${l}</span><span class="sp"></span>${NV.sort === k ? icon('check', 15) : ''}</button>`).join('');
    const p = UI.pop(anchor, draw(), (v, btn, el) => {
      if (v.startsWith('p:')) { NV.period = v.slice(2); if (NV.period === 'custom' && !NV.from) { NV.from = dayStart(Date.now()) - 2 * DAY; NV.to = dayStart(Date.now()) + DAY; } } else NV.sort = v.slice(2);
      NV.limit = 40; el.innerHTML = draw(); this.head(); this.chips(); this.list();
      if (NV.period !== 'custom' || v.startsWith('s:')) { if (!v.startsWith('p:custom')) UI.closePop(); }
    });
    if (p) p.el.addEventListener('change', e => {
      if (e.target.id === 'nvFrom' && e.target.value) NV.from = new Date(e.target.value + 'T00:00:00').getTime();
      if (e.target.id === 'nvTo' && e.target.value) NV.to = new Date(e.target.value + 'T00:00:00').getTime() + DAY;
      NV.limit = 40; this.chips(); this.list();
    });
  },
};
function mvHtml(m) { return m == null ? '<span class="mv">—</span>' : m === 'new' ? '<span class="mv new">NEW</span>' : m > 0 ? `<span class="mv up num">▲${m}</span>` : m < 0 ? `<span class="mv down num">▼${-m}</span>` : '<span class="mv">—</span>'; }

// ───────── 기사 상세 (어느 화면에서든 뜬다) ─────────
const ND = { id: null, ids: [], open: false, tr: null };
function findNews(id) { return News.items.get(id) || User.scraps.find(x => x.id === id) || null; }
MB.openNews = function (id, ids) {
  let it = findNews(id);
  if (!it) return toast('기사를 찾지 못했어요. 목록에서 지나간 기사일 수 있어요', 'err');
  News.tagged(it);
  ND.id = id; ND.ids = ids || (NV.el && NV.ids.includes(id) ? NV.ids : [id]); ND.tr = null; ND.orig = false;
  User.markRead(id);
  const m = $('#modal');
  if (!ND.open) { ND.open = true; ND.focusBack = document.activeElement; if (!(history.state && history.state.mbModal)) history.pushState({ mbModal: 1 }, ''); }
  m.hidden = false;
  drawNews(it);
  // 제목만 브라우저가 옮겨 둔 기사는 열 때 요약도 옮긴다
  if (it.tkBy === 'b' && it.sum && !it.sk && BTr.tr) BTr.one(it, false).then(() => { if (ND.open && ND.id === it.id && !ND.orig) drawNews(it); }).catch(() => {});
  for (const el of $$(`[data-news="${CSS.escape(id)}"]`)) el.classList.add('read');
};
function drawNews(it) {
  const m = $('#modal'), s = News.srcOf(it), c = it._c, i = ND.ids.indexOf(it.id), rel = c && c.items.length > 1 ? c.items : null, fz = User.prefs.font || 0;
  // 번역이 있으면 번역한 제목·요약을 먼저 보여 주고, 단추로 원문과 오간다
  const hasTr = !!it.tk, showTr = hasTr && !ND.orig, title = showTr ? it.tk : it.title, sum = showTr && it.sk ? it.sk : it.sum;
  const canTr = it.lang === 'en' && !hasTr && BTr.can() && BTr.sup !== false, as = it._assets || [], cid = as.find(a => A.chart(a));
  m.innerHTML = `<button type="button" class="nav-arrow prev" data-nd="prev" aria-label="이전 기사" ${i <= 0 ? 'disabled' : ''}>${icon('chevL', 22)}</button>`
    + `<div class="sheet" role="dialog" aria-modal="true" aria-label="기사 상세"><div class="sheet-head"><div class="meta">${UI.src(it)}<span class="${News.isBreaking(it) ? 'brk' : 'cat'}">· ${esc(UI.catOf(it))}</span>${rel ? `<span>· 관련 기사 <b class="num" style="color:var(--accent-fg)">${rel.length}</b>건</span>` : ''}</div>`
    + `<div class="meta" style="margin-top:4px">${ago(it.t)} · ${fullTime(it.t)} · 출처: ${esc(s.name)}</div><h2 id="ndTitle">${esc(title)}</h2>`
    + (hasTr ? `<div class="orig"><span class="lang-en ${showTr ? '' : 'tr'}">${showTr ? '원문' : '번역'}</span><span>${showTr ? esc(it.title) : esc(it.tk)}</span></div>` : '')
    + (as.length ? `<div class="sheet-tags">${as.map(id => `<span class="coin-chip" role="link" tabindex="0" data-coin="${esc(id)}">${UI.coinIcon(id, 'sm')}<b>${esc(MB.aName(id))}</b><small>${esc(A.code(id))}</small><span class="num" data-f="px" ${A.isStock(id) ? '' : 'data-pre="$"'} data-sym="${esc(id)}">${A.price(id)}</span><span class="num ${cls(A.pct(id))}" data-f="pct" data-sym="${esc(id)}">${A.has(id) ? fmtPct(A.pct(id)) : ''}</span></span>`).join('')}</div>` : '')
    + `<div class="sheet-acts"><button type="button" class="icon-btn" data-nd="font" aria-label="글자 크기" title="글자 크기"><b style="font-size:13px">가</b></button><button type="button" class="icon-btn" data-nd="scrap" aria-pressed="${User.isScrap(it.id)}" aria-label="스크랩" title="스크랩">${icon('scrap')}</button><button type="button" class="icon-btn" data-nd="share" aria-label="링크 복사" title="원문 링크 복사">${icon('share')}</button><button type="button" class="icon-btn" data-nd="close" aria-label="닫기">${icon('x')}</button></div></div>`
    + `<div class="sheet-body" style="--fz:${fz * 1.5}px">${sum ? `<p class="sum" id="ndSum">${esc(sum)}</p>` : '<p class="muted">이 기사는 요약이 제공되지 않아요.</p>'}`
    + `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><a class="btn primary" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">원문 보기 ${icon('ext', 15)}</a>`
    + (hasTr ? `<button type="button" class="btn" data-nd="orig">${icon('globe', 15)}${showTr ? '원문 제목으로 보기' : '번역으로 보기'}</button>` : '')
    + (cid ? `<button type="button" class="btn" data-chart="${esc(A.chart(cid))}">${icon('chart', 15)}${esc(MB.aName(cid))} 차트 보기</button>` : '')
    + (canTr ? `<button type="button" class="btn ghost" data-nd="tr">${icon('globe', 15)}한국어로 번역</button>` : '') + `</div>`
    + (rel ? `<h3 style="font-size:14px;font-weight:600;color:var(--fg-strong);margin-top:22px">같은 소식을 다룬 기사</h3><ol class="timeline">${rel.map(x => `<li class="${x.id === it.id ? 'cur' : ''}"><button type="button" data-nd-go="${esc(x.id)}"><small>${UI.src(x)}<span class="num">${hhmm(x.t)}</span>${x.id === rel[0].id ? '<span style="color:var(--accent-fg)">최신</span>' : ''}</small><b>${esc(MB.titleOf(x))}</b></button></li>`).join('')}</ol>` : '')
    + `<p class="note">${esc(s.name)}이(가) 공개한 구독 목록의 제목과 요약입니다. 전체 내용과 저작권은 원문 매체에 있어요.${hasTr ? ` 우리말 제목·요약은 ${it.tkBy === 'b' ? '이 브라우저가' : 'Claude가'} 옮긴 기계 번역이라 틀릴 수 있으니 원문을 확인하세요.` : ''} 꼬리표(종목·주제·시장 구분)는 제목에서 자동으로 뽑아 틀릴 수 있어요. 투자 권유가 아닙니다.</p></div></div>`
    + `<button type="button" class="nav-arrow next" data-nd="next" aria-label="다음 기사" ${i < 0 || i >= ND.ids.length - 1 ? 'disabled' : ''}>${icon('chevR', 22)}</button>`;
  MB.paintLive();
  const sh = $('.sheet', m); sh.tabIndex = -1; sh.focus({ preventScroll: true });
}
MB.closeNews = function (fromPop) {
  if (!ND.open) return;
  ND.open = false; $('#modal').hidden = true; $('#modal').innerHTML = '';
  if (!fromPop && history.state && history.state.mbModal) history.back();
  if (/^#\/news\/./.test(location.hash)) history.replaceState(null, '', '#/news');
  if (ND.focusBack && document.contains(ND.focusBack)) { try { ND.focusBack.focus({ preventScroll: true }); } catch {} }
  if (NV.el && NV.pending) { /* 닫은 뒤에도 알약은 그대로 둔다 */ }
};
window.addEventListener('popstate', () => { if (ND.open) MB.closeNews(true); });
$('#modal').addEventListener('click', async e => {
  if (e.target.id === 'modal') return MB.closeNews();
  const go = e.target.closest('[data-nd-go]');
  if (go) { const it = findNews(go.dataset.ndGo); if (it) { News.tagged(it); ND.id = it.id; ND.orig = false; User.markRead(it.id); drawNews(it); } return; }
  const b = e.target.closest('[data-nd]');
  if (!b) return;
  const a = b.dataset.nd, it = findNews(ND.id);
  if (a === 'close') MB.closeNews();
  else if (a === 'orig' && it) { ND.orig = !ND.orig; drawNews(it); }
  else if (a === 'prev' || a === 'next') { const i = ND.ids.indexOf(ND.id) + (a === 'next' ? 1 : -1), nx = findNews(ND.ids[i]); if (nx) MB.openNews(nx.id, ND.ids); }
  else if (a === 'scrap' && it) { User.toggleScrap(it); b.setAttribute('aria-pressed', User.isScrap(it.id)); }
  else if (a === 'share' && it) toast(await copyText(it.url) ? '원문 링크를 복사했어요' : '복사하지 못했어요', 'ok');
  else if (a === 'font') { User.setPref('font', ((User.prefs.font || 0) + 1) % 3); $('.sheet-body', $('#modal')).style.setProperty('--fz', (User.prefs.font * 1.5) + 'px'); }
  else if (a === 'tr' && it) {
    b.disabled = true; b.lastChild.textContent = '번역하는 중…';
    try { await BTr.one(it, true); if (ND.id === it.id) { ND.orig = false; drawNews(it); } }
    catch { b.disabled = false; b.lastChild.textContent = '한국어로 번역'; toast('이 브라우저에서는 번역을 쓸 수 없어요', 'err'); }
  }
});
document.addEventListener('keydown', e => {
  if (!ND.open || e.target.matches('input,textarea')) return;
  if (e.key === 'Escape') { e.preventDefault(); MB.closeNews(); }
  else if (e.key === 'ArrowLeft') $('[data-nd="prev"]', $('#modal')).click();
  else if (e.key === 'ArrowRight') $('[data-nd="next"]', $('#modal')).click();
});
MB.NewsView = NewsView;
