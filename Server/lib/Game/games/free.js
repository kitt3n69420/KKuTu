/**
 * Rule the words! KKuTu Online
 * Copyright (C) 2017 JJoriping(op@jjo.kr)
 */

var Const = require('../../const');
var Lizard = require('../../sub/lizard');
var MissionTable = require('./mission-table');
var DB;
var DIC;

const ROBOT_START_DELAY = [1200, 800, 400, 200, 0, 0];
const ROBOT_TYPE_COEF = [1250, 750, 500, 250, 0, 0];
const ROBOT_THINK_COEF = [4, 2, 1, 0, 0, 0];
const ROBOT_HIT_LIMIT = [4, 3, 2, 1, 0, 0];
const ROBOT_LENGTH_LIMIT = [3, 7, 15, 31, 80, 80];
const ROBOT_CANDIDATE_LIMIT = [10, 20, 40, 80, 40, 40];
// 시간 초과 힌트에서 빼는 한국어 단어: 방언·옛말·문화어 (낯선 단어가 힌트로 나오지 않게)
const HINT_SKIP_FLAG = Const.KOR_FLAG.SATURI | Const.KOR_FLAG.OLD | Const.KOR_FLAG.MUNHWA;
const WOO_HINT_TOP = 30;
// ん(어떤 단어도 이 글자로 시작하지 않음)/작은 가나/고어(ゐゑ)는 봇의 무작위 시작 글자로 뽑히면
// 사전 조회 결과가 거의 항상 0건이 되어 봇이 부당하게 ROBOT_DEFEAT_MESSAGES_2를 보내게 됨 — 제외.
const JA_ROBOT_START_CHARS = (function () {
    var exclude = "ぃぅぇぉっゃゅょゎゐゑん";
    var chars = [];
    for (var c = 0x3042; c <= 0x3093; c++) {
        var ch = String.fromCharCode(c);
        if (exclude.indexOf(ch) === -1) chars.push(ch);
    }
    return chars;
})();

// Helper function to get player ID (supports both robot objects and player ID strings)
function getPlayerId(player) {
    return (typeof player === 'object' && player.id) ? player.id : player;
}

exports.init = function (_DB, _DIC) {
    DB = _DB;
    DIC = _DIC;
};
function isTopicFree(my) {
    var mc = Const.GAME_TYPE[my.mode];
    return mc === 'KTF' || mc === 'ETF';
}
function isFool(my) {
    return Const.GAME_TYPE[my.mode] === 'XBB';
}
function isWoo(my) {
    return Const.GAME_TYPE[my.mode] === 'KWY';
}
// 우영우: 앞뒤 글자가 같은 3글자 단어 목록 ({ _id, flag, hit }). 판정은 기존처럼 DB에서 하고, 이 목록은 봇·시간 초과 힌트에만 쓴다.
// DB에서 찾으려면 kkutu_ko 전체를 훑어야 해서(약 0.3초) 처음 쓸 때 한 번만 불러온다. 불러오지 못하면 다음에 다시 시도
// 자유 글자(freeletter)를 켠 방은 3글자 이상 회문(거꾸로 읽어도 같은 말) 전부를 담은 별도 목록을 쓴다 (wide)
function isWooFree(my) {
    return isWoo(my) && !!my.opts.freeletter;
}
var wooWords = { n: null, w: null };
var wooWaiting = { n: null, w: null };
// 콜백은 DB 조회처럼 늘 비동기로 부른다. getAuto의 Lizard.Tail은 then이 붙기 전에 go(undefined)가 불리면 결과를 잃어버려서,
// 남은 단어가 0개일 때 바로 부르면 힌트를 기다리는 turnEnd가 영원히 멈춘다(다음 라운드로 안 넘어감)
function loadWooWords(wide, cb) {
    var k = wide ? 'w' : 'n';
    if (wooWords[k]) return setTimeout(cb, 0, wooWords[k]);
    if (wooWaiting[k]) return wooWaiting[k].push(cb);
    wooWaiting[k] = [cb];
    var lenCond = wide ? "char_length(_id) >= 3 AND _id = reverse(_id)" : "char_length(_id) = 3 AND substr(_id, 1, 1) = substr(_id, 3, 1)";
    DB.kkutu.ko.direct("SELECT _id, flag, hit FROM kkutu_ko WHERE " + lenCond, function (err, res) {
        var list = (!err && res && res.rows) ? res.rows : [];
        var waiting = wooWaiting[k];
        if (list.length) wooWords[k] = list;
        wooWaiting[k] = null;
        waiting.forEach(function (f) { f(list); });
    });
}
// 점수 증가(inf): 바보 모드에서만 게임 점수를 1만 배로 올린다.
// 다른 자유 모드는 게임 점수로 보상을 주므로, 옵션 값이 새어 들어와도 곱해지지 않게 isFool로 한 번 더 막는다
function getInflationMul(my) {
    return (isFool(my) && my.opts.inflation) ? 10137 : 1;
}
function toRegex(theme) {
    if (Array.isArray(theme)) return new RegExp('(^|,)(' + theme.join('|') + ')($|,)');
    return new RegExp('(^|,)' + theme + '($|,)');
}
exports.getTitle = function () {
    var R = new Lizard.Tail();
    var my = this;

    setTimeout(function () {
        var mc = Const.GAME_TYPE[my.mode];
        if (mc === 'KFR' || mc === 'EFR' || mc === 'JFR' || mc === 'KTF' || mc === 'ETF' || mc === 'XBB' || mc === 'KWY') {
            R.go("①②③④⑤⑥⑦⑧⑨⑩");
        } else {
            R.go(Const.EXAMPLE_TITLE[my.rule.lang]);
        }
    }, 100);

    return R;
};
exports.roundReady = function () {
    var my = this;

    clearTimeout(my.game.turnTimer);
    my.game.round++;

    if (my.opts.straight && my.game.seq) {
        var i, p;
        for (i in my.game.seq) {
            p = (typeof my.game.seq[i] === 'string') ? DIC[my.game.seq[i]] : my.game.seq[i];
            if (p && p.game) {
                p.game.straightStreak = 0;
                delete p.game.lastWordLen;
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
        if (my.opts.mission) my.game.mission = my.applyChaosVowel(getMission(my.rule.lang, my.opts));

        my.byMaster('roundReady', {
            round: my.game.round,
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
    var target;
    var score;

    if (!my.game.seq) return;
    target = DIC[my.game.seq[my.game.turn]] || my.game.seq[my.game.turn];

    if (my.game.loading) {
        clearTimeout(my.game.turnTimer);
        my.game.turnTimer = setTimeout(my.turnEnd, 100);
        return;
    }
    clearTimeout(my.game.turnTimer);
    my.game.late = true;

    // ========== 서바이벌 모드: 타임아웃 = 즉시 KO ==========
    if (my.opts.survival && target && target.game && target.game.alive) {
        // 봇 분노: 타임아웃된 봇의 분노 조정
        if (target.robot && target.adjustAnger) {
            target.adjustAnger(1);
        }

        my.logChainEvent(target, 'ko');
        var gameOver = Const.handleSurvivalTimeout(my, DIC, target);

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

        if (!gameOver) {
            clearTimeout(my.game.robotTimer);
			if (my.game._rrt) clearTimeout(my.game._rrt);
			my.game._rrt = setTimeout(function () {
                my.turnNext();
            }, 2000);
        }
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
            // 점수 증가(inf): 원래 점수 기준 감점을 구해 1만 배 (최소 감점 50 같은 고정값도 같이 키우기 위해)
            var infMul = getInflationMul(my);
            score = Const.getPenalty(my.game.chain.slice(my.game.roundChainBase), target.game.score / infMul) * infMul; // 이번 라운드 체인만 (한 번만!)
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

    // Hint logic: KTF/ETF uses topic-filtered hint
    var hintArg = (isTopicFree(my) && my.opts.injpick && my.opts.injpick.length) ? my.opts.injpick : null;
    var hintTail;
    if (isFool(my)) {
        // 바보 모드: 단어 DB가 없으므로 힌트 없음
        hintTail = new Lizard.Tail();
        setTimeout(function () { hintTail.go(null); }, 0);
    } else hintTail = getAuto.call(my, hintArg, 0);
    hintTail.then(function (w) {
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
exports.submit = function (client, text) {
    var score, l, t;
    var my = this;
    var tv = (new Date()).getTime();
    var mgt = my.game.seq[my.game.turn];

    if (!mgt) return;
    // Turn check: Only the current turn owner can submit words
    if (getPlayerId(mgt) !== getPlayerId(client)) return client.chat(text);

    // Surrogate character check: reject inputs containing surrogates (e.g., emojis)
    if (/[\uD800-\uDFFF]/.test(text)) {
        client.publish('turnError', { code: 404, value: text }, true);
        if (my.opts.one || my.game.chaosOne) my.turnEnd();
        return;
    }

    // noLong/noShort/no2 길이 검증 (통과 못하면 채팅으로 처리)
    if (my.opts.nolong && text.length >= 9) return client.chat(text);
    if (my.opts.noshort && text.length <= 8) return client.chat(text);
    if (my.opts.no2 && text.length <= 2) return client.chat(text);
    // 우영우: 3글자가 아니면 채팅으로 처리 (자유 글자를 켜면 3글자 이상)
    if (isWoo(my) && (isWooFree(my) ? text.length < 3 : text.length !== 3)) return client.chat(text);

    // No chaining check needed for Free mode

    if (!isFool(my) && my.game.chain.indexOf(text) != -1) {
        var isRecentDuplicate = my.opts.return && my.game.chain.slice(-5).indexOf(text) != -1;

        if (my.opts.return && !isRecentDuplicate) {
            // Return rule: Allow duplicate but 0 score
        } else {
            if (client.robot && client.data.candidates && client.data.candidateIndex < client.data.candidates.length - 1) {
                client.data.candidateIndex++;
                var nextWord = client.data.candidates[client.data.candidateIndex];
                if (nextWord) {
                    setTimeout(function () {
                        my.turnRobot(client, nextWord._id);
                    }, ROBOT_START_DELAY[client.level]);
                    return;
                }
            }
            client.publish('turnError', {
                code: isRecentDuplicate ? 411 : 409,
                value: text
            }, true);
            if (my.opts.one || my.game.chaosOne) my.turnEnd();
            return;
        }
    }

    l = my.rule.lang;
    my.game.loading = true;
    function onDB($doc) {
        if (!my.game.chain) return;
        var firstMove = my.game.chain.length < 1;

        function preApproved() {
            function approved() {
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
                // 점수 증가(inf): 클라이언트가 score에서 보너스를 빼 기본 점수를 표시하므로 보너스도 같이 1만 배
                var infMul = getInflationMul(my);
                score *= infMul;
                missionBonus *= infMul;
                straightBonus *= infMul;
                fullHouseBonus *= infMul;
                my.logChainWord(text, client);
                my.game.roundTime = Math.max(0, my.game.roundTime - t);

                // ========== 서바이벌 모드: 득점 = 다음 사람 데미지 ==========
                if (my.opts.survival) {
                    client.game.survivalSubmitted = true;
                    score = my.applyChaosMult(score, client); // 카오스 플러스 인플레이션·꼴찌 2배: 서바이벌은 데미지에 적용
                    var survivalDamageInfo = Const.applySurvivalDamage(my, DIC, score, my.game.turn);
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
                        fullHouseBonus: (typeof fullHouseBonus !== 'undefined' && fullHouseBonus > 0) ? fullHouseBonus : undefined,
                        fullHouseChars: (typeof fullHouseChars !== 'undefined') ? fullHouseChars : [],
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

                    if (!client.robot && !isFool(my)) {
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
                if (!client.robot && !isFool(my)) {
                    client.invokeWordPiece(text, 1);
                    DB.kkutu[l].update(['_id', text]).set(['hit', $doc.hit + 1]).on();
                }
            }
            approved();
        }
        function denied(code) {
            my.game.loading = false;
            client.publish('turnError', { code: code || 404, value: text }, true);
            if (my.opts.one || my.game.chaosOne) my.turnEnd();
            else if (client.robot && text.indexOf("T.T") == -1) {
                setTimeout(function () {
                    my.readyRobot(client);
                }, 1000);
            }
        }
        if (isFool(my)) {
            // 바보 모드: DB 조회 없이 어떤 입력이든 통과
            $doc = { mean: "", theme: "", type: "unknown", hit: 0, baby: 0, flag: 0 };
            preApproved();
        } else if (my.opts.unknown) {
            if ($doc) denied(410);
            else {
                var valid = true; //아무거나 쳐도 되므로 체크를 할 필요가 없다. 매너도 필요없다

                if (!valid) denied();
                else {
                    // Construct mock $doc for unknown word
                    $doc = {
                        mean: "Unknown Word",
                        theme: "",
                        type: "unknown",
                        hit: 0,
                        baby: 0,
                        flag: 0
                    };
                    preApproved();
                }
            }
        } else if ($doc) {
            // KTF/ETF: topic validation
            if (isTopicFree(my) && my.opts.injpick && my.opts.injpick.length) {
                if (!$doc.theme || !$doc.theme.match(toRegex(my.opts.injpick))) {
                    return denied(407);
                }
            }
            // Injeong check applies to all languages if flag exists
            // KTF/ETF: always treat injeong as enabled (topic filtering is sufficient)
            if (!isTopicFree(my) && !my.opts.injeong && ($doc.flag & Const.KOR_FLAG.INJEONG)) denied();
            else if (l == "ko") {
                if (my.opts.loanword && ($doc.flag & Const.KOR_FLAG.LOANWORD)) denied(405);
                else preApproved();
            } else {
                preApproved();
            }
        } else {
            denied();
        }
    }
    if (isFool(my)) return onDB(null);
    // 우영우: 앞뒤 글자가 다르면 DB를 보지 않고 없는 단어(404)로 처리
    if (isWoo(my) && text.split('').reverse().join('') !== text) return onDB(null);
    var findArgs = [['_id', text]];
    if (l == "en") findArgs.push(['_id', Const.ENG_ID]);
    DB.kkutu[l].findOne.apply(DB.kkutu[l], findArgs
    ).limit(['mean', true], ['theme', true], ['type', true], ['hit', true], ['flag', true]).on(onDB);
};
exports.getScore = function (text, delay, ignoreMission) {
    var my = this;
    var tr = 1 - delay / my.game.turnTime;
    var score, arr;

    if (!text || !my.game.chain) return 0;
    // 체인 보너스는 이번 라운드에서 이은 단어 수만 센다 (한 번만! 규칙은 chain이 라운드를 넘어 이어지므로)
    score = Const.getPreScore(text, my.game.chain.slice(my.game.roundChainBase), tr);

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
    var w, text, i;

    // Strategy 3: Unknown O
    if (my.opts.unknown || isFool(my)) {
        var gen = "";
        var len;
        var usePreferred = false;
        var preferredChar = robot.data.preferredChar;

        // Check if preferredChar matches the game language
        if (preferredChar) {
            if (my.rule.lang == "ko" && /[가-힣]/.test(preferredChar)) usePreferred = true;
            else if (my.rule.lang == "en" && /[a-zA-Z]/.test(preferredChar)) usePreferred = true;
        }

        // Random length based on level
        switch (Math.min(level, 4)) {
            case 0: len = Math.floor(Math.random() * 2) + 1; break; // 1~2
            case 1: len = Math.floor(Math.random() * 3) + 2; break; // 2~4
            case 2: len = Math.floor(Math.random() * 5) + 4; break; // 4~8
            case 3: len = Math.floor(Math.random() * 9) + 8; break; // 8~16
            case 4: len = Math.floor(Math.random() * 17) + 16; break; // 16~32
            default: len = Math.floor(Math.random() * 5) + 2; break;
        }
        // nolong 모드: 최대 8글자
        if (my.opts.nolong && len > 8) {
            len = Math.floor(Math.random() * 7) + 2; // 2~8글자
        }
        // noshort 모드: 최소 9글자, level 0,1은 최대 12글자
        if (my.opts.noshort) {
            var minLen = 9;
            var maxLen = (level <= 1) ? 12 : len;
            if (len < minLen) len = minLen;
            if (len > maxLen) len = maxLen;
        }
        // no2 모드: 최소 3글자
        if (my.opts.no2 && len < 3) {
            len = 3;
        }
        // 레벨 5: 미션이 있으면 미션 글자 400~490개, 없으면 랜덤 49글자를 10번 반복(490글자). nolong이면 레벨 4와 동일
        var repeatBlock = false;
        if (level >= 5 && !my.opts.nolong) {
            if (my.game.mission) len = 400 + Math.floor(Math.random() * 91);
            else repeatBlock = true;
        }

        if (repeatBlock) {
            // Mission X (레벨 5): 랜덤 49글자 x 10회
            var block = "";
            for (i = 0; i < 49; i++) {
                if (my.rule.lang == "ko") block += String.fromCharCode(0xAC00 + Math.floor(Math.random() * 11172));
                else if (my.rule.lang == "ja") block += String.fromCharCode(0x3042 + Math.floor(Math.random() * 82));
                else if (my.rule.lang == "etc") block += Const.MISSION_XBB[Math.floor(Math.random() * Const.MISSION_XBB.length)];
                else block += String.fromCharCode(97 + Math.floor(Math.random() * 26));
            }
            for (i = 0; i < 10; i++) gen += block;
        } else if (my.game.mission) {
            // Mission O: Repeat mission char
            for (i = 0; i < len; i++) {
                gen += my.game.mission;
            }
        } else {
            // Mission X: Random chars
            for (i = 0; i < len; i++) {
                var forceChar = false;
                if (usePreferred && i === len - 1) forceChar = true;

                if (forceChar) {
                    gen += preferredChar;
                } else {
                    if (my.rule.lang == "ko") {
                        gen += String.fromCharCode(0xAC00 + Math.floor(Math.random() * 11172));
                    } else if (my.rule.lang == "ja") {
                        gen += String.fromCharCode(0x3042 + Math.floor(Math.random() * 82)); // 히라가나 (あ~ん)
                    } else if (my.rule.lang == "etc") {
                        gen += Const.MISSION_XBB[Math.floor(Math.random() * Const.MISSION_XBB.length)];
                    } else {
                        gen += String.fromCharCode(97 + Math.floor(Math.random() * 26));
                    }
                }
            }
        }

        text = gen;
        delay += 400;
        after();
        return;
    }

    // Strategy 1 & 2: Mission X/O, Unknown X
    var preferredChar = robot.data.preferredChar;
    var usePreferred = false;
    if (preferredChar) {
        if (my.rule.lang == "ko" && /[가-힣]/.test(preferredChar)) usePreferred = true;
        else if (my.rule.lang == "en" && /[a-zA-Z]/.test(preferredChar)) usePreferred = true;
    }

    var autoArg = (isTopicFree(my) && my.opts.injpick && my.opts.injpick.length) ? my.opts.injpick : null;

    // 레벨 5: 미리 계산한 주제x미션 테이블에서 점수가 가장 높은 단어를 고른다. 조건이 안 맞으면 아래 기존 로직으로 폴백
    // 우영우는 이 표에 없는 조건이라 쓰지 않는다 (아래 getAuto가 우영우 단어 목록을 줌)
    if (level >= 5 && !isWoo(my)) {
        var tableList = MissionTable.getCandidates(my.rule.lang, autoArg, my.game.mission, my.opts, my.game.chain, robot._done, {
            injeong: isTopicFree(my) || !!my.opts.injeong, // getAuto/입력 검사와 같은 규칙: 주제 자유는 어인정 항상 허용
            noLoan: my.rule.lang == "ko" && !!my.opts.loanword, // 외래어 금지는 한국어만
            idRegex: my.rule.lang == "en" ? Const.ENG_ID : null // 영어는 getAuto처럼 알파벳 단어만
        });
        if (tableList) {
            pickList(tableList);
            return;
        }
    }

    getAuto.call(my, autoArg, 2).then(function (list) {
        if (list.length) {
            // Filter by mission if active (Strategy 2)
            if (my.game.mission) {
                var missionList = list.filter(function (item) {
                    return item._id.includes(my.game.mission);
                });
                if (missionList.length > 0) {
                    list = missionList;
                }
            }

            // Sort by length (Long words first)
            list.sort(function (a, b) { return b._id.length - a._id.length; });

            // Add some randomness based on level to avoid always picking the longest
            if (level < 4) {
                list = list.slice(0, Math.min(list.length, ROBOT_CANDIDATE_LIMIT[level])); // Take top N
                list = shuffle(list); // Shuffle them
            }

            // Preferred char: prioritize words ending with preferredChar
            if (usePreferred) {
                var preferredList = list.filter(function (item) {
                    return item._id[item._id.length - 1] === preferredChar;
                });
                if (preferredList.length > 0) {
                    list = preferredList.concat(list.filter(function (item) {
                        return item._id[item._id.length - 1] !== preferredChar;
                    }));
                }
            }

            pickList(list);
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
        if (list) do {
            if (!(w = list.shift())) break;
        } while (w._id.length < minLen || w._id.length > maxLen || robot._done.has(w._id));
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
        robot._done.add(text);
        if (level >= 4) delay = Math.max(delay, 100); // 레벨 5: 최소 0.1초 텀
        my.game.robotTimer = setTimeout(my.turnRobot, delay, robot, text);
    }
};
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

    // 기본 미션 로직 (lang "etc"는 바보 모드 전용)
    if (l == "etc") return Const.MISSION_XBB[Math.floor(Math.random() * Const.MISSION_XBB.length)];
    var arr = (l == "ko") ? Const.MISSION_ko : (l == "ja") ? Const.MISSION_ja : Const.MISSION_en;

    if (!arr) return "-";
    return arr[Math.floor(Math.random() * arr.length)];
}
function getAuto(char, type) {
    // char: null for normal, array of injpick for KTF/ETF topic filtering
    var my = this;
    var R = new Lizard.Tail();
    var bool = type == 1;

    var aqs = [];
    var aft;
    var raiser;

    // KTF/ETF: filter by injpick topics
    if (Array.isArray(char) && char.length) {
        aqs.push(['theme', toRegex(char)]);
    }

    if (!my.opts.injeong) aqs.push(['flag', { '$nand': Const.KOR_FLAG.INJEONG }]);
    if (my.rule.lang == "ko") {
        if (my.opts.loanword) aqs.push(['flag', { '$nand': Const.KOR_FLAG.LOANWORD }]);
        // free 모드: 품사 필터 없음 (모든 품사 허용)
        if (type === 0) aqs.push(['flag', { '$nand': HINT_SKIP_FLAG }]);
    } else if (my.rule.lang == "en") {
        aqs.push(['_id', Const.ENG_ID]);
    }

    // In Free mode, fetch words starting with a random character to distribute load and get variety.
    // Skip random char filter when filtering by theme (would reduce results too much)
    if ((type === 2 || type === 0) && !Array.isArray(char)) {
        // For bot list and hint, pick a random start char to get a variety of words
        if (my.rule.lang == "ko") {
            var ja = 44032 + 588 * Math.floor(Math.random() * 19); // Random initial consonant group
            var range = `[\\u${ja.toString(16)}-\\u${(ja + 587).toString(16)}]`;
            aqs.push(['_id', new RegExp(`^${range}`)]);
        } else if (my.rule.lang == "ja") {
            var jc = JA_ROBOT_START_CHARS[Math.floor(Math.random() * JA_ROBOT_START_CHARS.length)];
            aqs.push(['_id', new RegExp(`^${jc}`)]);
        } else {
            var char = String.fromCharCode(97 + Math.floor(Math.random() * 26));
            aqs.push(['_id', new RegExp(`^${char}`, 'i')]);
        }
    }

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

    // 우영우: DB 대신 미리 불러온 단어 목록에서 고른다. 봇이 늘 같은 단어부터 고르지 않게 섞어서 넘김
    if (isWoo(my)) {
        loadWooWords(isWooFree(my), function (list) {
            list = list.filter(function (item) {
                if (!my.opts.injeong && (item.flag & Const.KOR_FLAG.INJEONG)) return false;
                if (my.opts.loanword && (item.flag & Const.KOR_FLAG.LOANWORD)) return false;
                if (type === 0 && (item.flag & HINT_SKIP_FLAG)) return false;
                return !(my.game.chain && my.game.chain.includes(item._id));
            });
            // 힌트: 많이 쓰인 단어 위쪽 WOO_HINT_TOP개 중에서 고른다
            if (type === 0) list = list.sort(function (a, b) { return b.hit - a.hit; }).slice(0, WOO_HINT_TOP);
            aft(shuffle(list));
        });
        return R;
    }
    var q = DB.kkutu[my.rule.lang].find.apply(this, aqs);
    if (type === 0) q.sort(['hit', -1]); // 힌트: 많이 쓰인 단어부터 (정렬이 없으면 늘 테이블 앞쪽 100개에서만 나옴)
    q.limit(bool ? 1 : 100).on(function ($md) {
        if (my.game.chain) aft($md.filter(function (item) { return !my.game.chain.includes(item._id); }));
        else aft($md);
    });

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
