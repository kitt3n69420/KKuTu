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
 * 퀴즈류(초성퀴즈·스피드퀴즈·그림퀴즈) 채팅의 정답 가리기. 가린 글자는 ○로 바꾸고 띄어쓰기는 그대로 둔다.
 * 띄어쓰기·대소문자는 무시하고 비교한다 ("사 과", "APPLE"도 가림).
 * - 정답을 아는 사람(맞힌 사람·그리는 사람): 정답(별칭 포함) 안에 있는 2글자 이상 조각을 가린다
 * - 그 밖의 사람(관전자·포기한 사람 등): 정답 전체가 나온 곳만 가린다 (조각까지 가리면 ○ 자리로 정답이 드러남)
 * - 1글자 정답·별칭은 따로 떨어진 낱말일 때만 가린다 ("이게"의 "게"까지 가리면 ○ 자리로 정답이 드러남)
 * 한 글자씩 나눠 치는 경우를 막으려고 같은 사람이 이번 라운드에 앞서 보낸 채팅을 앞에 붙여 검사하고, 지금 채팅 부분만 가린다.
 */

var HISTORY_MAX = 100; // 앞에 붙여 검사할 이전 채팅 길이 (가장 긴 정답보다 길면 됨)
var WORD_CHAR = /[\p{L}\p{N}]/u;

function lower(ch) {
	var l = ch.toLowerCase();
	return l.length === 1 ? l : ch;
}

// 띄어쓰기를 빼고 소문자로 바꾼 글(norm)과, 그 글자마다 원래 글에서의 위치(pos)
function fold(text) {
	var norm = "", pos = [];
	for (var i = 0; i < text.length; i++) {
		if (/\s/.test(text[i])) continue;
		norm += lower(text[i]);
		pos.push(i);
	}
	return { norm: norm, pos: pos };
}

function isAlone(text, i) {
	return !(i > 0 && WORD_CHAR.test(text[i - 1])) && !(i + 1 < text.length && WORD_CHAR.test(text[i + 1]));
}

// text: 지금 채팅, answers: 정답과 별칭, knows: 정답을 아는 사람인지, history: 앞서 보낸 채팅
function mask(text, answers, knows, history) {
	var joined = history + text;
	var start = history.length;
	var f = fold(joined);
	var marks = [];
	var a, ans, i, k, len, R = "";

	for (a = 0; a < answers.length; a++) {
		ans = fold(String(answers[a] || "")).norm;
		if (!ans) continue;
		if (ans.length === 1) {
			for (i = 0; i < text.length; i++) if (lower(text[i]) === ans && isAlone(text, i)) marks[start + i] = true;
		} else if (knows) {
			// i에서 시작하는 조각이 정답에 없으면 더 긴 조각도 없으므로 거기서 멈춘다
			for (i = 0; i < f.norm.length; i++) {
				for (len = 2; i + len <= f.norm.length && ans.indexOf(f.norm.substr(i, len)) !== -1; len++) {
					for (k = 0; k < len; k++) marks[f.pos[i + k]] = true;
				}
			}
		} else {
			for (i = f.norm.indexOf(ans); i !== -1; i = f.norm.indexOf(ans, i + 1)) {
				for (k = 0; k < ans.length; k++) marks[f.pos[i + k]] = true;
			}
		}
	}
	for (i = 0; i < text.length; i++) R += marks[start + i] ? "○" : text[i];
	return R;
}

// game: room.game, id: 보낸 사람. 보낸 채팅은 이번 라운드 기록(game.chatHistory)에 이어 붙여 둔다
exports.chat = function (game, id, text, answers, knows) {
	if (!game.chatHistory || game.chatHistory.round !== game.round) game.chatHistory = { round: game.round, by: {} };
	var history = game.chatHistory.by[id] || "";

	game.chatHistory.by[id] = (history + text).slice(-HISTORY_MAX);
	return mask(text, answers, knows, history);
};
