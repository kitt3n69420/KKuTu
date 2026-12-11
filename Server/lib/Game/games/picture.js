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

/**
 * Picture Quiz (그림퀴즈) Game Mode
 * Drawer draws on a canvas, other players guess the word
 */

var Const = require('../../const');
var Lizard = require('../../sub/lizard');
var AnswerMask = require('./answer-mask');
var File = require('fs');
var DB;
var DIC;

var CATCH_WORDS = [];
File.readFile(`${__dirname}/../../data/pquiz_catch.txt`, 'utf8', function (err, res) {
    if (err) {
        return;
    }
    CATCH_WORDS = res.split(/\r?\n/).map(function (w) { return w.trim(); }).filter(function (w) { return w.length > 0 && w[0] !== '#'; });
});

// Canvas size
var PQ_CANVAS_W = 288;
var PQ_CANVAS_H = 180;
var MAX_STROKES = 500;
var MAX_POINTS_PER_BATCH = 200;
var PQ_UNDO_MAX = 10; // 사람들 화면의 되돌리기 칸 수 (rule_picture.js PQ_UNDO_MAX와 같게)

function shuffleArray(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
}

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

exports.init = function (_DB, _DIC) {
    DB = _DB;
    DIC = _DIC;
};

// roundReady 보내기: 정답은 그리는 사람에게만 먼저 따로 보내고(pqAnswer), 방 전체에는 글자 수만 알 수 있게 ○로 바꿔 보낸다
// (예전에는 정답을 모두에게 보내고 화면에서만 숨겨서 개발자 도구로 보였음. 중도 관전자용 specRR에도 ○만 남는다)
function sendRoundReady(data) {
    var my = this;
    var answer = data.answer || "";

    my.game.answerShown = false;
    if (DIC[data.drawer]) DIC[data.drawer].send('pqAnswer', { answer: answer });
    data.answer = "○".repeat(answer.replace(/\s/g, "").length);
    my.byMaster('roundReady', data, true);
}

exports.getTitle = function () {
    var R = new Lizard.Tail();
    var my = this;

    my.game.done = new Set();
    my.game.passCount = 0; // Reset pass count for new game
    my.game._lastPassRound = 0; // Reset last pass round tracker
    if (!my.opts.catch && my.opts.injpick && my.opts.injpick.length > 0) {
        my.game.themeQueue = buildThemeQueue(my.opts.injpick, my.round);
    }
    setTimeout(function () {
        R.go("①②③④⑤⑥⑦⑧⑨⑩");
    }, 500);
    return R;
};

exports.roundReady = function () {
    var my = this;
    var ijl = (my.opts.injpick && my.opts.injpick.length) ? my.opts.injpick.length : 0;

    clearTimeout(my.game.qTimer);
    clearTimeout(my.game._turnStartTimer);
    my.game.roundAt = null; // Reset so pass can work before turnStart
    my.game.round++;
    my.game.roundTime = my.time * 1000;

    // Reset passCount at start of each new round
    if (!my.game.passCount || my.game.round > (my.game._lastPassRound || 0)) {
        my.game.passCount = 0;
        my.game._lastPassRound = my.game.round;
    }

    if (my.game.round <= my.round) {
        // 크레이지 믹스: 앞 라운드에서 맞힌 사람 중 아직 방에 있는 사람 (2라운드부터 술래 후보, winner는 아래에서 비우기 전이라 앞 라운드 값)
        var crazyWinners = my.crazy ? (my.game.winner || []).filter(function (id) { return my.game.seq.indexOf(id) !== -1; }) : [];

        // Select drawer based on active rule
        if (my.crazy && my.crazy.drawer && my.game.round === 1 && my.game.seq.indexOf(my.crazy.drawer) !== -1) {
            // 크레이지 믹스: 1라운드 술래는 지금까지 PP 합 1등 (room.js crazyLeader). 2라운드부터는 아래 기존 동작 안에서 맞힌 사람 중 무작위
            my.game.drawer = my.crazy.drawer;
        } else if (my.opts.order) {
            // 순서대로: seq 배열 순서대로 술래
            if (my.game.round === 1) {
                my.game.drawerIndex = 0;
            } else {
                my.game.drawerIndex = ((my.game.drawerIndex || 0) + 1) % my.game.seq.length;
            }
            my.game.drawer = my.game.seq[my.game.drawerIndex];
        } else if (my.opts.shuffle) {
            // 공정랜덤: 셔플 큐에서 한 명씩, 소진 시 재셔플
            if (my.game.round === 1 || !my.game.shuffleQueue) {
                my.game.shuffleQueue = shuffleArray(my.game.seq.slice());
                my.game.shufflePos = 0;
            } else if (my.game.shufflePos >= my.game.shuffleQueue.length) {
                my.game.shuffleQueue = shuffleArray(my.game.seq.slice());
                my.game.shufflePos = 0;
            }
            my.game.drawer = my.game.shuffleQueue[my.game.shufflePos];
            my.game.shufflePos++;
        } else {
            // 기존 동작: 첫 라운드 랜덤, 이후 정답자가 다음 술래
            if (my.game.round === 1) {
                var playerIdx = Math.floor(Math.random() * my.game.seq.length);
                my.game.drawer = my.game.seq[playerIdx];
            } else if (crazyWinners.length) {
                // 크레이지 믹스: 앞 라운드에서 맞힌 사람 중 무작위 (일반 방은 처음 맞힌 사람)
                my.game.drawer = crazyWinners[Math.floor(Math.random() * crazyWinners.length)];
            } else if (my.game.nextDrawer && !my.crazy) {
                my.game.drawer = my.game.nextDrawer;
            } else {
                // No winner - pick random player EXCLUDING previous drawer
                var prevDrawer = my.game.drawer;
                if (prevDrawer && prevDrawer.id) prevDrawer = prevDrawer.id;

                var candidates = [];
                for (var i = 0; i < my.game.seq.length; i++) {
                    var pid = my.game.seq[i];
                    if (pid && pid.id) pid = pid.id;
                    if (pid !== prevDrawer) candidates.push(my.game.seq[i]);
                }
                if (candidates.length > 0) {
                    my.game.drawer = candidates[Math.floor(Math.random() * candidates.length)];
                } else {
                    my.game.drawer = my.game.seq[0];
                }
            }
        }
        my.game.nextDrawer = null;

        // Get drawer id
        var drawerId = my.game.drawer;
        if (drawerId && drawerId.id) drawerId = drawerId.id;

        // Select theme and answer
        if (my.opts.catch) {
            var catchWord = getCatchWord.call(my);
            my.game.theme = "catch";
            my.game.answer = catchWord ? { _id: catchWord } : { _id: "" };
            my.game.winner = [];
            my.game.giveup = [];
            my.game.scores = {};
            my.game.strokes = [];
            my.game._currentStroke = null;
            my.game._undoable = 0;

            sendRoundReady.call(my, {
                round: my.game.round,
                theme: "catch",
                drawer: drawerId,
                answer: my.game.answer._id,
                passCount: my.game.passCount
            });
            my.game._turnStartTimer = setTimeout(my.turnStart, 2400);
        } else {
            my.game.theme = (my.game.themeQueue && my.game.themeQueue.shift()) || my.opts.injpick[Math.floor(Math.random() * ijl)];
            getAnswer.call(my, my.game.theme).then(function ($ans) {
                if (!my.game.done) return;

                my.game.answer = $ans || {};
                my.game.winner = [];
                my.game.giveup = [];
                my.game.scores = {}; // Track scores for average calculation
                my.game.strokes = []; // Reset canvas strokes
                my.game._currentStroke = null;
                my.game._undoable = 0;

                sendRoundReady.call(my, {
                    round: my.game.round,
                    theme: my.game.theme,
                    drawer: drawerId,
                    answer: my.game.answer._id,
                    passCount: my.game.passCount
                });
                my.game._turnStartTimer = setTimeout(my.turnStart, 2400);
            });
        }
    } else {
        my.roundEnd();
    }
};

exports.turnStart = function () {
    var my = this;

    if (!my.game.answer) return;

    my.game.late = false;
    my.game.roundAt = (new Date()).getTime();
    my.game.primary = 0;
    my.game.qTimer = setTimeout(my.turnEnd, my.game.roundTime);

    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    my.byMaster('turnStart', {
        drawer: drawerId,
        roundTime: my.game.roundTime
    }, true);
};

exports.turnEnd = function () {
    var my = this;
    var drawerScore = 0;
    var scoreCount = 0;

    // Calculate drawer score (average of guessers' scores)
    for (var id in my.game.scores) {
        drawerScore += my.game.scores[id];
        scoreCount++;
    }
    if (scoreCount > 0) {
        drawerScore = Math.round(drawerScore / scoreCount);
    } else {
        drawerScore = -10;
    }

    // Apply drawer score
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;
    var drawerClient = DIC[drawerId] || my.game.drawer;
    if (drawerClient && drawerClient.game) {
        drawerClient.game.score += drawerScore;
        my.markActed(drawerClient, drawerScore); // 누가 맞혀야 +가 된다 (아무도 못 맞히면 −10)
    }

    my.game.late = true;
    my.game.answerShown = true;
    my.byMaster('turnEnd', {
        answer: my.game.answer ? my.game.answer._id : "",
        drawerScore: drawerScore,
        drawer: drawerId
    });
    sendRoundLog.call(my, drawerId);

    my.game._rrt = setTimeout(my.roundReady, 3000);
};

// 디스코드 그림 로그(그림퀴즈 채널): 처음 맞힌 사람이 나온 순간의 그림, 아무도 못 맞혔으면 라운드가 끝난 순간의 그림.
// winnerId가 없으면 아무도 못 맞힌 라운드. 그린 것이 없으면(빈 캔버스) 보내지 않는다
function sendPictureLog(drawerId, winnerId) {
    var my = this;
    if (typeof my.sendPictureLog !== 'function') return;
    var strokes = (my.game.strokes || []).slice();
    var cur = my.game._currentStroke;
    if (cur) strokes.push({ pts: cur.pts.slice(), c: cur.c, w: cur.w }); // 긋는 중인 선도 그 순간까지 넣는다
    // 모두 지우기 앞은 그림에 안 남으므로 뺀다
    for (var i = strokes.length - 1; i >= 0; i--) {
        if (strokes[i].clear) { strokes = strokes.slice(i + 1); break; }
    }
    if (!strokes.length) return;
    my.sendPictureLog(my.game.answer ? my.game.answer._id : "", drawerId, winnerId, my.game.round, strokes);
}

// 디스코드 라운드 로그: 정답·그린 사람·맞힌/못 맞힌/포기한 사람 (그린 사람은 못 맞힌 사람에서 뺀다)
function sendRoundLog(drawerId) {
    var my = this;
    if (typeof my.sendQuizRoundEnd !== 'function') return;
    var winners = (my.game.winner || []).slice();
    if (!winners.length) sendPictureLog.call(my, drawerId, null); // 아무도 못 맞혔으면 끝난 순간의 그림
    var giveup = (my.game.giveup || []).slice();
    // seq의 봇은 객체라 id로 바꿔서 비교 (그림퀴즈는 지금 봇이 없지만 다른 퀴즈 로그와 같게)
    var missed = (my.game.seq || []).map(function (s) { return (s && typeof s === 'object') ? s.id : s; }).filter(function (id) {
        return id !== drawerId && winners.indexOf(id) === -1 && giveup.indexOf(id) === -1;
    });
    my.sendQuizRoundEnd(my.game.answer ? my.game.answer._id : "", winners, missed, giveup, my.game.round, null, null, drawerId);
}

exports.submit = function (client, text) {
    var my = this;
    var score, t;
    var $ans = my.game.answer;
    var now = (new Date()).getTime();
    var play = (my.game.seq ? my.game.seq.includes(client.id) : false) || client.robot;

    // Get drawer id
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    // Drawer cannot chat or guess (Modified: Drawer can chat but filtered)
    if (client.id === drawerId) {
        client.chat(exports.maskChat.call(my, client, text));
        return;
    }

    if (!my.game.winner) return;

    // Give up check (gg/ㅈㅈ)
    if (!my.game.giveup) my.game.giveup = [];
    var gu = my.game.giveup.indexOf(client.id) !== -1;

    // Check if already guessed or given up
    if (my.game.winner.indexOf(client.id) !== -1 || gu) {
        client.chat(exports.maskChat.call(my, client, text));
        return;
    }

    // Handle give up
    if (play && (text === "gg" || text === "ㅈㅈ")) {
        my.game.giveup.push(client.id);
        client.publish('turnEnd', {
            target: client.id,
            giveup: true
        }, true);

        checkAllDone.call(my, drawerId);
        return;
    }

    // Check answer
    if (text === $ans._id && play) {
        t = now - my.game.roundAt;

        // First correct guesser becomes next drawer
        if (my.game.primary === 0) {
            sendPictureLog.call(my, drawerId, client.id); // 처음 맞힌 순간의 그림
            my.game.nextDrawer = client.id;
            // Reduce time after first correct answer
            if (my.game.roundTime - t > 10000) {
                clearTimeout(my.game.qTimer);
                my.game.qTimer = setTimeout(my.turnEnd, 10000);
            }
        }

        score = my.getScore(text, t);
        // 방어 코드: score가 유효한 숫자인지 확인
        if (typeof score !== 'number' || isNaN(score)) {
            score = 0;
        }
        my.game.primary++;
        my.game.winner.push(client.id);
        my.game.scores[client.id] = score;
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

        checkAllDone.call(my, drawerId);
    } else {
        // Wrong answer - just chat it (관전자가 친 정답, 대소문자만 다른 정답은 가린다)
        client.chat(exports.maskChat.call(my, client, text));
    }
};

// 채팅 정답 가리기 (answer-mask.js): 정답이 공개되기 전에만. 라운드 시작 전(그리는 사람만 정답을 받은 동안)도 가린다.
// 그리는 사람과 맞힌 사람은 정답을 아는 사람으로 본다. submit 말고도 slave.js가 정답 공개 뒤(late) 채팅에 room.maskChat으로 부른다
exports.maskChat = function (client, text) {
    var my = this;
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    if (my.game.answerShown || !my.game.answer || !my.game.answer._id) return text;
    var knows = client.id === drawerId || (my.game.winner || []).indexOf(client.id) !== -1;
    return AnswerMask.chat(my.game, client.id, text, [my.game.answer._id], knows);
};

function checkAllDone(drawerId) {
    var my = this;
    var allAnswered = true;
    for (var i in my.game.seq) {
        var playerId = my.game.seq[i];
        if (playerId && playerId.id) playerId = playerId.id;
        if (playerId === drawerId) continue; // Skip drawer
        if (my.game.winner.indexOf(playerId) === -1 &&
            my.game.giveup.indexOf(playerId) === -1) {
            allAnswered = false;
            break;
        }
    }
    if (allAnswered) {
        clearTimeout(my.game.qTimer);
        my.turnEnd();
    }
}

exports.onLeave = function (clientId) {
    var my = this;
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    if (clientId === drawerId) {
        // Drawer left - end round immediately
        clearTimeout(my.game.qTimer);
        my.game.late = true;
        my.game.answerShown = true;
        my.byMaster('turnEnd', {
            answer: my.game.answer ? my.game.answer._id : "",
            drawerLeft: true
        });
        sendRoundLog.call(my, drawerId);
        my.game._rrt = setTimeout(my.roundReady, 3000);
    }
};

exports.getScore = function (text, delay) {
    var my = this;
    // 방어 코드: 필수 값들의 유효성 검증
    var hum = (typeof my.game.hum === 'number') ? my.game.hum : 1;
    var primary = (typeof my.game.primary === 'number') ? my.game.primary : 0;
    var roundTime = (typeof my.game.roundTime === 'number' && my.game.roundTime > 0) ? my.game.roundTime : 1;

    // 방 인원은 순위 배율(room.js rankMul)에서 주로 반영한다. 문제 점수에 넣는 인원은 2명까지 그대로, 그 뒤로는 서서히 늘다가 4에 수렴
    // (3명 2.79, 4명 3.26, 6명 3.73, 10명 3.96). 3명 이상 방에서는 맞히기만 하면 2명 방 2등만큼(rank 4)은 받는다.
    var rank = hum <= 2 ? Math.max(1, hum - primary + 3) : Math.max(4, (4 - 2 * Math.exp(-(hum - 2) / 2)) - primary + 3);
    var tr = 1 - delay / roundTime;
    if (isNaN(tr) || tr < 0) tr = 0;
    if (tr > 1) tr = 1;

    var score = 10 * Math.pow(rank, 1.4) * (0.5 + 0.5 * tr);
    var result = Math.round(score);

    // NaN 방어
    return isNaN(result) ? 0 : result;
};

// Handle stroke data from client
exports.handleDraw = function (client, msg) {
    var my = this;

    // Get drawer id
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    // Only drawer can draw
    if (client.id !== drawerId) return;

    // Validate stroke data
    if (!Array.isArray(msg.pts) || msg.pts.length === 0) return;
    if (msg.pts.length > MAX_POINTS_PER_BATCH) return;
    if (typeof msg.c !== 'string' || msg.c.length > 20) return;
    if (typeof msg.w !== 'number' || msg.w < 1 || msg.w > 50) return;

    // Validate all points
    for (var i = 0; i < msg.pts.length; i++) {
        var pt = msg.pts[i];
        if (typeof pt.x !== 'number' || typeof pt.y !== 'number') return;
        if (pt.x < 0 || pt.x > PQ_CANVAS_W || pt.y < 0 || pt.y > PQ_CANVAS_H) return;
    }

    // Accumulate into current stroke or start a new one
    if (msg.end) {
        if (my.game._currentStroke) {
            for (var j = 0; j < msg.pts.length; j++) my.game._currentStroke.pts.push(msg.pts[j]);
            pushStroke.call(my, my.game._currentStroke);
            my.game._currentStroke = null;
        } else {
            pushStroke.call(my, { pts: msg.pts.slice(), c: msg.c, w: msg.w });
        }
    } else if (!my.game._currentStroke) {
        my.game._currentStroke = { pts: msg.pts.slice(), c: msg.c, w: msg.w };
    } else {
        for (var j = 0; j < msg.pts.length; j++) my.game._currentStroke.pts.push(msg.pts[j]);
    }

    // Relay to all clients
    my.byMaster('draw', {
        pts: msg.pts,
        c: msg.c,
        w: msg.w,
        cont: msg.cont || false,
        end: msg.end || false
    }, true);
};

// Handle flood fill from drawer
exports.handleFill = function (client, msg) {
    var my = this;

    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;
    if (client.id !== drawerId) return;

    if (typeof msg.x !== 'number' || typeof msg.y !== 'number') return;
    if (msg.x < 0 || msg.x > PQ_CANVAS_W || msg.y < 0 || msg.y > PQ_CANVAS_H) return;
    if (typeof msg.c !== 'string' || msg.c.length > 20) return;

    pushStroke.call(my, { fill: true, x: msg.x, y: msg.y, c: msg.c });

    my.byMaster('fill', { x: msg.x, y: msg.y, c: msg.c }, true);
};

// 선 하나·채우기·모두 지우기를 쌓는다 (디스코드 그림 로그가 이걸로 그림을 다시 그림).
// 사람들 화면은 그때마다 되돌리기 칸을 하나 쌓으므로(최대 PQ_UNDO_MAX) 되돌릴 수 있는 수도 같이 센다
function pushStroke(stroke) {
    var my = this;
    if (!my.game.strokes) my.game.strokes = [];
    my.game.strokes.push(stroke);
    my.game._undoable = Math.min((my.game._undoable || 0) + 1, PQ_UNDO_MAX);
    // Limit total strokes to prevent memory abuse
    if (my.game.strokes.length > MAX_STROKES) my.game.strokes.shift();
}

// Handle clear canvas from drawer
exports.handleClear = function (client) {
    var my = this;

    // Get drawer id
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    // Only drawer can clear
    if (client.id !== drawerId) return;

    // Reset canvas state (모두 지우기도 되돌릴 수 있어서 비우지 않고 표시만 쌓는다)
    my.game._currentStroke = null;
    pushStroke.call(my, { clear: true });

    // Broadcast to all players
    my.byMaster('clear', {
        drawer: drawerId
    }, true);
};

// Handle undo from drawer (clients restore their own canvas snapshots)
exports.handleUndo = function (client) {
    var my = this;

    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;
    if (client.id !== drawerId) return;

    // 사람들 화면은 마지막 동작 전 모습으로 돌아간다 (되돌리기 칸이 남아 있을 때만)
    if (my.game._undoable > 0 && my.game.strokes && my.game.strokes.length > 0) {
        my.game.strokes.pop();
        my.game._undoable--;
    }

    my.byMaster('undo', {}, true);
};

// Handle pass button from drawer
exports.handlePass = function (client) {
    var my = this;
    var ijl = (my.opts.injpick && my.opts.injpick.length) ? my.opts.injpick.length : 0;

    // Get drawer id
    var drawerId = my.game.drawer;
    if (drawerId && drawerId.id) drawerId = drawerId.id;

    // Only drawer can pass
    if (client.id !== drawerId) {
        return;
    }

    // Can pass before game starts or within 5 seconds after start
    if (my.game.roundAt) {
        var now = (new Date()).getTime();
        var timeSinceStart = now - my.game.roundAt;
        if (timeSinceStart > 5000) {
            return;
        }
    }

    // Check pass count limit (3 passes per round)
    if (my.game.passCount >= 3) {
        return;
    }

    // Increment pass count
    my.game.passCount++;

    // Reset round state for fresh start
    my.game.roundAt = null; // Allow pass button for new drawer
    my.game.roundTime = my.time * 1000; // Reset to full round time

    // Cancel pending turnStart
    clearTimeout(my.game._turnStartTimer);
    clearTimeout(my.game.qTimer);

    // Select new drawer based on active rule
    if (my.opts.order) {
        // 순서대로: 다음 인덱스로 이동
        my.game.drawerIndex = ((my.game.drawerIndex || 0) + 1) % my.game.seq.length;
        my.game.drawer = my.game.seq[my.game.drawerIndex];
    } else if (my.opts.shuffle) {
        // 공정랜덤: 큐에서 다음 사람 꺼냄, 소진 시 재셔플
        if (!my.game.shuffleQueue || my.game.shufflePos >= my.game.shuffleQueue.length) {
            my.game.shuffleQueue = shuffleArray(my.game.seq.slice());
            my.game.shufflePos = 0;
        }
        my.game.drawer = my.game.shuffleQueue[my.game.shufflePos];
        my.game.shufflePos++;
    } else {
        // 기존: 현재 술래 제외 랜덤
        var candidates = [];
        for (var i = 0; i < my.game.seq.length; i++) {
            var pid = my.game.seq[i];
            if (pid && pid.id) pid = pid.id;
            if (pid !== drawerId) candidates.push(my.game.seq[i]);
        }
        if (candidates.length > 0) {
            my.game.drawer = candidates[Math.floor(Math.random() * candidates.length)];
        } else {
            my.game.drawer = my.game.seq[0];
        }
    }

    var newDrawerId = my.game.drawer;
    if (newDrawerId && newDrawerId.id) newDrawerId = newDrawerId.id;

    // Select new theme and answer
    if (my.opts.catch) {
        var catchWord = getCatchWord.call(my);
        my.game.theme = "catch";
        my.game.answer = catchWord ? { _id: catchWord } : { _id: "" };
        my.game.winner = [];
        my.game.giveup = [];
        my.game.scores = {};
        my.game.strokes = [];
        my.game._currentStroke = null;
        my.game._undoable = 0;

        sendRoundReady.call(my, {
            round: my.game.round,
            theme: "catch",
            drawer: newDrawerId,
            answer: my.game.answer._id,
            passCount: my.game.passCount,
            passed: true
        });
        my.game._turnStartTimer = setTimeout(my.turnStart, 2400);
    } else {
        my.game.theme = (my.game.themeQueue && my.game.themeQueue.shift()) || my.opts.injpick[Math.floor(Math.random() * ijl)];
        getAnswer.call(my, my.game.theme).then(function ($ans) {
            if (!my.game.done) return;

            my.game.answer = $ans || {};
            my.game.winner = [];
            my.game.giveup = [];
            my.game.scores = {};
            my.game.strokes = []; // Reset canvas strokes
            my.game._currentStroke = null;
            my.game._undoable = 0;

            sendRoundReady.call(my, {
                round: my.game.round,
                theme: my.game.theme,
                drawer: newDrawerId,
                answer: my.game.answer._id,
                passCount: my.game.passCount,
                passed: true // Flag to indicate this is a pass
            });
            my.game._turnStartTimer = setTimeout(my.turnStart, 2400);
        });
    }
};

function getCatchWord() {
    var my = this;
    if (!CATCH_WORDS.length) return null;

    var available = CATCH_WORDS.filter(function (w) {
        return !my.game.done.has(w);
    });
    if (!available.length) available = CATCH_WORDS.slice();

    var word = available[Math.floor(Math.random() * available.length)];
    my.game.done.add(word);
    return word;
}

function getAnswer(theme) {
    var my = this;
    var R = new Lizard.Tail();
    var args = [['_id', { $nin: Array.from(my.game.done) }]];
    var lang = my.rule.lang;

    args.push(['theme', new RegExp("(,|^)(" + theme + ")(,|$)")]);
    args.push(['type', Const.KOR_GROUP]);
    args.push(['flag', { $lte: 7 }]);

    DB.kkutu[lang].find.apply(my, args).on(function ($res) {
        if (!my.game.done) return R.go(null);
        if (!$res) return R.go(null);
        var pick;
        var len = $res.length;

        if (!len) return R.go(null);
        do {
            pick = Math.floor(Math.random() * len);
            var word = $res[pick];
            var isValid = true;
            var wlen = word._id.length;

            // Filter: 2-7 character words (unlimited rule: any length)
            if (!my.opts.unlimited && (wlen < 2 || wlen > 7)) isValid = false;
            if (word.type !== "INJEONG" && word.mean && word.mean.length < 1) isValid = false;

            if (isValid) {
                my.game.done.add(word._id);
                return R.go(word);
            }
            $res.splice(pick, 1);
            len--;
        } while (len > 0);
        R.go(null);
    });
    return R;
}
