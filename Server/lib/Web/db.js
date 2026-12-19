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

const LANG = ["ko", "en", "ja"];

var PgPool = require("pg").Pool;
var GLOBAL = require("../sub/global.json");
var JLog = require("../sub/jjlog");
var Collection = require("../sub/collection");
var Pub = require("../sub/checkpub");
var Lizard = require("../sub/lizard");

const FAKE_REDIS_FUNC = () => {
	var R = new Lizard.Tail();

	R.go({});
	return R;
};
const FAKE_REDIS = {
	putGlobal: FAKE_REDIS_FUNC,
	getGlobal: FAKE_REDIS_FUNC,
	getScore: FAKE_REDIS_FUNC,
	getPage: FAKE_REDIS_FUNC,
	getSurround: FAKE_REDIS_FUNC
};

Pub.ready = function (isPub) {
	var Redis = require("redis").createClient();
	var Pg = new PgPool({
		user: GLOBAL.PG_USER,
		password: GLOBAL.PG_PASSWORD,
		port: GLOBAL.PG_PORT,
		database: GLOBAL.PG_DATABASE,
		host: GLOBAL.PG_HOST,
		max: 50,
		idleTimeoutMillis: 60000,
		connectionTimeoutMillis: 5000,
		statement_timeout: 8000
	});
	Redis.on('connect', function () {
		connectPg();
	});
	Redis.on('error', function (err) {
		JLog.error("Error from Redis: " + err);
		JLog.alert("Run with no-redis mode.");
		Redis.quit();
		connectPg(true);
	});
	function connectPg(noRedis) {
		// 풀 연결 테스트: 커넥션 1개를 꺼내서 확인 후 즉시 반환
		Pg.connect(function (err, testClient, release) {
			if (err) {
				JLog.error("Error when connect to PostgreSQL server: " + err.toString());
				return;
			}
			release(); // 테스트 커넥션 즉시 풀에 반환

			var redisAgent = noRedis ? null : new Collection.Agent("Redis", Redis);
			// 풀 자체를 origin으로 전달 - 쿼리마다 풀에서 커넥션을 자동 획득/반환
			var mainAgent = new Collection.Agent("Postgres", Pg);

			var DB = exports;
			var i;

			DB.kkutu = {};
			DB.kkutu_cw = {};

			DB.redis = noRedis ? FAKE_REDIS : new redisAgent.Table("KKuTu_Score");
			DB.redis_ksh = noRedis ? FAKE_REDIS : new redisAgent.Table("KKuTu_Score_KSH");
			DB.redis_money = noRedis ? FAKE_REDIS : new redisAgent.Table("KKuTu_Money");
			DB.redisClient = noRedis ? null : Redis; // 가방 잠금(sub/bag-sync.js)용 원본 클라이언트
			for (i in LANG) {
				DB.kkutu[LANG[i]] = new mainAgent.Table("kkutu_" + LANG[i]);
				DB.kkutu_cw[LANG[i]] = new mainAgent.Table("kkutu_cw_" + LANG[i]);
			}
			DB.kkutu_cw_mean = new mainAgent.Table("kkutu_cw_mean_ko"); // 아케이드/기초사전 단어-뜻 조회 전용(한국어 전용)
			DB.kkutu_sudoku = new mainAgent.Table("kkutu_sudoku");
			DB.kkutu_injeong = new mainAgent.Table("kkutu_injeong");
			DB.kkutu_stats = new mainAgent.Table("kkutu_stats");
			DB.kkutu_stats_ko = new mainAgent.Table("kkutu_stats_ko");
			DB.kkutu_stats_en = new mainAgent.Table("kkutu_stats_en");
			DB.kkutu_mission_ko = new mainAgent.Table("kkutu_mission_ko");
			DB.kkutu_mission_en = new mainAgent.Table("kkutu_mission_en");
			DB.kkutu_mission_ja = new mainAgent.Table("kkutu_mission_ja");
			DB.kkutu_classic_ko = new mainAgent.Table("kkutu_classic_ko");
			DB.kkutu_classic_en = new mainAgent.Table("kkutu_classic_en");
			DB.kkutu_shop = new mainAgent.Table("kkutu_shop");
			DB.kkutu_shop_desc = new mainAgent.Table("kkutu_shop_desc");
			DB.crafting = new mainAgent.Table("crafting");
			DB.event = new mainAgent.Table("event");
			DB.itemexc = new mainAgent.Table("itemexc");
			DB.shared_collecting = new mainAgent.Table("shared_collecting");
			DB.event_claim = new mainAgent.Table("event_claim"); // 이벤트 마일스톤 받은 기록 (uid, eventid, tier)
			DB.event_wish = new mainAgent.Table("event_wish"); // 1주년 별에게 비는 소원 (하루 1개, 자정 전까지 수정, 디스코드 승인)
			DB.event_party = new mainAgent.Table("event_party"); // 1주년 파티: 함께 플레이한 최대 인원 기록 (uid, eventid, best)
			DB.event_contrib = new mainAgent.Table("event_contrib"); // 협동 이벤트 개인 기여 (uid, eventid, amount). 성탄 트리의 빛
			DB.event_state = new mainAgent.Table("event_state"); // 2027 벚꽃부터 이벤트 공용 개인 상태 (uid, eventid, key, value). 예: 받을 꽃잎
			DB.kkutu.quiz = new mainAgent.Table("quiz");

			DB.session = new mainAgent.Table("session");
			DB.users = new mainAgent.Table("users");
			/* Enhanced User Block System [S] */
			DB.ip_block = new mainAgent.Table("ip_block");
			/* Enhanced User Block System [E] */
			DB.punishment = new mainAgent.Table("punishment");

			if (exports.ready) exports.ready(Redis, Pg);
			else JLog.warn("DB.onReady was not defined yet.");
		});
	}
};