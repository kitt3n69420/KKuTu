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
var MissionTable = require('./mission-table');
var DB;
var DIC;

const ROBOT_START_DELAY = [1200, 800, 400, 200, 0, 0];
const ROBOT_TYPE_COEF = [1250, 750, 500, 250, 0, 0];
const ROBOT_THINK_COEF = [4, 2, 1, 0, 0, 0];
const ROBOT_HIT_LIMIT = [4, 2, 1, 0, 0, 0];
const ROBOT_LENGTH_LIMIT = [3, 6, 12, 24, 80, 80];
const ROBOT_CANDIDATE_LIMIT = [10, 20, 40, 80, 40, 40];
const SPECIAL_MOVE_PROB = [0, 0, 0.1, 0.25, 0.4, 0.4];
const PERSONALITY_CONST = [0, 0, 0.5, 0.8, 0.99, 0.99];
const PREFERRED_CHAR_PROB = [0.6, 0.7, 0.8, 0.9, 1.0, 1.0];

// Helper function to get player ID (supports both robot objects and player ID strings)
function getPlayerId(player) {
	return (typeof player === 'object' && player.id) ? player.id : player;
}

exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
};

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

// triple 모드 전용: 라운드마다 needed개의 고유 주제 그룹을 미리 구성한다.
// 셔플된 사이클을 needed 단위로 잘라 이어 붙이므로 그룹 내 중복이 없다.
function buildThemeQueueTriple(topics, rounds) {
	var needed = Math.min(3, topics.length);
	var flat = [];
	var target = rounds * needed;

	while (flat.length < target) {
		var cycle = topics.slice();
		for (var i = cycle.length - 1; i > 0; i--) {
			var j = Math.floor(Math.random() * (i + 1));
			var tmp = cycle[i]; cycle[i] = cycle[j]; cycle[j] = tmp;
		}
		// needed의 배수만큼만 취해 그룹 경계를 맞춘다
		var take = Math.floor(cycle.length / needed) * needed;
		for (var k = 0; k < take && flat.length < target; k++) {
			flat.push(cycle[k]);
		}
	}

	return flat;
}

exports.getTitle = function () {
	var R = new Lizard.Tail();
	var my = this;

	my.game.themeQueue = my.opts.triple
		? buildThemeQueueTriple(my.opts.injpick, my.round)
		: buildThemeQueue(my.opts.injpick, my.round);
	setTimeout(function () {
		R.go("①②③④⑤⑥⑦⑧⑨⑩");
	}, 500);
	return R;
};
exports.roundReady = function () {
	var my = this;
	var ijl = my.opts.injpick.length;

	clearTimeout(my.game.turnTimer);
	my.game.round++;

	if (my.opts.straight && my.game.seq) {
		var i, p;
		for (i in my.game.seq) {
			p = (typeof my.game.seq[i] === 'string') ? DIC[my.game.seq[i]] : my.game.seq[i];
			if (p && p.game) {
				p.game.straightStreak = 0;
				delete p.game.lastWordLen;
				delete p.game.lastWord;
			}
		}
	}

	// Full House용 lastWord는 옵션과 무관하게 라운드마다 초기화
	if (my.game.seq) {
		var _i, _p;
		for (_i in my.game.seq) {
			_p = (typeof my.game.seq[_i] === 'string') ? DIC[my.game.seq[_i]] : my.game.seq[_i];
			if (_p && _p.game) delete _p.game.lastWord;
		}
	}
	my.game.roundTime = my.time * 1000;
	if (!my.opts.onlyonce || my.game.round === 1) my.resetChain();
	my.game.roundChainBase = my.game.chain.length;
	if (my.game.round <= my.round) {
		if (my.opts.triple) {
			my.game.theme = [];
			var _needed = Math.min(3, ijl);
			for (var _ti = 0; _ti < _needed; _ti++) {
				var t = my.game.themeQueue.shift();
				if (t !== undefined) my.game.theme.push(t);
			}
		} else {
			my.game.theme = my.game.themeQueue.shift() || my.opts.injpick[Math.floor(Math.random() * ijl)];
		}
		if (my.opts.mission) my.game.mission = my.applyChaosVowel(getMission(my.rule.lang, my.opts));
		my.byMaster('roundReady', {
			round: my.game.round,
			theme: my.game.theme,
			mission: my.game.mission
		}, true);
		my.game.turnTimer = setTimeout(my.turnStart, 2400);
	} else {
		my.roundEnd();
	}
};
exports.turnStart = function (force) {
	var my = this;
	var speed;
	var si;

	if (!my.game.chain) return;
	my.game.roundTime = Math.min(my.game.roundTime, Math.max(10000, 150000 - (my.game.chain.length - my.game.roundChainBase) * 1500));
	speed = my.getTurnSpeed(my.getSpeedBaseTime());
	clearTimeout(my.game.turnTimer);
	clearTimeout(my.game.robotTimer);
	my.game.late = false;
	my.game.loading = false;
	my.game.turnTime = 15000 - 1400 * speed;
	my.game.turnAt = (new Date()).getTime();
	my.byMaster('turnStart', {
		turn: my.game.turn,
		speed: speed,
		roundTime: my.game.roundTime,
		turnTime: my.game.turnTime,
		mission: my.game.mission,
		seq: force ? my.game.seq : undefined
	}, true);
	// 서바이벌 모드: 라운드 시간 체크 제거 (턴 시간만 사용)
	var timeout = my.opts.survival
		? my.game.turnTime + 100
		: Math.min(my.game.roundTime, my.game.turnTime + 100);
	my.game.turnTimer = setTimeout(my.turnEnd, timeout);
	if (si = my.game.seq[my.game.turn]) if (si.robot) {
		si._done = new Set();
		my.readyRobot(si);
	}
};
exports.turnEnd = function () {
	var my = this;
	var target = DIC[my.game.seq[my.game.turn]] || my.game.seq[my.game.turn];
	var score;

	if (my.game.loading) {
		clearTimeout(my.game.turnTimer);
		my.game.turnTimer = setTimeout(my.turnEnd, 100);
		return;
	}
	clearTimeout(my.game.turnTimer);
	if (!my.game.chain) return;

	my.game.late = true;

	// ========== 서바이벌 모드: 타임아웃 = 즉시 KO ==========
	if (my.opts.survival && target && target.game && target.game.alive) {
		target.game.alive = false;
		target.game.score = 0;
		Const.recordSurvivalKO(my, target);
		my.logChainEvent(target, 'ko');

		// 봇 분노: 타임아웃된 봇의 분노 조정
		if (target.robot && target.adjustAnger) {
			target.adjustAnger(1);
		}

		var status = Const.checkSurvivalStatus(my, DIC);

		my.byMaster('turnEnd', {
			ok: false,
			target: target.id,
			score: 0,
			totalScore: 0,
			survival: true,
			ko: true,
			koReason: 'timeout'
		}, true);

		// 봇 분노: 다른 봇들의 팀 관계 기반 분노 조정 (서바이벌)
		if (target && my.game.seq) {
			var targetTeamSv = target.robot ? (target.game.team || 0) : (target.team || 0);
			for (var si in my.game.seq) {
				var sp = (typeof my.game.seq[si] === 'string') ? DIC[my.game.seq[si]] : my.game.seq[si];
				if (sp && sp.robot && sp.id !== target.id && sp.adjustAnger) {
					var spTeam = sp.game.team || 0;
					var isTeammateSv = (targetTeamSv !== 0 && spTeam !== 0 && targetTeamSv === spTeam);
					if (isTeammateSv) {
						sp.adjustAnger(0.5);
					} else {
						sp.adjustAnger(-0.5);
					}
				}
			}
		}

		if (status.gameOver) {
			clearTimeout(my.game.robotTimer);
			if (my.game._rrt) clearTimeout(my.game._rrt);
			my.game._rrt = setTimeout(function () {
				my.roundEnd();
			}, 2000);
			return;
		}

		clearTimeout(my.game.robotTimer);
			if (my.game._rrt) clearTimeout(my.game._rrt);
			my.game._rrt = setTimeout(function () {
			my.turnNext();
		}, 2000);
		return;
	}
	// ========== 서바이벌 모드 끝 ==========

	// 서바이벌 모드: 이미 KO된 플레이어는 일반 turnEnd 처리하지 않음 (stale timer 방지)
	if (my.opts.survival) return;

	if (target) if (target.game) {
		// 무적(god): 패널티 면제
		if (my.opts.invincible) {
			score = 0;
		} else {
			score = Const.getPenalty(my.game.chain.slice(my.game.roundChainBase), target.game.score); // 이번 라운드 체인만 (한 번만!)
			// 나락(nar): 패널티 적용 후에도 점수가 양수면 0으로 만듦
			if ((my.opts.narak || my.game.chaosGuillotine) && (target.game.score + score) > 0) {
				score = -target.game.score;
			}
		}
		if (score !== 0) target.game.score += score;
	}

	// 봇 분노: 타임아웃된 봇의 분노 조정 (비서바이벌)
	if (target && target.robot && target.adjustAnger) {
		target.adjustAnger(1);
	}

	getAuto.call(my, my.game.theme, 0).then(function (w) {
		my.byMaster('turnEnd', {
			ok: false,
			target: target ? target.id : null,
			score: score,
			totalScore: (target && target.game) ? target.game.score : undefined,
			hint: w
		}, true);

		// Bot timeout message logic
		if (target && my.game.seq) {
			var bots = [];
			var i, p, item;
			var targetId = (typeof target === 'object') ? target.id : target;

			for (i in my.game.seq) {
				item = my.game.seq[i];
				if (typeof item === 'string') {
					p = DIC[item];
				} else {
					p = item;
				}

				if (p && p.robot) {
					if (p.id !== targetId) {
						bots.push(p);
					}
				}
			}

			if (bots.length > 0) {
				// Each bot has a 50% chance to send a timeout message
				var prob = 0.5;
				var targetTeam = 0;
				// Determine target team safely
				if (target && typeof target === 'object') {
					if (target.robot) {
						targetTeam = target.game.team || 0;
					} else {
						targetTeam = target.team || 0;
					}
				}

				for (i in bots) {
					(function (bot) {
						// Check team relation
						var botTeam = bot.game.team || 0;
						var isTeammate = (targetTeam !== 0 && botTeam !== 0 && targetTeam === botTeam);

						// 봇 분노: 팀 관계에 따른 분노 조정
						if (bot.adjustAnger) {
							if (isTeammate) {
								bot.adjustAnger(0.5);
							} else {
								bot.adjustAnger(-0.5);
							}
						}

						var rand = Math.random();
						if (rand < prob && !bot.muteGame) {
							setTimeout(function () {
								// 분노 5 이상이면 분노판 메시지
								var msgs = isTeammate ?
									(bot.anger >= 5 ? Const.ROBOT_TIMEOUT_MESSAGES_SAMETEAM_ANGRY : Const.ROBOT_TIMEOUT_MESSAGES_SAMETEAM) :
									(bot.anger >= 5 ? Const.ROBOT_TIMEOUT_MESSAGES_ANGRY : Const.ROBOT_TIMEOUT_MESSAGES);

								if (!msgs || msgs.length === 0) msgs = Const.ROBOT_TIMEOUT_MESSAGES;

								var msg = msgs[Math.floor(Math.random() * msgs.length)];
								bot.chat(msg);
							}, 500 + Math.random() * 1000);
						}
					})(bots[i]);
				}
			}
		}

		my.logChainEvent(target, 'timeout');
		my.game._rrt = setTimeout(my.roundReady, 3000);
	});
	clearTimeout(my.game.robotTimer);
};
exports.submit = function (client, text, data) {
	var score, l, t;
	var my = this;
	var tv = (new Date()).getTime();
	var mgt = my.game.seq[my.game.turn];

	if (!mgt) return;
	// Turn check: Only the current turn owner can submit words
	if (getPlayerId(mgt) !== getPlayerId(client)) return client.chat(text);
	if (!my.game.theme) return;

	// noLong/noShort/no2 길이 검증 (통과 못하면 채팅으로 처리)
	if (my.opts.nolong && text.length >= 9) return client.chat(text);
	if (my.opts.noshort && text.length <= 8) return client.chat(text);
	if (my.opts.no2 && text.length <= 2) return client.chat(text);

	var isRecentDuplicate = my.opts.return && my.game.chain.slice(-5).indexOf(text) != -1;
	if (my.game.chain.indexOf(text) == -1 || (my.opts.return && !isRecentDuplicate)) {
		l = my.rule.lang;
		my.game.loading = true;
		function onDB($doc) {
			function preApproved() {
				if (my.game.late) return;
				if (!my.game.chain) return;
				if (getPlayerId(my.game.seq[my.game.turn]) !== getPlayerId(client)) return;

				my.game.loading = false;
				my.game.late = true;
				clearTimeout(my.game.turnTimer);
				t = tv - my.game.turnAt;
				var isReturn = my.opts.return && my.game.chain.includes(text);

				// 아이템전: 미션 글자 수를 getScore 이전에 계산 (getScore 내부에서 mission이 true로 바뀜)
				var itemMissionCount = (my.opts.item && my.game.mission && my.game.mission !== true && text.match(new RegExp(my.game.mission, 'g')))
					? text.match(new RegExp(my.game.mission, 'g')).length : 0;

				// 기본 점수 계산 (미션 보너스 포함)
				var baseScore = my.getScore(text, t, isReturn);
				// 미션 보너스 제외한 순수 기본 점수
				var baseScoreWithoutMission = my.getScore(text, t, true);
				// 미션 보너스만 추출
				var missionBonus = (my.game.mission === true) ? baseScore - baseScoreWithoutMission : 0;

				score = baseScoreWithoutMission;

				// Straight Rule Logic
				var straightBonus = 0;
				if (my.opts.straight) {
					if (isReturn) {
						client.game.straightStreak = 0;
						client.game.lastWordLen = undefined;
					} else {
						var currentLen = text.length;
						var prevLen = client.game.lastWordLen;

						if (typeof prevLen === 'undefined') {
							// First word for this player. Don't build streak.
							client.game.straightStreak = 0;
						} else if (currentLen - prevLen === 1) {
							// Condition met: increment streak
							client.game.straightStreak = (client.game.straightStreak || 0) + 1;
						} else {
							// Condition not met: reset streak
							client.game.straightStreak = 0;
						}

						client.game.lastWordLen = currentLen;

						if (client.game.straightStreak >= 2) {
							var straightPct = Math.min(15 + (client.game.straightStreak - 2) * 5, 50);
							straightBonus = Math.round(baseScoreWithoutMission * (straightPct / 100));
							if (my.opts.bbungtwigi || my.game.chaosBbg) straightBonus *= 2; // 뻥튀기: 스트레이트 보너스 2배
						}
					}
				}

				// Full House Bonus Logic
				var fullHouseBonus = 0;
				var fullHouseChars = [];
				if (!isReturn && my.opts.fullhouse && client.game.lastWord && client.game.lastWord.length > 0 && text.length > client.game.lastWord.length) {
					var prevWord = client.game.lastWord;
					var prevChars = prevWord.split('');
					var currentChars = text.split('');
					var matchCount = 0;
					var matchedIndices = [];

					for (var k = 0; k < prevChars.length; k++) {
						var foundIdx = currentChars.indexOf(prevChars[k]);
						if (foundIdx !== -1) {
							matchCount++;
							matchedIndices.push(foundIdx);
							currentChars[foundIdx] = null; // Mark as used
						} else {
							break; // If any character is missing, fail Full House
						}
					}

					if (matchCount === prevChars.length) {
						fullHouseBonus = Math.round(baseScoreWithoutMission * 0.60);
						if (my.opts.bbungtwigi || my.game.chaosBbg) fullHouseBonus *= 2; // 뻥튀기: 보너스 2배
						fullHouseChars = matchedIndices;
					}
				}
				if (isReturn) {
					client.game.lastWord = undefined;
				} else {
					client.game.lastWord = text;
				}

				// 최종 점수 = 기본 점수 + 미션 보너스 + 스트레이트 보너스 + 풀하우스 보너스
				score = isReturn ? 0 : baseScoreWithoutMission + missionBonus + straightBonus + fullHouseBonus;

				if (isReturn) {
					missionBonus = 0;
				}
				my.logChainWord(text, client);
				my.game.roundTime = Math.max(0, my.game.roundTime - t);

				// ========== 서바이벌 모드: 득점 = 다음 사람 데미지 ==========
				if (my.opts.survival) {
					client.game.survivalSubmitted = true;
					score = my.applyChaosMult(score, client); // 카오스 플러스 인플레이션·꼴찌 2배: 서바이벌은 데미지에 적용
					var damage = score;
					var survivalDamageInfo = Const.applySurvivalDamage(my, DIC, damage, my.game.turn);
					var status = Const.checkSurvivalStatus(my, DIC);

					client.publish('turnEnd', {
						ok: true,
						value: text,
						mean: $doc.mean,
						theme: $doc.theme,
						wc: $doc.type,
						score: score,
						bonus: missionBonus,
						straightBonus: straightBonus,
						fullHouseBonus: fullHouseBonus > 0 ? fullHouseBonus : undefined,
						fullHouseChars: fullHouseChars,
						baby: $doc.baby,
						totalScore: client.game.score,
						survival: true,
						survivalDamage: survivalDamageInfo,
						attackerHP: client.game.score
					}, true);

					if (status.gameOver) {
						clearTimeout(my.game.turnTimer);
						clearTimeout(my.game.robotTimer);
			if (my.game._rrt) clearTimeout(my.game._rrt);
			my.game._rrt = setTimeout(function () {
							my.roundEnd();
						}, 2000);
					} else {
						if (my.game.mission === true) {
							my.game.mission = my.applyChaosVowel(getMission(my.rule.lang, my.opts));
						} else if (my.opts.rndmission) {
							my.game.mission = my.applyChaosVowel(getMission(my.rule.lang, my.opts));
						}
						clearTimeout(my.game.turnTimer);
						clearTimeout(my.game.robotTimer);
						// 아이템전 / 카오스: 아이템 지급 판정
						if (my.opts.item || my.opts.chaos) {
							var bp = Const.calcItemBonusPoints(itemMissionCount, false, client.game.straightStreak, fullHouseBonus > 0);
							my.checkItemGrant(client.id, bp, true);
						}
						my.game._rrt = setTimeout(function () {
							my.turnNext();
						}, my.game.turnTime / 6);
					}

					if (!client.robot) {
						client.invokeWordPiece(text, 1);
						DB.kkutu[l].update(['_id', text]).set(['hit', $doc.hit + 1]).on();
					}
					return;
				}
				// ========== 서바이벌 모드 끝 ==========

				score = my.applyChaosMult(score, client); // 카오스 플러스 인플레이션·꼴찌 2배
				client.game.score += score;
				my.markActed(client, score);
				client.publish('turnEnd', {
					ok: true,
					value: text,
					mean: $doc.mean,
					theme: $doc.theme,
					wc: $doc.type,
					score: score,
					bonus: missionBonus,
					straightBonus: straightBonus, // Send Straight Bonus
					fullHouseBonus: (typeof fullHouseBonus !== 'undefined' && fullHouseBonus > 0) ? fullHouseBonus : undefined,
					fullHouseChars: (typeof fullHouseChars !== 'undefined') ? fullHouseChars : [],
					baby: $doc.baby,
					totalScore: client.game.score
				}, true);
				if (my.game.mission === true) {
					my.game.mission = my.applyChaosVowel(getMission(my.rule.lang, my.opts));
				} else if (my.opts.rndmission) {
					// 랜덤미션: 달성하지 않아도 매 턴마다 미션 변경
					my.game.mission = my.applyChaosVowel(getMission(my.rule.lang, my.opts));
				}
				// 아이템전 / 카오스: 아이템 지급 판정
				if (my.opts.item || my.opts.chaos) {
					var bp = Const.calcItemBonusPoints(itemMissionCount, false, client.game.straightStreak, fullHouseBonus > 0);
					my.checkItemGrant(client.id, bp, true);
				}
				setTimeout(my.turnNext, my.game.turnTime / 6);
				if (!client.robot) {
					client.invokeWordPiece(text, 1);
					DB.kkutu[l].update(['_id', text]).set(['hit', $doc.hit + 1]).on();
				}
			}
			function denied(code) {
				my.game.loading = false;
				client.publish('turnError', { code: code || 404, value: text }, true);
				if (my.opts.one || my.game.chaosOne) my.turnEnd();
			}
			if ($doc) {
				if ($doc.theme.match(toRegex(my.game.theme)) == null) denied(407);
				else preApproved();
			} else {
				denied();
			}
		}
		DB.kkutu[l].findOne(['_id', text]).limit(['mean', true], ['theme', true], ['type', true], ['hit', true]).on(onDB);
	} else {
		if (client.robot && client.data.candidates && client.data.candidateIndex < client.data.candidates.length - 1) {
			client.data.candidateIndex++;
			var nextWord = client.data.candidates[client.data.candidateIndex];
			setTimeout(function () {
				my.turnRobot(client, nextWord._id);
			}, ROBOT_START_DELAY[client.level]);
			return;
		}
		client.publish('turnError', {
			code: isRecentDuplicate ? 411 : 409,
			value: text
		}, true);
		if (my.opts.one || my.game.chaosOne) my.turnEnd();
	}
};
exports.getScore = function (text, delay, ignoreMission) {
	var my = this;
	var tr = 1 - delay / my.game.turnTime;
	// 체인 보너스는 이번 라운드에서 이은 단어 수만 센다 (한 번만! 규칙은 chain이 라운드를 넘어 이어지므로)
	var score = Const.getPreScore(text, my.game.chain.slice(my.game.roundChainBase), tr);
	var arr;

	if (!ignoreMission) {
		// 쉬운 미션 (easymission) 규칙: 초성과 중성만 일치하면 미션 달성
		if (my.opts.easymission && my.rule.lang === "ko") {
			var missionChar = my.game.mission;
			var matchCount = 0;

			// 미션 글자의 초성+중성 값 (28로 나눈 몫)
			var missionCode = missionChar.charCodeAt(0) - 0xAC00;
			if (missionCode >= 0 && missionCode <= 11171) {
				var missionBase = Math.floor(missionCode / 28);

				// 입력 단어의 각 글자를 검사
				for (var i = 0; i < text.length; i++) {
					var charCode = text.charCodeAt(i) - 0xAC00;
					if (charCode >= 0 && charCode <= 11171) {
						// 초성+중성이 일치하면 카운트
						if (Math.floor(charCode / 28) === missionBase) {
							matchCount++;
						}
					}
				}

				if (matchCount > 0) {
					var missionBonus = score * 0.30 * matchCount;
					if (my.opts.bbungtwigi || my.game.chaosBbg) missionBonus *= 2; // 뻥튀기: 미션 보너스 2배
					score += missionBonus;
					my.game.mission = true;
				}
			}
		} else {
			// 기본 미션 규칙
			if (arr = text.match(new RegExp(my.game.mission, "g"))) {
				var missionBonus = score * 0.30 * arr.length;
				if (my.opts.bbungtwigi || my.game.chaosBbg) missionBonus *= 2; // 뻥튀기: 미션 보너스 2배
				score += missionBonus;
				my.game.mission = true;
			}
		}
	}
	return Math.round(score);
};
exports.readyRobot = function (robot) {
	if (robot.level === -1) return;
	var my = this;
	var level = robot.level;
	var delay = ROBOT_START_DELAY[level];
	var w, text;
	var personality = robot.data.personality || 0;
	var preferredChar = robot.data.preferredChar;

	// 1. Preferred Character Logic
	// Removed for Word Battle mode per user request.

	decideStrategy();

	function decideStrategy() {
		var strategy = "NORMAL";
		// Strategy logic: Attack matches are invalid here; default to Long Word strategy if personality triggers.

		var effPersonality = personality;
		if (effPersonality > 0) effPersonality = 0; // Treat attack personality as 0

		// Personality Check
		if (effPersonality !== 0 && level >= 2) {
			if (Math.random() < PERSONALITY_CONST[level] * Math.abs(effPersonality)) {
				if (effPersonality < 0) strategy = "LONG";
			}
		}

		// Neutral Check
		if (strategy === "NORMAL" && level >= 2) {
			if (Math.random() < SPECIAL_MOVE_PROB[level]) {
				strategy = "LONG";
			}
		}

		// 빠른 모드: LONG 전략 금지
		if (robot.fastMode && strategy === "LONG") strategy = "NORMAL";

		executeStrategy(strategy);
	}

	function executeStrategy(strategy) {
		// 레벨 5: 미리 계산한 주제x미션 테이블에서 점수가 가장 높은 단어를 고른다. 조건이 안 맞으면 아래 기존 로직으로 폴백
		if (level >= 5) {
			var tableList = MissionTable.getCandidates(my.rule.lang, my.game.theme, my.game.mission, my.opts, my.game.chain, robot._done);
			if (tableList) {
				pickList(tableList);
				return;
			}
		}
		var limit = 0;
		if (strategy === "LONG") limit = 3;

		var sort = (strategy === "LONG") ? { 'length(_id)': -1 } : null;

		getAuto.call(my, my.game.theme, 2, limit, sort).then(function (list) {
			if (list && list.length) {
				var minLen = 1;
				var maxLen = ROBOT_LENGTH_LIMIT[level];
				// nolong 모드: 최대 8글자
				if (my.opts.nolong) {
					maxLen = Math.min(maxLen, 8);
				}
				// noshort 모드: 최소 9글자, level 0,1 봇은 최대 12글자로 확장
				if (my.opts.noshort) {
					minLen = 9;
					if (level <= 1) {
						maxLen = Math.max(maxLen, 12);
					}
				}
				// no2 모드: 최소 3글자
				if (my.opts.no2) {
					minLen = Math.max(minLen, 3);
				}
				list = list.filter(function (w) {
					return w._id.length >= minLen && w._id.length <= maxLen && !robot._done.has(w._id);
				});

				if (list.length === 0) {
					if (strategy !== "NORMAL") {
						executeStrategy("NORMAL");
					} else {
						denied();
					}
					return;
				}

				if (strategy === "LONG") {
					// list is already sorted by length desc from DB
					var top = list.slice(0, 30);
					pickList(shuffle(top)); // Pick randomly from top 30
				} else {
					// NORMAL (Attack is disabled in Daneo per user request for "Word Battle" types)
					list.sort(function (a, b) { return b.hit - a.hit; });
					var top = list.slice(0, ROBOT_CANDIDATE_LIMIT[level]);
					var rest = list.slice(ROBOT_CANDIDATE_LIMIT[level]);
					list = shuffle(top).concat(rest);
					pickList(list);
				}
			} else {
				if (strategy !== "NORMAL") {
					executeStrategy("NORMAL");
				} else {
					denied();
				}
			}
		});
	}

	function denied() {
		if (robot.muteGame) return;
		if (robot.anger >= 5) {
			text = Const.ROBOT_ANGRY_MESSAGES_2[Math.floor(Math.random() * Const.ROBOT_ANGRY_MESSAGES_2.length)];
		} else {
			text = Const.ROBOT_DEFEAT_MESSAGES_2[Math.floor(Math.random() * Const.ROBOT_DEFEAT_MESSAGES_2.length)];
		}
		after();
	}
	function pickList(list) {
		if (list && list.length > 0) {
			robot.data.candidates = list;
			robot.data.candidateIndex = 0;
			var candidate = list[0];
			if (candidate) {
				w = candidate;
				text = w._id;
				delay += 500 * ROBOT_THINK_COEF[level] * Math.random() / Math.log(1.1 + Math.max(0, w.hit || 0));
				after();
			} else denied();
		} else denied();
	}
	function after() {
		delay += text.length * ROBOT_TYPE_COEF[level];
		if (level >= 5) delay = Math.max(delay, 100); // 레벨 5: 최소 0.1초 텀
		my.game.robotTimer = setTimeout(my.turnRobot, delay, robot, text);
	}
};
function toRegex(theme) {
	if (typeof theme == "object") return new RegExp(`(^|,)(${theme.join('|')})($|,)`);
	return new RegExp(`(^|,)${theme}($|,)`);
}
function getMission(l, opts) {
	// 미션플러스 옵션이 활성화되고 한국어 게임모드일 때
	if (opts && opts.missionplus && l === "ko") {
		// 초성 배열 (ㄱ~ㅎ, 쌍자음 제외)
		var initials = ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
		// 모음 배열 (ㅏ, ㅓ, ㅔ, ㅗ, ㅜ, ㅣ)
		var vowels = ["ㅏ", "ㅓ", "ㅔ", "ㅗ", "ㅜ", "ㅣ"];

		// 무작위로 초성과 모음을 선택
		var initial = initials[Math.floor(Math.random() * initials.length)];
		var vowel = vowels[Math.floor(Math.random() * vowels.length)];

		// 유니코드로 한글 조합
		var initialIndex = Const.INIT_SOUNDS.indexOf(initial);
		var vowelIndex = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"].indexOf(vowel);

		// 종성 없이 초성+중성만 조합
		return String.fromCharCode(0xAC00 + (initialIndex * 588) + (vowelIndex * 28));
	}

	// 기본 미션 로직
	var arr = (l == "ko") ? Const.MISSION_ko : (l == "ja") ? Const.MISSION_ja : Const.MISSION_en;

	if (!arr) return "-";
	return arr[Math.floor(Math.random() * arr.length)];
}
function getAuto(theme, type, limit, sort) {
	/* type
		0 무작위 단어 하나
		1 존재 여부
		2 단어 목록
	*/
	var my = this;
	var R = new Lizard.Tail();
	var bool = type == 1;

	var aqs = [['theme', toRegex(theme)]];
	var aft;
	var raiser;
	var lst = false;

	if (my.game.chain) aqs.push(['_id', { '$nin': my.game.chain }]);
	raiser = DB.kkutu[my.rule.lang].find.apply(this, aqs);
	if (sort) raiser.sort(sort);
	raiser.limit((bool ? 1 : 123) * (limit || 1));
	// noLong/noShort/no2 길이 필터 함수
	function filterByLengthRule($md) {
		if (my.opts.nolong) {
			$md = $md.filter(function (item) {
				return item._id && item._id.length <= 8;
			});
		}
		if (my.opts.noshort) {
			$md = $md.filter(function (item) {
				return item._id && item._id.length >= 9;
			});
		}
		if (my.opts.no2) {
			$md = $md.filter(function (item) {
				return item._id && item._id.length >= 3;
			});
		}
		return $md;
	}

	switch (type) {
		case 0:
		default:
			aft = function ($md) {
				$md = filterByLengthRule($md);
				R.go($md[Math.floor(Math.random() * $md.length)]);
			};
			break;
		case 1:
			aft = function ($md) {
				$md = filterByLengthRule($md);
				R.go($md.length ? true : false);
			};
			break;
		case 2:
			aft = function ($md) {
				R.go(filterByLengthRule($md));
			};
			break;
	}
	raiser.on(aft);

	return R;
}
function shuffle(arr) {
	var r = arr.slice(); // 원본 배열 복사
	for (var i = r.length - 1; i > 0; i--) {
		var j = Math.floor(Math.random() * (i + 1));
		var temp = r[i];
		r[i] = r[j];
		r[j] = temp;
	}
	return r;
}