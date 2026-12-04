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

// 시장에 가면 (KMK): 369 게임처럼 기록(히스토리)을 남기지 않고, 성공하면 앞사람들 단어까지 한 줄을 보여 준 뒤 주제 표지로 되돌린다.
// 줄은 가운데 정렬이다가 단어 창보다 길어지면 오른쪽 정렬로 끝 단어가 보이게 함 (단어 창의 mk-line, CSS)
// 틀린 입력은 turnError(body.js)가 이유와 함께 보여 주고, 실패(시간 초과·낙장불입)하면 지금까지의 정답 줄을 단어 창에 힌트처럼 보여 준다.
$lib.Market = {};

$lib.Market.roundReady = function (data, spec) {
	clearBoard();
	$data._roundTime = $data.room.time * 1000;
	$stage.game.display.html($data._char = "&lt;" + L['theme_' + data.theme] + "&gt;");
	$stage.game.chain.show().html($data.chain = 0);
	drawRound(data.round);
	if (!spec) playSound('round_start');
	recordEvent('roundReady', { data: data });
};

$lib.Market.turnStart = function (data) {
	$data.room.game.turn = data.turn;
	if (data.seq) $data.room.game.seq = data.seq;
	if (!($data._tid = $data.room.game.seq[data.turn])) return;
	if ($data._tid.robot) $data._tid = $data._tid.id;
	data.id = $data._tid;

	$stage.game.display.removeClass("mk-line").html($data._char);
	$("#game-user-" + data.id).addClass("game-user-current");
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
			mobile ? $stage.game.hereText.focus() : $stage.talk.focus();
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

$lib.Market.turnGoing = $lib.Classic.turnGoing;

$lib.Market.turnEnd = function (id, data) {
	var $sc = $("<div>")
		.addClass("deltaScore")
		.html((data.score > 0) ? ("+" + data.score) : data.score);
	var $uc = $(".game-user-current");

	if ($data._turnSound) $data._turnSound.stop();
	if (id == $data.id) $data._relay = false;
	clearInterval($data._tTime);

	addScore(id, data.score, data.totalScore);
	mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
	if (data.ok) {
		clearTimeout($data._fail);
		$stage.game.chain.html(++$data.chain);
		$stage.game.display.addClass("mk-line");
		pushNumberclapDisplay(data.value.replace(/&/g, '＆').replace(/</g, '〈').replace(/>/g, '〉')); // 히스토리를 남기지 않는 표시 (rule_numberclap.js)
	} else {
		$sc.addClass("lost");
		$uc.addClass("game-user-bomb");
		playSound('timeout');
		// 정답 줄은 단어 창에 (성공 줄과 같은 mk-line 정렬). 낙장불입처럼 방금 틀린 이유가 떠 있으면 1초 보여 준 뒤 바꿈
		// turnError가 걸어 둔 되돌리기(_fail, 주제 표지로)는 지워서 정답이 다음 라운드까지 남게 함
		if (data.answer && data.answer.length) {
			clearTimeout($data._fail);
			$data._fail = addTimeout(function (text) {
				$stage.game.display.addClass("mk-line").empty().append($("<label>").text(text));
			}, $stage.game.display.children(".game-fail-text").length ? 1000 : 0, data.answer.join(' '));
		}
	}
	drawObtainedScore($uc, $sc).removeClass("game-user-current").css('border-color', '');
	updateScore(id, getScore(id));
};
