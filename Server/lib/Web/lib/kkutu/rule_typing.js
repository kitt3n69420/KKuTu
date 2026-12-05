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

$lib.Typing = $lib.Typing || {};
$lib.Typing._restTimer = null;

$lib.Typing.roundReady = function (data) {
	var i, len = $data.room.game.title.length;
	var $l;

	// 이전 라운드의 restGoing 타이머 취소
	if ($lib.Typing._restTimer) {
		clearTimeout($lib.Typing._restTimer);
		$lib.Typing._restTimer = null;
	}

	$data._chatter = $stage.talk;
	clearBoard();
	$data._round = data.round;
	$data._roundTime = $data.room.time * 1000;
	$data._fastTime = 10000;
	$data._list = data.list.concat(data.list);
	$data.chain = 0;
	$data.long = data.long;
	$(".game-user-bomb").removeClass("game-user-bomb");

	// 노란 바 초기화 (이전 라운드의 카운트다운 제거)
	$(".jjo-turn-time .graph-bar")
		.width("100%")
		.html("")
		.css({ 'text-align': "center", 'background-color': "#70712D" });

	var modeCode = MODE[$data.room.mode];
	var isTopicTypingMode = (modeCode === 'KTT' || modeCode === 'ETT');
	if (isTopicTypingMode) {
		var themeStr = (L['theme_' + data.theme]) || data.theme || '';
		var placeholderMark = data.hasPlaceholder ? " (!)" : "";
		$stage.game.display.html("&lt;" + themeStr + placeholderMark + "&gt;");
		var lv = data.long ? 2 : 5;
		$(".jjo-turn-time .graph-bar")
			.html($data._list.slice(0, lv).join(' '));
	} else {
		drawList();
	}
	drawRound(data.round);
	playSound('round_start');
	recordEvent('roundReady', { data: data });
};
function onSpace(e) {
	if (e.keyCode == 32 && $data._spaced) {
		$stage.chatBtn.trigger('click');
		e.preventDefault();
	}
}
function drawList() {
	var wl = $data._list.slice($data.chain);
	var lv = $data.room.opts.proverb ? 1 : ($data.long ? 2 : 5);
	var pts = "";
	var w0l = wl[0].length;

	if (w0l >= 20) pts = "18px";
	if (w0l >= 50) pts = "15px";
	$stage.game.display.css('font-size', pts);
	var wColor = ($data.room.opts.drg) ? getRandomColor() : "#FFFF44";
	wl[0] = "<label style='color: " + wColor + ";'>" + wl[0] + "</label>";
	$stage.game.display.html(wl.slice(0, lv).join(' '));
	$stage.game.chain.show().html($data.chain);
	$(".jjo-turn-time .graph-bar")
		.width("100%")
		.html(wl.slice(lv, 2 * lv).join(' '))
		.css({ 'text-align': "center", 'background-color': "#70712D" });
}
$lib.Typing.spaceOn = function () {
	if ($data.room.opts.proverb) return;
	$data._spaced = true;
	$("body").on('keydown', "#" + $data._chatter.attr('id'), onSpace);
};
$lib.Typing.spaceOff = function () {
	delete $data._spaced;
	$("body").off('keydown', "#" + $data._chatter.attr('id'), onSpace);
};
$lib.Typing.turnStart = function (data) {
	var modeCode = MODE[$data.room.mode];
	if (modeCode === 'KTT' || modeCode === 'ETT') {
		drawList();
	}
	if (!$data._spectate) {
		$data._relay = true;
		$stage.game.here.css('opacity', 1).show();
		// 입력창 클리어 제거 - 사용자가 입력 중인 내용 유지
		mobile ? $stage.game.hereText.focus() : $stage.talk.focus();
		$lib.Typing.spaceOn();
	}
	ws.onmessage = _onMessage;
	clearInterval($data._tTime);
	clearTrespasses();
	$data._tTime = addInterval(turnGoing, TICK);
	$data._roundTime = data.roundTime;
	playBGM('jaqwi');
	recordEvent('turnStart', {
		data: data
	});
};
$lib.Typing.turnGoing = $lib.Jaqwi.turnGoing;
$lib.Typing.turnEnd = function (id, data) {
	var $sc = $("<div>")
		.addClass("deltaScore")
		.html("+" + data.score);
	var $uc = $("#game-user-" + id);

	if (id == $data.id) $data._relay = false;

	if (data.error) {
		$data.chain++;
		drawList();
		playSound('fail');
	} else if (data.ok) {
		if ($data.id == id) {
			$data.chain++;
			drawList();
			playSound('mission');
			// 단어 기록은 서버가 뜻을 찾은 뒤 보내는 typingMean에서 넣음 (body.js)
		} else if ($data._spectate) {
			playSound('mission');
		}
		addScore(id, data.score, data.totalScore);
		drawObtainedScore($uc, $sc);
		updateScore(id, getScore(id));
	} else {
		if (data.speed) {
			clearInterval($data._tTime);
			$data._relay = false;
			$lib.Typing.spaceOff();
			$stage.game.here.hide();

			addTimeout(drawSpeed, 1000, data.speed);
			stopBGM();
			playSound('horr');
			if ($data._round < $data.room.round) restGoing(10);
		} else {
			if (id == $data.id) {
				mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
				$(".jjo-turn-time .graph-bar")
					.html("GAME OVER")
					.css({ 'text-align': "center" });
			}
			$uc.addClass("game-user-bomb");
			playSound('timeout');
		}
	}
};
function restGoing(rest) {
	$(".jjo-turn-time .graph-bar")
		.html(rest + L['afterRun']);
	if (rest > 0) {
		$lib.Typing._restTimer = addTimeout(restGoing, 1000, rest - 1);
	} else {
		$lib.Typing._restTimer = null;
	}
}
function drawSpeed(table) {
	var i;

	for (i in table) {
		$("#game-user-" + i + " .game-user-score").empty()
			.append($("<div>").css({ 'float': "none", 'color': "#4444FF", 'text-align': "center" }).html(table[i] + "<label style='font-size: 11px;'>" + L['kpm'] + "</label>"));
	}
}
