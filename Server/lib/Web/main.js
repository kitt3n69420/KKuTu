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

/**
 * 볕뉘 수정사항:
 * Login 을 Passport 로 수행하기 위한 수정
 */

var WS = require("ws");
var Express = require("express");
var Exession = require("express-session");
var RedisStore = require("connect-redis")(Exession);
var Parser = require("body-parser");
var Server = Express();
var DB = require("./db");
//볕뉘 수정 구문삭제 (28)
var JLog = require("../sub/jjlog");
var ErrorReport = require("../sub/error-report");
var WebInit = require("../sub/webinit");
var GLOBAL = require("../sub/global.json");
var GuestState = require("../sub/guest-state");
var PunishmentLog = require("../sub/punishment-log");
var Secure = require("../sub/secure");
//볕뉘 수정
var passport = require("passport");
//볕뉘 수정 끝
var { validateInput } = require("./validators");
var Const = require("../const");
var https = require("https");
var fs = require("fs");
var path = require("path");

var Language = {
  ko_KR: require("./lang/ko_KR.json"),
  en_US: require("./lang/en_US.json"),
  ja_JP: require("./lang/ja_JP.json"),
  nya: require("./lang/nya.json"),
  lol: require("./lang/lol.json"),
  nyaj: require("./lang/nyaj.json"),
};
// 상점 아이템 이름·설명이 비어 있으면 넘어갈 언어 (lol은 칼럼이 없어 늘 영어로)
var SHOP_FALLBACK = { en_US: "ko_KR", ja_JP: "en_US", nya: "ko_KR", nyaj: "ja_JP", lol: "en_US" };
//볕뉘 수정
var ROUTES = ["major", "consume", "admin", "login", "dictsearch"];
//볕뉘 수정 끝
var page = WebInit.page;
var gameServers = [];
var _noticeCache = { text: null, banner: null, activeIds: [], at: 0 };
var RHYTHM_SONGS = require("./rhythm-songs"); // 리듬 게임류 곡 선택(spk) 목록 + 채보 레벨
var NOTICE_CACHE_TTL = 300000; // 5분 (이벤트는 자주 바뀌지 않음)

WebInit.MOBILE_AVAILABLE = ["portal", "main", "kkutu"];

require("../sub/checkpub");

JLog.info("<< KKuTu Web >>");
// 처리되지 않은 promise rejection도 Node 기본 동작으로 여기로 들어온다.
// 오류 로그 채널로 보낸 뒤 기본 동작처럼 종료한다.
process.on("uncaughtException", function (err) {
  JLog.error(`ERROR OCCURRED ON THE WEB SERVER! ${err && err.stack || err}`);
  ErrorReport.flush(5000).then(function () { process.exit(1); });
});
Server.set("views", __dirname + "/views");
Server.set("view engine", "pug");
// 방화벽에서 Cloudflare IP 대역만 허용하므로 X-Forwarded-For를 신뢰해도 안전함
Server.set("trust proxy", true);
// CF-Connecting-IP가 있으면 req.ip를 이 값으로 덮어씀 (X-Forwarded-For보다 체인 신뢰 문제가 없음)
Server.use(function (req, res, next) {
  var cfIp = req.headers["cf-connecting-ip"];
  if (cfIp) Object.defineProperty(req, "ip", { value: cfIp, configurable: true });
  next();
});
Server.use(Express.static(__dirname + "/public", { maxAge: "1d", etag: true }));
// 요청 타임아웃: DB hang 시 연쇄 커넥션 고갈 방지
Server.use(function (req, res, next) {
  res.setTimeout(15000, function () {
    if (!res.headersSent) {
      res.status(503).json({ error: "Service Timeout" });
    }
  });
  next();
});
// 관리 페이지 상점 저장(POST /gwalli/shop)은 보이는 품목 전체를 한 번에 보내 기본 제한(100KB)을 넘으므로
// 여기서 읽지 않고 routes/admin.js가 세션으로 관리자인지 확인한 뒤 큰 제한으로 읽는다
var urlencodedBody = Parser.urlencoded({ extended: true });
Server.use(function (req, res, next) {
  if (req.method === "POST" && req.path === "/gwalli/shop") return next();
  urlencodedBody(req, res, next);
});
Server.use(function (req, res, next) {
  res.locals.activeEventNotice = _noticeCache.text;
  res.locals.activeEventBanner = _noticeCache.banner;
  res.locals.activeEventIds = _noticeCache.activeIds || [];
  var now = Date.now();
  if (now - _noticeCache.at >= NOTICE_CACHE_TTL) {
    _noticeCache.at = now;
    DB.event.find().on(function ($events) {
      var active = ($events || []).filter(function (ev) { return Const.isEventActive(ev); });
      _noticeCache.activeIds = active.map(function (ev) { return ev._id; });
      if (!active.length) {
        _noticeCache.text = null;
        _noticeCache.banner = null;
      } else {
        active.sort(function (a, b) {
          if (b.start !== a.start) return b.start - a.start;
          return (a.end - a.start) - (b.end - b.start);
        });
        var top = active[0];
        var n = top.notice;
        _noticeCache.text = (n && n.trim()) ? n : null;
        // 배너 규칙: 이미지는 "/event/<이벤트ID>.png", 링크는 ID의 "kkn"을 "events"로 바꾼 "/event/<...>.html"
        _noticeCache.banner = {
          image: "/event/" + top._id + ".png",
          link: "/event/" + top._id.replace("kkn", "events") + ".html",
          // 신 UI 포탈의 이벤트 기간 표시용 (1970년이면 해마다 같은 날짜)
          start: top.start,
          end: top.end
        };
      }
    });
  }
  next();
});
Server.use(
  Exession({
    store: new RedisStore({
      client: require("redis").createClient(),
      ttl: 3600 * 12
    }),
    secret: GLOBAL.SESSION_SECRET || "kkutu",
    resave: false,
    saveUninitialized: false,
    // maxAge 미지정 시 브라우저 세션 쿠키(브라우저/탭 종료 시 소멸)가 되어,
    // 모바일 브라우저가 백그라운드에서 종료되는 경우 등에 로그인이 조기에 풀림.
    // Redis 세션 store의 ttl(12시간)과 맞춘다.
    cookie: { maxAge: 3600 * 12 * 1000 },
  }),
);
//볕뉘 수정
Server.use(passport.initialize());
Server.use(passport.session());
Server.use((req, res, next) => {
  if (req.session.passport) {
    delete req.session.passport;
  }
  next();
});
Server.use((req, res, next) => {
  if (Const.IS_SECURED || Const.WAF) {
    if (req.protocol == "http") {
      let url = "https://" + req.hostname + ":" + Const.MAIN_PORTS[0] + req.path;
      res.status(302).redirect(url);
    } else {
      next();
    }
  } else {
    next();
  }
});
//볕뉘 수정 끝
/* use this if you want

DDDoS = new DDDoS({
  maxWeight: 6,
  checkInterval: 10000,
  rules: [{
    regexp: "^/(cf|dict|gwalli)",
    maxWeight: 20,
    errorData: "429 Too Many Requests"
  }, {
    regexp: ".*",
    errorData: "429 Too Many Requests"
  }]
});
DDDoS.rules[0].logFunction = DDDoS.rules[1].logFunction = function(ip, path){
  JLog.warn(`DoS from IP ${ip} on ${path}`);
};
Server.use(DDDoS.express());*/

WebInit.init(Server, true);
DB.ready = function () {
  setInterval(function () {
    var q = ["createdAt", { $lte: Date.now() - 3600000 * 12 }];

    DB.session.remove(q).on();
  }, 600000);
  setInterval(function () {
    gameServers.forEach(function (v) {
      if (v.socket && v.socket.readyState === 1) v.socket.send(`{"type":"seek"}`);
      else v.seek = null;
    });
  }, 4000);
  JLog.success("DB is ready.");

  DB.kkutu_shop_desc.find().on(function ($docs) {
    var i, j;

    for (i in Language) flush(i);
    function flush(lang) {
      var db;

      Language[lang].SHOP = db = {};
      for (j in $docs) {
        db[$docs[j]._id] = [shopText($docs[j], "name", lang), shopText($docs[j], "desc", lang)];
      }
    }
    function shopText(doc, field, lang) {
      var v = doc[`${field}_${lang}`];

      while (!v && SHOP_FALLBACK[lang]) {
        lang = SHOP_FALLBACK[lang];
        v = doc[`${field}_${lang}`];
      }
      return v;
    }
  });
  if (Const.IS_SECURED || Const.WAF) {
    Server.listen(80); // HTTP Rewrite
    const options = Secure();
    https.createServer(options, Server).listen(Const.MAIN_PORTS[0]);
  } else {
    Server.listen(Const.MAIN_PORTS[0]); //HTTP 접속
  }
};
Const.MAIN_PORTS.forEach(function (v, i) {
  var KEY = process.env["WS_KEY"];
  var protocol;
  var protocol = Const.IS_SECURED || Const.WAF ? "wss" : "ws";
  gameServers[i] = new GameClient(KEY, `${protocol}://${GLOBAL.GAME_SERVER_HOST}:${(Const.MASTER_PORTS && Const.MASTER_PORTS[i]) || v + 30}/${KEY}`);
});
function GameClient(id, url) {
  var my = this;
  var reconnectAttempts = 0;
  var reconnectDelays = [3000, 5000, 10000, 15000]; // 1st~4th: 3s, 5s, 10s, 15s
  var maxReconnectDelay = 30000; // 5th+ : 30 seconds

  my.id = id;
  my.url = url;

  function connect() {
    my.socket = new WS(url, { perMessageDeflate: false, rejectUnauthorized: false });

    my.socket.on("open", function () {
      JLog.info(`Game server #${my.id} connected`);
      reconnectAttempts = 0; // Reset on successful connection
    });

    my.socket.on("error", function (err) {
      JLog.warn(`Game server #${my.id} has an error: ${err.toString()}`);
    });

    my.socket.on("close", function (code) {
      JLog.error(`Game server #${my.id} closed: ${code}`);
      my.socket.removeAllListeners();
      delete my.socket;

      // Auto reconnect with fixed backoff schedule
      reconnectAttempts++;
      var delay = reconnectDelays[reconnectAttempts - 1] || maxReconnectDelay;
      JLog.info(`Game server #${my.id} will reconnect in ${delay / 1000} seconds...`);
      setTimeout(connect, delay);
    });

    my.socket.on("message", function (data) {
      var _data = data;
      var i;

      try {
        data = JSON.parse(data);
      } catch (e) {
        JLog.warn(`Invalid JSON received from game server #${my.id}`);
        return;
      }

      // 파싱된 데이터 검증
      if (typeof data !== "object" || data === null) return;
      // hasOwnProperty를 사용하여 객체 자신의 속성인지 확인
      if (data.hasOwnProperty("__proto__") || data.hasOwnProperty("constructor") || data.hasOwnProperty("prototype")) {
        JLog.warn(`Prototype pollution attempt from game server #${my.id}`);
        return;
      }

      switch (data.type) {
        case "seek":
          my.seek = data.value;
          break;
        case "narrate-friend":
          for (i in data.list) {
            gameServers[i].send("narrate-friend", { id: data.id, s: data.s, stat: data.stat, list: data.list[i] });
          }
          break;
        default:
      }
    });
  }

  my.send = function (type, data) {
    if (!my.socket || my.socket.readyState !== 1) return; // Don't send if not connected
    if (!data) data = {};
    data.type = type;

    my.socket.send(JSON.stringify(data));
  };

  // Start initial connection
  connect();
}
ROUTES.forEach(function (v) {
  require(`./routes/${v}`).run(Server, WebInit.page);
});
// 미디어 파일 목록 캐싱 (서버 시작 시 1회 로드, 5분마다 갱신)
var _mediaCache = { soundpacks: null, bgm: null, commonSounds: null, levelPacks: null };
function refreshMediaCache() {
  var baseDir = path.join(__dirname, "public", "media", "kkutu");
  fs.readdir(baseDir, function (err, files) {
    if (err) { _mediaCache.soundpacks = []; return; }
    var packs = [];
    var pending = files.length;
    if (!pending) { _mediaCache.soundpacks = []; return; }
    files.forEach(function (file) {
      var packPath = path.join(baseDir, file);
      fs.stat(packPath, function (err, stats) {
        if (!err && stats.isDirectory()) {
          fs.readdir(packPath, function (err, packFiles) {
            if (!err) packs.push({ name: file, files: packFiles });
            if (--pending === 0) _mediaCache.soundpacks = packs;
          });
        } else {
          if (--pending === 0) _mediaCache.soundpacks = packs;
        }
      });
    });
  });
  var bgmDir = path.join(__dirname, "public", "media", "bgm");
  fs.readdir(bgmDir, function (err, files) {
    _mediaCache.bgm = err ? [] : files;
  });
  var commonDir = path.join(__dirname, "public", "media", "common");
  fs.readdir(commonDir, function (err, files) {
    _mediaCache.commonSounds = err ? [] : files;
  });
  var lvDir = path.join(__dirname, "public", "img", "kkutu", "lv");
  fs.readdir(lvDir, function (err, files) {
    if (err) { _mediaCache.levelPacks = []; return; }
    _mediaCache.levelPacks = files
      .filter(function (f) { return f.toLowerCase().endsWith('.png') && f !== 'newlv.png'; })
      .map(function (f) { return f.replace(/\.png$/i, ''); });
  });
}
refreshMediaCache();
setInterval(refreshMediaCache, 300000);

Server.get("/soundpacks", function (req, res) {
  res.send(_mediaCache.soundpacks || []);
});

Server.get("/bgm", function (req, res) {
  res.send(_mediaCache.bgm || []);
});

Server.get("/common-sounds", function (req, res) {
  res.send(_mediaCache.commonSounds || []);
});

Server.get("/levelpacks", function (req, res) {
  res.send(_mediaCache.levelPacks || []);
});

Server.get("/", function (req, res) {
  var server = req.query.server;

  // 입력 검증
  if (server !== undefined && !validateInput(server, "number")) {
    return res.status(400).send("Invalid server parameter");
  }

  //볕뉘 수정 구문삭제(220~229, 240)
  // 세션은 Redis 스토어에서 자동 로드되므로 DB 재조회 불필요
  var id = req.session.id;
  if (req.session.profile) {
    if (!global.isPublic) {
      req.session.profile.sid = req.session.id;
    }
    id = req.session.profile.sid || req.session.id;
  }
  var viewName = Const.MAIN_PORTS[server] ? "kkutu" : "portal";
  page(req, res, viewName, {
    _page: "kkutu",
    _script: viewName == "kkutu" ? "game_kkutu" : undefined,
    _id: id,
    PORT: (Const.MASTER_PORTS && Const.MASTER_PORTS[server]) || Const.MAIN_PORTS[server] + 30,
    ROOM_PORT: Const.ROOM_PORTS[server],
    // global.json의 WORKER_RELAY가 켜져 있으면 클라이언트가 이 주소(Worker)로 먼저 접속하고, 실패하면 기존 주소로 돌아간다
    RELAY_HOST: (GLOBAL.WORKER_RELAY && GLOBAL.WORKER_RELAY.ENABLED && GLOBAL.WORKER_RELAY.HOST) || "",
    HOST: req.hostname,
    PROTOCOL: Const.IS_SECURED || Const.WAF ? "wss" : "ws",
    TEST: req.query.test,
    MOREMI_PART: Const.MOREMI_PART,
    AVAIL_EQUIP: Const.AVAIL_EQUIP,
    CATEGORIES: Const.CATEGORIES,
    GROUPS: Const.GROUPS,
    MODE: Const.GAME_TYPE,
    GAME_CATEGORIES: Const.GAME_CATEGORIES,
    CRAZY_MIX: Const.CRAZY_MIX_ENABLED, // global.json CRAZY_MIX_ENABLED: 크레이지 믹스 모드 목록·장르 보이기
    ANNIV_MODE_COLOR: Const.ANNIV.MODE_COLOR, // 1주년: 모드별 별가루 색 (방 만들기 모드 설명 밑에 표시)
    RULE: Const.RULE,
    OPTIONS: Const.OPTIONS,
    NICKNAME_LIMIT: GLOBAL.NICKNAME_LIMIT,
    GUEST_CONNECT_ALLOWED: GuestState.read({
      connect: GLOBAL.GUEST_CONNECT_ALLOWED !== false,
      chat: GLOBAL.GUEST_CHAT_ALLOWED !== false,
    }).connect,
    KO_INJEONG: Const.KO_INJEONG,
    EN_INJEONG: Const.EN_INJEONG,
    JA_INJEONG: Const.JA_INJEONG,
    KO_THEME: Const.KO_THEME,
    EN_THEME: Const.EN_THEME,
    JA_THEME: Const.JA_THEME,
    IJP_EXCEPT: Const.IJP_EXCEPT,
    QUIZ_TOPIC: Const.QUIZ_TOPIC,
    RHYTHM_SONGS: RHYTHM_SONGS,
    ogImage: "https://kkutu-n.xyz/img/kkutu/logo.png",
    ogURL: "https://kkutu-n.xyz/",
    ogTitle: "글자로 놀자! 끄투엔",
    ogDescription: "끝말잇기가 이렇게 박진감 넘치는 게임이었다니!",
  });
});

Server.get("/servers", function (req, res) {
  var list = [];

  gameServers.forEach(function (v, i) {
    list[i] = v.seek;
  });
  res.send({ list: list, max: Const.KKUTU_MAX });
});

//볕뉘 수정 구문 삭제(274~353)

// 처벌 내역은 punishment 테이블에서 매번 읽어 온다. (인게임/디스코드 명령어가 기록)
Server.get("/legal/punishment", function (req, res) {
  DB.punishment
    .find()
    .sort(["createdat", -1], ["_id", -1])
    .on(
      function (rows) {
        page(req, res, "legal/punishment", { punishments: rows.map(PunishmentLog.toView) });
      },
      null,
      function () {
        page(req, res, "legal/punishment", { punishments: [] });
      },
    );
});

Server.get("/legal/:page", function (req, res) {
  if (!validateInput(req.params.page, "string", { maxLength: 50, noSpecialChars: true })) {
    return res.status(400).send("Invalid page parameter");
  }
  page(req, res, "legal/" + req.params.page);
});
