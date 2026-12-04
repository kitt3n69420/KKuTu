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
  // 이벤트 진행 상황: 시작한 이벤트(진행 중·끝남)만 최신순으로, 마일스톤과 이벤트 아이템 현황을 함께
  Server.get("/gwalli/events", function (req, res) {
    if (!checkAdmin(req, res)) return;
    withWordDB(loadEventStatus).then(function (data) {
      res.send(data);
    }, function (err) {
      JLog.error(`[ADMIN] 이벤트 현황 조회 중 오류: ${err.message}`, err);
      res.sendStatus(500);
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
// ===== 이벤트 진행 상황 =====
var ANNIV = Const.ANNIV, XMAS = Const.XMAS;
// 추석 달가루 단계와 보상 (routes/major.js CHUSEOK_MILESTONES와 같은 값. 끝난 이벤트라 그대로 옮겨 둠)
var CHUSEOK_TIERS = [2000, 5000, 10000, 20000, 30000, 50000, 75000, 100000];
var CHUSEOK_REWARDS = ["songpyeon", "gat", "b3_moon", "songpyeon_costume", "gradientname_moonlight", "fullmoon_bg", "kkotsin", "rabbit_jeolgu"];
var WISH_STATUS = { approved: "승인", pending: "대기", rejected: "거절" };
// 이벤트마다 따로 보여 줄 것: collect = eventitem 말고 이벤트에서 모으는 아이템, tracks = 마일스톤, stats = 그 밖의 현황.
// 마일스톤이 열리는 기준: counter = 서버 전체 공용 수치(shared_collecting.id) / allOf = 사람마다 이 아이템을 모두 단계 개수 이상 가짐 /
// party = 사람마다 파티 최고 기록(event_party)이 단계 인원 이상. claimId = 받은 기록(event_claim.eventid), 없으면 받은 기록을 남기지 않는 이벤트
var EVENT_EXTRA = {
  kkn_chuseok: {
    tracks: [{ title: "달가루 (서버 전체)", unit: "달가루", counter: "moondust", tiers: CHUSEOK_TIERS, rewards: CHUSEOK_REWARDS,
      note: "받은 기록이 남지 않는 이벤트라 '가진 사람'만 보여 줍니다." }],
    stats: async function (client) {
      var r = await client.query(`SELECT count(*)::int AS n FROM users WHERE (kkutu->'record'->'KWC'->>2)::numeric >= 1`);
      return [["달가루 모으기 점수가 있는 사람 (보상 받을 자격)", r.rows[0].n + "명"]];
    }
  },
  kkn_1st: {
    collect: Object.values(ANNIV.ITEM),
    tracks: [
      { title: "별가루 모으기 (다섯 색 모두 단계 개수 이상)", unit: "개", allOf: Object.values(ANNIV.ITEM), tiers: ANNIV.TIERS, rewards: ANNIV.REWARDS, claimId: ANNIV.EVENT_ID,
        note: "'달성한 사람'은 지금 가진 별가루 기준입니다 (바꾸기·성탄 기부로 쓰면 줄어듦)." },
      { title: "파티 (함께 플레이한 최대 인원)", unit: "명", party: ANNIV.EVENT_ID, tiers: ANNIV.PARTY_TIERS, rewards: ANNIV.PARTY_REWARDS, claimId: ANNIV.PARTY_CLAIM_ID }
    ],
    stats: async function (client, perUser) {
      var dust = Object.keys(perUser).filter(function (uid) {
        return Object.values(ANNIV.ITEM).some(function (id) { return perUser[uid][id] > 0; });
      }).length;
      var p = (await client.query("SELECT count(*)::int AS n, COALESCE(max(best), 0) AS best FROM event_party WHERE eventid = $1", [ANNIV.EVENT_ID])).rows[0];
      var w = (await client.query("SELECT status, count(*)::int AS n FROM event_wish WHERE eventid = $1 GROUP BY status ORDER BY status", [ANNIV.EVENT_ID])).rows;
      return [
        ["별가루를 가진 사람", dust + "명"],
        ["파티 기록이 있는 사람", p.n + "명 (최고 " + p.best + "명)"],
        ["별에게 빈 소원", w.map(function (r) { return (WISH_STATUS[r.status] || r.status) + " " + r.n; }).join(" · ") || "없음"]
      ];
    }
  },
  kkn_26xmas: {
    tracks: [{ title: "트리 꾸미기 (서버 전체 빛)", unit: "빛", counter: XMAS.COUNTER_ID, tiers: XMAS.TIERS, rewards: XMAS.REWARDS,
      note: "받은 기록 대신 지금 가진 수로 판단하는 이벤트라 (되팔면 다시 받을 수 있음) '가진 사람'만 보여 줍니다." }],
    stats: async function (client) {
      var r = (await client.query("SELECT count(*)::int AS n, count(*) FILTER (WHERE amount >= $2)::int AS ok FROM event_contrib WHERE eventid = $1",
        [XMAS.EVENT_ID, XMAS.CLAIM_MIN])).rows[0];
      return [["빛을 단 사람", r.n + "명 (보상 받을 자격인 빛 " + XMAS.CLAIM_MIN + " 이상: " + r.ok + "명)"]];
    }
  }
};
function uniq(list) {
  return list.filter(function (v, i) { return list.indexOf(v) === i; });
}
// 관리 페이지 이벤트 탭. 돌려주는 값: { now, events: 최신순, items: { 아이템ID: { name, listed, group, gif, holders, total } } }
// 아이템 수는 지금 모든 유저의 가방(box)과 착용 중(equip)인 것을 더한 값이다
async function loadEventStatus(client) {
  var now = Date.now();
  var rows = (await client.query(`SELECT _id, name, notice, start, "end", expmul, mnymul, eventitem, itemmul FROM event`)).rows;
  // 아직 시작하지 않은 이벤트는 숨긴다. 1970년으로 넣은 매년 이벤트(Const.isEventActive)는 시작이 늘 지난 것으로 보여 함께 나온다
  var events = rows.filter(function (e) { return Number(e.start) <= now; })
    .sort(function (a, b) { return Number(b.start) - Number(a.start); })
    .map(function (e) {
      var start = Number(e.start), end = Number(e.end);
      return {
        id: e._id, name: e.name,
        notice: String(e.notice || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, ""),
        start: start, end: end, yearly: new Date(start).getFullYear() === 1970,
        active: Const.isEventActive({ start: start, end: end }),
        expmul: e.expmul, mnymul: e.mnymul, itemmul: e.itemmul,
        drops: uniq(Array.isArray(e.eventitem) ? e.eventitem : []),
        collect: (EVENT_EXTRA[e._id] || {}).collect || [],
        exchanges: [], tracks: [], stats: []
      };
    });
  var byId = {};
  events.forEach(function (ev) { byId[ev.id] = ev; });
  (await client.query("SELECT recipe, result, eventid FROM itemexc WHERE eventid = ANY($1) ORDER BY _id", [Object.keys(byId)])).rows.forEach(function (r) {
    byId[r.eventid].exchanges.push({ recipe: r.recipe || {}, result: r.result });
  });

  var ids = [];
  events.forEach(function (ev) {
    ids.push.apply(ids, ev.drops.concat(ev.collect));
    ev.exchanges.forEach(function (x) { ids.push.apply(ids, Object.keys(x.recipe).concat(x.result)); });
    ((EVENT_EXTRA[ev.id] || {}).tracks || []).forEach(function (t) { ids.push.apply(ids, t.rewards); });
  });
  ids = uniq(ids);
  var items = {};
  (await client.query(`SELECT i.id, s._id IS NOT NULL AS listed, s."group", s.options, d."name_ko_KR" AS name
    FROM unnest($1::text[]) AS i(id) LEFT JOIN kkutu_shop s ON s._id = i.id LEFT JOIN kkutu_shop_desc d ON d._id = i.id`, [ids])).rows.forEach(function (r) {
    items[r.id] = { name: r.name || r.id, listed: r.listed, group: r.group, gif: !!(r.options && r.options.gif), holders: 0, total: 0 };
  });
  // 가방 값은 숫자이거나 기간제면 { value, expire }. 착용은 자리(Mlhand·Mrhand 등)마다 1개
  var perUser = {};
  (await client.query(`SELECT uid, id, sum(n) AS n FROM (
      SELECT u._id AS uid, e.key AS id, CASE json_typeof(e.value) WHEN 'number' THEN (e.value::text)::numeric
        WHEN 'object' THEN COALESCE((e.value->>'value')::numeric, 0) ELSE 0 END AS n
      FROM users u, json_each(u.box) e WHERE json_typeof(u.box) = 'object' AND e.key = ANY($1)
      UNION ALL
      SELECT u._id, e.value, 1 FROM users u, json_each_text(u.equip) e WHERE json_typeof(u.equip) = 'object' AND e.value = ANY($1)
    ) t GROUP BY uid, id`, [ids])).rows.forEach(function (r) {
    var n = Number(r.n);
    if (!(n > 0)) return;
    items[r.id].holders++;
    items[r.id].total += n;
    (perUser[r.uid] || (perUser[r.uid] = {}))[r.id] = n;
  });

  for (var ev of events) {
    var extra = EVENT_EXTRA[ev.id];
    if (!extra) continue;
    // 이 이벤트의 표가 없는 DB 등에서 실패하면 그 이벤트에만 오류를 붙이고 나머지는 보여 준다
    try {
      for (var t of extra.tracks || []) ev.tracks.push(await loadEventTrack(client, t, perUser));
      if (extra.stats) ev.stats = await extra.stats(client, perUser);
    } catch (err) {
      ev.error = err.message;
    }
  }
  return { now: now, events: events, items: items };
}
// 마일스톤 하나: 단계마다 기준, 달성(공용 수치면 넘었는지, 사람마다면 넘은 사람 수), 받은 기록 수, 보상
async function loadEventTrack(client, t, perUser) {
  var value = null, reached;
  if (t.counter) {
    var c = (await client.query("SELECT amount FROM shared_collecting WHERE id = $1", [t.counter])).rows[0];
    value = c ? Number(c.amount) : 0;
    reached = function (need) { return value >= need; };
  } else if (t.allOf) {
    var mins = Object.keys(perUser).map(function (uid) {
      return Math.min.apply(null, t.allOf.map(function (id) { return perUser[uid][id] || 0; }));
    });
    reached = function (need) { return mins.filter(function (m) { return m >= need; }).length; };
  } else {
    var bests = (await client.query("SELECT best, count(*)::int AS n FROM event_party WHERE eventid = $1 GROUP BY best", [t.party])).rows;
    reached = function (need) { return bests.reduce(function (s, r) { return s + (r.best >= need ? r.n : 0); }, 0); };
  }
  var claimed = null;
  if (t.claimId) {
    claimed = {};
    (await client.query("SELECT tier, count(*)::int AS n FROM event_claim WHERE eventid = $1 GROUP BY tier", [t.claimId])).rows.forEach(function (r) {
      claimed[r.tier] = r.n;
    });
  }
  return {
    title: t.title, unit: t.unit, note: t.note || "", value: value,
    tiers: t.tiers.map(function (need, i) {
      return { need: need, reached: reached(need), claimed: claimed ? claimed[i + 1] || 0 : null, reward: t.rewards[i] };
    })
  };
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
