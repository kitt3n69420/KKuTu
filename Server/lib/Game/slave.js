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

var WebSocket = require("ws");
var File = require("fs");
var Const = require("../const");
var https = require("https");
var Secure = require("../sub/secure");
var ProfanityFilter = require("../sub/profanity-filter");
var { validateInput, checkPrototypePollution } = require("../Web/validators");
var Server;
var HTTPS_Server;

if (Const.IS_SECURED || Const.WAF) {
  const options = Secure();
  HTTPS_Server = https.createServer(options).listen(global.test ? Const.TEST_PORT + 30 : process.env["KKUTU_PORT"]);
  Server = new WebSocket.Server({ server: HTTPS_Server });
} else {
  Server = new WebSocket.Server({
    port: global.test ? Const.TEST_PORT + 30 : process.env["KKUTU_PORT"],
    perMessageDeflate: false,
  });
}
var Master = require("./master");
var KKuTu = require("./kkutu");
var Lizard = require("../sub/lizard");
var MainDB = require("../Web/db");
var JLog = require("../sub/jjlog");
var TableLoader = require("../sub/table-loader");
var GLOBAL = require("../sub/global.json");
var LANG_DATA = {
  'ko_KR': require("../Web/lang/ko_KR.json"),
  'en_US': require("../Web/lang/en_US.json"),
  'ja_JP': require("../Web/lang/ja_JP.json"),
  'nya':   require("../Web/lang/nya.json"),
  'lol':   require("../Web/lang/lol.json"),
  'nyaj':  require("../Web/lang/nyaj.json")
};

function sendTip(client, langData, idx) {
  var tips = langData.tips;
  var num = String(idx + 1).padStart(2, '0');
  var total = String(tips.length).padStart(2, '0');
  client.send("chat", {
    notice: true,
    value: "[" + num + "/" + total + "] " + tips[idx],
    head: "TIP"
  });
}
// 이구동성: 게임 중에는 참가자의 채팅을 막는다 (관전자는 채팅 가능)
function isUnisonMuted(room, $c) {
  return !!(room && room.gaming && room.rule && room.rule.rule === "Unison" && room.game && room.game.seq && room.game.seq.indexOf($c.id) !== -1);
}
// 이구동성·그림퀴즈: 게임 중에는 방 안에서 귓속말을 보낼 수 없다
function isWhisperBlocked(room) {
  return !!(room && room.gaming && Const.NO_WHISPER_RULES.indexOf((Const.getRule(room.mode) || {}).rule) !== -1);
}

var DIC = {};
var DNAME = {};
var ROOM = {};
var RESERVED = {};

const CHAN = process.env["CHANNEL"];
const DEVELOP = Master.DEVELOP;
const GUEST_PERMISSION = Master.GUEST_PERMISSION;
const ENABLE_ROUND_TIME = Master.ENABLE_ROUND_TIME;
const ENABLE_FORM = Master.ENABLE_FORM;
const MODE_LENGTH = Master.MODE_LENGTH;

JLog.info(`<< KKuTu Server:${Server.options.port} >>`);

process.on("uncaughtException", function (err) {
  var text = `:${process.env["KKUTU_PORT"]} [${new Date().toLocaleString()}] ERROR: ${err.toString()}\n${err.stack}`;

  for (var i in DIC) {
    DIC[i].send("dying");
  }
  File.appendFile("../KKUTU_ERROR.log", text, function (res) {
    JLog.error(`ERROR OCCURRED! This worker will die in 10 seconds.`, err);
    console.log(text);
  });
  setTimeout(function () {
    process.exit();
  }, 10000);
});
// 이슈 4 진단: promise 체인 내부 throw가 슬레이브를 죽이는 경로 추적
process.on("unhandledRejection", function (reason, promise) {
  var stack = (reason && reason.stack) ? reason.stack : String(reason);
  var text = `:${process.env["KKUTU_PORT"]} [${new Date().toLocaleString()}] UNHANDLED_REJECTION: ${stack}\n`;
  File.appendFile("../KKUTU_ERROR.log", text, function () {});
  JLog.error("UNHANDLED REJECTION: " + stack);
});
// 이슈 4 진단: 슬레이브가 어떤 신호로 죽는지 + WebSocket 서버 자체 에러도 추적
process.on("exit", function (code) {
  JLog.warn(`[diag#4] slave process exit: code=${code} chan=${process.env["KKUTU_PORT"]}`);
});
process.on("SIGTERM", function () { JLog.warn(`[diag#4] slave got SIGTERM`); });
process.on("SIGINT", function () { JLog.warn(`[diag#4] slave got SIGINT`); });
Server.on("error", function (err) {
  var text = `:${process.env["KKUTU_PORT"]} [${new Date().toLocaleString()}] WS_SERVER_ERROR: ${err && err.stack || err}\n`;
  File.appendFile("../KKUTU_ERROR.log", text, function () {});
  JLog.error("[diag#4] WS server error: " + (err && err.stack || err));
});
Server.on("close", function () {
  JLog.warn(`[diag#4] slave WebSocket server CLOSED`);
});
process.on("message", function (msg) {
  switch (msg.type) {
    case "broadcast":
      // master에서 요청한 전체 broadcast — conn/disconn/user 등을 방 안 유저에게 전달
      var _bmsg = JSON.stringify(Object.assign({ type: msg.event }, msg.data));
      for (var _bi in DIC) {
        if (DIC[_bi].socket && DIC[_bi].socket.readyState == 1) {
          DIC[_bi].socket.send(_bmsg);
        }
      }
      break;
    case "invite-error":
      if (!DIC[msg.target]) break;
      DIC[msg.target].sendError(msg.code);
      break;
    case "room-reserve":
      if (RESERVED[msg.session]) {
        // 이미 입장 요청을 했는데 또 하는 경우
        break;
      } else
        RESERVED[msg.session] = {
          profile: msg.profile,
          room: msg.room,
          spec: msg.spec,
          pass: msg.pass,
          _expiration: setTimeout(
            function (tg, create) {
              process.send({ type: "room-expired", id: msg.room.id, create: create });
              delete RESERVED[tg];
            },
            10000,
            msg.session,
            msg.create,
          ),
        };
      break;
    case "room-invalid":
      delete ROOM[msg.room.id];
      break;
    case "guest-permission":
      GUEST_PERMISSION[msg.key] = msg.value;
      break;
    case "room-go":
      // master에서 소켓이 끊겨 퇴장 처리된 경우, slave에서도 동기화
      if (ROOM[msg.id]) {
        var goTarget = DIC[msg.target];
        if (goTarget) {
          ROOM[msg.id].go(goTarget);
        } else {
          // DIC에 없지만 players에 남아있을 수 있음 — 수동 제거
          var px = ROOM[msg.id].players.indexOf(msg.target);
          if (px != -1) {
            ROOM[msg.id].players.splice(px, 1);
            ROOM[msg.id].export();
            JLog.warn(`Chan @${CHAN} room-go: Removed stale player ${msg.target} from room ${msg.id}`);
          }
        }
      }
      if (msg.removed && ROOM[msg.id]) {
        delete ROOM[msg.id];
      }
      break;
    case "withdraw":
      // 회원 탈퇴: 마스터가 알려 줌 (kkutu.js exports.withdraw)
      KKuTu.withdraw(msg.id, msg.step);
      break;
    default:
      JLog.warn(`Unhandled IPC message type: ${msg.type}`);
  }
});
var DB_READY = false;
MainDB.ready = function () {
  JLog.success("DB is ready.");
  KKuTu.init(MainDB, DIC, ROOM, GUEST_PERMISSION);
  DB_READY = true;
  // 통계·봇용 표와 사전 인덱스를 메모리에 다 올리면 마스터에 알린다. 마스터는 그때까지 유저 접속을 붙잡아 둔다
  TableLoader.onIdle(function () {
    JLog.success(`Tables loaded on @${CHAN}`);
    process.send({ type: "tables-ready" });
  });
};
Server.on("connection", function (socket, info) {
  var chunk = info.url.slice(1).split("&");
  var key = chunk[0];
  var reserve = RESERVED[key] || {},
    room;
  var $c;
  var userLang = 'ko_KR';
  for (var ci = 2; ci < chunk.length; ci++) {
    if (chunk[ci].indexOf('locale=') === 0) {
      var _l = chunk[ci].slice(7);
      if (LANG_DATA[_l]) { userLang = _l; break; }
    }
  }
  var connLang = LANG_DATA[userLang];

  socket.on("error", function (err) {
    JLog.warn("Error on #" + key + " on ws: " + err.toString());
  });
  if (CHAN != Number(chunk[1])) {
    JLog.warn(`Wrong channel value ${chunk[1]} on @${CHAN}`);
    socket.close();
    return;
  }
  // 워커 재시작 직후 DB 연결 전에 재접속이 들어오면 MainDB.session이 없어 크래시 — 예약은 남겨 두고(만료 시 마스터에 통보) 끊는다
  if (!DB_READY) {
    JLog.warn(`DB not ready yet, rejecting #${key} on @${CHAN}`);
    socket.close();
    return;
  }
  if ((room = reserve.room)) {
    if (room._create) {
      room._id = room.id;
      delete room.id;
    }
    clearTimeout(reserve._expiration);
    delete reserve._expiration;
    delete RESERVED[key];
  } else {
    JLog.warn(`Not reserved from ${key} on @${CHAN}`);
    socket.close();
    return;
  }
  MainDB.session
    .findOne(["_id", key])
    .limit(["profile", true])
    .on(function ($body) {
      $c = new KKuTu.Client(socket, $body ? $body.profile : null, key);
      $c.admin = GLOBAL.ADMIN.indexOf($c.id) != -1;

      /* Enhanced User Block System [S] */
      $c.remoteAddress = require("../sub/client-ip").remoteAddress(info);
      /* Enhanced User Block System [E] */

      // 기존 접속자 처리: _replaced 플래그로 레이스 컨디션 방지
      if (DIC[$c.id]) {
        var old = DIC[$c.id];
        old._replaced = true;
        // 동기적으로 방에서 먼저 제거 (socket.close는 비동기라 enter()보다 늦게 처리됨)
        if (old.place && ROOM[old.place]) {
          ROOM[old.place].go(old);
        }
        old.send("error", { code: 408 });
        old.socket.close();
      }
      if (DEVELOP && !Const.TESTER.includes($c.id)) {
        $c.send("error", { code: 500 });
        $c.socket.close();
        return;
      }

      // IP 차단 확인 후 순차적으로 접속 처리
      function proceedAfterIpCheck() {
        $c.refresh().then(function (ref) {
          if (ref.result == 200) {
            DIC[$c.id] = $c;
            $c._lang = userLang;
            DNAME[($c.profile.title || $c.profile.name).replace(/\s/g, "")] = $c.id;

            $c.enter(room, reserve.spec, reserve.pass);
            if ($c.place == room.id) {
              $c.publish("connRoom", { user: $c.getData() });
            } else {
              // 입장 실패
              $c.socket.close();
            }
            JLog.info(`Chan @${CHAN} New #${$c.id}`);
          } else {
            $c.send("error", {
              code: ref.result,
              message: ref.black,
            });
            $c._error = ref.result;
            $c.socket.close();
          }
        });
      }

      /* Enhanced User Block System [S] */
      if (
        GLOBAL.USER_BLOCK_OPTIONS.USE_MODULE &&
        ((GLOBAL.USER_BLOCK_OPTIONS.BLOCK_IP_ONLY_FOR_GUEST && $c.guest) || !GLOBAL.USER_BLOCK_OPTIONS.BLOCK_IP_ONLY_FOR_GUEST)
      ) {
        MainDB.ip_block.findOne(["_id", $c.remoteAddress]).on(function ($body) {
          if ($body && $body.reasonBlocked) {
            $c.socket.send(
              JSON.stringify({
                type: "error",
                code: 446,
                reasonBlocked: !$body.reasonBlocked ? GLOBAL.USER_BLOCK_OPTIONS.DEFAULT_BLOCKED_TEXT : $body.reasonBlocked,
                ipBlockedUntil: !$body.ipBlockedUntil ? GLOBAL.USER_BLOCK_OPTIONS.BLOCKED_FOREVER : $body.ipBlockedUntil,
              }),
            );
            $c.socket.close();
            return;
          }
          proceedAfterIpCheck();
        });
      } else {
        proceedAfterIpCheck();
      }
      /* Enhanced User Block System [E] */
    });
});
Server.on("error", function (err) {
  JLog.warn("Error on ws: " + err.toString());
});
KKuTu.onClientMessage = function ($c, msg) {
  var stable = true;
  var temp;
  var now = new Date().getTime();

  if (!msg) return;

  // 프로토타입 오염 방지 검사
  if (typeof msg === "object" && msg !== null) {
    if (!checkPrototypePollution(msg)) {
      console.log("[SECURITY] Prototype pollution attempt blocked from:", $c.id);
      console.log("[SECURITY] Message type:", msg.type);
      console.log("[SECURITY] Message keys:", Object.keys(msg));
      console.log("[SECURITY] Full message:", JSON.stringify(msg));
      $c.send("error", { code: 400 });
      return;
    }
  }

  switch (msg.type) {
    case "heartbeat":
      $c._lastHeartbeat = Date.now();
      break;
    case "visibility":
      if (validateInput(msg.state, "string", { maxLength: 20 })) {
        $c._lastVisibility = { state: msg.state, at: Date.now() };
      }
      break;
    case "xrgSync":
      // 리듬 게임 시계 동기화: 클라이언트가 보낸 시각을 그대로 돌려주며 서버 시각을 함께 회신
      if (typeof msg.c !== "number") return;
      $c.send("xrgSync", { c: msg.c, s: Date.now() });
      break;
    case "xrgHit":
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming || !temp.game || temp.game.late || !temp.rule || temp.rule.rule !== "Rhythm") return;
      temp.route("hit", $c, msg);
      break;
    case "xrgMiss":
      // 리듬 게임: 노트를 놓친 시각(곡 기준 ms). 서버가 그 시각으로 미스를 정산해 감점을 바로 반영
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming || !temp.game || temp.game.late || !temp.rule || temp.rule.rule !== "Rhythm") return;
      temp.route("miss", $c, msg);
      break;
    case "xrgDone":
      // 리듬 게임: 마지막 노트를 처리(미스 포함)했다는 끝 신호. 모든 참가자의 신호가 모이면 라운드를 조기 종료
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming || !temp.game || temp.game.late || !temp.rule || temp.rule.rule !== "Rhythm") return;
      temp.route("done", $c, msg);
      break;
    case "rtpHit":
      // 리듬 타이퍼: 입력 {k: 자모/'\n'(엔터)/'BS', t: 곡 기준 ms}. 서버가 판정
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming || !temp.game || temp.game.late || !temp.rule || temp.rule.rule !== "Rtype") return;
      temp.route("hit", $c, msg);
      break;
    case "rtpMiss":
      // 리듬 타이퍼: 노트를 놓친 시각(곡 기준 ms). 서버가 그 시각으로 미스를 정산
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming || !temp.game || temp.game.late || !temp.rule || temp.rule.rule !== "Rtype") return;
      temp.route("miss", $c, msg);
      break;
    case "rtpDone":
      // 리듬 타이퍼: 마지막 노트를 처리했다는 끝 신호
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming || !temp.game || temp.game.late || !temp.rule || temp.rule.rule !== "Rtype") return;
      temp.route("done", $c, msg);
      break;
    case "yell":
      if (!msg.value) return;
      if (!validateInput(msg.value, "string", { maxLength: 200 })) return;
      if (!$c.admin) return;

      $c.publish("yell", { value: msg.value });
      break;
    case "refresh":
      $c.refresh();
      break;
    case "talk":
      if (!msg.value) return;
      if (!validateInput(msg.value, "string", { maxLength: 500 })) return;
      if (!msg.value.substr) return;
      if (!msg.relay && !GUEST_PERMISSION.talk)
        if ($c.guest) {
          $c.send("chat", { notice: true, code: 401 });
          return;
        }
      msg.value = msg.value.substr(0, 500);
      // 서버에서는 욕설 필터링을 적용하지 않음 (클라이언트에서 표시 시 처리)
      if (msg.relay) {
        if ($c.subPlace) temp = $c.pracRoom;
        else if (!(temp = ROOM[$c.place])) return;
        if (!temp.gaming) return;
        if (temp.game.late) {
          if (isUnisonMuted(temp, $c)) {
            $c.send("chat", { notice: true, code: "unisonNoChat" });
            break;
          }
          var lateVal = (temp.opts.noswear && KKuTu.checkSwearWords(msg.value, true).length > 0) ? KKuTu.censorSwearWords(msg.value, true) : msg.value;
          // 그림퀴즈는 라운드 시작 전(late인 동안)에도 그리는 사람이 새 정답을 알고 있어서 가린다. 정답이 공개된 뒤면 그대로
          $c.chat(temp.maskChat($c, lateVal));
        } else if (!temp.game.loading) {
          var safeData = Array.isArray(msg.data) ? msg.data : undefined;
          if (typeof msg.strategy === 'number' && msg.strategy >= 0 && msg.strategy <= 2) {
            if (!safeData) safeData = {};
            if (!Array.isArray(safeData)) safeData.strategy = msg.strategy;
          }
          temp.submit($c, msg.value, safeData);
        }
      } else {
        if (msg.value.charAt(0) === "/") {
          var slashParts = msg.value.slice(1).split(/\s+/);
          var slashCmd = slashParts[0].toLowerCase();
          var tipLang = LANG_DATA[$c._lang] || LANG_DATA['ko_KR'];
          var tips = tipLang.tips;
          if (slashCmd === "tip") {
            var tipNum = Math.min(Math.max(parseInt(slashParts[1]) || 1, 1), tips.length);
            sendTip($c, tipLang, tipNum - 1);
          } else if (slashCmd === "randomtip") {
            var tipCount = Math.min(Math.max(parseInt(slashParts[1]) || 1, 1), tips.length);
            var all = tips.map(function (_, i) { return i; });
            for (var k = all.length - 1; k > 0; k--) {
              var j = Math.floor(Math.random() * (k + 1));
              var tmp = all[k]; all[k] = all[j]; all[j] = tmp;
            }
            all.slice(0, tipCount).forEach(function (idx) { sendTip($c, tipLang, idx); });
          }
          break;
        }
        if ($c.admin) {
          if (msg.value.charAt() == "#") {
            process.send({ type: "admin", id: $c.id, value: msg.value });
            break;
          }
        }
        // 일반 채팅: 방에 있고 noswear 규칙이 켜져 있을 때만 검열 (공백을 무시하고 검사해 "시 발" 우회 차단)
        var chatRoom = ROOM[$c.place];
        var chatVal = (chatRoom && chatRoom.opts.noswear && KKuTu.checkSwearWords(msg.value, true).length > 0) ? KKuTu.censorSwearWords(msg.value, true) : msg.value;
        if (msg.whisper && isWhisperBlocked(chatRoom)) {
          $c.send("chat", { notice: true, code: "noWhisperInGame" });
        } else if (!msg.whisper && isUnisonMuted(chatRoom, $c)) {
          $c.send("chat", { notice: true, code: "unisonNoChat" });
        } else if (msg.whisper) {
          // 퀴즈류 게임 중 귓속말도 정답을 가린다 (그림퀴즈는 위에서 귓속말 자체를 막음)
          if (chatRoom) chatVal = chatRoom.maskChat($c, chatVal);
          process.send({ type: "tail-report", id: $c.id, chan: CHAN, place: $c.place, msg: msg });
          process.send({ type: "whisper-log", profile: $c.profile, message: chatVal, targets: msg.whisper });
          msg.whisper.split(",").forEach((v) => {
            if ((temp = DIC[DNAME[v]])) {
              temp.send("chat", { from: $c.profile.title || $c.profile.name, profile: $c.profile, value: chatVal });
            } else {
              $c.sendError(424, v);
            }
          });
        } else {
          // 스피드퀴즈·초성퀴즈: 맞힌 뒤 게임 입력칸이 숨겨지는 기본 UI 데스크톱 등에서 relay 없이 온 채팅도 정답을 가린다
          if (chatRoom && chatRoom.rule && (chatRoom.rule.rule === "Quiz" || chatRoom.rule.rule === "Jaqwi")) chatVal = chatRoom.maskChat($c, chatVal);
          $c.chat(chatVal);
        }
      }
      break;
    case "enter":
    case "setRoom":
      if (!validateInput(msg.title, "string", { maxLength: 50 })) stable = false;
      if (!validateInput(msg.limit, "number")) stable = false;
      if (!validateInput(msg.round, "number")) stable = false;
      if (!validateInput(msg.time, "number")) stable = false;
      if (!validateInput(msg.opts, "object") || Array.isArray(msg.opts)) stable = false;

      // opts 내부 특수 속성 타입 검증
      if (stable && msg.opts) {
        if (msg.opts.surHP !== undefined) {
          msg.opts.surHP = parseInt(msg.opts.surHP, 10);
          if (isNaN(msg.opts.surHP)) delete msg.opts.surHP;
        }
        if (msg.opts.injpick !== undefined && !Array.isArray(msg.opts.injpick)) delete msg.opts.injpick;
        if (msg.opts.quizpick !== undefined && !Array.isArray(msg.opts.quizpick)) delete msg.opts.quizpick;
        if (msg.opts.songpick !== undefined && typeof msg.opts.songpick !== 'string') delete msg.opts.songpick;
      }

      // 서버에서는 욕설 필터링을 적용하지 않음 (클라이언트에서 표시 시 처리)

      msg.code = false;
      msg.limit = Number(msg.limit);
      msg.mode = Number(msg.mode);
      msg.round = Number(msg.round);
      msg.time = Number(msg.time);

      if (isNaN(msg.limit)) stable = false;
      if (isNaN(msg.mode)) stable = false;
      if (isNaN(msg.round)) stable = false;
      if (isNaN(msg.time)) stable = false;

      if (stable) {
        if (msg.title.length > 20) stable = false;
        if (ProfanityFilter.isRoomTitleForbidden(msg.title)) {
          msg.code = 467;
          stable = false;
        }
        if (msg.password.length > 20) stable = false;
        if (/^\d{1,3}$/.test(msg.password) || /^(.)\1*$/.test(msg.password) || ["1234", "6974"].indexOf(msg.password) != -1) {
          msg.code = 468;
          stable = false;
        }
        if (msg.limit < 2 || msg.limit > 24) {
          msg.code = 432;
          stable = false;
        }
        if (msg.mode < 0 || msg.mode >= MODE_LENGTH) stable = false;
        var _coopRule = Const.getRule(msg.mode);
        if (_coopRule && _coopRule.coop) {
          if (msg.round < 5 || msg.round > 50) {
            msg.code = 433;
            stable = false;
          }
        } else if (_coopRule && (_coopRule.rule === "Jaqwi" || _coopRule.rule === "Quiz")) {
          if (msg.round < 1 || msg.round > 20) {
            msg.code = 433;
            stable = false;
          }
        } else if (_coopRule && _coopRule.rule === "Crazy") {
          // 크레이지 믹스: 라운드 2~10 (라운드마다 다른 모드). global.json에서 숨겼으면 만들 수 없음
          if (!Const.CRAZY_MIX_ENABLED) stable = false;
          else if (msg.round < 2 || msg.round > 10) {
            msg.code = 433;
            stable = false;
          }
        } else if (msg.round < 1 || msg.round > 10) {
          msg.code = 433;
          stable = false;
        }
        if (ENABLE_ROUND_TIME.indexOf(msg.time) == -1) stable = false;
        // 단어 모으기: 5초·10초 제한시간은 고를 수 없음 (방 설정 창에서도 숨김)
        if (_coopRule && _coopRule.rule === "Wordgather" && msg.time < 30) stable = false;
      }
      if (msg.type == "enter") {
        if (msg.id || stable) $c.enter(msg, msg.spectate);
        else $c.sendError(msg.code || 431);
      } else if (msg.type == "setRoom") {
        if (stable) $c.setRoom(msg);
        else $c.sendError(msg.code || 431);
      }
      break;
    case "leave":
      if (!$c.place) return;

      $c.leave();
      break;
    case "ready":
      if (!$c.place) return;
      if (!GUEST_PERMISSION.ready) if ($c.guest) return;

      $c.toggle();
      break;
    case "start":
      if (!$c.place) return;
      if (!ROOM[$c.place]) return;
      if (ROOM[$c.place].gaming) return;
      if (!GUEST_PERMISSION.start) if ($c.guest) return;

      $c.start();
      break;
    case "practice":
      // console.log("[DEBUG] practice case reached, msg:", JSON.stringify(msg));
      if (!ROOM[$c.place]) return;
      if (ROOM[$c.place].gaming) return;
      if (!GUEST_PERMISSION.practice) if ($c.guest) return;

      // 빈 문자열을 undefined로 변환
      if (msg.personality === "") msg.personality = undefined;
      if (msg.preferredChar === "") msg.preferredChar = undefined;

      if (!validateInput(msg.level, "number")) {
        // console.log("[DEBUG] practice: level validation failed", msg.level);
        return;
      }
      if (msg.personality !== undefined && !validateInput(msg.personality, "number")) {
        // console.log("[DEBUG] practice: personality validation failed", msg.personality);
        return;
      }
      if (msg.preferredChar !== undefined && !validateInput(msg.preferredChar, "string", { maxLength: 1 })) {
        // console.log("[DEBUG] practice: preferredChar validation failed", msg.preferredChar);
        return;
      }
      if (isNaN((msg.level = Number(msg.level)))) {
        // console.log("[DEBUG] practice: level NaN check failed");
        return;
      }
      if (msg.level === -1) {
        if (ROOM[$c.place].rule.ewq) return;
      } else if (ROOM[$c.place].rule.ai) {
        if (msg.level < 0 || msg.level > 5) return;
      } else return;

      if (msg.personality !== undefined) msg.personality = Number(msg.personality);

      //console.log("[DEBUG] slave.js practice msg:", msg);

      $c.practice({
        level: msg.level,
        personality: msg.personality,
        preferredChar: msg.preferredChar,
        muteGame: !!msg.muteGame,
        muteLobby: !!msg.muteLobby,
        canRageQuit: !!msg.canRageQuit,
        fastMode: !!msg.fastMode,
      });
      break;
    case "invite":
      if (!validateInput(msg.target, "string", { maxLength: 50 })) return;
      if (!ROOM[$c.place]) return;
      if (ROOM[$c.place].gaming) return;
      if (ROOM[$c.place].master != $c.id) return;
      if (!GUEST_PERMISSION.invite) if ($c.guest) return;
      if (msg.target == "AI") {
        ROOM[$c.place].addAI($c);
      } else {
        process.send({ type: "invite", id: $c.id, place: $c.place, target: msg.target });
      }
      break;
    case "inviteRes":
      if (!validateInput(msg.from, "string", { maxLength: 50 })) return;
      if (!validateInput(msg.res, "boolean")) return;
      if (!GUEST_PERMISSION.inviteRes) if ($c.guest) return;
      // worker는 이 클라이언트가 실제로 초대받았는지(_invited) 알 수 없다.
      // 그 상태는 master만 갖고 있으므로, master에 위임해서 검증 후 처리하게 한다.
      // (master의 "inviteRes" IPC 케이스가 실제 enter/거절 통지를 수행한다.)
      process.send({ type: "inviteRes", id: $c.id, from: msg.from, res: msg.res });
      break;
    case "form":
      if (!validateInput(msg.mode, "string", { maxLength: 10 })) return;
      if (!msg.mode) return;
      if (!ROOM[$c.place]) return;
      if (ENABLE_FORM.indexOf(msg.mode) == -1) return;
      // 게임 중에 참가자(J)로 바꾸면 seq에 없는 참가자가 생기므로 막는다 (게임 중 참여는 lateJoin 경로로만)
      if (msg.mode == "J" && ROOM[$c.place].gaming) return;

      $c.setForm(msg.mode);
      break;
    case "team":
      if (!validateInput(msg.value, "number")) return;
      if (!ROOM[$c.place]) return;
      if (ROOM[$c.place].gaming) return;
      if ($c.ready) return;
      if (isNaN((temp = Number(msg.value)))) return;
      if (temp < 0 || temp > Const.TEAM_MAX) return;

      $c.setTeam(Math.round(temp));
      break;
    case "item-queue":
      if (!validateInput(msg.itemType, "string", { maxLength: 20 })) return;
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      if (Const.ITEM_TYPES.indexOf(msg.itemType) === -1) return;
      temp.queueItem($c, msg.itemType);
      break;
    case "item-dequeue":
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      temp.dequeueItem($c);
      break;
    case "kick":
      if (!validateInput(msg.target, "string", { maxLength: 50 })) return;
      if (msg.robot !== undefined && !validateInput(msg.robot, "boolean")) return;
      if (!msg.robot) if (!(temp = DIC[msg.target])) return;
      if (!ROOM[$c.place]) return;
      if (ROOM[$c.place].gaming) return;
      if (!msg.robot) if ($c.place != temp.place) return;
      if (ROOM[$c.place].master != $c.id) return;
      if (ROOM[$c.place].kickVote) return;
      if (!GUEST_PERMISSION.kick) if ($c.guest) return;

      if (msg.robot) $c.kick(null, msg.target);
      else $c.kick(msg.target);
      break;
    case "kickVote":
      if (!validateInput(msg.agree, "boolean")) return;
      if (!(temp = ROOM[$c.place])) return;
      if (!temp.kickVote) return;
      if ($c.id == temp.kickVote.target) return;
      if ($c.id == temp.master) return;
      if (temp.kickVote.list.indexOf($c.id) != -1) return;
      if (!GUEST_PERMISSION.kickVote) if ($c.guest) return;

      $c.kickVote($c, msg.agree);
      break;
    case "handover":
      if (!validateInput(msg.target, "string", { maxLength: 50 })) return;
      if (!DIC[msg.target]) return;
      if (!(temp = ROOM[$c.place])) return;
      if (temp.gaming) return;
      if ($c.place != DIC[msg.target].place) return;
      if (temp.master != $c.id) return;

      temp.master = msg.target;
      if (temp._jst) {
        clearTimeout(temp._jst);
        delete temp._jst;
      }
      if (temp._jst_stage2) {
        clearTimeout(temp._jst_stage2);
        delete temp._jst_stage2;
      }
      temp.export();
      break;
    case "wp":
      if (!validateInput(msg.value, "string", { maxLength: 200 })) return;
      if (!msg.value) return;
      if (!GUEST_PERMISSION.wp)
        if ($c.guest) {
          $c.send("error", { code: 401 });
          return;
        }

      msg.value = msg.value.substr(0, 200);
      msg.value = msg.value.replace(/[^a-z가-힣]/g, "");
      if (msg.value.length < 2) return;
      break;
    case "setAI":
      // 빈 문자열을 undefined로 변환
      if (msg.personality === "") msg.personality = undefined;
      if (msg.preferredChar === "") msg.preferredChar = undefined;

      if (!validateInput(msg.target, "string", { maxLength: 50 })) return;
      if (!validateInput(msg.level, "number")) return;
      if (!validateInput(msg.team, "number")) return;
      if (msg.personality !== undefined && !validateInput(msg.personality, "number")) return;
      if (msg.preferredChar !== undefined && !validateInput(msg.preferredChar, "string", { maxLength: 1 })) return;
      if (!msg.target) return;
      if (!ROOM[$c.place]) return;
      if (ROOM[$c.place].gaming) return;
      if (ROOM[$c.place].master != $c.id) return;
      if (isNaN((msg.level = Number(msg.level)))) return;
      if (msg.level < 0 || msg.level > 5) return;
      if (isNaN((msg.team = Number(msg.team)))) return;
      if (msg.team < 0 || msg.team > Const.TEAM_MAX) return;

      if (msg.team < 0 || msg.team > Const.TEAM_MAX) return;
      if (msg.personality !== undefined) {
        msg.personality = Number(msg.personality);
        if (isNaN(msg.personality) || msg.personality < -1 || msg.personality > 1) return;
      }
      if (msg.preferredChar !== undefined) {
        if (typeof msg.preferredChar !== "string" || msg.preferredChar.length > 1) return;
      }
      if (msg.muteGame !== undefined && !validateInput(msg.muteGame, "boolean")) return;
      if (msg.muteLobby !== undefined && !validateInput(msg.muteLobby, "boolean")) return;
      if (msg.canRageQuit !== undefined && !validateInput(msg.canRageQuit, "boolean")) return;
      if (msg.fastMode !== undefined && !validateInput(msg.fastMode, "boolean")) return;

      ROOM[$c.place].setAI(msg.target, Math.round(msg.level), Math.round(msg.team), msg.personality, msg.preferredChar, msg.muteGame, msg.muteLobby, msg.canRageQuit, msg.fastMode);
      break;
    case "draw":
      // Picture Quiz drawing message handler
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      if (!temp.handleDraw) return;
      temp.handleDraw($c, { pts: msg.pts, c: msg.c, w: msg.w, cont: msg.cont, end: msg.end });
      break;
    case "clear":
      // Picture Quiz clear handler
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      if (!temp.handleClear) return;
      temp.handleClear($c, msg);
      break;
    case "undo":
      // Picture Quiz undo handler
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      if (!temp.handleUndo) return;
      temp.handleUndo($c);
      break;
    case "pass":
      // Picture Quiz pass button handler
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      if (!temp.handlePass) return;
      temp.handlePass($c);
      break;
    case "fill":
      if ($c.subPlace) temp = $c.pracRoom;
      else if (!(temp = ROOM[$c.place])) return;
      if (!temp.gaming) return;
      if (!temp.handleFill) return;
      temp.handleFill($c, { x: msg.x, y: msg.y, c: msg.c });
      break;
    default:
      break;
  }
};
KKuTu.onClientClosed = function ($c, code) {
  if ($c.socket) $c.socket.removeAllListeners();

  // _replaced 플래그: 새 접속으로 교체된 소켓의 close 이벤트일 경우
  // DIC에서 삭제하면 새 접속까지 끊어지므로 무시
  if ($c._replaced) {
    JLog.info(`Chan @${CHAN} Replaced socket closed #${$c.id} (ignored)`);
    return;
  }

  // DIC에 현재 저장된 객체가 이 $c인지 확인 (이중 안전장치)
  if (DIC[$c.id] && DIC[$c.id] !== $c) {
    JLog.info(`Chan @${CHAN} Stale socket closed #${$c.id} (DIC has newer client, ignored)`);
    return;
  }

  // DIC에 등록되지 않은 클라이언트의 close 이벤트는 무시
  if (!DIC[$c.id]) {
    JLog.info(`Chan @${CHAN} Unregistered socket closed #${$c.id} (not in DIC, ignored)`);
    return;
  }

  var _place = $c.place;
  delete DIC[$c.id];
  if ($c.profile) delete DNAME[($c.profile.title || $c.profile.name).replace(/\s/g, "")];
  // disconnRoom은 같은 방 유저에게만 전송 (place==0이면 이미 leave()로 퇴장 처리됨)
  if (_place) {
    var _msg = JSON.stringify({ type: "disconnRoom", id: $c.id });
    for (var _i in DIC) {
      if (DIC[_i].place == _place && DIC[_i].socket && DIC[_i].socket.readyState == 1) {
        DIC[_i].socket.send(_msg);
      }
    }
  }

  JLog.alert(`Chan @${CHAN} Exit #${$c.id}`);
};
