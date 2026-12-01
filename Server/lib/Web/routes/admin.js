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

var File = require("fs");
var Path = require("path");
var MainDB = require("../db");
var GLOBAL = require("../../sub/global.json");
var JLog = require("../../sub/jjlog");
var Lizard = require("../../sub/lizard.js");
var WordAdder = require("../../sub/word-adder");
var WordHistory = require("../../sub/word-history");
var Const = require("../../const");
var BodyParser = require("body-parser");
var PgClient = require("pg").Client;
var { validateInput } = require("../validators");

// 임시 데이터 접근 차단 플래그 (false로 변경하면 차단 해제)
var ADMIN_DATA_ACCESS_BLOCKED = false;

// 상점 미등록 품목 찾기 (tools/shop_manager.js와 같은 규칙): 모레미 그림 폴더 -> 상점 분류.
// badge 폴더는 이름 앞부분(b1_~b4_)으로 BDG1~4를 짐작한다
var MOREMI_DIR = Path.join(__dirname, "../public/img/kkutu/moremi");
var MOREMI_FOLDER_GROUP = {
  head: "Mhead", eye: "Meye", mouth: "Mmouth", clothes: "Mclothes",
  shoes: "Mshoes", hand: "Mhand", back: "Mback", front: "Mfront", badge: null
};
var BADGE_PREFIX_GROUP = { b1: "BDG1", b2: "BDG2", b3: "BDG3", b4: "BDG4" };
// 파일로 단어 추가: 파일 하나에 넣을 수 있는 단어 수 (요청 하나가 너무 오래 걸리지 않게)
var MAX_FILE_WORDS = 10000;

exports.run = function (Server, page) {
  // 상점 저장 요청 본문 (Web/main.js의 전역 파서가 이 경로만 건너뜀).
  // 관리자로 로그인했으면 보이는 품목 전체도 받고, 아니면 다른 페이지와 같은 기본 제한(100KB)
  var shopAdminBody = BodyParser.urlencoded({ extended: true, limit: "10mb" });
  var normalBody = BodyParser.urlencoded({ extended: true });
  function shopBody(req, res, next) {
    var p = req.session && req.session.profile;
    (p && GLOBAL.ADMIN.indexOf(p.id) !== -1 ? shopAdminBody : normalBody)(req, res, next);
  }
  Server.get("/gwalli", function (req, res) {
    if (!checkAdmin(req, res)) return;

    req.session.admin = true;
    page(req, res, "gwalli");
  });
  Server.get("/gwalli/injeong", function (req, res) {
    if (!checkAdmin(req, res)) return;

    MainDB.kkutu_injeong
      .find(["theme", { $not: "~" }])
      .limit(100)
      .on(function ($list) {
        res.send({ list: $list });
      });
  });
  Server.get("/gwalli/gamsi", function (req, res) {
    if (!checkAdmin(req, res)) return;

    // Validate inputs
    if (!validateInput(req.query.id, "string", { maxLength: 50, noSpecialChars: true })) {
      return res.sendStatus(400);
    }

    MainDB.users
      .findOne(["_id", req.query.id])
      .limit(["server", true])
      .on(function ($u) {
        if (!$u) return res.sendStatus(404);
        var data = { _id: $u._id, server: $u.server };

        MainDB.session
          .findOne(["profile.id", $u._id])
          .limit(["profile", true])
          .on(function ($s) {
            if ($s) data.title = $s.profile.title || $s.profile.name;
            res.send(data);
          });
      });
  });
  Server.get("/gwalli/users", function (req, res) {
    if (!checkAdmin(req, res)) return;

    // Validate inputs
    if (req.query.name && !validateInput(req.query.name, "string", { maxLength: 50, noSpecialChars: true })) {
      return res.sendStatus(400);
    }
    if (req.query.id && !validateInput(req.query.id, "string", { maxLength: 50, noSpecialChars: true })) {
      return res.sendStatus(400);
    }

    if (req.query.name) {
      MainDB.session.find(["profile.title", req.query.name]).on(function ($u) {
        if ($u) return onSession($u);
        MainDB.session.find(["profile.name", req.query.name]).on(function ($u) {
          if ($u) return onSession($u);
          res.sendStatus(404);
        });
      });
    } else {
      MainDB.users.findOne(["_id", req.query.id]).on(function ($u) {
        if ($u) return res.send({ list: [$u] });
        res.sendStatus(404);
      });
    }
    function onSession(list) {
      var board = {};

      Lizard.all(
        list.map(function (v) {
          if (board[v.profile.id]) return null;
          else {
            board[v.profile.id] = true;
            return getProfile(v.profile.id);
          }
        }),
      ).then(function (data) {
        res.send({ list: data });
      });
    }
    function getProfile(id) {
      var R = new Lizard.Tail();

      if (id)
        MainDB.users.findOne(["_id", id]).on(function ($u) {
          R.go($u);
        });
      else R.go(null);
      return R;
    }
  });
  Server.get("/gwalli/kkutudb/:word", function (req, res) {
    if (!checkAdmin(req, res)) return;

    // lang 파라미터 화이트리스트 검증
    const ALLOWED_LANGS = ['ko', 'en', 'ja', 'th'];
    if (!ALLOWED_LANGS.includes(req.query.lang)) {
      JLog.warn('[SECURITY] Invalid lang parameter:', req.query.lang);
      return res.sendStatus(400);
    }

    var TABLE = MainDB.kkutu[req.query.lang];

    if (!TABLE) return res.sendStatus(400);
    if (!TABLE.findOne) return res.sendStatus(400);
    TABLE.findOne(["_id", req.params.word]).on(function ($doc) {
      res.send($doc);
    });
  });
  Server.get("/gwalli/kkututheme", function (req, res) {
    if (!checkAdmin(req, res)) return;

    // lang 파라미터 화이트리스트 검증
    const ALLOWED_LANGS = ['ko', 'en', 'ja', 'th'];
    if (!ALLOWED_LANGS.includes(req.query.lang)) {
      JLog.warn('[SECURITY] Invalid lang parameter:', req.query.lang);
      return res.sendStatus(400);
    }

    var TABLE = MainDB.kkutu[req.query.lang];

    if (!TABLE) return res.sendStatus(400);
    if (!TABLE.find) return res.sendStatus(400);

    // ReDoS 방어: theme 파라미터 검증
    if (!req.query.theme || typeof req.query.theme !== 'string') {
      JLog.warn('[SECURITY] Invalid theme parameter type');
      return res.sendStatus(400);
    }
    if (req.query.theme.length > 50) {
      JLog.warn('[SECURITY] theme parameter too long');
      return res.sendStatus(400);
    }
    // 위험한 정규식 패턴 차단 (중첩된 반복자, 백트래킹 유발 패턴)
    if (/[*+]{2,}/.test(req.query.theme) || /\(.*[*+].*\).*[*+]/.test(req.query.theme)) {
      JLog.warn('[SECURITY] Dangerous regex pattern detected:', req.query.theme);
      return res.sendStatus(400);
    }

    try {
      var regex = new RegExp(req.query.theme);
      TABLE.find(["theme", regex])
        .limit(["_id", true])
        .on(function ($docs) {
          res.send({ list: $docs.map((v) => v._id) });
        });
    } catch (e) {
      JLog.warn('[SECURITY] Invalid regex pattern:', e.message);
      return res.sendStatus(400);
    }
  });
  Server.get("/gwalli/kkutuhot", function (req, res) {
    if (!checkAdmin(req, res)) return;

    File.readFile(GLOBAL.KKUTUHOT_PATH, function (err, file) {
      var data = JSON.parse(file.toString());

      parseKKuTuHot().then(function ($kh) {
        res.send({ prev: data, data: $kh });
      });
    });
  });
  Server.get("/gwalli/shop/:key", function (req, res) {
    if (!checkAdmin(req, res)) return;

    var q = req.params.key == "~ALL" ? undefined : ["_id", req.params.key];

    MainDB.kkutu_shop.find(q).on(function ($docs) {
      MainDB.kkutu_shop_desc.find(q).on(function ($desc) {
        res.send({ goods: $docs, desc: $desc });
      });
    });
  });
  // 모레미 그림 폴더에는 그림이 있는데 kkutu_shop에 없는 품목. sure = 폴더 하나로 분류가 정해짐
  Server.get("/gwalli/shop-missing", function (req, res) {
    if (!checkAdmin(req, res)) return;

    var found = {};
    Object.keys(MOREMI_FOLDER_GROUP).forEach(function (folder) {
      var files;
      try {
        files = File.readdirSync(Path.join(MOREMI_DIR, folder));
      } catch (e) {
        return;
      }
      files.forEach(function (file) {
        var ext = Path.extname(file).toLowerCase();
        if (ext !== ".png" && ext !== ".gif") return;
        var id = Path.basename(file, Path.extname(file));
        if (id === "def") return;
        if (!found[id]) found[id] = { id: id, folders: [], gif: false };
        found[id].folders.push(folder);
        if (ext === ".gif") found[id].gif = true;
      });
    });
    MainDB.kkutu_shop.find().limit(["_id", true]).on(function ($docs) {
      var have = {};
      ($docs || []).forEach(function (d) { have[d._id] = true; });
      var list = Object.keys(found).filter(function (id) { return !have[id]; }).sort().map(function (id) {
        var f = found[id], group = null, sure = false;
        if (f.folders.length === 1) {
          group = MOREMI_FOLDER_GROUP[f.folders[0]];
          if (group) sure = true;
          else group = BADGE_PREFIX_GROUP[id.split("_")[0]] || null;
        }
        return { id: id, folders: f.folders, gif: f.gif, group: group, sure: sure };
      });
      res.send({ list: list });
    });
  });
  Server.post("/gwalli/injeong", function (req, res) {
    if (!checkAdmin(req, res)) return;

    // Validate inputs
    if (!validateInput(req.body.pw, "string", { maxLength: 100 })) {
      return res.sendStatus(400);
    }
    if (!validateInput(req.body.list, "string", { maxLength: 10000 })) {
      return res.sendStatus(400);
    }

    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    // JSON.parse 검증
    if (!req.body.list || typeof req.body.list !== 'string') {
      JLog.warn('[SECURITY] Invalid req.body.list type');
      return res.sendStatus(400);
    }

    var parsed, list;
    try {
      parsed = JSON.parse(req.body.list);
      list = parsed.list;
    } catch (e) {
      JLog.warn('[SECURITY] JSON.parse failed for req.body.list:', e.message);
      return res.sendStatus(400);
    }

    // Validate parsed list
    if (!Array.isArray(list)) return res.sendStatus(400);
    list.forEach(function (v) {
      if (v && typeof v === "object") {
        if (!validateInput(v.theme, "string", { maxLength: 50 })) return res.sendStatus(400);
      }
    });

    var approved = [];

    list.forEach(function (v) {
      if (v.ok) {
        v.theme.split(",").forEach(function (w) {
          approved.push({ word: v._id.replace(/[^가-힣0-9]/g, ""), theme: w.trim() });
        });
      } else {
        MainDB.kkutu_injeong.update(["_id", v._origin]).set(["theme", "~"]).on();
      }
      // MainDB.kkutu_injeong.remove([ '_id', v._origin ]).on();
    });
    res.sendStatus(200);

    // 승인한 단어는 일괄 추가와 같은 규칙으로 차례로 넣는다 (결과는 서버 로그·디스코드, 묶음 하나로 되돌릴 수 있음)
    var groups = [];
    approved.forEach(function (a) {
      if (!a.word) return;
      noticeAdmin(req, a.theme, a.word);
      if (!WordAdder.isTopic("ko", a.theme)) {
        JLog.warn(`[ADMIN] 주제 '${a.theme}'은(는) ko 주제 목록에 없어 '${a.word}'를 넣지 않았습니다`);
        return;
      }
      groups.push({ theme: a.theme, words: [a.word] });
    });
    if (!groups.length) return;
    runWordBatch(req, "인정 신청 승인", "ko", groups).then(function (r) {
      JLog.info(`[ADMIN] 인정 신청 승인 #${r.batch}\n${r.summary}`);
    }).catch(function (err) {
      JLog.error(`[ADMIN] 인정 신청 승인 단어 추가 중 오류: ${err.message}`, err);
    });
  });
  Server.post("/gwalli/kkutudb", onKKuTuDB);
  // 파일로 단어 추가: 브라우저가 파일을 읽어 글자만 JSON으로 보낸다 (서버는 파일을 받거나 저장하지 않음).
  // check면 어떻게 넣을지 판정만 돌려주고 DB는 바꾸지 않는다
  Server.post("/gwalli/wordfile", BodyParser.json({ limit: "2mb" }), function (req, res) {
    if (!checkAdmin(req, res)) return;
    var name = req.body && req.body.name, text = req.body && req.body.text;
    if (typeof name !== "string" || !name || name.length > 200 || typeof text !== "string") return res.sendStatus(400);
    // 글자 파일만 받는다: 깨진 글자(UTF-8이 아님)나 제어 문자가 있으면 거부
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/.test(text)) return res.send({ ok: false, reason: "UTF-8 글자 파일이 아닙니다." });
    var plan = planWordFile(name, text.replace(/^\uFEFF/, ""));
    if (plan.reason) return res.send({ ok: false, reason: plan.reason });
    if (!plan.count || !plan.groups.length) return res.send({ ok: false, reason: "주제와 함께 넣을 단어가 없습니다." });
    if (plan.count > MAX_FILE_WORDS) return res.send({ ok: false, reason: `단어가 ${plan.count}개입니다. ${MAX_FILE_WORDS}개 이하로 나눠 주세요.` });
    var info = { ok: true, lang: plan.lang, themes: plan.groups.map(function (g) { return g.theme; }), count: plan.count };
    if (req.body.check) return res.send(info);
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    // 1만 단어가 넘는 파일은 화면이 나눠 보내며 part("1/3")를 붙인다 → 기록·디스코드 출처에 표시
    var base = Path.basename(name);
    if (typeof req.body.part === "string" && /^\d{1,3}\/\d{1,3}$/.test(req.body.part)) base += ` (${req.body.part})`;
    noticeAdmin(req, "file", base, plan.count);
    res.setTimeout(60000); // 큰 파일은 기본 15초를 넘길 수 있다
    runWordBatch(req, "파일 " + base, plan.lang, plan.groups).then(function (r) {
      JLog.info(`[ADMIN] #${r.batch} 파일 ${base}\n${r.summary}`);
      info.batch = r.batch;
      info.summary = r.summary;
      res.send(info);
    }, function (err) {
      JLog.error(`[ADMIN] 파일 단어 추가 중 오류: ${err.message}`, err);
      res.sendStatus(500);
    });
  });
  // 단어 추가 기록 (최근 30묶음)과 묶음별 바뀐 단어
  Server.get("/gwalli/wordlog", function (req, res) {
    if (!checkAdmin(req, res)) return;
    withWordDB(function (client) { return WordHistory.list(client, 30); }).then(function (list) {
      res.send({ list: list });
    }, function (err) {
      JLog.error(`[ADMIN] 단어 추가 기록 조회 중 오류: ${err.message}`, err);
      res.sendStatus(500);
    });
  });
  Server.get("/gwalli/wordlog/:id", function (req, res) {
    if (!checkAdmin(req, res)) return;
    var id = parseInt(req.params.id, 10);
    if (!(id > 0)) return res.sendStatus(400);
    withWordDB(function (client) { return WordHistory.get(client, id); }).then(function (changes) {
      res.send({ changes: changes });
    }, function (err) {
      JLog.error(`[ADMIN] 단어 추가 기록 조회 중 오류: ${err.message}`, err);
      res.sendStatus(500);
    });
  });
  // 되돌리기: ids(JSON 배열)가 없으면 묶음 전체, 있으면 그 단어들만
  Server.post("/gwalli/wordlog/undo", function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);
    var id = parseInt(req.body.batch, 10);
    if (!(id > 0)) return res.sendStatus(400);
    var ids = null;
    if (req.body.ids) {
      try { ids = JSON.parse(req.body.ids); } catch (e) { return res.sendStatus(400); }
      if (!Array.isArray(ids) || !ids.length || !ids.every(function (n) { return Number.isInteger(n) && n > 0; })) return res.sendStatus(400);
    }
    noticeAdmin(req, "undo", id, ids ? ids.join(",") : "all");
    withWordDB(function (client) {
      return WordHistory.undo(client, id, ids, WordHistory.adminName(req.session.profile));
    }).then(function (r) {
      res.send(r);
    }, function (err) {
      JLog.error(`[ADMIN] 단어 되돌리기 중 오류: ${err.message}`, err);
      res.sendStatus(500);
    });
  });
  Server.post("/gwalli/kkutudb/bulkdelete", function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    const ALLOWED_LANGS = ['ko', 'en', 'ja', 'th'];
    if (!ALLOWED_LANGS.includes(req.body.lang)) return res.sendStatus(400);

    var list;
    try { list = JSON.parse(req.body.list); } catch (e) { return res.sendStatus(400); }
    if (!Array.isArray(list)) return res.sendStatus(400);

    var TABLE = MainDB.kkutu[req.body.lang];
    if (!TABLE) return res.sendStatus(400);

    var count = 0;
    list.forEach(function (item) {
      if (!item || typeof item !== 'string') return;
      item = item.trim();
      if (!item) return;
      noticeAdmin(req, 'bulkdelete', item);
      TABLE.remove(["_id", item]).on();
      count++;
    });
    res.send(count + "개 삭제됨");
  });
  function onKKuTuDB(req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    // lang 파라미터 화이트리스트 검증
    const ALLOWED_LANGS = ['ko', 'en', 'ja', 'th'];
    if (!ALLOWED_LANGS.includes(req.body.lang)) {
      JLog.warn('[SECURITY] Invalid lang parameter:', req.body.lang);
      return res.sendStatus(400);
    }

    var lang = req.body.lang;
    var theme = typeof req.body.theme === "string" ? req.body.theme.trim() : "";
    if (typeof req.body.list !== "string") return res.sendStatus(400);
    // tools/add_multi.js처럼 이 언어의 주제 목록에 있는 코드만 받는다
    if (!WordAdder.isTopic(lang, theme)) return res.sendStatus(422);
    var words = WordAdder.parseWordList(req.body.list, lang);
    if (!words.length) return res.sendStatus(400);

    noticeAdmin(req, theme, words.length);
    runWordBatch(req, "일괄 추가", lang, [{ theme: theme, words: words }]).then(function (r) {
      JLog.info(`[ADMIN] #${r.batch} ${r.summary}`);
      res.send(`${r.summary} (기록 #${r.batch})`);
    }, function (err) {
      JLog.error(`[ADMIN] 단어 일괄 추가 중 오류: ${err.message}`, err);
      res.sendStatus(500);
    });
  }
  Server.post("/gwalli/kkutudb/:word", function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    // lang 파라미터 화이트리스트 검증
    const ALLOWED_LANGS = ['ko', 'en', 'ja', 'th'];
    if (!ALLOWED_LANGS.includes(req.body.lang)) {
      JLog.warn('[SECURITY] Invalid lang parameter:', req.body.lang);
      return res.sendStatus(400);
    }

    var TABLE = MainDB.kkutu[req.body.lang];

    // JSON.parse 검증
    if (!req.body.data || typeof req.body.data !== 'string') {
      JLog.warn('[SECURITY] Invalid req.body.data type');
      return res.sendStatus(400);
    }

    var data;
    try {
      data = JSON.parse(req.body.data);
    } catch (e) {
      JLog.warn('[SECURITY] JSON.parse failed for req.body.data:', e.message);
      return res.sendStatus(400);
    }

    if (!TABLE) return res.sendStatus(400);
    if (!TABLE.upsert) return res.sendStatus(400);

    noticeAdmin(req, data._id);
    if (data.mean == "") {
      TABLE.remove(["_id", data._id]).on(function ($res) {
        res.send($res.toString());
      });
    } else {
      TABLE.upsert(["_id", data._id])
        .set(["flag", data.flag], ["type", data.type], ["theme", data.theme], ["mean", data.mean])
        .on(function ($res) {
          res.send($res.toString());
        });
    }
  });
  Server.post("/gwalli/kkutuhot", function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    noticeAdmin(req);
    parseKKuTuHot().then(function ($kh) {
      var i,
        j,
        obj = {};

      for (i in $kh) {
        for (j in $kh[i]) {
          obj[$kh[i][j]._id] = $kh[i][j].hit;
        }
      }
      File.writeFile(GLOBAL.KKUTUHOT_PATH, JSON.stringify(obj), function (err) {
        res.send(err);
      });
    });
  });
  Server.post("/gwalli/users", function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    // JSON.parse 검증
    if (!req.body.list || typeof req.body.list !== 'string') {
      JLog.warn('[SECURITY] Invalid req.body.list type');
      return res.sendStatus(400);
    }

    var parsed, list;
    try {
      parsed = JSON.parse(req.body.list);
      list = parsed.list;
    } catch (e) {
      JLog.warn('[SECURITY] JSON.parse failed for req.body.list:', e.message);
      return res.sendStatus(400);
    }

    if (!Array.isArray(list)) {
      JLog.warn('[SECURITY] list is not an array');
      return res.sendStatus(400);
    }

    // 필드 화이트리스트 검증
    const ALLOWED_USER_FIELDS = ['_id', 'money', 'score', 'box', 'exordial', 'nickname', 'record'];
    list.forEach(function (item) {
      if (!item || typeof item !== 'object' || !item._id) {
        JLog.warn('[SECURITY] Invalid item in users list');
        return;
      }

      // 화이트리스트 필드만 추출
      var safeData = {};
      for (var key in item) {
        if (item.hasOwnProperty(key) && ALLOWED_USER_FIELDS.includes(key)) {
          safeData[key] = item[key];
        }
      }

      MainDB.users.upsert(["_id", item._id]).set(safeData).on();
    });
    res.sendStatus(200);
  });
  Server.post("/gwalli/shop/delete", function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    var list;
    try { list = JSON.parse(req.body.list); } catch (e) { return res.sendStatus(400); }
    if (!Array.isArray(list)) return res.sendStatus(400);

    var count = 0;
    list.forEach(function (id) {
      if (!id || typeof id !== 'string') return;
      noticeAdmin(req, 'shop/delete', id);
      MainDB.kkutu_shop.remove(["_id", id]).on();
      MainDB.kkutu_shop_desc.remove(["_id", id]).on();
      count++;
    });
    res.send(count + "개 삭제됨");
  });
  Server.post("/gwalli/shop", shopBody, function (req, res) {
    if (!checkAdmin(req, res)) return;
    if (req.body.pw != GLOBAL.PASS) return res.sendStatus(400);

    // JSON.parse 검증
    if (!req.body.list || typeof req.body.list !== 'string') {
      JLog.warn('[SECURITY] Invalid req.body.list type');
      return res.sendStatus(400);
    }

    var parsed, list;
    try {
      parsed = JSON.parse(req.body.list);
      list = parsed.list;
    } catch (e) {
      JLog.warn('[SECURITY] JSON.parse failed for req.body.list:', e.message);
      return res.sendStatus(400);
    }

    if (!Array.isArray(list)) {
      JLog.warn('[SECURITY] list is not an array');
      return res.sendStatus(400);
    }

    // 필드 화이트리스트 검증. updatedAt = 판매 시작 시각(ms), 이 시각 전에는 상점에 안 보이고 살 수 없다
    const ALLOWED_SHOP_FIELDS = ['_id', 'cost', 'term', 'group', 'options', 'updatedAt'];
    function run(q) {
      return new Promise(function (resolve, reject) { q.on(resolve, null, reject); });
    }
    // 품목마다 저장 결과를 같은 순서로 돌려준다 (tools/shop_manager.js처럼 어느 품목이 실패했는지 보이게)
    var jobs = list.map(function (item) {
      if (!item || typeof item !== 'object' || !item._id || !item.core) {
        JLog.warn('[SECURITY] Invalid item in shop list');
        return { id: item && item._id, ok: false, error: '형식 오류' };
      }

      // options/opts는 JSON 문자열일 수 있으므로 파싱
      if (typeof item.core.options === 'string') {
        try {
          item.core.options = JSON.parse(item.core.options);
        } catch (e) {
          JLog.warn('[SECURITY] JSON.parse failed for item.core.options:', e.message);
          return { id: item._id, ok: false, error: '효과 JSON 오류' };
        }
      }

      // 화이트리스트 필드만 추출
      var safeCore = {};
      for (var key in item.core) {
        if (item.core.hasOwnProperty(key) && ALLOWED_SHOP_FIELDS.includes(key)) {
          safeCore[key] = item.core[key];
        }
      }
      if (safeCore.hasOwnProperty('updatedAt') && !(Number(safeCore.updatedAt) > 0)) delete safeCore.updatedAt;
      // 소문자 ai(옛 데이터)는 게임이 읽는 대문자 AI로 바꿔 저장한다
      var opts = safeCore.options;
      if (opts && typeof opts === 'object' && opts.hasOwnProperty('ai')) {
        if (opts.ai) opts.AI = true;
        delete opts.ai;
      }

      return run(MainDB.kkutu_shop.upsert(["_id", item._id]).set(safeCore))
        .then(function () {
          if (item.text) return run(MainDB.kkutu_shop_desc.upsert(["_id", item._id]).set(item.text));
        })
        .then(function () {
          return { id: item._id, ok: true };
        }, function (err) {
          return { id: item._id, ok: false, error: String((err && err.message) || err) };
        });
    });
    Promise.all(jobs).then(function (results) {
      res.send({ results: results });
    });
  });
};
function noticeAdmin(req, ...args) {
  JLog.info(`[ADMIN] ${req.originalUrl} ${req.ip} | ${args.join(" | ")}`);
}
// ===== 단어 일괄 추가: tools/add_multi.js·add_tpw.js와 같은 규칙(sub/word-adder.js) =====
// 거부·오류와 hit 보정만 서버 로그에 남기고, 단어마다 찍는 [SKIP]/[INSERT]는 뺀다
function adminWordLog(line, isError) {
  if (isError) JLog.warn(`[ADMIN] ${line.trim()}`);
  else if (!/\[(SKIP|INSERT)\]/.test(line)) JLog.info(`[ADMIN] ${line.trim()}`);
}
// 쿼리마다 로그를 남기는 MainDB 대신 연결 하나를 따로 열어 쓴다
async function withWordDB(fn) {
  var client = new PgClient({
    user: GLOBAL.PG_USER,
    password: GLOBAL.PG_PASSWORD,
    host: GLOBAL.PG_HOST,
    port: GLOBAL.PG_PORT,
    database: GLOBAL.PG_DATABASE,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(function () {});
  }
}
function isSpecialTheme(lang, theme) {
  return lang === "ko" && theme === "TPW";
}
// 특수 단어(TPW)는 add_tpw.js, 나머지 주제는 add_multi.js 규칙으로 넣고 결과 요약을 돌려준다.
// 바뀐 단어는 batch(WordHistory.begin)에 남겨 되돌릴 수 있게 한다.
// hit 보정(WordAdder.applyMinimumHit)은 add_multi.js처럼 주제 단어를 넣은 뒤 부르는 쪽에서 한 번 한다
async function addWordsLikeTools(client, lang, theme, words, batch) {
  var table = "kkutu_" + lang;
  var onChange = function (change) { return batch.record(table, theme, change); };
  if (isSpecialTheme(lang, theme)) {
    var t = await WordAdder.addSpecialWords(client, words, adminWordLog, onChange);
    return `특수 단어(TPW) ${words.length}개: 추가 ${t.inserted}, 이미 있음 ${t.skipped}, 숫자로 시작·끝 ${t.rejected}, 오류 ${t.error}`;
  }
  var s = await WordAdder.addTopicWords(client, table, theme, words, adminWordLog, onChange);
  return `주제 ${theme} 단어 ${words.length}개: 새로 추가 ${s.inserted}, 덮어씀 ${s.overwritten}, 주제 덧붙임 ${s.updated}, 이미 있음 ${s.skipped}, 숫자로 시작·끝 ${s.rejected}, 오류 ${s.error}`;
}
/**
 * 관리 페이지의 단어 추가 한 번(묶음). groups = [{ theme, words }]를 차례로 넣고 hit을 보정한 뒤
 * 기록을 남기고 디스코드 단어 로그로 알린다. 돌려주는 값: { batch: 묶음 번호, summary: 결과 요약 }
 */
function runWordBatch(req, source, lang, groups) {
  return withWordDB(async function (client) {
    var batch = await WordHistory.begin(client, { admin: WordHistory.adminName(req.session.profile), source: source, lang: lang });
    var lines = [];
    for (var g of groups) lines.push(await addWordsLikeTools(client, lang, g.theme, g.words, batch));
    if (groups.some(function (g) { return !isSpecialTheme(lang, g.theme); })) await WordAdder.applyMinimumHit(client, adminWordLog);
    var summary = lines.join("\n");
    await WordHistory.finish(client, batch, summary);
    return { batch: batch.id, summary: summary };
  });
}
// 파일 하나를 어떻게 넣을지 정한다 (tools 폴더 파일과 같은 규칙). 파일 이름은 규칙 판단에만 쓰고 경로로는 쓰지 않는다.
// 돌려주는 값: { lang, topic, groups: [{ theme, words }], count } 또는 { reason: 받지 않는 이유 }
function planWordFile(name, text) {
  var base = Path.basename(name);
  var ext = Path.extname(base).toLowerCase();
  if (ext !== ".txt" && ext !== ".tsv") return { reason: ".txt / .tsv 파일만 받습니다." };
  if (base.toLowerCase() === "tpw_words.txt") {
    var tpw = WordAdder.parseWordList(text, "ko");
    return { lang: "ko", topic: "TPW", groups: [{ theme: "TPW", words: tpw }], count: tpw.length };
  }
  if (ext === ".tsv" && Const.QUIZ_TOPIC.concat(Const.QUIZ_TOPIC_EN).indexOf(base.substring(0, 4).toUpperCase()) >= 0) {
    return { reason: "퀴즈 파일은 아직 받지 않습니다." };
  }
  var r = WordAdder.resolveTopicFromFilename(base);
  if (ext === ".txt") {
    if (!r.topic) return { reason: "파일 이름 앞 3글자가 주제 코드가 아닙니다. (예: 530_화학.txt)" };
    var words = WordAdder.parseWordList(text, r.lang);
    return { lang: r.lang, topic: r.topic, groups: [{ theme: r.topic, words: words }], count: words.length };
  }
  // TSV: 파일 이름에 주제가 없으면 행마다의 theme 열을 쓴다 (한국어 표)
  var parsed = WordAdder.parseTsvWords(text, r.lang || "ko", r.topic, function () {});
  return { lang: r.lang || "ko", topic: r.topic, groups: parsed.groups, count: parsed.count };
}
function checkAdmin(req, res) {
  if (!req.session.profile) {
    req.session.admin = false;
    return (res.send({ error: 400 }), false);
  }
  if (GLOBAL.ADMIN.indexOf(req.session.profile.id) == -1) {
    req.session.admin = false;
    return (res.send({ error: 400 }), false);
  }
  // 임시 데이터 접근 차단 (관리자 페이지 렌더링 제외)
  if (ADMIN_DATA_ACCESS_BLOCKED && req.path !== "/gwalli") {
    return (res.send({ error: 503, message: "Data access is temporarily blocked" }), false);
  }
  return true;
}
function parseKKuTuHot() {
  var R = new Lizard.Tail();

  Lizard.all([
    query(`SELECT * FROM kkutu_ko WHERE hit > 0 ORDER BY hit DESC LIMIT 50`),
    query(`SELECT * FROM kkutu_ko WHERE _id ~ '^...$' AND hit > 0 ORDER BY hit DESC LIMIT 50`),
    query(`SELECT * FROM kkutu_ko WHERE type = 'INJEONG' AND hit > 0 ORDER BY hit DESC LIMIT 50`),
    query(`SELECT * FROM kkutu_en WHERE hit > 0 ORDER BY hit DESC LIMIT 50`),
  ]).then(function ($docs) {
    R.go($docs);
  });
  function query(q) {
    var R = new Lizard.Tail();

    MainDB.kkutu["ko"].direct(q, function (err, $docs) {
      if (err) return JLog.error(err.toString());
      R.go($docs.rows);
    });
    return R;
  }
  return R;
}
