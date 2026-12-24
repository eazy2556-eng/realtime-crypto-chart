#!/usr/bin/env node
// 뉴스 RSS와 경제 일정을 모아 news.json · calendar.json을 만든다 (Node 18 이상, 설치할 것 없음).
//   node tools/build-feed.mjs            → data/ 에 만든다 (내 컴퓨터에서 미리보기할 때)
//   node tools/build-feed.mjs --out DIR  → DIR 에 만든다 (GitHub Actions가 feed 브랜치에 올릴 때)
// 이미 있는 파일과 합쳐서 뉴스는 4일치(최대 2,500건), 일정은 지난 45일~앞으로 150일을 남긴다.
// 일정은 전 세계: 이번 주 주요국 지표 + 미국·유럽·일본·영국·한국 중앙은행 공식 일정 + 휴장일 + 규칙으로 정해진 일정(옵션 만기 등).
// 영어 기사는 Claude API 자격 증명이 있을 때만 한국어로 옮긴다 (tools/translate.mjs, `npm install --prefix tools` 필요).
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argOut = process.argv.indexOf('--out');
const OUT = argOut > 0 ? path.resolve(process.argv[argOut + 1]) : path.join(ROOT, 'data');
// 브라우저와 같은 파일을 그대로 읽어 쓴다 (공급처 목록, RSS 읽기)
for (const f of ['news/js/sources.js', 'news/js/feedparse.js']) vm.runInThisContext(await fs.readFile(path.join(ROOT, f), 'utf8'), { filename: f });
const SOURCES = globalThis.MB_SOURCES, FP = globalThis.FeedParse;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const DAY = 86400000, NOW = Date.now();
const KEEP_NEWS_MS = 4 * DAY, MAX_NEWS = 2500;

async function get(url, ms = 25000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*' }, redirect: 'follow', signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = new Uint8Array(await r.arrayBuffer());
  // 글자 표기 방식: XML 머리말 → 응답 머리글 → UTF-8
  const head = new TextDecoder('latin1').decode(buf.subarray(0, 300));
  const enc = (/encoding\s*=\s*["']([\w-]+)["']/i.exec(head) || /charset=([\w-]+)/i.exec(r.headers.get('content-type') || '') || [0, 'utf-8'])[1];
  let s;
  try { s = new TextDecoder(enc).decode(buf); } catch { s = new TextDecoder('utf-8').decode(buf); }
  return s.replace(/^\ufeff/, '');
}
async function readJson(file, fallback) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; } }

// ───────── 뉴스 ─────────
async function buildNews() {
  const prev = await readJson(path.join(OUT, 'news.json'), { items: [] });
  const map = new Map();
  for (const it of prev.items || []) if (it && it.id && NOW - it.t < KEEP_NEWS_MS) map.set(it.id, it);
  const stat = {};
  let okFeeds = 0;
  await Promise.all(SOURCES.flatMap(src => src.feeds.map(async url => {
    const st = stat[src.id] || (stat[src.id] = { ok: 0, n: 0, add: 0, err: '' });
    try {
      const raws = FP.parse(await get(url));
      if (!raws.length) throw new Error('기사 없음');
      st.ok++; okFeeds++;
      for (const raw of raws) {
        const it = FP.normalize(src, raw, NOW);
        if (!it || NOW - it.t > KEEP_NEWS_MS) continue;
        st.n++;
        const old = map.get(it.id);
        if (!old) st.add++;
        else {
          it.t = Math.min(it.t, old.t); // 기사를 고치며 시각을 다시 찍는 곳이 있어 처음 본 시각을 지킨다
          if (old.tk && old.title === it.title) { it.tk = old.tk; if (old.sk) it.sk = old.sk; } // 이미 옮긴 번역은 그대로 쓴다
        }
        map.set(it.id, it);
      }
    } catch (e) { st.err = (st.err ? st.err + ' / ' : '') + String(e.message || e).slice(0, 80); }
  })));
  if (!okFeeds) throw new Error('뉴스 공급처를 하나도 받지 못했다');
  // 같은 공급처가 같은 제목을 주소만 바꿔 다시 올린 것은 하나만
  const seen = new Set(), items = [];
  for (const it of [...map.values()].sort((a, b) => b.t - a.t)) {
    const k = it.s + '|' + it.title.replace(/\s+/g, '');
    if (seen.has(k)) continue;
    seen.add(k); items.push(it);
    if (items.length >= MAX_NEWS) break;
  }
  // 영어 기사 번역 (자격 증명이 있을 때만). 실패해도 수집 결과는 그대로 쓴다
  let tr = null;
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.TRANSLATE === '1') {
    try { const { translateNews } = await import('./translate.mjs'); tr = await translateNews(items, m => console.log(m)); }
    catch (e) { console.log('번역을 건너뜀:', String(e.message || e).slice(0, 160)); }
  }
  const sources = {};
  for (const s of SOURCES) sources[s.id] = { name: s.name, group: s.group, lang: s.lang, color: s.color, home: s.home, ok: !!(stat[s.id] && stat[s.id].ok) };
  await fs.writeFile(path.join(OUT, 'news.json'), JSON.stringify({ v: 1, at: NOW, sources, items }));
  return { count: items.length, stat: Object.fromEntries(Object.entries(stat).map(([k, v]) => [k, v.err ? `${v.n}건 ERR ${v.err}` : `${v.n}건(+${v.add})`])), translated: tr ? tr.done : '꺼짐' };
}

// ───────── 경제 일정 (전 세계) ─────────
// 중요도(imp): 주간 지표 자료(ff)는 그쪽이 매긴 값(그 나라 통화 기준) 그대로 두고, 사이트가 세계 기준 레벨로 다시 매긴다(news/js/dict.js의 worldLevel).
// 나머지 공급처는 여기서 세계 기준 레벨을 바로 적는다: 3 = 세계 시장을 움직이는 일정, 2 = 주요 일정, 1 = 참고, 0 = 휴장.
const pad2 = n => String(n).padStart(2, '0');
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const monthNo = s => MON[String(s).slice(0, 3).toLowerCase()] || 0;
const stripTags = s => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
// 그 시간대의 시각(연·월·일·시·분) → UTC ms (서머타임 반영)
function zoneToUtc(tz, y, mo, d, h, mi) {
  const want = Date.UTC(y, mo - 1, d, h, mi);
  if (tz === 'UTC') return want;
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  let t = want;
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, x.value]));
    const got = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    if (got === want) break;
    t += want - got;
  }
  return t;
}
const nyToUtc = (y, mo, d, h, mi) => zoneToUtc('America/New_York', y, mo, d, h, mi);
const CAL_LO = NOW - 45 * DAY, CAL_HI = NOW + 150 * DAY, inWin = t => t >= CAL_LO && t <= CAL_HI;

const CUR2C = { USD: 'US', EUR: 'EU', GBP: 'GB', JPY: 'JP', CNY: 'CN', AUD: 'AU', NZD: 'NZ', CAD: 'CA', CHF: 'CH', KRW: 'KR', ALL: 'ALL' };
async function calFF() { // 이번 주 주요 9개 경제권 지표 (예상·이전값, 중요도)
  const arr = JSON.parse(await get('https://nfs.faireconomy.media/ff_calendar_thisweek.json'));
  const out = [];
  for (const x of arr) {
    const t = Date.parse(x.date);
    if (!isFinite(t) || !x.title) continue;
    const imp = { High: 3, Medium: 2, Low: 1, Holiday: 0 }[x.impact];
    const e = { id: 'ff:' + FP.hash(x.country + '|' + x.title + '|' + x.date.slice(0, 10)), src: 'ff', t, c: CUR2C[x.country] || x.country, title: String(x.title).trim(), imp: imp === undefined ? 1 : imp };
    if (x.impact === 'Holiday') e.hol = 1;
    if (x.forecast) e.fc = String(x.forecast);
    if (x.previous) e.prev = String(x.previous);
    if (x.actual) e.act = String(x.actual);
    out.push(e);
  }
  return out;
}
async function calFed() { // 연준 공식 일정(가까운 몇 달): FOMC, 의사록, 연설·증언, 베이지북, 휴일, 일부 통계
  const d = JSON.parse(await get('https://www.federalreserve.gov/json/calendar.json', 40000));
  const out = [];
  for (const x of d.events || []) {
    if (!x.month || !x.days || !x.title) continue;
    const title = FP.text(x.title), type = x.type || '', note = FP.text(x.description || '');
    let imp;
    if (type === 'FOMC') imp = /Minutes/i.test(title) ? 2 : 3;
    else if (type === 'Beige') imp = 1;
    else if (type === 'Speeches' || type === 'Testimony') { // 의장만 높게: 의회 증언·경제 전망 연설은 3, 그 밖의 의장 발언은 2, 다른 이사들은 1
      const chair = /Chair/.test(title) && !/Vice Chair/.test(title);
      imp = !chair ? 1 : type === 'Testimony' || /outlook|monetary policy/i.test(note) ? 3 : 2;
    }
    else if (type === 'Other' && /^Holiday/i.test(title)) imp = 0;
    else if (type === 'Stat' && /^G\.1[79]\b/.test(title)) imp = 1; // 산업생산(G.17), 소비자신용(G.19)만
    else continue;
    const [y, mo] = x.month.split('-').map(Number);
    const tm = /(\d{1,2}):(\d{2})\s*([ap])\.?m/i.exec(x.time || '');
    for (const ds of String(x.days).split(',')) {
      const day = parseInt(ds, 10);
      if (!day) continue;
      let h = 0, mi = 0, allDay = !tm;
      if (tm) { h = (+tm[1] % 12) + (/p/i.test(tm[3]) ? 12 : 0); mi = +tm[2]; }
      const t = nyToUtc(y, mo, day, allDay ? 9 : h, mi);
      if (!inWin(t)) continue;
      const e = { id: 'fed:' + FP.hash(title + '|' + x.month + '-' + day), src: 'fed', t, c: 'US', title, imp, kind: type };
      if (allDay) e.allDay = 1;
      if (imp === 0) e.hol = 1;
      const loc = FP.text(x.location || '');
      if (note && note.length < 140) e.note = note;
      if (loc && loc.length < 140) e.loc = loc;
      out.push(e);
    }
  }
  return out;
}
async function calFOMC() { // 연준 FOMC 회의 일정표(내년 것까지): 회의 마지막 날 오후 2시 성명, 2시 30분 기자회견 (미 동부)
  const html = await get('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', 40000), out = [];
  const heads = [...html.matchAll(/>(\d{4}) FOMC Meetings</g)];
  heads.forEach((h, i) => {
    const y = +h[1], seg = html.slice(h.index, i + 1 < heads.length ? heads[i + 1].index : html.length);
    for (const m of seg.matchAll(/fomc-meeting__month[^>]*>\s*<strong>([^<]+)<\/strong>[\s\S]*?fomc-meeting__date[^>]*>([^<]+)</g)) {
      const months = m[1].split('/').map(monthNo), days = (m[2].match(/\d{1,2}/g) || []).map(Number);
      const mo = months[months.length - 1], d = days[days.length - 1];
      if (!mo || !d || /unscheduled|notation|cancel/i.test(m[2])) continue;
      const t = nyToUtc(y, mo, d, 14, 0);
      if (!inWin(t)) continue;
      const sep = /\*/.test(m[2]);
      out.push({ id: 'fomc:' + y + pad2(mo) + pad2(d), src: 'fomc', t, c: 'US', title: 'FOMC Meeting', ko: 'FOMC 금리 결정 · 기자회견' + (sep ? ' (경제 전망·점도표)' : ''), imp: 3, kind: 'rate', note: '성명 오후 2시, 기자회견 2시 30분 (미 동부 시각)' });
    }
  });
  return out;
}
async function calBEA() { // 미 경제분석국 공식 발표 일정: GDP, 개인소득·지출(PCE), 무역수지 등
  const s = (await get('https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics')).replace(/\r?\n[ \t]/g, '');
  const out = [], re = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/g;
  let m;
  while ((m = re.exec(s))) {
    const sum = (/^SUMMARY[^:]*:(.*)$/m.exec(m[1]) || [])[1], dt = (/^DTSTART[^:]*:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)/m.exec(m[1]) || null);
    if (!sum || !dt) continue;
    const t = dt[7] ? Date.UTC(+dt[1], +dt[2] - 1, +dt[3], +dt[4], +dt[5]) : nyToUtc(+dt[1], +dt[2], +dt[3], +dt[4], +dt[5]);
    if (!inWin(t)) continue;
    const title = sum.replace(/\\([,;])/g, '$1').replace(/\\n/gi, ' ').trim();
    // GDP 속보치와 PCE 물가는 3, GDP 잠정·확정치는 2, 나머지는 1
    const gdp = /^(Gross Domestic Product|GDP)\b/i.test(title) && !/by (Industry|State|County|Metropolitan)/i.test(title);
    const imp = /^Personal Income and Outlays/i.test(title) || (gdp && /Advance/i.test(title)) ? 3 : gdp ? 2 : 1;
    out.push({ id: 'bea:' + FP.hash(title + '|' + dt[1] + dt[2] + dt[3]), src: 'bea', t, c: 'US', title, imp });
  }
  return out;
}
// 미 인구조사국 지표 발표 일정: 소매판매·내구재 수주·주택
const CENSUS = [[/^Advance Monthly Sales for Retail and Food Services/, '미국 소매판매', 2], [/^Advance Report on Durable Goods/, '미국 내구재 수주', 1],
  [/^New Residential Construction/, '미국 주택착공·건축허가', 1], [/^New Residential Sales/, '미국 신규주택판매', 1]];
async function calCensus() {
  const s = (await get('https://www.census.gov/economic-indicators/calendar-listview.html', 40000)).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '|').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/(\| ?)+/g, '|');
  const out = [];
  for (const m of s.matchAll(/\|([A-Z][^|]{8,110})\|(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})\|(\d{1,2}):(\d{2}) (AM|PM)\|/g)) {
    const name = m[1].trim(), hit = CENSUS.find(x => x[0].test(name));
    if (!hit) continue;
    const mo = monthNo(m[2]), t = nyToUtc(+m[4], mo, +m[3], (+m[5] % 12) + (m[7] === 'PM' ? 12 : 0), +m[6]);
    if (inWin(t)) out.push({ id: 'census:' + FP.hash(hit[1] + '|' + m[4] + pad2(mo) + pad2(+m[3])), src: 'census', t, c: 'US', title: name, ko: hit[1], imp: hit[2] });
  }
  return out;
}
async function calECB() { // 유럽중앙은행: 통화정책회의 둘째 날 14:15 금리 결정, 14:45 기자회견 (프랑크푸르트 시각)
  const s = stripTags(await get('https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html', 40000)), out = [];
  for (const m of s.matchAll(/(\d{2})\/(\d{2})\/(\d{4})\s+Governing Council of the ECB: monetary policy meeting[^()]{0,60}\(Day 2\)/g)) {
    const t = zoneToUtc('Europe/Berlin', +m[3], +m[2], +m[1], 14, 15);
    if (inWin(t)) out.push({ id: 'ecb:' + m[3] + m[2] + m[1], src: 'ecb', t, c: 'EU', title: 'ECB Monetary Policy Decision', ko: 'ECB 금리 결정 · 기자회견', imp: 3, kind: 'rate', note: '기자회견은 30분 뒤' });
  }
  return out;
}
async function calBOJ() { // 일본은행: 금융정책결정회의 마지막 날에 결과를 낸다 (시각은 정해져 있지 않다)
  const html = await get('https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm', 40000), out = [];
  for (const tb of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    const y = +((/<caption[^>]*>[^<]*?(\d{4})/.exec(tb[0]) || [])[1]);
    if (!y) continue;
    const body = tb[0].slice(Math.max(0, tb[0].indexOf('<tbody')));
    for (const tr of body.matchAll(/<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>/g)) {
      let mo = 0, d = 0;
      for (const x of stripTags(tr[1]).matchAll(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?|(\d{1,2})(?=\s*\()/g)) { if (x[1]) mo = monthNo(x[1]); else d = +x[2]; }
      if (!mo || !d) continue;
      const t = zoneToUtc('Asia/Tokyo', y, mo, d, 12, 0);
      if (inWin(t)) out.push({ id: 'boj:' + y + pad2(mo) + pad2(d), src: 'boj', t, c: 'JP', title: 'BOJ Monetary Policy Decision', ko: '일본은행(BOJ) 금리 결정', imp: 3, allDay: 1, kind: 'rate', note: '결과는 보통 한낮(한국 시각)에 나와요' });
    }
  }
  return out;
}
async function calBOE() { // 영란은행: 통화정책위원회(MPC) 발표일 정오 (런던 시각)
  const s = stripTags(await get('https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates', 40000)), out = new Map();
  const heads = [...s.matchAll(/(\d{4}) (confirmed|provisional) dates/g)];
  heads.forEach((h, i) => {
    const seg = s.slice(h.index, i + 1 < heads.length ? heads[i + 1].index : h.index + 1500), y = +h[1];
    for (const m of seg.matchAll(/(?:Monday|Tuesday|Wednesday|Thursday|Friday) (\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December)/g)) {
      const mo = monthNo(m[2]), t = zoneToUtc('Europe/London', y, mo, +m[1], 12, 0), id = 'boe:' + y + pad2(mo) + pad2(+m[1]);
      if (inWin(t)) out.set(id, Object.assign({ id, src: 'boe', t, c: 'GB', title: 'BOE Bank Rate Decision', ko: '영란은행(BOE) 금리 결정', imp: 2, kind: 'rate' }, h[2] === 'provisional' ? { note: '잠정 일정' } : {}));
    }
  });
  return [...out.values()];
}
// 한국은행 금통위 통화정책방향 결정회의. 누리집 표에 아직 안 올라온 해는 의결된 일정을 적어 둔 것을 쓴다
const BOK_FIXED = { 2027: ['01-14', '02-25', '04-09', '05-27', '07-15', '08-26', '10-15', '11-25'] }; // 2026-10-29 금통위 의결 (보도 기준, 2026-12-25 확인)
async function calBOK() {
  const out = [], y0 = new Date(NOW).getUTCFullYear();
  for (const y of [y0, y0 + 1]) {
    let days = [];
    try {
      const html = await get(`https://www.bok.or.kr/portal/singl/crncyPolicyDrcMtg/listYear.do?mtgSe=A&menuNo=200755&pYear=${y}`, 60000);
      if (new RegExp(`<option value="${y}"\\s+selected`).test(html)) { // 그 해 표가 맞을 때만
        const tb = (/<table id="tableId">[\s\S]*?<\/table>/.exec(html) || [''])[0];
        days = [...tb.matchAll(/<th scope="row">\s*(\d{1,2})월\s*(\d{1,2})일/g)].map(m => [+m[1], +m[2]]);
      }
    } catch {}
    if (!days.length && BOK_FIXED[y]) days = BOK_FIXED[y].map(x => x.split('-').map(Number));
    for (const [mo, d] of days) {
      const t = zoneToUtc('Asia/Seoul', y, mo, d, 10, 0);
      if (inWin(t)) out.push({ id: 'bok:' + y + pad2(mo) + pad2(d), src: 'bok', t, c: 'KR', title: 'Bank of Korea Base Rate Decision', ko: '한국은행 기준금리 결정 (금통위)', imp: 3, kind: 'rate', note: '결과는 보통 오전 10시 전후에 나와요' });
    }
  }
  return out;
}
// 공휴일(평일만): 한국·일본·중국. 미국은 연준 일정에 들어 있다
const HOL_KO = {
  JP: { "New Year's Day": '새해 첫날', 'Coming of Age Day': '성년의 날', 'Foundation Day': '건국기념일', "The Emperor's Birthday": '일왕 탄생일', 'Vernal Equinox Day': '춘분', 'Shōwa Day': '쇼와의 날', 'Showa Day': '쇼와의 날',
    'Constitution Memorial Day': '헌법기념일', 'Greenery Day': '녹색의 날', "Children's Day": '어린이날', 'Marine Day': '바다의 날', 'Mountain Day': '산의 날', 'Respect for the Aged Day': '경로의 날',
    'Autumnal Equinox Day': '추분', 'Sports Day': '체육의 날', 'Culture Day': '문화의 날', 'Labour Thanksgiving Day': '근로감사의 날', 'Labor Thanksgiving Day': '근로감사의 날' },
  CN: { "New Year's Day": '원단(신정)', 'Chinese New Year (Spring Festival)': '춘절', 'Qingming Festival': '청명절', 'Qingming Festival (Tomb-Sweeping Day)': '청명절', 'Labour Day': '노동절',
    'Dragon Boat Festival': '단오절', 'Mid-Autumn Festival': '중추절', 'National Day': '국경절' },
};
const HOL_TZ = { KR: 'Asia/Seoul', JP: 'Asia/Tokyo', CN: 'Asia/Shanghai' }, HOL_NAME = { KR: '한국', JP: '일본', CN: '중국' };
async function calHolidays() {
  const out = [], y0 = new Date(NOW).getUTCFullYear();
  for (const cc of ['KR', 'JP', 'CN']) for (const y of [y0, y0 + 1]) {
    let arr;
    try { arr = JSON.parse(await get(`https://date.nager.at/api/v3/PublicHolidays/${y}/${cc}`, 20000)); } catch { continue; }
    for (const x of arr) {
      const [yy, mo, d] = String(x.date).split('-').map(Number), wd = new Date(Date.UTC(yy, mo - 1, d)).getUTCDay();
      if (!yy || wd === 0 || wd === 6) continue; // 주말에 겹친 공휴일은 뺀다 (어차피 장이 없다)
      const t = zoneToUtc(HOL_TZ[cc], yy, mo, d, 9, 0);
      if (!inWin(t)) continue;
      const name = cc === 'KR' ? x.localName : (HOL_KO[cc][x.name] || x.name);
      out.push(Object.assign({ id: 'hol:' + cc + x.date, src: 'hol', t, c: cc, title: x.name, ko: `${HOL_NAME[cc]} 휴장 — ${name}`, imp: 0, hol: 1, allDay: 1, day: x.date },
        cc === 'CN' ? { note: '연휴가 며칠 이어져요. 정확한 휴장 기간은 거래소 공지를 확인하세요' } : {}));
    }
  }
  return out;
}
// 미국 노동통계국(BLS) 발표일: 누리집이 자동 접근을 막아 받아 올 수 없어서 일정표를 옮겨 적었다
// (2026-12-25 확인. CPI는 두 곳에서 대조, 고용보고서는 한 곳). 해마다 가을에 다음 해 일정이 나오면 여기를 고친다.
// 그 주가 되면 주간 지표 자료(정확한 시각·예상값)가 이 줄을 대신한다
const BLS_FIXED = [
  ['uscpi', '미국 소비자물가지수(CPI)', 'US Consumer Price Index', 3, ['2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10']],
  ['usjobs', '미국 고용보고서 (비농업 고용·실업률)', 'US Employment Situation', 3, ['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03']],
];
// 정해진 규칙으로 날짜가 나오는 일정 (받아 올 곳이 없어 계산한다): 옵션 만기, 중국 LPR·PMI, 한국 수출입, 코인 옵션 만기, 한국 증시 연말 휴장
function calRules(krHol) {
  const out = [], months = [], d0 = new Date(CAL_LO);
  for (let y = d0.getUTCFullYear(), m = d0.getUTCMonth() + 1; Date.UTC(y, m - 1, 1) <= CAL_HI; m === 12 ? (y++, m = 1) : m++) months.push([y, m]);
  const wdOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const nth = (y, m, wd, n) => 1 + ((wd - wdOf(y, m, 1) + 7) % 7) + (n - 1) * 7;     // 그 달 n번째 wd요일의 날짜
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lastWd = (y, m, wd) => dim(y, m) - ((wdOf(y, m, dim(y, m)) - wd + 7) % 7);    // 그 달 마지막 wd요일의 날짜
  const add = (key, y, m, d, tz, h, mi, c, ko, title, imp, extra) => {
    const t = zoneToUtc(tz, y, m, d, h, mi);
    if (inWin(t)) out.push(Object.assign({ id: `rule:${key}:${y}${pad2(m)}${pad2(d)}`, src: 'rule', t, c, title, ko, imp }, extra));
  };
  for (const [y, m] of months) {
    const q = m % 3 === 0;
    add('usopex', y, m, nth(y, m, 5, 3), 'America/New_York', 16, 0, 'US', q ? '미국 선물·옵션 동시 만기일 (세 마녀의 날)' : '미국 월간 옵션 만기일', q ? 'US Triple Witching' : 'US Monthly Options Expiration', q ? 2 : 1, { keep: 1, kind: 'expiry' });
    let kd = nth(y, m, 4, 2);
    while (kd > 1 && krHol.has(`${y}-${pad2(m)}-${pad2(kd)}`)) kd--; // 휴일이면 앞 영업일
    add('kropex', y, m, kd, 'Asia/Seoul', 15, 30, 'KR', q ? '한국 선물·옵션 동시 만기일' : '한국 옵션 만기일', q ? 'Korea Futures & Options Expiration' : 'Korea Options Expiration', q ? 2 : 1, { kind: 'expiry' });
    add('krtrade', y, m, 1, 'Asia/Seoul', 9, 0, 'KR', '한국 수출입 동향 (지난달)', 'Korea Trade (Exports/Imports)', 2);
    const lw = wdOf(y, m, 20);
    add('cnlpr', y, m, lw === 6 ? 22 : lw === 0 ? 21 : 20, 'Asia/Shanghai', 9, 0, 'CN', '중국 대출우대금리(LPR) 발표', 'China Loan Prime Rate', 2, { kind: 'rate', note: '1년·5년 만기. 연휴와 겹치면 날짜가 밀려요' });
    add('cnpmi', y, m, dim(y, m), 'Asia/Shanghai', 9, 30, 'CN', '중국 제조업·비제조업 PMI (국가통계국)', 'China NBS PMI', 2, { note: '연휴와 겹치면 당겨질 수 있어요' });
    add('ccopex', y, m, lastWd(y, m, 5), 'UTC', 8, 0, 'XC', q ? '코인 분기 옵션·선물 만기 (데리비트·CME)' : '코인 월간 옵션·선물 만기 (데리비트·CME)', 'Crypto Options Expiry', q ? 2 : 1, { keep: 1, kind: 'expiry' });
    if (m === 12) { // 한국 증시 연말 휴장: 12월 31일 (주말이면 그 앞 평일)
      let d = 31; while (wdOf(y, 12, d) === 0 || wdOf(y, 12, d) === 6) d--;
      add('krclose', y, 12, d, 'Asia/Seoul', 9, 0, 'KR', '한국 휴장 — 연말 휴장일', 'Korea Year-end Market Closure', 0, { hol: 1, allDay: 1 });
    }
  }
  // 미국 증시 휴장 — 성금요일 (연방 공휴일이 아니라 연준 일정에 없다): 부활절 이틀 전
  for (const y of new Set(months.map(x => x[0]))) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451), em = Math.floor((h + l - 7 * mm + 114) / 31), ed = ((h + l - 7 * mm + 114) % 31) + 1;
    const gf = new Date(Date.UTC(y, em - 1, ed - 2));
    add('usgf', gf.getUTCFullYear(), gf.getUTCMonth() + 1, gf.getUTCDate(), 'America/New_York', 9, 30, 'US', '미국 증시 휴장 — 성금요일', 'Good Friday (US markets closed)', 0, { hol: 1, allDay: 1, keep: 1 });
  }
  for (const [key, ko, title, imp, days] of BLS_FIXED) for (const ds of days) {
    const [y, m, d] = ds.split('-').map(Number);
    add(key, y, m, d, 'America/New_York', 8, 30, 'US', ko, title, imp, { note: '노동통계국 일정표 기준 (바뀔 수 있어요)' });
  }
  return out;
}
// 공급처: [이름, 받는 함수, 얼마나 자주(ms)]. 한 해 일정표는 하루 두 번이면 충분하다 (남의 누리집을 10분마다 긁지 않는다)
const CAL_SOURCES = [['ff', calFF, 55 * 60000], ['fed', calFed, 30 * 60000], ['bea', calBEA, 6 * 3600000], ['fomc', calFOMC, 12 * 3600000], ['census', calCensus, 12 * 3600000], ['ecb', calECB, 12 * 3600000],
  ['boj', calBOJ, 12 * 3600000], ['boe', calBOE, 12 * 3600000], ['bok', calBOK, 12 * 3600000], ['hol', calHolidays, 24 * 3600000]];
async function buildCalendar() {
  const prev = await readJson(path.join(OUT, 'calendar.json'), { events: [] });
  const map = new Map(), stat = {}, got = Object.assign({}, prev.got, prev.ffAt && !(prev.got && prev.got.ff) ? { ff: prev.ffAt } : {});
  for (const e of prev.events || []) if (e && e.id && inWin(e.t) && e.src !== 'rule') map.set(e.id, e);
  for (const [name, fn, every] of CAL_SOURCES) {
    // 자주 부르면 막는 곳·자주 받을 필요가 없는 곳은 정해 둔 간격으로만 받는다
    if (every && NOW - (got[name] || 0) < every && [...map.values()].some(e => e.src === name)) { stat[name] = 'skip'; continue; }
    try {
      const evs = await fn();
      if (!evs.length) throw new Error('일정 없음');
      if (name === 'ff') { // 이번 주 것은 통째로 갈아 끼운다 (취소·시간 변경 반영). 발표된 값(예상·이전)은 지난 주 것도 남는다
        const a = Math.min(...evs.map(e => e.t)), b = Math.max(...evs.map(e => e.t));
        for (const [id, e] of map) if (e.src === 'ff' && e.t >= a && e.t <= b) map.delete(id);
      } else for (const [id, e] of map) if (e.src === name && e.t > NOW) map.delete(id); // 공식 일정은 앞날 것만 다시 받는다
      for (const e of evs) map.set(e.id, e);
      stat[name] = evs.length;
      got[name] = NOW;
    } catch (e) { stat[name] = 'ERR ' + String(e.message || e).slice(0, 80); }
  }
  // 같은 FOMC 회의가 두 곳에서 오면(연준 일정 JSON + 회의 일정표) 시각·설명이 더 자세한 JSON 쪽을 남긴다
  const fedDays = new Set([...map.values()].filter(e => e.src === 'fed' && e.kind === 'FOMC' && /^FOMC Meeting/.test(e.title)).map(e => new Date(e.t).toISOString().slice(0, 10)));
  for (const [id, e] of map) if (e.src === 'fomc' && fedDays.has(new Date(e.t).toISOString().slice(0, 10))) map.delete(id);
  // 규칙으로 계산하는 일정은 매번 새로 만든다
  const krHol = new Set([...map.values()].filter(e => e.src === 'hol' && e.c === 'KR' && e.day).map(e => e.day));
  const rules = calRules(krHol);
  for (const e of rules) map.set(e.id, e);
  stat.rule = rules.length;
  const events = [...map.values()].sort((a, b) => a.t - b.t);
  if (!events.length) throw new Error('일정을 하나도 받지 못했다');
  await fs.writeFile(path.join(OUT, 'calendar.json'), JSON.stringify({ v: 2, at: NOW, got, events }));
  return { count: events.length, stat };
}

await fs.mkdir(OUT, { recursive: true });
let failed = 0;
for (const [name, fn] of [['뉴스', buildNews], ['일정', buildCalendar]]) {
  try { const r = await fn(); console.log(name, r.count + '건', JSON.stringify(r.stat), r.translated !== undefined ? '· 번역 ' + r.translated : ''); }
  catch (e) { failed++; console.error(name, '실패:', e.message || e); }
}
process.exit(failed === 2 ? 1 : 0);
