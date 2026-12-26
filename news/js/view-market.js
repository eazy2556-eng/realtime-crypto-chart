// ───────── 시장 화면: 장 상태 · 지수 · 관심 종목 · [국내 증시 | 미국 증시 | 코인] 마켓맵 · 업종 · TOP 20 ─────────
'use strict';
const MV = { el: null, mk: ['kr', 'us', 'coin'].includes(User.prefs.mkt) ? User.prefs.mkt : 'kr', rank: 'vol', srank: 'cap', sec: 'all', idxG: 'all', mapBy: User.prefs.mapBy || 'cap', mapN: 60, tapeI: 0, tapeT: 0, deriv: null, derivAt: 0 };
const MK_TABS = [['kr', '국내 증시'], ['us', '미국 증시'], ['coin', '코인']];
const NOT_COIN = /USD|EUR|^(WBTC|WETH|STETH|WSTETH|WEETH|CBBTC|WBETH|LBTC|RETH|METH|EZETH|RSETH|BSC-USD|DAI|FRAX|PAXG|XAUT|TBTC|SOLVBTC|JITOSOL|MSOL|BNSOL|CLBTC|FBTC|OSETH|SWETH|BUIDL|USYC|USTB|GHO|U|OUSG|JTRSY|JAAA)$/;
const NOT_COIN_NAME = /tokenized|treasury|\bfund\b|heloc|staked|wrapped|bridged|restaked|\bbond|money market|institutional|liquidity|\bvault|yield|stable/i;
// 시가총액 목록에서 코인이 아닌 것(스테이블·토큰화 채권·랩핑)을 뺀다
const cgIsCoin = c => !NOT_COIN.test(c.sym) && !NOT_COIN_NAME.test(c.name || '') && c.cap > 0 && !(c.p > 0.97 && c.p < 1.03 && Math.abs(c.ch || 0) < 0.25) && !Mkt.isStable(c.sym);
// 7일 흐름: CoinGecko에 있으면 그것, 없으면 바이낸스 1시간봉 48개를 조금씩 받아 채운다
const SPK = new Map(), spkQ = [];
let spkBusy = 0;
MB.sparkOf = function (sym) {
  const c = Mkt.cg.by.get(sym);
  if (c && c.sp && c.sp.length > 5) return c.sp;
  if (SPK.has(sym)) return SPK.get(sym);
  SPK.set(sym, null); spkQ.push(sym); pumpSpk();
  return null;
};
function pumpSpk() {
  while (spkBusy < 3 && spkQ.length) {
    const sym = spkQ.shift(); spkBusy++;
    Mkt.klines(sym, '1h', 48).then(k => { SPK.set(sym, k.map(x => x.c)); for (const el of $$(`[data-spk="${CSS.escape(sym)}"]`)) el.innerHTML = spark(SPK.get(sym), +el.dataset.w || 72, +el.dataset.h || 28); }, () => {}).finally(() => { spkBusy--; pumpSpk(); });
  }
}
const spkCell = (sym, w, h) => `<span class="spk" data-spk="${esc(sym)}" data-w="${w || 72}" data-h="${h || 28}">${spark(MB.sparkOf(sym) || [], w || 72, h || 28)}</span>`;
// 주식의 작은 흐름 그림: 오늘 5분 단위, 전일 종가와 견줘 색을 정한다
const stkSpark = (sym, w, h) => { const q = Stk.get(sym); return `<span class="spk">${spark(q ? q.sp : [], w || 72, h || 28, q ? q.prev : undefined)}</span>`; };
UI.coinRow = function (sym, rank, extra) {
  const t = Mkt.get(sym) || {}, p = Mkt.pct(sym);
  return `<div class="row" role="button" tabindex="0" data-coin="${esc(sym)}"><span class="rk num">${rank || ''}</span>${UI.coinIcon(sym)}<span class="nm"><b>${esc(Mkt.koName(sym))}</b><small>${esc(sym)}${extra ? ' · ' + extra : ''}</small></span>${spkCell(sym)}`
    + `<span class="r num" data-f="px" data-pre="$" data-sym="${esc(sym)}">${isN(t.c) ? '$' + fmtPrice(t.c) : '—'}</span><span class="r num ${cls(p)}" data-f="pct" data-sym="${esc(sym)}">${fmtPct(p)}</span><span class="r vol num" data-f="vol" data-sym="${esc(sym)}">${fmtUsd(t.q)}</span>${UI.heart(sym)}</div>`;
};
UI.coinMini = function (sym) { // 오른쪽 패널용 작은 줄
  const t = Mkt.get(sym) || {}, p = Mkt.pct(sym);
  return `<div class="p-row card" role="button" tabindex="0" data-coin="${esc(sym)}">${spkCell(sym, 56, 26)}<span class="nm"><b>${esc(sym)}</b><small>${esc(Mkt.koName(sym))}</small></span><span class="v"><b class="num" data-f="px" data-pre="$" data-sym="${esc(sym)}">${isN(t.c) ? '$' + fmtPrice(t.c) : '—'}</b><small class="num ${cls(p)}" data-f="pct" data-sym="${esc(sym)}">${fmtPct(p)}</small></span></div>`;
};
// 주식 한 줄: 순위 · 그림 · 이름 · 오늘 흐름 · 가격 · 등락률 · 업종(지수는 묶음 이름) · 하트. 코인 줄과 칸 수가 같다
UI.stockRow = function (sym, rank, extra) {
  const id = 's:' + sym, q = Stk.get(sym), e = Stk.info(sym) || {};
  return `<div class="row" role="button" tabindex="0" data-coin="${esc(id)}"><span class="rk num">${rank || ''}</span>${UI.coinIcon(id)}<span class="nm"><b>${esc(Stk.name(sym))}</b><small>${esc(Stk.code(sym))}${extra ? ' · ' + extra : ''}</small></span>${stkSpark(sym)}`
    + `<span class="r num" data-f="px" data-sym="${esc(id)}">${q ? Stk.fmt(sym, q.p) : '—'}</span><span class="r num ${cls(q && q.ch)}" data-f="pct" data-sym="${esc(id)}">${q ? fmtPct(q.ch) : '—'}</span><span class="r vol">${esc((!e.idx && SECTORS[e.sec]) || Stk.exName(sym))}</span>${UI.heart(id)}</div>`;
};
UI.stockMini = function (sym) {
  const id = 's:' + sym, q = Stk.get(sym);
  return `<div class="p-row card" role="button" tabindex="0" data-coin="${esc(id)}">${stkSpark(sym, 56, 26)}<span class="nm"><b>${esc(Stk.name(sym))}</b><small>${esc(Stk.code(sym))}</small></span><span class="v"><b class="num" data-f="px" data-sym="${esc(id)}">${q ? Stk.fmt(sym, q.p) : '—'}</b><small class="num ${cls(q && q.ch)}" data-f="pct" data-sym="${esc(id)}">${q ? fmtPct(q.ch) : ''}</small></span></div>`;
};
UI.assetRow = (id, rank, extra) => A.isStock(id) ? UI.stockRow(id.slice(2), rank, extra) : UI.coinRow(id, rank, extra);
UI.assetMini = id => A.isStock(id) ? UI.stockMini(id.slice(2)) : UI.coinMini(id);
function fngColor(v) { return v < 25 ? '#e5484d' : v < 45 ? '#f08c3a' : v < 55 ? '#c2a633' : v < 75 ? '#5bb974' : '#12a594'; }
// 지수·환율 칸 하나 (누르면 그 지수의 상세 화면)
UI.idxCard = function (sym, name, mini) {
  const x = Mkt.idx[sym];
  // 큰 화면용 칸은 이름을 윗줄에 통으로 쓰고 값·등락률을 아랫줄에 둔다 (칸이 좁아도 이름이 잘리지 않게)
  return `<div role="button" tabindex="0" data-coin="s:${esc(sym)}" title="${esc(name)} 자세히 보기" class="${mini ? 'p-row' : 'idx-card ix'} card">${x ? spark(x.sp, mini ? 56 : 60, mini ? 26 : 30, x.prev) : spark([], mini ? 56 : 60, mini ? 26 : 30)}<span class="nm"><b>${esc(name)}</b>${mini ? `<small>${esc(Stk.code(sym))}</small>` : ''}</span><span class="v"><b class="num" data-f="px" data-sym="s:${esc(sym)}">${x ? Stk.fmt(sym, x.p) : '—'}</b><small class="num ${cls(x && x.ch)}" data-f="pct" data-sym="s:${esc(sym)}">${x ? fmtPct(x.ch) : ''}</small></span></div>`;
};
function macroCards() {
  const g = Mkt.global, f = Mkt.fng, k = Mkt.kimchi, d = MV.deriv, out = [];
  for (const sym of ['BTC', 'ETH']) { const t = Mkt.get(sym) || {}, p = Mkt.pct(sym); out.push(`<div class="idx-card card" role="button" tabindex="0" data-coin="${sym}">${spkCell(sym, 64, 26)}<span class="nm"><b>${esc(Mkt.koName(sym))}</b><small>${sym} · 바이낸스</small></span><span class="v"><b class="num" data-f="px" data-pre="$" data-sym="${sym}">${isN(t.c) ? '$' + fmtPrice(t.c) : '—'}</b><small class="num ${cls(p)}" data-f="pct" data-sym="${sym}">${fmtPct(p)}</small></span></div>`); }
  out.push(`<div class="idx-card card"><span class="nm"><b>코인 시가총액</b><small>전체 · CoinGecko</small></span><span class="v"><b class="num">${g ? fmtUsd(g.cap, 2) : '—'}</b><small class="num ${cls(g && g.capCh)}">${g ? fmtPct(g.capCh) : ''}</small></span></div>`);
  out.push(`<button type="button" class="idx-card card" data-chart="cap:dom:BTC.D" title="차트에서 비트코인 도미넌스 보기"><span class="nm"><b>BTC 도미넌스</b><small>ETH ${g && isN(g.ethD) ? g.ethD.toFixed(1) + '%' : '—'}</small></span><span class="v"><b class="num">${g && isN(g.btcD) ? g.btcD.toFixed(1) + '%' : '—'}</b><small class="muted">차트 보기</small></span></button>`);
  out.push(`<div class="idx-card card">${f ? `<span class="fng num" style="background:${fngColor(f.v)}">${f.v}</span>` : '<span class="fng" style="background:var(--raise-2)">—</span>'}<span class="nm"><b>공포·탐욕 지수</b><small>${f ? esc(Mkt.fngKo(f.label)) + (f.prev != null ? ' · 어제 ' + f.prev : '') : '—'}</small></span>${f ? spark(f.hist, 56, 26) : ''}</div>`);
  out.push(`<div class="idx-card card"><span class="nm"><b>김치 프리미엄</b><small>${k ? '업비트 BTC ' + fmtKrw(k.krw) + '원' : 'BTC · 업비트'}</small></span><span class="v"><b class="num ${cls(k && k.prem)}">${k ? fmtPct(k.prem) : '—'}</b><small class="muted">${k ? (k.fx ? '환율 ' + fmtNum(k.fx, 1) : '테더 가격 기준') : ''}</small></span></div>`);
  out.push(`<div class="idx-card card"><span class="nm"><b>테더(USDT) 원화 가격</b><small>업비트</small></span><span class="v"><b class="num">${k && k.usdt ? fmtNum(k.usdt, 1) + '원' : '—'}</b><small class="num ${cls(k && k.usdtPrem)}">${k && k.usdtPrem != null ? '환율 대비 ' + fmtPct(k.usdtPrem) : ''}</small></span></div>`);
  out.push(`<div class="idx-card card"><span class="nm"><b>BTC 펀딩비</b><small>바이낸스 선물 · 8시간</small></span><span class="v"><b class="num ${cls(d && d.funding)}">${d && isN(d.funding) ? fmtPct(d.funding, 4) : '—'}</b><small class="muted">${d && isN(d.long) ? '롱 ' + d.long.toFixed(0) + ' : 숏 ' + d.short.toFixed(0) : ''}</small></span></div>`);
  return out.join('');
}
// 관심 종목: 코인과 주식을 같은 그룹에 담는다
function watchHtml(mini) {
  const W = User.watch, g = User.group(), syms = g.syms.filter(A.known);
  let h = `<div class="chips" style="margin-bottom:10px">${W.groups.map(x => `<button type="button" class="chip" data-act="grp" data-v="${x.id}" aria-pressed="${x.id === g.id}">${esc(x.name)}<small>${x.syms.length}</small></button>`).join('')}<button type="button" class="chip dash" data-act="grpAdd">${icon('plus', 14)}그룹 추가</button><button type="button" class="chip dash" data-act="grpEdit">그룹 편집</button></div>`;
  if (!syms.length) return h + `<div class="card empty"><b>아직 관심 종목이 없어요</b>주식·코인 어디서든 하트를 누르면 여기에 담기고, 관련 뉴스는 「관심 뉴스」에 모여요<div style="margin-top:14px"><button type="button" class="btn primary" data-act="addWatch">${icon('heart', 15)}관심 종목 추가하기</button></div></div>`;
  if (mini) return h + syms.map(UI.assetMini).join('');
  if (User.prefs.mktView === 'grid') return h + `<div class="wgrid">${syms.map(id => { const p = A.pct(id), stk = A.isStock(id); return `<div class="wcard card" role="button" tabindex="0" data-coin="${esc(id)}"><b>${esc(A.name(id))}</b><small>${esc(A.code(id))}</small>${UI.heart(id)}<div class="p num" data-f="px" ${stk ? '' : 'data-pre="$"'} data-sym="${esc(id)}">${A.price(id) || '—'}</div><div style="display:flex;align-items:center;justify-content:space-between"><span class="num ${cls(p)}" data-f="pct" data-sym="${esc(id)}">${fmtPct(p)}</span>${stk ? stkSpark(id.slice(2), 64, 24) : spkCell(id, 64, 24)}</div></div>`; }).join('')}</div>`;
  return h + `<div class="rows card">${syms.map((s, i) => UI.assetRow(s, i + 1)).join('')}</div>`;
}
MB.watchHtml = watchHtml;
function rankList(kind) {
  if (kind === 'trend') return Mkt.trending.filter(x => Mkt.syms.has(x.sym)).slice(0, 20).map(x => x.sym);
  const arr = [...Mkt.tick.entries()].filter(([s, t]) => t.q > (kind === 'vol' ? 0 : 3e6) && !Mkt.isStable(s));
  if (kind === 'vol') arr.sort((a, b) => b[1].q - a[1].q); else arr.sort((a, b) => (b[1].c / b[1].o - a[1].c / a[1].o) * (kind === 'up' ? 1 : -1));
  return arr.slice(0, 20).map(x => x[0]);
}
MB.rankList = rankList;
// 주식 줄 세우기: 큰 종목순(어림 시가총액) · 상승 · 하락 · ETF. 업종을 고르면 그 업종만
function stockRank(mk, kind, sec, max) {
  const arr = Stk.list.filter(e => e.mk === mk && Stk.get(e.sym) && (kind === 'etf' ? e.etf : !e.etf) && (!sec || sec === 'all' || kind === 'etf' || e.sec === sec));
  if (kind === 'up' || kind === 'down') arr.sort((a, b) => ((Stk.pct(b.sym) || 0) - (Stk.pct(a.sym) || 0)) * (kind === 'up' ? 1 : -1));
  else if (kind === 'cap') arr.sort((a, b) => Stk.weight(b.sym) - Stk.weight(a.sym));
  return arr.slice(0, max || 20).map(e => e.sym);
}
MB.stockRank = stockRank;
// 업종별 흐름: 종목 크기(어림 시가총액)를 반영한 평균 등락률
function sectorStats(mk) {
  const m = new Map();
  for (const e of Stk.list) {
    if (e.mk !== mk || e.etf) continue;
    const q = Stk.get(e.sym);
    if (!q || !isN(q.ch)) continue;
    const s = m.get(e.sec) || m.set(e.sec, { sec: e.sec, n: 0, up: 0, dn: 0, w: 0, wp: 0, sum: 0, best: null }).get(e.sec), w = e.sh * q.p;
    s.n++; s.sum += q.ch;
    if (q.ch > 0.05) s.up++; else if (q.ch < -0.05) s.dn++;
    if (w > 0) { s.w += w; s.wp += w * q.ch; }
    if (!s.best || Math.abs(q.ch) > Math.abs(s.best.ch)) s.best = { sym: e.sym, ch: q.ch };
  }
  return [...m.values()].map(s => Object.assign(s, { ch: s.w > 0 ? s.wp / s.w : s.sum / s.n })).sort((a, b) => b.ch - a.ch);
}
MB.sectorStats = sectorStats;
function heatItems() {
  const out = [];
  if (MV.mapBy === 'cap') { for (const c of Mkt.cg.list) { if (!cgIsCoin(c)) continue; const live = Mkt.get(c.sym); out.push({ sym: c.sym, v: c.cap, p: live ? Mkt.pct(c.sym) : c.ch, ok: !!live }); if (out.length >= MV.mapN) break; } }
  else for (const [sym, t] of [...Mkt.tick.entries()].filter(x => !Mkt.isStable(x[0])).sort((a, b) => b[1].q - a[1].q).slice(0, MV.mapN)) out.push({ sym, v: t.q, p: Mkt.pct(sym), ok: true });
  return out;
}
function heatLegend(vals, max) {
  const lg = $('#mvLegend', MV.el);
  if (!lg) return;
  const n = vals.length || 1, up = vals.filter(p => p > 0.1).length, dn = vals.filter(p => p < -0.1).length, steps = max === 3 ? [-3, -1.5, -0.5, 0, 0.5, 1.5, 3] : [-6, -3, -1, 0, 1, 3, 6];
  lg.innerHTML = `<span>하락</span><span class="bar">${steps.map(v => `<i style="background:${UI.heatColor(v, max)}" title="${v > 0 ? '+' : ''}${v}%"></i>`).join('')}</span><span>상승</span><span class="sp"></span><span><i class="dot" style="background:var(--up)"></i>상승 <b class="num">${Math.round(up / n * 100)}%</b></span><span><i class="dot" style="background:var(--faint)"></i>보합 <b class="num">${Math.round((n - up - dn) / n * 100)}%</b></span><span><i class="dot" style="background:var(--down)"></i>하락 <b class="num">${Math.round(dn / n * 100)}%</b></span>`;
}
function drawHeat(box) {
  if (!box) return;
  const items = heatItems(), W = box.clientWidth, H = box.clientHeight;
  if (!items.length) { box.innerHTML = '<div class="spin"></div>'; return; }
  // 가장 큰 것이 화면을 다 차지하지 않게 값의 0.62제곱으로 넓이를 정한다
  const tiles = UI.treemap(items.map(x => Object.assign({}, x, { v: Math.pow(x.v, 0.62) })), W, H);
  box.innerHTML = tiles.map(t => {
    const fs = clamp(Math.min(t.w / 4.4, t.h / 2.7), 0, 30), x = t.it;
    return `<div class="tile" ${x.ok ? `role="button" tabindex="0" data-coin="${esc(x.sym)}"` : ''} title="${esc(Mkt.koName(x.sym))} ${fmtPct(x.p)}" style="left:${t.x.toFixed(1)}px;top:${t.y.toFixed(1)}px;width:${t.w.toFixed(1)}px;height:${t.h.toFixed(1)}px;background:${UI.heatColor(x.p)};font-size:${fs.toFixed(1)}px">${fs >= 8.5 ? `<b>${esc(x.sym)}</b>${fs >= 10 && t.h > fs * 2.6 ? `<small class="num" style="font-size:${Math.max(9, fs * 0.62).toFixed(1)}px">${fmtPct(x.p)}</small>` : ''}` : ''}</div>`;
  }).join('');
  heatLegend(items.map(x => x.p), 6);
}
// 주식 마켓맵: 업종끼리 묶고, 그 안에서 종목을 어림 시가총액 크기로 나눈다
function drawStockHeat(box, mk) {
  if (!box) return;
  const W = box.clientWidth, H = box.clientHeight, groups = new Map();
  for (const e of Stk.list) {
    if (e.mk !== mk || e.etf || !(e.sh > 0)) continue;
    const q = Stk.get(e.sym);
    if (!q || !isN(q.ch)) continue;
    (groups.get(e.sec) || groups.set(e.sec, []).get(e.sec)).push({ e, p: q.ch, v: Math.pow(e.sh * q.p, 0.62) });
  }
  if (!groups.size) {
    box.innerHTML = Stk.err ? `<div class="empty"><b>주식 시세를 받지 못했어요</b>시세 중계 서버에 연결하지 못했어요<div style="margin-top:12px"><button type="button" class="btn" data-act="stkRetry">${icon('refresh', 15)}다시 받기</button></div></div>` : '<div class="spin"></div>';
    heatLegend([], 3);
    return;
  }
  const secs = [...groups.entries()].map(([sec, arr]) => ({ sec, arr, v: arr.reduce((s, x) => s + x.v, 0) })), vals = [];
  let h = '';
  for (const o of UI.treemap(secs, W, H)) {
    const lab = o.h > 44 && o.w > 54 ? 15 : 0;
    if (lab) h += `<div class="heat-lab" style="left:${(o.x + 4).toFixed(1)}px;top:${o.y.toFixed(1)}px;width:${Math.max(0, o.w - 8).toFixed(1)}px">${esc(SECTORS[o.it.sec] || '')}</div>`;
    for (const t of UI.treemap(o.it.arr, o.w - 2, o.h - lab - 2)) {
      const x = t.it, label = mk === 'kr' ? x.e.ko : x.e.sym, fs = UI.fitFont(label, t.w, t.h, 26);
      vals.push(x.p);
      h += `<div class="tile" role="button" tabindex="0" data-coin="s:${esc(x.e.sym)}" title="${esc(x.e.ko)} ${fmtPct(x.p)} · ${esc(SECTORS[x.e.sec] || '')}" style="left:${(o.x + 1 + t.x).toFixed(1)}px;top:${(o.y + lab + 1 + t.y).toFixed(1)}px;width:${t.w.toFixed(1)}px;height:${t.h.toFixed(1)}px;background:${UI.heatColor(x.p, 3)};font-size:${fs.toFixed(1)}px">`
        + (fs >= 8.5 ? `<b>${esc(label)}</b>${fs >= 9.5 && t.h > fs * 2.6 ? `<small class="num" style="font-size:${Math.max(9, fs * 0.62).toFixed(1)}px">${fmtPct(x.p)}</small>` : ''}` : '') + '</div>';
    }
  }
  box.innerHTML = h;
  heatLegend(vals, 3);
}
UI.tape = function () { // 주요뉴스 한 줄 (뉴스 밖 화면 맨 위)
  const top = News.top;
  if (!top.length) return '';
  const i = MV.tapeI % top.length, it = top[i];
  return `<div class="tape card"><span class="lab">${icon('fire', 16)}주요뉴스</span><button type="button" class="t" data-news="${esc(it.id)}" data-ctx="top">${UI.src(it)}<b>${esc(MB.titleOf(it))}</b></button><span class="idx num">${ago(it.t)} · ${i + 1} / ${top.length}</span><button type="button" class="icon-btn" data-tape="-1" aria-label="이전 주요뉴스">${icon('chevL', 16)}</button><button type="button" class="icon-btn" data-tape="1" aria-label="다음 주요뉴스">${icon('chevR', 16)}</button></div>`;
};
UI.sessions = function () {
  const s = Mkt.sessions(), one = (n, x) => `<span data-st="${x.st}"><i></i><b>${n} ${x.label}</b>${x.range ? `<span class="num">${x.range}</span>` : ''}</span>`;
  return `<div class="sessions card">${one('한국', s.kr)}${one('미국', s.us)}<span data-st="open"><i></i><b>코인</b>24시간</span></div>`;
};
const stkNote = mk => Stk.at[mk] ? (mk === 'kr' ? (Stk.krLive() ? '네이버 금융 실시간 시세 (5초마다)' : '장중에는 네이버 금융 실시간 시세 · 지금은 Yahoo 값') : `Yahoo 시세 · ${Stk.live.ok ? '실시간 (2~3초 늦음)' : hhmm(Stk.at[mk]) + ' 기준'}`) : Stk.err ? '주식 시세 서버에 연결하지 못했어요' : '불러오는 중…';
const MarketView = {
  name: 'market',
  mount(el) {
    MV.el = el; el.className = 'view wide';
    if (!MB.CONFIG.relay) MV.mk = 'coin';
    el.innerHTML = `<div id="mvTape"></div><div id="mvSess"></div>`
      + `<section class="sec" id="mvIdxSec"><div class="sec-head"><h2>지수·환율·원자재</h2><span class="sub" id="mvIdxNote"></span></div><div class="chips" id="mvIdxTabs" style="margin-bottom:10px"></div><div class="idx-grid" id="mvIdx"></div></section>`
      + `<section class="sec"><div class="sec-head"><h2>관심 종목</h2><span class="sub">주식·코인을 함께 담아요</span><span class="sp"></span><span class="seg" role="group" aria-label="보기 방식"><button type="button" data-act="wview" data-v="grid" aria-label="카드로 보기">${icon('grid', 15)}</button><button type="button" data-act="wview" data-v="list" aria-label="리스트로 보기">${icon('list', 15)}</button></span></div><div id="mvWatch"></div></section>`
      + `<div class="tabs mk-tabs" id="mvMk" role="tablist" aria-label="시장 고르기"></div><div id="mvBody"></div>`;
    this.offs = [bus.on('mkt:macro', () => this.macro()), bus.on('mkt:idx', () => { this.idx(); this.sess(); }), bus.on('mkt:cg', () => { if (MV.mk === 'coin') { this.heat(); this.rank(); } }), bus.on('watch', () => this.watch()),
      bus.on('mkt:syms', () => { this.watch(); if (MV.mk === 'coin') { this.rank(); this.heat(); } }), bus.on('stk', () => { this.watch(); if (MV.mk !== 'coin') { this.heat(); this.sectors(); this.rank(); } }),
      bus.on('news:derived', () => this.tape()), bus.on('cal', () => this.sess()),
      bus.on('stk:conn', () => { if (MV.mk !== 'coin') { this.heat(); this.rank(); } })]; // 실시간 연결이 바뀌면 시세 안내 문구도 고친다
    el.addEventListener('click', this.click = e => this.onClick(e));
    this.ro = new ResizeObserver(debounce(() => this.heat(), 150));
    this.timers = [setInterval(() => { if (!document.hidden && MV.mk === 'coin') { this.rank(); this.heat(); } }, 15000),
      setInterval(() => { if (document.hidden || !Stk.live.dirty) return; Stk.live.dirty = false; this.watch(); if (MV.mk !== 'coin') { this.heat(); this.sectors(); this.rank(); } }, 15000), // 스트림으로 가격이 바뀌었으면 색·순위도 따라가게
      setInterval(() => { MV.tapeI++; this.tape(); }, 6000), setInterval(() => this.sess(), 60000)];
    this.tape(); this.sess(); this.idx(); this.watch(); this.body(); this.loadDeriv();
  },
  unmount() { for (const f of this.offs || []) f(); for (const t of this.timers || []) clearInterval(t); this.ro && this.ro.disconnect(); MV.el && MV.el.removeEventListener('click', this.click); MV.el = null; UI.closePop(); },
  tape() { const b = $('#mvTape', MV.el); if (b) b.innerHTML = UI.tape(); },
  sess() { const b = $('#mvSess', MV.el); if (b) b.innerHTML = UI.sessions(); },
  macro() { const b = $('#mvMacro', MV.el); if (b) { b.innerHTML = macroCards(); } },
  async loadDeriv() { if (Date.now() - MV.derivAt < 5 * MIN) return; MV.derivAt = Date.now(); try { MV.deriv = await Mkt.deriv('BTC'); this.macro(); } catch {} },
  idx() {
    const b = $('#mvIdx', MV.el);
    if (!b) return;
    const has = Object.keys(Mkt.idx).length > 0;
    $('#mvIdxSec', MV.el).hidden = !MB.CONFIG.relay;
    $('#mvIdxNote', MV.el).textContent = has ? `한국 지수는 장중 실시간(네이버 금융) · 금·유가는 30분쯤 늦어요 · 누르면 자세히 보여요` : Mkt.idxErr ? '지수 시세 서버에 연결하지 못했어요' : '불러오는 중…';
    $('#mvIdxTabs', MV.el).innerHTML = Mkt.IDX_GROUPS.map(([k, l]) => `<button type="button" class="chip" data-act="idxG" data-v="${k}" aria-pressed="${MV.idxG === k}">${l}</button>`).join('');
    b.innerHTML = Mkt.IDX.filter(x => MV.idxG === 'all' || x[2] === MV.idxG).map(([sym, name]) => UI.idxCard(sym, name)).join('');
  },
  watch() {
    const b = $('#mvWatch', MV.el);
    if (!b) return;
    b.innerHTML = watchHtml();
    for (const x of $$('[data-act="wview"]', MV.el)) x.setAttribute('aria-pressed', (User.prefs.mktView || 'list') === x.dataset.v);
  },
  // 고른 시장(국내 증시·미국 증시·코인)에 맞는 아래쪽을 새로 짠다
  body() {
    const b = $('#mvBody', MV.el), mk = MV.mk;
    if (!b) return;
    $('#mvMk', MV.el).innerHTML = MK_TABS.filter(([k]) => k === 'coin' || MB.CONFIG.relay).map(([k, l]) => `<button type="button" role="tab" data-act="mk" data-v="${k}" aria-selected="${mk === k}">${l}</button>`).join('');
    this.ro.disconnect();
    if (mk === 'coin') b.innerHTML = `<section class="sec"><div class="sec-head"><h2>주요 지표</h2><span class="sub">코인 시장</span></div><div class="idx-grid" id="mvMacro"></div></section>`
      + `<section class="sec"><div class="sec-head"><h2>마켓맵</h2><span class="sub" id="mvMapNote"></span><span class="sp"></span><span class="seg" role="group" aria-label="크기 기준"><button type="button" data-act="mapBy" data-v="cap">시가총액</button><button type="button" data-act="mapBy" data-v="vol">거래대금</button></span><span class="seg" role="group" aria-label="종목 수"><button type="button" data-act="mapN" data-v="30">30</button><button type="button" data-act="mapN" data-v="60">60</button><button type="button" data-act="mapN" data-v="100">100</button></span></div><div class="card" style="padding:12px"><div class="heat" id="mvHeat"></div><div class="legend" id="mvLegend"></div></div></section>`
      + `<section class="sec"><div class="sec-head"><h2>인기 TOP 20</h2><span class="sub">바이낸스 현물 · 24시간</span></div><div class="chips" id="mvRankTabs" style="margin-bottom:10px"></div><div class="rows card" id="mvRank"></div></section>`;
    else b.innerHTML = `<section class="sec"><div class="sec-head"><h2>마켓맵</h2><span class="sub" id="mvMapNote"></span></div><div class="card" style="padding:12px"><div class="heat tall" id="mvHeat"></div><div class="legend" id="mvLegend"></div></div></section>`
      + `<section class="sec"><div class="sec-head"><h2>업종별 흐름</h2><span class="sub">종목 크기를 반영한 평균 등락률 · 누르면 그 업종 종목만 보여요</span></div><div class="idx-grid" id="mvSecs"></div></section>`
      + `<section class="sec" id="mvRankSec"><div class="sec-head"><h2>종목 TOP 20</h2><span class="sub" id="mvRankNote"></span></div><div class="chips" id="mvRankTabs" style="margin-bottom:10px"></div><div class="rows card" id="mvRank"></div></section>`;
    this.ro.observe($('#mvHeat', b));
    if (mk === 'coin') this.macro(); else this.sectors();
    this.heat(); this.rank();
  },
  heat() {
    if (!MV.el) return;
    const box = $('#mvHeat', MV.el), note = $('#mvMapNote', MV.el);
    if (!box) return;
    if (MV.mk !== 'coin') { note.textContent = `업종별로 묶었어요 · 칸 크기는 어림 시가총액 · 색은 오늘 등락률 · ${stkNote(MV.mk)}`; return drawStockHeat(box, MV.mk); }
    for (const x of $$('[data-act="mapBy"]', MV.el)) x.setAttribute('aria-pressed', MV.mapBy === x.dataset.v);
    for (const x of $$('[data-act="mapN"]', MV.el)) x.setAttribute('aria-pressed', String(MV.mapN) === x.dataset.v);
    note.textContent = MV.mapBy === 'cap' ? `시가총액 상위 ${MV.mapN}개 · 색은 24시간 등락률` : `바이낸스 거래대금 상위 ${MV.mapN}개 · 색은 24시간 등락률`;
    drawHeat(box);
  },
  sectors() {
    const b = $('#mvSecs', MV.el);
    if (!b) return;
    const st = sectorStats(MV.mk);
    b.innerHTML = st.length ? st.map(s => `<div class="idx-card card sec-card" role="button" tabindex="0" data-act="sec" data-v="${s.sec}" aria-pressed="${MV.sec === s.sec}"><i class="bar" style="background:${SECTOR_COLOR[s.sec] || '#787b86'}"></i><span class="nm"><b>${esc(SECTORS[s.sec] || s.sec)}</b><small><span class="up">↑${s.up}</span> <span class="down">↓${s.dn}</span> · ${esc(Stk.name(s.best.sym))} <span class="num ${cls(s.best.ch)}">${fmtPct(s.best.ch, 1)}</span></small></span><span class="v"><b class="num ${cls(s.ch)}">${fmtPct(s.ch)}</b></span></div>`).join('')
      : `<div class="empty" style="grid-column:1/-1;padding:20px">${Stk.err ? '주식 시세를 받지 못했어요' : '<div class="spin" style="margin:10px auto"></div>'}</div>`;
  },
  rank() {
    if (!MV.el || !$('#mvRank', MV.el)) return;
    if (MV.mk === 'coin') {
      $('#mvRankTabs', MV.el).innerHTML = [['vol', '거래대금'], ['up', '상승'], ['down', '하락'], ['trend', '검색 인기']].map(([k, l]) => `<button type="button" class="chip" data-act="rank" data-v="${k}" aria-pressed="${MV.rank === k}">${l}</button>`).join('');
      const syms = rankList(MV.rank);
      $('#mvRank', MV.el).innerHTML = syms.length ? syms.map((s, i) => UI.coinRow(s, i + 1)).join('') : `<div class="empty">${Mkt.tick.size ? '표시할 종목이 없어요' : '<div class="spin"></div>'}</div>`;
      return;
    }
    const mk = MV.mk, sec = MV.sec, total = Stk.list.filter(e => e.mk === mk && !e.etf).length;
    $('#mvRankTabs', MV.el).innerHTML = [['cap', '큰 종목순'], ['up', '상승'], ['down', '하락'], ['etf', 'ETF']].map(([k, l]) => `<button type="button" class="chip" data-act="srank" data-v="${k}" aria-pressed="${MV.srank === k}">${l}</button>`).join('')
      + (sec !== 'all' && MV.srank !== 'etf' ? `<button type="button" class="chip" data-act="sec" data-v="${sec}" aria-pressed="true" aria-label="${esc(SECTORS[sec])} 업종 고르기 풀기">${esc(SECTORS[sec])} ${icon('x', 13)}</button>` : '');
    $('#mvRankNote', MV.el).textContent = `${mk === 'kr' ? '코스피·코스닥' : '미국'} 주요 종목 ${total}개 가운데 · ${stkNote(mk)}`;
    const syms = stockRank(mk, MV.srank, sec, sec === 'all' ? 20 : 40);
    $('#mvRank', MV.el).innerHTML = syms.length ? syms.map((s, i) => UI.stockRow(s, i + 1)).join('') : `<div class="empty">${Stk.at[mk] ? '표시할 종목이 없어요' : Stk.err ? '주식 시세를 받지 못했어요' : '<div class="spin"></div>'}</div>`;
  },
  onClick(e) {
    const tp = e.target.closest('[data-tape]');
    if (tp) { const n = News.top.length || 1; MV.tapeI = (MV.tapeI + +tp.dataset.tape + n) % n; this.tape(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    if (a === 'rank') { MV.rank = v; this.rank(); }
    else if (a === 'srank') { MV.srank = v; this.rank(); }
    else if (a === 'mk') { MV.mk = v; MV.sec = 'all'; User.setPref('mkt', v); this.body(); }
    else if (a === 'sec') { MV.sec = MV.sec === v ? 'all' : v; if (MV.srank === 'etf') MV.srank = 'cap'; this.sectors(); this.rank(); if (MV.sec !== 'all') $('#mvRankSec', MV.el).scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else if (a === 'idxG') { MV.idxG = v; this.idx(); }
    else if (a === 'stkRetry') { b.disabled = true; Stk.reload(); }
    else if (a === 'mapBy') { MV.mapBy = v; User.setPref('mapBy', v); this.heat(); }
    else if (a === 'mapN') { MV.mapN = +v; this.heat(); }
    else if (a === 'wview') { User.setPref('mktView', v); this.watch(); }
    else MB.watchAct(a, v, b);
  },
};
// 관심 종목 그룹 다루기 (시장 화면과 오른쪽 패널이 같이 쓴다)
MB.watchAct = function (a, v, b) {
  if (a === 'grp') User.setGroup(v);
  else if (a === 'addWatch') { $('#q').focus(); toast('검색에서 종목을 찾아 하트를 눌러 주세요'); }
  else if (a === 'grpAdd') {
    const p = UI.pop(b, `<h4>새 그룹</h4><form class="kw-form" style="margin:4px"><input id="grpName" maxlength="16" placeholder="그룹 이름" aria-label="새 그룹 이름"><button class="btn primary" type="submit">추가</button></form>`, null, { left: true });
    if (p) { const inp = $('#grpName', p.el); inp.focus(); p.el.querySelector('form').addEventListener('submit', e => { e.preventDefault(); if (inp.value.trim()) { User.addGroup(inp.value); UI.closePop(); } }); }
  } else if (a === 'grpEdit') {
    const g = User.group();
    const p = UI.pop(b, `<h4>‘${esc(g.name)}’ 그룹</h4><form class="kw-form" style="margin:4px"><input id="grpName" maxlength="16" value="${esc(g.name)}" aria-label="그룹 이름"><button class="btn" type="submit">이름 변경</button></form><hr><button type="button" class="opt down" data-v="del">${icon('trash', 15)}이 그룹 삭제 (이 그룹에만 있던 종목은 관심 종목에서 빠져요)</button>`, x => { if (x === 'del') { User.delGroup(g.id); UI.closePop(); } }, { left: true });
    if (p) p.el.querySelector('form').addEventListener('submit', e => { e.preventDefault(); User.renameGroup(g.id, $('#grpName', p.el).value); UI.closePop(); });
  }
};
MB.MarketView = MarketView;
