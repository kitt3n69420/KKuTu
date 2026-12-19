/**
 * 가방 맞추기 (2026-12-18): 한 사람의 핑·가방·착용(users.money·box·equip)을 여러 곳이 같이 고칠 때 서로 덮어쓰지 않게 한다.
 *
 * 1. 잠금(acquire): 읽고 다시 쓰는 일을 한 사람에 하나씩만. 웹 워커(cluster)와 게임 서버가 같은 Redis 키를 쓰므로 프로세스가 달라도 겹치지 않는다.
 *    Redis가 없으면 이 프로세스 안에서만 막는다. 예전에는 길마다 따로(또는 아예 안) 막아서, 되팔기와 착용을 동시에 보내면
 *    되판 아이템이 가방에 돌아오고 핑만 늘었다.
 * 2. 합치기(mergeBox·mergeEquip): 게임 서버는 메모리에 든 값을 통째로 쓰지 않고, 마지막으로 맞춘 값에서 바뀐 만큼만 지금 DB 값에 옮긴다.
 *    예전에는 웹에서 산 뒤 refresh를 보내지 않으면 게임 서버가 산 값을 되돌려(친구 메모 저장·판 끝 저장) 산 아이템이 공짜가 됐다.
 */
var Crypto = require("crypto");
var DB = require("../Web/db");
var JLog = require("./jjlog");

var TTL = 10000; // 잠근 쪽이 풀지 못하고 죽어도 이 시간이 지나면 풀림
var STEP = 25; // 기다릴 때 다시 해 보는 간격 (ms)
var UNLOCK = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
var local = {}; // Redis가 없을 때: 키 -> { token, at }

function redis() {
	var c = DB.redisClient;

	return c && c.connected ? c : null;
}
// uid를 잠그고 cb(release)를 부른다. wait ms 안에 못 잠그면 cb(null)
exports.acquire = function (uid, wait, cb) {
	var key = "KKuTu_BagLock:" + uid;
	var token = Crypto.randomBytes(8).toString("hex");
	var until = Date.now() + wait;
	var mode = null, freed = false;

	function release() {
		if (freed) return;
		freed = true;
		if (mode === "local") {
			if (local[key] && local[key].token === token) delete local[key];
		} else {
			var c = redis();

			if (c) c.eval(UNLOCK, 1, key, token, function () { });
		}
	}
	function retry() {
		if (Date.now() >= until) return cb(null);
		setTimeout(attempt, STEP);
	}
	function tryLocal() {
		var now = Date.now();
		var o = local[key];

		if (o && now - o.at < TTL) return retry();
		local[key] = { token: token, at: now };
		mode = "local";
		cb(release);
	}
	function attempt() {
		var c = redis();

		if (!c) return tryLocal();
		c.set(key, token, "NX", "PX", TTL, function (err, ok) {
			if (err) return tryLocal();
			if (ok !== "OK") return retry();
			mode = "redis";
			cb(release);
		});
	}
	attempt();
};

// 웹 길(Express 핸들러)을 감싼다: 로그인한 사람을 잠근 뒤 핸들러를 부르고, 응답을 보낼 때 푼다.
// 감싸는 길은 모두 저장이 끝난 뒤에 응답해야 한다. 3초 안에 못 잠그면 479(처리 중)
exports.route = function (handler) {
	return function (req, res) {
		if (!req.session || !req.session.profile) return handler(req, res);
		exports.acquire(req.session.profile.id, 3000, function (release) {
			if (!release) return res.json({ error: 479 });
			["send", "json", "end"].forEach(function (m) {
				var orig = res[m];

				res[m] = function () {
					release();
					return orig.apply(res, arguments);
				};
			});
			try {
				handler(req, res);
			} catch (e) {
				release();
				JLog.error("[BAG] " + req.path + " " + (e && e.stack || e));
				if (!res.headersSent) res.json({ error: 500 });
			}
		});
	};
};

function clone(o) {
	return o ? JSON.parse(JSON.stringify(o)) : {};
}
exports.clone = clone;
function count(v) {
	if (v == null) return 0;
	return typeof v === "object" ? Number(v.value) || 0 : Number(v) || 0;
}
function same(a, b) {
	return JSON.stringify(a) === JSON.stringify(b);
}
function keysOf(a, b) {
	var k, o = {};

	for (k in a) o[k] = true;
	for (k in b) o[k] = true;
	return Object.keys(o);
}
// 가방: base(마지막으로 맞춘 값)에서 now(지금 메모리)로 바뀐 칸만 cur(지금 DB 값)에 옮긴 새 가방.
// 개수는 바뀐 만큼 더하고(개수 칸은 0 이하면 지움), 기한 있는 칸({ value, expire })은 기한도 바뀐 만큼 더한다.
// 지운 칸은 그만큼 빼되, 기한 있는 칸은 그사이 다른 곳이 기한을 바꿨으면 둔다.
exports.mergeBox = function (cur, base, now) {
	var out = clone(cur);

	base = base || {};
	now = now || {};
	keysOf(base, now).forEach(function (k) {
		var b = base[k], n = now[k], c = out[k], v;

		if (same(b, n)) return;
		if (n == null) {
			if (c == null) return;
			if (typeof b === "object" && typeof c === "object") {
				if (c.expire === b.expire) delete out[k];
				return;
			}
			v = count(c) - count(b);
		} else if (typeof n === "object" || typeof b === "object") {
			if (c == null) {
				if (b == null) out[k] = clone(n);
				return;
			}
			if (typeof c !== "object") {
				out[k] = count(c) + count(n) - count(b);
				if (out[k] <= 0) delete out[k];
				return;
			}
			c.value = count(c) + count(n) - count(b);
			if (typeof n === "object" && typeof b === "object" && n.expire && b.expire) c.expire += n.expire - b.expire;
			return;
		} else v = count(c) + count(n) - count(b);
		if (v <= 0) delete out[k];
		else if (typeof c === "object") c.value = v;
		else out[k] = v;
	});
	return out;
};
// 착용: base에서 now로 바뀐 자리만 cur에 옮긴다. 그사이 다른 곳이 그 자리를 바꿨으면 그쪽을 둔다.
exports.mergeEquip = function (cur, base, now) {
	var out = clone(cur);

	base = base || {};
	now = now || {};
	keysOf(base, now).forEach(function (p) {
		if (base[p] === now[p] || out[p] !== base[p]) return;
		if (now[p] == null) delete out[p];
		else out[p] = now[p];
	});
	return out;
};
