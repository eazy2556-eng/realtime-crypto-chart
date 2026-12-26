// ───────── 화면 공용 조각: 출처 표시 · 종목 꼬리표 · 기사 줄 · 떠 있는 메뉴 · 실시간 가격 갱신 ─────────
// 종목은 자산 ID로 다룬다: 코인은 기호('BTC'), 주식·지수는 's:' + Yahoo 기호 (data-stock.js의 MB.A)
'use strict';
const CAT_LABEL = Object.fromEntries(NEWS_CATS);
const MK_LABEL = { kr: '국내', us: '해외', coin: '코인' };
const UI = MB.UI = {};
UI.src = it => { const s = News.srcOf(it); return `<span class="src" style="--c:${esc(s.color || '#787b86')}">${esc(s.name)}</span>`; };
// 종목 그림: 코인은 로고(없으면 기호 두 글자), 주식은 기호나 이름 앞 글자를 업종 색으로
UI.coinIcon = function (id, size) {
  if (A.isStock(id)) {
    const sym = id.slice(2), e = Stk.info(sym) || {}, latin = /^[A-Z]/.test(sym) && !e.idx;
    const txt = latin ? sym.replace(/-.*$/, '').slice(0, 4) : (e.ko || sym).replace(/^(KODEX|TIGER) ?/, '').slice(0, 2);
    return `<span class="coin-ic stk ${size || ''}${txt.length > 3 ? ' n4' : txt.length > 2 ? ' n3' : ''}" style="--c:${SECTOR_COLOR[e.sec] || '#787b86'}">${esc(txt)}</span>`;
  }
  const c = Mkt.cg.by.get(id), t = Mkt.trending.find(x => x.sym === id), img = (c && c.img) || (t && t.img);
  return `<span class="coin-ic ${size || ''}">${esc(id.slice(0, 2))}${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
};
// 기사에 붙는 종목 꼬리표: 이름 + 등락률 (코인·주식 모두 실시간으로 고친다)
UI.coinTag = id => `<span class="tag" role="link" tabindex="0" data-coin="${esc(id)}"><b>${esc(MB.aName(id))}</b><span class="num ${cls(A.pct(id))}" data-f="pct" data-sym="${esc(id)}">${A.has(id) ? fmtPct(A.pct(id)) : ''}</span></span>`;
UI.heart = id => `<span class="heart" role="button" tabindex="0" data-heart="${esc(id)}" aria-pressed="${User.isWatched(id)}" aria-label="${esc(MB.aName(id))} 관심 종목">${icon('heart', 17)}</span>`;
UI.stars = imp => imp > 0 ? `<span class="stars" aria-label="중요도 ${imp}점">${'★'.repeat(imp)}<i>${'★'.repeat(3 - imp)}</i></span>` : '';
// 기사 분류 표시: 증시 기사는 "국내 · 반도체"처럼 어느 시장인지 앞에 붙인다
UI.catOf = function (it) {
  if (News.isBreaking(it)) return '속보';
  const c = it._cats.length ? CAT_LABEL[it._cats[0]] : '';
  if (it._mk === 'coin' || !it._mk) return c || '코인';
  return MK_LABEL[it._mk] + ' · ' + (c || '경제');
};
// 영어 기사 표시: 번역한 제목을 보여 줄 때는 '번역', 원문 그대로면 'EN'
UI.langBadge = it => it.lang !== 'en' ? '' : it.tk && !User.prefs.trOff ? `<span class="lang-en tr" title="영어 기사를 ${it.tkBy === 'b' ? '이 브라우저가' : 'Claude가'} 우리말로 옮긴 제목이에요. 기사를 열면 원문도 볼 수 있어요">번역</span>` : '<span class="lang-en">EN</span>';
UI.newsRow = function (it, o) {
  o = o || {};
  const n = MB.clusterSize(it), as = it._assets || it._coins, title = MB.titleOf(it), sum = MB.sumOf(it);
  return `<div class="news-item${User.read.has(it.id) ? ' read' : ''}${o.fresh ? ' fresh' : ''}" role="button" tabindex="0" data-news="${esc(it.id)}">`
    + `<div class="meta">${UI.src(it)}<span class="${News.isBreaking(it) ? 'brk' : 'cat'}">· ${esc(UI.catOf(it))}</span>${UI.langBadge(it)}<span class="sp"></span><time data-t="${it.t}">${ago(it.t)}</time></div>`
    + `<h3>${o.q ? mark(title, o.q) : esc(title)}</h3>${sum && !o.compact ? `<p>${esc(sum)}</p>` : ''}`
    + (as.length || n > 1 ? `<div class="foot"><div class="tags">${as.slice(0, 3).map(UI.coinTag).join('')}${as.length > 3 ? `<span class="tag">+${as.length - 3}</span>` : ''}</div>${n > 1 ? `<span class="meta rel" title="같은 일을 다룬 기사 수">${icon('news', 14)}관련 ${n}건</span>` : ''}</div>` : '')
    + '</div>';
};
UI.newsCompact = it => `<div class="p-item${User.read.has(it.id) ? ' read' : ''}" role="button" tabindex="0" data-news="${esc(it.id)}"><div class="meta">${UI.src(it)}<span class="${News.isBreaking(it) ? 'brk' : 'cat'}">· ${esc(UI.catOf(it))}</span>${UI.langBadge(it)}<span class="sp"></span><time data-t="${it.t}">${ago(it.t)}</time></div><h3>${esc(MB.titleOf(it))}</h3></div>`;

// 떠 있는 메뉴: anchor 아래에 띄우고, 밖을 누르거나 Esc를 누르면 닫는다
let popCur = null;
UI.closePop = function () { if (popCur) { popCur.el.remove(); document.removeEventListener('pointerdown', popCur.out, true); document.removeEventListener('keydown', popCur.key, true); if (popCur.anchor) popCur.anchor.setAttribute('aria-expanded', 'false'); popCur = null; } };
UI.pop = function (anchor, html, onClick, opts) {
  const same = popCur && popCur.anchor === anchor;
  UI.closePop();
  if (same) return null;
  const el = document.createElement('div');
  el.className = 'pop'; el.innerHTML = html; el.style.position = 'fixed';
  document.body.append(el);
  const r = anchor.getBoundingClientRect(), w = el.offsetWidth, hgt = el.offsetHeight;
  let left = (opts && opts.left) ? r.left : r.right - w;
  left = clamp(left, 8, innerWidth - w - 8);
  let top = r.bottom + 6;
  if (top + hgt > innerHeight - 8) top = Math.max(8, r.top - hgt - 6);
  el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.maxHeight = (innerHeight - 16) + 'px'; el.style.overflowY = 'auto';
  const st = { el, anchor, out: e => { if (!el.contains(e.target) && !anchor.contains(e.target)) UI.closePop(); }, key: e => { if (e.key === 'Escape') { e.stopPropagation(); UI.closePop(); anchor.focus(); } } };
  document.addEventListener('pointerdown', st.out, true); document.addEventListener('keydown', st.key, true);
  el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && onClick) onClick(b.dataset.v, b, el, e); });
  anchor.setAttribute('aria-expanded', 'true');
  popCur = st;
  return st;
};

// 화면에 있는 [data-f] 칸의 가격·등락률을 고친다: 코인은 0.7초에 한 번, 주식·지수는 스트림 값이 왔을 때 0.5초에 한 번과 새 시세를 받았을 때
function paintLive() {
  for (const el of $$('[data-f]')) {
    const id = el.dataset.sym, f = el.dataset.f;
    let px, p, vol = null;
    if (A.isStock(id)) { const q = Stk.get(id.slice(2)); if (!q) continue; px = Stk.fmt(id.slice(2), q.p); p = q.ch; }
    else { const t = Mkt.get(id); if (!t) continue; px = (el.dataset.pre || '') + fmtPrice(t.c); p = Mkt.pct(id); vol = fmtUsd(t.q); }
    if (f === 'pct') { const s = fmtPct(p); if (el.textContent !== s) { el.textContent = s; el.className = el.className.replace(/\b(up|down|flat)\b/g, '').trim() + ' ' + cls(p); } }
    else if (f === 'px') { if (el.textContent !== px) el.textContent = px; }
    else if (f === 'vol' && vol != null) { if (el.textContent !== vol) el.textContent = vol; }
  }
}
bus.on('tick', () => { if (!document.hidden) paintLive(); });
bus.on('stk', () => { if (!document.hidden) paintLive(); });
bus.on('mkt:idx', () => { if (!document.hidden) paintLive(); });
MB.paintLive = paintLive;
// "n분 전" 표기는 30초마다 고친다
setInterval(() => { if (document.hidden) return; const now = Date.now(); for (const el of $$('time[data-t]')) { const s = ago(+el.dataset.t, now); if (el.textContent !== s) el.textContent = s; } }, 30000);

// 색 섞기 (히트맵): 등락률 → 초록/빨강 진하기. max = 가장 진해지는 등락률 (코인 6%, 주식 3%)
UI.heatColor = function (p, max) {
  if (!isN(p)) return '#3a3f4d';
  const a = clamp(Math.abs(p) / (max || 6), 0, 1), k = 0.25 + a * 0.75;
  return p >= 0 ? `rgb(${Math.round(38 - 26 * k)},${Math.round(70 + 96 * k)},${Math.round(72 + 44 * k)})` : `rgb(${Math.round(84 + 150 * k)},${Math.round(52 - 6 * k)},${Math.round(62 + 4 * k)})`;
};
// 칸 안에 글자가 들어가는 가장 큰 글자 크기 (한글은 한 글자 = 1, 영문·숫자는 0.62로 센다)
UI.fitFont = function (label, w, h, max) {
  let u = 0; for (const ch of label) u += /[가-힣]/.test(ch) ? 1 : 0.62;
  return clamp(Math.min((w - 6) / Math.max(1.6, u), h / 2.7), 0, max || 28);
};
// 사각형 나누기(트리맵): 값 큰 것부터 줄을 채워 가며 가로세로 비가 좋은 쪽으로 자른다
UI.treemap = function (items, W, H) {
  const total = items.reduce((s, x) => s + x.v, 0), out = [];
  if (!(total > 0) || W <= 0 || H <= 0) return out;
  const nodes = items.map(x => ({ x, a: x.v / total * W * H })).sort((a, b) => b.a - a.a);
  let x0 = 0, y0 = 0, w = W, h = H, i = 0;
  const worst = (row, len) => { const s = row.reduce((t, n) => t + n.a, 0), mx = row[0].a, mn = row[row.length - 1].a; return Math.max(len * len * mx / (s * s), s * s / (len * len * mn)); };
  while (i < nodes.length) {
    const len = Math.min(w, h), row = [nodes[i]];
    let j = i + 1;
    while (j < nodes.length && worst(row.concat(nodes[j]), len) <= worst(row, len)) row.push(nodes[j++]);
    const s = row.reduce((t, n) => t + n.a, 0), thick = s / len;
    let off = 0;
    for (const n of row) {
      const l = n.a / thick;
      if (w >= h) out.push({ it: n.x, x: x0, y: y0 + off, w: thick, h: l }); else out.push({ it: n.x, x: x0 + off, y: y0, w: l, h: thick });
      off += l;
    }
    if (w >= h) { x0 += thick; w -= thick; } else { y0 += thick; h -= thick; }
    i = j;
  }
  return out;
};
