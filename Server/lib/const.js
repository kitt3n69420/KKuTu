/**
 * Rule the words! KKuTu Online
 * Copyright (C) 2017 JJoriping(op@jjo.kr)
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * 
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * 
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <http://www.gnu.org/licenses/>.
 */

var GLOBAL = require("./sub/global.json");

exports.KKUTU_MAX = 400;
exports.MAIN_PORTS = GLOBAL.MAIN_PORTS;
exports.TEST_PORT = 4040;
exports.SPAM_CLEAR_DELAY = 1600;
exports.SPAM_ADD_DELAY = 750;
exports.SPAM_LIMIT = 7;
exports.BLOCKED_LENGTH = 10000;
exports.KICK_BY_SPAM = 9;
exports.MAX_OBSERVER = 8;
exports.JAMSU_WARN_TIME = 600000; // 모두 잠수: 10분 뒤 첫 경고 → 4분 뒤 1분 경고 → 1분 뒤 폭파 (총 15분)
exports.JAMSU_WARN2_TIME = 240000;
exports.JAMSU_BOOM_TIME = 60000;
exports.LOBBY_AFK_WARN_TIME = 30 * 60 * 1000 - 30 * 1000; // 로비 잠수 경고: 2시간 59분 30초
exports.LOBBY_AFK_KICK_TIME = 30000;    // 경고 후 30초 안에 응답 없으면 추방
exports.TESTER = GLOBAL.ADMIN.concat([
	"Input tester id here"
]);
exports.JAMSU_DELAY_WARN = 20000; //방장 잠수: 모두 준비 20초 뒤 경고 → 10초 뒤 자동 시작 (총 30초)
exports.JAMSU_DELAY_ACTION = 10000;
exports.IS_SECURED = GLOBAL.IS_SECURED;
exports.SSL_OPTIONS = GLOBAL.SSL_OPTIONS;
exports.WAF = GLOBAL.WAF;
exports.MASTER_PORTS = GLOBAL.MASTER_PORTS;
exports.ROOM_PORTS = GLOBAL.ROOM_PORTS;
// 크레이지 믹스(XCT·XCM·XCB): global.json의 CRAZY_MIX_ENABLED가 true일 때만 모드 목록·장르에 보이고 방을 만들 수 있음 (키가 없으면 숨김)
exports.CRAZY_MIX_ENABLED = GLOBAL.CRAZY_MIX_ENABLED === true;
exports.OPTIONS = {
	'man': { name: "Manner" },        //매너: 한 방 단어 금지
	'gen': { name: "Gentle" },        //젠틀: 남은 단어 5개 미만이면 금지
	'shi': { name: "Shield" },        //실드: 한 방 단어만 금지
	'etq': { name: "Etiquette" },     //에티켓: 어인정 비활성 기준 매너
	'ext': { name: "Injeong" },       //인정: 우리말샘 및 특수 단어 인정
	'mis': { name: "Mission" },       //미션: 특정 글자를 쓰면 보너스 점수
	'eam': { name: "EasyMission" },   //이지미션: 미션 판정을 널널하게
	'rdm': { name: "RndMission" },    //랜덤미션: 미션이 턴마다 바뀜
	'mpl': { name: "MissionPlus" },   //미션플러스: 다양한 글자가 미션으로
	'loa': { name: "Loanword" },      //외래어 금지: ㅈㄱㄴ
	'prv': { name: "Proverb" },       //속담: ㅈㄱㄴ
	'str': { name: "Strict" },        //깐깐: 일반어 명사만
	'k32': { name: "Sami" },          //삼이: 3232 쿵쿵따
	'k22': { name: "Twotwo" },        //둘둘, 넷넷, 사삼: 비슷함
	'k44': { name: "Fourfour" },
	'k43': { name: "Fourthree" },
	'kch': { name: "Change" },
	'no2': { name: "No2" },           //2글자 금지: ㅈㄱㄴ
	'unk': { name: "Unknown" },       //언노운 워드: 없는 단어만 쓰기
	'big': { name: "Big" },           //큰 보드: 솎솎 글자수가 2배가 됨
	'trp': { name: "Triple" },        //트리플: 주제 3개를 동시에 씀
	'one': { name: "One" },           //원찬스: 한번 틀리면 끝
	'mir': { name: "Mirror" },        //력입 로꾸거 를어단 :러미\\
	'ret': { name: "Return" },        //리턴: 쓴 단어 재사용 가능
	'mid': { name: "Middle" },        //미들잇기: 단어의 가운데 글자로 이음
	'sch': { name: "Second" },
	'jre': { name: "JaExpand" },  // 일본어 문자잇기: 작은 가나 처리를 제거(기본) 대신 확대로 전환
	'jdk': { name: "JaDakuten" }, // 일본어 문자잇기: 청음/탁음/반탁음 상호 교체 허용
	'vow': { name: "Vowel" },
	'lng': { name: "Long" },
	'ln2': { name: "Length2" }, // 한타대용
	'ln3': { name: "Length3" }, // 영쿵따, 훈민정음용
	'ln4': { name: "Length4" },
	'ln5': { name: "Length5" },
	'ln6': { name: "Length6" },
	'ln7': { name: "Length7" },   //3, 4, 6, 7글자는 영어 쿵쿵따에 쓸 예정
	'unl': { name: "Unlimited" },
	'sur': { name: "Survival" },
	'fdu': { name: "FreeDueum" },
	'ndu': { name: "NoDueum" },
	'rdu': { name: "RobloxDuum" },
	'spd': { name: "Speed" },
	'drg': { name: "Drg" },
	'dic': { name: "Dic" },   // 이지 모드: 크로스워드에 한국어기초사전 명사 출처 사용 (KCW) / 스도쿠를 6x6으로 출제 (CSD)
	'arc': { name: "Arc" },   // 아케이드: 크로스워드에 아케이드 단어 목록 출처 사용 (KCW 전용)
	'spt': { name: "SpeedToss" },
	'stt': { name: "Straight" },
	'fho': { name: "FullHouse" },  // 풀하우스: 이전 단어의 문자를 포함하면 보너스
	'flu': { name: "Flush" },      // 플러시: 내 턴에서 같은 이을 글자 3연속 보너스
	'jkp': { name: "Jackpot" },    // 잭팟: 내 턴에서 7자+ 같은 이을 글자 3연속 보너스
	'dfb': { name: "DefenseBonus" }, // 디펜스 보너스: 공격/플러시 방어 시 보너스
	'fir': { name: "First" },
	'ran': { name: "Random" },
	'vin': { name: "VowelInv" },
	'apl': { name: "Apple" },
	'bbg': { name: "BbungTwigi" },
	'obk': { name: "Oneback" },
	'qz1': { name: "QuizEasy" },
	'qz2': { name: "QuizNormal" },
	'qz3': { name: "QuizHard" },
	'nar': { name: "Narak" },
	'god': { name: "Invincible" },
	'apd': { name: "AntiTroll" },
	'rnt': { name: "RandomTurn" },
	'nol': { name: "NoLong" },     // 장문 금지: 9글자 이상 금지
	'nos': { name: "NoShort" },    // 단문 금지: 8글자 이하 금지
	'obo': { name: "OnlyOnce" },   // 한번만: 전체 게임에서 한 번 쓴 단어는 재사용 불가
	'alp': { name: "Allpos" },     // 모든 품사: 품사 제한 없이 모든 단어 사용 가능
	'itm': { name: "Item" },       // 아이템전: 아이템을 사용할 수 있는 모드
	'chs': { name: "Chaos" },      // 카오스: 매 턴 랜덤 아이템 효과 (itm과 함께 사용 불가)
	'chp': { name: "ChaosPlus" },  // 카오스 플러스: 카오스에 추가 이벤트(랜덤 턴 등)를 더함 (chs가 켜져 있을 때만 사용 가능)
	'nsw': { name: "Noswear" },    // 욕 금지: 욕이 포함된 단어 제출 시 채팅으로 처리
	'dod': { name: "NoDodoli" },   // 도돌이 금지: 이어지는 글자와 이을 글자가 같은 단어 금지
	'nyh': { name: "Nyeohweok" },  // 녜힁: 어려운 한글 조합으로 랜덤 생성
	'ctc': { name: "Catch" },      // 캐치: 그림퀴즈 전용 특수 데이터베이스 사용
	'ord': { name: "Order" },      // 순서대로: seq 순서로 술래
	'shf': { name: "Shuffle" },    // 공정랜덤: 셔플 후 한 명씩 술래
	'stp': { name: "Stop" },       // 멈춰!: 슉슉 글자 이동 정지, 경험치 40%로 감소
	'rnm': { name: "RandomNumber" }, // 랜덤 숫자: 369 게임에서 라운드마다 박수 대상 숫자 3개를 무작위로 뽑음
	'prm': { name: "Prime" },      // 소수: 369 게임에서 3·6·9 대신 소수에 박수 (랜덤 턴과만 사용 가능, rnm과 함께 사용 불가)
	'rhd': { name: "RhythmHard" },  // 리듬: 하드 옵션 = 노멀 채보 사용
	'rcz': { name: "RhythmCrazy" }, // 리듬: 크레이지 옵션 = 하드 채보 사용 (rhd와 동시 선택 시 크레이지)
	'ljn': { name: "LateJoin" },   // 게임 중 참여: 게임 진행 중 들어온 사람도 경기에 참여 (LATE_JOIN_RULES의 모드만, kch/sur와 함께 사용 불가)
	'inf': { name: "Inflation" },  // 점수 증가: 바보 모드 전용. 게임 점수를 1만 배로 올림 (바보 모드는 보상이 항상 0이라 보상과 무관)
	'qdc': { name: "Quadcore" },   // 쿼드코어: 난투 잇기에서 글자 칸이 4개, 단어는 첫 글자가 맞는 칸 하나를 이음
	'mnr': { name: "Minority" },   // 소수결: 이구동성에서 적게 고른 쪽이 점수를 받음
	'ch3': { name: "ThreeWay" },   // 삼지선다: 이구동성에서 선택지가 3개인 문제만 나옴 (끄면 모든 문제를 앞의 2개로)
	'kro': { name: "KoreanOnly" }, // 한국어만: 크레이지 믹스 전용. 영어·일본어 모드가 라운드 후보에서 빠짐 (CRAZY.POOL)
	'bt8': { name: "EightBeat" },  // 8박: 아이엠 그라운드 게임 마디가 8박, 숫자 1~8
	'tf7': { name: "SevenTofu" },  // 7모: 두부 게임에서 자기가 4모, 1~7모를 부름
	'frl': { name: "FreeLetter" }, // 자유 글자: 우영우 게임 전용. 4글자 이상 단어도 허용 (거꾸로 읽어도 같은 완전 회문이어야 함)
	'hck': { name: "Hack" },       // 핵: 참가자마다 이름·착용 의상·경험치가 같은 레벨 5 분신 봇이 대신 경기하고 사람은 관전 (ljn과 함께 사용 불가)
	'sft': { name: "Shift" }       // 시프트: 한국어 타자 대결 전용. 시프트 점수(쌍자음+ㅐ·ㅔ 글자 수)가 높은 단어 (data/shift_words.txt, prv·lng와 함께 사용 불가)

};

// ========== 아이템전 / 카오스 상수 ==========

exports.ITEM_TYPES = ['skip', 'reverse', 'pass', 'random', 'linkChange'];
exports.CHAOS_REVERSE_CHANCE = 0.10; // 매 턴 reverse 아이템 강제 발동 확률
exports.CHAOS_LINK_CHANCE    = 0.05; // 매 턴 linkChange 아이템 강제 발동 확률 (Classic 전용)
// 카오스 플러스 확률표: 매 턴 한 번의 추첨으로 최대 하나만 발동 (조건이 안 맞는 이벤트는 빠지고 다른 이벤트로 재분배하지 않음)
exports.CHAOS_PLUS_CHANCE = {
	reverse: 0.07,    // 방향 바꾸기
	random: 0.07,     // 랜덤 턴
	linkChange: 0.05, // 가온잇기/끝말잇기 전환 (Classic 전용)
	timeCut5: 0.04,   // 시간 단축 5% (남은 라운드 시간 기준, 최소 1초는 남김)
	timeCut10: 0.02,  // 시간 단축 10%
	timeCut20: 0.01,  // 시간 단축 20%
	timeExtend: 0.01, // 시간 연장 10% (서바이벌 제외)
	heal: 0.03,       // 힐: 생존자 전원 HP +10% (서바이벌 전용)
	deal: 0.03,       // 딜: 생존자 전원 HP −10%, KO되지 않음 (서바이벌 전용)
	mission: 0.05,    // 미션 변경 (한국어 완성형 미션 글자가 있을 때)
	booster: 0.04,    // 부스터 / 쿨다운
	inflation: 0.05,  // 인플레이션 (배율 1.8 미만일 때)
	deflation: 0.05,  // 디플레이션 (배율 1.2 이상일 때)
	hideScore: 0.05,  // 점수 가리기 칸 (시각 효과 토글: 켜져 있으면 5% 해제, 꺼져 있으면 2.5% 발동 + 2.5% 아무 일 없음)
	hideTurn: 0.05,   // 차례 숨기기 칸 (〃)
	guillotine: 0.005, // 단두대 (레어)
	noTakeBack: 0.005, // 낙장불입 (레어): 이번 라운드 동안 틀린 단어를 입력하면 바로 탈락
	underdog: 0.01,   // 꼴찌 2배 (레어, 라운드당 1번): 점수를 내는 순간 꼴찌면 얻는 점수(서바이벌은 데미지) 2배
	bonusUp: 0.01,    // 뻥튀기 (레어, 라운드당 1번): 라운드 끝까지 뻥튀기 규칙 적용 (보너스 2배, 보너스 규칙이 하나도 없으면 제외)
	hyperManner: 0.01, // 하이퍼 매너 (레어 토글): 켜지면 이을 단어가 CHAOS_HYPER_MANNER_MIN개 이상인 단어만, 다시 걸리면 해제 (Classic)
	revolution: 0.01  // 레볼루션 (레어, 리턴 없는 방)
};
exports.CHAOS_HYPER_MANNER_MIN = 50;       // 하이퍼 매너: 다음 사람이 이을 단어가 이 개수 이상 남아야 함
exports.CHAOS_PLUS_PITY_TURNS = 4;         // 카오스 플러스: 이 횟수만큼 연속으로 아무 일도 없었으면 다음 판정은 확정 발동
exports.CHAOS_INFLATION_STEP = 0.2;       // 인플레이션 1스택당 획득 점수 배율 (합 연산: 1.2, 1.4, 1.6, 1.8)
exports.CHAOS_INFLATION_MAX_STACK = 4;    // 배율 상한 1.8
exports.CHAOS_PLUS_REWARD_MUL = 0.6;      // 카오스 플러스 방 최종 보상(경험치·핑) 보정
exports.ITEM_MAX_COUNT = 10;       // 종류별 최대 보유 개수
exports.ITEM_GRANT_INTERVAL = 6;  // 글로벌 N턴마다 전체 자동 지급
exports.ITEM_BONUS_THRESHOLD = 2; // 보너스 수치 N 이상이면 지급
exports.WORD_PIECE_CHANCE = 0.04; // 글자 조각 획득 기본 확률 (게임별 coef가 곱해짐)

exports.ROBOT_TIMEOUT_MESSAGES = [ // 다른 플레이어가 게임오버되면 봇이 보내는 메시지
	"저런", "ㅋㅋㅋㅋ", "안타깝네요", "아이고...", "바부", "컷~",
	"잘가시고~", "ㅋㅋㅋㅋㅋㅋ", "멍충이", "아이고야", "꽤나 따끔할거요",
	"빠이빠이~", "잘가~", "그럴 수도 있지"
];

exports.ROBOT_TIMEOUT_MESSAGES_ANGRY = [ // 다른 플레이어가 게임오버되면 봇이 보내는 메시지
	"꼴 좋다", "ㅋㅋㅋㅋ", "안타깝네요", "야르~", "컷~",
	"잘가시고~", "ㅋㅋㅋㅋㅋㅋ", "멍충이", "아이고야", "잘가~",
	"ㅋㅋㅋㅋㅋㅋㅋㅋ", "바~보", "뒤졌다~"
];
exports.ROBOT_TIMEOUT_MESSAGES_SAMETEAM = [ // 다른 플레이어가 게임오버되면 봇이 보내는 메시지
	"저런", "아이고...", "멍충이", "그럴 수도 있지", "님 뭐함?",
	"어후", "바부", "정신차려!", "아오", "아잇",
	 "어휴", "에휴", "실수지...?", "하...", "님아",
	"아잇 진짜", "제대로 해", "?", "뭐함?"
];
exports.ROBOT_TIMEOUT_MESSAGES_SAMETEAM_ANGRY = [ // 다른 플레이어가 게임오버되면 봇이 보내는 메시지 분노버전
	"님아", "아니", "멍충이", "에휴", "님 뭐함?",
	"야이 개", "바부", "정신차려!", "아오", "트롤하지마", "아잇",
	"좀 제대로 해!!", "어휴", "에휴", "실수지...?", "하...", "뇌는 장식이야?",
	"아잇 진짜", "제대로 해봐", "?", "뭐함?"
];
exports.ROBOT_DEFEAT_MESSAGES_2 = [ // 남은 단어가 없으면 봇이 보내는 메시지
	"뭐였더라?", "단어가 생각이 안나", "아 까먹었다", "GG", "모르겠어",
	"기억이 안 나...", "아 뭐지?", "생각이 안 나네", "단어 더 없나?",
	"에라이", "으앙", "ㅇㅅㅇ", "ㅁㄴㅇㄹ", "님들 헬프", "???", "쌰갈"
];
exports.ROBOT_ANGRY_MESSAGES_2 = [ //남은 단어가 없으면 봇이 보내는 메시지 분노버전
	"아잇 진짜!", "으아아아아앙", "아오!!!!!!", "개짜증나", "쌰갈!!!!",
	"ㅁㄴㅇㄹㄹㅇㄴㄹㅇㄴㅁㄹㄴㅇㄹㅇㄴㄹㅇㄴㅁㄴㅇㄹ", "이씨!!",
	"야!!!", "치트 쓰지마", "억까겜", "거지같은거", "젠장!", "뷁"
]
exports.ROBOT_VICTORY_MESSAGES = [ // 봇이 한방단어를 주고 보내는 메시지
	"ㄴㅇㅅ", "ㅅㄱ", "ㅂㅂ", "잘가시게", "이거나 먹어라", ":3", ":)", "^-^", "OwO",
	"ㅋㅋㅋㅋ", "나이스~", "한번 당해봐라!", "바이바이~", "ㅋㅋㅋㅋㅋㅋ", "ㅎㅎ",
	"즐~", "ㅃㅃ", "ㅋㅋㅋㅋㅋㅋㅋㅋ", "수고~", "안녕은 영원한 헤어짐은 아니겠지요~",
	"이얍!", "이건 못 참지", "메롱~", "하핫!", "이 맛이야!", "잘가~", "짠~"
];


exports.ROBOT_DEFEAT_MESSAGES = [ // 봇이 한방단어를 받았을 때 보내는 메시지
	"아니", "살살 좀 해", "짜증나", "이건 너무하잖아...", "으앙", "히잉",  
	"ㅁㄴㅇㄹ", "님아 제발", "아오 진짜", "아놔...", "ㅠㅠ", "너무해",
	"선넘네", "이렇게 가는구나...", "당했다!", "에라이", "하...", "엣?",
	"아니 님아", "아 제발", "뿌에엥", "뾄!", "악", "안돼", "ㅠㅠ", "저기요?",
	"이럴수가", "너 봇이지?", "으아악", "어...?", "???", "무...무슨?", "뭐...뭐야?",
	"한방 단어는 너무 하잖아... ㅠㅠ", "쌰갈", "아잇 진짜", "아", "?", "뭣"
];
exports.ROBOT_HANBANG_OBSERVE_MESSAGES = [ //봇이 다른 플레이어가 한방 단어를 맞는 걸 볼 때 보내는 메시지
	"헉", "헐", "헉헉헉헉", "한방?", "저런", "한방 ㄷㄷ", "어머",
	"어", "ㄷ", "ㄷㄷ", "어후"
];
exports.ROBOT_ANGRY_MESSAGES = [ //봇이 빡치면 보내는 메시지
	"아잇 진짜!", "으아아아아앙", "아오!!!!!!", "개짜증나", "쌰갈!!!!",
	"ㅁㄴㅇㄹㄹㅇㄴㄹㅇㄴㅁㄹㄴㅇㄹㅇㄴㄹㅇㄴㅁㄴㅇㄹ", "재밌냐?",
	"야!!!", "치트 쓰지마", "사기치지마", "끄글 꺼라", "더러운짓 하지마",
	"억까겜", "작작 해라?", "적당히 하자?", "뿌에에에에엥", "엿같네",
	 "한방은 싫어!!", "한방단어 멈춰!", "넌 8대가 탈모될거야!",
	 "바보멍청이똥개해삼멍게말미잘!!", "아 님신고"
]
exports.ROBOT_FINAL_MESSAGES = [ //봇이 중퇴하기 전에 보내는 메시지
	"이타치가 왜 짱센지 알아? \n\n\n\n\n\n\n\n\n\n\n\n탈주닌자라서", "ㅁㄹㄴㅇ\nㅁㄴㅇㄹ\nㄹㅁㄴㅇ\nㅁㄴㅇㄹ\nㅁㄴㅇㄹ\nㅁㄴㄹㅇ\nㄴㅁㄹㅇ\n",
	"나 안해", "망겜", "개노잼", "재밌게 해라", "안할거임 ㅅㄱ", "ㄴㅈ",
	"내가 너랑 다시 하나 봐라", "안해", "게임 뭣같이하네", "억까겜", "냥냥",
	"\n", "ㅇ", ".", "ㅅㄱ", "안\n\n\n\n\n해\n\n\n\n\n안\n\n\n해\n\n\n안\n\n해\n\n안\n해\n안\n해\n",
	"이딴겜", "게임\n\n뭣\n\n같이\n\n하네", "ㅇ\n\n\n\n\n\n\nㅇ\n\n\n\n\nㅇ\n\n\nㅇ\n\nㅇ\nㅇ\nㅇ\nㅇ\nㅇ\n"
]

exports.ROBOT_FINAL_MESSAGES_ROOM = [ //봇이 방에서 나갈 때 보내는 메시지
	"안합니다", "ㅁㄹㄴㅇ\nㅁㄴㅇㄹ\nㄹㅁㄴㅇ\nㅁㄴㅇㄹ\nㅁㄴㅇㄹ\nㅁㄴㄹㅇ\nㄴㅁㄹㅇ\n\n\n\n",
	"나 안해", "망겜", "개노잼", "재밌게 해라", "안할거임 ㅅㄱ", "ㄴㅈ",
	"내가 너랑 다시 하나 봐라", "안해", "게임 뭣같이하네", "억까겜", "냥냥",
	"\n", "ㅇ", ".", "ㅅㄱ",
	"이딴겜", "게임\n\n뭣\n\n같이\n\n하네"
]
exports.ROBOT_GAME_WIN_MESSAGES = [ //봇이 게임 1등으로 끝냈을 때
	"EZ", "재밌다아~", "나이스~", "나 좀 잘하는듯?", "ㅖㅔㅔㅔ!", "1등이다!", "예스~", "쉽네요",
	 "굿 게임!", "GG", "ㅈㅈ", "재밌네요","즐거웠어요~", "한판 더?"
]
exports.ROBOT_GAME_LOSE_MESSAGES = [ //봇이 게임 꼴찌로 끝냈을 때
	"아잇", "다음엔 꼭 이긴다", "억까겜", "이 판 무효!", "다음판엔 내가 1등할거임 ㅇㅇ",
	"GG", "ㅈㅈ", "한판 더?", "뿌에엥", "살살 좀 해", "이딴겜", "망겜"
]
exports.ROBOT_GAME_LOSE_MESSAGES_ANGRY = [ //봇이 게임 꼴찌로 끝냈을 때 분노버전
	"아잇", "핵쓰지마라", "억까겜", "이 판 무효!", "그지같은거",
	"그지같네", "냥냥", "하...", "쌰갈", "이딴겜", "망겜"
]
exports.ROBOT_GAME_MID_MESSAGES = [ //봇이 게임 중간 순위로 끝냈을 때
	 "아쉽네요", "쩝", "재밌네요", "뭔가 느낌 왔는데", "약간 아쉽", "잘하면 1등할듯?",
	 "굿 게임!", "GG", "ㅈㅈ", "재밌네요", "재밌었어요~", "한판 더?"
];
exports.ROBOT_GREET_MESSAGES = [ //봇이 방에 들어올 때 보내는 메시지
	"ㅎㅇㅎㅇ", "ㅎㅇ", "안녕하세요", "안녕하세요~", "한판 해봐요",
	"잘 부탁해요", "하이하이~", "반가워요", "하이~"
];
// 대기 잡담(IDLE·IDLE2와 분노판)의 이름 자리: {0} = 방장 이름 (모두 준비했을 때만 고름), {1} = 준비 안 한 사람 이름 (그 사람 1명뿐일 때만 고름)
exports.ROBOT_IDLE_MESSAGES = [ //봇이 게임 끝난 후 대기 중 보내는 메시지
	"ㄹㄷㄹㄷ", "ㄱㄱ", "한판 더!", "빨리 시작해요", "고고",
	"시작!", "빨리빨리~", "ㄱㄱㄱ", "빨리 ㄱㄱ", "한판해요",
	"{0} 시작", "{0} ㄱㄱ", "{0}님 시작해요", "{1} ㄹㄷ", "{1}님 준비 ㄱㄱ"
];
exports.ROBOT_IDLE_MESSAGES_ANGRY = [ //봇이 게임 끝난 후 대기 중 보내는 메시지
	"ㄹㄷㄹㄷ", "ㄱㄱ", "너한판더해", "빨리해", "이번판은 용납이 안돼",
	"시작!", "빨리 좀", "ㄱㄱㄱ", "빨리 ㄱㄱ", "짜증나",
	"{0} ㄱㄱ", "{0} ㄹㄷ", "{1} ㄹㄷ", "{1} 준비좀"
];
exports.ROBOT_IDLE2_MESSAGES = [ //봇이 게임 끝난 후 오랫동안 대기 중 보내는 메시지
	"ㄹㄷㄹㄷㄹㄷㄹㄷㄹㄷㄹㄷ", "ㄱㄱㄱㄱㄱㄱㄱ", "아 심심해", "빨리!!!!!",
	"빨리빨리", "ㅁㄴㅇㄹ", "잠수 아니지?",  "빨리 고고", "잠수 쳐내",
	"ㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱ", "빨리 좀 해요", "ㄹㄷㄹㄷ", "님들 뭐함?",
	"강퇴하실", "ㅃㄹㅃㄹ", "어디감?", "이놈 잠수다", "그냥 새로 방팔까요",
	"{0} 시작 안 함?", "{0}님 잠수?", "{0} ㄱㄱ", "{1} 준비좀요", "{1}님 준비ㄱㄱ","{1} 강퇴하실", 
	"{1}님 일단 위에 노란색 공지 있으면 눌러서 지우시고요, 색 혼자 다른게 준비버튼이에요. 그거 누르시면 됨"
];
exports.ROBOT_IDLE2_MESSAGES_ANGRY = [ //봇이 게임 끝난 후 오랫동안 대기 중 보내는 메시지 분노버전
	"ㄹㄷㄹㄷㄹㄷㄹㄷㄹㄷㄹㄷ", "ㄱㄱㄱㄱㄱㄱㄱ", "아 심심해", "빨리!!!!!",
	"빨리빨리", "ㅁㄴㅇㄹ", "잠수 아니지?",  "빨리 고고", "잠수 쳐내",
	"ㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱㄱ", "빨리 좀 해요", "ㄹㄷㄹㄷ", "님들 뭐함?",
	"강퇴하실", "ㅃㄹㅃㄹ", "어디감?", "이놈 잠수다",
	"{0} 시작하라고", "{0} 잠수냐?", "{1} 준비 좀 해라", "{1} 강퇴좀 ㅈㅂ" , "{1} 강퇴 ㄱㄱ"
];
exports.ROBOT_IDLE_QUIT_MESSAGES = [ //봇이 잠수 대기로 분노가 10이 돼 나가기 전에 보내는 메시지
	"방 새로 파실", "게임\n안\n할\n거면\n왜\n불렀어요!!!!!",
	"못 기다리겠다", "누가 방좀 파줘요", "에휴",
	"안합니다", "ㅁㄹㄴㅇ\nㅁㄴㅇㄹ\nㄹㅁㄴㅇ\nㅁㄴㅇㄹ\nㅁㄴㅇㄹ\nㅁㄴㄹㅇ\nㄴㅁㄹㅇ\n\n\n\n",
	"나 안해", "망겜", "개노잼", "재밌게 해라", "ㄴㅈ",
	"내가 너랑 다시 하나 봐라", "안해", "냥냥",
	"\n", "ㅇ", ".", "ㅅㄱ",
	"이딴겜", "나도 이젠 한계다, 알아서 해라"
];

exports.MOREMI_PART = ["back", "shoes", "clothes", "head", "eye", "mouth", "lhand", "rhand", "front"];
exports.CATEGORIES = ["all", "spec", "event", "skin", "badge", "head", "eye", "mouth", "clothes", "hs", "back"];
exports.AVAIL_EQUIP = [
	"NIK", "BDG1", "BDG2", "BDG3", "BDG4",
	"blackbere", "black_mask", "blue_headphone", "brownbere", "haksamo", "hamster_G", "hamster_O", "miljip", "nekomimi", "orange_headphone", "redbere", "twoeight", "white_mask",
	"bigeye", "brave_eyes", "close_eye", "cuspidal", "double_brows", "inverteye", "lazy_eye", "scouter", "sunglasses",
	"beardoll", "cat_mouth", "decayed_mouth", "laugh", "merong", "mustache", "oh",
	"blackrobe", "blue_vest", "medal", "orange_vest", "pants_china", "pants_japan", "pants_korea", "pink_vest", "sqpants", "water",
	"bluecandy", "bokjori", "choco_ice", "lemoncandy", "melon_ice", "pinkcandy", "purple_ice",
	"black_oxford", "black_shoes", "brown_oxford", "loosesocks", "ilusweater", "kktpixel", "pixgradg", "pixgrado",
	"Mhead", "Meye", "Mmouth", "Mclothes", "Mshoes", "Mhand", "Mback", "Mfront"
];

exports.GROUPS = {
	'spec': ["PIX", "PIY", "PIZ", "CNS"],
	'event': ["eventshop", "eventcol"],
	'skin': ["NIK"],
	'badge': ["BDG1", "BDG2", "BDG3", "BDG4"],
	'head': ["blackbere", "black_mask", "blue_headphone", "brownbere", "haksamo", "hamster_G", "hamster_O", "miljip", "nekomimi", "orange_headphone", "redbere", "twoeight", "white_mask", "Mhead"],
	'eye': ["bigeye", "brave_eyes", "close_eye", "cuspidal", "double_brows", "inverteye", "lazy_eye", "scouter", "sunglasses", "Meye"],
	'mouth': ["beardoll", "cat_mouth", "decayed_mouth", "laugh", "merong", "mustache", "oh", "Mmouth"],
	'clothes': ["blackrobe", "blue_vest", "medal", "orange_vest", "pants_china", "pants_japan", "pants_korea", "pink_vest", "sqpants", "water", "ilusweater", "kktpixel", "pixgradg", "pixgrado", "Mclothes"],
	'hs': ["bluecandy", "bokjori", "choco_ice", "lemoncandy", "melon_ice", "pinkcandy", "purple_ice", "black_oxford", "black_shoes", "brown_oxford", "loosesocks", "Mshoes", "Mhand"],
	'back': ["Mback", "Mfront"]
};
exports.TEAM_MAX = 6; // 팀 개수 (1~TEAM_MAX = A~F, 0 = 개인)
exports.RULE = {
	/*
		유형: { lang: 언어,
			rule: 이름,
			opts: [ 추가 규칙 ],
			time: 시간 상수,
			ai: AI 가능?,
			big: 큰 화면?,
			ewq: 현재 턴 나가면 라운드 종료?,
			survival: 서바이벌(sur) 옵션 없이 항상 서바이벌인가?
		}
	*/

	'EKT': {
		lang: "en",
		rule: "Classic",
		opts: ["man", "ext", "mis", "rdm", "unk", "one", "ret", "mid", "sch", "spd", "drg", "spt", "stt", "fir", "ran", "bbg", "nar", "god", "apd", "rnt", "sur", "obo", "fho", "alp", "itm", "chs", "chp", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'ESH': {
		lang: "en",
		rule: "Classic",
		opts: ["man", "dod", "ext", "mis", "rdm", "unk", "one", "ret", "mid", "sch", "spd", "drg", "spt", "stt", "fir", "ran", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "alp", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KKT': {
		lang: "ko",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "dod", "ext", "mis", "mpl", "eam", "rdm", "loa", "str", "k32", "k22", "k44", "k43", "kch", "unk", "one", "ret", "mid", "sch", "fdu", "ndu", "rdu", "vin", "spd", "drg", "spt", "fir", "ran", "bbg", "nar", "god", "apd", "rnt", "sur", "obo", "alp", "itm", "chs", "chp", "nsw", "flu", "dfb", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KSH': {
		lang: "ko",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "dod", "ext", "mis", "mpl", "eam", "rdm", "loa", "str", "unk", "one", "ret", "mid", "sch", "fdu", "ndu", "rdu", "vin", "spd", "drg", "spt", "stt", "fir", "ran", "bbg", "nar", "god", "apd", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "alp", "itm", "chs", "chp", "nsw", "flu", "jkp", "dfb", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'CSQ': {
		lang: "ko",
		rule: "Jaqwi",
		opts: ["ijp", "vow", "unl", "drg", "ljn"],
		time: 0.5,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'KCW': {
		lang: "ko",
		rule: "Crossword",
		opts: ["drg", "dic", "arc"],
		time: 2,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'KTY': {
		lang: "ko",
		rule: "Typing",
		opts: ["prv", "mir", "one", "lng", "ln2", "ln5", "sft", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'ETY': {
		lang: "en",
		rule: "Typing",
		opts: ["prv", "mir", "one", "lng", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'KAP': {
		lang: "ko",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "dod", "ext", "mis", "mpl", "eam", "rdm", "loa", "str", "unk", "one", "ret", "mid", "sch", "fdu", "ndu", "rdu", "vin", "spd", "drg", "spt", "stt", "fir", "ran", "bbg", "nar", "god", "apd", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "alp", "itm", "chs", "chp", "nsw", "flu", "jkp", "dfb", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		_back: true,
		ewq: true,
		survival: false
	},
	'EAP': {
		lang: "en",
		rule: "Classic",
		opts: ["man", "dod", "ext", "mis", "rdm", "unk", "one", "ret", "mid", "sch", "spd", "drg", "spt", "stt", "fir", "ran", "bbg", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "alp", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		_back: true,
		ewq: true,
		survival: false
	},

	'HUN': {
		lang: "ko",
		rule: "Hunmin",
		opts: ["ext", "mis", "mpl", "eam", "rdm", "loa", "str", "one", "ret", "spd", "drg", "ln3", "bbg", "nar", "god", "rnt", "sur", "obo", "fho", "itm", "chs", "chp", "nsw", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KDA': {
		lang: "ko",
		rule: "Daneo",
		opts: ["ijp", "mis", "mpl", "eam", "rdm", "trp", "one", "ret", "spd", "drg", "stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "itm", "chs", "chp", "nsw", "ljn", "hck"],
		time: 1,
		ai: true,
		ewq: true,
		survival: false
	},
	'EDA': {
		lang: "en",
		rule: "Daneo",
		opts: ["ijp", "mis", "rdm", "trp", "one", "ret", "spd", "drg", "stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KSS': {
		lang: "ko",
		rule: "Sock",
		opts: ["no2", "big", "drg", "apl", "nsw", "ljn"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'ESS': {
		lang: "en",
		rule: "Sock",
		opts: ["no2", "big", "drg", "ljn"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'KPQ': {
		lang: "ko",
		rule: "Picture",
		opts: ["ijp", "ctc", "unl", "drg", "ord", "shf"],
		time: 2,
		ai: false,
		big: true,
		ewq: false,
		survival: false
	},
	'KSC': {
		lang: "ko",
		rule: "Jaqwi",
		opts: ["ijp", "unl", "drg", "ljn"],
		time: 0.5,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'KFR': {
		lang: "ko",
		rule: "Free",
		opts: ["ext", "mis", "mpl", "eam", "rdm", "one", "unk", "ret", "spd", "drg", "stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "itm", "chs", "chp", "nsw", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'EFR': {
		lang: "en",
		rule: "Free",
		opts: ["ext", "mis", "rdm", "one", "unk", "ret", "spd", "drg", "stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'EKK': {
		lang: "en",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "dod", "ext", "mis", "rdm", "unk", "one", "ret", "mid", "sch", "spd", "drg", "spt", "fir", "ran", "ln3", "ln4", "ln6", "ln7", "bbg", "rnt", "sur", "obo", "alp", "itm", "chs", "chp", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'EPQ': {
		lang: "en",
		rule: "Picture",
		opts: ["ijp", "unl", "drg", "ord", "shf"],
		time: 2,
		ai: false,
		big: true,
		ewq: false,
		survival: false
	},
	'KAK': {
		lang: "ko",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "dod", "ext", "mis", "mpl", "eam", "rdm", "loa", "str", "k32", "k22", "k44", "k43", "kch", "unk", "one", "ret", "mid", "sch", "fdu", "ndu", "rdu", "vin", "spd", "drg", "spt", "fir", "ran", "bbg", "nar", "god", "apd", "rnt", "sur", "obo", "alp", "itm", "chs", "chp", "nsw", "flu", "dfb", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		_back: true,
		ewq: true,
		survival: false
	},
	'EAK': {
		lang: "en",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "dod", "ext", "mis", "rdm", "unk", "one", "ret", "mid", "sch", "spd", "drg", "spt", "fir", "ran", "ln3", "ln4", "ln6", "ln7", "bbg", "sur", "obo", "alp", "itm", "chs", "chp", "ljn"],
		time: 1,
		ai: true,
		big: false,
		_back: true,
		ewq: true,
		survival: false
	},
	'KKU': {
		lang: "ko",
		rule: "Classic",
		opts: ["man", "gen", "shi", "etq", "ext", "mis", "mpl", "eam", "rdm", "loa", "str", "unk", "one", "mid", "sch", "spd", "drg", "stt", "fir", "bbg", "nar", "god", "apd", "rnt", "sur", "obo", "fho", "alp", "itm", "chs", "chp", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'CRL': {
		lang: "etc",
		rule: "Calcrelay",
		opts: ["spd", "one", "drg"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false,
		coop: true
	},
	'KCB': {
		lang: "ko",
		rule: "Chainbattle",
		opts: ["ext", "str", "loa", "no2", "one", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'ECB': {
		lang: "en",
		rule: "Chainbattle",
		opts: ["ext", "no2", "one", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'CAL': {
		lang: "etc",
		rule: "Calcbattle",
		opts: ["one", "drg", "obk", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'KQZ': {
		lang: "ko",
		rule: "Quiz",
		opts: ["qij", "qz1", "qz2", "qz3", "sur", "drg", "ljn"],
		time: 0.1,
		ai: false, // 스피드퀴즈는 봇 금지 (사용자 결정 2026-12-10)
		big: false,
		ewq: false,
		survival: false
	},
	'EQZ': {
		lang: "en",
		rule: "Quiz",
		opts: ["qij", "qz1", "qz2", "qz3", "sur", "drg", "ljn"],
		time: 0.1,
		ai: false, // 스피드퀴즈는 봇 금지 (사용자 결정 2026-12-10)
		big: false,
		ewq: false,
		survival: false
	},
	'ESQ': {
		lang: "en",
		rule: "Jaqwi",
		opts: ["ijp", "unl", "drg", "ljn"],
		time: 0.5,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'KPF': {
		lang: "ko",
		rule: "Flip",
		opts: ["nyh", "drg"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'EPF': {
		lang: "en",
		rule: "Flip",
		opts: ["nyh", "drg"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'KJM': {
		lang: "ko",
		rule: "Classic",
		opts: ["ext", "mis", "rdm", "loa", "str", "one", "ret", "spd", "drg",
			"bbg", "nar", "god", "rnt", "sur", "obo", "itm", "chs", "chp", "nsw", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KWR': {
		lang: "ko",
		rule: "Raingame",
		opts: ["mir", "nyh", "drg"],
		time: 2,
		ai: true,
		big: true,
		ewq: false,
		survival: true
	},
	'EWR': {
		lang: "en",
		rule: "Raingame",
		opts: ["mir", "nyh", "drg"],
		time: 2,
		ai: true,
		big: true,
		ewq: false,
		survival: true
	},
	'KWS': {
		lang: "ko",
		rule: "Wordstack",
		opts: ["ext", "no2", "drg"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: true
	},
	'EWS': {
		lang: "en",
		rule: "Wordstack",
		opts: ["no2", "drg"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: true
	},
	'KTT': {
		lang: "ko",
		rule: "Typing",
		opts: ["ijp", "mir", "lng", "ln2", "ln5", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'ETT': {
		lang: "en",
		rule: "Typing",
		opts: ["ijp", "mir", "lng", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'KTF': {
		lang: "ko",
		rule: "Free",
		opts: ["ijp", "mis", "mpl", "eam", "rdm", "one", "ret", "spd", "drg",
			"stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2",
			"obo", "itm", "chs", "chp", "nsw", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'ETF': {
		lang: "en",
		rule: "Free",
		opts: ["ijp", "mis", "rdm", "one", "ret", "spd", "drg", "stt", "bbg",
			"nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KSK': {
		lang: "ko",
		rule: "Shuk",
		opts: ["drg", "stp", "ljn"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'ESK': {
		lang: "en",
		rule: "Shuk",
		opts: ["drg", "stp", "ljn"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'K4R': {
		lang: "ko",
		rule: "Fourrelay",
		opts: ["spd", "one", "drg", "ln6"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false,
		coop: true
	},

	// 아래는 항상 맨 끝에 추가할 것 (인덱스가 클라이언트 <option value=N>/modex<N>과 직결됨)
	'ECW': {
		lang: "en",
		rule: "Crossword",
		opts: ["drg"],
		time: 2,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'CCW': {
		lang: "etc",
		rule: "Crossword",
		calc: true,
		opts: ["drg"],
		time: 2,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'CNC': {
		lang: "etc",
		rule: "Numberclap",
		opts: ["one", "rnt", "chs", "chp", "spd", "rnm", "prm", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'KLG': {
		lang: "ko",
		rule: "Landgrab",
		opts: ["drg", "no2"],
		time: 2,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},
	'JSH': {
		lang: "ja",
		rule: "Classic",
		// mid/sch/fir(가운데말잇기/세컨드/첫말잇기 링크 지점 변경 옵션)는 v1 범위 밖이라 의도적으로 제외
		opts: ["dod", "ext", "mis", "rdm", "unk", "one", "ret", "spd", "drg", "spt", "stt", "bbg", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "alp", "itm", "chs", "chp", "jre", "jdk", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	'JAP': {
		lang: "ja",
		rule: "Classic",
		opts: ["dod", "ext", "mis", "rdm", "unk", "one", "ret", "spd", "drg", "spt", "stt", "bbg", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "alp", "itm", "chs", "chp", "jre", "jdk", "ljn"],
		time: 1,
		ai: true,
		big: false,
		_back: true,
		ewq: true,
		survival: false
	},
	// 일본어 쿵쿵따: JSH(일본어 끝말잇기)와 동일한 앞으로 잇기 규칙에 길이만 3글자로 고정
	'JKT': {
		lang: "ja",
		rule: "Classic",
		opts: ["dod", "ext", "mis", "rdm", "unk", "one", "ret", "spd", "drg", "spt", "bbg", "rnt", "sur", "obo", "fho", "alp", "itm", "chs", "chp", "jre", "jdk", "k32", "k22", "k44", "k43", "kch", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	// 일본어 타자 대결: KTY(한국어)/ETY(영어)와 동일한 타자 규칙, 단어만 일본어
	'JTY': {
		lang: "ja",
		rule: "Typing",
		opts: ["mir", "one", "lng", "ln2", "ln5", "drg", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	// 일본어 단어 대결: KDA(한국어)/EDA(영어)와 동일한 단어 대결 규칙, 단어만 일본어
	'JDA': {
		lang: "ja",
		rule: "Daneo",
		opts: ["ijp", "mis", "rdm", "trp", "one", "ret", "spd", "drg", "stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "fho", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	// 일본어 아무거나: KFR(한국어)/EFR(영어)와 동일한 자유 규칙, 단어만 일본어
	'JFR': {
		lang: "ja",
		rule: "Free",
		opts: ["ext", "mis", "rdm", "one", "unk", "ret", "spd", "drg", "stt", "bbg", "nar", "god", "rnt", "sur", "nol", "nos", "no2", "obo", "itm", "chs", "chp", "ljn", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	// 일본어 솎솎: KSS(한국어)/ESS(영어)와 동일한 솎솎 규칙, 단어만 일본어
	'JSS': {
		lang: "ja",
		rule: "Sock",
		opts: ["no2", "big", "drg", "ljn"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},

	// 중심찾기: 16x16 보드에 상위 256글자를 배치하고, 매 라운드 홀수 변 직사각형 하나의
	// 중심 글자로 시작하는 단어를 빨리·길게 낼수록 높은 점수를 얻는 한국어 전용 모드
	'KCF': {
		lang: "ko",
		rule: "Center",
		opts: ["drg"],
		time: 0.5,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},

	// 달가루 모으기: 한국어 전용, 봇 없음, 라운드마다 무작위 조건(글자수/초성/받침/주제)에
	// 맞는 새 단어를 자유롭게 제출해 점수를 모으는 비턴제 공용 워드풀 모드
	'KWC': {
		lang: "ko",
		rule: "Wordcollect",
		opts: [],
		time: 1,
		ai: false,
		big: true,
		ewq: false,
		survival: false
	},

	// 바보 모드: Free 규칙 기반, 언어/DB 조회 없음. 아무 문자열(BMP)이나 입력해도 턴이 넘어가고
	// 중복 입력 허용, 보상은 항상 0. 미션 글자는 a-z/0-9/가~하 중 랜덤
	'XBB': {
		lang: "etc",
		rule: "Free",
		opts: ["mis", "rdm", "spd", "drg", "nar", "god", "rnt", "chs", "chp", "nsw", "ljn", "inf", "hck"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},

	// 스도쿠: 여러 명이 한 판을 공유하며 빈 칸에 숫자를 먼저 맞히면 10점(오답 -5점). 이지 모드(dic)는 6x6, 기본은 9x9. 봇 없음
	'CSD': {
		lang: "etc",
		rule: "Sudoku",
		opts: ["dic", "drg"],
		time: 3,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},

	// 리듬 게임: 2x2 4키 채보를 BGM에 맞춰 누르는 비턴제 모드. 1라운드 60초 고정. 봇은 레벨별 지연/편차/오타 확률로 노트를 침(rhythm.js).
	// 채보 난이도: 기본 이지, rhd=노멀 채보, rcz=하드 채보, 둘 다=인세인 채보. 판정은 서버가 클라이언트의 타격 시각으로 함
	'XRG': {
		lang: "etc",
		rule: "Rhythm",
		opts: ["rhd", "rcz", "spk"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false
	},

	// 리듬 타이퍼: 4패널 치기의 곡/채보를 2마디 단위 그룹으로 나눠 그룹마다 단어(data/typewords.txt)를 배정하고,
	// 자모 노트(그룹 마지막은 엔터)를 타이밍에 맞춰 입력하는 비턴제 모드. 1라운드 60초 고정. 난이도 옵션은 리듬 게임과 공용(rtype.js)
	'KRT': {
		lang: "ko",
		rule: "Rtype",
		opts: ["rhd", "rcz", "spk"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},

	// 난투 잇기: 가운데 글자를 모두가 함께 쓰는 잇기 대결. 그 글자로 유효한 단어를 먼저 낸 사람이 점수를 얻고,
	// 그 단어의 끝 글자가 모두의 다음 글자가 된다 (brawl.js). 쿼드코어(qdc)는 글자 칸이 4개
	'KBR': {
		lang: "ko",
		rule: "Brawl",
		opts: ["ext", "str", "loa", "no2", "one", "drg", "qdc", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},
	'EBR': {
		lang: "en",
		rule: "Brawl",
		opts: ["ext", "no2", "one", "drg", "qdc", "ljn"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},

	// 이구동성: 질문과 선택지 2개(data/xig.txt)를 보고 라운드 동안 1 또는 2를 한 번 고름. 더 많이 고른 쪽이 라운드당 100점
	// (소수결 mnr은 적은 쪽, 동률이면 아무도 없음. 삼지선다 ch3은 선택지 3개, 가장 많은 쪽이 둘이면 둘 다). 게임 중 참가자 채팅과 방 안 귓속말 금지
	// 봇은 무작위로 고르고 레벨에 따라 가끔 안 고름 (unison.js)
	'XIG': {
		lang: "etc",
		rule: "Unison",
		opts: ["mnr", "ch3", "ljn"],
		time: 0.1,
		ai: true,
		big: false,
		ewq: false,
		survival: false
	},

	// 우영우: 차례대로 앞뒤 글자가 같은 3글자 단어(품사 무관)를 댐. 자유 모드의 변형 (free.js isWoo)
	// 3글자가 아니면 채팅, 앞뒤가 다르면 없는 단어(404). 봇·힌트는 처음 쓸 때 불러온 단어 목록을 씀
	'KWY': {
		lang: "ko",
		rule: "Free",
		opts: ["ext", "mis", "mpl", "eam", "rdm", "loa", "one", "spd", "drg", "bbg", "nar", "god", "rnt", "sur", "obo", "itm", "chs", "chp", "ljn", "frl"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},

	// 단어 모으기: 한국어 전용, 봇 없음. 달가루 모으기처럼 턴 없이 방 전체가 함께 라운드 조건에 맞는 단어를 모아
	// 목표 점수(제한시간 × 2/3 × (인원수+1) × (라운드+1))를 채우면 시간 보너스를 받고 다음 라운드, 못 채우면 게임 끝 (wordgather.js)
	'KGC': {
		lang: "ko",
		rule: "Wordgather",
		opts: [],
		time: 1,
		ai: false,
		big: true,
		ewq: false,
		survival: false
	},

	// 크레이지 믹스: 라운드마다 다른 모드를 한다 (CRAZY_MIX_PLAN.md). 게임 중에는 방의 mode/rule/opts/time/round를
	// 그 라운드 모드 값으로 바꿔 끼우므로, 여기 값은 대기실과 기록(GAME_TYPE 키)에만 쓰인다. crazy = 후보 묶음 (CRAZY.POOL)
	// 방장이 고를 수 있는 규칙은 한국어만 하나뿐. 특수 규칙은 라운드마다 서버가 뽑는다 (games/crazy.js)
	'XCT': {
		lang: "etc",
		rule: "Crazy",
		opts: ["kro"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false,
		crazy: "classic"
	},
	'XCM': {
		lang: "etc",
		rule: "Crazy",
		opts: ["kro"],
		time: 1,
		ai: true,
		big: false,
		ewq: false,
		survival: false,
		crazy: "mini"
	},
	'XCB': {
		lang: "etc",
		rule: "Crazy",
		opts: ["kro"],
		time: 1,
		ai: true,
		big: true,
		ewq: false,
		survival: false,
		crazy: "board"
	},

	// 아이엠 그라운드 (games/imground.js)
	'XIM': {
		lang: "etc",
		rule: "Imground",
		opts: ["one", "bt8"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	// 두부 게임 (games/imground.js를 같이 씀, 모드 키로 구분)
	'XDB': {
		lang: "etc",
		rule: "Imground",
		opts: ["tf7"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	},
	// 시장에 가면 (games/market.js)
	'KMK': {
		lang: "ko",
		rule: "Market",
		opts: ["ijp", "one"],
		time: 1,
		ai: true,
		big: false,
		ewq: true,
		survival: false
	}

};
exports.GAME_CATEGORIES = {
	'event': {
		name: 'GameCategoryEvent',
		modes: ['KWC']
	},
	'classic': {
		name: 'GameCategoryClassic',
		modes: ['KKT', 'KSH', 'KJM', 'KAP', 'KAK', 'KKU', 'EKT', 'ESH', 'EKK', 'EAP', 'EAK', 'JSH', 'JAP', 'JKT']
	},
	'quiz': {
		name: 'GameCategoryQuiz',
		modes: ['CSQ', 'KCW', 'KPQ', 'EPQ', 'KSC', 'CRL', 'KQZ', 'EQZ', 'ESQ', 'K4R', 'ECW', 'CCW']
	},
	'board': {
		name: 'GameCategoryBoard',
		modes: ['KPF', 'EPF', 'KWR', 'EWR', 'KWS', 'EWS', 'KSS', 'ESS', 'JSS', 'KSK', 'ESK', 'KLG', 'KCF', 'CSD', 'KGC']
	},
	'speed': {
		name: 'GameCategorySpeed',
		modes: ['KTY', 'ETY', 'JTY', 'KTT', 'ETT', 'KCB', 'ECB', 'KBR', 'EBR', 'CAL']
	},
	'etc': {
		name: 'GameCategoryEtc',
		modes: ['KDA', 'EDA', 'JDA', 'HUN', 'KFR', 'EFR', 'JFR', 'KTF', 'ETF', 'CNC', 'XBB', 'XRG', 'KRT', 'XIG', 'KWY', 'XIM', 'XDB', 'KMK']
	},
	// 크레이지 믹스는 따로 (방 만들기 장르·모드 목록에서 기타 밑, 신 UI 로비 장르 단추 categoryCrazy)
	'crazy': {
		name: 'GameCategoryCrazy',
		modes: ['XCT', 'XCM', 'XCB']
	}
};
if (!exports.CRAZY_MIX_ENABLED) delete exports.GAME_CATEGORIES.crazy;
exports.GAME_TYPE = Object.keys(exports.RULE);
// 게임 중 참여(ljn)를 지원하는 규칙과 참여 시점
// turn: 즉시 참여 (seq 맨 끝, 라운드 사이면 다음 라운드부터) / round: 다음 라운드부터
// 게임 중에는 방 안 사람(참가자·관전자)이 귓속말을 보낼 수 없는 규칙 (짜고 고르기·정답 알려주기 방지, master.js·slave.js)
exports.NO_WHISPER_RULES = ["Unison", "Picture"];
exports.LATE_JOIN_RULES = {
	Classic: 'turn', Daneo: 'turn', Hunmin: 'turn', Free: 'turn', Numberclap: 'turn',
	Quiz: 'round', Jaqwi: 'round', Typing: 'round', Sock: 'round', Shuk: 'round', Chainbattle: 'round', Calcbattle: 'round',
	Brawl: 'round', Unison: 'round'
};
exports.EXAMPLE_TITLE = {
	'ko': "기자도지사상가이소법라고자하",
	'en': "demography",
	'ja': "いろはにほへとちりぬ"
};
exports.KKU_START_BIGRAMS = [
	"아이", "국제", "자동", "전자", "자기", "전기", "사회", "사이",
	"직접", "이중", "환경", "방사", "한국", "다중", "자연", "공기",
	"단일", "완전", "기계", "항공", "고정", "국가", "기본", "공동",
	"자유", "중간", "경제", "문화", "일반", "신경", "작은", "복합",
	"표준", "이차", "시간", "세포", "화학", "간접", "세계", "지역",
	"유전", "생물", "정보", "지방"
];
exports.INIT_SOUNDS = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
exports.VOWEL_SOUNDS = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"];
exports.MISSION_ko = ["가", "나", "다", "라", "마", "바", "사", "아", "자", "차", "카", "타", "파", "하"];
exports.MISSION_en = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z"];
exports.MISSION_jamo = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ', 'ㅏ', 'ㅐ', 'ㅓ', 'ㅔ', 'ㅗ', 'ㅜ', 'ㅡ', 'ㅣ', 'ㅑ', 'ㅕ', 'ㅛ', 'ㅠ'];
exports.MISSION_ja = ["あ","か","さ","た","な","は","ま","や","ら","わ"];
// 바보 모드(XBB) 미션: a-z, 0-9, MISSION_ko(가나다라마바사아자차카타파하) 총 50글자를 균등하게 뽑는다
exports.MISSION_XBB = exports.MISSION_en.concat(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], exports.MISSION_ko);
exports.KO_INJEONG = [
	"KRR", "KDI", "KTV", "KBS", "KPT", 
	"KHJ", "KSC", "WCH", "BTC", "KOT", 
	"DOT", "ANC", "DGM", "RAG", "JLN", 
	"LVL", "LOL", "RHV", "MMM", "MCJ", 
	"JAN", "MAP", "MKK", "MNG", "MOB", 
	"VAL", "HNK", "BRS", "BLA", "NEX", 
	"INC", "COL", "SAO", "HRH", "STA", 
	"OIJ", "KGR", "ESB", "ELW", "KMV", 
	"MAM", "OVW", "GNS", "WEB", "UNE", 
	"KPO", "VOC", "MED", "ETR", "JAT", 
	"ZEL", "CKR", "TPW", "FUR", "POK", 
	"FRC", "PSK", "HSS", "HAI", "KPM", 
	"HDC", "HAR", "HOS", "IMS", "KTN"

];
exports.EN_INJEONG = [
	"LOL", "MCJ"
];
exports.KO_THEME = [
	"30", "40", "60", "80", "90",
	"140", "190", "150", "160",
	"170", "220", "230", "240", "270",
	"310", "320", "350", "360", "420",
	"430", "440", "450", "490", "530", 
	"1001"
];
exports.EN_THEME = [
	"e05", "e08", "e12", "e13", "e15",
	"e18", "e20", "e43"
];
exports.JA_THEME = [
	"j01", "j02", "j03", "j04", "j05",
	"j06", "j07", "j08", "j09", "j10",
	"j11", "j12", "j13", "j14", "j15",
	"j16", "j17", "j18", "j19", "j20",
	"j21", "j22", "j23", "j24"
];
exports.JA_INJEONG = [
	"PLC", "EKI", "ORG", "CMP", "WRK",
	"PRD", "SRV", "CHR", "EVT", "FIC"
];
exports.IJP_EXCEPT = [
	"TPW", "40", "MMM", "MKK", "1001",
	"HRH", "MNG", "LVL", "KGR", "KRR",
	"DOT"
];
exports.QUIZ_TOPIC = [
	"MATH", "MTH2", "CAPI", "CHEM", "UNIT",
	"NUMG", "ASTR", "ARTS", "ANML", "GAME",
	"LITR", "DAJK", "CHTR", "FDCK", "SBTR",
	"PLNT", "PHYS", "MUSC", "COMP", "ECON",
	"SPRT" /*, "CNTR" */
];
exports.QUIZ_TOPIC_EN = [
	"CAPI", "CHEM", "UNIT", "ASTR", "ARTS",
	"ANML", "GAME", "LITR", "CHTR", "FDCK",
	"SBTR", "PLNT", "PHYS", "MUSC", "COMP",
	"ECON", "SPRT" /*, "CNTR" */
];
exports.KO_IJP = exports.KO_THEME.concat(exports.KO_INJEONG).filter(function (item) { return !exports.IJP_EXCEPT.includes(item); });
exports.EN_IJP = exports.EN_INJEONG.concat(exports.EN_THEME).filter(function (item) { return !exports.IJP_EXCEPT.includes(item); });
exports.JA_IJP = exports.JA_THEME.concat(exports.JA_INJEONG).filter(function (item) { return !exports.IJP_EXCEPT.includes(item); });
// ========== 크레이지 믹스 (XCT·XCM·XCB, CRAZY_MIX_PLAN.md) ==========
exports.CRAZY = {
	// 묶음별 라운드 후보. 한국어만(kro)이면 lang이 en·ja인 모드가 빠진다 (etc는 남음). 봇이 있으면 ai가 false인 모드가 빠진다.
	// 협동 모드: 네글자 이어말하기 K4R·계산 릴레이 CRL(클래식), 단어 모으기 KGC(보드, 방 제한시간 30초 미만이면 빠짐)
	POOL: {
		classic: ['KSH', 'KKT', 'KAP', 'KJM', 'KKU', 'ESH', 'EKT', 'JSH', 'KFR', 'EFR', 'XBB', 'KWY', 'KDA', 'EDA', 'HUN', 'CNC', 'K4R', 'CRL'],
		mini: ['KTY', 'ETY', 'JTY', 'KTT', 'KCB', 'KBR', 'CAL', 'KWS', 'CSQ', 'KSC', 'ESQ', 'KQZ', 'XIG'],
		board: ['KSS', 'ESS', 'KSK', 'KPF', 'KWR', 'KCF', 'KPQ', 'CSD', 'KCW', 'KGC']
	},
	// 모드 안 라운드 수 (없으면 1). 퍼즐(CSD·KCW)은 라운드 수가 판 수라 1 = 판 하나.
	// 퀴즈 모드(그림퀴즈 포함)는 주제 3개로 3라운드 → 라운드마다 다른 주제 (모드의 buildThemeQueue가 주제를 고르게 나눔).
	// 중심 찾기(KCF)도 퀴즈라 3문제 (주제는 없음)
	INNER_ROUND: { CSQ: 3, KSC: 3, ESQ: 3, KQZ: 3, KPQ: 3, KCF: 3, XIG: 5 },
	// 라운드마다 고르는 주제 수 (없으면 1)
	TOPIC_COUNT: { CSQ: 3, KSC: 3, ESQ: 3, KQZ: 3, KPQ: 3 },
	// 협동 릴레이(rule.coop: K4R·CRL)의 목표 문제 수: 인원 수 → 문제 수 (한 사람당 차례 수가 같게), 9명부터는 인원 수
	COOP_TARGET: { 2: 10, 3: 12, 4: 12, 5: 10, 6: 12, 7: 14, 8: 16 },
	INTRO_MS: 10000,  // 라운드 시작 전 안내판
	END_MS: 3000,     // 라운드가 끝나고 자기 PP를 보여 주는 시간 (그 뒤 안내판)
	// 주제: 라운드마다 하나. 한국어 = 노인정 12개 + 어인정 14개, 영어 = 영어 노인정 전부, 스피드퀴즈 = 퀴즈 주제 전부
	TOPIC_KO: [
		"30", "190", "160", "170", "220", "240", "270", "310", "360", "430", "450", "530",
		"KOT", "KTV", "RAG", "JLN", "LOL", "JAN", "MCJ", "OIJ", "KMV", "WEB", "KPO", "POK", "KPM", "KTN"
	],
	TOPIC_EN: exports.EN_THEME,
	// 라운드별 특수 규칙: 개수는 푸아송 분포(λ = min(그 모드에서 뽑을 수 있는 규칙 수 / 2, RULE_LAMBDA_MAX)),
	// 어떤 규칙을 고를지는 무게 RULE_WEIGHT(선호 : 비선호 : 나머지)로 하나씩 뽑음. 넣을 수 없는 규칙은 뽑지 않음
	RULE_PREFER: ['man', 'mis', 'dic'],
	// 따로 정한 확률로 켜는 규칙: 지원하는 모드에서 다른 규칙과 상관없이 이 확률로 켜고, 위의 개수·무게 뽑기에는 넣지 않음
	// 어인정 70% (사용자 요청 2026-11-28)
	RULE_CHANCE: { ext: 0.7 },
	// 낙장불입(one)은 비선호, 미러(mir)는 넣을 수 없는 규칙 (사용자 요청 2026-11-27)
	// 원백(obk)·장문(lng)·속담(prv)·깐깐(str)·우리말(loa)도 비선호 (사용자 요청 2026-11-28)
	// 시프트(sft)도 비선호 (사용자 요청 2026-12-05)
	RULE_DISLIKE: ['qz3', 'k43', 'k44', 'flu', 'jkp', 'ndu', 'nyh', 'rnt', 'prm', 'rnm', 'fir', 'one', 'obk', 'lng', 'prv', 'str', 'loa', 'sft'],
	RULE_BAN: ['drg', 'sur', 'ljn', 'itm', 'chs', 'chp', 'apl', 'nar', 'inf', 'nos', 'big', 'unk', 'stp', 'obo', 'trp', 'ord', 'shf', 'rhd', 'rcz', 'kro', 'mir', 'hck'],
	// 모드는 지원(rule.opts)하지만 효과가 없어 그 모드에서는 뽑지 않는 규칙.
	// 영어 끝말잇기: 매너 표를 보지 않아 매너는 언노운 워드와 같이 켤 때만 효과가 있는데, 언노운 워드는 넣을 수 없는 규칙임
	MODE_RULE_BAN: { ESH: ['man'] },
	// 선호 18: 예전 확률 비율(6)의 3배. 규칙이 많은 모드에서 선호 규칙이 6일 때의 약 2배로 나옴 (사용자 요청 2026-11-27)
	RULE_WEIGHT: { prefer: 18, dislike: 1, other: 3 },
	// λ 상한 2.5 (사용자 요청 2026-11-28, 전에는 3.5). 어인정(RULE_CHANCE)은 이 개수에 들어가지 않음
	RULE_LAMBDA_MAX: 2.5,
	RULE_MAX: 6,
	// 비선호 규칙 하나가 한 라운드에 걸릴 확률의 상한 (사용자 요청 2026-11-27: 20%를 넘지 않게, crazy.js pickRules)
	DISLIKE_MAX: 0.2,
	// 배타 묶음: 둘 이상 걸리면 하나만 남김 (방 설정 창 ready.js의 상호 배제와 같음)
	EXCLUSIVE: [
		['man', 'gen', 'shi', 'etq'],                                     // 매너 묶음
		['mid', 'fir', 'ran'],                                            // 연결 방식
		['fir', 'dod'], ['fir', 'flu'], ['ran', 'dod'], ['ran', 'flu'],  // 첫말잇기·랜덤잇기 ↔ 도돌이 금지·플러시
		['ran', 'sch'], ['ran', 'spt'],                                   // 랜덤잇기 ↔ 세컨드·토스
		['ln2', 'k32', 'k22', 'k44', 'k43', 'ln3', 'ln4', 'ln5', 'ln6', 'ln7'], // 글자 수
		['prv', 'lng', 'ln2', 'ln5'],                                     // 타자 범위
		['sft', 'prv'], ['sft', 'lng'],                                   // 시프트 ↔ 속담·장문 (2·5글자와는 같이 씀)
		['fdu', 'ndu', 'rdu'],                                            // 두음
		['nar', 'god'],
		['nos', 'nol'], ['nos', 'no2'],
		['prm', 'rnm'],
		['dic', 'arc'],
		// 넣을 수 없는 규칙 때문에 실제로는 안 생기지만 안전을 위해 둠
		['ret', 'obo'], ['itm', 'chs', 'rnt'], ['unk', 'ext'], ['unk', 'str'], ['unk', 'loa']
	],
	// 의존: 목록 중 하나 이상이 켜져 있어야 켤 수 있음
	REQUIRE: {
		prm: ['rnt'],
		eam: ['mis'], rdm: ['mis'], mpl: ['mis'],
		bbg: ['mis', 'eam', 'rdm', 'mpl', 'spt', 'stt', 'fho', 'flu', 'jkp', 'dfb'],
		chp: ['chs']
	}
};
exports.REGION = {
	'en': "en",
	'ko': "kr",
	'ja': "jp"
};
exports.KOR_STRICT = /(^|,)(1|INJEONG)($|,)/;
exports.KOR_GROUP = new RegExp("(,|^)(" + [
	"0", "1", "3", "7", "8", "11", "9",
	"16", "15", "17", "2", "18", "20", "26", "19",
	"INJEONG"
].join('|') + ")(,|$)");
exports.ENG_ID = /^[a-z]+$/i;
exports.KOR_FLAG = {
	LOANWORD: 1, // 외래어
	INJEONG: 2,	// 어인정
	SPACED: 4, // 띄어쓰기를 해야 하는 어휘
	SATURI: 8, // 방언
	OLD: 16, // 옛말
	MUNHWA: 32 // 문화어
};
exports.WP_REWARD = function () {
	return 10 + Math.floor(Math.random() * 91);
};
exports.getRule = function (mode) {
	return exports.RULE[exports.GAME_TYPE[mode]];
};

exports.BOT_NAME_TEMPLATES = [
	"나일론머스크", "모레미파솔라시도", "벼량위의포효", "원조 끄투 봇", "끄투잘하고싶어요",
	"완전 물렙", "모레미귀여워", "모레미는세계최강", "유기농 감자", "평범한 끄투러",
	"끄투가좋아", "한판해요", "나는야끄투봇", "일 동안 끄투중", "년 동안 초보",
	"우리집강아지는몹쓸강아지", "내이름은가난돈이없죠", "내이름은고난시련이죠",
	"너는내운명하셨습니다", "레몬나르고빚갚으리오", "슈크림도어가열립니다",
	"우리아이가갈라졌어요", "플란다스의개팥들었슈", "하울의무빙이오지는성",
	"헬리콥터와마법사의똥", "6백만달라는사나이", "꿔바로우많이두개더",
	"내이름은조난당했죠", "넌내게목욕값을줬어", "대추나무사람걸렸네",
	"맨체스터유나의비듬", "미녀는석유를좋아해", "외대맘을홍대는건대",
	"이상한나라의김정은", "잠자는숲속의이봉주", "지키는박사와하인들",
	"엘리베이터를위하여", "무구정관대다나다너", "호랑이바람피던시절",
	"18K반지의제왕", "넌정말극악무도회", "누구나비닐은있다", "바른먹거리풀먹어",
	"부릅뜨니숲이었어", "아프리카청춘이다", "잠오는숲속의마녀", "조선왕조씰룩쌜룩",
	"킴가산디지털단지", "팁있는다방을싣고", "귀신이고칼로리", "그놈은맛있었다",
	"그리움만싸인회", "남녀칠세부동산", "노스트라단무지", "닥터전자레인지",
	"더블에스오지명", "많이화나그런데", "말죽거리잠옷사", "박수칠때손아파",
	"반지의제왕절개", "발리에서쌩깐일", "백마타고온환자", "버뮤다삼각팬티",
	"소년탐정김정일", "소리없는정우성", "오른쪽이스웨인", "은하철도구부려",
	"전이만갑오개혁", "태정태세문단속", "태정태세비욘세",
	"가문의영광굴비", "나는난방고양이", "국립중앙방구석", "시베리안허숙희",
	"하츠네미꾸라지", "한강의기저귀", "레미콘아파트", 
	"매관MAGIC", "낙동강효리알", "난닝구머스마", "내자랑4가지","뇌송송계념탁",
	"니콜키크드만", "독수리오년째", "띵호와의증인", "메뚜기쉰라면", "명륜진샤오미",
	"모르는개산책", "미션이빨썩을", "믹서기육천원", "배숙희나빈손", "봉구스박보검",
	"브라운타이즈", "빨간망또라이", "소주소년아톰", "숙취엔견디셔", "신밧드의보험",
	"쌓이면돈이니", "아기공룡둘째", "아줌마가대왕", "안졸리냐졸려", "양들의메밀묵",
	"옥다방고양이", "옷삶아빛나데", "이웃집또털어", "인사없음트롤", "장클로드분당",
	"집수리오형제", "짱구는옷말려", "추적60인분", "축구왕숯갈비", "출산드라블록",
	"카드값줘체리", "클레오빡돌아", "클레오파트너", "탈모엔안제모", "투다리스머프",
	"티끌모아파산", "피자헛둘셋넷", "하도깝쳐체리", "한방쓰면던짐", "헨젤와그랬대",
	"배트맨교향곡", "오즈의맙소사",
	"가불의위기", "구타500", "뇌출혈씨티", "달려야하니", "동생방신기", "명란젓코난",
	"바람의점심", "반지하재앙", "발광머리앤", "밥이브라운", "백마탄환자", "브레드피토",
	"비긴이계인", "산드라불독", "이쑤신장군", "쟤시켜알바", "제시간알바", "존트럭불타",
	"초록불고기", "추잡60분", "털민웨이터", "폭행몬스터", "피구왕한무", "피부암통키", 
	"천국의계란", "톰과젤리",
	"호나우당뇨", "EF손아파", "SG원넓이", "공익인간", "궁민연금", "비달삼순", 
	"순데될라", "아침마담", "콩쥐들쥐", "태조샷건", "휴지필름", "벼락식혜", "빛과부",
];

exports.BOT_LEVEL_NAMES = {
	"-1": "바보",
	"0": "왕초보",
	"1": "초보",
	"2": "중수",
	"3": "고수",
	"4": "초고수",
	"5": "최강"
};

exports.REPORT_REASON_LABELS = {
	1: "부적절한 닉네임",
	2: "부적절한 채팅(욕설, 선정적인 내용 등)",
	3: "싸움이나 분쟁 조장",
	4: "게임 이용 방해(라먹, 중퇴 등)",
	5: "핵이나 비정상적 플레이",
	6: "기타"
};

/**
 * 크래프트 그룹 시스템
 *
 * 아이템 ID를 크래프트 그룹명에 매핑.
 * crafting DB 테이블의 item1/item2에 아이템 ID 대신 그룹명을 넣으면,
 * 해당 그룹에 속한 아이템 아무 2개로 조합이 가능해짐.
 *
 * 예: "blue_name"은 "colored_name" 그룹에 속함.
 *     crafting 테이블에 item1="colored_name", item2="colored_name", result="rainbow_name" 레시피가 있으면
 *     colored_name 그룹의 아무 아이템 2개를 조합하면 rainbow_name이 됨.
 *
 * 형식: { "아이템ID": "크래프트그룹명", ... }
 */
exports.CRAFT_GROUPS = {
	// 예시: 색깔 이름 아이템들을 "colored_name" 그룹으로 묶기
	// "blue_name": "colored_name",
	// "green_name": "colored_name",
	// "red_name": "colored_name",
	// "orange_name": "colored_name",
	// "pink_name": "colored_name",
	// "purple_name": "colored_name",
	// "indigo_name": "colored_name",

	// 예시: 그라데이션 이름 아이템들을 "gradient_name" 그룹으로 묶기
	// "gradientname_blueblue": "gradient_name",
	// "gradientname_greengreen": "gradient_name",
	// ... (이 그룹의 아무 2개 → rainbow_name)
};

exports.getCraftGroup = function (itemId) {
	return exports.CRAFT_GROUPS[itemId] || null;
};

// 개발 서버 시험용 가짜 시계: 환경 변수 KKT_FAKE_NOW(예: 2027-03-20T00:05:00+09:00)를 주고 서버를 켜면
// 이벤트 판정·판매 시작 판정만 그 시각부터 흐른다. 운영에서는 주지 않음 (없으면 진짜 시각)
var FAKE_NOW_SHIFT = process.env['KKT_FAKE_NOW'] ? (Date.parse(process.env['KKT_FAKE_NOW']) - Date.now()) || 0 : 0;
exports.eventNow = function () {
	return Date.now() + FAKE_NOW_SHIFT;
};
exports.isEventActive = function (ev) {
	var nowMs = exports.eventNow();
	var now = new Date(nowMs);
	var start = new Date(ev.start);
	var end = new Date(ev.end);
	if (start.getFullYear() === 1970) {
		var nowMD = now.getMonth() * 100 + now.getDate();
		var startMD = start.getMonth() * 100 + start.getDate();
		var endMD = end.getMonth() * 100 + end.getDate();
		return nowMD >= startMD && nowMD <= endMD;
	}
	return nowMs >= ev.start && nowMs <= ev.end;
};

exports.BOT_ITEM_WEIGHTS = {
	// "item_id": weight (default: 10)
	"nekomimi": 30,
	"rabbit_ear": 20,
	"hamster_G": 15,
	"hamster_O": 15,
	"black_mask": 5,
	"white_mask": 5,

	"rio_seonghwa": 1,
	"bokjori": 1,
	"spanner": 1,
	"rainbowcandy": 2,
	"rgb_headphone": 2,
	"gundaebere": 2,
	"invaderm": 2,
	"samsaekbere": 2,
	"brokenled": 2,	
	"seawave_cloth": 1,
	"flamingo_tube": 1,
	"beach": 1,
	"melted_icecream": 1,
	"ice_bucket": 1,
	"bingsu": 1,
	"kkn_genbg": 1,
	"kkn_hat": 1,
	"kkn_triname": 0,
	"kkn_hangulbg": 1,
	"kkn_springbg": 1,
	"kkn_hexbg": 1,

	// die10, trypophobiabg 배경: 봇 미착용
	"die10": 0,
	"trypophobiabg": 0,

	// 색깔 이름: 일반 색이름 5, 그라데이션 색이름 1
	"blue_name": 5,
	"red_name": 5,
	"purple_name": 5,
	"orange_name": 5,
	"indigo_name": 5,
	"green_name": 5,
	"pink_name": 5,
	"gradientname_blueblue": 1,
	"gradientname_greengreen": 1,
	"gradientname_indigoindigo": 1,
	"gradientname_orangeorange": 1,
	"gradientname_pinkpink": 1,
	"gradientname_purplepurple": 1,
	"gradientname_redred": 1,
	"gradientname_bluegreen": 1,
	"gradientname_blueindigo": 1,
	"gradientname_blueorange": 1,
	"gradientname_bluepink": 1,
	"gradientname_bluepurple": 1,
	"gradientname_bluered": 1,
	"gradientname_greenindigo": 1,
	"gradientname_greenorange": 1,
	"gradientname_greenpink": 1,
	"gradientname_greenpurple": 1,
	"gradientname_greenred": 1,
	"gradientname_indigoorange": 1,
	"gradientname_indigopink": 1,
	"gradientname_indigopurple": 1,
	"gradientname_indigored": 1,
	"gradientname_orangepink": 1,
	"gradientname_orangepurple": 1,
	"gradientname_orangered": 1,
	"gradientname_pinkpurple": 1,
	"gradientname_pinkred": 1,
	"gradientname_purplered": 1
};

// 끄투엔 1주년 이벤트 (2026-11-14 12:00 ~ 2026-12-15 KST)
// 이벤트 1 파티(함께 플레이한 최대 인원) / 이벤트 2 별빛: 2-1 별가루 모으기, 2-2 별에게 소원 빌기
// 별가루 색: R 열정 / Y 꿈 / G 행복 / B 희망 / P 용기
exports.ANNIV = {
	EVENT_ID: "kkn_1st",
	PARTY_CLAIM_ID: "kkn_1st_party", // 파티 보상의 받은 기록(event_claim.eventid)
	ITEM: { R: "stardust_r", Y: "stardust_y", G: "stardust_g", B: "stardust_b", P: "stardust_p" },
	// 교환 순환 순서: 두 칸 떨어진 두 별가루를 하나씩 내면 그 사이의 별가루 하나로 바꿀 수 있다 (꿈+열정 → 희망 등)
	CYCLE: ["Y", "B", "R", "G", "P"],
	// 색마다 별가루가 나오는 모드 (달가루 모으기 KWC 제외)
	MODES: {
		Y: ["KSH", "JSH", "EKK", "JKT", "EKT", "KAP", "EAP", "JAP", "KAK", "EAK", "KCB", "ECB", "KBR", "EBR", "K4R"],
		R: ["KDA", "EDA", "JDA", "KTY", "ETY", "JTY", "KTT", "ETT", "CAL", "CRL", "KKT", "KKU", "KMK"],
		G: ["KFR", "JFR", "KTF", "ETF", "KSS", "ESS", "JSS", "KSK", "ESK", "KWS", "EWS", "KCF", "KWY", "KGC"],
		B: ["KQZ", "EQZ", "CSQ", "KPQ", "EPQ", "KSC", "ESQ", "KCW", "ECW", "CCW", "HUN", "ESH"],
		P: ["XBB", "KJM", "EFR", "CNC", "KRT", "XRG", "KWR", "EWR", "KPF", "EPF", "KLG", "CSD", "XIG", "XDB", "XIM"]
	},
	MODE_COLOR: {}, // 모드 코드 → 색 (아래에서 MODES로 채움)
	TIERS: [3, 5, 10, 15, 20, 30], // 다섯 별가루가 모두 이 개수 이상이면 그 단계 보상 (2026-12-11 마감 세일로 낮춤)
	// 마감 세일 전 단계 기준: 이벤트 창이 취소선·할인율로 보여 준다. 세일 표시를 없애려면 null
	SALE_FROM: [5, 10, 25, 50, 75, 100],
	REWARDS: ["star_wand", "star_hat", "star_sunglasses", "galaxy_cloth", "shooting_stars", "rainbow_nick"],
	PARTY_TIERS: [3, 4, 5, 6, 8, 10], // 게임이 끝날 때 함께한 인원(봇 제외, 손님 포함)의 개인 최고 기록
	PARTY_REWARDS: ["party_horn", "conical_hat", "b2_1staniv", "shine_nick", "kkt_garland", "cake_cloth"],
	EXP_PER_STAR: 100, // 아이템 효과 전 경험치 몇당 별가루 1개 (임시값, [ANNIV] 로그를 보고 조정)
	MODE_MUL: { KQZ: 0.5, EQZ: 0.5 }, // 경험치를 많이 주는 스피드퀴즈
	UNKNOWN_MUL: 0.1, // 언노운 워드 방 (판당 최대 1개)
	XBB_MUL: 0.02, // 바보 모드 (판당 최대 1개)
	SOLO_MUL: 0.01, // 사람이 1명인 방: 혼자 감산 전 경험치의 1/100
	CONVERT_MAX: 999, // 한 번에 바꿀 수 있는 최대 개수
	WISH_MAX_LEN: 200
};
Object.keys(exports.ANNIV.MODES).forEach(function (c) {
	exports.ANNIV.MODES[c].forEach(function (m) { exports.ANNIV.MODE_COLOR[m] = c; });
});

// 성탄 이벤트 (2026-12-16 00:00 ~ 2027-01-16 00:00 KST): 우리의 트리를 꾸며줘! (1주년 이벤트와 연동)
// 빛을 모으는 길은 둘: (1, 주) 게임이 끝날 때 사람마다 빛을 얻는다 (2, 짬처리) 1주년 별가루를 색 상관없이 100개당 빛 2로 기부한다 (100개 미만이 남았으면 모두 내고 빛 1).
// 게임 빛은 1주년 별가루 식(Const.annivStarCount)에 EXP_PER_STAR만 3.2배로 준다 (별가루 3.2개 분량 플레이 = 빛 1, 기부는 50개 = 빛 1이라 기부 쪽이 더 박하다).
// 얻은 빛은 내 기여(event_contrib)와 서버 전체 합(shared_collecting)에 더한다. 전체 합이 단계를 넘을 때마다
// 트리가 한 단계 꾸며지고 트리 밑에 선물상자가 하나 생긴다 (누르면 그 단계 보상). 밤하늘 별에서 1주년 소원을 볼 수 있다 (오래된 순으로 단계/6만, 6단계는 모두).
exports.XMAS = {
	EVENT_ID: "kkn_26xmas",
	COUNTER_ID: "xmas_tree", // shared_collecting.id
	WISH_EVENT_ID: "kkn_1st", // 밤하늘 별: 1주년 별에게 빈 소원 중 승인된 것 (작성자는 숨김)
	// 서버 전체 빛 (사용자 확정 2026-11-20)
	TIERS: [25, 50, 100, 200, 300, 500],
	REWARDS: ["rudolph_nose", "gingerbread", "deer_headband", "xmas_nick", "xmas_bg", "snowfall_front"],
	CLAIM_MIN: 5, // 보상을 받으려면 내 빛(게임 + 기부)이 이만큼 이상
	STARDUST_PER_BUNDLE: 100, // 별가루 기부: 색 상관없이 이 개수를 한 묶음으로 (2026-12-12 50에서 바꿈)
	LIGHT_PER_BUNDLE: 2, // 한 묶음당 받는 빛
	// 별가루가 한 묶음(100개)도 안 남았을 때는 남은 별가루를 모두 내고 빛 1을 받을 수 있다 (짬처리)
	DONATE_MAX: 999, // 한 번에 기부할 수 있는 묶음
	ANNIV_DUST: ["stardust_r", "stardust_y", "stardust_g", "stardust_b", "stardust_p"],
	EXP_PER_STAR: 640, // 1주년(200)의 3.2배 (2026-11-28 2000에서 바꿈: 1만 경험치당 빛 1 → 약 3,200당 1)
	MODE_MUL: {}, // 1주년과 달리 스피드퀴즈를 깎지 않음 (2026-11-26)
	UNKNOWN_MUL: 0.1,
	XBB_MUL: 0.02,
	SOLO_MUL: 0.01
};
// 2027 벚꽃부터: 게임이 끝날 때 주는 이벤트 재화 (room.js giveEventEarn). 이벤트마다 한 줄
// { EVENT_ID, KEY: event_state.key, CHAT: 채팅 알림 언어 코드, EXP_PER_STAR, MODE_MUL, UNKNOWN_MUL, XBB_MUL, SOLO_MUL, DOUBLE_DAYS }
// 양은 1주년 별가루 식(annivStarCount), 잠수 판(득점·공격 0회)은 0. DOUBLE_DAYS: 두 배로 주는 KST 날짜 ["MM-DD", ...] (없으면 [])
// 2027 봄 벚꽃 이벤트 (2027-03-20 00:00 ~ 2027-04-20 00:00 KST): 흩날려라, 벚꽃잎!
// 게임이 끝나면 받을 꽃잎(event_state 'pending')이 쌓이고, 이벤트 창에서 떨어지는 꽃잎을 받은 만큼 pending이 줄고 가방에 꽃잎(PETAL)이 들어온다.
// 꽃잎은 교환(itemexc)으로 이벤트 아이템 6개와 바꾼다. 이벤트가 끝나면 남은 꽃잎은 회수(event.eventitem)
exports.SAKURA = {
	EVENT_ID: "kkn_27sakura",
	PETAL: "sakura_petal",
	CATCH_MAX: 200 // 한 번에 저장하는 꽃잎 상한 (창이 몇 초마다 묶어서 저장)
};
// 2027 여름 바다 낚시 (2027-07-16 00:00 ~ 2027-09-01 00:00 KST): 월척을 낚아라!
// 게임이 끝나면 미끼(event_state BAIT)가 쌓인다(EVENT_EARN). 이벤트 창에서 낚싯대를 던져 입질 때 당기면 미끼 1개로 물고기 1마리 (major.js /event/fishing/catch).
// 어떤 물고기가 몇 cm인지는 낚아 올릴 때 서버가 정한다. 놓치거나 일찍 당기면 서버에 묻지 않으므로 미끼는 그대로.
// 크기는 mm로 저장. 크기 = min + (max - min) × 난수^SIZE_POW, big 이상이면 월척 (물고기마다 약 11~14%).
// 낚시터 3곳, 곳마다 2종. open = 열리는 데 필요한 도감 종 수. 단계: 도감 2/4/6종 → 월척 2/4/6종.
// 같은 물고기 TRADE마리 → 아직 없는 물고기 중 앞 번호 1마리 (크기는 월척 아래로). 이번 주(월요일 0시부터) 물고기별 가장 큰 기록은 순위로 보여 줌.
// 저장·바꾸기·단계 받기는 도감 이벤트 공용(major.js dexRoutes). event_state 키: RES(미끼), seen(도감 비트), sp(월척 비트), n0~n5(가진 수), b0~b5(최고 크기 mm),
// claimed(받은 단계 비트), w<그 주 월요일 YYYYMMDD>:<번호>(그 주 최고 크기, 순위용). STAGES의 seen = 도감 종 수, special = 월척 종 수
exports.FISHING = {
	EVENT_ID: "kkn_27fishing",
	RES: "bait",
	FISH: [
		{ id: "goby", min: 80, max: 220, big: 190 }, // 망둥어
		{ id: "mackerel", min: 200, max: 450, big: 400 }, // 고등어
		{ id: "rockfish", min: 200, max: 500, big: 440 }, // 우럭
		{ id: "seabream", min: 250, max: 550, big: 500 }, // 감성돔
		{ id: "yellowtail", min: 500, max: 1000, big: 900 }, // 방어 (드묾)
		{ id: "tuna", min: 1000, max: 2500, big: 2200 } // 참다랑어 (전설)
	],
	SIZE_POW: 1.6,
	SPOTS: [
		{ fish: [0, 1], weight: [55, 45], open: 0 }, // 방파제
		{ fish: [2, 3], weight: [55, 45], open: 2 }, // 갯바위
		{ fish: [4, 5], weight: [75, 25], open: 4 } // 먼바다 배
	],
	TRADE: 3,
	STAGES: [
		{ seen: 2, item: "fishing_rod" },
		{ seen: 4, item: "fishing_hat" },
		{ seen: 6, item: "life_vest" },
		{ special: 2, item: "sea_nick" },
		{ special: 4, item: "breakwater" },
		{ special: 6, item: "sea_spray" }
	]
};
// 2028 봄 소풍 보물찾기 (2028-05-07 00:00 ~ 2028-06-07 00:00 KST)
// 게임이 끝나면 찾기 기회(event_state RES)가 쌓인다(EVENT_EARN). 이벤트 창의 숲 지도 9칸(덤불·바위·나무 구멍)을 누르면 기회 1번으로 보물 1개 (major.js /event/picnic/catch).
// 어떤 보물인지는 서버가 정함: 곳마다 나오는 보물이 다르고(PLACES), 가끔 황금빛(GOLD). 도감·바꾸기·단계는 바다 낚시와 같은 도감 공용 장치(dexRoutes)
exports.PICNIC = {
	EVENT_ID: "kkn_28picnic",
	RES: "chance",
	ITEMS: [{ id: "acorn" }, { id: "clover" }, { id: "pinecone" }, { id: "ladybug" }, { id: "pebble" }, { id: "feather" }], // 도토리, 네잎클로버, 솔방울, 무당벌레, 조약돌, 깃털
	GOLD: 0.12, // 황금빛으로 나올 확률
	PLACES: [
		{ items: [3, 5, 1], weight: [50, 30, 20] }, // 덤불: 무당벌레·깃털·네잎클로버(드묾)
		{ items: [4, 5, 3], weight: [55, 25, 20] }, // 바위: 조약돌·깃털·무당벌레
		{ items: [0, 2, 5], weight: [50, 40, 10] } // 나무 구멍: 도토리·솔방울·깃털
	],
	MAP: [0, 1, 2, 2, 0, 1, 1, 2, 0], // 숲 지도 3×3 칸의 곳 (0 덤불, 1 바위, 2 나무 구멍)
	TRADE: 3, // 같은 보물 이만큼 → 아직 없는 보물 1개 (황금 아님)
	STAGES: [
		{ seen: 2, item: "four_leaf_clover" },
		{ seen: 4, item: "explorer_hat" },
		{ seen: 6, item: "magnifier" },
		{ special: 2, item: "breeze_nick" },
		{ special: 4, item: "forest_glade" },
		{ special: 6, item: "butterflies" }
	]
};
// 2027 한글날: 우리말 큰사전, 말모이 (2027-09-25 00:00 ~ 2027-10-25 00:00 KST). 안내문·이름·한국어 설명에 외래어를 쓰지 않음 ('핑'은 씀)
// 한국어 놀이(RULE lang "ko")가 끝나면, 이번 판에 쓴 낱말(kkutu.js eventWord) 중 외래어·어인정이 아닌 사전 낱말
// (kkutu_ko에서 flag & 3 = 0, 품사에 INJEONG 없음)마다 그 낱말 첫 자음(된소리는 예사소리) 쪽지 1장 (room.js giveMalmoiNotes).
// 한 판에 받는 수 = 별가루 식(annivStarCount: 경험치·혼자·언노운)과 HARD_CAP 중 작은 쪽. 낱말을 가리기 어려운 놀이(RANDOM_MODES)는 그 수만큼 무작위 자음(WEIGHT 비율).
// 사전 14쪽(ㄱ~ㅎ): 쪽마다 쪽지가 NEED장 모이면 그 쪽이 엮임. 쪽을 채우고 남는 쪽지 TRADE장 → 아직 안 엮인 쪽 쪽지 1장 (major.js /event/malmoi/*).
// event_state 키: n<번호> = 그 자음 쪽지 수(쪽에 든 것 포함), claimed = 받은 단계 비트
exports.MALMOI = {
	EVENT_ID: "kkn_27malmoi",
	JAMO: ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"],
	// 첫소리 19개(ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ) → 쪽 번호
	CHO_PAGE: [0, 0, 1, 2, 2, 3, 4, 5, 5, 6, 6, 7, 8, 8, 9, 10, 11, 12, 13],
	// 쪽마다 필요한 쪽지. 1군 ㄱㄴㅁㅅㅇ 10장, 2군 ㄷㅂㅈㅊㅎ 7장, 3군 ㄹㅋㅌㅍ 5장 (슉슉 자음 묶음을 첫 자음 빈도에 맞춰 나눔, 2026-12-17 사용자 결정).
	// 모의실험(WEIGHT로 쪽지를 뽑고 바꾸기 포함) 가운값: 쪽지 약 60장이면 3쪽, 약 98장이면 7쪽, 약 166장이면 14쪽
	NEED: [10, 10, 7, 5, 10, 7, 10, 10, 7, 7, 5, 5, 5, 7],
	// 무작위 쪽지의 자음 비율 = 쪽지가 되는 사전 낱말이 실제로 쓰인 비율(%) (2026-12 개발 DB hit 기준)
	WEIGHT: [16.4, 6.6, 8.3, 0.5, 5.4, 7.1, 13.1, 17.6, 13.1, 4.2, 0.4, 1.9, 1.8, 3.7],
	TRADE: 3,
	// 한 판 상한: 경험치 500이면 약 2장, 1500이면 약 5장, 3000이면 약 9장 (EXP_PER_STAR 100), 많아도 HARD_CAP장. 10/9 한글날은 두 배
	EXP_PER_STAR: 100, MODE_MUL: { KQZ: 0.3, KRT: 0.3 }, UNKNOWN_MUL: 0.1, XBB_MUL: 0.02, SOLO_MUL: 0.01,
	HARD_CAP: 12,
	RANDOM_MODES: ["KQZ", "KRT"], // 스피드퀴즈(답이 사전 낱말이 아님)·리듬 타자(낱말 없음)
	DOUBLE_DAYS: ["10-09"],
	STAGES: [
		{ pages: 3, item: "calligraphy_brush" },
		{ pages: 5, item: "round_glasses" },
		{ pages: 7, item: "teacher_beard" },
		{ pages: 10, item: "fedora" },
		{ pages: 12, item: "manuscript_paper" },
		{ pages: 14, item: "lattice_door" }
	]
};
// 2028 한글날: 잠든 낱말 깨우기 (2028-09-20 00:00 ~ 2028-10-20 00:00 KST). 안내문·이름·한국어 설명에 외래어를 쓰지 않음 ('핑'은 씀)
// 거의 쓰이지 않은 낱말을 쓰면 점수: 판이 끝날 때 이번 판 낱말(kkutu.js eventWord)의 사전 히트를 읽어 101이면 10점, 102면 9점 … 110이면 1점
// (기본 히트 100, 낱말을 받아 줄 때 히트를 올리는 놀이(RULES)만 대상이라 처음 깨운 사람이 101을 봄. 100 이하는 특수용이라 제외).
// 같은 낱말은 사람마다 한 번만(event_words 표). 한 판에 깨우는 낱말 수 = 별가루 식(annivStarCount)과 HARD_CAP 중 작은 쪽, 한국어 놀이만, 10/9는 점수 두 배 (room.js giveWakeWords).
// event_state 키: score = 점수, claimed = 받은 단계 비트 (major.js /event/wakeword/*)
exports.WAKEWORD = {
	EVENT_ID: "kkn_28wakeword",
	RES: "score",
	RULES: ["Classic", "Daneo", "Free", "Market"], // 낱말을 받아 줄 때 사전 히트를 올리는 놀이 (classic·daneo·free·market.js)
	// 한 판 상한: 경험치 500이면 약 1개, 1500이면 약 3개, 3000이면 약 6개 (EXP_PER_STAR 150), 많아도 HARD_CAP개
	EXP_PER_STAR: 150, MODE_MUL: {}, UNKNOWN_MUL: 0.1, XBB_MUL: 0.02, SOLO_MUL: 0.01,
	HARD_CAP: 5,
	DOUBLE_DAYS: ["10-09"],
	STAGES: [
		{ score: 30, item: "oil_lamp" },
		{ score: 80, item: "sleepy_eyes" },
		{ score: 160, item: "pajamas" },
		{ score: 280, item: "dawn_nick" },
		{ score: 420, item: "old_library" },
		{ score: 600, item: "fireflies" }
	]
};
// ===== 2027 끄투엔 2주년 (2027-11-14 12:00 ~ 12-14 12:00 KST): 이벤트 행 하나에 두 이벤트 =====
// 상태는 이벤트마다 다른 STATE_ID로 event_state에 둠 (받은 단계 claimed가 서로 섞이지 않게). 이벤트가 켜졌는지는 EVENT_ID 행으로 봄
exports.ANNIV2 = { EVENT_ID: "kkn_2nd" };
// 이벤트 1. 함께 찍은 사진: 판을 끝까지 함께한 서로 다른 사람마다 사진 1장(그때 상대의 모레미 모습·별명·날짜, event_photos 표).
// 나는 잠수가 아니어야 하고 연습 판은 안 셈. 상대는 판이 끝날 때 남아 있던 사람(봇·손님 제외). room.js giveAnniv2Photos, major.js /event/photo/*
// event_state 키: photos = 찍은 사진 수, claimed = 받은 단계
exports.ANNIV2_PHOTO = {
	EVENT_ID: exports.ANNIV2.EVENT_ID,
	STATE_ID: "kkn_2nd_photo",
	RES: "photos",
	SHOW: 60, // 사진첩에 보여 줄 최근 사진 수
	STAGES: [
		{ photos: 2, item: "instant_camera" },
		{ photos: 3, item: "heart_glasses" },
		{ photos: 5, item: "b2_2ndaniv" },
		{ photos: 10, item: "photographer_vest" },
		{ photos: 15, item: "photo_frame" },
		{ photos: 20, item: "photo_studio" }
	]
};
// 이벤트 2. 모레미 오락실: 코인 1개로 오락기 한 판. 코인은 판이 끝날 때 경험치로 0~3개(EVENT_EARN, event_state coins = 번 코인)
// 또는 상점에서 1,000핑(가방의 arcade_coin = 산 코인, SHOP_SALES). 번 코인을 먼저 씀. 끝나면 번 코인은 사라지고 산 코인은 가방에서 되팔기.
// 오락기 3대(GAMES 순서 = 오락기 번호, 판정 코드는 Web/lib/kkutu/arcade_sim.js를 서버·창이 같이 씀). 판마다 서버가 씨앗값을 주고(event_plays 표),
// 창이 보낸 입력 기록을 서버가 다시 돌려 점수를 정함. event_state 키: coins = 번 코인, b<번호> = 오락기별 최고 점수, claimed = 받은 단계
exports.ANNIV2_ARCADE = {
	EVENT_ID: exports.ANNIV2.EVENT_ID,
	STATE_ID: "kkn_2nd_arcade",
	RES: "coins",
	COIN_ITEM: "arcade_coin",
	COIN_COST: 1000,
	GAMES: ["snake", "shooter", "runner"],
	// 오락기마다 목표 점수 2개 = 단계 6개 (받는 순서와 상관없이 그 오락기 최고 점수로 판단).
	// 300·900점: 사람 흉내 봇(읽는 시간·늦은 반응·조준 오차) 가운값이 대개 900~1500이라, 사람은 300은 몇 판이면, 900은 연습해야 닿게 잡음 (2026-12-18)
	// 같은 날 뱀을 15×17칸(3:2 칸·낱말 한 칸)으로, 벽돌 깨기를 자모 쏘기로 바꾼 뒤 다시 잼: 뱀 가운값 980~1820, 자모 쏘기 1250~1850, 쏘기만 하고 안 움직이면 약 200
	STAGES: [
		{ game: 0, score: 300, item: "toy_hammer" },
		{ game: 1, score: 300, item: "pixel_shades" },
		{ game: 2, score: 300, item: "retro_headphones" },
		{ game: 0, score: 900, item: "pixel_nick" },
		{ game: 1, score: 900, item: "arcade_room" },
		{ game: 2, score: 900, item: "arcade_bezel" }
	]
};
// 이벤트 동안만 상점에서 파는 복각 아이템. 게임 서버가 5분마다(켤 때도) 그 이벤트가 켜져 있으면 가격을 COST로, 끝나면 BASE(원래 값)로 바꾼다 (Game/kkutu.js syncShopSales).
// 지금 가격이 BASE·COST 중 반대쪽일 때만 바꾸므로 관리자가 다른 값으로 바꿔 둔 가격은 건드리지 않는다.
// PAYBACK이 있으면 가격이 BASE(비매품)로 돌아간 뒤에도 그 값을 기준으로 되팔 수 있다 (major.js /payback). 돈 주고만 얻는 아이템에만 넣을 것
exports.SHOP_SALES = [
	{ ID: "beach", EVENT_ID: exports.FISHING.EVENT_ID, COST: 700, BASE: -1 }, // 2026 여름 바닷가: 2027 바다 낚시 동안 700핑 (예전에 공짜로 받은 사람이 있어 PAYBACK 없음)
	{ ID: exports.ANNIV2_ARCADE.COIN_ITEM, EVENT_ID: exports.ANNIV2.EVENT_ID, COST: exports.ANNIV2_ARCADE.COIN_COST, BASE: -1, PAYBACK: exports.ANNIV2_ARCADE.COIN_COST } // 2주년 오락기 코인
];
// 아이템 강화 (사용자 사양 2026-12-18, 계획서 c:\myKKuTu\ENHANCE_PLAN.md). 대상 판정·비용·굴리기는 Web/enhance.js, 강화 길은 major.js /enhance
// 가방(box)·착용(equip) 키: 0강 = 상점 id 그대로, n강 = id + SEP + n (예: redbere__3). 키가 DOM id·jQuery 선택자에 그대로 쓰여서 밑줄로 함
// RATE[n-1] = n강으로 올릴 때 [성공, 파괴] 확률. 나머지는 실패(강 수 그대로). 비용 = 원래 값 × n/10
// PROTECT = 파괴 방지 %: 파괴가 나오면 그 확률로 실패로 돌림. 비용 배수는 Web/enhance.js protectMul
// EFFECT[n-1] = n강 아이템 효과(gEXP·gMNY·hEXP·hMNY) 배율 (게임 서버 applyEquipOptions, 클라이언트 explainGoods)
// 클라이언트는 페이지의 #ENHANCE_RULE(main.js가 Enhance.rule()로 넘김)을 읽고, 키 풀기는 body.js itemBase·itemLevel 사본
// PRICE = 값이 없는 조합 결과물을 강화할 때 효과로 매기는 값 (옵션 1당 핑). 상점 가격 규칙에서 뽑음: 경험치·핑 1%p = 100핑, 분당 경험치 1 = 50핑, 분당 핑 0.3 = 100핑
exports.ENHANCE = {
	MAX: 10,
	SEP: "__",
	RATE: [[0.8, 0], [0.65, 0], [0.5, 0], [0.35, 0], [0.2, 0], [0.5, 0.02], [0.4, 0.04], [0.3, 0.06], [0.2, 0.08], [0.1, 0.1]],
	PROTECT: [35, 50, 65, 80],
	EFFECT: [1.1, 1.2, 1.3, 1.45, 1.6, 1.75, 1.9, 2.1, 2.3, 2.5],
	PRICE: { gEXP: 10000, gMNY: 10000, hEXP: 50, hMNY: 1000 / 3 }
};
var ENHANCE_KEY = /^(.+)__([1-9]|10)$/;
// 키에서 상점 id (강화 안 한 키는 그대로)
exports.itemBase = function (key) {
	var m = typeof key === "string" && key.match(ENHANCE_KEY);

	return m ? m[1] : key;
};
// 키의 강 수 (0 = 강화 안 함)
exports.itemLevel = function (key) {
	var m = typeof key === "string" && key.match(ENHANCE_KEY);

	return m ? Number(m[2]) : 0;
};
exports.itemKey = function (base, lv) {
	return lv > 0 ? base + exports.ENHANCE.SEP + lv : base;
};
// 그 키 아이템 효과에 곱할 배율 (0강 = 1)
exports.enhanceEffect = function (key) {
	var lv = exports.itemLevel(key);

	return lv ? exports.ENHANCE.EFFECT[lv - 1] : 1;
};
// 스피드퀴즈를 깎지 않음 (MODE_MUL {}): 2027 이벤트부터 스피드퀴즈 절반을 뺌 (2026-12-18 사용자 결정)
exports.EVENT_EARN = [
	// 판당 꽃잎: 경험치 1000이면 약 17장 (EXP_PER_STAR 20, 임시값 — [EVENT] 로그를 보고 조정)
	{ EVENT_ID: exports.SAKURA.EVENT_ID, KEY: "pending", CHAT: "sakuraPetalGet", EXP_PER_STAR: 20, MODE_MUL: {}, UNKNOWN_MUL: 0.1, XBB_MUL: 0.02, SOLO_MUL: 0.01, DOUBLE_DAYS: [] },
	// 판당 미끼: 경험치 600이면 약 1개, 3000이면 약 4개 (EXP_PER_STAR 200). 광복절 두 배
	{ EVENT_ID: exports.FISHING.EVENT_ID, KEY: exports.FISHING.RES, CHAT: "fishBaitGet", EXP_PER_STAR: 200, MODE_MUL: {}, UNKNOWN_MUL: 0.1, XBB_MUL: 0.02, SOLO_MUL: 0.01, DOUBLE_DAYS: ["08-15"] },
	// 판당 찾기 기회: 미끼와 같은 양
	{ EVENT_ID: exports.PICNIC.EVENT_ID, KEY: exports.PICNIC.RES, CHAT: "picChanceGet", EXP_PER_STAR: 200, MODE_MUL: {}, UNKNOWN_MUL: 0.1, XBB_MUL: 0.02, SOLO_MUL: 0.01, DOUBLE_DAYS: [] },
	// 판당 오락기 코인(번 코인): 경험치 600이면 약 0.7개, 1500이면 약 1.6, 3000이면 약 2.9, 판당 최대 CAP개. 상태는 STATE_ID에 둠
	{ EVENT_ID: exports.ANNIV2.EVENT_ID, STATE_ID: exports.ANNIV2_ARCADE.STATE_ID, KEY: exports.ANNIV2_ARCADE.RES, CHAT: "arcCoinGet", EXP_PER_STAR: 300, CAP: 3, MODE_MUL: {}, UNKNOWN_MUL: 0.1, XBB_MUL: 0.02, SOLO_MUL: 0.01, DOUBLE_DAYS: [] }
];
// ===== 2027 끄투엔 운동회 (2027-05-14 ~ 06-14): 모드 빙고 =====
// 5×5 빙고판 24칸 = 과제(sub/event-tasks.js), 가운데는 무료 칸. 칸 배치는 사람마다 uid로 정해짐(저장 안 함).
// 판이 끝나면 게임 서버가 이룬 과제를 event_state KEY(과제 비트, TASKS 순서)에 더함(room.js giveSportsCells).
// 단계(줄 수)마다 이벤트 창에서 받음(major.js /event/sports/claim): CLAIM_KEY 비트 0~5 = 받은 단계, 비트 8·9 = 고른 머리띠(choice[0]·choice[1]).
// 5줄 단계에서 머리띠 둘 중 하나를 고르고, 12줄 단계에서 남은 하나(rest = 고르는 단계 번호)도 받음 (고르기 전에는 못 받음)
exports.SPORTS = {
	EVENT_ID: "kkn_27sports",
	KEY: "cells",
	CLAIM_KEY: "claimed",
	TASKS: ['ksh', 'kkt', 'kap', 'esh', 'long5', 'typing', 'jaqwi', 'crossword', 'daneo', 'hunmin', 'sock', 'market',
		'imground', 'calc', 'landgrab', 'rain', 'chain', 'rhythm', 'team', 'quiz3', 'coop', 'win3', 'friend', 'picture'],
	STAGES: [
		{ lines: 1, items: ["sports_baton"] },
		{ lines: 3, items: ["sports_whistle"] },
		{ lines: 5, choice: ["headband_blue", "headband_white"] },
		{ lines: 8, items: ["cheer_uniform"] },
		{ lines: 10, items: ["sports_ground"] },
		{ lines: 12, items: ["bunting_flags"], rest: 2 }
	]
};
// ===== 일일 과제 (상시, 2026-12 업데이트부터 바로) =====
// 날마다 0시(한국 시각)에 쉬움·보통·어려움 과제 하나씩, 모두에게 같은 과제. 과제 목록·고르기는 sub/event-tasks.js DAILY.
// 진행은 event_state(eventid EVENT_ID, key "YYYYMMDD:칸번호" = 진행 수, "YYYYMMDD:c" = 받은 칸 비트). 게임 끝은 room.js giveDailyProgress,
// 글자 조합은 major.js, 보상 받기는 major.js /daily/claim. 0시가 지나면 받지 않은 보상은 사라짐.
// START = 켜지는 시각(ms). 0이면 늘 켜짐 (event_state 표가 있어야 함: 이벤트 SQL이 만듦)
exports.DAILY = {
	START: 0,
	EVENT_ID: "daily",
	REWARD: [200, 300, 500] // 핑 (쉬움·보통·어려움)
};
// ===== 2027-28 눈사람 키우기 (2027-12-21 ~ 2028-02-01): 일일 과제로 눈덩이 굴리기 =====
// 이벤트 기간에 일일 과제 보상을 받을 때마다(major.js /daily/claim) 눈덩이가 굴러 크기(event_state KEY)가 1 커진다. DOUBLE_DAYS(KST)에는 2.
// 크기가 단계(size)에 닿으면 이벤트 창에서 그 단계 아이템을 받는다(major.js /event/snowman/claim, CLAIM_KEY 비트 0~5).
// 과제는 42일 × 3 = 126개(두 배 날까지 굴리면 141). 최고 단계 80 = 과제의 약 63% (쉬움·보통을 날마다 하면 닿음)
exports.SNOWMAN = {
	EVENT_ID: "kkn_27snowman",
	KEY: "size",
	CLAIM_KEY: "claimed",
	DOUBLE_DAYS: ["20271224", "20271225", "20280125", "20280126", "20280127"], // 성탄, 설 연휴
	STAGES: [
		{ size: 5, item: "snow_carrot" },
		{ size: 15, item: "twig_arms" },
		{ size: 30, item: "coal_eyes" },
		{ size: 45, item: "ice_nick" },
		{ size: 60, item: "igloo" },
		{ size: 80, item: "snowman_family" }
	]
};
Object.assign(exports, require('./game-utils'));
