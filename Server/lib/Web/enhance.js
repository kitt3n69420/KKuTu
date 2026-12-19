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
 * 아이템 강화 (사용자 사양 2026-12-18, 표는 Const.ENHANCE) — 아이템 연구소의 강화 탭.
 * - 대상: 영구(term 0) 착용 아이템 중 상점에서 파는 것(값 > 0)과 조합 결과물(crafting 표의 result, 2026-12-18 추가).
 *   휘장(BDG*)·이벤트 동안만 파는 아이템(Const.SHOP_SALES)은 뺀다. 이벤트 보상·글자 조각·소모품은 값이 -1이고 조합 결과도 아니거나 착용 칸이 아니라서 저절로 빠진다.
 * - 값(비용의 바탕): 상점 값. 값이 없는 조합 결과물은 효과로 매긴 값(Const.ENHANCE.PRICE, price).
 * - 실패하면 강 수 그대로, 파괴되면 그 아이템 1개가 사라진다.
 * - 파괴 방지 b%: 파괴가 나오면 b% 확률로 실패(saved)로 돌린다. 비용 배수 1/(A-b) + 1/A, A = (3+√5)/4 (50% = 2배, 100% = 4배).
 *   파괴가 없는 단계(1~5강)와 끔은 배수 1 (공식에 0을 넣으면 1.53배라서 따로 정함).
 * - 강화한 아이템으로 조합하면 결과 강 수 = 두 재료 강 수의 기하평균을 반올림 (craftLevel, 0강이 섞이면 0강).
 * 이 파일은 DB를 모른다. 강화 길(routes/major.js /enhance)이 읽고 저장하고, 조합 결과 목록은 main.js가 시작할 때 setCrafted로 넣는다.
 */

var Const = require("../const");

var E = Const.ENHANCE;
var A = (3 + Math.sqrt(5)) / 4;
var crafted = {}; // 조합 결과물 id (crafting 표의 result)

// 웹 서버가 시작할 때 crafting 표에서 읽어 넣음 (조합식을 SQL로 더하면 웹 서버를 다시 켜야 반영)
function setCrafted(ids) {
	crafted = {};
	ids.forEach(function (id) { crafted[id] = true; });
}
// 강화 비용의 바탕 값: 상점 값, 값이 없으면(조합 결과물) 효과로 매긴 값
function price(item) {
	var o = item.options || {};

	if (Number(item.cost) > 0) return Number(item.cost);
	return Math.round(Object.keys(E.PRICE).reduce(function (s, k) { return s + (Number(o[k]) || 0) * E.PRICE[k]; }, 0));
}
// 상점 표 한 줄(_id, cost, term, group, options, updatedAt)이 강화 대상인지
function canEnhance(item, now) {
	if (!item || typeof item.group !== "string") return false;
	if (Const.AVAIL_EQUIP.indexOf(item.group) === -1) return false;
	if (item.group.slice(0, 3) === "BDG") return false;
	if (!(Number(item.cost) > 0) && !crafted[item._id]) return false;
	if (!(price(item) > 0)) return false;
	if (Number(item.term)) return false;
	if (Number(item.updatedAt) > now) return false;
	if (Const.SHOP_SALES.some(function (s) { return s.ID === item._id; })) return false;
	return true;
}
// 받을 수 있는 방지 값인지 (0 = 끔)
function validProtect(protect) {
	return protect === 0 || E.PROTECT.indexOf(protect) !== -1;
}
// target강으로 올릴 때 방지 값에 따른 비용 배수
function protectMul(target, protect) {
	if (!protect || !E.RATE[target - 1][1]) return 1;
	return 1 / (A - protect / 100) + 1 / A;
}
// target강으로 올리는 비용 (반올림, 최소 1핑)
function cost(price, target, protect) {
	return Math.max(1, Math.round(Number(price) * target / 10 * protectMul(target, protect)));
}
// target강으로 올릴 때 결과별 확률 (방지 적용 뒤). saved = 파괴가 나왔지만 방지로 실패가 된 몫
function rates(target, protect) {
	var r = E.RATE[target - 1];
	var b = protectMul(target, protect) === 1 ? 0 : protect / 100;

	return { success: r[0], fail: 1 - r[0] - r[1], saved: r[1] * b, broken: r[1] * (1 - b) };
}
// 한 번 굴림: "success" | "fail" | "saved" | "broken". rnd는 시험용 (기본 Math.random)
function roll(target, protect, rnd) {
	var r = E.RATE[target - 1];
	var x;

	rnd = rnd || Math.random;
	x = rnd();
	if (x < r[0]) return "success";
	if (x < r[0] + r[1]) return protectMul(target, protect) !== 1 && rnd() < protect / 100 ? "saved" : "broken";
	return "fail";
}
// 가방 칸에서 지금 쓸 수 있는 개수 (숫자 또는 {value, expire}. 기간이 지났으면 0)
function usable(box, key, now) {
	var bd = box[key];

	if (!bd) return 0;
	if (typeof bd === "number") return bd;
	if (bd.expire && bd.expire < now) return 0;
	return Number(bd.value) || 0;
}
// 가방 칸에서 1개 뺌. 0이 되면 칸을 지움 (강화 대상은 영구 아이템이라 기간 칸을 남길 일이 없음)
function takeOne(box, key) {
	var bd = box[key];

	if (bd && typeof bd === "object") {
		if ((bd.value = (Number(bd.value) || 0) - 1) <= 0) delete box[key];
	} else if ((box[key] = (Number(bd) || 0) - 1) <= 0) delete box[key];
}
// 가방 칸에 1개 더함. {value, expire} 모양이면 value에 (숫자 칸에 obtain(term 0)처럼 더하면 문자열이 되므로 따로 처리)
function addOne(box, key) {
	var bd = box[key];

	if (bd && typeof bd === "object") bd.value = (Number(bd.value) || 0) + 1;
	else box[key] = (Number(bd) || 0) + 1;
}
// 두 재료 키로 조합했을 때 결과 강 수: 두 강 수의 기하평균을 반올림 (한쪽이 0강이면 0강, 두 재료 중 높은 쪽을 넘지 않음)
function craftLevel(keyA, keyB) {
	return Math.round(Math.sqrt(Const.itemLevel(keyA) * Const.itemLevel(keyB)));
}
// 페이지에 넘길 규칙 (main.js → #ENHANCE_RULE). MUL = 방지 값별 비용 배수 (클라이언트가 같은 값으로 비용을 계산), EXCLUDE = 이벤트 동안만 파는 아이템,
// PRICE·CRAFTED = 조합 결과물의 대상 판정과 효과로 매긴 값 (클라이언트 enhPrice)
function rule() {
	var mul = {};

	E.PROTECT.forEach(function (p) { mul[p] = 1 / (A - p / 100) + 1 / A; });
	return { MAX: E.MAX, SEP: E.SEP, RATE: E.RATE, PROTECT: E.PROTECT, MUL: mul, EFFECT: E.EFFECT, EXCLUDE: Const.SHOP_SALES.map(function (s) { return s.ID; }), PRICE: E.PRICE, CRAFTED: Object.keys(crafted) };
}

exports.setCrafted = setCrafted;
exports.price = price;
exports.craftLevel = craftLevel;
exports.canEnhance = canEnhance;
exports.validProtect = validProtect;
exports.protectMul = protectMul;
exports.cost = cost;
exports.rates = rates;
exports.roll = roll;
exports.usable = usable;
exports.takeOne = takeOne;
exports.addOne = addOne;
exports.rule = rule;
