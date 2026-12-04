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

$lib.Numberclap = {};

// 랜덤 숫자 규칙이면 "157 게임"처럼 뽑힌 숫자로, 소수 규칙이면 "소수 게임", 아니면 기본 "369 게임" 표지를 만든다.
function numberclapTitle(digits, prime) {
	var joined = digits ? digits.join('') : '';

	if (prime) return "&lt;" + L['modeCNCPrime'] + "&gt;";
	if (joined && joined !== '369') return "&lt;" + L['modeCNCRnm'].replace('{0}', joined) + "&gt;";
	return "&lt;" + L['modeCNC'] + "&gt;";
}

// 체인 수를 알려주면 게임이 쉬워지므로 항상 "-"로 고정 표시한다.
$lib.Numberclap.roundReady = function (data) {
	clearBoard();
	$data._roundTime = $data.room.time * 1000;
	// free 모드와 동일하게, 대기 중에는 "<369 게임>" 표지를 계속 띄워둔다.
	$stage.game.display.html($data._char = numberclapTitle(data.digits, data.prime));
	$stage.game.chain.show().html('-');
	drawRound(data.round);
	playSound('round_start');
	recordEvent('roundReady', { data: data });
};

$lib.Numberclap.turnStart = function (data) {
	$data.room.game.turn = data.turn;
	if (data.seq) $data.room.game.seq = data.seq;
	if (!($data._tid = $data.room.game.seq[data.turn])) return;
	if ($data._tid.robot) $data._tid = $data._tid.id;
	data.id = $data._tid;

	// 다음 숫자를 미리 보여주면 암산 게임이 무의미해지므로, 이전 턴 결과 대신
	// "<369 게임>" 표지로 되돌린다 (free 모드가 $data._char를 복원하는 것과 동일).
	if (data.digits || data.prime) $data._char = numberclapTitle(data.digits, data.prime);
	$stage.game.display.html($data._char);

	var $u = $("#game-user-" + data.id).addClass("game-user-current");
	if (!$data._replay) {
		if (data.id == $data.id) {
			$stage.game.here.css('opacity', 1).show();
		} else if (mobile) {
			$stage.game.here.css('opacity', 0.5).show();
		} else {
			$stage.game.here.hide();
		}
		if (data.id == $data.id) {
			$data._relay = true;
			if (!$data._chaosHideTurn) mobile ? $stage.game.hereText.focus() : $stage.talk.focus(); // 카오스 플러스 차례 숨기기: 포커스로 차례를 알리지 않음
		}
	}

	ws.onmessage = _onMessage;
	clearInterval($data._tTime);
	clearTrespasses();
	$data._speed = data.speed;
	$data._tTime = addInterval(turnGoing, TICK);
	$data.turnTime = data.turnTime;
	$data._turnTime = data.turnTime;
	$data._roundTime = data.roundTime;
	$data._turnSound = playSound("T" + data.speed);
	recordEvent('turnStart', {
		data: data
	});
};

$lib.Numberclap.turnGoing = $lib.Classic.turnGoing;

// pushDisplay(body-render.js)와 같은 beat(free 모드와 동일한 글자별 박자·낙하 애니메이션·끝 바운스)를 쓰는
// numberclap 전용 표시 함수. pushDisplay는 두 가지가 안 맞는다:
//   1) 글자를 UTF-16 코드유닛 단위(text.charAt)로 쪼개 반복 표시하므로, 서로게이트
//      페어인 👏(U+1F44F) 같은 이모지가 절반씩 별개로 그려져 깨진다.
//   2) 끝에 항상 pushHistory를 호출해 히스토리에 실제 값이 남는다.
// 이 함수는 Array.from으로 유니코드 코드포인트 단위로 순회해 이모지를 한 덩어리로
// 안전하게 표시하고, 히스토리는 아예 호출하지 않는다.
// 시장에 가면(rule_market.js)도 같이 쓴다: 띄어쓰기는 반 칸(10px) 빈자리로 소리 없이 지나간다.
function pushNumberclapDisplay(text, useMissionSound) {
	var units = Array.from(text);
	var len = units.length;
	var beat = (ACTIVE_BEAT || BEAT)[len];
	var tick = $data.turnTime / 96;
	var sg = $data.turnTime / 12;
	var snd = useMissionSound ? 'mission' : ('As' + $data._speed);
	var j = '';
	var i, k = 0, w = 0, sp;
	var $l;

	$stage.game.display.empty();
	if (beat) {
		beat = beat.split("");
		for (i = 0; i < beat.length; i++) {
			if (beat[i] == "0") continue;
			sp = /\s/.test(units[k]);
			$stage.game.display.append($l = $("<div>")
				.addClass("display-text")
				.css({ 'float': "left", 'margin-top': -6, 'font-size': 36 })
				.hide()
				.html(sp ? "&nbsp;" : units[k])
			);
			k++;
			w += sp ? 10 : 20;
			if (sp) $l.css('width', 10);
			addTimeout(function ($l, sp) {
				if (!sp) playSound(snd);
				$l.show().animate({ 'margin-top': 0, 'font-size': 20 }, 100);
			}, i * tick, $l, sp);
		}
		$stage.game.display.children("div").first().css('margin-left', ($stage.game.display.width() - w) * 0.5);
	} else {
		// beat 표보다 긴 경우: pushDisplay처럼 sg 동안 고르게 표시
		for (i = 0; i < len; i++) {
			addTimeout(function (idx) {
				if (!/\s/.test(units[idx])) playSound(useMissionSound ? 'mission' : 'Al');
				j += units[idx];
				$stage.game.display.html(j);
			}, i * sg / len, i);
		}
	}
	addTimeout(function () {
		for (i = 0; i < 3; i++) {
			addTimeout(function () {
				(beat ? $stage.game.display.children(".display-text") : $stage.game.display)
					.css('font-size', 21)
					.animate({ 'font-size': 20 }, tick);
			}, i * tick * 2);
		}
		playSound('K' + $data._speed);
	}, sg);
}

function renderNumberclapResult(data) {
	pushNumberclapDisplay(data.value, data.isClap);
}

$lib.Numberclap.turnEnd = function (id, data) {
	var $sc = $("<div>")
		.addClass("deltaScore")
		.html((data.score > 0) ? ("+" + data.score) : data.score);
	var $uc = $(".game-user-current");

	if ($data._turnSound) $data._turnSound.stop();
	if (id == $data.id) $data._relay = false;
	clearInterval($data._tTime);

	addScore(id, data.score, data.totalScore);
	if (data.ok) {
		checkFailCombo();
		clearTimeout($data._fail);
		mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
		renderNumberclapResult(data);
	} else {
		checkFailCombo(id);
		$sc.addClass("lost");
		$(".game-user-current").addClass("game-user-bomb");
		mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
		playSound('timeout');
		if (data.hint) {
			$stage.game.display.empty().append($("<label>").html(data.hint));
		}
	}
	drawObtainedScore($uc, $sc).removeClass("game-user-current").css('border-color', '');
	updateScore(id, getScore(id));
};
