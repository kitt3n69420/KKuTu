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

var Web = require("request");
var MainDB = require("../db");
var Lizard = require("../../sub/lizard");
var JLog = require("../../sub/jjlog");
var GLOBAL = require("../../sub/global.json");
var Const = require("../../const");
var ProfanityFilter = require("../../sub/profanity-filter");
var NicknameGuard = require("../../sub/nickname-guard");
var { validateInput } = require("../validators");
var KO_KR_LANG = require("../lang/ko_KR.json");
var Wardrobe = require("../wardrobe");
var CfAuto = require("../cf-auto");
var BagSync = require("../../sub/bag-sync");
var Enhance = require("../enhance");

var CHUSEOK_EVENT_ID = "kkn_chuseok";
var CHUSEOK_MILESTONES = [
  { tier: 1, threshold: 2000, itemId: "songpyeon" },
  { tier: 2, threshold: 5000, itemId: "gat" },
  { tier: 3, threshold: 10000, itemId: "b3_moon" },
  { tier: 4, threshold: 20000, itemId: "songpyeon_costume" },
  { tier: 5, threshold: 30000, itemId: "gradientname_moonlight" },
  { tier: 6, threshold: 50000, itemId: "fullmoon_bg" },
  { tier: 7, threshold: 75000, itemId: "kkotsin" },
  { tier: 8, threshold: 100000, itemId: "rabbit_jeolgu" }
];
var CHUSEOK_MAX_DUST = 100000;
// 마일스톤 아이템별 최대 획득 개수 (손에 든 송편은 양손에 하나씩 낄 수 있어 2개, 나머지는 1개)
var CHUSEOK_ITEM_MAX = { songpyeon: 2 };
// 착용 중인 아이템은 box에서 소모(0/삭제)되어 사라지므로, box 개수만으로는 실제 보유 수를 알 수 없다.
// box에 남아있는 개수 + 현재 장착 슬롯에 걸려있는 개수를 더해야 실제로 갖고 있는 개수가 나온다.
function getMoonOwnedCount(user, itemId) {
  var boxCount = Number((user.box && user.box[itemId]) || 0);
  var equipCount = 0;

  if (user.equip) {
    for (var part in user.equip) {
      if (user.equip[part] === itemId) equipCount++;
    }
  }
  return boxCount + equipCount;
}

function obtain($user, key, value, term, addValue) {
  var now = new Date().getTime();

  if (term) {
    if ($user.box[key]) {
      if (addValue) $user.box[key].value += value;
      else $user.box[key].expire += term;
    } else $user.box[key] = { value: value, expire: Math.round(now * 0.001 + term) };
  } else {
    $user.box[key] = ($user.box[key] || 0) + value;
  }
}
function consume($user, key, value, force) {
  var bd = $user.box[key];

  if (bd.value) {
    // 기한이 끝날 때까지 box 자체에서 사라지지는 않는다. 기한 만료 여부 확인 시점: 1. 로그인 2. box 조회 3. 게임 결과 반영 직전 4. 해당 항목 사용 직전
    if ((bd.value -= value) <= 0) {
      if (force || !bd.expire) delete $user.box[key];
    }
  } else {
    if (($user.box[key] -= value) <= 0) delete $user.box[key];
  }
}

exports.run = function (Server, page) {
  // 핑·가방·착용(users.money·box·equip)을 읽고 다시 쓰는 길은 이것으로 건다 (2026-12-18): 한 사람의 요청을 하나씩만 돌린다.
  // 잠금은 웹 워커·게임 서버가 같이 쓰는 Redis에 두고 응답을 보낼 때 푼다 (sub/bag-sync.js). 이 길들은 모두 저장이 끝난 뒤에 응답한다.
  // 예전에는 길마다 따로(또는 아예 안) 막아서, 되팔기와 착용을 동시에 보내면 되판 아이템이 가방에 돌아오고 핑만 늘었다.
  function bagPost(path, handler) {
    Server.post(path, BagSync.route(handler));
  }
  Server.get("/box", function (req, res) {
    if (req.session.profile) {
      /*if(Const.ADMIN.indexOf(req.session.profile.id) == -1){
        return res.send({ error: 555 });
      }*/
    } else {
      return res.send({ error: 400 });
    }
    MainDB.users
      .findOne(["_id", req.session.profile.id])
      .limit(["box", true])
      .on(function ($body) {
        if (!$body) {
          res.send({ error: 400 });
        } else {
          res.send($body.box);
        }
      });
  });
  Server.get("/help", function (req, res) {
    page(req, res, "help", {
      KO_INJEONG: Const.KO_INJEONG,
      KO_LANG: KO_KR_LANG.kkutu,
    });
  });
  Server.get("/ranking", function (req, res) {
    var pg = Number(req.query.p);
    var id = req.query.id;
    var RANK_TABLES = { exp: MainDB.redis, ksh: MainDB.redis_ksh, money: MainDB.redis_money };
    var type = RANK_TABLES.hasOwnProperty(req.query.type) ? req.query.type : 'exp';
    var table = RANK_TABLES[type];
    // 한 페이지 개수: 기본 12(기본 UI 랭킹 창), 신 UI 랭킹 화면은 n=50
    var lpp = req.query.n === "50" ? 50 : 12;

    // 입력 검증
    if (id && !validateInput(id, "string", { maxLength: 50, noSpecialChars: true })) {
      return res.send({ error: 400, message: "Invalid id" });
    }
    if (req.query.p && !validateInput(req.query.p, "number")) {
      return res.send({ error: 400, message: "Invalid page number" });
    }

    // 한끝/부자 랭킹의 LEVEL 표시는 해당 탭의 점수(모드별 점수/money)가 아니라
    // 유저의 전체 경험치 점수를 기준으로 해야 하므로 exp 랭킹에서 별도 조회한다.
    function withExpScore($body) {
      var R = new Lizard.Tail();

      if (type === 'exp' || !$body.data.length) {
        $body.data.forEach(function (item) { item.expScore = item.score; });
        R.go($body);
        return R;
      }
      Lizard.all($body.data.map(function (item) { return MainDB.redis.getScore(item.id); })).then(function (scores) {
        $body.data.forEach(function (item, i) { item.expScore = scores[i] || 0; });
        R.go($body);
      });
      return R;
    }
    // 접속하지 않은 유저 이름도 users의 닉네임으로 붙인다 (신 UI 포탈 랭킹·게임 안 랭킹 창 모두).
    function withNames($body) {
      var R = new Lizard.Tail();

      if (!$body.data.length) {
        R.go($body);
        return R;
      }
      MainDB.users.find(["_id", { $in: $body.data.map(function (item) { return item.id; }) }]).limit(["nickname", true]).on(function ($users) {
        var nick = {};

        ($users || []).forEach(function (u) { nick[u._id] = u.nickname; });
        $body.data.forEach(function (item) { item.name = nick[item.id] || null; });
        R.go($body);
      });
      return R;
    }

    if (id) {
      table.getSurround(id, lpp).then(function ($body) {
        withExpScore($body).then(function ($body) {
          withNames($body).then(function ($body) {
            res.send($body);
          });
        });
      });
    } else {
      if (isNaN(pg)) pg = 0;
      table.getPage(pg, lpp).then(function ($body) {
        withExpScore($body).then(function ($body) {
          withNames($body).then(function ($body) {
            res.send($body);
          });
        });
      });
    }
  });
  Server.get("/injeong/:word", function (req, res) {
    if (!req.session.profile) return res.send({ error: 402 });
    var word = req.params.word;
    var theme = req.query.theme;
    var now = Date.now();

    // 입력 검증
    if (!validateInput(word, "string", { maxLength: 50, noSpecialChars: true })) {
      return res.send({ error: 400, message: "Invalid word" });
    }
    if (theme && !validateInput(theme, "string", { maxLength: 20 })) {
      return res.send({ error: 400, message: "Invalid theme" });
    }

    if (now - req.session.injBefore < 2000) return res.send({ error: 429 });
    req.session.injBefore = now;

    MainDB.kkutu["ko"].findOne(["_id", word.replace(/[^가-힣0-9]/g, "")]).on(function ($word) {
      if ($word) return res.send({ error: 409 });
      MainDB.kkutu_injeong.findOne(["_id", word]).on(function ($ij) {
        if ($ij) {
          if ($ij.theme == "~") return res.send({ error: 406 });
          else return res.send({ error: 403 });
        }
        Web.get("https://namu.moe/w/" + encodeURI(word), function (err, _res) {
          if (err) return res.send({ error: 400 });
          else if (_res.statusCode != 200) return res.send({ error: 405 });
          MainDB.kkutu_injeong.insert(["_id", word], ["theme", theme], ["createdAt", now], ["writer", req.session.profile.id]).on(function ($res) {
            res.send({ message: "OK" });
          });
        });
      });
    });
  });
  Server.get("/cf/:word", function (req, res) {
    res.send(getCFRewards(req.params.word, Number(req.query.l || 0), req.query.b == "1"));
  });
  Server.get("/shop", function (req, res) {
    MainDB.kkutu_shop
      .find()
      .limit(["cost", true], ["term", true], ["group", true], ["options", true], ["updatedAt", true])
      .on(function ($goods) {
        // now: updatedAt이 이보다 뒤인 상품은 아직 판매 전 (사용자 PC 시계 대신 서버 시각으로 판단)
        res.json({ goods: $goods, now: Const.eventNow() });
      });
    // res.json({ error: 555 });
  });

  // 시스템 오류(DB 오류 등)로 닉네임 저장이 실패했을 때만 사용하는 대체 닉네임 생성/부여
  function makeFallbackCandidates(id) {
    return ["유저" + id.slice(-5), "유저" + id.slice(-8), "유저" + id];
  }
  function assignFallbackNickname(req, res, candidates) {
    candidates = candidates || makeFallbackCandidates(req.session.profile.id);
    if (!candidates.length) return res.send({ error: 500 });

    const candidate = candidates[0];
    const rest = candidates.slice(1);

    MainDB.users
      .update(["_id", req.session.profile.id])
      .set(["nickname", candidate])
      .on(
        function () {
          req.session.profile = { ...req.session.profile, name: candidate, title: candidate, nickname: candidate };
          MainDB.session.update(["_id", req.session.id]).set(["profile", req.session.profile]).on();
          res.send({ result: 200, nickname: candidate, autoAssigned: true });
        },
        null,
        function () {
          assignFallbackNickname(req, res, rest);
        },
      );
  }

  // POST
  // 신 UI 포탈의 내 프로필 창: 로그인한 본인의 지금 별명·소개말 (게임에서는 소켓으로 받음). 바꾸는 것은 아래 POST /profile 그대로
  Server.get("/profile/me", function (req, res) {
    if (!req.session.profile) return res.send({ error: 400 });
    MainDB.users.findOne(["_id", req.session.profile.id]).limit(["nickname", true], ["exordial", true]).on(function ($u) {
      if (!$u) return res.send({ error: 404 });
      res.send({ nickname: $u.nickname || "", exordial: $u.exordial || "" });
    });
  });
  Server.post("/profile", function (req, res) {
    let nickname = req.body.nickname;
    const exordial = req.body.exordial;
    const rawNickname = req.body.rawNickname;

    if (!req.session.profile) return res.send({ error: 400 });

    // 입력 검증
    if (nickname && !validateInput(nickname, "string", { maxLength: 12, noSpecialChars: true })) {
      return res.send({ error: 400, message: "Invalid nickname" });
    }
    if (exordial && !validateInput(exordial, "string", { maxLength: 100 })) {
      return res.send({ error: 400, message: "Invalid exordial" });
    }
    if (rawNickname && !validateInput(rawNickname, "string", { maxLength: 50 })) {
      return res.send({ error: 400, message: "Invalid raw nickname" });
    }

    if (exordial !== undefined)
      MainDB.users
        .update(["_id", req.session.profile.id])
        .set(["exordial", exordial.slice(0, 100)])
        .on();
    // console.log("[DEBUG] /profile received nickname:", nickname);
    // if (rawNickname) console.log("[DEBUG] /profile received raw nickname: " + rawNickname + " -> " + nickname);
    if (!nickname) return res.send({ result: 200 });

    // 서버 측 닉네임 욕설/금지어 검사
    // 주의: 일부만 잘라내는 필터링(치환)은 쓰지 않는다.
    // 예) "씨섹스발"에서 "섹스"만 제거하면 남은 부분이 "씨발"이 되어버리는 것처럼,
    // 치환 결과에 새로운 금지어가 생겨날 수 있기 때문에 포함 여부만 검사해 통째로 거부한다.
    if (nickname.length > 12) nickname = nickname.slice(0, 12);
    if (ProfanityFilter.isNicknameForbidden(nickname)) {
      return res.send({ error: 462, message: "Nickname contains a forbidden word" });
    }

    // 서버 측 허용 문자 검증 (클라이언트 우회 대비)
    if (GLOBAL.NICKNAME_LIMIT.REGEX) {
      const policy = new RegExp(GLOBAL.NICKNAME_LIMIT.REGEX[0], GLOBAL.NICKNAME_LIMIT.REGEX[1]);
      if (policy.test(nickname)) {
        return res.send({ error: 400, message: "Invalid nickname characters" });
      }
    }

    MainDB.users.findOne(["nickname", nickname]).on(
      function (data) {
        if (data && data._id !== req.session.profile.id) return res.send({ error: 456 });
        MainDB.users.findOne(["_id", req.session.profile.id]).on(
          function (requester) {
            const now = Number(new Date());

            if (!requester) return res.send({ error: 405 }); // 계정 줄이 아직 없음 (게임 서버의 첫 저장 전). 없으면 웹 워커가 죽음

            function proceedToUpdate() {
              MainDB.users
                .update(["_id", req.session.profile.id])
                .set(["nickname", nickname], ["nickChanged", now])
                .on(
                  function () {
                    req.session.profile = { ...req.session.profile, name: nickname, title: nickname, nickname };
                    MainDB.session.update(["_id", req.session.id]).set(["profile", req.session.profile]).on();
                    return res.send({ result: 200 });
                  },
                  null,
                  function (err) {
                    // 사전 검사를 통과했지만 동시 요청으로 유일성 제약이 걸린 경우: 중복으로 안내하고 재시도 유도
                    if (err && err.code === "23505") return res.send({ error: 456 });
                    assignFallbackNickname(req, res);
                  },
                );
            }

            if (GLOBAL.NICKNAME_LIMIT.TERM > 0) {
              // 현재 닉네임이 금지어를 포함하거나 다른 유저와 중복되는 상태라면
              // (금지어 목록이 나중에 추가되었거나, 유일성 제약 이전의 legacy 데이터인 경우)
              // 정상적으로 고칠 기회를 줘야 하므로 변경 주기 제한을 적용하지 않는다.
              NicknameGuard.isCurrentNicknameInvalid(
                MainDB,
                requester.nickname,
                requester._id,
                function (currentInvalid) {
                  if (!currentInvalid) {
                    const changedDate = new Date(Number(requester.nickChanged));

                    changedDate.setDate(changedDate.getDate() + GLOBAL.NICKNAME_LIMIT.TERM);

                    const remaining = Number(changedDate) - now;
                    if (remaining > 0) return res.send({ error: 457, remaining });
                  }
                  proceedToUpdate();
                },
              );
            } else {
              proceedToUpdate();
            }
          },
          null,
          function () {
            assignFallbackNickname(req, res);
          },
        );
      },
      null,
      function () {
        assignFallbackNickname(req, res);
      },
    );
  });

  // 강제 닉네임 설정 흐름에서 /profile 호출 자체가 실패(네트워크 오류 등)했을 때 클라이언트가 호출하는 안전망
  Server.post("/profile/fallback", function (req, res) {
    if (!req.session.profile) return res.send({ error: 400 });

    MainDB.users.findOne(["_id", req.session.profile.id]).on(
      function (requester) {
        if (requester && requester.nickname) {
          return res.send({ result: 200, nickname: requester.nickname });
        }
        assignFallbackNickname(req, res);
      },
      null,
      function () {
        assignFallbackNickname(req, res);
      },
    );
  });
  bagPost("/buy/:id", function (req, res) {
    if (req.session.profile) {
      var uid = req.session.profile.id;
      var gid = req.params.id;

      // 입력 검증
      if (!validateInput(gid, "string", { maxLength: 50, noSpecialChars: true })) {
        return res.json({ error: 400, message: "Invalid item id" });
      }

      MainDB.kkutu_shop.findOne(["_id", gid]).on(function ($item) {
        if (!$item) return res.json({ error: 400 });
        if ($item.cost < 0) return res.json({ error: 400 });
        if (Number($item.updatedAt) > Const.eventNow()) return res.json({ error: 400 }); // 판매 시작 전
        MainDB.users
          .findOne(["_id", uid])
          .limit(["money", true], ["box", true])
          .on(function ($user) {
            if (!$user) return res.json({ error: 400 });
            if (!$user.box) $user.box = {};
            var postM = $user.money - $item.cost;

            if (postM < 0) return res.send({ result: 400 });

            obtain($user, gid, 1, $item.term);
            MainDB.users
              .update(["_id", uid])
              .set(["money", postM], ["box", $user.box])
              .on(function ($fin) {
                res.send({ result: 200, money: postM, box: $user.box });
                JLog.log("[PURCHASED] " + gid + " by " + uid);
              });
            // HIT를 올리는 데에 동시성 문제가 발생한다. 조심하자.
            MainDB.kkutu_shop
              .update(["_id", gid])
              .set(["hit", $item.hit + 1])
              .on();
          });
      });
    } else res.json({ error: 423 });
  });
  bagPost("/equip/:id", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var gid = req.params.id;
    var isLeft = req.body.isLeft == "true";
    var now = Date.now() * 0.001;

    // 입력 검증
    if (!validateInput(gid, "string", { maxLength: 50, noSpecialChars: true })) {
      return res.json({ error: 400, message: "Invalid item id" });
    }
    if (req.body.isLeft && !validateInput(req.body.isLeft, "boolean")) {
      return res.json({ error: 400, message: "Invalid isLeft value" });
    }

    MainDB.users
      .findOne(["_id", uid])
      .limit(["box", true], ["equip", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        if (!$user.box) $user.box = {};
        if (!$user.equip) $user.equip = {};
        var q = $user.box[gid],
          r;

        // 강화한 아이템(id__n)은 상점 id로 찾고, 착용 칸에는 키 전체를 넣는다 (Const.ENHANCE)
        MainDB.kkutu_shop
          .findOne(["_id", Const.itemBase(gid)])
          .limit(["group", true])
          .on(function ($item) {
            if (!$item) return res.json({ error: 430 });
            if (!Const.AVAIL_EQUIP.includes($item.group)) return res.json({ error: 400 });

            var part = $item.group;
            if (part.substr(0, 3) == "BDG") part = "BDG";
            if (part == "Mhand") part = isLeft ? "Mlhand" : "Mrhand";
            var qid = $user.equip[part];

            if (qid) {
              r = $user.box[qid];
              if (r && r.expire) {
                obtain($user, qid, 1, r.expire, true);
              } else {
                obtain($user, qid, 1, now + $item.term, true);
              }
            }
            if (qid == gid) {
              delete $user.equip[part];
            } else {
              if (!q) return res.json({ error: 430 });
              consume($user, gid, 1);
              $user.equip[part] = gid;
            }
            MainDB.users
              .update(["_id", uid])
              .set(["box", $user.box], ["equip", $user.equip])
              .on(function ($res) {
                res.send({ result: 200, box: $user.box, equip: $user.equip });
              });
          });
      });
  });
  // 옷장 (Web/wardrobe.js): 지금 착용한 것을 4칸 중 하나에 저장하고, 저장한 모습 그대로 바꿔 입는다.
  // 갖고 있지 않게 된 아이템은 읽거나 입을 때 프리셋에서 뺀다. 바꿔 입은 뒤 클라이언트가 /equip처럼 refresh를 보내 게임 서버가 다시 읽음
  function wardrobeSlot(v) {
    var n = Number(v);

    return Number.isInteger(n) && n >= 0 && n < Wardrobe.SLOTS ? n : -1;
  }
  Server.get("/wardrobe", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;

    MainDB.users
      .findOne(["_id", uid])
      .limit(["box", true], ["equip", true], ["wardrobe", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        $user.box = $user.box || {};
        $user.equip = $user.equip || {};
        var removed = Wardrobe.prune($user, Date.now() * 0.001);

        if (!removed.length) return res.json({ wardrobe: $user.wardrobe, removed: removed });
        MainDB.users
          .update(["_id", uid])
          .set(["wardrobe", $user.wardrobe])
          .on(function () {
            res.json({ wardrobe: $user.wardrobe, removed: removed });
          });
      });
  });
  bagPost("/wardrobe/save/:slot", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var slot = wardrobeSlot(req.params.slot);

    if (slot < 0) return res.json({ error: 400 });
    MainDB.users
      .findOne(["_id", uid])
      .limit(["equip", true], ["wardrobe", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        // 클라이언트가 보낸 옷 목록은 받지 않고, DB의 지금 착용 상태를 그대로 저장
        $user.equip = $user.equip || {};
        Wardrobe.save($user, slot, Date.now());
        MainDB.users
          .update(["_id", uid])
          .set(["wardrobe", $user.wardrobe])
          .on(function () {
            res.json({ result: 200, wardrobe: $user.wardrobe });
          });
      });
  });
  bagPost("/wardrobe/apply/:slot", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var slot = wardrobeSlot(req.params.slot);

    if (slot < 0) return res.json({ error: 400 });
    MainDB.users
      .findOne(["_id", uid])
      .limit(["box", true], ["equip", true], ["wardrobe", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        $user.box = $user.box || {};
        $user.equip = $user.equip || {};
        var removed = Wardrobe.apply($user, slot, Date.now() * 0.001);

        if (!removed) return res.json({ error: 477 });
        MainDB.users
          .update(["_id", uid])
          .set(["box", $user.box], ["equip", $user.equip], ["wardrobe", $user.wardrobe])
          .on(function () {
            res.json({ result: 200, box: $user.box, equip: $user.equip, wardrobe: $user.wardrobe, removed: removed });
          });
      });
  });
  bagPost("/payback/:id", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var gid = req.params.id;
    var isDyn = gid.charAt() == "$";

    MainDB.users
      .findOne(["_id", uid])
      .limit(["money", true], ["box", true], ["equip", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        if (!$user.box) $user.box = {};
        var q = $user.box[gid];

        if (!q) return res.json({ error: 430 });
        // 장착 중인 아이템은 환불 불가
        if ($user.equip) {
          for (var part in $user.equip) {
            if ($user.equip[part] === gid) return res.json({ error: 426 });
          }
        }
        // 강화한 아이템(id__n)도 원래 값의 20% (강화에 쓴 핑은 돌려주지 않음)
        MainDB.kkutu_shop
          .findOne(["_id", isDyn ? gid.slice(0, 4) : Const.itemBase(gid)])
          .limit(["cost", true])
          .on(function ($item) {
            if (!$item) return res.json({ error: 430 });

            // 이벤트 동안만 파는 아이템(Const.SHOP_SALES의 PAYBACK)은 비매품으로 돌아간 뒤에도 그 값을 기준으로 되팖
            var sale = Const.SHOP_SALES.find(function (x) { return x.ID === gid && x.PAYBACK; });
            var base = Number($item.cost) < 0 && sale ? sale.PAYBACK : Number($item.cost);

            consume($user, gid, 1, true);
            $user.money = Number($user.money) + Math.max(0, Math.round(0.2 * base));
            MainDB.users
              .update(["_id", uid])
              .set(["money", $user.money], ["box", $user.box])
              .on(function ($res) {
                res.send({ result: 200, box: $user.box, money: $user.money });
              });
          });
      });
  });
  // 오십음도: 행(자음 계열)과 단(모음)으로 글자 하나를 특정.
  var JA_GYOU = {}; // 문자 -> 행 번호
  var JA_DAN = {}; // 문자 -> 단(a/i/u/e/o)
  var JA_TABLE = {}; // JA_TABLE[행][단] = 문자
  (function () {
    var GRID = [
      ["あ", "い", "う", "え", "お"],
      ["か", "き", "く", "け", "こ"],
      ["が", "ぎ", "ぐ", "げ", "ご"],
      ["さ", "し", "す", "せ", "そ"],
      ["ざ", "じ", "ず", "ぜ", "ぞ"],
      ["た", "ち", "つ", "て", "と"],
      ["だ", "ぢ", "づ", "で", "ど"],
      ["な", "に", "ぬ", "ね", "の"],
      ["は", "ひ", "ふ", "へ", "ほ"],
      ["ば", "び", "ぶ", "べ", "ぼ"],
      ["ぱ", "ぴ", "ぷ", "ぺ", "ぽ"],
      ["ま", "み", "む", "め", "も"],
      ["や", "", "ゆ", "", "よ"],
      ["ら", "り", "る", "れ", "ろ"],
      ["わ", "", "", "", "を"],
    ];
    var DAN = ["a", "i", "u", "e", "o"];
    GRID.forEach(function (row, gi) {
      JA_TABLE[gi] = {};
      row.forEach(function (ch, di) {
        if (!ch) return;
        JA_GYOU[ch] = gi;
        JA_DAN[ch] = DAN[di];
        JA_TABLE[gi][DAN[di]] = ch;
      });
    });
  })();
  // 가나(한 글자)를 한국어 표기법에 가까운 한글 음절 하나로 변환 (한국어 조각과 융합할 때 사용)
  var JA_TO_KO = {
    あ: "아", い: "이", う: "우", え: "에", お: "오",
    か: "카", き: "키", く: "쿠", け: "케", こ: "코",
    が: "가", ぎ: "기", ぐ: "구", げ: "게", ご: "고",
    さ: "사", し: "시", す: "스", せ: "세", そ: "소",
    ざ: "자", じ: "지", ず: "즈", ぜ: "제", ぞ: "조",
    た: "타", ち: "치", つ: "츠", て: "테", と: "토",
    だ: "다", ぢ: "지", づ: "즈", で: "데", ど: "도",
    な: "나", に: "니", ぬ: "누", ね: "네", の: "노",
    は: "하", ひ: "히", ふ: "후", へ: "헤", ほ: "호",
    ば: "바", び: "비", ぶ: "부", べ: "베", ぼ: "보",
    ぱ: "파", ぴ: "피", ぷ: "푸", ぺ: "페", ぽ: "포",
    ま: "마", み: "미", む: "무", め: "메", も: "모",
    や: "야", ゆ: "유", よ: "요",
    ら: "라", り: "리", る: "루", れ: "레", ろ: "로",
    わ: "와", を: "오", ん: "은",
    ゃ: "야", ゅ: "유", ょ: "요", ぁ: "아", ぃ: "이", ぅ: "우", ぇ: "에", ぉ: "오", っ: "츠",
  };
  function toHiragana(ch) {
    var c = ch.charCodeAt(0);
    return c >= 0x30a1 && c <= 0x30f6 ? String.fromCharCode(c - 0x60) : ch;
  }
  function charLang(ch) {
    if (/[a-zA-Z]/.test(ch)) return "en";
    if (/[가-힣]/.test(ch)) return "ko";
    if (/[ぁ-んァ-ヶ]/.test(ch)) return "ja";
    return null;
  }
  // 한글 음절 3개의 초성/중성/종성을 뒤섞어 새 음절 하나를 만듦
  function koFuse3(chars) {
    var kl = chars.map(function (ch) {
      var k = ch.charCodeAt(0) - 0xac00;
      return [Math.floor(k / 28 / 21), Math.floor(k / 28) % 21, k % 28];
    });
    var order = [0, 1, 2].sort(function () {
      return Math.random() < 0.5 ? -1 : 1;
    });
    var kr = order.map(function (v, i) {
      return kl[v][i];
    });
    return String.fromCharCode((kr[0] * 21 + kr[1]) * 28 + kr[2] + 0xac00);
  }
  // 한글 음절 2개 중 하나에서 초성+종성, 나머지 하나에서 중성을 뽑아 새 음절을 만듦
  function koFuse2(a, b) {
    var pair = Math.random() < 0.5 ? [a, b] : [b, a];
    var kc = pair[0].charCodeAt(0) - 0xac00;
    var kv = pair[1].charCodeAt(0) - 0xac00;
    var cho = Math.floor(kc / 28 / 21);
    var jong = kc % 28;
    var jung = Math.floor(kv / 28) % 21;
    return String.fromCharCode((cho * 21 + jung) * 28 + jong + 0xac00);
  }
  // 주어진 가나들 중 두 글자의 행+단 조합으로 만들 수 있는 글자를 찾아 그 중 무작위로 반환.
  // 후보가 없으면 주어진 글자 중 하나를 무작위로 반환.
  function jaFuse(chars) {
    var candidates = [];
    for (var i = 0; i < chars.length; i++) {
      for (var j = 0; j < chars.length; j++) {
        if (i === j) continue;
        var gi = JA_GYOU[toHiragana(chars[i])];
        var dn = JA_DAN[toHiragana(chars[j])];
        if (gi === undefined || dn === undefined) continue;
        var cand = JA_TABLE[gi][dn];
        if (cand) candidates.push(cand);
      }
    }
    if (candidates.length) return candidates[Math.floor(Math.random() * candidates.length)];
    return chars[Math.floor(Math.random() * chars.length)];
  }
  function jaToKoSyllable(ch) {
    return JA_TO_KO[toHiragana(ch)] || "가";
  }
  function randomAlpha() {
    return String.fromCharCode(97 + Math.floor(Math.random() * 26));
  }
  // a-z 중 주어진 글자들을 제외한 무작위 알파벳 하나를 반환
  function randomAlphaExcluding(excludeChars) {
    var excluded = excludeChars.map(function (ch) {
      return ch.toLowerCase();
    });
    var pool = [];
    for (var i = 0; i < 26; i++) {
      var c = String.fromCharCode(97 + i);
      if (excluded.indexOf(c) === -1) pool.push(c);
    }
    if (!pool.length) return randomAlpha();
    return pool[Math.floor(Math.random() * pool.length)];
  }
  var JA_ALL_CHARS = Object.keys(JA_GYOU);
  function randomKana() {
    return JA_ALL_CHARS[Math.floor(Math.random() * JA_ALL_CHARS.length)];
  }
  // 뜻이 없는 글자 조각 3개를 융합해 새 글자 하나를 만듦. 언어가 섞인 경우의 규칙은 아래 분기 참고.
  function blendWord(word) {
    var chars = word.split("");
    var byLang = { ko: [], en: [], ja: [] };

    chars.forEach(function (ch) {
      var lang = charLang(ch);
      if (byLang[lang]) byLang[lang].push(ch);
    });
    var ko = byLang.ko, en = byLang.en, ja = byLang.ja;

    if (ko.length === 3) return koFuse3(ko);
    if (en.length === 3) return randomAlphaExcluding(en);
    if (ja.length === 3) return jaFuse(ja);

    if (ko.length === 2 && en.length === 1) return koFuse2(ko[0], ko[1]);
    if (ko.length === 2 && ja.length === 1) return koFuse3([ko[0], ko[1], jaToKoSyllable(ja[0])]);
    if (ja.length === 2) return jaFuse(ja); // 일본어 2 + 나머지 1: 나머지는 무시하고 둘만 행/단 조합
    if (en.length === 2) return randomAlphaExcluding(en); // 영어 2 + 나머지 1: 나머지는 무시

    if (ko.length === 1 && en.length === 1 && ja.length === 1) {
      var r = Math.random();
      if (r < 1 / 3) return randomKana();
      if (r < 2 / 3) return randomAlpha();
      return ko[0];
    }
    return chars[Math.floor(Math.random() * chars.length)];
  }
  function parseLanguage(word) {
    if (word.match(/[ぁ-んァ-ヶ]/)) return "ja";
    return word.match(/[a-zA-Z]/) ? "en" : "ko";
  }
  // 조합 한 번 처리 (/cf와 자동 조합이 같이 씀): 재료 조각(need: 조각 id → 개수)을 쓰고, 보상을 굴려 상자에 넣고, 비용을 뺀다.
  // 핑이 충분한지와 조각이 있는지는 부르는 쪽에서 확인. 얻은 것 목록을 돌려줌
  function applyCF($user, need, word, matchWord, cfr, blend) {
    var gain = [];
    var i, o;

    for (i in need) consume($user, i, need[i]);
    for (i in cfr.data) {
      o = cfr.data[i];

      if (Math.random() >= o.rate) continue;
      if (o.key.charAt(4) == "?") {
        o.key = o.key.slice(0, 4) + (blend ? blendWord(matchWord) : word.charAt(Math.floor(Math.random() * word.length)));
      }
      obtain($user, o.key, o.value, o.term);
      gain.push(o);
      // 의도된 보너스: 조합 보상으로 일반 글자 조각을 얻을 때 20% 확률로 공백 글자 조각('★')도 함께 얻음.
      var tier = o.key.slice(0, 4);
      if ((tier === "$WPA" || tier === "$WPB" || tier === "$WPC") && Math.random() < 0.2) {
        var blankItem = { key: tier + "★", value: 1, rate: 1 };
        obtain($user, blankItem.key, blankItem.value);
        gain.push(blankItem);
      }
    }
    $user.money -= cfr.cost;
    return gain;
  }
  bagPost("/cf", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var tray = (req.body.tray || "").split("|");
    var i;

    if (tray.length < 1 || tray.length > 10) return res.json({ error: 400 });
    MainDB.users
      .findOne(["_id", uid])
      .limit(["money", true], ["box", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        if (!$user.box) $user.box = {};
        var req = {},
          word = "",
          level = 0;
        var cfr, gain;
        var blend;

        for (i in tray) {
          word += tray[i].slice(4);
          level += 68 - tray[i].charCodeAt(3);
          req[tray[i]] = (req[tray[i]] || 0) + 1;
          if (($user.box[tray[i]] || 0) < req[tray[i]]) return res.json({ error: 434 });
        }
        // 공백 글자 조각('★', 구버전 '　' 포함)은 매칭에서 항상 제외됨(어디에 넣어도 무시되고 나머지 글자만으로 단어를 맞춤).
        // 단, 보상 계산(getCFRewards)의 word.length/level은 공백을 포함한 전체 조각 수를 그대로 쓰므로,
        // 공백을 채워 넣으면 실제 단어는 그대로 유지한 채 보상만 부스트할 수 있음(의도된 동작).
        var matchWord = word.replace(/[　★]/g, "");
        MainDB.kkutu[parseLanguage(matchWord)].findOne(["_id", matchWord]).on(function ($dic) {
          if (!$dic) {
            if (matchWord.length == 3) {
              blend = true;
            } else return res.json({ error: 404 });
          }
          cfr = getCFRewards(word, level, blend);
          if ($user.money < cfr.cost) return res.json({ error: 407 });
          gain = applyCF($user, req, word, matchWord, cfr, blend);
          MainDB.users
            .update(["_id", uid])
            .set(["money", $user.money], ["box", $user.box])
            .on(function ($res) {
              dailyAdd(uid, 'craft', 1, function (dailyDone) {
                res.send({ result: 200, box: $user.box, money: $user.money, gain: gain, dailyDone: dailyDone });
              });
            });
        });
      });
    // res.send(getCFRewards(req.params.word, Number(req.query.l || 0)));
  });
  // 글자 조합소 자동 조합 (사용자 사양 2026-11-16, 고르기는 Web/cf-auto.js).
  // 결과 보기 값을 내고 조합 결과(만들 단어·비용)를 먼저 봐야만 조합할 수 있다. 본 결과는 세션에 10분 두고, 조합 때 그대로 쓴다.
  // 길 이름이 /cf/...가 아닌 이유: 위의 GET /cf/:word가 "/cf/auto"를 단어 "auto"로 잡음
  var CF_AUTO_FEE_PER_PIECE = 100; // 결과 보기 값 = 가진 글자 조각 수(★ 공백 조각 제외, 등급 무관) × 100핑 (만들 단어가 없으면 받지 않음)
  var CF_AUTO_MAX = 100; // 한 번에 조합하는 최대 단어 수
  var CF_AUTO_TTL = 10 * 60 * 1000;
  var CF_AUTO_CACHE_TTL = 3 * 60 * 1000;
  var _cfAutoCache = {}; // 솎솎 봇(sock.js)의 단어 캐시와 같음: 같은 글자 묶음이면 3분 동안 다시 묻지 않음
  var _cfAutoBusy = {}; // 같은 사람의 겹친 요청 막기 (DB 응답이 안 와도 30초 뒤 풀림)

  function cfAutoLock(uid) {
    var now = Date.now();

    if (_cfAutoBusy[uid] && now - _cfAutoBusy[uid] < 30000) return false;
    _cfAutoBusy[uid] = now;
    return true;
  }
  // 그 글자들로만 된 2~10글자 사전 단어 (긴 단어 → 자주 쓰는 순). 솎솎 봇과 달리 글자는 SQL에 붙이지 않고 매개변수로 넘김
  function cfAutoWords(lang, chars, cb) {
    var key = lang + ":" + chars.split("").sort().join("");
    var now = Date.now();
    var cached = _cfAutoCache[key];

    if (cached && now - cached.time < CF_AUTO_CACHE_TTL) return cb(cached.words);
    MainDB.kkutu[lang].direct(
      "SELECT _id FROM kkutu_" + lang + " WHERE char_length(_id) BETWEEN 2 AND " + CfAuto.MAX_LEN +
        " AND _id ~ $1 ORDER BY char_length(_id) DESC, hit DESC, _id LIMIT 5000",
      [CfAuto.wordRegex(chars)],
      function (err, res) {
        if (err || !res) return cb([]);
        var words = res.rows.map(function (r) { return r._id; });
        var k;

        for (k in _cfAutoCache) if (now - _cfAutoCache[k].time >= CF_AUTO_CACHE_TTL) delete _cfAutoCache[k];
        _cfAutoCache[key] = { time: now, words: words };
        cb(words);
      },
    );
  }
  function cfAutoPaid(req) {
    var paid = req.session.cfAuto;

    return paid && Date.now() - paid.at < CF_AUTO_TTL ? paid : null;
  }
  // count: CfAuto.collectPieces(...).count (글자 → 개수, ★은 이미 빠져 있음)
  function cfAutoFee(count) {
    var n = 0;

    for (var ch in count) n += count[ch];
    return n * CF_AUTO_FEE_PER_PIECE;
  }
  // 이미 값을 내고 본 결과가 있으면 돌려줌 (창을 다시 열어도 또 내지 않게). 결과 보기 값은 지금 가진 조각 수로 셈
  Server.get("/cf-auto", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var paid = cfAutoPaid(req);

    MainDB.users
      .findOne(["_id", req.session.profile.id])
      .limit(["box", true])
      .on(function ($user) {
        if (!$user) return res.json({ error: 400 });
        res.json({ plan: paid ? paid.list : null, fee: cfAutoFee(CfAuto.collectPieces($user.box || {}).count) });
      });
  });
  // 결과 보기: 조각 수 × 100핑을 내면 만들 단어를 골라 보여 줌. 결과 보기 값을 뺀 핑으로 만들 수 있는 데까지만 남김
  bagPost("/cf-auto/preview", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;

    if (!cfAutoLock(uid)) return res.json({ error: 479 });
    function done(data) {
      delete _cfAutoBusy[uid];
      res.json(data);
    }
    MainDB.users
      .findOne(["_id", uid])
      .limit(["money", true], ["box", true])
      .on(function ($user) {
        if (!$user) return done({ error: 400 });
        var money = Number($user.money) || 0;
        var pieces = CfAuto.collectPieces($user.box || {});
        var fee = cfAutoFee(pieces.count);
        var langs = Object.keys(pieces.chars);
        var words = [];
        var left = langs.length;

        if (money < fee) return done({ error: 407 });
        if (!left) return done({ result: 200, plan: [], reason: "none" });
        langs.forEach(function (lang) {
          cfAutoWords(lang, pieces.chars[lang], function (list) {
            words = words.concat(list);
            if (--left) return;

            var plan = CfAuto.assignTiers(CfAuto.planWords(pieces.count, words, CF_AUTO_MAX), pieces.tiers);
            var budget = money - fee;
            var list2 = [];

            // 긴 단어부터, 남은 핑으로 못 만드는 단어는 건너뛰고 만들 수 있는 것까지 계속
            plan.forEach(function (p) {
              var cost = getCFRewards(p.word, p.level, false).cost;

              if (cost > budget) return;
              budget -= cost;
              list2.push({ word: p.word, tray: p.tray, cost: cost });
            });
            if (!list2.length) return done({ result: 200, plan: [], reason: plan.length ? "money" : "none" });
            MainDB.users
              .update(["_id", uid])
              .set(["money", money - fee])
              .on(function () {
                req.session.cfAuto = { at: Date.now(), list: list2 };
                done({ result: 200, plan: list2, money: money - fee });
              });
          });
        });
      });
  });
  // 조합: 결과 보기에서 정한 단어를 차례로 조합. 그사이 조각이 줄었으면 그 단어는 건너뛰고, 핑이 모자란 단어도 건너뜀
  bagPost("/cf-auto/run", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var paid = cfAutoPaid(req);

    if (!paid) return res.json({ error: 478 });
    if (!cfAutoLock(uid)) return res.json({ error: 479 });
    function done(data) {
      delete _cfAutoBusy[uid];
      res.json(data);
    }
    MainDB.users
      .findOne(["_id", uid])
      .limit(["money", true], ["box", true])
      .on(function ($user) {
        if (!$user) return done({ error: 400 });
        if (!$user.box) $user.box = {};
        $user.money = Number($user.money) || 0;
        var made = [], gains = {};
        var skipped = 0;

        paid.list.forEach(function (p) {
          var need = {}, level = 0;
          var lacking, cfr;

          p.tray.forEach(function (t) {
            need[t] = (need[t] || 0) + 1;
            level += 68 - t.charCodeAt(3);
          });
          lacking = Object.keys(need).some(function (id) { return (Number($user.box[id]) || 0) < need[id]; });
          cfr = getCFRewards(p.word, level, false);
          if (lacking || $user.money < cfr.cost) {
            skipped++;
            return;
          }
          applyCF($user, need, p.word, p.word, cfr, false).forEach(function (o) {
            gains[o.key] = (gains[o.key] || 0) + o.value;
          });
          made.push(p.word);
        });
        delete req.session.cfAuto;

        var gain = Object.keys(gains).map(function (k) { return { key: k, value: gains[k] }; });
        // fee: 조각이 줄었으니 다음 결과 보기 값도 새로 셈
        var result = { result: 200, made: made, skipped: skipped, gain: gain, box: $user.box, money: $user.money, fee: cfAutoFee(CfAuto.collectPieces($user.box).count) };

        if (!made.length) return done(result);
        MainDB.users
          .update(["_id", uid])
          .set(["money", $user.money], ["box", $user.box])
          .on(function () {
            dailyAdd(uid, 'craft', made.length, function (dailyDone) {
              result.dailyDone = dailyDone;
              done(result);
            });
          });
      });
  });
  // 조합 결과의 가방 키: 강화한 재료로 조합하면 결과도 두 재료 강 수의 기하평균(반올림)만큼 강화된 채로 나옴 (Enhance.craftLevel).
  // 결과가 강화 대상이 아니면 0강
  function craftResultKey(result, a, b, callback) {
    var lv = Enhance.craftLevel(a, b);

    if (!lv) return callback(result);
    MainDB.kkutu_shop.findOne(["_id", result]).on(function ($r) {
      callback(Enhance.canEnhance($r, Const.eventNow()) ? Const.itemKey(result, lv) : result);
    });
  }
  Server.get("/craft-check", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var a = req.query.item1;
    var b = req.query.item2;

    if (!a || !b) return res.json({ error: 400 });
    if (!validateInput(a, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    if (!validateInput(b, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    // 강화한 아이템(id__n)도 재료로 씀: 조합식·값은 원래 id로 찾음
    var baseA = Const.itemBase(a);
    var baseB = Const.itemBase(b);
    var items = [baseA, baseB].sort();

    // itemA, itemB, recipe 3개 쿼리를 병렬 실행
    var _itemA = null, _itemB = null, _recipe = null, _done = 0, _failed = false;
    function craftCheckDone() {
      if (_failed) return;
      if (++_done < 3) return;
      if (!_itemA || !_itemB) { _failed = true; return res.json({ error: 400 }); }

      function sendResult(recipe) {
        var costA = Math.abs(_itemA.cost || 0);
        var costB = Math.abs(_itemB.cost || 0);
        var craftCost = Math.round(Math.sqrt(costA * costA + costB * costB) / 3);
        craftResultKey(recipe.result, a, b, function (key) {
          res.json({ result: recipe.result, key: key, cost: craftCost });
        });
      }

      if (_recipe) return sendResult(_recipe);

      // 정확한 아이템 ID 레시피가 없으면 크래프트 그룹으로 검색
      var gA = Const.getCraftGroup(baseA);
      var gB = Const.getCraftGroup(baseB);
      if (!gA && !gB) { _failed = true; return res.json({ result: null, reason: "no_recipe" }); }
      // 그룹명 또는 원래 아이템 ID를 사용하여 검색
      var lookupA = gA || baseA;
      var lookupB = gB || baseB;
      var groupItems = [lookupA, lookupB].sort();
      MainDB.crafting.findOne(["item1", groupItems[0]], ["item2", groupItems[1]]).on(function ($gr) {
        if (!$gr) { _failed = true; return res.json({ result: null, reason: "no_recipe" }); }
        sendResult($gr);
      });
    }
    MainDB.kkutu_shop.findOne(["_id", baseA]).limit(["group", true], ["cost", true]).on(function ($r) { _itemA = $r; craftCheckDone(); });
    MainDB.kkutu_shop.findOne(["_id", baseB]).limit(["group", true], ["cost", true]).on(function ($r) { _itemB = $r; craftCheckDone(); });
    MainDB.crafting.findOne(["item1", items[0]], ["item2", items[1]]).on(function ($r) { _recipe = $r; craftCheckDone(); });
  });
  bagPost("/craft", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var a = req.body.item1;
    var b = req.body.item2;

    if (!a || !b) return res.json({ error: 400 });
    if (!validateInput(a, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    if (!validateInput(b, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    // 강화한 아이템(id__n)도 재료로 씀: 조합식·값은 원래 id로 찾고, 개수는 가방 키 그대로 셈
    var baseA = Const.itemBase(a);
    var baseB = Const.itemBase(b);
    var items = [baseA, baseB].sort();

    // recipe, user 쿼리를 병렬 실행
    var _recipe = null, _user = null, _phase1 = 0, _failed = false;
    function craftPhase1() {
      if (_failed) return;
      if (++_phase1 < 2) return;
      if (!_user) { _failed = true; return res.json({ error: 400 }); }
      if (!_user.box) _user.box = {};

      function executeCraft(recipe) {
        if (a === b) {
          var bd = _user.box[a];
          var count = (typeof bd === "number") ? bd : (bd && bd.value ? bd.value : 0);
          if (count < 2) { _failed = true; return res.json({ error: 434 }); }
        } else {
          var bdA = _user.box[a];
          var bdB = _user.box[b];
          var countA = (typeof bdA === "number") ? bdA : (bdA && bdA.value ? bdA.value : 0);
          var countB = (typeof bdB === "number") ? bdB : (bdB && bdB.value ? bdB.value : 0);
          if (countA < 1 || countB < 1) { _failed = true; return res.json({ error: 434 }); }
        }

        // itemA, itemB 가격 조회도 병렬 실행
        var _itemA = null, _itemB = null, _phase2 = 0;
        function craftPhase2() {
          if (_failed) return;
          if (++_phase2 < 2) return;
          var costA = Math.abs(_itemA ? _itemA.cost : 0);
          var costB = Math.abs(_itemB ? _itemB.cost : 0);
          var craftCost = Math.round(Math.sqrt(costA * costA + costB * costB) / 3);

          if (_user.money < craftCost) { _failed = true; return res.json({ error: 407 }); }

          craftResultKey(recipe.result, a, b, function (key) {
            consume(_user, a, 1, true);
            consume(_user, b, 1, true);
            obtain(_user, key, 1);
            _user.money -= craftCost;

            MainDB.users.update(["_id", uid]).set(["money", _user.money], ["box", _user.box]).on(function ($fin) {
              res.send({ result: 200, box: _user.box, money: _user.money, crafted: key });
              JLog.log("[CRAFTED] " + a + " + " + b + " => " + key + " by " + uid);
            });
          });
        }
        MainDB.kkutu_shop.findOne(["_id", baseA]).limit(["cost", true]).on(function ($r) { _itemA = $r; craftPhase2(); });
        MainDB.kkutu_shop.findOne(["_id", baseB]).limit(["cost", true]).on(function ($r) { _itemB = $r; craftPhase2(); });
      }

      if (_recipe) return executeCraft(_recipe);

      // 정확한 아이템 ID 레시피가 없으면 크래프트 그룹으로 검색
      var gA = Const.getCraftGroup(baseA);
      var gB = Const.getCraftGroup(baseB);
      if (!gA && !gB) { _failed = true; return res.json({ error: 400 }); }
      var lookupA = gA || baseA;
      var lookupB = gB || baseB;
      var groupItems = [lookupA, lookupB].sort();
      MainDB.crafting.findOne(["item1", groupItems[0]], ["item2", groupItems[1]]).on(function ($gr) {
        if (!$gr) { _failed = true; return res.json({ error: 400 }); }
        executeCraft($gr);
      });
    }
    MainDB.crafting.findOne(["item1", items[0]], ["item2", items[1]]).on(function ($r) { _recipe = $r; craftPhase1(); });
    MainDB.users.findOne(["_id", uid]).limit(["money", true], ["box", true]).on(function ($r) { _user = $r; craftPhase1(); });
  });
  // 아이템 강화 (아이템 연구소 강화 탭, 규칙은 Web/enhance.js·Const.ENHANCE): 가방에 있는 아이템 1개를 한 단계 올린다. 굴리기는 서버만 한다.
  // 요청: id = 가방 키(0강 = 상점 id, n강 = id__n), protect = 파괴 방지 %(0 = 끔, 1~5강은 파괴가 없어 무시). 입고 있는 아이템은 가방에 없어서 못 함
  // 결과: success(새 강 수 키로 1개 옮김) · fail(그대로) · saved(파괴가 나왔지만 방지로 그대로) · broken(1개 사라짐). 어느 결과든 비용은 냄
  bagPost("/enhance", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var id = req.body.id;
    var protect = Number(req.body.protect) || 0;

    if (!validateInput(id, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    if (!Enhance.validProtect(protect)) return res.json({ error: 400 });
    var base = Const.itemBase(id);
    var target = Const.itemLevel(id) + 1;

    if (target > Const.ENHANCE.MAX) return res.json({ error: 482 });
    MainDB.kkutu_shop.findOne(["_id", base]).on(function ($item) {
      if (!Enhance.canEnhance($item, Const.eventNow())) return res.json({ error: 481 });
      MainDB.users
        .findOne(["_id", uid])
        .limit(["money", true], ["box", true])
        .on(function ($user) {
          if (!$user) return res.json({ error: 400 });
          if (!$user.box) $user.box = {};
          if (Enhance.usable($user.box, id, Date.now() * 0.001) < 1) return res.json({ error: 430 });
          var cost = Enhance.cost(Enhance.price($item), target, protect);

          if (Number($user.money) < cost) return res.json({ error: 407 });
          var outcome = Enhance.roll(target, protect);
          var to = null;

          $user.money = Number($user.money) - cost;
          if (outcome === "success" || outcome === "broken") Enhance.takeOne($user.box, id);
          if (outcome === "success") Enhance.addOne($user.box, (to = Const.itemKey(base, target)));
          MainDB.users
            .update(["_id", uid])
            .set(["money", $user.money], ["box", $user.box])
            .on(function () {
              res.json({ result: 200, outcome: outcome, from: id, to: to, cost: cost, money: $user.money, box: $user.box });
              JLog.log("[ENHANCE] " + id + " -> " + target + " " + outcome + " (cost " + cost + ", protect " + protect + ") by " + uid);
            });
        });
    });
  });
  Server.get("/exchange-offers", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _events = null, _recipes = null, _user = null, _done = 0;

    function done() {
      if (++_done < 3) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};

      var activeEventIds = (_events || []).filter(Const.isEventActive).map(function (e) { return e._id; });
      var validRecipes = (_recipes || []).filter(function (r) {
        return r.eventid === null || activeEventIds.indexOf(r.eventid) !== -1;
      });
      function affordable(r) {
        var keys = Object.keys(r.recipe);
        for (var i = 0; i < keys.length; i++) {
          var bd = _user.box[keys[i]];
          var have = (typeof bd === 'number') ? bd : (bd && bd.value ? bd.value : 0);
          if (have < r.recipe[keys[i]]) return false;
        }
        return true;
      }
      // ?event=이벤트ID: 그 이벤트의 교환 목록 전부와 지금 바꿀 수 있는지 (겨울 간식 상점처럼 메뉴판을 다 보여 줄 때)
      if (req.query.event) {
        return res.json({
          offers: validRecipes.filter(function (r) { return r.eventid === req.query.event; })
            .sort(function (a, b) { return a._id - b._id; }) // SQL에 넣은 순서 = 메뉴 순서
            .map(function (r) { return { recipe: r.recipe, result: r.result, can: affordable(r) }; })
        });
      }
      var offers = validRecipes.filter(affordable).map(function (r) { return { recipe: r.recipe, result: r.result }; });

      res.json({ offers: offers });
    }
    MainDB.event.find().on(function ($r) { _events = $r || []; done(); });
    MainDB.itemexc.find().on(function ($r) { _recipes = $r || []; done(); });
    MainDB.users.findOne(["_id", uid]).limit(["box", true]).on(function ($r) { _user = $r; done(); });
  });
  bagPost("/exchange", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;

    var itemsParam = req.body.items;
    if (!itemsParam) return res.json({ error: 400 });

    var tray;
    try { tray = JSON.parse(itemsParam); } catch (e) { return res.json({ error: 400 }); }
    if (typeof tray !== 'object' || Array.isArray(tray) || tray === null) return res.json({ error: 400 });

    var trayKeys = Object.keys(tray);
    if (trayKeys.length === 0) return res.json({ error: 400 });
    for (var k = 0; k < trayKeys.length; k++) {
      if (!validateInput(trayKeys[k], "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
      if (typeof tray[trayKeys[k]] !== 'number' || tray[trayKeys[k]] < 1 || !Number.isInteger(tray[trayKeys[k]])) return res.json({ error: 400 });
    }

    var _events = null, _recipes = null, _user = null, _phase1 = 0, _failed = false;
    function excPhase1() {
      if (_failed) return;
      if (++_phase1 < 3) return;
      if (!_user) { _failed = true; return res.json({ error: 400 }); }
      if (!_user.box) _user.box = {};

      var activeEventIds = (_events || []).filter(Const.isEventActive).map(function (e) { return e._id; });
      var validRecipes = (_recipes || []).filter(function (r) {
        return r.eventid === null || activeEventIds.indexOf(r.eventid) !== -1;
      });
      var match = null;
      // 재료가 같은 레시피가 여럿일 수 있어서(겨울 간식 포장마차·간식 꾸러미) 받을 아이템(result)이 오면 그것까지 맞춘다
      var wantResult = typeof req.body.result === 'string' ? req.body.result : null;
      for (var i = 0; i < validRecipes.length; i++) {
        if (wantResult && validRecipes[i].result !== wantResult) continue;
        var recipe = validRecipes[i].recipe;
        var recipeKeys = Object.keys(recipe);
        if (recipeKeys.length !== trayKeys.length) continue;
        var ok = true;
        for (var j = 0; j < recipeKeys.length; j++) {
          if (tray[recipeKeys[j]] !== recipe[recipeKeys[j]]) { ok = false; break; }
        }
        if (ok) { match = validRecipes[i]; break; }
      }
      if (!match) { _failed = true; return res.json({ error: 458 }); }

      var matchRecipe = match.recipe;
      var matchKeys = Object.keys(matchRecipe);
      for (var m = 0; m < matchKeys.length; m++) {
        var itemId = matchKeys[m];
        var needed = matchRecipe[itemId];
        var bd = _user.box[itemId];
        var have = (typeof bd === 'number') ? bd : (bd && bd.value ? bd.value : 0);
        if (have < needed) { _failed = true; return res.json({ error: 434 }); }
      }

      for (var c = 0; c < matchKeys.length; c++) {
        consume(_user, matchKeys[c], matchRecipe[matchKeys[c]], true);
      }
      obtain(_user, match.result, 1);

      MainDB.users.update(["_id", uid]).set(["box", _user.box]).on(function () {
        res.json({ result: 200, box: _user.box, exchanged: match.result });
        JLog.log("[EXCHANGED] " + JSON.stringify(tray) + " => " + match.result + " by " + uid);
      });
    }
    MainDB.event.find().on(function ($r) { _events = $r || []; excPhase1(); });
    MainDB.itemexc.find().on(function ($r) { _recipes = $r || []; excPhase1(); });
    MainDB.users.findOne(["_id", uid]).limit(["box", true]).on(function ($r) { _user = $r; excPhase1(); });
  });
  // ===== 2027 봄 벚꽃 이벤트: 흩날려라, 벚꽃잎! (Const.SAKURA) =====
  // 진행 중인 벚꽃 이벤트(없으면 null), 받을 꽃잎(event_state 'pending'), 유저 box를 함께 읽는다
  var SAKURA = Const.SAKURA;
  function sakuraLoad(req, res, cb) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _ev = null, _state = null, _user = null, _left = 3, _failed = false;
    function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
    function done() {
      if (_failed || --_left > 0) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};
      cb(uid, _ev, Number(_state && _state.value) || 0, _user);
    }
    MainDB.event.findOne(["_id", SAKURA.EVENT_ID]).on(function ($r) { _ev = ($r && Const.isEventActive($r)) ? $r : null; done(); }, null, fail);
    MainDB.event_state.findOne(["uid", uid], ["eventid", SAKURA.EVENT_ID], ["key", "pending"]).on(function ($r) { _state = $r; done(); }, null, fail);
    MainDB.users.findOne(["_id", uid]).limit(["box", true]).on(function ($r) { _user = $r; done(); }, null, fail);
  }
  Server.get("/event/sakura/status", function (req, res) {
    sakuraLoad(req, res, function (uid, ev, pending, user) {
      if (!ev) return res.json({ active: false });
      res.json({ active: true, pending: pending, petals: annivHave(user.box, SAKURA.PETAL), catchMax: SAKURA.CATCH_MAX });
    });
  });
  // 꽃잎 받기 저장: 받을 꽃잎(pending)이 n 이상일 때만 n을 빼고(한 문장이라 겹친 요청에도 쌓인 수를 넘지 않음) 가방에 꽃잎 n장
  bagPost("/event/sakura/catch", function (req, res) {
    var n = /^\d{1,4}$/.test(String(req.body.n)) ? Number(req.body.n) : 0;
    if (n < 1 || n > SAKURA.CATCH_MAX) return res.json({ error: 400 });
    if (!req.session.profile) return res.json({ error: 400 });
    var lockKey = "sakura:" + req.session.profile.id; // 가방을 읽고 쓰는 사이에 다른 저장이 끼어들지 않게
    if (!cfAutoLock(lockKey)) return res.json({ error: 479 });
    function unlock() { delete _cfAutoBusy[lockKey]; }

    sakuraLoad(req, res, function (uid, ev, pending, user) {
      if (!ev) { unlock(); return res.json({ error: 473 }); }
      MainDB.event_state.direct("UPDATE event_state SET value = value - $4, updated_at = $5 "
        + "WHERE uid = $1 AND eventid = $2 AND key = $3 AND value >= $4 RETURNING value",
        [uid, SAKURA.EVENT_ID, "pending", n, Date.now()], function (err, $r) {
          if (err) { unlock(); JLog.error("[SAKURA] catch " + uid + " " + err); return res.json({ error: 500 }); }
          if (!$r || !$r.rowCount) { unlock(); return res.json({ error: 400 }); } // 쌓인 것보다 많이 받음
          var left = Number($r.rows[0].value) || 0;
          obtain(user, SAKURA.PETAL, n);
          MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
            unlock();
            res.json({ result: 200, pending: left, petals: annivHave(user.box, SAKURA.PETAL) });
          }, null, function () {
            unlock();
            JLog.error("[SAKURA] box " + uid + " lost " + n);
            res.json({ error: 500 });
          });
        });
    });
  });
  // ===== 2027 끄투엔 운동회: 모드 빙고 (Const.SPORTS, 과제는 sub/event-tasks.js) =====
  // 진행 중인 운동회(없으면 null), 내 빙고(채운 과제 비트·받은 단계 비트), 유저 box를 함께 읽는다
  var SPORTS = Const.SPORTS;
  var EventTasks = require("../../sub/event-tasks");
  function sportsLoad(req, res, cb) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _ev = null, _st = {}, _user = null, _left = 3, _failed = false;
    function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
    function done() {
      if (_failed || --_left > 0) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};
      var layout = EventTasks.bingoLayout(uid, SPORTS.EVENT_ID, SPORTS.TASKS);
      var cells = Number(_st[SPORTS.KEY]) || 0;
      cb(uid, _ev, { layout: layout, cells: cells, lines: EventTasks.bingoCount(layout, SPORTS.TASKS, cells), claimed: Number(_st[SPORTS.CLAIM_KEY]) || 0 }, _user);
    }
    MainDB.event.findOne(["_id", SPORTS.EVENT_ID]).on(function ($r) { _ev = ($r && Const.isEventActive($r)) ? $r : null; done(); }, null, fail);
    MainDB.event_state.find(["uid", uid], ["eventid", SPORTS.EVENT_ID]).on(function ($r) {
      ($r || []).forEach(function (s) { _st[s.key] = s.value; });
      done();
    }, null, fail);
    MainDB.users.findOne(["_id", uid]).limit(["box", true]).on(function ($r) { _user = $r; done(); }, null, fail);
  }
  // 창에 보낼 상태: 칸 배치(과제 ID, 가운데 null), 채운 과제 비트(tasks 순서), 줄 수, 받은 단계 비트(0~5)와 고른 머리띠(비트 8·9),
  // 과제마다 해당 모드 코드(창이 설명에 모드 이름을 씀)
  var SPORTS_MODES = {};
  SPORTS.TASKS.forEach(function (id) { SPORTS_MODES[id] = EventTasks.modesOf(id, Const.GAME_TYPE, Const.RULE); });
  function sportsView(st) {
    return { active: true, tasks: SPORTS.TASKS, human: EventTasks.HUMAN, modes: SPORTS_MODES, layout: st.layout, cells: st.cells, lines: st.lines, claimed: st.claimed, stages: SPORTS.STAGES };
  }
  Server.get("/event/sports/status", function (req, res) {
    sportsLoad(req, res, function (uid, ev, st) {
      if (!ev) return res.json({ active: false });
      res.json(sportsView(st));
    });
  });
  // 단계 받기: stage = STAGES 번호, choice = 고르는 단계에서 0 또는 1. 받은 단계 비트를 한 문장으로 켜서(이미 켜져 있으면 0행) 두 번 받지 않음
  bagPost("/event/sports/claim", function (req, res) {
    var k = /^\d$/.test(String(req.body.stage)) ? Number(req.body.stage) : -1;
    var stage = SPORTS.STAGES[k];
    var pick = Number(req.body.choice);
    if (!stage || (stage.choice && pick !== 0 && pick !== 1)) return res.json({ error: 400 });
    if (!req.session.profile) return res.json({ error: 400 });
    var lockKey = "sports:" + req.session.profile.id; // 가방을 읽고 쓰는 사이에 다른 받기가 끼어들지 않게
    if (!cfAutoLock(lockKey)) return res.json({ error: 479 });
    function unlock() { delete _cfAutoBusy[lockKey]; }

    sportsLoad(req, res, function (uid, ev, st, user) {
      var items = (stage.items || []).slice();
      var bit = 1 << k, mask = bit;
      if (!ev) { unlock(); return res.json({ error: 473 }); }
      if (st.lines < stage.lines) { unlock(); return res.json({ error: 400 }); }
      if (stage.choice) {
        items.push(stage.choice[pick]);
        mask |= 1 << (8 + pick);
      }
      if (stage.rest !== undefined) { // 고르는 단계에서 고르지 않은 쪽
        var other = (st.claimed & (1 << 8)) ? 1 : (st.claimed & (1 << 9)) ? 0 : -1;
        if (other === -1) { unlock(); return res.json({ error: 400 }); }
        items.push(SPORTS.STAGES[stage.rest].choice[other]);
      }
      MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, $3, $4, $5) "
        + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = event_state.value | EXCLUDED.value, updated_at = EXCLUDED.updated_at "
        + "WHERE event_state.value & $6 = 0 RETURNING value",
        [uid, SPORTS.EVENT_ID, SPORTS.CLAIM_KEY, mask, Date.now(), bit], function (err, $r) {
          if (err) { unlock(); JLog.error("[SPORTS] claim " + uid + " " + err); return res.json({ error: 500 }); }
          if (!$r || !$r.rowCount) { unlock(); return res.json({ error: 400 }); } // 이미 받음
          st.claimed = Number($r.rows[0].value) || 0;
          items.forEach(function (id) { obtain(user, id, 1); });
          MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
            unlock();
            JLog.log("[SPORTS] claim " + uid + " stage " + k + " => " + items.join(","));
            res.json(Object.assign({ result: 200, items: items, box: user.box }, sportsView(st)));
          }, null, function () {
            unlock();
            JLog.error("[SPORTS] box " + uid + " lost " + items.join(","));
            res.json({ error: 500 });
          });
        });
    });
  });
  // ===== 일일 과제 (Const.DAILY, 과제는 sub/event-tasks.js DAILY) =====
  var DAILY = Const.DAILY;
  function dailyLive() { return Const.eventNow() >= DAILY.START; }
  // 오늘 과제·내 진행·받은 칸을 읽어 cb(view). view.tasks[칸] = { id, goal, progress, reward, claimed }
  function dailyLoad(uid, cb, fail) {
    var now = Const.eventNow(), day = EventTasks.dailyDay(now), tasks = EventTasks.dailyOf(day);
    MainDB.event_state.direct("SELECT key, value FROM event_state WHERE uid = $1 AND eventid = $2 AND key LIKE $3",
      [uid, DAILY.EVENT_ID, day + ":%"], function (err, $r) {
        if (err) return fail(err);
        var st = {};
        (($r && $r.rows) || []).forEach(function (x) { st[x.key.slice(day.length + 1)] = Number(x.value) || 0; });
        cb({
          active: true, day: day, resetIn: EventTasks.dailyResetAt(now) - now,
          tasks: tasks.map(function (t, k) {
            return { id: t.id, goal: t.goal, progress: Math.min(t.goal, st[k] || 0), reward: DAILY.REWARD[k], claimed: !!((st.c || 0) & (1 << k)) };
          })
        });
      });
  }
  // 웹에서 세는 과제(글자 조합)의 진행을 더함. 오늘 과제에 그 종류가 없으면 아무것도 안 함
  // cb(done): 이번에 목표를 넘긴 칸의 보상 핑 목록 (응답에 실어 창에 알림)
  function dailyAdd(uid, kind, n, cb) {
    var done = [], left = 0;
    if (dailyLive() && n > 0) {
      var day = EventTasks.dailyDay(Const.eventNow());
      EventTasks.dailyOf(day).forEach(function (t, k) {
        if (t.kind !== kind) return;
        left++;
        MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, $3, $4, $5) "
          + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = event_state.value + EXCLUDED.value, updated_at = EXCLUDED.updated_at RETURNING value",
          [uid, DAILY.EVENT_ID, day + ":" + k, n, Date.now()], function (err, $r) {
            var v = Number($r && $r.rows && $r.rows[0] && $r.rows[0].value) || 0;
            if (err) JLog.error("[DAILY] " + uid + " " + kind + " " + err);
            else if (v >= t.goal && v - n < t.goal) done.push(DAILY.REWARD[k]);
            if (--left === 0) cb(done);
          });
      });
    }
    if (!left) cb(done);
  }
  // 지난날 기록 지우기 (그제까지). 웹 서버마다 돌아도 같은 문장이라 괜찮음
  function dailyCleanup() {
    var old = EventTasks.dailyDay(Const.eventNow() - 2 * 86400000);
    MainDB.event_state.direct("DELETE FROM event_state WHERE eventid = $1 AND key < $2", [DAILY.EVENT_ID, old], function (err) {
      if (err) JLog.error("[DAILY] cleanup " + err);
    });
  }
  setTimeout(dailyCleanup, 60000);
  setInterval(dailyCleanup, 6 * 3600000);
  Server.get("/daily/status", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    if (!dailyLive()) return res.json({ active: false });
    dailyLoad(req.session.profile.id, function (view) { res.json(view); }, function () { res.json({ error: 500 }); });
  });
  // 칸 보상 받기: tier = 0 쉬움 / 1 보통 / 2 어려움. 받은 칸 비트를 한 문장으로 켜서(이미 켜져 있으면 0행) 두 번 받지 않음
  bagPost("/daily/claim", function (req, res) {
    var k = /^[0-2]$/.test(String(req.body.tier)) ? Number(req.body.tier) : -1;
    if (k < 0 || !req.session.profile) return res.json({ error: 400 });
    if (!dailyLive()) return res.json({ error: 473 });
    var uid = req.session.profile.id;
    var lockKey = "daily:" + uid;
    if (!cfAutoLock(lockKey)) return res.json({ error: 479 });
    function reply(body) { delete _cfAutoBusy[lockKey]; res.json(body); }

    dailyLoad(uid, function (view) {
      var t = view.tasks[k];
      if (t.claimed || t.progress < t.goal) return reply({ error: 400 });
      MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, $3, $4, $5) "
        + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = event_state.value | EXCLUDED.value, updated_at = EXCLUDED.updated_at "
        + "WHERE event_state.value & $4 = 0 RETURNING value",
        [uid, DAILY.EVENT_ID, view.day + ":c", 1 << k, Date.now()], function (err, $r) {
          if (err) { JLog.error("[DAILY] claim " + uid + " " + err); return reply({ error: 500 }); }
          if (!$r || !$r.rowCount) return reply({ error: 400 }); // 이미 받음
          MainDB.users.direct("UPDATE users SET money = money + $1 WHERE _id = $2 RETURNING money", [t.reward, uid], function (err2, $u) {
            if (err2 || !$u || !$u.rowCount) { JLog.error("[DAILY] money " + uid + " lost " + t.reward + " " + err2); return reply({ error: 500 }); }
            t.claimed = true;
            JLog.log("[DAILY] claim " + uid + " " + view.day + ":" + k + " " + t.id + " +" + t.reward);
            snowRoll(uid, view.day, function (snow) {
              reply(Object.assign({ result: 200, money: Number($u.rows[0].money), reward: t.reward, snow: snow }, view));
            });
          });
        });
    }, function () { reply({ error: 500 }); });
  });
  // ===== 2027-28 눈사람 키우기: 일일 과제 보상을 받을 때 눈덩이를 굴림 (Const.SNOWMAN) =====
  var SNOWMAN = Const.SNOWMAN;
  // 눈사람 이벤트 중이면 눈덩이 크기를 더하고 cb({ rolls, size }), 아니면 cb(null). 크기는 한 문장으로 더해서 겹쳐도 안 잃음
  function snowRoll(uid, day, cb) {
    MainDB.event.findOne(["_id", SNOWMAN.EVENT_ID]).on(function ($r) {
      if (!$r || !Const.isEventActive($r)) return cb(null);
      var n = SNOWMAN.DOUBLE_DAYS.indexOf(day) !== -1 ? 2 : 1;
      MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, $3, $4, $5) "
        + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = event_state.value + EXCLUDED.value, updated_at = EXCLUDED.updated_at RETURNING value",
        [uid, SNOWMAN.EVENT_ID, SNOWMAN.KEY, n, Date.now()], function (err, $s) {
          if (err || !$s || !$s.rowCount) { JLog.error("[SNOWMAN] roll " + uid + " lost " + n + " " + err); return cb(null); }
          JLog.log("[SNOWMAN] roll " + uid + " +" + n + " => " + $s.rows[0].value);
          cb({ rolls: n, size: Number($s.rows[0].value) });
        });
    }, null, function () { cb(null); });
  }
  // 진행 중인 눈사람 이벤트(없으면 null), 내 크기·받은 단계 비트, 유저 box를 함께 읽는다
  function snowmanLoad(req, res, cb) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _ev = null, _st = {}, _user = null, _left = 3, _failed = false;
    function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
    function done() {
      if (_failed || --_left > 0) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};
      cb(uid, _ev, { size: Number(_st[SNOWMAN.KEY]) || 0, claimed: Number(_st[SNOWMAN.CLAIM_KEY]) || 0 }, _user);
    }
    MainDB.event.findOne(["_id", SNOWMAN.EVENT_ID]).on(function ($r) { _ev = ($r && Const.isEventActive($r)) ? $r : null; done(); }, null, fail);
    MainDB.event_state.find(["uid", uid], ["eventid", SNOWMAN.EVENT_ID]).on(function ($r) {
      ($r || []).forEach(function (s) { _st[s.key] = s.value; });
      done();
    }, null, fail);
    MainDB.users.findOne(["_id", uid]).limit(["box", true]).on(function ($r) { _user = $r; done(); }, null, fail);
  }
  // 창에 보낼 상태: 크기, 받은 단계 비트, 단계 목록, 오늘이 두 배 날인지
  function snowmanView(st) {
    return { active: true, size: st.size, claimed: st.claimed, stages: SNOWMAN.STAGES, double: SNOWMAN.DOUBLE_DAYS.indexOf(EventTasks.dailyDay(Const.eventNow())) !== -1 };
  }
  Server.get("/event/snowman/status", function (req, res) {
    snowmanLoad(req, res, function (uid, ev, st) {
      if (!ev) return res.json({ active: false });
      res.json(snowmanView(st));
    });
  });
  // 단계 받기: stage = STAGES 번호. 받은 단계 비트를 한 문장으로 켜서(이미 켜져 있으면 0행) 두 번 받지 않음
  bagPost("/event/snowman/claim", function (req, res) {
    var k = /^\d$/.test(String(req.body.stage)) ? Number(req.body.stage) : -1;
    var stage = SNOWMAN.STAGES[k];
    if (!stage || !req.session.profile) return res.json({ error: 400 });
    var lockKey = "snowman:" + req.session.profile.id; // 가방을 읽고 쓰는 사이에 다른 받기가 끼어들지 않게
    if (!cfAutoLock(lockKey)) return res.json({ error: 479 });
    function unlock() { delete _cfAutoBusy[lockKey]; }

    snowmanLoad(req, res, function (uid, ev, st, user) {
      var bit = 1 << k;
      if (!ev) { unlock(); return res.json({ error: 473 }); }
      if (st.size < stage.size) { unlock(); return res.json({ error: 400 }); }
      MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, $3, $4, $5) "
        + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = event_state.value | EXCLUDED.value, updated_at = EXCLUDED.updated_at "
        + "WHERE event_state.value & $4 = 0 RETURNING value",
        [uid, SNOWMAN.EVENT_ID, SNOWMAN.CLAIM_KEY, bit, Date.now()], function (err, $r) {
          if (err) { unlock(); JLog.error("[SNOWMAN] claim " + uid + " " + err); return res.json({ error: 500 }); }
          if (!$r || !$r.rowCount) { unlock(); return res.json({ error: 400 }); } // 이미 받음
          st.claimed = Number($r.rows[0].value) || 0;
          obtain(user, stage.item, 1);
          MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
            unlock();
            JLog.log("[SNOWMAN] claim " + uid + " stage " + k + " => " + stage.item);
            res.json(Object.assign({ result: 200, items: [stage.item], box: user.box }, snowmanView(st)));
          }, null, function () {
            unlock();
            JLog.error("[SNOWMAN] box " + uid + " lost " + stage.item);
            res.json({ error: 500 });
          });
        });
    });
  });
  // ===== 도감 이벤트 공용 (2027 바다 낚시, 2028 봄 소풍) =====
  // 재화(cfg.RES) 1개로 하나를 얻어 도감을 채우고, 같은 것 cfg.TRADE개를 아직 없는 것(앞 번호) 1개로 바꾸고, 단계 보상을 받는다.
  // event_state 키: cfg.RES = 남은 재화, seen = 얻어 본 것 비트, sp = 특별한 것 비트(월척·황금), n<번호> = 가진 수, b<번호> = 최고 크기(낚시만),
  // claimed = 받은 단계 비트. 단계(cfg.STAGES)는 { seen: 종 수 } 또는 { special: 종 수 }, item = 줄 아이템
  function bitCount(v) {
    var n = 0;
    v = Number(v) || 0;
    while (v) { n += v & 1; v >>>= 1; }
    return n;
  }
  // 진행 중인 이벤트(없으면 null), 내 도감 상태, 유저 box를 함께 읽는다
  // 이벤트 상태(event_state.eventid) 칸: 한 이벤트 행에 이벤트가 둘 이상이면(2주년) cfg.STATE_ID로 나눔
  function stateIdOf(cfg) { return cfg.STATE_ID || cfg.EVENT_ID; }
  function dexLoad(cfg, list, req, res, cb) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _ev = null, _st = {}, _user = null, _left = 3, _failed = false;
    function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
    function done() {
      if (_failed || --_left > 0) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};
      cb(uid, _ev, {
        res: Number(_st[cfg.RES]) || 0, seen: Number(_st.seen) || 0, sp: Number(_st.sp) || 0, claimed: Number(_st.claimed) || 0,
        n: list.map(function (x, i) { return Number(_st["n" + i]) || 0; }),
        best: list.map(function (x, i) { return Number(_st["b" + i]) || 0; })
      }, _user);
    }
    MainDB.event.findOne(["_id", cfg.EVENT_ID]).on(function ($r) { _ev = ($r && Const.isEventActive($r)) ? $r : null; done(); }, null, fail);
    MainDB.event_state.find(["uid", uid], ["eventid", stateIdOf(cfg)]).on(function ($r) {
      ($r || []).forEach(function (s) { _st[s.key] = s.value; });
      done();
    }, null, fail);
    MainDB.users.findOne(["_id", uid]).limit(["box", true]).on(function ($r) { _user = $r; done(); }, null, fail);
  }
  // costKey에서 cost만큼 빼고(빼고 나서 keep보다 적어지면 아무것도 안 함) rows([[키, 값], ...])를 기록하는 한 문장. seen·sp는 비트를 켜고, b<번호>는 큰 쪽, 나머지는 더함.
  // cb(err, 반영됐는지)
  function dexWrite(cfg, uid, costKey, cost, rows, cb, keep) {
    var params = [uid, stateIdOf(cfg), Date.now(), costKey, cost, keep || 0], vals = [];

    rows.forEach(function (r) {
      params.push(r[0], r[1]);
      vals.push("($" + (params.length - 1) + "::varchar, $" + params.length + "::bigint)");
    });
    MainDB.event_state.direct("WITH c AS (UPDATE event_state SET value = value - $5, updated_at = $3 WHERE uid = $1 AND eventid = $2 AND key = $4 AND value >= $5::bigint + $6::bigint RETURNING value) "
      + "INSERT INTO event_state (uid, eventid, key, value, updated_at) SELECT $1, $2, v.k, v.v, $3 FROM c, (VALUES " + vals.join(", ") + ") AS v(k, v) "
      + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = CASE WHEN EXCLUDED.key IN ('seen', 'sp') THEN event_state.value | EXCLUDED.value "
      + "WHEN EXCLUDED.key LIKE 'b%' THEN GREATEST(event_state.value, EXCLUDED.value) ELSE event_state.value + EXCLUDED.value END, updated_at = EXCLUDED.updated_at",
      params, function (err, $r) { cb(err, !!($r && $r.rowCount)); });
  }
  // 사람마다 한 번에 하나만 (재화·가방을 읽고 쓰는 사이에 끼어들지 않게). run(reply)에서 reply(body)로 답하면 풀림
  function eventLocked(name, req, res, run) {
    if (!req.session.profile) return res.json({ error: 400 });
    var lockKey = name + ":" + req.session.profile.id;
    if (!cfAutoLock(lockKey)) return res.json({ error: 479 });
    run(function (body) { delete _cfAutoBusy[lockKey]; res.json(body); });
  }
  // /event/<name>/claim 단계 받기 (도감 공용 상태를 dexLoad로 읽음): reached(st, sg)면 sg.item을 준다.
  // 받은 단계 비트를 한 문장으로 켜서(이미 켜져 있으면 0행) 두 번 받지 않음. view(st, user) = 답에 붙일 상태
  function stageClaimRoute(name, cfg, list, view, reached) {
    var TAG = "[" + name.toUpperCase() + "]";

    bagPost("/event/" + name + "/claim", function (req, res) {
      var k = /^\d$/.test(String(req.body.stage)) ? Number(req.body.stage) : -1;
      var sg = cfg.STAGES[k];
      if (!sg) return res.json({ error: 400 });
      eventLocked(name, req, res, function (reply) {
        dexLoad(cfg, list, req, res, function (uid, ev, st, user) {
          if (!ev) return reply({ error: 473 });
          if (!reached(st, sg)) return reply({ error: 400 });
          MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, 'claimed', $3, $4) "
            + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = event_state.value | EXCLUDED.value, updated_at = EXCLUDED.updated_at "
            + "WHERE event_state.value & $3 = 0 RETURNING value",
            [uid, stateIdOf(cfg), 1 << k, Date.now()], function (err, $r) {
              if (err) { JLog.error(TAG + " claim " + uid + " " + err); return reply({ error: 500 }); }
              if (!$r || !$r.rowCount) return reply({ error: 400 }); // 이미 받음
              st.claimed = Number($r.rows[0].value) || 0;
              obtain(user, sg.item, 1);
              MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
                JLog.log(TAG + " claim " + uid + " stage " + k + " => " + sg.item);
                reply(Object.assign({ result: 200, items: [sg.item], box: user.box }, view(st, user)));
              }, null, function () {
                JLog.error(TAG + " box " + uid + " lost " + sg.item);
                reply({ error: 500 });
              });
            });
        });
      });
    });
  }
  // /event/<name>/status·catch·trade·claim. list = 얻을 것 목록(번호 = 비트).
  // hooks.pick(st, spot) → 얻을 것 { i, size(없으면 0), sp } 또는 null(못 고르는 곳), hooks.view(st, view, cb) → 상태 창에 더 붙일 것,
  // hooks.after(uid, got) → 얻은 뒤 할 일, hooks.tradeSize(to) → 바꿔서 얻은 것의 크기
  function dexRoutes(name, cfg, list, hooks) {
    var TAG = "[" + name.toUpperCase() + "]";

    function view(st) {
      return { active: true, res: st.res, seen: st.seen, sp: st.sp, n: st.n, best: st.best, claimed: st.claimed, stages: cfg.STAGES, trade: cfg.TRADE };
    }
    function locked(req, res, run) { eventLocked(name, req, res, run); }
    function num(v) { return /^\d{1,2}$/.test(String(v)) ? Number(v) : -1; }
    Server.get("/event/" + name + "/status", function (req, res) {
      dexLoad(cfg, list, req, res, function (uid, ev, st) {
        if (!ev) return res.json({ active: false });
        hooks.view(st, view(st), function (v) { res.json(v); });
      });
    });
    Server.post("/event/" + name + "/catch", function (req, res) {
      var spot = num(req.body.spot);
      locked(req, res, function (reply) {
        dexLoad(cfg, list, req, res, function (uid, ev, st) {
          var got, bit, rows;
          if (!ev) return reply({ error: 473 });
          if (st.res < 1 || !(got = hooks.pick(st, spot))) return reply({ error: 400 });
          bit = 1 << got.i;
          rows = [["seen", bit], ["sp", got.sp ? bit : 0], ["n" + got.i, 1]];
          if (got.size) rows.push(["b" + got.i, got.size]);
          dexWrite(cfg, uid, cfg.RES, 1, rows, function (err, ok) {
            if (err) { JLog.error(TAG + " catch " + uid + " " + err); return reply({ error: 500 }); }
            if (!ok) return reply({ error: 400 }); // 재화가 없음
            got.isNew = !(st.seen & bit);
            got.spNew = !!got.sp && !(st.sp & bit);
            got.record = !!got.size && got.size > st.best[got.i];
            st.res--; st.seen |= bit; st.n[got.i]++;
            if (got.sp) st.sp |= bit;
            if (got.size) st.best[got.i] = Math.max(st.best[got.i], got.size);
            JLog.log(TAG + " catch " + uid + " " + spot + " => " + got.i + (got.size ? " " + got.size : "") + (got.sp ? " SP" : ""));
            if (hooks.after) hooks.after(uid, got);
            reply(Object.assign({ result: 200, got: got }, view(st)));
          });
        });
      });
    });
    // 바꾸기: from을 cfg.TRADE개 내고 아직 없는 것 중 앞 번호 하나를 받는다
    Server.post("/event/" + name + "/trade", function (req, res) {
      var from = num(req.body.from);
      locked(req, res, function (reply) {
        dexLoad(cfg, list, req, res, function (uid, ev, st) {
          var to = -1, k, size, rows;
          if (!ev) return reply({ error: 473 });
          if (from < 0 || from >= list.length || st.n[from] < cfg.TRADE) return reply({ error: 400 });
          for (k = 0; k < list.length && to < 0; k++) if (!(st.seen & (1 << k))) to = k;
          if (to < 0) return reply({ error: 400 }); // 다 모음
          size = hooks.tradeSize ? hooks.tradeSize(to) : 0;
          rows = [["seen", 1 << to], ["n" + to, 1]];
          if (size) rows.push(["b" + to, size]);
          dexWrite(cfg, uid, "n" + from, cfg.TRADE, rows, function (err, ok) {
            if (err) { JLog.error(TAG + " trade " + uid + " " + err); return reply({ error: 500 }); }
            if (!ok) return reply({ error: 400 });
            st.n[from] -= cfg.TRADE; st.seen |= 1 << to; st.n[to]++;
            if (size) st.best[to] = Math.max(st.best[to], size);
            JLog.log(TAG + " trade " + uid + " " + from + " x" + cfg.TRADE + " => " + to + (size ? " " + size : ""));
            reply(Object.assign({ result: 200, traded: { from: from, to: to, size: size } }, view(st)));
          });
        });
      });
    });
    // 단계 받기
    stageClaimRoute(name, cfg, list, view, function (st, sg) { return sg.seen ? bitCount(st.seen) >= sg.seen : bitCount(st.sp) >= sg.special; });
  }
  // ===== 2027 여름 바다 낚시 (Const.FISHING): 도감 공용 위에 낚시터·크기·월척·이번 주 월척 순위 =====
  var FISHING = Const.FISHING;
  // 그 주 월요일(KST)의 YYYYMMDD
  function fishWeek(now) {
    var dow = new Date(now + 9 * 3600000).getUTCDay();
    return EventTasks.dailyDay(now - ((dow + 6) % 7) * 86400000);
  }
  // 이번 주 물고기마다 가장 큰 기록과 잡은 사람 별명 (같은 크기면 먼저 잡은 사람). 웹 서버마다 30초 동안 기억
  var _fishRank = { at: 0, week: "", list: null };
  function fishRanking(cb) {
    var now = Const.eventNow(), week = fishWeek(now);
    if (_fishRank.list && _fishRank.week === week && now - _fishRank.at < 30000) return cb(_fishRank.list);
    MainDB.event_state.direct("SELECT DISTINCT ON (s.key) s.key, s.value, u.nickname FROM event_state s LEFT JOIN users u ON u._id = s.uid "
      + "WHERE s.eventid = $1 AND s.key LIKE $2 ORDER BY s.key, s.value DESC, s.updated_at ASC", [FISHING.EVENT_ID, "w" + week + ":%"], function (err, $r) {
        var list = FISHING.FISH.map(function () { return null; });
        if (err) JLog.error("[FISHING] rank " + err);
        (($r && $r.rows) || []).forEach(function (x) {
          var i = Number(x.key.split(":")[1]);
          if (i >= 0 && i < list.length) list[i] = { size: Number(x.value), nick: x.nickname || "?" };
        });
        _fishRank = { at: now, week: week, list: list };
        cb(list);
      });
  }
  dexRoutes("fishing", FISHING, FISHING.FISH, {
    // 낚시터 spot에서 물고기 고르기 (도감 종 수가 모자라 안 열린 곳이면 null)
    pick: function (st, spot) {
      var place = FISHING.SPOTS[spot], k = 0, r, f, size;
      if (!place || bitCount(st.seen) < place.open) return null;
      r = Math.random() * place.weight.reduce(function (a, b) { return a + b; }, 0);
      while (k < place.fish.length - 1 && (r -= place.weight[k]) >= 0) k++;
      f = FISHING.FISH[place.fish[k]];
      size = Math.round(f.min + (f.max - f.min) * Math.pow(Math.random(), FISHING.SIZE_POW));
      return { i: place.fish[k], size: size, sp: size >= f.big };
    },
    tradeSize: function (to) { // 바꿔서 받은 물고기는 월척이 아님
      var f = FISHING.FISH[to];
      return f.min + Math.floor(Math.random() * (f.big - f.min));
    },
    after: function (uid, got) { // 이번 주 순위 기록 (더 클 때만)
      MainDB.event_state.direct("INSERT INTO event_state (uid, eventid, key, value, updated_at) VALUES ($1, $2, $3, $4, $5) "
        + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at WHERE EXCLUDED.value > event_state.value",
        [uid, FISHING.EVENT_ID, "w" + fishWeek(Const.eventNow()) + ":" + got.i, got.size, Date.now()], function (err) {
          if (err) JLog.error("[FISHING] week " + uid + " " + err);
        });
      var top = _fishRank.list && _fishRank.list[got.i];
      if (!top || got.size > top.size) _fishRank.at = 0; // 이번 주 1등이 바뀔 때만 순위를 새로 셈
    },
    view: function (st, v, cb) {
      fishRanking(function (rank) {
        v.rank = rank; v.fish = FISHING.FISH; v.spots = FISHING.SPOTS;
        cb(v);
      });
    }
  });
  // ===== 2028 봄 소풍 보물찾기 (Const.PICNIC): 도감 공용 위에 숲 지도 칸 → 곳(덤불·바위·나무 구멍)마다 다른 보물, 가끔 황금 =====
  var PICNIC = Const.PICNIC;
  dexRoutes("picnic", PICNIC, PICNIC.ITEMS, {
    pick: function (st, spot) {
      var place = PICNIC.PLACES[PICNIC.MAP[spot]], k = 0, r;
      if (!place) return null;
      r = Math.random() * place.weight.reduce(function (a, b) { return a + b; }, 0);
      while (k < place.items.length - 1 && (r -= place.weight[k]) >= 0) k++;
      return { i: place.items[k], size: 0, sp: Math.random() < PICNIC.GOLD };
    },
    view: function (st, v, cb) {
      v.items = PICNIC.ITEMS; v.map = PICNIC.MAP; v.places = PICNIC.PLACES.map(function (p) { return p.items; });
      cb(v);
    }
  });
  // ===== 2027 한글날 말모이 (Const.MALMOI): 쪽지는 게임 서버가 줌(room.js giveMalmoiNotes). 여기는 상태·바꾸기·단계 받기 =====
  // 도감 공용 상태(dexLoad)의 n<번호> = 그 자음 쪽지 수, claimed = 받은 단계
  var MALMOI = Const.MALMOI;
  var MALMOI_LIST = MALMOI.JAMO.map(function (j) { return { id: j }; });
  function malmoiPages(st) {
    return MALMOI.NEED.filter(function (need, i) { return st.n[i] >= need; }).length;
  }
  // 남는 쪽지(쪽을 채우고 남은 것)가 가장 많은 쪽 (같으면 앞 번호, to는 빼고). TRADE장이 안 되면 -1. 창(body-render.js malSpareFrom)과 같은 규칙
  function malmoiSpareFrom(st, to) {
    var best = -1;
    MALMOI.NEED.forEach(function (need, i) {
      if (i !== to && st.n[i] - need >= MALMOI.TRADE && (best < 0 || st.n[i] - need > st.n[best] - MALMOI.NEED[best])) best = i;
    });
    return best;
  }
  function malmoiView(st) {
    return { active: true, jamo: MALMOI.JAMO, n: st.n, need: MALMOI.NEED, pages: malmoiPages(st), claimed: st.claimed, stages: MALMOI.STAGES, trade: MALMOI.TRADE };
  }
  Server.get("/event/malmoi/status", function (req, res) {
    dexLoad(MALMOI, MALMOI_LIST, req, res, function (uid, ev, st) {
      res.json(ev ? malmoiView(st) : { active: false });
    });
  });
  // 바꾸기: 남는 쪽지가 가장 많은 쪽에서 TRADE장을 내고, 아직 안 엮인 쪽(to) 쪽지 1장을 받는다 (낸 쪽은 엮인 채로 남음)
  Server.post("/event/malmoi/trade", function (req, res) {
    var to = /^\d{1,2}$/.test(String(req.body.to)) ? Number(req.body.to) : -1;
    eventLocked("malmoi", req, res, function (reply) {
      dexLoad(MALMOI, MALMOI_LIST, req, res, function (uid, ev, st) {
        var from;
        if (!ev) return reply({ error: 473 });
        if (to < 0 || to >= MALMOI.JAMO.length || st.n[to] >= MALMOI.NEED[to] || (from = malmoiSpareFrom(st, to)) < 0) return reply({ error: 400 });
        dexWrite(MALMOI, uid, "n" + from, MALMOI.TRADE, [["n" + to, 1]], function (err, ok) {
          if (err) { JLog.error("[MALMOI] trade " + uid + " " + err); return reply({ error: 500 }); }
          if (!ok) return reply({ error: 400 });
          st.n[from] -= MALMOI.TRADE;
          st.n[to]++;
          JLog.log("[MALMOI] trade " + uid + " " + from + " x" + MALMOI.TRADE + " => " + to);
          reply(Object.assign({ result: 200, traded: { from: from, to: to } }, malmoiView(st)));
        }, MALMOI.NEED[from]);
      });
    });
  });
  stageClaimRoute("malmoi", MALMOI, MALMOI_LIST, malmoiView, function (st, sg) { return malmoiPages(st) >= sg.pages; });
  // ===== 2028 한글날 잠든 낱말 (Const.WAKEWORD): 점수·깨운 낱말은 게임 서버가 기록(room.js giveWakeWords). 여기는 상태·단계 받기 =====
  // 도감 공용 상태(dexLoad)의 res = 점수(키 score), claimed = 받은 단계
  var WAKEWORD = Const.WAKEWORD;
  var WAKE_SHOW = 60; // 창에 보여 줄 최근에 깨운 낱말 수
  function wakeView(st) {
    return { active: true, score: st.res, claimed: st.claimed, stages: WAKEWORD.STAGES };
  }
  Server.get("/event/wakeword/status", function (req, res) {
    dexLoad(WAKEWORD, [], req, res, function (uid, ev, st) {
      if (!ev) return res.json({ active: false });
      MainDB.event_state.direct("SELECT word, pts, count(*) OVER () AS total FROM event_words WHERE uid = $1 AND eventid = $2 ORDER BY at DESC, word LIMIT $3",
        [uid, WAKEWORD.EVENT_ID, WAKE_SHOW], function (err, $r) {
          var rows = ($r && $r.rows) || [];
          if (err) { JLog.error("[WAKEWORD] status " + uid + " " + err); return res.json({ error: 500 }); }
          res.json(Object.assign(wakeView(st), {
            count: rows.length ? Number(rows[0].total) : 0,
            words: rows.map(function (x) { return { w: x.word, p: Number(x.pts) }; })
          }));
        });
    });
  });
  stageClaimRoute("wakeword", WAKEWORD, [], wakeView, function (st, sg) { return st.res >= sg.score; });
  // ===== 2027 2주년 이벤트 1: 함께 찍은 사진 (Const.ANNIV2_PHOTO). 사진은 게임 서버가 기록(room.js giveAnniv2Photos). 여기는 사진첩·단계 받기 =====
  // 상대의 id는 창에 보내지 않음 (별명·그때 모습·날짜만)
  var PHOTO = Const.ANNIV2_PHOTO;
  function photoView(st) {
    return { active: true, photos: st.res, claimed: st.claimed, stages: PHOTO.STAGES };
  }
  Server.get("/event/photo/status", function (req, res) {
    dexLoad(PHOTO, [], req, res, function (uid, ev, st) {
      if (!ev) return res.json({ active: false });
      MainDB.event_state.direct("SELECT nick, look, at FROM event_photos WHERE uid = $1 AND eventid = $2 ORDER BY at DESC, nick LIMIT $3",
        [uid, PHOTO.STATE_ID, PHOTO.SHOW], function (err, $r) {
          if (err) { JLog.error("[PHOTO] status " + uid + " " + err); return res.json({ error: 500 }); }
          res.json(Object.assign(photoView(st), {
            list: (($r && $r.rows) || []).map(function (x) {
              var look = {};
              try { look = JSON.parse(x.look) || {}; } catch (e) { }
              return { nick: x.nick, look: look, at: Number(x.at) };
            })
          }));
        });
    });
  });
  stageClaimRoute("photo", PHOTO, [], photoView, function (st, sg) { return st.res >= sg.photos; });
  // ===== 2027 2주년 이벤트 2: 모레미 오락실 (Const.ANNIV2_ARCADE). 판정은 Web/lib/kkutu/arcade_sim.js (창과 같은 코드) =====
  // 시작: 코인 1개(번 코인 먼저, 없으면 가방의 산 코인)를 쓰고 event_plays에 판(씨앗값)을 만듦.
  // 끝: 창이 보낸 입력 기록을 같은 씨앗값으로 다시 돌려 점수를 정하고, 오락기 최고 점수(event_state b<번호>)를 올림.
  // 끝내기는 이벤트가 끝난 뒤에도 받음 (끝나기 직전에 시작한 판). 끝내지 않은 판의 코인은 돌려주지 않음
  var ARCADE = Const.ANNIV2_ARCADE;
  var ArcadeSim = require("../lib/kkutu/arcade_sim.js");
  var Crypto = require("crypto");
  var ARC_LOG_MAX = 80000; // 입력 기록 글자 수 상한 (한 판 9000틱이 다 바뀌어도 "8999_31_" × 9000 = 72000). 폼 본문 상한 100KB 안
  // 기록은 "틱_비트_틱_비트..." (쉼표는 폼에서 %2C 세 글자가 되어 밑줄을 씀)
  function boxCount(user, key) {
    var b = user && user.box && user.box[key];
    if (!b) return 0;
    return typeof b === "object" ? Number(b.value) || 0 : Number(b) || 0;
  }
  function arcView(st, user) {
    return {
      active: true, coins: st.res, bought: boxCount(user, ARCADE.COIN_ITEM), best: st.best, claimed: st.claimed,
      stages: ARCADE.STAGES, games: ARCADE.GAMES, cost: ARCADE.COIN_COST
    };
  }
  Server.get("/event/arcade/status", function (req, res) {
    dexLoad(ARCADE, ARCADE.GAMES, req, res, function (uid, ev, st, user) {
      res.json(ev ? arcView(st, user) : { active: false });
    });
  });
  bagPost("/event/arcade/start", function (req, res) {
    var game = /^\d$/.test(String(req.body.game)) ? Number(req.body.game) : -1;
    if (game < 0 || game >= ARCADE.GAMES.length) return res.json({ error: 400 });
    eventLocked("arcade", req, res, function (reply) {
      dexLoad(ARCADE, ARCADE.GAMES, req, res, function (uid, ev, st, user) {
        var id = Crypto.randomBytes(12).toString("hex"), seed = Crypto.randomBytes(4).readInt32LE(0), now = Date.now();
        var play = [id, uid, ARCADE.STATE_ID, game, seed, now];
        function started(src) {
          JLog.log("[ARCADE] start " + uid + " " + ARCADE.GAMES[game] + " " + id + " " + src);
          reply(Object.assign({ result: 200, play: { id: id, game: game, seed: seed }, box: user.box }, arcView(st, user)));
        }
        // 산 코인: 판을 먼저 만들고 가방에서 뺌 (가방 저장이 안 되면 판을 지움)
        function useBought() {
          if (boxCount(user, ARCADE.COIN_ITEM) < 1) return reply({ error: 400 });
          MainDB.event_state.direct("INSERT INTO event_plays (id, uid, eventid, game, seed, started_at, src) VALUES ($1, $2, $3, $4, $5, $6, 'box')", play, function (err) {
            if (err) { JLog.error("[ARCADE] start " + uid + " " + err); return reply({ error: 500 }); }
            consume(user, ARCADE.COIN_ITEM, 1, true);
            MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
              started("box");
            }, null, function () {
              MainDB.event_state.direct("DELETE FROM event_plays WHERE id = $1", [id], function () { });
              reply({ error: 500 });
            });
          });
        }
        if (!ev) return reply({ error: 473 });
        if (st.res < 1) return useBought();
        // 번 코인: 코인 빼기와 판 만들기를 한 문장으로
        MainDB.event_state.direct("WITH c AS (UPDATE event_state SET value = value - 1, updated_at = $6 WHERE uid = $2 AND eventid = $3 AND key = 'coins' AND value >= 1 RETURNING value) "
          + "INSERT INTO event_plays (id, uid, eventid, game, seed, started_at, src) SELECT $1, $2, $3, $4, $5, $6, 'earn' FROM c RETURNING (SELECT value FROM c) AS remain", play, function (err, $r) {
            if (err) { JLog.error("[ARCADE] start " + uid + " " + err); return reply({ error: 500 }); }
            if (!$r || !$r.rowCount) return useBought();
            st.res = Number($r.rows[0].remain) || 0;
            started("earn");
          });
      });
    });
  });
  // 끝내기: id, ticks(창이 멈춘 틱), log("틱_비트_틱_비트..."). 창을 닫을 때는 sendBeacon으로 옴
  Server.post("/event/arcade/finish", function (req, res) {
    var id = String(req.body.id || ""), ticks = Number(req.body.ticks), raw = String(req.body.log || ""), log;
    if (!/^[0-9a-f]{24}$/.test(id) || ticks !== Math.floor(ticks) || ticks < 1 || ticks > ArcadeSim.MAX_TICKS || raw.length > ARC_LOG_MAX || !/^[0-9_]*$/.test(raw)) {
      return res.json({ error: 400 });
    }
    log = raw ? raw.split("_").map(Number) : [];
    eventLocked("arcade", req, res, function (reply) {
      var uid = req.session.profile.id;
      MainDB.event_state.direct("SELECT game, seed, started_at FROM event_plays WHERE id = $1 AND uid = $2 AND eventid = $3 AND score IS NULL",
        [id, uid, ARCADE.STATE_ID], function (err, $r) {
          var p, r, score, now = Date.now(), why = "";
          if (err) { JLog.error("[ARCADE] finish " + uid + " " + err); return reply({ error: 500 }); }
          if (!$r || !$r.rowCount) return reply({ error: 400 }); // 없는 판이거나 이미 끝냄
          p = $r.rows[0];
          r = ArcadeSim.replay(Number(p.game), Number(p.seed), log, ticks);
          // 실제로 걸린 시간보다 빨리 돈 판(속도 조작)과 잘못된 기록은 0점으로 끝냄 (코인은 쓴 것으로)
          if (!r) why = "bad log";
          else if ((now - Number(p.started_at)) * 1.15 + 2000 < r.ticks * 1000 / ArcadeSim.TPS) why = "too fast " + (now - Number(p.started_at)) + "ms/" + r.ticks + "t";
          score = why ? 0 : r.score;
          MainDB.event_state.direct("WITH p AS (UPDATE event_plays SET score = $4, ticks = $5, ended_at = $6 WHERE id = $1 AND uid = $2 AND score IS NULL RETURNING game) "
            + "INSERT INTO event_state (uid, eventid, key, value, updated_at) SELECT $2, $3, 'b' || p.game, $4, $6 FROM p "
            + "ON CONFLICT (uid, eventid, key) DO UPDATE SET value = GREATEST(event_state.value, EXCLUDED.value), updated_at = EXCLUDED.updated_at "
            + "RETURNING value",
            [id, uid, ARCADE.STATE_ID, score, r ? r.ticks : 0, now], function (err2, $w) {
              var best;
              if (err2) { JLog.error("[ARCADE] finish " + uid + " " + err2); return reply({ error: 500 }); }
              if (!$w || !$w.rowCount) return reply({ error: 400 });
              best = Number($w.rows[0].value) || 0;
              JLog.log("[ARCADE] finish " + uid + " " + ARCADE.GAMES[p.game] + " " + id + " => " + score + (why ? " (" + why + ")" : "") + " best " + best);
              reply({ result: 200, game: Number(p.game), score: score, best: best, rejected: !!why });
            });
        });
    });
  });
  stageClaimRoute("arcade", ARCADE, ARCADE.GAMES, arcView, function (st, sg) { return st.best[sg.game] >= sg.score; });
  // 지금 켜진 이벤트 ID. 이벤트 창 단추를 누를 때 물어서 창을 고른다 (body-render.js openEventPanel). 손님도 씀(미니게임)
  // daily = 일일 과제가 켜졌는지 (이벤트 창 제목줄에 일일 과제 단추)
  Server.get("/event/active", function (req, res) {
    MainDB.event.find().on(function ($r) {
      res.json({ ids: ($r || []).filter(Const.isEventActive).map(function (e) { return e._id; }), daily: dailyLive() });
    });
  });
  Server.get("/event/moon-status", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _events = null, _dust = null, _user = null, _done = 0;

    function done() {
      if (++_done < 3) return;
      var active = (_events || []).some(function (e) { return e._id === CHUSEOK_EVENT_ID && Const.isEventActive(e); });
      if (!active) return res.json({ active: false });

      var amount = (_dust && _dust.amount) ? Number(_dust.amount) : 0;
      var user = _user || {};
      var moonClaims = (user.kkutu && user.kkutu.moonClaims) || {};
      var record = user.kkutu && user.kkutu.record && user.kkutu.record.KWC;
      var participated = !!(record && record[2] >= 1);

      // moonClaims는 이 기능을 넣기 전에 이미 받은 아이템은 모른다. 착용 중이라 box에서 사라졌더라도
      // 실제 보유 수(box 잔여 + 장착 중인 개수)가 있으면 그만큼은 받은 것으로 쳐서 "집계 안 됨"을 방지한다.
      var milestones = CHUSEOK_MILESTONES.map(function (m) {
        var claimed = Math.max(moonClaims[m.itemId] || 0, getMoonOwnedCount(user, m.itemId));
        var max = CHUSEOK_ITEM_MAX[m.itemId] || 1;
        return {
          tier: m.tier,
          threshold: m.threshold,
          itemId: m.itemId,
          unlocked: amount >= m.threshold,
          owned: claimed >= max
        };
      });

      res.json({ active: true, amount: amount, maxDust: CHUSEOK_MAX_DUST, participated: participated, milestones: milestones });
    }
    MainDB.event.find().on(function ($r) { _events = $r || []; done(); });
    MainDB.shared_collecting.findOne(["id", "moondust"]).on(function ($r) { _dust = $r; done(); });
    MainDB.users.findOne(["_id", uid]).limit(["box", true], ["kkutu", true], ["equip", true]).on(function ($r) { _user = $r; done(); });
  });
  bagPost("/event/claim-milestone", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;

    var tier = parseInt(req.body.tier, 10);
    var milestone = CHUSEOK_MILESTONES.filter(function (m) { return m.tier === tier; })[0];
    if (!milestone) return res.json({ error: 400 });

    var _events = null, _dust = null, _user = null, _phase1 = 0, _failed = false;
    function claimPhase1() {
      if (_failed) return;
      if (++_phase1 < 3) return;
      if (!_user) { _failed = true; return res.json({ error: 400 }); }
      if (!_user.box) _user.box = {};
      if (!_user.kkutu) _user.kkutu = {};
      if (!_user.kkutu.moonClaims) _user.kkutu.moonClaims = {};

      var active = (_events || []).some(function (e) { return e._id === CHUSEOK_EVENT_ID && Const.isEventActive(e); });
      if (!active) { _failed = true; return res.json({ error: 463 }); }

      var amount = (_dust && _dust.amount) ? Number(_dust.amount) : 0;
      if (amount < milestone.threshold) { _failed = true; return res.json({ error: 464 }); }

      var record = _user.kkutu.record && _user.kkutu.record.KWC;
      if (!record || record[2] < 1) { _failed = true; return res.json({ error: 465 }); }

      // moonClaims 도입 전에 이미 받아 착용 중인 경우 box 집계에서 사라지므로, 실제 보유 수도 함께 확인한다.
      var claimed = Math.max(_user.kkutu.moonClaims[milestone.itemId] || 0, getMoonOwnedCount(_user, milestone.itemId));
      var max = CHUSEOK_ITEM_MAX[milestone.itemId] || 1;
      if (claimed >= max) { _failed = true; return res.json({ error: 466 }); }

      obtain(_user, milestone.itemId, 1);
      _user.kkutu.moonClaims[milestone.itemId] = claimed + 1;

      MainDB.users.update(["_id", uid]).set(["box", _user.box], ["kkutu", _user.kkutu]).on(function () {
        res.json({ result: 200, box: _user.box, obtained: milestone.itemId });
        JLog.log("[MOON_CLAIM] tier " + tier + " (" + milestone.itemId + ") by " + uid);
      });
    }
    MainDB.event.find().on(function ($r) { _events = $r || []; claimPhase1(); });
    MainDB.shared_collecting.findOne(["id", "moondust"]).on(function ($r) { _dust = $r; claimPhase1(); });
    MainDB.users.findOne(["_id", uid]).limit(["box", true], ["kkutu", true], ["equip", true]).on(function ($r) { _user = $r; claimPhase1(); });
  });

  // ===== 1주년 이벤트: 1 파티, 2 별빛(2-1 별가루 모으기, 2-2 별에게 소원 빌기) =====
  var ANNIV = Const.ANNIV;
  function annivHave(box, itemId) {
    var bd = box && box[itemId];
    return (typeof bd === 'number') ? bd : (bd && bd.value ? bd.value : 0);
  }
  // 진행 중인 1주년 이벤트(없으면 null)와 유저 box·별명을 함께 읽는다.
  // DB 쿼리가 실패하면 on()의 콜백이 불리지 않으므로 onFail에서 바로 오류를 돌려준다.
  function annivLoad(req, res, cb) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _ev = null, _user = null, _left = 2, _failed = false;
    function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
    function done() {
      if (_failed || --_left > 0) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};
      cb(uid, _ev, _user);
    }
    MainDB.event.findOne(["_id", ANNIV.EVENT_ID]).on(function ($r) { _ev = ($r && Const.isEventActive($r)) ? $r : null; done(); }, null, fail);
    MainDB.users.findOne(["_id", uid]).limit(["box", true], ["nickname", true]).on(function ($r) { _user = $r; done(); }, null, fail);
  }
  Server.get("/event/anniv/status", function (req, res) {
    annivLoad(req, res, function (uid, ev, user) {
      if (!ev) return res.json({ active: false });
      var _claims = null, _wish = null, _party = null, _left = 3, _failed = false;
      function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
      function claimedOf(eventid) {
        return (_claims || []).filter(function (c) { return c.eventid === eventid; }).map(function (c) { return c.tier; });
      }
      function done() {
        if (_failed || --_left > 0) return;
        var stars = {};
        Object.keys(ANNIV.ITEM).forEach(function (c) { stars[c] = annivHave(user.box, ANNIV.ITEM[c]); });
        res.json({
          active: true, start: Number(ev.start), end: Number(ev.end),
          stars: stars, cycle: ANNIV.CYCLE, modes: ANNIV.MODES, tiers: ANNIV.TIERS, saleFrom: ANNIV.SALE_FROM, rewards: ANNIV.REWARDS, claimed: claimedOf(ANNIV.EVENT_ID),
          party: { best: _party ? _party.best : 0, tiers: ANNIV.PARTY_TIERS, rewards: ANNIV.PARTY_REWARDS, claimed: claimedOf(ANNIV.PARTY_CLAIM_ID) },
          wish: _wish ? _wish.text : null
        });
      }
      MainDB.event_claim.find(["uid", uid]).on(function ($r) { _claims = $r; done(); }, null, fail);
      MainDB.event_wish.findOne(["uid", uid], ["eventid", ANNIV.EVENT_ID], ["day", Const.kstDayIndex()]).on(function ($r) { _wish = $r; done(); }, null, fail);
      MainDB.event_party.findOne(["uid", uid], ["eventid", ANNIV.EVENT_ID]).on(function ($r) { _party = $r; done(); }, null, fail);
    });
  });
  // 마일스톤 보상 받기 (별가루는 줄지 않음)
  // track=star(기본): 다섯 별가루가 모두 그 단계 개수 이상 / track=party: 파티 최고 기록이 그 단계 인원 이상
  bagPost("/event/anniv/claim", function (req, res) {
    var party = req.body.track === "party";
    var tier = parseInt(req.body.tier, 10);
    var need = (party ? ANNIV.PARTY_TIERS : ANNIV.TIERS)[tier - 1];
    var reward = (party ? ANNIV.PARTY_REWARDS : ANNIV.REWARDS)[tier - 1];
    if (!need || !reward) return res.json({ error: 400 });

    annivLoad(req, res, function (uid, ev, user) {
      if (!ev) return res.json({ error: 473 });
      if (!party) {
        for (var c in ANNIV.ITEM) {
          if (annivHave(user.box, ANNIV.ITEM[c]) < need) return res.json({ error: 464 });
        }
        return annivGrant(res, uid, user, ANNIV.EVENT_ID, tier, reward);
      }
      MainDB.event_party.findOne(["uid", uid], ["eventid", ANNIV.EVENT_ID]).on(function ($p) {
        if (!$p || $p.best < need) return res.json({ error: 464 });
        annivGrant(res, uid, user, ANNIV.PARTY_CLAIM_ID, tier, reward);
      }, null, function () { res.json({ error: 500 }); });
    });
  });
  // 받은 기록을 먼저 넣고 실제로 들어갔을 때만 지급한다 (연타·동시 요청으로 두 번 받는 것 방지)
  function annivGrant(res, uid, user, claimId, tier, reward) {
    MainDB.event_claim.direct("INSERT INTO event_claim (uid, eventid, tier, claimed_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
      [uid, claimId, tier, Date.now()], function (err, $r) {
        if (err) { JLog.error("[ANNIV_CLAIM] " + err); return res.json({ error: 500 }); }
        if (!$r || !$r.rowCount) return res.json({ error: 466 });
        obtain(user, reward, 1);
        MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
          res.json({ result: 200, box: user.box, obtained: reward });
          JLog.log("[ANNIV_CLAIM] " + claimId + " tier " + tier + " (" + reward + ") by " + uid);
        });
      });
  }
  // 별가루 바꾸기: 순환 순서에서 to 양옆의 두 별가루를 n개씩 내고 to를 n개 받는다
  bagPost("/event/anniv/convert", function (req, res) {
    var to = String(req.body.to || "");
    var n = /^\d{1,4}$/.test(String(req.body.n)) ? Number(req.body.n) : 0;
    var from = Const.annivConvertSources(ANNIV, to);
    if (!from || n < 1 || n > ANNIV.CONVERT_MAX) return res.json({ error: 400 });

    annivLoad(req, res, function (uid, ev, user) {
      if (!ev) return res.json({ error: 473 });
      var a = ANNIV.ITEM[from[0]], b = ANNIV.ITEM[from[1]];
      if (annivHave(user.box, a) < n || annivHave(user.box, b) < n) return res.json({ error: 474 });
      consume(user, a, n, true);
      consume(user, b, n, true);
      obtain(user, ANNIV.ITEM[to], n);
      MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
        res.json({ result: 200, box: user.box });
        JLog.log("[ANNIV_CONVERT] " + from.join("+") + " -> " + to + " x" + n + " by " + uid);
      });
    });
  });
  // 별에게 소원 빌기: 하루(KST)에 하나, 기명, 최대 200자. 자정 전까지는 다시 보내면 그날 소원이 고쳐진다.
  // 자정이 지나면 그날 소원은 확정되어 디스코드 '소원을 말해봐' 채널에서 관리자 승인을 기다리고, 승인되면 소원 벽에 익명으로 올라간다.
  Server.post("/event/anniv/wish", function (req, res) {
    // 줄바꿈·제어 문자는 공백으로 바꾸고 연속 공백은 하나로 줄인다
    var text = (typeof req.body.text === 'string' ? req.body.text : "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
    var len = Array.from(text).length;
    if (len < 1 || len > ANNIV.WISH_MAX_LEN) return res.json({ error: 476 });

    annivLoad(req, res, function (uid, ev, user) {
      if (!ev) return res.json({ error: 473 });
      var nickname = String(user.nickname || req.session.profile.title || req.session.profile.name || "").slice(0, 64);
      // 디스코드로 이미 넘어간 소원(discord_msg가 있음)은 고치지 않는다. 날짜가 오늘인 동안에는 일어나지 않지만 안전장치로 둔다.
      MainDB.event_wish.direct("INSERT INTO event_wish (eventid, uid, day, nickname, text, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $6) "
        + "ON CONFLICT (eventid, uid, day) DO UPDATE SET nickname = EXCLUDED.nickname, text = EXCLUDED.text, updated_at = EXCLUDED.updated_at "
        + "WHERE event_wish.discord_msg IS NULL",
        [ANNIV.EVENT_ID, uid, Const.kstDayIndex(), nickname, text, Date.now()], function (err, $r) {
          if (err) { JLog.error("[ANNIV_WISH] " + err); return res.json({ error: 500 }); }
          if (!$r || !$r.rowCount) return res.json({ error: 475 });
          res.json({ result: 200, wish: text });
          JLog.log("[ANNIV_WISH] by " + uid);
        });
    });
  });
  // 소원 벽: 관리자가 승인한 소원을 지금까지 쌓인 것 모두 오래된 순으로. 작성자 정보는 응답에 넣지 않는다.
  // (오래된 순이라 새 소원이 승인돼도 원래 있던 별 자리가 거의 그대로다)
  Server.get("/event/anniv/wishes", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    MainDB.event_wish.find(["eventid", ANNIV.EVENT_ID], ["status", "approved"]).sort(["id", 1]).on(function ($r) {
      res.json({
        wishes: ($r || []).map(function (w) {
          return { id: w.id, date: new Date(w.day * 86400000).toISOString().slice(0, 10), text: w.text };
        })
      });
    }, null, function () { res.json({ error: 500 }); });
  });

  // ===== 성탄 이벤트: 우리의 트리를 꾸며줘! (Const.XMAS) =====
  // 게임 빛은 게임 서버(room.js giveXmasLight)가 판이 끝날 때 쌓는다. 여기서는 보여 주기, 별가루 기부, 단계 보상(선물상자) 받기를 한다.
  var XMAS = Const.XMAS;
  // 진행 중인 성탄 이벤트(없으면 null), 서버 전체 빛, 내가 단 빛, 유저 box를 함께 읽는다
  function xmasLoad(req, res, cb) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var _ev = null, _total = null, _mine = null, _user = null, _left = 4, _failed = false;
    function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
    function done() {
      if (_failed || --_left > 0) return;
      if (!_user) return res.json({ error: 400 });
      if (!_user.box) _user.box = {};
      cb(uid, _ev, Number(_total && _total.amount) || 0, Number(_mine && _mine.amount) || 0, _user);
    }
    MainDB.event.findOne(["_id", XMAS.EVENT_ID]).on(function ($r) { _ev = ($r && Const.isEventActive($r)) ? $r : null; done(); }, null, fail);
    MainDB.shared_collecting.findOne(["id", XMAS.COUNTER_ID]).on(function ($r) { _total = $r; done(); }, null, fail);
    MainDB.event_contrib.findOne(["uid", uid], ["eventid", XMAS.EVENT_ID]).on(function ($r) { _mine = $r; done(); }, null, fail);
    MainDB.users.findOne(["_id", uid]).limit(["box", true], ["equip", true]).on(function ($r) { _user = $r; done(); }, null, fail);
  }
  // 지금 트리 단계 (넘은 단계 기준 수)
  function xmasStage(total) {
    return XMAS.TIERS.filter(function (t) { return total >= t; }).length;
  }
  // 내 1주년 별가루 (색 상관없이 합)
  function xmasDustOf(box) {
    return XMAS.ANNIV_DUST.reduce(function (s, id) { return s + annivHave(box, id); }, 0);
  }
  // 지금 가지고 있는(가방 + 착용 중) 단계 보상의 단계 번호
  function xmasOwnedTiers(user) {
    return XMAS.REWARDS.map(function (id, i) { return getMoonOwnedCount(user, id) > 0 ? i + 1 : 0; }).filter(Boolean);
  }
  Server.get("/event/xmas/status", function (req, res) {
    xmasLoad(req, res, function (uid, ev, total, mine, user) {
      if (!ev) return res.json({ active: false });
      var stage = xmasStage(total); // 1단계부터 밤하늘 별에 1주년 소원 (단계만큼 늘어남)
      var _wishes = [], _failed = false;
      function fail() { if (_failed) return; _failed = true; res.json({ error: 500 }); }
      function done() {
        res.json({
          active: true, start: Number(ev.start), end: Number(ev.end),
          total: total, mine: mine, claimMin: XMAS.CLAIM_MIN, tiers: XMAS.TIERS, rewards: XMAS.REWARDS,
          claimed: xmasOwnedTiers(user),
          dust: xmasDustOf(user.box), dustPerBundle: XMAS.STARDUST_PER_BUNDLE, lightPerBundle: XMAS.LIGHT_PER_BUNDLE,
          wishes: stage ? _wishes : null
        });
      }
      // 1주년 소원 벽과 같은 내용 (승인된 것만, 오래된 순, 작성자 정보는 응답에 넣지 않음)
      // 단계 n에서는 오래된 소원부터 전체의 n/6만 보낸다 (올림이라 1단계에도 하나 이상, 6단계는 모두)
      if (stage) MainDB.event_wish.find(["eventid", XMAS.WISH_EVENT_ID], ["status", "approved"]).sort(["id", 1]).on(function ($r) {
        $r = $r || [];
        _wishes = $r.slice(0, Math.ceil($r.length * stage / XMAS.TIERS.length)).map(function (w) {
          return { id: w.id, date: new Date(w.day * 86400000).toISOString().slice(0, 10), text: w.text };
        });
        done();
      }, null, fail);
      else done();
    });
  });
  // 별가루 기부 (짬처리): 색 상관없이 STARDUST_PER_BUNDLE개(한 묶음)당 빛 LIGHT_PER_BUNDLE. 많이 가진 색부터 뺀다
  // rest=1이면 별가루가 한 묶음도 안 남았을 때(1~99개) 남은 별가루를 모두 내고 빛 1을 받는다.
  bagPost("/event/xmas/donate", function (req, res) {
    var rest = String(req.body.rest) === "1";
    var n = /^\d{1,4}$/.test(String(req.body.n)) ? Number(req.body.n) : 0; // 묶음 수
    if (!rest && (n < 1 || n > XMAS.DONATE_MAX)) return res.json({ error: 400 });
    if (!req.session.profile) return res.json({ error: 400 });
    var lockKey = "xmas:" + req.session.profile.id;
    if (!cfAutoLock(lockKey)) return res.json({ error: 479 }); // 연타로 별가루를 한 번만 빼고 빛을 두 번 받는 일 방지

    xmasLoad(req, res, function (uid, ev, total, mine, user) {
      var have = xmasDustOf(user.box);
      var need = rest ? have : n * XMAS.STARDUST_PER_BUNDLE, left = need;
      var light = rest ? 1 : n * XMAS.LIGHT_PER_BUNDLE;
      if (!ev) { delete _cfAutoBusy[lockKey]; return res.json({ error: 473 }); }
      if (rest ? (have < 1 || have >= XMAS.STARDUST_PER_BUNDLE) : have < need) { delete _cfAutoBusy[lockKey]; return res.json({ error: 474 }); }
      XMAS.ANNIV_DUST.slice().sort(function (a, b) { return annivHave(user.box, b) - annivHave(user.box, a); }).forEach(function (id) {
        var take = Math.min(left, annivHave(user.box, id));
        if (take > 0) consume(user, id, take, true);
        left -= take;
      });
      MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
        // 별가루를 뺀 뒤에 빛을 더한다 (게임 빛과 같은 곳: 내 기여 + 서버 전체 합)
        MainDB.event_contrib.direct("INSERT INTO event_contrib (uid, eventid, amount, updated_at) VALUES ($1, $2, $3, $4) "
          + "ON CONFLICT (uid, eventid) DO UPDATE SET amount = event_contrib.amount + EXCLUDED.amount, updated_at = EXCLUDED.updated_at",
          [uid, XMAS.EVENT_ID, light, Date.now()], function (err) {
            if (err) JLog.error("[XMAS_DONATE] contrib " + uid + " " + err);
            MainDB.shared_collecting.direct("UPDATE shared_collecting SET amount = amount + $1 WHERE id = $2", [light, XMAS.COUNTER_ID], function (err2) {
              delete _cfAutoBusy[lockKey];
              if (err2) JLog.error("[XMAS_DONATE] counter " + err2);
              res.json({ result: 200, box: user.box, light: light });
              JLog.log("[XMAS_DONATE] " + need + " stardust -> " + light + " light" + (rest ? " (rest)" : "") + " by " + uid);
            });
          });
      }, null, function () { delete _cfAutoBusy[lockKey]; res.json({ error: 500 }); });
    });
  });
  // 단계 보상 받기 (트리 밑 선물상자): 서버 전체 빛이 그 단계 기준 이상이고, 내 빛이 CLAIM_MIN 이상.
  // 받은 기록이 아니라 지금 가진 수로 판단한다 (추석과 같은 방식): 한 번에 1개까지, 되팔았으면 이벤트 중에는 다시 받을 수 있다.
  // 보상 아이템은 cost -1이라 되팔아도 핑을 받지 않는다.
  bagPost("/event/xmas/claim", function (req, res) {
    var tier = parseInt(req.body.tier, 10);
    var need = XMAS.TIERS[tier - 1];
    var reward = XMAS.REWARDS[tier - 1];
    if (!need || !reward) return res.json({ error: 400 });
    if (!req.session.profile) return res.json({ error: 400 });
    var lockKey = "xmas:" + req.session.profile.id; // 기부와 같은 잠금: 겹친 요청으로 두 개를 받거나 가방을 덮어쓰지 않게

    if (!cfAutoLock(lockKey)) return res.json({ error: 479 });

    xmasLoad(req, res, function (uid, ev, total, mine, user) {
      function reply(body) { delete _cfAutoBusy[lockKey]; res.json(body); }

      if (!ev) return reply({ error: 473 });
      if (total < need) return reply({ error: 464 });
      if (mine < XMAS.CLAIM_MIN) return reply({ error: 480 });
      if (getMoonOwnedCount(user, reward) > 0) return reply({ error: 466 });
      obtain(user, reward, 1);
      MainDB.users.update(["_id", uid]).set(["box", user.box]).on(function () {
        reply({ result: 200, box: user.box, obtained: reward });
        JLog.log("[XMAS_CLAIM] tier " + tier + " (" + reward + ") by " + uid);
      }, null, function () { reply({ error: 500 }); });
    });
  });
  Server.get("/dict/:word", function (req, res) {
    var word = req.params.word;
    var lang = req.query.lang;
    var DB = MainDB.kkutu[lang];

    if (!DB) return res.send({ error: 400 });
    if (!DB.findOne) return res.send({ error: 400 });
    DB.findOne(["_id", word]).on(function ($word) {
      if (!$word) return res.send({ error: 404 });
      res.send({
        word: $word._id,
        mean: $word.mean,
        theme: $word.theme,
        type: $word.type,
      });
    });
  });
};
function getCFRewards(word, level, blend) {
  // 상한 없음: f.len/f.lev는 실제 값(조각 최대 10개, 레벨 최대 30) 그대로 사용.
  // boxB4/B3/B2도 WPC/WPB/WPA와 동일하게 "몫만큼 확정 지급 + 나머지는 확률로 1개 더"(floor+나머지) 방식이라
  // 확률이 100%를 넘는 만큼 버려지지 않고 상자를 한 번에 여러 개 받을 수 있음.
  // boxB3/boxB2 게이트는 기존 5/10에서 3/6으로 낮춤.
  var R = [];
  var f = {
    len: word.length, // 실제 조각 수, 최대 10
    lev: level, // 실제 레벨 합, 최대 30
  };
  var cost = 20 * f.lev;
  var wur = f.len / 36;

  if (blend) {
    if (wur >= 0.5) {
      R.push({ key: "$WPA?", value: 1, rate: 1 });
    } else if (wur >= 0.35) {
      R.push({ key: "$WPB?", value: 1, rate: 1 });
    } else if (wur >= 0.05) {
      R.push({ key: "$WPC?", value: 1, rate: 1 });
    }
    cost = Math.round(cost * 0.2);
  } else {
    R.push({ key: "dictPage", value: Math.round(f.len * 0.6), rate: 1 });

    var b4 = f.lev / 7;
    if (b4 > 1) R.push({ key: "boxB4", value: Math.floor(b4), rate: 1 });
    R.push({ key: "boxB4", value: 1, rate: Math.min(1, b4 % 1) });

    if (f.lev >= 3) {
      var b3 = f.lev / 15;
      if (b3 > 1) R.push({ key: "boxB3", value: Math.floor(b3), rate: 1 });
      R.push({ key: "boxB3", value: 1, rate: Math.min(1, b3 % 1) });
      cost += 10 * f.lev;
      wur += f.lev / 20;
    }
    if (f.lev >= 6) {
      var b2 = f.lev / 30;
      if (b2 > 1) R.push({ key: "boxB2", value: Math.floor(b2), rate: 1 });
      R.push({ key: "boxB2", value: 1, rate: Math.min(1, b2 % 1) });
      cost += 20 * f.lev;
      wur += f.lev / 10;
    }
    if (wur >= 0.05) {
      if (wur > 1) R.push({ key: "$WPC?", value: Math.floor(wur), rate: 1 });
      R.push({ key: "$WPC?", value: 1, rate: wur % 1 });
    }
    if (wur >= 0.35) {
      if (wur > 2) R.push({ key: "$WPB?", value: Math.floor(wur / 2), rate: 1 });
      R.push({ key: "$WPB?", value: 1, rate: (wur / 2) % 1 });
    }
    if (wur >= 0.5) {
      var wa = wur / 3;
      if (wa > 1) R.push({ key: "$WPA?", value: Math.floor(wa), rate: 1 });
      R.push({ key: "$WPA?", value: 1, rate: Math.min(1, wa % 1) });
    }
  }
  return { data: R, cost: cost };
}
