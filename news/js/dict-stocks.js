// ───────── 주식 종목 목록 (미국·한국) ─────────
// [Yahoo 기호, 우리말 이름, 업종, 주식 수(대략), 다른 이름들…]
//  · 주식 수는 미국 = 십억 주, 한국 = 백만 주. 마켓맵에서 칸 크기(주식 수 × 현재가)와 "큰 종목순" 줄 세우기에만 쓰는 어림값이라
//    시가총액 숫자로 보여 주지는 않는다. 0이면 마켓맵에서 뺀다 (ETF, 주식 수를 모르는 종목)
//  · 다른 이름은 뉴스 제목에서 종목을 찾을 때 쓴다. 영어 이름은 대소문자를 가려 찾는다 (Apple은 찾고 apple은 지나친다)
'use strict';
const SECTORS = { semi: '반도체', tech: '기술·소프트웨어', comm: '커뮤니케이션', disc: '경기소비재', stap: '필수소비재', fin: '금융', health: '헬스케어', ind: '산업재·방산', energy: '에너지·전력',
  crypto: '코인 관련주', batt: '2차전지', auto: '자동차', bio: '바이오', net: '인터넷·게임', ship: '조선·방산·원전', mat: '소재·지주·기타', elec: 'IT·통신', ent: '엔터', etf: 'ETF', index: '지수' };
const SECTOR_COLOR = { semi: '#4c7dff', tech: '#8a7bff', comm: '#22b8cf', disc: '#f08c3a', stap: '#5bb974', fin: '#c2a633', health: '#e5484d', ind: '#7c8aa5', energy: '#f7a600', crypto: '#f0b90b',
  batt: '#12a594', auto: '#3aa0f0', bio: '#e5484d', net: '#22b8cf', ship: '#7c8aa5', mat: '#b08968', elec: '#8a7bff', ent: '#eb40b5', etf: '#787b86', index: '#787b86' };
const US_STOCKS = [
  ['NVDA', '엔비디아', 'semi', 24.4, 'Nvidia'], ['AVGO', '브로드컴', 'semi', 4.7, 'Broadcom'], ['AMD', 'AMD', 'semi', 1.63, 'Advanced Micro Devices'], ['TSM', 'TSMC', 'semi', 5.19, 'Taiwan Semiconductor'],
  ['MU', '마이크론', 'semi', 1.12, 'Micron'], ['INTC', '인텔', 'semi', 4.4, 'Intel'], ['QCOM', '퀄컴', 'semi', 1.1, 'Qualcomm'], ['ARM', 'ARM', 'semi', 1.05, 'Arm Holdings'],
  ['TXN', '텍사스인스트루먼트', 'semi', 0.91, 'Texas Instruments'], ['AMAT', '어플라이드머티어리얼즈', 'semi', 0.8, 'Applied Materials'], ['LRCX', '램리서치', 'semi', 1.27, 'Lam Research'],
  ['ASML', 'ASML', 'semi', 0.39], ['SMCI', '슈퍼마이크로', 'semi', 0.6, 'Super Micro', 'Supermicro', '슈퍼마이크로컴퓨터'], ['MRVL', '마벨', 'semi', 0.86, 'Marvell'],
  ['AAPL', '애플', 'tech', 14.8, 'Apple'], ['MSFT', '마이크로소프트', 'tech', 7.43, 'Microsoft'], ['ORCL', '오라클', 'tech', 2.85, 'Oracle'], ['CRM', '세일즈포스', 'tech', 0.95, 'Salesforce'],
  ['ADBE', '어도비', 'tech', 0.42, 'Adobe'], ['PLTR', '팔란티어', 'tech', 2.37, 'Palantir'], ['NOW', '서비스나우', 'tech', 1.04, 'ServiceNow'], ['IBM', 'IBM', 'tech', 0.93], ['CSCO', '시스코', 'tech', 3.95, 'Cisco'],
  ['PANW', '팔로알토네트웍스', 'tech', 0.68, 'Palo Alto Networks', '팔로알토'], ['CRWD', '크라우드스트라이크', 'tech', 0.25, 'CrowdStrike'], ['SNOW', '스노우플레이크', 'tech', 0.34, 'Snowflake'],
  ['DELL', '델 테크놀로지스', 'tech', 0.68, 'Dell Technologies', 'Dell'], ['IONQ', '아이온큐', 'tech', 0.33, 'IonQ'], ['APP', '앱러빈', 'tech', 0.34, 'AppLovin'], ['ANT', '앤트로픽', 'tech', 0, 'Anthropic'],
  ['GOOGL', '알파벳(구글)', 'comm', 12.1, 'Alphabet', 'Google', '알파벳', '구글'], ['META', '메타', 'comm', 2.52, 'Meta Platforms', 'Meta', '메타플랫폼스'], ['NFLX', '넷플릭스', 'comm', 4.24, 'Netflix'],
  ['DIS', '디즈니', 'comm', 1.8, 'Disney'], ['TMUS', 'T모바일', 'comm', 1.12, 'T-Mobile'], ['VZ', '버라이즌', 'comm', 4.2, 'Verizon'], ['RBLX', '로블록스', 'comm', 0.7, 'Roblox'], ['RDDT', '레딧', 'comm', 0.19, 'Reddit'],
  ['AMZN', '아마존', 'disc', 10.7, 'Amazon'], ['TSLA', '테슬라', 'disc', 3.3, 'Tesla'], ['HD', '홈디포', 'disc', 0.995, 'Home Depot'], ['MCD', '맥도날드', 'disc', 0.714, "McDonald's"], ['NKE', '나이키', 'disc', 1.48, 'Nike'],
  ['SBUX', '스타벅스', 'disc', 1.14, 'Starbucks'], ['UBER', '우버', 'disc', 2.08, 'Uber'], ['BABA', '알리바바', 'disc', 2.3, 'Alibaba'], ['SHOP', '쇼피파이', 'disc', 1.3, 'Shopify'], ['ABNB', '에어비앤비', 'disc', 0.61, 'Airbnb'],
  ['RIVN', '리비안', 'disc', 1.2, 'Rivian'], ['CPNG', '쿠팡', 'disc', 1.82, 'Coupang'],
  ['WMT', '월마트', 'stap', 7.97, 'Walmart'], ['COST', '코스트코', 'stap', 0.443, 'Costco'], ['KO', '코카콜라', 'stap', 4.3, 'Coca-Cola'], ['PEP', '펩시코', 'stap', 1.37, 'PepsiCo'], ['PG', 'P&G', 'stap', 2.34, 'Procter & Gamble'],
  ['BRK-B', '버크셔 해서웨이', 'fin', 2.157, 'Berkshire Hathaway', '버크셔해서웨이', '버크셔'], ['JPM', 'JP모건', 'fin', 2.72, 'JPMorgan', 'JP모간'], ['V', '비자', 'fin', 1.93], ['MA', '마스터카드', 'fin', 0.9, 'Mastercard'],
  ['BAC', '뱅크오브아메리카', 'fin', 7.4, 'Bank of America'], ['WFC', '웰스파고', 'fin', 3.2, 'Wells Fargo'], ['GS', '골드만삭스', 'fin', 0.3, 'Goldman Sachs'], ['MS', '모건스탠리', 'fin', 1.6, 'Morgan Stanley'],
  ['C', '씨티그룹', 'fin', 1.84, 'Citigroup'], ['AXP', '아메리칸 익스프레스', 'fin', 0.69, 'American Express'], ['BLK', '블랙록', 'fin', 0.155, 'BlackRock'], ['HOOD', '로빈후드', 'fin', 0.9, 'Robinhood'],
  ['PYPL', '페이팔', 'fin', 0.94, 'PayPal'], ['SOFI', '소파이', 'fin', 1.2, 'SoFi'],
  ['LLY', '일라이 릴리', 'health', 0.95, 'Eli Lilly', '일라이릴리'], ['UNH', '유나이티드헬스', 'health', 0.906, 'UnitedHealth'], ['JNJ', '존슨앤드존슨', 'health', 2.41, 'Johnson & Johnson', '존슨앤존슨'],
  ['ABBV', '애브비', 'health', 1.77, 'AbbVie'], ['MRK', '머크', 'health', 2.5, 'Merck'], ['PFE', '화이자', 'health', 5.7, 'Pfizer'], ['NVO', '노보 노디스크', 'health', 4.44, 'Novo Nordisk', '노보노디스크'],
  ['AMGN', '암젠', 'health', 0.538, 'Amgen'], ['ISRG', '인튜이티브 서지컬', 'health', 0.358, 'Intuitive Surgical'],
  ['GE', 'GE 에어로스페이스', 'ind', 1.06, 'GE Aerospace'], ['CAT', '캐터필러', 'ind', 0.47, 'Caterpillar'], ['BA', '보잉', 'ind', 0.76, 'Boeing'], ['RTX', 'RTX', 'ind', 1.34, 'Raytheon'],
  ['LMT', '록히드마틴', 'ind', 0.233, 'Lockheed Martin'], ['GEV', 'GE 버노바', 'ind', 0.272, 'GE Vernova'], ['RKLB', '로켓랩', 'ind', 0.48, 'Rocket Lab'], ['SPCX', '스페이스X', 'ind', 0, 'SpaceX'],
  ['XOM', '엑슨모빌', 'energy', 4.26, 'Exxon Mobil', 'ExxonMobil'], ['CVX', '셰브론', 'energy', 2.0, 'Chevron'], ['OXY', '옥시덴털', 'energy', 0.98, 'Occidental'],
  ['CEG', '컨스텔레이션 에너지', 'energy', 0.313, 'Constellation Energy'], ['VST', '비스트라', 'energy', 0.34, 'Vistra'], ['OKLO', '오클로', 'energy', 0.15, 'Oklo'],
  ['MSTR', '스트래티지', 'crypto', 0.29, 'MicroStrategy', '마이크로스트래티지'], ['COIN', '코인베이스', 'crypto', 0.27, 'Coinbase'], ['MARA', '마라 홀딩스', 'crypto', 0.35, 'MARA Holdings', 'Marathon Digital'],
  ['RIOT', '라이엇 플랫폼스', 'crypto', 0.37, 'Riot Platforms'], ['CRCL', '서클', 'crypto', 0.23, 'Circle Internet'], ['IREN', '아이렌', 'crypto', 0.27], ['BMNR', '비트마인', 'crypto', 0.3, 'BitMine'],
  ['SPY', 'S&P 500 ETF (SPY)', 'etf', 0], ['QQQ', '나스닥 100 ETF (QQQ)', 'etf', 0], ['VOO', 'S&P 500 ETF (VOO)', 'etf', 0], ['TQQQ', '나스닥 100 3배 ETF', 'etf', 0], ['SQQQ', '나스닥 100 -3배 ETF', 'etf', 0],
  ['SOXL', '반도체 3배 ETF', 'etf', 0], ['SOXS', '반도체 -3배 ETF', 'etf', 0], ['IWM', '러셀 2000 ETF', 'etf', 0], ['DIA', '다우 ETF', 'etf', 0], ['GLD', '금 ETF', 'etf', 0], ['TLT', '미 장기채 ETF', 'etf', 0],
  ['SCHD', '슈왑 배당 ETF', 'etf', 0], ['IBIT', '블랙록 비트코인 ETF', 'etf', 0],
];
const KR_STOCKS = [
  ['005930.KS', '삼성전자', 'semi', 5920, '삼전', 'Samsung Electronics'], ['000660.KS', 'SK하이닉스', 'semi', 728, '하이닉스', 'SK Hynix', 'SK hynix'], ['042700.KS', '한미반도체', 'semi', 95.3], ['058470.KQ', '리노공업', 'semi', 76.2],
  ['039030.KQ', '이오테크닉스', 'semi', 12.3], ['240810.KQ', '원익IPS', 'semi', 49.1], ['357780.KQ', '솔브레인', 'semi', 7.78],
  ['373220.KS', 'LG에너지솔루션', 'batt', 234, 'LG엔솔', 'LG Energy Solution'], ['006400.KS', '삼성SDI', 'batt', 80.6, 'Samsung SDI'], ['051910.KS', 'LG화학', 'batt', 70.6, 'LG Chem'], ['003670.KS', '포스코퓨처엠', 'batt', 88.9],
  ['247540.KQ', '에코프로비엠', 'batt', 97.8], ['086520.KQ', '에코프로', 'batt', 135.8], ['096770.KS', 'SK이노베이션', 'batt', 151, 'SK Innovation'],
  ['005380.KS', '현대차', 'auto', 204.8, '현대자동차', 'Hyundai Motor'], ['000270.KS', '기아', 'auto', 393.6, 'Kia'], ['012330.KS', '현대모비스', 'auto', 91, 'Hyundai Mobis'],
  ['207940.KS', '삼성바이오로직스', 'bio', 71.2, '삼성바이오', 'Samsung Biologics'], ['068270.KS', '셀트리온', 'bio', 230, 'Celltrion'], ['196170.KQ', '알테오젠', 'bio', 53.5], ['028300.KQ', 'HLB', 'bio', 131], ['145020.KQ', '휴젤', 'bio', 12.1], ['214150.KQ', '클래시스', 'bio', 65.5],
  ['035420.KS', 'NAVER', 'net', 156.9, '네이버', 'Naver'], ['035720.KS', '카카오', 'net', 442, 'Kakao'], ['259960.KS', '크래프톤', 'net', 47.9, 'Krafton'], ['251270.KS', '넷마블', 'net', 86], ['036570.KS', '엔씨소프트', 'net', 21.5, 'NCSoft'],
  ['263750.KQ', '펄어비스', 'net', 64.2], ['293490.KQ', '카카오게임즈', 'net', 82.9],
  ['105560.KS', 'KB금융', 'fin', 375, 'KB Financial'], ['055550.KS', '신한지주', 'fin', 485, '신한금융', 'Shinhan Financial'], ['086790.KS', '하나금융지주', 'fin', 284, '하나금융'], ['316140.KS', '우리금융지주', 'fin', 742, '우리금융'],
  ['032830.KS', '삼성생명', 'fin', 200], ['000810.KS', '삼성화재', 'fin', 46], ['323410.KS', '카카오뱅크', 'fin', 477], ['377300.KS', '카카오페이', 'fin', 134.8],
  ['012450.KS', '한화에어로스페이스', 'ship', 51.6, '한화에어로', 'Hanwha Aerospace'], ['329180.KS', 'HD현대중공업', 'ship', 88.8, 'HD Hyundai Heavy'], ['009540.KS', 'HD한국조선해양', 'ship', 70.8], ['042660.KS', '한화오션', 'ship', 306.4, 'Hanwha Ocean'],
  ['047810.KS', '한국항공우주', 'ship', 97.5, 'KAI'], ['064350.KS', '현대로템', 'ship', 109.1, 'Hyundai Rotem'], ['034020.KS', '두산에너빌리티', 'ship', 640.6, 'Doosan Enerbility'],
  ['005490.KS', 'POSCO홀딩스', 'mat', 80.9, '포스코홀딩스', 'POSCO Holdings'], ['010130.KS', '고려아연', 'mat', 20.3, 'Korea Zinc'], ['028260.KS', '삼성물산', 'mat', 170], ['011200.KS', 'HMM', 'mat', 1025], ['003550.KS', 'LG', 'mat', 157],
  ['034730.KS', 'SK', 'mat', 72.5], ['010950.KS', 'S-Oil', 'mat', 112.6, '에쓰오일'], ['015760.KS', '한국전력', 'mat', 642, '한전', 'KEPCO'],
  ['066570.KS', 'LG전자', 'elec', 163.6, 'LG Electronics'], ['009150.KS', '삼성전기', 'elec', 74.7], ['018260.KS', '삼성에스디에스', 'elec', 77.4, '삼성SDS'], ['017670.KS', 'SK텔레콤', 'elec', 214.8, 'SKT', 'SK Telecom'],
  ['030200.KS', 'KT', 'elec', 252], ['033780.KS', 'KT&G', 'elec', 110],
  ['352820.KS', '하이브', 'ent', 41.65, 'HYBE'], ['041510.KQ', '에스엠', 'ent', 22.9, 'SM엔터'], ['035900.KQ', 'JYP Ent.', 'ent', 35.5, 'JYP엔터', 'JYP'], ['122870.KQ', '와이지엔터테인먼트', 'ent', 18.7, 'YG엔터', '와이지엔터'],
  ['069500.KS', 'KODEX 200', 'etf', 0], ['122630.KS', 'KODEX 레버리지', 'etf', 0], ['114800.KS', 'KODEX 인버스', 'etf', 0], ['252670.KS', 'KODEX 200선물인버스2X', 'etf', 0],
  ['229200.KS', 'KODEX 코스닥150', 'etf', 0], ['233740.KS', 'KODEX 코스닥150레버리지', 'etf', 0], ['360750.KS', 'TIGER 미국S&P500', 'etf', 0], ['133690.KS', 'TIGER 미국나스닥100', 'etf', 0],
];
// 뉴스 제목에서 이름으로는 찾지 않는 것 (다른 뜻으로 더 자주 쓰이는 낱말). 검색에서는 찾는다
const STOCK_NOTAG = new Set(['LG', 'SK', 'KT', 'HMM', 'RTX', '비자', '머크']);
// 이름 바로 뒤에 이 글자가 오면 다른 낱말이다 (하이브리드, 스트래티지스트, 현대차증권)
const STOCK_NOT_AFTER = { '하이브': '리드', '스트래티지': '스트', '현대차': '증권', '에스엠': '[가-힣]', '카카오': '톡' };
// 기사에서 대문자 기호만 보고 종목으로 봐도 되는 것 (흔한 낱말과 겹치지 않는 기호)
const STOCK_TICKER_OK = new Set(['NVDA', 'AVGO', 'TSM', 'INTC', 'QCOM', 'AAPL', 'MSFT', 'ORCL', 'PLTR', 'GOOGL', 'META', 'NFLX', 'AMZN', 'TSLA', 'MSTR', 'COIN', 'SMCI', 'JPM', 'IONQ', 'HOOD', 'CRWD', 'PANW',
  'SPY', 'QQQ', 'TQQQ', 'SQQQ', 'SOXL', 'SOXS', 'IBIT', 'MARA', 'RIOT', 'CRCL', 'RKLB', 'OKLO', 'BMNR', 'UNH', 'LLY', 'XOM', 'CVX', 'WMT', 'BABA', 'RIVN', 'SOFI', 'PYPL', 'RBLX', 'RDDT', 'CPNG', 'SPCX', 'SCHD']);
// 코인 매체 기사에서도 찾는 종목 (코인 관련주와 초대형주). 나머지는 증시 매체 기사에서만 찾는다 (오라클처럼 코인 쪽에서 다른 뜻으로 쓰는 이름이 있다)
const STOCK_IN_COIN_NEWS = new Set(['NVDA', 'TSLA', 'AAPL', 'MSFT', 'GOOGL', 'META', 'AMZN', 'BLK', 'HOOD', 'PYPL', 'SOFI', 'IBIT', 'JPM', 'GS', 'MS', 'ANT', 'SPCX']);
