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

/*
 * 시장에 가면 (KMK): 라운드 주제에 맞는 2~4글자 단어를 하나씩 더해 가며, 차례마다 지금까지 나온 단어를 순서대로 모두
 * 띄어쓰기로 쓰고 맨 뒤에 새 단어를 붙인다. 틀리면 단어 대결처럼 이유를 붙여 거절하고 다시 입력 (낙장불입이면 바로 실패).
 * 오리지널 그대로의 간단 버전 (턴 시간·점수는 단어 대결과 같은 식).
 */

var Const = require('../../const');
var Lizard = require('../../sub/lizard');
var DB;
var DIC;

const MIN_WORDS = 100; // 주제마다 2~4글자 단어가 이만큼은 있어야 씀
const ROBOT_START_DELAY = [1200, 800, 400, 200, 0, 0];
const ROBOT_TYPE_COEF = [1250, 750, 500, 250, 100, 50];
const ROBOT_CANDIDATE_LIMIT = [10, 20, 40, 80, 40, 40];
const ROBOT_SLIP_PROB = [0.05, 0.03, 0.015, 0.007, 0, 0]; // 앞 단어마다 빼먹을 확률

function getPlayerId(player) {
	return (typeof player === 'object' && player.id) ? player.id : player;
}
function themeRegex(theme) {
	return '(^|,)' + theme + '($|,)';
}
function shuffle(arr) {
	var r = arr.slice();
	for (var i = r.length - 1; i > 0; i--) {
		var j = Math.floor(Math.random() * (i + 1));
		var tmp = r[i]; r[i] = r[j]; r[j] = tmp;
	}
	return r;
}

// 주제별 2~4글자 단어 수: kkutu_ko 전체를 훑어야 해서 처음 쓸 때 한 번만 불러온다. 못 불러오면 다음에 다시 시도.
// 콜백은 늘 비동기로 부른다 (Lizard.Tail은 then이 붙기 전에 go가 불리면 결과를 잃어버림)
var themeCounts = null;
var themeWaiting = null;
function loadThemeCounts(cb) {
	if (themeCounts) return setTimeout(cb, 0, themeCounts);
	if (themeWaiting) return themeWaiting.push(cb);
	themeWaiting = [cb];
	DB.kkutu.ko.direct("SELECT t, count(*)::int AS n FROM (SELECT unnest(string_to_array(theme, ',')) AS t FROM kkutu_ko WHERE char_length(_id) BETWEEN 2 AND 4) s GROUP BY t", function (err, res) {
		var waiting = themeWaiting;
		var map = null;

		if (!err && res && res.rows) {
			map = {};
			res.rows.forEach(function (r) { map[r.t] = r.n; });
			themeCounts = map;
		}
		themeWaiting = null;
		waiting.forEach(function (f) { f(map); });
	});
}

// 봇이 낼 단어 후보: 이번 주제의 2~4글자 단어를 많이 쓰인 순서로 (주제가 바뀔 때만 다시 불러옴)
function loadPool(my, cb) {
	var theme = my.game.theme;

	if (my.game.marketPool && my.game.marketPool.theme === theme) return setTimeout(cb, 0, my.game.marketPool.list);
	DB.kkutu.ko.direct("SELECT _id FROM kkutu_ko WHERE theme ~ $1 AND char_length(_id) BETWEEN 2 AND 4 ORDER BY hit DESC LIMIT 300", [themeRegex(theme)], function (err, res) {
		var list = (!err && res && res.rows) ? res.rows.map(function (r) { return r._id; }) : [];

		my.game.marketPool = { theme: theme, list: list };
		cb(list);
	});
}

exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
};

exports.getTitle = function () {
	var R = new Lizard.Tail();
	var my = this;

	loadThemeCounts(function (counts) {
		var picks = my.opts.injpick;
		var enough = function (t) { return (counts[t] || 0) >= MIN_WORDS; };

		if (counts) {
			picks = picks.filter(enough);
			// 고른 주제가 모두 모자라면 쓸 수 있는 주제 전체에서
			if (!picks.length) picks = Const.KO_IJP.filter(enough);
		}
		my.game.themeQueue = [];
		while (picks.length && my.game.themeQueue.length < my.round) my.game.themeQueue = my.game.themeQueue.concat(shuffle(picks));
		R.go("①②③④⑤⑥⑦⑧⑨⑩");
	});
	return R;
};

exports.roundReady = function () {
	var my = this;

	clearTimeout(my.game.turnTimer);
	my.game.round++;
	my.game.roundTime = my.time * 1000;
	my.resetChain();
	if (my.game.round <= my.round) {
		my.game.theme = my.game.themeQueue.shift();
		my.byMaster('roundReady', {
			round: my.game.round,
			theme: my.game.theme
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
	my.game.roundTime = Math.min(my.game.roundTime, Math.max(10000, 150000 - my.game.chain.length * 1500));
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
		seq: force ? my.game.seq : undefined
	}, true);
	my.game.turnTimer = setTimeout(my.turnEnd, Math.min(my.game.roundTime, my.game.turnTime + 100));
	if (si = my.game.seq[my.game.turn]) if (si.robot) my.readyRobot(si);
};

// 시간 초과(낙장불입이면 틀린 입력도) → 감점, 정답 줄 공개, 다음 라운드
exports.turnEnd = function () {
	var my = this;
	var target = DIC[my.game.seq[my.game.turn]] || my.game.seq[my.game.turn];
	var score = 0;

	if (my.game.loading) {
		clearTimeout(my.game.turnTimer);
		my.game.turnTimer = setTimeout(my.turnEnd, 100);
		return;
	}
	clearTimeout(my.game.turnTimer);
	clearTimeout(my.game.robotTimer);
	if (!my.game.chain) return;
	my.game.late = true;

	if (target && target.game) {
		score = Const.getPenalty(my.game.chain, target.game.score);
		target.game.score += score;
	}
	if (target && target.robot && target.adjustAnger) target.adjustAnger(1);

	my.byMaster('turnEnd', {
		ok: false,
		target: target ? target.id : null,
		score: score,
		totalScore: (target && target.game) ? target.game.score : undefined,
		answer: my.game.chain
	}, true);
	my.logChainEvent(target, 'timeout');
	my.game._rrt = setTimeout(my.roundReady, 3000);
};

exports.submit = function (client, text) {
	var my = this;
	var tv = (new Date()).getTime();
	var mgt = my.game.seq[my.game.turn];
	var chain = my.game.chain;
	var words, word, i;

	if (!mgt) return;
	if (getPlayerId(mgt) !== getPlayerId(client)) return client.chat(text);
	if (my.game.late || my.game.loading || !chain || !my.game.theme) return;

	// 이유를 앞에 붙여 모두에게 알림. 앞 단어가 드러나지 않게 보여 주는 글은 새 단어뿐 (빠짐·틀림·중복은 이유만)
	function denied(code, shown) {
		client.publish('turnError', { code: code, value: shown || "" }, true);
		if (my.opts.one) my.turnEnd();
		else if (client.robot) { // 봇은 처음부터 다시 침
			clearTimeout(my.game.robotTimer);
			my.game.robotTimer = setTimeout(my.readyRobot, ROBOT_START_DELAY[client.level], client);
		}
	}
	words = String(text).trim().split(/\s+/);
	if (words.length < chain.length + 1) return denied('mkMiss');
	if (words.length > chain.length + 1) return denied('mkWrong');
	for (i = 0; i < chain.length; i++) {
		if (words[i] !== chain[i]) return denied('mkWrong');
	}
	word = words[chain.length];
	if (word.length < 2 || word.length > 4) return denied('mkLen', word);
	if (chain.indexOf(word) !== -1) return denied(409);

	my.game.loading = true;
	DB.kkutu.ko.findOne(['_id', word]).limit(['theme', true], ['hit', true]).on(function ($doc) {
		var t, score;

		my.game.loading = false;
		if (my.game.late || my.game.chain !== chain) return;
		if (getPlayerId(my.game.seq[my.game.turn]) !== getPlayerId(client)) return;
		if (!$doc) return denied(404, word);
		if (!$doc.theme || !new RegExp(themeRegex(my.game.theme)).test($doc.theme)) return denied(407, word);

		my.game.late = true;
		clearTimeout(my.game.turnTimer);
		clearTimeout(my.game.robotTimer);
		t = tv - my.game.turnAt;
		// 점수는 이번에 쓴 글자 전부(띄어쓰기 빼고)로 매김
		score = Math.round(Const.getPreScore(words.join(''), chain, 1 - t / my.game.turnTime));
		my.logChainWord(word, client);
		my.game.roundTime = Math.max(0, my.game.roundTime - t);
		client.game.score += score;
		my.markActed(client, score);
		// 원작처럼 앞사람들이 부른 단어까지 모두 들려줌 (띄어쓰기 하나로 맞춘 줄). 기록(히스토리)은 남기지 않음
		client.publish('turnEnd', {
			ok: true,
			value: words.join(' '),
			score: score,
			totalScore: client.game.score
		}, true);
		setTimeout(my.turnNext, my.game.turnTime / 6);
		if (!client.robot) {
			client.invokeWordPiece(word, 1);
			DB.kkutu.ko.update(['_id', word]).set(['hit', ($doc.hit || 0) + 1]).on();
		}
	});
};

exports.readyRobot = function (robot) {
	var my = this;
	var level = robot.level;

	if (level === -1) return;
	loadPool(my, function (pool) {
		var chain, cands, text, delay;

		if (!my.game || !my.game.seq || !my.game.chain || my.game.late || my.game.seq[my.game.turn] !== robot) return;
		chain = my.game.chain.slice();
		cands = pool.filter(function (w) { return chain.indexOf(w) === -1; }).slice(0, ROBOT_CANDIDATE_LIMIT[level]);
		if (!cands.length) return; // 낼 단어가 없으면 시간 초과
		if (chain.length && Math.random() < 1 - Math.pow(1 - ROBOT_SLIP_PROB[level], chain.length)) {
			chain.splice(Math.floor(Math.random() * chain.length), 1);
		}
		chain.push(cands[Math.floor(Math.random() * cands.length)]);
		text = chain.join(' ');
		delay = ROBOT_START_DELAY[level] + chain.join('').length * ROBOT_TYPE_COEF[level];
		my.game.robotTimer = setTimeout(my.turnRobot, delay, robot, text);
	});
};
