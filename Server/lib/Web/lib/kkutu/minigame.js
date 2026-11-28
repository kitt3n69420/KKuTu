// ===== 이벤트가 없을 때의 미니게임 (이벤트 창 #event-mini-panel. PC·모바일, 기존·신 UI 공용) =====
// 진행 중인 이벤트가 하나도 없으면 이벤트 창을 열 때마다 네 가지 중 하나를 무작위로 보여 준다. 손님도 할 수 있음.
// 기록이 남는 게임이 아니라서 아무것도 저장하지 않음 (창을 다시 열면 1단계부터). 최고 단계를 깨면 최고 단계를 계속 한다.
var MINI_GAMES = ['memory', 'color', 'puzzle', 'maze'];
var MINI_MAX = { memory: 15, color: 17, puzzle: 15, maze: 13 };
// 다른 색 찾기: 단계별 색 차이 (R·G·B 세 값을 모두 이만큼 밝게 또는 어둡게). 마지막 단계는 2
var MINI_COLOR_DIFF = [64, 52, 42, 34, 28, 23, 19, 16, 13, 11, 9, 7, 6, 5, 4, 3, 2];
// 그림 짝 맞추기 그림 (Font Awesome 4 아이콘, 색). 최대 32쌍을 이 중에서 무작위로 고름
var MINI_ICONS = [
	['heart', '#E5484D'], ['star', '#F5B400'], ['leaf', '#2EA043'], ['music', '#8E4EC6'], ['bell', '#F08C00'],
	['cloud', '#4DABF7'], ['bolt', '#FAB005'], ['tree', '#2F9E44'], ['gift', '#E64980'], ['coffee', '#A9743A'],
	['rocket', '#5C7CFA'], ['plane', '#228BE6'], ['car', '#F03E3E'], ['bicycle', '#12B886'], ['anchor', '#1971C2'],
	['key', '#E8A317'], ['umbrella', '#BE4BDB'], ['camera', '#868E96'], ['diamond', '#15AABF'], ['trophy', '#F59F00'],
	['paw', '#C47A3D'], ['bug', '#40C057'], ['lemon-o', '#E6B800'], ['futbol-o', '#7950F2'], ['fire', '#FD7E14'],
	['moon-o', '#FCC419'], ['puzzle-piece', '#4C6EF5'], ['birthday-cake', '#F06595'], ['flask', '#20C997'], ['magnet', '#E03131'],
	['ship', '#1C7ED6'], ['home', '#FF8787'], ['globe', '#339AF0'], ['book', '#A61E4D'], ['scissors', '#868E96'],
	['paint-brush', '#9775FA'], ['gamepad', '#5F3DC4'], ['lightbulb-o', '#F59F00'], ['flag', '#D9480F'], ['headphones', '#0CA678']
];
var miniG = null; // 지금 판 (새 판을 그리면 바뀌므로, 늦게 도는 setTimeout은 miniG !== M이면 아무것도 안 함)

function drawMiniGame() {
	miniStart(MINI_GAMES[Math.floor(Math.random() * MINI_GAMES.length)], 1);
}
function miniShuffle(a) {
	for (var i = a.length - 1; i > 0; i--) {
		var j = Math.floor(Math.random() * (i + 1)), t = a[i];
		a[i] = a[j];
		a[j] = t;
	}
	return a;
}
function miniStart(game, level) {
	var $panel = $("#event-mini-panel");
	var max = MINI_MAX[game];
	var M = miniG = { game: game, max: max, level: Math.max(1, Math.min(max, level)), moves: 0, done: false };

	$(document).off('keydown.minimaze');
	M.$name = $("<div>").addClass("mini-name").text(L['miniName_' + game]);
	M.$status = $("<div>").addClass("mini-status");
	M.$board = $("<div>").addClass("mini-board");
	$panel.empty().append(
		$("<div>").addClass("mini-intro").text(L['miniIntro']),
		$("<div>").addClass("mini-head").append(M.$name, $("<div>").addClass("mini-level").text(L['miniLevel'].replace("{V1}", M.level).replace("{V2}", max)), M.$status),
		M.$board,
		$("<div>").addClass("mini-help").text(L['miniHelp_' + game])
	);
	if (game === 'memory') miniMemory(M);
	else if (game === 'color') miniColor(M);
	else if (game === 'puzzle') miniPuzzle(M);
	else miniMaze(M);
}
function miniSetStatus(M, key, v) {
	M.$status.text(L[key].replace("{V1}", v));
}
// 판을 깼을 때: 판 위에 [다음 단계]·(최고 단계면) [한 번 더] 단추
function miniClear(M) {
	var last = M.level >= M.max;
	var next = Math.min(M.max, M.level + 1);

	M.done = true;
	M.$board.append($("<div>").addClass("mini-clear").append(
		$("<div>").addClass("mini-clear-title").text(last ? L['miniClearMax'] : L['miniClear']),
		$("<button>").addClass("mini-btn").text(last ? L['miniAgain'] : L['miniNext']).on('click', function () { miniStart(M.game, next); })
	));
}

// --- 그림 짝 맞추기: 8장에서 단계마다 4장씩 늘어 64장까지. 배치는 칸이 가장 크게 보이는 줄 수로 ---
function miniMemory(M) {
	var n = 4 + M.level * 4;
	var icons = miniShuffle(MINI_ICONS.slice()).slice(0, n / 2);
	var deck = miniShuffle(icons.concat(icons));
	var gap = 4;
	var fit = miniFit(n, M.$board.width(), M.$board.height(), gap);
	var $grid = $("<div>").addClass("mini-grid").css({ width: fit.cols * (fit.size + gap) - gap, gap: gap + "px" });
	var open = [], left = n / 2, timer = null;

	// 틀린 두 장은 잠깐 보여 주고 덮음. 그 사이에 다른 칸을 누르면 바로 덮고 넘어감
	function cover() {
		clearTimeout(timer);
		open.forEach(function ($c) { $c.removeClass("mini-open"); });
		open = [];
	}
	miniSetStatus(M, 'miniTries', 0);
	deck.forEach(function (ic) {
		var $c = $("<div>").addClass("mini-card").css({ width: fit.size, height: fit.size, fontSize: Math.round(fit.size * 0.5) })
			.append($("<div>").addClass("mini-card-in").append(
				$("<div>").addClass("mini-card-back"),
				$("<div>").addClass("mini-card-front").append($("<i>").addClass("fa fa-" + ic[0]).css('color', ic[1]))
			));

		$c.on('click', function () {
			if (M.done || $c.hasClass("mini-open")) return;
			if (open.length === 2) cover();
			$c.addClass("mini-open");
			open.push($c);
			if (open.length < 2) return;
			miniSetStatus(M, 'miniTries', ++M.moves);
			if (open[0].data('icon') !== open[1].data('icon')) {
				timer = setTimeout(cover, 800);
				return;
			}
			open.forEach(function ($o) { $o.addClass("mini-done"); });
			open = [];
			if (--left === 0) miniClear(M);
		}).data('icon', ic[0]);
		$grid.append($c);
	});
	M.$board.append($grid);
}
// n칸을 W×H 안에 놓을 때 칸이 가장 커지는 열 수 (칸은 80px까지, 같으면 열이 많은 쪽). 마지막 줄이 비는 배치는 덜 좋아함
function miniFit(n, W, H, gap) {
	var best = null;

	for (var c = 1; c <= n; c++) {
		var r = Math.ceil(n / c);
		var size = Math.min(80, Math.floor(Math.min((W - gap * (c - 1)) / c, (H - gap * (r - 1)) / r)));
		var score = n % c ? size * 0.8 : size;

		if (!best || score >= best.score) best = { cols: c, size: size, score: score };
	}
	return best;
}

// --- 다른 색 찾기: 4×4에서 두 단계마다 한 줄씩 늘어 12×12까지. 틀리면 정답을 보여 주고 1단계부터 ---
function miniColor(M) {
	var d = MINI_COLOR_DIFF[M.level - 1];
	var n = Math.min(12, 4 + Math.floor((M.level - 1) / 2));
	var gap = n > 9 ? 2 : n > 6 ? 3 : 4;
	var cell = Math.floor((Math.min(M.$board.width(), M.$board.height()) - gap * (n - 1)) / n);
	var base = miniBaseColor(d);
	var sign = Math.random() < 0.5 ? -1 : 1;
	var odd = base.map(function (v) { return v + sign * d; });
	var answer = Math.floor(Math.random() * n * n);
	var $grid = $("<div>").addClass("mini-grid").css({ width: n * (cell + gap) - gap, gap: gap + "px" });
	var $tiles = [];

	miniSetStatus(M, 'miniColorDiff', d);
	for (var i = 0; i < n * n; i++) {
		$tiles.push($("<div>").addClass("mini-color").css({ width: cell, height: cell, backgroundColor: "rgb(" + (i === answer ? odd : base).join(",") + ")" })
			.on('click', miniColorPick.bind(null, M, i, answer, $tiles)));
	}
	M.$board.append($grid.append($tiles));
}
function miniColorPick(M, i, answer, $tiles) {
	if (M.done) return;
	M.done = true;
	if (i === answer) {
		$tiles[i].addClass("mini-right");
		setTimeout(function () { if (miniG === M) miniStart(M.game, M.level + 1); }, 350);
		return;
	}
	$tiles[i].addClass("mini-wrong");
	$tiles[answer].addClass("mini-answer");
	M.$status.text(L['miniWrong']);
	setTimeout(function () { if (miniG === M) miniStart(M.game, 1); }, 1300);
}
// 너무 칙칙하지 않게 HSL에서 고른 뒤, 다른 색(±d)이 0~255를 벗어나지 않게 자름
function miniBaseColor(d) {
	var h = Math.random() * 360, s = 0.45 + Math.random() * 0.3, l = 0.45 + Math.random() * 0.2;
	var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
	var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];

	return rgb.map(function (v) { return Math.max(d, Math.min(255 - d, Math.round((v + m) * 255))); });
}

// --- 숫자 퍼즐: 3×3(8퍼즐)에서 10×10(99퍼즐)까지. 홀수 단계는 정사각형, 짝수 단계는 그 사이에 세로가 한 줄 더 많은 판
// (3×3 → 가로 3·세로 4 → 4×4 → 4·5 → … → 10×10). 빈칸과 같은 줄의 숫자를 누르면 그 사이 숫자가 한꺼번에 밀림 ---
function miniPuzzle(M) {
	var w = 3 + Math.floor((M.level - 1) / 2);
	var h = w + (M.level % 2 ? 0 : 1);
	var gap = w > 7 ? 2 : 3;
	var cell = Math.floor(Math.min((M.$board.width() - gap * (w - 1)) / w, (M.$board.height() - gap * (h - 1)) / h));
	var tiles = miniPuzzleBoard(w, h);
	var $grid = $("<div>").addClass("mini-puzzle").css({ width: w * (cell + gap) - gap, height: h * (cell + gap) - gap });
	var $t = {};

	function place(v, i) {
		$t[v].css({ left: (i % w) * (cell + gap), top: Math.floor(i / w) * (cell + gap) }).toggleClass("mini-ok", v === i + 1);
	}
	function slide(i) {
		var b = tiles.indexOf(0), step, j;

		if (M.done) return;
		if (i % w === b % w) step = i > b ? w : -w;
		else if (Math.floor(i / w) === Math.floor(b / w)) step = i > b ? 1 : -1;
		else return;
		for (j = b; j !== i; j += step) {
			tiles[j] = tiles[j + step];
			place(tiles[j], j);
			M.moves++;
		}
		tiles[i] = 0;
		miniSetStatus(M, 'miniMoves', M.moves);
		if (miniPuzzleSolved(tiles)) miniClear(M);
	}
	M.$name.text(L['miniName_puzzle'].replace("{V1}", w * h - 1));
	miniSetStatus(M, 'miniMoves', 0);
	tiles.forEach(function (v, i) {
		if (!v) return;
		$t[v] = $("<div>").addClass("mini-tile").text(v)
			.css({ width: cell, height: cell, lineHeight: cell + "px", fontSize: Math.round(cell * (w > 5 ? 0.38 : 0.42)) })
			.on('click', function () { slide(tiles.indexOf(v)); });
		$grid.append($t[v]);
		place(v, i);
	});
	M.$board.append($grid);
}
// 풀 수 있게 섞은 가로 w·세로 h 판 (0 = 빈칸). 가로가 홀수면 뒤바뀐 쌍의 수가 짝수,
// 가로가 짝수면 (뒤바뀐 쌍 + 빈칸이 아래에서 몇째 줄인지)가 홀수여야 풀림.
// 안 풀리는 배치면 빈칸이 아닌 두 칸을 맞바꿔서 풀리게 함. 처음부터 맞춰진 판은 다시 섞음
function miniPuzzleBoard(w, h) {
	var a, i, j, inv, k;

	do {
		a = [];
		for (i = 0; i < w * h; i++) a.push(i);
		miniShuffle(a);
		inv = 0;
		for (i = 0; i < a.length; i++) for (j = i + 1; j < a.length; j++) if (a[i] && a[j] && a[i] > a[j]) inv++;
		if (w % 2 ? inv % 2 : (inv + h - Math.floor(a.indexOf(0) / w)) % 2 === 0) {
			i = a[0] ? 0 : 2;
			j = a[1] ? 1 : 2;
			k = a[i];
			a[i] = a[j];
			a[j] = k;
		}
	} while (miniPuzzleSolved(a));
	return a;
}
function miniPuzzleSolved(a) {
	for (var i = 0; i < a.length - 1; i++) if (a[i] !== i + 1) return false;
	return true;
}

// --- 미로 탈출: 6×6에서 단계마다 2칸씩 늘어 30×30까지. 왼쪽 위에서 출발해 오른쪽 아래 깃발까지 ---
var MINI_DIRS = { up: [0, -1, 1, 4], right: [1, 0, 2, 8], down: [0, 1, 4, 1], left: [-1, 0, 8, 2] }; // dx, dy, 이 칸의 벽, 옆 칸의 벽
var MINI_KEYS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down', 65: 'left', 87: 'up', 68: 'right', 83: 'down' };

function miniMaze(M) {
	var n = 4 + M.level * 2;
	var walls = miniMakeMaze(n);
	var $pad = $("<div>").addClass("mini-pad");
	var pos = 0, seen = { 0: true };
	var cs, size, cell, cv, ctx, dpr, primary;

	['up', 'left', 'down', 'right'].forEach(function (k) {
		$pad.append($("<button>").addClass("mini-pad-" + k).append($("<i>").addClass("fa fa-arrow-" + k)).on('click', function () { go(k); }));
	});
	M.$board.after($pad);
	size = Math.min(M.$board.width(), M.$board.height()) - 2;
	cell = Math.floor(size / n);
	size = cell * n + 2; // 바깥 벽 두께(2px)가 잘리지 않게 1px씩 여유
	dpr = window.devicePixelRatio || 1;
	cv = $("<canvas>").addClass("mini-maze").css({ width: size, height: size }).attr({ width: size * dpr, height: size * dpr })[0];
	M.$board.append(cv);
	ctx = cv.getContext('2d');
	cs = window.getComputedStyle(M.$board[0]);
	primary = window.getComputedStyle(document.body).getPropertyValue('--color-primary').trim() || "#4A90E2";

	function draw() {
		var i, x, y;

		ctx.setTransform(dpr, 0, 0, dpr, 1 * dpr, 1 * dpr);
		ctx.clearRect(-1, -1, size, size);
		// 지나온 칸
		ctx.fillStyle = primary;
		ctx.globalAlpha = 0.15;
		for (i in seen) ctx.fillRect((i % n) * cell, Math.floor(i / n) * cell, cell, cell);
		ctx.globalAlpha = 1;
		// 출구 깃발
		ctx.fillStyle = "#2EA043";
		ctx.fillRect((n - 1) * cell + 2, (n - 1) * cell + 2, cell - 4, cell - 4);
		ctx.fillStyle = "#FFFFFF";
		ctx.font = Math.round(cell * 0.6) + "px FontAwesome";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("", (n - 0.5) * cell, (n - 0.5) * cell);
		// 벽
		ctx.strokeStyle = cs.color;
		ctx.lineWidth = 2;
		ctx.lineCap = "round";
		ctx.beginPath();
		for (i = 0; i < n * n; i++) {
			x = (i % n) * cell;
			y = Math.floor(i / n) * cell;
			if (walls[i] & 1) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
			if (walls[i] & 2) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
			if (walls[i] & 4) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
			if (walls[i] & 8) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
		}
		ctx.stroke();
		// 나
		ctx.fillStyle = primary;
		ctx.beginPath();
		ctx.arc((pos % n + 0.5) * cell, (Math.floor(pos / n) + 0.5) * cell, cell * 0.32, 0, Math.PI * 2);
		ctx.fill();
	}
	function go(k) {
		var d = MINI_DIRS[k];

		if (M.done || miniG !== M || walls[pos] & d[2]) return;
		pos += d[1] * n + d[0];
		seen[pos] = true;
		miniSetStatus(M, 'miniMoves', ++M.moves);
		draw();
		if (pos === n * n - 1) miniClear(M);
	}
	// 방향키·WASD: 창이 보이고, 글자 입력 칸에 있지 않을 때만
	$(document).on('keydown.minimaze', function (e) {
		var k = MINI_KEYS[e.which];

		if (!k || e.ctrlKey || e.altKey || e.metaKey) return;
		if ($(e.target).is("input, textarea, select, [contenteditable]")) return;
		if (!$("#event-mini-panel").is(":visible")) return;
		e.preventDefault();
		go(k);
	});
	miniSetStatus(M, 'miniMoves', 0);
	draw();
	// 깃발 글꼴(FontAwesome)이 아직 안 들어왔으면 들어온 뒤 다시 그림
	if (document.fonts && document.fonts.load) document.fonts.load("12px FontAwesome").then(function () { if (miniG === M) draw(); });
}
// 벽 비트: 1 위, 2 오른쪽, 4 아래, 8 왼쪽. 깊이 우선으로 파서 모든 칸이 한 길로 이어진 미로
function miniMakeMaze(n) {
	var walls = [], seen = [], stack = [0], i;

	for (i = 0; i < n * n; i++) walls[i] = 15;
	seen[0] = true;
	while (stack.length) {
		var cur = stack[stack.length - 1], x = cur % n, y = Math.floor(cur / n);
		var opts = [];

		for (var k in MINI_DIRS) {
			var d = MINI_DIRS[k], nx = x + d[0], ny = y + d[1];

			if (nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny * n + nx]) opts.push(d);
		}
		if (!opts.length) {
			stack.pop();
			continue;
		}
		d = opts[Math.floor(Math.random() * opts.length)];
		i = (y + d[1]) * n + x + d[0];
		walls[cur] &= ~d[2];
		walls[i] &= ~d[3];
		seen[i] = true;
		stack.push(i);
	}
	return walls;
}
