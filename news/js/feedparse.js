// RSS·Atom 읽기 — 브라우저와 수집 스크립트(Node)가 같이 쓴다. DOM 없이 글자만 다룬다.
(function (G) {
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
    ndash: '–', mdash: '—', laquo: '«', raquo: '»', bull: '•', copy: '©', reg: '®', trade: '™', deg: '°', times: '×', rarr: '→', larr: '←', uarr: '↑', darr: '↓' };
  function decode(s) {
    return String(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, e) => {
      if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
      return ENT[e] !== undefined ? ENT[e] : m;
    });
  }
  const cdata = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // 태그를 지우고 글자만 남긴다. 한 번 더 싸인 것(&lt;p&gt;)도 풀어서 지운다
  function text(html) {
    let s = cdata(html);
    s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ');
    s = decode(decode(s)).replace(/<[^>]*>/g, ' ');
    return s.replace(/[\u00a0\u200b\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const reTag = {};
  function tagRe(name, flags) { const k = name + '|' + flags; return reTag[k] || (reTag[k] = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', flags)); }
  function tag(block, name) { const m = tagRe(name, 'i').exec(block); return m ? m[1] : ''; }
  function tags(block, name) { const re = tagRe(name, 'gi'), out = []; let m; re.lastIndex = 0; while ((m = re.exec(block))) out.push(m[1]); return out; }
  function attr(block, name, at) { const m = new RegExp('<' + name + '\\s[^>]*?\\b' + at + '\\s*=\\s*["\']([^"\']+)["\']', 'i').exec(block); return m ? decode(m[1]).trim() : ''; }
  // 날짜: RFC822(Thu, 24 Dec 2026 11:41:14 +0000 · +09:00), ISO, 그리고 시간대 없는 "2026-12-24 21:10:32"(한국 매체 → 한국 시간으로 본다)
  function parseTime(raw) {
    let s = cdata(raw).trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) s = s.replace(' ', 'T') + '+09:00';
    else s = s.replace(/^([A-Za-z]{3}),(\S)/, '$1, $2').replace(/([+-]\d{2}):(\d{2})$/, /^\d{4}-/.test(s) ? '$1:$2' : '$1$2'); // "Thu,24 Dec"처럼 쉼표 뒤가 붙은 것도
    const t = Date.parse(s);
    return isFinite(t) ? t : null;
  }
  // 주소에서 추적용 꼬리표를 뗀다 (같은 기사를 같은 것으로 알아보게)
  function cleanUrl(u) {
    u = decode(cdata(u)).trim();
    try {
      const x = new URL(u);
      for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|source$)/i.test(k)) x.searchParams.delete(k);
      x.hash = '';
      return x.toString();
    } catch { return u; }
  }
  function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + s.length.toString(36); }
  // RSS·Atom → [{ title, url, t, desc, cats, author }]
  function parse(xml) {
    const out = [], re = /<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
    let m;
    while ((m = re.exec(xml))) {
      const b = m[2], atom = m[1].toLowerCase() === 'entry';
      let url = atom ? (attr(b, 'link', 'href') || tag(b, 'id')) : (tag(b, 'link') || tag(b, 'guid'));
      const cats = tags(b, 'category').map(text).concat(text(tag(b, 'section_k'))).filter(Boolean);
      if (atom) { const re2 = /<category\s[^>]*?\bterm\s*=\s*["']([^"']+)["']/gi; let c; while ((c = re2.exec(b))) cats.push(decode(c[1])); }
      out.push({
        title: text(tag(b, 'title')), url: cleanUrl(url),
        t: parseTime(tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published') || tag(b, 'updated')),
        desc: text(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content:encoded') || tag(b, 'content')),
        cats: [...new Set(cats)], author: text(tag(b, 'author') || tag(b, 'dc:creator')),
      });
    }
    return out;
  }
  const NOISE = /^\s*[\[［<〈(]\s*(인사|부고|부음|게시판|동정|알림|표|포토|사진|영상|그래픽|카드뉴스|인터뷰 예고|오늘의 주요 일정|내일의 주요 일정)\s*[\]］>〉)]/;
  // 기사 앞머리의 기자 이름·통신사 표기와 끝의 "더보기"를 떼고 짧게 자른다
  function summary(desc, title, max) {
    let s = desc || '';
    s = s.replace(/^\(?[^()=]{0,24}=\s*연합뉴스\)?\s*[^=]{0,24}(기자|특파원)\s*=\s*/, '').replace(/^\(?[^()=]{0,16}=\s*연합인포맥스\)?\s*[^=]{0,24}(기자|특파원)\s*=\s*/, '')
      .replace(/^\[[^\]]{0,40}(기자|특파원)\]\s*/, '').replace(/^.{0,60}?©\s*\S+\s+/, '').replace(/^AI 생성 이미지\s*/, '').replace(/\s*(더보기|\.\.\.\s*더보기|Read more.*|The post .* appeared first on .*)$/i, '').replace(/\s*\.{2,}\s*$/, '…').trim();
    if (!s || s === title) return '';
    if (s.length > max) { s = s.slice(0, max); const cut = s.lastIndexOf(' '); if (cut > max * 0.7) s = s.slice(0, cut); s = s.replace(/[,.·…\s]+$/, '') + '…'; }
    return s;
  }
  // 공급처 규칙을 적용해 사이트에서 쓰는 모양으로 만든다. 버릴 기사는 null
  function normalize(src, raw, now) {
    const title = (raw.title || '').replace(/\s+/g, ' ').trim();
    if (!title || !raw.url || !/^https?:\/\//i.test(raw.url) || NOISE.test(title)) return null;
    const cats = (raw.cats || []).filter(c => c && c.length <= 24);
    if (src.dropCats && cats.some(c => src.dropCats.includes(c))) return null;
    let g = src.group;
    if (src.catGroup) for (const c of cats) if (src.catGroup[c]) { g = src.catGroup[c]; break; }
    let t = raw.t;
    if (!isFinite(t) || t === null) t = now;
    if (t > now + 5 * 60000) t = now; // 앞선 시각(공급처 시계 오차·예약 기사)
    const it = { id: hash(raw.url), s: src.id, g, t, title, url: raw.url };
    const sum = summary(raw.desc, title, 190);
    if (sum) it.sum = sum;
    if (src.lang !== 'ko') it.lang = src.lang;
    if (src.mk) it.mk = src.mk;
    if (cats.length) it.cats = cats.slice(0, 4);
    if ((src.brkCats && cats.some(c => src.brkCats.includes(c))) || /^\s*[\[(［]\s*(속보|긴급|1보|2보|3보|단독)\s*[\])］]|^\s*(속보|긴급)\s*[:：|｜]|^(BREAKING|JUST IN)\b/i.test(title)) it.brk = 1;
    return it;
  }
  G.FeedParse = { parse, text, decode, hash, cleanUrl, parseTime, normalize, summary };
})(globalThis);
