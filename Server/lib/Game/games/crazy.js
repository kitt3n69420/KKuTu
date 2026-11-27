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

// 크레이지 믹스 (XCT·XCM·XCB): 라운드마다 다른 모드를 한다 (CRAZY_MIX_PLAN.md).
// 게임 진행은 room.js의 crazy* 함수가 맡는다. 게임 중에는 방의 mode/rule/opts가 그 라운드 모드 값으로 바뀌어 있어서
// 이 규칙의 게임 함수(getTitle 등)는 불리지 않는다. 여기에는 따로 시험할 수 있는 뽑기·계산 함수만 둔다.
// rand를 넘기면 Math.random 대신 쓴다 (시험용).

var Const = require('../../const');

exports.init = function () {};

function shuffle(arr, rand) {
	var r = arr.slice();
	var i, j, t;

	rand = rand || Math.random;
	for (i = r.length - 1; i > 0; i--) {
		j = Math.floor(rand() * (i + 1));
		t = r[i]; r[i] = r[j]; r[j] = t;
	}
	return r;
}

// 묶음(classic/mini/board)의 라운드 후보. time = 방 제한시간(초)
exports.candidates = function (group, koreanOnly, hasBots, time) {
	return (Const.CRAZY.POOL[group] || []).filter(function (key) {
		var rule = Const.RULE[key];

		if (!rule) return false;
		if (koreanOnly && (rule.lang === 'en' || rule.lang === 'ja')) return false;
		if (hasBots && !rule.ai) return false;
		// 단어 모으기: 일반 방처럼 5초·10초에서는 하지 않는다 (master.js·slave.js가 30초 미만을 거절하는 것과 같음)
		if (rule.rule === 'Wordgather' && time < 30) return false;
		return true;
	});
};

// 안내판에 붙이는 게임 종류: 'survival' 서바이벌 게임 / 'coop' 협동 게임 / null
exports.kind = function (key) {
	var rule = Const.RULE[key];

	if (!rule) return null;
	if (rule.survival) return 'survival';
	if (rule.coop || rule.rule === 'Wordgather') return 'coop';
	return null;
};

// 협동 릴레이(K4R·CRL)의 목표 문제 수: 2~8명은 COOP_TARGET 표, 9명부터는 인원 수
exports.coopTarget = function (people) {
	return Const.CRAZY.COOP_TARGET[people] || people;
};

// 가방에 남은 모드로 need 라운드를 같은 규칙이 연달아 나오지 않게 채울 수 있는지 (첫 라운드는 lastRule이 아니어야 함)
// need개를 골라 늘어놓을 수 있으려면 규칙마다 ceil(need/2)개(lastRule은 floor(need/2)개)까지만 쓸 수 있다
function canArrange(bag, lastRule, need) {
	var count = {}, sum = 0, i, r;

	for (i = 0; i < bag.length; i++) {
		r = Const.RULE[bag[i]].rule;
		count[r] = (count[r] || 0) + 1;
	}
	for (r in count) sum += Math.min(count[r], r === lastRule ? Math.floor(need / 2) : Math.ceil(need / 2));
	return sum >= need;
}
// 셔플 가방: 후보를 섞어 차례로 꺼내고, 다 꺼냈으면 다시 섞는다. state = { bag: [], last: null }
// 바로 앞 모드와 같은 게임(같은 규칙: 타자 대결 한·영·일·주제, 끝말잇기 한·영·일 등)은 연달아 나오지 않게:
// 가방 순서대로 앞 모드와 규칙이 다르고, 꺼낸 뒤에도 남은 라운드(left)를 그렇게 채울 수 있는 첫 모드를 꺼낸다.
// 그런 모드가 없으면 규칙만 다른 것 → 모드만 다른 것 → 맨 앞
exports.drawMode = function (state, candidates, rand, left) {
	var lastRule = state.last && Const.RULE[state.last] ? Const.RULE[state.last].rule : null;
	var bag, i, rule, pick = -1, soft = -1;

	if (!state.bag || !state.bag.length) state.bag = shuffle(candidates, rand);
	bag = state.bag;
	for (i = 0; i < bag.length && pick === -1; i++) {
		rule = Const.RULE[bag[i]].rule;
		if (rule === lastRule) continue;
		if (soft === -1) soft = i;
		if (canArrange(bag.slice(0, i).concat(bag.slice(i + 1)), rule, Math.min(left || 0, bag.length - 1))) pick = i;
	}
	if (pick === -1) pick = soft;
	if (pick === -1) pick = bag.indexOf(bag.filter(function (k) { return k !== state.last; })[0]);
	if (pick === -1) pick = 0;
	state.last = bag.splice(pick, 1)[0];
	return state.last;
};

// 푸아송 분포에서 개수 하나 뽑기 (Knuth)
function poisson(lambda, rand) {
	var limit = Math.exp(-lambda), k = 0, p = rand();

	while (p > limit) {
		k++;
		p *= rand();
	}
	return k;
}

// 이 모드의 라운드 특수 규칙 (OPTIONS 코드 배열, rule.opts 순서)
exports.pickRules = function (key, rand) {
	var C = Const.CRAZY;
	var rule = Const.RULE[key];
	var modeBan, all, pool, lambda, cap, count, on, skip, avail, total, r, i, n;

	rand = rand || Math.random;
	if (!rule) return [];
	modeBan = C.MODE_RULE_BAN[key] || [];
	function weight(c) {
		if (C.RULE_PREFER.indexOf(c) !== -1) return C.RULE_WEIGHT.prefer;
		if (C.RULE_DISLIKE.indexOf(c) !== -1) return C.RULE_WEIGHT.dislike;
		return C.RULE_WEIGHT.other;
	}
	// 이미 고른 규칙과 배타 묶음이 겹치지 않고, 의존 조건(REQUIRE)이 채워진 규칙만 더 고를 수 있다 (이번 라운드에서 뺀 규칙도 안 됨)
	function canAdd(c) {
		var req = C.REQUIRE[c];

		if (on.indexOf(c) !== -1 || skip.indexOf(c) !== -1) return false;
		if (req && !req.some(function (q) { return on.indexOf(q) !== -1; })) return false;
		return !C.EXCLUSIVE.some(function (g) {
			return g.indexOf(c) !== -1 && on.some(function (o) { return g.indexOf(o) !== -1; });
		});
	}
	// 1. 뽑을 수 있는 규칙 (ijp·qij 같은 OPTIONS 밖의 항목, 넣을 수 없는 규칙, 이 모드에서 효과 없는 규칙은 빼고)
	all = rule.opts.filter(function (c) {
		return Const.OPTIONS[c] && C.RULE_BAN.indexOf(c) === -1 && modeBan.indexOf(c) === -1;
	});
	// 1-1. 따로 정한 확률로 켜는 규칙(RULE_CHANCE: 어인정 70%)은 다른 규칙과 상관없이 여기서 정하고, 아래 개수·무게 뽑기에서는 뺀다
	on = all.filter(function (c) { return C.RULE_CHANCE[c] !== undefined && rand() < C.RULE_CHANCE[c]; });
	pool = all.filter(function (c) { return C.RULE_CHANCE[c] === undefined; });
	// 2. 개수: 푸아송(λ = min(뽑을 수 있는 규칙 수 / 2, RULE_LAMBDA_MAX)). 1-1의 규칙은 세지 않지만, 합쳐서 RULE_MAX개까지만
	lambda = Math.min(pool.length / 2, C.RULE_LAMBDA_MAX);
	count = Math.min(poisson(lambda, rand), C.RULE_MAX - on.length);
	// 3. 무게대로 한 자리씩 고른다. 더 고를 수 있는 규칙이 없으면 거기서 멈춘다.
	// 비선호 규칙 상한: 한 자리에서 비선호 규칙이 들어갈 확률을 cap = DISLIKE_MAX / λ 이하로 막는다. 자리 수의 평균은 λ 이하라서
	// 라운드 전체로 비선호 규칙마다 DISLIKE_MAX를 넘지 않는다. 무게로 뽑힐 확률(share)이 cap보다 크면 cap/share 확률로만 넣고,
	// 못 넣으면 그 자리는 비우고 그 규칙은 이번 라운드에서 뺀다. 규칙이 많은 모드는 share가 작아서 영향이 없다
	cap = C.DISLIKE_MAX / lambda;
	skip = [];
	for (n = 0; n < count; n++) {
		avail = pool.filter(canAdd);
		if (!avail.length) break;
		total = 0;
		for (i = 0; i < avail.length; i++) total += weight(avail[i]);
		r = rand() * total;
		for (i = 0; i < avail.length - 1; i++) {
			r -= weight(avail[i]);
			if (r < 0) break;
		}
		if (C.RULE_DISLIKE.indexOf(avail[i]) !== -1 && weight(avail[i]) / total > cap && rand() * weight(avail[i]) / total >= cap) skip.push(avail[i]);
		else on.push(avail[i]);
	}
	return all.filter(function (c) { return on.indexOf(c) !== -1; });
};

// 이 모드의 주제: 라운드마다 TOPIC_COUNT개(없으면 1개), 서로 다르게
exports.pickTopic = function (key, rand) {
	var rule = Const.RULE[key];
	var topic = { injpick: [], quizpick: [] };
	var n = Const.CRAZY.TOPIC_COUNT[key] || 1;

	if (!rule) return topic;
	if (rule.opts.indexOf('ijp') !== -1) {
		if (rule.lang === 'en') topic.injpick = shuffle(Const.CRAZY.TOPIC_EN, rand).slice(0, n);
		else if (rule.lang === 'ja') topic.injpick = shuffle(Const.JA_IJP, rand).slice(0, n);
		else topic.injpick = shuffle(Const.CRAZY.TOPIC_KO, rand).slice(0, n);
	}
	if (rule.opts.indexOf('qij') !== -1) {
		topic.quizpick = shuffle(rule.lang === 'en' ? Const.QUIZ_TOPIC_EN : Const.QUIZ_TOPIC, rand).slice(0, n);
	}
	return topic;
};

// 모드 안 라운드 수
exports.innerRound = function (key) {
	return Const.CRAZY.INNER_ROUND[key] || 1;
};

// 방 opts 객체: set()이 만드는 모양과 같게 (모든 규칙 이름 → 켜짐 여부, 주제 등)
exports.buildOpts = function (codes, topic) {
	var opts = {};
	var i;

	for (i in Const.OPTIONS) opts[Const.OPTIONS[i].name.toLowerCase()] = codes.indexOf(i) !== -1;
	opts.injpick = topic.injpick || [];
	opts.quizpick = topic.quizpick || [];
	opts.songpick = "";
	opts.surHP = 500;
	return opts;
};

// PP: 이번 라운드 기준값이 가장 큰 사람 = 1000, 나머지는 비례. 모두 0 이하면 아무도 받지 않는다. bases = { id: 기준값 }
exports.calcPP = function (bases) {
	var max = 0;
	var out = {};
	var id;

	for (id in bases) if (bases[id] > max) max = bases[id];
	if (!(max > 0)) return out;
	for (id in bases) out[id] = Math.round(1000 * Math.max(0, bases[id] || 0) / max);
	return out;
};
