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
var TYL = require('./typing_const');
var Lizard = require('../../sub/lizard');
var util = require('./classic-util');
var DB;
var DIC;

var LIST_LENGTH = 200;
var DOUBLE_VOWELS = [9, 10, 11, 14, 15, 16, 19];
var DOUBLE_TAILS = [3, 5, 6, 9, 10, 11, 12, 13, 14, 15, 18];
const BOT_CPM = [30, 70, 150, 250, 500, 3500];
const BOT_ACCURACY = [0.9, 0.95, 0.98, 0.99, 1.0, 1.0];

function traverse(func) {
	var my = this;
	var i, o;

	for (i in my.game.seq) {
		var item = my.game.seq[i];
		if (typeof item === 'string') {
			if (!(o = DIC[item])) continue;
		} else {
			o = item;
		}
		if (!o.game) continue;
		func(o);
	}
}
exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
};
function isTopicTyping(my) {
	var mc = Const.GAME_TYPE[my.mode];
	return mc === 'KTT' || mc === 'ETT';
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
// 시프트(sft): 글자 수 범위 안에서 시프트 점수가 높은 단어부터 416개 (기본 모드와 같은 개수, 같은 점수끼리는 무작위)
function getShiftWords(minLen, maxLen) {
	var list = TYL.SHIFT_WORDS.filter(function (o) {
		return o.word.length >= minLen && o.word.length <= maxLen;
	});
	for (var i = list.length - 1; i > 0; i--) {
		var j = Math.floor(Math.random() * (i + 1));
		var t = list[i]; list[i] = list[j]; list[j] = t;
	}
	list.sort(function (a, b) { return b.score - a.score; });
	return list.slice(0, 416).map(function (o) { return o.word; });
}
exports.getTitle = function () {
	var R = new Lizard.Tail();
	var my = this;
	var i, j;

	if (isTopicTyping(my)) {
		var themeQueue = buildThemeQueue(my.opts.injpick, my.round);
		my.game.themeQueue = themeQueue;
		var themes = themeQueue.slice();
		var uniqueThemes = themes.filter(function (t, i) { return themes.indexOf(t) === i; });
		var minLen, maxLen;
		if (my.opts.long) { minLen = 9; maxLen = 14; }
		else if (my.opts.length2) { minLen = maxLen = 2; }
		else if (my.opts.length5) { minLen = maxLen = 5; }
		else { minLen = 2; maxLen = 5; }
		var themeWords = {};
		var fallbackWords = [];
		var pending = uniqueThemes.length + 1;

		function tryFinish() {
			if (--pending > 0) return;
			var data = [];
			var placeholderRounds = [];
			for (var i = 0; i < my.round; i++) {
				var pool = themeWords[themes[i]] || [];
				var arr = [];
				var fb;
				var hasPlaceholder = false;
				if (pool.length >= 10) {
					for (var j = 0; j < LIST_LENGTH; j++)
						arr.push(pool[Math.floor(Math.random() * pool.length)]);
				} else if (pool.length > 0) {
					arr = pool.slice();
					fb = fallbackWords.length ? fallbackWords : pool;
					hasPlaceholder = (fb !== pool);
					while (arr.length < LIST_LENGTH)
						arr.push(fb[Math.floor(Math.random() * fb.length)]);
				} else {
					fb = fallbackWords.length ? fallbackWords : [""];
					hasPlaceholder = true;
					for (var j = 0; j < LIST_LENGTH; j++)
						arr.push(fb[Math.floor(Math.random() * fb.length)]);
				}
				data.push(arr);
				placeholderRounds.push(hasPlaceholder);
			}
			my.game.lists = data;
			my.game.placeholderRounds = placeholderRounds;
			R.go("①②③④⑤⑥⑦⑧⑨⑩");
		}

		DB.kkutu[my.rule.lang].direct(
			`SELECT _id FROM kkutu_${my.rule.lang} WHERE LENGTH(_id) BETWEEN ${minLen} AND ${maxLen} AND hit >= 1 AND _id NOT LIKE '% %' ORDER BY log(greatest(hit,2)) + random()*3 DESC LIMIT 200`,
			function (err, res) {
				if (!err && res && res.rows) fallbackWords = res.rows.map(function (r) { return r._id; });
				tryFinish();
			}
		);
		uniqueThemes.forEach(function (theme) {
			var safeTheme = theme.replace(/'/g, "''");
			DB.kkutu[my.rule.lang].direct(
				`SELECT _id FROM kkutu_${my.rule.lang} WHERE theme ~ '(^|,)${safeTheme}($|,)' AND LENGTH(_id) BETWEEN ${minLen} AND ${maxLen} AND hit >= 1 AND _id NOT LIKE '% %' ORDER BY log(greatest(hit,2)) + random()*3 DESC LIMIT 300`,
				function (err, res) {
					if (!err && res && res.rows) themeWords[theme] = res.rows.map(function (r) { return r._id; });
					tryFinish();
				}
			);
		});

		traverse.call(my, function (o) { o.game.spl = 0; });
		return R;
	}

	if (my.opts.proverb) pick(TYL.PROVERBS[my.rule.lang]);
	else {
		var minLen = 2, maxLen = 5;
		if (my.opts.long) {
			minLen = 9; maxLen = 14;
		} else if (my.opts.length2) {
			minLen = maxLen = 2;
		} else if (my.opts.length5) {
			minLen = maxLen = 5;
		}
		var shiftWords = my.opts.shift ? getShiftWords(minLen, maxLen) : [];
		if (shiftWords.length) pick(shiftWords);
		else DB.kkutu[my.rule.lang].direct(`SELECT _id FROM kkutu_${my.rule.lang} WHERE LENGTH(_id) BETWEEN ${minLen} AND ${maxLen} AND hit >= 1 AND _id NOT LIKE '% %' ORDER BY log(greatest(hit, 2)) + random() * 3 DESC LIMIT 500`, function (err, res) {
			if (err || !res || !res.rows) return;
			var rows = res.rows.slice();
			for (var i = rows.length - 1; i > 0; i--) {
				var j = Math.floor(Math.random() * (i + 1));
				var t = rows[i]; rows[i] = rows[j]; rows[j] = t;
			}
			pick(rows.slice(0, 416).map(function (item) { return item._id; }));
		});
	}
	function pick(list) {
		var data = [];
		var len = list.length;
		var arr;

		for (i = 0; i < my.round; i++) {
			arr = [];
			for (j = 0; j < LIST_LENGTH; j++) {
				arr.push(list[Math.floor(Math.random() * len)]);
			}
			data.push(arr);
		}
		my.game.lists = data;
		R.go("①②③④⑤⑥⑦⑧⑨⑩");
	}
	traverse.call(my, function (o) {
		o.game.spl = 0;
	});
	return R;
};
exports.roundReady = function () {
	var my = this;
	var scores = {};

	if (!my.game.lists) return;

	clearTimeout(my.game.qTimer);
	clearTimeout(my.game._rrt);
	my.game.round++;
	my.game.roundTime = my.time * 1000;
	if (my.game.round <= my.round) {
		my.game.clist = my.game.lists.shift();
		var payload = { round: my.game.round, list: my.game.clist, long: my.opts.long };
		if (isTopicTyping(my)) {
			my.game.theme = (my.game.themeQueue && my.game.themeQueue.shift()) || my.opts.injpick[0];
			payload.theme = my.game.theme;
			if (my.game.placeholderRounds && my.game.placeholderRounds.length > 0) {
				payload.hasPlaceholder = my.game.placeholderRounds.shift();
			}
		}
		my.byMaster('roundReady', payload, true);
		setTimeout(my.turnStart, 2400);
	} else {
		traverse.call(my, function (o) {
			scores[o.id] = Math.round(o.game.spl / my.round);
		});
		my.roundEnd({ scores: scores });
	}
};
exports.turnStart = function () {
	var my = this;

	my.game.late = false;
	traverse.call(my, function (o) {
		o.game.miss = 0;
		o.game.index = 0;
		o.game.semi = 0;
		o.game.out = false;
		if (o.robot) exports.playRobot.call(my, o);
	});
	my.game.qTimer = setTimeout(my.turnEnd, my.game.roundTime);
	my.byMaster('turnStart', { roundTime: my.game.roundTime }, true);
};
exports.turnEnd = function () {
	var my = this;
	var spl = {};
	var sv;

	my.game.late = true;
	clearTimeout(my.game.qTimer); // In case it was called manually
	traverse.call(my, function (o) {
		if (o.robot) clearTimeout(o.game.typingTimer);
		sv = (o.game.semi + o.game.index - o.game.miss) / my.time * 60;
		spl[o.id] = Math.round(sv);
		// 게임 중 참여자는 getTitle의 spl = 0 초기화를 못 받았으므로 0부터 (안 그러면 결과창 평균 타수가 NaN)
		o.game.spl = (o.game.spl || 0) + sv;
	});
	my.byMaster('turnEnd', {
		ok: false,
		speed: spl
	});
	my.game._rrt = setTimeout(my.roundReady, (my.game.round == my.round) ? 3000 : 10000);
};
exports.submit = function (client, text) {
	var my = this;
	var score;
	var allOut = true;

	if (!client.game) return;
	if (client.game.out) return client.chat(text);
	if (!my.game.clist) return;
	if (my.game.late) return client.chat(text);

	// 일본어 타자 대결(JTY): 클라이언트 한글→가나 변환 누락/타이밍 문제로 한글이 섞여 오면 서버에서 한 번 더 보정
	if (my.rule.lang === 'ja') text = util.normalizeJaText(text);
	if (my.opts.mirror) text = text.split("").reverse().join("");
	if (my.game.clist[client.game.index] == text) {
		score = my.getScore(text);

		client.game.semi += score;
		client.game.score += score;
		my.markActed(client, score);
		client.publish('turnEnd', {
			target: client.id,
			ok: true,
			value: text,
			score: score,
			totalScore: client.game.score
		}, true);
		client.invokeWordPiece(text, 0.5);
		if (!client.robot) sendMean(my, client, text);
	} else {
		client.game.miss++;
		if (my.opts.one && client.game.miss >= 1) {
			client.game.out = true;
			// Use client.send to notify only the dying player, avoiding round termination for others
			client.publish('turnEnd', {
				target: client.id,
				ok: false,
				score: 0
			}, true);

			traverse.call(my, function (o) {
				if (!o.game.out) allOut = false;
			});
			// console.log(`[DEBUG] OneChance: Player ${client.id} OUT. AllOut=${allOut}`);
			if (allOut) my.turnEnd();
			return;
		}
		client.send('turnEnd', { error: true });
	}
	if (!my.game.clist[++client.game.index]) client.game.index = 0;
};
// 사람이 맞힌 단어의 뜻을 사전에서 찾아 본인에게만 보냄 (클라이언트가 단어 기록에 넣음, 봇은 조회하지 않음). 판 진행은 조회를 기다리지 않음
// 한국어 속담은 사전에 띄어쓰기·문장 부호 없이 들어 있어 글자·숫자가 아닌 것(띄어쓰기, 쉼표 등 기호)을 모두 없애고 찾음. 다른 언어의 속담은 찾지 않음
function sendMean(my, client, text) {
	var lang = my.rule.lang;
	var key = text;

	function send($doc) {
		client.send('typingMean', $doc ? { value: text, mean: $doc.mean, theme: $doc.theme, wc: $doc.type } : { value: text });
	}
	if (my.opts.proverb) {
		if (lang !== 'ko') return send(null);
		key = text.replace(/[^\p{L}\p{N}]/gu, '');
	}
	DB.kkutu[lang].findOne(['_id', key]).limit(['mean', true], ['theme', true], ['type', true]).on(send, null, function () { send(null); });
}
exports.getScore = function (text) {
	var my = this;
	var i, len = text.length;
	var r = 0, s, t;

	switch (my.rule.lang) {
		case 'ko':
			for (i = 0; i < len; i++) {
				s = text.charCodeAt(i);
				if (s < 44032) {
					r++;
				} else {
					t = (s - 44032) % 28;
					r += t ? 3 : 2;
					if (DOUBLE_VOWELS.includes(Math.floor(((text.charCodeAt(i) - 44032) % 588) / 28))) r++;
					if (DOUBLE_TAILS.includes(t)) r++;
				}
			}
			return r;
		case 'en': return text.replace(/\s/g, '').length;
		case 'ja': return text.length;
		default: return r;
	}
};
exports.playRobot = function (robot) {
	if (robot.level === -1) return;
	var my = this;
	var targetWord;
	var level, cpm, accuracy;
	var charCount, timeNeeded;

	if (my.game.late) return;
	if (robot.game.out) return;

	targetWord = my.game.clist[robot.game.index];
	if (!targetWord) return;

	level = robot.level;
	cpm = BOT_CPM[level];
	accuracy = BOT_ACCURACY[level];

	charCount = targetWord.length;
	timeNeeded = (charCount * 60 * 1000) / cpm;

	if (my.opts.mirror) {
		timeNeeded *= 1.25;
		targetWord = targetWord.split("").reverse().join("");
	}

	timeNeeded += (Math.random() * 100 - 50);

	robot.game.typingTimer = setTimeout(function () {
		if (my.game.late) return;
		if (!my.game.clist) return;
		if (robot.game.out) return;

		var isCorrect = Math.random() < accuracy;
		var input = isCorrect ? targetWord : "@";

		my.submit(robot, input);

		// Continue to next word
		exports.playRobot.call(my, robot);
	}, timeNeeded);
};