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
var DB;
var DIC;

const ROBOT_START_DELAY = [1200, 800, 400, 200, 0, 0];
const ROBOT_TYPE_COEF = [1250, 750, 500, 250, 0, 0];
const ROBOT_THINK_COEF = [4, 2, 1, 0, 0, 0];
const ROBOT_HIT_LIMIT = [8, 4, 2, 1, 0, 0];
const ROBOT_CANDIDATE_LIMIT = [10, 20, 40, 80, 40, 40];
// ㄱ, ㄴ, ㄷ, ㅁ, ㅂ, ㅅ, ㅇ, ㅈ, ㅊ, ㅌ, ㅍ, ㅎ
const HUNMIN_LIST = [4352, 4354, 4355, 4358, 4359, 4361, 4363, 4364, 4366, 4368, 4369, 4370];
const HUNMIN_LIST_3 = ["ᄋᄉᄀ", "ᄋᄉᄌ", "ᄀᄉᄌ", "ᄋᄀᄌ", "ᄀᄌᄀ", "ᄀᄋᄌ", "ᄋᄋᄉ", "ᄀᄉᄀ", "ᄋᄉᄋ", "ᄀᄋᄉ", "ᄀᄀᄌ", "ᄋᄋᄌ", "ᄋᄀᄉ", "ᄀᄌᄋ", "ᄉᄋᄌ", "ᄋᄋᄀ", "ᄉᄀᄌ", "ᄀᄉᄋ", "ᄋᄌᄀ", "ᄀᄋᄀ", "ᄀᄌᄉ", "ᄉᄋᄀ", "ᄋᄉᄅ", "ᄀᄀᄉ", "ᄌᄀᄌ", "ᄌᄌᄀ", "ᄋᄀᄅ", "ᄀᄌᄌ", "ᄌᄉᄀ", "ᄌᄋᄉ", "ᄋᄌᄉ", "ᄉᄉᄀ", "ᄋᄉᄉ", "ᄋᄌᄋ", "ᄋᄋᄋ", "ᄀᄉᄉ", "ᄋᄀᄋ", "ᄌᄋᄀ", "ᄉᄌᄀ", "ᄌᄀᄉ", "ᄀᄉᄅ", "ᄋᄋᄅ", "ᄌᄋᄌ", "ᄉᄀᄅ", "ᄉᄀᄋ", "ᄀᄀᄋ", "ᄇᄉᄀ", "ᄋᄌᄌ", "ᄉᄀᄉ", "ᄉᄋᄉ", "ᄌᄌᄉ", "ᄌᄉᄌ", "ᄀᄅᄌ", "ᄉᄉᄌ", "ᄋᄀᄀ", "ᄇᄋᄉ", "ᄌᄀᄅ", "ᄉᄀᄀ", "ᄌᄉᄋ", "ᄇᄋᄀ", "ᄇᄋᄌ", "ᄌᄉᄉ", "ᄀᄀᄀ", "ᄉᄌᄉ", "ᄌᄀᄋ", "ᄀᄋᄅ", "ᄀᄋᄋ", "ᄉᄉᄅ", "ᄋᄋᄃ", "ᄀᄌᄅ", "ᄀᄀᄅ", "ᄉᄋᄅ", "ᄉᄉᄋ", "ᄋᄃᄅ", "ᄋᄌᄅ", "ᄉᄌᄋ", "ᄌᄀᄀ", "ᄀᄉᄇ", "ᄌᄌᄋ", "ᄒᄉᄀ", "ᄇᄌᄀ", "ᄇᄀᄌ", "ᄉᄋᄋ", "ᄉᄀᄃ", "ᄀᄅᄉ", "ᄋᄅᄀ", "ᄀᄅᄀ", "ᄇᄉᄋ", "ᄋᄒᄉ", "ᄋᄉᄃ", "ᄋᄅᄉ", "ᄋᄀᄃ", "ᄉᄌᄌ", "ᄌᄌᄌ", "ᄋᄃᄀ", "ᄋᄃᄋ", "ᄇᄉᄌ", "ᄌᄋᄋ", "ᄋᄅᄋ", "ᄉᄉᄉ"];

// Helper function to get player ID (supports both robot objects and player ID strings)
function getPlayerId(player) {
	return (typeof player === 'object' && player.id) ? player.id : player;
}

exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
};
exports.getTitle = function () {
	var R = new Lizard.Tail();
	var my = this;

	my.game.done = new Set();
	setTimeout(function () {
		R.go("①②③④⑤⑥⑦⑧⑨⑩");
	}, 500);
	return R;
};
exports.roundReady = function () {
	var my = this;

	clearTimeout(my.game.turnTimer);
	my.game.round++;
	my.game.roundTime = my.time * 1000;
	if (!my.opts.onlyonce || my.game.round === 1) my.resetChain();
	my.game.roundChainBase = my.game.chain.length;
	if (my.game.round <= my.round) {
		if (my.opts.length3) my.game.theme = getTheme3(my.game.done);
		else my.game.theme = getTheme(2, my.game.done);
		if (my.opts.mission) my.game.mission = my.applyChaosVowel(getMission(my.game.theme, my.opts));
		my.game.done.add(my.game.theme);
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
	if (!my.game.theme) return;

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
	var score, l = 'ko', t;
	var my = this;
	var tv = (new Date()).getTime();
	var mgt = my.game.seq[my.game.turn];

	if (!mgt) return;
	// Turn check: Only the current turn owner can submit words
	if (getPlayerId(mgt) !== getPlayerId(client)) return client.chat(text);
	if (!my.game.theme) return;
	if (isChainable(text, my.game.theme)) {
		var isRecentDuplicate = my.opts.return && my.game.chain.slice(-5).indexOf(text) != -1;
		if (my.game.chain.indexOf(text) == -1 || (my.opts.return && !isRecentDuplicate)) {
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

					score = baseScore;
					if (isReturn) {
						score = 0;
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
								my.game.mission = my.applyChaosVowel(getMission(my.game.theme, my.opts));
							} else if (my.opts.rndmission) {
								my.game.mission = my.applyChaosVowel(getMission(my.game.theme, my.opts));
							}
							clearTimeout(my.game.turnTimer);
							clearTimeout(my.game.robotTimer);
							// 아이템전 / 카오스: 아이템 지급 판정
							if (my.opts.item || my.opts.chaos) {
								var bp = Const.calcItemBonusPoints(itemMissionCount, false, 0, false);
								my.checkItemGrant(client.id, bp, true);
							}
							my.game._rrt = setTimeout(function () {
								my.turnNext();
							}, my.game.turnTime / 6);
						}

						if (!client.robot) {
							client.invokeWordPiece(text, 1);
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
						totalScore: client.game.score
					}, true);
					if (my.game.mission === true) {
						my.game.mission = my.applyChaosVowel(getMission(my.game.theme, my.opts));
					} else if (my.opts.rndmission) {
						// 랜덤미션: 달성하지 않아도 매 턴마다 미션 변경
						my.game.mission = my.applyChaosVowel(getMission(my.game.theme, my.opts));
					}
					// 아이템전 / 카오스: 아이템 지급 판정
					if (my.opts.item || my.opts.chaos) {
						var bp = Const.calcItemBonusPoints(itemMissionCount, false, 0, false);
						my.checkItemGrant(client.id, bp, true);
					}
					setTimeout(my.turnNext, my.game.turnTime / 6);
					if (!client.robot) {
						client.invokeWordPiece(text, 1);
					}
				}
				function denied(code) {
					my.game.loading = false;
					client.publish('turnError', { code: code || 404, value: text }, true);
					if (my.opts.one || my.game.chaosOne) my.turnEnd();
				}
				if ($doc) {
					if (!my.opts.injeong && ($doc.flag & Const.KOR_FLAG.INJEONG)) denied();
					else if (my.opts.strict && (!$doc.type.match(Const.KOR_STRICT) || $doc.flag >= 4)) denied(406);
					else if (my.opts.loanword && ($doc.flag & Const.KOR_FLAG.LOANWORD)) denied(405);
					else preApproved();
				} else {
					denied();
				}
			}
			DB.kkutu[l].findOne(['_id', text], ['type', Const.KOR_GROUP]).limit(['mean', true], ['theme', true], ['type', true], ['hit', true], ['flag', true]).on(onDB);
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
	} else {
		client.chat(text);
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
	var my = this;
	var level = robot.level;
	var delay = ROBOT_START_DELAY[level];
	var w, text;

	getAuto.call(my, my.game.theme, 2).then(function (list) {
		if (list.length) {
			list.sort(function (a, b) { return b.hit - a.hit; });
			var top = list.slice(0, ROBOT_CANDIDATE_LIMIT[level]);
			var rest = list.slice(ROBOT_CANDIDATE_LIMIT[level]);
			list = shuffle(top).concat(rest);
			if (ROBOT_HIT_LIMIT[level] > list[0].hit) denied();
			else pickList(list);
		} else denied();
	});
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
		if (list) do {
			if (!(w = list.shift())) break;
		} while (false);
		if (w) {
			robot.data.candidates = [w].concat(list);
			robot.data.candidateIndex = 0;
			text = w._id;
			delay += 500 * ROBOT_THINK_COEF[level] * Math.random() / Math.log(1.1 + Math.max(0, w.hit || 0));
			after();
		} else denied();
	}
	function after() {
		delay += text.length * ROBOT_TYPE_COEF[level];
		my.game.robotTimer = setTimeout(my.turnRobot, delay, robot, text);
	}
};
function isChainable(text, theme) {
	return toRegex(theme).exec(text) != null;
}
function toRegex(theme) {
	var arg = theme.split('').map(toRegexText).join('');

	return new RegExp(`^(${arg})$`);
}
function toRegexText(item) {
	var c = item.charCodeAt();
	var a = 44032 + 588 * (c - 4352), b = a + 587;

	return `[\\u${a.toString(16)}-\\u${b.toString(16)}]`;
}
function getMission(theme, opts) {
	var flag;

	if (!theme) return;
	if (!theme) return;

	// 미션플러스 옵션이 활성화되었을 때 (훈민정음은 항상 한국어 게임모드)
	if (opts && opts.missionplus) {
		// 모음 배열 (ㅏ, ㅓ, ㅔ, ㅗ, ㅜ, ㅣ)
		var vowels = ["ㅏ", "ㅓ", "ㅔ", "ㅗ", "ㅜ", "ㅣ"];

		// 제시어(theme)의 초성 중에서 무작위로 선택
		var themeInitials = theme.split('');
		var selectedInitial = themeInitials[Math.floor(Math.random() * themeInitials.length)];

		// 선택된 초성을 문자로 변환
		var initialCode = selectedInitial.charCodeAt(0);
		var initialIndex = initialCode - 4352; // 초성 유니코드 오프셋

		// 무작위로 모음 선택
		var vowel = vowels[Math.floor(Math.random() * vowels.length)];

		// 유니코드로 한글 조합
		var vowelIndex = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"].indexOf(vowel);

		// 종성 없이 초성+중성만 조합
		return String.fromCharCode(0xAC00 + (initialIndex * 588) + (vowelIndex * 28));
	}

	// 기본 미션 로직: 제시어(theme)의 초성 중에서 무작위로 선택
	flag = Math.floor(Math.random() * theme.length);

	return String.fromCharCode(44032 + 588 * (theme.charCodeAt(flag) - 4352));
}
function getAuto(theme, type) {
	/* type
		0 무작위 단어 하나
		1 존재 여부
		2 단어 목록
	*/
	var my = this;
	var R = new Lizard.Tail();
	var bool = type == 1;

	var aqs = [['_id', toRegex(theme)]];
	var aft;
	var raiser;
	var lst = false;

	if (!my.opts.injeong) aqs.push(['flag', { '$nand': Const.KOR_FLAG.INJEONG }]);
	if (my.opts.loanword) aqs.push(['flag', { '$nand': Const.KOR_FLAG.LOANWORD }]);
	if (my.opts.strict) aqs.push(['type', Const.KOR_STRICT], ['flag', { $lte: 3 }]);
	else aqs.push(['type', Const.KOR_GROUP]);
	if (my.game.chain) aqs.push(['_id', { '$nin': my.game.chain }]);
	raiser = DB.kkutu[my.rule.lang].find.apply(this, aqs).limit(bool ? 1 : 123);
	switch (type) {
		case 0:
		default:
			aft = function ($md) {
				R.go($md[Math.floor(Math.random() * $md.length)]);
			};
			break;
		case 1:
			aft = function ($md) {
				R.go($md.length ? true : false);
			};
			break;
		case 2:
			aft = function ($md) {
				R.go($md);
			};
			break;
	}
	raiser.on(aft);

	return R;
}
function getTheme(len, ex) {
	var res = "";
	var c, d;

	while (len > 0) {
		c = String.fromCharCode(HUNMIN_LIST[Math.floor(Math.random() * HUNMIN_LIST.length)]);
		if (ex.has(d = res + c)) continue;
		res = d;
		len--;
	}
	return res;
}
function getTheme3(ex) {
	var res;

	do {
		res = HUNMIN_LIST_3[Math.floor(Math.random() * HUNMIN_LIST_3.length)];
	} while (ex.has(res));

	return res;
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