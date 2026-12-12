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

$lib.Quiz = {};

// 문제 표시 영역 폭에 딱 맞는 가장 큰 글자 크기를 찾음 (classic/free와 같은 20px가 최대, 넘칠 때만 줄어듦)
function fitQuizDisplay() {
	var $el = $stage.game.display;
	var el = $el[0];
	if (!el) return;
	var lo = 10;
	var hi = 20;
	$el.css('white-space', 'nowrap');
	while (lo < hi) {
		var mid = Math.ceil((lo + hi) / 2);
		$el.css('font-size', mid + 'px');
		// 넘치지 않으면 scrollWidth == clientWidth이므로 여유값을 빼면 항상 넘치는 것으로 판정됨
		if (el.scrollWidth > el.clientWidth) hi = mid - 1;
		else lo = mid;
	}
	$el.css('font-size', lo + 'px');
}

// 복사 방지 (사용자 요청, 2026-12-12): 문제를 긁어 검색하지 못하게
// ① 문제 글자는 DOM 글자가 아니라 CSS 생성 글자(.quiz-q::before, data-q 속성)로만 그림 → 어느 브라우저에서도,
//    확장 프로그램이 선택 막기를 풀어도 선택·복사 자체가 안 됨 (user-select: none은 Safari 등에서 둘러싼 선택에 섞여 복사될 수 있음)
// ② data-q에는 글자 순서를 뒤집고 RLO(오른쪽→왼쪽 강제)로 감싼 글을 넣어 화면에는 바르게 보임 → 개발자 도구로 속성을 봐도 거꾸로 된 글
// ③ 그 위에 투명한 대체 문구(.quiz-decoy)를 덮어, 긁으면 그 문구가 대신 복사됨
// (글자 사이에 안 보이는 가짜 글자를 끼우던 방식은 뺌: 문제 글자가 복사되지 않으니 가짜 글자만 복사되어 오히려 문제의 글자 구성이 새어 나감)
// 국기처럼 여러 글자가 한 모양인 것은 묶음째로 뒤집음 (🇸🇪가 🇪🇸로 바뀌지 않게).
// 괄호·부등호처럼 RTL에서 거울로 그려지는 글자는 LRO로 따로 감싸 원래 모양 그대로 보이게 함
var QUIZ_BIDI = (function () {
	try {
		return {
			cluster: new RegExp("\\p{RI}\\p{RI}|\\P{M}[\\p{M}\\p{EMod}\\uFE0F]*(?:\\u200D\\P{M}[\\p{M}\\p{EMod}\\uFE0F]*)*|[^]", "gu"),
			mirrored: new RegExp("\\p{Bidi_M}", "u")
		};
	} catch (e) {
		// 유니코드 속성 정규식을 모르는 옛 브라우저: 뒤집지 않고 그대로 보임 (①③은 그대로 동작)
		return null;
	}
})();

function reverseQuizText(str) {
	if (!QUIZ_BIDI) return str;
	return "\u202E" + (str.match(QUIZ_BIDI.cluster) || []).reverse().map(function (c) {
		return QUIZ_BIDI.mirrored.test(c) ? "\u202D" + c + "\u202C" : c;
	}).join("") + "\u202C";
}

$lib.Quiz.roundReady = function (data) {
	var tv = L['quiz_' + data.topic] + (data.isFallback ? '(!)' : '');
	var dv = "(" + L['quiz_' + data.difficulty] + ")";

	clearBoard();
	$data._roundTime = $data.room.time * 1000;
	$data._fastTime = 10000;
	$stage.game.display.html(tv + dv);
	$stage.game.items.hide();
	$stage.game.hints.show();
	$(".jjo-turn-time .graph-bar")
		.width("100%")
		.html(tv)
		.css('text-align', "center");
	// 스피드퀴즈 서바이벌: 다른 서바이벌처럼 1라운드로만 표시 (data.round는 문제 번호 1~60)
	drawRound($data.room.opts.survival ? 1 : data.round);
	// 서바이벌 16번 문제부터 초성 힌트, 31번부터 모든 힌트가 빠지므로 그 문제 시작 전에 알림 (quiz.js processQuestion의 slice와 같은 구간)
	if ($data.room.opts.survival) {
		if (data.round === 16) notice(L['quizSurNoChosung']);
		else if (data.round === 31) notice(L['quizSurNoHint']);
	}
	playSound('round_start');
	clearInterval($data._tTime);
};

$lib.Quiz.turnStart = function (data) {
	$(".game-user-current").removeClass("game-user-current");
	$(".game-user-bomb").removeClass("game-user-bomb");
	// 서바이벌에서 탈락한 사람은 관전처럼 (입력칸 숨김)
	var me = $data.users[$data.id];
	var ko = $data.room.opts.survival && me && me.game && me.game.alive === false;
	if ($data.room.game.seq.indexOf($data.id) >= 0 && !ko) {
		$stage.game.here.css('opacity', 1).show();
	} else if (mobile) {
		$stage.game.here.css('opacity', 0.5).show();
	} else {
		$stage.game.here.hide();
	}

	// 문제 표시 (jaqwi와 다른 부분). 복사 방지 구조는 위 QUIZ_BIDI 설명 참고
	var $q = $("<label>").addClass("quiz-q").attr("data-q", reverseQuizText(data.question));
	if ($data.room.opts.drg) $q.css('color', getRandomColor());
	$stage.game.display.empty().append($("<label>").addClass("quiz-guard").append(
		$q,
		$("<label>").addClass("quiz-decoy").text(L['quizCopyDecoy'])
	));
	fitQuizDisplay();

	clearInterval($data._tTime);
	$data._tTime = addInterval(turnGoing, TICK);
	playBGM('jaqwi');
};

$lib.Quiz.turnGoing = function () {
	var $rtb = $stage.game.roundBar;
	var bRate;
	var tt;

	if (!$data.room || !$data.room.gaming) clearInterval($data._tTime);
	$data._roundTime -= TICK;

	tt = $data._spectate ? L['stat_spectate'] : (Math.round($data._roundTime / 100) / 10).toFixed(1) + L['SECOND'];
	$rtb
		.width($data._roundTime / $data.room.time * 0.1 + "%")
		.html(tt);

	if (!$rtb.hasClass("round-extreme")) if ($data._roundTime <= $data._fastTime) {
		if ($data.bgm) {
			bRate = $data.bgm.currentTime / $data.bgm.duration;
			if ($data.bgm.paused) stopBGM();
			else playBGM('jaqwiF');
			$data.bgm.currentTime = $data.bgm.duration * bRate;
		}
		$rtb.addClass("round-extreme");
	}
};

$lib.Quiz.turnHint = function (data) {
	playSound('mission');
	pushHint(data.hint);
};

$lib.Quiz.turnEnd = function (id, data) {
	// 서바이벌은 점수 칸이 체력이므로 얻은 점수 대신 실제로 오른 체력(heal)을 띄운다
	var $sc = $("<div>").addClass("deltaScore").html("+" + (typeof data.heal === 'number' ? data.heal : data.score));
	var $uc = $("#game-user-" + id);

	if (data.giveup) {
		$uc.addClass("game-user-bomb");
	} else if (data.answer) {
		mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
		var ansColor = ($data.room.opts.drg) ? getRandomColor() : "#FFFF44";
		$stage.game.display.html($("<label>").css('color', ansColor).html(data.answer));
		fitQuizDisplay();
		stopBGM();
		playSound('horr');
	} else {
		if (id == $data.id) mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
		addScore(id, data.score, data.totalScore);
		if ($data._roundTime > 10000) $data._roundTime = 10000;
		drawObtainedScore($uc, $sc);
		updateScore(id, getScore(id)).addClass("game-user-current");
		playSound('success');
	}
	// 스피드퀴즈 서바이벌: 정답 공개 때 못 맞힌 사람의 체력이 깎임 (0이면 KO). 맞힌 사람은 위에서 totalScore(= 체력)로 맞춤
	if (data.hits) data.hits.forEach(function (h) {
		handleSurvivalDamage({ survival: true, survivalDamage: { targetId: h.id, newHP: h.hp, damage: h.damage, ko: h.ko } });
	});
};
