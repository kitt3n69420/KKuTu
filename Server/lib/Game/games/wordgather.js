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

// 단어 모으기 (KGC): 달가루 모으기처럼 턴 없이 모두가 함께 라운드 조건에 맞는 단어를 내는 한국어 협동 모드.
// - 방 전체 점수가 목표(제한시간 ÷ 1.2 × (인원수+1) × (라운드+1))에 닿는 순간 성공: 각자 이번 라운드 점수 × 남은 시간 비율을
//   보너스로 받고 다음 라운드로. 방 설정 라운드(1~10)를 모두 성공하면 게임 끝.
// - 시간 안에 못 채우면 실패로 게임 끝. 실패한 라운드에서 낸 점수는 1/10만 남긴다 (성공한 라운드 점수는 그대로).
// - 단어 범위는 끝말잇기 어인정 범위(품사 KOR_GROUP, 어인정 허용). 단어 점수는 달가루 공식에 조건 난이도 배율을 곱한다.
// - 기존 협동 장치(rule.coop)는 1라운드·턴 수 기준이라 쓰지 않는다 (room.js에서 이 규칙만 따로 처리하는 곳: 퇴장, 관전 복원)

var Const = require('../../const');
var Lizard = require('../../sub/lizard');
var ClassicUtil = require('./classic-util');
var DB;
var DIC;

var KSH_MODE = Const.GAME_TYPE.indexOf('KSH'); // 한방 판정에 쓰는 두음법칙은 한국어 끝말잇기 기준
var DIFF_MUL = [1.0, 1.3, 1.7]; // 난이도별 단어 점수 배율: 쉬움 / 보통 / 어려움
var FAIL_KEEP = 0.1; // 실패한 라운드 점수 중 남기는 비율
var DOUBLE_CHO = [1, 4, 8, 10, 13]; // 초성 ㄲ ㄸ ㅃ ㅆ ㅉ
var DOUBLE_JONG = [2, 20]; // 종성 ㄲ ㅆ
var INIT_MAX_LEN = 10; // 첫 초성 조건은 10글자 이하만 (긴 어인정 단어로 점수를 쓸어 담지 못하게)
// 받는 단어 모양: 한글 음절·자모 낱자·숫자 (섞여도 됨, 1글자 포함). 사전 확인 전에 채팅을 걸러 DB 조회를 줄이는 용도
var WORD_RE = /^[가-힣ㄱ-ㅣ0-9]+$/;
var DOUBLE_OF = { 'ㄱ': 'ㄲ', 'ㄷ': 'ㄸ', 'ㅂ': 'ㅃ', 'ㅅ': 'ㅆ', 'ㅈ': 'ㅉ' };
var DOUBLE_JAMO = "ㄲㄸㅃㅆㅉ";

function hasTheme(code) {
	return function (w, doc) {
		return (',' + (doc.theme || '') + ',').indexOf(',' + code + ',') !== -1;
	};
}
// 초성 판정은 달가루와 같이 Const.getJamoRegex를 쓴다 (ㄱ은 ㄲ, ㄷ은 ㄸ도 포함). 자음 낱자 글자는 그 자음(된소리 포함)과 같은지 봄
function isJamo(ch, jamo) {
	return ch === jamo || ch === DOUBLE_OF[jamo];
}
function initial(jamo) {
	var re = Const.getJamoRegex(jamo);
	return function (w) { return w.length <= INIT_MAX_LEN && (re.test(w) || isJamo(w.charAt(0), jamo)); };
}
function ending(jamo) {
	var re = Const.getJamoRegex(jamo);
	return function (w) {
		var ch = w.charAt(w.length - 1);
		return re.test(ch) || isJamo(ch, jamo);
	};
}
function head(ch) {
	return function (w) { return w.charAt(0) === ch; };
}
function length(min, max) {
	return function (w) { return w.length >= min && w.length <= max; };
}
function hasDouble(w) {
	var i, k;

	for (i = 0; i < w.length; i++) {
		if (DOUBLE_JAMO.indexOf(w.charAt(i)) !== -1) return true;
		k = w.charCodeAt(i) - 0xAC00;
		if (k < 0 || k > 11171) continue;
		if (DOUBLE_CHO.indexOf(Math.floor(k / 588)) !== -1 || DOUBLE_JONG.indexOf(k % 28) !== -1) return true;
	}
	return false;
}
// 어인정 기준 끝말잇기 한방 단어: 끝 글자(두음법칙 글자 포함)로 시작하는 단어가 하나도 없음.
// 끝말잇기와 같은 통계(kkutu_stats_ko의 startall_0 = 어인정 켬, 품사 KOR_GROUP)를 쓴다 (classic.js 한방 판정과 같은 기준)
function isHanbang(w) {
	var stats = DB.statsData && DB.statsData.ko;
	var last = w.charAt(w.length - 1);
	var chars, i, n = 0;

	if (!stats) return false;
	chars = [last].concat((ClassicUtil.getSubChar.call({ mode: KSH_MODE, opts: {}, game: {} }, last) || "").split('|'));
	for (i = 0; i < chars.length; i++) {
		if (chars[i] && stats[chars[i]]) n += stats[chars[i]].startall_0 || 0;
	}
	return n <= 0;
}

// 라운드 조건 (diff: 0 쉬움 / 1 보통 / 2 어려움). 한 판 안에서는 같은 조건이 다시 나오지 않는다 (최대 10라운드 < 26개)
// 주제 코드: 430 지명, 190 동물, 270 식물, 360 음악, 350 운동, 490 컴퓨터, 240 수학, 530 화학, 310 언어
var CONDITIONS = [
	{ code: 'THEME_PLACE', diff: 0, test: hasTheme('430') },
	{ code: 'INIT_M', diff: 0, test: initial('ㅁ') },
	{ code: 'INIT_H', diff: 0, test: initial('ㅎ') },
	{ code: 'HEAD_I', diff: 0, test: head('이') },
	{ code: 'HEAD_SA', diff: 0, test: head('사') },
	{ code: 'END_O', diff: 0, test: ending('ㅇ') },
	{ code: 'END_D', diff: 0, test: ending('ㄷ') },

	{ code: 'THEME_MUSIC', diff: 1, test: hasTheme('360') },
	{ code: 'INIT_N', diff: 1, test: initial('ㄴ') },
	{ code: 'INIT_P', diff: 1, test: initial('ㅍ') },
	{ code: 'HEAD_GI', diff: 1, test: head('기') },
	{ code: 'HEAD_DA', diff: 1, test: head('다') },
	{ code: 'DOUBLE', diff: 1, test: hasDouble },
	{ code: 'LEN_6_8', diff: 1, test: length(6, 8) },
	{ code: 'LEN_9_13', diff: 1, test: length(9, 13) },
	{ code: 'END_G', diff: 1, test: ending('ㄱ') },

		{ code: 'THEME_COMPUTER', diff: 2, test: hasTheme('490') },
	{ code: 'THEME_PLANT', diff: 2, test: hasTheme('270') },
	{ code: 'THEME_ANIMAL', diff: 2, test: hasTheme('190') },
	{ code: 'THEME_SPORTS', diff: 2, test: hasTheme('350') },
	{ code: 'THEME_MATH', diff: 2, test: hasTheme('240') },
	{ code: 'THEME_CHEM', diff: 2, test: hasTheme('530') },
	{ code: 'THEME_LANG', diff: 2, test: hasTheme('310') },
	{ code: 'LEN_3', diff: 2, test: length(3, 3) },
	{ code: 'LEN_4_5', diff: 2, test: length(4, 5) },
	{ code: 'HANBANG', diff: 2, test: isHanbang, needStats: true }
];

function pickCondition(used) {
	var statsReady = !!(DB.statsReady && DB.statsReady.ko);
	var pool = CONDITIONS.filter(function (c) {
		return used.indexOf(c.code) === -1 && (!c.needStats || statsReady);
	});

	return pool[Math.floor(Math.random() * pool.length)];
}
function getTarget(time, people, round) {
	return Math.round(time * 5 / 6 * (people + 1) * (round + 1));
}
// 봇이 없는 모드라 seq는 모두 사람 id. 나간 사람은 room.js 퇴장 처리에서 seq에서 빠진다
function eachPlayer(my, fn) {
	var i, o;

	for (i in my.game.seq) {
		o = DIC[my.game.seq[i]];
		if (o && o.game) fn(o);
	}
}
// 목표를 채운 순간: 남은 시간 비율(시작 직후 1 → 끝나기 직전 0)만큼 이번 라운드 점수를 보너스로 주고 다음 라운드로
function succeed(my) {
	var players = {};
	var ratio = Math.max(0, Math.min(1, (my.game.roundTime - (Date.now() - my.game.roundAt)) / my.game.roundTime));
	var last = my.game.round >= my.round;

	my.game.late = true;
	my.game.inTurn = false;
	clearTimeout(my.game.qTimer);
	my.game.wgState = 'success';
	my.game.wgRatio = ratio;
	eachPlayer(my, function (o) {
		var bonus = Math.round(o.game.wgRound * ratio);

		o.game.score += bonus;
		players[o.id] = { delta: bonus, total: o.game.score };
	});
	my.byMaster('wordgatherResult', {
		success: true,
		last: last,
		ratio: ratio,
		roomScore: my.game.roomScore,
		target: my.game.target,
		players: players
	}, true);
	clearTimeout(my.game._rrt);
	if (last) {
		my.game._rrt = setTimeout(function () {
			my.roundEnd({ coopSuccess: true });
		}, 3000);
	} else {
		my.game._rrt = setTimeout(my.roundReady, 3000);
	}
}

exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
};
exports.getTitle = function () {
	var R = new Lizard.Tail();

	setTimeout(function () {
		R.go("①②③④⑤⑥⑦⑧⑨⑩");
	}, 500);
	return R;
};
exports.roundReady = function () {
	var my = this;
	var people = 0;

	clearTimeout(my.game.qTimer);
	clearTimeout(my.game._rrt);
	if (!my.game.wgUsed) my.game.wgUsed = [];
	my.game.round++;
	// 마지막 라운드 성공은 succeed가 바로 끝내므로 여기는 안전장치
	if (my.game.round > my.round) return my.roundEnd({ coopSuccess: true });

	my.game.late = true;
	my.game.words = [];
	my.game.roomScore = 0;
	my.game.wgState = null;
	my.game.wgRatio = 0;
	my.game.roundTime = my.time * 1000;
	my.game.condition = pickCondition(my.game.wgUsed);
	my.game.wgUsed.push(my.game.condition.code);
	// 인원수는 라운드 시작 때 남아 있는 사람 수 (중도 참여 없음)
	eachPlayer(my, function (o) {
		o.game.wgRound = 0;
		people++;
	});
	my.game.target = getTarget(my.time, people, my.game.round);

	my.byMaster('roundReady', {
		round: my.game.round,
		condition: my.game.condition.code,
		diff: my.game.condition.diff,
		target: my.game.target,
		time: my.time
	}, true);
	my.game._rrt = setTimeout(my.turnStart, 2400);
};
exports.turnStart = function () {
	var my = this;

	if (!my.game.condition) return;
	my.game.late = false;
	my.game.roundAt = Date.now();
	clearTimeout(my.game.qTimer);
	my.game.qTimer = setTimeout(my.turnEnd, my.game.roundTime);
	my.byMaster('turnStart', {
		roundTime: my.game.roundTime
	}, true);
};
// 시간 종료 = 실패: 이번 라운드 점수의 9/10을 깎고 게임 끝
exports.turnEnd = function () {
	var my = this;
	var players = {};

	if (my.game.late) return;
	my.game.late = true;
	clearTimeout(my.game.qTimer);
	my.game.wgState = 'fail';
	eachPlayer(my, function (o) {
		var cut = o.game.wgRound - Math.floor(o.game.wgRound * FAIL_KEEP);

		o.game.score -= cut;
		players[o.id] = { delta: -cut, total: o.game.score };
	});
	my.byMaster('wordgatherResult', {
		success: false,
		roomScore: my.game.roomScore,
		target: my.game.target,
		players: players
	}, true);
	clearTimeout(my.game._rrt);
	my.game._rrt = setTimeout(function () {
		my.roundEnd();
	}, 3000);
};
// 혼자 남음 (room.js 퇴장 처리가 워커에서 부름): 실패로 게임 끝.
// 라운드 중이면 시간 초과와 같이 이번 라운드 점수는 1/10만 남긴다. 혼자 감산(경험치 0.05배)은 getRewards가 인원 1명으로 건다
exports.endAlone = function () {
	var my = this;

	if (!my.game.late) return my.turnEnd();
	// 이미 끝내는 중 (실패 화면 뒤, 마지막 라운드 성공 뒤 roundEnd가 예약돼 있음)
	if (my.game.wgState === 'fail' || (my.game.wgState === 'success' && my.game.round >= my.round)) return;
	// 라운드 사이 (성공 직후·조건 안내 중): 깎을 이번 라운드 점수가 없으니 바로 끝낸다
	my.roundEnd();
};
exports.submit = function (client, text) {
	var my = this;
	var play = my.game.seq ? my.game.seq.indexOf(client.id) !== -1 : false;
	var cond = my.game.condition;
	var word;

	if (!text) return;
	word = text.trim();
	if (my.game.late || !play || !cond || !client.game) return client.chat(text);
	if (!WORD_RE.test(word) || my.game.words.indexOf(word) !== -1) return client.chat(text);

	DB.kkutu.ko.findOne(['_id', word], ['type', Const.KOR_GROUP]).limit(['theme', true]).on(function ($doc) {
		var score;

		// 그 사이 라운드가 끝났거나 다음 라운드로 넘어갔으면 버린다
		if (!my.gaming || my.game.late || my.game.condition !== cond) return;
		if (!$doc || !cond.test(word, $doc)) return client.chat(text);
		if (my.game.words.indexOf(word) !== -1) return client.chat(text);

		score = exports.getScore(word, cond.diff);
		my.game.words.push(word);
		my.game.roomScore += score;
		client.game.score += score;
		my.markActed(client, score); // 라운드 성공 시간 보너스는 내가 모은 점수(wgRound)에 비례하므로 따로 안 셈
		client.game.wgRound = (client.game.wgRound || 0) + score;
		client.invokeWordPiece(word, 0.5);
		client.publish('turnEnd', {
			target: client.id,
			value: word,
			score: score,
			totalScore: client.game.score,
			roomScore: my.game.roomScore
		}, true);
		if (my.game.roomScore >= my.game.target) succeed(my);
	});
};
exports.getScore = function (text, diff) {
	return Math.floor(2 * Math.pow(text.length, 1.3) * (DIFF_MUL[diff] || 1));
};
// 관전으로 들어온 사람에게 지금 라운드 상태를 보여주기 위한 값 (room.js export → body.js $lib.Wordgather.restore)
exports.getSpecState = function () {
	var my = this;
	var o;

	if (!my.game.condition) return null;
	o = {
		round: my.game.round,
		condition: my.game.condition.code,
		diff: my.game.condition.diff,
		target: my.game.target,
		time: my.time,
		words: my.game.words.slice(),
		roomScore: my.game.roomScore,
		state: my.game.wgState,
		ratio: my.game.wgRatio
	};
	if (!my.game.late && my.game.roundAt) o.roundTime = Math.max(0, my.game.roundTime - (Date.now() - my.game.roundAt));
	return o;
};
