// ───────── 캘린더: 전 세계 주요 일정을 레벨(세계 기준 중요도)로 나눠 보여 준다 ─────────
// 달력(날마다 일정 점) · 지역 고르기 · 레벨 고르기 · 레벨별/날짜순 묶기 · 앞으로 7일·하루·주별·월별·사용자 지정 · 발표 알림
'use strict';
const CL = { el: null, sel: dayStart(Date.now()), month: null, view: 'next', from: 0, to: 0 };
const monthStart = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
const addMonth = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
const weekStart = t => { const d = new Date(dayStart(t)); d.setDate(d.getDate() - d.getDay()); return d.getTime(); };
// 고른 조건: 지역(ALL·US·KR·CN·JP·EUR·ETC), 레벨(0 = 전부, 2 = 레벨 2 이상, 3 = 레벨 3만), 묶는 방식(lv·date)
const calFilter = () => ({ country: User.prefs.calRegion || 'ALL', imp: User.prefs.calLv == null ? 2 : +User.prefs.calLv });
const calGroup = () => User.prefs.calGroup === 'date' ? 'date' : 'lv';
UI.lvBadge = lv => `<span class="lv lv${lv}" title="${esc(CAL_LEVELS[lv][1])}">${CAL_LEVELS[lv][0]}</span>`;
// 일정 한 칸. o.date = 날짜도 같이 보여 준다(여러 날을 한 묶음으로 볼 때), o.noLv = 레벨 표시를 뺀다(레벨별로 묶었을 때)
UI.evCard = function (e, now, o) {
  o = o || {};
  const past = e.t < now - 5 * MIN, c = COUNTRY[e.c] || [e.c, ''], vals = [], d = new Date(e.t), lv = e.lv == null ? 1 : e.lv;
  if (e.act) vals.push(`<em class="num">${esc(e.act)}</em>`);
  if (e.fc) vals.push(`예상 <span class="num">${esc(e.fc)}</span>`);
  if (e.prev) vals.push(`이전 <span class="num">${esc(e.prev)}</span>`);
  if (!vals.length && e.note) vals.push(esc(e.note));
  else if (!vals.length && e.loc) vals.push(esc(e.loc));
  const tm = e.allDay || e.hol ? '종일' : hhmm(e.t);
  return `<div class="ev card lv${lv}${o.date ? ' wide' : ''}${past ? ' past' : ''}${e.hol ? ' hol' : ''}"><time>${o.date ? `<small>${d.getMonth() + 1}.${d.getDate()} ${WD[d.getDay()]}</small>` : ''}${tm}</time>`
    + `<div><div class="ev-top">${o.noLv ? '' : UI.lvBadge(lv)}<span class="cty">${esc(c[0])}</span></div><b>${esc(e.ko || e.title)}</b>${vals.length ? `<small>${vals.join(' · ')}</small>` : ''}</div>`
    + (!past && !e.hol ? `<button type="button" class="icon-btn bellb" data-remind="${esc(e.id)}" aria-pressed="${User.remind.has(e.id)}" aria-label="발표 10분 전 알림" title="발표 10분 전에 알림 받기">${icon('bell', 17)}</button>` : '<span></span>') + '</div>';
};
// 일정 목록. o.group = 'lv'면 레벨 3 → 2 → 1 → 휴장 순으로 묶고, 아니면 날짜순. o.multi = 여러 날에 걸친 목록
UI.evList = function (events, now, emptyMsg, o) {
  o = o || {};
  if (!events.length) return `<div class="empty">${emptyMsg || '일정이 없어요'}</div>`;
  let h = '';
  if (o.group === 'lv') {
    for (const lv of [3, 2, 1, 0]) {
      const a = events.filter(e => (e.lv == null ? 1 : e.lv) === lv);
      if (a.length) h += `<div class="cal-lvhead lv${lv}"><b>${CAL_LEVELS[lv][0]}</b><span>${CAL_LEVELS[lv][1]}</span><span class="num">${a.length}건</span></div>` + a.map(e => UI.evCard(e, now, { date: o.multi, noLv: true })).join('');
    }
    return h;
  }
  let last = 0;
  for (const e of events) { const d = dayStart(e.t); if (d !== last) { h += `<div class="cal-daylab">${dayLabel(d)}${d === dayStart(now) ? ' · 오늘' : ''}</div>`; last = d; } h += UI.evCard(e, now); }
  return h;
};
const CAL_VIEWS = [['next', '앞으로 7일'], ['day', '하루'], ['week', '주별'], ['month', '월별'], ['custom', '사용자 지정']];
const CalView = {
  name: 'calendar',
  mount(el) {
    CL.el = el; el.className = 'view wide';
    if (!CL.month) CL.month = monthStart(CL.sel);
    el.innerHTML = `<div class="cal-wrap"><div><div class="cal-nav"><button type="button" class="icon-btn" data-act="mPrev" aria-label="이전 달">${icon('chevL')}</button><b id="clMonth"></b><button type="button" class="icon-btn" data-act="mNext" aria-label="다음 달">${icon('chevR')}</button></div><div class="cal-grid card" id="clGrid"></div>`
      + `<p class="muted" style="font-size:12.5px;text-align:center;margin-top:12px;line-height:1.7">점 색: <span style="color:#ff5b6e">●</span> 레벨 3 · <span style="color:var(--warn)">●</span> 레벨 2 · <span style="color:var(--faint)">●</span> 레벨 1 &nbsp;|&nbsp; 시간은 내 컴퓨터 시간 기준<br>이번 주는 주요 9개 경제권의 지표(예상·이전값)까지, 그 뒤는 미국·유럽·일본·영국·한국 중앙은행과 통계 기관의 공식 일정, 옵션 만기·휴장일이에요</p></div>`
      + `<div class="cal-side"><div style="display:flex;align-items:center;gap:10px"><h2 style="flex:1">캘린더</h2><span class="seg" role="group" aria-label="묶는 방식"><button type="button" data-act="group" data-v="lv">레벨별</button><button type="button" data-act="group" data-v="date">날짜순</button></span></div>`
      + `<div class="chips" id="clRegion" style="margin-top:12px" role="group" aria-label="지역"></div><div class="tabs sm" role="tablist" style="margin-top:12px" id="clTabs"></div><div class="cal-tools" id="clTools"></div><div class="chips" id="clImp" role="group" aria-label="레벨"></div><div class="cal-legend" id="clLegend"></div><div id="clList" style="margin-top:6px"></div></div></div>`;
    this.offs = [bus.on('cal', () => this.all())];
    el.addEventListener('click', this.click = e => this.onClick(e));
    el.addEventListener('change', this.change = e => { if (e.target.id === 'clFrom' && e.target.value) CL.from = new Date(e.target.value + 'T00:00:00').getTime(); if (e.target.id === 'clTo' && e.target.value) CL.to = new Date(e.target.value + 'T00:00:00').getTime() + DAY; this.tools(); this.list(); });
    this.timer = setInterval(() => { if (!document.hidden) this.list(); }, 60000);
    this.all();
  },
  unmount() { for (const f of this.offs || []) f(); clearInterval(this.timer); if (CL.el) { CL.el.removeEventListener('click', this.click); CL.el.removeEventListener('change', this.change); } CL.el = null; },
  all() { if (!CL.el) return; this.grid(); this.tools(); this.list(); },
  grid() {
    const f = calFilter(), m0 = CL.month, d = new Date(m0), first = new Date(m0); first.setDate(1 - d.getDay());
    const today = dayStart(Date.now()), [ra, rb] = this.range();
    $('#clMonth', CL.el).textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
    let h = WD.map(w => `<div class="wd">${w}</div>`).join('');
    for (let i = 0; i < 42; i++) {
      const day = new Date(first); day.setDate(first.getDate() + i);
      const t = day.getTime(), all = Cal.range(t, t + DAY, f), evs = all.filter(e => e.lv > 0).sort((a, b) => b.lv - a.lv).slice(0, 5), hol = all.some(e => e.hol && (e.c === 'KR' || e.c === 'US'));
      const cl = ['cal-day', day.getMonth() !== d.getMonth() ? 'out' : '', day.getDay() === 0 || hol ? 'sun' : '', t === today ? 'today' : '', CL.view === 'day' ? (t === CL.sel ? 'sel' : '') : (t >= ra && t < rb && CL.view !== 'month' ? 'in' : '')].filter(Boolean).join(' ');
      h += `<button type="button" class="${cl}" data-day="${t}" aria-label="${day.getMonth() + 1}월 ${day.getDate()}일 일정 ${evs.length}건"><span class="num">${day.getDate()}</span><div class="dots">${evs.map(e => `<i class="${e.lv >= 3 ? 'h' : e.lv === 2 ? 'm' : ''}"></i>`).join('')}</div></button>`;
    }
    $('#clGrid', CL.el).innerHTML = h;
  },
  tools() {
    const f = calFilter(), d = new Date(CL.sel), [a, b] = this.range(), now = Date.now();
    for (const x of $$('[data-act="group"]', CL.el)) x.setAttribute('aria-pressed', calGroup() === x.dataset.v);
    // 지역 단추: 그 기간에 레벨 2 이상인 일정 수를 같이 보여 준다
    const cnt = {};
    for (const e of Cal.range(a, b, { country: 'ALL', imp: 2 })) if (e.lv >= 2) cnt[e.rg] = (cnt[e.rg] || 0) + 1;
    $('#clRegion', CL.el).innerHTML = CAL_REGIONS.map(([k, l]) => `<button type="button" class="chip" data-act="region" data-v="${k}" aria-pressed="${f.country === k}">${l}${k !== 'ALL' && cnt[k] ? `<small class="num">${cnt[k]}</small>` : ''}</button>`).join('');
    $('#clTabs', CL.el).innerHTML = CAL_VIEWS.map(([k, l]) => `<button type="button" role="tab" data-act="view" data-v="${k}" aria-selected="${CL.view === k}">${l}</button>`).join('');
    let label = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
    if (CL.view === 'week') { const x = new Date(weekStart(CL.sel)), y = new Date(x.getTime() + 6 * DAY); label = `${x.getMonth() + 1}.${x.getDate()} ~ ${y.getMonth() + 1}.${y.getDate()}`; }
    if (CL.view === 'month') { const m = new Date(CL.month); label = `${m.getFullYear()}년 ${m.getMonth() + 1}월`; }
    if (CL.view === 'next') { const x = new Date(a), y = new Date(b - DAY); label = `${x.getMonth() + 1}.${x.getDate()} ~ ${y.getMonth() + 1}.${y.getDate()}`; }
    $('#clTools', CL.el).innerHTML = CL.view === 'custom'
      ? `<input type="date" id="clFrom" value="${ymd(CL.from || CL.sel)}" aria-label="시작 날짜" class="btn ghost" style="color-scheme:inherit"><span class="muted">~</span><input type="date" id="clTo" value="${ymd((CL.to || CL.sel + 7 * DAY) - DAY)}" aria-label="끝 날짜" class="btn ghost" style="color-scheme:inherit">`
      : CL.view === 'next' ? `<span class="cal-date num" style="text-align:left">${label}</span><span class="muted" style="font-size:12.5px">오늘부터 이레</span><span style="flex:1"></span><button type="button" class="icon-btn" data-act="reload" aria-label="새로고침">${icon('refresh', 17)}</button>`
      : `<button type="button" class="btn ghost" data-act="prev" aria-label="이전">${icon('chevL', 16)}</button><span class="cal-date num">${label}</span><button type="button" class="btn ghost" data-act="next" aria-label="다음">${icon('chevR', 16)}</button><span style="flex:1"></span><button type="button" class="btn ghost" data-act="today">오늘</button><button type="button" class="icon-btn" data-act="reload" aria-label="새로고침">${icon('refresh', 17)}</button>`;
    // 레벨 단추와 설명: 그 기간·지역의 레벨별 건수
    const inR = Cal.range(a, b, { country: f.country, imp: 0 }), n = lv => inR.filter(e => e.lv === lv).length;
    $('#clImp', CL.el).innerHTML = [[3, '레벨 3만'], [2, '레벨 2 이상'], [0, '전체 (레벨 1·휴장까지)']].map(([k, l]) => `<button type="button" class="chip" data-act="imp" data-v="${k}" aria-pressed="${(f.imp || 0) === k}">${l}</button>`).join('');
    $('#clLegend', CL.el).innerHTML = [3, 2, 1].map(lv => `<span>${UI.lvBadge(lv)} ${CAL_LEVELS[lv][1]} <b class="num">${n(lv)}</b></span>`).join('') + (n(0) ? `<span>${UI.lvBadge(0)} <b class="num">${n(0)}</b></span>` : '');
  },
  range() {
    if (CL.view === 'next') { const t = dayStart(Date.now()); return [t, t + 7 * DAY]; }
    if (CL.view === 'week') return [weekStart(CL.sel), weekStart(CL.sel) + 7 * DAY];
    if (CL.view === 'month') return [CL.month, addMonth(CL.month, 1)];
    if (CL.view === 'custom') { if (!CL.from) { CL.from = CL.sel; CL.to = CL.sel + 7 * DAY; } return [CL.from, Math.max(CL.to, CL.from + DAY)]; }
    return [CL.sel, CL.sel + DAY];
  },
  list() {
    const box = $('#clList', CL.el);
    if (!box) return;
    if (Cal.status === 'loading') { box.innerHTML = '<div class="spin"></div>'; return; }
    if (Cal.status === 'error') { box.innerHTML = '<div class="empty"><b>일정을 받지 못했어요</b>잠시 뒤 새로고침해 주세요</div>'; return; }
    const [a, b] = this.range(), now = Date.now(), f = calFilter(), evs = Cal.range(a, b, f);
    const far = b > weekStart(now) + 7 * DAY, hidden = Cal.range(a, b, { country: f.country, imp: 0 }).length - evs.length;
    box.innerHTML = UI.evList(evs, now, hidden > 0 ? '이 조건에 맞는 일정이 없어요' : CL.view === 'day' ? '이 날은 일정이 없어요' : '이 기간에는 일정이 없어요', { group: calGroup(), multi: b - a > DAY })
      + (hidden > 0 && f.imp ? `<p class="muted" style="font-size:12.5px;margin-top:10px">레벨이 낮은 일정 ${hidden}건은 숨겼어요. <button type="button" data-act="imp" data-v="0" style="color:var(--accent-fg)">전체 보기</button></p>` : '')
      + (far ? '<p class="muted" style="font-size:12.5px;margin-top:8px">다음 주부터는 미리 정해진 큰 일정만 있어요. 세부 지표와 예상·이전값은 그 주가 되면 채워져요.</p>' : '') + this.ahead(b, f, now);
  },
  // 「앞으로 7일」 아래에: 그 뒤 두 달 안의 레벨 3 일정 (큰 일정이 언제 오는지 한눈에)
  ahead(from, f, now) {
    if (CL.view !== 'next') return '';
    const evs = Cal.range(from, from + 60 * DAY, { country: f.country, imp: 3 }).slice(0, 12);
    return evs.length ? `<div class="cal-lvhead lv3" style="margin-top:26px"><b>다가오는 레벨 3</b><span>그 뒤 두 달 안의 큰 일정</span><span class="num">${evs.length}건</span></div>` + evs.map(e => UI.evCard(e, now, { date: true, noLv: true })).join('') : '';
  },
  onClick(e) {
    const day = e.target.closest('[data-day]');
    if (day) { CL.sel = +day.dataset.day; CL.view = 'day'; if (monthStart(CL.sel) !== CL.month) CL.month = monthStart(CL.sel); this.all(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    if (a === 'mPrev' || a === 'mNext') { CL.month = addMonth(CL.month, a === 'mNext' ? 1 : -1); if (CL.view === 'month') this.all(); else { this.grid(); } }
    else if (a === 'region') { User.setPref('calRegion', v); this.all(); }
    else if (a === 'imp') { User.setPref('calLv', +v); this.all(); }
    else if (a === 'group') { User.setPref('calGroup', v); this.tools(); this.list(); }
    else if (a === 'view') { CL.view = v; if (v === 'month') CL.month = monthStart(CL.sel); if (v === 'next') { CL.sel = dayStart(Date.now()); CL.month = monthStart(CL.sel); } this.all(); }
    else if (a === 'today') { CL.sel = dayStart(Date.now()); CL.month = monthStart(CL.sel); this.all(); }
    else if (a === 'prev' || a === 'next') {
      const s = a === 'next' ? 1 : -1;
      if (CL.view === 'month') CL.month = addMonth(CL.month, s);
      else { const d = new Date(CL.sel); d.setDate(d.getDate() + s * (CL.view === 'week' ? 7 : 1)); CL.sel = d.getTime(); CL.month = monthStart(CL.sel); }
      this.all();
    } else if (a === 'reload') { b.disabled = true; Cal.load().finally(() => { b.disabled = false; toast('일정을 새로 받았어요'); }); }
  },
};
MB.CalView = CalView;
