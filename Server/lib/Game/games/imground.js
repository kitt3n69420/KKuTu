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
 * 아이엠 그라운드 (XIM). 한 마디 = 4박, 박 = 60000 / BPM. BPM은 방의 제한 시간 칸으로 고른 시작값(96~144)에서 지목 한 번마다 +2, 상한 없음.
 * 지목 마디(D: · · 이름 숫자)와 이름 마디(E: 받은 숫자만큼 ④부터 이름)가 번갈아 나온다.
 * 지목받은 사람: 숫자는 자기 이름 마디가 끝날 때까지, 다음 지목("이름 숫자")은 다음 지목 마디 ③ 전까지 (순서 상관없음).
 * 8박 규칙(bt8)이면 게임 마디가 8박(8칸)이고 숫자는 1~8, 지목 공개는 ⑦⑧.
 * 라운드 시간 제한은 없다(누가 실패할 때까지).
 * 이름은 자기소개 때 각자 입력한다(한글 두 글자). 자기 "나는 ○○" 마디 ④까지 못 내면 실패, 다음 라운드에 이름 없는 사람만 다시 자기소개.
 * 두부 게임(XDB, 같은 규칙 파일): 준비 마디는 "두부 두부"·"으쌰 으쌰" 두 마디, 이름·자기소개·이름 마디 없이 매 마디가 지목 마디이고 숫자 하나(1~5)로 "두부 n모"를 부른다.
 *   자기가 3모, 앞(seq 앞쪽)으로 2모·1모, 뒤로 4모·5모 (끝과 끝은 이어짐). 자기를 부르면 공개는 하고 다음 마디에서 실패.
 *   7모 규칙(tf7)이면 1~7이고 자기가 4모 (앞으로 3·2·1모, 뒤로 5·6·7모).
 *   숫자를 내면 그 사람 차례는 끝(고쳐 쓰기 없음). 지목받은 사람은 n모가 공개된 다음 마디부터(차례 표시와 같이) 그 마디 ③까지 낸다.
 */

var Const = require('../../const');
var Lizard = require('../../sub/lizard');
var JLog = require('../../sub/jjlog');
var ProfanityFilter = require('../../sub/profanity-filter');
var File = require('fs');
var DB;
var DIC;

var NAME_FILE = `${__dirname}/../../data/imground_names.txt`;
var DEFAULT_NAMES = ["사과", "포도", "수박", "참외", "딸기", "자두", "키위", "망고", "사자", "하마", "기린", "판다", "여우", "토끼", "고래", "오리"];
var NAMES = DEFAULT_NAMES;

var START_TIMES = [30, 60, 90, 120, 150]; // 방 제한 시간 → 시작 BPM (그 밖의 값은 첫째)
var START_BPM = [100, 110, 120, 135, 150];
var BPM_STEP = 2;
var K_BPM = [96, 105.88, 118.03, 133.33, 153.19, 180, 218.18, 276.92, 378.95, 600, 1440]; // K0~K10 소리의 BPM (rule_imground.js와 같음)
var LAG_GRACE = 150;       // 마감(이름 마디 끝, ③)을 이만큼 늦게 잼: 화면에서 마감 전에 친 입력이 통신 지연으로 늦게 와도 받음
var READY_DELAY = 2400;
var FAIL_DELAY = 3000;
var PICK_RE = /^(\S+?)\s*([1-9])$/; // "사과 3", "사과3"

// 봇 레벨(0~5)별 반응 시간(ms, ±25%)과 숫자를 틀릴 확률
var BOT_NUM_DELAY = [1500, 1100, 800, 300, 300, 200];
var BOT_PICK_DELAY = [2200, 1700, 1300, 400, 200, 200];
var BOT_WRONG = [0.15, 0.1, 0.05, 0.02, 0.01, 0.001];

// 지금 BPM 이하인 가장 빠른 K 번호 (점수 단계, 화면은 이 번호의 K·As 소리)
function levelOf(bpm) {
	var i = K_BPM.length - 1;

	while (i > 0 && K_BPM[i] > bpm) i--;
	return i;
}
function idOf(p) {
	return (p && typeof p === 'object') ? p.id : p;
}
function indexOfId(my, id) {
	var i;

	for (i = 0; i < my.game.seq.length; i++) if (idOf(my.game.seq[i]) === id) return i;
	return -1;
}
function playerOf(my, id) {
	var i = indexOfId(my, id);
	var o;

	if (i < 0) return null;
	o = my.game.seq[i];
	return (typeof o === 'object') ? o : DIC[o];
}
function shuffled(arr) {
	var r = arr.slice(), i, j, t;

	for (i = r.length - 1; i > 0; i--) {
		j = Math.floor(Math.random() * (i + 1));
		t = r[i]; r[i] = r[j]; r[j] = t;
	}
	return r;
}
function loadNames() {
	var list;

	try {
		list = File.readFileSync(NAME_FILE, 'utf8').split(/\r?\n/).map(function (v) {
			return v.replace(/#.*$/, '').trim();
		}).filter(function (v) {
			return /^[가-힣]{2}$/.test(v);
		});
	} catch (e) {
		JLog.warn("[Imground] name list not loaded: " + e.message);
	}
	if (list && list.length) NAMES = list;
}
// 다른 사람(정해진 이름·입력해 둔 이름)과 겹치는지
function nameTaken(my, name, me) {
	var g = my.game;
	var i;

	for (i in g.names) if (g.names[i] === name && i !== me) return true;
	for (i in g.nickDraft) if (g.nickDraft[i] === name && i !== me) return true;
	return false;
}
// 봇 이름: 목록에서 겹치지 않게, 첫 글자도 되도록 다르게
function botName(my) {
	var g = my.game;
	var firsts = {};
	var pool = shuffled(NAMES);
	var i, k;

	for (i in g.names) firsts[g.names[i].charAt(0)] = true;
	for (i in g.nickDraft) firsts[g.nickDraft[i].charAt(0)] = true;
	for (k = 0; k < pool.length; k++) if (!nameTaken(my, pool[k]) && !firsts[pool[k].charAt(0)]) return pool[k];
	for (k = 0; k < pool.length; k++) if (!nameTaken(my, pool[k])) return pool[k];
	return null;
}
function idByName(my, name) {
	var i, id;

	for (i = 0; i < my.game.seq.length; i++) {
		id = idOf(my.game.seq[i]);
		if (my.game.names[id] === name) return id;
	}
	return null;
}
function tofuTarget(my, from, n) {
	var len = my.game.seq.length;

	return idOf(my.game.seq[((indexOfId(my, from) + n - (my.game.tofuMax + 1) / 2) % len + len) % len]);
}
function alive(my, token) {
	return my.gaming && my.game && my.game.imgToken === token && !my.game.late;
}
function numScore(bpm) {
	return 5 + 2 * levelOf(bpm);
}
function pickScore(bpm) {
	return 10 + 4 * levelOf(bpm);
}

exports.init = function (_DB, _DIC) {
	DB = _DB;
	DIC = _DIC;
	loadNames();
};
// 동기로 go하면 Lizard가 멈추므로 setTimeout
exports.getTitle = function () {
	var R = new Lizard.Tail();

	setTimeout(function () {
		R.go("①②③④⑤⑥⑦⑧⑨⑩");
	}, 500);
	return R;
};
exports.roundReady = function () {
	var my = this;
	var g = my.game;
	var token, starter;

	clearTimeout(g.turnTimer);
	clearTimeout(g.qTimer);
	clearTimeout(g.numTimer);
	clearTimeout(g.robotTimer);
	g.round++;
	my.resetChain();
	if (g.round > my.round) return my.roundEnd();

	if (!g.names) g.names = {};
	g.tofu = Const.GAME_TYPE[my.mode] === 'XDB';
	g.tofuMax = my.opts.seventofu ? 7 : 5; // 자기 번호는 가운데 (3모, 7모 규칙이면 4모)
	g.selfPick = null;
	g.next = null; // 두부: 다음 마디부터 차례가 될 사람
	g.nickPending = g.tofu ? [] : g.seq.map(idOf).filter(function (id) { return !g.names[id]; }); // 이번 라운드에 자기소개할 사람
	g.nickDraft = {};
	if (!(g.turn >= 0 && g.turn < g.seq.length)) g.turn = 0;
	starter = idOf(g.seq[g.turn]);
	g.imgToken = token = {};
	g.startBpm = START_BPM[Math.max(0, START_TIMES.indexOf(my.time))];
	g.bpm = g.startBpm;
	g.turns = 0; // 이번 라운드 지목 수
	g.beats = my.opts.eightbeat ? 8 : 4;
	g.active = starter;
	g.numOk = true;
	g.num = 0;
	g.pick = null;
	// 마지막 준비 마디(go, tofuGo)부터 시작하는 사람에게 차례 표시
	if (g.tofu) {
		g.bars = [{ bar: 'call', call: 'tofu' }, { bar: 'call', call: 'tofuGo', id: starter }];
	} else {
		g.bars = [{ bar: 'call', call: 'im' }];
		if (g.nickPending.length) {
			g.bars.push({ bar: 'call', call: 'intro' });
			g.nickPending.forEach(function (id) { g.bars.push({ bar: 'self', id: id }); });
			g.bars.push({ bar: 'call', call: 'im' });
		}
		g.bars.push({ bar: 'call', call: 'go', id: starter });
	}
	g.phase = 'pre';
	g.loading = false;
	g.late = false;

	my.byMaster('roundReady', {
		round: g.round,
		names: g.names,
		needNick: g.nickPending,
		starter: starter
	}, true);
	g.turnTimer = setTimeout(function () {
		if (!alive(my, token)) return;
		g.barAt = (new Date()).getTime();
		runBar(my, token);
	}, READY_DELAY);
	g.nickPending.forEach(function (id) {
		var p = playerOf(my, id);

		if (p && p.robot) setTimeout(function () {
			var name = botName(my);

			if (alive(my, token) && name) my.turnRobot(p, name);
		}, 800 + Math.random() * 1200);
	});
	// 이름이 다 정해진 뒤에 지목할 수 있으므로 자기소개가 있으면 끝날 때(nickReveal) 봇을 움직임
	if (!g.nickPending.length) botAct(my, playerOf(my, starter), token, READY_DELAY);
};
// 마디 경계 시각은 절대값으로 더해 가므로 오차가 쌓이지 않음
function runBar(my, token) {
	var g = my.game;
	var data, beat, grace;

	if (!alive(my, token)) return;
	if (g.phase === 'pre') {
		data = g.bars.shift();
		if (!g.bars.length) g.phase = 'D';
		if (data.bar === 'self') {
			beat = 60000 / g.bpm;
			g.qTimer = setTimeout(nickReveal, beat * 3 + Math.min(LAG_GRACE, beat), my, token, data.id); // ④
		}
	} else if (g.phase === 'D') {
		if (g.selfPick) return fail(my, g.selfPick.id, g.selfPick.reason);
		if (g.next) { // 두부: n모가 공개된 다음 마디부터 차례 표시와 입력
			g.active = g.next;
			g.next = null;
			g.turn = indexOfId(my, g.active);
			my.byMaster('imgTurn', { target: g.active }, true);
			botAct(my, playerOf(my, g.active), token, g.revealAt - (new Date()).getTime()); // 봇은 공개 때부터 생각
		}
		g.bpm = g.startBpm + BPM_STEP * g.turns; // 빨라지는 건 지목 마디부터
		beat = 60000 / g.bpm;
		grace = Math.min(LAG_GRACE, beat); // 아주 빠르면 한 박까지만
		if (!g.numOk) g.numTimer = setTimeout(function () {
			if (alive(my, token) && !g.numOk) fail(my, g.active, 'num');
		}, grace);
		// 두부: 차례 표시는 이 마디에 공개될 지목을 낸 사람 (시작하는 사람이 준비 마디에 미리 냈을 수 있음)
		data = { bar: 'D', id: g.tofu && g.pick ? g.pick.from : g.active, beats: g.beats };
		g.qTimer = setTimeout(reveal, beat * (g.beats - 2) + grace, my, token); // 끝에서 두 번째 박
		if (!g.tofu) g.phase = 'E';
	} else {
		data = { bar: 'E', id: g.active, n: g.num, beats: g.beats };
		g.phase = 'D';
	}
	data.bpm = g.bpm;
	if (!g.nickPending.length) data.names = g.names; // 자기소개가 끝난 뒤 사용자명 자리를 한꺼번에 바꿈 (관전자도)
	my.byMaster('turnStart', data, true);
	g.barAt += 60000 / g.bpm * (data.beats || 4);
	g.turnTimer = setTimeout(runBar, Math.max(0, g.barAt - (new Date()).getTime()), my, token);
}
// 자기소개 ④: 입력해 둔 이름을 공개, 없으면 실패
function nickReveal(my, token, id) {
	var g = my.game;
	var name = g.nickDraft[id];

	if (!alive(my, token)) return;
	g.nickPending = g.nickPending.filter(function (v) { return v !== id; });
	if (indexOfId(my, id) < 0) return;
	if (!name) return fail(my, id, 'nick');
	delete g.nickDraft[id];
	g.names[id] = name;
	my.byMaster('imgNick', { id: id, name: name }, true);
	if (!g.nickPending.length) botAct(my, playerOf(my, g.active), token, 0);
}
function reveal(my, token) {
	var g = my.game;
	var from = g.active;
	var pick, p, q, score, others;

	if (!alive(my, token)) return;
	pick = g.pick;
	if (!pick) return fail(my, from, 'pick');
	if (g.tofu) {
		from = pick.from;
		g.pick = null;
		if (pick.id === from) {
			g.selfPick = { id: from, reason: pick.n === (g.tofuMax + 1) / 2 ? 'tofu' + pick.n : 'self' }; // 가운데(3모·4모)를 직접 부른 경우만 전용 메시지 tofu3·tofu4 (2명일 때 1모·5모 등은 기존 self)
			my.byMaster('imgPick', { id: from, target: from, n: pick.n, score: 0 }, true);
			return;
		}
	} else if (indexOfId(my, pick.id) < 0) {
		// 지목된 사람이 그 사이 나갔으면 대신 고름
		others = g.seq.map(idOf).filter(function (id) { return id !== from; });
		if (!others.length) return;
		pick.id = others[Math.floor(Math.random() * others.length)];
	}
	p = playerOf(my, from);
	score = pickScore(g.bpm);
	if (p && p.game) {
		p.game.score += score;
		my.markActed(p, score);
	}
	g.turns++;
	if (p) my.logChainWord(g.tofu ? "두부 " + pick.n + "모" : g.names[pick.id] + " " + pick.n, p);
	my.byMaster('imgPick', {
		id: from,
		target: pick.id,
		n: pick.n,
		score: score,
		totalScore: (p && p.game) ? p.game.score : undefined
	}, true);
	if (g.tofu) { // 두부: 지목받은 사람은 다음 마디부터 (runBar)
		g.next = pick.id;
		g.revealAt = (new Date()).getTime();
		return;
	}
	g.active = pick.id;
	g.turn = indexOfId(my, pick.id);
	g.numOk = false;
	g.num = pick.n;
	g.pick = null;
	q = playerOf(my, pick.id);
	botAct(my, q, token, 0);
}
function fail(my, id, reason) {
	var g = my.game;
	var t = playerOf(my, id);
	var score = 0;
	var i;

	clearTimeout(g.turnTimer);
	clearTimeout(g.qTimer);
	clearTimeout(g.numTimer);
	clearTimeout(g.robotTimer);
	g.late = true;
	g.pick = null;
	if (t && t.game) {
		score = Const.getPenalty(g.chain, t.game.score);
		t.game.score += score;
	}
	i = indexOfId(my, id);
	if (i >= 0) g.turn = i; // 다음 라운드는 실패한 사람부터
	my.byMaster('imgFail', {
		target: id,
		reason: reason,
		score: score,
		totalScore: (t && t.game) ? t.game.score : undefined
	}, true);
	if (t) {
		my.logChainEvent(t, 'timeout');
		if (t.robot && t.adjustAnger) t.adjustAnger(1);
	}
	g._rrt = setTimeout(my.roundReady, FAIL_DELAY);
}
exports.turnStart = function () { };
// 방이 부름: 차례 주인이 나감
exports.turnEnd = function () {
	var my = this;

	if (!my.game || my.game.late || !my.game.active) return;
	fail(my, my.game.active, 'leave');
};
exports.submit = function (client, text) {
	var my = this;
	var g = my.game;
	var m, id, score;

	if (g && !g.late && g.nickPending && g.nickPending.indexOf(client.id) >= 0) return nickSubmit(my, client, String(text).trim());
	if (!g || g.late || !g.active || client.id !== g.active) return client.chat(text);
	text = String(text).trim();
	if (g.tofu) {
		if (!/^[1-9]$/.test(text) || Number(text) > g.tofuMax) return reject(my, client, g.tofuMax === 7 ? 'tofu7' : 'tofu', text);
		// 입력에 성공하면 내 차례는 끝 (고쳐 쓰기 없음). 자기를 부르면 공개 다음 마디에 실패
		g.pick = { from: client.id, id: tofuTarget(my, client.id, Number(text)), n: Number(text) };
		g.active = null;
		my.byMaster('imgTurn', { target: null }, true);
		return;
	}
	if (!g.numOk && /^[1-9]$/.test(text) && Number(text) <= g.beats) {
		if (Number(text) !== g.num) return reject(my, client, 'num', text);
		g.numOk = true;
		score = numScore(g.bpm);
		client.game.score += score;
		my.markActed(client, score);
		my.byMaster('imgOk', { id: client.id, score: score, totalScore: client.game.score }, true);
		botAct(my, client, g.imgToken, 0);
		return;
	}
	if (!(m = PICK_RE.exec(text)) || Number(m[2]) > g.beats) return reject(my, client, 'form', text);
	id = idByName(my, m[1]);
	if (!id) return reject(my, client, 'name', text);
	if (id === client.id) return reject(my, client, 'self', text);
	g.pick = { id: id, n: Number(m[2]) }; // 공개 전까지는 다시 내서 바꿀 수 있음
};
// 자기소개 이름: 한글 두 글자, 닉네임 금지어·다른 사람 이름은 안 됨. 공개(④) 전까지는 다시 내서 바꿀 수 있다
function nickSubmit(my, client, text) {
	var code = null;

	if (!/^[가-힣]{2}$/.test(text)) code = 'nick';
	else if (ProfanityFilter.isNicknameForbidden(text)) code = 'nickBad';
	else if (nameTaken(my, text, client.id)) code = 'nickTaken';
	if (code) return client.send('imgError', { code: code, value: text });
	my.game.nickDraft[client.id] = text;
}
// 원찬스: 숫자·이름을 틀리면 바로 실패, 형식 실수는 봐줌
function reject(my, client, code, text) {
	if (my.opts.one && (code === 'num' || code === 'name' || code === 'self')) return fail(my, client.id, 'one');
	client.send('imgError', { code: code, value: text });
}
// 봇은 숫자를 먼저 내고 지목한다
function botAct(my, bot, token, extra) {
	var g = my.game;
	var lv, delay;

	if (!bot || !bot.robot || g.active !== bot.id) return;
	lv = Math.max(0, Math.min(5, bot.level || 0));
	delay = (g.numOk && !g.tofu ? BOT_PICK_DELAY : BOT_NUM_DELAY)[lv] * (0.75 + Math.random() * 0.5) + (extra > 0 ? extra : 0); // 두부는 숫자 하나
	clearTimeout(g.robotTimer);
	g.robotTimer = setTimeout(function () {
		var n, others, target;

		if (!alive(my, token) || g.active !== bot.id) return;
		if (g.tofu) {
			// 틀릴 때는 자기 번호(가운데)
			others = [];
			for (n = 1; n <= g.tofuMax; n++) if (tofuTarget(my, bot.id, n) !== bot.id) others.push(n);
			n = (Math.random() < BOT_WRONG[lv] || !others.length) ? (g.tofuMax + 1) / 2 : others[Math.floor(Math.random() * others.length)];
			my.turnRobot(bot, String(n));
		} else if (!g.numOk) {
			n = g.num;
			if (Math.random() < BOT_WRONG[lv]) {
				// 틀렸다가 잠시 뒤 고쳐 냄
				my.turnRobot(bot, String(n % g.beats + 1));
				if (alive(my, token) && !g.numOk) {
					g.robotTimer = setTimeout(function () {
						if (alive(my, token) && g.active === bot.id && !g.numOk) my.turnRobot(bot, String(g.num));
					}, 300 + Math.random() * 300);
				}
				return;
			}
			my.turnRobot(bot, String(n));
		} else if (!g.pick) {
			others = g.seq.map(idOf).filter(function (id) { return id !== bot.id; });
			if (!others.length) return;
			target = others[Math.floor(Math.random() * others.length)];
			my.turnRobot(bot, g.names[target] + " " + (1 + Math.floor(Math.random() * g.beats)));
		}
	}, delay);
}
