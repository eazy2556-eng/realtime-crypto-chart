// 영어 기사 제목·요약을 한국어로 옮긴다 (Claude API). 수집 스크립트(build-feed.mjs)가 부른다.
//   · 자격 증명이 없으면 부르지 않는다: ANTHROPIC_API_KEY(GitHub에서는 저장소 비밀값) 또는 내 컴퓨터의 `ant auth login`
//   · TRANSLATE_MODEL 로 모델을 바꿀 수 있다 (기본 claude-opus-5-6). TRANSLATE_MAX_BATCHES 로 한 번에 옮길 양을 정한다 (묶음당 20건)
//   · 한 번 옮긴 기사는 news.json에 tk(제목)·sk(요약)로 남아 다시 옮기지 않는다
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';

const MODEL = process.env.TRANSLATE_MODEL || 'claude-opus-5-6';
const BATCH = 20, MAX_BATCHES = Math.max(1, +(process.env.TRANSLATE_MAX_BATCHES || 3));
const MAX_AGE = 36 * 3600e3; // 이보다 오래된 기사는 옮기지 않는다
// 거절(refusal)이 나면 서버가 다른 모델로 이어서 처리하는 기능. 지원하는 모델에서만 켠다
const HAS_FALLBACK = /^claude-(opus-5|sonnet-5-[56]|fable-5-[12]|mythos-5-[12])/.test(MODEL);

const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { i: { type: 'integer' }, title: { type: 'string' }, summary: { type: 'string' } },
        required: ['i', 'title', 'summary'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

const SYSTEM = `You translate English financial news into Korean for a Korean market-news site. Readers are Korean retail investors who follow US stocks, global markets and crypto, and who scan many headlines quickly.

The input is a JSON array of items, each with an index "i", a "title" and a "summary" (the summary may be empty). Return one output item for every input item, with the same "i".

How to translate:
- Write the title the way Korean financial media write headlines: compact, ending in a noun phrase or a plain declarative, never in polite speech (no "-습니다/-요"). Write the summary as one or two plain declarative sentences ("-다" style).
- Keep every fact exactly: numbers, percentages, currencies, dates, tickers and who said what. Do not add context, opinion or anything the source does not state, and do not drop qualifiers such as "may", "reportedly" or "according to".
- Use the names Korean financial media use for companies, people and institutions (Nvidia -> 엔비디아, Federal Reserve/Fed -> 연준, Treasury yields -> 미 국채 금리, Wall Street -> 월가). Keep tickers and unfamiliar proper nouns in their original Latin spelling rather than guessing a transliteration.
- If a summary is empty, return an empty string for it. If a title is already Korean, return it unchanged.`;

export const canTranslate = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.TRANSLATE === '1');

// items: 최신순 기사 배열. 영어이고 아직 옮기지 않은 것에 tk·sk를 채운다
export async function translateNews(items, log = console.log) {
  const now = Date.now();
  const todo = items.filter(it => it.lang === 'en' && !it.tk && now - it.t < MAX_AGE);
  const pick = todo.slice(0, BATCH * MAX_BATCHES);
  if (!pick.length) return { done: 0, left: 0 };
  // 값이 빈 환경 변수가 있으면 다른 자격 증명(ant 로그인)까지 가려서 지운다
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']) if (process.env[k] === '') delete process.env[k];
  const client = new Anthropic({ timeout: 120_000, maxRetries: 1 });
  let done = 0, inTok = 0, outTok = 0;
  for (let b = 0; b < pick.length; b += BATCH) {
    const part = pick.slice(b, b + BATCH);
    const params = {
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low', format: jsonSchemaOutputFormat(SCHEMA) },
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify(part.map((it, i) => ({ i, title: it.title, summary: it.sum || '' }))) }],
    };
    try {
      const res = HAS_FALLBACK
        ? await client.beta.messages.parse({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
        : await client.messages.parse(params);
      inTok += res.usage?.input_tokens || 0; outTok += res.usage?.output_tokens || 0;
      // end_turn 이 아니면(거절·길이 초과·형식 불일치) 그 묶음은 쓰지 않는다. 다음 실행에서 다시 옮긴다
      if (res.stop_reason !== 'end_turn' || !res.parsed_output) { log(`번역 묶음 건너뜀: ${res.stop_reason}`); continue; }
      for (const r of res.parsed_output.items || []) {
        const it = part[r.i];
        if (!it || typeof r.title !== 'string' || !r.title.trim()) continue;
        it.tk = r.title.trim().slice(0, 200);
        if (it.sum && typeof r.summary === 'string' && r.summary.trim()) it.sk = r.summary.trim().slice(0, 260);
        done++;
      }
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) { log('번역 중단: 인증에 실패했어요. API 키(또는 ant 로그인)를 확인하세요'); break; }
      if (e instanceof Anthropic.PermissionDeniedError) { log(`번역 중단: 이 모델(${MODEL})을 쓸 권한이 없어요 — ${e.message}`); break; }
      if (e instanceof Anthropic.RateLimitError) { log('번역 중단: 사용 한도에 걸렸어요. 다음 실행에서 이어서 옮겨요'); break; }
      if (e instanceof Anthropic.BadRequestError) { log(`번역 중단: 요청이 거부됐어요 — ${e.message}`); break; }
      if (e instanceof Anthropic.APIError) { log(`번역 묶음 실패 (API ${e.status}): ${e.message}`); continue; }
      log('번역 묶음 실패: ' + (e?.message || e)); // 잘린 JSON 등 응답을 읽지 못한 경우
    }
  }
  log(`번역 ${done}건 (남은 것 ${Math.max(0, todo.length - done)}건) · 모델 ${MODEL} · 토큰 입력 ${inTok} / 출력 ${outTok}`);
  return { done, left: Math.max(0, todo.length - done), inTok, outTok };
}
