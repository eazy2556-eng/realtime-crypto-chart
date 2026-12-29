# 실시간 코인 차트

- `binance-chart.html`은 **만들어진 파일**이다. `src/`의 조각(p1_head.html, p2_body.html, j*.js)을 `src/build.sh`가 이어 붙여 만든다.
- 기능을 고치거나 더할 때는 **`src/`를 고친 뒤 다시 만든다**. 차트 파일을 직접 고치면 다음 빌드 때 사라진다 (2026-10-27, 직접 넣은 신호 비서가 이렇게 사라졌다가 되살렸다).
- 다시 만들기: `bash src/build.sh src binance-chart.html /tmp/bc_check.js && node --check /tmp/bc_check.js`
- 새 조각 파일을 만들면 `src/build.sh`의 두 줄(차트 파일·검사 파일)에 같은 순서로 넣는다.
- 빌드 전에 `git log`로 다른 세션이 올린 커밋이 있는지 보고, 있으면 그 변경이 `src/`에 들어 있는지 확인한다.
- 커밋 메시지는 한국어로, 끝에 `Co-Authored-By` 줄을 단다. 배포는 GitHub Pages(main 브랜치).
- 미국·한국 주식(`src/j5d_stock.js`)은 Yahoo 시세를 Cloudflare Worker(`proxy/worker.js`, stock-proxy.stock-proxy.workers.dev)로 받는다. 가격만은 Yahoo 실시간 스트림(`wss://streamer.finance.yahoo.com`)에 브라우저가 바로 연결해 받고, 봉·거래량은 5초마다 Worker로 받아 맞춘다 (2026-12-25). 한국 주식은 Yahoo가 20분 늦게 줘서, 장중의 지금 값과 오늘 분봉을 네이버 금융에서 받아 덮는다 (Worker의 `kr/quote`·`kr/min`, 정규장만. `src/j5d_stock.js`의 '한국 주식 실시간'). 지금 값은 장중 1초마다 받고, 차트에 띄운 한국 종목의 호가 5단계도 같은 요청에 실어 받는다 (`kr/quote`의 `book`, 2026-12-29). Worker 무료 한도가 하루 10만 번이라 간격을 더 줄이지 않는다. Worker를 고치면 `npx wrangler deploy`로 다시 올린다. 이 PC에서는 서명 없는 esbuild.exe가 막히므로 npm overrides로 `esbuild-wasm`을 쓴다 (2026-12-15).

# 마켓 보드 (news/)

- `news/`는 국내 증시·해외 증시·코인의 뉴스·시장·캘린더 사이트다. **빌드가 없다**: `news/index.html`이 `news/js/*.js`를 차례로 읽는다. 설명은 `news/README.md`.
- 차트 앱은 끼워 넣기만 한다(`../binance-chart.html?embed=1&slot=3`, `postMessage({bc:'go', sym})`). 이 사이트 때문에 `src/`나 차트 파일을 고치지 않는다.
- 뉴스·경제 일정은 `tools/build-feed.mjs`가 RSS 등을 모아 만든다. GitHub에서는 `.github/workflows/feed.yml`이 10분마다 돌려 `feed` 브랜치에 올리고, 내 컴퓨터에서는 `node tools/build-feed.mjs`로 `data/`에 만든다(`data/`는 git에 올리지 않는다).
- 공급처를 더하거나 뺄 때는 `news/js/sources.js`만 고친다 (브라우저와 수집 스크립트가 같이 쓴다).
- 주식 종목(미국·한국)은 `news/js/dict-stocks.js`만 고친다. 시세는 Yahoo를 주식 중계 서버(`index.html`의 `relay`)로 1분마다 받고, 그 사이 가격은 Yahoo 실시간 스트림으로 받는다(`news/js/data-stock.js` 맨 아래). 미국은 2~3초 늦고, 한국은 장중에 네이버 금융 값을 1초마다(화면이 보일 때만) 받아 실시간이다(같은 파일의 '한국 주식 실시간', Worker의 `kr/quote`·`kr/min`). 종목은 자산 ID로 다룬다: 코인 `BTC`, 주식·지수 `s:AAPL`·`s:005930.KS`·`s:^KS11`.
- 영어 기사 번역은 `tools/translate.mjs`(Claude API, `@anthropic-ai/sdk`)가 수집할 때 한다. 저장소 비밀값 `ANTHROPIC_API_KEY`가 있을 때만 돌고, 없으면 사이트가 브라우저 내장 번역을 권한다. 키는 대화에 적지 않고 사용자가 GitHub에 직접 넣는다. `tools/node_modules/`는 git에 올리지 않는다.
- 캘린더는 전 세계 일정을 세계 기준 레벨(3·2·1·휴장)로 보여 준다. 레벨 규칙은 `news/js/dict.js`의 `worldLevel`, 공급처·계산 규칙은 `tools/build-feed.mjs`의 일정 부분. 미국 CPI·고용보고서와 한국은행 금통위 날짜는 그 파일에 손으로 적어 둔 표(`BLS_FIXED`·`BOK_FIXED`)라 해마다 고친다.
- 미리보기: 저장소 폴더에서 서버를 띄우고 `http://localhost:8792/news/`.
