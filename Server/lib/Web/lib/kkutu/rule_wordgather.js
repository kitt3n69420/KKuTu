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

// 단어 모으기 (KGC): 큰 판 일반 모드 화면. 왼쪽 공용 단어판(솎솎과 같은 그리기), 가운데 판에 조건·지금 점수/목표,
// 그 아래 진행 막대(일반 쪼리핑의 차례 시간 막대 자리)와 라운드 시간 막대. 목표를 채우면 협동 모드처럼 "성공!"이 뜬다 (서버: Game/games/wordgather.js)
$lib.Wordgather = {};

$lib.Wordgather.roundReady = function (data, spec) {
	clearBoard();
	$data._relay = true;
	$(".jjoriping,.rounds,.game-body").addClass("cw");
	// 큰 판 모드는 차례 시간 막대를 숨기는데, 이 모드는 그 자리를 진행 막대로 씀 (CSS .cw.wordgather, clearBoard가 뗌)
	$(".jjoriping").addClass("wordgather");
	$data._maps = [];
	$data._wg = {
		condition: data.condition,
		diff: data.diff || 0,
		target: data.target || 0,
		score: 0,
		state: null,
		ratio: 0
	};
	if (data.time) $data.room.time = data.time;
	$data._roundTime = $data.room.time * 1000;
	$data._fastTime = 10000;
	$stage.game.items.hide();
	$stage.game.bb.show();
	if (mobile) $stage.game.here.css({ 'opacity': 0.3, 'top': '-35px' }).show();
	else $stage.game.here.hide();
	$lib.Wordgather.drawDisplay();
	$lib.Wordgather.drawMaps();
	drawRound(data.round);
	if (!spec) playSound('round_start');
	clearInterval($data._tTime);
};
$lib.Wordgather.turnStart = function (data) {
	if (data && typeof data.roundTime === 'number') $data._roundTime = data.roundTime;
	// 남은 시간을 벽시계 기준 종료 시각으로 고정해 두고 매번 다시 계산 (백그라운드 탭에서 setInterval이 밀려도 서버 시간과 맞게)
	$data._wgEndAt = Date.now() + $data._roundTime;
	clearInterval($data._tTime);
	$data._tTime = addInterval($lib.Wordgather.turnGoing, TICK);
	playBGM('jaqwi');
};
// 공용 라운드 시간 막대 (자퀴 turnGoing과 같은 표시, 10초 남으면 빠른 BGM)
$lib.Wordgather.turnGoing = function () {
	var $rtb = $stage.game.roundBar;
	var bRate;

	if (!$data.room || !$data.room.gaming) return clearInterval($data._tTime);
	$data._roundTime = Math.max(0, $data._wgEndAt - Date.now());
	$rtb.width($data._roundTime / $data.room.time * 0.1 + "%")
		.html($data._spectate ? L['stat_spectate'] : (Math.round($data._roundTime / 100) / 10).toFixed(1) + L['SECOND']);
	if (!$rtb.hasClass("round-extreme") && $data._roundTime <= $data._fastTime) {
		if ($data.bgm) {
			bRate = $data.bgm.currentTime / $data.bgm.duration;
			if ($data.bgm.paused) stopBGM();
			else playBGM('jaqwiF');
			$data.bgm.currentTime = $data.bgm.duration * bRate;
		}
		$rtb.addClass("round-extreme");
	}
	if ($data._roundTime <= 0) clearInterval($data._tTime);
};
// 누군가 조건에 맞는 단어를 냄 (틀린 단어는 서버가 채팅으로 돌려보냄)
$lib.Wordgather.turnEnd = function (id, data) {
	var $sc, $uc;

	if (!data || !data.value || !$data._wg) return;
	$sc = $("<div>").addClass("deltaScore").html("+" + data.score);
	$uc = $("#game-user-" + id);
	$data._maps.push(data.value);
	if (typeof data.roomScore === 'number') $data._wg.score = data.roomScore;
	$lib.Wordgather.drawMaps();
	$lib.Wordgather.drawDisplay();
	playSound(id == $data.id ? 'success' : 'mission');
	addScore(id, data.score, data.totalScore);
	updateScore(id, getScore(id));
	drawObtainedScore($uc, $sc);
};
// 라운드 결과 (서버 wordgatherResult): 성공이면 시간 보너스, 실패면 이번 라운드 점수의 9/10 차감
$lib.Wordgather.onResult = function (data) {
	var id, p, $sc;

	if (!$data._wg) return;
	clearInterval($data._tTime);
	$data._relay = false;
	$data._wg.state = data.success ? 'success' : 'fail';
	$data._wg.ratio = data.ratio || 0;
	if (typeof data.roomScore === 'number') $data._wg.score = data.roomScore;
	for (id in data.players) {
		p = data.players[id];
		addScore(id, 0, p.total);
		updateScore(id, getScore(id));
		if (p.delta) {
			$sc = $("<div>").addClass("deltaScore").html((p.delta > 0 ? "+" : "") + p.delta);
			if (p.delta < 0) $sc.addClass("lost");
			drawObtainedScore($("#game-user-" + id), $sc);
		}
	}
	$lib.Wordgather.drawDisplay();
	stopBGM();
	playSound(data.success ? 'success' : 'fail');
};
// 관전으로 들어왔을 때 지금 라운드 상태 복원 (room.js export의 wordgather)
$lib.Wordgather.restore = function (s) {
	$lib.Wordgather.roundReady(s, true);
	$data._maps = s.words || [];
	$data._wg.score = s.roomScore || 0;
	$data._wg.state = s.state || null;
	$data._wg.ratio = s.ratio || 0;
	$lib.Wordgather.drawMaps();
	$lib.Wordgather.drawDisplay();
	if (typeof s.roundTime === 'number' && !s.state) $lib.Wordgather.turnStart({ roundTime: s.roundTime });
};
// 공용 단어판은 솎솎과 같은 방식으로 그린다 ($data._maps → $stage.game.bb, 신 UI는 NK.renderFound)
$lib.Wordgather.drawMaps = function () {
	$lib.Sock.drawMaps();
};
// 가운데 판: 조건 (난이도) / 지금 점수 / 목표 / (끝나면) 성공·실패. 진행률은 판 아래 차례 시간 막대(turnBar)에
// 끄투 기존 부품만 씀: 판 기본 글자, 글자 수 표시와 같은 주황 괄호(.jjo-display-word-length),
// 성공은 솎솎에서 고른 글자와 같은 노랑, 실패는 틀린 단어 표시(.game-fail-text)와 같은 빨강 (깜빡임 없이)
$lib.Wordgather.drawDisplay = function () {
	var wg = $data._wg;
	var pct, $box;

	if (!wg) return;
	pct = wg.target ? Math.min(100, wg.score / wg.target * 100) : 0;
	$box = $("<div>").addClass("wg-board").append(
		$("<div>").addClass("wg-cond").text(L['wgCond_' + wg.condition] || ""),
		$("<label>").addClass("jjo-display-word-length").text("(" + (L['wgDiff_' + wg.diff] || "") + ")"),
		$("<div>").addClass("wg-score").text(wg.score + " / " + wg.target)
	);
	if (wg.state === 'success') {
		$box.addClass("wg-success").append(
			$("<div>").addClass("wg-state").text(L['coopSuccess']),
			$("<label>").addClass("jjo-display-word-length").text("(" + (L['wgBonus'] || "").replace("{V1}", Math.round(wg.ratio * 100)) + ")")
		);
	} else if (wg.state === 'fail') {
		$box.addClass("wg-fail").append($("<div>").addClass("wg-state").text(L['wgFail']));
	}
	$stage.game.display.empty().append($box);
	$stage.game.turnBar.width(pct + "%");
};
