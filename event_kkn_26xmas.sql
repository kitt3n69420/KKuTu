-- =============================================
-- 성탄 이벤트: 우리의 트리를 꾸며줘!
-- 기간: 2026-12-16 00:00 ~ 2027-01-16 00:00 (KST) = 1월 15일까지
-- 게임이 끝날 때 사람마다 "빛"을 얻어 트리에 단다 (게임 서버 room.js giveXmasLight, 설정은 Const.XMAS).
-- 남은 1주년 별가루도 색 상관없이 100개당 빛 2로 기부할 수 있다 (100개가 안 되게 남았으면 모두 내고 빛 1). 게임 빛은 별가루 10개 분량 플레이 = 빛 1.
-- 서버 전체 빛이 단계를 넘을 때마다 트리가 꾸며지고 트리 밑에 선물상자가 생긴다. 상자를 누르면 그 단계 보상 (내 빛 5 이상, 가진 것은 1개까지. 되팔면 이벤트 중에는 다시 받을 수 있다).
-- 6단계를 다 꾸미면 밤하늘 별을 눌러 1주년 소원을 볼 수 있다.
-- 미리 넣어 두면 시작 시각에 저절로 켜진다. 상점 6종도 updatedAt(판매 시작 시각)이 지나야 상점에 보인다.
-- 넣은 뒤 게임 서버를 한 번 다시 켜야 새 아이템의 효과가 반영된다 (게임 서버는 상점 표를 켤 때만 읽음).
-- 이 파일은 여러 번 실행해도 된다.
-- =============================================

-- 1. 테이블 생성 (없을 경우)
CREATE TABLE IF NOT EXISTS event (
    _id character varying(64) NOT NULL,
    name character varying(256) NOT NULL,
    notice text DEFAULT '',
    start bigint NOT NULL,
    "end" bigint NOT NULL,
    expmul double precision NOT NULL DEFAULT 1,
    mnymul double precision NOT NULL DEFAULT 1,
    eventitem json DEFAULT NULL,
    itemmul double precision NOT NULL DEFAULT 0,
    PRIMARY KEY (_id)
);

-- 서버 전체 빛 (id='xmas_tree'). 여러 게임 서버가 함께 더하므로 DB에서 바로 더한다.
CREATE TABLE IF NOT EXISTS shared_collecting (
    id varchar(32) PRIMARY KEY,
    amount bigint NOT NULL DEFAULT 0
);
INSERT INTO shared_collecting (id, amount) VALUES ('xmas_tree', 0) ON CONFLICT DO NOTHING;

-- 사람마다 단 빛. users.kkutu에 두면 게임 서버가 판 끝에 덮어써서 지워지므로 따로 둔다.
CREATE TABLE IF NOT EXISTS event_contrib (
    uid character varying(64) NOT NULL,
    eventid character varying(64) NOT NULL,
    amount bigint NOT NULL DEFAULT 0,
    updated_at bigint NOT NULL,
    PRIMARY KEY (uid, eventid)
);

-- 1주년 단계 보상 기록 테이블 (성탄은 쓰지 않고, 지금 가진 수로 판단한다)
CREATE TABLE IF NOT EXISTS event_claim (
    uid character varying(64) NOT NULL,
    eventid character varying(64) NOT NULL,
    tier integer NOT NULL,
    claimed_at bigint NOT NULL,
    PRIMARY KEY (uid, eventid, tier)
);

-- 2. 이벤트 등록 (경험치·핑 1.5배, 무작위 이벤트 아이템 드롭은 없음)
INSERT INTO event (_id, name, notice, start, "end", expmul, mnymul, eventitem, itemmul)
VALUES (
    'kkn_26xmas',
    '우리의 트리를 꾸며줘!',
    '성탄절 이벤트! 다 같이 게임을 플레이하고 빛을 모아 트리를 꾸며주세요! <br>이벤트 기간 중 경험치·핑 1.5배! <a href="/event/events_26xmas.html" target="_blank">자세히 보기</a>',
    1797346800000,
    1800025200000,
    1.5,
    1.5,
    NULL,
    0
)
ON CONFLICT (_id) DO NOTHING;

-- =============================================
-- 3. kkutu_shop: 아이템 등록
-- 효과: 핑 환산치 / 100 = 경험치% + 핑% (gEXP 0.02 = 경험치 +2%)
-- updatedAt = 판매 시작 시각(이벤트 시작). 그림은 아직 없음 (moremi/<칸>/<ID>.png, 이름은 shop/xmas_nick.png)
-- =============================================

-- 효과는 아이템마다 경험치·핑 비율을 다르게 하고, 분당 효과(hEXP·hMNY)를 조금 섞는다. 아이템 값은 그대로:
--   분당 경험치 +2 ≈ 경험치 +1%, 분당 핑 +0.3 ≈ 핑 +1% (보통 유저 기준 분당 경험치 약 200, 핑은 경험치의 0.15배)

-- 3-1. 트리 단계 보상 6종 (구매 불가). 괄호는 경험치:핑 비율
INSERT INTO kkutu_shop (_id, cost, hit, term, "group", "updatedAt", options) VALUES
('rudolph_nose',   -1, 0, 0, 'Mmouth',   1797346800000, '{"gMNY":0.015,"hEXP":1}'),               -- 200 (1:3)
('gingerbread',    -1, 0, 0, 'Mhand',    1797346800000, '{"gEXP":0.03,"gMNY":0.01}'),             -- 400 (3:1)
('deer_headband',  -1, 0, 0, 'Mhead',    1797346800000, '{"gEXP":0.02,"gMNY":0.04,"hMNY":0.3}'),  -- 700 (2:5)
('xmas_nick',      -1, 0, 0, 'NIK',      1797346800000, '{"gEXP":0.07,"gMNY":0.03,"gif":true}'),             -- 1000 (7:3)
('xmas_bg',        -1, 0, 0, 'Mback',    1797346800000, '{"gEXP":0.03,"gMNY":0.10,"hEXP":4}'),    -- 1500 (1:2)
('snowfall_front', -1, 0, 0, 'Mfront',   1797346800000, '{"gEXP":0.14,"gMNY":0.04,"hMNY":0.6,"gif":true, "ai":true}')   -- 2000 (7:3)
ON CONFLICT (_id) DO NOTHING;

-- 3-2. 상점 6종 (12-16 00:00부터 상시 판매)
INSERT INTO kkutu_shop (_id, cost, hit, term, "group", "updatedAt", options) VALUES
('candy_cane',  300,  0, 0, 'Mhand',    1797346800000, '{"gEXP":0.02,"hEXP":2}'),             -- 경험치만
('gift_box',    300,  0, 0, 'Mhand',    1797346800000, '{"gMNY":0.02,"hMNY":0.3}'),           -- 핑만
('santa_boots', 400,  0, 0, 'Mshoes',   1797346800000, '{"gEXP":0.01,"gMNY":0.03}'),          -- 1:3
('santa_hat',   500,  0, 0, 'Mhead',    1797346800000, '{"gEXP":0.04,"hMNY":0.3}'),           -- 4:1
('santa_cloth', 700,  0, 0, 'Mclothes', 1797346800000, '{"gEXP":0.02,"gMNY":0.05}'),          -- 2:5
('gifts',       1000, 0, 0, 'Mfront',   1797346800000, '{"gEXP":0.06,"gMNY":0.02,"hEXP":4}')  -- 8:2
ON CONFLICT (_id) DO NOTHING;

-- =============================================
-- 4. kkutu_shop_desc: 이름·설명 (한국어·영어·냥체·일본어)
-- 성탄 이름 설명의 글자는 하나씩 label.xmas-ch로 감싸야 빨강·초록이 번갈아 보인다
-- =============================================
ALTER TABLE kkutu_shop_desc ADD COLUMN IF NOT EXISTS "name_ja_JP" text;
ALTER TABLE kkutu_shop_desc ADD COLUMN IF NOT EXISTS "desc_ja_JP" text;

INSERT INTO kkutu_shop_desc (_id, "name_ko_KR", "desc_ko_KR", "name_en_US", "desc_en_US", "name_nya", "desc_nya", "name_ja_JP", "desc_ja_JP") VALUES
('rudolph_nose', '루돌프 코', '루돌프 사슴 코는~ 매우 반짝이는 코~',
                 'Rudolph''s Red Nose', 'Shiny enough to light the way for a sleigh tonight!',
                 '루돌프 코', '루돌프 사슴 코는~ (개코!) 매우 반짝이는 코~(딱지!)',
                 'ルドルフの赤鼻', 'ピカピカの赤い鼻で、暗い夜道もそりをご案内します!'),
('gingerbread', '진저브레드', '달콤 쌉싸름한 생강 쿠키예요. 그런데 왠지 모레미를 닮았는데...?',
                'Gingerbread Cookie', 'Sweet, spicy, and fresh from the oven. Wait... does it look like Moremi?',
                '진저브레드', '달콤 쌉싸름한 생강 쿠키다냥. 그런데 왠지 모레냥을 닮았다냥...?',
                'ジンジャーマンクッキー', '甘くてスパイシーなしょうが風味のクッキーです。あれ…なんだかモレミに似ている…?'),
('deer_headband', '사슴 머리띠', '오늘만큼은 모레미도 산타의 썰매를 끌어요.',
                  'Reindeer Antlers', 'Just for tonight, Moremi gets to pull Santa''s sleigh!',
                  '사슴 머리띠', '오늘만큼은 모레냥도 산타의 썰매를 끈다냥.',
                  'トナカイのカチューシャ', '今日だけはモレミもサンタさんのそりを引きます。'),
('xmas_nick', '성탄 이름', '이름 글자를 <label class=''x-xmas_nick''><label class=''xmas-ch''>빨</label><label class=''xmas-ch''>강</label><label class=''xmas-ch''>과</label><label class=''xmas-ch''> </label><label class=''xmas-ch''>초</label><label class=''xmas-ch''>록</label></label> 크리스마스 전구처럼 장식합니다.',
              'Holiday Lights Name', 'Makes the letters of your name blink in <label class=''x-xmas_nick''><label class=''xmas-ch''>R</label><label class=''xmas-ch''>E</label><label class=''xmas-ch''>D</label><label class=''xmas-ch''> </label><label class=''xmas-ch''>&</label><label class=''xmas-ch''> </label><label class=''xmas-ch''>G</label><label class=''xmas-ch''>R</label><label class=''xmas-ch''>E</label><label class=''xmas-ch''>E</label><label class=''xmas-ch''>N</label></label> by turns.',
              '성탄 이름', '이름 글자를 <label class=''x-xmas_nick''><label class=''xmas-ch''>빨</label><label class=''xmas-ch''>강</label><label class=''xmas-ch''>과</label><label class=''xmas-ch''> </label><label class=''xmas-ch''>초</label><label class=''xmas-ch''>록</label></label> 크리스마스 전구처럼 장식한다냥.',
              'クリスマスカラーの名前', '名前の文字が<label class=''x-xmas_nick''><label class=''xmas-ch''>赤</label><label class=''xmas-ch''>と</label><label class=''xmas-ch''>緑</label></label>に代わるがわる光る、イルミネーション風の名前です。'),
('xmas_bg', '성탄 배경', '반짝이는 불빛이 가득한 크리스마스 배경입니다. 메리 크리스마스!',
  'Christmas Backdrop', 'A festive backdrop full of twinkling lights. Merry Christmas!',
  '성탄 배경', '반짝이는 불빛이 가득한 크리스마스 배경이다냥. 메리 크리스마스다냥!',
  'クリスマス背景', 'イルミネーションがきらめくクリスマスの背景です。メリークリスマス!'),
('snowfall_front', '내리는 눈', '소복소복 눈이 내립니다. 올해는 화이트 크리스마스예요!',
  'Falling Snow', 'Snow drifts softly down. We''re getting a white Christmas after all!',
  '내리는 눈', '소복소복 눈이 내린다냥. 올해는 화이트 크리스마스다냥!',
  '舞い降りる雪', 'しんしんと雪が舞い降ります。今年はホワイトクリスマスですね!'),
('candy_cane', '지팡이 사탕', '달콤한 박하 맛 지팡이입니다. 짚으려고 했다가는 부러져요.',
  'Candy Cane', 'A classic peppermint candy cane. Lean on it and it''ll snap!',
  '지팡이 사탕', '달콤한 박하 맛 지팡이다냥. 짚으려고 했다가는 부러진다냥.',
  'キャンディケイン', 'ミント味のステッキ型キャンディです。杖にしようとすると、ポキッと折れます。'),
('gift_box', '선물 상자', '리본을 곱게 맨 선물 상자입니다. 흔들기는 반칙이에요!',
  'Wrapped Present', 'A present tied up with a bow. No shaking it to guess what''s inside!',
  '선물 상자', '리본을 곱게 맨 선물 상자다냥. 흔들기는 반칙이다냥!',
  'プレゼントボックス', 'きれいにリボンを結んだプレゼントです。振って中身を当てるのは反則ですよ!'),
('santa_boots', '산타 부츠', '굴뚝도 미끄러지지 않는 털 달린 빨간 부츠입니다.',
  'Santa Boots', 'Fur-trimmed red boots that never slip, not even coming down the chimney.',
  '산타 부츠', '굴뚝도 미끄러지지 않는 털 달린 빨간 부츠다냥.',
  'サンタブーツ', '煙突の中でも滑らない、ファー付きの赤いブーツです。'),
('santa_hat', '산타 모자', '쓰기만 해도 선물을 나눠 주고 싶어지는 빨간 모자입니다.',
  'Santa Hat', 'Put it on and you suddenly feel like handing out presents. Ho ho ho!',
  '산타 모자', '쓰기만 해도 선물을 나눠 주고 싶어지는 빨간 모자다냥.',
  'サンタ帽', 'かぶるだけでプレゼントを配りたくなる赤い帽子です。ホッホッホー!'),
('santa_cloth', '산타 옷', '올해 선물은 모레미가 직접 배달할게요!',
                'Santa Suit', 'This year, Moremi delivers the presents in person!',
                '산타 옷', '올해 선물은 모레냥이 직접 배달하겠다냥!',
                'サンタ衣装', '今年のプレゼントは、モレミが直接お届けします!'),
('gifts', '선물 앞배경', '모레미 앞에 선물 상자가 차곡차곡 놓였어요. 어느 것부터 열어 볼까요?',
  'Pile of Presents', 'Presents piled high in front of Moremi. Which one will you open first?',
  '선물 앞배경', '모레냥 앞에 선물 상자가 차곡차곡 놓였다냥. 어느 것부터 열어 볼까냥?',
  'プレゼントの山', 'モレミの前にプレゼントがどっさり。どれから開けようかな?')
ON CONFLICT (_id) DO NOTHING;