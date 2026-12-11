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

var Const = require('../../const');
var Lizard = require('../../sub/lizard');
var AnswerMask = require('./answer-mask');
var DB;
var DIC;

var ROBOT_CATCH_RATE = [0.1, 0.3, 0.5, 0.7, 0.99, 1];
var ROBOT_TYPE_COEF = [2000, 1200, 800, 300, 0, 0];
var robotTimers = {};

exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
};

// 주제를 공평하게 분배한 순서 배열을 만든다.
function buildThemeQueue(topics, rounds) {
	var pool = [];
	var remaining = rounds;

	while (remaining >= topics.length) {
		for (var i = 0; i < topics.length; i++) pool.push(topics[i]);
		remaining -= topics.length;
	}

	if (remaining > 0) {
		var rest = topics.slice();
		for (var j = 0; j < remaining; j++) {
			var idx = Math.floor(Math.random() * rest.length);
			pool.push(rest[idx]);
			rest.splice(idx, 1);
		}
	}

	for (var k = pool.length - 1; k > 0; k--) {
		var r = Math.floor(Math.random() * (k + 1));
		var tmp = pool[k]; pool[k] = pool[r]; pool[r] = tmp;
	}
	return pool;
}

exports.getTitle = function () {
	var R = new Lizard.Tail();
	var my = this;

	my.game.done = new Set();
	my.game.themeQueue = buildThemeQueue(my.opts.injpick, my.round);
	setTimeout(function () {
		R.go("①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳");
	}, 500);
	return R;
};
exports.roundReady = function () {
	var my = this;
	var ijl = my.opts.injpick.length;

	clearTimeout(my.game.qTimer);
	clearTimeout(my.game.hintTimer);
	clearTimeout(my.game.hintTimer2);
	my.game.themeBonus = 0.3 * Math.log(0.6 * ijl + 1);
	my.game.winner = [];
	my.game.giveup = [];
	my.game.primary = 0;
	my.game.round++;
	my.game.roundTime = my.time * 1000;
	if (my.game.round <= my.round) {
		my.game.theme = my.game.themeQueue.shift() || my.opts.injpick[Math.floor(Math.random() * ijl)];
		getAnswer.call(my, my.game.theme).then(function ($ans) {
			if (!my.game.done) return;

			// $ans가 null인 경우 done 목록 무시하고 재시도
			if (!$ans) {
				// done 목록 무시하고 재시도
				getAnswer.call(my, my.game.theme, false, true).then(function ($ans2) {
					if (!my.game.done) return;

					if (!$ans2) {
						console.error("[JAQWI] Retry also returned null! No words available for theme: " + my.game.theme);
						my.game.late = true;
						my.byMaster('turnEnd', { answer: "", error: "NO_WORD_FOUND" });
						my.game._rrt = setTimeout(my.roundReady, 2500);
						return;
					}

					processAnswer.call(my, $ans2);
				});
				return;
			}

			processAnswer.call(my, $ans);
		});
	} else {
		my.roundEnd();
	}
};
exports.turnStart = function () {
	var my = this;
	var i;

	if (!my.game.answer) return;

	var gType = Const.GAME_TYPE[my.mode];
	if (gType == "ESQ") {
		// ESQ: ceil(len/2)개 표시, floor(len/2)개 "?" (고정 개수, 랜덤 위치, 최소 1개 마스킹)
		var ansLen = my.game.answer._id.length;
		my.game.conso = getConsonants(my.game.answer._id, Math.min(Math.ceil(ansLen / 2), ansLen - 1), false, gType);
	} else {
		my.game.conso = getConsonants(my.game.answer._id, 1, my.opts.vowel, gType);
	}
	my.game.roundAt = (new Date()).getTime();
	my.game.meaned = 0;
	my.game.primary = 0;
	my.game.qTimer = setTimeout(my.turnEnd, my.game.roundTime);
	my.game.hintTimer = setTimeout(function () { turnHint.call(my); }, my.game.roundTime * 0.333);
	my.game.hintTimer2 = setTimeout(function () { turnHint.call(my); }, my.game.roundTime * 0.667);
	my.byMaster('turnStart', {
		char: my.game.conso,
		roundTime: my.game.roundTime
	}, true);

	for (i in my.game.robots) {
		my.readyRobot(my.game.robots[i]);
	}
};
function turnHint() {
	var my = this;

	my.byMaster('turnHint', {
		hint: my.game.hint[my.game.meaned++]
	}, true);
}
exports.turnEnd = function () {
	var my = this;

	// 이미 턴이 종료되었으면 중복 실행 방지
	if (my.game.late) return;

	if (my.game.answer) {
		my.game.late = true;
		my.byMaster('turnEnd', {
			answer: my.game.answer ? my.game.answer._id : ""
		});
		if (typeof my.sendQuizRoundEnd === 'function') {
			var _ans = my.game.answer._id;
			var _winners = (my.game.winner || []).slice();
			var _giveup = (my.game.giveup || []).slice();
			// seq의 봇은 객체라 id로 바꿔서 비교 (예전에는 맞힌 봇도 못 맞힌 사람에 "[object Object]"로 나왔음)
			var _missed = (my.game.seq || []).map(function (s) { return (s && typeof s === 'object') ? s.id : s; }).filter(function (id) {
				return _winners.indexOf(id) === -1 && _giveup.indexOf(id) === -1;
			});
			// 스크램블·스펠링 퀴즈는 섞이거나 가려진 글자가 문제. 자음퀴즈는 정답에서 바로 보이니 넣지 않는다
			var _q = Const.GAME_TYPE[my.mode] == "CSQ" ? null : my.game.conso;
			my.sendQuizRoundEnd(_ans, _winners, _missed, _giveup, my.game.round, null, _q);
		}
	}
	// 기존 타이머가 있으면 취소 후 새로 등록
	clearTimeout(my.game._rrt);
	my.game._rrt = setTimeout(my.roundReady, 2500);
};
exports.submit = function (client, text) {
	var my = this;
	var score, t, i;
	var $ans = my.game.answer;
	var now = (new Date()).getTime();
	var play = (my.game.seq ? my.game.seq.includes(client.id) : false) || client.robot;
	var gu = my.game.giveup ? my.game.giveup.includes(client.id) : false;

	if (my.game.late) return;
	if (!$ans) return;
	if (!my.game.winner) return;
	if (my.game.winner.indexOf(client.id) == -1
		&& text == $ans._id
		&& play && !gu
	) {
		t = now - my.game.roundAt;
		if (my.game.primary == 0) if (my.game.roundTime - t > 10000) { // 가장 먼저 맞힌 시점에서 10초 이내에 맞히면 점수 약간 획득
			clearTimeout(my.game.qTimer);
			my.game.qTimer = setTimeout(my.turnEnd, 10000);
			for (i in my.game.robots) {
				if (my.game.roundTime > my.game.robots[i]._delay) {
					clearTimeout(my.game.robots[i]._timer);
					if (client != my.game.robots[i]) if (Math.random() < ROBOT_CATCH_RATE[my.game.robots[i].level]) {
						// Race condition 방지: 각 봇마다 10~100ms 랜덤 지연 추가
						var randomDelay = Math.floor(Math.random() * 90) + 10;
						my.game.robots[i]._timer = setTimeout(my.turnRobot, ROBOT_TYPE_COEF[my.game.robots[i].level] + randomDelay, my.game.robots[i], text);
					}
				}
			}
		}
		clearTimeout(my.game.hintTimer);
		score = my.getScore(text, t);
		// 방어 코드: score가 유효한 숫자인지 확인
		if (typeof score !== 'number' || isNaN(score)) {
			score = 0;
		}
		my.game.primary++;
		my.game.winner.push(client.id);
		// 방어 코드: client.game 및 client.game.score 확인
		if (!client.game) {
			client.game = { score: 0, bonus: 0, team: 0 };
		}
		if (typeof client.game.score !== 'number' || isNaN(client.game.score)) {
			client.game.score = 0;
		}
		client.game.score += score;
		my.markActed(client, score);
		// 맞힌 글(value)은 보내지 않는다: 방 전체에 가므로 개발자 도구로 정답이 보였음
		client.publish('turnEnd', {
			target: client.id,
			ok: true,
			score: score,
			bonus: 0,
			totalScore: client.game.score
		}, true);
		client.invokeWordPiece(text, 0.9);
		while (my.game.meaned < my.game.hint.length) {
			turnHint.call(my);
		}
	} else if (play && !gu && (text == "gg" || text == "ㅈㅈ")) {
		my.game.giveup.push(client.id);
		client.publish('turnEnd', {
			target: client.id,
			giveup: true
		}, true);
	} else {
		client.chat(exports.maskChat.call(my, client, text));
	}
	if (play) if (my.game.primary + my.game.giveup.length >= my.game.seq.length) {
		clearTimeout(my.game.hintTimer);
		clearTimeout(my.game.hintTimer2);
		clearTimeout(my.game.qTimer);
		my.turnEnd();
	}
};
// 채팅 정답 가리기 (answer-mask.js): 정답이 공개되기 전에만. 맞힌 사람은 정답을 아는 사람으로 본다.
// submit 말고도 slave.js가 relay 없는 채팅·귓속말·정답 공개 뒤 채팅에 room.maskChat으로 부른다
exports.maskChat = function (client, text) {
	var my = this;

	if (my.game.late || !my.game.answer || !my.game.winner) return text;
	return AnswerMask.chat(my.game, client.id, text, [my.game.answer._id], my.game.winner.indexOf(client.id) !== -1);
};
exports.getScore = function (text, delay) {
	var my = this;
	// 방어 코드: 필수 값들의 유효성 검증
	var hum = (typeof my.game.hum === 'number') ? my.game.hum : 1;
	var primary = (typeof my.game.primary === 'number') ? my.game.primary : 0;
	var roundTime = (typeof my.game.roundTime === 'number' && my.game.roundTime > 0) ? my.game.roundTime : 1;
	var themeBonus = (typeof my.game.themeBonus === 'number' && !isNaN(my.game.themeBonus)) ? my.game.themeBonus : 1;

	// 방 인원은 순위 배율(room.js rankMul)에서 주로 반영한다. 문제 점수에 넣는 인원은 2명까지 그대로, 그 뒤로는 서서히 늘다가 4에 수렴
	// (3명 2.79, 4명 3.26, 6명 3.73, 10명 3.96). 3명 이상 방에서는 맞히기만 하면 2명 방 2등만큼(rank 4)은 받는다.
	var rank = hum <= 2 ? Math.max(1, hum - primary + 3) : Math.max(4, (4 - 2 * Math.exp(-(hum - 2) / 2)) - primary + 3);
	var tr = 1 - delay / roundTime;
	if (isNaN(tr) || tr < 0) tr = 0;
	if (tr > 1) tr = 1;

	var score = 10 * Math.pow(rank, 1.4) * (0.5 + 0.5 * tr);
	var result = Math.round(score * themeBonus);

	// NaN 방어
	return isNaN(result) ? 0 : result;
};
exports.readyRobot = function (robot) {
	if (robot.level === -1) return;
	var my = this;
	var level = robot.level;
	var delay, text;
	var i;

	if (!my.game.answer) return;
	clearTimeout(robot._timer);
	robot._delay = 99999999;
	for (i = 0; i < 2; i++) {
		if (Math.random() < ROBOT_CATCH_RATE[level]) {
			text = my.game.answer._id;
			// Race condition 방지: 각 봇마다 10~100ms 랜덤 지연 추가
			var randomDelay = Math.floor(Math.random() * 90) + 10;
			delay = my.game.roundTime / 3 * i + text.length * ROBOT_TYPE_COEF[level] + randomDelay;
			robot._timer = setTimeout(my.turnRobot, delay, robot, text);
			robot._delay = delay;
			break;
		} else continue;
	}
};
function getConsonants(word, lucky, isVowel, mode) {
	var R = "";
	var i, len = word.length;
	var c;
	var rv = [];

	lucky = lucky || 0;
	if (mode == "ESQ") {
		// ESQ: 첫 글자는 항상 표시, 나머지 중 lucky개를 랜덤 표시
		rv.push(0);
		lucky--;
		while (lucky > 0) {
			c = Math.floor(Math.random() * (len - 1)) + 1;
			if (rv.includes(c)) continue;
			rv.push(c);
			lucky--;
		}
		for (i = 0; i < len; i++) {
			if (rv.includes(i)) {
				R += word.charAt(i);
			} else {
				R += "?";
			}
		}
		return R;
	} else if (mode == "KSC") {
		if (lucky == 1) {
			var arr = word.split('');
			for (var j = arr.length - 1; j > 0; j--) {
				var k = Math.floor(Math.random() * (j + 1));
				var temp = arr[j];
				arr[j] = arr[k];
				arr[k] = temp;
			}
			return arr.join('');
		}
		while (lucky > 0) {
			c = Math.floor(Math.random() * len);
			if (rv.includes(c)) continue;
			rv.push(c);
			lucky--;
		}
		for (i = 0; i < len; i++) {
			if (rv.includes(i)) {
				R += word.charAt(i);
			} else {
				R += "○";
			}
		}
		return R;

	} else {
		while (lucky > 0) {
			c = Math.floor(Math.random() * len);
			if (rv.includes(c)) continue;
			rv.push(c);
			lucky--;
		}
		for (i = 0; i < len; i++) {
			c = word.charCodeAt(i) - 44032;

			if (c < 0 || rv.includes(i)) {
				R += word.charAt(i);
				continue;
			}

			if (isVowel) {
				c = Math.floor(c % 588 / 28);
				R += Const.VOWEL_SOUNDS[c];
			} else {
				c = Math.floor(c / 588);
				R += Const.INIT_SOUNDS[c];
			}
		}
		return R;
	}
}
function processAnswer($ans) {
	var my = this;
	var gType = Const.GAME_TYPE[my.mode];

	my.game.late = false;
	my.game.answer = $ans;
	if (gType == "ESQ") {
		// ESQ: 뜻이 길면 마스킹, 짧으면 67% 글자 표시 (최소 1개 마스킹)
		$ans.mean = ($ans.mean.length > 20) ? maskText($ans.mean, $ans._id) : getConsonants($ans._id, Math.min(Math.ceil($ans._id.length * 0.67), $ans._id.length - 1), false, gType);
	} else {
		// 뜻이 길면 마스킹된 뜻을 사용하고, 짧으면 초성을 사용
		$ans.mean = ($ans.mean.length > 20) ? maskText($ans.mean, $ans._id) : getConsonants($ans._id, Math.round($ans._id.length / 2), my.opts.vowel, gType);
	}
	my.game.hint = getHint($ans, my.opts.vowel, gType);
	my.byMaster('roundReady', {
		round: my.game.round,
		theme: my.game.theme
	}, true);
	setTimeout(my.turnStart, 2400);
}
function getHint($ans, isVowel, mode) {
	var R = [];
	var h1;
	if (mode == "ESQ") {
		var len = $ans._id.length;
		// 힌트1: 67% 글자 표시 (33% "?", 위치 랜덤, 최소 1개 마스킹)
		R.push(getConsonants($ans._id, Math.min(Math.ceil(len * 0.67), len - 1), false, mode));
		// 힌트2: 83% 글자 표시 (17% "?", 위치 랜덤, 최소 1개 마스킹)
		R.push(getConsonants($ans._id, Math.min(Math.ceil(len * 0.83), len - 1), false, mode));
		return R;
	}
	if (mode == "KSC") {
		var len = $ans._id.length;
		// Hint 1
		R.push(getConsonants($ans._id, Math.floor(len * 0.33) + 1, false, mode));
		// Hint 2
		R.push(getConsonants($ans._id, Math.floor(len * 0.66) + 1, false, mode));
		return R;
	}

	// $ans.mean은 이미 processAnswer에서 마스킹되어 있음
	h1 = $ans.mean;
	var h2;

	R.push(h1);
	do {
		h2 = getConsonants($ans._id, Math.ceil($ans._id.length / 2), isVowel);
	} while (h1 == h2);
	R.push(h2);

	return R;
}
function getAnswer(theme, nomean, ignoreDone) {
	var my = this;
	var R = new Lizard.Tail();
	var args = ignoreDone ? [] : [['_id', { $nin: Array.from(my.game.done) }]];
	var lang = my.rule.lang;
	var gType = Const.GAME_TYPE[my.mode];

	args.push(['theme', new RegExp("(,|^)(" + theme + ")(,|$)")]);
	if (lang === 'ko') {
		args.push(['type', Const.KOR_GROUP]);
	} else {
		args.push(['_id', Const.ENG_ID]);
	}
	args.push(['flag', { $lte: 7 }]);
	DB.kkutu[lang].find.apply(my, args).on(function ($res) {
		if (!$res) return R.go(null);
		var pick;
		var len = $res.length;

		if (!len) return R.go(null);
		do {
			pick = Math.floor(Math.random() * len);
			var word = $res[pick];
			var isValid = true;
			var wlen = word._id.length;
			if (wlen < 2) isValid = false;
			else if (word.type != "INJEONG" && word.mean.length < 0) isValid = false;
			if (gType == "KSC" && wlen < 4) isValid = false;
			if (!my.opts.unlimited) {
				var minLen, maxLen;
				if (gType == "KSC") { minLen = 4; maxLen = 7; }
				else if (gType == "ESQ") { minLen = 3; maxLen = 10; }
				else { minLen = 3; maxLen = 7; }
				if (wlen < minLen || wlen > maxLen) isValid = false;
			}
			if (isValid) {
				return R.go(word);
			}
			$res.splice(pick, 1);
			len--;
		} while (len > 0);
		R.go(null);
	});
	return R;
}

function maskText(text, answer) {
	if (!answer || answer.length === 0) return text;

	var mask = new Array(text.length).fill(false);
	var found = false;
	var lowerAns = answer.toLowerCase();
	var lowerText = text.toLowerCase();

	for (var i = 0; i < text.length; i++) {
		for (var len = 2; i + len <= text.length; len++) {
			var sub = lowerText.substr(i, len);
			if (lowerAns.includes(sub)) {
				for (var k = 0; k < len; k++) mask[i + k] = true;
				found = true;
			}
		}
	}

	if (found) {
		var censored = "";
		for (var i = 0; i < text.length; i++) {
			censored += mask[i] ? "○" : text[i];
		}
		return censored;
	} else {
		return text;
	}
}