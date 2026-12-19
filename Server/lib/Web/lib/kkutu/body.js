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

var spamWarning = 0;
var spamCount = 0;
// var smile = 94, tag = 35;

function zeroPadding(num, len) {
	if (num < 0) {
		var s = Math.abs(num).toString();
		return "-" + "000000000000000".slice(0, Math.max(0, len - s.length - 1)) + s;
	}
	var s = num.toString();
	return "000000000000000".slice(0, Math.max(0, len - s.length)) + s;
}
// 차단 기한이 9999-12-31(KST) 이후면 영구 제한으로 본다. (sub/punishment-log.js의 isForever와 같은 기준)
function isForeverBlock(until) {
	return Number(until) >= Date.UTC(9999, 11, 30, 15);
}
function send(type, data, toMaster) {
	var i, r = { type: type };
	var subj = toMaster ? ws : (rws || ws);

	for (i in data) r[i] = data[i];

	/*if($data._talkValue == r.value){
		if(++$data._sameTalk >= 3) return fail();
	}else $data._sameTalk = 0;
	$data._talkValue = r.value;*/

	// WebSocket이 아직 연결 중인 경우 연결 완료 후 전송
	if (subj.readyState === _WebSocket.CONNECTING) {
		subj.addEventListener('open', function onOpen() {
			subj.removeEventListener('open', onOpen);
			subj.send(JSON.stringify(r));
		}, { once: true });
		return;
	}

	// WebSocket이 연결되지 않은 경우 전송하지 않음
	if (subj.readyState !== _WebSocket.OPEN) {
		return;
	}

	// Exempt 'draw' and 'test' from spam counter
	if (type != "test" && type != "draw" && type != "fill" && type != "team" && type != "xrgHit" && type != "xrgSync" && type != "rtpHit" && type != "rtpMiss") if (spamCount++ > 10) {
		if (++spamWarning >= 3) return subj.close();
		spamCount = 5;
	}
	subj.send(JSON.stringify(r));
}
function loading(text) {
	if (text) {
		if ($("#Intro").is(':visible')) {
			$stage.loading.hide();
			$("#intro-text").html(text);
		} else $stage.loading.html(text).fadeIn(200);
	} else $stage.loading.fadeOut(200);
}
function escapeContent(text) {
	if (typeof text !== 'string') return text;
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;").replace(/"/g, "&quot;");
}
function showDialog($d, noToggle) {
	// 창 크기는 화면 값이고 창의 left·top은 CSS 값이라 UI 배율로 나눔 (신 UI 데스크톱 — 기본 UI는 1)
	var size = [$(window).width() / NK.gameZoom, $(window).height() / NK.gameZoom];

	if (!noToggle && $d.is(":visible")) {
		$d.hide();
		return false;
	} else {
		$(".dialog-front").removeClass("dialog-front");
		// 주제 고르기 창: 열 때마다 검색어를 비움 (ready.js filterPicks)
		$d.find(".pick-search").val("").trigger('input');
		$d.show().addClass("dialog-front").css({
			'left': (size[0] - $d.width()) * 0.5,
			'top': (size[1] - $d.height()) * 0.5
		});
		return true;
	}
}
function showConfirm(msg, callback, yesText, noText) {
	if (typeof callback !== 'function') callback = function () { };
	$stage.dialog.confirmText.html(escapeContent(msg).replace(/\n/g, '<br>'));
	$stage.dialog.confirmOK.text(yesText || L['OK']);
	$stage.dialog.confirmNo.text(noText || L['NO']);
	showDialog($stage.dialog.confirm);

	$stage.dialog.confirmOK.off('click').on('click', function () {
		$stage.dialog.confirm.hide();
		callback(true);
	});
	$stage.dialog.confirmNo.off('click').on('click', function () {
		$stage.dialog.confirm.hide();
		callback(false);
	});
}
function showAlert(msg, callback) {
	$stage.dialog.alertText.html(escapeContent(msg).replace(/\n/g, '<br>'));
	showDialog($stage.dialog.alert, true);

	$stage.dialog.alertOK.off('click').on('click', function () {
		$stage.dialog.alert.hide();
		if (typeof callback === 'function') callback();
	});
}
function tryOpenLink(url) {
	showConfirm(L['linkWarning'], function (res) {
		if (res) window.open(url);
	});
}
function showPrompt(msg, value, callback) {
	if (typeof callback !== 'function') callback = function () { };
	$stage.dialog.inputText.html(escapeContent(msg).replace(/\n/g, '<br>'));
	$stage.dialog.inputInput.val(value || "");
	showDialog($stage.dialog.input);
	$stage.dialog.inputInput.focus();

	var onOK = function () {
		$stage.dialog.input.hide();
		callback($stage.dialog.inputInput.val());
	};
	var onNo = function () {
		$stage.dialog.input.hide();
		callback(null);
	};

	$stage.dialog.inputOK.off('click').on('click', onOK);
	$stage.dialog.inputNo.off('click').on('click', onNo);
	$stage.dialog.inputInput.off('keypress').on('keypress', function (e) {
		if (e.which == 13) onOK();
	});
}
// 회원 탈퇴 (내 프로필 창 단추·신 UI 계정 메뉴): 확인 → 지금 별명 입력 → POST /withdraw (main.js).
// 서버가 게임 접속을 끊으므로 그동안은 끊김 안내를 띄우지 않고(ready.js ws.onclose), 끝나면 첫 화면으로
function askWithdraw() {
	var me = $data.users[$data.id];

	if ($data.guest || !me) return fail(421);
	if ($data._gaming) return fail(438);
	$stage.dialog.profile.hide();
	showConfirm(L['withdrawConfirm'], function (ok) {
		if (!ok) return;
		showPrompt(L['withdrawNick'].replace("{V1}", me.profile.title || me.profile.name), "", function (nick) {
			if (nick === null) return;
			$data._withdrawing = true;
			$.post("/withdraw", { nickname: nick }, function (res) {
				if (res.error) {
					$data._withdrawing = false;
					return fail(res.error);
				}
				withdrawDone();
			}).fail(function () {
				$data._withdrawing = false;
				fail(485);
			});
		});
	}, L['withdraw'], L['NO']);
}
// 탈퇴 완료 안내: 게임 서버가 접속을 끊기 직전에 보내는 withdrawn(다른 탭 포함)이나 POST 응답 중 먼저 온 것으로 한 번만
function withdrawDone() {
	if ($data._withdrawDone) return;
	$data._withdrawing = $data._withdrawDone = true;
	showAlert(L['withdrawDone'], function () { location.href = "/"; });
}
function applyTheme(theme) {
	$data._activeTheme = theme || 'blue';
	if (window.ThemeEngine) window.ThemeEngine.apply($data._activeTheme, $data._activeDarkMode || 'light');
}
function applyDarkMode(setting) {
	$data._activeDarkMode = setting || 'light';
	if (window.ThemeEngine) window.ThemeEngine.apply($data._activeTheme || 'blue', $data._activeDarkMode);
}
function rebuildInjeongExplHTML(dict) {
	function themeList(list) {
		return (list || []).map(function (item) { return dict['theme_' + item] || item; });
	}

	return "<h5>" + (dict['explInjeong'] || '') + "</h5>"
		+ "<h5 style='margin-top: 2px; border-top: 1px dashed #444444; padding-top: 2px; color: #BBBBBB;'>" + (dict['explInjeongListTitle'] || '') + "</h5>"
		+ "<h5>" + themeList(KO_INJEONG) + "</h5>"
		+ "<h5 style='margin-top: 2px; border-top: 1px dashed #444444; padding-top: 2px; color: #BBBBBB;'>" + (dict['explInjeongListTitle'] || '') + " (" + (dict['modeEKT'] || '') + ", " + (dict['modeESH'] || '') + ")</h5>"
		+ "<h5>" + themeList(EN_INJEONG) + "</h5>"
		+ "<h5 style='margin-top: 2px; border-top: 1px dashed #444444; padding-top: 2px; color: #BBBBBB;'>" + (dict['explInjeongListTitle'] || '') + " (" + (dict['modeJSH'] || '') + ", " + (dict['modeJAP'] || '') + ", " + (dict['modeJKT'] || '') + ")</h5>"
		+ "<h5>" + themeList(JA_INJEONG) + "</h5>";
}
function retranslatePage(dict) {
	function faReplace(raw) {
		return raw.replace(/FA\{[^\}]+\}/g, function (seq) {
			return "<i class='fa fa-" + seq.slice(3, seq.length - 1) + "'></i>";
		});
	}
	function resolve(key, fallbackKey) {
		var v = dict[key];

		if (v === undefined && fallbackKey) v = dict[fallbackKey];
		if (v === undefined) v = "(L#" + key + ")";
		return v.toString();
	}

	$("[data-lang-key]").not("[data-lang-special]").each(function () {
		var $el = $(this);
		var value = resolve($el.attr('data-lang-key'), $el.attr('data-lang-fallback'));
		var suffix = $el.attr('data-lang-suffix');

		if (suffix !== undefined) value += suffix;
		if ($el.is('[data-lang-raw]')) $el.html(faReplace(value));
		else $el.text(value);
	});
	$("[data-lang-special='explInjeong']").html(rebuildInjeongExplHTML(dict));

	document.querySelectorAll('[data-lang-attr-placeholder], [data-lang-attr-label], [data-lang-attr-data-tooltip]').forEach(function (el) {
		for (var i = 0; i < el.attributes.length; i++) {
			var attr = el.attributes[i];

			if (attr.name.indexOf('data-lang-attr-') === 0) {
				el.setAttribute(attr.name.slice('data-lang-attr-'.length), resolve(attr.value));
			}
		}
	});

	var $roomTitle = $('#room-title');
	if ($roomTitle.length) {
		$roomTitle.attr('placeholder', ($roomTitle.attr('data-nick') || resolve('guest')) + resolve('roomDefault'));
	}
}

function applyOptions(opt) {
	$data.opts = opt;

	// localStorage에서 볼륨 설정 불러오기 (우선순위: localStorage > cookie)
	var savedSettings = loadVolumeSettings();

	// 음소거 상태 적용 (localStorage에 값이 있으면 localStorage, 없으면 cookie)
	$data.muteBGM = savedSettings.bgmMute !== null ? savedSettings.bgmMute : ($data.opts.mb || false);
	$data.muteEff = savedSettings.effectMute !== null ? savedSettings.effectMute : ($data.opts.me || false);

	// 볼륨 값 적용 (localStorage에 값이 있으면 localStorage, 없으면 cookie)
	if (savedSettings.bgmVolume !== null) {
		$data.BGMVolume = savedSettings.bgmVolume;
	} else {
		$data.BGMVolume = parseFloat($data.opts.bv);
		if (isNaN($data.BGMVolume)) $data.BGMVolume = 1;
	}

	if (savedSettings.effectVolume !== null) {
		$data.EffectVolume = savedSettings.effectVolume;
	} else {
		$data.EffectVolume = parseFloat($data.opts.ev);
		if (isNaN($data.EffectVolume)) $data.EffectVolume = 1;
	}

	// UI 요소에 값 설정
	$("#mute-bgm").prop('checked', $data.muteBGM);
	$("#mute-effect").prop('checked', $data.muteEff);
	$(".bgmVolume").prop('disabled', $data.muteBGM);
	$(".effectVolume").prop('disabled', $data.muteEff);
	$("#deny-invite").attr('checked', $data.opts.di);
	$("#deny-whisper").attr('checked', $data.opts.dw);
	$("#deny-friend").attr('checked', $data.opts.df);
	$("#auto-ready").attr('checked', $data.opts.ar);
	$("#sort-user").attr('checked', $data.opts.su);
	$("#only-waiting").attr('checked', $data.opts.ow);
	$("#only-unlock").attr('checked', $data.opts.ou);
	$("#show-rule-category").attr('checked', $data.opts.src === true);
	$("#simple-room-view").prop('checked', ($data.opts.srv !== undefined) ? $data.opts.srv : true);
	$("#no-filter").prop('checked', ($data.opts.nf !== undefined) ? $data.opts.nf : true);
	$("#no-shake").prop('checked', ($data.opts.ns === true));
	$("#player-scroll").prop('checked', ($data.opts.ps === true));
	$("#kana-reading").prop('checked', ($data.opts.kr !== false));
	$("#score-e-notation").prop('checked', ($data.opts.se === true));

	// 사운드팩 설정 (localStorage에 값이 있으면 localStorage, 없으면 cookie)
	var soundPack = savedSettings.soundPack !== null ? savedSettings.soundPack : ($data.opts.sp || "");
	$("#sound-pack").val(soundPack);

	// 슬라이더 값 설정
	$(".bgmVolume").val($data.BGMVolume * 100);
	$(".effectVolume").val($data.EffectVolume * 100);

	// 볼륨 적용
	updateBGMVol();
	updateEffectVol();

	// 테마 적용
	applyTheme(savedSettings.theme || 'blue');
	applyDarkMode(savedSettings.darkMode || 'light');
	ACTIVE_BEAT = resolveActiveBeat(savedSettings.beatMode || 'auto', savedSettings.soundPack || ($data.opts && $data.opts.sp) || '');
}

// 사운드 팩 '기본'("")이 실제로 가리키는 팩: 평소에는 끄투여름(media/kkutu 바로 아래 파일), 겨울(11~3월)에는 끄투겨울
function effectiveSoundPackName(packName) {
	if (packName && packName !== '기본') return packName;
	var month = new Date().getMonth() + 1;
	return (month >= 11 || month <= 3) ? '끄투겨울' : '끄투여름';
}

// 로비 BGM '기본'("")은 매년 12/13~12/25에 크리스마스 BGM (팩에 LobbyXmasBGM.mp3가 있으면 그것, 없으면 media/kkutu 것)
function isXmasLobbyBGMDay() {
	var now = new Date();
	return now.getMonth() == 11 && now.getDate() >= 13 && now.getDate() <= 25;
}

function resolveActiveBeat(beatMode, packName) {
	if (beatMode === 'mid') return BEAT_Mid;
	if (beatMode === 'default') return BEAT;
	// auto: 어레인지 박자(BEAT)는 끄투여름·물방울 팩에만, 나머지는 원작 박자
	packName = effectiveSoundPackName(packName);
	if (packName === '끄투여름' || packName === '물방울') return BEAT;
	return BEAT_Mid;
}

function loadVolumeSettings() {
	try {
		return JSON.parse(localStorage.getItem('kkutu_volume')) || { bgmMute: null, effectMute: null, bgmVolume: null, effectVolume: null, soundPack: null, lobbyBGM: null, noEasterEgg: null, aiAutoApply: null, jaAutoConvert: null, levelPack: null, aiMuteGame: null, aiMuteLobby: null, aiRageQuit: null, aiFastMode: null, theme: null, darkMode: null, beatMode: null, rhythmSync: null };
	} catch (e) {
		return { bgmMute: null, effectMute: null, bgmVolume: null, effectVolume: null, soundPack: null, lobbyBGM: null, noEasterEgg: null, aiAutoApply: null, jaAutoConvert: null, levelPack: null, aiMute: null, aiRageQuit: null, aiFastMode: null, theme: null, darkMode: null };
	}
}

function saveVolumeSettings(data) {
	var current = loadVolumeSettings();
	for (var key in data) current[key] = data[key];
	localStorage.setItem('kkutu_volume', JSON.stringify(current));
}

// UI 전환 후 새로고침. 주소에 ?ui= 가 남아 있으면 로드 때 다시 덮어쓰므로 같이 바꾼다.
function reloadWithUI(ui) {
	var search = location.search.replace(/([?&])ui=(new|classic)(&|$)/, function (m, pre, v, post) { return post ? pre : ''; });
	if (/[?&]ui=/.test(location.search)) search += (search ? '&' : '?') + 'ui=' + ui;
	if (search !== location.search) location.replace(location.pathname + search + location.hash);
	else location.reload();
}


function updateBGMVol() {
	// 실제 볼륨 업데이트 (각각의 음소거 상태 확인)
	var bgmVol = $data.muteBGM ? 0 : $data.BGMVolume;
	var effVol = $data.muteEff ? 0 : $data.EffectVolume;
	updateVolume(bgmVol, effVol);

	// UI 동기화 (슬라이더 값은 음소거 여부와 관계없이 유지)
	if ($("#mute-bgm").prop("checked") !== $data.muteBGM) {
		$("#mute-bgm").prop("checked", $data.muteBGM);
	}
	$(".bgmVolume").prop('disabled', $data.muteBGM);
	// 슬라이더는 항상 실제 볼륨 값을 표시 (음소거 상태와 무관)
	var currentSliderValue = $(".bgmVolume").val();
	var expectedSliderValue = Math.round($data.BGMVolume * 100);
	if (currentSliderValue != expectedSliderValue) {
		$(".bgmVolume").val(expectedSliderValue);
	}
}


function updateEffectVol() {
	// 실제 볼륨 업데이트 (각각의 음소거 상태 확인)
	var bgmVol = $data.muteBGM ? 0 : $data.BGMVolume;
	var effVol = $data.muteEff ? 0 : $data.EffectVolume;
	updateVolume(bgmVol, effVol);

	// UI 동기화 (슬라이더 값은 음소거 여부와 관계없이 유지)
	if ($("#mute-effect").prop("checked") !== $data.muteEff) {
		$("#mute-effect").prop("checked", $data.muteEff);
	}
	$(".effectVolume").prop('disabled', $data.muteEff);
	// 슬라이더는 항상 실제 볼륨 값을 표시 (음소거 상태와 무관)
	var currentSliderValue = $(".effectVolume").val();
	var expectedSliderValue = Math.round($data.EffectVolume * 100);
	if (currentSliderValue != expectedSliderValue) {
		$(".effectVolume").val(expectedSliderValue);
	}
}


function updateVolume(bgmVol, effectVol) { // bgmVol, effectVol
	var vol;
	if (!isFinite(bgmVol)) bgmVol = 1;
	if (bgmVol < 0) bgmVol = 0; else if (bgmVol > 1) bgmVol = 1;
	if (!isFinite(effectVol)) effectVol = 1;
	if (effectVol < 0) effectVol = 0; else if (effectVol > 1) effectVol = 1;

	for (var i in $_sound) {
		if ($_sound[i].__BGM) vol = bgmVol;
		else vol = effectVol;

		if ($_sound[i].gainNode) $_sound[i].gainNode.gain.value = vol;
		else if ($_sound[i].audio) $_sound[i].audio.volume = vol;
	}
}
function checkInput($input) {
	$input = $input || $stage.talk;
	var v = $input.val();

	if ($data.room && $data.room.gaming) {
		if (v.length - $data._kd.length >= 3) {
			$input.val("");
			$data._kd = "";
			return true;
		}
	}
	$data._kd = v;
	return false;
}
function addInterval(cb, v, a1, a2, a3, a4, a5) {
	var R = _setInterval(cb, v, a1, a2, a3, a4, a5);

	$data._timers.push(R);
	return R;
}
function addTimeout(cb, v, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10) {
	var R = _setTimeout(cb, v, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10);

	$data._timers.push(R);
	return R;
}
function clearTrespasses() {
	return; // 일단 비활성화
	var jt = [];
	var xStart = $data._xintv || 0;
	var xEnd = _setTimeout(checkInput, 1);
	var rem = 0;
	var i;

	for (i in $.timers) {
		jt.push($.timers[i].id);
	}
	function censor(id) {
		if (jt.indexOf(id) == -1 && $data._timers.indexOf(id) == -1) {
			rem++;
			clearInterval(id);
		}
	}
	for (i = 0; i < 53; i++) {
		censor(i);
	}
	for (i = xStart; i < xEnd; i++) {
		censor(i);
	}
	$data._xintv = xEnd;
}
function route(func, a0, a1, a2, a3, a4) {
	if (!$data.room) return;
	var r = RULE[MODE[$data.room.mode]];

	if (!r) return null;
	if (!$lib[r.rule]) return null; // 크레이지 믹스(Crazy)는 화면 규칙이 없음: 게임 중에는 방 모드가 라운드 모드로 바뀌어 있음
	$lib[r.rule][func].call(this, a0, a1, a2, a3, a4);
}
// Worker 중계 주소: wss://<RELAY_HOST>/<원래 포트>/<원래 경로>
// 중계가 꺼져 있거나(global.json WORKER_RELAY) 이 페이지에서 중계 접속이 한 번 실패했으면 null → 기존 주소 사용
function relayURL(url) {
	if (!$data.RELAY_HOST || $data._relayFailed) return null;
	var m = /^wss?:\/\/[^\/:]+:(\d+)\/(.*)$/.exec(url);
	if (!m) return null;
	return "wss://" + $data.RELAY_HOST + "/" + m[1] + "/" + m[2];
}
function connectToRoom(chan, rid) {
	var url = $data.URL.replace(/:(\d+)/, function (v, p1) {
		return ":" + ($data.ROOM_PORT ? Number($data.ROOM_PORT) + Number(chan) - 1 : Number(p1) + Number(chan));
	}) + "&" + chan + "&" + rid;

	if (rws) return;
	var target = url + "&locale=" + (localStorage.getItem('kkutu_lang') || 'ko_KR');
	var relay = relayURL(target);
	var opened = false;
	var cancelled = false;
	var sock = rws = new _WebSocket(relay || target);
	// 중계가 응답 없이 멈춰 있으면 5초 뒤 끊어서 기존 주소로 넘어가게 한다
	if (relay) _setTimeout(function () { if (!opened && sock.readyState === _WebSocket.CONNECTING) sock.close(); }, 5000);

	loading(L['connectToRoom'] + "\n<center><button id='ctr-close'>" + L['ctrCancel'] + "</button></center>");
	$("#ctr-close").on('click', function () {
		cancelled = true;
		loading();
		if (rws) rws.close();
	});
	rws.onopen = function (e) {
		opened = true;
	};
	rws.onmessage = _onMessage;
	rws.onclose = function (e) {
		rws = undefined;
		// Worker 중계로 연결조차 못 했으면 중계를 끄고 같은 방에 기존 주소로 다시 접속 (방 예약은 서버에 닿지 않았으므로 그대로 남아 있음)
		if (relay && !opened && !cancelled) {
			$data._relayFailed = true;
			connectToRoom(chan, rid);
			return;
		}
		// 정상 퇴장은 방 정보(processRoom)가 상태를 먼저 지우므로, 여기서는 남은 상태가 있을 때만(워커 재시작 등으로 끊김) 로비로 되돌림
		if (resetRoomState()) {
			updateUI();
			playBGM('lobby');
		} else {
			clearInterval($data._tTime);
			clearBoard();
		}
	};
	rws.onerror = function (e) {
	};
}
// 방 소켓이 갑자기 끊기거나 마스터에 다시 접속했을 때, 남은 방·게임·연습·결과 상태를 정상 퇴장(processRoom)과 같은 범위로 로비 상태로 되돌림.
// 연습 중이었으면 돌아갈 방(연습 전 방)도 버림. 되돌릴 상태가 없으면 아무것도 하지 않고 false
function resetRoomState() {
	var me = $data.users && $data.users[$data.id];

	if (!$data.place && !$data.practicing && !$data._gaming && !$data.resulting && !$data._players) return false;
	if ($data._gaming || $data.practicing) stopAllSounds();
	clearInterval($data._tTime);
	clearBoard();
	if (me && me.game) {
		me.game.ready = false;
		me.game.team = 0;
		me.game.form = "J";
	}
	$stage.menu.spectate.removeClass("toggled");
	$stage.menu.ready.removeClass("toggled");
	$data.practicing = false;
	$data._gaming = false;
	$data._spectate = false;
	$data.resulting = false;
	$data.room = null;
	$data.robots = {};
	clearTimeout($data._jamsu);
	delete $data._jamsu;
	$data._players = null;
	$data._master = null;
	$data.place = 0;
	if ($data.users) delete $data.users[0];
	delete $data._room;
	delete $data._place;
	delete $data.__master;
	delete $data.__players;
	return true;
}
function checkAge() {
	showConfirm(L['checkAgeAsk'], function (res) {
		if (!res) return send('caj', { answer: "no" }, true);
		askStep(1, []);
	});

	function askStep(lv, input) {
		if (lv > 3) {
			var msg = L['checkAgeSure'] + "\n"
				+ input[0] + L['YEAR'] + " "
				+ input[1] + L['MONTH'] + " "
				+ input[2] + L['DATE'];

			showConfirm(msg, function (res) {
				if (res) {
					send('caj', { answer: "yes", input: [input[1], input[2], input[0]] }, true);
				} else {
					showConfirm(L['checkAgeCancel'], function (res2) {
						if (res2) send('caj', { answer: "no" }, true);
						else askStep(1, []);
					});
				}
			});
			return;
		}

		showPrompt(L['checkAgeInput' + lv], "", function (str) {
			if (!str || isNaN(str = Number(str))) {
				if (lv > 1) askStep(lv - 1, input); // Go back one step
				else askStep(1, []); // Restart
				return;
			}

			if (lv == 1 && (str < 1000 || str > 2999)) {
				showAlert(str + ("\n" + L['checkAgeNo']), function () { askStep(lv, input); });
				return;
			}
			if (lv == 2 && (str < 1 || str > 12)) {
				showAlert(str + ("\n" + L['checkAgeNo']), function () { askStep(lv, input); });
				return;
			}
			if (lv == 3 && (str < 1 || str > 31)) {
				showAlert(str + ("\n" + L['checkAgeNo']), function () { askStep(lv, input); });
				return;
			}

			input[lv - 1] = str;
			askStep(lv + 1, input);
		});
	}
}
function onMessage(data) {
	var i;
	var $target;

	switch (data.type) {
		case 'updateUser':
			if ($data.users[data.id]) {
				$data.users[data.id].profile = data.profile;
				if (data.id === $data.id) {
					$data.nickname = data.profile.nickname;
					$data.exordial = data.profile.exordial;
					var _updName = getDisplayName($data.users[$data.id]);
					if (_updName) {
						$("#room-title").attr('placeholder', _updName + L['roomDefault']);
						$("#account-info").text(_updName);
					}
					updateMe();
				}
				// 로비 유저 목록/초대 목록에 이미 그려진 행이 있다면 새 프로필로 교체
				var $userRow = $("#users-item-" + data.id);
				if ($userRow.length) $userRow.replaceWith(userListBar($data.users[data.id]));
				var $inviteRow = $("#invite-item-" + data.id);
				if ($inviteRow.length) $inviteRow.replaceWith(userListBar($data.users[data.id], true));
				updateUserList();
				if ($data.room) updateRoom($data.room.gaming);
				// 해당 유저의 프로필 창이 열려 있으면 즉시 새로고침
				if ($data._profiled === data.id && $stage.dialog.profile.is(':visible')) {
					requestProfile(data.id);
				}
			}
			break;
		case 'recaptcha':
			var $introText = $("#intro-text");
			$introText.empty();
			$introText.html('게스트는 캡챠 인증이 필요합니다.' +
				'<br/>로그인을 하시면 캡챠 인증을 건너뛰실 수 있습니다.' +
				'<br/><br/>');
			$introText.append($('<div class="g-recaptcha" id="recaptcha" style="display: table; margin: 0 auto;"></div>'));

			grecaptcha.render('recaptcha', {
				'sitekey': data.siteKey,
				'callback': recaptchaCallback
			});
			break;
		case 'welcome':
			$data.id = data.id;
			$data.guest = data.guest;
			$data.admin = data.admin;
			$data.users = data.users;
			$data.robots = {};
			$data.rooms = data.rooms;
			$data.place = 0;
			$data.room = null;
			// 재접속 시 이전 방 소켓이 close 이벤트 없이 남아있는 경우를 대비해 정리
			if (rws) {
				rws.onclose = null;
				rws.close();
				rws = undefined;
			}
			// 위에서 onclose 없이 닫았으므로 끊긴 방의 게임·연습·결과 상태도 여기서 로비 상태로 되돌림
			resetRoomState();
			$data.friends = data.friends;
			$data._friends = {};
			$data._playTime = data.playTime;
			$data._okg = data.okg;
			$data._gaming = false;
			$data.box = data.box;
			$stage.nickBlockOverlay.hide();
			if ($data.users[$data.id]) {
				var _me = $data.users[$data.id];
				var _myName = getDisplayName(_me);
				if (_myName) {
					$("#room-title").attr('placeholder', _myName + L['roomDefault']);
				}
				if (!$data.guest && (!(_me.profile && _me.profile.nickname) || data.nicknameInvalid)) {
					showDialog($stage.dialog.nickSetup, true);
					$stage.nickBlockOverlay.show();
				}
			}
			if (data.test) showAlert(L['welcomeTestServer']);
			if (location.hash[1]) tryJoin(location.hash.slice(1));
			updateUI(undefined, true);
			welcome();
			if (data.caj) checkAge();
			updateCommunity();
			runCommand(['/randomtip', '2']);
			break;
		case 'roomSync':
			$data.rooms = data.rooms;
			updateRoomList(true);
			break;
		case 'conn':
			$data.setUser(data.user.id, data.user);
			updateUserList();
			break;
		case 'disconn':
			$data.setUser(data.id, null);
			updateUserList();
			break;
		case 'connRoom':
			if ($data._preQuick) {
				playSound('success');
				$stage.dialog.quick.hide();
				delete $data._preQuick;
			}
			$stage.dialog.quick.hide();
			$data.setUser(data.user.id, data.user);
			$target = $data.usersR[data.user.id] = data.user;

			if ($target.id == $data.id) loading();
			else notice(($target.profile.title || $target.profile.name) + L['hasJoined']);
			updateUserList();
			break;
		case 'disconnRoom':
			$target = $data.usersR[data.id] || $data.users[data.id];

			if ($target) {
				delete $data.usersR[data.id];
				notice(($target.profile.title || $target.profile.name) + L['hasLeft']);
				updateUserList();
			} else if (data.robot && data.profile) {
				// 봇 퇴장 알림
				notice((data.profile.title || data.profile.name) + L['hasLeft']);
				delete $data.robots[data.id];
			}
			break;
		case 'yell':
			yell(data.value);
			notice(data.value, L['yell']);
			break;
		case 'withdrawn':
			withdrawDone();
			break;
		case 'dying':
			yell(L['dying']);
			notice(L['dying'], L['yell']);
			break;
		case 'tail':
			notice(data.a + "|" + data.rid + "@" + data.id + ": " + ((data.msg instanceof String) ? data.msg : JSON.stringify(data.msg)).replace(/</g, "&lt;").replace(/>/g, "&gt;"), "tail");
			break;
		case 'chat':
			if (data.notice) {
				var noticeMsg = data.value || L[data.code] || L['error_' + data.code];
				if (data.v1 !== undefined) noticeMsg = noticeMsg.replace('{V1}', data.v1);
				if (data.v2 !== undefined) noticeMsg = noticeMsg.replace('{V2}', data.v2);
				notice(noticeMsg, data.head);
			} else {
				chat(data.profile || { title: L['robot'] }, data.value, data.from, data.timestamp);
			}
			break;
		case 'system':
			if (data.code === 'roomDestroyed' || data.code === 'room_destroy_warning') {
				showAlert(data.value || L[data.code]);
			} else {
				notice(data.value || L[data.code] || L['error_' + data.code]);
			}
			break;
		case 'roomStuck':
			if (rws) rws.close();
			break;
		case 'preRoom':
			connectToRoom(data.channel, data.id);
			break;
		case 'room':
			processRoom(data);
			checkRoom(data.modify && data.myRoom);
			updateUI(data.myRoom);
			// 크레이지 믹스: 안내판 도중에 들어온 관전자는 방 정보로 안내판을 받고, 다음 모드 준비(getTitle)가 끝나면 판 틀을 그림
			if (data.myRoom && $data.room && $data.room.gaming) {
				if (data.crazyIntro) crazyShowIntro(data.crazyIntro);
				if ($data._crazyBoardPending && $data.room.game.title) {
					$data._crazyBoardPending = false;
					if (NK.active) NK.prepareBoard();
				}
			}
			if (data.modify && $data.room && data.myRoom) {
				if ($data._rTitle != $data.room.title) animModified('.room-head-title');
				if ($data._rMode != getOptions($data.room.mode, $data.room.opts, true)) animModified('.room-head-mode');
				if ($data._rLimit != $data.room.limit) animModified('.room-head-limit');
				if ($data._rRound != $data.room.round) animModified('.room-head-round');
				if ($data._rTime != $data.room.time) animModified('.room-head-time');
			}
			break;
		case 'user':
			$data.setUser(data.id, data);
			if ($data.room) updateUI($data.room.id == data.place);
			break;
		case 'friends':
			$data._friends = {};
			for (i in data.list) {
				data.list[i].forEach(function (v) {
					$data._friends[v] = { server: i };
				});
			}
			updateCommunity();
			break;
		case 'friend':
			$data._friends[data.id] = { server: (data.stat == "on") ? data.s : false };
			if ($data._friends[data.id] && $data.friends[data.id])
				notice(((data.stat == "on") ? ("[" + L['server_' + $data._friends[data.id].server] + "] ") : "")
					+ L['friend'] + " " + $data.friends[data.id] + L['fstat_' + data.stat]);
			updateCommunity();
			break;
		case 'friendAdd':
			$target = $data.users[data.from].profile;
			i = ($target.title || $target.name) + "(#" + String(data.from).substr(0, 5) + ")";
			if ($data.opts.df) {
				send('friendAddRes', { from: data.from, res: false }, true);
			} else {
				showConfirm(i + L['attemptFriendAdd'], function (res) {
					send('friendAddRes', { from: data.from, res: res }, true);
				});
			}
			break;
		case 'friendAddRes':
			$target = $data.users[data.target].profile;
			i = ($target.title || $target.name) + "(#" + String(data.target).substr(0, 5) + ")";
			notice(i + L['friendAddRes_' + (data.res ? 'ok' : 'no')]);
			if (data.res) {
				$data.friends[data.target] = $target.title || $target.name;
				$data._friends[data.target] = { server: $data.server };
				updateCommunity();
			}
			break;
		case 'friendEdit':
			$data.friends = data.friends;
			updateCommunity();
			break;
		case 'starting':
			// 1주년 창은 보상 받기·바꾸기가 box를 바꾸므로 게임이 시작되면 닫는다 (게임이 끝날 때 게임 서버가 box를 덮어씀)
			// 미니게임도 닫음 (미로의 방향키·WASD가 게임 중 키 입력을 가로채지 않게)
			if (EVENT_ACTIVE_1ST || EVENT_ACTIVE_XMAS || EVENT_ACTIVE_WINTER || EVENT_NONE || $data._eventPanel) {
				$stage.dialog.exchangeWorkshop.hide();
				$stage.dialog.winterStall.hide();
			}
			delete $data._img; // 아이엠 그라운드 이름표
			loading(L['gameLoading']);
			break;
		case 'crazyIntro':
			crazyShowIntro(data);
			break;
		case 'crazyRoundEnd':
			crazyShowRoundEnd(data);
			break;
		case 'roundReady':
			crazyHideOverlay();
			$('.game-user-ko').removeClass('game-user-ko');
			$('.survival-ko').removeClass('survival-ko');
			$('.survival-ko-score').removeClass('survival-ko-score');
			initItemUI();
			$data.mission = null;
			chaosResetVisual();
			route("roundReady", data);
			break;
		case 'turnStart':
			route("turnStart", data);
			if ($data._chaosHideTurn) chaosHideCurrentTurn();
			break;
		case 'turnError':
			turnError(data.code, data.value);
			break;
		case 'turnHint':
			route("turnHint", data);
			break;
		case 'turnEnd':
			data.score = Number(data.score);
			data.bonus = Number(data.bonus);
			if ($data.room) {
				$data._tid = data.target || $data.room.game.seq[$data.room.game.turn];
				// 카오스 플러스 차례 숨기기: 규칙의 turnEnd가 .game-user-current로 카드를 찾으므로 되돌려 둠 (같은 작업 안에서 지워져 화면에는 안 보임)
				chaosRestoreCurrentTurn();
				if ($data._tid) {
					if ($data._tid.robot) $data._tid = $data._tid.id;
					turnEnd($data._tid, data);
				}
				if (data.baby) {
					playSound('success');
				}
			}
			break;
		case 'survivalKO':
			// 서바이벌 모드: 중도 퇴장으로 인한 KO 처리
			var koTarget = data.target;
			if (data.reason === 'leave') {
				// 떠난 플레이어는 카드를 즉시 제거하고, 이후 updateRoom 재렌더에서도 스킵
				if (!$data._survivalLeftPlayers) $data._survivalLeftPlayers = {};
				$data._survivalLeftPlayers[koTarget] = true;
				$('#game-user-' + koTarget).remove();
			} else {
				applySurvivalKODisplay(koTarget);
			}

			var koUser = $data.users[koTarget] || $data.robots[koTarget];
			if (koUser && koUser.game) {
				koUser.game.alive = false;
				koUser.game.score = 0;
			}
			playSound('KO');
			playSound('timeout');
			break;
		case 'xrgSync':
			if ($lib.Rhythm && $lib.Rhythm.onSync) $lib.Rhythm.onSync(data);
			if ($lib.Rtype && $lib.Rtype.onSync) $lib.Rtype.onSync(data);
			break;
		case 'raingameWord':
			if ($lib.Raingame && $lib.Raingame.onWord) $lib.Raingame.onWord(data);
			break;
		case 'pqAnswer':
			// 그림퀴즈: 그리는 사람에게만 오는 정답. 바로 뒤에 오는 roundReady가 쓴다 (방 전체 roundReady에는 글자 수만큼의 ○만 옴)
			$data._pqSecret = data.answer;
			break;
		case 'typingMean':
			// 타자 대결: 내가 맞힌 단어를 뜻과 함께 단어 기록에 넣음 (서버가 사전을 찾은 뒤 나에게만 보냄, 없는 단어는 뜻 없이)
			if ($data.room) pushHistory(data.value, data.mean || "", data.theme, data.wc);
			break;
		case 'wordstackAtk':
			if ($lib.Wordstack && $lib.Wordstack.onAtk) $lib.Wordstack.onAtk(data);
			break;
		case 'shukMove':
			if ($lib.Shuk && $lib.Shuk.shukMove) $lib.Shuk.shukMove(data);
			break;
		case 'wordgatherResult':
			if ($lib.Wordgather && $lib.Wordgather.onResult) $lib.Wordgather.onResult(data);
			break;
		// 아이엠 그라운드 (rule_imground.js)
		case 'imgPick':
			$lib.Imground.onPick(data);
			break;
		case 'imgTurn':
			$lib.Imground.onTurn(data);
			break;
		case 'imgOk':
			$lib.Imground.onOk(data);
			break;
		case 'imgNick':
			$lib.Imground.onNick(data);
			break;
		case 'imgError':
			$lib.Imground.onError(data);
			break;
		case 'imgFail':
			$lib.Imground.onFail(data);
			break;
		case 'roundEnd':
			// 리듬 게임/리듬 타이퍼: 인원 이탈 등으로 서버가 turnEnd 없이 바로 roundEnd하면
			// 키 입력 가로채기/채팅창 점유와 곡 재생이 다음 게임까지 남으므로 여기서 마저 정리 (정상 종료면 이미 끝나 있어 아무것도 안 함)
			chaosResetVisual();
			crazyHideOverlay();
			var xrgCut = !!($lib.Rhythm && $lib.Rhythm.finish());
			if ($lib.Rtype && $lib.Rtype.finish()) xrgCut = true;
			if (xrgCut) stopBGM();
			imgClearTimers(); // 아이엠 그라운드 남은 박 소리
			for (i in data.users) {
				if (data.users[i] && data.users[i].robot) {
					$data.robots[i] = data.users[i];
					continue;
				}
				$data.setUser(i, data.users[i]);
			}
			/*if($data.guest){
				$stage.menu.exit.trigger('click');
				alert(L['guestExit']);
			}*/
			// 서바이벌 모드: roundEnd 후 KO 상태 복원
			if ($data.room && $data.room.opts && $data.room.opts.survival) {
				for (i in data.users) {
					if (data.users[i] && data.users[i].game && data.users[i].game.alive === false) {
						applySurvivalKODisplay(i);
					}
				}
				for (i in $data.robots) {
					if ($data.robots[i] && $data.robots[i].game && $data.robots[i].game.alive === false) {
						applySurvivalKODisplay(i);
					}
				}
			}
			// 라운드 종료 시 아이템 큐 방지
			$('.ItemButton').addClass('item-disabled').css({'filter': 'grayscale(100%)', 'opacity': '0.5', 'cursor': 'not-allowed'}).removeClass('item-available item-queued');
			$data.pendingItem = null;
			$data._resultRank = data.ranks;
			// 코옵 마지막 문제의 pushDisplay 애니메이션이 아직 끝나지 않았으면, 그게 끝날 때까지
			// "성공!" 결과 화면 표시를 미룬다(완료 콜백이 오면 그때 roundEnd를 실행함).
			if ($data._coopFinalAnimPending) {
				$data._pendingCoopRoundEnd = { result: data.result, data: data.data };
			} else {
				roundEnd(data.result, data.data);
			}
			break;
		case 'draw':
			// Picture Quiz drawing sync
			if ($lib.Picture && $lib.Picture.handleDraw) {
				$lib.Picture.handleDraw(data);
			}
			break;
		case 'clear':
			if ($lib.Picture && $lib.Picture.handleClear) {
				$lib.Picture.handleClear(data);
			}
			break;
		case 'undo':
			if ($lib.Picture && $lib.Picture.handleUndo) {
				$lib.Picture.handleUndo(data);
			}
			break;
		case 'fill':
			if ($lib.Picture && $lib.Picture.handleFill) {
				$lib.Picture.handleFill(data);
			}
			break;
		case 'kickVote':
			$data._kickTarget = $data.users[data.target];
			if ($data.id != data.target && $data.id != $data.room.master) {
				kickVoting(data.target);
			}
			notice(($data._kickTarget.profile.title || $data._kickTarget.profile.name) + L['kickVoting']);
			break;
		case 'afkWarn':
			afkWarning(data.duration || 30);
			break;
		case 'kickDeny':
			notice(getKickText($data._kickTarget.profile, data));
			break;
		case 'invited':
			if ($data.opts.di) {
				send('inviteRes', { from: data.from, res: false });
			} else {
				showConfirm(data.from + L['invited'], function (res) {
					send('inviteRes', { from: data.from, res: res });
				});
			}
			break;
		case 'inviteNo':
			$target = $data.users[data.target];
			notice(($target.profile.title || $target.profile.name) + L['inviteDenied']);
			break;
		case 'okg':
			if ($data._playTime > data.time) {
				notice(L['okgExpired']);
			} else if ($data._okg != data.count) notice(L['okgNotice'] + " (" + L['okgCurrent'] + data.count + ")");
			$data._playTime = data.time;
			$data._okg = data.count;
			break;
		case 'obtain':
			queueObtain(data);
			// notice(L['obtained'] + ": " + iName(data.key) + " x" + data.q);
			break;
		case 'expired':
			for (i in data.list) {
				notice(iName(data.list[i]) + L['hasExpired']);
			}
			break;
		case 'blocked':
			notice(L['blocked']);
			break;
		case 'test':
			if ($data._test = !$data._test) {
				$data._testt = addInterval(function () {
					if ($stage.talk.val() != $data._ttv) {
						send('test', { ev: "c", v: $stage.talk.val() }, true);
						$data._ttv = $stage.talk.val();
					}
				}, 100);
				document.onkeydown = function (e) {
					send('test', { ev: "d", c: e.keyCode }, true);
				};
				document.onkeyup = function (e) {
					send('test', { ev: "u", c: e.keyCode }, true);
				};
			} else {
				clearInterval($data._testt);
				document.onkeydown = undefined;
				document.onkeyup = undefined;
			}
			break;
		case 'error':
			i = data.message || "";
			if (data.code == 401) {
				/* 로그인
				$.cookie('preprev', location.href);
				location.href = "/login?desc=login_kkutu"; */
			} else if (data.code == 403) {
				loading();
			} else if (data.code == 406) {
				if ($stage.dialog.quick.is(':visible')) {
					$data._preQuick = false;
					break;
				}
			} else if (data.code == 409) {
				i = L['server_' + i];
			} else if (data.code == 416) {
				// 게임 중
				showConfirm(L['error_' + data.code], function (res) {
					if (res) {
						stopBGM();
						$data._spectate = true;
						$data._gaming = true;
						send('enter', { id: data.target, password: $data._pw, spectate: true }, true);
					}
				});
				return;
			} else if (data.code == 420) {
				// 게스트 접속 차단
				showConfirm(L['error_420'], function (res) {
					if (res) {
						location.href = "/login?desc=login_kkutu";
					}
				});
				return;
			} else if (data.code == 413) {
				$stage.dialog.room.hide();
				$stage.menu.setRoom.trigger('click');
			} else if (data.code == 429) {
				playBGM('lobby');
			} else if (data.code == 430) {
				$data.setRoom(data.message, null);
				if ($stage.dialog.quick.is(':visible')) {
					$data._preQuick = false;
					break;
				}
			} else if (data.code == 431 || data.code == 432 || data.code == 433) {
				$stage.dialog.room.show();
			} else if (data.code == 444) {
				i = data.message;
				if (i.indexOf("생년월일") != -1) {
					showAlert(L['birthdate_invalid_game_block']);
					break;
				}
				/* Enhanced User Block System [S] */
				$data._bannedClose = true;
				var block444 = (data.blockedUntil && !isForeverBlock(data.blockedUntil)) ? (function() {
					var d = new Date(parseInt(data.blockedUntil));
					return "\n제한 기한: " + d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " +
						d.getDate() + "일 " + d.getHours() + "시 " + d.getMinutes() + "분까지";
				})() : "\n제한 기한: 영구 제한";
				showAlert("[#444] " + L['error_444'] + i + block444);
				break;
			} else if (data.code == 446) {
				i = data.reasonBlocked;
				$data._bannedClose = true;
				var block446 = (data.ipBlockedUntil && !isForeverBlock(data.ipBlockedUntil)) ? (function() {
					var d = new Date(parseInt(data.ipBlockedUntil));
					return "\n제한 기한: " + d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " +
						d.getDate() + "일 " + d.getHours() + "시 " + d.getMinutes() + "분까지";
				})() : "\n제한 기한: 영구 제한";
				showAlert("[#446] " + L['error_446'] + i + block446);
				break;
				/* Enhanced User Block System [E] */
			} else if (data.code == 410) {
				if (i) {
					$data._bannedClose = true;
					var msg410 = "[#410] " + L['error_410'] + "\n차단 사유: " + i;
					if (data.blockedUntil && !isForeverBlock(data.blockedUntil)) {
						var bu410 = new Date(parseInt(data.blockedUntil));
						msg410 += "\n제한 기한: " + bu410.getFullYear() + "년 " + (bu410.getMonth() + 1) + "월 " +
							bu410.getDate() + "일 " + bu410.getHours() + "시 " + bu410.getMinutes() + "분까지";
					} else {
						msg410 += "\n제한 기한: 영구 제한";
					}
					showAlert(msg410);
					break;
				}
			} else if (data.code === 447) {
				showAlert(L['security_bot_check_fail']);
				break;
			} else if (data.code == 470 || data.code == 471) {
				$data.place = 0;
				$data.room = null;
				updateUI();
				playBGM('lobby');
			}
			showAlert("[#" + data.code + "] " + L['error_' + data.code] + i);
			break;
		case 'item-given':
			$data.myItems[data.itemType] = data.count;
			updateItemUI();
			break;
		case 'item-queued':
			showPlayerPendingItem(data.playerId, data.itemType);
			break;
		case 'item-dequeued':
			hidePlayerPendingItem(data.playerId);
			break;
		case 'item-used':
			hidePlayerPendingItem(data.playerId);
			if (data.playerId === $data.id) {
				$data.myItems[data.itemType] = Math.max(0, ($data.myItems[data.itemType] || 1) - 1);
				$data.pendingItem = null;
				updateItemUI();
			}
			break;
		case 'chaos-notice':
			if (data.code === 'chaosShuffle' && data.seq && $data.room && $data.room.game) {
				$data.room.game.seq = data.seq;
				var $gameBody = $(".GameBox .game-body");
				for (var _csi = 0; _csi < data.seq.length; _csi++) {
					var $csel = $("#game-user-" + data.seq[_csi]);
					if ($csel.length) $gameBody.append($csel);
				}
				if (data.teams) {
					for (var _tid in data.teams) {
						var _nt = data.teams[_tid];
						$("#game-user-" + _tid + " .game-user-score")
							.removeClass("team-1 team-2 team-3 team-4 team-5 team-6")
							.toggleClass("team-" + _nt, _nt > 0);
					}
				}
			}
			// 카오스 플러스 시각 효과 토글 (서바이벌의 점수 가리기는 ...Dmg 코드)
			var _cv = /^chaos(HideScore|HideTurn)(On|Off)/.exec(data.code);
			if (_cv) {
				if (_cv[1] === 'HideScore') setChaosHideScore(_cv[2] === 'On');
				else $data._chaosHideTurn = (_cv[2] === 'On');
			}
			// 카오스 플러스 힐/딜: 서버가 보낸 생존자 HP로 갱신
			if (data.hp) {
				for (var _hid in data.hp) {
					var _hu = $data.users[_hid] || $data.robots[_hid];
					if (_hu && _hu.game) _hu.game.score = data.hp[_hid];
					updateScore(_hid, data.hp[_hid]);
				}
			}
			var _chaosBody = L[data.code + 'Body'];
			if (data.arg !== undefined && _chaosBody) _chaosBody = _chaosBody.replace('{0}', data.arg);
			notice(_chaosBody, L[data.code]);
			break;
		case 'lateJoinAsk':
			// 게임 중 참여 방 입장: [참여] → 관전으로 들어간 뒤 참여 / [관전] → 관전만 / 닫기 → 입장하지 않음
			(function (target, queue) {
				var enterAs = function (join) {
					$stage.dialog.lateJoin.hide();
					stopBGM();
					$data._spectate = true;
					$data._gaming = true;
					send('enter', { id: target, password: $data._pw, spectate: true, lateJoin: join }, true);
				};
				$stage.dialog.lateJoinText.html(escapeContent(L[queue ? 'lateJoinAskQueue' : 'lateJoinAsk']).replace(/\n/g, '<br>'));
				$stage.dialog.lateJoinOK.off('click').on('click', function () { enterAs(true); });
				$stage.dialog.lateJoinSpectate.off('click').on('click', function () { enterAs(false); });
				showDialog($stage.dialog.lateJoin);
			})(data.target, data.queue);
			break;
		case 'lateJoinQueued':
		case 'lateJoinClosed':
			notice(L[data.type]);
			break;
		case 'lateJoin':
			// 누군가 게임 중 참여: seq를 갱신하고 카드를 다시 그린다 (인원에 따라 카드 레이아웃이 바뀔 수 있음).
			// 기존 카드는 떼어 두었다가 그대로 끼워 넣어 점수·현재 차례 강조·아이템 대기 표시를 보존한다
			if ($data.room && $data.room.game && data.seq) {
				var $ljOld = {}, ljGoals = {}, ljId;
				$(".GameBox .game-body").children("[id^='game-user-']").each(function () {
					ljId = this.id.slice(10);
					if ($data["_s" + ljId]) ljGoals[ljId] = $data["_s" + ljId].goal;
					$ljOld[this.id] = $(this).detach();
				});
				$data.room.game.seq = data.seq;
				if (data.id == $data.id) $data._spectate = false;
				// 되살린 점수를 저장해 둔다: 앞서 온 'user'(setForm)는 점수 복원 전 값(0)이라, 카드를 다시 그리거나 getScore를 쓰면 0으로 돌아갔음
				if ($data.users[data.id] && $data.users[data.id].game) $data.users[data.id].game.score = data.score || 0;
				updateRoom(true);
				for (var ljKey in $ljOld) {
					var $ljNew = $("#" + ljKey);
					if ($ljNew.length) $ljNew.replaceWith($ljOld[ljKey]);
				}
				for (ljId in ljGoals) updateScore(ljId, ljGoals[ljId]);
				updateScore(data.id, data.score || 0);
				var ljUser = $data.users[data.id];
				notice(L['lateJoinNotice'].replace("{0}", ljUser ? getDisplayName(ljUser) : data.id));
			}
			break;
		default:
			break;
	}
	if ($data._record) recordEvent(data);

	function recaptchaCallback(response) {
		ws.send(JSON.stringify({ type: 'recaptcha', token: response }));
	}
}
function welcome() {
	playBGM('lobby');
	if (NK.active) NK.loadDone();
	$("#Intro").animate({ 'opacity': 1 }, 1000).animate({ 'opacity': 0 }, 1000);
	$("#intro-text").text(L['welcome']);
	addTimeout(function () {
		$("#Intro").hide();
	}, 2000);

}

/* Item Mode */
var ITEM_SLOTS = {
	skip: { slot: 1, nameKey: 'itemSkip', icon: 'fa-forward' },
	reverse: { slot: 2, nameKey: 'itemReverse', icon: 'fa-exchange' },
	pass: { slot: 3, nameKey: 'itemPass', icon: 'fa-hand-stop-o' },
	random: { slot: 4, nameKey: 'itemRandom', icon: 'fa-random' },
	linkChange: { slot: 5, nameKey: null, icon: null }
};
function getItemTypeBySlot(slot) {
	for (var type in ITEM_SLOTS) {
		if (ITEM_SLOTS[type].slot === slot) return type;
	}
	return null;
}
function getItemName(itemType) {
	if (itemType === 'linkChange') {
		return $data.linkChangeItemName || L['itemLinkChange'];
	}
	var info = ITEM_SLOTS[itemType];
	return info && info.nameKey ? L[info.nameKey] : '';
}
function getPlayerCard(playerId) {
	return $('#game-user-' + playerId);
}
function initItemUI() {
	$data.myItems = {};
	$data.pendingItem = null;
	$('.ItemButton').removeClass('item-queued');
	$('.ItemOverlay, .MobileItemOverlay').removeClass('visible hiding');
	if (!$data.room || !$data.room.opts || !$data.room.opts.item) {
		$('.ItemBar').hide();
		return;
	}
	var r = RULE[MODE[$data.room.mode]];
	// linkChange 아이콘/이름 설정 (classic 전용)
	if (r && r.rule === 'Classic') {
		var opts = $data.room.opts;
		if (opts.middle || opts.random) {
			$data.linkChangeItemName = L['itemLinkEnd'];
			ITEM_SLOTS.linkChange.nameKey = 'itemLinkEnd';
			ITEM_SLOTS.linkChange.icon = 'fa-long-arrow-right';
		} else {
			$data.linkChangeItemName = L['itemLinkMiddle'];
			ITEM_SLOTS.linkChange.nameKey = 'itemLinkMiddle';
			ITEM_SLOTS.linkChange.icon = 'fa-compress';
		}
	}
	$('.ItemButton').each(function () {
		var slot = $(this).data('slot');
		var itemType = getItemTypeBySlot(slot);
		if (!itemType) { $(this).hide(); return; }
		var info = ITEM_SLOTS[itemType];
		// classic 아닌 모드에서 linkChange 숨김
		if (itemType === 'linkChange' && (!r || r.rule !== 'Classic')) {
			$(this).hide();
			return;
		}
		$(this).show();
		$(this).find('.ItemIcon').attr('class', 'fa ItemIcon ' + info.icon);
		$(this).find('.ItemName').text(info.nameKey ? L[info.nameKey] : '');
		$(this).find('.ItemCount').text('0');

		var descKey = (itemType === 'linkChange') ? (ITEM_SLOTS.linkChange.nameKey + 'Desc') : (info.nameKey + 'Desc');
		$(this).attr('data-tooltip', L[descKey] || '');

		$(this).removeAttr('disabled').addClass('item-disabled').css({'filter': 'grayscale(100%)', 'opacity': '0.5', 'cursor': 'not-allowed'}).removeClass('item-available item-queued');
		$data.myItems[itemType] = 0;
	});
	$('.ItemBar').show();
}
function updateItemUI() {
	if (!$data.room || !$data.room.opts || !$data.room.opts.item) return;
	$('.ItemButton').each(function () {
		var slot = $(this).data('slot');
		var itemType = getItemTypeBySlot(slot);
		if (!itemType) return;
		var count = $data.myItems[itemType] || 0;
		$(this).find('.ItemCount').text(count);
		$(this).removeClass('item-available item-queued item-disabled').css({'filter': '', 'opacity': '', 'cursor': ''});
		if ($data.pendingItem === itemType) {
			$(this).addClass('item-queued');
		} else if (count > 0) {
			$(this).addClass('item-available');
		} else {
			$(this).addClass('item-disabled').css({'filter': 'grayscale(100%)', 'opacity': '0.5', 'cursor': 'not-allowed'});
		}
	});
}

function useItemSlot(slot) {
	var $btn = $('.ItemButton[data-slot=' + slot + ']');
	if (!$btn.length || $btn.hasClass('item-disabled')) return;
	$btn.trigger('click');
}
function showPlayerPendingItem(playerId, itemType) {
	var $card = getPlayerCard(playerId);
	var $overlay = $card.find('.ItemOverlay, .MobileItemOverlay');
	if (!$overlay.length) {
		// 오버레이가 없으면 동적 생성
		var cls = mobile ? 'MobileItemOverlay' : 'ItemOverlay';
		$overlay = $('<div>').addClass(cls);
		$card.append($overlay);
	}
	$overlay.text(getItemName(itemType));
	$overlay.removeClass('hiding').show();
	requestAnimationFrame(function () { $overlay.addClass('visible'); });
}
function hidePlayerPendingItem(playerId) {
	var $card = getPlayerCard(playerId);
	var $overlay = $card.find('.ItemOverlay, .MobileItemOverlay');
	$overlay.addClass('hiding').removeClass('visible');
	setTimeout(function () { $overlay.removeClass('hiding'); }, 150);
}
function getKickText(profile, vote) {
	var vv = L['agree'] + " " + vote.Y + ", " + L['disagree'] + " " + vote.N + L['kickCon'];
	if (vote.Y >= vote.N) {
		vv += (profile.title || profile.name) + L['kicked'];
	} else {
		vv += (profile.title || profile.name) + L['kickDenied'];
	}
	return vv;
}
function runCommand(cmd) {
	var i, c, CMD = {
		'/ㄱ': L['cmd_r'],
		'/청소': L['cmd_cls'],
		'/ㄹ': L['cmd_f'],
		'/ㄷ': L['cmd_e'],
		'/ㄷㄷ': L['cmd_ee'],
		'/무시': L['cmd_wb'],
		'/차단': L['cmd_shut'],
		'/id': L['cmd_id'],
		'/친추': L['cmd_fa'],
		'/신고': L['cmd_report'],
		'/사전': L['cmd_dict'],
		'/팁': L['cmd_tip'],
		'/랜덤팁': L['cmd_randomtip']
	};

	switch (cmd[0].toLowerCase()) {
		case "/ㄱ":
		case "/r":
			if ($data.room) {
				if ($data.room.master == $data.id) $stage.menu.start.trigger('click');
				else $stage.menu.ready.trigger('click');
			}
			break;
		case "/청소":
		case "/cls":
			clearChat();
			break;
		case "/ㄹ":
		case "/f":
			showDialog($stage.dialog.chatLog);
			$stage.chatLog.scrollTop(999999999);
			break;
		case "/귓":
		case "/ㄷ":
		case "/e":
			sendWhisper(cmd[1], cmd.slice(2).join(' '));
			break;
		case "/답":
		case "/ㄷㄷ":
		case "/ee":
			if ($data._recentFrom) {
				sendWhisper($data._recentFrom, cmd.slice(1).join(' '));
			} else {
				notice(L['error_425']);
			}
			break;
		case "/무시":
		case "/wb":
			toggleWhisperBlock(cmd[1]);
			break;
		case "/차단":
		case "/shut":
			toggleShutBlock(cmd.slice(1).join(' '));
			break;
		case "/id":
			if (cmd[1]) {
				c = 0;
				cmd[1] = cmd.slice(1).join(' ');
				for (i in $data.users) {
					if (($data.users[i].profile.title || $data.users[i].profile.name) == cmd[1]) {
						notice("[" + (++c) + "] " + i);
					}
				}
				if (!c) notice(L['error_405']);
			} else {
				notice(L['myId'] + $data.id);
			}
			break;
		case "/친추":
		case "/ㅊㅊ":
		case "/cc":
			if (cmd[1]) {
				var targetName = cmd.slice(1).join(' ');
				var targetId = null;
				for (i in $data.users) {
					var u = $data.users[i];
					if (i == targetName || (u.profile.title || u.profile.name) == targetName) {
						targetId = i;
						break;
					}
				}
				if (targetId) {
					if (targetId == $data.id) {
						notice(L['error_449']);
					} else {
						send('friendAdd', { target: targetId }, true);
						notice(L['cmd_fa_sent'] + targetName);
					}
				} else {
					notice(L['error_405']);
				}
			} else {
				notice(L['cmd_fa']);
			}
			break;
		case "/신고":
		case "/ㅅㄱ":
		case "/report":
			if (cmd[1]) {
				var reportTargetName = cmd.slice(1).join(' ');
				var reportTargetId = null;
				for (i in $data.users) {
					var ru = $data.users[i];
					if (i == reportTargetName || (ru.profile.title || ru.profile.name) == reportTargetName) {
						reportTargetId = i;
						break;
					}
				}
				if (reportTargetId) {
					openReportDialog(reportTargetId);
				} else {
					notice(L['error_405']);
				}
			} else {
				notice(L['cmd_report']);
			}
			break;
		case "/사전":
		case "/ㅅㅈ":
		case "/dict":
			if (cmd[1]) {
				var word = cmd.slice(1).join(' ');
				tryDict(word, function (res) {
					if (res.error) {
						notice(L['cmd_dict_not_found']);
					} else {
						var themes = [];
						if (res.theme) {
							res.theme.split(',').forEach(function (t) {
								if (t && t !== '0') {
									var name = L['theme_' + t];
									if (name && themes.indexOf(name) === -1) themes.push(name);
								}
							});
						}
						var prefix = themes.length > 0 ? '주제: ' + themes.join(', ') + ' / 뜻: ' : '';
						var mean = (res.mean || "").replace(/＂[0-9]+＂/g, " ").replace(/［[0-9]+］/g, " ").replace(/（[0-9]+）/g, " ").trim();
						if ((prefix + mean).length > 200) mean = mean.substr(0, 200 - prefix.length) + "...";
						notice(prefix + mean, res.word);
					}
				});
			} else {
				notice(L['cmd_dict']);
			}
			break;
		case "/tip":
		case "/팁":
		case "/ㅌ":
		
			var _tips = L.tips || [];
			if (_tips.length) {
				var _tipN = Math.min(Math.max(parseInt(cmd[1]) || 1, 1), _tips.length);
				var _tipNum = String(_tipN).padStart(2, '0');
				var _tipTot = String(_tips.length).padStart(2, '0');
				notice("[" + _tipNum + "/" + _tipTot + "] " + _tips[_tipN - 1], "TIP");
			}
			break;
		case "/randomtip":
		case "/랜덤팁":
		case "/ㄹㄷㅌ":
			var _rtips = L.tips || [];
			if (_rtips.length) {
				var _rCount = Math.min(Math.max(parseInt(cmd[1]) || 1, 1), _rtips.length);
				var _rTot = String(_rtips.length).padStart(2, '0');
				var _rIdx = _rtips.map(function (_, i) { return i; });
				for (var _rk = _rIdx.length - 1; _rk > 0; _rk--) {
					var _rj = Math.floor(Math.random() * (_rk + 1));
					var _rt = _rIdx[_rk]; _rIdx[_rk] = _rIdx[_rj]; _rIdx[_rj] = _rt;
				}
				_rIdx.slice(0, _rCount).forEach(function (idx) {
					var _n = String(idx + 1).padStart(2, '0');
					notice("[" + _n + "/" + _rTot + "] " + _rtips[idx], "TIP");
				});
			}
			break;
		case "/1":
		case "/2":
		case "/3":
		case "/4":
		case "/5":
			if ($data.room && $data.room.gaming && $data.room.opts && $data.room.opts.item) {
				useItemSlot(parseInt(cmd[0].charAt(1)));
			}
			break;
		default:
			for (i in CMD) notice(CMD[i], i);
			break;
	}
}
function sendWhisper(target, text) {
	if (text.length) {
		$data._whisper = target;
		send('talk', { whisper: target, value: text }, true);
		chat({ title: "→" + target }, text, true);
	}
}
function toggleWhisperBlock(target) {
	if ($data._wblock.hasOwnProperty(target)) {
		delete $data._wblock[target];
		notice(L['wnblocked'].replace('{V1}', target));
	} else {
		$data._wblock[target] = true;
		notice(L['wblocked'].replace('{V1}', target));
	}
}
function toggleShutBlock(target) {
	if ($data._shut.hasOwnProperty(target)) {
		delete $data._shut[target];
		notice(L['userNShut'].replace('{V1}', target));
	} else {
		$data._shut[target] = true;
		notice(L['userShut'].replace('{V1}', target));
	}
}
function tryDict(text, callback) {
	// 자모(ㄱ~ㅎ, ㅏ~ㅣ)로 된 단어도 한국어로 찾음
	var text = text.replace(/[^\sa-zA-Zㄱ-ㆎ0-9가-힣ぁ-んァ-ヶ]/g, "");
	var lang = text.match(/[ㄱ-ㆎ가-힣]/) ? 'ko' : (text.match(/[ぁ-んァ-ヶ]/) ? 'ja' : 'en');

	if (text.length < 1) return callback({ error: 404 });
	$.get("/dict/" + text + "?lang=" + lang, callback);
}
function processRoom(data) {
	var i, j, key, o;

	data.myRoom = ($data.place == data.room.id) || (data.target == $data.id);
	if (data.myRoom) {
		$target = $data.users[data.target];
		if (data.kickVote) {
			notice(getKickText($target.profile, data.kickVote));
			if ($target.id == data.id) showAlert(L['hasKicked']);
		}
		if (data.room.players.indexOf($data.id) == -1) {
			if ($data.room) {
				if ($data.room.gaming) {
					stopAllSounds();
					$data.practicing = false;
					$data._gaming = false;
					$stage.box.room.height(360);
					playBGM('lobby');
				}
				clearBoard();
			}
			$data.users[$data.id].game.ready = false;
			$data.users[$data.id].game.team = 0;
			$data.users[$data.id].game.form = "J";
			$stage.menu.spectate.removeClass("toggled");
			$stage.menu.ready.removeClass("toggled");
			$data.room = null;
			$data.robots = {};
			clearTimeout($data._jamsu);
			delete $data._jamsu;
			$data.resulting = false;
			$data._players = null;
			$data._master = null;
			$data.place = 0;
			if (data.room.practice) {
				delete $data.users[0];
				$data.room = $data._room;
				$data.place = $data._place;
				$data.master = $data.__master;
				$data._players = $data.__players;
				delete $data._room;
			}
		} else {
			if (data.room.practice && !$data.practicing) {
				$data.practicing = true;
				$data._room = $data.room;
				$data._place = $data.place;
				$data.__master = $data.master;
				$data.__players = $data._players;
			}
			if ($data.room) {
				$data._players = $data.room.players.toString();
				$data._master = $data.room.master;
				$data._rTitle = $data.room.title;
				$data._rMode = getOptions($data.room.mode, $data.room.opts, true);
				$data._rLimit = $data.room.limit;
				$data._rRound = $data.room.round;
				$data._injpick = $data.room.opts.injpick;
				$data._songpick = $data.room.opts.songpick || "";

				// Set Linking Method Dropdown
				var linkVal = 'std';
				if ($data.room.opts.middle) linkVal = 'mid';
				else if ($data.room.opts.first) linkVal = 'fir';
				else if ($data.room.opts.random) linkVal = 'ran';
				$("#room-link-method").val(linkVal);
			}
			$data.room = data.room;
			$data.place = $data.room.id;
			$data.master = $data.room.master == $data.id;
			// 게임 중일 때 spec 데이터로 플레이어 점수 동기화 (서바이벌 HP 포함)
			// spec[id]는 구버전(숫자=점수) 또는 신버전({score, alive}) 모두 처리
			if (data.spec && data.room.gaming) {
				for (i in data.spec) {
					if (!$data.users[i] || !$data.users[i].game) continue;
					var _sv = data.spec[i];
					if (_sv !== null && typeof _sv === 'object') {
						$data.users[i].game.score = _sv.score;
						// 서바이벌: alive를 동기화해야 관전자/뒤늦은 진입자가 KO 상태를 볼 수 있고,
						// 다음 판에 stale alive=false가 남아 KO 라벨이 다시 그려지는 문제도 막힘
						$data.users[i].game.alive = (_sv.alive !== false);
					} else {
						$data.users[i].game.score = _sv;
					}
				}
			}
			if (data.spec && data.target == $data.id) {
				$stage.game.here.css('top', '');
				if (!$data._spectate) {
					$data._spectate = true;
					clearBoard();
					drawRound();
				}
				// 아이템전: 관전자 입장 시 기존 대기 상태 복원
				if (data.pendingItems) {
					for (var pid in data.pendingItems) {
						showPlayerPendingItem(pid, data.pendingItems[pid].itemType);
					}
				}
				if (data.boards) {
					// 십자말풀이 처리
					$data.selectedRound = 1;
					for (i in data.prisoners) {
						key = i.split(',');
						for (j in data.boards[key[0]]) {
							o = data.boards[key[0]][j];
							if (o[0] == key[1] && o[1] == key[2] && o[2] == key[3]) {
								o[4] = data.prisoners[i];
								break;
							}
						}
					}
					$lib.Crossword.roundReady(data, true);
					$lib.Crossword.turnStart(data, true);
				}
				if (data.board) {
					// board/owners 필드는 Flip과 초성 땅따먹기가 같은 모양을 쓰므로 실제 모드로 구분해서 라우팅
					var specRule = RULE[MODE[data.room.mode]];
					if (specRule && specRule.rule === 'Landgrab') {
						$lib.Landgrab.roundReady(data, true);
						if (typeof data.roundTime === 'number') {
							$lib.Landgrab.turnStart({ roundTime: data.roundTime });
						}
					} else if (specRule && specRule.rule === 'Flip') {
						$lib.Flip.roundReady(data, true);
						if (typeof data.roundTime === 'number') {
							$lib.Flip.turnStart({ roundTime: data.roundTime });
						}
					} else if (specRule && specRule.rule === 'Center') {
						$lib.Center.roundReady(data, true);
						if (typeof data.roundTime === 'number') {
							$lib.Center.turnStart({ roundTime: data.roundTime });
						}
					}
				}
				if (data.sudoku) {
					$data.selectedRound = 1;
					$lib.Sudoku.roundReady({}, true);
					$lib.Sudoku.turnStart(data.sudoku);
				}
				if (data.rhythm) {
					$lib.Rhythm.roundReady(data.rhythm, true);
					if (data.rhythm.startAt) $lib.Rhythm.turnStart({ startAt: data.rhythm.startAt, now: data.rhythm.now });
				}
				if (data.rtype) {
					$lib.Rtype.roundReady(data.rtype, true);
					if (data.rtype.startAt) $lib.Rtype.turnStart({ startAt: data.rtype.startAt, now: data.rtype.now });
				}
				if (data.condition) {
					$lib.Wordcollect.roundReady(data, true);
					$data._maps = data.words || [];
					$lib.Wordcollect.drawMaps();
					if (typeof data.roundTime === 'number') {
						$lib.Wordcollect.turnStart({ roundTime: data.roundTime });
					}
				}
				if (data.wordgather) {
					$lib.Wordgather.restore(data.wordgather);
				}
				// 그 밖의 모드: 서버가 보관한 마지막 roundReady/turnStart를 그대로 재생해 라운드·제시어·미션·남은 시간을 보여줌
				if (data.specRound) {
					var replayRule = RULE[MODE[data.room.mode]];
					var replayLib = replayRule && $lib[replayRule.rule];
					if (replayLib && replayLib.roundReady) {
						replayLib.roundReady(data.specRound, true);
						if (typeof data.chain == 'number') $stage.game.chain.html($data.chain = data.chain);
						if (data.specTurn && replayLib.turnStart) replayLib.turnStart(data.specTurn);
					}
				}
			}
		}
		if (!data.modify && data.target == $data.id) forkChat();
	}
	if (data.target) {
		if ($data.users[data.target]) {
			if (data.room.players.indexOf(data.target) == -1) {
				$data.users[data.target].place = 0;
			} else {
				$data.users[data.target].place = data.room.id;
			}
		}
	}
	if (!data.room.practice) {
		if (data.room.players.length) {
			$data.setRoom(data.room.id, data.room);
			for (i in data.room.readies) {
				if (!$data.users[i]) continue;
				$data.users[i].game.ready = data.room.readies[i].r;
				$data.users[i].game.form = data.room.readies[i].f;
				$data.users[i].game.team = data.room.readies[i].t;
				$data.users[i].game.practice = data.room.readies[i].p;
			}
		} else {
			$data.setRoom(data.room.id, null);
		}
	}
	// 봇 데이터 실시간 동기화: room.players에서 봇 정보를 $data.robots에 반영
	if (data.myRoom && data.room.players) {
		for (i in data.room.players) {
			o = data.room.players[i];
			if (o && o.robot && o.id) {
				$data.robots[o.id] = o;
				// roundEnd에서 $data.users에 저장된 stale 봇 데이터 제거
				delete $data.users[o.id];
			}
		}
		// 프로필 다이얼로그가 봇을 표시 중이면 갱신
		if ($data._profiled && $data.robots[$data._profiled] && $stage.dialog.profile.is(':visible')) {
			requestProfile($data._profiled);
		}
	}
}
function getOnly() {
	return $data.place ? (($data.room && $data.room.gaming || $data.resulting) ? "for-gaming" : ($data.master ? "for-master" : "for-normal")) : "for-lobby";
}
function updateUI(myRoom, refresh) {
	/*
		myRoom이 undefined인 경우: 상점/결과 확인
		myRoom이 true/false인 경우: 그 외
	*/
	var only = getOnly();
	var i;

	if ($data._replay) {
		if (myRoom === undefined || myRoom) {
			replayStop();
		} else return;
	}
	if ($data._replay) return;
	if (only == "for-gaming" && !myRoom) return;
	if ($data.practicing) only = "for-gaming";

	$(".kkutu-menu button").not(".ItemButton").hide();
	$("#raingame-strategy").hide();
	for (i in $stage.box) $stage.box[i].hide();
	if (!mobile) $stage.box.me.show();
	// 신 UI는 패널 크기를 CSS 그리드로 정하므로 고정 크기를 넣지 않음
	if (NK.active) $stage.box.chat.show();
	else {
		$stage.box.chat.show().width(790).height(190);
		$stage.chat.height(120);
	}

	if (only == "for-lobby") {
		$data._ar_first = true;
		$stage.box.userList.show();
		if ($data._shop) {
			$stage.box.roomList.hide();
			$stage.box.shop.show();
			if (mobile) $stage.box.me.hide();
			else $stage.box.me.show();
		} else {
			$stage.box.me.show();
			$stage.box.roomList.show();
			$stage.box.shop.hide();
		}
		updateUserList(refresh || only != $data._only);
		updateRoomList(refresh || only != $data._only);
		updateMe();
		if ($data._jamsu) {
			clearTimeout($data._jamsu);
			delete $data._jamsu;
		}
	} else if (only == "for-master" || only == "for-normal") {
		$(".team-chosen").removeClass("team-chosen");
		if ($data.users[$data.id].game.ready || $data.users[$data.id].game.form == "S") {
			$stage.menu.ready.addClass("toggled");
			$(".team-selector").addClass("team-unable");
		} else {
			$stage.menu.ready.removeClass("toggled");
			$(".team-selector").removeClass("team-unable");
			$("#team-" + $data.users[$data.id].game.team).addClass("team-chosen");
			if ($data.opts.ar && $data._ar_first) {
				$stage.menu.ready.addClass("toggled");
				$stage.menu.ready.trigger('click');
				$data._ar_first = false;
			}
		}
		$data._shop = false;
		$stage.box.room.show();
		if (!NK.active) $stage.box.room.height(360);
		if (only == "for-master") if ($stage.dialog.inviteList.is(':visible')) updateUserList();
		updateRoom(false);
		updateMe();
	} else if (only == "for-gaming") {
		// 미니게임 창: 'starting'을 못 받는 중도 참여·관전 입장도 게임 화면이 되면 닫음
		if (EVENT_NONE) $stage.dialog.exchangeWorkshop.hide();
		if ($data._gAnim) {
			$stage.box.room.show();
			$data._gAnim = false;
		}
		$data._shop = false;
		$data._ar_first = true;
		$stage.box.me.hide();
		$stage.box.game.show();
		if (!NK.active) {
			$(".ChatBox").width(1000).height(140);
			$stage.chat.height(70);
		}
		updateRoom(true);
	}
	if (only !== 'for-gaming') {
		$('.ItemBar').hide();
	} else if (!$data.room || !$data.room.opts || !$data.room.opts.item) {
		$('.ItemBar').hide(); // Even if for-gaming, hide if no item mode
	}
	$data._only = only;
	setLocation($data.place);
	$(".kkutu-menu ." + only).not(".ItemBar").show();
	if (NK.active) NK.onState(only);
	if (mobile) {
		if (only == "for-lobby") {
			$("body").css("overflow-y", "auto");
		} else {
			$("body").css("overflow-y", "hidden");
			window.scrollTo(0, 0);
		}
	}
}
function animModified(cls) {
	$(cls).addClass("room-head-modified");
	addTimeout(function () { $(cls).removeClass("room-head-modified"); }, 3000);
}
function checkRoom(modify) {
	if (!$data._players) return;
	if (!$data.room) return;

	var OBJ = {} + '';
	var i, arr = $data._players.split(',');
	var lb = arr.length, la = $data.room.players.length;
	var u;

	for (i in arr) {
		if (arr[i] == OBJ) lb--;
	}
	for (i in $data.room.players) {
		if ($data.room.players[i].robot) la--;
	}
	if (modify) {
		for (i in arr) {
			if (arr[i] != OBJ) $data.users[arr[i]].game.ready = false;
		}
		notice(L['hasModified']);
	}
	if ($data._gaming != $data.room.gaming) {
		if ($data.room.gaming) {
			if (NK.active) NK.releaseGameLayout(); // 결과를 닫지 않고 바로 다음 게임이 시작돼도 지난 게임에서 잡아 둔 자리를 풂
			gameReady();
			$data._replay = false;
			startRecord($data.room.game.title);
		} else {
			if ($data._spectate) {
				$stage.dialog.resultSave.hide();
				$data._spectate = false;
				playBGM('lobby');
			} else {
				// 신 UI: 서버는 결과(roundEnd)보다 게임 끝 방 정보를 먼저 보내고, 곧이어 updateUI가 플레이어 카드를 비우므로 지금 판 자리를 잡아 둠
				if (NK.active) NK.holdGameLayout();
				// 크레이지 믹스는 리플레이가 첫 라운드 모드 하나로만 기록되어 저장하지 않음
				$stage.dialog.resultSave.toggle(!isCrazyRoom());
				$data.resulting = true;
			}
			clearInterval($data._tTime);
		}
	}
	if ($data._master != $data.room.master) {
		u = $data.users[$data.room.master];
		notice((u.profile.title || u.profile.name) + L['hasMaster']);
	}
	$data._players = $data.room.players.toString();
	$data._master = $data.room.master;
	$data._gaming = $data.room.gaming;
}
function updateMe() {
	var my = $data.users[$data.id];
	var i, gw = 0;
	var lv = getLevel(my.data.score);
	var prev = EXP[lv - 2] || 0;
	var goal = EXP[lv - 1];

	for (i in my.data.record) gw += my.data.record[i][1];
	renderMoremi(".my-image", my.equip);
	// $(".my-image").css('background-image', "url('"+my.profile.image+"')");
	$(".my-stat-level").replaceWith(getLevelImage(my.data.score).addClass("my-stat-level"));
	$(".my-stat-name").text(my.profile.title || my.profile.name);
	$(".my-stat-record").html(L['globalWin'] + " " + gw + L['W']);
	$(".my-stat-ping").html(commify(my.money) + L['ping']);
	$(".my-okg .graph-bar").width(($data._playTime % 600000) / 6000 + "%");
	$(".my-okg-text").html(prettyTime($data._playTime));
	$(".my-level").html(L['LEVEL'] + " " + getLevelText(lv));
	$(".my-gauge .graph-bar").css('width', ((my.data.score - prev) / (goal - prev) * 100) + "%");
	$(".my-gauge-text").html(commify(my.data.score) + " / " + commify(goal));
	if (NK.active) NK.renderAccount();
}
function prettyTime(time) {
	var min = Math.floor(time / 60000) % 60, sec = Math.floor(time * 0.001) % 60;
	var hour = Math.floor(time / 3600000);
	var txt = [];

	if (hour) txt.push(hour + L['HOURS']);
	if (min) txt.push(min + L['MINUTE']);
	if (!hour) txt.push(sec + L['SECOND']);
	return txt.join(' ');
}
function updateUserList(refresh) {
	var $bar;
	var i, o, len = 0;
	var arr;

	// refresh = true;
	// if(!$stage.box.userList.is(':visible')) return;
	if (NK.active && !refresh && getOnly() != "for-lobby") NK.queueUserList();
	if ($data.opts.su) {
		arr = [];
		for (i in $data.users) {
			if (!$data.users[i].robot) len++;
			arr.push($data.users[i]);
		}
		arr.sort(function (a, b) { return b.data.score - a.data.score; });
		refresh = true;
	} else {
		arr = $data.users;

		for (i in $data.users) {
			if (!$data.users[i].robot) len++;
		}
	}
	$stage.lobby.userListTitle.html("<i class='fa fa-users'></i>"
		+ "&lt;<b>" + L['server_' + $data.server] + "</b>&gt; "
		+ L['UserList'].replace("FA{users}", "")
		+ " [" + len + L['MN'] + "]");

	if (refresh) {
		$stage.lobby.userList.empty();
		$stage.dialog.inviteList.empty();
		if ($stage.dialog.userListBoard && $stage.dialog.userListBoard.length) $stage.dialog.userListBoard.empty();
		for (i in arr) {
			o = arr[i];
			if (o.robot) continue;

			$stage.lobby.userList.append(userListBar(o));
			if ($stage.dialog.userListBoard && $stage.dialog.userListBoard.length) {
				var $ul = $("<div>").addClass("invite-item users-item")
					.append($("<div>").addClass("jt-image users-image").css('background-image', "url('" + o.profile.image + "')"))
					.append(getLevelImage(o.data.score).addClass("users-level"))
					.append($("<div>").addClass("users-name").text(getDisplayName(o)))
					.data('userId', o.id)
					.on('click', function () {
						requestProfile($(this).data('userId'));
					});
				addonNickname($ul, o);
				$stage.dialog.userListBoard.append($ul);
			}
			if (o.place == 0) $stage.dialog.inviteList.append(userListBar(o, true));
		}
	}
	if (NK.active) NK.afterUserList(len);
}
function userListBar(o, forInvite) {
	var $R;

	if (NK.active && !forInvite) return NK.userRow(o);
	if (forInvite) {
		$R = $("<div>").attr('id', "invite-item-" + o.id).addClass("invite-item users-item")
			.append($("<div>").addClass("jt-image users-image").css('background-image', "url('" + o.profile.image + "')"))
			.append(getLevelImage(o.data.score).addClass("users-level"))
			// .append($("<div>").addClass("jt-image users-from").css('background-image', "url('/img/kkutu/"+o.profile.type+".png')"))
			.append($("<div>").addClass("users-name").text(getDisplayName(o)))
			.on('click', function (e) {
				requestInvite($(e.currentTarget).attr('id').slice(12));
			});
	} else {
		$R = $("<div>").attr('id', "users-item-" + o.id).addClass("users-item")
			.append($("<div>").addClass("jt-image users-image").css('background-image', "url('" + o.profile.image + "')"))
			.append(getLevelImage(o.data.score).addClass("users-level"))
			// .append($("<div>").addClass("jt-image users-from").css('background-image', "url('/img/kkutu/"+o.profile.type+".png')"))
			.append($("<div>").addClass("users-name ellipse").text(getDisplayName(o)))
			.on('click', function (e) {
				requestProfile($(e.currentTarget).attr('id').slice(11));
			});
	}
	addonNickname($R, o);

	return $R;
}
function addonNickname($R, o) {
	if (o.equip['NIK']) {
		var nik = itemBase(o.equip['NIK']); // 강화한 이름 스킨(id__n)도 같은 모양
		var cls = "x-" + nik;
		$R.addClass(cls);
		// For gradient names, also apply to the direct text child for proper text clipping
		if (nik.indexOf("gradientname_") === 0 || nik.indexOf("kkn_triname") === 0
			|| nik === "rainbow_nick" || nik === "shine_nick" || nik === "sakura_nick" || nik === "ice_nick" || nik === "sea_nick") {
			var $text = $R.find(".users-name, .room-user-name, .game-user-name, .chat-head").first();
			if ($text.length) $text.addClass(cls);
		}
		// 글자마다 감싸는 이름(성탄: 빨강·초록 번갈아, 산들바람: 차례로 살랑임, 새벽빛: 차례로 밝아짐). $R이 이름 칸 자체일 때도 있다 (게임·방·채팅)
		if (NICK_LETTERS[nik]) {
			var NAME_SEL = ".users-name, .room-user-name, .game-user-name, .chat-head";
			nickLetters($R.is(NAME_SEL) ? $R : $R.find(NAME_SEL).first(), NICK_LETTERS[nik]);
		}
	}
	if (o.equip['BDG'] == "b1_gm") $R.addClass("x-gm");
}
// 글자마다 감싸는 이름 아이템 → 글자 클래스. 색과 움직임은 CSS(.xmas-ch 홀짝, .breeze-ch 차례, .dawn-ch 차례로 밝아짐)가 정한다
var NICK_LETTERS = { xmas_nick: "xmas-ch", breeze_nick: "breeze-ch", dawn_nick: "dawn-ch" };
// 이름 글자를 하나씩 label로 감싼다 (span은 전역에서 숨겨져서 label). 이름 칸에는 <클래스>-box와 글자 수 --n, 글자마다 차례 --i (새벽빛이 씀)
function nickLetters($el, cls) {
	var chars = Array.from($el.text());

	if (!$el.length || $el.children("." + cls).length) return;
	$el.empty().addClass(cls + "-box");
	$el[0].style.setProperty("--n", chars.length);
	chars.forEach(function (ch, i) {
		var $l = $("<label>").addClass(cls).text(ch);

		$l[0].style.setProperty("--i", i);
		$el.append($l);
	});
}
function updateRoomList(refresh) {
	var i;
	var len = 0;

	if (!refresh) {
		$(".rooms-create").remove();
		for (i in $data.rooms) len++;
	} else {
		$stage.lobby.roomList.empty();
		for (i in $data.rooms) {
			$stage.lobby.roomList.append(roomListBar($data.rooms[i]));
			len++;
		}
	}
	$stage.lobby.roomListTitle.html(L['RoomList'].replace("FA{bars}", "<i class='fa fa-bars'></i>") + " [" + len + L['GAE'] + "]");

	// 신 UI는 자체 필터·빈 화면을 씀
	if (NK.active) return NK.afterRoomList();
	if (len) {
		$(".rooms-gaming").css('display', $data.opts.ow ? "none" : "");
		$(".rooms-locked").css('display', $data.opts.ou ? "none" : "");
	} else {
		$stage.lobby.roomList.append($stage.lobby.createBanner.clone().on('click', onBanner));
	}
	function onBanner(e) {
		$stage.menu.newRoom.trigger('click');
	}
}
function roomListBar(o) {
	if (NK.active) return NK.roomCard(o);
	var $R, $ch, $rm;
	var opts = getOptions(o.mode, o.opts, false, mobile);
	var rule = RULE[MODE[o.mode]];
	// 크레이지 믹스 게임 중에는 방 모드가 라운드 모드라서, 그 모드의 서바이벌 HP·협동 목표·라운드 수 대신 전체 라운드 수를 보여 줌
	var crazy = !!(o.opts && o.opts.crazy);
	var isAlwaysSurvival = !crazy && !!(rule && rule.survival);
	var isSurvival = isAlwaysSurvival || (o.opts && o.opts.survival);
	var isCoop = !crazy && !!(rule && rule.coop);
	var displayRound = crazy ? o.opts.crazy.total : (o.coopTarget !== undefined) ? o.coopTarget : o.round;
	var roundOrHP = isSurvival ? ((o.opts && o.opts.surHP || 500) + " HP") : ((isCoop ? L['coopRound'] : L['rounds']) + " " + displayRound);

	$R = $("<div>").attr('id', "room-" + o.id).addClass("rooms-item")
		.append($ch = $("<div>").addClass("rooms-channel channel-" + o.channel).on('click', function (e) { requestRoomInfo(o.id); }))
		.append($("<div>").addClass("rooms-number").text(o.id))
		.append($("<div>").addClass("rooms-title ellipse").text(badWords(o.title)))
		.append($("<div>").addClass("rooms-limit").text(o.players.length + " / " + o.limit))
		.append($("<div>").width(270)
			.append($rm = $("<div>").addClass("rooms-mode").html(opts.join(" / ").toString()))
			.append($("<div>").addClass("rooms-round").text(roundOrHP))
			.append($("<div>").addClass("rooms-time").html(imgroundTimeText(o) || (o.time + L['SECOND'])))
		)
		.append($("<div>").addClass("rooms-lock").html(o.password ? "<i class='fa fa-lock'></i>" : "<i class='fa fa-unlock'></i>"))
		.on('click', function (e) {
			if (e.target == $ch.get(0)) return;
			tryJoin($(e.currentTarget).attr('id').slice(5));
		});

	var pickTopics = getPickTopicExpl(rule, o.opts);
	if (pickTopics.length) {
		var tooltipWidth = mobile ? 250 : 300;
		$rm.append($("<div>").addClass("expl pick-topic-expl").css({ 'width': tooltipWidth, 'white-space': "normal", 'text-align': "left" })
			.html("<h5 style='color: #BBBBBB;'>" + L['pickTopicTitle'] + "</h5>" + pickTopics.join(", "))
		);
		if (mobile) {
			$rm.on('touchstart', function (e) {
				var $e = $(this).children(".expl");
				if ($e.hasClass("expl-active")) {
					$e.removeClass("expl-active");
				} else {
					$(".expl-active").removeClass("expl-active");
					$e.addClass("expl-active").css({
						'left': Math.min(e.originalEvent.touches[0].clientX + 5, $(window).width() - $e.width() - 12),
						'top': Math.min(e.originalEvent.touches[0].clientY + 23, $(window).height() - $e.height() - 12)
					});
				}
				e.stopPropagation();
			});
		}
	}
	if (annivModeStar(o.mode)) $rm.prepend(annivModeStar(o.mode), " ");
	global.expl($R);

	if (o.gaming) $R.addClass("rooms-gaming");
	if (o.password) $R.addClass("rooms-locked");

	return $R;
}
function normalGameUserBar(o) {
	var $m, $n, $bar;
	var $R = $("<div>").attr('id', "game-user-" + o.id).addClass("game-user")
		.append($m = $("<div>").addClass("moremi game-user-image"))
		.append($("<div>").addClass("game-user-title")
			.append(getLevelImage(o.data.score).addClass("game-user-level"))
			.append($bar = $("<div>").addClass("game-user-name ellipse").text(imgroundName(o) || getDisplayName(o)))
			.append($("<div>").addClass("expl").html(L['LEVEL'] + " " + getLevelText(getLevel(o.data.score))))
		)
		.append($n = $("<div>").addClass("game-user-score"));
	renderMoremi($m, o.equip);
	global.expl($R);
	addonNickname($bar, o);
	if (o.game.team) $n.addClass("team-" + o.game.team);

	return $R;
}
function miniGameUserBar(o) {
	var $n, $bar;
	var $R = $("<div>").attr('id', "game-user-" + o.id).addClass("game-user")
		.append($("<div>").addClass("game-user-title")
			.append(getLevelImage(o.data.score).addClass("game-user-level"))
			.append($bar = $("<div>").addClass("game-user-name ellipse").text(imgroundName(o) || getDisplayName(o)))
		)
		.append($n = $("<div>").addClass("game-user-score"));

	// Add classes for small-mode styling compatibility if needed
	if ($(".game-body").hasClass("small-mode")) {
		// No specific changes needed here if CSS covers .game-body.small-mode .game-user
		// But let's ensure structure matches what CSS expects
	}

	if (o.id == $data.id) $bar.addClass("game-user-my-name");
	addonNickname($bar, o);
	if (o.game.team) $n.addClass("team-" + o.game.team);

	return $R;
}
function getAIProfile(level) {
	return {
		title: L['aiLevel' + level] + ' ' + L['robot'],
		image: "/img/kkutu/robot.png"
	};
}
// 플레이어 스크롤 옵션(클라이언트 옵션, $data.opts.ps)
function isPlayerScroll() {
	return !!($data.opts && $data.opts.ps === true);
}
// 플레이어 스크롤: 카드를 .game-body 안에서만 스크롤해 중앙에 오게 함 (0.2초 애니메이션)
// scrollLeft/scrollTop은 0~최대 범위로 제한하므로 영역을 넘지 않음
var PLAYER_SCROLL_TURN_RULES = ["Classic", "Hunmin", "Daneo", "Free", "Calcrelay", "Fourrelay", "Numberclap", "Market"]; // game-user-current로 차례를 표시하는 턴제 규칙
function isTurnBasedRule() {
	var rule = $data.room && RULE[MODE[$data.room.mode]];
	return !!rule && PLAYER_SCROLL_TURN_RULES.indexOf(rule.rule) >= 0;
}
function centerPlayerCard(c) {
	var $b = $(".GameBox .game-body");
	if (!c || !$b.hasClass("player-scroll")) return;
	var b = $b[0];
	var br = b.getBoundingClientRect(), cr = c.getBoundingClientRect();
	var horizontal = !mobile && !$b.hasClass("cw");
	var prop = horizontal ? "scrollLeft" : "scrollTop";
	var max = horizontal ? b.scrollWidth - b.clientWidth : b.scrollHeight - b.clientHeight;
	// 화면 좌표 차이 → 스크롤 단위 (신 UI는 게임 화면을 확대하므로 배율로 나눔, 기본 UI는 1)
	var delta = (horizontal
		? (cr.left + cr.width / 2) - (br.left + br.width / 2)
		: (cr.top + cr.height / 2) - (br.top + br.height / 2)) / NK.gameZoom;
	var to = Math.max(0, Math.min(max, b[prop] + delta));
	var anim = {};
	anim[prop] = to;
	$b.stop(true).animate(anim, 200);
}
// 턴제 규칙: 현재 차례 카드를 중앙으로 (game-user-current 클래스는 규칙 파일마다 따로 붙이므로 MutationObserver로 한 곳에서 감지)
function scrollToCurrentPlayer() {
	var $b = $(".GameBox .game-body");
	if (!$b.hasClass("player-scroll") || !isTurnBasedRule()) return;
	var c = $b.find(".game-user-current")[0];
	if (c === $data._psLastCurrent) return; // 같은 카드에 대한 클래스 변경(점수 등)으로는 다시 스크롤하지 않음
	$data._psLastCurrent = c;
	centerPlayerCard(c);
}
// 턴제가 아닌 규칙(및 첫 렌더 직후): 내 카드를 중앙으로
function scrollToMyPlayer() {
	centerPlayerCard(document.getElementById("game-user-" + $data.id));
}
function bindPlayerScrollWatcher(el) {
	if (!el || $data._psObserved === el) return;
	if ($data._psObserver) $data._psObserver.disconnect();
	$data._psObserved = el;
	if (window.MutationObserver) {
		$data._psObserver = new MutationObserver(scrollToCurrentPlayer);
		$data._psObserver.observe(el, { attributes: true, attributeFilter: ['class'], subtree: true });
	}
	// 데스크톱 가로 스크롤: 마우스 휠(세로)을 가로 스크롤로 변환
	$(el).on('wheel', function (e) {
		var oe = e.originalEvent;
		if (mobile || !$(this).hasClass("player-scroll") || $(this).hasClass("cw")) return;
		if (!oe.deltaY || oe.deltaX || this.scrollWidth <= this.clientWidth) return;
		$(this).stop(true); // 진행 중인 중앙 정렬 애니메이션 중단
		this.scrollLeft += oe.deltaY;
		e.preventDefault();
	});
}
// 말풍선 기준 위치가 스크롤로 컨테이너 밖에 있는 카드면, 스크롤 방향 축으로만 컨테이너 안으로 끌어당김
function clampPlayerScrollOffset(offset, $card) {
	var $gb = $(".GameBox .game-body"), go = $gb.offset();
	if (!go || !$card.length) return offset;
	var r = { top: offset.top, left: offset.left };
	var z = NK.gameZoom; // offset()은 확대된 값, 폭·높이는 확대 전 값 (기본 UI는 1)
	if (!mobile && !$gb.hasClass("cw")) {
		r.left = Math.max(go.left, Math.min(r.left, go.left + ($gb.innerWidth() - $card.outerWidth()) * z));
	} else {
		r.top = Math.max(go.top, Math.min(r.top, go.top + ($gb.innerHeight() - $card.outerHeight()) * z));
	}
	return r;
}
function updateRoom(gaming) {
	var i, o, $r;
	var $y, $z;
	var $m;
	var $bar;
	var rule = RULE[MODE[$data.room.mode]];
	var renderer = (mobile || rule.big) ? miniGameUserBar : normalGameUserBar;
	var spec;
	var arAcc = false, allReady = true;
	// 플레이어 스크롤 옵션: 켜져 있으면 인원수와 무관하게 기본(~8명) 카드 UI를 유지하고 넘치면 스크롤
	var _ps = isPlayerScroll();

	setRoomHead($(".RoomBox .product-title"), $data.room);
	setRoomHead($(".GameBox .product-title"), $data.room);
	if (NK.active) NK.renderRoomHead($data.room);



	if (gaming) {
		$r = $(".GameBox .game-body").empty();
		bindPlayerScrollWatcher($r[0]);
		$data._psLastCurrent = undefined;
		// Apply appropriate CSS class based on mode and player count
		if (rule.big) {
			$(".jjoriping,.rounds,.game-body").addClass("cw");
			$r.toggleClass("player-scroll", _ps);
			$r.removeClass("small-mode"); // small-mode는 모레미 카드 전용 클래스라 큰 보드 모드에서는 절대 쓰지 않음(이름만 목록과 이름 충돌 방지)
			// 큰 보드 모드(이름만 목록)도 13명부터 2열이 되어 실제 줄 수가 늘어나므로,
			// 그 줄 수(인원수/2 올림)가 9줄 이상(=17명↑)이면 더 촘촘한 행 스타일(cw-dense)을 쓴다
			var _seqLenCw = $data.room.game.seq.length;
			var _effectiveRowsCw = (_seqLenCw >= 13) ? Math.ceil(_seqLenCw / 2) : _seqLenCw;
			if (_effectiveRowsCw >= 9 && !_ps) {
				$r.addClass("cw-dense");
			} else {
				$r.removeClass("cw-dense");
			}
		} else {
			$(".jjoriping,.rounds,.game-body").removeClass("cw");
			$r.removeClass("cw-dense");
			$r.toggleClass("player-scroll", _ps);
			var _seqLen = $data.room.game.seq.length;
			// 모바일: 13명부터 2열이 되며, 13~20명은 지금 16명 이하가 쓰는(일반) 패널 크기를 그대로 쓰고
			// 21명부터만 축소된 small-mode 패널을 쓴다. 13명 미만은 기존과 동일하게 9명부터 small-mode.
			// 데스크톱(모레미 카드): 기존과 동일하게 9명부터 small-mode.
			var _useSmall = !_ps && ((mobile && _seqLen >= 13) ? (_seqLen >= 21) : (_seqLen >= 9));
			if (_useSmall) {
				$r.addClass("small-mode");
			} else {
				$r.removeClass("small-mode");
			}
			// 데스크톱 모레미 카드(일반 게임모드, 모바일 제외): 14명까지는 1줄로 들어가는 현재
			// small-mode 카드를 쓰고, 15명부터는 2줄 전용으로 촘촘하게 재배치한 카드를 씀.
			// 카드 폭은 항상 24명(12+12) 기준으로 고정(CSS). 위/아래 줄 인원이 균등하도록(홀수면 위쪽에
			// 1명 더) 위쪽 줄 인원수만 --moremi-top으로 넘기면 CSS가 컨테이너 좌우 여백으로 줄바꿈 지점을 맞춘다.
			if (!mobile && _seqLen >= 15 && !_ps) {
				$r.addClass("moremi-dense");
				var _topCount = Math.ceil(_seqLen / 2);
				// jQuery .css()는 버전에 따라 커스텀 프로퍼티(--변수)를 제대로 못 다룰 수 있어 DOM API로 직접 설정
				if ($r[0]) $r[0].style.setProperty('--moremi-top', _topCount);
			} else {
				$r.removeClass("moremi-dense");
				if ($r[0]) $r[0].style.removeProperty('--moremi-top');
			}
		}
		// 이름만 나오는 목록(모바일 및 큰 보드 모드) 13명부터 2열 표시 — cw/small-mode와 무관하게 인원수만으로 토글
		if ($data.room.game.seq.length >= 13 && !_ps) {
			$(".game-body").addClass("name-2col");
		} else {
			$(".game-body").removeClass("name-2col");
		}
		// updateScore(true);
		// 서바이벌 모드: 초기 HP 결정
		var survivalHP = ($data.room.opts && $data.room.opts.survival) ? ($data.room.opts.surHP || 500) : 0;

		for (i in $data.room.game.seq) {
			// 서바이벌: 떠난 플레이어는 카드 렌더에서 스킵 (서버 seq에는 KO 상태로 남아 있음)
			var _seqEntry = $data.room.game.seq[i];
			var _seqEntryId = (_seqEntry && typeof _seqEntry === 'object') ? _seqEntry.id : _seqEntry;
			if ($data._survivalLeftPlayers && $data._survivalLeftPlayers[_seqEntryId]) continue;
			if ($data._replay) {
				o = $rec.users[$data.room.game.seq[i]] || $data.room.game.seq[i];
			} else {
				// 서버에서 보낸 새 봇 데이터를 우선 사용하여 점수 동기화
				var serverData = $data.room.game.seq[i];
				if (serverData && serverData.robot) {
					// 캐시된 봇이 있으면 서버 데이터로 전체 속성 동기화
					if ($data.robots[serverData.id]) {
						var cached = $data.robots[serverData.id];
						cached.game = serverData.game;
						if (serverData.profile) cached.profile = serverData.profile;
						if (serverData.equip) cached.equip = serverData.equip;
						if (serverData.data) cached.data = serverData.data;
						if (serverData.level !== undefined) cached.level = serverData.level;
					}
					o = $data.robots[serverData.id] || serverData;
				} else {
					o = $data.users[$data.room.game.seq[i]] || $data.robots[$data.room.game.seq[i].id] || $data.room.game.seq[i];
				}
			}
			if (o.robot) {
				if (!o.profile) o.profile = getAIProfile(o.level);
				$data.robots[o.id] = o;
			}
			$r.append(renderer(o));
			// 서바이벌 모드에서 플레이어 초기 HP 설정
			// 단, 게임이 끝난 후(gaming=false)에는 폴백 적용하지 않음 (KO된 플레이어 점수 0 유지)
			var initialScore = o.game.score;
			if (survivalHP > 0 && !o.robot && (initialScore === undefined || initialScore === 0) && o.game.alive !== false) {
				// 게임이 진행 중일 때만 폴백 적용 (라운드 시작 시) — KO된 플레이어(alive===false)는 제외
				if ($data.room.gaming) {
					initialScore = survivalHP;
					if (o.game) o.game.score = survivalHP;
				}
			}
			updateScore(o.id, initialScore || 0);
			if ($data.room.opts && $data.room.opts.survival && o.game && o.game.alive === false) {
				applySurvivalKODisplay(o.id);
			}
		}
		if (_ps) scrollToMyPlayer();
		clearTimeout($data._jamsu);
		delete $data._jamsu;
	} else {
		$r = $(".room-users").empty();
		$r.removeClass("small-mode size-5col size-6col size-6col-4row");
		if (_ps) { /* 플레이어 스크롤: 기본 카드 크기 유지 */ }
		else if ($data.room.players.length >= 19) $r.addClass("size-6col-4row");
		else if ($data.room.players.length >= 16) $r.addClass("size-6col");
		else if ($data.room.players.length >= 13) $r.addClass("size-5col");
		else if ($data.room.players.length >= 9) $r.addClass("small-mode");
		spec = $data.users[$data.id].game.form == "S";
		// 참가자
		for (i in $data.room.players) {
			o = $data.users[$data.room.players[i]] || $data.room.players[i];
			if (!o.game) continue;

			var prac = o.game.practice ? ('/' + L['stat_practice']) : '';
			var spec = (o.game.form == "S") ? ('/' + L['stat_spectate']) : false;

			if (o.robot) {
				if (!o.profile) o.profile = getAIProfile(o.level);
				$data.robots[o.id] = o;
			}
			$r.append($("<div>").attr('id', "room-user-" + o.id).addClass("room-user")
				.append($m = $("<div>").addClass("moremi room-user-image"))
				.append($("<div>").addClass("room-user-stat")
					.append($y = $("<div>").addClass("room-user-ready"))
					.append($z = $("<div>").addClass("room-user-team team-" + o.game.team).html($("#team-" + o.game.team).html()))
				)
				.append($("<div>").addClass("room-user-title")
					.append(getLevelImage(o.data.score).addClass("room-user-level"))
					.append($bar = $("<div>").addClass("room-user-name").text(getDisplayName(o)))
				).on('click', function (e) {
					requestProfile($(e.currentTarget).attr('id').slice(10));
				})
			);
			renderMoremi($m, o.equip);
			if (spec) $z.hide();
			if (o.id == $data.room.master) {
				$y.addClass("room-user-master").html(L['master'] + prac + (spec || ''));
			} else if (spec) {
				$y.addClass("room-user-spectate").html(L['stat_spectate'] + prac);
			} else if (o.game.ready || o.robot) {
				$y.addClass("room-user-readied").html(L['stat_ready']);
				if (!o.robot) arAcc = true;
			} else if (o.game.practice) {
				$y.addClass("room-user-practice").html(L['stat_practice']);
				allReady = false;
			} else {
				$y.html(L['stat_noready']);
				allReady = false;
			}
			addonNickname($bar, o);
		}
		if (arAcc && $data.room.master == $data.id && allReady) {
			if (!$data._jamsu) $data._jamsu = addTimeout(onMasterSubJamsu, 15000);
		} else {
			clearTimeout($data._jamsu);
			delete $data._jamsu;
		}
		if (NK.active) NK.afterRoomUsers();
	}
	if ($stage.dialog.profile.is(':visible')) {
		requestProfile($data._profiled);
	}

	// Drug Mode: Rainbow Timer & Shake Elements (Independent)
	if ($data.room.opts.drg) {
		$(".GameBox").addClass("psychedelic-bg");
		$(".jjo-turn-time .graph-bar, .jjo-round-time .graph-bar").addClass("rainbow");
		if (!mobile && !($data.opts && $data.opts.ns)) {
			var $targets = $(".game-user, .jjoriping, .items, .clock-canvas, .game-input, .chain");
			$targets.each(function () {
				var $t = $(this);
				if (!$t.hasClass("shake")) {
					$t.addClass("shake").css("animation-duration", (Math.random() * 2 + 1) + "s");
				}
			});
			$(".GameBox .game-head, .GameBox .game-body").removeClass("shake");
		}

		// Random Card Background
		if (!$data._drgBgInterval) {
			$data._drgBgInterval = addInterval(function () {
				// Apply shake to dynamic elements
				if (!mobile && !($data.opts && $data.opts.ns)) {
					$(".game-input, .chain, .history-item").each(function () {
						var $t = $(this);
						if (!$t.hasClass("shake")) {
							$t.addClass("shake").css("animation-duration", (Math.random() * 2 + 1) + "s");
						}
					});
				}

				$(".game-user").each(function () {
					var $t = $(this);
					if (!$data._flipColorMap) $t.css("background-color", "hsl(" + (Math.random() * 360) + ", 70%, 80%)");

					// Random Moremi Item Update
					if (!mobile) {
						var id = $t.attr('id').replace('game-user-', '');
						var user = $data.users[id] || $data.robots[id];
						var equip = {};

						// Generate Random Equip
						var GROUPS = {
							'head': ["blackbere", "black_mask", "blue_headphone", "brownbere", "haksamo", "hamster_G", "hamster_O", "miljip", "nekomimi", "orange_headphone", "redbere", "twoeight", "white_mask"],
							'eye': ["bigeye", "brave_eyes", "close_eye", "cuspidal", "double_brows", "inverteye", "lazy_eye", "scouter", "sunglasses"],
							'mouth': ["beardoll", "cat_mouth", "decayed_mouth", "laugh", "merong", "mustache", "oh"],
							'clothes': ["blackrobe", "blue_vest", "medal", "orange_vest", "pants_china", "pants_japan", "pants_korea", "pink_vest", "sqpants", "water", "ilusweater", "kktpixel", "pixgradg", "pixgrado"],
							'hs': ["bluecandy", "bokjori", "choco_ice", "lemoncandy", "melon_ice", "pinkcandy", "purple_ice", "black_oxford", "black_shoes", "brown_oxford", "loosesocks"],
							'back': []
						};
						var PART_MAP = {
							'head': 'head', 'eye': 'eye', 'mouth': 'mouth', 'clothes': 'clothes', 'back': 'back',
							'shoes': 'hs', 'lhand': 'hs', 'rhand': 'hs'
						};
						var MOREMI_PART = ["back", "shoes", "clothes", "head", "eye", "mouth", "lhand", "rhand"];

						for (var i in MOREMI_PART) {
							var partName = MOREMI_PART[i];
							var groupKey = PART_MAP[partName];
							if (groupKey && GROUPS[groupKey] && Math.random() < 0.5) {
								var group = GROUPS[groupKey];
								equip['M' + partName] = group[Math.floor(Math.random() * group.length)];
							}
						}

						renderMoremi($t.find('.moremi'), equip);
					}
				});
			}, 500);
		}
		// Periodic Random Sound (1-5s)
		if (!$data._drgSoundLoop && $data.room.gaming) {
			var playRandomSound = function () {
				if (!$data.room || !$data.room.opts.drg || !$data.room.gaming) {
					delete $data._drgSoundLoop;
					return;
				}

				// 1~5초 사이 랜덤 간격
				$data._drgSoundLoop = addTimeout(playRandomSound, Math.random() * 4000 + 1000);

				// 무조건 소리 재생 (Common 1~30)
				if (!$data.muteEff) {
					var r = Math.floor(Math.random() * 30) + 1;
					try {
						var audio = new Audio('/media/common/' + r + '.mp3');
						audio.volume = ($data.EffectVolume !== undefined) ? $data.EffectVolume : 0.5;
						audio.play().catch(function (e) { });
					} catch (e) { }
				}
			};
			$data._drgSoundLoop = addTimeout(playRandomSound, Math.random() * 4000 + 1000);
		}
	} else {
		$(".GameBox").removeClass("psychedelic-bg");
		$(".jjo-turn-time .graph-bar, .jjo-round-time .graph-bar").removeClass("rainbow");
		$(".jjo-display, .jjo-turn-time, .jjo-round-time, .jjoObj, .jjoriping, .items, .game-user, .moremi, .GameBox .game-head, .GameBox .game-body, .clock-canvas, .game-input, .chain, .history-item")
			.removeClass("shake").css("animation-duration", "");

		if ($data._drgBgInterval) {
			clearInterval($data._drgBgInterval);
			delete $data._drgBgInterval;
			$(".game-user").css("background-color", "");
		}
		if ($data._drgSoundLoop) {
			clearTimeout($data._drgSoundLoop);
			delete $data._drgSoundLoop;
		}
	}
}
function onMasterSubJamsu() {
	if (!$data.room || $data.room.master != $data.id) return;
	// 서버에서 이미 'subJamsu' 시스템 메시지를 보내므로 
	// 클라이언트에서 중복 알림을 방지하기 위해 notice() 호출 제거
	// 타이머만 정리
	delete $data._jamsu;
}
function updateScore(id, score) {
	var i, o, t;
	var $userCard = $("#game-user-" + id);

	if ($userCard.hasClass("game-user-ko")) return $userCard;

	if (o = $data["_s" + id]) {
		clearTimeout(o.timer);
		o.$obj = $("#game-user-" + id + " .game-user-score");
		o.goal = score;
	} else {
		o = $data["_s" + id] = {
			$obj: $("#game-user-" + id + " .game-user-score"),
			goal: score,
			now: 0
		};
	}
	animateScore(o);
	/*if(id === true){
		// 팀 정보 초기화
		$data.teams = [];
		for(i=0; i<5; i++) $data.teams.push({ list: [], score: 0 });
		for(i in $data.room.game.seq){
			t = $data.room.game.seq[i];
			o = $data.users[t] || $data.robots[t] || t;
			if(o){
				$data.teams[o.game.team].list.push(t.id ? t.id : t);
				$data.teams[o.game.team].score += o.game.score;
			}
		}
		for(i in $data.room.game.seq){
			t = $data.room.game.seq[i];
			o = $data.users[t] || $data.robots[t] || t;
			updateScore(t.id || t, o.game.score);
		}
	}else{
		o = $data.users[id] || $data.robots[id];
		if(o.game.team){
			t = $data.teams[o.game.team];
			i = $data["_s"+id];
			t.score += score - (i ? i.goal : 0);
		}else{
			t = { list: [ id ], score: score };
		}
		for(i in t.list){
			if(o = $data["_s"+t.list[i]]){
				clearTimeout(o.timer);
				o.$obj = $("#game-user-"+t.list[i]+" .game-user-score");
				o.goal = t.score;
			}else{
				o = $data["_s"+t.list[i]] = {
					$obj: $("#game-user-"+t.list[i]+" .game-user-score"),
					goal: t.score,
					now: 0
				};
			}
			animateScore(o);
		}
		return $("#game-user-" + id);
	}*/
	return $("#game-user-" + id);
}
function animateScore(o) {
	var v = (o.goal - o.now) * Math.min(1, TICK * 0.01);

	if (v < 0.1) v = o.goal - o.now;
	else o.timer = addTimeout(animateScore, TICK, o);

	o.now += v;
	drawScore(o.$obj, Math.round(o.now));
}
function drawScore($obj, score) {
	var i, d, m, sc, lead, neg, sg, dg, x, n, dot = -1;

	// 카오스 플러스 점수 가리기: 모든 점수(서바이벌은 체력)를 ?????로
	if ($data._chaosHideScore) {
		$obj.empty().removeClass("nk-neg");
		for (i = 0; i < 5; i++) $obj.append($("<div>").addClass("game-user-score-char").html("?"));
		return;
	}

	// 줄여 쓰는 점수는 0쪽으로 버림(반올림하지 않음): 유효 숫자(dg)와 10의 지수(x)를 글자로 뽑아 앞자리만 잘라 씀.
	// 21자리면 정수 점수는 다 들어가서 잘라도 틀리지 않음 (Math.log10은 999…9를 10^n으로 올려 셀 수 있어 안 씀)
	sg = score < 0 ? '-' : '';
	m = Math.abs(score).toExponential(20).split('e');
	dg = m[0].replace('.', '');
	x = +m[1];
	if ($data.opts.se === true ? x >= (sg ? 4 : 7) : x >= 18) {
		// 지수 표기: e 표기 켬이면 10000k부터, 마이너스는 -10000부터 / 끔이면 q를 넘는 1000q부터
		// 다섯 칸에 맞게 소수 자리를 줄임: 1.23e7 → 1.2e10 → 1e100, 마이너스는 -1.2e5 → -5e10
		// 칸에는 "123e7"처럼 점 없이, 점은 첫째·둘째 숫자 사이에 칸 없이 얹음
		d = Math.max(0, 3 - sg.length - String(x).length);
		sc = sg + dg.slice(0, d + 1) + 'e' + x;
		if (d) dot = 0;
	} else if ($data.opts.se !== true && x >= 5) {
		// 점수 e 표기 끔(기본, opts.se): 10만부터 유효 숫자 네 자리 + k·m·b·t·q, 점은 자릿수에 따라 옮김 — 123.4k → 1.234m → 12.34m → 123.4m
		n = Math.floor(x / 3);
		sc = sg + dg.slice(0, 4) + "kmbtq".charAt(n - 1);
		dot = x - n * 3;
	} else sc = (score > 99999) ? (zeroPadding(Math.floor(score / 1000), 4) + 'k') : zeroPadding(score, 5);

	// 앞자리 0 (신 UI가 흐리게 표시, 마지막 자리는 0이어도 제외). 마이너스 점수는 '-' 뒤의 0들 — 신 UI는 마이너스 점수를 빨갛게(nk-neg)
	neg = sc.charAt(0) === '-';
	lead = neg ? 1 : 0;
	while (lead < sc.length - 1 && sc.charAt(lead) === '0') lead++;

	$obj.empty().toggleClass("nk-neg", neg);
	for (i = 0; i < sc.length; i++) {
		$obj.append($("<div>").addClass("game-user-score-char" + (i < lead && sc[i] === '0' ? " nk-z" : "")).html(sc[i]));
		// 점(dot = '-'를 뺀 몇째 글자 뒤인지)은 칸 없이 얹음
		if (dot >= 0 && i === dot + (neg ? 1 : 0)) $obj.append($("<div>").addClass("game-user-score-dot").html("."));
	}
}
function checkFailCombo(id) {
	if (!$data._replay && $data.lastFail == $data.id && $data.id == id) {
		$data.failCombo++;
		if ($data.failCombo == 1) notice(L['trollWarning']);
		if ($data.failCombo > 1) {
			send('leave');
			fail(437);
		}
	} else {
		$data.failCombo = 0;
	}
	$data.lastFail = id;
}
function clearGame() {
	if ($data._spaced) $lib.Typing.spaceOff();
	clearInterval($data._tTime);
	$data._relay = false;
	delete $data._flipColorMap;
	$(".game-user").css("background-color", "");

	// 게임 중 나가기는 clearBoard()를 거치지 않으므로, 모드 전용 클래스가 다음 게임(다른 모드)까지
	// 남아 화면이 깨지지 않도록 여기서도 방어적으로 정리 (clearBoard()의 해당 줄들과 동일)
	$(".jjoriping,.game-body").removeClass("flip");
	$(".jjoriping,.rounds,.game-body").removeClass("landgrab");
	$(".jjoriping,.game-body").removeClass("center-board");
	$(".jjoriping,.rounds,.game-body").removeClass("wordcollect wc-round-active");
	$(".jjoriping").removeClass("wordgather");
	if ($lib.Rhythm) $lib.Rhythm.cleanup();
	if ($lib.Rtype) $lib.Rtype.cleanup();
	imgClearTimers(); // 아이엠 그라운드 남은 박 소리·글자
	if ($data._wcNight) {
		$data._wcNight.remove();
		$data._wcNight = null;
	}

	// apple 규칙으로 변경된 설정을 원래대로 복구
	if ($data._originalSettings && $data.room) {
		$data.room.round = $data._originalSettings.round;
		$data.room.time = $data._originalSettings.time;
		delete $data._originalSettings;
	}

	// apple 모드 관련 정리
	if ($data._aplInterval) {
		clearInterval($data._aplInterval);
		delete $data._aplInterval;
	}
	if ($data._aplMode) {
		delete $data._aplMode;
	}
	delete $data._aplFrame;
	delete $data._gameBoard;
}
function gameReady() {
	var i, u;

	// 서바이벌: 새 게임 시작 시 이전 게임의 leaver set 초기화 (재입장한 플레이어 카드가 다시 보이도록)
	$data._survivalLeftPlayers = {};

	for (i in $data.room.players) {
		if ($data._replay) {
			u = $rec.users[$data.room.players[i]] || $data.room.players[i];
		} else {
			u = $data.users[$data.room.players[i]] || $data.robots[$data.room.players[i].id];
		}
		if (!u) continue;
		u.game.score = 0;
		// 서바이벌: 이전 게임에서 KO/leave로 alive=false였다면 초기화 (자기 자신 포함)
		u.game.alive = true;
		delete $data["_s" + $data.room.players[i]];
	}
	delete $data.lastFail;
	$data.failCombo = 0;
	$data._crazyIdx = -1; // 크레이지 믹스: 새 게임은 1라운드 안내판부터
	$data._spectate = $data.room.game.seq.indexOf($data.id) == -1;
	$data._gAnim = true;
	$stage.box.room.show().height(360).animate({ 'height': 1 }, 500);
	$stage.box.game.height(1).animate({ 'height': 410 }, 500);
	stopBGM();
	$stage.dialog.resultSave.attr('disabled', false);
	clearBoard();
	$stage.game.display.html(L['soon']);
	if (NK.active) NK.prepareBoard();
	playSound('game_start');
	forkChat();
	addTimeout(function () {
		$stage.box.room.height(360).hide();
		$stage.chat.scrollTop(999999999);
	}, 500);
}
function replayPrevInit() {
	var i;

	for (i in $data.room.game.seq) {
		if ($data.room.game.seq[i].robot) {
			$data.room.game.seq[i].game.score = 0;
		}
	}
	$rec.users = {};
	for (i in $rec.players) {
		var id = $rec.players[i].id;
		var rd = $rec.readies[id] || {};
		var u = $data.users[id] || $data.robots[id];
		var po = id;

		if ($rec.players[i].robot) {
			u = $rec.users[id] = { robot: true };
			po = $rec.players[i];
			po.game = {};
		} else {
			u = $rec.users[id] = {};
		}
		$data.room.players.push(po);
		u.id = po;
		u.profile = $rec.players[i];
		u.data = u.profile.data;
		u.equip = u.profile.equip;
		u.game = { score: 0, team: rd.t };
	}
	$data._rf = 0;
}
function replayReady() {
	var i;

	replayStop();
	$data._replay = true;
	$data.room = {
		title: $rec.title,
		players: [],
		events: [],
		time: $rec.roundTime,
		round: $rec.round,
		mode: $rec.mode,
		limit: $rec.limit,
		game: $rec.game,
		opts: $rec.opts,
		readies: $rec.readies
	};
	replayPrevInit();
	for (i in $rec.events) {
		$data.room.events.push($rec.events[i]);
	}
	$stage.box.userList.hide();
	$stage.box.roomList.hide();
	$stage.box.game.show();
	$stage.dialog.replay.hide();
	gameReady();
	updateRoom(true);
	$data.$gp = $(".GameBox .product-title").empty()
		.append($data.$gpt = $("<div>").addClass("game-replay-title"))
		.append($data.$gpc = $("<div>").addClass("game-replay-controller")
			.append($("<button>").html(L['replayNext']).on('click', replayNext))
			.append($("<button>").html(L['replayPause']).on('click', replayPause))
			.append($("<button>").html(L['replayPrev']).on('click', replayPrev))
		);
	$data._gpp = L['replay'] + " - " + (new Date($rec.time)).toLocaleString();
	$data._gtt = $data.room.events[$data.room.events.length - 1].time;
	$data._eventTime = 0;
	$data._rt = addTimeout(replayTick, 2000);
	$data._rprev = 0;
	$data._rpause = false;
	replayStatus();
	$stage.menu.replay.html(L['exit']).show();
	if (NK.active) NK.setReplay(true);
}
function replayPrev(e) {
	var ev = $data.room.events[--$data._rf];
	var c;
	var to;

	if (!ev) return;
	c = ev.time;
	do {
		if (!(ev = $data.room.events[--$data._rf])) break;
	} while (c - ev.time < 1000);

	to = $data._rf - 1;
	replayPrevInit();
	c = $data.muteEff;
	$data.muteEff = true;
	for (i = 0; i < to; i++) {
		replayTick();
	}
	$(".deltaScore").remove();
	$data.muteEff = c;
	replayTick();
	/*var pev, ev = $data.room.events[--$data._rf];
	var c;
	
	if(!ev) return;
	
	c = ev.time;
	clearTimeout($data._rt);
	do{
		if(ev.data.type == 'turnStart'){
			$(".game-user-current").removeClass("game-user-current");
			if((pev = $data.room.events[$data._rf - 1]).data.profile) $("#game-user-" + pev.data.profile.id).addClass("game-user-current");
		}
		if(ev.data.type == 'turnEnd'){
			$stage.game.chain.html(--$data.chain);
			if(ev.data.profile){
				addScore(ev.data.profile.id, -(ev.data.score + ev.data.bonus));
				updateScore(ev.data.profile.id, getScore(ev.data.profile.id));
			}
		}
		if(!(ev = $data.room.events[--$data._rf])) break;
	}while(c - ev.time < 1000);
	if($data._rf < 0) $data._rf = 0;
	if(ev) if(ev.data.type == 'roundReady'){
		$(".game-user-current").removeClass("game-user-current");
	}
	replayTick(true);*/
}
function replayPause(e) {
	var p = $data._rpause = !$data._rpause;

	$(e.target).html(p ? L['replayResume'] : L['replayPause']);
}
function replayNext(e) {
	clearTimeout($data._rt);
	replayTick();
}
function replayStatus() {
	$data.$gpt.html($data._gpp
		+ " (" + ($data._eventTime * 0.001).toFixed(1) + L['SECOND']
		+ " / " + ($data._gtt * 0.001).toFixed(1) + L['SECOND']
		+ ")"
	);
}
function replayTick(stay) {
	var event = $data.room.events[$data._rf];
	var args, i;

	clearTimeout($data._rt);
	if (!stay) $data._rf++;
	if (!event) {
		replayStop();
		return;
	}
	if ($data._rpause) {
		$data._rf--;
		return $data._rt = addTimeout(replayTick, 100);
	}
	args = event.data;
	if (args.hint) args.hint = { _id: args.hint };
	if (args.type == 'chat') args.timestamp = $rec.time + event.time;

	onMessage(args);

	$data._eventTime = event.time;
	replayStatus();
	if ($data.room.events.length > $data._rf) $data._rt = addTimeout(replayTick,
		$data.room.events[$data._rf].time - event.time
	);
	else replayStop();
}
function replayStop() {
	stopAllSounds();
	delete $data.room;
	$data._replay = false;
	$stage.box.room.height(360);
	clearTimeout($data._rt);
	if (NK.active) NK.setReplay(false);
	updateUI();
	playBGM('lobby');
	$stage.menu.replay.html(L['replay']);
}
function startRecord(title) {
	var i, u;

	$rec = {
		version: $data.version,
		me: $data.id,
		players: [],
		events: [],
		title: $data.room.title,
		roundTime: $data.room.time,
		round: $data.room.round,
		mode: $data.room.mode,
		limit: $data.room.limit,
		game: $data.room.game,
		opts: $data.room.opts,
		readies: $data.room.readies,
		time: (new Date()).getTime()
	};
	for (i in $data.room.players) {
		var o;

		u = $data.users[$data.room.players[i]] || $data.room.players[i];
		o = { id: u.id, score: 0 };
		if (u.robot) {
			o.id = u.id;
			o.robot = true;
			o.data = { score: 0 };
			u = { profile: getAIProfile(u.level) };
		} else {
			o.data = u.data;
			o.equip = u.equip;
		}
		o.title = "#" + u.id; // u.profile.title;
		// o.image = u.profile.image;
		$rec.players.push(o);
	}
	$data._record = true;
}
function stopRecord() {
	$data._record = false;
}
function recordEvent(data) {
	if ($data._replay) return;
	if (!$rec) return;
	var i, _data = data;

	if (!data.hasOwnProperty('type')) return;
	if (data.type == "room") return;
	if (data.type == "obtain") return;
	data = {};
	for (i in _data) data[i] = _data[i];
	if (data.profile) data.profile = { id: data.profile.id, title: "#" + data.profile.id };
	if (data.user) data.user = { id: data.user.profile.id, profile: { id: data.user.profile.id, title: "#" + data.user.profile.id }, data: { score: 0 }, equip: {} };

	$rec.events.push({
		data: data,
		time: (new Date()).getTime() - $rec.time
	});
}
function clearBoard() {
	$data._relay = false;
	$data._sel = null;
	$data._sdk = null;
	// APL (Bad Apple) 정리
	if ($data._aplInterval) {
		clearInterval($data._aplInterval);
		$data._aplInterval = null;
	}
	if ($data._aplMode) {
		$data._aplMode = false;
		if ($_sound['apple']) {
			$_sound['apple'].stop();
			delete $_sound['apple'];
		}
		// 메모리 해제
		if (window.badAppleFrames) window.badAppleFrames = null;
	}
	loading();
	$stage.game.here.css('top', '');
	if (mobile) {
		$stage.game.here.css('opacity', 0.5).show();
	} else {
		$stage.game.here.hide();
	}
	$stage.dialog.result.hide();
	$stage.dialog.dress.hide();
	$stage.dialog.charFactory.hide();
	$stage.dialog.wardrobe.hide();
	$stage.dialog.cfAuto.hide();
	$(".jjoriping,.rounds,.game-body").removeClass("cw");
	$(".jjoriping,.game-body").removeClass("flip");
	$(".jjoriping,.rounds,.game-body").removeClass("landgrab");
	$(".jjoriping,.game-body").removeClass("center-board");
	$(".jjoriping,.rounds,.game-body").removeClass("wordcollect wc-round-active");
	$(".jjoriping").removeClass("wordgather");
	if ($lib.Rhythm) $lib.Rhythm.cleanup();
	if ($lib.Rtype) $lib.Rtype.cleanup();
	imgClearTimers(); // 아이엠 그라운드 남은 박 소리·글자
	if ($data._wcNight) {
		$data._wcNight.remove();
		$data._wcNight = null;
	}
	$(".jjoriping").css({ "float": "", "margin": "" });
	// Small-mode class is managed by updateRoom() based on player count, don't remove it here
	$stage.game.display.removeClass("raingame-board brawl-quad unison-q img-display mk-line").css({ 'white-space': '', 'font-size': '' }).empty();
	$stage.game.chain.hide();
	$stage.game.hints.empty().hide();
	$stage.game.cwcmd.hide();
	$stage.game.bb.hide();
	$stage.game.round.empty();
	$stage.game.history.empty();
	$stage.game.items.show().css('opacity', 0);
	$(".jjo-turn-time .graph-bar").width(0).css({ 'float': "", 'text-align': "", 'background-color': "" }).removeClass("overflow").html("");
	$(".jjo-round-time .graph-bar").width(0).css({ 'float': "", 'text-align': "" }).removeClass("round-extreme").html("");
	$(".game-user-bomb").removeClass("game-user-bomb");
	$("#raingame-strategy").hide();
}
// ========== 크레이지 믹스 (XCT·XCM·XCB): 라운드마다 다른 모드 ==========
// 서버(room.js crazy*)가 라운드마다 방 모드를 바꿔 끼우고 방 정보를 보낸 뒤 crazyIntro(안내판 10초)를 보낸다.
// 라운드가 끝나면 crazyRoundEnd로 자기 PP만 받는다. 게임 끝 결과창은 점수 대신 PP 합 (roundEnd의 data.crazy)
function isCrazyRoom() {
	var r = $data.room && RULE[MODE[$data.room.mode]];

	return !!(r && r.rule === 'Crazy');
}
// 안내판·PP 표시 판: 게임 상자 위를 덮는다 (새 글자는 span 대신 div — 전역 span 숨김)
function crazyOverlay() {
	var $o = $("#crazy-overlay");

	if (!$o.length) $o = $("<div>").attr('id', "crazy-overlay").addClass("crazy-overlay").hide().appendTo($stage.box.game);
	return $o;
}
function crazyHideOverlay() {
	clearInterval($data._crazyTimer);
	$("#crazy-overlay").hide().empty();
}
// 라운드가 바뀔 때: 앞 모드의 판을 비우고 점수를 0으로 되돌린 뒤 새 모드 화면으로 다시 그림 (gameReady에서 소리·상자 움직임만 뺀 것)
function crazyTransition() {
	var i, u;

	chaosResetVisual();
	$data._survivalLeftPlayers = {};
	for (i in $data.room.players) {
		u = $data.users[$data.room.players[i]] || $data.robots[$data.room.players[i].id];
		if (!u || !u.game) continue;
		u.game.score = 0;
		u.game.alive = true;
		delete $data["_s" + $data.room.players[i]];
	}
	delete $data.lastFail;
	$data.failCombo = 0;
	$data.mission = null;
	$('.game-user-ko').removeClass('game-user-ko');
	$('.survival-ko').removeClass('survival-ko');
	$('.survival-ko-score').removeClass('survival-ko-score');
	clearBoard();
	updateRoom(true);
	// 신 UI 판 틀(라운드 칩·체인 칸)은 제시어(game.title)가 있어야 그림: 아직이면 다음 방 정보에서 ('room')
	$data._crazyBoardPending = true;
	if ($data.room.game.title) {
		$data._crazyBoardPending = false;
		if (NK.active) NK.prepareBoard();
	}
}
// 안내판 남은 시간 막대: 줄어드는 막대 위에 "7초 뒤 시작". total = 막대 전체 길이(서버 introMs)
// window.setInterval은 tail.js가 지우므로 head.js의 _setInterval을 씀
function crazyCountdown($c, ms, total) {
	var end = (new Date()).getTime() + (ms || 0);
	var $fill = $("<div>").addClass("crazy-bar-fill");
	var $txt = $("<div>").addClass("crazy-bar-text");

	total = total || ms || 1;
	$c.empty().append($fill, $txt);
	clearInterval($data._crazyTimer);
	function tick() {
		var rest = Math.max(0, end - (new Date()).getTime());

		$fill.css('width', (100 * Math.min(1, rest / total)) + "%");
		$txt.text(L['crazyStartIn'].replace("{0}", Math.ceil(rest / 1000)));
		if (rest <= 0) clearInterval($data._crazyTimer);
	}
	tick();
	$data._crazyTimer = _setInterval(tick, 100);
}
function crazyShowIntro(d) {
	var $o, $rules, $count, i, name, u;
	var topics = [];

	if (!$data.room || $data._crazyIdx === d.index) return;
	$data._crazyIdx = d.index;
	crazyTransition();
	$o = crazyOverlay().removeClass("crazy-overlay-end").empty()
		.append($("<div>").addClass("crazy-round").text(L['crazyRound'] + " " + (d.index + 1) + " / " + d.total))
		.append($("<div>").addClass("crazy-mode").html(L['mode' + MODE[d.mode]]))
		.append($("<div>").addClass("crazy-desc").html(L['modex' + d.mode] || ""));
	if (d.kind) $o.append($("<div>").addClass("crazy-meta").text(L[d.kind === 'coop' ? 'crazyCoop' : 'crazySurvival']));
	if (d.questions > 1) $o.append($("<div>").addClass("crazy-meta").text(L['crazyQuestions'].replace("{0}", d.questions)));
	for (i in d.injpick) if (L['theme_' + d.injpick[i]]) topics.push(L['theme_' + d.injpick[i]]);
	for (i in d.quizpick) if (L['quiz_' + d.quizpick[i]]) topics.push(L['quiz_' + d.quizpick[i]]);
	if (topics.length) $o.append($("<div>").addClass("crazy-meta").text(L['crazyTopic'] + ": " + topics.join(", ")));
	if (d.drawer && (u = $data.users[d.drawer])) $o.append($("<div>").addClass("crazy-meta").text(L['crazyDrawer'] + ": " + (u.profile.title || u.profile.name)));
	$o.append($("<div>").addClass("crazy-rules-title").html(L['crazyRules']));
	if (d.rules && d.rules.length) {
		$rules = $("<div>").addClass("crazy-rules");
		for (i in d.rules) {
			name = d.rules[i];
			$rules.append($("<div>").addClass("crazy-rule")
				.append($("<div>").addClass("crazy-rule-name").html(L['opt' + name] || name))
				.append($("<div>").addClass("crazy-rule-expl").html(L['expl' + name] || ""))
			);
		}
		$o.append($rules);
	} else {
		$o.append($("<div>").addClass("crazy-rule-none").html(L['crazyNoRules']));
	}
	$o.append($count = $("<div>").addClass("crazy-bar"));
	crazyCountdown($count, d.ms, d.introMs);
	$o.show();
}
// 라운드 끝: 자기 PP만 (서버가 사람마다 따로 보냄)
function crazyShowRoundEnd(d) {
	var $o = crazyOverlay().addClass("crazy-overlay-end").empty();

	clearInterval($data._crazyTimer);
	$stage.game.here.hide();
	$o.append($("<div>").addClass("crazy-round").text(L['crazyRound'] + " " + (d.index + 1) + " / " + d.total + " " + L['crazyRoundOver']));
	// 협동 게임 목표를 채운 라운드: 일반 게임 끝(roundEnd)처럼 "성공!"
	if (d.coopSuccess) {
		$o.append($("<div>").addClass("crazy-meta").html(L['coopSuccess']));
		playSound('success');
	}
	if (d.none) {
		$o.append($("<div>").addClass("crazy-warn").html(L['crazyNoPPRound']));
	} else {
		$o.append($("<div>").addClass("crazy-pp-label").html(L['crazyPPGain']))
			.append($("<div>").addClass("crazy-pp").text("+" + commify(d.pp) + " PP"));
		notice(L['crazyRound'] + " " + (d.index + 1) + " " + L['crazyPPGain'] + ": +" + commify(d.pp) + " PP");
	}
	$o.show();
}
function drawRound(round) {
	var i;
	var total = $data.room.round;
	var isTwoRow = mobile && total > 10;
	var topCount = isTwoRow ? Math.ceil(total / 2) : total;

	$stage.game.round.toggleClass("rounds-2row", isTwoRow);
	$stage.game.round.empty();
	for (i = 0; i < total; i++) {
		if (i == topCount) $stage.game.round.append($("<br>"));
		$stage.game.round.append($l = $("<label>").html($data.room.game.title[i]));
		if ((i + 1) == round) $l.addClass("rounds-current");
	}
	if (NK.active) NK.renderGameHead(round);
}
function turnGoing() {
	route("turnGoing");
}
function turnHint(data) {
	route("turnHint", data);
}
function turnError(code, text) {
	$stage.game.display.empty().append($("<label>").addClass("game-fail-text")
		.text((L['turnError_' + code] ? (L['turnError_' + code] + (text ? ": " : "")) : "") + text)
	);
	playSound('fail');
	if (code === 411 && NK.active) NK.pulseHistory(text);
	clearTimeout($data._fail);
	$data._fail = addTimeout(function () {
		// 계산 릴레이 / 네글자 이어말하기 모드에서는 _question을 복원, 다른 모드에서는 _char를 복원
		var restoreContent = ($data.room && (MODE[$data.room.mode] === 'CRL' || MODE[$data.room.mode] === 'K4R'))
			? $data._question
			: $data._char;
		$stage.game.display.html(restoreContent);
	}, 1800);
}
function getScore(id) {
	if ($data._replay) {
		var u = $rec.users[id];
		return u ? u.game.score : 0;
	} else {
		var u = $data.users[id] || $data.robots[id];
		return u ? u.game.score : 0;
	}
}
function addScore(id, score, totalScore) {
	var u;
	if ($data._replay) u = $rec.users[id];
	else u = $data.users[id] || $data.robots[id];

	if (u && u.game) {
		// totalScore가 있으면 서버 점수로 동기화 (봇 점수 비주얼 버그 수정)
		if (typeof totalScore === 'number') {
			u.game.score = totalScore;
		} else {
			// 늦게 도착한 'user' 이벤트가 game.score를 undefined로 덮어쓴 경우 NaN 방지
			if (typeof u.game.score !== 'number' || isNaN(u.game.score)) u.game.score = 0;
			u.game.score += score;
		}
	}
}
function drawObtainedScore($uc, $sc) {
	// 카오스 플러스 점수 가리기: 얻은 점수·데미지는 +? / -?로 (숫자로 시작하는 표시만)
	if ($data._chaosHideScore) {
		var _t = $sc.text();
		if (/^\s*[+-]?\d/.test(_t)) $sc.text((/^\s*-/.test(_t) ? "-" : "+") + "?");
	}
	$uc.append($sc);
	addTimeout(function () { $sc.remove(); }, 2000);

	return $uc;
}

// ========== 카오스 플러스 시각 효과 (점수 가리기 / 차례 숨기기) ==========
// 점수 가리기를 켜고 끌 때 모든 카드의 점수를 다시 그림 (KO 카드는 그대로)
function setChaosHideScore(on) {
	var seq = $data.room && $data.room.game && $data.room.game.seq;

	$data._chaosHideScore = on;
	if (!seq) return;
	seq.forEach(function (t) {
		var id = (t && t.id) ? t.id : t;
		var u = $data.users[id] || $data.robots[id];
		var o = $data["_s" + id];

		if ($("#game-user-" + id).hasClass("game-user-ko")) return;
		if (o) drawScore(o.$obj, Math.round(o.now));
		else if (u && u.game && typeof u.game.score === 'number') drawScore($("#game-user-" + id + " .game-user-score"), u.game.score);
	});
}
// 차례 숨기기: 규칙의 turnStart가 붙인 차례 강조를 표시 없는 chaos-cur로 바꾸고, 입력창을 남의 차례 모양으로
// (데스크톱은 입력창 숨김 — 채팅칸으로 그대로 제출, 신 UI는 남의 차례와 같은 흐린 칸. 휴대폰은 늘 반투명)
function chaosHideCurrentTurn() {
	$(".game-user-current").removeClass("game-user-current").addClass("chaos-cur").css('border-color', '');
	if ($data._replay) return;
	mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();
}
function chaosRestoreCurrentTurn() {
	$(".chaos-cur").removeClass("chaos-cur").addClass("game-user-current");
}
// 라운드가 바뀌거나 게임이 끝나면 서버 상태와 함께 초기화
function chaosResetVisual() {
	$(".chaos-cur").removeClass("chaos-cur");
	$data._chaosHideTurn = false;
	if ($data._chaosHideScore) setChaosHideScore(false);
}

// ========== 서바이벌 모드 공통 클라이언트 함수 ==========

/**
 * 서바이벌 모드 KO 처리 (타임아웃 또는 데미지로 인한 KO)
 * @param {string} id - 현재 턴 플레이어 ID
 * @param {Object} data - turnEnd 데이터
 * @param {jQuery} $sc - 점수 표시 요소
 * @param {jQuery} $uc - 현재 유저 요소
 * @returns {boolean} KO 처리가 되었으면 true (이후 로직 스킵)
 */
function handleSurvivalKO(id, data, $sc, $uc) {
	if (!data.survival || !data.ko) return false;

	var koTarget = data.target || id;
	applySurvivalKODisplay(koTarget);

	var koUser = $data.users[koTarget] || $data.robots[koTarget];
	if (koUser && koUser.game) {
		koUser.game.alive = false;
		koUser.game.score = 0;
	}

	playSound('KO');
	playSound('timeout');
	$sc.addClass("lost");
	$(".game-user-current").addClass("game-user-bomb");
	mobile ? $stage.game.here.css('opacity', 0.5).show() : $stage.game.here.hide();

	drawObtainedScore($uc, $sc).removeClass("game-user-current").css('border-color', '');
	return true;
}

/**
 * 서바이벌 모드 데미지 처리 (정답 입력 시 다음 플레이어에게 데미지)
 * @param {Object} data - turnEnd 데이터
 */
function handleSurvivalDamage(data) {
	if (!data.survival || !data.survivalDamage) return;

	var dmgInfo = data.survivalDamage;
	var $dmgTarget = $(document.getElementById("game-user-" + dmgInfo.targetId));

	var dmgUser = $data.users[dmgInfo.targetId] || $data.robots[dmgInfo.targetId];
	if (dmgUser && dmgUser.game) {
		dmgUser.game.score = dmgInfo.newHP;
	}

	if ($dmgTarget.length) {
		$dmgTarget.addClass("survival-damage");
		addTimeout(function () {
			$dmgTarget.removeClass("survival-damage");
		}, 500);

		var $dmgSc = $("<div>")
			.addClass("deltaScore damage")
			.css('color', '#FF6666')
			.text("-" + dmgInfo.damage);
		drawObtainedScore($dmgTarget, $dmgSc);

		if (dmgInfo.ko) {
			// 기존 스코어 애니메이션 취소 (KO 텍스트 덮어쓰기 방지)
			var existingAnim = $data["_s" + dmgInfo.targetId];
			if (existingAnim) {
				clearTimeout(existingAnim.timer);
				delete $data["_s" + dmgInfo.targetId];
			}
			applySurvivalKODisplay(dmgInfo.targetId);

			if (dmgUser && dmgUser.game) {
				dmgUser.game.alive = false;
			}
			playSound('KO');
			playSound('timeout');
		} else {
			updateScore(dmgInfo.targetId, dmgInfo.newHP);
		}
	}
}
/**
 * 서바이벌 KO 상태를 DOM에 반영하는 공통 함수
 * @param {string} targetId - KO된 플레이어/봇 ID
 */
function applySurvivalKODisplay(targetId) {
	var el = document.getElementById("game-user-" + targetId);
	if (!el) return;
	var $el = $(el);
	$el.find(".game-user-image").addClass("survival-ko");
	$el.find(".game-user-score").text("KO").addClass("survival-ko-score");
	$el.addClass("game-user-ko");
}
// ========== 서바이벌 모드 공통 끝 ==========
function turnEnd(id, data) {
	route("turnEnd", id, data);
}
function roundEnd(result, data) {
	if (!data) data = {};
	var i, o, r;
	var $b = $(".result-board").empty();
	var $o, $p;
	var lvUp, sc;
	var addit, addp;

	// 게임 입력창 숨기기 및 relay 플래그 초기화
	// (게임 끝 후 채팅이 relay=true로 전송되어 서버에서 차단되는 문제 방지)
	if (NK.active) NK.holdGameLayout();
	$stage.game.here.hide();
	$data._relay = false;

	$(".result-me-expl").empty();
	if (data.crazy && data.crazy.void) notice(L['crazyVoid']);
	if (data && data.coopSuccess) {
		$stage.game.display.removeClass("raingame-board").html(L['coopSuccess']);
		playSound('success');
	} else {
		$stage.game.display.removeClass("raingame-board").html(L['roundEnd']);
	}
	$data._resultPage = 1;
	$data._result = null;
	for (i in result) {
		r = result[i];
		if ($data._replay) {
			o = $rec.users[r.id];
		} else {
			o = $data.users[r.id] || $data.robots[r.id];
		}
		if (!o) {
			o = NULL_USER;
		}
		if (!o.data) continue;
		if (!r.reward) continue;

		r.reward.score = $data._replay ? 0 : Math.round(r.reward.score);
		lvUp = getLevel(sc = o.data.score) > getLevel(o.data.score - r.reward.score);

		// 서바이벌 옵션·항상 서바이벌 모드: 생존/사망 + (공격: n) 표시
		var survivalRule = $data.room && RULE[MODE[$data.room.mode]];
		var isSurvival = $data.room && (($data.room.opts && $data.room.opts.survival) || (survivalRule && survivalRule.survival));
		var isKO = isSurvival && r.alive === false;
		var chainLabel = L['chainCount'] || 'Chain';
		var scoreDisplay = data.crazy
			? (commify(r.score || 0) + " PP") // 크레이지 믹스: 점수 칸에 PP 합 (순위도 PP 순)
			: data.chains
			? (commify(data.chains[r.id] || 0) + " " + chainLabel)
			: data.scores
				? (L['avg'] + " " + commify(data.scores[r.id]) + L['kpm'])
				: (isSurvival && typeof r.hp === 'number')
					// 스피드퀴즈 서바이벌: 생존이면 남은 체력만, 탈락이면 "사망"만 (사용자 지시)
					? (isKO ? L['survivalDead'] : commify(r.hp) + " HP")
				: isSurvival
					? ((isKO ? L['survivalDead'] : L['survivalAlive']) + " (" + L['survivalAttack'] + ": " + commify(r.attack || 0) + ")")
					: (commify(r.score || 0) + L['PTS']);

		$b.append($o = $("<div>").addClass("result-board-item")
			.append($p = $("<div>").addClass("result-board-rank").html(r.rank + 1))
			.append(getLevelImage(sc).addClass("result-board-level"))
			.append($("<div>").addClass("result-board-name").text(o.profile.title || o.profile.name))
			.append($("<div>").addClass("result-board-score")
				.html(scoreDisplay)
			)
			.append($("<div>").addClass("result-board-reward").html(r.reward.score ? ("+" + commify(r.reward.score)) : "-"))
			.append($("<div>").addClass("result-board-lvup").css('display', lvUp ? "block" : "none")
				.append($("<i>").addClass("fa fa-arrow-up"))
				.append($("<div>").html(L['lvUp']))
			)
		);
		if (isSurvival) $o.addClass("survival-result");
		if (isKO) $o.addClass("survival-ko-result");
		if (o.game.team) $p.addClass("team-" + o.game.team);
		if (r.id == $data.id) {
			r.exp = o.data.score - r.reward.score;
			r.level = getLevel(r.exp);
			$data._result = r;
			$o.addClass("result-board-me");
			$(".result-me-expl").append(explainReward(r.reward._score, r.reward._money, r.reward._blog));
		}
	}
	$(".result-me").css('opacity', 0);
	$data._coef = 0;
	if ($data._result) {
		addit = $data._result.reward.score - $data._result.reward._score;
		addp = $data._result.reward.money - $data._result.reward._money;

		$data._result._exp = $data._result.exp;
		$data._result._score = $data._result.reward.score;
		$data._result._bonus = addit;
		$data._result._boing = $data._result.reward._score;
		$data._result._addit = addit;
		$data._result._addp = addp;

		if (addit > 0) {
			addit = "<label class='result-me-bonus'>(+" + commify(addit) + ")</label>";
		} else addit = "";
		if (addp > 0) {
			addp = "<label class='result-me-bonus'>(+" + commify(addp) + ")</label>";
		} else addp = "";

		notice(L['scoreGain'] + ": " + commify($data._result.reward.score) + ", " + L['moneyGain'] + ": " + commify($data._result.reward.money));
		$(".result-me").css('opacity', 1);
		$(".result-me-score").html(L['scoreGain'] + " +" + commify($data._result.reward.score) + addit);
		$(".result-me-money").html(L['moneyGain'] + " +" + commify($data._result.reward.money) + addp);
	}
	function roundEndAnimation(first) {
		var v, nl;
		var going;

		$data._result.goal = EXP[$data._result.level - 1];
		$data._result.before = EXP[$data._result.level - 2] || 0;
		/*if(first){
			$data._result._before = $data._result.before;
		}*/
		if ($data._result.reward.score > 0) {
			v = $data._result.reward.score * $data._coef;
			if (v < 0.05 && $data._coef) v = $data._result.reward.score;

			$data._result.reward.score -= v;
			$data._result.exp += v;
			nl = getLevel($data._result.exp);
			if ($data._result.level != nl) {
				$data._result._boing -= $data._result.goal - $data._result._exp;
				$data._result._exp = $data._result.goal;
				playSound('lvup');
			}
			$data._result.level = nl;

			addTimeout(roundEndAnimation, 50);
		}
		going = $data._result.exp - $data._result._exp;
		draw('before', $data._result._exp, $data._result.before, $data._result.goal);
		draw('current', Math.min(going, $data._result._boing), 0, $data._result.goal - $data._result.before);
		draw('bonus', Math.max(0, going - $data._result._boing), 0, $data._result.goal - $data._result.before);

		$(".result-me-level-body").html(getLevelText($data._result.level));
		$(".result-me-score-text").html(commify(Math.round($data._result.exp)) + " / " + commify($data._result.goal));
	}
	function draw(phase, val, before, goal) {
		$(".result-me-" + phase + "-bar").width((val - before) / (goal - before) * 100 + "%");
	}
	function explainReward(orgX, orgM, list) {
		var $sb, $mb;
		var $R = $("<div>")
			.append($("<h4>").html(L['scoreGain']))
			.append($sb = $("<div>"))
			.append($("<h4>").html(L['moneyGain']))
			.append($mb = $("<div>"));

		row($sb, L['scoreOrigin'], orgX);
		row($mb, L['moneyOrigin'], orgM);
		list.forEach(function (item) {
			var from = item.charAt(0);
			var type = item.charAt(1);
			var target = item.slice(2, 5);
			var value = Number(item.slice(5));
			var $t, vtx, org;

			if (target == 'EXP') $t = $sb, org = orgX;
			else if (target == 'MNY') $t = $mb, org = orgM;

			if (type == 'g') vtx = "+" + (org * value).toFixed(1);
			else if (type == 'h') vtx = "+" + Math.floor(value);

			row($t, L['bonusFrom_' + from], vtx);
		});
		function row($t, h, b) {
			$t.append($("<h5>").addClass("result-me-blog-head").html(h))
				.append($("<h5>").addClass("result-me-blog-body").html(b));
		}
		return $R;
	}
	addTimeout(function () {
		showDialog($stage.dialog.result);
		if ($data._result) roundEndAnimation(true);
		$stage.dialog.result.css('opacity', 0).animate({ opacity: 1 }, 500);
		addTimeout(function () {
			$data._coef = 0.05;
		}, 500);
	}, 2000);
	stopRecord();
}
function drawRanking(ranks) {
	var $b = $(".result-board").empty();
	var $o, $v;
	var me;

	$data._resultPage = 2;
	if (!ranks) return $stage.dialog.resultOK.trigger('click');
	for (i in ranks.list) {
		r = ranks.list[i];
		o = $data.users[r.id] || {
			profile: { title: L['hidden'] }
		};
		me = r.id == $data.id;

		$b.append($o = $("<div>").addClass("result-board-item")
			.append($("<div>").addClass("result-board-rank").html(r.rank + 1))
			.append(getLevelImage(r.score).addClass("result-board-level"))
			.append($("<div>").addClass("result-board-name").text(o.profile.title || o.profile.name))
			.append($("<div>").addClass("result-board-score").html(commify(r.score) + L['PTS']))
			.append($("<div>").addClass("result-board-reward").html(""))
			.append($v = $("<div>").addClass("result-board-lvup").css('display', me ? "block" : "none")
				.append($("<i>").addClass("fa fa-arrow-up"))
				.append($("<div>").html(ranks.prev - r.rank))
			)
		);

		if (me) {
			if (ranks.prev - r.rank <= 0) $v.hide();
			$o.addClass("result-board-me");
		}
	}
}
function kickVoting(target) {
	var op = $data.users[target].profile;

	$("#kick-vote-text").text((op.title || op.name) + L['kickVoteText']);
	$data.kickTime = 10;
	$data._kickTime = 10;
	$data._kickTimer = addTimeout(kickVoteTick, 1000);
	showDialog($stage.dialog.kickVote);
}
function kickVoteTick() {
	$(".kick-vote-time .graph-bar").width($data.kickTime / $data._kickTime * 300);
	if (--$data.kickTime > 0) $data._kickTimer = addTimeout(kickVoteTick, 1000);
	else $stage.dialog.kickVoteY.trigger('click');
}
function afkWarning(duration) {
	$("#afk-warn-text").text(L['afkWarnText']);
	$data._afkEndTime = Date.now() + duration * 1000;
	$data._afkDuration = duration * 1000;
	clearTimeout($data._afkTimer);
	$data._afkTimer = addTimeout(afkWarnTick, 50);
	showDialog($stage.dialog.afkWarn);
}
function afkWarnTick() {
	var remaining = $data._afkEndTime - Date.now();
	if (remaining <= 0) {
		$(".afk-warn-time .graph-bar").width(0);
		// 바 만료 시에는 서버 킥 타이머가 소켓을 닫음. 클라이언트에서 afkPing을 보내지 않음.
		return;
	}
	$(".afk-warn-time .graph-bar").width(remaining / $data._afkDuration * 300);
	$data._afkTimer = addTimeout(afkWarnTick, 50);
}
function processNormal(word, mean) {
	return $("<label>").addClass("word").html(mean);
}
function processWord(word, _mean, _theme, _wcs) {
	if (!_mean || _mean.indexOf("＂") == -1) return processNormal(word, _mean);
	var $R = $("<label>").addClass("word");
	var means = _mean.split(/＂[0-9]+＂/).slice(1).map(function (m1) {
		return (m1.indexOf("［") == -1) ? [[m1]] : m1.split(/［[0-9]+］/).slice(1).map(function (m2) {
			return m2.split(/（[0-9]+）/).slice(1);
		});
	});
	var types = _wcs ? _wcs.map(function (_wc) {
		return L['class_' + _wc];
	}) : [];
	var themes = _theme ? _theme.split(',').map(function (_t) {
		return L['theme_' + _t];
	}) : [];
	var ms = means.length > 1;

	means.forEach(function (m1, x1) {
		var $m1 = $("<label>").addClass("word-m1");
		var m1s = m1.length > 1;

		if (ms) $m1.append($("<label>").addClass("word-head word-m1-head").html(x1 + 1));
		m1.forEach(function (m2, x2) {
			var $m2 = $("<label>").addClass("word-m2");
			var m2l = m2.length;
			var m2s = m2l > 1;
			var tl = themes.splice(0, m2l);

			if (m1s) $m2.append($("<label>").addClass("word-head word-m2-head").html(x2 + 1));
			m2.forEach(function (m3, x3) {
				var $m3 = $("<label>").addClass("word-m3");
				var _t = tl.shift();

				if (m2s) $m3.append($("<label>").addClass("word-head word-m3-head").html(x3 + 1));
				if (_t) $m3.append($("<label>").addClass("word-theme").html(_t));
				$m3.append($("<label>").addClass("word-m3-body").html(formMean(m3)));

				$m2.append($m3);
			});
			$m1.append($m2);
		});
		$R.append($m1);
	});
	function formMean(v) {
		return v.replace(/\$\$[^\$]+\$\$/g, function (item) {
			var txt = item.slice(2, item.length - 2)
				.replace(/\^\{([^\}]+)\}/g, "<sup>$1</sup>")
				.replace(/_\{([^\}]+)\}/g, "<sub>$1</sub>")
				.replace(/\\geq/g, "≥")
				;

			return "<equ>" + txt + "</equ>";
		})
			.replace(/\*\*([^\*]+)\*\*/g, "<sup>$1</sup>")
			.replace(/\*([^\*]+)\*/g, "<sub>$1</sub>");
	}
	return $R;
}
function getCharText(char, subChar, wordLength) {
	// subChar가 파이프로 구분된 경우 콤마로 표시
	var displaySubChar = subChar ? subChar.split('|').join(', ') : null;
	var kanaReading = getKanaReadingText(char);

	if ($data.room && $data.room.opts && $data.room.opts.drg) {
		char = char.split('').map(function (c) {
			return "<label style='color:" + getRandomColor() + "'>" + c + "</label>";
		}).join('');

		if (displaySubChar) {
			displaySubChar = displaySubChar.split('').map(function (c) {
				return "<label style='color:" + getRandomColor() + "'>" + c + "</label>";
			}).join('');
		}
	}

	var res = char + (displaySubChar ? ("(" + displaySubChar + ")") : "") + kanaReading;

	if (wordLength) res += "<label class='jjo-display-word-length'>(" + wordLength + ")</label>";

	return res;
}
// 가나 발음 보기($data.opts.kr): 클래식 일본어 모드(JSH/JAP/JKT)의 이을 가나 뒤에 발음을 쿵쿵따 글자수 표시와 같은 모양으로 붙임.
// 한국어/냥냥 화면은 한글 발음(あ(아)), 그 밖의 언어(영어/일본어 등)는 헵번식 로마자(あ(a))
var KANA_HANGUL = {
	'あ': '아', 'い': '이', 'う': '우', 'え': '에', 'お': '오',
	'か': '카', 'き': '키', 'く': '쿠', 'け': '케', 'こ': '코',
	'が': '가', 'ぎ': '기', 'ぐ': '구', 'げ': '게', 'ご': '고',
	'さ': '사', 'し': '시', 'す': '스', 'せ': '세', 'そ': '소',
	'ざ': '자', 'じ': '지', 'ず': '즈', 'ぜ': '제', 'ぞ': '조',
	'た': '타', 'ち': '치', 'つ': '츠', 'て': '테', 'と': '토',
	'だ': '다', 'ぢ': '지', 'づ': '즈', 'で': '데', 'ど': '도',
	'な': '나', 'に': '니', 'ぬ': '누', 'ね': '네', 'の': '노',
	'は': '하', 'ひ': '히', 'ふ': '후', 'へ': '헤', 'ほ': '호',
	'ば': '바', 'び': '비', 'ぶ': '부', 'べ': '베', 'ぼ': '보',
	'ぱ': '파', 'ぴ': '피', 'ぷ': '푸', 'ぺ': '페', 'ぽ': '포',
	'ま': '마', 'み': '미', 'む': '무', 'め': '메', 'も': '모',
	'や': '야', 'ゆ': '유', 'よ': '요',
	'ら': '라', 'り': '리', 'る': '루', 'れ': '레', 'ろ': '로',
	'わ': '와', 'ゐ': '이', 'ゑ': '에', 'を': '오', 'ん': '응', 'ゔ': '부'
};
var KANA_ROMAJI = {
	'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
	'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
	'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
	'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
	'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
	'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
	'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
	'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
	'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
	'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
	'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
	'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
	'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
	'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
	'わ': 'wa', 'ゐ': 'i', 'ゑ': 'e', 'を': 'o', 'ん': 'n', 'ゔ': 'vu'
};
function getKanaReadingText(char) {
	if (($data.opts && $data.opts.kr === false) || !$data.room) return "";
	var rule = RULE[MODE[$data.room.mode]];
	if (!rule || rule.rule !== "Classic" || rule.lang !== "ja") return "";
	var lang = localStorage.getItem('kkutu_lang') || 'ko_KR';
	var reading = (lang === 'ko_KR' || lang === 'nya') ? KANA_HANGUL[char] : KANA_ROMAJI[char];
	return reading ? "<label class='jjo-display-word-length'>(" + reading + ")</label>" : "";
}
function getRequiredScore(lv) {
	return Math.round(
		(!(lv % 5) * 0.3 + 1) * (!(lv % 15) * 0.4 + 1) * (!(lv % 45) * 0.5 + 1) * (
			120 + Math.floor(lv / 5) * 60 + Math.floor(lv * lv / 225) * 120 + Math.floor(lv * lv / 2025) * 180
		)
	);
}
function getLevel(score) {
	var i, l = EXP.length;

	for (i = 0; i < l; i++) if (score < EXP[i]) break;
	return i + 1;
}
function getLevelText(lv) {
	return lv > STAR_LEVEL ? "s" + (lv - STAR_LEVEL) : lv;
}
function getLevelImage(score) {
	var lv = getLevel(score) - 1;
	if (lv >= STAR_LEVEL) lv += 15; // 별렙 아이콘은 레벨 팩 16번째 줄(375번 칸)부터
	var lX = (lv % 25) * -100;
	var lY = Math.floor(lv * 0.04) * -100;

	// return getImage("/img/kkutu/lv/lv" + zeroPadding(lv+1, 4) + ".png");
	return $("<div>").css({
		'float': "left",
		'background-image': "url('" + ($data.levelPackUrl || '/img/kkutu/lv/newlv.png') + "')",
		'background-position': lX + "% " + lY + "%",
		'background-size': "2560%"
	});
}
function getImage(url) {
	return $("<div>").addClass("jt-image").css('background-image', "url('" + url + "')");
}
function getOptions(mode, opts, hash, abbr) {
	var R = [abbr && L["mode" + MODE[mode] + "_abbr"] ? L["mode" + MODE[mode] + "_abbr"] : L["mode" + MODE[mode]]];
	var i, k;

	for (i in OPTIONS) {
		k = OPTIONS[i].name.toLowerCase();
		if (opts[k]) R.push(abbr && L['opt' + OPTIONS[i].name + "_abbr"] ? L['opt' + OPTIONS[i].name + "_abbr"] : L['opt' + OPTIONS[i].name]);
	}
	// 크레이지 믹스 게임 중: 방 모드는 라운드 모드로 바뀌어 있으므로 맨 앞에 "크레이지 믹스 (클래식) 2/5"를 붙임 (서버 crazyNext의 opts.crazy)
	if (opts.crazy) {
		k = "mode" + opts.crazy.key;
		R[0] = (abbr && L[k + "_abbr"] ? L[k + "_abbr"] : L[k]) + " " + (opts.crazy.index + 1) + "/" + opts.crazy.total + " · " + R[0];
	}
	if (hash) R.push(opts.injpick.join('|'));

	return hash ? R.toString() : R;
}
function getPickTopicExpl(rule, opts) {
	var topics = [];
	var pickArr, prefix;

	if (rule && rule.opts.indexOf("ijp") != -1 && opts.injpick && opts.injpick.length) {
		pickArr = opts.injpick;
		prefix = "theme_";
		for (var i = 0; i < pickArr.length; i++) {
			var name = L[prefix + pickArr[i]];
			if (name) topics.push(name);
		}
	}
	if (rule && rule.opts.indexOf("qij") != -1 && opts.quizpick && opts.quizpick.length) {
		pickArr = opts.quizpick;
		prefix = "quiz_";
		for (var i = 0; i < pickArr.length; i++) {
			var name = L[prefix + pickArr[i]];
			if (name) topics.push(name);
		}
	}
	// 곡 선택: 고른 곡 이름은 곡 선택 창(#songpick-list)의 이름표에서 가져옴 (무작위면 표시 안 함)
	if (rule && rule.opts.indexOf("spk") != -1 && opts.songpick) {
		var $song = $("#songpick-list input").filter(function () { return this.value === opts.songpick; });
		if ($song.length) topics.push($song.next("label").find(".song-title").text());
	}
	return topics;
}
function setRoomHead($obj, room) {
	var opts = getOptions(room.mode, room.opts, false, false);
	var rule = RULE[MODE[room.mode]];
	var $rm;
	// 크레이지 믹스 게임 중: 라운드 모드의 서바이벌 HP·협동 목표 대신 전체 라운드 수 (roomListBar와 같음)
	var crazy = !!(room.opts && room.opts.crazy);
	var isAlwaysSurvival = !crazy && !!(rule && rule.survival);
	var isSurvival = isAlwaysSurvival || (room.opts && room.opts.survival);
	var isCoop = !crazy && !!(rule && rule.coop);
	var displayRound = crazy ? room.opts.crazy.total : (room.coopTarget !== undefined) ? room.coopTarget : room.round;
	var roundOrHP = isSurvival ? ((room.opts && room.opts.surHP || 500) + " HP") : (displayRound + " " + (isCoop ? L['coopRound'] : L['rounds']));

	$obj.empty()
		.append($("<h5>").addClass("room-head-number").text("[" + (room.practice ? L['practice'] : room.id) + "]"))
		.append($("<h5>").addClass("room-head-title").text(badWords(room.title)))
		.append($rm = $("<h5>").addClass("room-head-mode").html(opts.join(" / ")))
		.append($("<h5>").addClass("room-head-limit").text((mobile ? "" : (L['players'] + " ")) + room.players.length + " / " + room.limit))
		.append($("<h5>").addClass("room-head-round").text(roundOrHP))
		.append($("<h5>").addClass("room-head-time").html(imgroundTimeText(room) || ((Math.round(room.time * 10) / 10) + L['SECOND'])));

	var pickTopics = getPickTopicExpl(rule, room.opts);
	var tooltipWidth = mobile ? 250 : 300;

	setTimeout(function () {
		var isOverflow = $rm[0].scrollWidth > $rm[0].clientWidth;
		if (!isOverflow && !pickTopics.length) return;

		var tooltipHtml = "";
		if (isOverflow) {
			tooltipHtml += opts.join(" / ");
		}
		if (pickTopics.length) {
			if (isOverflow) tooltipHtml += "<br>";
			tooltipHtml += "<h5 style='color: #BBBBBB;'>" + L['pickTopicTitle'] + "</h5>" + pickTopics.join(", ");
		}
		$rm.append($("<div>").addClass("expl pick-topic-expl").css({ 'width': tooltipWidth, 'white-space': "normal", 'text-align': "left" })
			.html(tooltipHtml)
		);
		if (mobile) {
			$rm.off('touchstart.roomhead').on('touchstart.roomhead', function (e) {
				var $e = $(this).children(".expl");
				if ($e.hasClass("expl-active")) {
					$e.removeClass("expl-active");
				} else {
					$(".expl-active").removeClass("expl-active");
					$e.addClass("expl-active").css({
						'left': Math.min(e.originalEvent.touches[0].clientX + 5, $(window).width() - $e.width() - 12),
						'top': Math.min(e.originalEvent.touches[0].clientY + 23, $(window).height() - $e.height() - 12)
					});
				}
				e.stopPropagation();
			});
		}
		global.expl($obj);
	}, 0);

	global.expl($obj);
}
function tryJoin(id) {
	if (!$data.rooms[id]) return;

	if ($data.rooms[id].password) {
		showPrompt(L['putPassword'], "", function (pw) {
			if (pw === null) return; // Cancelled
			join(pw);
		});
	} else {
		join();
	}

	function join(pw) {
		$data._pw = pw;
		send('enter', { id: id, password: pw });
	}
}
function clearChat() {
	$("#Chat").empty();
}
function forkChat() {
	var $cs = $("#Chat,#chat-log-board");
	var lh = $cs.children(".chat-item").last().get(0);

	if (lh) if (lh.tagName == "HR") return;
	$cs.append($("<hr>").addClass("chat-item"));
	$stage.chat.scrollTop(999999999);
}
function badWords(text) {
	if ($data.opts && $data.opts.nf === false) return text;
	return text.replace(BAD, L['captured_nyan']);
}
function chatBalloon(text, id, flag) {
	$("#cb-" + id).remove();
	var offset = ((flag & 2) ? $("#game-user-" + id) : $("#room-user-" + id)).offset();
	// 신 UI 방 화면: 옆이 아니라 캐릭터 위에 띄움 (게임 화면과 같은 아래 꼬리 모양)
	var nkUp = NK.active && !(flag & 2);
	var img = (flag == 2 || nkUp) ? "chat-balloon-bot" : "chat-balloon-tip";
	var $obj = $("<div>").addClass("chat-balloon");
	var targetWidth = 0, nkFit = false;
	if ((flag & 2) && $data.room && $data.room.game && $data.room.game.seq && $data.room.game.seq.length > 8 && !isPlayerScroll()) {
		$obj.addClass("small-balloon");
		var $target = $("#game-user-" + id);
		if ($target.length) targetWidth = $target.width();
	} else if ((flag & 2) && NK.active && !NK.phone) {
		// 신 UI 데스크톱 게임 화면: 말풍선 폭 = 카드 폭 (말풍선 글자가 커서 기존 폭은 줄이 많고, 좁은 카드에서는 옆 말풍선과 겹침)
		targetWidth = $("#game-user-" + id).outerWidth() || 0;
		nkFit = true;
	}
	$obj.attr('id', "cb-" + id)
		.append($("<div>").addClass("jt-image " + img))
	[(flag == 2 || nkUp) ? 'prepend' : 'append']($("<h4>").text(text));
	var ot, ol;

	if (!offset) return;
	if ((flag & 2) && isPlayerScroll()) offset = clampPlayerScrollOffset(offset, $("#game-user-" + id));
	$stage.balloons.append($obj);
	// 높이(ot)를 재기 전에 폭부터 맞춤 — 폭이 줄면 줄 수가 늘어남
	if (nkFit && targetWidth) $obj.width(targetWidth);
	if (flag == 1) ot = 0, ol = 220;
	else if (flag == 2) ot = 35 - $obj.height(), ol = -2;
	else if (flag == 3) ot = 5, ol = 210;
	else ot = 40, ol = 110;
	if (nkUp) {
		var $img = $("#room-user-" + id + " .room-user-image");
		if ($img.length) {
			offset = $img.offset();
			ot = 8 - $obj.height();
			// 말풍선 폭은 CSS가 정함 (데스크톱 신 UI 160px, 그 밖 123px)
			ol = ($img.outerWidth() - $obj.outerWidth()) / 2;
		}
	}

	if (targetWidth) {
		$obj.width(targetWidth);
		// Adjust left offset explicitly to align because width changed? 
		// Original 'ol = -2' relies on 123px width centering or overflow. 
		// If width matches card, left should be offset.left (ol=0).
		ol = 0;
	}

	// offset()은 화면 값, 말풍선의 위치는 CSS 값 → UI 배율로 나눔 (기본 UI는 1)
	$obj.css({ top: offset.top / NK.gameZoom + ot, left: offset.left / NK.gameZoom + ol });
	addTimeout(function () {
		$obj.animate({ 'opacity': 0 }, 500, function () { $obj.remove(); });
	}, 2500);
}
// 핵 규칙: 게임 중에는 사람 자리를 분신 봇이 차지하므로 그 사람의 말풍선을 분신 위에 띄운다
function hackBalloonId(id) {
	var seq = $data.room.gaming && $data.room.opts && $data.room.opts.hack && $data.room.game && $data.room.game.seq;
	var i;

	if (seq) for (i in seq) if (seq[i] && seq[i].hackOf === id) return seq[i].id;
	return id;
}
function chat(profile, msg, from, timestamp) {
	var time = timestamp ? new Date(timestamp) : new Date();
	var equip = $data.users[profile.id] ? $data.users[profile.id].equip : {};
	var $bar, $msg, $item;
	var link;

	if ($data._shut[profile.title || profile.name]) return;
	if (from) {
		if ($data.opts.dw) return;
		if ($data._wblock[from]) return;
	}
	msg = badWords(msg);
	playSound('k');
	stackChat();
	if (!mobile && $data.room) {
		$bar = ($data.room.gaming ? 2 : 0) + ($(".jjoriping").hasClass("cw") ? 1 : 0);
		chatBalloon(msg, hackBalloonId(profile.id), $bar);
	}
	$stage.chat.append($item = $("<div>").addClass("chat-item")
		.append($bar = $("<div>").addClass("chat-head ellipse").text(profile.title || profile.name))
		.append($msg = $("<div>").addClass("chat-body").text(msg))
		.append($("<div>").addClass("chat-stamp").text(time.toLocaleTimeString()))
	);
	if (timestamp) $bar.prepend($("<i>").addClass("fa fa-video-camera"));
	$bar.on('click', function (e) {
		requestProfile(profile.id);
	});
	$stage.chatLog.append($item = $item.clone());
	$item.append($("<div>").addClass("expl").css('font-weight', "normal").html("#" + String(profile.id || "").substr(0, 5)));

	if (link = msg.match(/https?:\/\/[\w\.\?\/&#%=-_\+]+/g)) {
		msg = $msg.html();
		link.forEach(function (item) {
			var safeItem = item.replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
			msg = msg.replace(item, "<a href='#' style='color: #2222FF;' onclick='tryOpenLink(\"" + safeItem + "\");'>" + safeItem + "</a>");
		});
		$msg.html(msg);
	}
	if (from) {
		if (from !== true) $data._recentFrom = from;
		$msg.html("<label style='color: #7777FF; font-weight: bold;'>&lt;" + L['whisper'] + "&gt;</label>" + $msg.html());
	}
	addonNickname($bar, { equip: equip });
	$stage.chat.scrollTop(999999999);
}
function notice(msg, head) {
	var time = new Date();

	playSound('k');
	stackChat();
	$("#Chat,#chat-log-board").append($("<div>").addClass("chat-item chat-notice")
		.append($("<div>").addClass("chat-head").text(head || L['notice']))
		.append($("<div>").addClass("chat-body").text(msg))
		.append($("<div>").addClass("chat-stamp").text(time.toLocaleTimeString()))
	);
	$stage.chat.scrollTop(999999999);
}
function stackChat() {
	var $v = $("#Chat .chat-item");
	var $w = $("#chat-log-board .chat-item");

	if ($v.length > 99) {
		$v.first().remove();
	}
	if ($w.length > 199) {
		$w.first().remove();
	}
}
// 강화한 아이템 키(상점 id + "__" + 강 수, 예: redbere__3) 풀기 — 서버 Const.itemBase·itemLevel 사본
var ENHANCE_KEY = /^(.+)__([1-9]|10)$/;
function itemBase(key) {
	var m = typeof key === "string" && key.match(ENHANCE_KEY);

	return m ? m[1] : key;
}
function itemLevel(key) {
	var m = typeof key === "string" && key.match(ENHANCE_KEY);

	return m ? Number(m[2]) : 0;
}
// level: 강화 강 수 (0 = 강화 안 함). 그림·설명·효과 원본은 상점 id 것
function iGoods(key) {
	var obj;

	if (key.charAt() == "$") {
		obj = $data.shop[key.slice(0, 4)];
	} else {
		obj = $data.shop[itemBase(key)];
	}
	return {
		_id: key,
		group: obj.group,
		term: obj.term,
		name: iName(key),
		cost: obj.cost,
		image: iImage(key, obj),
		desc: iDesc(key),
		options: obj.options,
		level: itemLevel(key)
	};
}
// 강화한 아이템은 이름 뒤에 강 수 (L.enhanceName)
function iName(key) {
	var lv;

	if (key.charAt() == "$") return L[key.slice(0, 4)][0] + ' - ' + key.slice(4);
	if (!(lv = itemLevel(key))) return L[key][0];
	return L['enhanceName'].replace("{V1}", L[itemBase(key)][0]).replace("{V2}", lv);
}
function iDesc(key) {
	if (key.charAt() == "$") return L[key.slice(0, 4)][1];
	else return L[itemBase(key)][1];
}
function iImage(key, sObj) {
	var obj;
	var gif;

	if (key) {
		if (key.charAt() == "$") {
			return iDynImage(key.slice(1, 4), key.slice(4));
		}
	} else if (typeof sObj == "string") sObj = { _id: "def", group: sObj, options: {} };
	key = itemBase(key); // 강화한 아이템도 같은 그림
	obj = $data.shop[key];
	if (!obj && key) {
		var group = (typeof sObj == "string") ? sObj : sObj.group;
		obj = { _id: key, group: group, options: {} };
	}
	if (!obj) obj = sObj;
	gif = obj.options.hasOwnProperty('gif') ? ".gif" : ".png";
	if (obj.group.slice(0, 3) == "BDG") return "/img/kkutu/moremi/badge/" + obj._id + gif;
	if (obj.group.charAt(0) == 'M') {
		var g = obj.group.slice(1);
		if (g == "hs") {
			var HAND_ITEMS = ["bluecandy", "bokjori", "choco_ice", "lemoncandy", "melon_ice", "pinkcandy", "purple_ice", "rio_seonghwa", "spanner"];
			var SHOES_ITEMS = ["black_oxford", "black_shoes", "brown_oxford", "loosesocks"];
			if (HAND_ITEMS.indexOf(obj._id) != -1) return "/img/kkutu/moremi/hand/" + obj._id + gif;
			if (SHOES_ITEMS.indexOf(obj._id) != -1) return "/img/kkutu/moremi/shoes/" + obj._id + gif;
		}
		return "/img/kkutu/moremi/" + g + "/" + obj._id + gif;
	}
	// Fallback for raw group names (head, eye, etc.)
	if (["head", "eye", "mouth", "skin", "back", "clothes", "fly", "badge", "hs"].indexOf(obj.group) != -1) {
		if (obj.group == "hs") {
			var HAND_ITEMS = ["bluecandy", "bokjori", "choco_ice", "lemoncandy", "melon_ice", "pinkcandy", "purple_ice", "rio_seonghwa", "spanner"];
			var SHOES_ITEMS = ["black_oxford", "black_shoes", "brown_oxford", "loosesocks"];
			if (HAND_ITEMS.indexOf(obj._id) != -1) return "/img/kkutu/moremi/hand/" + obj._id + gif;
			if (SHOES_ITEMS.indexOf(obj._id) != -1) return "/img/kkutu/moremi/shoes/" + obj._id + gif;
		}
		return "/img/kkutu/moremi/" + obj.group + "/" + obj._id + gif;
	}
	return "/img/kkutu/shop/" + obj._id + (obj.group === "NIK" ? gif : ".png"); // 움직이는 이름 아이콘(xmas_nick.gif)
}
function iDynImage(group, data) {
	var canvas = document.createElement("canvas");
	var ctx = canvas.getContext('2d');
	var i;

	canvas.width = canvas.height = 50;
	ctx.font = "24px NBGothic";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	switch (group) {
		case 'WPC':
		case 'WPB':
		case 'WPA':
			i = ['WPC', 'WPB', 'WPA'].indexOf(group);
			ctx.beginPath();
			ctx.arc(25, 25, 25, 0, 2 * Math.PI);
			ctx.fillStyle = ["#DDDDDD", "#A6C5FF", "#FFEF31"][i];
			ctx.fill();
			ctx.fillStyle = ["#000000", "#4465C3", "#E69D12"][i];
			ctx.fillText(data, 25, 25);
			break;
		default:
	}
	return canvas.toDataURL();
}
function queueObtain(data) {
	if ($stage.dialog.obtain.is(':visible')) {
		$data._obtain.push(data);
	} else {
		drawObtain(data);
		showDialog($stage.dialog.obtain, true);
	}
}
function drawObtain(data) {
	playSound('success');
	$("#obtain-image").css('background-image', "url(" + iImage(data.key) + ")");
	$("#obtain-name").html(iName(data.key));
}
function renderMoremi(target, equip) {
	var $obj = $(target).empty();
	var LR = { 'Mlhand': "Mhand", 'Mrhand': "Mhand" };
	var i, key;

	if (!equip) equip = {};
	else equip = $.extend({}, equip); // Create a shallow copy to prevent mutation

	// Easter Egg for 설정 기타의 ??? (nya·lol·nyaj 언어)
	var HAMSTER_HEAD_ITEMS = ['hamster_G', 'hamster_O'];
	var savedLang = localStorage.getItem('kkutu_lang');
	var savedVolume = loadVolumeSettings();
	var easterEggDisabled = savedVolume.noEasterEgg === true;
	var showCatEars = false;

	if (!easterEggDisabled && SECRET_LANG_BASE[savedLang]) {
		if (HAMSTER_HEAD_ITEMS.indexOf(itemBase(equip['Mhead'])) != -1) {
			equip['Mhead'] = 'nekomimi';
		} else {
			showCatEars = true;
		}
	}

	// Easter Egg for 'troll' sound pack
	var showTrollFace = !easterEggDisabled && savedVolume.soundPack === '병맛';
	if (showTrollFace) {
		equip['Meye'] = 'hidden_eye';
		equip['Mmouth'] = 'nocomment';
	}

	// Random Moremi Item (Drug Mode) Logic Removed - Handled in Interval


	for (i in MOREMI_PART) {
		key = 'M' + MOREMI_PART[i];

		$obj.append($("<img>")
			.addClass("moremies moremi-" + key.slice(1))
			.attr('src', iImage(equip[key], LR[key] || key))
			.css({ 'width': "100%", 'height': "100%" })
		);
		if (key == 'Mhead' && showCatEars) {
			$obj.append($("<img>")
				.addClass("moremies moremi-catears")
				.attr('src', iImage('nekomimi', 'Mhead'))
				.css({ 'width': "100%", 'height': "100%" })
			);
		}
	}
	if (key = equip['BDG']) {
		$obj.append($("<img>")
			.addClass("moremies moremi-badge")
			.attr('src', iImage(key))
			.css({ 'width': "100%", 'height': "100%" })
		);
	}
	$obj.children(".moremi-back").after($("<img>").addClass("moremies moremi-body")
		.attr('src', equip.robot ? "/img/kkutu/moremi/robot.png" : "/img/kkutu/moremi/body.png")
		.css({ 'width': "100%", 'height': "100%" })
	);
	$obj.children(".moremi-rhand").css('transform', "scaleX(-1)");

	if (showTrollFace) {
		$obj.append($("<img>")
			.addClass("moremies moremi-trollface")
			.attr('src', iImage('troll', 'Mclothes'))
			.css({ 'width': "100%", 'height': "100%" })
		);
	}
}
function commify(val) {
	var tester = /(^[+-]?\d+)(\d{3})/;

	if (val === null) return "?";

	val = val.toString();
	while (tester.test(val)) val = val.replace(tester, "$1,$2");

	return val;
}
function setLocation(place) {
	if (place) location.hash = "#" + place;
	else location.hash = "";
}
function fail(code) {
	return showAlert(L['error_' + code]);
}
function nickCooldownMessage(remaining) {
	var totalMinutes = Math.max(1, Math.ceil(remaining / 60000));
	var hours = Math.floor(totalMinutes / 60);
	var minutes = totalMinutes % 60;

	return L.error_457.replace("{V1}", hours).replace("{V2}", minutes);
}
function yell(msg) {
	$stage.yell.show().css('opacity', 1).text(msg);
	addTimeout(function () {
		$stage.yell.animate({ 'opacity': 0 }, 3000);
		addTimeout(function () {
			$stage.yell.hide();
		}, 3000);
	}, 1000);
}

// Override playSound for Random Type Sound (Drg Mode)
(function () {
	var checkAndOverride = function () {
		if (typeof playSound === 'function' && !playSound._isOverridden) {
			var originalPlaySound = playSound;
			window.playSound = function (id, loop) {
				var result = originalPlaySound(id, loop);

				// Random Type Sound Logic
				if ($data.room && $data.room.opts && $data.room.opts.drg) {
					var triggers = ['chat', 'Al', 'fail', 'success'];
					var isTrigger = false;

					if (triggers.indexOf(id) >= 0) isTrigger = true;
					// Check As0 ~ As10
					else if (typeof id === 'string' && id.indexOf('As') === 0) {
						var num = parseInt(id.substring(2));
						if (!isNaN(num) && num >= 0 && num <= 10) isTrigger = true;
					}

					if (isTrigger) {
						if (Math.random() < 0.20) {
							var r = Math.floor(Math.random() * 30) + 1;
							try {
								var audio = new Audio('/media/common/' + r + '.mp3');
								audio.volume = $data.muteEff ? 0 : (($data.EffectVolume !== undefined) ? $data.EffectVolume : 0.5);
								audio.play().catch(function (e) { });
							} catch (e) { }
						}
					}
				}
				return result;
			};
			window.playSound._isOverridden = true;
		}
	};

	checkAndOverride();
	setTimeout(checkAndOverride, 100);
	setTimeout(checkAndOverride, 1000);
})();