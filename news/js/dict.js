// ───────── 사전: 코인 이름, 뉴스 주제, 경제 일정 우리말 이름 ─────────
'use strict';
// 주요 코인: [기호, 우리말 이름, 다른 이름들…]. 모든 매체 기사에서 찾는다 (이름이 다른 낱말과 겹치지 않는 것만)
const COIN_SEED = [
  ['BTC', '비트코인', 'Bitcoin'], ['ETH', '이더리움', 'Ethereum', 'Ether'], ['XRP', '리플', '엑스알피', 'Ripple'], ['SOL', '솔라나', 'Solana'],
  ['BNB', '비앤비', '바이낸스코인'], ['DOGE', '도지코인', 'Dogecoin'], ['ADA', '에이다', '카르다노', 'Cardano'], ['TRX', '트론', 'Tron'],
  ['AVAX', '아발란체', 'Avalanche'], ['LINK', '체인링크', 'Chainlink'], ['DOT', '폴카닷', 'Polkadot'], ['SUI', '수이', 'Sui Network'], ['TON', '톤코인', 'Toncoin'],
  ['SHIB', '시바이누', 'Shiba Inu'], ['LTC', '라이트코인', 'Litecoin'], ['BCH', '비트코인캐시', 'Bitcoin Cash'], ['ETC', '이더리움클래식', 'Ethereum Classic'],
  ['XLM', '스텔라루멘'], ['HBAR', '헤데라', 'Hedera'], ['UNI', '유니스왑', 'Uniswap'], ['AAVE', '에이브', 'Aave'], ['NEAR', '니어프로토콜', 'NEAR Protocol'],
  ['APT', '앱토스', 'Aptos'], ['ARB', '아비트럼', 'Arbitrum'], ['OP', '옵티미즘'], ['ATOM', '코스모스'], ['FIL', '파일코인', 'Filecoin'],
  ['ICP', '인터넷컴퓨터', 'Internet Computer'], ['INJ', '인젝티브', 'Injective'], ['PEPE', '페페'], ['BONK', '봉크'], ['WIF', '도그위프햇', 'dogwifhat'],
  ['WLD', '월드코인', 'Worldcoin'], ['ONDO', '온도파이낸스', 'Ondo Finance'], ['RENDER', '렌더토큰'], ['SEI', '세이'], ['TIA', '셀레스티아', 'Celestia'],
  ['ENA', '에테나', 'Ethena'], ['HYPE', '하이퍼리퀴드', 'Hyperliquid'], ['KAIA', '카이아'], ['POL', '폴리곤', 'Polygon'], ['ALGO', '알고랜드', 'Algorand'],
  ['VET', '비체인', 'VeChain'], ['SAND', '샌드박스'], ['MANA', '디센트럴랜드', 'Decentraland'], ['AXS', '엑시인피니티', 'Axie Infinity'], ['EOS', '이오스'],
  ['XMR', '모네로', 'Monero'], ['ZEC', '지캐시', 'Zcash'], ['TRUMP', '오피셜트럼프', '트럼프코인'], ['JUP', '주피터 거래소'], ['PENGU', '펏지펭귄', 'Pudgy Penguins'],
  ['CRV', '커브파이낸스'], ['MKR', '메이커다오', 'MakerDAO'], ['LDO', '리도파이낸스', 'Lido'], ['STX', '스택스'], ['IMX', '이뮤터블엑스'],
  ['GRT', '더그래프'], ['THETA', '쎄타토큰'], ['FLOKI', '플로키'], ['PYTH', '피스네트워크'], ['JTO', '지토'], ['TAO', '비트텐서', 'Bittensor'],
  ['KAS', '카스파', 'Kaspa'], ['XTZ', '테조스', 'Tezos'], ['DASH', '대시코인'], ['NEO', '네오코인'], ['IOTA', '아이오타'], ['ZRO', '레이어제로', 'LayerZero'],
];
// 업비트 이름 가운데 다른 낱말과 겹쳐 잘못 잡히기 쉬운 것 (코인 매체 기사에서도 이름으로는 찾지 않는다)
const COIN_AMBIG = new Set(['가스', '스팀', '메탈', '플로우', '하이브', '스토리', '오션', '보라', '밀크', '썬', '퀀텀', '네오', '웨이브', '카바', '넴', '아크', '힙스', '골렘', '시빅', '블러',
  '옵저버', '무브먼트', '빅타임', '셀로', '아이큐', '온톨로지', '엔진', '스테이터스', '파워렛저', '헌트', '플레이댑', '아더', '리스크', '스트라티스', '엘프', '메타', '오르카', '매직', '마스크',
  '펀디엑스', '비트', '코박', '썸씽', '센트', '쓰레스홀드', '저스트', '오리진', '폴리매쉬', '아이오', '레이', '크레딧', '에이', '위믹스', '톤', '수이', '세이', '트론', '리플', '도지', '대시',
  '솔라', '피르마', '애니메', '소닉', '유에스디', '비체인', '웜홀', '주피터', '지토', '커브', '리도', '카이토', '이더', '레드스톤', '오미세고', '모카', '드리프트', '사인', '베라', '인저', '에테나']);
// 글자가 대문자 기호(BTC 등)로 보이지만 코인이 아닌 것
const SYM_BLOCK = new Set(['ETF', 'SEC', 'CEO', 'CFO', 'CTO', 'AI', 'USD', 'KRW', 'JPY', 'EUR', 'FOMC', 'CPI', 'PCE', 'PPI', 'GDP', 'IPO', 'NFT', 'DAO', 'TVL', 'APY', 'APR', 'CME', 'FBI', 'IMF', 'ECB', 'BOJ', 'FED',
  'US', 'UK', 'EU', 'IT', 'PC', 'TV', 'ONE', 'GAS', 'DEX', 'CEX', 'OTC', 'ATH', 'ATL', 'YOY', 'QOQ', 'MOM', 'PMI', 'ISM', 'WTI', 'OPEC', 'NYSE', 'BIS', 'FSB', 'CFTC', 'DOJ', 'IRS', 'GENIUS', 'ACT',
  'CBDC', 'RWA', 'DEFI', 'KYC', 'AML', 'API', 'APP', 'OK', 'VC', 'PE', 'MOU', 'ESG', 'ICO', 'STO', 'FTX', 'SBF', 'CZ', 'USDT', 'USDC', 'DAI', 'BUSD', 'FDUSD', 'TUSD', 'T', 'A', 'S', 'G', 'D', 'W', 'ID', 'IQ',
  'IO', 'ME', 'GO', 'UP', 'ON', 'IN', 'TO', 'AT', 'OF', 'OR', 'AND', 'THE', 'FOR', 'NEW', 'TOP', 'BIG', 'LOW', 'HIGH', 'OPEN', 'COS', 'KEY', 'FUN', 'HOT', 'WIN', 'MOVE', 'HOME', 'SUN', 'MASK', 'CAKE', 'RARE',
  'SUPER', 'CHESS', 'FORM', 'BEL', 'LAYER', 'SIGN', 'NOT', 'ACE', 'DATA', 'BLUR', 'SAFE', 'OG', 'CITY', 'BAR', 'PORTAL', 'MAGIC', 'GALA', 'FLOW', 'STORJ', 'TRUMP', 'BANK', 'BOT', 'WAL', 'TREE', 'HOLO', 'LINEA',
  'SPK', 'ERA', 'PROVE', 'NEWT', 'SAHARA', 'HAEDAL', 'INIT', 'KERNEL', 'PARTI', 'GUN', 'SHELL', 'RED', 'BIO', 'ANIME', 'VANA', 'ME', 'PNUT', 'ACT', 'COW', 'USUAL', 'THE', 'EIGEN', 'SCR', 'LUMIA', 'CATI', 'DOGS']);
// 뉴스 주제: [키, 이름, 찾는 식, 묶음, 범위]. 범위 'c' = 코인 기사에서만, 's' = 증시 기사에서만 찾는다 (없으면 모든 기사)
//   ('상장'은 코인에서는 거래소 상장, 증시에서는 공모주 이야기라 같은 낱말을 한쪽에서만 센다)
const TOPICS = [
  ['fed', '연준·금리', /연준|FOMC|파월|기준금리|금리 ?(인하|인상|동결)|\bFed\b|rate (cut|hike)|Powell|Federal Reserve/i, 'macro'],
  ['infl', '물가', /\bCPI\b|\bPCE\b|\bPPI\b|소비자물가|인플레|inflation/i, 'macro'],
  ['jobs', '고용', /고용 ?(지표|보고서|쇼크|둔화)|실업(률|수당)|비농업|nonfarm|payrolls?|jobless/i, 'macro'],
  ['tariff', '관세·무역', /관세|무역 ?(전쟁|협상|휴전|갈등|합의)|tariff|trade (war|deal|truce)/i, 'macro'],
  ['fx', '환율·달러', /환율|달러 ?(인덱스|강세|약세|화)|원\/달러|달러\/원|엔화|위안화/, 'macro'],
  ['bond', '국채', /국채|국고채|10년물|Treasury yield|채권 ?(금리|시장)/i, 'macro'],
  ['cmdty', '원자재', /금값|금 ?가격|국제유가|유가|\bWTI\b|브렌트|원유|gold price|crude oil/i, 'macro'],
  ['trump', '트럼프', /트럼프|Trump/i, 'policy'],
  ['reg', '규제', /\bSEC\b|CFTC|규제|법안|금융위|금감원|가상자산 ?(법|기본법|이용자)|디지털자산 ?기본법|소송|제재|regulat|lawsuit|sanction|legislation/i, 'policy'],
  ['etf', 'ETF', /ETF/, 'inst', 'c'],
  ['inst', '기관', /블랙록|BlackRock|스트래티지|마이크로스트래티지|MicroStrategy|그레이스케일|Grayscale|피델리티|Fidelity|기관 ?투자|비트코인 ?(매입|매수|보유량|트레저리)|treasury (company|firm)/i, 'inst', 'c'],
  ['stable', '스테이블코인', /스테이블코인|stablecoin|테더|\bUSDT\b|\bUSDC\b|서클|Tether|\bCircle\b/i, 'policy'],
  ['hack', '해킹·보안', /해킹|탈취|익스플로잇|exploit|\bhack|취약점|피싱|러그풀|rug pull|drained|양자 ?(컴퓨터|내성)/i, 'security'],
  ['listing', '상장·상폐', /상장|상폐|거래지원 ?(종료|개시)|유의종목|\blisting\b|delist|will list/i, 'exchange', 'c'],
  ['exch', '거래소', /업비트|빗썸|코인원|코빗|바이낸스|코인베이스|바이비트|Binance|Coinbase|Bybit|Upbit|Bithumb|\bOKX\b/i, 'exchange', 'c'],
  ['defi', '디파이', /디파이|\bDeFi\b|\bTVL\b|스테이킹|staking|\bDEX\b|유동성 ?풀|렌딩|토큰화|tokeniz|\bRWA\b/i, 'defi', 'c'],
  ['whale', '고래·청산', /고래|whale|청산|liquidat|미결제약정|open interest|펀딩비|funding rate|옵션 ?만기/i, 'flow', 'c'],
  ['mining', '채굴', /채굴|해시레이트|\bmining\b|\bminers?\b|hashrate|반감기|halving/i, 'flow', 'c'],
  ['earn', '실적', /실적|영업이익|순이익|매출액|어닝|컨센서스|가이던스|\bearnings\b|\brevenue\b|\bguidance\b|quarterly (results|profit)|\bEPS\b/i, 'earn', 's'],
  ['semi', '반도체', /반도체|메모리|\bHBM\b|파운드리|D램|낸드|semiconductor|chipmaker|\bchips?\b/i, 'semi', 's'],
  ['ev', '전기차·배터리', /2차전지|이차전지|배터리|양극재|전기차|\bEVs?\b|\bbatter(y|ies)\b|electric vehicle/i, 'ev', 's'],
  ['bio', '바이오', /바이오|제약|신약|임상|\bFDA\b|비만약|biotech|pharma|drugmaker|weight-loss drug/i, 'bio', 's'],
  ['supply', '수급', /외국인|순매수|순매도|공매도|수급|반대매매|신용잔고|개인 ?투자자|기관 ?(매수|매도)/, 'supply', 's'],
  ['ipo', 'IPO·공모', /\bIPO\b|공모주|공모가|수요예측|신규 ?상장|상장 ?(첫날|예비심사)|스팩|따따블|goes public|public offering/i, 'ipo', 's'],
  ['holder', '배당·주주환원', /배당|자사주|주주환원|밸류업|무상증자|유상증자|액면분할|\bbuybacks?\b|\bdividends?\b|stock split/i, 'holder', 's'],
  ['ai', 'AI', /\bAI\b|인공지능|엔비디아|Nvidia|오픈AI|OpenAI|앤트로픽|Anthropic/i, 'ai'],
  ['usstock', '미국 증시', /나스닥|S&P ?500|다우|뉴욕증시|월가|미 ?증시|미국 ?증시|Nasdaq|Wall Street|\bDow\b/i, 'stock'],
  ['krstock', '국내 증시', /코스피|코스닥|국내 ?증시|외국인 ?(순매수|순매도)|삼성전자|SK하이닉스|국민연금/, 'stock'],
];
// 뉴스 목록 위의 분류 단추
const NEWS_CATS = [['all', '전체'], ['macro', '거시·금리'], ['policy', '규제·정책'], ['earn', '실적'], ['semi', '반도체'], ['ai', 'AI'], ['ev', '전기차·배터리'], ['bio', '바이오'], ['supply', '수급'],
  ['ipo', 'IPO·공모'], ['holder', '배당·주주환원'], ['stock', '시황·주가'], ['btc', '비트코인'], ['eth', '이더리움'], ['alt', '알트코인'], ['inst', 'ETF·기관'], ['exchange', '거래소·상장'], ['security', '해킹·보안']];
// 기사 하나에 분류가 여럿이면 이 순서로 앞의 것을 대표로 보여 준다 (코인 기사는 코인 이름이 먼저)
const CAT_ORDER = ['earn', 'semi', 'ev', 'bio', 'ai', 'ipo', 'holder', 'supply', 'macro', 'policy', 'inst', 'exchange', 'security', 'stock'];
// 기사를 국내 증시 · 해외 증시 · 코인으로 나눌 때 보는 낱말 (제목 기준)
//   강한 낱말은 어디에 있든 해외로 본다. 약한 낱말(美·트럼프 등)은 제목 맨 앞에 있거나 다른 나라 이름과 같이 나올 때만 해외로 본다
//   ("○○, 美 진출 기대"처럼 국내 기업 기사에 美가 끼는 일이 많다). 국내 낱말이 같이 있으면 국내로 본다
const MK_US = /뉴욕증시|뉴욕 ?증시|월가|나스닥|다우|S&P|미 ?증시|미국 ?증시|유럽 ?증시|닛케이|항셍|상하이 ?(증시|종합)|중국 ?증시|일본 ?증시|해외 ?증시|서학개미|글로벌 ?(증시|마감)|국제유가|\bWTI\b|브렌트|\[뉴욕|\[글로벌|\[해외|\[美|\[개장전특징주\]|\[TODAY|美 ?(증시|특징주|국채|신규|소비|고용|물가|연준|당국|정부|의회|재무|상무|기업|반도체|기술주)/;
const MK_US_WEAK = /美|연준|파월|FOMC|트럼프|오픈AI|백악관/;
const MK_FOREIGN = /中|중국|日本|일본|유럽|\bEU\b|러시아|이란|대만|인도|독일|영국|프랑스|사우디|베트남|홍콩|싱가포르|이스라엘|우크라/;
const MK_KR = /코스피|코스닥|국내 ?증시|한국|韓|국내|원\/달러|원화|금융위|금감원|공정위|국세청|기재부|산업부|국토부|과기정통부|한은|한국은행|상장사|공시|동학개미|외국인|삼성|현대|카카오|네이버|셀트리온|한화|포스코|두산|롯데|신세계|쿠팡|\bLG|\bSK|\bKT\b|\bCJ\b|\bGS\b|\bK-?[가-힣]/;
const MK_KR_EN = /\b(Kospi|Kosdaq|South Korea|Korean|Seoul)\b/i;
const RE_STOCK_WORD = /증시|코스피|코스닥|나스닥|주가|주식|종목|상장사|특징주|상한가|하한가|S&P|다우|\bstocks?\b|\bshares\b|Nasdaq|\bDow\b|Wall Street|equit(y|ies)/i;
const RE_CRYPTO_WORD = /가상자산|가상화폐|암호화폐|코인|비트코인|이더리움|업비트|빗썸|바이낸스|바이비트|블록체인|\bcrypto|bitcoin|\bether(eum)?\b|stablecoin|blockchain|\btokens?\b/i;
// 증시·경제 매체 기사에서 대문자 기호만 보고 코인으로 봐도 되는 것. 나머지(SOL·OP·APT·STX 등)는 증시 기사에서 다른 뜻으로 자주 쓰여 코인 이야기일 때만 센다
const COIN_TICK_SAFE = new Set(['BTC', 'ETH', 'XRP', 'DOGE', 'SHIB', 'AVAX', 'BNB']);
// 비슷한 기사 묶기·트렌드 낱말 뽑기에서 빼는 낱말
const STOP = new Set(('기자 뉴스 종합 속보 단독 오늘 내일 어제 관련 위해 대한 통해 올해 지난 이번 것으로 전망 가능성 이유 이후 이전 가운데 따르면 밝혔다 말했다 전했다 있다 없다 한다 했다 된다 됐다 '
  + '대비 기준 현재 최근 이상 이하 정도 수준 규모 약 등 및 더 또 중 내 외 전 후 총 각 첫 새 왜 것 수 때 분 달러 만에 연속 사상 최고 최저 최대 급등 급락 상승 하락 돌파 붕괴 마감 출발 개장 '
  + '주간 일간 월간 분석 인터뷰 칼럼 사설 영상 포토 the a an of to in on for and or is are was were be by with at from as it its this that will has have new says said after over amid into '
  + 'how why what when who more than up down out off not no but can could may might would should just now today week year month '
  + '내년 올해 작년 지난해 내달 이달 이번주 다음주 연말 연초 오전 오후 하루 일주일 한달 개월 거래일 억원 조원 만원 만달러 억달러 조달러 퍼센트 포인트 가격 시장 투자 거래 코인 종목 주가 '
  + '발표 공개 출시 추진 진행 예정 계획 확대 강화 개시 지원 도입 검토 참여 체결 선정 기록 달성 유지 전환 대상 방안 결과 영향 상황 배경 가지 this these those their his her says say will be been '
  + '특징주 장중 장초반 장마감 개장전 마감시황 시황 브리핑 리포트 증권 증권가 목표가 목표주가 투자의견 상향 하향 매수 매도 중립 강세 약세 반등 급등세 급락세 오름세 내림세 신고가 신저가 전일 종가 '
  + '코스피 코스닥 증시 주식 국내 해외 미국 한국 글로벌 stock stocks shares market markets wall street investors here these could ahead amid '
  + 'monday tuesday wednesday thursday friday saturday sunday going heres whats').split(/\s+/));

// ───────── 경제 일정 이름 우리말로 ─────────
const CAL_TERMS = {
  'CPI': '소비자물가지수(CPI)', 'PPI': '생산자물가지수(PPI)', 'PCE Price Index': 'PCE 물가지수', 'GDP': 'GDP 성장률', 'GDP Price Index': 'GDP 물가지수',
  'Retail Sales': '소매판매', 'Unemployment Claims': '신규 실업수당 청구건수', 'Unemployment Rate': '실업률', 'Non-Farm Employment Change': '비농업 고용 변화',
  'ADP Non-Farm Employment Change': 'ADP 민간 고용 변화', 'ADP Weekly Employment Change': 'ADP 주간 고용 변화', 'Average Hourly Earnings': '시간당 평균 임금',
  'JOLTS Job Openings': 'JOLTS 구인건수', 'ISM Manufacturing PMI': 'ISM 제조업 PMI', 'ISM Services PMI': 'ISM 서비스업 PMI', 'ISM Manufacturing Prices': 'ISM 제조업 가격지수',
  'Manufacturing PMI': '제조업 PMI', 'Services PMI': '서비스업 PMI', 'Composite PMI': '합성 PMI', 'Federal Funds Rate': '기준금리 결정', 'FOMC Statement': 'FOMC 성명',
  'FOMC Press Conference': 'FOMC 기자회견', 'FOMC Meeting Minutes': 'FOMC 의사록', 'FOMC Economic Projections': 'FOMC 경제 전망', 'CB Consumer Confidence': 'CB 소비자신뢰지수',
  'UoM Consumer Sentiment': '미시간대 소비자심리지수', 'UoM Inflation Expectations': '미시간대 기대인플레이션', 'New Home Sales': '신규주택판매', 'Existing Home Sales': '기존주택판매',
  'Pending Home Sales': '잠정주택판매', 'Building Permits': '건축허가건수', 'Housing Starts': '주택착공건수', 'Durable Goods Orders': '내구재 수주', 'Factory Orders': '공장 수주',
  'Industrial Production': '산업생산', 'Capacity Utilization Rate': '설비가동률', 'Crude Oil Inventories': 'EIA 원유 재고', 'Natural Gas Storage': 'EIA 천연가스 재고',
  'API Weekly Statistical Bulletin': 'API 주간 원유 재고', 'Empire State Manufacturing Index': '엠파이어스테이트 제조업지수', 'Philly Fed Manufacturing Index': '필라델피아 연은 제조업지수',
  'Richmond Manufacturing Index': '리치먼드 연은 제조업지수', 'Chicago PMI': '시카고 PMI', 'Trade Balance': '무역수지', 'Goods Trade Balance': '상품 무역수지',
  'Wholesale Inventories': '도매재고', 'Business Inventories': '기업재고', 'Construction Spending': '건설지출', 'Import Prices': '수입물가', 'Personal Income': '개인소득',
  'Personal Spending': '개인소비지출', 'Employment Cost Index': '고용비용지수', 'Nonfarm Productivity': '비농업 생산성', 'Unit Labor Costs': '단위노동비용',
  'Challenger Job Cuts': '챌린저 감원 계획', 'Consumer Credit': '소비자신용', 'NFIB Small Business Index': 'NFIB 중소기업 낙관지수', 'Federal Budget Balance': '연방 재정수지',
  'TIC Long-Term Purchases': 'TIC 장기 증권 순매수', 'NAHB Housing Market Index': 'NAHB 주택시장지수', 'S&P/CS Composite-20 HPI': 'S&P 케이스-실러 주택가격', 'HPI': '주택가격지수',
  'Beige Book': '베이지북', 'Bank Holiday': '휴장', 'Wards Total Vehicle Sales': '자동차 판매', 'Current Account': '경상수지', 'Monetary Policy Statement': '통화정책 성명',
  'BOJ Policy Rate': '일본은행 기준금리', 'BOJ Outlook Report': '일본은행 전망 보고서', 'BOJ Press Conference': '일본은행 기자회견', 'Main Refinancing Rate': 'ECB 기준금리',
  'ECB Press Conference': 'ECB 기자회견', 'Official Bank Rate': '영란은행 기준금리', 'Cash Rate': '기준금리', 'Overnight Rate': '기준금리', '1-y Loan Prime Rate': '1년 대출우대금리(LPR)',
  '5-y Loan Prime Rate': '5년 대출우대금리(LPR)', 'Tokyo Core CPI': '도쿄 근원 CPI', 'National Core CPI': '전국 근원 CPI', 'Claimant Count Change': '실업수당 청구자 변화',
  'Employment Change': '고용 변화', 'Private Sector Credit': '민간 신용', 'Monetary Policy Meeting Minutes': '통화정책회의 의사록', 'Treasury Currency Report': '재무부 환율 보고서',
  'Consumer Confidence': '소비자신뢰지수', 'Leading Indicators': '경기선행지수', 'CB Leading Index': 'CB 경기선행지수', 'Money Supply': '통화량', 'M2 Money Supply': 'M2 통화량',
  'Foreign Direct Investment': '외국인 직접투자', 'Industrial Profits': '공업이익', 'Housing Price Index': '주택가격지수', 'Unemployment Change': '실업자 변화',
  'ZEW Economic Sentiment': 'ZEW 경기기대지수', 'ifo Business Climate': 'ifo 기업환경지수', 'Core Machinery Orders': '핵심 기계수주', 'Tankan Manufacturing Index': '단칸 제조업지수',
  'Household Spending': '가계지출', 'Trimmed Mean CPI': '절사평균 CPI', 'Median CPI': '중위 CPI', 'Common CPI': '공통 CPI', 'Ivey PMI': '아이비 PMI', 'KOF Economic Barometer': 'KOF 경기선행지수',
  'Net Lending to Individuals': '개인 순대출', 'Mortgage Approvals': '주택담보대출 승인', 'Nationwide HPI': '네이션와이드 주택가격', 'Halifax HPI': '핼리팩스 주택가격',
  'Public Sector Net Borrowing': '공공부문 순차입', 'SPPI': '서비스 생산자물가', 'Retail Sales ex Autos': '자동차 제외 소매판매', 'GDT Price Index': '낙농 가격지수',
  'SNB Policy Rate': '스위스중앙은행 기준금리', 'Official Cash Rate': '뉴질랜드 기준금리', 'BOC Rate Statement': '캐나다은행 금리 성명', 'RBA Rate Statement': '호주중앙은행 금리 성명', 'RBNZ Rate Statement': '뉴질랜드중앙은행 금리 성명',
  'MPC Official Bank Rate Votes': '영란은행 금리 표결', 'Monetary Policy Summary': '통화정책 요약', 'Monetary Policy Report': '통화정책 보고서', 'CPI Flash Estimate': 'CPI 속보치', 'Core CPI Flash Estimate': '근원 CPI 속보치',
  'Caixin Manufacturing PMI': '차이신 제조업 PMI', 'Caixin Services PMI': '차이신 서비스업 PMI', 'Non-Manufacturing PMI': '비제조업 PMI', 'New Loans': '신규 위안화 대출', 'USD-Denominated Trade Balance': '무역수지 (달러 기준)',
  'Fixed Asset Investment': '고정자산투자', 'Average Cash Earnings': '평균 현금급여', 'Bank Lending': '은행 대출', 'PPI Input': '생산자물가 (투입)', 'PPI Output': '생산자물가 (산출)', 'RPI': '소매물가지수',
  'GfK Consumer Confidence': 'GfK 소비자신뢰지수', 'Credit Card Spending': '신용카드 지출', 'German Buba Monthly Report': '독일 연방은행 월간 보고서', 'CBI Realized Sales': 'CBI 소매판매 실적', 'BOJ Core CPI': '일본은행 근원 CPI',
  'Business Investment': '기업투자', 'NHPI': '신규주택가격지수', 'UBS Economic Expectations': 'UBS 경기기대지수', 'BOC Summary of Deliberations': '캐나다은행 심의 요약', 'BOJ Summary of Opinions': '일본은행 주요 의견',
};
const CAL_PREFIX = [[/^Prelim /, '잠정 '], [/^Final /, '확정 '], [/^Flash /, '속보치 '], [/^Revised /, '수정 '], [/^Advance /, '속보치 '], [/^Core /, '근원 '],
  [/^German /, '독일 '], [/^French /, '프랑스 '], [/^Italian /, '이탈리아 '], [/^Spanish /, '스페인 ']];
const CAL_SUFFIX = [[/ m\/m$/, ' (전월 대비)'], [/ y\/y$/, ' (전년 대비)'], [/ q\/q$/, ' (전분기 대비)'], [/ 3m\/y$/, ' (3개월·전년 대비)'], [/ q\/y$/, ' (전년 동기 대비)'], [/ ytd\/y$/, ' (연초 이후·전년 대비)']];
const HOLIDAY_KO = { "Christmas Day": '성탄절', "New Year's Day": '새해 첫날', 'Birthday of Martin Luther King, Jr.': '마틴 루터 킹의 날', "President's Birthday": '대통령의 날', 'Memorial Day': '메모리얼 데이',
  'Juneteenth National Independence Day': '준틴스', 'Independence Day': '독립기념일', 'Labor Day': '노동절', 'Columbus Day': '콜럼버스의 날', 'Veterans Day': '재향군인의 날', 'Thanksgiving Day': '추수감사절' };
const ROLE_KO = [[/Vice Chair for Supervision /, '금융감독 부의장 '], [/Vice Chair /, '부의장 '], [/Chair /, '의장 '], [/Governor /, '이사 '], [/President /, '총재 ']];
const MONTH_EN = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
function calTitle(e) {
  let s = e.title || '';
  if (e.src === 'fed') {
    let m;
    if (s === 'FOMC Meeting') return 'FOMC 회의 (금리 결정)';
    if (s === 'FOMC Press Conference') return 'FOMC 기자회견';
    if (s === 'FOMC Minutes') return 'FOMC 의사록';
    if (/^Beige Book/.test(s)) return '베이지북';
    if ((m = /^Holiday - (.+)$/.exec(s))) return '휴일 — ' + (HOLIDAY_KO[m[1]] || m[1]);
    if ((m = /^(Speech|Testimony|Panel Discussion|Discussion|Conversation|Remarks|Opening Remarks|Welcoming Remarks|Fireside Chat|Moderated Discussion) - (.+)$/i.exec(s))) {
      let who = m[2];
      for (const [re, ko] of ROLE_KO) if (re.test(who)) { who = who.replace(re, '') + ' ' + ko.trim(); break; }
      return ({ speech: '연설', testimony: '의회 증언' }[m[1].toLowerCase()] || '대담') + ' — ' + who;
    }
    if (/^G\.17/.test(s)) return '산업생산·설비가동률';
    if (/^G\.19/.test(s)) return '소비자신용';
    return s;
  }
  if (e.src === 'bea') {
    const per = t => t.replace(/(\d)(?:st|nd|rd|th) Quarter(?: and Year)? (\d{4})/, (_, q, y) => `${y}년 ${q}분기`).replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/, (_, mo) => MONTH_EN[mo] + '월')
      .replace('(Advance Estimate)', '(속보치)').replace('(Second Estimate)', '(잠정치)').replace('(Third Estimate)', '(확정치)');
    if (/^Gross Domestic Product|^GDP \(/.test(s)) return per(s.replace(/^Gross Domestic Product(?: by Industry)?,?\s*/, 'GDP ').replace(/^GDP \(/, 'GDP (').replace(/,.*$/, m => /Estimate/.test(m) ? '' : m)).replace(/\s+/g, ' ').slice(0, 60);
    if (/^Personal Income and Outlays/.test(s)) return per(s.replace('Personal Income and Outlays,', '개인소득·지출 (PCE 물가),'));
    if (/International Trade in Goods and Services/.test(s)) return per(s.replace(/U\.S\. International Trade in Goods and Services,?/, '무역수지 (상품·서비스)'));
    if (/^Advance Economic Indicators/.test(s)) return per(s.replace('Advance Economic Indicators,', '상품 무역·재고 속보,'));
    return per(s);
  }
  let m;
  if ((m = /^FOMC Member (.+) Speaks$/.exec(s))) return `FOMC 위원 ${m[1]} 연설`;
  if ((m = /^Fed Chair (.+) Speaks$/.exec(s))) return `연준 의장 ${m[1]} 연설`;
  if ((m = /^Fed Chair (.+) Testifies$/.exec(s))) return `연준 의장 ${m[1]} 의회 증언`;
  if ((m = /^(.+?) (Gov|President|Chair) (.+) Speaks$/.exec(s))) return `${m[1]} ${{ Gov: '총재', President: '총재', Chair: '의장' }[m[2]]} ${m[3]} 연설`;
  if ((m = /^President (.+) Speaks$/.exec(s))) return `${m[1]} 대통령 연설`;
  if ((m = /^(.+) Speaks$/.exec(s))) return `${m[1]} 연설`;
  if ((m = /^(.+) Testifies$/.exec(s))) return `${m[1]} 의회 증언`;
  if ((m = /^(\d+)-([ym]) Bond Auction$/.exec(s))) return `${m[1]}${m[2] === 'y' ? '년' : '개월'}물 국채 입찰`;
  let pre = '', suf = '';
  for (let k = 0; k < 3; k++) { let hit = false; for (const [re, ko] of CAL_PREFIX) if (re.test(s) && !CAL_TERMS[s]) { s = s.replace(re, ''); pre += ko; hit = true; break; } if (!hit) break; }
  for (const [re, ko] of CAL_SUFFIX) if (re.test(s)) { s = s.replace(re, ''); suf = ko; break; }
  if (CAL_TERMS[s]) return pre + CAL_TERMS[s] + suf;
  return e.title;
}
const COUNTRY = { US: ['미국', '🇺🇸'], EU: ['유로존', '🇪🇺'], GB: ['영국', '🇬🇧'], JP: ['일본', '🇯🇵'], CN: ['중국', '🇨🇳'], AU: ['호주', '🇦🇺'], NZ: ['뉴질랜드', '🇳🇿'], CA: ['캐나다', '🇨🇦'], CH: ['스위스', '🇨🇭'], KR: ['한국', '🇰🇷'], XC: ['코인', ''], ALL: ['세계', '🌐'] };

// ───────── 일정의 레벨: 세계 시장에 미치는 크기로 매긴 중요도 ─────────
const CAL_LEVELS = { 3: ['레벨 3', '세계 시장을 움직이는 일정'], 2: ['레벨 2', '주요 일정'], 1: ['레벨 1', '참고 일정'], 0: ['휴장', '장이 쉬는 날'] };
// 캘린더의 지역 단추. 유럽 = 유로존·영국·스위스, 기타 = 호주·캐나다·뉴질랜드·코인·세계 공통
const CAL_REGIONS = [['ALL', '전 세계'], ['US', '미국'], ['KR', '한국'], ['CN', '중국'], ['JP', '일본'], ['EUR', '유럽'], ['ETC', '기타·코인']];
const CAL_REGION_OF = { US: 'US', KR: 'KR', CN: 'CN', JP: 'JP', EU: 'EUR', GB: 'EUR', CH: 'EUR' };
const calRegion = c => CAL_REGION_OF[c] || 'ETC';
// 주간 지표 자료(src 'ff')의 중요도는 '그 나라 통화 기준'이라 세계 기준으로 다시 매긴다:
//   미국: 금리 결정·CPI·고용·PCE·GDP 속보치만 레벨 3, 나머지 '높음'은 레벨 2
//   유로존·일본·중국: 금리 결정(과 중국 GDP)만 레벨 3, 나머지 '높음'은 레벨 2
//   영국: '높음'은 레벨 2 / 호주·캐나다·스위스·뉴질랜드: 금리 결정만 레벨 2 / 그 밖은 레벨 1
// 다른 공급처(중앙은행 공식 일정·규칙으로 계산한 일정)는 수집할 때 이미 세계 기준으로 적어 둔 값(imp)을 쓴다
const WL_US3 = /^(Federal Funds Rate|FOMC Statement|FOMC Press Conference|FOMC Economic Projections|CPI [my]\/[my]|Core CPI m\/m|Non-Farm Employment Change|Unemployment Rate|Core PCE Price Index m\/m|Advance GDP q\/q)$|^Fed Chair \S+ Testifies$/;
const WL_RATE = /^(Main Refinancing Rate|Monetary Policy Statement|ECB Press Conference|BOJ Policy Rate|BOJ Press Conference|BOJ Outlook Report|Official Bank Rate|Cash Rate|Overnight Rate|SNB Policy Rate|Official Cash Rate|RBA Rate Statement|BOC Rate Statement|RBNZ Rate Statement|1-y Loan Prime Rate|5-y Loan Prime Rate|(RBA|BOC|RBNZ|SNB) Press Conference)$/;
function worldLevel(e) {
  if (e.hol) return 0;
  if (e.src !== 'ff') return clamp(e.imp || 1, 1, 3);
  const t = e.title || '', hi = e.imp >= 3;
  if (e.c === 'US') return hi ? (WL_US3.test(t) ? 3 : 2) : 1;
  if (e.c === 'EU' || e.c === 'JP' || e.c === 'CN') return WL_RATE.test(t) ? (hi ? 3 : 2) : hi ? (e.c === 'CN' && /^GDP/.test(t) ? 3 : 2) : 1;
  if (e.c === 'GB') return hi ? 2 : 1;
  return hi && WL_RATE.test(t) ? 2 : 1;
}
Object.assign(MB, { calTitle, worldLevel, calRegion });
