/**
 * 과제 판정기 (2027 운동회 빙고부터, 일일 과제도 같이 씀)
 * 판이 끝날 때 게임 서버(room.js roundEnd)가 한 사람의 결과를 ctx로 모아 check()에 넘기면 이룬 과제 ID를 돌려준다.
 * 모든 과제는 득점이나 공격을 한 번 이상 한 판(playActed)만 센다. 크레이지 믹스처럼 설정에 따라 숨는 모드는 넣지 않는다.
 * 웹(major.js)과 게임 서버가 함께 읽으므로 다른 모듈을 부르지 않는다.
 *
 * ctx: { type 모드 코드, lang, rule, humans 이번 판에 득점·공격한 사람 수(손님 포함, 잠수 제외), humanRank 그중 등수(0 = 1등), teamWin 팀전에서 우리 팀이 이김,
 *        coop 협동 모드, coopSuccess 협동 성공, words 이번 판에 맞힌·낸 단어 수, maxLen 가장 긴 단어 글자 수, friend 행동한 친구가 같은 판에 있음 }
 */

// 과제: types = 모드 코드, rules = 규칙(그 규칙의 모든 모드), lang = 언어, test = 그 밖의 조건. 적힌 조건을 모두 맞춰야 함.
// human = 행동한 사람이 2명 이상 있어야 함 (봇이 못 들어오는 모드 포함, 이벤트 창에 표시. 잠수 손님으로 채우지 못하게 check에서도 봄)
var DEFS = {
	ksh: { types: ['KSH'] },                            // 한국어 끝말잇기
	kkt: { types: ['KKT'] },                            // 쿵쿵따
	kap: { types: ['KAP'] },                            // 앞말잇기
	esh: { types: ['ESH'] },                            // 영어 끝말잇기
	long5: { lang: 'ko', rules: ['Classic'], test: function (c) { return c.maxLen >= 5; } }, // 한국어 잇기 모드에서 5글자 이상 단어
	typing: { rules: ['Typing'] },                      // 타자 대결 (한·영·일, 긴 글)
	jaqwi: { rules: ['Jaqwi'] },                        // 자음퀴즈·스크램블
	crossword: { rules: ['Crossword'] },                // 십자말풀이
	daneo: { rules: ['Daneo'] },                        // 단어 대결
	hunmin: { rules: ['Hunmin'] },                      // 훈민정음
	sock: { rules: ['Sock'] },                          // 솎솎
	market: { types: ['KMK'] },                         // 시장에 가면
	imground: { rules: ['Imground'] },                  // 아이엠 그라운드·두부 게임
	calc: { rules: ['Calcbattle', 'Calcrelay', 'Numberclap'] }, // 계산 대결·계산 릴레이·369 게임
	landgrab: { rules: ['Landgrab'] },                  // 초성 땅따먹기
	rain: { rules: ['Raingame', 'Wordstack'] },         // 단어비·워드스택
	chain: { rules: ['Chainbattle', 'Brawl'] },         // 잇기 대결·난투 잇기
	rhythm: { rules: ['Rhythm', 'Rtype'] },             // 4패널 치기·리듬 타이퍼
	team: { test: function (c) { return !!c.teamWin; } },                   // 팀전에서 이기기
	quiz3: { rules: ['Quiz'], human: true, test: function (c) { return c.words >= 3; } }, // 스피드퀴즈 정답 3개
	coop: { test: function (c) { return !!(c.coop && c.coopSuccess); } },   // 협동 모드 성공
	win3: { human: true, test: function (c) { return c.humans >= 3 && c.humanRank === 0; } }, // 사람 3명 이상 판에서 1등
	friend: { human: true, test: function (c) { return !!c.friend; } },     // 친구와 같은 판
	picture: { rules: ['Picture'], human: true },       // 그림퀴즈
	// 아래는 일일 과제에서만 씀
	csq: { types: ['CSQ'] },                            // 자음퀴즈(초성퀴즈)
	ko: { lang: 'ko' },                                 // 한국어 모드 아무거나
	win: { human: true, test: function (c) { return c.humans >= 2 && c.humanRank === 0; } } // 사람 2명 이상 판에서 1등
};
exports.ALL = Object.keys(DEFS);
exports.HUMAN = exports.ALL.filter(function (id) { return DEFS[id].human; });

function pass(def, c) {
	if (def.types && def.types.indexOf(c.type) === -1) return false;
	if (def.rules && def.rules.indexOf(c.rule) === -1) return false;
	if (def.lang && def.lang !== c.lang) return false;
	return !def.test || def.test(c);
}
// ids 중 이번 판에 이룬 과제 ID 목록
exports.check = function (ids, ctx) {
	if (!ctx || !ctx.acted) return [];
	return ids.filter(function (id) { return DEFS[id] && pass(DEFS[id], ctx) && (!DEFS[id].human || ctx.humans >= 2); });
};
// 모드로 정해지는 과제의 모드 코드 목록 (창의 설명에 모드 이름을 쓰려고). gameType = Const.GAME_TYPE, rule = Const.RULE.
// 모드와 상관없는 과제(test만 있음)와 따로 설명이 있는 과제는 빈 목록
exports.modesOf = function (id, gameType, rule) {
	var def = DEFS[id];
	if (!def || (!def.types && !def.rules) || def.test) return [];
	return gameType.filter(function (t) { return rule[t] && pass(def, { type: t, rule: rule[t].rule, lang: rule[t].lang }); });
};

// ===== 빙고판 =====
// 칸 배치는 사람마다 다르고 늘 같다(uid와 이벤트 ID로 섞음, 저장하지 않음). 25칸 중 가운데(12번)는 무료 칸(null)
function seedOf(str) {
	var h = 2166136261, i;
	for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
	return h;
}
function rand32(a) {
	return function () {
		a = (a + 0x6D2B79F5) >>> 0;
		var t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
exports.bingoLayout = function (uid, eventId, ids) {
	var list = ids.slice(), rnd = rand32(seedOf(eventId + ":" + uid)), i, j, t;
	for (i = list.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = list[i]; list[i] = list[j]; list[j] = t; }
	list.splice(12, 0, null);
	return list;
};
// 빙고 줄 (가로 5, 세로 5, 대각선 2). done(칸 번호) = 그 칸을 채웠는지
var LINES = (function () {
	var L = [], i;
	for (i = 0; i < 5; i++) {
		L.push([0, 1, 2, 3, 4].map(function (k) { return i * 5 + k; }));
		L.push([0, 1, 2, 3, 4].map(function (k) { return k * 5 + i; }));
	}
	L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
	return L;
})();
exports.BINGO_LINES = LINES;
// layout과 채운 과제 비트(mask, ids 순서)로 줄 수
exports.bingoCount = function (layout, ids, mask) {
	var done = layout.map(function (id) { return id === null || !!(mask & (1 << ids.indexOf(id))); });
	return LINES.filter(function (line) { return line.every(function (k) { return done[k]; }); }).length;
};
// 과제 ID 목록 → 비트 (ids 순서)
exports.maskOf = function (ids, done) {
	return done.reduce(function (m, id) { var i = ids.indexOf(id); return i === -1 ? m : (m | (1 << i)); }, 0);
};

// ===== 일일 과제 (const.js DAILY) =====
// 날마다 쉬움·보통·어려움 하나씩. 모든 사람에게 같은 과제(날짜로 섞음, 저장하지 않음) → 같은 과제를 하는 사람끼리 모여 할 수 있음.
// kind: play = 그 과제(DEFS)를 이룬 판 수. 다른 사람(사람 2명 이상)과 한 판만 셈
//       exp = 얻은 경험치(이벤트 배수까지 곱한 값) / piece = 얻은 글자 조각 수 / craft = 글자 조합소에서 만든 단어 수(웹이 셈)
// 같은 날 세 칸에 같은 과제가 나오지 않게 고른다. 창의 문구는 언어 키 dailyTask_<id> ({V1} = goal)
var DAILY = [
	[ // 쉬움
		{ id: 'ksh', kind: 'play', goal: 1 }, { id: 'daneo', kind: 'play', goal: 1 }, { id: 'esh', kind: 'play', goal: 1 },
		{ id: 'ko', kind: 'play', goal: 2 }, { id: 'csq', kind: 'play', goal: 1 },
		{ id: 'exp', kind: 'exp', goal: 3000 }, { id: 'piece', kind: 'piece', goal: 3 }, { id: 'craft', kind: 'craft', goal: 1 }
	],
	[ // 보통
		{ id: 'ksh', kind: 'play', goal: 3 }, { id: 'daneo', kind: 'play', goal: 3 }, { id: 'esh', kind: 'play', goal: 2 },
		{ id: 'ko', kind: 'play', goal: 5 }, { id: 'csq', kind: 'play', goal: 2 },
		{ id: 'exp', kind: 'exp', goal: 10000 }, { id: 'piece', kind: 'piece', goal: 6 }, { id: 'craft', kind: 'craft', goal: 2 },
		{ id: 'win', kind: 'play', goal: 1 }
	],
	[ // 어려움
		{ id: 'ksh', kind: 'play', goal: 5 }, { id: 'daneo', kind: 'play', goal: 5 }, { id: 'esh', kind: 'play', goal: 3 },
		{ id: 'ko', kind: 'play', goal: 10 }, { id: 'csq', kind: 'play', goal: 4 },
		{ id: 'exp', kind: 'exp', goal: 25000 }, { id: 'piece', kind: 'piece', goal: 12 },
		{ id: 'win', kind: 'play', goal: 3 }, { id: 'win3', kind: 'play', goal: 1 }
	]
];
exports.DAILY = DAILY;
var DAY = 86400000, KST = 9 * 3600000;
// 한국 시각 날짜 "YYYYMMDD" (now = Const.eventNow())
exports.dailyDay = function (now) {
	return new Date(now + KST).toISOString().slice(0, 10).replace(/-/g, "");
};
// 다음 0시(한국 시각)
exports.dailyResetAt = function (now) {
	return (Math.floor((now + KST) / DAY) + 1) * DAY - KST;
};
// 그날의 과제 3개 [쉬움, 보통, 어려움]
exports.dailyOf = function (day) {
	var rnd = rand32(seedOf("daily:" + day)), used = [];
	return DAILY.map(function (list) {
		var left = list.filter(function (t) { return used.indexOf(t.id) === -1; });
		var t = left[Math.floor(rnd() * left.length)];
		used.push(t.id);
		return t;
	});
};
// 이번 판으로 늘어나는 양. ctx는 check()와 같고 exp(얻은 경험치)·pieces(얻은 글자 조각 수)가 더 있음
exports.dailyGain = function (t, ctx) {
	if (!ctx || !ctx.acted) return 0;
	if (t.kind === 'play') return (ctx.humans >= 2 && DEFS[t.id] && pass(DEFS[t.id], ctx)) ? 1 : 0;
	if (t.kind === 'exp') return Math.max(0, Math.round(ctx.exp || 0));
	if (t.kind === 'piece') return Math.max(0, ctx.pieces || 0);
	return 0;
};
