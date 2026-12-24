// ───────── 스크랩 · 알림 · 검색 결과 · 차트(전체 화면) ─────────
'use strict';
// 스크랩한 기사는 목록에서 지나가도 남는다. 꼬리표가 없으면 새로 단다
function scrapItems(sort) {
  const arr = User.scraps.map(s => News.items.get(s.id) || News.tagged(s));
  return sort === 'time' ? arr.slice().sort((a, b) => b.t - a.t) : arr;
}
MB.scrapItems = scrapItems;
const ScrapView = {
  name: 'scrap', sort: 'saved',
  mount(el) { this.el = el; el.className = 'view'; this.off = bus.on('scrap', () => this.draw()); el.addEventListener('click', this.click = e => { const b = e.target.closest('[data-act="ssort"]'); if (b) { this.sort = b.dataset.v; this.draw(); } const d = e.target.closest('[data-unscrap]'); if (d) { e.stopPropagation(); const it = User.scraps.find(x => x.id === d.dataset.unscrap); if (it) User.toggleScrap(it); } }, true); this.draw(); },
  unmount() { this.off && this.off(); this.el && this.el.removeEventListener('click', this.click, true); this.el = null; },
  draw() {
    const items = scrapItems(this.sort);
    this.el.innerHTML = `<div class="sec-head" style="margin-top:6px"><h2>${icon('scrap', 21)}스크랩</h2><span class="sub num">${items.length}건</span><span class="sp"></span><span class="seg"><button type="button" data-act="ssort" data-v="saved" aria-pressed="${this.sort === 'saved'}">최근 저장순</button><button type="button" data-act="ssort" data-v="time" aria-pressed="${this.sort === 'time'}">최신 기사순</button></span></div>`
      + (items.length ? `<div class="news-list card">${items.map(it => UI.newsRow(it).replace('<span class="sp"></span>', `<span class="sp"></span><span class="icon-btn" style="width:24px;height:24px" role="button" tabindex="0" data-unscrap="${esc(it.id)}" aria-label="스크랩 취소" title="스크랩 취소">${icon('x', 14)}</span>`)).join('')}</div>`
        : `<div class="card empty"><b>아직 스크랩한 뉴스가 없어요</b>기사를 열고 책갈피 단추를 누르면 여기에 모여요. 이 브라우저에만 저장돼요</div>`);
  },
};
const AlertsView = {
  name: 'alerts',
  mount(el) { this.el = el; el.className = 'view'; this.offs = [bus.on('notis', () => this.list()), bus.on('alerts', () => this.settings())]; el.addEventListener('click', this.click = e => this.onClick(e)); el.addEventListener('submit', this.submit = e => { e.preventDefault(); const inp = $('#kwIn', el); if (User.addKeyword(inp.value)) inp.value = ''; });
    el.innerHTML = `<div id="alList"></div><section class="sec"><div class="sec-head"><h2>알림 설정</h2></div><div class="card" style="padding:4px 16px 14px" id="alSet"></div></section>`; this.list(); this.settings(); },
  unmount() { for (const f of this.offs || []) f(); if (this.el) { this.el.removeEventListener('click', this.click); this.el.removeEventListener('submit', this.submit); } this.el = null; UI.closePop(); },
  list() {
    const N = User.notis, now = Date.now();
    let h = `<div class="sec-head" style="margin-top:6px"><h2>${icon('bell', 21)}알림</h2><span class="sub num">${N.length}건${User.unread() ? ' · 안 읽음 ' + User.unread() : ''}</span><span class="sp"></span>${N.length ? `<button type="button" class="icon-btn" data-act="more" aria-label="알림 메뉴 열기" aria-haspopup="true">${icon('more')}</button>` : ''}</div>`;
    if (!N.length) h += `<div class="card empty"><b>아직 알림이 없어요</b>아래에서 낱말을 추가하거나 시장에서 관심 종목을 담으면, 맞는 뉴스가 올 때 알려 드려요</div>`;
    else {
      h += '<div class="card" style="padding:2px 14px">'; let last = '';
      for (const n of N.slice(0, 80)) { const d = dayStart(n.t) === dayStart(now) ? '오늘' : dayLabel(n.t); if (d !== last) { h += `<div class="cal-daylab" style="margin-top:14px">${d}</div>`; last = d; }
        h += `<div class="noti${n.read ? ' read' : ''}" role="button" tabindex="0" data-noti="${esc(n.id)}"><span class="av">${icon(n.cal ? 'cal' : 'news', 20)}</span><span><small class="k"><i></i>${esc(n.kind)}</small><b>${esc(n.title)}</b><small><time data-t="${n.t}">${ago(n.t)}</time></small></span><span class="icon-btn" role="button" tabindex="0" data-del-noti="${esc(n.id)}" aria-label="알림 삭제">${icon('x', 15)}</span></div>`; }
      h += '</div>';
    }
    $('#alList', this.el).innerHTML = h;
  },
  settings() {
    const A = User.alerts, sw = (k, title, sub, on) => `<div class="set-row"><div class="t"><b>${title}</b><small>${sub}</small></div><button type="button" class="sw" role="switch" data-sw="${k}" aria-checked="${on}" aria-label="${title}"></button></div>`;
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    $('#alSet', this.el).innerHTML = sw('on', '알림 받기', '끄면 아래 알림이 모두 멈춰요', A.on) + sw('watchNews', '관심 종목 뉴스', '관심 종목이 제목에 나온 뉴스가 오면 알려 드려요', A.watchNews) + sw('breaking', '속보', '속보로 분류된 뉴스가 오면 알려 드려요 (많이 올 수 있어요)', A.breaking)
      + sw('browser', '브라우저 알림', perm === 'unsupported' ? '이 브라우저는 지원하지 않아요' : perm === 'denied' ? '브라우저 설정에서 이 사이트의 알림이 막혀 있어요' : '다른 탭을 보고 있을 때 화면 구석에 알림을 띄워요', A.browser && perm === 'granted') + sw('sound', '소리', '알림이 올 때 짧은 소리를 내요', A.sound)
      + `<div style="padding-top:14px"><b style="font-weight:500;color:var(--fg-strong)">알림 낱말 <span class="muted num" style="font-weight:400">${A.keywords.length}/20</span></b><p class="muted" style="font-size:12.500px">입력한 낱말이 제목·요약에 들어간 뉴스가 오면 알려 드리고, 뉴스의 「관심 뉴스」에도 모여요</p>`
      + `<form class="kw-form"><input id="kwIn" maxlength="20" placeholder="낱말 입력 (예: 금리 인하, ETF, 상장)" aria-label="알림 낱말"><button class="btn primary" type="submit">추가</button></form><div class="kw">${A.keywords.map(k => `<span class="chip">${esc(k)}<button type="button" data-del-kw="${esc(k)}" aria-label="${esc(k)} 삭제">${icon('x', 13)}</button></span>`).join('') || '<span class="muted" style="font-size:13px">아직 낱말이 없어요</span>'}</div></div>`
      + `<p class="muted" style="font-size:12px;margin-top:14px">알림은 이 화면이 열려 있는 동안에만 와요. 설정과 알림 목록은 이 브라우저에만 저장돼요.</p>`;
  },
  async onClick(e) {
    const del = e.target.closest('[data-del-noti]'); if (del) { e.stopPropagation(); return User.delNoti(del.dataset.delNoti); }
    const kw = e.target.closest('[data-del-kw]'); if (kw) return User.delKeyword(kw.dataset.delKw);
    const sw = e.target.closest('[data-sw]');
    if (sw) {
      const k = sw.dataset.sw, on = sw.getAttribute('aria-checked') !== 'true';
      if (k === 'browser' && on) { if (!('Notification' in window)) return toast('이 브라우저는 알림을 지원하지 않아요', 'err'); const p = await Notification.requestPermission(); if (p !== 'granted') { toast('브라우저에서 알림을 허용하지 않았어요', 'err'); return this.settings(); } }
      return User.setAlert(k, on);
    }
    const n = e.target.closest('[data-noti]');
    if (n) { const x = User.notis.find(y => y.id === n.dataset.noti); if (!x) return; User.readNoti(x.id); if (x.ref) MB.openNews(x.ref, User.notis.filter(y => y.ref).map(y => y.ref)); else if (x.cal) { CL.sel = dayStart(x.cal); CL.month = null; CL.view = 'day'; location.hash = '#/calendar'; } return; }
    const m = e.target.closest('[data-act="more"]');
    if (m) UI.pop(m, `<button type="button" class="opt" data-v="read">${icon('check', 15)}모두 읽음으로</button><button type="button" class="opt down" data-v="clear">${icon('trash', 15)}전체 삭제</button>`, v => { if (v === 'read') { User.readAll(); toast('모든 알림을 읽음 처리했어요'); } else { User.clearNotis(); toast('모든 알림을 지웠어요'); } UI.closePop(); });
  },
};
// 검색: 종목(코인·주식·지수의 이름·기호) + 뉴스(제목·요약)
function coinHits(q, max) {
  q = q.trim(); if (!q) return [];
  const up = q.toUpperCase(), lo = q.toLowerCase(), out = [];
  for (const sym of Mkt.syms) {
    const ko = Mkt.koName(sym), en = ((Mkt.names[sym] && Mkt.names[sym].en) || (Mkt.cg.by.get(sym) && Mkt.cg.by.get(sym).name) || '').toLowerCase();
    let s = 0;
    if (sym === up) s = 100; else if (ko === q) s = 95; else if (sym.startsWith(up)) s = 80; else if (ko.startsWith(q)) s = 75; else if (ko.includes(q)) s = 60; else if (en && en.startsWith(lo)) s = 55; else if (lo.length >= 3 && en.includes(lo)) s = 40; else if (up.length >= 3 && sym.includes(up)) s = 30;
    if (s) out.push({ sym, s, q: (Mkt.get(sym) || {}).q || 0 });
  }
  return out.sort((a, b) => b.s - a.s || b.q - a.q).slice(0, max || 8).map(x => ({ id: x.sym, s: x.s }));
}
MB.searchCoins = (q, max) => coinHits(q, max).map(x => x.id);
// 주식·지수 찾기: 우리말 이름, 다른 이름(영어 이름 포함), 기호, 종목 코드
MB.searchStocks = function (q, max) {
  q = q.trim(); if (!q || !MB.CONFIG.relay) return [];
  const up = q.toUpperCase(), lo = q.toLowerCase(), out = [];
  for (const e of Stk.by.values()) {
    const code = Stk.code(e.sym).toUpperCase(), names = [e.ko].concat(e.al || []).map(n => String(n).toLowerCase());
    let s = 0;
    if (code === up || e.sym.toUpperCase() === up) s = 100; else if (names.includes(lo)) s = 96; else if (up.length >= 2 && code.startsWith(up) && !e.idx) s = 78;
    else if (names.some(n => n.startsWith(lo))) s = 76; else if (lo.length >= 2 && names.some(n => n.includes(lo))) s = 58;
    if (s) out.push({ id: 's:' + e.sym, s, w: e.idx ? 1e18 : Stk.weight(e.sym) });
  }
  return out.sort((a, b) => b.s - a.s || b.w - a.w).slice(0, max || 8);
};
// 코인과 주식을 한 목록으로: 더 잘 맞는 것부터, 같으면 각자 목록의 순서대로 번갈아
MB.searchAssets = function (q, max) {
  const a = coinHits(q, max).map((x, i) => Object.assign(x, { i })), b = MB.searchStocks(q, max).map((x, i) => Object.assign(x, { i }));
  return b.concat(a).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, max || 8).map(x => x.id);
};
// 차트 앱에서 바로 여는 것: 지수·도미넌스
const QUICK = [[/나스닥|NASDAQ|NDX|QQQ/i, '나스닥 100 (지수 선물)', 'bitget:perp:NDX100USDT'], [/S&P|SNP|SP500|에스앤피|SPY/i, 'S&P 500 (지수 선물)', 'bitget:perp:SP500USDT'],
  [/도미|\.D$|DOMINANCE/i, '비트코인 도미넌스 (BTC.D)', 'cap:dom:BTC.D'], [/테더 ?도미|USDT\.?D/i, '테더 도미넌스 (USDT.D)', 'cap:dom:USDT.D']];
MB.searchQuick = q => QUICK.filter(x => x[0].test(q.trim())).map(x => ({ label: x[1], sid: x[2] }));
const SearchView = {
  name: 'search',
  mount(el, route) { this.el = el; el.className = 'view'; this.offs = [bus.on('news', debounce(() => this.draw(), 500)), bus.on('mkt:syms', () => this.draw())]; el.addEventListener('click', this.click = e => { if (e.target.closest('[data-act="web"]')) this.web(); if (e.target.closest('[data-act="kw"]')) User.addKeyword(this.q); }); this.update(route); },
  update(route) { this.q = (route.q.get('q') || '').trim(); this.webRes = null; this.more = null; if (this.q) User.sawQuery(this.q); if ($('#q').value !== this.q) $('#q').value = this.q; this.draw(); this.findMore(); $('#main').scrollTop = 0; },
  // 목록에 없는 주식은 Yahoo 검색으로 더 찾는다 (영어 이름·기호·종목 코드만 된다)
  async findMore() {
    const q = this.q;
    if (!Stk.canSearch(q)) return;
    const r = await Stk.search(q);
    if (!this.el || this.q !== q || !r.length) return;
    this.more = r;
    this.draw();
    Stk.loadSyms(r.map(x => x.sym).filter(s => !Stk.get(s)));
  },
  unmount() { for (const f of this.offs || []) f(); this.el && this.el.removeEventListener('click', this.click); this.el = null; },
  draw() {
    if (!this.el) return;
    const q = this.q;
    if (!q) { this.el.innerHTML = `<div class="empty"><b>검색어를 입력하세요</b>종목 이름·기호나 뉴스 낱말로 찾을 수 있어요</div>`; return; }
    const coins = MB.searchAssets(q, 14), quick = MB.searchQuick(q), news = News.query({ q });
    // Yahoo가 찾아 준 것 가운데 이미 아는 종목은 위 목록에 우리말 이름으로 넣고, 나머지만 따로 보여 준다
    for (const x of this.more || []) { const e = Stk.info(x.sym); if (e && !e.dyn && !coins.includes('s:' + x.sym)) coins.push('s:' + x.sym); }
    const more = (this.more || []).filter(x => !coins.includes('s:' + x.sym)).slice(0, 6);
    this.ids = news.map(x => x.id);
    let h = `<div class="sec-head" style="margin-top:6px"><h2>‘${esc(q)}’ 검색 결과</h2><span class="sp"></span><button type="button" class="btn sm ghost" data-act="kw">${icon('bell', 14)}이 낱말 알림 받기</button></div>`;
    if (quick.length) h += `<div class="chips" style="margin-bottom:12px">${quick.map(x => `<button type="button" class="chip" data-chart="${esc(x.sid)}">${icon('chart', 14)}${esc(x.label)}</button>`).join('')}</div>`;
    h += `<section><div class="sec-head"><h2 style="font-size:16px">종목</h2><span class="sub num">${coins.length}개</span></div>${coins.length ? `<div class="rows card">${coins.map((s, i) => UI.assetRow(s, i + 1)).join('')}</div>` : more.length ? '' : `<div class="card empty">일치하는 종목이 없어요${/[가-힣]/.test(q) ? '<br><span style="font-size:12.5px">목록에 없는 주식은 영어 이름·기호(예: PLUG)나 종목 코드(예: 005930)로 찾을 수 있어요</span>' : ''}</div>`}</section>`;
    if (more.length) h += `<section class="sec"><div class="sec-head"><h2 style="font-size:16px">더 찾은 주식</h2><span class="sub">Yahoo Finance 검색 · 미국·한국 상장 종목 · 이름은 영문</span></div><div class="rows card">${more.map((x, i) => { const id = 's:' + x.sym, qt = Stk.get(x.sym); return `<div class="row" role="button" tabindex="0" data-coin="${esc(id)}"><span class="rk num">${i + 1}</span><span class="coin-ic stk">${esc(x.name.slice(0, 2))}</span><span class="nm"><b>${esc(x.name)}</b><small>${esc(Stk.code(x.sym))} · ${esc(x.ex)}${x.type === 'ETF' ? ' · ETF' : ''}</small></span><span class="spk"></span><span class="r num" data-f="px" data-sym="${esc(id)}">${qt ? Stk.fmt(x.sym, qt.p) : ''}</span><span class="r num ${cls(qt && qt.ch)}" data-f="pct" data-sym="${esc(id)}">${qt ? fmtPct(qt.ch) : ''}</span><span class="r vol"></span><span></span></div>`; }).join('')}</div></section>`;
    h += `<section class="sec"><div class="sec-head"><h2 style="font-size:16px">뉴스</h2><span class="sub num">${news.length}건 · 최근 7일</span></div>${news.length ? `<div class="news-list card" id="svNewsList">${news.slice(0, 60).map(it => UI.newsRow(it, { q })).join('')}</div>` : '<div class="card empty">일치하는 뉴스가 없어요</div>'}</section>`;
    h += `<section class="sec"><div class="sec-head"><h2 style="font-size:16px">웹에서 더 찾아보기</h2><span class="sub">GDELT 뉴스 검색 · 한국어 기사 · 최근 7일</span></div><div id="svWeb">${this.webHtml()}</div></section>`;
    this.el.innerHTML = h;
  },
  webHtml() {
    const r = this.webRes;
    if (r === null) return `<button type="button" class="btn" data-act="web">${icon('globe', 15)}웹 기사 찾기</button>`;
    if (r === 'loading') return '<div class="spin"></div>';
    if (r === 'error') return '<div class="card empty">지금은 찾지 못했어요. 잠시 뒤 다시 눌러 주세요 <div style="margin-top:10px"><button type="button" class="btn" data-act="web">다시 시도</button></div></div>';
    return r.length ? `<div class="news-list card">${r.map(a => `<a class="news-item" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer"><div class="meta"><span class="src">${esc(a.domain)}</span><span class="sp"></span><time>${ago(a.t)}</time></div><h3>${mark(a.title, this.q)} ${icon('ext', 13)}</h3></a>`).join('')}</div>` : '<div class="card empty">찾은 기사가 없어요</div>';
  },
  async web() {
    const q = this.q; this.webRes = 'loading'; $('#svWeb', this.el).innerHTML = this.webHtml();
    try {
      const d = await getJson(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent('"' + q.replace(/"/g, '') + '" sourcelang:korean')}&mode=artlist&maxrecords=30&format=json&sort=datedesc&timespan=7d`, 20000);
      const tm = s => { const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : Date.now(); };
      const seen = new Set();
      this.webRes = (d.articles || []).map(a => ({ url: a.url, domain: a.domain, t: tm(a.seendate), title: String(a.title || '').replace(/\s+([,.!?%…’”\]\)])/g, '$1').replace(/([‘“\[\(])\s+/g, '$1').replace(/\s+/g, ' ').trim() })).filter(a => /^https?:\/\//.test(a.url) && a.title && !seen.has(a.title) && seen.add(a.title));
    } catch { this.webRes = 'error'; }
    if (this.el && this.q === q) $('#svWeb', this.el).innerHTML = this.webHtml();
  },
};
// 차트 앱 전체를 이 화면 안에 띄운다 (내 지표·작도·알림이 그대로)
const ChartView = {
  name: 'chart',
  mount(el) { el.className = 'view full'; el.innerHTML = `<iframe class="frame-full" src="${esc(MB.CONFIG.chart)}" title="실시간 차트" allow="fullscreen; clipboard-write"></iframe>`; },
  unmount() {},
};
Object.assign(MB, { ScrapView, AlertsView, SearchView, ChartView });
