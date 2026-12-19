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

// 2주년 모레미 오락실 판정 코드. 창(body-render.js arc*)이 이걸로 게임을 돌리고, 서버(major.js /event/arcade/finish)가
// 같은 씨앗값·입력 기록으로 다시 돌려 점수를 정한다. 어디서 돌려도 같은 결과가 나오게 정수 계산만 쓴다 (Math.sin·나눗셈 소수 금지).
// 입력 비트: 1 왼쪽, 2 오른쪽, 4 위, 8 아래, 16 누르기(스페이스). 1초에 TPS번 진행. 입력 기록 = [바뀐 틱, 비트, 바뀐 틱, 비트, ...] (보낼 때는 밑줄로 이음)
// 게임은 특정 게임을 본뜨지 않고 장르만 빌림: 0 끝말 뱀, 1 자모 쏘기, 2 모레미 달리기
// st.ding = 점수를 얻은 일(맞는 낱말·벽돌 깨기·조각 줍기) 수. 창이 이게 늘면 득점 소리를 냄
var ArcadeSim = (function () {
	var TPS = 30;
	var MAX_TICKS = TPS * 300; // 한 판 최대 5분
	var BL = 1, BR = 2, BU = 4, BD = 8, BA = 16;

	// 씨앗값 난수 (정수만): st.rs에 상태를 둠
	function rnd(st) {
		var t;

		st.rs = (st.rs + 0x6D2B79F5) | 0;
		t = Math.imul(st.rs ^ (st.rs >>> 15), 1 | st.rs);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return (t ^ (t >>> 14)) >>> 0;
	}
	function rndInt(st, n) { return rnd(st) % n; }

	// 한글 조립: 기본 자음 14개·기본 모음 10개 → 첫소리·가운뎃소리 번호
	var CONSO = ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
	var CHO = [0, 2, 3, 5, 6, 7, 9, 11, 12, 14, 15, 16, 17, 18];
	var VOWEL = ["ㅏ", "ㅑ", "ㅓ", "ㅕ", "ㅗ", "ㅛ", "ㅜ", "ㅠ", "ㅡ", "ㅣ"];
	var JUNG = [0, 2, 4, 6, 8, 12, 13, 17, 18, 20];
	function compose(c, v) { return String.fromCharCode(0xAC00 + (CHO[c] * 21 + JUNG[v]) * 28); }

	// ===== 0. 끝말 뱀 =====
	// 판 15×17칸 (칸은 가로:세로 3:2라 낱말 하나가 한 칸에 들어감). 뱀이 지금 낱말을 들고 다니고, 낱말 셋 중 지금 낱말의 끝 글자(두음법칙 포함)로 시작하는 것을 먹으면 점수·한 칸 자람.
	// 틀린 낱말을 먹으면 두 칸 줄고(세 칸보다 짧아지지는 않음) 연속이 끊김. 벽·내 몸에 부딪치면 끝. 낱말은 쉬운 두 글자 우리말만 (사전에 있고 외래어 아님)
	var SNAKE_WORDS = ("가방 가지 가수 가구 가위 감자 강물 개미 거미 고기 공기 과자 국자 기차 기린 김치 나비 나라 낙타 날개 남자 냄비 녹차 누나 눈물 다리 달력 "
		+ "도시 도마 동물 마음 머리 모자 물감 미소 바다 바지 박수 반지 방석 방울 배추 벌레 보리 비누 사과 사자 상자 새우 소리 수박 시장 신발 아기 아이 안개 "
		+ "여우 열매 오리 오이 우산 우유 의자 이마 자리 장갑 장미 저녁 접시 조개 종이 지도 지구 참새 책상 초록 치마 친구 타조 토끼 파도 포도 피리 하늘 호박 "
		+ "호수 화분 휴지 위치 미역 역사 기분 분수 수레 구슬 슬기 거울 산새 새벽 벽돌 돌담 담요 요리 이웃 웃음 음악 악기 마차 차표 표정 정답 답장 장난 난로 "
		+ "지혜 혜성 성벽 대추 추석 석류 유리 이슬 마루 가루 시소 소풍 풍경 경찰 찰떡 떡국 국수 수염 염소 반찬 찬물 물개 개울 일기 인형 형제 제비 비옷 옷장 "
		+ "장화 화가 자석 석탄 탄산 산수 수영 영화 화살 살구 연필 필통 통닭 닭장 장구 기념 육지 이삭 삭발 발톱 톱니 도로 봇짐 짐승 승리 이자 거북 북극 극장 "
		+ "장모 요일 일출 출구 구조 위로 위험 험담 담장 지갑 갑옷 울보 보물 기적 적군 군인 인사 낚시 막대 네모 모기 기침 침대 대화 일등 등대 대장 장군 트집 "
		+ "집안 안경 경기 기둥 둥지 장사 라면 면도 도장 장마 방학 학생 생일 꿀벌 벌꿀 꿀떡 기사 사슬 움집 판사 바늘 늘보 이끼 끼니 노루 매미 틀니").split(" ");
	var SW = 15, SH = 17;
	var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // 0 오른쪽, 1 아래, 2 왼쪽, 3 위

	// 끝 글자로 이을 수 있는 첫 글자들 (두음법칙: ㄹ → ㅇ/ㄴ, ㄴ → ㅇ)
	function dueum(ch) {
		var c = ch.charCodeAt(0) - 0xAC00, cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28;
		var Y = [2, 6, 7, 12, 17, 20], out = [ch];
		function mk(n) { return String.fromCharCode(0xAC00 + n * 588 + jung * 28 + jong); }

		if (cho === 5) out.push(Y.indexOf(jung) !== -1 ? mk(11) : mk(2));
		if (cho === 2 && Y.indexOf(jung) !== -1) out.push(mk(11));
		return out;
	}
	function snakeBusy(st, x, y) {
		var i;

		for (i = 0; i < st.body.length; i++) if (st.body[i][0] === x && st.body[i][1] === y) return true;
		for (i = 0; i < st.foods.length; i++) if (st.foods[i].x === x && st.foods[i].y === y) return true;
		return false;
	}
	function snakeSpawn(st) {
		var heads = dueum(st.word.charAt(1));
		var good = [], tricky = [], other = [], picks = [], i, w, k, tries, x, y, hx = st.body[0][0], hy = st.body[0][1];

		for (i = 0; i < SNAKE_WORDS.length; i++) {
			w = SNAKE_WORDS[i];
			if (w === st.word) continue;
			if (heads.indexOf(w.charAt(0)) !== -1) good.push(w);
			else if (w.charAt(1) === st.word.charAt(1)) tricky.push(w); // 끝 글자가 같아 헷갈리는 낱말
			else other.push(w);
		}
		picks.push({ w: good[rndInt(st, good.length)], ok: true });
		picks.push({ w: tricky.length ? tricky[rndInt(st, tricky.length)] : other[rndInt(st, other.length)], ok: false });
		picks.push({ w: other[rndInt(st, other.length)], ok: false });
		st.foods = [];
		for (k = 0; k < picks.length; k++) {
			for (tries = 0; tries < 200; tries++) {
				x = rndInt(st, SW);
				y = rndInt(st, SH);
				if (Math.abs(x - hx) + Math.abs(y - hy) < 3) continue;
				if (!snakeBusy(st, x, y)) break;
			}
			if (tries < 200) st.foods.push({ x: x, y: y, w: picks[k].w, ok: picks[k].ok });
		}
		// 자리를 섞어서 맞는 낱말이 늘 첫째로 놓이지 않게 (그리는 순서만 바뀜)
		if (st.foods.length > 1) {
			k = rndInt(st, st.foods.length);
			i = st.foods[0];
			st.foods[0] = st.foods[k];
			st.foods[k] = i;
		}
	}
	function snakeInit(st) {
		st.body = [[6, 8], [5, 8], [4, 8], [3, 8]];
		st.dir = 0;
		st.want = -1;
		st.every = 6;
		st.wait = 6;
		st.grow = 0;
		st.combo = 0;
		st.eaten = 0;
		st.word = SNAKE_WORDS[rndInt(st, SNAKE_WORDS.length)];
		st.foods = [];
		st.hit = null; // 마지막으로 먹은 것 {ok, tick} (창이 번쩍임에 씀)
		snakeSpawn(st);
	}
	function snakeStep(st, bits) {
		var order = [[BL, 2], [BR, 0], [BU, 3], [BD, 1]], i, nx, ny, f, grow, head;

		for (i = 0; i < 4; i++) {
			if ((bits & order[i][0]) && order[i][1] % 2 !== st.dir % 2) { st.want = order[i][1]; break; }
		}
		if (--st.wait > 0) return;
		st.wait = st.every;
		if (st.want >= 0) { st.dir = st.want; st.want = -1; }
		head = st.body[0];
		nx = head[0] + DX[st.dir];
		ny = head[1] + DY[st.dir];
		grow = st.grow > 0;
		if (nx < 0 || ny < 0 || nx >= SW || ny >= SH) { st.over = true; return; }
		for (i = 0; i < st.body.length - (grow ? 0 : 1); i++) {
			if (st.body[i][0] === nx && st.body[i][1] === ny) { st.over = true; return; }
		}
		st.body.unshift([nx, ny]);
		if (grow) st.grow--;
		else st.body.pop();
		for (i = 0; i < st.foods.length; i++) {
			f = st.foods[i];
			if (f.x !== nx || f.y !== ny) continue;
			if (f.ok) {
				st.score += 10 + 5 * Math.min(st.combo, 10);
				st.ding++;
				st.combo++;
				st.eaten++;
				st.grow++;
				st.word = f.w;
				st.every = Math.max(4, 6 - Math.floor(st.eaten / 8));
			} else {
				st.combo = 0;
				st.body.splice(Math.max(3, st.body.length - 2), 2);
			}
			st.hit = { ok: f.ok, tick: st.tick, w: f.w };
			snakeSpawn(st);
			return;
		}
	}

	// ===== 1. 자모 쏘기 =====
	// 판 240×320 (1점 = 16칸 단위). 자모 벽돌 8칸짜리 줄이 위에서 천천히 내려오고, 맨 윗줄이 다 들어오면 그 위에 새 줄이 붙음.
	// 아래 대포를 칸 단위로 옮기고(누르면 한 칸, 누르고 있으면 이어서) 누르기(또는 위)를 누를 때마다 한 발 쏘면 그 칸의 맨 아래 벽돌이 깨짐
	// (누르고만 있으면 이어 쏘지 않음: 쓸어 쏘기보다 골라 쏘기가 낫게. 쉬는 틱 안에 누른 것은 쉬는 틱이 끝날 때 나감).
	// 벽돌 하나 5점, 자음 뒤에 모음을 깨면 글자가 되어 덤 30점. 8초마다 내려오는 속도가 빨라짐. 벽돌이 선에 닿으면 끝
	// 값은 봇으로 맞춤 (2026-12-18): 사람 흉내 봇 중앙값 약 1250~1850점, 움직이지 않고 쏘기만 하면 약 200점
	var U = 16;
	var SHW = 240 * U, SHH = 320 * U;
	var COLS = 8, CELL_W = 28 * U, CELL_H = 14 * U, CELL_GAP = 2 * U, CELL_LEFT = 1 * U, ROW_H = CELL_H + CELL_GAP;
	var GUN_Y = 292 * U, LINE_Y = 272 * U, SHOT_W = 4 * U, SHOT_H = 8 * U, SHOT_SPEED = 12 * U, SHOT_COOL = 6;
	var MOVE_DELAY = 8, MOVE_REPEAT = 3; // 누르고 있으면 8틱 뒤부터 3틱마다 한 칸
	var START_ROWS = 8, START_FALL = 2, LEVEL_TICKS = TPS * 8; // 내려오는 빠르기는 1/16점 단위 (2 = 한 줄에 128틱)
	function shootRow(st, y) {
		var c, v;

		for (c = 0; c < COLS; c++) {
			v = rndInt(st, 2) === 1;
			st.blocks.push({ c: c, y: y, v: v, j: v ? rndInt(st, VOWEL.length) : rndInt(st, CONSO.length) });
		}
		st.top = y;
	}
	function shootInit(st) {
		var r;

		st.blocks = [];
		st.shots = [];
		for (r = START_ROWS - 1; r >= 0; r--) shootRow(st, r * ROW_H);
		st.col = 3;
		st.pb = 0; // 지난 틱 입력 (막 누른 것을 가림)
		st.rep = 0;
		st.cool = 0;
		st.fire = 0; // 쏘려고 누른 것 (쉬는 틱이 끝나면 나감)
		st.level = 1;
		st.fall = START_FALL;
		st.cho = -1; // 글자를 만들려고 기다리는 자음
		st.made = null; // 마지막에 만든 글자 {ch, tick}
		st.tray = []; // 최근에 깬 자모 (창 표시용)
	}
	function shootBreak(st, b) {
		st.score += 5;
		st.ding++;
		st.tray.push(b.v ? VOWEL[b.j] : CONSO[b.j]);
		if (st.tray.length > 6) st.tray.shift();
		if (b.v) {
			if (st.cho >= 0) {
				st.score += 30;
				st.made = { ch: compose(st.cho, b.j), tick: st.tick };
			}
			st.cho = -1;
		} else st.cho = b.j;
	}
	function shootStep(st, bits) {
		var press = bits & ~st.pb, dir = 0, i, k, s, b, low, left = [];

		st.pb = bits;
		if (press & BL) { dir = -1; st.rep = MOVE_DELAY; }
		else if (press & BR) { dir = 1; st.rep = MOVE_DELAY; }
		else if ((bits & (BL | BR)) && --st.rep <= 0) { dir = bits & BL ? -1 : 1; st.rep = MOVE_REPEAT; }
		st.col = Math.max(0, Math.min(COLS - 1, st.col + dir));
		if (st.cool > 0) st.cool--;
		if (press & (BA | BU)) st.fire = 1;
		if (st.fire && st.cool === 0) {
			st.fire = 0;
			st.shots.push({ c: st.col, y: GUN_Y - SHOT_H });
			st.cool = SHOT_COOL;
		}
		if (st.tick % LEVEL_TICKS === LEVEL_TICKS - 1) { st.level++; st.fall++; }
		for (i = 0; i < st.blocks.length; i++) st.blocks[i].y += st.fall;
		st.top += st.fall;
		while (st.top > 0) shootRow(st, st.top - ROW_H);
		// 먼저 쏜 총알부터: 그 칸의 맨 아래 벽돌 밑면을 지나면 깸
		for (i = 0; i < st.shots.length; i++) {
			s = st.shots[i];
			s.y -= SHOT_SPEED;
			low = -1;
			for (k = 0; k < st.blocks.length; k++) {
				b = st.blocks[k];
				if (b.c === s.c && (low < 0 || b.y > st.blocks[low].y)) low = k;
			}
			if (low >= 0 && s.y < st.blocks[low].y + CELL_H) {
				shootBreak(st, st.blocks[low]);
				st.blocks.splice(low, 1);
				continue;
			}
			if (s.y + SHOT_H > 0) left.push(s);
		}
		st.shots = left;
		for (i = 0; i < st.blocks.length; i++) {
			if (st.blocks[i].y + CELL_H >= LINE_Y) { st.over = true; return; }
		}
	}

	// ===== 2. 모레미 달리기 =====
	// 판 320×160 (1점 = 16칸 단위). 모레미가 저절로 달리고, 누르기(또는 위)로 뛰어 장애물을 넘음 (길게 누르면 더 높이).
	// 16점 갈 때마다 1점, 떠 있는 글자 조각을 주우면 20점. 갈수록 빨라짐. 장애물에 부딪치면 끝
	var RW = 320 * U, GROUND = 136 * U;
	var PX = 40 * U, PW = 18 * U, PH = 22 * U;
	var GRAV = 10, JUMP = 140, CUT = 60; // 끝까지 누르면 약 0.9초 동안 61점 높이까지
	var OBS = [[12, 18], [14, 28], [22, 14], [10, 22]]; // 장애물 [너비, 높이]
	var PIECE = 12 * U;
	function runnerInit(st) {
		st.py = GROUND - PH;
		st.vy = 0;
		st.ground = true;
		st.held = false;
		st.spd = 48;
		st.dist = 0;
		st.obs = [];
		st.pieces = [];
		st.gap = 120 * U; // 다음 장애물까지 남은 거리
		st.got = 0;
		st.pick = null; // 마지막으로 주운 조각 {ch, tick}
	}
	function runnerStep(st, bits) {
		var jump = !!(bits & (BA | BU)), i, o, p, minGap, kind;

		if (jump && st.ground && !st.held) { st.vy = -JUMP; st.ground = false; }
		if (!jump && st.vy < -CUT) st.vy = -CUT; // 일찍 떼면 낮게
		st.held = jump;
		if (!st.ground) {
			st.vy += GRAV;
			st.py += st.vy;
			if (st.py >= GROUND - PH) { st.py = GROUND - PH; st.vy = 0; st.ground = true; }
		}
		if (st.tick % (TPS * 5) === TPS * 5 - 1) st.spd = Math.min(120, st.spd + 2);
		st.dist += st.spd;
		st.score = Math.floor(st.dist / (16 * U)) + st.got * 20;
		for (i = st.obs.length - 1; i >= 0; i--) {
			o = st.obs[i];
			o.x -= st.spd;
			if (o.x + o.w < 0) { st.obs.splice(i, 1); continue; }
			if (PX + 2 * U < o.x + o.w && PX + PW - 2 * U > o.x && st.py + PH > GROUND - o.h + 2 * U) { st.over = true; return; }
		}
		for (i = st.pieces.length - 1; i >= 0; i--) {
			p = st.pieces[i];
			p.x -= st.spd;
			if (p.x + PIECE < 0) { st.pieces.splice(i, 1); continue; }
			if (PX < p.x + PIECE && PX + PW > p.x && st.py < p.y + PIECE && st.py + PH > p.y) {
				st.got++;
				st.ding++;
				st.pick = { ch: p.ch, tick: st.tick };
				st.pieces.splice(i, 1);
			}
		}
		st.gap -= st.spd;
		if (st.gap <= 0) {
			kind = OBS[rndInt(st, st.tick > TPS * 20 ? 4 : 3)];
			st.obs.push({ x: RW, w: kind[0] * U, h: kind[1] * U });
			minGap = st.spd * 34; // 뛰어서 넘고 내려올 거리(약 28틱)보다 넉넉히
			st.gap = minGap + rndInt(st, 160) * U;
			if (rndInt(st, 2)) st.pieces.push({
				x: RW + kind[0] * U + ((st.gap >> 1) - PIECE / 2 | 0), y: GROUND - (30 + rndInt(st, 40)) * U,
				ch: rndInt(st, 2) ? CONSO[rndInt(st, CONSO.length)] : VOWEL[rndInt(st, VOWEL.length)]
			});
		}
	}

	var GAMES = [
		{ id: "snake", init: snakeInit, step: snakeStep },
		{ id: "shooter", init: shootInit, step: shootStep },
		{ id: "runner", init: runnerInit, step: runnerStep }
	];

	function init(game, seed) {
		var st = { game: game, rs: seed | 0, tick: 0, score: 0, ding: 0, over: false };

		GAMES[game].init(st);
		return st;
	}
	function step(st, bits) {
		if (st.over) return;
		GAMES[st.game].step(st, bits & 31);
		st.tick++;
		if (st.tick >= MAX_TICKS) st.over = true;
	}
	// 입력 기록이 올바른지 (틱은 0 이상·늘어나기만·MAX_TICKS 미만, 비트는 0~31)
	function validLog(log) {
		var i, last = -1;

		if (!Array.isArray(log) || log.length % 2 || log.length > 20000) return false;
		for (i = 0; i < log.length; i += 2) {
			if (!(log[i] === (log[i] | 0)) || log[i] <= last || log[i] >= MAX_TICKS) return false;
			if (!(log[i + 1] === (log[i + 1] | 0)) || log[i + 1] < 0 || log[i + 1] > 31) return false;
			last = log[i];
		}
		return true;
	}
	// 씨앗값과 입력 기록으로 처음부터 다시 돌림. until = 창이 그만둔 틱(그 틱까지만, 없으면 끝날 때까지)
	function replay(game, seed, log, until) {
		var st, bits = 0, k = 0, end;

		if (!GAMES[game] || !validLog(log)) return null;
		st = init(game, seed);
		end = Math.min(MAX_TICKS, until > 0 ? until : MAX_TICKS);
		while (!st.over && st.tick < end) {
			while (k < log.length && log[k] === st.tick) { bits = log[k + 1]; k += 2; }
			step(st, bits);
		}
		return { score: st.score, ticks: st.tick, over: st.over };
	}

	return {
		TPS: TPS, MAX_TICKS: MAX_TICKS, BITS: { L: BL, R: BR, U: BU, D: BD, A: BA },
		GAMES: GAMES.map(function (g) { return g.id; }),
		init: init, step: step, replay: replay, validLog: validLog,
		heads: function (w) { return dueum(w.charAt(w.length - 1)); }, // 끝말 뱀: 이 낱말 뒤에 올 수 있는 첫 글자들 (창 안내용)
		// 창이 그릴 때 쓰는 값
		UNIT: U,
		SNAKE: { W: SW, H: SH },
		SHOOT: { W: SHW, H: SHH, COLS: COLS, CELL_W: CELL_W, CELL_H: CELL_H, CELL_GAP: CELL_GAP, CELL_LEFT: CELL_LEFT, GUN_Y: GUN_Y, LINE_Y: LINE_Y, SHOT_W: SHOT_W, SHOT_H: SHOT_H, CONSO: CONSO, VOWEL: VOWEL },
		RUNNER: { W: RW, H: 160 * U, GROUND: GROUND, PX: PX, PW: PW, PH: PH, PIECE: PIECE }
	};
})();
if (typeof module !== "undefined" && module.exports) module.exports = ArcadeSim;
