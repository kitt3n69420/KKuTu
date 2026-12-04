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
 * 아이엠 그라운드 (XIM) 화면: turnStart를 받은 때부터 그 마디를 한 박에 한 칸씩 재생한다 (규칙은 games/imground.js).
 * 소리: kung/mission, 자기소개·지금부터 시작·게임 마디는 마지막 두 박이 K(n), 이름 마디에서 이름이 나오는 박은 As(n).
 *   n은 지금 BPM(data.bpm) 이하인 가장 빠른 표준 단계이고, K는 잘라서 지금 BPM에 맞춰 재생한다 (imgPlayK).
 * 게임 마디 박 수는 data.beats (8박 규칙이면 8, 화면은 4칸씩 두 번). 두부 게임(XDB)은 지목 공개가 "두부 n모".
 */

$lib.Imground = {};

var IMG_DOT = "·";

// 사용자명 자리에 쓸 이름표 (body.js)
function imgroundName(o) {
	var r = $data.room && RULE[MODE[$data.room.mode]];

	if (!r || r.rule !== 'Imground' || !$data._img || !o) return null;
	return $data._img.names[o.id] || null;
}
// 방 제한 시간 칸(30~150)이 시작 속도 0~4 = 96~144 BPM (서버 START_TIMES)
var IMG_START_TIMES = [30, 60, 90, 120, 150];
function imgStartSpeed(time) {
	return Math.max(0, IMG_START_TIMES.indexOf(Number(time)));
}
// 방 정보의 시간 자리: 이 모드면 시작 속도(느림~빠름), 아니면 null
function imgroundTimeText(room) {
	var r = room && RULE[MODE[room.mode]];

	if (!r || r.rule !== 'Imground') return null;
	return (L['imgStartOpts'] || "").split("|")[imgStartSpeed(room.time)] || "";
}
function imgApplyNames() {
	var n = $data._img.names;
	var i;

	for (i in n) $("#game-user-" + i + " .game-user-name").text(n[i]);
}
function imgClearTimers() {
	var t = $data._imgTimers || [];
	var k = $data._imgK || [];
	var i;

	for (i = 0; i < t.length; i++) clearTimeout(t[i]);
	for (i = 0; i < k.length; i++) try { k[i].stop(); } catch (e) { }
	$data._imgTimers = [];
	$data._imgK = [];
}
// K0~K10 소리의 BPM (서버 K_BPM과 같음)
var IMG_K_BPM = [96, 105.88, 118.03, 133.33, 153.19, 180, 218.18, 276.92, 378.95, 600, 1440];
function imgLevel(bpm) {
	var i = IMG_K_BPM.length - 1;

	while (i > 0 && IMG_K_BPM[i] > bpm) i--;
	return i;
}
// K 소리는 자기 BPM으로 정확히 2박이고 타격이 반 박마다 → 반 박 4조각으로 잘라 지금 BPM의 반 박마다 재생.
// 지금 BPM 이하(느린 쪽) 소리라 조각이 지금 반 박보다 길어 빈틈이 없고, 넘치는 끝은 짧게 줄여 끊음
function imgPlayK(lv, bpm) {
	var buf = $sound['K' + lv];
	var vol = $data.EffectVolume;
	var half = 30 / bpm, seg = 30 / IMG_K_BPM[lv];
	var fade = half < seg ? Math.min(0.005, half / 4) : 0;
	var t0, i, at, src, g;

	if (!(window.AudioBuffer && buf instanceof AudioBuffer)) return playSound('K' + lv);
	if ($data.muteEff) return;
	if (typeof vol === 'undefined') vol = 1;
	t0 = audioContext.currentTime;
	for (i = 0; i < 4; i++) {
		at = t0 + i * half;
		src = audioContext.createBufferSource();
		src.buffer = buf;
		g = audioContext.createGain();
		g.gain.setValueAtTime(vol, at);
		if (fade) {
			g.gain.setValueAtTime(vol, at + half - fade);
			g.gain.linearRampToValueAtTime(0, at + half);
		}
		src.connect(g);
		g.connect(audioContext.destination);
		src.start(at, i * seg, half);
		$data._imgK.push(src);
	}
}
function imgLater(fn, ms, a, b) {
	if (!$data._imgTimers) $data._imgTimers = [];
	$data._imgTimers.push(addTimeout(fn, Math.max(0, ms), a, b));
}
function imgSetCurrent(id) {
	$(".game-user-current").removeClass("game-user-current");
	if (id) $("#game-user-" + id).addClass("game-user-current");
}
function imgSetActive(id) {
	$data._img.active = id;
	imgInput(id == $data.id);
}
// 내 입력을 게임으로 보낼지 (차례이거나 자기소개 이름을 낼 때). 두부 차례 숨기기 중이면 입력은 받되 입력창은 남의 차례 모양
function imgInput(on) {
	if ($data._replay) return;
	$data._relay = on;
	if (on && !($data._img && $data._img.hideTurn)) {
		$stage.game.here.css('opacity', 1).show();
		mobile ? $stage.game.hereText.focus() : $stage.talk.focus();
	} else if (mobile) {
		$stage.game.here.css('opacity', 0.5).show();
	} else {
		$stage.game.here.hide();
	}
}
function imgScore(id, score, totalScore) {
	if (!score) return;
	addScore(id, score, totalScore);
	drawObtainedScore($("#game-user-" + id), $("<div>").addClass("deltaScore").html((score > 0 ? "+" : "") + score));
	updateScore(id, getScore(id));
}
// 지목 마디 마지막 두 칸은 imgPick이 오면 채움
function imgBarChunks(data) {
	var n = data.beats, nm, r = [], i;

	if (data.bar === 'call') return (L['imgCall_' + data.call] || "").split("|");
	nm = $data._img.names[data.id] || "?";
	if (data.bar === 'self') return [IMG_DOT, IMG_DOT, L['imgSelf'] || "", ""]; // 이름은 imgNick이 오면
	for (i = 0; i < n; i++) {
		if (data.bar === 'D') r.push(i < n - 2 ? IMG_DOT : "");
		else r.push(i >= n - data.n ? nm : IMG_DOT);
	}
	return r;
}
// page번째 4칸을 그림. _imgChunks는 박 번호로 찾음
function imgDrawBar(data, page) {
	var $d = $stage.game.display.empty().addClass("img-display");
	var i, $c;

	$data._imgChunks = [];
	for (i = page * 4; i < page * 4 + 4; i++) {
		$c = $("<div>").addClass("img-chunk").text(data.chunks[i] || "");
		$d.append($c);
		$data._imgChunks[i] = $c;
	}
}
function imgPop(i, text) {
	var $c = $data._imgChunks && $data._imgChunks[i];

	if (!$c) return;
	if (text != null) $c.text(text);
	$c.addClass("img-on").stop(true).css('margin-top', -6).animate({ 'margin-top': 0 }, 100);
}
function imgBeat(data, i) {
	var n = data.beats;
	var lv = imgLevel(data.bpm);

	if ($data._imgBar !== data) return;
	if (i && i % 4 === 0) imgDrawBar(data, i / 4);
	if (data.kBar && i >= n - 2) {
		if (i == n - 2) imgPlayK(lv, data.bpm);
	} else if (data.bar === 'E' && data.chunks[i] !== IMG_DOT) {
		playSound('As' + lv);
	} else {
		playSound(i % 2 ? 'mission' : 'kung');
	}
	if (data.bar === 'D' && i >= n - 2) {
		if (data.pick) imgRevealPick(data, i);
		return;
	}
	if (data.bar === 'self' && i == 3) {
		if (data.nick) imgPop(3, data.nick);
		return;
	}
	imgPop(i);
}
function imgRevealPick(data, i) {
	if (data.shown[i]) return;
	data.shown[i] = true;
	if (i == data.beats - 2) {
		imgPop(i, data.pick.name);
		if (data.pick.target) imgSetCurrent(data.pick.target);
	} else {
		imgPop(i, String(data.pick.n));
	}
}

$lib.Imground.roundReady = function (data, spec) {
	var title = L['mode' + MODE[$data.room.mode]] || L['modeXIM']; // 아이엠 그라운드 / 두부 게임

	clearBoard();
	imgClearTimers();
	clearInterval($data._tTime);
	$data._imgBar = null;
	$data._img = { names: data.names || {}, active: null };
	imgApplyNames();
	$stage.game.display.html("&lt;" + title + "&gt;");
	$stage.game.turnBar.width("100%").css('text-align', "center").html(title);
	$stage.game.chain.show().html($data.chain = 0); // 이번 라운드 지목 횟수
	drawRound(data.round);
	if (!spec) playSound('round_start');
	imgSetCurrent(data.starter);
	imgSetActive(data.starter);
	// 자기소개: 이름이 없으면 자기 "나는 ○○" 마디 ④까지 입력창을 열어 둠
	if (!spec && (data.needNick || []).indexOf($data.id) >= 0) {
		imgInput(true);
		notice(L['imgNickAsk']);
	}
};
$lib.Imground.turnStart = function (data) {
	var beat = 60000 / data.bpm;
	var i;

	if (!$data._img) $data._img = { names: {}, active: null };
	imgClearTimers();
	$data._imgBar = data;
	$data._imgBarAt = Date.now();
	data.shown = [];
	data.beats = data.beats || 4;
	data.kBar = data.bar !== 'call' || data.call === 'go' || data.call === 'tofuGo';
	if (data.names) {
		$data._img.names = data.names;
		imgApplyNames();
	}
	data.chunks = imgBarChunks(data);
	imgDrawBar(data, 0);
	if (data.id) imgSetCurrent($data._img.hideTurn ? null : data.id);
	// 라운드 시간 제한이 없으므로 라운드 막대에는 지금 BPM
	$stage.game.roundBar.width("100%").css('text-align', "center").html((L['imgSpeed'] || "{0} BPM").replace("{0}", Math.round(data.bpm)));
	for (i = 0; i < data.beats; i++) imgLater(imgBeat, i * beat, data, i);
};
$lib.Imground.turnGoing = function () { };
$lib.Imground.turnEnd = function () { };
// 지목 공개: ③이 지났으면 바로, 아니면 ③에 보여 줌
$lib.Imground.onPick = function (data) {
	var bar = $data._imgBar;
	var img = $data._img;
	var beat, el, tofu;

	if (!img) return;
	imgScore(data.id, data.score, data.totalScore);
	if (data.target != data.id) $stage.game.chain.html(++$data.chain); // 두부에서 자기(3모)를 부른 건 안 셈
	if (MODE[$data.room.mode] === 'XDB') {
		// 두부는 차례가 입력 때(onTurn) 이미 넘어갔으므로 글자만
		img.hideTurn = true; // 차례 숨기기: 첫 차례만 강조하고, 차례가 넘어가는 다음 마디부터는 강조·입력창 없음
		if (!bar || bar.bar !== 'D') return;
		tofu = (L['imgTofu'] || "두부|{0}모").split("|");
		bar.pick = { name: tofu[0], n: (tofu[1] || "{0}").replace("{0}", data.n), target: null };
	} else {
		imgSetActive(data.target);
		if (!bar || bar.bar !== 'D') return;
		bar.pick = { name: img.names[data.target] || "?", n: data.n, target: data.target };
	}
	beat = 60000 / bar.bpm;
	el = Date.now() - $data._imgBarAt;
	if (el >= (bar.beats - 2) * beat) imgRevealPick(bar, bar.beats - 2);
	if (el >= (bar.beats - 1) * beat) imgRevealPick(bar, bar.beats - 1);
};
// 두부: 입력할 수 있는 사람. 숫자를 내면 target 없음(아무도 못 냄), n모가 공개된 다음 마디 시작에 지목받은 사람. 차례 표시는 turnStart의 id (첫 차례만)
$lib.Imground.onTurn = function (data) {
	if (!$data._img) return;
	imgSetActive(data.target);
};
// 자기소개 이름 공개(④): ④가 지났으면 바로. 사용자명 자리는 자기소개가 다 끝난 뒤 turnStart의 names로 한꺼번에 바꿈
$lib.Imground.onNick = function (data) {
	var bar = $data._imgBar;

	if (data.id == $data.id && $data._img) imgSetActive($data._img.active);
	if (!bar || bar.bar !== 'self' || bar.id != data.id) return;
	bar.nick = data.name;
	if (Date.now() - $data._imgBarAt >= 3 * 60000 / bar.bpm) imgPop(3, data.name);
};
$lib.Imground.onOk = function (data) {
	imgScore(data.id, data.score, data.totalScore);
};
$lib.Imground.onError = function (data) {
	notice(L['imgErr_' + data.code] || data.value);
};
$lib.Imground.onFail = function (data) {
	var nm = ($data._img && $data._img.names[data.target]) || $("#game-user-" + data.target + " .game-user-name").text();
	var $u = $("#game-user-" + data.target);

	imgClearTimers();
	$data._imgBar = null;
	if (!$data._replay) {
		$data._relay = false;
		mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
	}
	$stage.game.display.empty().append($("<label>").addClass("game-fail-text")
		.text((L['imgFail_' + data.reason] || L['imgFail_num'] || "{0}").replace("{0}", nm)));
	$(".game-user-current").removeClass("game-user-current");
	$u.addClass("game-user-bomb");
	playSound('timeout');
	addScore(data.target, data.score, data.totalScore);
	drawObtainedScore($u, $("<div>").addClass("deltaScore lost").html(data.score));
	updateScore(data.target, getScore(data.target));
};
