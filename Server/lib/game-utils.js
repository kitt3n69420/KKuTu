/**
 * Rule the words! KKuTu Online
 * Copyright (C) 2017 JJoriping(op@jjo.kr)
 *
 * 게임 로직 유틸리티 함수 모음
 * const.js의 연산 함수 + kkutu.js의 순수 유틸 함수를 통합.
 * 순수 데이터(const.js)와 런타임 상태(kkutu.js)에 의존하지 않아 어디서든 require 가능.
 */

// ========== 점수 계산 ==========

exports.getPreScore = function (text, chain, tr) {
	return 2 * (Math.pow(5 + 7 * (text || "").length, 0.74) + 1.18 * (chain || []).length) * (0.5 + 0.5 * tr);
};

exports.getCalcScore = function (chainLength, op, a, b, tr) {
	var raw = 30 * (1 + chainLength);
	var base = 1000 * (1 - Math.exp(-raw / 1200));
	var digA = String(Math.abs(a || 1)).length;
	var digB = String(Math.abs(b || 1)).length;
	var opBonus = (op === 2)
		? Math.min(1.4, 1.0 + 0.1 * (digA + digB - 2))
		: Math.min(1.2, 1.0 + 0.04 * (Math.max(digA, digB) - 1));
	return base * opBonus * (0.5 + 0.5 * tr);
};

exports.getPenalty = function (chain, score) {
	return -1 * Math.round(Math.max(50, 10 + (chain || []).length * 3 + score * 0.2));
};

exports.getCalcBattleScore = function (chainLength, op, a, b) {
	var base = 20 + 10 * Math.pow(1 + chainLength, 0.6);
	var digA = String(Math.abs(a || 1)).length;
	var digB = String(Math.abs(b || 1)).length;
	var opBonus = (op === 2)
		? Math.min(1.4, 1.0 + 0.1 * (digA + digB - 2))
		: Math.min(1.2, 1.0 + 0.04 * (Math.max(digA, digB) - 1));
	return Math.round(base * opBonus);
};

exports.generateCalcProblem = function (chainLength) {
	var c = chainLength || 0;
	var m = Math.min(10000000, Math.floor(15 * Math.pow(2, c / 8)));
	var op = Math.floor(Math.random() * 3);
	var a, b, question, answer, minVal;

	if (op === 0) {
		minVal = Math.floor(m / 10);
		a = Math.max(1, Math.floor(Math.random() * (m - minVal) + minVal));
		b = Math.max(1, Math.floor(Math.random() * (m - minVal) + minVal));
		question = a + " + " + b + " = ?";
		answer = (a + b) | 0;
	} else if (op === 1) {
		minVal = Math.floor(m / 10);
		a = Math.max(1, Math.floor(Math.random() * (m - minVal) + minVal));
		b = Math.max(1, Math.floor(Math.random() * (m - minVal) + minVal));
		question = (a + b) + " - " + a + " = ?";
		answer = b | 0;
	} else {
		var sqrtM = 2 * Math.min(Math.max(5, Math.floor(Math.pow(m, 0.6))), 10000);
		minVal = Math.max(2, Math.floor(sqrtM / 10));
		a = Math.max(2, Math.floor(Math.random() * (sqrtM - minVal) + minVal));
		b = Math.max(2, Math.floor(Math.random() * (sqrtM - minVal) + minVal));
		question = a + " × " + b + " = ?";
		answer = (a * b) | 0;
	}
	return { question: question, answer: answer, op: op, a: a, b: b };
};

// ========== 방정식·부등식 퀴즈 (스피드퀴즈 MTH2, 한국어 전용) ==========
// 단계(1~5)마다 유형 하나를 골라 실시간으로 만든다. 답은 언제나 정수 하나이고, 음수 답은 3단계부터 나온다.
// 4·5단계는 퀴즈 서바이벌만 쓰는 숨긴 난이도. 조사는 숫자 받침에 따라 바뀌지 않는 "의", "일 때"만 쓴다.

function _ri(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }
function _nz(lo, hi) { var v; do { v = _ri(lo, hi); } while (v === 0); return v; }
// 첫 항: 3x, -x, x
function _lead(c, v) { return c === 1 ? v : (c === -1 ? '-' + v : c + v); }
// 다음 항: " + 3x", " - x", " - 5", 0이면 빈 글자
function _more(c, v) {
	if (c === 0) return '';
	var abs = Math.abs(c);
	return (c < 0 ? ' - ' : ' + ') + (v && abs === 1 ? '' : abs) + (v || '');
}
// ax + b
function _lin(a, b) { return _lead(a, 'x') + _more(b, ''); }
// k(x - r1)(x - r2)를 펼친 식
function _quad(k, r1, r2) { return _lead(k, 'x²') + _more(-k * (r1 + r2), 'x') + _more(k * r1 * r2, ''); }
// 정수 해 범위 p..q가 되게 경계값을 고른다 (strict면 <, 아니면 ≤)
function _lowBound(a, b, p, strict) { return a * (p - 1) + b + (strict ? _ri(0, a - 1) : _ri(1, a)); }
function _highBound(a, b, q, strict) { return a * q + b + (strict ? _ri(1, a) : _ri(0, a - 1)); }

var _EQ_LEVELS = [
	null,
	// 1단계: 한 번에 푸는 일차방정식 (답은 자연수)
	function () {
		var x = _ri(1, 20), a, q;
		switch (_ri(0, 3)) {
			case 0: a = _ri(1, 30); return ['x + ' + a + ' = ' + (x + a), x];
			case 1: x = _ri(8, 40); a = _ri(1, x - 1); return ['x - ' + a + ' = ' + (x - a), x];
			case 2: a = _ri(2, 9); x = _ri(2, 12); return [a + 'x = ' + (a * x), x];
			default: a = _ri(2, 9); q = _ri(2, 12); return ['x ÷ ' + a + ' = ' + q, a * q];
		}
	},
	// 2단계: 두 번에 푸는 일차방정식, 일차부등식의 가장 큰 자연수 해 (답은 자연수)
	function () {
		var a = _ri(2, 9), x = _ri(1, 15), b, strict;
		switch (_ri(0, 2)) {
			case 0:
				b = _nz(-20, 20);
				return [_lin(a, b) + ' = ' + (a * x + b), x];
			case 1:
				b = _nz(-9, 9);
				if (x + b === 0) b = -b;
				return [a + '(' + _lin(1, b) + ') = ' + (a * (x + b)), x];
			default:
				b = _nz(-15, 15);
				strict = Math.random() < 0.5;
				return ['부등식 ' + _lin(a, b) + (strict ? ' < ' : ' ≤ ') + _highBound(a, b, x, strict) + '의 해 중 가장 큰 자연수는?', x];
		}
	},
	// 3단계: 양변에 x가 있는 방정식, 연립방정식, 연립부등식의 정수 해 개수 (음수 답 가능)
	function () {
		var a, b, c, d, x, y, a2, b2, p, q, s1, s2;
		switch (_ri(0, 2)) {
			case 0:
				a = _ri(2, 9);
				do { c = _ri(1, 9); } while (c === a);
				x = _nz(-10, 15); b = _nz(-20, 20);
				return [_lin(a, b) + ' = ' + _lin(c, (a - c) * x + b), x];
			case 1:
				x = _nz(-9, 12); y = _nz(-9, 12);
				do { a = _ri(1, 4); b = _nz(-4, 4); a2 = _ri(1, 4); b2 = _nz(-4, 4); } while (a * b2 - a2 * b === 0);
				c = Math.random() < 0.5;
				return [_lead(a, 'x') + _more(b, 'y') + ' = ' + (a * x + b * y) + ', ' + _lead(a2, 'x') + _more(b2, 'y') + ' = ' + (a2 * x + b2 * y), c ? x : y, c ? 'x' : 'y'];
			default:
				a = _ri(1, 5); b = _nz(-9, 9); p = _ri(-8, 5); q = p + _ri(0, 9);
				s1 = Math.random() < 0.5; s2 = Math.random() < 0.5;
				return ['부등식 ' + _lowBound(a, b, p, s1) + (s1 ? ' < ' : ' ≤ ') + _lin(a, b) + (s2 ? ' < ' : ' ≤ ') + _highBound(a, b, q, s2) + '의 정수 해의 개수는?', q - p + 1];
		}
	},
	// 4단계: 이차방정식의 근, 절댓값 부등식의 정수 해 개수, 지수방정식
	function () {
		var r1, r2, k, a, b, n, strict, cnt, i, base, maxK, e, x;
		switch (_ri(0, 2)) {
			case 0:
				do { r1 = _ri(-9, 12); r2 = _ri(-9, 12); } while (r1 === r2);
				k = Math.random() < 0.7 ? 1 : _ri(2, 3);
				a = Math.random() < 0.5;
				return [_quad(k, r1, r2) + ' = 0의 두 근 중 ' + (a ? '큰' : '작은') + ' 근은?', a ? Math.max(r1, r2) : Math.min(r1, r2)];
			case 1:
				a = _ri(1, 4); b = _nz(-9, 9); n = _ri(1, 15); strict = Math.random() < 0.5; cnt = 0;
				for (i = -100; i <= 100; i++) if (strict ? Math.abs(a * i + b) < n : Math.abs(a * i + b) <= n) cnt++;
				if (cnt === 0) return _EQ_LEVELS[4]();
				return ['부등식 |' + _lin(a, b) + '|' + (strict ? ' < ' : ' ≤ ') + n + '의 정수 해의 개수는?', cnt];
			default:
				base = [2, 3, 5][_ri(0, 2)]; maxK = { 2: 10, 3: 6, 5: 4 }[base];
				do { k = _ri(2, maxK); a = _ri(1, 3); b = _nz(-5, 5); } while ((k - b) % a !== 0);
				x = (k - b) / a;
				return [base + '의 (' + _lin(a, b) + ')제곱이 ' + Math.pow(base, k), x];
		}
	},
	// 5단계: 이차부등식의 정수 해 개수, 로그, 나머지 정리, 근과 계수의 관계
	function () {
		var r1, r2, k, strict, base, maxK, b, c, d, r, sub;
		switch (_ri(0, 3)) {
			case 0:
				strict = Math.random() < 0.5;
				do { r1 = _ri(-9, 12); r2 = _ri(-9, 12); } while (r2 - r1 < (strict ? 2 : 1));
				k = Math.random() < 0.7 ? 1 : 2;
				return ['부등식 ' + _quad(k, r1, r2) + (strict ? ' < ' : ' ≤ ') + '0의 정수 해의 개수는?', r2 - r1 + (strict ? -1 : 1)];
			case 1:
				base = [2, 3, 5][_ri(0, 2)]; maxK = { 2: 9, 3: 6, 5: 4 }[base]; sub = { 2: '₂', 3: '₃', 5: '₅' }[base];
				k = _ri(2, maxK); b = _nz(-9, 9);
				if (Math.pow(base, k) - b === 0) b = -b;
				return ['log' + sub + '(' + _lin(1, b) + ') = ' + k, Math.pow(base, k) - b];
			case 2:
				b = _ri(-6, 6); c = _ri(-6, 6); d = _nz(-6, 6); r = _nz(-3, 3);
				return ['(' + _lead(1, 'x³') + _more(b, 'x²') + _more(c, 'x') + _more(d, '') + ') ÷ (' + _lin(1, -r) + ')의 나머지는?', r * r * r + b * r * r + c * r + d];
			default:
				do { b = _nz(-9, 9); c = _nz(-9, 9); } while (b * b - 4 * c <= 0);
				return [_lead(1, 'x²') + _more(b, 'x') + _more(c, '') + ' = 0의 두 근 α, β에 대해 α² + β²는?', b * b - 2 * c];
		}
	}
];

exports.generateEquationProblem = function (level) {
	var made = _EQ_LEVELS[Math.min(5, Math.max(1, level || 1))]();
	var question = made[0];
	// 물음 꼴이 따로 없으면 "…일 때 x의 값은?"을 붙인다
	if (question.slice(-1) !== '?') question += '일 때 ' + (made[2] || 'x') + '의 값은?';
	return { question: question, answer: made[1] };
};

exports.generateWrongAnswer = function (correct) {
	var digits = String(correct).split('');
	if (digits.length === 0) return "0";
	var idx = Math.floor(Math.random() * digits.length);
	var newDigit;
	do {
		newDigit = String(Math.floor(Math.random() * 10));
	} while (newDigit === digits[idx]);
	digits[idx] = newDigit;
	if (digits.length > 1 && digits[0] === '0') {
		digits[0] = String(Math.floor(Math.random() * 9) + 1);
	}
	return digits.join('');
};

exports.generateMathClue = function (answerDigits) {
	var V = parseInt(answerDigits, 10);
	var L = answerDigits.length;
	// 4자리 이상 정답은 덧셈/뺄셈만 사용 (곱셈/나눗셈은 3자리 이하에서만)
	var order = (L >= 4) ? ['+', '-'] : ['+', '-', '*', '/'];
	for (var i = order.length - 1; i > 0; i--) {
		var j = Math.floor(Math.random() * (i + 1));
		var t = order[i]; order[i] = order[j]; order[j] = t;
	}

	for (var k = 0; k < order.length; k++) {
		var res = _tryMathOp(order[k], V, L);
		if (res) return res;
	}
	return (V + 1) + "-1"; // 위 시도가 모두 실패하는 극단값(자릿수 경계)을 위한 최종 안전망
};

function _tryMathOp(op, V, L) {
	var lo = Math.pow(10, L - 1), hi = Math.pow(10, L) - 1;
	var tries = 20, A, B, f, factors, chosen, d;

	switch (op) {
		case '+':
			while (tries--) {
				A = lo + Math.floor(Math.random() * (hi - lo + 1));
				B = V - A;
				if (B > 0) return A + " + " + B + ' = ?';
			}
			return null;
		case '-':
			while (tries--) {
				A = lo + Math.floor(Math.random() * (hi - lo + 1));
				B = A - V;
				if (A > V && B > 0) return A + " - " + B + ' = ?';
			}
			return null;
		case '*':
			factors = [];
			for (f = 2; f <= 20; f++) if (V % f === 0) factors.push(f);
			if (!factors.length) return null;
			chosen = factors[Math.floor(Math.random() * factors.length)];
			return chosen + " × " + (V / chosen) + ' = ?';
		case '/':
			d = 2 + Math.floor(Math.random() * 8); // [2,9]
			return (V * d) + " ÷ " + d + ' = ?';
	}
}

// ========== 한글 자모 시스템 ==========

var _JAMO_INITIALS = ['ㄱ', 'ㄱㄱ', 'ㄴ', 'ㄷ', 'ㄷㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅂㅂ', 'ㅅ', 'ㅅㅅ', 'ㅇ', 'ㅈ', 'ㅈㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
var _JAMO_MEDIALS = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅑㅣ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅕㅣ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'];
var _JAMO_FINALS = ['', 'ㄱ', 'ㄱㄱ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅅㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
var _NUM_KO = { '0': '영', '1': '일', '2': '이', '3': '삼', '4': '사', '5': '오', '6': '육', '7': '칠', '8': '팔', '9': '구' };
// 음절 블록이 아닌, 단독으로 등장하는 겹자음/겹모음(호환 자모)을 구성 자모로 분리
var _COMPAT_JAMO_DECOMPOSE = {
	'ㄲ': 'ㄱㄱ', 'ㄳ': 'ㄱㅅ',
	'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ',
	'ㄸ': 'ㄷㄷ',
	'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ',
	'ㅃ': 'ㅂㅂ', 'ㅄ': 'ㅂㅅ',
	'ㅆ': 'ㅅㅅ',
	'ㅉ': 'ㅈㅈ',
	'ㅒ': 'ㅑㅣ', 'ㅖ': 'ㅕㅣ',
	'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ',
	'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ',
	'ㅢ': 'ㅡㅣ'
};

exports.decomposeToJamo = function (text) {
	text = text.replace(/[0-9]/g, function (d) { return _NUM_KO[d]; });
	var result = '';
	for (var i = 0; i < text.length; i++) {
		var code = text.charCodeAt(i) - 0xAC00;
		if (code < 0 || code > 11171) { result += _COMPAT_JAMO_DECOMPOSE[text[i]] || text[i]; continue; }
		result += _JAMO_INITIALS[Math.floor(code / 588)]
			+ _JAMO_MEDIALS[Math.floor((code % 588) / 28)]
			+ _JAMO_FINALS[code % 28];
	}
	return result;
};

var _JAMO_RANGES = {
	'ㄱ': '가-낗', 'ㄴ': '나-닣', 'ㄷ': '다-띻',
	'ㄹ': '라-맇', 'ㅁ': '마-밓', 'ㅂ': '바-삫',
	'ㅅ': '사-앃', 'ㅇ': '아-잏', 'ㅈ': '자-찧',
	'ㅊ': '차-칳', 'ㅋ': '카-킿', 'ㅌ': '타-팋',
	'ㅍ': '파-핗', 'ㅎ': '하-힣',
	'ㅏ': '아-앟', 'ㅐ': '애-앻',
	'ㅑ': '야-얳', 'ㅓ': '어-엏',
	'ㅔ': '에-엫', 'ㅕ': '여-옣',
	'ㅗ': '오-욓', 'ㅛ': '요-욯',
	'ㅜ': '우-윟',
	'ㅠ': '유-윻', 'ㅡ': '으-읳',
	'ㅣ': '이-잏'
};

exports.getJamoRegex = function (jamo) {
	var range = _JAMO_RANGES[jamo];
	if (!range) return /(?!)/;
	return new RegExp('^[' + range + ']');
};

exports.hasBatchim = function (ch) {
	var code = (ch || '').charCodeAt(0) - 0xAC00;
	if (code < 0 || code > 11171) return false;
	return (code % 28) !== 0;
};

exports.kjmStartsWith = function (decomposed, jamo) {
	if (!decomposed || !jamo) return false;
	var isVowel = jamo.charCodeAt(0) >= 0x314F;
	if (isVowel) {
		for (var i = 0; i < decomposed.length; i++) {
			if (decomposed.charCodeAt(i) >= 0x314F) return decomposed[i] === jamo;
		}
		return false;
	}
	return decomposed[0] === jamo;
};

exports.getKjmStartRegex = function (jamo) {
	var jamoCode = jamo.charCodeAt(0);
	var isVowel = jamoCode >= 0x314F && jamoCode <= 0x3163;
	if (!isVowel) {
		var range = _JAMO_RANGES[jamo];
		if (!range) return /(?!)/;
		return new RegExp('^[' + jamo + range + ']');
	}
	var medialIndex = _JAMO_MEDIALS.indexOf(jamo);
	if (medialIndex === -1) return /(?!)/;
	var chars = jamo;
	for (var i = 0; i < 19; i++) {
		var start = 0xAC00 + i * 588 + medialIndex * 28;
		chars += String.fromCharCode(start) + '-' + String.fromCharCode(start + 27);
	}
	return new RegExp('^[' + chars + ']');
};

function _producible(entry, poolSet) {
	for (var i = 0; i < entry.length; i++) if (!poolSet.has(entry[i])) return false;
	return true;
}
// 주어진 자모 집합(Set)만으로 조립 가능한 모든 완성형 음절 문자를 나열 (사전 존재 여부는 따지지 않음)
exports.buildSyllablesFromJamo = function (poolSet) {
	var chos = [], jungs = [], jongs = [];
	var i;

	for (i = 0; i < _JAMO_INITIALS.length; i++) if (_producible(_JAMO_INITIALS[i], poolSet)) chos.push(i);
	for (i = 0; i < _JAMO_MEDIALS.length; i++) if (_producible(_JAMO_MEDIALS[i], poolSet)) jungs.push(i);
	for (i = 0; i < _JAMO_FINALS.length; i++) if (_producible(_JAMO_FINALS[i], poolSet)) jongs.push(i);

	var result = [];
	for (var c = 0; c < chos.length; c++) {
		for (var v = 0; v < jungs.length; v++) {
			for (var f = 0; f < jongs.length; f++) {
				result.push(String.fromCharCode(0xAC00 + (chos[c] * 21 + jungs[v]) * 28 + jongs[f]));
			}
		}
	}
	return result;
};

exports.getPreScoreJamo = function (text, chain, tr) {
	var jamoLen = exports.decomposeToJamo(text || '').length;
	return 2 * (Math.pow(5 + 7 * jamoLen, 0.74) + 1.18 * (chain || []).length) * (0.5 + 0.5 * tr);
};

// ========== 아이템 시스템 ==========

exports.calcItemBonusPoints = function (missionCount, toss, straightStreak, fullhouse) {
	var points = 0;
	points += missionCount;
	if (toss) points += 1;
	if (straightStreak >= 1) points += Math.min(straightStreak, 3);
	if (fullhouse) points += 3;
	return points;
};

exports.getLinkOverrideType = function (opts) {
	if (opts.middle || opts.random) return 'end';
	return 'middle';
};

// ========== 서바이벌 모드 ==========

exports.checkSurvivalStatus = function (my, DIC) {
	var aliveCount = 0;
	var aliveTeams = new Set();
	var hasTeams = false;
	var individualCount = 0;

	for (var i in my.game.seq) {
		var p = DIC[my.game.seq[i]] || my.game.seq[i];
		if (p && p.game && p.game.alive) {
			aliveCount++;
			var team = p.robot ? p.game.team : p.team;
			if (team && team >= 1 && team <= 6) { // 6 = Const.TEAM_MAX (const 비의존 유지)
				aliveTeams.add(team);
				hasTeams = true;
			} else {
				individualCount++;
			}
		}
	}

	var totalEntities = aliveTeams.size + individualCount;
	var gameOver = totalEntities <= 1;

	return {
		aliveCount: aliveCount,
		aliveTeams: aliveTeams,
		hasTeams: hasTeams,
		gameOver: gameOver
	};
};

exports.recordSurvivalKO = function (my, player) {
	if (!my.game || !player.game) return;
	player.game.survivalKOOrder = ++(my.game.survivalKOCounter);
};

exports.applySurvivalDamage = function (my, DIC, damage, currentTurn) {
	if (damage <= 0) return null;
	if (!my.game.seq || my.game.seq.length === 0) return null;

	var nextTurn;
	var found = false;
	// 카오스: 데미지 뒤의 카오스 추첨이 반전·랜덤 턴을 걸어도 데미지 대상과 실제 다음 차례가 어긋나지 않게
	// 여기서 다음 차례를 커밋하고 turnNext가 그대로 쓴다 (이번에 새로 걸린 효과는 다음 도달 때 발동)
	var _itemActive = my.opts.item || my.opts.chaos || my.game.reversed ||
		(my.game.pendingItems && Object.keys(my.game.pendingItems).length > 0);

	if (_itemActive) {
		nextTurn = my.calculateNextTurn(false);
		var p = DIC[my.game.seq[nextTurn]] || my.game.seq[nextTurn];
		found = p && p.game && p.game.alive;
		if (found) my.game._survivalCachedTarget = nextTurn;
	} else if (my.opts.randomturn) {
		// my._nextRandomTurnSlot()이 가방 포인터 전진/재셔플까지 전담해서 커밋하므로,
		// turnNext는 그 결과(targetIndex)를 그대로 읽기만 하면 됨 (재조회로 인한 어긋남 방지).
		var _slot = my._nextRandomTurnSlot();
		if (_slot !== null && _slot !== undefined) {
			nextTurn = _slot;
			found = true;
			my.game._survivalCachedTarget = nextTurn;
		}
	} else {
		nextTurn = currentTurn;
		for (var attempts = 0; attempts < my.game.seq.length; attempts++) {
			nextTurn = (nextTurn + 1) % my.game.seq.length;
			if (nextTurn === currentTurn) continue;
			var nextPlayer = DIC[my.game.seq[nextTurn]] || my.game.seq[nextTurn];
			if (nextPlayer && nextPlayer.game && nextPlayer.game.alive) {
				found = true;
				break;
			}
		}
	}

	if (!found) return null;
	var targetPlayer = DIC[my.game.seq[nextTurn]] || my.game.seq[nextTurn];
	if (targetPlayer && targetPlayer.game && targetPlayer.game.alive) {
		var preHP = targetPlayer.game.score;
		targetPlayer.game.score -= damage;
		var newHP = targetPlayer.game.score;
		var ko = newHP <= 0;
		var actualDamage = ko ? preHP : damage;

		if (ko) {
			targetPlayer.game.alive = false;
			targetPlayer.game.score = 0;
			exports.recordSurvivalKO(my, targetPlayer);
		}

		my.game.survivalDamageTracking = true;
		var attackerEntry = my.game.seq[currentTurn];
		var attacker = (typeof attackerEntry === 'string') ? DIC[attackerEntry] : attackerEntry;
		if (attacker && attacker.game) {
			attacker.game.survivalDamageDealt = (attacker.game.survivalDamageDealt || 0) + actualDamage;
			my.markActed(attacker, actualDamage); // 공격했으니 잠수 아님
		}

		return {
			targetId: targetPlayer.id,
			targetIndex: nextTurn,
			damage: damage,
			newHP: ko ? 0 : newHP,
			ko: ko
		};
	}

	return null;
};

exports.handleSurvivalTimeout = function (my, DIC, target, extraData) {
	if (!my.opts.survival || !target || !target.game || !target.game.alive) {
		return false;
	}

	target.game.alive = false;
	target.game.score = 0;
	exports.recordSurvivalKO(my, target);

	var status = exports.checkSurvivalStatus(my, DIC);

	var turnEndData = {
		ok: false,
		target: target.id,
		score: 0,
		totalScore: 0,
		survival: true,
		ko: true,
		koReason: 'timeout'
	};

	if (extraData) {
		for (var key in extraData) {
			turnEndData[key] = extraData[key];
		}
	}

	my.byMaster('turnEnd', turnEndData, true);

	if (status.gameOver) {
		clearTimeout(my.game.robotTimer);
		clearTimeout(my.game._rrt);
		my.game._rrt = setTimeout(function () {
			my.roundEnd();
		}, 2000);
		return true;
	}

	return false;
};

// ========== 공통 유틸 (kkutu.js에서 이동) ==========

exports.shuffle = function (arr) {
	var r = arr.slice();
	for (var i = r.length - 1; i > 0; i--) {
		var j = Math.floor(Math.random() * (i + 1));
		var temp = r[i];
		r[i] = r[j];
		r[j] = temp;
	}
	return r;
};

exports.getGuestName = function (sid) {
	var i, len = sid.length, res = 0;
	for (i = 0; i < len; i++) {
		res += sid.charCodeAt(i) * (i + 1);
	}
	return "손님" + (1000 + (res % 9000));
};

exports.filterRobot = function (item) {
	if (!item) return {};
	return (item.robot && item.getData) ? item.getData() : item;
};

// ========== 1주년 이벤트 (별가루) ==========

// 판 하나에서 얻는 별가루 수. cfg = Const.ANNIV
// p.exp: 아이템 효과·혼자 감산 전 경험치(방 보정 적용 후), p.type: 모드 코드, p.unknown: 언노운 워드 방, p.solo: 사람이 1명
// 소수점은 확률적 반올림 (3.4개 → 3개, 40% 확률로 1개 더). rand는 테스트용으로 넣을 수 있다.
exports.annivStarCount = function (cfg, p, rand) {
	var exp = p.exp > 0 ? p.exp : 0; // NaN·음수 방지
	var raw = exp * (cfg.MODE_MUL[p.type] || 1) / cfg.EXP_PER_STAR / Math.log10(Math.max(10, exp));
	if (p.type === 'XBB') raw = Math.min(raw * cfg.XBB_MUL, 1);
	if (p.unknown) raw = Math.min(raw * cfg.UNKNOWN_MUL, 1);
	if (p.solo) raw *= cfg.SOLO_MUL;
	var n = Math.floor(raw);
	return n + ((rand || Math.random)() < raw - n ? 1 : 0);
};

// 교환: color 하나를 받으려면 순환 순서에서 color 양옆의 두 별가루를 하나씩 낸다. 잘못된 색이면 null
exports.annivConvertSources = function (cfg, color) {
	var i = cfg.CYCLE.indexOf(color);
	if (i === -1) return null;
	var len = cfg.CYCLE.length;
	return [cfg.CYCLE[(i + len - 1) % len], cfg.CYCLE[(i + 1) % len]];
};

// 서버 타임존과 무관한 KST 날짜 번호 (소원 하루 1번 기준)
exports.kstDayIndex = function (ts) {
	return Math.floor(((ts || Date.now()) + 9 * 3600000) / 86400000);
};

// 서버 타임존과 무관한 KST "MM-DD" (이벤트 재화 두 배 날짜, Const.EVENT_EARN DOUBLE_DAYS)
exports.kstMonthDay = function (ts) {
	var d = new Date((ts || Date.now()) + 9 * 3600000);
	return ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
};
