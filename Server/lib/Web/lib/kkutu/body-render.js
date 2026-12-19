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


// 지금 내 별명: 바꾼 뒤·updateUser 때는 $data.nickname, 접속 직후에는 users의 profile.nickname
function myNickname() {
	var my = $data.users[$data.id];

	return $data.nickname || (my && my.profile && my.profile.nickname) || "";
}
function drawMyDress(avGroup, resetFields) {
	var $view = $("#dress-view");
	var my = $data.users[$data.id];

	// 창(신 UI는 프로필 창 전체)이 닫혀 있으면 그리지 않음. 열 때 /box를 새로 받아 다시 그림 (ready.js profileDress)
	// 이벤트 보상 받기·교환 뒤 닫힌 창의 인벤토리(글자 조각마다 canvas→PNG)를 통째로 다시 그리느라 생기던 렉
	if (!$stage.dialog.dress.is(':visible')) return;
	renderMoremi($view, my.equip);
	$(".dress-type.selected").removeClass("selected");
	$("#dress-type-all").addClass("selected");
	$("#dress-category-select").val($("#dress-category-select option:first").val());
	if (resetFields) {
		$("#dress-nickname").val(myNickname());
		$("#dress-exordial").val(my.exordial);
	}
	drawMyGoods(avGroup || true);
}
function renderGoods($target, preId, filter, equip, onClick, exclude, excludeIds) {
	var $item;
	var list = [];
	var obj, q, g, equipped;
	var isAll = filter === true;
	var i;

	$target.empty();
	if (!equip) equip = {};
	for (i in equip) {
		if (!$data.box.hasOwnProperty(equip[i])) $data.box[equip[i]] = { value: 0 };
	}
	for (i in $data.box) list.push({ key: i, obj: iGoods(i), value: $data.box[i] });
	list.sort(function (a, b) {
		// 같은 아이템의 강화본(id__n)은 강 수 순서로 (이름 글자 순서로는 "(10강)"이 "(2강)"보다 앞에 옴)
		if (itemBase(a.key) === itemBase(b.key)) return a.obj.level - b.obj.level;
		return (a.obj.name < b.obj.name) ? -1 : 1;
	});
	for (i in list) {
		obj = list[i].obj;
		q = list[i].value;
		g = obj.group;
		if (g.substr(0, 3) == "BDG") g = "BDG";
		equipped = (g == "Mhand") ? (equip['Mlhand'] == list[i].key || equip['Mrhand'] == list[i].key) : (equip[g] == list[i].key);

		if (typeof q == "number") q = {
			value: q
		};
		if (!q.hasOwnProperty("value") && !equipped) continue;
		if (!isAll) if (filter.indexOf(obj.group) == -1) continue;
		if (exclude && exclude.indexOf(obj.group) !== -1) continue;
		if (excludeIds && excludeIds.indexOf(list[i].key) !== -1) continue;
		$target.append($item = $("<div>").addClass("dress-item")
			.append(getImage(obj.image).addClass("dress-item-image").html("x" + q.value))
			.append(explainGoods(obj, equipped, q.expire))
		);
		// 강화한 아이템은 칸 왼쪽 위에 +강 수 (span은 전역에서 숨겨져서 label)
		if (obj.level) $item.addClass("dress-item-enh").append($("<label>").addClass("dress-item-lv").text("+" + obj.level));
		$item.attr('id', preId + "-" + obj._id).on('click', onClick);
		if (equipped) $item.addClass("dress-equipped");
	}
	global.expl($target);
}
function drawMyGoods(avGroup) {
	var equip = $data.users[$data.id].equip || {};
	var filter;
	var isAll = avGroup === true;

	$data._avGroup = avGroup;
	if (isAll) filter = true;
	else filter = (avGroup || "").split(',');

	renderGoods($("#dress-goods"), 'dress', filter, equip, function (e) {
		var $target = $(e.currentTarget);
		var id = $target.attr('id').slice(6);
		var item = iGoods(id);
		var isLeft;

		if (e.ctrlKey) {
			if ($target.hasClass("dress-equipped")) return fail(426);
			showConfirm(L['surePayback'] + commify(Math.round((item.cost || 0) * 0.2)) + L['ping'], function (res) {
				if (res) {
					$.post("/payback/" + id, function (res) {
						if (res.error) return fail(res.error);
						showAlert(L['painback']);
						$data.box = res.box;
						$data.users[$data.id].money = res.money;

						drawMyDress($data._avGroup);
						updateUI(false);
					});
				}
			});
		} else if (AVAIL_EQUIP.indexOf(item.group) != -1) {
			if (item.group == "Mhand") {
				showConfirm(L['dressWhichHand'], function (isLeft) {
					requestEquip(id, isLeft);
				});
			} else {
				requestEquip(id);
			}
		} else if (item.group == "CNS") {
			// 백과사전 낱장은 1개·10개·모두 중에서 골라 씀 (사용자 요청 2026-11-16)
			if (id == "dictPage") return askConsumeCount(id);
			showConfirm(L['sureConsume'], function (res) {
				if (res) requestConsume(id, 1);
			});
		}
	});
}
// 소모품 쓰기. count: 개수 또는 "all" — 여러 개는 서버가 1개씩 차례로 쓴 것과 같게 처리 (routes/consume.js)
function requestConsume(id, count) {
	$.post("/consume/" + id, { count: count }, function (res) {
		if (res.error) return fail(res.error);
		if (res.used > 1) notice(L['consumeUsed'].replace("{V1}", commify(res.used)));
		if (res.exp) notice(L['obtainExp'] + ": " + commify(res.exp));
		if (res.money) notice(L['obtainMoney'] + ": " + commify(res.money));
		res.gain.forEach(function (item) { queueObtain(item); });
		$data.box = res.box;
		$data.users[$data.id].data = res.data;
		send('refresh');

		drawMyDress($data._avGroup);
		updateMe();
	});
}
function askConsumeCount(id) {
	var have = Number($data.box[id]) || 0;

	$stage.dialog.consumeText.html(escapeContent(L['consumeHowMany'].replace("{V1}", iName(id)).replace("{V2}", commify(have))).replace(/\n/g, '<br>'));
	$("#consume-ten").prop('disabled', have < 10);
	[["#consume-one", 1], ["#consume-ten", 10], ["#consume-all", "all"]].forEach(function (b) {
		$(b[0]).off('click').on('click', function () {
			$stage.dialog.consume.hide();
			requestConsume(id, b[1]);
		});
	});
	showDialog($stage.dialog.consume, true);
}
function requestEquip(id, isLeft) {
	var my = $data.users[$data.id];
	var part = $data.shop[itemBase(id)].group;
	if (part == "Mhand") part = isLeft ? "Mlhand" : "Mrhand";
	if (part.substr(0, 3) == "BDG") part = "BDG";
	var already = my.equip[part] == id;

	var msg = L[already ? 'sureUnequip' : 'sureEquip'] + ": " + iName(id);
	showConfirm(msg, function (res) {
		if (res) {
			$.post("/equip/" + id, { isLeft: isLeft }, function (res) {
				if (res.error) return fail(res.error);
				$data.box = res.box;
				my.equip = res.equip;

				drawMyDress($data._avGroup);
				send('refresh');
				updateUI(false);
			});
		}
	});
}
// 옷장 (서버: routes/major.js /wardrobe, Web/wardrobe.js) — 칸 4개, 이름 없음. 데스크톱은 한 줄, 휴대폰은 2x2(CSS)
// 칸마다 모레미와 이름 스킨을 입힌 내 별명을 보여 주고, [지금 옷 저장] [입기]. 갖고 있지 않게 된 아이템은 서버가 빼고 알려 줌
function loadWardrobe() {
	$.get("/wardrobe", function (res) {
		if (res.error) return fail(res.error);
		if (!Object.keys($data.shop).length) processShop(function () { drawWardrobe(res); });
		else drawWardrobe(res);
	});
}
function drawWardrobe(res) {
	var $slots = $("#wardrobe-slots").empty();

	$data._wardrobe = res.wardrobe.slots;
	res.wardrobe.slots.forEach(function (p, i) {
		var $view = $("<div>").addClass("moremi wd-view");
		var $nick = $("<div>").addClass("wd-nick");
		var $wear = $("<button>").addClass("wd-wear").text(L['wardrobeWear']).on('click', function () { wearWardrobe(i); });
		var $save = $("<button>").addClass("wd-save").text(L['wardrobeSave']).on('click', function () { saveWardrobe(i); });

		if (p) {
			renderMoremi($view, p.equip);
			$nick.append($("<div>").addClass("users-name ellipse").text(myNickname()));
			addonNickname($nick, { equip: p.equip });
		} else {
			$view.append($("<div>").addClass("wd-empty-text").text(L['wardrobeEmpty']));
			$wear.prop('disabled', true);
		}
		$slots.append($("<div>").addClass("wd-slot" + (p ? "" : " wd-empty"))
			.append($view, $nick, $("<div>").addClass("wd-btns").append($save, $wear)));
	});
	if (res.removed && res.removed.length) {
		showAlert(L['wardrobeRemoved'].replace("{V1}", res.removed.map(function (id) { return L[itemBase(id)] ? iName(id) : id; }).join(", ")));
	}
}
function saveWardrobe(i) {
	function go() {
		$.post("/wardrobe/save/" + i, function (res) {
			if (res.error) return fail(res.error);
			drawWardrobe(res);
		});
	}
	if ($data._wardrobe && $data._wardrobe[i]) showConfirm(L['wardrobeSureSave'], function (ok) { if (ok) go(); });
	else go();
}
function wearWardrobe(i) {
	$.post("/wardrobe/apply/" + i, function (res) {
		if (res.error) return fail(res.error);
		// 장착(requestEquip)과 같게: 받은 상자·착용으로 바꾸고 게임 서버가 다시 읽게 함
		$data.box = res.box;
		$data.users[$data.id].equip = res.equip;
		drawMyDress($data._avGroup);
		send('refresh');
		updateUI(false);
		drawWardrobe(res);
	});
}
function drawCharFactory() {
	var $tray = $("#cf-tray");
	var $dict = $("#cf-dict");
	var $rew = $("#cf-reward");
	var $goods = $("#cf-goods");
	var $cost = $("#cf-cost");

	$data._tray = [];
	$dict.empty();
	$rew.empty();
	$cost.html("");
	$stage.dialog.cfCompose.removeClass("cf-composable");

	renderGoods($goods, 'cf', ['PIX', 'PIY', 'PIZ'], null, function (e) {
		var $target = $(e.currentTarget);
		var id = $target.attr('id').slice(3);
		var bd = $data.box[id];
		var i, c = 0;

		if ($data._tray.length >= 10) return fail(435);
		for (i in $data._tray) if ($data._tray[i] == id) c++;
		if (bd - c > 0) {
			$data._tray.push(id);
			drawCFTray();
		} else {
			fail(434);
		}
	});
	function trayEmpty() {
		$tray.html($("<h4>").css('padding-top', "8px").width("100%").html(L['cfTray']));
	}
	function drawCFTray() {
		var LEVEL = { 'WPC': 1, 'WPB': 2, 'WPA': 3 };
		var gd, word = "";
		var level = 0;

		$tray.empty();
		$(".cf-tray-selected").removeClass("cf-tray-selected");
		$data._tray.forEach(function (item) {
			gd = iGoods(item);
			word += item.slice(4);
			level += LEVEL[item.slice(1, 4)];
			$tray.append($("<div>").addClass("jt-image")
				.css('background-image', "url(" + gd.image + ")")
				.attr('id', "cf-tray-" + item)
				.on('click', onTrayClick)
			);
			$("#cf-\\" + item).addClass("cf-tray-selected");
		});
		$dict.html(L['searching']);
		$rew.empty();
		$stage.dialog.cfCompose.removeClass("cf-composable");
		$cost.html("");
		// 공백 글자 조각('　')은 매칭에서 항상 제외 — 서버 /cf 로직과 동일하게 처리(보상은 word 전체 길이 기준 유지)
		var matchWord = word.replace(/[　★]/g, "");
		tryDict(matchWord, function (res) {
			var blend = false;

			if (res.error) {
				if (matchWord.length == 3) {
					blend = true;
					$dict.html(L['cfBlend']);
				} else return $dict.html(L['wpFail_' + res.error]);
			}
			viewReward(word, level, blend);
			$stage.dialog.cfCompose.addClass("cf-composable");
			if (!res.error) $dict.html(processWord(res.word, res.mean, res.theme, res.type.split(',')));
		});
		if (word == "") trayEmpty();
	}
	function viewReward(text, level, blend) {
		$.get("/cf/" + text + "?l=" + level + "&b=" + (blend ? "1" : ""), function (res) {
			if (res.error) return fail(res.error);

			$rew.empty();
			res.data.forEach(function (item) {
				var bd = iGoods(item.key);
				var rt = (item.rate >= 1) ? L['cfRewAlways'] : ((item.rate * 100).toFixed(1) + '%');

				$rew.append($("<div>").addClass("cf-rew-item")
					.append($("<div>").addClass("jt-image cf-rew-image")
						.css('background-image', "url(" + bd.image + ")")
					)
					.append($("<div>").width(100)
						.append($("<div>").width(100).html(bd.name))
						.append($("<div>").addClass("cf-rew-value").html("x" + item.value))
					)
					.append($("<div>").addClass("cf-rew-rate").html(rt))
				);
			});
			$cost.html(L['cfCost'] + ": " + res.cost + L['ping']);
		});
	}
	function onTrayClick(e) {
		var id = $(e.currentTarget).attr('id').slice(8);
		var bi = $data._tray.indexOf(id);

		if (bi == -1) return;
		$data._tray.splice(bi, 1);
		drawCFTray();
	}
	trayEmpty();
}
// 글자 조합소 자동 조합 (서버: routes/major.js /cf-auto, 고르기는 Web/cf-auto.js)
// 결과 보기 값(가진 글자 조각 수 × 100핑, ★ 제외)을 내고 결과(만들 단어 목록)를 본 뒤에만 조합할 수 있음. 이미 값을 낸 결과가 있으면(10분) 창을 다시 열어도 그대로 보여 줌
function loadCfAuto() {
	$.get("/cf-auto", function (res) {
		if (res.error) return fail(res.error);
		$data._cfaFee = res.fee;
		drawCfAuto(res.plan);
	});
}
// plan: 결과 보기에서 받은 [{ word, tray, cost }] (없으면 null), result: 조합을 마친 응답 (있으면 결과를 보여 줌)
function drawCfAuto(plan, result) {
	var $list = $("#cfa-list").empty();
	var $sum = $("#cfa-summary").empty();
	var pieces = 0, cost = 0;

	$data._cfaPlan = plan;
	$("#cfa-preview").text(L['cfAutoPreview'].replace("{V1}", commify($data._cfaFee))).toggle(!plan);
	$("#cfa-run").toggle(!!(plan && plan.length));
	if (result) {
		$sum.text(L['cfAutoDone'].replace("{V1}", result.made.length)
			+ (result.skipped ? " " + L['cfAutoSkipped'].replace("{V1}", result.skipped) : ""));
		$list.append($("<div>").addClass("cfa-gain-head").text(L['cfAutoGain']));
		result.gain.forEach(function (g) {
			$list.append($("<div>").addClass("cfa-gain")
				.append($("<div>").addClass("jt-image cfa-gain-image").css('background-image', "url(" + iImage(g.key) + ")"))
				.append($("<div>").addClass("cfa-gain-name").text(iName(g.key) + " x" + g.value))
			);
		});
		return;
	}
	if (!plan) return;
	// 단어마다 글자를 조각 등급 색(희귀·고급·일반)으로
	plan.forEach(function (p) {
		var $w = $("<div>").addClass("cfa-word");

		p.tray.forEach(function (id) {
			$w.append($("<b>").addClass("cfa-t" + id.charAt(3)).text(id.slice(4)));
		});
		pieces += p.tray.length;
		cost += p.cost;
		$list.append($w);
	});
	$sum.text(L['cfAutoSummary'].replace("{V1}", plan.length).replace("{V2}", pieces).replace("{V3}", commify(cost)));
}
function previewCfAuto() {
	showConfirm(L['cfAutoSurePreview'].replace("{V1}", commify($data._cfaFee)), function (ok) {
		if (!ok) return;
		$("#cfa-preview").prop('disabled', true);
		$.post("/cf-auto/preview", function (res) {
			if (res.error) return fail(res.error);
			if (!res.plan.length) return showAlert(L[res.reason == "money" ? 'cfAutoNoMoney' : 'cfAutoNone']);
			$data.users[$data.id].money = res.money;
			send('refresh');
			updateMe();
			drawCfAuto(res.plan);
		}).always(function () {
			$("#cfa-preview").prop('disabled', false);
		});
	});
}
function runCfAuto() {
	var plan = $data._cfaPlan;

	if (!plan || !plan.length) return fail(478);
	showConfirm(L['cfAutoSureRun'].replace("{V1}", plan.length), function (ok) {
		if (!ok) return;
		$("#cfa-run").prop('disabled', true);
		$.post("/cf-auto/run", function (res) {
			if (res.error) return fail(res.error);
			// 조합(/cf)과 같게: 받은 상자·핑으로 바꾸고 게임 서버가 다시 읽게 함. 얻은 것은 창 하나씩 띄우지 않고 묶어서 보여 줌
			$data.users[$data.id].money = res.money;
			$data.box = res.box;
			$data._cfaFee = res.fee; // 조각이 줄었으니 결과 보기 값도 새로
			send('refresh');
			playSound('success');
			updateMe();
			drawMyDress($data._avGroup);
			drawCharFactory();
			drawCfAuto(null, res);
			(res.dailyDone || []).forEach(function (v) { notice(L['dailyDone'].replace('{V1}', v)); });
		}).always(function () {
			$("#cfa-run").prop('disabled', false);
		});
	});
}
function drawCraftWorkshop() {
	var $tray = $("#craft-tray");
	var $goods = $("#craft-goods");
	var $cost = $("#craft-cost");
	var $preview = $("#craft-result-preview");

	$data._craftTray = [];
	$data._craftCost = 0;
	$data._craftResult = null;
	$preview.empty();
	$cost.html("");
	$stage.dialog.craftCompose.removeClass("craft-composable");
	$("#craft-category-select").val($("#craft-category-select option:first").val());

	// Collect all groups except spec (word pieces) for craft display
	var craftFilter = [];
	$(".craft-type").each(function () {
		var cat = $(this).attr('id').slice(11);
		if (cat === 'all' || cat === 'spec') return;
		var vals = ($(this).attr('value') || "").split(',');
		for (var v = 0; v < vals.length; v++) {
			if (vals[v] && craftFilter.indexOf(vals[v]) === -1) craftFilter.push(vals[v]);
		}
	});

	labTab($data._labTab || 'craft');
	renderCraftGoods(craftFilter);

	// 아이템 연구소: 분류·목록은 두 탭이 같이 씀. 조합 탭은 모든 아이템(강화한 것 포함), 강화 탭은 강화할 수 있는 아이템만 (labTab·drawEnhance)
	function renderCraftGoods(filter) {
		var enhance = $data._labTab === 'enhance';

		$data._labFilter = filter;
		renderGoods($goods, 'craft', filter, null, enhance ? onEnhanceGoodsClick : onCraftGoodsClick, null, Object.keys($data.box).filter(function (k) {
			return enhance && !canEnhanceItem(k);
		}));
		if (enhance) {
			$goods.children(".dress-item").each(function () {
				if (itemLevel($(this).attr('id').slice(6)) >= ENHANCE_RULE.MAX) $(this).addClass("enh-max");
			});
			drawEnhance();
		}
	}
	function onEnhanceGoodsClick(e) {
		$data._enhPick = $(e.currentTarget).attr('id').slice(6);
		drawEnhance();
	}

	function onCraftGoodsClick(e) {
		var $target = $(e.currentTarget);
		var id = $target.attr('id').slice(6);
		var bd = $data.box[id];
		var c = 0, ci;

		for (ci = 0; ci < $data._craftTray.length; ci++) {
			if ($data._craftTray[ci] === id) c++;
		}
		var available = (typeof bd === "number") ? bd : (bd && bd.value ? bd.value : 0);

		// Toggle: if item has only 1 and already in tray, remove it
		if (c > 0 && available <= 1) {
			var removeIdx = $data._craftTray.indexOf(id);
			$data._craftTray.splice(removeIdx, 1);
			drawCraftTray();
			return;
		}

		if ($data._craftTray.length >= 2) return;
		if (available - c > 0) {
			$data._craftTray.push(id);
			drawCraftTray();
		} else {
			fail(434);
		}
	}

	$data._craftGoodsClick = onCraftGoodsClick;
	$data._renderCraftGoods = renderCraftGoods;

	function trayEmpty() {
		$tray.html($("<span>").css({ 'font-size': "11px", 'color': "#999" }).html(L['craftTrayHint']));
		$("#craft-arrow").hide();
	}
	trayEmpty();

	function drawCraftTray() {
		var gd;
		$tray.empty();
		$(".craft-tray-selected").removeClass("craft-tray-selected");

		$data._craftTray.forEach(function (item, idx) {
			gd = iGoods(item);
			var bd = $data.box[item];
			var cnt = (typeof bd === 'number') ? bd : (bd && bd.value ? bd.value : 0);
			var $imgWrap = $("<div>").addClass("craft-img-wrap");
			var $img = $("<div>").addClass("jt-image")
				.css('background-image', "url(" + gd.image + ")")
				.attr('id', "craft-tray-" + idx)
				.attr('data-item', item)
				.on('click', function () {
					$data._craftTray.splice(idx, 1);
					drawCraftTray();
				});
			var $label = $("<span>").addClass("craft-count-label").text("x" + cnt);
			$imgWrap.append($img).append($label);
			var $wrap = $("<div>").css('display', 'inline-block').append($imgWrap).append(explainGoods(gd, false));
			$tray.append($wrap);
			$("#craft-" + item).addClass("craft-tray-selected");
		});
		global.expl($tray);

		$preview.empty();
		$cost.html("");
		$stage.dialog.craftCompose.removeClass("craft-composable");
		$data._craftResult = null;
		$data._craftCost = 0;

		if ($data._craftTray.length === 0) {
			trayEmpty();
			return;
		}

		$("#craft-arrow").show();

		if ($data._craftTray.length === 2) {
			var itemA = $data._craftTray[0];
			var itemB = $data._craftTray[1];

			$preview.html("<span style='color:#888; font-size:11px;'>" + L['searching'] + "</span>");
			$.get("/craft-check", { item1: itemA, item2: itemB }, function (res) {
				if (res.error || !res.result) {
					$preview.html("<span style='color:#CC3333; font-size:11px;'>" + L['craftNoRecipe'] + "</span>");
					return;
				}
				if (!$data.shop[res.result]) {
					$preview.html("<span style='color:#CC3333; font-size:11px;'>" + L['craftNoRecipe'] + "</span>");
					return;
				}
				// 강화한 재료로 조합하면 결과도 강화된 채로 나옴 (res.key = 결과 가방 키, 두 재료 강 수의 기하평균)
				var resultObj = iGoods(res.key || res.result);
				var $resultImg = getImage(resultObj.image).addClass("craft-result-image");
				var $resultWrap = $("<div>").css('display', 'inline-block').append($resultImg).append(explainGoods(resultObj, false));
				$preview.empty().append($resultWrap);
				global.expl($preview);
				$cost.html(commify(res.cost) + L['ping']);
				$data._craftCost = res.cost;
				$data._craftResult = res.result;
				$stage.dialog.craftCompose.addClass("craft-composable");
			});
		} else {
			$preview.html("<span style='color:#888; font-size:11px;'>" + L['craftSelectSecond'] + "</span>");
		}
	}
}
// ===== 아이템 연구소 강화 탭 (2026-12-18, 서버 routes/major.js /enhance, 규칙 ENHANCE_RULE = 서버 Web/enhance.js rule()) =====
// 조합 탭과 분류·아이템 목록(#craft-goods)을 같이 쓰고 위 줄만 #craft-top ↔ #enh-top으로 바뀐다. 마지막에 본 탭은 창을 다시 열어도 그대로.
// 목록에는 가방에 있는 강화 대상만 (입은 것은 가방에 없어서 빠짐). 고르면 다음 강 수의 확률·비용을 보여 주고 [강화]로 서버에 보냄 (굴리기는 서버)
function labTab(tab) {
	$data._labTab = tab;
	$(".lab-tab").each(function () { $(this).toggleClass('selected', $(this).attr('data-tab') === tab); });
	$("#craft-top").toggleClass('lab-hidden', tab !== 'craft');
	$("#enh-top").toggleClass('lab-hidden', tab !== 'enhance');
}
// 서버 Web/enhance.js canEnhance와 같은 판정 (판매 시작 전 아이템은 살 수 없어 가방에 없으므로 따로 안 봄). 값이 없어도 조합 결과물이면 됨
function canEnhanceItem(key) {
	var it = $data.shop[itemBase(key)];

	if (!it || AVAIL_EQUIP.indexOf(it.group) == -1 || it.group.slice(0, 3) == "BDG") return false;
	if (!(it.cost > 0) && ENHANCE_RULE.CRAFTED.indexOf(itemBase(key)) == -1) return false;
	if (!(enhPrice(it) > 0) || Number(it.term)) return false;
	return ENHANCE_RULE.EXCLUDE.indexOf(itemBase(key)) == -1;
}
// 서버 Web/enhance.js price와 같은 값: 상점 값, 값이 없으면(조합 결과물) 효과로 매긴 값
function enhPrice(it) {
	var o = it.options || {};
	var s = 0, k;

	if (it.cost > 0) return Number(it.cost);
	for (k in ENHANCE_RULE.PRICE) s += (Number(o[k]) || 0) * ENHANCE_RULE.PRICE[k];
	return Math.round(s);
}
function enhPercent(x) {
	return (Math.round(x * 1000) / 10) + "%";
}
function enhLvText(lv) {
	return L['enhLv'].replace("{V1}", lv);
}
function enhEffectMul(lv) {
	return lv ? ENHANCE_RULE.EFFECT[lv - 1] : 1;
}
// 강화 줄: 고른 아이템(그림·이름·n강 → n+1강·효과 배율) / 확률(방지 적용 뒤)·비용 / 파괴 방지. 파괴가 없는 단계(1~5강)는 방지를 못 켬
function drawEnhance() {
	var key = $data._enhPick;
	var $item = $("#enh-item").empty();
	var $info = $("#enh-info").empty();
	var $chk = $("#enh-protect"), $rate = $("#enh-protect-rate");
	var bd = key && $data.box[key];
	var gd, lv, r, b, mul, cost, broken;

	$("#enh-run").removeClass("enh-ready");
	$("#enh-mul").text("");
	$(".enh-selected").removeClass("enh-selected");
	// 다 쓰거나 깨져서 가방에 없으면 고른 것을 풂
	if (key && !((typeof bd == "number" ? bd : bd && bd.value) > 0 && canEnhanceItem(key))) key = $data._enhPick = null;
	if (!key) {
		$item.append($("<div>").addClass("enh-hint").text(L['enhPick']));
		$chk.prop('disabled', true);
		$rate.prop('disabled', true);
		return;
	}
	$("#craft-" + key).addClass("enh-selected");
	gd = iGoods(key);
	lv = gd.level;
	$item.append(getImage(gd.image).addClass("enh-image"), $("<div>").addClass("enh-name").append(
		$("<div>").text(L[itemBase(key)][0]),
		$("<div>").addClass("enh-lv").text(lv < ENHANCE_RULE.MAX ? enhLvText(lv) + " → " + enhLvText(lv + 1) : enhLvText(lv)),
		$("<div>").addClass("enh-eff").text(lv < ENHANCE_RULE.MAX ? L['enhEffect'].replace("{V1}", enhEffectMul(lv)).replace("{V2}", enhEffectMul(lv + 1)) : "")
	));
	if (lv >= ENHANCE_RULE.MAX) {
		$info.text(L['error_482']);
		$chk.prop('disabled', true);
		$rate.prop('disabled', true);
		return;
	}
	r = ENHANCE_RULE.RATE[lv];
	$chk.prop('disabled', !r[1]);
	$rate.prop('disabled', !r[1] || !$chk.prop('checked'));
	b = r[1] && $chk.prop('checked') ? Number($rate.val()) : 0;
	mul = b ? ENHANCE_RULE.MUL[b] : 1;
	cost = Math.max(1, Math.round(enhPrice($data.shop[itemBase(key)]) * (lv + 1) / 10 * mul));
	broken = r[1] * (1 - b / 100);
	$("#enh-mul").text(!r[1] ? L['enhNoBreak'] : b ? "×" + mul.toFixed(2) : "");
	$info.append(
		$("<div>").addClass("enh-rates").append(
			$("<div>").addClass("enh-rate-success").text(L['enhSuccess'] + " " + enhPercent(r[0])),
			$("<div>").text(L['enhFail'] + " " + enhPercent(1 - r[0] - broken)),
			$("<div>").addClass("enh-rate-break").text(L['enhBreak'] + " " + enhPercent(broken))
		),
		$("<div>").addClass("enh-cost").text(L['enhCost'] + " " + commify(cost) + L['ping'])
	);
	$data._enhCost = cost;
	$data._enhProtect = b;
	$data._enhRisk = broken;
	$("#enh-run").addClass("enh-ready");
}
function runEnhance() {
	var key = $data._enhPick;
	var msg;

	if ($data._enhBusy) return;
	if (!key || !$("#enh-run").hasClass("enh-ready")) return showAlert(L['enhPick']);
	msg = L['enhSure'].replace("{V1}", iName(key)).replace("{V2}", commify($data._enhCost) + L['ping']);
	if ($data._enhRisk > 0) msg += "\n" + L['enhSureRisk'].replace("{V1}", enhPercent($data._enhRisk));
	showConfirm(msg, function (ok) {
		if (!ok) return;
		$data._enhBusy = true;
		$.post("/enhance", { id: key, protect: $data._enhProtect }, function (res) {
			if (res.error) return fail(res.error);
			// 조합과 같게: 받은 상자·핑으로 바꾸고 게임 서버가 다시 읽게 함. 성공하면 새 강 수 아이템을 그대로 골라 두어 이어서 누를 수 있게
			$data.users[$data.id].money = res.money;
			$data.box = res.box;
			send('refresh');
			if (res.outcome == "success") $data._enhPick = res.to;
			playSound(res.outcome == "success" ? 'success' : res.outcome == "broken" ? 'timeout' : res.outcome == "saved" ? 'mission' : 'fail'); // saved = 파괴 방지가 막음 (실패와 따로)
			showAlert(L['enhResult_' + res.outcome].replace("{V1}", res.to ? iName(res.to) : ""));
			drawMyDress($data._avGroup);
			updateMe();
			if ($data._renderCraftGoods) $data._renderCraftGoods($data._labFilter);
		}).always(function () { $data._enhBusy = false; });
	});
}
// ===== 이벤트 창 고르기 (2027 벚꽃부터) =====
// 이벤트마다 "이벤트 ID: { title: 창 제목 언어 키, draw: function ($panel) }"을 등록한다. draw는 #event-panel 안을 그린다.
// 단추를 누를 때 서버에 켜진 이벤트를 물으므로 페이지를 연 뒤 이벤트가 바뀌어도 새로고침이 필요 없다.
// 켜진 이벤트 중 등록된 것이 없으면 교환소, 켜진 이벤트가 하나도 없으면 미니게임 (손님은 미니게임만)
var EVENT_PANELS = {};
var EVENT_PANEL_BOXES = "#exc-list, #event-moon-panel, #event-anniv-panel, #event-xmas-panel, #event-winter-panel, #event-mini-panel, #event-panel, #daily-panel";
var EVENT_PANEL_CUR = null; // #event-panel에 지금 그려진 이벤트 (교환한 뒤 다시 그릴 때)

function openEventPanel() {
	var $d = $stage.dialog.exchangeWorkshop;

	if ($d.is(":visible") && !$("#daily-panel").is(":visible")) return $d.hide(); // 일일 과제가 떠 있으면 닫지 않고 이벤트로 바꿈
	$.get("/event/active", function (res) {
		var ids = (res && res.ids) || [];
		var id = ids.filter(function (v) { return EVENT_PANELS[v]; })[0];
		var view;

		if (id) view = { box: "#event-panel", title: EVENT_PANELS[id].title, draw: function () { EVENT_PANELS[id].draw($("#event-panel")); } };
		else if (!ids.length) view = { box: "#event-mini-panel", title: 'excWorkshop', draw: drawMiniGame };
		else view = { box: "#exc-list", title: 'excWorkshop', draw: drawExchangeWorkshop };
		if ($data.guest && view.box !== "#event-mini-panel") return fail(459);

		$data._eventPanel = true; // 게임이 시작되면 닫음 (body.js 'starting')
		EVENT_PANEL_CUR = id ? EVENT_PANELS[id] : null;
		$(EVENT_PANEL_BOXES).hide();
		$(view.box).show();
		$d.find(".dialog-title").attr('data-lang-key', view.title).html(L[view.title]);
		if (showDialog($d, true)) {
			dailyTabs($d, view, !!res.daily && !$data.guest && dailyCombined());
			view.draw();
		}
	});
}
// ===== 일일 과제 (major.js /daily/*, 과제 목록은 sub/event-tasks.js DAILY) =====
// 데스크톱: 메뉴의 일일 과제 단추(#DailyBtn, 신 UI는 nk.js 탭)가 이벤트 창(#ExchangeDiag)에 일일 과제 칸만 띄운다 (openDailyPanel).
// 휴대폰(모바일 화면·신 UI 휴대폰): 따로 단추 없이 이벤트 창 위쪽에 [이벤트 | 일일 과제] 탭을 단다 (dailyTabs).
// 탭 높이만큼 칸(pug에 높이가 적힌 상자)을 줄이고, 탭이 없으면 되돌린다. 일일 과제 칸(#daily-panel)은 처음 쓸 때 #event-panel 옆에 같은 높이로 만든다
var DAILY_TAB_H = 30;
var DAILY_TIER_KEYS = ['dailyEasy', 'dailyNormal', 'dailyHard'];

function dailyCombined() { return !!mobile || !!(NK.active && NK.phone); }
function openDailyPanel() {
	var $d = $stage.dialog.exchangeWorkshop;

	if ($data.guest) return fail(459);
	if ($d.is(":visible") && $("#daily-panel").is(":visible")) return $d.hide();
	dailyTabs($d, null, false); // 탭을 떼고 칸 높이를 되돌림 (#daily-panel도 여기서 만듦)
	$data._eventPanel = true; // 게임이 시작되면 닫음 (body.js 'starting')
	EVENT_PANEL_CUR = null;
	$(EVENT_PANEL_BOXES).hide();
	$("#daily-panel").show();
	$d.find(".dialog-title").attr('data-lang-key', 'dailyTitle').html(L['dailyTitle']);
	if (showDialog($d, true)) drawDailyPanel($("#daily-panel"));
}

function dailyTabs($d, view, on) {
	var $tabs = $d.find(".daily-tabs");
	var $boxes = $(EVENT_PANEL_BOXES);
	var $ev, $dy;

	if (!$("#daily-panel").length) $("#event-panel").after($("<div>").attr('id', "daily-panel").css({ height: $("#event-panel").css('height'), display: "none" }));
	$boxes = $(EVENT_PANEL_BOXES);
	$boxes.each(function () { // 원래 높이를 한 번만 적어 둠
		var $b = $(this);
		if ($b.data('h0') === undefined) $b.data('h0', parseInt(this.style.height, 10) || 0);
	});
	if (!on) {
		$tabs.remove();
		$boxes.each(function () { var h = $(this).data('h0'); if (h) $(this).css('height', h + "px"); });
		return;
	}
	$boxes.each(function () { var h = $(this).data('h0'); if (h) $(this).css('height', (h - DAILY_TAB_H) + "px"); });
	if (!$tabs.length) $tabs = $("<div>").addClass("daily-tabs").insertBefore("#exc-list");
	$ev = $("<div>").addClass("daily-tab daily-tab-on").text(L[view.title]);
	$dy = $("<div>").addClass("daily-tab").text(L['dailyTitle']);
	$ev.on('click', function () {
		if ($ev.hasClass("daily-tab-on")) return;
		$tabs.children().removeClass("daily-tab-on"); $ev.addClass("daily-tab-on");
		$(EVENT_PANEL_BOXES).hide(); $(view.box).show(); // 그려 둔 것을 그대로 다시 보임 (미니게임·꽃잎 받기가 이어짐)
		$d.find(".dialog-title").attr('data-lang-key', view.title).html(L[view.title]);
	});
	$dy.on('click', function () {
		if ($dy.hasClass("daily-tab-on")) return;
		$tabs.children().removeClass("daily-tab-on"); $dy.addClass("daily-tab-on");
		$(EVENT_PANEL_BOXES).hide(); $("#daily-panel").show();
		$d.find(".dialog-title").attr('data-lang-key', 'dailyTitle').html(L['dailyTitle']);
		drawDailyPanel($("#daily-panel"));
	});
	$tabs.empty().append($ev, $dy);
}
function drawDailyPanel($panel) {
	$.get("/daily/status", function (st) { dailyRender($panel, st || {}); });
}
function dailyRender($panel, st) {
	var $wrap = $("<div>").addClass("daily-panel");
	var mins, $head;

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	mins = Math.max(0, Math.ceil(st.resetIn / 60000));
	$head = $("<div>").addClass("daily-head")
		.append($("<div>").addClass("daily-today").text(L['dailyToday']))
		.append($("<div>").addClass("daily-reset").text(L['dailyReset'].replace("{V1}", Math.floor(mins / 60)).replace("{V2}", mins % 60)));
	$wrap.append($head);
	st.tasks.forEach(function (t, k) {
		var done = t.progress >= t.goal;
		var $btn = t.claimed ? $("<div>").addClass("daily-state").text("✔ " + L['dailyClaimed'])
			: $("<button>").addClass("daily-btn").text(L['dailyClaim']).prop('disabled', !done).on('click', function () { dailyClaim($panel, k); });

		$wrap.append($("<div>").addClass("daily-row daily-tier" + k + (t.claimed ? " daily-row-claimed" : done ? " daily-row-done" : ""))
			.append($("<div>").addClass("daily-badge").text(L[DAILY_TIER_KEYS[k]]))
			.append($("<div>").addClass("daily-main")
				.append($("<div>").addClass("daily-text").text(L['dailyTask_' + t.id].replace("{V1}", commify(t.goal))))
				.append($("<div>").addClass("daily-bar").append($("<div>").addClass("daily-fill").css('width', Math.floor(t.progress / t.goal * 100) + "%")))
				.append($("<div>").addClass("daily-count").text(commify(t.progress) + " / " + commify(t.goal))))
			.append($("<div>").addClass("daily-side")
				.append($("<div>").addClass("daily-reward").text(L['dailyReward'].replace("{V1}", commify(t.reward))))
				.append($btn)));
	});
	$wrap.append($("<div>").addClass("daily-help").text(L['dailyHelp']));
}
function dailyClaim($panel, k) {
	$.post("/daily/claim", { tier: k }, function (res) {
		if (res.error) return fail(res.error);
		send('refresh');
		$data.users[$data.id].money = res.money;
		updateMe();
		var msg = L['dailyGot'].replace("{V1}", commify(res.reward));
		if (res.snow) { // 눈사람 이벤트: 눈덩이가 굴러감. 그려 둔 눈사람 창도 새로 그림 (탭을 바꾸면 그려 둔 것을 그대로 보이므로)
			msg += "\n" + L['snowmanRolled'].replace("{V1}", res.snow.rolls).replace("{V2}", res.snow.size);
			if (EVENT_PANEL_CUR === EVENT_PANELS[SNOWMAN_EVENT_ID]) drawSnowmanPanel($("#event-panel"));
		}
		showAlert(msg);
		if ($panel.is(":visible")) dailyRender($panel, res);
	});
}
function drawExchangeWorkshop() {
	var $list = $("#exc-list");

	$list.empty();
	$.get("/exchange-offers", {}, function (res) {
		var offers = (res && res.offers) || [];

		$list.empty();
		if (!offers.length) {
			$list.append($("<div>").addClass("exc-list-empty").html(L['excNoOffers']));
			return;
		}
		offers.forEach(function (offer) {
			if (!$data.shop[offer.result]) return;
			var resultObj = iGoods(offer.result);
			var $row = $("<div>").addClass("exc-offer-row")
				.append($("<div>").addClass("jt-image exc-offer-image").css('background-image', "url(" + resultObj.image + ")"))
				.append($("<div>").addClass("exc-offer-name").html(resultObj.name))
				.append($("<div>").addClass("exc-offer-count").html("x1"))
				.append(explainExcRecipe(resultObj, offer.recipe));
			$row.on('click', function () { requestExchange(offer); });
			$list.append($row);
		});
		global.expl($list);
	});
}
function explainExcRecipe(resultObj, recipe) {
	var $R = $("<div>").addClass("expl dress-expl")
		.append($("<div>").addClass("dress-item-title").html(resultObj.name));
	var $opts = $("<div>").addClass("dress-item-opts");

	Object.keys(recipe).forEach(function (id) {
		var gd = iGoods(id);
		$opts.append($("<label>").addClass("item-opts-head").html(gd.name))
			.append($("<label>").addClass("item-opts-body").html("x" + recipe[id]))
			.append($("<br>"));
	});
	$R.append($opts);
	return $R;
}
function requestExchange(offer) {
	var lines = [L['excSureExchange']];
	Object.keys(offer.recipe).forEach(function (id) {
		var gd = iGoods(id);
		lines.push(gd.name + " x" + offer.recipe[id]);
	});
	showConfirm(lines.join('\n'), function (res) {
		if (!res) return;
		$.post("/exchange", { items: JSON.stringify(offer.recipe), result: offer.result }, function (res) {
			if (res.error) return fail(res.error);
			send('refresh');
			showAlert(L['excExchanged']);
			$data.box = res.box;
			queueObtain({ key: res.exchanged, value: 1 });

			drawMyDress($data._avGroup);
			updateMe();
			if (EVENT_ACTIVE_WINTER) { // 겨울 간식 상점: 바깥(이벤트 창)과 안(새 창) 모두 다시 그림
				drawWinterShop();
				drawWinterStall();
			} else if (EVENT_PANEL_CUR && $("#event-panel").is(":visible")) EVENT_PANEL_CUR.draw($("#event-panel")); // 2027 벚꽃부터
			else drawExchangeWorkshop();
		});
	});
}
// ===== 겨울 간식 상점 (그림은 모두 코드, SVG) =====
// 이벤트 창(#event-winter-panel): 정면에서 본 포장마차. 계산대 뒤에 모레미가 서 있다.
// 모레미를 누르면 새 창(WinterStallDiag)이 열리고, 가게 안(붕어빵 굽는 철판) 그림 아래 메뉴판에서 간식을 바꾼다.
// 모레미가 계산대에 가려 보이도록 뒤 그림 → 모레미(renderMoremi) → 앞 그림 세 겹으로 쌓는다 (칸의 가로세로 비율을 viewBox와 같게 고정)
var WINTER_EVENT_ID = "kkn_27winter";
var WINTER_MOREMI_EQUIP = { Mhead: "moremi_beanie" }; // 가게 주인 모레미 차림

function winterLoad(cb) {
	$.get("/exchange-offers", { event: WINTER_EVENT_ID }, function (res) {
		var offers = (res && res.offers) || [];
		var snacks = [];

		// 간식 종류와 순서는 레시피에서 처음 나온 순서 그대로
		offers.forEach(function (o) {
			Object.keys(o.recipe).forEach(function (id) { if (snacks.indexOf(id) === -1) snacks.push(id); });
		});
		cb(res || {}, offers, snacks);
	});
}
function winterHave(id) {
	var b = $data.box && $data.box[id];
	return (typeof b === 'number') ? b : ((b && b.value) || 0);
}
// 내 간식 줄
function winterHaveRow(snacks) {
	var $have = $("<div>").addClass("winter-have").append($("<div>").addClass("winter-have-title").text(L['winterHave']));

	snacks.forEach(function (id) {
		$have.append($("<div>").addClass("winter-snack").attr('title', iGoods(id).name)
			.append($("<div>").addClass("jt-image winter-snack-image").css('background-image', "url(" + iImage(id) + ")"))
			.append($("<div>").addClass("winter-snack-count").text(winterHave(id))));
	});
	return $have;
}
// 그림 세 겹을 담는 칸. vb = [폭, 높이] (viewBox), moremi = [가운데 x, 위 y, 크기] (viewBox 단위)
function winterScene(cls, vb, back, moremi, front) {
	var $scene = $("<div>").addClass("winter-scene " + cls).css('aspect-ratio', vb[0] + " / " + vb[1]);
	var $m = $("<div>").addClass("moremi winter-moremi").css({
		left: ((moremi[0] - moremi[2] / 2) / vb[0] * 100) + "%", top: (moremi[1] / vb[1] * 100) + "%",
		width: (moremi[2] / vb[0] * 100) + "%", height: (moremi[2] / vb[1] * 100) + "%"
	});

	renderMoremi($m, WINTER_MOREMI_EQUIP);
	$scene.append(back, $m, front);
	return { $scene: $scene, $moremi: $m };
}
function winterSvg(vb) {
	return annivSvg("svg", { viewBox: "0 0 " + vb[0] + " " + vb[1], "class": "winter-svg" });
}
function winterAdd(svg, tag, attrs) { var el = annivSvg(tag, attrs); svg.appendChild(el); return el; }
// 붕어빵·어묵은 그림 파일 (정사각형, 투명 배경, 지금은 240px). 아래 좌표는 그림을 480×480 칸에 늘려 놓고 잰 값이라 파일 크기와 상관없음
var WINTER_IMG = "/img/kkutu/event/winter/";
// 붕어빵 하나 (cx, cy 가운데, s 크기 = 폭 24*s, dir 1이면 머리가 오른쪽). 그림은 머리가 왼쪽, 붕어빵 폭 444px, 가운데 (240,231)
function winterFish(svg, cx, cy, s, dir) {
	var k = 24 * s / 444;

	winterAdd(svg, "image", {
		href: WINTER_IMG + "bungeoppang.png", x: 0, y: 0, width: 480, height: 480,
		transform: "translate(" + cx + "," + cy + ") scale(" + (-dir * k) + "," + k + ") translate(-240,-231)"
	});
}
// 어묵 꼬치 하나 (x 꼬치 위치, y 아래 끝, 길이 26, tilt 기울기). 그림은 대각선이라 돌려 세운다 (세운 길이 462px)
// 국물 통에서는 막대가 위(128.5도), hold면 손에 든 것처럼 막대가 아래(-51.5도). translate는 세운 꼬치의 가운데 아래를 원점으로
function winterSkewer(svg, x, y, tilt, hold) {
	winterAdd(svg, "image", {
		href: WINTER_IMG + "eomuk.png", x: -240, y: -240, width: 480, height: 480,
		transform: "translate(" + x + "," + y + ") rotate(" + tilt + ") scale(" + (26 / 462) + ")"
			+ (hold ? " translate(19.5,-221) rotate(-51.5)" : " translate(-19.5,-241) rotate(128.5)")
	});
}

// --- 바깥: 이벤트 창
function drawWinterShop() {
	var $panel = $("#event-winter-panel");

	winterLoad(function (res, offers, snacks) {
		var $wrap = $("<div>").addClass("winter-shop");
		var VB = [320, 230], parts;

		$panel.empty().append($wrap);
		if (res.error || !offers.length) {
			$wrap.append($("<div>").addClass("exc-list-empty").text(res.error ? L['error_' + res.error] : L['excNoOffers']));
			return;
		}
		parts = winterScene("winter-outside", VB, winterOutsideBack(VB), [145, 66, 66], winterOutsideFront(VB));
		parts.$scene.append($("<div>").addClass("winter-talk").text(L['winterTalk']));
		parts.$moremi.attr('title', L['winterStallTitle']).on('click', openWinterStall);
		parts.$scene.find(".winter-talk").on('click', openWinterStall);
		$wrap.append(parts.$scene, winterHaveRow(snacks), $("<div>").addClass("winter-help").text(L['winterHelp']));
	});
}
function openWinterStall() {
	if (showDialog($stage.dialog.winterStall, true)) drawWinterStall();
}
function winterOutsideBack(VB) {
	var svg = winterSvg(VB), rnd = annivRand(127), k, x;
	var defs = winterAdd(svg, "defs", {});
	var sky = winterAdd(defs, "linearGradient", { id: "winter-g-sky", x1: 0, y1: 0, x2: 0, y2: 1 });
	var lamp = winterAdd(defs, "linearGradient", { id: "winter-g-lamp", x1: 0, y1: 0, x2: 0, y2: 1 });

	winterAdd(sky, "stop", { offset: 0, "stop-color": "#0E1833" });
	winterAdd(sky, "stop", { offset: 1, "stop-color": "#27395F" });
	winterAdd(lamp, "stop", { offset: 0, "stop-color": "#FFF3B0", "stop-opacity": 0.55 });
	winterAdd(lamp, "stop", { offset: 1, "stop-color": "#FFF3B0", "stop-opacity": 0.04 });
	winterAdd(svg, "rect", { x: 0, y: 0, width: VB[0], height: VB[1], fill: "url(#winter-g-sky)" });
	for (k = 0; k < 22; k++) winterAdd(svg, "circle", { cx: (rnd() * 320).toFixed(1), cy: (rnd() * 120).toFixed(1), r: (0.5 + rnd() * 0.9).toFixed(1), "class": "winter-star" });
	// 먼 건물들과 불 켜진 창
	[[0, 150, 26], [24, 128, 22], [262, 136, 24], [284, 112, 20], [302, 146, 22]].forEach(function (b) {
		winterAdd(svg, "rect", { x: b[0], y: b[1], width: b[2], height: 212 - b[1], "class": "winter-building" });
		for (x = b[0] + 4; x + 4 < b[0] + b[2]; x += 7) {
			for (k = b[1] + 6; k < 200; k += 10) if (rnd() < 0.45) winterAdd(svg, "rect", { x: x, y: k, width: 3.5, height: 4.5, "class": "winter-window" });
		}
	});
	// 가로등 불빛, 기둥, 땅
	winterAdd(svg, "path", { d: "M 268,52 L 246,212 L 316,212 L 282,52 Z", fill: "url(#winter-g-lamp)" });
	winterAdd(svg, "rect", { x: 0, y: 208, width: VB[0], height: 22, "class": "winter-ground" });
	winterAdd(svg, "rect", { x: 293, y: 50, width: 5, height: 162, "class": "winter-pole" });
	winterAdd(svg, "rect", { x: 292, y: 150, width: 7, height: 18, "class": "winter-pole-band" });
	winterAdd(svg, "path", { d: "M 295,52 Q 295,40 282,42 L 272,44", "class": "winter-pole-arm" });
	winterAdd(svg, "path", { d: "M 262,46 Q 275,38 284,46 Z", "class": "winter-lamp" });
	// 왼쪽의 눈사람 (붕어빵 모자)
	winterAdd(svg, "circle", { cx: 22, cy: 202, r: 10, "class": "winter-snowman" });
	winterAdd(svg, "circle", { cx: 22, cy: 187, r: 7, "class": "winter-snowman" });
	winterAdd(svg, "circle", { cx: 19.5, cy: 186, r: 0.9, "class": "winter-fish-eye" });
	winterAdd(svg, "circle", { cx: 24.5, cy: 186, r: 0.9, "class": "winter-fish-eye" });
	winterFish(svg, 22, 179, 0.62, 1);
	// 포장마차 기둥과 안쪽 벽(주황 천막), 벽에 붙은 메뉴 종이
	winterAdd(svg, "rect", { x: 38, y: 40, width: 4, height: 172, "class": "winter-pole" });
	winterAdd(svg, "rect", { x: 248, y: 40, width: 4, height: 172, "class": "winter-pole" });
	winterAdd(svg, "rect", { x: 46, y: 54, width: 198, height: 84, "class": "winter-wall" });
	for (x = 62; x < 244; x += 22) winterAdd(svg, "line", { x1: x, y1: 54, x2: x, y2: 138, "class": "winter-wall-fold" });
	winterAdd(svg, "rect", { x: 66, y: 66, width: 26, height: 17, "class": "winter-note" });
	winterAdd(svg, "rect", { x: 198, y: 66, width: 26, height: 17, "class": "winter-note" });
	[[70, 71, 18], [70, 75, 14], [70, 79, 16], [202, 71, 18], [202, 75, 12], [202, 79, 16]].forEach(function (l) {
		winterAdd(svg, "line", { x1: l[0], y1: l[1], x2: l[0] + l[2], y2: l[1], "class": "winter-note-line" });
	});
	return svg;
}
function winterOutsideFront(VB) {
	var svg = winterSvg(VB), k, x;

	// 왼쪽: 어묵 통과 꼬치
	[[70, -10], [77, -4], [84, 6], [92, -7], [99, 3], [106, 9], [112, -3]].forEach(function (s) { winterSkewer(svg, s[0], 112, s[1]); });
	winterAdd(svg, "rect", { x: 62, y: 110, width: 56, height: 22, rx: 2, "class": "winter-steel" });
	winterAdd(svg, "rect", { x: 62, y: 110, width: 56, height: 3, "class": "winter-broth" });
	for (x = 70; x < 116; x += 9) winterAdd(svg, "circle", { cx: x, cy: 122, r: 1.6, "class": "winter-steel-dot" });
	// 오른쪽: 붕어빵 유리 진열장
	winterAdd(svg, "rect", { x: 160, y: 104, width: 72, height: 28, rx: 2, "class": "winter-case" });
	winterFish(svg, 178, 124, 0.85, 1);
	winterFish(svg, 198, 121, 0.85, -1);
	winterFish(svg, 216, 125, 0.85, 1);
	winterAdd(svg, "rect", { x: 160, y: 104, width: 72, height: 28, rx: 2, "class": "winter-glass" });
	// 계산대와 수레
	winterAdd(svg, "rect", { x: 44, y: 131, width: 202, height: 7, rx: 1.5, "class": "winter-counter" });
	winterAdd(svg, "rect", { x: 50, y: 138, width: 190, height: 56, rx: 3, "class": "winter-cart" });
	winterAdd(svg, "rect", { x: 50, y: 188, width: 190, height: 6, "class": "winter-cart-shade" });
	[[66, "fish"], [120, "eomuk"], [174, "fish2"]].forEach(function (p) {
		winterAdd(svg, "rect", { x: p[0], y: 147, width: 46, height: 30, rx: 2, "class": "winter-panel" });
		if (p[1] === "eomuk") {
			winterSkewer(svg, p[0] + 17, 174, -12, true);
			winterSkewer(svg, p[0] + 29, 174, 12, true);
		} else winterFish(svg, p[0] + 23, 162, 1.25, p[1] === "fish" ? 1 : -1);
	});
	winterAdd(svg, "circle", { cx: 72, cy: 201, r: 8, "class": "winter-wheel" });
	winterAdd(svg, "circle", { cx: 72, cy: 201, r: 3, "class": "winter-hub" });
	winterAdd(svg, "circle", { cx: 208, cy: 196, r: 13, "class": "winter-wheel" });
	winterAdd(svg, "circle", { cx: 208, cy: 196, r: 5, "class": "winter-hub" });
	// 양옆 초록 휘장 (묶어서 걷어 올림)
	[1, -1].forEach(function (m) {
		function X(v) { return m === 1 ? v : 290 - v; }
		winterAdd(svg, "path", { d: "M " + X(30) + ",52 L " + X(60) + ",52 Q " + X(50) + ",96 " + X(58) + ",124 Q " + X(44) + ",162 " + X(40) + ",212 L " + X(26) + ",212 Q " + X(30) + ",150 " + X(40) + ",124 Q " + X(28) + ",92 " + X(30) + ",52 Z", "class": "winter-curtain" });
		winterAdd(svg, "path", { d: "M " + X(40) + ",122 Q " + X(50) + ",126 " + X(58) + ",122", "class": "winter-curtain-tie" });
	});
	// 차양: 빨강·노랑 줄무늬, 아래는 물결
	for (k = 0, x = 30; x < 260; x += 15, k++) {
		winterAdd(svg, "rect", { x: x, y: 22, width: 15, height: 30, "class": k % 2 ? "winter-awning-y" : "winter-awning-r" });
		winterAdd(svg, "path", { d: "M " + x + ",52 A 7.5,7.5 0 0 0 " + (x + 15) + ",52 Z", "class": k % 2 ? "winter-awning-y" : "winter-awning-r" });
	}
	winterAdd(svg, "rect", { x: 26, y: 18, width: 238, height: 5, rx: 2, "class": "winter-awning-top" });
	return svg;
}

// --- 안: 모레미를 누르면 열리는 새 창 (그림 + 내 간식 + 메뉴판)
function drawWinterStall() {
	var $panel = $("#winter-stall-panel");

	winterLoad(function (res, offers, snacks) {
		var $wrap = $("<div>").addClass("winter-stall");
		var $menu = $("<div>").addClass("winter-menu");
		var VB = [320, 150];

		$panel.empty().append($wrap);
		if (res.error || !offers.length) {
			$wrap.append($("<div>").addClass("exc-list-empty").text(res.error ? L['error_' + res.error] : L['excNoOffers']));
			return;
		}
		offers.forEach(function (offer) {
			if (!$data.shop[offer.result]) return;
			var gd = iGoods(offer.result);
			var $need = $("<div>").addClass("winter-need");
			var $row = $("<div>").addClass("winter-row" + (offer.can ? "" : " winter-row-short"))
				.append(annivItemIcon(offer.result).addClass("winter-row-image")) // 착용 아이템은 모레미에 입힌 모습 (손에 든 간식이 너무 작게 보여서)
				.append($("<div>").addClass("winter-row-name").html(gd.name))
				.append($need)
				.append(explainGoods(gd, false));

			Object.keys(offer.recipe).forEach(function (id) {
				$need.append($("<div>").addClass("winter-need-item" + (winterHave(id) < offer.recipe[id] ? " winter-need-short" : ""))
					.append($("<div>").addClass("jt-image winter-need-image").css('background-image', "url(" + iImage(id) + ")"))
					.append($("<label>").text("×" + offer.recipe[id])));
			});
			if (offer.can) $row.on('click', function () { requestExchange(offer); });
			$menu.append($row);
		});
		$wrap.append(winterScene("winter-inside", VB, winterInsideBack(VB), [130, 34, 76], winterInsideFront(VB)).$scene, winterHaveRow(snacks), $menu);
		global.expl($menu);
	});
}
function winterInsideBack(VB) {
	var svg = winterSvg(VB), x;

	winterAdd(svg, "rect", { x: 0, y: 0, width: VB[0], height: VB[1], "class": "winter-wall" });
	for (x = 14; x < 320; x += 26) winterAdd(svg, "line", { x1: x, y1: 0, x2: x, y2: 150, "class": "winter-wall-fold" });
	// 왼쪽 비닐 창 너머 눈 오는 거리, 기둥, 벽의 메뉴 종이
	winterAdd(svg, "rect", { x: 0, y: 16, width: 54, height: 120, "class": "winter-vinyl" });
	winterAdd(svg, "rect", { x: 54, y: 0, width: 5, height: 150, "class": "winter-pole" });
	winterAdd(svg, "rect", { x: 186, y: 10, width: 34, height: 24, "class": "winter-note" });
	winterAdd(svg, "rect", { x: 226, y: 10, width: 34, height: 24, "class": "winter-note" });
	[[190, 17, 26], [190, 22, 20], [190, 27, 24], [230, 17, 22], [230, 22, 26], [230, 27, 16]].forEach(function (l) {
		winterAdd(svg, "line", { x1: l[0], y1: l[1], x2: l[0] + l[2], y2: l[1], "class": "winter-note-line" });
	});
	return svg;
}
function winterInsideFront(VB) {
	var svg = winterSvg(VB), x, k;

	// 붕어빵 굽는 철판: 앞으로 넓어지는 판 위에 붕어빵 두 줄
	winterAdd(svg, "path", { d: "M 40,96 L 280,96 L 304,150 L 16,150 Z", "class": "winter-grill" });
	for (x = 0; x <= 10; x++) winterAdd(svg, "line", { x1: 40 + x * 24, y1: 96, x2: 16 + x * 28.8, y2: 150, "class": "winter-grill-bar" });
	for (k = 0; k < 6; k++) winterFish(svg, 70 + k * 36, 110, 1.35, k % 2 ? -1 : 1);
	for (k = 0; k < 6; k++) winterFish(svg, 58 + k * 41, 134, 1.6, k % 2 ? 1 : -1);
	return svg;
}
// 추석 이벤트: 마일스톤 사이 구간을 선형 보간해 달의 위상(0=그믐~1=보름달)을 계산
// (마일스톤 임계값 간격이 서로 달라도, 마일스톤 하나를 넘길 때마다 동일한 폭만큼 위상이 진행됨)
function computeMoonPhase(amount, milestones) {
	var anchors = [{ threshold: 0, phase: 0 }];
	var n = milestones.length;

	milestones.forEach(function (m, i) {
		anchors.push({ threshold: m.threshold, phase: (i + 1) / n });
	});
	if (amount <= 0) return 0;
	for (var i = 1; i < anchors.length; i++) {
		if (amount <= anchors[i].threshold) {
			var prev = anchors[i - 1], cur = anchors[i];
			var t = (cur.threshold === prev.threshold) ? 1 : (amount - prev.threshold) / (cur.threshold - prev.threshold);
			return prev.phase + t * (cur.phase - prev.phase);
		}
	}
	return 1;
}
// 추석 이벤트: 달의 위상 경계(터미네이터)는 항상 원의 맨 위/맨 아래 점을 지나야 하고,
// 세 번째로 지나는 점(적도 위 한 점)만 진행률에 따라 좌우로 움직인다.
// 이 세 점을 지나는 원의 중심·반지름을 원의 방정식으로 구해 SVG 호로 그리되,
// 반달 부근(중심이 발산하는 구간)에서는 3차 베지어 곡선으로 대체한다.
// (viewBox 0 0 100 100, 중심 (50,50), 반지름 50 기준의 정규화 좌표)
function buildMoonMaskPath(progress) {
	var r = 50, cx = 50, cy = 50;
	var dx = -r * Math.cos(progress * Math.PI);
	var mx = cx + dx, my = cy;
	var topX = cx, topY = cy - r;
	var bottomX = cx, bottomY = cy + r;
	// 세 점(top, mid, bottom)을 지나는 원의 중심은 대칭성에 의해 항상 y=cy 위에 있다.
	var k = (dx * dx - r * r) / (2 * dx); // 중심 = (cx + k, cy); dx→0일수록 발산
	var terminator;

	if (Math.abs(k) > 1000) {
		// 원의 중심이 지나치게 멀어지는(거의 직선인) 구간은 3차 베지어로 대체
		// (2차 베지어가 mid를 정확히 지나도록 만든 뒤 표준 공식으로 3차 승격; dx=0이면 완전한 직선으로 수렴)
		var cpNearTopX = cx + 4 * dx / 3, cpNearTopY = cy - r / 3;
		var cpNearBottomX = cx + 4 * dx / 3, cpNearBottomY = cy + r / 3;
		terminator = "C " + cpNearBottomX + "," + cpNearBottomY + " " + cpNearTopX + "," + cpNearTopY + " " + topX + "," + topY;
	} else {
		var ox = cx + k, oy = cy;
		var R = Math.sqrt(k * k + r * r);
		var norm = function (a) { var t = a % (2 * Math.PI); return t < 0 ? t + 2 * Math.PI : t; };
		var angleTop = norm(Math.atan2(topY - oy, topX - ox));
		var angleBottom = norm(Math.atan2(bottomY - oy, bottomX - ox));
		var angleMid = norm(Math.atan2(my - oy, mx - ox));
		var sweepSpan = norm(angleTop - angleBottom); // sweep=1(양의 각) 방향으로 bottom->top까지의 각도
		var midSpan = norm(angleMid - angleBottom);
		var sweepFlag = (midSpan > 0 && midSpan < sweepSpan) ? 1 : 0;
		terminator = "A " + R + "," + R + " 0 0," + sweepFlag + " " + topX + "," + topY;
	}
	// 달 자신의 오른쪽 반원(고정) + 터미네이터(반보다 덜/더 참에 따라 저절로 안쪽/바깥쪽을 감싸게 됨)
	return "M " + topX + "," + topY +
		" A " + r + "," + r + " 0 0,1 " + bottomX + "," + bottomY +
		" " + terminator + " Z";
}
// ===== 2027 봄 벚꽃 이벤트: 흩날려라, 벚꽃잎! (major.js /event/sakura/*, 교환은 /exchange) =====
// 게임이 끝나면 받을 꽃잎이 쌓인다. "꽃잎 받기"를 누르면 벚나무 아래 모레미를 ←/→(A/D)나 마우스·끌기로 움직여 떨어지는 꽃잎을 받는다.
// 놓친 꽃잎은 다시 떨어지고 쌓인 꽃잎을 다 받으면 끝난다. 시간이 갈수록 더 자주 떨어지고, 남은 수가 많으면 5장짜리 꽃송이가 섞인다.
// 받은 꽃잎은 몇 초마다 묶어서 저장하고(서버는 받을 꽃잎 이하만 받아 줌), 저장할 때마다 게임 서버가 가방을 다시 읽게 한다
var SAKURA_EVENT_ID = "kkn_27sakura";
var SAKURA_PETAL = "sakura_petal";
var SAKURA_SAVE_MS = 3000;
var SAKURA_KEYS = { 37: 'L', 65: 'L', 39: 'R', 68: 'R' };
var SAKURA_PETAL_SVG = "<svg viewBox='-10 -10 20 20'><path d='M0,-8 C7,-6 7,5 0,8 C-7,5 -7,-6 0,-8 Z' fill='#F9B9CB' stroke='#EC8AA6' stroke-width='1'/><path d='M0,-5 L0,5' stroke='#EC8AA6' stroke-width='0.8'/></svg>";
var SAKURA_FLOWER_SVG = "<svg viewBox='-12 -12 24 24'>"
	+ [0, 72, 144, 216, 288].map(function (r) { return "<ellipse cx='0' cy='-6' rx='4.2' ry='6' transform='rotate(" + r + ")' fill='#F7A8C0' stroke='#E37C9C' stroke-width='0.8'/>"; }).join("")
	+ "<circle r='2.6' fill='#FFE07A'/></svg>";
var sakuraG = null; // 지금 받는 판 (없으면 null)

EVENT_PANELS[SAKURA_EVENT_ID] = { title: 'sakuraTitle', draw: drawSakuraPanel };

function drawSakuraPanel($panel) {
	if (sakuraG) return; // 받는 중에는 다시 그리지 않음 (끝나면 저절로 다시 그림)
	$.get("/event/sakura/status", function (st) {
		$.get("/exchange-offers", { event: SAKURA_EVENT_ID }, function (ex) {
			if (!sakuraG) sakuraRender($panel, st || {}, (ex && ex.offers) || []);
		});
	});
}
function sakuraRender($panel, st, offers) {
	var $wrap = $("<div>").addClass("sakura-panel");
	var $scene = $("<div>").addClass("sakura-scene");
	var $m = $("<div>").addClass("moremi sakura-moremi");
	var $left = $("<div>").addClass("sakura-left");
	var $have = $("<div>").addClass("sakura-have");
	var $btn = $("<button>").addClass("sakura-btn").text(L['sakuraStart']);
	var $menu = $("<div>").addClass("sakura-menu");

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	renderMoremi($m, ($data.users[$data.id] || {}).equip);
	$scene.append(sakuraTree(), $m, $left);
	$left.text(L['sakuraPending'].replace("{V1}", st.pending));
	$have.text(L['sakuraHave'].replace("{V1}", st.petals));
	if (st.pending < 1) $btn.prop('disabled', true).attr('title', L['sakuraNone']);
	$btn.on('click', function () {
		if (sakuraG) sakuraFinish(sakuraG);
		else sakuraStart({ $scene: $scene, $m: $m, $left: $left, $have: $have, $btn: $btn, $menu: $menu, pool: st.pending, catchMax: st.catchMax || 200, have: st.petals });
	});
	offers.forEach(function (o) {
		var need = o.recipe[SAKURA_PETAL] || 0;
		var $row;

		if (!$data.shop[o.result]) return; // 상점 표에 아직 없는 아이템 (교환소와 같은 처리)
		$row = $("<div>").addClass("sakura-row" + (o.can ? "" : " sakura-row-short"))
			.append($("<div>").addClass("jt-image sakura-row-image").css('background-image', "url(" + iImage(o.result) + ")"))
			.append($("<div>").addClass("sakura-row-name").text(iGoods(o.result).name))
			.append($("<div>").addClass("sakura-row-need").text(L['sakuraCost'].replace("{V1}", need)));

		if (o.can) $row.on('click', function () { requestExchange({ recipe: o.recipe, result: o.result }); });
		$menu.append($row);
	});
	$wrap.append($scene, $("<div>").addClass("sakura-bar").append($have, $btn), $menu, $("<div>").addClass("sakura-help").text(L['sakuraHelp']));
}
// 벚나무: 왼쪽 줄기에서 위쪽으로 가지가 뻗고, 가지 끝마다 꽃 무리 (꽃잎은 그 아래에서 떨어지기 시작)
function sakuraTree() {
	var svg = annivSvg("svg", { viewBox: "0 0 320 200", preserveAspectRatio: "xMidYMin slice", "class": "sakura-svg" });
	var rnd = annivRand(327), k, i;
	var add = function (tag, attrs) { var el = annivSvg(tag, attrs); svg.appendChild(el); return el; };
	var tips = [[60, 30], [120, 18], [185, 26], [250, 16], [300, 34], [30, 60], [155, 46], [220, 50]];

	add("path", { d: "M-10,200 C10,150 0,100 30,60 C60,30 90,30 120,18 M30,60 C80,40 140,50 185,26 C220,10 260,20 300,34 M120,40 C140,45 150,46 155,46 M190,40 C200,45 210,48 220,50 M250,25 L250,16", "class": "sakura-branch" });
	for (k = 0; k < tips.length; k++) {
		for (i = 0; i < 7; i++) {
			add("circle", { cx: tips[k][0] + (rnd() - 0.5) * 44, cy: tips[k][1] + (rnd() - 0.5) * 22, r: 9 + rnd() * 8, "class": rnd() < 0.5 ? "sakura-bloom" : "sakura-bloom2" });
		}
	}
	return svg;
}
function sakuraStart(G) {
	G.W = G.$scene.width();
	G.H = G.$scene.height();
	G.mw = G.$m.width();
	G.mx = G.W / 2;
	G.catchY = G.H - G.$m.height() - 6; // 모레미 머리 높이
	G.target = null;
	G.keys = {};
	G.petals = [];
	G.t = 0;
	G.next = 0.4;
	G.caught = 0;
	G.unsaved = 0;
	G.saving = false;
	G.last = G.savedAt = performance.now();
	sakuraG = G;
	G.$btn.text(L['sakuraStop']);
	G.$menu.addClass("sakura-hide");
	$(document).on('keydown.sakura', function (e) {
		var k = SAKURA_KEYS[e.which];

		if (!k || $(e.target).is("input, textarea, select, [contenteditable]")) return;
		e.preventDefault();
		G.keys[k] = true;
	}).on('keyup.sakura', function (e) {
		var k = SAKURA_KEYS[e.which];

		if (k) G.keys[k] = false;
	});
	// 마우스는 움직이기만 해도, 휴대폰은 끄는 동안 따라감 (신 UI 배율이 있어도 맞게 칸 크기 비율로 바꿈)
	G.$scene.on('pointermove.sakura pointerdown.sakura', function (e) {
		var rect = G.$scene[0].getBoundingClientRect();

		G.target = (e.originalEvent.clientX - rect.left) * G.W / rect.width;
	});
	G.raf = requestAnimationFrame(function () { sakuraFrame(G); });
}
function sakuraFrame(G) {
	var now = performance.now(), dt = Math.min(0.05, (now - G.last) / 1000);
	var dir = (G.keys.R ? 1 : 0) - (G.keys.L ? 1 : 0), d, v;

	if (sakuraG !== G) return;
	if (!G.$scene.is(":visible")) return sakuraFinish(G); // 창을 닫았거나 게임이 시작됨
	G.last = now;
	G.t += dt;
	// 모레미
	if (dir) {
		G.mx += dir * 260 * dt;
		G.target = null;
	} else if (G.target !== null) {
		d = G.target - G.mx;
		G.mx += Math.max(-320 * dt, Math.min(320 * dt, d));
	}
	G.mx = Math.max(G.mw / 2, Math.min(G.W - G.mw / 2, G.mx));
	G.$m.css('left', (G.mx - G.mw / 2) + "px");
	// 새 꽃잎: 갈수록 자주(0.9초 → 0.3초), 남은 수가 많을수록 꽃송이(5장)가 많이
	if ((G.next -= dt) <= 0 && G.pool > 0) {
		v = (G.pool >= 5 && Math.random() < Math.min(0.75, Math.max(0, (G.pool - 20) / 150))) ? 5 : 1;
		G.pool -= v;
		sakuraSpawn(G, v);
		G.next = Math.max(0.3, 0.9 - G.t * 0.012);
	}
	G.petals = G.petals.filter(function (p) {
		var x;

		p.y += p.vy * dt;
		p.ph += p.f * dt;
		x = p.x + Math.sin(p.ph) * p.a;
		if (p.y + p.s >= G.catchY && p.y <= G.catchY + 16 && Math.abs(x - G.mx) <= G.mw / 2 + p.s / 2) {
			G.caught += p.v;
			G.unsaved += p.v;
			p.$el.remove();
			sakuraPop(G, x, p.v);
			return false;
		}
		if (p.y > G.H) { // 놓친 꽃잎은 다시 떨어짐
			G.pool += p.v;
			p.$el.remove();
			return false;
		}
		p.$el.css('transform', "translate(" + (x - p.s / 2) + "px," + p.y + "px) rotate(" + Math.round(p.ph * 50 % 360) + "deg)");
		return true;
	});
	G.$left.text(L['sakuraPending'].replace("{V1}", G.pool + G.petals.reduce(function (s, p) { return s + p.v; }, 0)));
	if (now - G.savedAt >= SAKURA_SAVE_MS) sakuraSave(G);
	if (G.pool <= 0 && !G.petals.length) return sakuraFinish(G);
	G.raf = requestAnimationFrame(function () { sakuraFrame(G); });
}
function sakuraSpawn(G, v) {
	var s = v > 1 ? 26 : 16;
	var p = {
		v: v, s: s, x: s + Math.random() * (G.W - 2 * s), y: 20 + Math.random() * 30 - s,
		vy: 45 + Math.random() * 30 + Math.min(60, G.t * 1.2), ph: Math.random() * 6, f: 1.5 + Math.random() * 1.5, a: 6 + Math.random() * 14,
		$el: $("<div>").addClass("sakura-fall").css({ width: s, height: s }).html(v > 1 ? SAKURA_FLOWER_SVG : SAKURA_PETAL_SVG)
	};

	G.$scene.append(p.$el);
	G.petals.push(p);
}
function sakuraPop(G, x, v) {
	var $pop = $("<div>").addClass("sakura-pop").text("+" + v).css({ left: x - 10, top: G.catchY - 18 });

	G.$scene.append($pop);
	G.$have.text(L['sakuraHave'].replace("{V1}", G.have + G.caught));
	setTimeout(function () { $pop.remove(); }, 700);
}
// 받은 꽃잎을 서버에 저장 (한 번에 catchMax까지). cb는 저장이 끝났거나 저장할 게 없을 때
function sakuraSave(G, cb) {
	var n = Math.min(G.unsaved, G.catchMax);

	G.savedAt = performance.now();
	if (G.saving || n < 1) return cb && cb();
	G.saving = true;
	$.post("/event/sakura/catch", { n: n }, function (res) {
		G.saving = false;
		if (res && res.result === 200) {
			G.unsaved -= n;
			send('refresh'); // 게임 서버가 가진 가방도 새로 읽게 (게임이 끝날 때 게임 서버가 가방을 덮어쓰므로)
		} else if (res && res.error && res.error !== 479) {
			G.unsaved = 0; // 이벤트가 끝났거나 받을 꽃잎보다 많음: 더 저장하지 않음
			if (res.error !== 400) fail(res.error);
		}
		if (cb) cb();
	}).fail(function () {
		G.saving = false;
		if (cb) cb();
	});
}
// 끝내기: 떨어지는 중인 꽃잎은 받을 꽃잎으로 남기고, 아직 저장 안 한 꽃잎을 모두 저장한 뒤 창을 다시 그림
function sakuraFinish(G) {
	var tries = 0;

	cancelAnimationFrame(G.raf);
	$(document).off('.sakura');
	G.$scene.off('.sakura');
	G.petals.forEach(function (p) { p.$el.remove(); });
	G.petals = [];
	G.pool = 0;
	G.$btn.prop('disabled', true);
	(function flush() {
		if (G.unsaved > 0 && tries++ < 20) {
			if (G.saving) return setTimeout(flush, 300);
			return sakuraSave(G, function () { setTimeout(flush, G.unsaved > 0 ? 300 : 0); });
		}
		if (sakuraG === G) sakuraG = null;
		if ($("#event-panel").is(":visible")) drawSakuraPanel($("#event-panel"));
	})();
}
// ===== 2027 끄투엔 운동회: 모드 빙고 (major.js /event/sports/*, 과제는 sub/event-tasks.js) =====
// 5×5 빙고판(가운데 무료 칸)에 과제가 사람마다 다른 자리에 놓인다. 판이 끝나면 게임 서버가 이룬 과제 칸을 채운다.
// 칸을 누르면 아래에 과제 설명. 빙고 줄 수에 따라 단계 보상을 받고, 5줄 단계에서는 머리띠 둘 중 하나를 고른다(아이콘을 누름)
var SPORTS_EVENT_ID = "kkn_27sports";
var SPORTS_PERSON_SVG = "<svg viewBox='0 0 12 12'><circle cx='6' cy='3.4' r='2.3' fill='currentColor'/><path d='M1.6,11.5 C2,7.2 10,7.2 10.4,11.5 Z' fill='currentColor'/></svg>";
var SPORTS_LINES = (function () {
	var lines = [], i, k, row, col;
	for (i = 0; i < 5; i++) {
		row = []; col = [];
		for (k = 0; k < 5; k++) { row.push(i * 5 + k); col.push(k * 5 + i); }
		lines.push(row, col);
	}
	lines.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
	return lines;
})();

EVENT_PANELS[SPORTS_EVENT_ID] = { title: 'sportsTitle', draw: drawSportsPanel };

function drawSportsPanel($panel) {
	$.get("/event/sports/status", function (st) { sportsRender($panel, st || {}); });
}
function sportsDone(st, id) { return id === null || !!(st.cells & (1 << st.tasks.indexOf(id))); }
// 과제 설명: 따로 쓴 설명이 있으면 그것, 아니면 "(모드 이름들) 한 판을 끝까지 하기"
function sportsDesc(st, id) {
	if (id === null) return L['sportsFreeDesc'];
	if (L['sportsDesc_' + id]) return L['sportsDesc_' + id];
	return L['sportsDescMode'].replace("{V1}", (st.modes[id] || []).map(function (c) { return L['mode' + c] || c; }).join(", "));
}
function sportsIcon(id) {
	return $("<div>").addClass("jt-image sports-item").css('background-image', "url(" + iImage(id) + ")").attr('title', iGoods(id).name);
}
function sportsRender($panel, st) {
	var $wrap = $("<div>").addClass("sports-panel");
	var $board = $("<div>").addClass("sports-board");
	var $desc = $("<div>").addClass("sports-desc").text(L['sportsPickCell']);
	var $stages = $("<div>").addClass("sports-stages");
	var inLine = {};
	var picked = (st.claimed & 256) ? 0 : (st.claimed & 512) ? 1 : -1; // 고른 머리띠 (choice 번호)

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	// 다 채운 줄에 든 칸은 진하게
	SPORTS_LINES.forEach(function (line) {
		if (line.every(function (k) { return sportsDone(st, st.layout[k]); })) line.forEach(function (k) { inLine[k] = true; });
	});
	st.layout.forEach(function (id, k) {
		var done = sportsDone(st, id);
		var $c = $("<div>").addClass("sports-cell" + (done ? " sports-done" : "") + (id === null ? " sports-free" : "") + (inLine[k] ? " sports-line" : ""))
			.append($("<div>").addClass("sports-cell-text").text(id === null ? L['sportsFree'] : L['sportsTask_' + id]));

		if (id !== null && st.human.indexOf(id) !== -1) $c.append($("<div>").addClass("sports-person").html(SPORTS_PERSON_SVG));
		$c.on('click', function () {
			$board.children().removeClass("sports-pick");
			$c.addClass("sports-pick");
			$desc.text((done && id !== null ? "✔ " : "") + sportsDesc(st, id));
		});
		$board.append($c);
	});
	st.stages.forEach(function (sg, k) {
		var claimed = !!(st.claimed & (1 << k));
		var reach = st.lines >= sg.lines;
		var $chip = $("<div>").addClass("sports-stage" + (claimed ? " sports-claimed" : reach ? " sports-ready" : ""));
		var $items = $("<div>").addClass("sports-stage-items");
		var rest = null, $act;

		if (sg.rest !== undefined && picked !== -1) rest = st.stages[sg.rest].choice[1 - picked];
		(sg.items || []).forEach(function (id) { if ($data.shop[id]) $items.append(sportsIcon(id)); });
		if (sg.choice) sg.choice.forEach(function (id, n) {
			var $i;
			if (!$data.shop[id]) return;
			$i = sportsIcon(id);
			if (claimed && n !== picked) $i.addClass("sports-item-off");
			if (!claimed && reach) $i.addClass("sports-item-pick").on('click', function () {
				showConfirm(L['sportsChooseAsk'].replace("{V1}", iGoods(id).name), function (ok) { if (ok) sportsClaim(k, n); });
			});
			$items.append($i);
		});
		if (sg.rest !== undefined) $items.append(rest && $data.shop[rest] ? sportsIcon(rest) : $("<div>").addClass("sports-item sports-item-q").attr('title', L['sportsRest']).text("?"));
		if (claimed) $act = $("<div>").addClass("sports-stage-state").text("✔ " + L['sportsClaimed']);
		else if (sg.choice) $act = $("<div>").addClass("sports-stage-state").text(reach ? L['sportsChoose'] : "");
		else {
			$act = $("<button>").addClass("sports-btn").text(L['sportsClaim']).prop('disabled', !reach || (sg.rest !== undefined && rest === null));
			if (reach && sg.rest !== undefined && rest === null) $act.attr('title', L['sportsRestFirst']);
			$act.on('click', function () { sportsClaim(k); });
		}
		$chip.append($("<div>").addClass("sports-stage-need").text(L['sportsStageLines'].replace("{V1}", sg.lines)), $items, $act);
		$stages.append($chip);
	});
	$wrap.append(
		$("<div>").addClass("sports-head").append($("<div>").addClass("sports-lines").text(L['sportsLines'].replace("{V1}", st.lines))),
		$board, $desc, $stages, $("<div>").addClass("sports-help").text(L['sportsHelp'])
	);
}
function sportsClaim(k, pick) {
	$.post("/event/sports/claim", { stage: k, choice: pick === undefined ? "" : pick }, function (res) {
		if (res.error) return fail(res.error);
		send('refresh');
		$data.box = res.box;
		res.items.forEach(function (id) { queueObtain({ key: id, value: 1 }); });
		drawMyDress($data._avGroup);
		updateMe();
		if ($("#event-panel").is(":visible")) sportsRender($("#event-panel"), res);
	});
}
// ===== 2027-28 눈사람 키우기 (major.js /event/snowman/*, 굴리기는 /daily/claim) =====
// 일일 과제 보상을 받을 때마다 눈덩이가 굴러 커진다(성탄·설 연휴는 두 배). 크기가 단계에 닿으면 단계 아이템을 받고,
// 받은 아이템은 눈사람 그림에 붙는다: 당근 코, 나뭇가지 팔, 숯 눈, 얼음 이름(이름표 글씨), 이글루(뒤), 눈사람 가족(앞).
// 단계 칸은 운동회 칸(.sports-stage) 모양을 같이 씀
var SNOWMAN_EVENT_ID = "kkn_27snowman";
var SNOWMAN_FLAKES = [[18, 12], [52, 26], [88, 8], [140, 18], [176, 10], [162, 44], [30, 48], [124, 34], [68, 56], [190, 60], [8, 66], [112, 60]];

EVENT_PANELS[SNOWMAN_EVENT_ID] = { title: 'snowmanTitle', draw: drawSnowmanPanel };

function drawSnowmanPanel($panel) {
	$.get("/event/snowman/status", function (st) { snowmanRender($panel, st || {}); });
}
// 눈사람 그림 SVG 문자열 (200×90). t = 다 큰 정도(0~1), got[k] = k번째 단계 아이템을 받았는지
function snowmanSVG(t, got) {
	var r1 = 10 + 14 * t, r2 = r1 * 0.64;
	var cx = 100, by = 80 - r1, hy = by - r1 - r2 + 3;
	var ball = "fill='#FFFFFF' stroke='#B4CFE6' stroke-width='1'";
	var s = "<svg viewBox='0 0 200 90'>"
		+ "<defs><linearGradient id='snowmanSky' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#A9D1F2'/><stop offset='1' stop-color='#EAF4FC'/></linearGradient></defs>"
		+ "<rect width='200' height='90' fill='url(#snowmanSky)'/>";

	SNOWMAN_FLAKES.forEach(function (p) { s += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='1.4' fill='#FFFFFF'/>"; });
	s += "<path d='M0,74 Q50,67 100,74 T200,72 L200,90 L0,90 Z' fill='#FFFFFF'/>"; // 쌓인 눈
	if (got[4]) s += "<path d='M16,72 A24,24 0 0,1 64,72 Z' fill='#F6FBFF' stroke='#9CBEDC' stroke-width='1'/>" // 이글루: 얼음 벽돌 줄 + 입구
		+ "<path d='M18,64 L62,64 M23,56 L57,56 M28,72 L28,64 M52,72 L52,64 M40,64 L40,56 M32,56 L32,50 M48,56 L48,50' stroke='#B7D2EA' stroke-width='0.8'/>"
		+ "<path d='M33,72 L33,67 A7,7 0 0,1 47,67 L47,72 Z' fill='#4F6F92'/>";
	if (got[1]) s += "<path d='M" + (cx - r1 * 0.8) + "," + (by - r1 * 0.35) + " L" + (cx - r1 - 14) + "," + (by - r1 - 4) + " M" + (cx - r1 * 0.9 - 7) + "," + (by - r1 * 0.68 - 2) + " l-3,-6"
		+ " M" + (cx + r1 * 0.8) + "," + (by - r1 * 0.35) + " L" + (cx + r1 + 14) + "," + (by - r1 - 4) + " M" + (cx + r1 * 0.9 + 7) + "," + (by - r1 * 0.68 - 2) + " l3,-6'"
		+ " stroke='#7A4E2D' stroke-width='2' stroke-linecap='round' fill='none'/>"; // 나뭇가지 팔
	s += "<circle cx='" + cx + "' cy='" + by + "' r='" + r1 + "' " + ball + "/><circle cx='" + cx + "' cy='" + hy + "' r='" + r2 + "' " + ball + "/>";
	if (got[2]) [-1, 1].forEach(function (d) { s += "<circle cx='" + (cx + d * r2 * 0.36) + "' cy='" + (hy - r2 * 0.22) + "' r='" + Math.max(1.2, r2 * 0.12) + "' fill='#2E2E2E'/>"; }); // 숯 눈
	if (got[0]) s += "<path d='M" + cx + "," + (hy - r2 * 0.1) + " L" + (cx + r2 * 0.95) + "," + (hy + r2 * 0.12) + " L" + cx + "," + (hy + r2 * 0.22) + " Z' fill='#F08A24' stroke='#C96A12' stroke-width='0.5'/>"; // 당근 코
	if (got[5]) [[158, 7.5], [178, 5.5]].forEach(function (m) { // 눈사람 가족
		var b = 86 - m[1], h = b - m[1] * 1.64 + 2;
		s += "<circle cx='" + m[0] + "' cy='" + b + "' r='" + m[1] + "' " + ball + "/><circle cx='" + m[0] + "' cy='" + h + "' r='" + (m[1] * 0.64) + "' " + ball + "/>"
			+ "<circle cx='" + (m[0] - m[1] * 0.22) + "' cy='" + (h - 0.8) + "' r='0.8' fill='#2E2E2E'/><circle cx='" + (m[0] + m[1] * 0.22) + "' cy='" + (h - 0.8) + "' r='0.8' fill='#2E2E2E'/>"
			+ "<path d='M" + m[0] + "," + h + " l" + (m[1] * 0.5) + ",0.7 l" + (-m[1] * 0.5) + ",0.7 Z' fill='#F08A24'/>";
	});
	return s + "</svg>";
}
function snowmanRender($panel, st) {
	var $wrap = $("<div>").addClass("snowman-panel");
	var $stages = $("<div>").addClass("sports-stages");
	var got = [], next = null, top, $name;

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	top = st.stages[st.stages.length - 1].size;
	st.stages.forEach(function (sg, k) {
		var claimed = !!(st.claimed & (1 << k));
		var reach = st.size >= sg.size;
		var $act = claimed ? $("<div>").addClass("sports-stage-state").text("✔ " + L['snowmanClaimed'])
			: $("<button>").addClass("sports-btn").text(L['snowmanClaim']).prop('disabled', !reach).on('click', function () { snowmanClaim(k); });

		got.push(claimed);
		if (next === null && !reach) next = sg.size;
		$stages.append($("<div>").addClass("sports-stage" + (claimed ? " sports-claimed" : reach ? " sports-ready" : ""))
			.append($("<div>").addClass("sports-stage-need").text(L['snowmanStage'].replace("{V1}", sg.size)),
				$("<div>").addClass("sports-stage-items").append($data.shop[sg.item] ? sportsIcon(sg.item) : null), $act));
	});
	$name = $("<label>").addClass("snowman-name").text(L['snowmanOwner'].replace("{V1}", myNickname()));
	if (got[3]) $name.addClass("x-ice_nick");
	$wrap.append(
		$("<div>").addClass("snowman-head")
			.append($("<div>").addClass("snowman-size").text(L['snowmanSize'].replace("{V1}", st.size)))
			.append($("<div>").addClass("snowman-next").text(next === null ? L['snowmanMax'] : L['snowmanNext'].replace("{V1}", next - st.size))),
		st.double ? $("<div>").addClass("snowman-double").text(L['snowmanDouble']) : null,
		$("<div>").addClass("snowman-scene").html(snowmanSVG(Math.min(1, st.size / top), got)),
		$("<div>").addClass("snowman-plate").append($name),
		$stages,
		$("<button>").addClass("snowman-go").text(L['snowmanGoDaily']).on('click', function () {
			var $tab = $stage.dialog.exchangeWorkshop.find(".daily-tab").eq(1); // 휴대폰: 일일 과제 탭, 데스크톱: 일일 과제 창
			if ($tab.length) $tab.trigger('click');
			else openDailyPanel();
		}),
		$("<div>").addClass("sports-help").text(L['snowmanHelp'])
	);
}
function snowmanClaim(k) {
	$.post("/event/snowman/claim", { stage: k }, function (res) {
		if (res.error) return fail(res.error);
		send('refresh');
		$data.box = res.box;
		res.items.forEach(function (id) { queueObtain({ key: id, value: 1 }); });
		drawMyDress($data._avGroup);
		updateMe();
		if ($("#event-panel").is(":visible")) snowmanRender($("#event-panel"), res);
	});
}
// ===== 도감 이벤트 공용 창 조각 (2027 바다 낚시, 2028 봄 소풍. major.js dexRoutes) =====
// opt = { name: 주소 이름(fishing), key: 언어 키 앞말(fish), list: 목록(id 필드), icon(i, on): 그림 HTML, extra(st, i): 칸에 덧붙일 줄(없으면 ""), draw($panel, st): 다시 그리기 }
// 언어 키: <key>Name_<id>, <key>Unknown, <key>Count, <key>Trade, <key>TradeAsk, <key>Traded, <key>StageSeen, <key>StageSp, <key>Claim, <key>Claimed
function dexBits(v) { var n = 0; while (v) { n += v & 1; v >>>= 1; } return n; }
function dexName(opt, i) { return L[opt.key + 'Name_' + opt.list[i].id] || opt.list[i].id; }
function dexMissing(st, opt) {
	for (var k = 0; k < opt.list.length; k++) if (!(st.seen & (1 << k))) return k;
	return -1;
}
function dexGrid($panel, st, opt) {
	var $grid = $("<div>").addClass("dex-grid");
	var miss = dexMissing(st, opt);

	opt.list.forEach(function (x, i) {
		var on = !!(st.seen & (1 << i));
		var $c = $("<div>").addClass("dex-cell" + (on ? "" : " dex-off") + (st.sp & (1 << i) ? " dex-sp" : ""))
			.append($("<div>").addClass("dex-icon").html(opt.icon(i, on)))
			.append($("<div>").addClass("dex-name").text(on ? dexName(opt, i) : L[opt.key + 'Unknown']));

		if (on) $c.append($("<div>").addClass("dex-count").text(L[opt.key + 'Count'].replace("{V1}", st.n[i]) + (opt.extra ? opt.extra(st, i) : "")));
		if (on && miss !== -1 && st.n[i] >= st.trade) $c.append($("<button>").addClass("dex-trade").text(L[opt.key + 'Trade'].replace("{V1}", st.trade)).on('click', function () {
			showConfirm(L[opt.key + 'TradeAsk'].replace("{V1}", dexName(opt, i)).replace("{V2}", st.trade).replace("{V3}", dexName(opt, miss)), function (ok) {
				if (!ok) return;
				$.post("/event/" + opt.name + "/trade", { from: i }, function (res) {
					if (res.error) return fail(res.error);
					showAlert(L[opt.key + 'Traded'].replace("{V1}", dexName(opt, res.traded.to)));
					if ($panel.is(":visible")) opt.draw($panel, $.extend(st, res));
				});
			});
		}));
		$grid.append($c);
	});
	return $grid;
}
function dexStages($panel, st, opt) {
	var $stages = $("<div>").addClass("sports-stages");

	st.stages.forEach(function (sg, k) {
		var claimed = !!(st.claimed & (1 << k));
		var reach = opt.reach ? opt.reach(st, sg) : sg.seen ? dexBits(st.seen) >= sg.seen : dexBits(st.sp) >= sg.special;
		var $act = claimed ? $("<div>").addClass("sports-stage-state").text("✔ " + L[opt.key + 'Claimed'])
			: $("<button>").addClass("sports-btn").text(L[opt.key + 'Claim']).prop('disabled', !reach).on('click', function () {
				$.post("/event/" + opt.name + "/claim", { stage: k }, function (res) {
					if (res.error) return fail(res.error);
					send('refresh');
					$data.box = res.box;
					res.items.forEach(function (id) { queueObtain({ key: id, value: 1 }); });
					drawMyDress($data._avGroup);
					updateMe();
					if ($panel.is(":visible")) opt.draw($panel, $.extend(st, res));
				});
			});

		$stages.append($("<div>").addClass("sports-stage" + (claimed ? " sports-claimed" : reach ? " sports-ready" : ""))
			.append($("<div>").addClass("sports-stage-need").text(opt.label ? opt.label(sg) : L[opt.key + (sg.pages ? 'StagePages' : sg.score ? 'StageScore' : sg.seen ? 'StageSeen' : 'StageSp')].replace("{V1}", sg.pages || sg.score || sg.seen || sg.special)),
				$("<div>").addClass("sports-stage-items").append($data.shop[sg.item] ? sportsIcon(sg.item) : null), $act));
	});
	return $stages;
}
// ===== 2027 여름 바다 낚시: 월척을 낚아라! (major.js /event/fishing/*) =====
// 낚시터를 고르고 "낚싯대 던지기" → 찌가 흔들리다 "입질!"이 뜨면 FISH_BITE_MS 안에 "당기기!"를 누르면 미끼 1개로 한 마리 (서버가 물고기·크기를 정함).
// 일찍 당기거나 놓치면 서버에 묻지 않으므로 미끼는 그대로. 물고기·낚시터 그림은 코드(SVG)로 그림
var FISHING_EVENT_ID = "kkn_27fishing";
var FISH_BITE_MS = 1000;
var FISH_COLORS = [["#9C7A55", "#D9C2A0"], ["#2F6F9F", "#CFE3F0"], ["#5C5048", "#A3968A"], ["#55616E", "#C7D0D8"], ["#3C6E8F", "#E3EBF0"], ["#1F3559", "#AFC0D8"]];
var fishG = { spot: 0, stage: 'idle', timer: null, last: null, msg: "" }; // 낚시 진행 (창을 다시 그려도 고른 낚시터·마지막 결과는 남김)

EVENT_PANELS[FISHING_EVENT_ID] = { title: 'fishTitle', draw: drawFishingPanel };

function drawFishingPanel($panel) {
	$.get("/event/fishing/status", function (st) { fishRender($panel, st || {}); });
}
// 물고기 그림 (회색 = 아직 못 낚음)
function fishSVG(i, on) {
	var c = on ? FISH_COLORS[i] : ["#B9C3CD", "#D7DEE5"];
	var s = "<svg viewBox='0 0 40 24'><path d='M31,12 L39,4 L37,12 L39,20 Z' fill='" + c[0] + "'/>"
		+ "<path d='M3,12 C9,2 25,2 32,12 C25,22 9,22 3,12 Z' fill='" + c[0] + "'/>"
		+ "<path d='M5,13 C11,20 24,20 30,13 Z' fill='" + c[1] + "'/>";

	if (on && i === 1) s += "<path d='M10,6 q3,3 6,0 q3,3 6,0 q3,3 6,0' stroke='#1C4466' stroke-width='1' fill='none'/>"; // 고등어 등 무늬
	if (on && i === 4) s += "<path d='M5,12 L31,12' stroke='#E8C93A' stroke-width='1.6'/>"; // 방어 노란 줄
	if (on && i === 5) s += "<path d='M20,4 L23,0 L26,5 Z M20,20 L23,24 L26,19 Z' fill='" + c[0] + "'/>"; // 다랑어 지느러미
	if (on) s += "<circle cx='9' cy='10' r='1.8' fill='#FFFFFF'/><circle cx='9' cy='10' r='0.9' fill='#1A1A1A'/>";
	return s + "</svg>";
}
// 낚시터 그림: 하늘·바다 + 곳마다 발판(방파제·갯바위·배) + 낚싯대·찌
function fishSceneSVG(spot) {
	var s = "<svg viewBox='0 0 200 90' preserveAspectRatio='xMidYMid slice'>"
		+ "<defs><linearGradient id='fishSky' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#9ED8FF'/><stop offset='1' stop-color='#E3F5FF'/></linearGradient>"
		+ "<linearGradient id='fishSea' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#4FA9E0'/><stop offset='1' stop-color='#1D5E98'/></linearGradient></defs>"
		+ "<rect width='200' height='42' fill='url(#fishSky)'/><rect y='40' width='200' height='50' fill='url(#fishSea)'/>"
		+ "<circle cx='172' cy='14' r='7' fill='#FFE48A'/>"
		+ "<path d='M70,52 q6,-3 12,0 M120,66 q6,-3 12,0 M160,50 q6,-3 12,0 M90,78 q6,-3 12,0' stroke='#BFE6FF' stroke-width='1' fill='none'/>";

	if (spot === 0) s += "<rect x='0' y='50' width='64' height='40' fill='#B8BEC4'/><rect x='0' y='48' width='66' height='4' fill='#D5DADF'/>"
		+ "<path d='M4,90 L14,72 L24,90 Z M22,90 L33,70 L44,90 Z M40,90 L50,74 L60,90 Z' fill='#9AA2AA'/>";
	else if (spot === 1) s += "<path d='M0,90 L0,54 L16,46 L32,54 L46,49 L62,60 L72,90 Z' fill='#6E6259'/><path d='M16,46 L22,58 M46,49 L44,62' stroke='#55493F' stroke-width='1.2'/>";
	else s += "<path d='M0,64 L62,64 L52,90 L0,90 Z' fill='#F4F6F8' stroke='#9AA6B2' stroke-width='1'/><path d='M0,58 L60,58 M10,58 L10,64 M30,58 L30,64 M50,58 L50,64' stroke='#7C8794' stroke-width='1.2'/>"
		+ "<path d='M0,84 L55,84' stroke='#D9534F' stroke-width='3'/>";
	s += "<path d='M42," + (spot === 2 ? 58 : 48) + " L96,16' stroke='#7A4E2D' stroke-width='2' stroke-linecap='round'/>"
		+ "<g class='fish-line'><path d='M96,16 Q118,30 136,50' stroke='#EEF2F5' stroke-width='0.6' fill='none'/></g>"
		+ "<g class='fish-ripple'><ellipse cx='136' cy='54' rx='9' ry='2.4' fill='none' stroke='#FFFFFF' stroke-width='0.8'/><ellipse cx='136' cy='54' rx='15' ry='3.6' fill='none' stroke='#FFFFFF' stroke-width='0.6'/></g>"
		+ "<g class='fish-bobber'><circle cx='136' cy='50' r='3.2' fill='#FFFFFF'/><path d='M132.8,50 A3.2,3.2 0 0,1 139.2,50 Z' fill='#E8463C'/><path d='M136,46.8 L136,43' stroke='#333' stroke-width='0.8'/></g>";
	return s + "</svg>";
}
function fishCm(mm) { return (mm / 10).toFixed(1); }
function fishOpt() {
	return {
		name: 'fishing', key: 'fish', list: fishG.fish, icon: fishSVG, draw: fishRender,
		extra: function (st, i) { return " · " + fishCm(st.best[i]) + "cm" + (st.sp & (1 << i) ? " 👑" : ""); }
	};
}
function fishReset() {
	clearTimeout(fishG.timer);
	fishG.timer = null;
	fishG.stage = 'idle';
}
function fishRender($panel, st) {
	var $wrap = $("<div>").addClass("fish-panel");
	var $spots = $("<div>").addClass("fish-spots");
	var $scene, $state, $btn, $rank, seenN;

	fishReset();
	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	fishG.fish = st.fish;
	fishG.st = st;
	seenN = dexBits(st.seen);
	if (seenN < st.spots[fishG.spot].open) fishG.spot = 0;
	st.spots.forEach(function (sp, k) {
		var open = seenN >= sp.open;
		var $b = $("<div>").addClass("fish-spot" + (k === fishG.spot ? " fish-spot-on" : "") + (open ? "" : " fish-spot-lock")).text((open ? "" : "🔒 ") + L['fishSpot' + k]);
		if (!open) $b.attr('title', L['fishSpotLocked'].replace("{V1}", sp.open));
		$b.on('click', function () {
			if (!open) return fishSay($state, L['fishSpotLocked'].replace("{V1}", sp.open));
			if (fishG.stage !== 'idle' || k === fishG.spot) return;
			fishG.spot = k;
			fishG.msg = "";
			fishRender($panel, st);
		});
		$spots.append($b);
	});
	$scene = $("<div>").addClass("fish-scene").html(fishSceneSVG(fishG.spot));
	$state = $("<div>").addClass("fish-state");
	$btn = $("<button>").addClass("fish-btn").text(L['fishCast']).on('click', function () { fishClick($panel, $scene, $state, $btn); });
	if (fishG.last) $state.empty().append($("<div>").addClass("fish-last-icon").html(fishSVG(fishG.last.i, true)), $("<div>").addClass("fish-last-text").text(fishG.msg));
	else $state.text(st.res < 1 ? L['fishNoBait'] : fishG.msg);
	$rank = $("<div>").addClass("fish-rank").append($("<div>").addClass("fish-rank-title").text(L['fishRank']).append($("<label>").addClass("fish-rank-help").text(" · " + L['fishRankHelp'])));
	(st.rank || []).forEach(function (r, i) {
		$rank.append($("<div>").addClass("fish-rank-row")
			.append($("<div>").addClass("fish-rank-icon").html(fishSVG(i, true)))
			.append($("<div>").addClass("fish-rank-name").text(L['fishName_' + st.fish[i].id]))
			.append($("<div>").addClass("fish-rank-size").text(r ? fishCm(r.size) + "cm" : L['fishRankNone']))
			.append($("<div>").addClass("fish-rank-nick").text(r ? r.nick : "")));
	});
	$wrap.append(
		$("<div>").addClass("fish-head").append($("<div>").addClass("fish-bait").text(L['fishBait'].replace("{V1}", commify(st.res))), $spots),
		$scene, $state, $btn,
		$("<div>").addClass("fish-sub").text(L['fishDex']), dexGrid($panel, st, fishOpt()),
		dexStages($panel, st, fishOpt()), $rank,
		$("<div>").addClass("sports-help").text(L['fishHelp'])
	);
}
function fishSay($state, text) {
	fishG.last = null;
	fishG.msg = text;
	$state.text(text);
}
// 단추 하나로: 기다림 → 던지기 / 찌를 보는 중 → 일찍 당김 / 입질 → 당겨서 낚기
function fishClick($panel, $scene, $state, $btn) {
	var st = fishG.st;

	if (fishG.stage === 'idle') {
		if (st.res < 1) return fishSay($state, L['fishNoBait']);
		fishG.stage = 'wait';
		$scene.removeClass("fish-bite").addClass("fish-wait");
		$btn.text(L['fishPull']);
		fishSay($state, L['fishWait']);
		fishG.timer = setTimeout(function () { // 입질
			fishG.stage = 'bite';
			$scene.removeClass("fish-wait").addClass("fish-bite");
			$btn.addClass("fish-btn-hot");
			fishSay($state, L['fishBite']);
			fishG.timer = setTimeout(function () { // 놓침
				fishReset();
				$scene.removeClass("fish-bite");
				$btn.removeClass("fish-btn-hot").text(L['fishCast']);
				fishSay($state, L['fishMiss']);
			}, FISH_BITE_MS);
		}, 1500 + Math.floor(Math.random() * 3500));
	} else if (fishG.stage === 'wait') {
		fishReset();
		$scene.removeClass("fish-wait");
		$btn.text(L['fishCast']);
		fishSay($state, L['fishEarly']);
	} else if (fishG.stage === 'bite') {
		clearTimeout(fishG.timer);
		fishG.stage = 'reel';
		$btn.prop('disabled', true);
		$.post("/event/fishing/catch", { spot: fishG.spot }, function (res) {
			var g = res.got, tags = [];
			fishReset();
			if (res.error) {
				fishSay($state, "");
				if ($panel.is(":visible")) fishRender($panel, st);
				return fail(res.error);
			}
			if (st.rank && (!st.rank[g.i] || g.size > st.rank[g.i].size)) st.rank[g.i] = { size: g.size, nick: myNickname() }; // 이번 주 1등이면 순위에 바로 (서버는 다음에 열 때 새로 셈)
			if (g.isNew) tags.push(L['fishNew']);
			if (g.sp) tags.push(L['fishBigGot']);
			else if (g.record) tags.push(L['fishRecord']);
			fishG.last = g;
			fishG.msg = L['fishGot'].replace("{V1}", L['fishName_' + st.fish[g.i].id]).replace("{V2}", fishCm(g.size)) + (tags.length ? "  " + tags.join(" ") : "");
			if ($panel.is(":visible")) fishRender($panel, $.extend(st, res));
		});
	}
}
// ===== 2028 봄 소풍 보물찾기 (major.js /event/picnic/*) =====
// 숲 지도 3×3 칸(덤불·바위·나무 구멍)을 누르면 찾기 기회 1번으로 보물 1개 (어떤 보물인지·황금인지는 서버가 정함, 곳마다 나오는 보물이 다름).
// 찾은 칸에는 찾은 보물이 놓이고(다시 눌러도 됨), 9칸을 다 찾으면 새 숲. 칸 기록은 창에만 있음(저장 안 함). 보물·숲 그림은 코드(SVG)로 그림
var PICNIC_EVENT_ID = "kkn_28picnic";
var picG = { found: {}, last: null, lastCell: -1, msg: "", busy: false };

EVENT_PANELS[PICNIC_EVENT_ID] = { title: 'picTitle', draw: drawPicnicPanel };

function drawPicnicPanel($panel) {
	$.get("/event/picnic/status", function (st) { picRender($panel, st || {}); });
}
// 보물 그림 (회색 = 아직 못 찾음. 황금은 CSS .pic-gold로 색만 바꿈)
function picSVG(i, on) {
	function c(col) { return on ? col : "#C3CAD1"; }
	var s = "<svg viewBox='0 0 40 24'>";

	if (i === 0) s += "<ellipse cx='20' cy='14.5' rx='6' ry='7' fill='" + c("#C08040") + "'/><path d='M13,11 a7,5 0 0,1 14,0 Z' fill='" + c("#6E4A2A") + "'/>"
		+ "<rect x='19.3' y='3' width='1.4' height='4' fill='" + c("#6E4A2A") + "'/>"; // 도토리
	else if (i === 1) s += "<path d='M20,11 Q22,18 18,23' stroke='" + c("#3E8E3A") + "' stroke-width='1.3' fill='none'/>"
		+ "<circle cx='16.5' cy='7' r='4' fill='" + c("#4CAF50") + "'/><circle cx='23.5' cy='7' r='4' fill='" + c("#4CAF50") + "'/>"
		+ "<circle cx='16.5' cy='13.5' r='4' fill='" + c("#4CAF50") + "'/><circle cx='23.5' cy='13.5' r='4' fill='" + c("#4CAF50") + "'/>"
		+ "<circle cx='20' cy='10.2' r='1.5' fill='" + c("#2E7D32") + "'/>"; // 네잎클로버
	else if (i === 2) s += "<ellipse cx='20' cy='12' rx='6' ry='9.5' fill='" + c("#8B5A2B") + "'/>"
		+ "<path d='M15,6 L25,18 M25,6 L15,18 M14.5,12 L25.5,12' stroke='" + c("#5E3A1A") + "' stroke-width='0.9'/>"; // 솔방울
	else if (i === 3) s += "<circle cx='20' cy='13.5' r='8' fill='" + c("#E53935") + "'/><circle cx='20' cy='5.5' r='3.6' fill='" + c("#2B2B2B") + "'/>"
		+ "<path d='M20,6 L20,21.5' stroke='" + c("#2B2B2B") + "' stroke-width='1'/>"
		+ "<circle cx='16.2' cy='10.5' r='1.6' fill='" + c("#2B2B2B") + "'/><circle cx='23.8' cy='10.5' r='1.6' fill='" + c("#2B2B2B") + "'/>"
		+ "<circle cx='16.2' cy='16.5' r='1.6' fill='" + c("#2B2B2B") + "'/><circle cx='23.8' cy='16.5' r='1.6' fill='" + c("#2B2B2B") + "'/>"; // 무당벌레
	else if (i === 4) s += "<ellipse cx='20' cy='14' rx='11' ry='7' fill='" + c("#9EA7AE") + "'/><ellipse cx='16' cy='11' rx='4' ry='2' fill='" + c("#C7CED3") + "'/>"; // 조약돌
	else s += "<path d='M9,21 Q13,6 31,3 Q25,15 9,21 Z' fill='" + c("#F4F4F4") + "' stroke='" + c("#A9B7BF") + "' stroke-width='0.8'/>"
		+ "<path d='M9,21 L29,4.5' stroke='" + c("#8FA1AB") + "' stroke-width='0.9'/>"; // 깃털
	return s + "</svg>";
}
// 숲 지도 칸 그림: 0 덤불, 1 바위, 2 나무 구멍
function picPlaceSVG(kind) {
	var s = "<svg viewBox='0 0 40 30'>";

	if (kind === 0) s += "<circle cx='12' cy='19' r='8' fill='#4E9F3D'/><circle cx='28' cy='19' r='8' fill='#4E9F3D'/><circle cx='20' cy='14' r='10' fill='#5DB34A'/>"
		+ "<rect x='5' y='21' width='30' height='6' rx='3' fill='#4E9F3D'/><circle cx='15' cy='12' r='1.3' fill='#E8F5D8'/><circle cx='25' cy='17' r='1.3' fill='#E8F5D8'/>";
	else if (kind === 1) s += "<path d='M5,27 L9,15 L18,9 L29,12 L35,27 Z' fill='#9EA3A8'/><path d='M9,15 L18,9 L22,14 L14,18 Z' fill='#BFC4C8'/>"
		+ "<path d='M5,27 L35,27' stroke='#6F9A4E' stroke-width='2'/>";
	else s += "<rect x='11' y='1' width='18' height='29' rx='3' fill='#8B5E3C'/><path d='M11,6 Q14,8 11,10 M29,12 Q26,14 29,16 M13,24 Q16,26 13,28' stroke='#6E4A2E' stroke-width='1' fill='none'/>"
		+ "<ellipse cx='20' cy='15' rx='5' ry='6.5' fill='#3B2615'/>";
	return s + "</svg>";
}
function picOpt() {
	return {
		name: 'picnic', key: 'pic', list: picG.items, icon: picSVG, draw: picRender,
		extra: function (st, i) { return st.sp & (1 << i) ? " ✨" : ""; }
	};
}
function picRender($panel, st) {
	var $wrap = $("<div>").addClass("pic-panel");
	var $map = $("<div>").addClass("pic-map");
	var $legend = $("<div>").addClass("pic-legend");
	var $state = $("<div>").addClass("pic-state");

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	picG.items = st.items;
	if (Object.keys(picG.found).length >= st.map.length) picG.found = {}; // 9칸을 다 찾음 → 새 숲
	st.map.forEach(function (kind, k) {
		var f = picG.found[k];
		var $c = $("<div>").addClass("pic-cell" + (f ? " pic-done" : "") + (k === picG.lastCell ? " pic-new" : "")).attr('title', L['picPlace' + kind]).html(picPlaceSVG(kind));

		if (f) $c.append($("<div>").addClass("pic-found" + (f.sp ? " pic-gold" : "")).html(picSVG(f.i, true)));
		$c.on('click', function () { picSearch($panel, st, k, $c, $state); });
		$map.append($c);
	});
	picG.lastCell = -1;
	// 곳마다 나오는 보물 (휴대폰은 마우스를 올릴 수 없어서 지도 밑에 늘 보여 줌)
	st.places.forEach(function (items, kind) {
		var $icons = $("<div>").addClass("pic-legend-icons");
		items.forEach(function (i) { $icons.append($("<div>").html(picSVG(i, !!(st.seen & (1 << i))))); });
		$legend.append($("<div>").append($("<div>").addClass("pic-legend-name").text(L['picPlace' + kind]), $icons));
	});
	if (picG.last) $state.append($("<div>").addClass("pic-last-icon" + (picG.last.sp ? " pic-gold" : "")).html(picSVG(picG.last.i, true)), $("<div>").text(picG.msg));
	else $state.text(st.res < 1 ? L['picNoChance'] : (picG.msg || L['picPick']));
	$wrap.append(
		$("<div>").addClass("pic-head").append($("<div>").addClass("pic-chance").text(L['picChance'].replace("{V1}", commify(st.res)))),
		$map, $legend, $state,
		$("<div>").addClass("pic-sub").text(L['picDex']), dexGrid($panel, st, picOpt()),
		dexStages($panel, st, picOpt()),
		$("<div>").addClass("sports-help").text(L['picHelp'])
	);
}
function picSearch($panel, st, k, $c, $state) {
	var t0 = Date.now();

	if (picG.busy) return;
	if (st.res < 1) {
		picG.last = null;
		picG.msg = L['picNoChance'];
		$state.text(picG.msg);
		return;
	}
	picG.busy = true;
	picG.last = null;
	$c.addClass("pic-shake");
	$state.text(L['picSearching']);
	$.post("/event/picnic/catch", { spot: k }, function (res) {
		setTimeout(function () { // 덤불을 뒤지는 동안 조금 흔들리게
			var g = res.got, tags = [];

			picG.busy = false;
			if (res.error) {
				picG.msg = "";
				if ($panel.is(":visible")) picRender($panel, st);
				return fail(res.error);
			}
			picG.found[k] = { i: g.i, sp: g.sp };
			picG.lastCell = k;
			picG.last = g;
			if (g.isNew) tags.push(L['picNew']);
			if (g.sp) tags.push(L['picGold']);
			picG.msg = L['picGot'].replace("{V1}", L['picName_' + st.items[g.i].id]) + (tags.length ? "  " + tags.join(" ") : "");
			if ($panel.is(":visible")) picRender($panel, $.extend(st, res));
		}, Math.max(0, 450 - (Date.now() - t0)));
	}).fail(function () {
		picG.busy = false;
		$c.removeClass("pic-shake");
		$state.text("");
	});
}
// ===== 2027 한글날: 우리말 큰사전, 말모이 (major.js /event/malmoi/*) =====
// 쪽지는 한국어 놀이가 끝날 때 게임 서버가 줌(room.js giveMalmoiNotes). 창에는 사전 14쪽(ㄱ~ㅎ): 쪽마다 쪽지가 다 모이면 엮임(붉은 책갈피).
// 안 엮인 쪽을 누르면 남는 쪽지 TRADE장(가장 많이 남는 쪽에서)으로 그 쪽 쪽지 1장. 안내 글(한국어)에 외래어를 쓰지 않음
var MALMOI_EVENT_ID = "kkn_27malmoi";

EVENT_PANELS[MALMOI_EVENT_ID] = { title: 'malTitle', draw: drawMalmoiPanel };

function drawMalmoiPanel($panel) {
	$.get("/event/malmoi/status", function (st) { malRender($panel, st || {}); });
}
function malOpt() {
	return { name: 'malmoi', key: 'mal', draw: malRender, reach: function (st, sg) { return st.pages >= sg.pages; } };
}
// 남는 쪽지가 가장 많은 쪽 (같으면 앞 번호, to는 빼고). TRADE장이 안 되면 -1 (major.js malmoiSpareFrom과 같은 규칙)
function malSpareFrom(st, to) {
	var best = -1;

	st.need.forEach(function (need, i) {
		if (i !== to && st.n[i] - need >= st.trade && (best < 0 || st.n[i] - need > st.n[best] - st.need[best])) best = i;
	});
	return best;
}
function malRender($panel, st) {
	var $wrap = $("<div>").addClass("mal-panel");
	var $book = $("<div>").addClass("mal-book");
	var spare = 0, canTrade = false;

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	st.jamo.forEach(function (j, i) {
		var have = st.n[i], need = st.need[i], full = have >= need;
		var from = full ? -1 : malSpareFrom(st, i);
		var pct = Math.min(100, Math.round(have / need * 100));
		var $p = $("<div>").addClass("mal-page" + (full ? " mal-full" : "") + (from >= 0 ? " mal-can" : ""))
			.css('background-image', full ? "" : "linear-gradient(to top, rgba(139, 90, 43, 0.22) " + pct + "%, transparent " + pct + "%)")
			.append($("<div>").addClass("mal-jamo").text(j), $("<div>").addClass("mal-count").text(Math.min(have, need) + "/" + need));

		if (full && have > need) $p.append($("<div>").addClass("mal-extra").text("+" + (have - need)));
		if (full) spare += have - need;
		if (from >= 0) {
			canTrade = true;
			$p.on('click', function () {
				showConfirm(L['malTradeAsk'].replace("{V1}", st.jamo[from]).replace("{V2}", st.trade).replace("{V3}", j), function (ok) {
					if (!ok) return;
					$.post("/event/malmoi/trade", { to: i }, function (res) {
						if (res.error) return fail(res.error);
						showAlert(L['malTraded'].replace("{V1}", st.jamo[res.traded.to]));
						if ($panel.is(":visible")) malRender($panel, $.extend(st, res));
					});
				});
			});
		}
		$book.append($p);
	});
	$wrap.append(
		$("<div>").addClass("mal-head").append(
			$("<div>").addClass("mal-chip").text(L['malPages'].replace("{V1}", st.pages).replace("{V2}", st.jamo.length)),
			$("<div>").addClass("mal-spare").text(L['malSpare'].replace("{V1}", spare))),
		$book,
		$("<div>").addClass("mal-state").text(st.pages >= st.jamo.length ? L['malDone'] : canTrade ? L['malTradeHint'].replace("{V1}", st.trade) : L['malHint']),
		dexStages($panel, st, malOpt()),
		$("<div>").addClass("sports-help").text(L['malHelp'])
	);
}
// ===== 2028 한글날: 잠든 낱말 깨우기 (major.js /event/wakeword/*) =====
// 점수와 깨운 낱말은 한국어 낱말 놀이가 끝날 때 게임 서버가 기록함(room.js giveWakeWords). 창에는 어두운 서고에 내가 깨운 낱말이 빛남
// (최근 것부터, 점수가 높을수록 크고 밝게). 안내 글(한국어)에 외래어를 쓰지 않음
var WAKEWORD_EVENT_ID = "kkn_28wakeword";

EVENT_PANELS[WAKEWORD_EVENT_ID] = { title: 'wakeTitle', draw: drawWakePanel };

function drawWakePanel($panel) {
	$.get("/event/wakeword/status", function (st) { wakeRender($panel, st || {}); });
}
function wakeRender($panel, st) {
	var $wrap = $("<div>").addClass("wake-panel");
	var $shelf = $("<div>").addClass("wake-shelf");
	var next = null;

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	st.stages.forEach(function (sg) { if (next === null && st.score < sg.score) next = sg.score; });
	if (!st.words.length) $shelf.append($("<div>").addClass("wake-empty").text(L['wakeEmpty']));
	st.words.forEach(function (x, i) {
		var lv = Math.min(10, x.p) / 10; // 한글날엔 20점까지라 10에서 자름

		$shelf.append($("<div>").addClass("wake-word").attr('title', "+" + x.p).text(x.w).css({
			'font-size': Math.round(12 + lv * 8) + "px",
			'color': "rgba(255, 214, 120, " + (0.5 + lv * 0.5).toFixed(2) + ")",
			'text-shadow': "0 0 " + Math.round(3 + lv * 9) + "px rgba(255, 180, 60, " + (0.3 + lv * 0.6).toFixed(2) + ")",
			'animation-delay': (-(i * 0.37 % 3)).toFixed(2) + "s"
		}));
	});
	if (st.count > st.words.length) $shelf.append($("<div>").addClass("wake-more").text(L['wakeMore'].replace("{V1}", st.count - st.words.length)));
	$wrap.append(
		$("<div>").addClass("wake-head").append(
			$("<div>").addClass("wake-chip").text(L['wakeScore'].replace("{V1}", st.score)),
			$("<div>").addClass("wake-count").text(L['wakeCount'].replace("{V1}", st.count))),
		$shelf,
		$("<div>").addClass("wake-state").text(next === null ? L['wakeDone'] : L['wakeNext'].replace("{V1}", next - st.score)),
		dexStages($panel, st, { name: 'wakeword', key: 'wake', draw: wakeRender, reach: function (st, sg) { return st.score >= sg.score; } }),
		$("<div>").addClass("sports-help").text(L['wakeHelp'])
	);
}
// ===== 2027 끄투엔 2주년: 함께 찍은 사진 + 모레미 오락실 (major.js /event/photo/*, /event/arcade/*) =====
// 이벤트 행 하나에 두 이벤트라 창 위에 탭 두 개. 고른 탭은 창을 다시 열어도 남김
var ANNIV2_EVENT_ID = "kkn_2nd";
var an2Tab = 'photo';

EVENT_PANELS[ANNIV2_EVENT_ID] = { title: 'an2Title', draw: drawAnniv2Panel };

function drawAnniv2Panel($panel) {
	var $tabs = $("<div>").addClass("an2-tabs");
	var $body = $("<div>").addClass("an2-body");

	[['photo', 'photoTab'], ['arcade', 'arcTab']].forEach(function (t) {
		$tabs.append($("<div>").addClass("an2-tab" + (an2Tab === t[0] ? " an2-tab-on" : "")).text(L[t[1]]).on('click', function () {
			if (an2Tab === t[0]) return;
			an2Tab = t[0];
			drawAnniv2Panel($panel);
		}));
	});
	if (typeof arcStop === 'function') arcStop();
	$panel.empty().append($tabs, $body);
	if (an2Tab === 'photo') $.get("/event/photo/status", function (st) { photoRender($body, st || {}); });
	else $.get("/event/arcade/status", function (st) { arcRender($body, st || {}); });
}
// 함께 찍은 사진: 사진첩(최근 것부터, 그때 상대의 모레미·별명·날짜) + 단계
function photoRender($panel, st) {
	var $wrap = $("<div>").addClass("photo-panel");
	var $album = $("<div>").addClass("photo-album");
	var next = null;

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	st.stages.forEach(function (sg) { if (next === null && st.photos < sg.photos) next = sg.photos; });
	if (!st.list.length) $album.append($("<div>").addClass("photo-empty").text(L['photoEmpty']));
	st.list.forEach(function (p, i) {
		var $pic = $("<div>").addClass("moremi photo-pic");
		var $nick = $("<div>").addClass("photo-nick").text(p.nick);
		var d = new Date(p.at + 9 * 3600000); // 날짜는 한국 시각으로

		renderMoremi($pic, p.look);
		addonNickname($nick, { equip: p.look });
		$album.append($("<div>").addClass("photo-card").css('transform', "rotate(" + [-3, 2, -1, 3, -2, 1][i % 6] + "deg)")
			.append($pic, $nick, $("<div>").addClass("photo-date").text((d.getUTCMonth() + 1) + "." + d.getUTCDate())));
	});
	if (st.photos > st.list.length) $album.append($("<div>").addClass("photo-more").text(L['photoMore'].replace("{V1}", st.photos - st.list.length)));
	$wrap.append(
		$("<div>").addClass("photo-head").append($("<div>").addClass("photo-chip").text(L['photoCount'].replace("{V1}", st.photos))),
		$album,
		$("<div>").addClass("photo-state").text(next === null ? L['photoDone'] : L['photoNext'].replace("{V1}", next - st.photos)),
		dexStages($panel, st, {
			name: 'photo', key: 'photo', draw: photoRender,
			reach: function (st, sg) { return st.photos >= sg.photos; },
			label: function (sg) { return L['photoStage'].replace("{V1}", sg.photos); }
		}),
		$("<div>").addClass("sports-help").text(L['photoHelp'])
	);
}
// 모레미 오락실: 코인 1개로 오락기 한 판. 게임은 ArcadeSim(arcade_sim.js, 서버와 같은 코드)을 1초에 TPS번 돌리고, 입력이 바뀐 틱만 기록해
// 끝날 때 서버로 보냄 (서버가 같은 씨앗값으로 다시 돌려 점수를 정함). 창을 닫거나 탭을 바꾸거나 페이지를 떠나면 그 판은 그때 점수로 끝남
var ARC_COIN = "arcade_coin";
var ARC_KEYS = { 37: 'L', 65: 'L', 39: 'R', 68: 'R', 38: 'U', 87: 'U', 40: 'D', 83: 'D', 32: 'A', 90: 'A' };
var ARC_SIZE = [[450, 340], [240, 320], [320, 160]]; // 오락기마다 그림판 크기(px). 판정 단위(ArcadeSim.UNIT)를 1px로 그림 (뱀은 1칸 가로 30px·세로 20px)
var ARC_CELL = [30, 20];
var ARC_PAD = [['L', 'U', 'D', 'R'], ['L', 'A', 'R'], ['A']]; // 휴대폰 단추
var ARC_PAD_TEXT = { L: "◀", R: "▶", U: "▲", D: "▼", A: "●" };
var ARC_FONT = "bold 13px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
var arcG = null; // 지금 하는 판 (없으면 null)
// 소리는 사용자가 고른 팩과 상관없이 레트로 팩 것: 판 하는 동안 배경음악, 점수를 얻을 때(st.ding이 늘 때) mission, 판이 끝날 때 timeout
var ARC_SND = { arcBGM: "JaqwiFastBGM.mp3", arcScore: "mission.mp3", arcFail: "timeout.mp3" };
var arcMoremi = null; // 모레미 달리기 주인공 그림 (픽셀레미를 쓴 모레미, 24px)

function arcSounds(cb) {
	var keys = Object.keys(ARC_SND).filter(function (k) { return !$sound[k]; }), left = keys.length;

	if (!left) return cb && cb();
	keys.forEach(function (k) {
		getAudio(k, "/media/kkutu/레트로/" + ARC_SND[k], function () { if (!--left && cb) cb(); });
	});
}
// 몸·기본 눈·기본 입·픽셀레미(head/pixelemi)를 120px에 겹친 뒤 5×5칸씩 한 점으로 줄여 24px 도트 그림으로 만듦 (픽셀레미의 10px 계단이 2px로 딱 맞음).
// 한 점은 반 넘게 비었으면 투명, 눈·입처럼 어두운 점이 3할 넘으면 그 어두운 색, 아니면 나머지 색의 평균 (평균만 내면 눈이 회색으로 뭉개짐)
function arcSprite() {
	var parts, left;

	if (arcMoremi) return arcMoremi.ready ? arcMoremi.cv : null;
	arcMoremi = { cv: document.createElement('canvas'), ready: false };
	parts = ["body.png", "eye/def.png", "mouth/def.png", "head/pixelemi.png"].map(function (p) {
		var img = new Image();

		img.src = "/img/kkutu/moremi/" + p;
		return img;
	});
	left = parts.length;
	parts.forEach(function (img) {
		img.onload = img.onerror = function () {
			var big = document.createElement('canvas'), bx, cv = arcMoremi.cv, cx, src, out, x, y, i, j, p, n, c, dk, lt;

			if (--left) return;
			big.width = big.height = 120;
			bx = big.getContext('2d');
			parts.forEach(function (im) { if (im.naturalWidth) bx.drawImage(im, 0, 0, 120, 120); });
			cv.width = cv.height = 24;
			cx = cv.getContext('2d');
			try { src = bx.getImageData(0, 0, 120, 120).data; } catch (e) { return; }
			out = cx.createImageData(24, 24);
			for (y = 0; y < 24; y++) for (x = 0; x < 24; x++) {
				n = 0;
				dk = [0, 0, 0, 0];
				lt = [0, 0, 0, 0];
				for (j = 0; j < 5; j++) for (i = 0; i < 5; i++) {
					p = ((y * 5 + j) * 120 + x * 5 + i) * 4;
					if (src[p + 3] < 128) continue;
					n++;
					c = src[p] * 3 + src[p + 1] * 6 + src[p + 2] < 900 ? dk : lt; // 밝기 90 아래 = 어두운 점
					c[0] += src[p]; c[1] += src[p + 1]; c[2] += src[p + 2]; c[3]++;
				}
				if (n < 13) continue;
				c = dk[3] * 10 >= n * 3 ? dk : lt;
				p = (y * 24 + x) * 4;
				out.data[p] = c[0] / c[3]; out.data[p + 1] = c[1] / c[3]; out.data[p + 2] = c[2] / c[3]; out.data[p + 3] = 255;
			}
			cx.putImageData(out, 0, 0);
			arcMoremi.ready = true;
			$(".arc-preview-g2").each(function () { arcPreview(this, 2); });
		};
	});
	return null;
}

function arcRender($panel, st) {
	var $wrap = $("<div>").addClass("arc-panel");
	var $list = $("<div>").addClass("arc-machines");
	var coins;

	$panel.empty().append($wrap);
	if (st.error || !st.active) {
		$wrap.append($("<div>").addClass("exc-list-empty").text(st.error ? L['error_' + st.error] : L['excNoOffers']));
		return;
	}
	arcSounds();
	arcSprite();
	coins = st.coins + st.bought;
	st.games.forEach(function (id, g) {
		var $goals = $("<div>").addClass("arc-goals");
		var $cv = $("<canvas>").addClass("arc-preview arc-preview-g" + g).attr({ width: ARC_SIZE[g][0], height: ARC_SIZE[g][1] });

		st.stages.forEach(function (sg) {
			if (sg.game !== g) return;
			$goals.append($("<div>").addClass("arc-goal" + (st.best[g] >= sg.score ? " arc-goal-on" : "")).text((st.best[g] >= sg.score ? "✔ " : "") + L['arcGoal'].replace("{V1}", sg.score)));
		});
		arcPreview($cv[0], g);
		$list.append($("<div>").addClass("arc-machine").append(
			$("<div>").addClass("arc-name").text(L['arcGame' + g]),
			$("<div>").addClass("arc-preview-wrap").append($cv),
			$("<div>").addClass("arc-desc").text(L['arcDesc' + g]),
			$("<div>").addClass("arc-best").text(L['arcBest'].replace("{V1}", st.best[g])),
			$goals,
			$("<button>").addClass("sports-btn arc-start").text(L['arcPlay']).prop('disabled', coins < 1).on('click', function () { arcStart($panel, st, g); })
		));
	});
	$wrap.append(
		$("<div>").addClass("arc-head").append(
			$("<div>").addClass("arc-chip").text(L['arcCoins'].replace("{V1}", st.coins)),
			$("<div>").addClass("arc-chip arc-chip-box").text(L['arcBoxCoins'].replace("{V1}", st.bought)),
			$("<button>").addClass("sports-btn arc-buy").text(L['arcBuy'].replace("{V1}", commify(st.cost))).on('click', function () { arcBuy($panel, st); })),
		$list,
		$("<div>").addClass("arc-state").text(coins < 1 ? L['arcNoCoin'] : L['arcHint']),
		dexStages($panel, st, {
			name: 'arcade', key: 'arc', draw: arcRender,
			reach: function (st, sg) { return st.best[sg.game] >= sg.score; },
			label: function (sg) { return L['arcStage'].replace("{V1}", L['arcGame' + sg.game]).replace("{V2}", sg.score); }
		}),
		$("<div>").addClass("sports-help").text(L['arcHelp'])
	);
}
// 오락기 카드의 작은 화면: 정해진 씨앗값으로 조금 돌린 장면
function arcPreview(cv, g) {
	var s = ArcadeSim.init(g, 20271114), i;

	for (i = 0; i < [0, 0, 100][g]; i++) ArcadeSim.step(s, 0);
	arcDraw(cv.getContext('2d'), s);
}
// 코인 사기: 상점과 같은 /buy (이벤트 동안만 값이 있음)
function arcBuy($panel, st) {
	var my = $data.users[$data.id];

	if (!my || my.money < st.cost) return showAlert(L['notEnoughMoney']);
	showConfirm(L['arcBuyAsk'].replace("{V1}", commify(st.cost)).replace("{V2}", commify(my.money)), function (ok) {
		if (!ok) return;
		$.post("/buy/" + ARC_COIN, function (res) {
			if (res.error) return fail(res.error);
			if (res.result !== 200) return showAlert(L['notEnoughMoney']);
			my.money = res.money;
			my.box = $data.box = res.box;
			updateMe();
			send('refresh'); // 게임 서버가 가진 가방도 새로 읽게
			if ($panel.is(":visible")) $.get("/event/arcade/status", function (s2) { arcRender($panel, s2 || {}); });
		});
	});
}
function arcStart($panel, st, g) {
	if (arcG) return;
	$.post("/event/arcade/start", { game: g }, function (res) {
		if (res.error) return fail(res.error);
		if (res.box) {
			$data.box = res.box;
			if ($data.users[$data.id]) $data.users[$data.id].box = res.box;
			send('refresh');
		}
		$.extend(st, res);
		arcBegin($panel, st, res.play);
	});
}
function arcBegin($panel, st, play) {
	var g = play.game;
	var $cv = $("<canvas>").addClass("arc-screen").attr({ width: ARC_SIZE[g][0], height: ARC_SIZE[g][1] });
	var $pad = $("<div>").addClass("arc-pad");
	var $box = $("<div>").addClass("arc-play arc-g" + g);
	var G = {
		$panel: $panel, st: st, play: play, sim: ArcadeSim.init(g, play.seed), log: [], last: -1, keys: {}, touch: {}, tap: 0,
		acc: 0, t: performance.now(), $cv: $cv, ctx: $cv[0].getContext('2d'), $hud: $("<div>").addClass("arc-hud"), hud: "", $box: $box,
		ding: 0, bgm: $data.bgm && $data.bgm.key // 끝나면 돌려놓을 배경음악
	};

	ARC_PAD[g].forEach(function (k) {
		$pad.append($("<div>").addClass("arc-btn arc-btn-" + k).text(ARC_PAD_TEXT[k]).on('pointerdown', function (e) {
			e.preventDefault();
			G.touch[k] = true;
			G.tap |= ArcadeSim.BITS[k];
			try { this.setPointerCapture(e.originalEvent.pointerId); } catch (x) { }
		}).on('pointerup pointercancel lostpointercapture', function () { G.touch[k] = false; }));
	});
	$box.append($("<div>").addClass("arc-name").text(L['arcGame' + g]), G.$hud, $("<div>").addClass("arc-screen-wrap").append($cv), $pad,
		$("<div>").addClass("arc-keys").text(L['arcKeys' + g]),
		$("<button>").addClass("sports-btn arc-quit").text(L['arcQuit']).on('click', function () { arcEnd(G); }));
	$panel.empty().append($("<div>").addClass("arc-panel").append($box));
	if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // 채팅 입력칸이 방향키를 먹지 않게
	$(document).on('keydown.arc', function (e) {
		var k = ARC_KEYS[e.which];

		if (!k || $(e.target).is("input, textarea, select, [contenteditable]")) return;
		e.preventDefault();
		if (!G.keys[k]) G.tap |= ArcadeSim.BITS[k];
		G.keys[k] = true;
	}).on('keyup.arc', function (e) {
		var k = ARC_KEYS[e.which];

		if (k) G.keys[k] = false;
	});
	$(window).on('blur.arc', function () { G.keys = {}; G.touch = {}; }).on('pagehide.arc', function () { arcBeacon(G); });
	arcG = G;
	arcSounds(function () { if (arcG === G) playBGM("arcBGM"); });
	G.raf = requestAnimationFrame(function () { arcFrame(G); });
}
// 누르고 있는 것 + 지난 틱 뒤에 잠깐 눌렀다 뗀 것 (한 틱보다 짧게 눌러도 놓치지 않게)
function arcBits(G) {
	var b = G.tap, k = G.keys, t = G.touch, B = ArcadeSim.BITS;

	if (k.L || t.L) b |= B.L;
	if (k.R || t.R) b |= B.R;
	if (k.U || t.U) b |= B.U;
	if (k.D || t.D) b |= B.D;
	if (k.A || t.A) b |= B.A;
	return b;
}
function arcFrame(G) {
	var now = performance.now(), dt = 1000 / ArcadeSim.TPS, b, hud;

	if (arcG !== G) return;
	if (!G.$cv.is(":visible")) return arcEnd(G); // 창을 닫았거나 탭을 바꿈, 게임이 시작됨
	G.acc += Math.min(200, now - G.t); // 페이지가 멈췄던 시간은 건너뜀 (서버는 실제 시간보다 빨리 돈 판만 막음)
	G.t = now;
	while (G.acc >= dt && !G.sim.over) {
		G.acc -= dt;
		b = arcBits(G);
		G.tap = 0;
		if (b !== G.last) {
			G.log.push(G.sim.tick, b);
			G.last = b;
		}
		ArcadeSim.step(G.sim, b);
	}
	if (G.sim.ding !== G.ding) {
		G.ding = G.sim.ding;
		if ($sound.arcScore) playSound("arcScore");
	}
	arcDraw(G.ctx, G.sim);
	hud = arcHud(G.sim);
	if (hud !== G.hud) G.$hud.html(G.hud = hud);
	if (G.sim.over) return arcEnd(G);
	G.raf = requestAnimationFrame(function () { arcFrame(G); });
}
// 화면 위 글줄 (HTML, 글자는 모두 고정 문구·숫자·자모라 그대로 넣음)
function arcHud(s) {
	var sc = L['arcScore'].replace("{V1}", s.score);

	if (s.game === 0) return "<div>" + sc + " · " + L['arcCombo'].replace("{V1}", s.combo) + "</div><div class='arc-word'>"
		+ L['arcWord'].replace("{V1}", s.word).replace("{V2}", ArcadeSim.heads(s.word).join("·")) + "</div>";
	if (s.game === 1) return "<div>" + sc + " · " + L['arcLevel'].replace("{V1}", s.level) + "</div><div class='arc-word'>"
		+ (s.tray.length ? s.tray.join(" ") : "&nbsp;") + "</div>";
	return "<div>" + sc + "</div>";
}
function arcEnd(G) {
	var tries = 0, body;

	if (G.ended) return;
	G.ended = true;
	cancelAnimationFrame(G.raf);
	$(document).off('.arc');
	$(window).off('.arc');
	if (arcG === G) arcG = null;
	G.$box.addClass("arc-done");
	if (G.sim.over && $sound.arcFail) playSound("arcFail");
	if ($data.bgm && $data.bgm.key === "arcBGM") {
		if (G.bgm && !($data.room && $data.room.gaming)) playBGM(G.bgm);
		else stopBGM();
	}
	body = { id: G.play.id, ticks: Math.max(1, G.sim.tick), log: G.log.join("_") };
	(function post() {
		$.post("/event/arcade/finish", body, function (res) {
			if (res && res.error === 479 && tries++ < 10) return setTimeout(post, 500);
			arcResult(G, res || { error: 500 });
		}).fail(function () {
			if (tries++ < 5) setTimeout(post, 1000);
			else arcResult(G, { error: 500 });
		});
	})();
}
// 페이지를 떠날 때: 기다릴 수 없으니 sendBeacon으로 끝내기만 보냄
function arcBeacon(G) {
	if (G.ended || !navigator.sendBeacon) return;
	G.ended = true;
	navigator.sendBeacon("/event/arcade/finish", new Blob([$.param({ id: G.play.id, ticks: Math.max(1, G.sim.tick), log: G.log.join("_") })], { type: "application/x-www-form-urlencoded" }));
}
// 다른 탭으로 바꾸거나 창을 다시 그릴 때 (drawAnniv2Panel)
function arcStop() {
	if (arcG) arcEnd(arcG);
}
function arcResult(G, res) {
	var g = G.play.game, st = G.st, $ov = $("<div>").addClass("arc-over");
	var record = !res.error && res.score > 0 && res.score > (st.best[g] || 0);

	if (!document.body.contains(G.$box[0])) return;
	if (res.error) $ov.append($("<div>").addClass("arc-over-msg").text(L['error_' + res.error] || L['error_500']));
	else {
		st.best[g] = res.best;
		$ov.append($("<div>").addClass("arc-over-score").text(L['arcResult'].replace("{V1}", res.score)),
			$("<div>").addClass("arc-over-best" + (record ? " arc-over-rec" : "")).text(record ? L['arcRecord'] : L['arcBest'].replace("{V1}", res.best)));
		if (res.rejected) $ov.append($("<div>").addClass("arc-over-msg").text(L['arcRejected']));
	}
	$ov.append($("<div>").addClass("arc-over-btns").append(
		$("<button>").addClass("sports-btn").text(L['arcAgain']).prop('disabled', st.coins + st.bought < 1).on('click', function () { arcStart(G.$panel, st, g); }),
		$("<button>").addClass("sports-btn arc-back").text(L['arcBack']).on('click', function () {
			$.get("/event/arcade/status", function (s2) { arcRender(G.$panel, s2 || {}); });
		})));
	G.$box.find(".arc-screen-wrap").append($ov);
}
function arcDraw(ctx, s) {
	ctx.save();
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = ARC_FONT;
	[arcDrawSnake, arcDrawShoot, arcDrawRunner][s.game](ctx, s);
	ctx.restore();
}
function arcDrawSnake(ctx, s) {
	var CW = ARC_CELL[0], CH = ARC_CELL[1], K = ArcadeSim.SNAKE, x, y, i, b, h = s.body[0], ex;

	for (y = 0; y < K.H; y++) for (x = 0; x < K.W; x++) {
		ctx.fillStyle = (x + y) % 2 ? "#14263A" : "#112033";
		ctx.fillRect(x * CW, y * CH, CW, CH);
	}
	ctx.font = "bold 12px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
	s.foods.forEach(function (f) {
		ctx.fillStyle = "#F4E3B5";
		ctx.fillRect(f.x * CW + 1, f.y * CH + 1, CW - 2, CH - 2);
		ctx.fillStyle = "#C9B27A";
		ctx.fillRect(f.x * CW + 1, f.y * CH + CH - 3, CW - 2, 2);
		ctx.fillStyle = "#3A2A10";
		ctx.fillText(f.w, f.x * CW + CW / 2, f.y * CH + CH / 2);
	});
	ctx.font = ARC_FONT;
	for (i = s.body.length - 1; i >= 0; i--) {
		b = s.body[i];
		ctx.fillStyle = i === 0 ? "#8CE69A" : i % 2 ? "#4FBF63" : "#45AD58";
		ctx.fillRect(b[0] * CW + 1, b[1] * CH + 1, CW - 2, CH - 2);
	}
	// 눈: 머리가 가는 쪽으로
	ex = [[CW - 9, 4, CW - 9, CH - 7], [7, CH - 8, CW - 10, CH - 8], [6, 4, 6, CH - 7], [7, 4, CW - 10, 4]][s.dir];
	ctx.fillStyle = "#10301A";
	ctx.fillRect(h[0] * CW + ex[0], h[1] * CH + ex[1], 3, 3);
	ctx.fillRect(h[0] * CW + ex[2], h[1] * CH + ex[3], 3, 3);
	if (s.hit && s.tick - s.hit.tick < 12) {
		ctx.strokeStyle = s.hit.ok ? "#7CFF9A" : "#FF6B6B";
		ctx.lineWidth = 4;
		ctx.strokeRect(2, 2, K.W * CW - 4, K.H * CH - 4);
	}
	if (s.over) arcOver(ctx, K.W * CW, K.H * CH);
}
// 자모 쏘기: 벽돌·총알·대포 (대포 받침에 모음을 기다리는 자음을 씀)
function arcDrawShoot(ctx, s) {
	var U = ArcadeSim.UNIT, K = ArcadeSim.SHOOT, cw = K.CELL_W / U, ch = K.CELL_H / U, a;
	var colX = function (c) { return (K.CELL_LEFT + c * (K.CELL_W + K.CELL_GAP)) / U; }, gx = colX(s.col), gy = K.GUN_Y / U;

	ctx.fillStyle = "#11122E";
	ctx.fillRect(0, 0, K.W / U, K.H / U);
	ctx.fillStyle = "rgba(255, 255, 255, 0.06)"; // 대포가 노리는 칸
	ctx.fillRect(gx, 0, cw, K.LINE_Y / U);
	ctx.fillStyle = "rgba(255, 107, 107, 0.6)"; // 벽돌이 닿으면 끝나는 선
	ctx.fillRect(0, K.LINE_Y / U, K.W / U, 1);
	s.blocks.forEach(function (b) {
		var bx = colX(b.c), by = Math.round(b.y / U);

		if (by + ch <= 0) return;
		ctx.fillStyle = b.v ? "#E0894F" : "#3F8FD2";
		ctx.fillRect(bx, by, cw, ch);
		ctx.fillStyle = b.v ? "#F5B98F" : "#86BDEB";
		ctx.fillRect(bx, by, cw, 2);
		ctx.fillStyle = "#FFFFFF";
		ctx.fillText(b.v ? K.VOWEL[b.j] : K.CONSO[b.j], bx + cw / 2, by + ch / 2 + 1);
	});
	ctx.fillStyle = "#FFE36B";
	s.shots.forEach(function (sh) {
		ctx.fillRect(colX(sh.c) + (cw - K.SHOT_W / U) / 2, Math.round(sh.y / U), K.SHOT_W / U, K.SHOT_H / U);
	});
	ctx.fillStyle = "#E8E8F4";
	ctx.fillRect(gx + cw / 2 - 3, gy, 6, 8);
	ctx.fillRect(gx + 2, gy + 6, cw - 4, 12);
	if (s.cho >= 0) {
		ctx.fillStyle = "#1F5F99";
		ctx.font = "bold 11px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
		ctx.fillText(K.CONSO[s.cho] + "+", gx + cw / 2, gy + 13);
		ctx.font = ARC_FONT;
	}
	if (s.made && (a = s.tick - s.made.tick) < 36) {
		ctx.globalAlpha = 1 - a / 36;
		ctx.font = "bold 48px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
		ctx.fillStyle = "#FFE36B";
		ctx.fillText(s.made.ch, K.W / U / 2, 200 - a);
		ctx.globalAlpha = 1;
		ctx.font = ARC_FONT;
	}
	if (s.over) arcOver(ctx, K.W / U, K.H / U);
}
function arcDrawRunner(ctx, s) {
	var U = ArcadeSim.UNIT, K = ArcadeSim.RUNNER, gy = K.GROUND / U, off, x, py = s.py / U, a, spr = arcSprite();

	ctx.fillStyle = "#1B2442";
	ctx.fillRect(0, 0, K.W / U, K.H / U);
	ctx.fillStyle = "#2C375E";
	off = Math.floor(s.dist / U / 4) % 80; // 먼 산은 천천히
	for (x = -off; x < K.W / U; x += 80) ctx.fillRect(x, gy - 30, 50, 30);
	ctx.fillStyle = "#4A3A30";
	ctx.fillRect(0, gy, K.W / U, K.H / U - gy);
	ctx.fillStyle = "#6E5646";
	off = Math.floor(s.dist / U) % 16;
	for (x = -off; x < K.W / U; x += 16) ctx.fillRect(x, gy + 6, 8, 2);
	s.obs.forEach(function (o) {
		ctx.fillStyle = "#8A5A3C";
		ctx.fillRect(o.x / U, gy - o.h / U, o.w / U, o.h / U);
		ctx.fillStyle = "#B07A52";
		for (a = 4; a < o.h / U; a += 8) ctx.fillRect(o.x / U, gy - o.h / U + a, o.w / U, 2);
	});
	s.pieces.forEach(function (p) {
		ctx.fillStyle = "#F4E3B5";
		ctx.fillRect(p.x / U, p.y / U, K.PIECE / U, K.PIECE / U);
		ctx.fillStyle = "#3A2A10";
		ctx.font = "bold 10px 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
		ctx.fillText(p.ch, p.x / U + K.PIECE / U / 2, p.y / U + K.PIECE / U / 2 + 1);
		ctx.font = ARC_FONT;
	});
	// 모레미 (픽셀레미): 그림 24px 안의 몸이 x 2~22·y 4~24라, 판정 상자(PW×PH)의 가운데·바닥에 맞춤. 땅에서는 4틱마다 들썩
	x = K.PX / U;
	if (spr) ctx.drawImage(spr, Math.round(x + K.PW / U / 2 - 12), Math.round(py + K.PH / U - 24 - (s.ground && Math.floor(s.tick / 4) % 2 ? 1 : 0)));
	if (s.pick && (a = s.tick - s.pick.tick) < 20) {
		ctx.fillStyle = "#FFE36B";
		ctx.fillText("+20 " + s.pick.ch, x + K.PW / U / 2, py - 8 - a);
	}
	if (s.over) arcOver(ctx, K.W / U, K.H / U);
}
// 판이 끝난 화면: 어둡게
function arcOver(ctx, w, h) {
	ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
	ctx.fillRect(0, 0, w, h);
}
// 추석 이벤트: 달가루 위상 + 마일스톤 그리드
function drawMoonPanel() {
	var $panel = $("#event-moon-panel");

	$panel.empty();
	$.get("/event/moon-status", {}, function (res) {
		$panel.empty();
		if (!res || !res.active) {
			$panel.append($("<div>").addClass("exc-list-empty").html(L['excNoOffers']));
			return;
		}

		var progress = computeMoonPhase(res.amount, res.milestones);
		var $moonWrap = $("<div>").addClass("event-moon-wrap");
		var $moonCircle = $("<div>").addClass("event-moon-circle");
		// 0(그믐, 전부 어둡게 마스킹) ~ 1(보름, 마스킹 없음)
		var maskPath = buildMoonMaskPath(progress);
		// SVGElement.className은 이 jQuery 버전의 addClass()가 못 다루는 SVGAnimatedString(getter만 있음)이므로 attr("class", ...)로 설정
		var $moonMask = $(document.createElementNS("http://www.w3.org/2000/svg", "svg")).attr("class", "event-moon-mask").attr("viewBox", "0 0 100 100");
		var $moonMaskPath = $(document.createElementNS("http://www.w3.org/2000/svg", "path")).attr("d", maskPath);
		$moonMask.append($moonMaskPath);
		$moonWrap.append($moonCircle, $moonMask);

		var $amount = $("<div>").addClass("event-moon-amount").html(L['eventMoonAmount'] + ": " + commify(res.amount));
		$panel.append($moonWrap, $amount);

		if (!res.participated) {
			$panel.append($("<div>").addClass("event-moon-notice").html(L['eventMoonParticipateNotice']));
		}

		var $grid = $("<div>").addClass("event-moon-grid");
		res.milestones.forEach(function (m) {
			var $cell = $("<div>").addClass("event-moon-cell");
			if (m.unlocked && $data.shop[m.itemId]) {
				var gd = iGoods(m.itemId);
				$cell.append($("<div>").addClass("jt-image event-moon-cell-image").css('background-image', "url(" + gd.image + ")"));
				$cell.append($("<div>").addClass("event-moon-cell-name").html(gd.name));
				if (m.owned) {
					$cell.addClass("event-moon-cell-owned");
					$cell.append($("<div>").addClass("event-moon-cell-check").html("&#10003;"));
					$cell.append($("<div>").addClass("event-moon-cell-status").html(L['eventMoonClaimed']));
				} else if (res.participated) {
					var $btn = $("<button>").addClass("event-moon-claim-btn").html(L['eventMoonClaim']);
					$btn.on('click', function () { claimMilestone(m.tier); });
					$cell.append($btn);
				}
			} else {
				$cell.addClass("event-moon-cell-locked");
				$cell.append($("<div>").addClass("event-moon-cell-image event-moon-cell-question").html("?"));
				$cell.append($("<div>").addClass("event-moon-cell-name").html(L['eventMoonLocked']));
				$cell.append($("<div>").addClass("event-moon-cell-status").html(L['eventMoonLockedDescPrefix'] + commify(m.threshold) + L['eventMoonLockedDescSuffix']));
			}
			$grid.append($cell);
		});
		$panel.append($grid);
	});
}
function claimMilestone(tier) {
	$.post("/event/claim-milestone", { tier: tier }, function (res) {
		if (res.error) return fail(res.error);
		send('refresh');
		showAlert(L['obtained'] + '!');
		$data.box = res.box;
		queueObtain({ key: res.obtained, value: 1 });

		drawMyDress($data._avGroup);
		updateMe();
		drawMoonPanel();
	});
}

// ===== 1주년 이벤트 창: 파티(이벤트 1) / 별가루(이벤트 2-1) / 소원(이벤트 2-2) 탭 =====
// 교환소 버튼으로 여는 창 하나 안에서 탭으로 나눈다. 서버는 major.js의 /event/anniv/* 를 쓴다.
var ANNIV_COLORS = { R: "#FF5C7A", Y: "#FFC93C", G: "#3CCB7F", B: "#4DA3FF", P: "#B07CFF" };
var ANNIV_WISH_COLORS = ["#FFB8C4", "#FFF0A8", "#BDF5CF", "#B8D9FF", "#DEC8FF"]; // 소원 별: 연한 빨·노·초·파·보
var ANNIV_PARTY_SEATS = 12; // 한 번에 앉는 모레미 수 (기록은 방 최대 인원 24명까지)
var ANNIV_PARTY_ROW = 6;

// 방 목록: 1주년 기간에는 모드 이름 앞에 그 모드에서 모으는 별가루 색의 별 (마우스를 올리면 별가루 이름)
function annivModeStar(mode) {
	var c = EVENT_ACTIVE_1ST && ANNIV_MODE_COLOR[MODE[mode]];
	var id;

	if (!c) return null;
	id = "stardust_" + c.toLowerCase();
	return $("<label>").addClass("anniv-mode-star anniv-dust-" + c).attr('title', (L[id] && L[id][0]) || L['annivColor_' + c]).text("★");
}
function drawAnnivPanel() {
	var old = $data._anniv || {};
	var $panel = $("#event-anniv-panel");

	// 창을 열 때마다 소원 목록은 새로 받는다 (그 사이 승인된 소원이 보이도록). 보던 탭과 고른 색은 그대로
	$data._anniv = { tab: old.tab || 'party', conv: old.conv || null, wishes: null, scroll: old.res ? old.scroll : 0 };
	if (!old.res) $panel.empty();
	$.get("/event/anniv/status", {}, function (res) {
		if (!res || res.error || !res.active) {
			$panel.empty().append($("<div>").addClass("exc-list-empty").text(res && res.error ? L['error_' + res.error] : L['excNoOffers']));
			return;
		}
		$data._anniv.res = res;
		annivRender(true);
	});
}
function annivRender(keepScroll) {
	var st = $data._anniv;
	var $panel = $("#event-anniv-panel");
	var top = keepScroll ? $panel.find(".anniv-body").scrollTop() || st.scroll || 0 : 0;
	var $tabs = $("<div>").addClass("anniv-tabs");
	var $body = $("<div>").addClass("anniv-body");

	// 탭 순서: 이벤트 1 파티 → 이벤트 2 별빛(별가루·소원)
	[["party", "annivTabParty"], ["star", "annivTabStar"], ["wish", "annivTabWish"]].forEach(function (t) {
		var $tab = $("<div>").addClass("anniv-tab" + (st.tab === t[0] ? " anniv-tab-on" : "")).text(L[t[1]]).on('click', function () {
			if (st.tab === t[0]) return;
			st.tab = t[0];
			annivRender(false);
		});

		// 마감 세일 중에는 별가루 탭에 SALE 딱지
		if (t[0] === 'star' && st.res.saleFrom) $tab.append($("<label>").addClass("anniv-sale-chip").text("SALE"));
		$tabs.append($tab);
	});
	$panel.empty().append($tabs, $body);
	if (st.tab === 'star') annivDrawStar($body, st.res);
	else if (st.tab === 'wish') annivDrawWish($body, st);
	else annivDrawParty($body, st.res);
	$body.scrollTop(top);
	$body.on('scroll', function () { st.scroll = $body.scrollTop(); });
}
function annivSvg(tag, attrs) {
	var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
	var k;

	for (k in attrs) el.setAttribute(k, attrs[k]);
	return el;
}
function annivPt(r, deg) {
	var a = deg * Math.PI / 180;
	return [r * Math.cos(a), r * Math.sin(a)];
}
// 별 모양: 안쪽 꼭짓점을 정오각별(0.382)보다 바깥에 두어 통통하게 하고, 바깥 끝은 둥글게 깎는다 (사용자 요청: 끝이 덜 날카롭게)
var ANNIV_STAR_INNER = 0.45;
var ANNIV_STAR_ROUND = 0.22; // 끝에서 양옆 변 길이의 이 비율만큼 들어간 두 점을 끝을 조절점으로 하는 곡선으로 잇는다
// pts를 s배 해서 잇는 SVG 경로. tips에 든 번호의 점은 둥근 끝
function annivStarPath(pts, tips, s) {
	var n = pts.length, d = "", i, p, prev, next;
	function at(q) { return (q[0] * s).toFixed(2) + "," + (q[1] * s).toFixed(2); }
	function toward(from, to) { return [from[0] + (to[0] - from[0]) * ANNIV_STAR_ROUND, from[1] + (to[1] - from[1]) * ANNIV_STAR_ROUND]; }

	for (i = 0; i < n; i++) {
		p = pts[i];
		if (tips.indexOf(i) === -1) {
			d += (i ? " L " : "M ") + at(p);
			continue;
		}
		prev = pts[(i + n - 1) % n];
		next = pts[(i + 1) % n];
		d += (i ? " L " : "M ") + at(toward(p, prev)) + " Q " + at(p) + " " + at(toward(p, next));
	}
	return d + " Z";
}
function annivDot(c) {
	return $("<div>").addClass("anniv-dot").css('background-color', ANNIV_COLORS[c]);
}
// 팔 길이(0~1): 단계마다 같은 길이만큼 자란다. 단계 기준이 5·10·25…로 벌어져도 화면에서는 고르게 = 로그 스케일
// 단계 안에서는 개수에 비례해서 자란다 (추석 달 위상과 같은 방식)
function annivStarProgress(n, tiers) {
	var prev = 0, i;

	if (n <= 0) return 0;
	for (i = 0; i < tiers.length; i++) {
		if (n < tiers[i]) return (i + (n - prev) / (tiers[i] - prev)) / tiers.length;
		prev = tiers[i];
	}
	return 1;
}
// 마감 세일 할인율(%): 원래 기준 was에서 지금 기준 now로 내려간 비율
function annivSaleOff(was, now) {
	return Math.round(100 - now * 100 / was);
}
// 전단지 톱니 별 딱지: 위 작은 글(없으면 생략) / 큰 할인율 / 아래 작은 "할인"
function annivSaleBurst(cls, top, off) {
	var $in = $("<div>").addClass("anniv-burst-in");

	if (top) $in.append($("<div>").addClass("anniv-burst-small").text(top));
	$in.append($("<div>").addClass("anniv-burst-big").text(off + "%"), $("<div>").addClass("anniv-burst-small").text(L['annivSaleOff']));
	return $("<div>").addClass("anniv-burst " + cls).append($in);
}
// 보상 칸 그림: 모레미 아이템은 모레미에 입혀서, 나머지(이름 등)는 상점 그림
function annivItemIcon(itemId) {
	var shop = $data.shop[itemId];
	var $icon = $("<div>").addClass("moremi anniv-cell-icon");
	var eq = {};

	if (!shop) return $icon;
	if (shop.group.charAt(0) === 'M') eq[shop.group === 'Mhand' ? 'Mlhand' : shop.group] = itemId;
	else if (shop.group.slice(0, 3) === 'BDG') eq.BDG = itemId;
	else return $icon.css('background-image', "url(" + iImage(itemId, shop) + ")"); // jt-image는 float이 붙어서 쓰지 않음
	renderMoremi($icon, eq);
	return $icon;
}
// 보상 칸 하나: 그림 / 이름 / 기준 / [받기]·받음
function annivRewardCell(itemId, tier, needText, reached, claimed, track) {
	var $cell = $("<div>").addClass("anniv-cell" + (claimed ? " anniv-cell-owned" : (reached ? " anniv-cell-ready" : " anniv-cell-locked")));
	var $name = $("<div>").addClass("anniv-cell-name");
	var name = (L[itemId] && L[itemId][0]) || itemId; // 아이템 SQL을 아직 안 넣었으면 ID로

	if ($data.shop[itemId] && $data.shop[itemId].group === 'NIK') $name.append($("<label>").addClass("x-" + itemId).text(name));
	else $name.text(name);
	var $act = $("<div>").addClass("anniv-cell-act"); // 받기·받음 자리: 모든 칸의 맨 아래 같은 높이

	$cell.append(annivItemIcon(itemId), $name, $("<div>").addClass("anniv-cell-need").text(needText), $act);
	if (claimed) {
		$cell.append($("<div>").addClass("anniv-cell-check").html("&#10003;"));
		$act.append($("<div>").addClass("anniv-cell-status").text(L['eventMoonClaimed']));
	} else if (reached) {
		$act.append($("<button>").addClass("anniv-claim-btn").text(L['eventMoonClaim']).on('click', function () { annivClaim(track, tier); }));
	}
	return $cell;
}
function annivClaim(track, tier) {
	$.post("/event/anniv/claim", { track: track, tier: tier }, function (res) {
		if (res.error) return fail(res.error);
		send('refresh');
		$data.box = res.box;
		queueObtain({ key: res.obtained, value: 1 });

		drawMyDress($data._avGroup);
		updateMe();
		drawAnnivPanel();
	});
}

// ===== 성탄 이벤트 창: 우리의 트리를 꾸며줘! =====
// 서버 전체 빛이 단계 기준을 넘을 때마다 트리에 한 겹씩 더 그리고(그림은 모두 코드, SVG) 트리 밑에 선물상자를 하나씩 놓는다.
// 선물상자를 누르면 그 단계 보상을 받는다. 1단계부터 밤하늘에 별이 떠서, 누르면 1주년 때 별에게 빈 소원이 보인다 (오래된 순으로 단계/6만, 6단계는 모두).
// 나무 네 겹: [꼭대기 y, 밑단 y, 밑단 반폭, 밑단 물결 수]. 위 겹이 아래 겹을 덮는다
var XMAS_TREE = { cx: 160, tiers: [[30, 70, 25, 3], [48, 98, 40, 4], [70, 128, 56, 5], [94, 160, 73, 6]] };
// 선물상자 자리: [가운데 x, 바닥 y, 폭, 높이, 색]. n단계 상자 = n번째 자리. 트리 양옆 바닥에 무리 지어 놓는다
var XMAS_GIFT_SPOTS = [[114, 189, 30, 20, 0], [208, 189, 26, 18, 1], [88, 192, 20, 14, 2], [234, 192, 20, 13, 3], [136, 195, 16, 11, 4], [184, 195, 16, 11, 2]];
var XMAS_GIFT_COLORS = [["#D63A3A", "#FFD45C"], ["#2E8B57", "#FFFFFF"], ["#2F62C4", "#FFD45C"], ["#8E44AD", "#FFE9A8"], ["#E9A825", "#D63A3A"]]; // [상자, 리본]
var XMAS_LIGHT_COLORS = ["#FFE066", "#FF6B6B", "#6BCBFF", "#9BFF8C", "#FFB3F0"];

function drawXmasPanel() {
	var $panel = $("#event-xmas-panel");

	$.get("/event/xmas/status", {}, function (res) {
		if (!res || res.error || !res.active) {
			$panel.empty().append($("<div>").addClass("exc-list-empty").text(res && res.error ? L['error_' + res.error] : L['excNoOffers']));
			return;
		}
		xmasRender($panel, res);
	});
}
function xmasRender($panel, res) {
	var stage = res.tiers.filter(function (t) { return res.total >= t; }).length;
	var next = res.tiers[stage];
	var prev = stage ? res.tiers[stage - 1] : 0;
	var $body = $("<div>").addClass("anniv-body");
	var $scene = $("<div>").addClass("anniv-sky xmas-scene");
	var $bubble = $("<div>").addClass("anniv-wish-bubble").hide();
	var $bar = $("<div>").addClass("xmas-bar").append($("<div>").addClass("xmas-bar-fill").css('width', (next ? Math.min(100, (res.total - prev) / (next - prev) * 100) : 100) + "%"));
	// 넘은 단계마다 선물상자 하나 (받았으면 열린 상자)
	var gifts = res.tiers.slice(0, stage).map(function (need, i) {
		return { tier: i + 1, item: res.rewards[i], open: res.claimed.indexOf(i + 1) !== -1 };
	});
	// 말풍선: 선물상자 이야기는 위에(상자가 밑에 있어서), 소원은 아래에(별이 위에 있어서)
	function say(top, head, text) {
		$bubble.toggleClass("xmas-bubble-top", top).empty().append($("<div>").addClass("anniv-wish-bubble-date").text(head), $("<div>").addClass("anniv-wish-bubble-text").text(text)).show();
	}

	$scene.append(xmasDrawTree(stage, gifts, res.wishes, {
		gift: function (g) {
			var head = L['xmasGiftTier'].replace("{V1}", g.tier);

			if (g.open) return say(true, head, L['xmasGiftOpened'].replace("{V1}", (L[g.item] && L[g.item][0]) || g.item));
			if (res.mine < res.claimMin) return say(true, head, L['xmasNeedMine'].replace("{V1}", res.claimMin));
			xmasClaim(g.tier);
		},
		wish: function (w) {
			say(false, L['annivWishDate'].replace("{V1}", parseInt(w.date.slice(5, 7), 10)).replace("{V2}", parseInt(w.date.slice(8, 10), 10)), w.text);
		}
	}), $bubble, $("<div>").addClass("xmas-stage").text(L['xmasStage'].replace("{V1}", stage).replace("{V2}", res.tiers.length)));
	$scene.on('click', function () { $bubble.hide(); });
	$bubble.on('click', function (e) { e.stopPropagation(); });

	$body.append($scene,
		$("<div>").addClass("xmas-total").text(L['xmasTotal'].replace("{V1}", commify(res.total))),
		$bar,
		$("<div>").addClass("xmas-next").text(next ? L['xmasNext'].replace("{V1}", commify(next - res.total)) : L['xmasDone']),
		$("<div>").addClass("xmas-mine" + (res.mine < res.claimMin ? " xmas-mine-short" : ""))
			.text(L['xmasMine'].replace("{V1}", commify(res.mine)) + (res.mine < res.claimMin ? " · " + L['xmasNeedMine'].replace("{V1}", res.claimMin) : "")),
		$("<div>").addClass("anniv-help").text(stage >= res.tiers.length ? L['xmasWishHelp'] : L['xmasGiftHelp'] + (res.wishes && res.wishes.length ? " " + L['xmasWishSome'] : "")),
		xmasDonateBox(res),
		$("<div>").addClass("anniv-help").text(L['xmasHelp'])
	);
	$panel.empty().append($body);
}
// 별가루 기부 (짬처리): 1주년 별가루를 색 상관없이 dustPerBundle개(한 묶음)당 빛 lightPerBundle으로.
// 한 묶음도 안 남았으면(1~dustPerBundle-1개) 남은 별가루를 모두 내고 빛 1로 바꾼다.
function xmasDonateBox(res) {
	var max = Math.min(Math.floor(res.dust / res.dustPerBundle), 999);
	var $sec = $("<div>").addClass("anniv-sec");
	var $n, $btn;

	// 기부 요청: data = { n } 또는 { rest: 1 }, dust = 낼 별가루, light = 받을 빛
	function donate(data, dust, light) {
		showConfirm(L['xmasDonateSure'].replace("{V1}", commify(dust)).replace("{V2}", light), function (ok) {
			if (!ok) return;
			$btn.prop('disabled', true);
			$.post("/event/xmas/donate", data, function (r) {
				if (r.error) {
					$btn.prop('disabled', false);
					return fail(r.error);
				}
				send('refresh');
				$data.box = r.box;
				updateMe();
				showAlert(L['xmasLightGet'].replace("{V1}", r.light));
				drawXmasPanel();
			});
		});
	}

	$sec.append($("<div>").addClass("anniv-sec-title").text(L['xmasDonateTitle']),
		$("<div>").addClass("anniv-help").text(L['xmasDonateHelp'].replace(/\{V1\}/g, res.dustPerBundle).replace("{V2}", res.lightPerBundle).replace("{V3}", commify(res.dust)))); // {V1}은 문장에 두 번 나옴
	if (max < 1) {
		if (res.dust < 1) return $sec;
		$btn = $("<button>").text(L['xmasDonateRest'].replace("{V1}", commify(res.dust))).on('click', function () {
			donate({ rest: 1 }, res.dust, 1);
		});
		return $sec.append($("<div>").addClass("anniv-conv-row").append($btn));
	}
	$n = $("<input>").attr({ type: "number", min: 1, max: max, value: max }).addClass("anniv-conv-n");
	$btn = $("<button>").text(L['xmasDonateDo']).on('click', function () {
		var n = parseInt($n.val(), 10);

		if (!(n >= 1 && n <= max)) return;
		donate({ n: n }, n * res.dustPerBundle, n * res.lightPerBundle);
	});
	return $sec.append($("<div>").addClass("anniv-conv-row").append($n, $("<label>").text(L['xmasDonateUnit']), $btn));
}
// 선물상자를 눌러 그 단계 보상 받기
function xmasClaim(tier) {
	$.post("/event/xmas/claim", { tier: tier }, function (res) {
		if (res.error) return fail(res.error);
		send('refresh');
		$data.box = res.box;
		queueObtain({ key: res.obtained, value: 1 });

		drawMyDress($data._avGroup);
		updateMe();
		drawXmasPanel();
	});
}
// 트리 그림. 단계마다 한 겹씩 더한다
// 0 나무 → 1 전구(겹마다 늘어진 전선) → 2 장식 구슬(가지 끝) → 3 금색 줄 → 4 꼭대기 별 → 5 내리는 눈 → 6 트리 뒤의 빛
// gifts: [{tier, item, open}] 트리 밑 선물상자, wishes: 밤하늘 별(1주년 소원, 단계마다 늘어남), on: { gift(g), wish(w) } 눌렀을 때
function xmasDrawTree(stage, gifts, wishes, on) {
	// 창 폭이 PC·모바일마다 달라서 칸을 꽉 채우고 넘치는 가장자리는 자른다 (땅·언덕은 양옆으로 넉넉히 그림)
	var svg = annivSvg("svg", { "class": "xmas-tree-svg", viewBox: "0 0 320 210", preserveAspectRatio: "xMidYMid slice" });
	var defs = annivSvg("defs", {});
	var T = XMAS_TREE, cx = T.cx;
	var rnd = annivRand(2026);
	var outline = [], k;

	function add(tag, attrs, parent) { var el = annivSvg(tag, attrs); (parent || svg).appendChild(el); return el; }
	function P(p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }
	function grad(id, type, attrs, stops) {
		var g = add(type, $.extend({ id: id }, attrs), defs);
		stops.forEach(function (s) { add("stop", { offset: s[0], "stop-color": s[1], "stop-opacity": s[2] === undefined ? 1 : s[2] }, g); });
	}
	// 2차 베지어 곡선 위의 점
	function qpt(a, c, b, t) {
		var u = 1 - t;
		return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
	}
	// 겹 옆선 (꼭대기에서 밑단까지 살짝 안으로 굽은 곡선)의 조절점 비율
	var SIDE_X = 0.42, SIDE_Y = 0.62;
	// 겹 t의 높이 비율 f(0 꼭대기 ~ 1 밑단)에서 왼쪽·오른쪽 가장자리 x
	function edge(t, f) {
		var s = (2 * SIDE_Y - Math.sqrt(4 * SIDE_Y * SIDE_Y - 4 * (2 * SIDE_Y - 1) * f)) / (2 * (2 * SIDE_Y - 1));
		var hw = t[2] * (2 * SIDE_X * s * (1 - s) + s * s);
		return [cx - hw, cx + hw];
	}
	function yAt(t, f) { return t[0] + (t[1] - t[0]) * f; }
	// 겹 하나: 옆선 두 개 + 밑단 물결. dy만큼 내려 그리면 그림자
	function tierPath(t, dy) {
		var top = t[0] + dy, bot = t[1] + dy, h = bot - top, step = t[2] * 2 / t[3], d, i, x0;

		d = "M " + cx + "," + top + " Q " + (cx - t[2] * SIDE_X) + "," + (top + h * SIDE_Y) + " " + (cx - t[2]) + "," + bot;
		for (i = 0; i < t[3]; i++) {
			x0 = cx - t[2] + step * i;
			d += " Q " + (x0 + step / 2).toFixed(1) + "," + (bot + 8) + " " + (x0 + step).toFixed(1) + "," + bot;
		}
		return d + " Q " + (cx + t[2] * SIDE_X) + "," + (top + h * SIDE_Y) + " " + cx + "," + top + " Z";
	}

	svg.appendChild(defs);
	grad("xmas-g-leaf", "linearGradient", { x1: 0, y1: 0, x2: 1, y2: 0.25 }, [[0, "#4FBF7D"], [0.45, "#2E8F57"], [1, "#1A5C3B"]]);
	grad("xmas-g-trunk", "linearGradient", { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, "#9C6539"], [1, "#563420"]]);
	grad("xmas-g-snow", "linearGradient", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#FFFFFF"], [1, "#CFDDF2"]]);
	grad("xmas-g-glow", "radialGradient", {}, [[0, "#FFE9A0", 0.5], [1, "#FFE9A0", 0]]);
	grad("xmas-g-star", "linearGradient", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#FFF3A8"], [1, "#F2B000"]]);
	grad("xmas-g-ball", "radialGradient", { cx: 0.35, cy: 0.3, r: 0.75 }, [[0, "#FFFFFF", 0.55], [0.45, "#FFFFFF", 0], [1, "#000000", 0.25]]);

	// 달, 먼 눈 언덕, 땅과 나무 그림자
	add("circle", { cx: 272, cy: 36, r: 24, fill: "url(#xmas-g-glow)" });
	add("circle", { cx: 272, cy: 36, r: 11, "class": "xmas-moon" });
	add("path", { d: "M -60,166 Q 50,144 105,160 T 215,154 T 380,158 L 380,200 L -60,200 Z", "class": "xmas-hill" });
	if (stage >= 6) add("ellipse", { cx: cx, cy: 104, rx: 112, ry: 96, fill: "url(#xmas-g-glow)" }); // 6 트리 뒤 따뜻한 빛
	add("path", { d: "M -60,182 Q 90,170 165,178 T 380,175 L 380,220 L -60,220 Z", fill: "url(#xmas-g-snow)" });
	add("ellipse", { cx: cx, cy: 185, rx: 82, ry: 6, "class": "xmas-shadow" });

	// 줄기와 네 겹의 잎. 아래 겹부터 그리고, 위 겹은 바로 아래 겹에 그림자를 드리운다
	add("rect", { x: cx - 9, y: 150, width: 18, height: 36, rx: 2, fill: "url(#xmas-g-trunk)" });
	T.tiers.slice().reverse().forEach(function (t, i) {
		if (i) add("path", { d: tierPath(t, 4), "class": "xmas-leaf-shadow" });
		add("path", { d: tierPath(t, 0), fill: "url(#xmas-g-leaf)", "class": "xmas-leaf" });
	});

	if (stage >= 3) { // 3 금색 줄: 둘째 겹부터 겹마다 하나, 방향을 번갈아 비스듬히
		T.tiers.forEach(function (t, i) {
			if (!i) return;
			var e1 = edge(t, 0.3), e2 = edge(t, 0.86), y1 = yAt(t, 0.3), y2 = yAt(t, 0.86);
			var a = i % 2 ? [e1[1] - 1, y1] : [e1[0] + 1, y1];
			var b = i % 2 ? [e2[0] + 2, y2] : [e2[1] - 2, y2];
			var d = "M " + P(a) + " Q " + P([(a[0] + b[0]) / 2, y2 + 3]) + " " + P(b);

			add("path", { d: d, "class": "xmas-garland" });
			add("path", { d: d, "class": "xmas-garland-shine" });
		});
	}
	if (stage >= 1) { // 1 전구: 겹마다 늘어진 전선에 같은 간격으로, 전선을 따라 차례로 반짝인다
		T.tiers.forEach(function (t, i) {
			var f = 0.6, y = yAt(t, f), e = edge(t, f), tilt = i % 2 ? 3 : -3;
			var a = [e[0] + 2, y - tilt], b = [e[1] - 2, y + tilt], c = [cx, y + 8];
			var n = Math.max(3, Math.round((b[0] - a[0]) / 9)), j, p, col;

			add("path", { d: "M " + P(a) + " Q " + P(c) + " " + P(b), "class": "xmas-wire" });
			for (j = 0; j < n; j++) {
				p = qpt(a, c, b, (j + 0.5) / n);
				col = XMAS_LIGHT_COLORS[(i * 2 + j) % XMAS_LIGHT_COLORS.length];
				add("ellipse", { cx: p[0].toFixed(1), cy: (p[1] + 2).toFixed(1), rx: 1.8, ry: 2.4, fill: col, "class": "xmas-light",
					style: "color: " + col + "; animation-delay: " + ((j % 4) * 0.4).toFixed(1) + "s" });
			}
		});
	}
	if (stage >= 2) { // 2 장식 구슬: 가지 끝(밑단 물결)마다 하나씩 매단다. 맨 위 겹은 가운데만
		T.tiers.forEach(function (t, i) {
			var step = t[2] * 2 / t[3], r = i ? 3.8 : 3, j, x, y, col;

			for (j = 0; j < t[3]; j++) {
				if (!i && j !== 1) continue;
				x = cx - t[2] + step * (j + 0.5);
				y = t[1] + 4 + r;
				col = ["#E53935", "#FFC107", "#1E88E5", "#F2F2F2", "#9C4FD6"][(i + j) % 5];
				add("rect", { x: (x - 1.2).toFixed(1), y: (y - r - 1.6).toFixed(1), width: 2.4, height: 1.8, "class": "xmas-ball-cap" });
				add("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: r, fill: col });
				add("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: r, fill: "url(#xmas-g-ball)" });
			}
		});
	}
	if (stage >= 4) { // 4 꼭대기 별 (1주년 별과 같은 둥근 별)과 그 빛
		for (k = 0; k < 10; k++) outline.push(annivPt(k % 2 ? ANNIV_STAR_INNER : 1, -90 + 36 * k));
		add("circle", { cx: cx, cy: 27, r: 22, fill: "url(#xmas-g-glow)" });
		add("path", { d: annivStarPath(outline, [0, 2, 4, 6, 8], 13), transform: "translate(" + cx + ",27)", fill: "url(#xmas-g-star)", "class": "xmas-top-star" });
	}
	if (wishes && wishes.length) xmasDrawWishStars(svg, wishes, on.wish); // 밤하늘에 소원 별 (1단계부터)
	if (gifts.length) xmasDrawGifts(svg, gifts, on.gift);
	if (stage >= 5) { // 5 내리는 눈 (맨 앞)
		for (k = 0; k < 28; k++) {
			add("circle", { cx: (rnd() * 320).toFixed(1), cy: (rnd() * -60).toFixed(1), r: (0.8 + rnd() * 1.5).toFixed(1), "class": "xmas-snow",
				style: "animation-duration: " + (6 + rnd() * 5).toFixed(2) + "s; animation-delay: " + (rnd() * -11).toFixed(2) + "s" });
		}
	}
	return svg;
}
// 트리 밑 선물상자: 단계마다 하나. 안 받은 상자는 반짝이고, 받은 상자는 뚜껑이 열려 있다. 누르면 onGift(g)
function xmasDrawGifts(svg, gifts, onGift) {
	// 뒤(바닥 y가 작은) 상자부터 그려서 앞 상자가 겹쳐 보이게
	gifts.map(function (g) { return { g: g, s: XMAS_GIFT_SPOTS[g.tier - 1] }; }).sort(function (a, b) { return a.s[1] - b.s[1]; }).forEach(function (o) {
		var s = o.s, x = s[0] - s[2] / 2, top = s[1] - s[3], lid = top - 4, k = s[2] / 24;
		var col = XMAS_GIFT_COLORS[s[4]];
		var g = annivSvg("g", { "class": "xmas-gift " + (o.g.open ? "xmas-gift-open" : "xmas-gift-ready") });
		// 열린 상자는 뚜껑(리본 포함)을 왼쪽 위로 들어 올려 기울인다
		var $lid = annivSvg("g", o.g.open ? { transform: "translate(" + (-3 * k).toFixed(1) + "," + (-7 * k).toFixed(1) + ") rotate(-22 " + (x - 1.5) + "," + (lid + 4.5) + ")" } : {});
		// 나비 리본: 뚜껑 가운데에서 양옆으로 고리 두 개
		function loop(dir) {
			return "M " + s[0] + "," + lid + " C " + (s[0] + dir * 2 * k) + "," + (lid - 6 * k) + " " + (s[0] + dir * 8 * k) + "," + (lid - 6.5 * k) + " " + (s[0] + dir * 7 * k) + "," + (lid - 1.5 * k)
				+ " C " + (s[0] + dir * 6 * k) + "," + lid + " " + (s[0] + dir * 2 * k) + "," + lid + " " + s[0] + "," + lid + " Z";
		}

		[["rect", { x: x, y: top, width: s[2], height: s[3], fill: col[0] }],
			["rect", { x: s[0] + s[2] * 0.15, y: top, width: s[2] * 0.35, height: s[3], fill: "#000000", "fill-opacity": 0.14 }],
			["rect", { x: s[0] - 1.6 * k - 0.4, y: top, width: 3.2 * k + 0.8, height: s[3], fill: col[1] }]
		].concat(o.g.open ? [["rect", { x: x, y: top, width: s[2], height: 2.5, fill: "#000000", "fill-opacity": 0.35 }]] : []) // 열린 상자 속
			.forEach(function (e) { g.appendChild(annivSvg(e[0], e[1])); });
		[["rect", { x: x - 1.5, y: lid, width: s[2] + 3, height: 4.5, rx: 1, fill: col[0] }],
			["rect", { x: x - 1.5, y: lid, width: s[2] + 3, height: 4.5, rx: 1, fill: "#FFFFFF", "fill-opacity": 0.16 }],
			["rect", { x: s[0] - 1.6 * k - 0.4, y: lid, width: 3.2 * k + 0.8, height: 4.5, fill: col[1] }],
			["path", { d: loop(-1) + " " + loop(1), fill: col[1], stroke: "#000000", "stroke-opacity": 0.15, "stroke-width": 0.4 }],
			["circle", { cx: s[0], cy: lid, r: 1.6 * k + 0.4, fill: col[1] }]
		].forEach(function (e) { $lid.appendChild(annivSvg(e[0], e[1])); });
		g.appendChild($lid);
		g.addEventListener('click', function (e) { e.stopPropagation(); onGift(o.g); });
		svg.appendChild(g);
	});
}
// 트리 위 밤하늘의 소원 별. 자리·색·크기는 소원 id로 정해서 열 때마다 같다 (트리와 달은 피하고, 다른 별과 가장 먼 곳)
// 오래된 소원부터 놓으므로 단계가 올라 별이 늘어도 먼저 뜬 별의 자리는 그대로다
function xmasDrawWishStars(svg, wishes, onWish) {
	var outline = [], placed = [], k;

	for (k = 0; k < 10; k++) outline.push(annivPt(k % 2 ? ANNIV_STAR_INNER : 1, -90 + 36 * k));
	wishes.forEach(function (w) {
		var rnd = annivRand(w.id * 7919 + 17), best = null, bestD = -1, x, y, d, j, g;

		for (j = 0; j < 24; j++) {
			x = 10 + rnd() * 300;
			y = 8 + rnd() * 112;
			if (Math.abs(x - 160) < 18 + (y - 14) * 0.75) continue; // 트리
			if (Math.pow(x - 272, 2) + Math.pow(y - 36, 2) < 900) continue; // 달
			d = placed.reduce(function (m, p) { return Math.min(m, Math.pow(p[0] - x, 2) + Math.pow(p[1] - y, 2)); }, Infinity);
			if (d > bestD) { bestD = d; best = [x, y]; }
		}
		if (!best) return;
		placed.push(best);
		g = annivSvg("g", { "class": "xmas-wish-star", transform: "translate(" + best[0].toFixed(1) + "," + best[1].toFixed(1) + ")", style: "animation-delay: " + (rnd() * 3).toFixed(2) + "s" });
		g.appendChild(annivSvg("circle", { r: 7, fill: "transparent" })); // 누르기 쉽게 넓힌 자리
		g.appendChild(annivSvg("path", { d: annivStarPath(outline, [0, 2, 4, 6, 8], 3 + rnd() * 1.4), fill: ANNIV_WISH_COLORS[Math.floor(rnd() * ANNIV_WISH_COLORS.length)] }));
		g.addEventListener('click', function (e) { e.stopPropagation(); onWish(w); });
		svg.appendChild(g);
	});
}

// --- 이벤트 2-1 별가루: 다섯 팔이 순환 순서(꿈→희망→열정→행복→용기)대로 시계 방향. 바꾸기의 재료가 별에서 바로 양옆 팔이 된다
function annivDrawStar($body, res) {
	var R = 86, r = R * ANNIV_STAR_INNER, n = res.tiers.length;
	var min = Math.min.apply(null, res.cycle.map(function (c) { return res.stars[c] || 0; }));
	var svg = annivSvg("svg", { "class": "anniv-star-svg", viewBox: "-160 -122 320 238" });
	var outline = [], arms = [], k;
	var $grid = $("<div>").addClass("anniv-grid");
	var $conv = $("<div>").addClass("anniv-sec");
	var $legend = $("<div>").addClass("anniv-sec");

	// 단계 눈금: 단계마다 별 윤곽 하나. 다섯 팔이 모두 넘은 단계는 밝게
	for (k = 0; k < 10; k++) outline.push(annivPt(k % 2 ? r : R, -90 + 36 * k));
	for (k = 1; k <= n; k++) {
		svg.appendChild(annivSvg("path", { d: annivStarPath(outline, [0, 2, 4, 6, 8], k / n), "class": "anniv-star-guide" + (min >= res.tiers[k - 1] ? " anniv-star-guide-on" : "") }));
	}
	res.cycle.forEach(function (c, i) {
		var a = -90 + 72 * i;
		var kite = [[0, 0], annivPt(r, a - 36), annivPt(R, a), annivPt(r, a + 36)];
		var arm = annivSvg("path", { d: annivStarPath(kite, [2], 0), fill: ANNIV_COLORS[c], "class": "anniv-star-arm" });
		var lp = annivPt(R + 12, a), cos = Math.cos(a * Math.PI / 180), sin = Math.sin(a * Math.PI / 180);
		var dy = sin < -0.9 ? [-16, 0] : (sin > 0.5 ? [8, 23] : [-4, 11]);
		var text = annivSvg("text", { "text-anchor": Math.abs(cos) < 0.3 ? "middle" : (cos > 0 ? "start" : "end"), fill: ANNIV_COLORS[c], "class": "anniv-star-label" });
		var t1 = annivSvg("tspan", { x: lp[0].toFixed(1), y: (lp[1] + dy[0]).toFixed(1), "class": "anniv-star-label-name" });
		var t2 = annivSvg("tspan", { x: lp[0].toFixed(1), y: (lp[1] + dy[1]).toFixed(1), "class": "anniv-star-label-count" });

		svg.appendChild(annivSvg("path", { d: annivStarPath(kite, [2], 1), fill: ANNIV_COLORS[c], stroke: ANNIV_COLORS[c], "class": "anniv-star-track" }));
		svg.appendChild(arm);
		arms.push([arm, annivStarProgress(res.stars[c] || 0, res.tiers), kite]);
		t1.textContent = L['annivColor_' + c];
		t2.textContent = commify(res.stars[c] || 0);
		text.appendChild(t1);
		text.appendChild(t2);
		svg.appendChild(text);
	});
	// 마감 세일: 맨 위에 마트 전단지 같은 띠 (제목 / 마지막 날 / 톱니 별 딱지에 원래 기준 대비 가장 많이 내려간 비율)
	if (res.saleFrom) {
		var last = new Date(res.end - 1 + 9 * 3600000); // 마지막 날 (KST, end는 다음 날 0시)
		$body.append($("<div>").addClass("anniv-sale-flyer").append(
			$("<div>").addClass("anniv-sale-flyer-text").append(
				$("<div>").addClass("anniv-sale-flyer-title").text(L['annivSaleTitle']),
				$("<div>").addClass("anniv-sale-flyer-sub").text(L['annivSaleText'].replace("{V1}", (last.getUTCMonth() + 1) + "." + last.getUTCDate()))
			),
			annivSaleBurst("anniv-sale-flyer-burst", L['annivSaleMax'], Math.max.apply(null, res.tiers.map(function (need, i) { return annivSaleOff(res.saleFrom[i], need); })))
		));
	}
	$body.append($("<div>").addClass("anniv-sky anniv-star-sky").append(svg));
	// 팔이 가운데에서부터 커지는 모습 (SVG 안 CSS transform-origin은 브라우저마다 달라서 꼭짓점을 직접 늘린다)
	var t0 = null;
	function grow(ts) {
		var k, e;

		if (t0 === null) t0 = ts;
		k = Math.min(1, (ts - t0) / 900);
		e = 1 - Math.pow(1 - k, 3);
		arms.forEach(function (a) { a[0].setAttribute("d", annivStarPath(a[2], [2], a[1] * e)); });
		if (k < 1 && document.body.contains(svg)) requestAnimationFrame(grow);
	}
	requestAnimationFrame(grow);

	$body.append($("<div>").addClass("anniv-help").text(L['annivStarHelp']));
	res.tiers.forEach(function (need, i) {
		var $cell = annivRewardCell(res.rewards[i], i + 1, L['annivNeedEach'].replace("{V1}", commify(need)), min >= need, res.claimed.indexOf(i + 1) !== -1, 'star');
		var was = res.saleFrom && res.saleFrom[i];

		// 마감 세일: 전단지 가격표처럼 원래 기준은 작게 취소선, 낮아진 기준은 숫자만 크게. 왼쪽 위에 톱니 별 할인율 딱지
		if (was > need) {
			var each = L['annivNeedEach'].split("{V1}");

			$cell.addClass("anniv-cell-sale").append(annivSaleBurst("anniv-sale-off", null, annivSaleOff(was, need)));
			$cell.find(".anniv-cell-need").empty().append(
				$("<s>").addClass("anniv-cell-need-was").text(L['annivNeedEach'].replace("{V1}", commify(was))),
				$("<div>").addClass("anniv-cell-need-now").append(
					document.createTextNode(each[0]),
					$("<label>").addClass("anniv-cell-need-num").text(commify(need)),
					document.createTextNode(each[1] || "")
				)
			);
		}
		$grid.append($cell);
	});
	$body.append($grid, $conv, $legend);
	annivDrawConvert($conv, res);

	$legend.append($("<div>").addClass("anniv-sec-title").text(L['annivModesTitle']));
	res.cycle.forEach(function (c) {
		var names = (res.modes[c] || []).map(function (m) { return L['mode' + m] || m; }).join(", ");
		$legend.append($("<div>").addClass("anniv-legend-row").append(
			annivDot(c),
			$("<div>").addClass("anniv-legend-name").text(L['annivColor_' + c]),
			$("<div>").addClass("anniv-legend-modes").text(names)
		));
	});
}
// 별가루 바꾸기: 받을 색을 고르면 순환 순서에서 그 양옆 두 색을 n개씩 낸다 (서버 Const.annivConvertSources와 같은 규칙)
function annivDrawConvert($box, res) {
	var st = $data._anniv, cyc = res.cycle;
	var $targets = $("<div>").addClass("anniv-conv-targets");
	var i, a, b, max, $n;

	$box.empty().append(
		$("<div>").addClass("anniv-sec-title").text(L['annivConvertTitle']),
		$("<div>").addClass("anniv-help").text(L['annivConvertHelp']),
		$targets
	);
	cyc.forEach(function (c) {
		$targets.append($("<div>").addClass("anniv-conv-target" + (st.conv === c ? " anniv-conv-on" : "")).css('border-color', ANNIV_COLORS[c])
			.append(annivDot(c), $("<div>").text(L['annivColor_' + c]))
			.on('click', function () { st.conv = c; annivDrawConvert($box, res); }));
	});
	if (!st.conv) return;
	i = cyc.indexOf(st.conv);
	a = cyc[(i + cyc.length - 1) % cyc.length];
	b = cyc[(i + 1) % cyc.length];
	max = Math.min(res.stars[a] || 0, res.stars[b] || 0, 999);
	$n = $("<input>").attr({ type: "number", min: 1, max: Math.max(1, max) }).addClass("anniv-conv-n").val(1);
	$box.append(
		$("<div>").addClass("anniv-conv-formula").append(
			annivDot(a), $("<div>").text(L['annivColor_' + a] + " " + commify(res.stars[a] || 0)),
			$("<div>").text("+"),
			annivDot(b), $("<div>").text(L['annivColor_' + b] + " " + commify(res.stars[b] || 0)),
			$("<div>").html("&rarr;"),
			annivDot(st.conv), $("<div>").text(L['annivColor_' + st.conv])
		),
		$("<div>").addClass("anniv-conv-row").append(
			$n,
			$("<button>").text(L['annivConvertMax']).prop('disabled', max < 1).on('click', function () { $n.val(max); }),
			$("<button>").text(L['annivConvertDo']).prop('disabled', max < 1).on('click', function () {
				var n = parseInt($n.val(), 10);

				if (!(n >= 1)) return;
				if (n > max) return fail(474);
				showConfirm(L['annivConvertSure'].replace("{V1}", L['annivColor_' + a]).replace("{V2}", L['annivColor_' + b])
					.replace("{V3}", L['annivColor_' + st.conv]).replace(/\{V4\}/g, n), function (ok) {
					if (!ok) return;
					$.post("/event/anniv/convert", { to: st.conv, n: n }, function (r) {
						if (r.error) return fail(r.error);
						send('refresh');
						$data.box = r.box;
						updateMe();
						showAlert(L['annivConverted']);
						drawAnnivPanel();
					});
				});
			})
		)
	);
}

// --- 이벤트 2-2 소원: 승인된 소원 하나가 밤하늘의 별 하나. 누르면 그 소원이 보이고, 쓴 사람은 보이지 않는다
function annivRand(seed) {
	return function () {
		seed = (seed + 0x6D2B79F5) | 0;
		var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
// 별 자리·색은 소원 id로 정한다 (창을 다시 열어도 같은 별이 같은 자리·색). 후보 10곳 중 다른 별과 가장 먼 곳에 둔다
function annivWishLayout(wishes) {
	var placed = [];

	return wishes.map(function (w) {
		var rnd = annivRand(w.id * 7919 + 17), best = null, bestD = -1, k, x, y, d;

		for (k = 0; k < 10; k++) {
			x = 5 + rnd() * 88;
			y = 6 + rnd() * 80;
			d = placed.reduce(function (m, p) {
				var dx = (p[0] - x) * 3.2, dy = (p[1] - y) * 2.4;
				return Math.min(m, dx * dx + dy * dy);
			}, Infinity);
			if (d > bestD) { bestD = d; best = [x, y]; }
		}
		placed.push(best);
		return { x: best[0], y: best[1], color: ANNIV_WISH_COLORS[Math.floor(rnd() * ANNIV_WISH_COLORS.length)], size: 13 + Math.floor(rnd() * 7), delay: (rnd() * 3).toFixed(2) };
	});
}
function annivLoadWishes(done) {
	var st = $data._anniv;

	$.get("/event/anniv/wishes", {}, function (res) {
		if (res.error) return fail(res.error);
		st.wishes = res.wishes || [];
		done();
	});
}
function annivDrawWish($body, st) {
	var $wrap = $("<div>").addClass("anniv-wish-wrap");
	var $sky = $("<div>").addClass("anniv-sky anniv-wish-sky");
	var $bubble = $("<div>").addClass("anniv-wish-bubble").hide();
	var $info = $("<div>").addClass("anniv-wish-info");
	var $mine = $("<div>").addClass("anniv-wish-mine");

	$sky.on('click', function () { $bubble.hide(); $sky.find(".anniv-wish-star-on").removeClass("anniv-wish-star-on"); });
	$bubble.on('click', function (e) { e.stopPropagation(); });
	$wrap.append($sky.append($bubble));
	if (st.res.wish) {
		$mine.append($("<div>").addClass("anniv-wish-mine-label").text(L['annivWishToday']), $("<div>").addClass("anniv-wish-mine-text").text(st.res.wish));
	}
	$mine.append($("<button>").addClass("anniv-wish-open").text(L[st.res.wish ? 'annivWishEdit' : 'annivWishMake']).on('click', function () { annivWishForm($wrap, st); }));
	$body.append($wrap, $info, $mine, $("<div>").addClass("anniv-help").text(L['annivWishNote']));

	function drawStars() {
		$sky.find(".anniv-wish-star").remove();
		annivWishLayout(st.wishes).forEach(function (p, i) {
			var w = st.wishes[i];
			var $star = $("<div>").addClass("anniv-wish-star").html("&#9733;").css({
				left: p.x + "%", top: p.y + "%", color: p.color, 'font-size': p.size + "px", 'animation-delay': p.delay + "s"
			});

			$star.on('click', function (e) {
				e.stopPropagation();
				$sky.find(".anniv-wish-star-on").removeClass("anniv-wish-star-on");
				$star.addClass("anniv-wish-star-on");
				$bubble.css('border-left-color', p.color).empty().append(
					$("<div>").addClass("anniv-wish-bubble-date")
						.text(L['annivWishDate'].replace("{V1}", parseInt(w.date.slice(5, 7), 10)).replace("{V2}", parseInt(w.date.slice(8, 10), 10))),
					$("<div>").addClass("anniv-wish-bubble-text").text(w.text)
				).show();
			});
			$sky.append($star);
		});
		$info.empty().append($("<div>").text(L['annivWishCount'].replace("{V1}", st.wishes.length) + " · " + L['annivWishHelp']));
	}
	if (st.wishes) drawStars();
	else annivLoadWishes(drawStars);
}
// 소원 쓰는 칸: 버튼을 누르면 창 안의 밤하늘 위에 열린다. 오늘 쓴 소원이 있으면 그 내용으로 시작 (자정 전까지 고치기)
function annivWishForm($wrap, st) {
	var $ta = $("<textarea>").addClass("anniv-wish-text").attr({ maxlength: 200, placeholder: L['annivWishPlaceholder'] }).val(st.res.wish || "");
	var $cnt = $("<div>").addClass("anniv-wish-cnt");
	var $form = $("<div>").addClass("anniv-wish-form");
	var update = function () { $cnt.text($ta.val().length + " / 200"); };

	$wrap.find(".anniv-wish-form").remove();
	$ta.on('input', update);
	update();
	$form.append($ta, $("<div>").addClass("anniv-wish-form-row").append(
		$cnt,
		$("<button>").text(L['NO']).on('click', function () { $form.remove(); }),
		$("<button>").addClass("anniv-wish-send").text(L['annivWishSend']).on('click', function () {
			$.post("/event/anniv/wish", { text: $ta.val() }, function (res) {
				if (res.error) return fail(res.error);
				st.res.wish = res.wish;
				showAlert(L['annivWishSaved']);
				annivRender(true);
			});
		})
	));
	$wrap.append($form);
	$ta.focus();
}

// --- 이벤트 1 파티: 처음엔 모레미 둘이 앉아 있고, 최고 기록만큼 늘어나 한 번에 12명까지 앉는다 (그 위는 +N으로)
// 앞줄(식탁 뒤) 6자리를 먼저 채우고 뒷줄 6자리. 내 모레미는 앞줄 가운데
function annivMyEquip() {
	var me = $data.users[$data.id];
	var eq = $.extend({}, me && me.equip);

	// 배경·앞 배경·휘장은 장면을 가려서 뺀다
	delete eq.Mback;
	delete eq.Mfront;
	delete eq.BDG;
	return eq;
}
// 함께 앉은 모레미 꾸미기: 상점에서 파는 아이템 중에서 부위마다 확률로 고른다. 자리 번호로 정해서 창을 다시 열어도 같은 모습
var ANNIV_FRIEND_SLOTS = [
	["Mhead", ["Mhead", "head"], 0.5],
	["Meye", ["Meye", "eye"], 0.35],
	["Mmouth", ["Mmouth", "mouth"], 0.3],
	["Mclothes", ["Mclothes", "clothes"], 0.55],
	["Mlhand", ["Mhand"], 0.35],
	["Mshoes", ["Mshoes"], 0.25]
];
function annivFriendPools() {
	var pools = {};

	// 상점 목록을 다시 받으면($data.shop이 새 객체) 다시 만든다
	if ($data._annivPools && $data._annivPoolsOf === $data.shop) return $data._annivPools;
	ANNIV_FRIEND_SLOTS.forEach(function (s) { pools[s[0]] = []; });
	Object.keys($data.shop).sort().forEach(function (id) {
		var it = $data.shop[id];

		if (!(it.cost > 0)) return; // 구매 불가(이벤트·관리용) 아이템은 빼서 이상한 모습이 안 나오게
		ANNIV_FRIEND_SLOTS.forEach(function (s) { if (s[1].indexOf(it.group) !== -1) pools[s[0]].push(id); });
	});
	$data._annivPoolsOf = $data.shop;
	return ($data._annivPools = pools);
}
function annivFriendEquip(seat) {
	var rnd = annivRand(seat * 104729 + 7), pools = annivFriendPools(), eq = {};

	if (rnd() < 0.45) eq.Mhead = 'conical_hat'; // 파티라서 고깔모자를 자주 씀
	ANNIV_FRIEND_SLOTS.forEach(function (s) {
		var pool = pools[s[0]], pick = rnd();

		if (eq[s[0]] || !pool.length || pick >= s[2]) return;
		eq[s[0]] = pool[Math.floor(rnd() * pool.length)];
	});
	return eq;
}
function annivDrawParty($body, res) {
	var p = res.party, best = p.best || 0;
	var seats = Math.min(ANNIV_PARTY_SEATS, Math.max(2, best));
	var front = Math.min(seats, ANNIV_PARTY_ROW), back = seats - front;
	var $scene = $("<div>").addClass("anniv-party-scene");
	var $bunting = $("<div>").addClass("anniv-bunting");
	var $grid = $("<div>").addClass("anniv-grid");
	var w, gap, size, tableTop = 128, i;

	for (i = 0; i < 16; i++) $bunting.append($("<div>").addClass("anniv-flag").css('border-top-color', ANNIV_WISH_COLORS[i % ANNIV_WISH_COLORS.length]));
	$body.append($scene.append($bunting));
	// 창 폭(모바일 최소 360px 화면에서 약 290px)에 맞춰 자리 간격과 모레미 크기를 정한다
	w = $scene.width() || 330;
	gap = Math.min(52, (w - 40) / 6.2);
	size = Math.min(54, gap * 1.08);
	function seat(idx, cnt, isBack) {
		var s = isBack ? size * 0.86 : size;
		var x = (idx - (cnt - 1) / 2) * gap;
		var frontTop = tableTop - size * 0.82;
		var $m = $("<div>").addClass("moremi anniv-party-moremi").css({
			width: s, height: s,
			left: "calc(50% + " + (x - s / 2).toFixed(1) + "px)",
			top: isBack ? frontTop - size * 0.6 : frontTop,
			'animation-delay': ((idx * 0.37 + (isBack ? 0.6 : 0)) % 1.4).toFixed(2) + "s"
		});
		var me = !isBack && idx === Math.floor((cnt - 1) / 2);

		renderMoremi($m, me ? annivMyEquip() : annivFriendEquip((isBack ? ANNIV_PARTY_ROW : 0) + idx));
		$scene.append($m);
	}
	for (i = 0; i < back; i++) seat(i, back, true);
	for (i = 0; i < front; i++) seat(i, front, false);
	$scene.append($("<div>").addClass("anniv-party-table").css('top', tableTop));
	if (best > ANNIV_PARTY_SEATS) $scene.append($("<div>").addClass("anniv-party-more").text("+" + (best - ANNIV_PARTY_SEATS)));

	$body.append(
		$("<div>").addClass("anniv-party-best").text(best ? L['annivPartyRecord'].replace("{V1}", best) : L['annivPartyNone']),
		$("<div>").addClass("anniv-help").text(L['annivPartyHelp']),
		$grid
	);
	p.tiers.forEach(function (need, i) {
		$grid.append(annivRewardCell(p.rewards[i], i + 1, L['annivPartyNeed'].replace("{V1}", need), best >= need, p.claimed.indexOf(i + 1) !== -1, 'party'));
	});
}

function drawLeaderboard(data) {
	var $board = $stage.dialog.lbTable.empty();
	var fr = data.data[0] ? data.data[0].rank : 0;
	// 신 UI 랭킹 화면은 한 페이지 50개 (nk.js가 /ranking 요청에 n=50을 붙임)
	var lpp = NK.active ? 50 : 12;
	var page = (data.page || Math.floor(fr / (NK.active ? 50 : 20))) + 1;
	var type = $data._lbtype || 'exp';
	var scoreLabelKey = { exp: 'recordScore', ksh: 'rankScoreKsh', money: 'rankScoreMoney' }[type];

	$stage.dialog.leaderboard.removeClass('rank-type-exp rank-type-ksh rank-type-money').addClass('rank-type-' + type);
	$stage.dialog.lbScoreHeader.text(L[scoreLabelKey]);

	data.data.forEach(function (item, index) {
		var profile = $data.users[item.id];

		if (profile) profile = profile.profile.title || profile.profile.name;
		// 접속하지 않은 유저는 /ranking이 붙여 준 별명
		else profile = item.name || L['hidden'];

		item.score = Number(item.score);
		item.expScore = Number(item.expScore);
		$board.append($("<tr>").attr('id', "ranking-" + item.id)
			.addClass("ranking-" + (item.rank + 1))
			.append($("<td>").html(item.rank + 1))
			.append($("<td>")
				.append(getLevelImage(item.expScore).addClass("ranking-image"))
				.append($("<label>").css('padding-top', 2).html(getLevelText(getLevel(item.expScore))))
			)
			.append($("<td>").text(profile))
			.append($("<td>").html(commify(item.score)))
		);
	});
	$("#ranking-" + $data.id).addClass("ranking-me");
	$stage.dialog.lbPage.html(L['page'] + " " + page);
	$stage.dialog.lbPrev.attr('disabled', page <= 1);
	$stage.dialog.lbNext.attr('disabled', data.data.length < lpp);
	$stage.dialog.lbMe.attr('disabled', !!$data.guest);
	$data._lbpage = page - 1;
}
function updateCommunity() {
	var i, o, p, memo;
	var len = 0;

	$stage.dialog.commFriends.empty();
	for (i in $data.friends) {
		len++;
		memo = $data.friends[i];
		o = $data._friends[i] || {};
		p = ($data.users[i] || {}).profile;

		$stage.dialog.commFriends.append($("<div>").addClass("cf-item").attr('id', "cfi-" + i)
			.append($("<div>").addClass("cfi-status cfi-stat-" + (o.server ? 'on' : 'off')))
			.append($("<div>").addClass("cfi-server").html(o.server ? L['server_' + o.server] : "-"))
			.append($("<div>").addClass("cfi-name ellipse").text(p ? (p.title || p.name) : L['hidden']))
			.append($("<div>").addClass("cfi-memo ellipse").text(memo))
			.append($("<div>").addClass("cfi-menu")
				.append($("<i>").addClass("fa fa-pencil").on('click', requestEditMemo))
				.append($("<i>").addClass("fa fa-remove").on('click', requestRemoveFriend))
			)
		);
	}
	function requestEditMemo(e) {
		var id = $(e.currentTarget).parent().parent().attr('id').slice(4);
		var _memo = $data.friends[id];

		showPrompt(L['friendEditMemo'], _memo, function (memo) {
			if (!memo) return;
			send('friendEdit', { id: id, memo: memo }, true);
		});
	}
	function requestRemoveFriend(e) {
		var id = $(e.currentTarget).parent().parent().attr('id').slice(4);
		var memo = $data.friends[id];

		if ($data._friends[id].server) return fail(455);
		showConfirm(memo + "(#" + String(id).substr(0, 5) + ")\n" + L['friendSureRemove'], function (res) {
			if (res) send('friendRemove', { id: id }, true);
		});
	}
	$("#CommunityDiag .dialog-title").html(L['communityText'] + " (" + len + " / 100)");
	if (NK.active) NK.renderFriends();
}
function requestRoomInfo(id) {
	var o = $data.rooms[id];
	var $pls = $("#ri-players").empty();

	$data._roominfo = id;
	$("#RoomInfoDiag .dialog-title").html(id + L['sRoomInfo']);
	$("#ri-title").empty();
	if (o.password) $("#ri-title").append($("<i>").addClass("fa fa-lock")).append("&nbsp;");
	$("#ri-title").append(document.createTextNode(badWords(o.title)));
	$("#ri-mode").html(L['mode' + MODE[o.mode]]);
	$("#ri-round").html(o.round + ", " + o.time + L['SECOND']);
	$("#ri-limit").html(o.players.length + " / " + o.limit);
	o.players.forEach(function (p, i) {
		var $p, $moremi;
		var rd = o.readies[p] || {};
		var isRobot = o.players[i].robot;

		if (isRobot) {
			p = o.players[i];
		} else {
			p = $data.users[p] || (rd.profile ? { id: p, profile: rd.profile, equip: rd.equip || {}, data: { score: rd.score || 0 } } : NULL_USER);
			rd.t = rd.t || 0;
		}

		$pls.append($("<div>").addClass("ri-player")
			.append($moremi = $("<div>").addClass("moremi rip-moremi"))
			.append($p = $("<div>").addClass("ellipse rip-title").text(p.profile.title || p.profile.name))
			.append($("<div>").addClass("rip-team team-" + rd.t).html($("#team-" + rd.t).html()))
			.append($("<div>").addClass("rip-form").html(L['pform_' + rd.f]))
		);
		if (p.id == o.master) $p.prepend($("<label>").addClass("rip-master").html("[" + L['master'] + "]&nbsp;"));
		$p.prepend(getLevelImage(p.data.score).addClass("profile-level rip-level"));

		renderMoremi($moremi, p.equip);
	});
	showDialog($stage.dialog.roomInfo);
	$stage.dialog.roomInfo.show();
}
function requestProfile(id) {
	var o = $data.users[id] || $data.robots[id];
	var $rec = $("#profile-record").empty();
	var $pi, $ex;
	var i;

	if (!o) {
		notice(L['error_405']);
		return;
	}
	$("#ProfileDiag .dialog-title").text((o.profile.title || o.profile.name) + L['sProfile']);
	$(".profile-head").empty().append($pi = $("<div>").addClass("moremi profile-moremi"))
		.append($("<div>").addClass("profile-head-item")
			.append(getImage(o.profile.image).addClass("profile-image"))
			.append($("<div>").addClass("profile-title ellipse").text(o.profile.title || o.profile.name)
				.append($("<label>").addClass("profile-tag").html(" #" + String(o.id).substr(0, 5)))
			)
		)
		.append($("<div>").addClass("profile-head-item")
			.append(getLevelImage(o.data.score).addClass("profile-level"))
			.append($("<div>").addClass("profile-level-text").html(L['LEVEL'] + " " + getLevelText(i = getLevel(o.data.score))))
			.append($("<div>").addClass("profile-score-text").html(commify(o.data.score) + " / " + commify(EXP[i - 1]) + L['PTS']))
		)
		.append($ex = $("<div>").addClass("profile-head-item profile-exordial ellipse").text(badWords(o.exordial || ""))
			.append($("<div>").addClass("expl").css({ 'white-space': "normal", 'width': 300, 'font-size': "11px" }).text(o.exordial))
		);
	if (o.robot) {
		$stage.dialog.profileLevel.show();
		$stage.dialog.profileLevel.prop('disabled', $data.id != $data.room.master);
		$("#profile-place").html($data.room.id + L['roomNumber']);

		var $header = $rec.parent().find(".profile-record-field").first();
		$header.find(".profile-field-name").html(L['selectLevel']);
		$header.find(".profile-field-record").html(L['aiPersonality']);
		$header.find(".profile-field-score").html(L['aiPreferredChar']);

		var levelText = L['aiLevel' + (o.level != null ? o.level : 2)] || '';
		var personalityVal = o.personality || 0;
		var personalityText;
		if (personalityVal < -0.3) personalityText = L['aiPersonality_long'];
		else if (personalityVal > 0.3) personalityText = L['aiPersonality_aggressive'];
		else personalityText = L['aiPersonality_neutral'];
		personalityText += ' (' + (Math.round(personalityVal * 100) / 100) + ')';
		var prefCharText = o.preferredChar || '-';

		$rec.css('width', '100%').append($("<div>").addClass("profile-record-field")
			.append($("<div>").addClass("profile-field-name").html(levelText))
			.append($("<div>").addClass("profile-field-record").html(personalityText))
			.append($("<div>").addClass("profile-field-score").html(prefCharText))
		);

		// 봇 옵션 표시 (한 줄 3열)
		var fastText = o.fastMode ? L['aiFastMode_on'] : L['aiFastMode_off'];
		var muteGameText = !o.muteGame ? L['aiMuteGame_on'] : L['aiMuteGame_off'];
		var muteLobbyText = !o.muteLobby ? L['aiMuteLobby_on'] : L['aiMuteLobby_off'];
		var rqText = o.canRageQuit ? L['aiRageQuit_on'] : L['aiRageQuit_off'];
		$rec.append($("<div>").addClass("profile-record-field")
			.append($("<div>").addClass("profile-field-name").css({ textAlign: 'center', fontSize: '11px' }).html(fastText))
			.append($("<div>").addClass("profile-field-record").css({ textAlign: 'center', fontSize: '11px' }).html(muteGameText))
			.append($("<div>").addClass("profile-field-score").css({ textAlign: 'center', fontSize: '11px' }).html(muteLobbyText))
		);
		$rec.append($("<div>").addClass("profile-record-field")
			.append($("<div>").addClass("profile-field-name").css({ textAlign: 'center', fontSize: '11px' }).html(rqText))
		);
	} else {
		$stage.dialog.profileLevel.hide();
		$("#profile-place").html(o.place ? (o.place + L['roomNumber']) : L['lobby']);
		var $header = $rec.parent().find(".profile-record-field").first();
		$header.find(".profile-field-name").html(L['gameMode']);
		$header.find(".profile-field-record").html(L['record']);
		$header.find(".profile-field-score").html(L['recordScore']);
		for (i in o.data.record) {
			var r = o.data.record[i];

			$rec.append($("<div>").addClass("profile-record-field")
				.append($("<div>").addClass("profile-field-name").html(L['mode' + i]))
				.append($("<div>").addClass("profile-field-record").html(r[0] + L['P'] + " " + r[1] + L['W']))
				.append($("<div>").addClass("profile-field-score").html(commify(r[2]) + L['PTS']))
			);
		}
	}
	renderMoremi($pi, o.equip);
	$data._profiled = id;
	$stage.dialog.profileKick.hide();
	$stage.dialog.profileShut.hide();
	$stage.dialog.profileDress.hide();
	$stage.dialog.profileWithdraw.hide();
	$stage.dialog.profileWhisper.hide();
	$stage.dialog.profileHandover.hide();
	$stage.dialog.profileReport.hide();
	$stage.dialog.profileFriendAdd.hide();

	if ($data.id == id) {
		$stage.dialog.profileDress.show();
		if (!$data.guest) $stage.dialog.profileWithdraw.show();
	} else if (!o.robot) {
		$stage.dialog.profileShut.show();
		$stage.dialog.profileWhisper.show();
		if (!$data.guest) {
			$stage.dialog.profileReport.show();
			$stage.dialog.profileFriendAdd.show();
		}
	}
	if ($data.room) {
		if ($data.id != id && $data.id == $data.room.master) {
			$stage.dialog.profileKick.show();
			$stage.dialog.profileHandover.show();
		}
	}
	showDialog($stage.dialog.profile);
	$stage.dialog.profile.show();
	global.expl($ex);
}
function openReportDialog(id) {
	var o = $data.users[id];

	if ($data.guest) return fail(451);
	if (!o) return notice(L['error_405']);
	if ($data.id == id) return fail(460);

	$stage.dialog.reportTarget.text(o.profile.title || o.profile.name);
	$stage.dialog.reportReason.val(1);
	$stage.dialog.reportDetail.val('');
	$data._reportTarget = id;
	showDialog($stage.dialog.report);
}
function requestInvite(id) {
	var nick;

	if (id != "AI") {
		nick = $data.users[id].profile.title || $data.users[id].profile.name;
		showConfirm(nick + L['sureInvite'], function (res) {
			if (res) send('invite', { target: id });
		});
		return;
	}
	send('invite', { target: id });
}

function loadShop() {
	var $body = $("#shop-shelf");

	$body.html(L['LOADING']);
	processShop(function (res) {
		$body.empty();
		if ($data.guest) res.error = 423;
		if (res.error) {
			$stage.menu.shop.trigger('click');
			return fail(res.error);
		}
		res.goods.sort(function (a, b) { return b.updatedAt - a.updatedAt; }).forEach(function (item, index, my) {
			if (item.cost < 0) return;
			if (Number(item.updatedAt) > res.now) return; // 판매 시작 전 (updatedAt = 판매 시작 시각)
			if (!L[item._id]) return;
			var url = iImage(false, item);

			$body.append($("<div>").attr('id', "goods_" + item._id).addClass("goods")
				.append($("<div>").addClass("jt-image goods-image").css('background-image', "url(" + url + ")"))
				.append($("<div>").addClass("goods-title").html(iName(item._id)))
				.append($("<div>").addClass("goods-cost").html(commify(item.cost) + L['ping']))
				.append(explainGoods(item, false))
				.on('click', onGoods));
		});
		global.expl($body);
		filterShop(true);
		if (NK.active) NK.afterShop();
	});
	$(".shop-type.selected").removeClass("selected");
	$("#shop-type-all").addClass("selected");
	$("#m-shop-category").val($("#m-shop-category option:first").val());
	$("#shop-search").val("");
}
function filterShop(by) {
	var isAll = by === true;
	var $o, obj;
	var i;
	var searchTerm = ($("#shop-search").val() || "").toLowerCase().trim();
	var visibleCount = 0;

	if (!isAll) by = by.split(',');
	for (i in $data.shop) {
		obj = $data.shop[i];
		if (obj.cost < 0) continue;
		$o = $("#goods_" + i);
		var show = isAll || by.indexOf(obj.group) !== -1;
		if (show && searchTerm !== '' && iName(i).toLowerCase().indexOf(searchTerm) === -1) show = false;
		if (show) {
			$o.show();
			visibleCount++;
		} else {
			$o.hide();
		}
	}
	var $empty = $("#shop-search-empty");
	if (visibleCount === 0) {
		if (!$empty.length) {
			$("<div>").attr('id', 'shop-search-empty').html(L['shopNoResults']).appendTo("#shop-shelf");
		}
		$empty.show();
	} else {
		$empty.hide();
	}
	if (NK.active) NK.shopCount(visibleCount);
}
// 강화한 아이템(id__n)은 이름에 강 수, 효과 숫자는 강 수 배율(ENHANCE_RULE.EFFECT)을 곱한 값
function explainGoods(item, equipped, expire) {
	var i;
	var lv = item._id ? itemLevel(item._id) : 0;
	var mul = lv ? ENHANCE_RULE.EFFECT[lv - 1] : 1;
	var $R = $("<div>").addClass("expl dress-expl")
		.append($("<div>").addClass("dress-item-title").html(iName(item._id) + (equipped ? L['equipped'] : "")))
		.append($("<div>").addClass("dress-item-group").html(L['GROUP_' + item.group]))
		.append($("<div>").addClass("dress-item-expl").html(iDesc(item._id)));
	var $opts = $("<div>").addClass("dress-item-opts");
	var txt;

	if (lv) $R.append($("<div>").addClass("dress-item-enhance").text(L['enhEffectLine'].replace("{V1}", lv).replace("{V2}", mul)));
	if (item.term) $R.append($("<div>").addClass("dress-item-term").html(Math.floor(item.term / 86400) + L['DATE'] + " " + L['ITEM_TERM']));
	if (expire) $R.append($("<div>").addClass("dress-item-term").html((new Date(expire * 1000)).toLocaleString() + L['ITEM_TERMED']));
	for (i in item.options) {
		if (i == "gif" || i == "AI") continue;
		var k = i.charAt(0);

		txt = item.options[i];
		if (k == 'g') txt = "+" + (txt * mul * 100).toFixed(1) + "%p";
		else if (k == 'h') txt = "+" + (lv ? Math.round(txt * mul * 100) / 100 : txt);

		$opts.append($("<label>").addClass("item-opts-head").html(L['OPTS_' + i]))
			.append($("<label>").addClass("item-opts-body").html(txt))
			.append($("<br>"));
	}
	if (txt) $R.append($opts);
	if (item.options && item.options.AI) $R.append($("<div>").addClass("dress-item-ai").html(L['ITEM_AI_MADE']));
	return $R;
}
function processShop(callback) {
	var i;

	$.get("/shop", function (res) {
		$data.shop = {};
		for (i in res.goods) {
			$data.shop[res.goods[i]._id] = res.goods[i];
		}
		if (callback) callback(res);
	});
}
function onGoods(e) {
	var id = $(e.currentTarget).attr('id').slice(6);
	var $obj = $data.shop[id];
	var my = $data.users[$data.id];
	var ping = my.money;
	var after = ping - $obj.cost;
	var $oj;
	var spt = L['surePurchase'];
	var i, ceq = {};

	if ($data.box) if ($data.box[id]) spt = L['alreadyGot'] + " " + spt;
	showDialog($stage.dialog.purchase, true);
	$("#purchase-ping-before").html(commify(ping) + L['ping']);
	$("#purchase-ping-cost").html(commify($obj.cost) + L['ping']);
	$("#purchase-item-name").html(L[id][0]);
	$oj = $("#purchase-ping-after").html(commify(after) + L['ping']);
	$("#purchase-item-desc").html((after < 0) ? L['notEnoughMoney'] : spt);
	for (i in my.equip) ceq[i] = my.equip[i];
	ceq[($obj.group == "Mhand") ? ["Mlhand", "Mrhand"][Math.floor(Math.random() * 2)] : $obj.group] = id;

	renderMoremi("#moremi-after", ceq);

	$data._sgood = id;
	$stage.dialog.purchaseOK.attr('disabled', after < 0);
	if (after < 0) {
		$oj.addClass("purchase-not-enough");
	} else {
		$oj.removeClass("purchase-not-enough");
	}
}

function vibrate(level) {
	if (level < 1) return;

	$("#Middle").css('padding-top', level);
	addTimeout(function () {
		$("#Middle").css('padding-top', 0);
		addTimeout(vibrate, 50, level * 0.7);
	}, 50);
}
function getRandomColor() {
	return "hsl(" + Math.floor(Math.random() * 360) + ", 100%, 85%)";
}
var BONUS_COLORS = {
	hanbang: '#FF6666',
	jackpot: '#000000',
	jackpotShadow: '-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff',
	attack: '#ff9e59',
	flush: '#ff52cb',
	sumi: '#00FFFF',
	straight: '#FFFF00',
	mission: '#00FF00',
	missionRev: '#66FF66',
	fullhouse: '#c26eff',
	defense: '#647bff',
};
Object.defineProperty(BONUS_COLORS, 'linking', {
	get: function() {
		// 신 UI: 흰색에 메인 색(테마 설정의 "메인 색")을 조금 섞은 색 (사용자 요청)
		if (typeof NK !== 'undefined' && NK.active) return 'color-mix(in oklch, var(--nk-second) 30%, #fff)';
		var dark = document.body.classList.contains('dark-mode');
		if (document.body.classList.contains('theme-grape')) return dark ? 'rgb(239, 205, 249)' : 'rgb(239, 205, 249)';
		if (document.body.classList.contains('theme-slate')) return dark ? 'rgb(223, 233, 238)' : 'rgb(223, 233, 238)';
		if (document.body.classList.contains('theme-sweetpotato')) return dark ? 'rgb(255, 239, 132)' : 'rgb(255, 239, 132)';
		if (document.body.classList.contains('theme-cottoncandy')) return dark ? 'rgb(255, 215, 232)' : 'rgb(255, 215, 232)';
		if (document.body.classList.contains('theme-watermelon')) return dark ? 'rgb(254, 226, 226)' : 'rgb(254, 226, 226)';
		if (document.body.classList.contains('theme-red')) return dark ? 'rgb(239, 154, 154)' : 'rgb(239, 154, 154)';
		if (document.body.classList.contains('theme-orange')) return dark ? 'rgb(255, 204, 128)' : 'rgb(255, 204, 128)';
		if (document.body.classList.contains('theme-gray')) return dark ? 'rgb(189, 189, 189)' : 'rgb(189, 189, 189)';
		if (document.body.classList.contains('theme-yellow')) return dark ? 'rgb(255, 224, 130)' : 'rgb(255, 224, 130)';
		if (document.body.classList.contains('theme-green')) return dark ? 'rgb(174, 213, 129)' : 'rgb(174, 213, 129)';
		return dark ? 'rgb(144, 202, 249)' : 'rgb(146, 203, 250)';
	},
	enumerable: true,
	configurable: true
});
function pushDisplay(text, mean, theme, wc, isSumi, overrideLinkIndex, isStraight, isHanbang, fullHouseChars, historyOverride, isAttack, isDefense, isFlush, isJackpot, onComplete) {
	var len;
	var mode = MODE[$data.room.mode];
	var isKKT = mode == "KKT" || mode == "EKK" || mode == "KAK" || mode == "EAK" || mode == "JKT" || mode == "KWY";
	var isRev = (mode == "KAP" || mode == "KAK" || mode == "EAP" || mode == "EAK" || mode == "JAP");
	var beat = (ACTIVE_BEAT || BEAT)[len = text.length];
	var ta, kkt;
	var i, j = 0;
	var $l;
	var tick = $data.turnTime / 96;
	var sg = $data.turnTime / 12;
	var displayText = text.replace(/</g, '〈').replace(/&/g, '＆').replace(/>/g, '〉');

	// Sumi-Sanggwan Highlight Index: Last Char for Normal, First Char for Reverse

	var linkIdx = -1;
	var linkingIndices = [];

	// Priority 0: 서버에서 전송한 linkIndex 사용 (모든 규칙)
	// 서버의 getLinkIndex 함수가 정확한 시작 인덱스를 계산하여 전송
	if (typeof overrideLinkIndex !== 'undefined' && overrideLinkIndex !== null) {
		linkIdx = overrideLinkIndex;
	}
	// Priority 1: Middle (서버 linkIndex 미지원 시 fallback)
	else if ($data.room.opts.middle) {
		if (isRev) {
			linkIdx = Math.floor((len - 1) / 2); // Reverse: Middle
		} else {
			linkIdx = Math.ceil((len - 1) / 2); // Normal: Middle
		}
	}
	// Priority 2: First
	else if ($data.room.opts.first) {
		if ($data.room.opts.second) {
			// First + Second
			if (isRev) linkIdx = len - 2; // KAP: Back-2
			else linkIdx = 1; // Normal: Front-2 (Index 1)
			if (mode == 'EKT') linkIdx = 1; // EKT: Front-2 (Start index 1)
		} else {
			// First Only
			if (isRev) linkIdx = len - 1; // KAP: Back-1 (End)
			else linkIdx = 0; // Normal: Front-1 (Start)
		}
	}
	// Priority 3: Second
	else if ($data.room.opts.second) {
		if (isRev) linkIdx = 1; // KAP: Front-2
		else linkIdx = len - 2; // Normal: Back-2
	}
	// Default
	else {
		if (isRev) linkIdx = 0; // KAP: Front-1
		else linkIdx = len - 1; // Normal: Back-1
	}

	// [New Logic] Sumi-Sanggwan Highlight Index
	var sumiIdx = linkIdx;

	// [Exception] Boomerang Conflict with First Rule (Pure First Only)
	if ($data.room.opts.first && !$data.room.opts.middle && !$data.room.opts.second) {
		// If First rule is active (and no Middle/Second), linking is trivial (Start==Start).
		// Force Boomerang to use Cyclic Linking (End<->Start).
		if (isRev) sumiIdx = 0; // Reverse: Check Start (vs Prev End)
		else sumiIdx = len - 1; // Normal: Check End (vs Prev Start)
	}

	// [New Logic] Linking Indices (Purple)
	if ((RULE[mode].lang == 'en' && mode == 'EKT') || mode == 'KKU') {
		// EKT/KKU Special Multi-Char Logic (3-gram)
		// EKT/KKU Linking usually length 3 (or 2 for First+Second).
		// If First rule active, starting from linkIdx (which is Start for First rule).
		// If Second... 
		// Wait, let's keep it simple based on the start index found.

		var startK = linkIdx;
		if (typeof overrideLinkIndex !== 'undefined' && overrideLinkIndex !== null) {
			// If override is present (Random Rule), assume linkIdx is the correct start index
			// Just highlight 3 chars from there.
			for (var k = startK; k < startK + 3; k++) {
				if (k >= 0 && k < len) linkingIndices.push(k);
			}
		}
		else if ($data.room.opts.middle) {
			// Middle for EKT/KKU: 서버에서 시작 인덱스를 반환 (getLinkIndex)
			// linkIdx는 3글자 연결의 시작 인덱스
			// 예: "ABCDE" (len=5) -> linkIdx=1 -> 강조 인덱스 1,2,3 ("BCD")
			for (var k = startK; k < startK + 3; k++) {
				if (k >= 0 && k < len) linkingIndices.push(k);
			}
		}
		else if ($data.room.opts.first) {
			// ABCDEFGH 예시: First=ABC(0~2), First+Second=BCD(1~3)
			if ($data.room.opts.second) {
				// First+Second: 인덱스 1부터 3글자 (BCD)
				for (var k = 1; k < 4; k++) {
					if (k >= 0 && k < len) linkingIndices.push(k);
				}
			} else {
				// First only: 맨 앞 3글자 (ABC)
				for (var k = 0; k < 3; k++) {
					if (k >= 0 && k < len) linkingIndices.push(k);
				}
			}
		}
		else if ($data.room.opts.second) {
			// Second Rule EKT/KKU: slice(len-4, len-1) - 끝에서 4~2번째 3글자 (EFG)
			// ABCDEFGH 예시: 인덱스 4, 5, 6 (EFG) - 마지막 글자(H) 제외
			var secondStart = len - 4;
			for (var k = 0; k < 3; k++) {
				var idx = secondStart + k;
				if (idx >= 0 && idx < len - 1) linkingIndices.push(idx); // len-1 제외 (마지막 글자 제외)
			}
		}
		else {
			// Default EKT/KKU: slice(-3) - 마지막 3글자
			// linkIdx above: len-1.
			// slice(-3) start index is len-3.
			// Adjust linkIdx to be start?
			// Default logic above gave len-1.
			// Let's override for EKT default.
			if (startK == len - 1) {
				for (var k = 0; k < 3; k++) {
					if (len - 1 - k >= 0) linkingIndices.push(len - 1 - k);
				}
			} else {
				// Fallback
				linkingIndices.push(startK);
			}
		}
	} else {
		// All others (1 char)
		linkingIndices.push(linkIdx);
	}

	$stage.game.display.empty();
	if ($data.room.opts.drg) $stage.game.display.css('box-shadow', '0px 0px 20px ' + getRandomColor());
	else $stage.game.display.css('box-shadow', '');

	if (beat) {
		ta = 'As' + $data._speed;
		beat = beat.split("");
	} else if (RULE[mode].lang == "en" && len < 10) {
		ta = 'As' + $data._speed;
	} else {
		ta = 'Al';
		if (!($data.opts && $data.opts.ns)) vibrate(len);
	}
	kkt = 'K' + $data._speed;

	if (beat) {
		for (i in beat) {
			if (beat[i] == "0") continue;

			var charIdx = isRev ? len - j - 1 : j;
			var isSumiChar = isSumi && (charIdx === sumiIdx);
			var isStraightChar = isStraight && (isRev ? (charIdx === 0) : (charIdx === len - 1));
			var isLinking = (RULE[mode].rule === "Classic") && (linkingIndices.indexOf(charIdx) !== -1);
			var isFullHouseChar = fullHouseChars && fullHouseChars.indexOf(charIdx) !== -1;
			var isLinkPos = linkingIndices.indexOf(charIdx) !== -1;
			var isDefPos = isRev ? (charIdx === len - 1) : (charIdx === 0);

			$stage.game.display.append($l = $("<div>")
				.addClass("display-text")
				.css({ 'float': isRev ? "right" : "left", 'margin-top': -6, 'font-size': 36 })
				.hide()
				.css('color', ($data.room.opts.drg) ? getRandomColor() : "")
				.html(displayText.charAt(charIdx))
			);
			j++;
			addTimeout(function ($l, snd, isSumiChar, isStraightChar, isLinking, isHanbang, originalChar, isFullHouseChar, isLinkPos, isDefPos) {
				var anim = { 'margin-top': 0 };

				playSound(snd);
				if (isHanbang && isLinkPos) {
					playSound('missing');
					$l.css({ 'color': BONUS_COLORS.hanbang });
					anim['font-size'] = 20;
				} else if (isJackpot && isLinkPos) {
					playSound('mission');
					$l.css({ 'color': BONUS_COLORS.jackpot, 'text-shadow': BONUS_COLORS.jackpotShadow });
					anim['font-size'] = 28;
				} else if (isAttack && isLinkPos) {
					playSound('attack');
					$l.css({ 'color': BONUS_COLORS.attack });
					anim['font-size'] = 28;
				} else if (isFlush && isLinkPos) {
					playSound('mission');
					$l.css({ 'color': BONUS_COLORS.flush });
					anim['font-size'] = 28;
				} else if (isSumiChar) {
					playSound('mission');
					$l.css({ 'color': BONUS_COLORS.sumi });
					anim['font-size'] = 24;
				} else if (isStraightChar) {
					playSound('mission');
					$l.css({ 'color': BONUS_COLORS.straight });
					anim['font-size'] = 24;
				} else if (originalChar == $data.mission || matchesEasyMission(originalChar, $data.mission)) {
					playSound('mission');
					$l.css({ 'color': BONUS_COLORS.mission });
					anim['font-size'] = 24;
				} else if (isFullHouseChar) {
					playSound('mission');
					$l.css({ 'color': BONUS_COLORS.fullhouse });
					anim['font-size'] = 24;
				} else if (isDefense && isDefPos) {
					playSound('defence');
					$l.css({ 'color': BONUS_COLORS.defense });
					anim['font-size'] = 28;
				} else if (isLinking) {
					$l.css({ 'color': BONUS_COLORS.linking });
					anim['font-size'] = 20;
				} else {
					anim['font-size'] = 20;
				}
				$l.show().animate(anim, 100);
				// 신 UI(단어 창이 크게 확대됨): 공격·방어·미션 등으로 커진 글자도 다른 글자처럼 곧바로 원래 크기로 돌아옴 (색은 그대로)
				if (NK.active && anim['font-size'] > 20) $l.animate({ 'font-size': 20 }, 200);
			}, Number(i) * tick, $l, ta, isSumiChar, isStraightChar, isLinking, isHanbang, text.charAt(charIdx), isFullHouseChar, isLinkPos, isDefPos);
		}
		i = $stage.game.display.children("div").get(0);
		$(i).css(isRev ? 'margin-right' : 'margin-left', ($stage.game.display.width() - 20 * len) * 0.5);
	} else {
		j = "";
		if (isRev) for (i = 0; i < len; i++) {
			addTimeout(function (t, idx, _h, t_disp) {
				playSound(ta);
				var isSumiChar = isSumi && (idx === sumiIdx);
				var isLinking = linkingIndices.indexOf(idx) !== -1;
				var isStraightChar = isStraight && (idx === 0);
				var isFullHouseChar = fullHouseChars && fullHouseChars.indexOf(idx) !== -1;
				var isLinkPos = linkingIndices.indexOf(idx) !== -1;
				var isDefPos = (idx === len - 1); // Rev: defense char = last char

				if (isHanbang && isLinkPos) {
					playSound('missing');
					j = "<label style='color: " + BONUS_COLORS.hanbang + ";'>" + t_disp + "</label>" + j;
				} else if (isJackpot && isLinkPos) {
					playSound('mission');
					j = "<label style='color: " + BONUS_COLORS.jackpot + "; text-shadow: " + BONUS_COLORS.jackpotShadow + ";'>" + t_disp + "</label>" + j;
				} else if (isAttack && isLinkPos) {
					playSound('attack');
					j = "<label style='color: " + BONUS_COLORS.attack + ";'>" + t_disp + "</label>" + j;
				} else if (isFlush && isLinkPos) {
					playSound('mission');
					j = "<label style='color: " + BONUS_COLORS.flush + ";'>" + t_disp + "</label>" + j;
				} else if (isSumiChar) {
					playSound('mission');
					j = "<label style='color: " + BONUS_COLORS.sumi + ";'>" + t_disp + "</label>" + j;
				} else if (isStraightChar) {
					playSound('mission');
					j = "<label style='color: " + BONUS_COLORS.straight + ";'>" + t_disp + "</label>" + j;
				} else if (t == $data.mission || matchesEasyMission(t, $data.mission)) {
					playSound('mission');
					j = "<label style='color: " + BONUS_COLORS.missionRev + ";'>" + t_disp + "</label>" + j;
				} else if (isFullHouseChar) {
					playSound('mission');
					j = "<label style='color: " + BONUS_COLORS.fullhouse + ";'>" + t_disp + "</label>" + j;
				} else if (isDefense && isDefPos) {
					playSound('defence');
					j = "<label style='color: " + BONUS_COLORS.defense + ";'>" + t_disp + "</label>" + j;
				} else if (isLinking) {
					j = "<label style='color: " + BONUS_COLORS.linking + ";'>" + t_disp + "</label>" + j;
				} else {
					j = ($data.room.opts.drg ? ("<label style='color:" + getRandomColor() + "'>" + t_disp + "</label>") : t_disp) + j;
				}
				$stage.game.display.html(j);
			}, Number(i) * sg / len, text[len - i - 1], len - i - 1, isHanbang, displayText[len - i - 1]);
		}
		else for (i = 0; i < len; i++) {
			addTimeout(function (t, idx, _h, t_disp) {
				playSound(ta);
				var isSumiChar = isSumi && (idx === sumiIdx);
				var isStraightChar = isStraight && (idx === len - 1); // Normal: Last char
				var isLinking = (RULE[mode].rule === "Classic") && (linkingIndices.indexOf(idx) !== -1);
				var isFullHouseChar = fullHouseChars && fullHouseChars.indexOf(idx) !== -1;
				var isLinkPos = linkingIndices.indexOf(idx) !== -1;
				var isDefPos = (idx === 0); // Normal: defense char = first char

				if (isHanbang && isLinkPos) {
					playSound('missing');
					j += "<label style='color: " + BONUS_COLORS.hanbang + ";'>" + t_disp + "</label>";
				} else if (isJackpot && isLinkPos) {
					playSound('mission');
					j += "<label style='color: " + BONUS_COLORS.jackpot + "; text-shadow: " + BONUS_COLORS.jackpotShadow + ";'>" + t_disp + "</label>";
				} else if (isAttack && isLinkPos) {
					playSound('attack');
					j += "<label style='color: " + BONUS_COLORS.attack + ";'>" + t_disp + "</label>";
				} else if (isFlush && isLinkPos) {
					playSound('mission');
					j += "<label style='color: " + BONUS_COLORS.flush + ";'>" + t_disp + "</label>";
				} else if (isSumiChar) {
					playSound('mission');
					j += "<label style='color: " + BONUS_COLORS.sumi + ";'>" + t_disp + "</label>";
				} else if (isStraightChar) {
					playSound('mission');
					j += "<label style='color: " + BONUS_COLORS.straight + ";'>" + t_disp + "</label>";
				} else if (t == $data.mission || matchesEasyMission(t, $data.mission)) {
					playSound('mission');
					j += "<label style='color: " + BONUS_COLORS.mission + ";'>" + t_disp + "</label>";
				} else if (isFullHouseChar) {
					playSound('mission');
					j += "<label style='color: " + BONUS_COLORS.fullhouse + ";'>" + t_disp + "</label>";
				} else if (isDefense && isDefPos) {
					playSound('defence');
					j += "<label style='color: " + BONUS_COLORS.defense + ";'>" + t_disp + "</label>";
				} else if (isLinking) {
					j += "<label style='color: " + BONUS_COLORS.linking + ";'>" + t_disp + "</label>";
				} else {
					j += ($data.room.opts.drg ? ("<label style='color:" + getRandomColor() + "'>" + t_disp + "</label>") : t_disp);
				}
				$stage.game.display.html(j);
			}, Number(i) * sg / len, text[i], i, isHanbang, displayText[i]);
		}
	}
	addTimeout(function () {
		for (i = 0; i < 3; i++) {
			addTimeout(function (v) {
				if (isKKT) {
					if (v == 1) return;
					else playSound('kung');
				}
				(beat ? $stage.game.display.children(".display-text") : $stage.game.display)
					.css('font-size', 21)
					.animate({ 'font-size': 20 }, tick);
			}, i * tick * 2, i);
		}
		addTimeout(pushHistory, tick * 4, (historyOverride !== undefined ? historyOverride : displayText), mean, theme, wc);
		if (!isKKT) playSound(kkt);
		if (onComplete) addTimeout(onComplete, tick * 4 + 50);
	}, sg);
}
function pushHint(hint) {
	var v = processWord("", hint);
	var $obj;

	$stage.game.hints.append(
		$obj = $("<div>").addClass("hint-item")
			.append($("<label>").html(v))
			.append($("<div>").addClass("expl").css({ 'white-space': "normal", 'width': 200 }).html(v.html()))
	);
	if (!mobile) $obj.width(0).animate({ width: 215 });
	global.expl($obj);
}
function pushHistory(text, mean, theme, wc) {
	var $v, $w, $x;
	var wcs = wc ? wc.split(',') : [], wd = {};
	var val;
	var displayText = badWords(text);  // 표시용 텍스트는 비속어 필터링

	$stage.game.history.prepend($v = $("<div>")
		.addClass("ellipse history-item")
		.width(0)
		.animate({ width: 200 })
		.css('color', ($data.room.opts.drg) ? getRandomColor() : "")
		.html(displayText)
	);
	$w = $stage.game.history.children();
	if ($w.length > 6) {
		$w.last().remove();
	}
	val = processWord(text, mean, theme, wcs);
	/*val = mean;
	if(theme) val = "<label class='history-theme-c'>&lt;" + theme + "&gt;</label> " + val;*/

	wcs.forEach(function (item) {
		if (wd[item]) return;
		if (!L['class_' + item]) return;
		wd[item] = true;
		$v.append($("<label>").addClass("history-class").html(L['class_' + item]));
	});
	$v.append($w = $("<div>").addClass("history-mean ellipse").append(val))
		.append($x = $("<div>").addClass("expl").css({ 'width': 200, 'white-space': "normal" })
			.html("<h5 style='color: #FFFFFF; margin-bottom: 4px;'>" + displayText + "</h5><h5 style='color: #BBBBBB;'>" + val.html() + "</h5>")
		);
	global.expl($v);
}

function loadSounds(list, callback, silent) {
	var remain = list.length;
	var onDone = function () {
		if (NK.active && !silent) NK.loadProgress((list.length - remain + 1) / list.length);
		if (--remain <= 0) {
			if (callback) callback();
		} else if (!silent) {
			loading(L['loadRemain'] + remain);
		}
	};

	if (remain === 0) {
		if (callback) callback();
		return;
	}

	list.forEach(function (v) {
		getAudio(v.key, v.value, onDone);
	});
}
function getAudio(k, url, cb) {
	var req = new XMLHttpRequest();

	req.open("GET", /*($data.PUBLIC ? "http://jjo.kr" : "") +*/ url);
	req.responseType = "arraybuffer";
	req.onload = function (e) {
		if (audioContext) audioContext.decodeAudioData(e.target.response, function (buf) {
			$sound[k] = buf;
			if (cb) cb();
		}, onErr); else onErr();
	};
	function onErr(err) {
		$sound[k] = new AudioSound(url);
		if (cb) cb();
	}
	function AudioSound(url) {
		var my = this;

		this.audio = new Audio(url);
		this.audio.load();
		this.start = function () {
			my.audio.play();
		};
		this.stop = function () {
			my.audio.currentTime = 0;
			my.audio.pause();
		};
	}
	req.send();
}
function playBGM(key, force) {
	var old = $data.bgm;
	$data.bgm = null;
	if (old) old.stop();

	if ($data.bgmList && $data.bgmList[key] && !$sound[key]) {
		getAudio(key, $data.bgmList[key], function () {
			// If different BGM was requested while loading, don't play this one
			// However, we don't have a good way to track "requested" BGM here without more state.
			// But since we just stopped previous BGM, let's assume if we match logic we play.
			$data.bgm = playSound(key, true);
		});
		return;
	}

	return $data.bgm = playSound(key, true);
}
// 나가도 라운드가 끝나지 않는(ewq가 거짓인) 게임 모드는 진행 중인 BGM이 게임 그 자체라서, 설정 저장 등으로 끊지 않아야 함
function isGameBGMKept() {
	var r = $data.room && $data.room.gaming && RULE[MODE[$data.room.mode]];

	return !!r && !r.ewq;
}
function stopBGM() {
	var old = $data.bgm;
	$data.bgm = null;
	if (old) old.stop();
}
function playSound(key, loop) {
	var src, sound;
	var mute = (loop && $data.muteBGM) || (!loop && $data.muteEff);
	var vol = loop ? $data.BGMVolume : $data.EffectVolume;
	if (typeof vol === 'undefined') vol = 1;

	sound = $sound[key] || $sound.missing;
	if (window.hasOwnProperty("AudioBuffer") && sound instanceof AudioBuffer) {
		src = audioContext.createBufferSource();
		src.startedAt = audioContext.currentTime;
		src.loop = loop;
		src.buffer = sound;
		if (loop) {
			src.loopStart = 0;
			src.loopEnd = sound.duration;
			src.onended = function () {
				if ($data.bgm === src) {
					$data.bgm = playSound(key, true);
				}
			};
		}

		var gain = audioContext.createGain();
		gain.gain.value = mute ? 0 : vol;
		src.connect(gain);
		gain.connect(audioContext.destination);
		src.gainNode = gain;
	} else {
		if (sound.audio.readyState) sound.audio.currentTime = 0;
		sound.audio.loop = loop || false;
		sound.audio.volume = mute ? 0 : vol;
		src = sound;
	}
	if ($_sound[key]) $_sound[key].stop();
	$_sound[key] = src;
	src.key = key;
	src.__BGM = loop;
	src.start();
	/*if(sound.readyState) sound.currentTime = 0;
	sound.loop = loop || false;
	sound.volume = ((loop && $data.muteBGM) || (!loop && $data.muteEff)) ? 0 : 1;
	sound.play();*/

	return src;
}
function stopAllSounds() {
	var i;

	for (i in $_sound) $_sound[i].stop();
}
// 사운드팩에 없는 파일의 대체 팩 (예: 차누 팩에 없는 소리는 오리지널 팩 것을 사용)
var SOUND_PACK_FALLBACK = { "차누": "오리지널" };
// 팩에 filename이 있으면 팩 경로, 없으면 대체 팩 경로, 그것도 없으면 null (호출부가 기본 경로 = 끄투여름 소리 유지)
// 끄투여름은 폴더가 없으므로 끄투겨울을 포함한 모든 팩은 마지막에 끄투여름으로 돌아감 (겨울에 '기본'이 끄투겨울이어도 같음)
function resolvePackSoundPath(packs, pack, filename) {
	var seen = {};
	while (pack && !seen[pack.name]) {
		if (pack.files.indexOf(filename) != -1) return "/media/kkutu/" + pack.name + "/" + filename;
		seen[pack.name] = true;
		var fbName = SOUND_PACK_FALLBACK[pack.name];
		pack = fbName ? packs.find(function (p) { return p.name === fbName; }) : null;
	}
	return null;
}
function changeSoundPack(newPackName, callback) {
	// 현재 재생 중인 BGM/소리 중지 (리듬/자음퀴즈 진행 중에는 $_sound에 든 BGM도 끊기므로 통째로 유지)
	if (!isGameBGMKept()) {
		stopBGM();
		stopAllSounds();
	}

	// 사운드 팩 목록 가져오기
	$.get("/soundpacks", function (packs) {
		var packName = effectiveSoundPackName(newPackName);
		var newPack = packs.find(function (p) { return p.name === packName; });
		var i;

		// 기본 사운드 리스트 구성
		var soundList = [
			{ key: "k", value: "/media/kkutu/k.mp3" },
			{ key: "lobby", value: "/media/kkutu/LobbyBGM.mp3" },
			{ key: "jaqwi", value: "/media/kkutu/JaqwiBGM.mp3" },
			{ key: "jaqwiF", value: "/media/kkutu/JaqwiFastBGM.mp3" },
			{ key: "game_start", value: "/media/kkutu/game_start.mp3" },
			{ key: "round_start", value: "/media/kkutu/round_start.mp3" },
			{ key: "fail", value: "/media/kkutu/fail.mp3" },
			{ key: "timeout", value: "/media/kkutu/timeout.mp3" },
			{ key: "lvup", value: "/media/kkutu/lvup.mp3" },
			{ key: "Al", value: "/media/kkutu/Al.mp3" },
			{ key: "success", value: "/media/kkutu/success.mp3" },
			{ key: "missing", value: "/media/kkutu/missing.mp3" },
			{ key: "mission", value: "/media/kkutu/mission.mp3" },
			{ key: "kung", value: "/media/kkutu/kung.mp3" },
			{ key: "horr", value: "/media/kkutu/horr.mp3" },
			{ key: "attack", value: "/media/common/attack.mp3" },
			{ key: "defence", value: "/media/common/defence.mp3" },
			{ key: "moondust", value: "/media/common/moondust.opus" }
		];
		for (i = 0; i <= 10; i++) {
			soundList.push(
				{ key: "T" + i, value: "/media/kkutu/T" + i + ".mp3" },
				{ key: "K" + i, value: "/media/kkutu/K" + i + ".mp3" },
				{ key: "As" + i, value: "/media/kkutu/As" + i + ".mp3" }
			);
		}

		// 사운드 팩에 있는 파일로 경로 교체
		if (newPack) {
			soundList.forEach(function (s) {
				var filename = s.value.split('/').pop();
				var packPath = resolvePackSoundPath(packs, newPack, filename);
				if (packPath) s.value = packPath;
			});
		}

		// 새 사운드 로드 (silent=true로 오버레이 없이 로드)
		loadSounds(soundList, function () {
			// 로비에 있으면 로비 BGM 재생 (리플레이 중에는 제외)
			if (!$data._replay && (!$data.room || !$data.room.gaming)) {
				playBGM("lobby");
			}
			if (callback) callback();
		}, true);
	});
}