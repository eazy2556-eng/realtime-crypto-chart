// ───────── 내 설정(이 브라우저에 저장): 관심 종목 · 스크랩 · 읽음 · 알림 / 경제 일정 데이터 ─────────
'use strict';
const User = MB.User = {
  prefs: Object.assign({ theme: 'system', panel: { open: null, tab: 'chart', w: 460 }, newsView: 'list', topOpen: true, noticeOff: 0, font: 0, mktView: 'list', mapBy: 'cap', calRegion: 'ALL', calLv: 2, calGroup: 'lv', mkt: 'kr', trOff: false }, store.get('prefs', {})),
  watch: store.get('watch', null) || { groups: [{ id: 'g0', name: '기본', syms: [] }], cur: 'g0' },
  scraps: store.get('scraps', []), read: new Set(store.get('read', [])), recentCoins: store.get('recentCoins', []), recentQ: store.get('recentQ', []),
  alerts: Object.assign({ on: true, keywords: [], watchNews: true, breaking: false, browser: false, sound: false }, store.get('alerts', {})),
  notis: store.get('notis', []), remind: new Set(store.get('remind', [])),
};
User.savePrefs = debounce(() => store.set('prefs', User.prefs), 200);
User.setPref = (k, v) => { User.prefs[k] = v; User.savePrefs(); };

// 관심 종목 (그룹). 코인은 기호('BTC'), 주식·지수는 's:' + Yahoo 기호('s:AAPL')로 같은 목록에 담는다
const saveWatch = () => { store.set('watch', User.watch); bus.emit('watch'); MB.retagMine && MB.retagMine(); };
User.group = () => User.watch.groups.find(g => g.id === User.watch.cur) || User.watch.groups[0];
User.allWatched = () => { const s = new Set(); for (const g of User.watch.groups) for (const x of g.syms) s.add(x); return s; };
User.isWatched = sym => User.watch.groups.some(g => g.syms.includes(sym));
User.toggleWatch = function (sym) {
  if (User.isWatched(sym)) { for (const g of User.watch.groups) g.syms = g.syms.filter(x => x !== sym); toast(`${MB.A.name(sym)} 관심 종목에서 뺐어요`); }
  else { const g = User.group(); if (g.syms.length >= 60) return toast('한 그룹에 종목은 60개까지 담을 수 있어요', 'err'); g.syms.push(sym); toast(`${MB.A.name(sym)} '${g.name}'에 추가했어요`, 'ok'); if (MB.A.isStock(sym) && !MB.A.has(sym)) MB.Stk.loadSyms([sym.slice(2)]); }
  saveWatch();
};
User.addGroup = function (name) { name = (name || '').trim().slice(0, 16); if (!name) return; if (User.watch.groups.length >= 8) return toast('그룹은 8개까지 만들 수 있어요', 'err'); const g = { id: 'g' + Date.now().toString(36), name, syms: [] }; User.watch.groups.push(g); User.watch.cur = g.id; saveWatch(); };
User.renameGroup = (id, name) => { const g = User.watch.groups.find(x => x.id === id); name = (name || '').trim().slice(0, 16); if (g && name) { g.name = name; saveWatch(); } };
User.delGroup = function (id) { if (User.watch.groups.length <= 1) return toast('그룹은 하나 이상 있어야 해요', 'err'); User.watch.groups = User.watch.groups.filter(g => g.id !== id); if (User.watch.cur === id) User.watch.cur = User.watch.groups[0].id; saveWatch(); };
User.setGroup = id => { User.watch.cur = id; saveWatch(); };
User.sawCoin = function (sym) { User.recentCoins = [sym, ...User.recentCoins.filter(x => x !== sym)].slice(0, 12); store.set('recentCoins', User.recentCoins); };
User.sawQuery = function (q) { q = q.trim(); if (!q) return; User.recentQ = [q, ...User.recentQ.filter(x => x !== q)].slice(0, 8); store.set('recentQ', User.recentQ); };
User.delQuery = q => { User.recentQ = User.recentQ.filter(x => x !== q); store.set('recentQ', User.recentQ); };

// 스크랩 (기사 내용을 같이 저장해 두어 목록에서 사라져도 남는다)
User.isScrap = id => User.scraps.some(x => x.id === id);
User.toggleScrap = function (it) {
  if (User.isScrap(it.id)) { User.scraps = User.scraps.filter(x => x.id !== it.id); toast('스크랩을 취소했어요'); }
  else { User.scraps.unshift({ id: it.id, s: it.s, g: it.g, t: it.t, title: it.title, sum: it.sum, url: it.url, lang: it.lang, mk: it.mk, tk: it.tk, sk: it.sk, at: Date.now() }); if (User.scraps.length > 300) User.scraps.length = 300; toast('스크랩했어요', 'ok'); }
  // 화면에서 붙인 꼬리표(_로 시작하는 칸)는 저장하지 않는다
  store.set('scraps', User.scraps.map(x => { const o = {}; for (const k in x) if (k[0] !== '_' && x[k] != null) o[k] = x[k]; return o; })); bus.emit('scrap');
};
User.markRead = function (id) { if (User.read.has(id)) return; User.read.add(id); if (User.read.size > 3000) User.read = new Set([...User.read].slice(-2500)); saveRead(); };
const saveRead = debounce(() => store.set('read', [...User.read]), 800);

// 관심 뉴스: 관심 종목이 나오거나 알림 낱말이 들어간 기사
let mineSyms = User.allWatched();
MB.retagMine = () => { mineSyms = User.allWatched(); };
User.kwHit = function (it) { const t = (it.title + ' ' + (it.sum || '') + ' ' + (it.tk || '') + ' ' + (it.sk || '')).toLowerCase(); return User.alerts.keywords.find(k => t.includes(k.toLowerCase())) || null; };
User.isMine = it => (it._assets || it._coins).some(c => mineSyms.has(c)) || !!User.kwHit(it);

// ───────── 알림 ─────────
const saveAlerts = () => { store.set('alerts', User.alerts); bus.emit('alerts'); };
User.setAlert = (k, v) => { User.alerts[k] = v; saveAlerts(); };
User.addKeyword = function (k) {
  k = (k || '').trim().slice(0, 20);
  if (!k) return false;
  if (User.alerts.keywords.some(x => x.toLowerCase() === k.toLowerCase())) { toast('이미 있는 낱말이에요'); return false; }
  if (User.alerts.keywords.length >= 20) { toast('알림 낱말은 20개까지예요', 'err'); return false; }
  User.alerts.keywords.push(k); saveAlerts(); toast(`'${k}' 알림을 켰어요`, 'ok'); return true;
};
User.delKeyword = k => { User.alerts.keywords = User.alerts.keywords.filter(x => x !== k); saveAlerts(); };
User.unread = () => User.notis.filter(n => !n.read).length;
function pushNoti(n) {
  if (User.notis.some(x => x.id === n.id)) return;
  User.notis.unshift(Object.assign({ t: Date.now(), read: false }, n));
  if (User.notis.length > 200) User.notis.length = 200;
  store.set('notis', User.notis); bus.emit('notis');
  toast(n.kind + ' · ' + n.title.slice(0, 44), 'info');
  if (User.alerts.browser && 'Notification' in window && Notification.permission === 'granted' && document.hidden) { try { new Notification(n.kind, { body: n.title, tag: n.id }); } catch {} }
  if (User.alerts.sound) { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.05; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.13); setTimeout(() => a.close(), 400); } catch {} }
}
User.readAll = () => { for (const n of User.notis) n.read = true; store.set('notis', User.notis); bus.emit('notis'); };
User.readNoti = id => { const n = User.notis.find(x => x.id === id); if (n && !n.read) { n.read = true; store.set('notis', User.notis); bus.emit('notis'); } };
User.clearNotis = () => { User.notis = []; store.set('notis', []); bus.emit('notis'); };
User.delNoti = id => { User.notis = User.notis.filter(x => x.id !== id); store.set('notis', User.notis); bus.emit('notis'); };
// 새로 들어온 기사 가운데 알릴 것 고르기
bus.on('news:fresh', items => {
  if (!User.alerts.on) return;
  let n = 0;
  for (const it of items) {
    if (n >= 4) break;
    const kw = User.kwHit(it), coin = User.alerts.watchNews && (it._assets || it._coins).find(c => mineSyms.has(c));
    let kind = '';
    if (kw) kind = `낱말 '${kw}'`; else if (coin) kind = `${MB.A.name(coin)} 뉴스`; else if (User.alerts.breaking && MB.News.isBreaking(it)) kind = '속보';
    if (!kind) continue;
    pushNoti({ id: 'n:' + it.id, kind, title: MB.titleOf(it), ref: it.id, src: it.s });
    n++;
  }
});

// ───────── 경제 일정 ─────────
const Cal = MB.Cal = { events: [], at: 0, status: 'loading', ffWeeks: new Set() };
const weekKey = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); return d.getTime(); };
Cal.load = async function () {
  try {
    const d = await MB.feedGet('calendar.json');
    Cal.at = d.at || 0; Cal.status = 'ok';
    Cal.setEvents(d.events || []);
    store.set('calCache', { at: Cal.at, events: (d.events || []) });
  } catch (e) {
    if (!Cal.events.length) { const c = store.get('calCache', null); if (c && c.events) { Cal.setEvents(c.events); Cal.at = c.at; Cal.status = 'stale'; } else Cal.status = 'error'; }
  }
  bus.emit('cal');
};
// 받은 일정을 화면용으로 다듬는다: 우리말 이름(ko), 세계 기준 레벨(lv), 지역(rg)
// 주간 지표 자료가 있는 주·나라는 그 자료만 쓴다 (같은 발표가 공식 일정·계산한 일정에도 있어 겹친다). 그 자료에 없는 것(옵션 만기 등 keep 표시)은 남긴다
Cal.setEvents = function (evs) {
  const ffW = new Set(), ffC = new Set();
  for (const e of evs) if (e.src === 'ff') { ffW.add(weekKey(e.t)); ffC.add(weekKey(e.t) + e.c); }
  Cal.events = evs.filter(e => e.src === 'ff' || e.keep || !ffC.has(weekKey(e.t) + e.c)).map(e => {
    const o = Object.assign({ ko: calTitle(e) }, e);
    o.lv = worldLevel(o); o.rg = calRegion(o.c);
    if (o.hol && o.ko === '휴장') o.ko = (COUNTRY[o.c] || [o.c])[0] + ' 휴장';                  // 주간 자료의 "Bank Holiday"
    if (o.hol && o.src === 'fed') {                                                              // 연준 일정의 연방 공휴일
      o.ko = o.ko.replace(/^휴일 — /, '미국 공휴일 — ');
      if (/Columbus|Veterans/.test(o.title)) o.note = '증시는 열려요 (채권시장만 쉼)';
    }
    if (o.src === 'fed' && o.note) o.note = o.note.replace(/^Meeting of ([A-Z][a-z]+) (\d+)\s*-\s*(\d+)$/, (s, m, a, b) => MONTH_EN[m] ? `${MONTH_EN[m]}월 ${a}~${b}일 회의` : s);
    return o;
  });
  Cal.ffWeeks = ffW;
};
// f = { country: 지역(ALL·US·KR·CN·JP·EUR·ETC), imp: 가장 낮은 레벨(0 = 전부) }. 휴장일은 '전체'일 때 모두, 레벨 2 이상일 때는 한국·미국 것만 보여 준다
Cal.range = (from, to, f) => Cal.events.filter(e => e.t >= from && e.t < to && (!f || ((f.country === 'ALL' || e.rg === f.country)
  && (e.hol ? (!f.imp || (f.imp <= 2 && (e.c === 'KR' || e.c === 'US'))) : (!f.imp || e.lv >= f.imp)))));
// 그 나라 증시가 쉬는 날인가. 미국 연방 공휴일 가운데 콜럼버스의 날·재향군인의 날은 증시가 열린다
Cal.isHoliday = (c, now) => { const a = dayStart(now), b = a + DAY; return Cal.events.some(e => e.hol && e.c === c && e.t >= a && e.t < b && !/Christmas Eve|early close|Columbus|Veterans/i.test(e.title)); };
Cal.hasData = t => Cal.ffWeeks.has(weekKey(t));
// 발표 알림: 10분 전에 알려 준다 (이 화면이 열려 있는 동안)
User.toggleRemind = function (id) {
  if (User.remind.has(id)) { User.remind.delete(id); toast('발표 알림을 껐어요'); }
  else { User.remind.add(id); toast('발표 10분 전에 알려 드릴게요 (이 화면이 열려 있을 때)', 'ok'); }
  store.set('remind', [...User.remind]); bus.emit('cal');
};
setInterval(() => {
  const now = Date.now();
  for (const id of [...User.remind]) {
    const e = Cal.events.find(x => x.id === id);
    if (!e) { if (Cal.status === 'ok' && Cal.events.length) { User.remind.delete(id); store.set('remind', [...User.remind]); } continue; }
    if (e.t - now <= 10 * MIN) {
      User.remind.delete(id); store.set('remind', [...User.remind]);
      if (e.t - now > -30 * MIN) pushNoti({ id: 'cal:' + id, kind: '경제 일정', title: `${hhmm(e.t)} ${e.ko}${e.fc ? ' (예상 ' + e.fc + ')' : ''}`, ref: null, cal: e.t });
      bus.emit('cal');
    }
  }
}, 30000);
Cal.start = function () { Cal.load(); setInterval(() => { if (!document.hidden) Cal.load(); }, 20 * MIN); };
