// ───────── 뉴스 데이터: 불러오기 · 꼬리표 달기 · 비슷한 기사 묶기 · 실시간 트렌드 ─────────
'use strict';
const News = MB.News = {
  items: new Map(), list: [], sources: {}, at: 0, okAt: 0, status: 'loading', fresh: new Set(), booted: false,
  clusters: [], top: [], tops: [], hasTr: false, trends: { live: [], day: [], at: 0 }, srcOf(it) { return this.sources[it.s] || { name: it.s, color: '#787b86', group: it.g }; },
};
// 번역이 있는 영어 기사는 번역한 제목·요약을 보여 준다 (설정에서 끄면 원문)
MB.titleOf = it => (it.tk && !MB.User.prefs.trOff) ? it.tk : it.title;
MB.sumOf = it => (it.sk && it.tk && !MB.User.prefs.trOff) ? it.sk : (it.sum || '');
for (const s of globalThis.MB_SOURCES || []) News.sources[s.id] = { name: s.name, group: s.group, lang: s.lang, color: s.color, home: s.home };

// 수집 결과(JSON)를 받을 곳: 내 컴퓨터에서는 ../data/, GitHub Pages에서는 같은 저장소의 feed 브랜치
function feedBases() {
  const out = [], h = location.hostname, C = MB.CONFIG;
  if (C.feedUrl) out.push(C.feedUrl);
  if (h === 'localhost' || h === '127.0.0.1') out.push('../data/');
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(h), repo = location.pathname.split('/').filter(Boolean)[0];
  out.push(`https://raw.githubusercontent.com/${m && repo ? m[1] + '/' + repo : C.repo}/${C.feedBranch}/`);
  return out;
}
MB.feedGet = async function (name) { // 앞의 곳이 안 되면 다음 곳에서
  let err;
  for (const b of feedBases()) { try { return await getJson(b + name + '?t=' + Math.floor(Date.now() / 60000), 15000); } catch (e) { err = e; } }
  throw err || new Error('받을 곳이 없어요');
};

// ───────── 꼬리표: 코인 · 주식 · 시장(국내/해외/코인) · 주제 · 분류 ─────────
const TAG = { ko: [], en: [], syms: new Set(), seed: new Set(), nameOf: new Map(), built: 0 };
const STAG = { ko: [], en: [], tick: new Map(), names: new Set(), byName: new Map() };
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 주식 이름 사전: 우리말 이름은 긴 것부터 찾아 가리고(삼성바이오로직스 → 삼성바이오), 영어 이름은 대소문자를 가린다
function buildStockDict() {
  const ko = new Map(), en = [];
  STAG.tick = new Map(); STAG.names = new Set(); STAG.byName = new Map();
  for (const [rows, mk] of [[US_STOCKS, 'us'], [KR_STOCKS, 'kr']]) for (const [sym, name, sec, , ...alias] of rows) {
    const id = 's:' + sym, coinOk = sec === 'crypto' || STOCK_IN_COIN_NEWS.has(sym);
    if (STOCK_TICKER_OK.has(sym)) STAG.tick.set(sym, { id, coinOk });
    STAG.byName.set(sym.toLowerCase(), id); STAG.byName.set(sym.replace(/\.K[SQ]$/, '').toLowerCase(), id);
    for (const a of [name, ...alias]) {
      STAG.names.add(a.toLowerCase());
      if (!STAG.byName.has(a.toLowerCase())) STAG.byName.set(a.toLowerCase(), id);
      if (STOCK_NOTAG.has(a) || sec === 'etf' || /\(/.test(a)) continue;
      if (/[가-힣]/.test(a)) { if (!ko.has(a)) ko.set(a, { id, mk, coinOk }); }
      else if (a.length >= 3) { const up = a.toUpperCase(); en.push({ id, mk, coinOk, re: new RegExp('(?<![A-Za-z0-9])(?:' + reEsc(a) + (up !== a ? '|' + reEsc(up) : '') + ')(?![A-Za-z0-9])') }); }
    }
  }
  STAG.ko = [...ko.entries()].sort((a, b) => b[0].length - a[0].length).map(([name, v]) => {
    const n = reEsc(name), not = STOCK_NOT_AFTER[name];
    return Object.assign({ name, re: new RegExp('(?<![가-힣])' + n + (not ? '(?!' + not + ')' : name.length <= 2 ? '(?![가-힣])|(?<![가-힣])' + n + '(?=[은는이가을를의에도와과로만]([^가-힣]|$))' : ''), 'g') }, v);
  });
  STAG.en = en;
}
function buildTagDict() {
  buildStockDict();
  const ko = new Map(), en = [];
  TAG.seed = new Set(COIN_SEED.map(r => r[0]));
  for (const [sym, name, ...alias] of COIN_SEED) {
    TAG.nameOf.set(sym, name);
    for (const a of [name, ...alias]) {
      if (/[가-힣]/.test(a)) ko.set(a, { sym, all: true });
      else en.push({ sym, re: new RegExp('\\b' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i') });
    }
  }
  // 업비트에 있는 이름(코인 매체 기사에서만 찾는다). 다른 낱말과 겹치는 이름은 뺀다
  const names = (MB.Mkt && MB.Mkt.names) || {};
  for (const sym in names) {
    const n = names[sym].ko;
    if (!TAG.nameOf.has(sym) && n) TAG.nameOf.set(sym, n);
    if (!n || n.length < 3 || ko.has(n) || COIN_AMBIG.has(n) || TAG.seed.has(sym)) continue;
    ko.set(n, { sym, all: false });
  }
  TAG.ko = [...ko.entries()].sort((a, b) => b[0].length - a[0].length).map(([name, v]) => ({
    name, sym: v.sym, all: v.all,
    // 앞에 한글이 붙어 있으면 다른 낱말(트리플·바이오스)이다. 두 글자 이름은 뒤도 본다
    re: new RegExp('(?<![가-힣])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (name.length <= 2 ? '(?![가-힣])|(?<![가-힣])' + name + '(?=[은는이가을를의에도와과로만]([^가-힣]|$))' : ''), 'g'),
  }));
  TAG.en = en;
  TAG.syms = new Set([...TAG.seed, ...((MB.Mkt && MB.Mkt.syms) || [])]);
  TAG.built++;
}
const isKrStock = id => /\.K[SQ]$/.test(id);
function tagItem(it) {
  // 번역한 제목이 있으면 같이 본다 (영어 기사도 우리말 이름으로 종목·주제를 찾을 수 있다)
  const src = it.tk ? it.title + ' \n ' + it.tk : it.title, coinMedia = it.g === 'coin' || it.g === 'global';
  let text = src;
  const coins = [], stocks = [];
  const add = s => { if (!coins.includes(s) && coins.length < 6) coins.push(s); }, addS = id => { if (!stocks.includes(id) && stocks.length < 6) stocks.push(id); };
  for (const d of TAG.ko) {
    if (!d.all && !coinMedia) continue;
    d.re.lastIndex = 0;
    if (d.re.test(text)) { add(d.sym); text = text.replace(d.re, m => ' '.repeat(m.length)); }
  }
  for (const d of TAG.en) if (d.re.test(text)) add(d.sym);
  for (const d of STAG.ko) {
    if (coinMedia && !d.coinOk) continue;
    d.re.lastIndex = 0;
    if (d.re.test(text)) { addS(d.id); text = text.replace(d.re, m => ' '.repeat(m.length)); }
  }
  for (const d of STAG.en) { if (coinMedia && !d.coinOk) continue; if (d.re.test(text)) addS(d.id); }
  const re = /(?<![A-Za-z0-9])(\$?)([A-Z][A-Z0-9]{1,7})(?![A-Za-z0-9가-힣]*[a-z])/g;
  let m;
  while ((m = re.exec(src))) {
    const s = m[2], st = STAG.tick.get(s);
    if (st && !TAG.seed.has(s)) { if (!coinMedia || st.coinOk) addS(st.id); continue; } // 종목 기호와 겹치면 주식으로 본다
    if (!TAG.syms.has(s) || (SYM_BLOCK.has(s) && !m[1])) continue;
    if (!coinMedia && !m[1] && !COIN_TICK_SAFE.has(s) && !coins.length && !RE_CRYPTO_WORD.test(src)) continue; // 증시 기사 속 'SOL ETF'·'OP(영업이익)'·'APT(아파트)'
    if (TAG.seed.has(s) || m[1] || (coinMedia && it.lang !== 'en')) add(s);
  }
  // 어느 시장 기사인가: 코인 매체는 코인, 증시·경제 매체는 내용으로 국내/해외를 나눈다
  const krS = stocks.some(isKrStock), usS = stocks.some(id => !isKrStock(id));
  let mk;
  const t = it.title, ci = src.search(RE_CRYPTO_WORD), si = src.search(RE_STOCK_WORD);
  if (coinMedia) mk = 'coin';
  else if ((coins.length || ci >= 0) && !stocks.length && (si < 0 || (ci >= 0 && ci < si))) mk = 'coin'; // 코인 이야기가 먼저 나오면 코인 ("비트코인, 美 증시 하락에도 급등")
  else if (it.g === 'world') mk = (krS || MK_KR_EN.test(t)) && !usS ? 'kr' : 'us';
  else if (it.mk === 'us' || (News.sources[it.s] && News.sources[it.s].group === 'coin')) mk = krS || MK_KR.test(t) ? 'kr' : 'us'; // 해외 소식 위주인 공급처
  else {
    const weak = MK_US_WEAK.test(t), us = usS || MK_US.test(t) || (weak && (MK_US_WEAK.test(t.slice(0, 10)) || MK_FOREIGN.test(t))), kr = krS || MK_KR.test(t);
    mk = us && !kr ? 'us' : 'kr';
  }
  const head = it.sum ? it.sum.slice(0, 90) : '', stockMk = mk !== 'coin';
  const topics = [], groups = new Set();
  for (const [key, , tre, grp, scope] of TOPICS) {
    if (scope === 'c' && stockMk && !coins.length) continue;
    if (scope === 's' && !stockMk) continue;
    if (tre.test(src) || (head && tre.test(head))) { topics.push(key); groups.add(grp); }
  }
  const cats = [];
  if (coins.includes('BTC')) cats.push('btc');
  if (coins.includes('ETH')) cats.push('eth');
  if (coins.some(c => c !== 'BTC' && c !== 'ETH')) cats.push('alt');
  if (stockMk && !groups.has('stock') && RE_STOCK_WORD.test(src + ' ' + head)) groups.add('stock');
  for (const g of CAT_ORDER) if (groups.has(g)) cats.push(g);
  it._coins = coins; it._stocks = stocks; it._assets = mk === 'coin' ? coins.concat(stocks) : stocks.concat(coins);
  it._mk = mk; it._topics = topics; it._cats = cats; it._tk = null; it._tag = TAG.built;
}
MB.coinName = sym => TAG.nameOf.get(sym) || sym;
News.tag = tagItem;
// 꼬리표가 없거나 사전이 바뀌기 전 것이면 새로 단다 (스크랩처럼 목록 밖에 있던 기사)
News.tagged = it => { if (it._tag !== TAG.built || !it._assets) tagItem(it); return it; };

// ───────── 낱말 나누기 (비슷한 기사 묶기 · 트렌드) ─────────
const JOSA = /(으로써|으로서|에서는|에게서|이라고|이라며|이라는|라고|라며|라는|에서|에게|으로|부터|까지|보다|처럼|만큼|이나|이며|이고|하며|하고|하는|했다|한다|된다|됐다|되는|하다|은|는|이|가|을|를|의|에|도|와|과|로|만|서|며|고)$/;
function tokens(s) {
  const raw = s.replace(/\[[^\]]{1,14}\]|\([^)]{1,12}\)/g, ' ').toLowerCase().match(/[a-z][a-z0-9&'-]*|[0-9][0-9,.]*[%$]?|[가-힣]+/g) || [], out = [];
  for (let w of raw) {
    if (/[가-힣]/.test(w) && w.length > 2) { const x = w.replace(JOSA, ''); if (x.length >= 2) w = x; }
    if (w.length < 2 || STOP.has(w) || /^[0-9.,%$]+$/.test(w)) continue;
    out.push(w);
  }
  return out;
}
const tkOf = it => it._tk || (it._tk = new Set(tokens(it.tk || it.title))); // 번역이 있으면 우리말 제목의 낱말로 묶는다
const langOf = it => it.tk ? 'ko' : (it.lang || 'ko');
function overlap(a, b) { let n = 0; for (const x of a) if (b.has(x)) n++; return n; }

// 같은 일을 다룬 기사끼리 묶는다 (여러 매체가 같이 다루면 주요 뉴스로 본다)
function recluster() {
  const now = Date.now(), recent = News.list.filter(it => now - it.t < 30 * HOUR), clusters = [];
  for (let i = recent.length - 1; i >= 0; i--) { // 오래된 것부터: 처음 나온 기사가 묶음의 기준
    const it = recent[i], tk = tkOf(it);
    let best = null, bs = 0;
    if (tk.size >= 3) for (let k = clusters.length - 1; k >= 0; k--) {
      const c = clusters[k];
      if (it.t - c.t1 > 14 * HOUR || c.lang !== langOf(it)) continue;
      const n = overlap(tk, c.tok);
      if (n < 3) continue;
      const s = n / (tk.size + c.tok.size - n);
      if (s > bs) { bs = s; best = c; }
    }
    if (best && bs >= 0.42) { best.items.push(it); best.t1 = Math.max(best.t1, it.t); best.src.add(it.s); it._c = best; }
    else { const c = { id: it.id, items: [it], tok: tk, t0: it.t, t1: it.t, src: new Set([it.s]), lang: langOf(it) }; clusters.push(c); it._c = c; }
  }
  for (const it of News.list) if (now - it.t >= 30 * HOUR) it._c = null;
  // 주요 뉴스 점수: 다룬 매체 수 · 기사 수 · 속보 · 대표 종목/거시 주제, 시간이 지나면 줄어든다
  for (const c of clusters) {
    const has = f => c.items.some(f), brk = has(x => x.brk), big = has(x => x._coins.includes('BTC') || x._coins.includes('ETH') || x._stocks.some(s => BIG_STOCK.has(s)));
    const macro = has(x => x._cats.includes('macro')), pol = has(x => x._cats.includes('policy') || x._cats.includes('inst') || x._cats.includes('security') || x._cats.includes('earn')), named = has(x => x._assets.length > 0);
    c.w = (c.src.size - 1) * 3 + (c.items.length - 1) * 0.6 + (brk ? 0.6 : 0) + (big ? 0.5 : 0) + (macro ? 0.9 : 0) + (pol ? 0.6 : 0) + (named ? 0.4 : 0);
    c.score = c.w * Math.exp(-(now - c.t1) / (9 * HOUR));
    c.items.sort((a, b) => b.t - a.t);
    c.rep = c.items.find(x => !x.lang && x.sum) || c.items.find(x => !x.lang) || c.items.find(x => x.tk) || c.items[0];
  }
  News.clusters = clusters;
  News.tops = clusters.filter(c => now - c.t1 < 24 * HOUR && c.w >= 2.2 && (c.src.size >= 2 || c.items.some(x => x.brk))).sort((a, b) => b.score - a.score).slice(0, 80).map(c => c.rep);
  News.top = News.tops.slice(0, 14);
}
const BIG_STOCK = new Set(['s:005930.KS', 's:000660.KS', 's:NVDA', 's:TSLA', 's:AAPL', 's:MSFT']);
MB.clusterSize = it => it._c ? it._c.items.length : 1;
// 시장별 주요 뉴스 (국내 증시 · 해외 증시 · 코인 탭)
const inTab = (it, tab) => tab === 'kr' || tab === 'us' ? it._mk === tab : tab === 'coin' ? it._mk === 'coin' || it._coins.length > 0 : true;
News.topOf = tab => tab === 'all' || !tab ? News.top : News.tops.filter(it => inTab(it, tab)).slice(0, 14);

// ───────── 실시간 트렌드: 최근 몇 시간 사이 갑자기 많이 나온 낱말 ─────────
function trendTerms(it) { // 한 기사에서 세는 낱말: 코인 이름 · 주제 이름 · 제목의 낱말
  const out = new Map();
  for (const s of it._coins) out.set('c:' + s, MB.coinName(s));
  for (const id of it._stocks) out.set('a:' + id, MB.aName(id));
  for (const k of it._topics) { const t = TOPICS.find(x => x[0] === k); if (t && !['exch', 'usstock', 'krstock', 'reg', 'inst', 'supply', 'earn', 'holder'].includes(k)) out.set('t:' + k, t[1]); }
  for (const w of tkOf(it)) if (w.length >= 2 && !/^[a-z]{1,3}$/.test(w) && !/^[0-9]/.test(w)) out.set('w:' + w, w);
  return out;
}
function retrend() {
  const now = Date.now(), list = News.list;
  let win = 3 * HOUR;
  if (list.filter(it => now - it.t < win).length < 40) win = 6 * HOUR;
  const cur = new Map(), base = new Map(), day = new Map(), d0 = dayStart(now);
  let n1 = 0, n0 = 0;
  // 같은 낱말이 코인 이름·주제와 겹치면 낱말 쪽은 세지 않는다
  const covered = new Set();
  for (const [sym, name] of TAG.nameOf) { covered.add(name.toLowerCase()); covered.add(sym.toLowerCase()); }
  for (const n of STAG.names) covered.add(n);
  for (const t of TOPICS) for (const w of tokens(t[1])) covered.add(w);
  for (const it of list) {
    const age = now - it.t;
    if (age > 30 * HOUR) break;
    const terms = trendTerms(it), isCur = age < win;
    if (isCur) n1++; else n0++;
    for (const [k, label] of terms) {
      if (k[0] === 'w' && covered.has(label)) continue;
      const m = isCur ? cur : base, e = m.get(k) || m.set(k, { k, label, n: 0, src: new Set() }).get(k);
      e.n++; e.src.add(it.s);
      if (it.t >= d0) { const d = day.get(k) || day.set(k, { k, label, n: 0 }).get(k); d.n++; }
    }
  }
  const live = [];
  for (const e of cur.values()) {
    const min = e.k[0] === 'w' ? 4 : 3;
    if (e.n < min || e.src.size < 2) continue;
    const b = base.get(e.k), r1 = e.n / Math.max(1, n1), r0 = b ? b.n / Math.max(1, n0) : 0, lift = r0 > 0 ? r1 / r0 : 4;
    if (e.k[0] === 'w' && lift < 1.6) continue; // 늘 나오는 낱말은 뺀다
    e.score = e.n * Math.min(4, Math.max(0.6, lift)) * (e.k[0] === 'w' ? 0.8 : 1);
    live.push(e);
  }
  live.sort((a, b) => b.score - a.score);
  // 순위 변동: 20~40분 전 순위와 견준다
  const hist = store.get('trendHist', []).filter(h => now - h.at < 2 * HOUR), old = hist.find(h => now - h.at >= 20 * MIN) || null;
  const liveTop = live.slice(0, 10).map((e, i) => {
    const prev = old ? old.r.indexOf(e.k) : -2;
    return { k: e.k, label: e.label, n: e.n, score: e.score, rank: i + 1, move: prev === -2 ? null : prev < 0 ? 'new' : prev - i };
  });
  if (liveTop.length && (!hist.length || now - hist[0].at >= 10 * MIN)) { hist.unshift({ at: now, r: liveTop.map(e => e.k) }); store.set('trendHist', hist.slice(0, 12)); }
  const dayTop = [...day.values()].filter(e => e.n >= 3 && !(e.k[0] === 'w' && (covered.has(e.label) || !cur.has(e.k) && e.n < 6))).sort((a, b) => b.n - a.n).slice(0, 10).map((e, i) => ({ k: e.k, label: e.label, n: e.n, rank: i + 1 }));
  News.trends = { live: liveTop, day: dayTop, at: now, win };
}
// 트렌드 낱말에 맞는 기사인가
MB.matchTerm = function (it, k) {
  const v = k.slice(2);
  if (k[0] === 'c') return it._coins.includes(v);
  if (k[0] === 'a') return it._stocks.includes(v);
  if (k[0] === 't') return it._topics.includes(v);
  return tkOf(it).has(v) || it.title.toLowerCase().includes(v) || (!!it.tk && it.tk.toLowerCase().includes(v));
};

// ───────── 합치기 · 저장 · 불러오기 ─────────
const derive = debounce(() => { recluster(); retrend(); bus.emit('news:derived'); }, 250);
function retagAll() { buildTagDict(); for (const it of News.list) tagItem(it); derive(); bus.emit('news'); }
MB.retagNews = debounce(retagAll, 400);
function merge(arr, opts) {
  let added = 0, changed = 0;
  const now = Date.now(), fresh = [];
  for (const raw of arr || []) {
    if (!raw || !raw.id || !raw.title || !isN(raw.t) || !/^https?:\/\//i.test(raw.url || '')) continue; // 주소는 http(s)만 받는다
    const old = News.items.get(raw.id);
    if (old) {
      if (raw.sum && !old.sum) old.sum = raw.sum;
      // 번역은 기사보다 늦게 올 수 있다: 뒤늦게 온 번역을 붙이고 꼬리표를 다시 단다
      if (raw.tk && old.tk !== raw.tk && old.title === raw.title) { old.tk = raw.tk; old.tkBy = undefined; if (raw.sk) old.sk = raw.sk; tagItem(old); changed++; }
      continue;
    }
    const it = Object.assign({}, raw);
    if (it.t > now + 2 * MIN) it.t = now;
    if (!it.tk && it.lang === 'en' && BTr.cache[it.id]) { const c = BTr.cache[it.id]; it.tk = c[0]; if (c[1]) it.sk = c[1]; it.tkBy = 'b'; } // 전에 이 브라우저가 옮겨 둔 제목·요약
    tagItem(it);
    News.items.set(it.id, it);
    added++;
    if (it.tk) News.hasTr = true;
    if (News.booted && !(opts && opts.quiet) && now - it.t < 3 * HOUR) { News.fresh.add(it.id); fresh.push(it); }
  }
  if (changed) News.hasTr = true;
  if (!added && !changed) return 0;
  News.list = [...News.items.values()].sort((a, b) => b.t - a.t);
  if (News.list.length > 2600) for (const it of News.list.splice(2600)) News.items.delete(it.id);
  derive();
  saveCache();
  bus.emit('news', { added, fresh });
  if (fresh.length) bus.emit('news:fresh', fresh);
  return added;
}
const saveCache = debounce(() => {
  const items = News.list.slice(0, 350).map(it => { const o = { id: it.id, s: it.s, g: it.g, t: it.t, title: it.title, url: it.url }; if (it.sum) o.sum = it.sum; if (it.lang) o.lang = it.lang; if (it.brk) o.brk = 1; if (it.cats) o.cats = it.cats; if (it.mk) o.mk = it.mk; if (it.tk) o.tk = it.tk; if (it.sk) o.sk = it.sk; return o; });
  store.set('newsCache', { at: Date.now(), items });
}, 3000);
async function loadFeed() {
  try {
    const d = await MB.feedGet('news.json');
    if (d.sources) for (const id in d.sources) News.sources[id] = Object.assign(News.sources[id] || {}, d.sources[id]);
    News.at = d.at || 0; News.okAt = Date.now(); News.status = 'ok';
    merge(d.items);
  } catch (e) { if (News.status !== 'ok') News.status = News.list.length ? 'stale' : 'error'; News.err = String(e.message || e); }
  bus.emit('news:status');
}
// 브라우저에서 바로 받을 수 있는 공급처는 직접 받아 더 빨리 반영한다
async function loadDirect() {
  for (const src of (globalThis.MB_SOURCES || []).filter(s => s.direct)) for (const url of src.feeds) {
    try {
      const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
      if (!r.ok) continue;
      const now = Date.now(), items = FeedParse.parse(await r.text()).map(x => FeedParse.normalize(src, x, now)).filter(Boolean);
      if (items.length) { News.directAt = now; merge(items); }
    } catch {}
  }
}
News.start = async function () {
  buildTagDict();
  const c = store.get('newsCache', null);
  if (c && Array.isArray(c.items)) merge(c.items, { quiet: true });
  await Promise.all([loadFeed(), loadDirect()]);
  News.booted = true;
  bus.emit('news');
  BTr.probe();
  setInterval(() => { if (!document.hidden) loadFeed(); }, 90000);
  setInterval(() => { if (!document.hidden) loadDirect(); }, 75000);
  setInterval(() => { retrend(); bus.emit('news:derived'); }, 5 * MIN);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - News.okAt > 60000) { loadFeed(); loadDirect(); } });
};
News.refresh = () => Promise.all([loadFeed(), loadDirect()]);
News.merge = merge; // 다른 공급 경로(중계 서버 등)를 붙일 때 쓴다

// ───────── 고르기 ─────────
const BRK_RE = /속보|긴급|단독|\b(breaking|just in)\b/i;
News.isBreaking = it => !!it.brk || BRK_RE.test(it.title.slice(0, 14));
// f = { tab, cat, term, q, sources(Set|null), from, to, sort }
News.query = function (f) {
  const U = MB.User, q = (f.q || '').trim().toLowerCase();
  let qCoin = null, qStock = null;
  if (q) {
    const up = q.toUpperCase();
    if (TAG.syms.has(up)) qCoin = up; else for (const [sym, name] of TAG.nameOf) if (name === f.q.trim()) { qCoin = sym; break; }
    qStock = STAG.byName.get(q) || null; // 종목 이름·기호로 찾으면 그 종목 꼬리표가 붙은 기사도 같이
  }
  const out = [];
  for (const it of News.list) {
    if (f.from && it.t < f.from) break;
    if (f.to && it.t > f.to) continue;
    if (f.sources && !f.sources.has(it.s)) continue;
    if (f.tab === 'brk' && !News.isBreaking(it)) continue;
    if ((f.tab === 'kr' || f.tab === 'us' || f.tab === 'coin') && !inTab(it, f.tab)) continue;
    if (f.tab === 'mine' && !U.isMine(it)) continue;
    if (f.cat && f.cat !== 'all' && !it._cats.includes(f.cat)) continue;
    if (f.term && !MB.matchTerm(it, f.term)) continue;
    if (f.coin && !it._assets.includes(f.coin)) continue; // 코인 기호 또는 주식 ID('s:AAPL')
    if (q && !((qCoin && it._coins.includes(qCoin)) || (qStock && it._stocks.includes(qStock)) || it.title.toLowerCase().includes(q) || (it.tk && it.tk.toLowerCase().includes(q))
      || (it.sum && it.sum.toLowerCase().includes(q)) || (it.sk && it.sk.toLowerCase().includes(q)))) continue;
    out.push(it);
  }
  if (f.sort === 'hot') out.sort((a, b) => (MB.clusterSize(b) - MB.clusterSize(a)) || (b.t - a.t));
  return out;
};
News.catCounts = function (items) { const c = {}; for (const it of items) for (const k of it._cats) c[k] = (c[k] || 0) + 1; return c; };
// ───────── 브라우저 번역 (크롬 데스크톱의 내장 번역기) ─────────
// 수집 단계 번역(tk)이 없는 영어 기사 제목을 이 브라우저 안에서 옮긴다. 기사 글자는 밖으로 나가지 않는다.
// 번역 모델을 처음 내려받을 때는 사용자가 단추를 누른 직후여야 해서, 한 번 켠 뒤부터 자동으로 돈다
const BTr = MB.BTr = { st: 'idle', tr: null, busy: false, cache: store.get('trCache', {}), err: '', sup: null }; // cache: { 기사 ID: [제목, 요약] } · sup: 이 브라우저에서 되는가 (null = 아직 모름)
for (const k in BTr.cache) if (!Array.isArray(BTr.cache[k])) delete BTr.cache[k];
BTr.can = () => 'Translator' in self;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('응답이 없어요')), ms))]);
// 이 브라우저에서 영어→한국어 번역이 되는지 미리 알아본다.
// 번역 기능 이름만 있고 엔진이 없는 브라우저(앱에 들어 있는 브라우저 등)는 물어도 답이 없다 — 그러면 못 쓰는 것으로 본다
BTr.probe = async function (ms) {
  if (!BTr.can()) BTr.sup = false;
  else {
    try { const av = await withTimeout(self.Translator.availability({ sourceLanguage: 'en', targetLanguage: 'ko' }), ms || 6000); BTr.av = av; BTr.sup = av !== 'unavailable'; }
    catch { BTr.sup = false; }
  }
  bus.emit('btr:probe');
  return BTr.sup;
};
BTr.ensure = async function (gesture) {
  if (BTr.tr) return BTr.tr;
  if (!BTr.can() || BTr.sup === false) throw new Error('이 브라우저에는 번역 기능이 없어요');
  const opt = { sourceLanguage: 'en', targetLanguage: 'ko' };
  if (!gesture) { // 단추를 누르지 않았으면 이미 준비돼 있을 때만 쓴다
    const av = await withTimeout(self.Translator.availability(opt), 5000);
    if (av !== 'available') throw new Error('번역 모델이 아직 준비되지 않았어요');
  }
  BTr.st = 'starting'; BTr.pct = 0;
  // 번역 모델을 내려받는 동안 얼마나 받았는지 알려 준다 (처음 한 번)
  const mon = { monitor(m) { try { m.addEventListener('downloadprogress', e => { BTr.pct = Math.round((e.loaded || 0) * 100); bus.emit('btr'); }); } catch {} } };
  try { BTr.tr = await withTimeout(self.Translator.create(Object.assign(mon, opt)), gesture ? 600000 : 30000); }
  catch (e) { BTr.st = 'fail'; BTr.err = String(e && e.message || e); throw e; }
  BTr.st = 'on';
  return BTr.tr;
};
const saveTrCache = debounce(() => { const o = {}; let n = 0; for (const it of News.list) { if (it.tkBy === 'b' && it.tk && n < 500) { o[it.id] = it.sk ? [it.tk, it.sk] : [it.tk]; n++; } } BTr.cache = o; store.set('trCache', o); }, 2000);
function trFlush() { News.hasTr = true; derive(); saveTrCache(); bus.emit('news', { tr: true }); }
// 아직 옮기지 않은 영어 기사 제목을 최신 것부터 옮긴다. 옮긴 건수를 돌려준다
BTr.run = async function (gesture) {
  if (BTr.busy) return 0;
  BTr.busy = true;
  let done = 0;
  try {
    const tr = await BTr.ensure(gesture);
    for (const it of News.list.filter(x => x.lang === 'en' && !x.tk).slice(0, 300)) {
      if (it.tk) continue;
      const ko = String(await tr.translate(it.title) || '').trim();
      if (!ko || ko === it.title) continue;
      it.tk = ko; it.tkBy = 'b'; tagItem(it); done++;
      if (done % 12 === 0) { trFlush(); await new Promise(r => setTimeout(r, 30)); }
    }
    if (done) trFlush();
    // 제목을 다 옮긴 뒤에 요약을 옮긴다 (목록에 먼저 우리말 제목이 보이게)
    let m = 0;
    for (const it of News.list.filter(x => x.tkBy === 'b' && x.sum && !x.sk).slice(0, 300)) {
      const ko = String(await tr.translate(it.sum) || '').trim();
      if (!ko) continue;
      it.sk = ko;
      if (++m % 16 === 0) { trFlush(); await new Promise(r => setTimeout(r, 30)); }
    }
    if (m) trFlush();
  } finally { BTr.busy = false; }
  return done;
};
// 기사 하나(제목과 요약). 기사 상세의 번역 단추가 쓴다
BTr.one = async function (it, gesture) {
  const tr = await BTr.ensure(gesture);
  if (!it.tk) { const ko = String(await tr.translate(it.title) || '').trim(); if (ko) { it.tk = ko; it.tkBy = 'b'; } }
  if (it.sum && !it.sk) { const ko = String(await tr.translate(it.sum) || '').trim(); if (ko) it.sk = ko; }
  if (it._assets) tagItem(it);
  if (News.items.has(it.id)) trFlush();
  return it;
};
// 켜 둔 사람은 새 영어 기사가 들어올 때마다 알아서 옮긴다
const trAuto = debounce(() => { if (MB.User.prefs.trBrowser && BTr.can() && !BTr.busy && BTr.st !== 'fail' && News.list.some(x => x.lang === 'en' && (!x.tk || (x.tkBy === 'b' && x.sum && !x.sk)))) BTr.run(false).catch(() => {}); }, 4000);
bus.on('news', d => { if (!(d && d.tr)) trAuto(); });
