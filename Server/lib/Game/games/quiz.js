/**
* Rule the words! KKuTu Online
* Copyright (C) 2017 JJoriping(op@jjo.kr)
*
* This program is free software: you can redistri-bute it and/or modify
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

// 4·5는 퀴즈 서바이벌 전용 (봇 확률 0.2·0.1은 사용자 결정, 타자 속도는 말씀이 없어 어려움과 같게)
var DIFFICULTY_CATCH_MOD = { 'qz1': 1.2, 'qz2': 0.8, 'qz3': 0.4, 4: 0.2, 5: 0.1 };
var DIFFICULTY_TYPE_MOD  = { 'qz1': 0.5, 'qz2': 1.0, 'qz3': 2.0, 4: 2.0, 5: 2.0 };

function getDiffMod(difficulty) {
	return {
		catchRate: DIFFICULTY_CATCH_MOD[difficulty] || 1.0,
		typeCoef:  DIFFICULTY_TYPE_MOD[difficulty]  || 1.0
	};
}

// 난이도별 MATH chain 값
// 4·5는 숨긴 난이도: 퀴즈 서바이벌만 숫자 4·5로 넘긴다. 방 옵션(getDifficulty)에서는 절대 나오지 않음
var DIFFICULTY_CHAIN = {
	'qz1': 0,   // 쉬움
	'qz2': 20,  // 보통
	'qz3': 40,  // 어려움
	4: 60,
	5: 80
};

// 4·5단계 문제가 없는 주제: 4·5를 달라고 하면 이 단계들에서 대신 고른다 (표시 난이도는 그대로 4·5)
var HIDDEN_LEVEL_SOURCE = {
	'CAPI': [3],
	'CNTR': [3],
	'DAJK': [2, 3]
};

function toLevel(difficulty) {
	if (difficulty === 4 || difficulty === 5) return difficulty;
	return difficulty === 'qz1' ? 1 : (difficulty === 'qz2' ? 2 : 3);
}

// 난이도별 점수 배수
var DIFFICULTY_BONUS = {
	'qz1': 20,  // 쉬움
	'qz2': 30,  // 보통
	'qz3': 40,  // 어려움
	4: 50,      // 매우 어려움 (퀴즈 서바이벌 전용)
	5: 60       // ??? (퀴즈 서바이벌 전용)
};

// 스피드퀴즈 서바이벌 (서바이벌 규칙 sur를 켠 스피드퀴즈, 2026-12-10 사용자 확정)
// - 60문제: 1~5 쉬움, 6~15 보통, 16~30 어려움, 31~45 4단계, 46~60 5단계 (4·5단계는 여기서만 나옴)
// - 힌트: 16번부터 초성 없음, 31번부터 글자 수도 없음
// - 체력은 1000 고정(room.js set). 못 맞히면(포기 포함) 50 + 5 × (문제 번호 − 1)만큼 깎이고,
//   맞히면 (내 점수 ÷ 1등이 바로 맞혔을 때 점수) × 그 피해 ÷ 12만큼 회복 (정수 반올림, 최대 체력까지)
// - 점수는 체력과 따로 game.quizScore에 쌓고 결과·보상에 쓴다 (room.js buildRoundResult)
// - 60문제를 다 풀거나, 생존자가 1명 이하이거나, 살아 있는 사람이 없으면(봇만 남음) 끝
var SURVIVAL_STAGES = 60;

function survivalDifficulty(stage) {
	if (stage <= 5) return 'qz1';
	if (stage <= 15) return 'qz2';
	if (stage <= 30) return 'qz3';
	if (stage <= 45) return 4;
	return 5;
}

function survivalDamage(stage) {
	return 50 + 5 * (stage - 1);
}

// 생존자 1명 이하(팀전은 팀 하나), 또는 살아 있는 사람이 없으면 끝
function survivalOver(my) {
	var aliveHumans = 0;

	if (Const.checkSurvivalStatus(my, DIC).gameOver) return true;
	(my.game.seq || []).forEach(function (s) {
		var p = DIC[s] || s;
		if (p && !p.robot && p.game && p.game.alive) aliveHumans++;
	});
	return aliveHumans === 0;
}

function endSurvival(my, delay) {
	var i;

	my.game.ended = true;
	my.game.late = true;
	clearTimeout(my.game.qTimer);
	clearTimeout(my.game.hintTimer);
	clearTimeout(my.game.hintTimer2);
	for (i in my.game.robots) clearTimeout(my.game.robots[i]._timer);
	clearTimeout(my.game._rrt);
	my.game._rrt = setTimeout(my.roundEnd, delay);
}

// 한 사람의 체력을 이번 피해만큼 깎는다 (0이면 KO). 돌려주는 값 = { id, hp, damage, ko }
function hitOne(my, p) {
	var ko;

	p.game.score = Math.max(0, p.game.score - my.game.damage);
	ko = p.game.score <= 0;
	if (ko) {
		p.game.alive = false;
		Const.recordSurvivalKO(my, p);
	}
	return { id: p.id, hp: p.game.score, damage: my.game.damage, ko: ko };
}

// 정답 공개 때: 살아 있는데 못 맞힌 사람의 체력을 깎는다. 포기한 사람은 포기한 순간에 이미 깎였다 (submit). 돌려주는 값 = [hitOne 결과]
function hitMissed(my) {
	var hits = [];

	(my.game.seq || []).forEach(function (s) {
		var p = DIC[s] || s;

		if (!p || !p.game || !p.game.alive) return;
		if (my.game.winner.indexOf(p.id) !== -1) return;
		if (my.game.giveup.indexOf(p.id) !== -1) return;
		hits.push(hitOne(my, p));
	});
	return hits;
}

// 아직 답하지 않은(맞히지도 포기하지도 않은) 생존자 수. 0이면 바로 정답 공개
function survivalPending(my) {
	var n = 0;

	(my.game.seq || []).forEach(function (s) {
		var p = DIC[s] || s;

		if (!p || !p.game || !p.game.alive) return;
		if (my.game.winner.indexOf(p.id) !== -1 || my.game.giveup.indexOf(p.id) !== -1) return;
		n++;
	});
	return n;
}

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
	var topics = my.opts.quizpick;
	if (topics && Array.isArray(topics) && topics.length > 0) {
		my.game.themeQueue = buildThemeQueue(topics, my.opts.survival ? SURVIVAL_STAGES : my.round);
	} else {
		my.game.themeQueue = [];
	}
	setTimeout(function () {
		R.go("①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳");
	}, 500);
	return R;
};

exports.roundReady = function () {
	var my = this;
	var topics = my.opts.quizpick;

	// 주제가 선택되지 않았거나 빈 배열이면 에러 처리
	if (!topics || !Array.isArray(topics) || topics.length === 0) {
		return;
	}

	var ijl = topics.length;

	clearTimeout(my.game.qTimer);
	clearTimeout(my.game.hintTimer);
	clearTimeout(my.game.hintTimer2);

	// 난이도 결정
	my.game.difficulty = getDifficulty(my.opts);
	my.game.difficultyBonus = DIFFICULTY_BONUS[my.game.difficulty] || 30;

	my.game.winner = [];
	my.game.giveup = [];
	my.game.primary = 0;
	my.game.round++;
	my.game.roundTime = my.time * 1000;

	// 서바이벌: 난이도·피해는 문제 번호로 정함 (방 옵션 쉬움·보통·어려움은 무시)
	if (my.opts.survival) {
		if (my.game.ended) return;
		if (my.game.round === 1) {
			(my.game.seq || []).forEach(function (s) {
				var p = DIC[s] || s;
				if (p && p.game) p.game.quizScore = 0;
			});
		}
		my.game.difficulty = survivalDifficulty(my.game.round);
		my.game.difficultyBonus = DIFFICULTY_BONUS[my.game.difficulty];
		my.game.damage = survivalDamage(my.game.round);
	}

	if (my.game.round <= (my.opts.survival ? SURVIVAL_STAGES : my.round)) {
		my.game.topic = (my.game.themeQueue && my.game.themeQueue.length > 0)
			? my.game.themeQueue.shift()
			: topics[Math.floor(Math.random() * ijl)];

		tryQuizTopic.call(my, [my.game.topic], topics, 3);
	} else {
		my.roundEnd();
	}
};

exports.turnStart = function () {
	var my = this;
	var i;

	if (!my.game.question) return;

	my.game.roundAt = (new Date()).getTime();
	my.game.hintCount = 0;
	my.game.primary = 0;
	my.game.qTimer = setTimeout(my.turnEnd, my.game.roundTime);
	my.game.hintTimer = setTimeout(function () { turnHint.call(my); }, my.game.roundTime * 0.333);
	my.game.hintTimer2 = setTimeout(function () { turnHint.call(my); }, my.game.roundTime * 0.667);

	my.byMaster('turnStart', {
		question: my.game.question,
		roundTime: my.game.roundTime
	}, true);

	for (i in my.game.robots) {
		my.readyRobot(my.game.robots[i]);
	}
};

function turnHint() {
	var my = this;

	// 서바이벌 16번 문제부터는 힌트가 하나뿐이고, 31번부터는 없다
	if (my.game.hintCount >= my.game.hints.length) return;
	my.byMaster('turnHint', {
		hint: my.game.hints[my.game.hintCount++]
	}, true);
}

exports.turnEnd = function () {
	var my = this;
	var i;

	if (my.game.late) return;

	if (my.game.question) {
		my.game.late = true;
		// 서바이벌: 못 맞힌 생존자의 체력을 깎고 그 결과를 정답 공개와 함께 보낸다.
		// 포기로 이미 게임이 끝났으면(생존자 1명 이하) 남은 사람은 깎지 않는다
		var hits = my.opts.survival ? (survivalOver(my) ? [] : hitMissed(my)) : null;
		my.byMaster('turnEnd', hits ? {
			answer: my.game.answer || "",
			hits: hits
		} : {
			answer: my.game.answer || ""
		});
		if (typeof my.sendQuizRoundEnd === 'function') {
			var _ans = my.game.answer || "";
			var _winners = (my.game.winner || []).slice();
			var _giveup = (my.game.giveup || []).slice();
			// seq의 봇은 객체라 id로 바꿔서 비교 (예전에는 맞힌 봇도 못 맞힌 사람에 "[object Object]"로 나왔음).
			// 서바이벌은 이미 탈락한 사람을 빼려고 이번에 체력이 깎인 사람에서 고른다
			var _missed = (hits ? hits.map(function (h) { return h.id; }) : (my.game.seq || []).map(function (s) { return (s && typeof s === 'object') ? s.id : s; })).filter(function (id) {
				return _winners.indexOf(id) === -1 && _giveup.indexOf(id) === -1;
			});
			my.sendQuizRoundEnd(_ans, _winners, _missed, _giveup, my.game.round, null, my.game.question);
		}
	}

	// 봇 타이머 정리 (라운드 종료 시 봇이 답을 제출하지 않도록)
	for (i in my.game.robots) {
		clearTimeout(my.game.robots[i]._timer);
	}

	clearTimeout(my.game._rrt);
	// 서바이벌: 정답 공개를 보여 준 뒤 게임 끝 (같은 문제에서 모두 탈락하면 생존자 없이 끝남)
	if (my.opts.survival && survivalOver(my)) return endSurvival(my, 3000);
	my.game._rrt = setTimeout(my.roundReady, 2500);
};

// 서바이벌에서 사람이 나가 seq에서 빠진 뒤 room.js가 부른다 (나간 사람은 room.js가 KO로 알림)
exports.checkGameOver = function () {
	var my = this;

	if (!my.opts.survival || my.game.ended || !my.game.round) return;
	if (survivalOver(my)) endSurvival(my, 2000);
};

exports.submit = function (client, text) {
	var my = this;
	var score, t, i;
	var now = (new Date()).getTime();
	// 서바이벌에서 탈락한 사람은 관전 (채팅만)
	var play = ((my.game.seq ? my.game.seq.includes(client.id) : false) || client.robot) && !(my.opts.survival && client.game && !client.game.alive);
	var gu = my.game.giveup ? my.game.giveup.includes(client.id) : false;

	if (my.game.late) return;
	if (!my.game.winner) return;

	var isCorrect = checkAnswer(text, my.game.answer, my.game.aliases, my.game.topic, my.rule.lang);

	if (my.game.winner.indexOf(client.id) == -1 && isCorrect && play && !gu) {
		t = now - my.game.roundAt;
		if (my.game.primary == 0) if (my.game.roundTime - t > 10000) {
			clearTimeout(my.game.qTimer);
			my.game.qTimer = setTimeout(my.turnEnd, 10000);
			for (i in my.game.robots) {
				if (my.game.roundTime > my.game.robots[i]._delay) {
					clearTimeout(my.game.robots[i]._timer);
					if (client != my.game.robots[i]) {
						var mod = getDiffMod(my.game.difficulty);
						var catchRate = Math.min(1.0, ROBOT_CATCH_RATE[my.game.robots[i].level] * mod.catchRate);
						if (Math.random() < catchRate) {
							var randomDelay = Math.floor(Math.random() * 90) + 10;
							var typeDelay = Math.round(ROBOT_TYPE_COEF[my.game.robots[i].level] * mod.typeCoef);
							my.game.robots[i]._timer = setTimeout(my.turnRobot, typeDelay + randomDelay, my.game.robots[i], my.game.answer);
						}
					}
				}
			}
		}
		clearTimeout(my.game.hintTimer);
		clearTimeout(my.game.hintTimer2);
		score = my.getScore(text, t);
		if (typeof score !== 'number' || isNaN(score)) {
			score = 0;
		}
		my.game.primary++;
		my.game.winner.push(client.id);
		if (!client.game) {
			client.game = { score: 0, bonus: 0, team: 0 };
		}
		if (typeof client.game.score !== 'number' || isNaN(client.game.score)) {
			client.game.score = 0;
		}
		var heal;
		if (my.opts.survival) {
			// 서바이벌: 점수는 따로 쌓고 점수 칸(game.score)은 체력. 1등이 바로 맞혔을 때 점수에 견준 비율만큼 회복
			client.game.quizScore = (client.game.quizScore || 0) + score;
			client.game.survivalSubmitted = true;
			heal = Math.min(my.opts.surHP || 500,
				client.game.score + Math.round(score / scoreAt(my, 0, 0) * my.game.damage / 12)) - client.game.score;
			client.game.score += heal;
		} else client.game.score += score;
		my.markActed(client, score); // 서바이벌도 체력 회복이 아니라 맞혀서 얻은 점수로 판정
		// 맞힌 글(value)은 보내지 않는다: 방 전체에 가므로 개발자 도구로 정답이 보였음.
		// 서바이벌의 heal은 실제로 오른 체력 (최대 체력에 막힌 만큼 빠짐) — 클라이언트가 점수 대신 이 숫자를 띄움
		client.publish('turnEnd', {
			target: client.id,
			ok: true,
			score: score,
			bonus: 0,
			heal: heal,
			totalScore: client.game.score
		}, true);
		client.invokeWordPiece(text, 0.9);
		while (my.game.hintCount < my.game.hints.length) {
			turnHint.call(my);
		}
	} else if (play && !gu && (text == "gg" || text == "ㅈㅈ")) {
		my.game.giveup.push(client.id);
		// 서바이벌: 포기한 순간 체력을 깎는다 (정답 공개 때는 다시 깎지 않음)
		client.publish('turnEnd', my.opts.survival ? {
			target: client.id,
			giveup: true,
			hits: [hitOne(my, client)]
		} : {
			target: client.id,
			giveup: true
		}, true);
	} else {
		client.chat(exports.maskChat.call(my, client, text));
	}
	// 모두 맞히거나 포기하면 바로 정답 공개. 서바이벌은 남은 생존자만 세고, 포기로 생존자가 1명 이하가 되면 그 자리에서 끝낸다
	if (play) if (my.opts.survival ? (survivalPending(my) === 0 || survivalOver(my)) : (my.game.primary + my.game.giveup.length >= my.game.seq.length)) {
		clearTimeout(my.game.hintTimer);
		clearTimeout(my.game.hintTimer2);
		clearTimeout(my.game.qTimer);
		my.turnEnd();
	}
};

// 채팅 정답 가리기 (answer-mask.js): 정답이 공개되기 전에만, 별칭도 함께. 맞힌 사람은 정답을 아는 사람으로 본다.
// submit 말고도 slave.js가 relay 없는 채팅·귓속말·정답 공개 뒤 채팅에 room.maskChat으로 부른다
exports.maskChat = function (client, text) {
	var my = this;

	if (my.game.late || !my.game.answer || !my.game.winner) return text;
	return AnswerMask.chat(my.game, client.id, text, [my.game.answer].concat(my.game.aliases || []), my.game.winner.indexOf(client.id) !== -1);
};

exports.getScore = function (text, delay) {
	return scoreAt(this, (typeof this.game.primary === 'number') ? this.game.primary : 0, delay);
};

// primary명이 먼저 맞힌 뒤 delay(ms) 만에 맞혔을 때의 점수. 서바이벌 회복량의 기준(1등이 바로 맞혔을 때)도 이 식으로 구한다
function scoreAt(my, primary, delay) {
	var hum = (typeof my.game.hum === 'number') ? my.game.hum : 1;
	var roundTime = (typeof my.game.roundTime === 'number' && my.game.roundTime > 0) ? my.game.roundTime : 1;
	var difficultyBonus = (typeof my.game.difficultyBonus === 'number') ? my.game.difficultyBonus : 30;

	// 방 인원은 경험치의 순위 배율(room.js rankMul)에서만 반영한다. 1~2명 방은 예전 식 그대로,
	// 3명 이상 방은 인원과 상관없이 처음 맞힌 사람 5, 나머지 4 (2명 방의 1등·2등과 같은 값)
	var rank = hum <= 2 ? Math.max(1, hum - primary + 3) : Math.max(4, 5 - primary);
	var tr = 1 - delay / roundTime;
	if (isNaN(tr) || tr < 0) tr = 0;
	if (tr > 1) tr = 1;

	var score = Math.pow(rank, 1.4) * (0.5 + 0.5 * tr);
	var result = Math.round(score * difficultyBonus);

	return isNaN(result) ? 0 : result;
}

exports.readyRobot = function (robot) {
	if (robot.level === -1) return;
	var my = this;
	if (my.opts.survival && robot.game && !robot.game.alive) return;
	var level = robot.level;
	var delay;
	var i;

	if (!my.game.answer) return;
	clearTimeout(robot._timer);
	robot._delay = 99999999;
	var mod = getDiffMod(my.game.difficulty);
	var catchRate = Math.min(1.0, ROBOT_CATCH_RATE[level] * mod.catchRate);
	var typeCoef = Math.round(ROBOT_TYPE_COEF[level] * mod.typeCoef);
	for (i = 0; i < 2; i++) {
		if (Math.random() < catchRate) {
			var randomDelay = Math.floor(Math.random() * 90) + 10;
			delay = my.game.roundTime / 3 * i + my.game.answer.length * typeCoef + randomDelay;
			robot._timer = setTimeout(my.turnRobot, delay, robot, my.game.answer);
			robot._delay = delay;
			break;
		}
	}
};

// 난이도 결정 함수
function getDifficulty(opts) {
	var selected = [];

	if (opts.quizeasy) selected.push('qz1');
	if (opts.quiznormal) selected.push('qz2');
	if (opts.quizhard) selected.push('qz3');

	// 선택된 난이도가 있으면 그 중에서 랜덤 선택
	if (selected.length > 0) {
		var chosen = selected[Math.floor(Math.random() * selected.length)];
		return chosen;
	}

	// 아무것도 선택 안 됐으면 랜덤
	var difficulties = ['qz1', 'qz2', 'qz3'];
	var random = difficulties[Math.floor(Math.random() * difficulties.length)];
	return random;
}

// 문제 가져오기 함수
function getQuestion(topic, difficulty, ignoreDone) {
	var my = this;
	var R = new Lizard.Tail();
	var lang = my.rule.lang;

	// MATH는 실시간 생성
	if (topic === 'MATH') {
		var chain = DIFFICULTY_CHAIN[difficulty] || 0;
		var problem = Const.generateCalcProblem(chain);

		setTimeout(function () {
			R.go({
				topic: 'MATH',
				question: problem.question,
				answer: String(problem.answer),
				aliases: null,
				difficulty: toLevel(difficulty)
			});
		}, 10);
		return R;
	}

	// MTH2(방정식·부등식, 한국어 전용)도 실시간 생성. 4·5단계 유형은 숫자 4·5로 받을 때만 나온다
	if (topic === 'MTH2') {
		var eq = Const.generateEquationProblem(toLevel(difficulty));

		setTimeout(function () {
			R.go({
				topic: 'MTH2',
				question: eq.question,
				answer: String(eq.answer),
				aliases: null,
				difficulty: toLevel(difficulty)
			});
		}, 10);
		return R;
	}

	// DB에서 문제 가져오기 (일반 스피드퀴즈는 난이도 1~3만. 4·5는 퀴즈 서바이벌 전용이라 여기서 나오면 안 됨)
	var difficultyNum = toLevel(difficulty);
	var levels = (difficultyNum >= 4 && HIDDEN_LEVEL_SOURCE[topic]) || [difficultyNum];
	var args = [];

	// 조건 추가: topic과 difficulty는 항상 포함
	args.push(['topic', topic]);
	args.push(['difficulty', levels.length > 1 ? { $in: levels } : levels[0]]);

	// ignoreDone이 false일 때만 done 제외 조건 추가 (문제 번호로)
	if (!ignoreDone) {
		args.push(['id', { $nin: Array.from(my.game.done) }]);
	}

	DB.kkutu.quiz.find(...args).on(function ($res) {
		if (!$res || $res.length === 0) return R.go(null);

		var q = pickLeastRecent($res);

		R.go({
			id: q.id,
			topic: q.topic,
			question: q.question,
			answer: lang === 'ko' ? q.answer_ko : q.answer_en,
			aliases: lang === 'ko' ? q.aliases_ko : q.aliases_en,
			difficulty: difficultyNum
		});
	});

	return R;
}

// 최근에 나온 문제를 피해서 고른다: 등장 시각(last_used, 안 나왔으면 0)이 오래된 절반 안에서 무작위.
// 그래서 한 번 나온 문제는 같은 주제·난이도의 다른 문제가 절반쯤 나올 때까지 다시 안 나온다
function pickLeastRecent(rows) {
	var times = rows.map(function (r) { return Number(r.last_used) || 0; }).sort(function (a, b) { return a - b; });
	var cutoff = times[Math.ceil(times.length / 2) - 1];
	var pool = rows.filter(function (r) { return (Number(r.last_used) || 0) <= cutoff; });

	return pool[Math.floor(Math.random() * pool.length)];
}

// 난이도가 부족할 때 대신 시도할 순서 (보통을 우선 거치고, 마지막으로 남은 난이도까지)
var DIFFICULTY_FALLBACK_ORDER = {
	'qz1': ['qz2', 'qz3'],
	'qz2': ['qz1', 'qz3'],
	'qz3': ['qz2', 'qz1']
};

// 같은 주제 안에서 difficultyOrder를 순서대로 시도해 "안 나온" 문제를 찾는다. 다 떨어지면 onExhausted 호출.
function tryDifficulties(topic, difficultyOrder, index, onExhausted) {
	var my = this;

	if (index >= difficultyOrder.length) {
		onExhausted();
		return;
	}

	var diff = difficultyOrder[index];
	getQuestion.call(my, topic, diff).then(function ($q) {
		if (!my.game.done) return;
		if ($q) {
			if (diff !== my.game.difficulty) {
				my.game.difficulty = diff;
				my.game.difficultyBonus = DIFFICULTY_BONUS[diff] || 30;
			}
			processQuestion.call(my, $q, false);
			return;
		}
		tryDifficulties.call(my, topic, difficultyOrder, index + 1, onExhausted);
	});
}

// 주제별 문제 조회 재시도 — 같은 주제 내 난이도 대체 → 중복 허용 → 최대 attemptsLeft번 다른 주제로 폴백 → MATH 폴백
function tryQuizTopic(triedTopics, candidates, attemptsLeft) {
	var my = this;
	var topic = my.game.topic;
	// 서바이벌은 문제 번호마다 난이도가 정해져 있으므로 다른 난이도로 바꾸지 않는다 (바닥나면 같은 난이도에서 중복 허용)
	var difficultyOrder = [my.game.difficulty].concat(my.opts.survival ? [] : (DIFFICULTY_FALLBACK_ORDER[my.game.difficulty] || []));

	tryDifficulties.call(my, topic, difficultyOrder, 0, function () {
		// 이 주제는 모든 난이도의 새 문제가 바닥남 → 원래 난이도로 중복 허용
		getQuestion.call(my, topic, my.game.difficulty, true).then(function($q2) {
			if (!my.game.done) return;
			if ($q2) { processQuestion.call(my, $q2, false); return; }

			var remaining = candidates.filter(function(t) { return triedTopics.indexOf(t) === -1; });
			if (attemptsLeft > 1 && remaining.length > 0) {
				var next = remaining[Math.floor(Math.random() * remaining.length)];
				triedTopics.push(next);
				my.game.topic = next;
				tryQuizTopic.call(my, triedTopics, candidates, attemptsLeft - 1);
				return;
			}

			// MATH 폴백
			my.game.topic = 'MATH';
			getQuestion.call(my, 'MATH', my.game.difficulty).then(function($qm) {
				if (!my.game.done) return;
				if ($qm) processQuestion.call(my, $qm, true);
			});
		});
	});
}

// 문제 처리 함수
function processQuestion($q, isFallback) {
	var my = this;
	var lang = my.rule.lang;

	my.game.late = false;
	my.game.question = $q.question;
	my.game.answer = $q.answer;
	my.game.aliases = $q.aliases ? $q.aliases.split(',').map(function (s) { return s.trim(); }) : [];
	if ($q.id != null) {
		my.game.done.add($q.id);
		DB.kkutu.quiz.update(['id', $q.id]).set(['last_used', Date.now()]).on();
	}

	// 힌트 생성: 1차 = N글자, 2차 = 첫 글자
	my.game.hints = getHints($q.answer, lang);
	// 서바이벌: 16번 문제부터 초성(2차) 힌트 없음, 31번부터 글자 수(1차) 힌트도 없음
	if (my.opts.survival) my.game.hints = my.game.hints.slice(0, my.game.round > 30 ? 0 : (my.game.round > 15 ? 1 : 2));

	my.byMaster('roundReady', {
		round: my.game.round,
		topic: my.game.topic,
		difficulty: my.game.difficulty,
		isFallback: !!isFallback
	}, true);
	setTimeout(my.turnStart, 2400);
}

var CHOSUNG_LIST = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// 완성형 한글 음절이면 초성을, 아니면 null을 반환
function toChosung(ch) {
	var code = ch.charCodeAt(0) - 0xAC00;
	if (code < 0 || code > 11171) return null;
	return CHOSUNG_LIST[Math.floor(code / 588)];
}

// 정답을 부분 공개 힌트로 변환: 한글은 초성, 영어/숫자는 무작위 절반(올림) 공개하고 나머지는 '?', 공백은 그대로 둔다.
function buildPartialHint(answer) {
	var chars = answer.split('');
	var alnumIndices = [];
	var result = new Array(chars.length);

	for (var i = 0; i < chars.length; i++) {
		var ch = chars[i];
		if (ch === ' ') {
			result[i] = ch;
			continue;
		}
		var chosung = toChosung(ch);
		if (chosung) {
			result[i] = chosung;
			continue;
		}
		if (/[A-Za-z0-9]/.test(ch)) {
			alnumIndices.push(i);
			continue;
		}
		result[i] = ch;
	}

	var revealCount = Math.ceil(alnumIndices.length / 2);
	var shuffled = alnumIndices.slice();
	for (var k = shuffled.length - 1; k > 0; k--) {
		var r = Math.floor(Math.random() * (k + 1));
		var tmp = shuffled[k]; shuffled[k] = shuffled[r]; shuffled[r] = tmp;
	}
	var revealSet = new Set(shuffled.slice(0, revealCount));

	for (var j = 0; j < alnumIndices.length; j++) {
		var idx = alnumIndices[j];
		result[idx] = revealSet.has(idx) ? chars[idx] : '?';
	}

	return result.join('');
}

// 힌트 생성 함수
function getHints(answer, lang) {
	var hints = [];

	// 1차 힌트: N글자
	hints.push(answer.replace(/\s/g, '').length + (lang === 'ko' ? '글자' : ' letters'));

	// 2차 힌트: 한글은 초성, 영어/숫자는 절반 공개
	hints.push(buildPartialHint(answer));
	return hints;
}

// 정답 체크 함수
function checkAnswer(input, answer, aliases, topic, lang) {
	if (!input || !answer) return false;

	// MATH·MTH2: 숫자 비교
	if (topic === 'MATH' || topic === 'MTH2') {
		return Number(input) === Number(answer);
	}

	// 영어: 대소문자/띄어쓰기 무시
	if (lang === 'en') {
		var normalize = function (s) {
			return s.toLowerCase().replace(/\s/g, '');
		};
		if (normalize(input) === normalize(answer)) return true;
		if (aliases) {
			for (var i = 0; i < aliases.length; i++) {
				if (normalize(input) === normalize(aliases[i])) return true;
			}
		}
		return false;
	}

	// 한국어: 띄어쓰기 무시, 영숫자 대소문자 무시
	var normalizeKo = function (s) {
		return s.replace(/\s/g, '').toLowerCase();
	};
	if (normalizeKo(input) === normalizeKo(answer)) return true;
	if (aliases) {
		for (var i = 0; i < aliases.length; i++) {
			if (normalizeKo(input) === normalizeKo(aliases[i])) return true;
		}
	}
	return false;
}
