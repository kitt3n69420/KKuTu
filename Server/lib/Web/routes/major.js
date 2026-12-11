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
        res.json({ goods: $goods, now: Date.now() });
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
  Server.post("/buy/:id", function (req, res) {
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
        if (Number($item.updatedAt) > Date.now()) return res.json({ error: 400 }); // 판매 시작 전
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
  Server.post("/equip/:id", function (req, res) {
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

        MainDB.kkutu_shop
          .findOne(["_id", gid])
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
            if (qid == $item._id) {
              delete $user.equip[part];
            } else {
              if (!q) return res.json({ error: 430 });
              consume($user, gid, 1);
              $user.equip[part] = $item._id;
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
  Server.post("/wardrobe/save/:slot", function (req, res) {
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
  Server.post("/wardrobe/apply/:slot", function (req, res) {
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
  Server.post("/payback/:id", function (req, res) {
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
        MainDB.kkutu_shop
          .findOne(["_id", isDyn ? gid.slice(0, 4) : gid])
          .limit(["cost", true])
          .on(function ($item) {
            if (!$item) return res.json({ error: 430 });

            consume($user, gid, 1, true);
            $user.money = Number($user.money) + Math.round(0.2 * Number($item.cost));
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
  Server.post("/cf", function (req, res) {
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
              res.send({ result: 200, box: $user.box, money: $user.money, gain: gain });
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
  Server.post("/cf-auto/preview", function (req, res) {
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
  Server.post("/cf-auto/run", function (req, res) {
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
            done(result);
          });
      });
  });
  Server.get("/craft-check", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var a = req.query.item1;
    var b = req.query.item2;

    if (!a || !b) return res.json({ error: 400 });
    if (!validateInput(a, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    if (!validateInput(b, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });

    var items = [a, b].sort();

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
        res.json({ result: recipe.result, cost: craftCost });
      }

      if (_recipe) return sendResult(_recipe);

      // 정확한 아이템 ID 레시피가 없으면 크래프트 그룹으로 검색
      var gA = Const.getCraftGroup(a);
      var gB = Const.getCraftGroup(b);
      if (!gA && !gB) { _failed = true; return res.json({ result: null, reason: "no_recipe" }); }
      // 그룹명 또는 원래 아이템 ID를 사용하여 검색
      var lookupA = gA || a;
      var lookupB = gB || b;
      var groupItems = [lookupA, lookupB].sort();
      MainDB.crafting.findOne(["item1", groupItems[0]], ["item2", groupItems[1]]).on(function ($gr) {
        if (!$gr) { _failed = true; return res.json({ result: null, reason: "no_recipe" }); }
        sendResult($gr);
      });
    }
    MainDB.kkutu_shop.findOne(["_id", a]).limit(["group", true], ["cost", true]).on(function ($r) { _itemA = $r; craftCheckDone(); });
    MainDB.kkutu_shop.findOne(["_id", b]).limit(["group", true], ["cost", true]).on(function ($r) { _itemB = $r; craftCheckDone(); });
    MainDB.crafting.findOne(["item1", items[0]], ["item2", items[1]]).on(function ($r) { _recipe = $r; craftCheckDone(); });
  });
  Server.post("/craft", function (req, res) {
    if (!req.session.profile) return res.json({ error: 400 });
    var uid = req.session.profile.id;
    var a = req.body.item1;
    var b = req.body.item2;

    if (!a || !b) return res.json({ error: 400 });
    if (!validateInput(a, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });
    if (!validateInput(b, "string", { maxLength: 64, noSpecialChars: true })) return res.json({ error: 400 });

    var items = [a, b].sort();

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

          consume(_user, a, 1, true);
          consume(_user, b, 1, true);
          obtain(_user, recipe.result, 1);
          _user.money -= craftCost;

          MainDB.users.update(["_id", uid]).set(["money", _user.money], ["box", _user.box]).on(function ($fin) {
            res.send({ result: 200, box: _user.box, money: _user.money, crafted: recipe.result });
            JLog.log("[CRAFTED] " + a + " + " + b + " => " + recipe.result + " by " + uid);
          });
        }
        MainDB.kkutu_shop.findOne(["_id", a]).limit(["cost", true]).on(function ($r) { _itemA = $r; craftPhase2(); });
        MainDB.kkutu_shop.findOne(["_id", b]).limit(["cost", true]).on(function ($r) { _itemB = $r; craftPhase2(); });
      }

      if (_recipe) return executeCraft(_recipe);

      // 정확한 아이템 ID 레시피가 없으면 크래프트 그룹으로 검색
      var gA = Const.getCraftGroup(a);
      var gB = Const.getCraftGroup(b);
      if (!gA && !gB) { _failed = true; return res.json({ error: 400 }); }
      var lookupA = gA || a;
      var lookupB = gB || b;
      var groupItems = [lookupA, lookupB].sort();
      MainDB.crafting.findOne(["item1", groupItems[0]], ["item2", groupItems[1]]).on(function ($gr) {
        if (!$gr) { _failed = true; return res.json({ error: 400 }); }
        executeCraft($gr);
      });
    }
    MainDB.crafting.findOne(["item1", items[0]], ["item2", items[1]]).on(function ($r) { _recipe = $r; craftPhase1(); });
    MainDB.users.findOne(["_id", uid]).limit(["money", true], ["box", true]).on(function ($r) { _user = $r; craftPhase1(); });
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
  Server.post("/exchange", function (req, res) {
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
  Server.post("/event/claim-milestone", function (req, res) {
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
  Server.post("/event/anniv/claim", function (req, res) {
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
  Server.post("/event/anniv/convert", function (req, res) {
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
  Server.post("/event/xmas/donate", function (req, res) {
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
  Server.post("/event/xmas/claim", function (req, res) {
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
