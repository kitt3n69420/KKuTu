-- =============================================
-- 겨울 이벤트: 맛있는 겨울 간식
-- 기간: 2027-01-16 00:00 ~ 2027-02-16 00:00 (KST) = 2월 15일까지
-- 게임이 끝날 때 글자 조각 1개마다 itemmul(1.2) 비율로 간식 5종 중 하나가 나온다 (여름 이벤트와 같은 장치).
-- 간식은 이벤트 단추의 "겨울 간식 상점"(body-render.js drawWinterShop)에서 한정 아이템으로 바꾼다.
-- 이벤트가 끝나면 남은 간식은 게임 서버가 저절로 거둬 간다 (checkEventItems).
-- 미리 넣어 두면 시작 시각에 저절로 켜진다. 새 아이템은 updatedAt(판매 시작 시각)이 지나야 상점에 보인다. 겨울 상점 6종은 지금 보류(아래에서 주석 처리).
-- 넣은 뒤 다시 켤 필요 없음: 게임 서버가 5분마다 상점 표를 다시 읽어 새 아이템의 효과가 반영된다.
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
ALTER TABLE event ADD COLUMN IF NOT EXISTS eventitem json DEFAULT NULL;
ALTER TABLE event ADD COLUMN IF NOT EXISTS itemmul double precision NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS itemexc (
    _id serial PRIMARY KEY,
    recipe json NOT NULL,
    result character varying(64) NOT NULL,
    eventid character varying(64) DEFAULT NULL
);

-- 2. 이벤트 등록 (경험치·핑 1.5배, 간식 드롭 = 글자 조각의 1.2배, 5종 같은 확률)
INSERT INTO event (_id, name, notice, start, "end", expmul, mnymul, eventitem, itemmul)
VALUES (
    'kkn_27winter',
    '맛있는 겨울 간식',
    '붕어빵과 호떡의 계절이 찾아왔어요! 간식을 모으고 상점에서 한정 아이템이랑 교환해 보세요.<br>이벤트 기간 중 경험치·핑 1.5배! <a href="/event/events_27winter.html" target="_blank">자세히 보기</a>',
    1800025200000,
    1802703600000,
    1.5,
    1.5,
    '["hoppang","hotteok","bungeoppang","goguma","eomuk"]',
    1.2
)
ON CONFLICT (_id) DO NOTHING;

-- =============================================
-- 3. kkutu_shop: 아이템 등록
-- 효과: 핑 환산치 / 100 = 경험치% + 핑% (gEXP 0.02 = 경험치 +2%)
-- updatedAt = 판매 시작 시각(이벤트 시작). 그림은 아직 없음 (간식은 shop/<ID>.png, 나머지는 moremi/<칸>/<ID>.png)
-- =============================================

-- 3-1. 간식 5종 (구매 불가). term은 반드시 0: 게임 서버는 box 값을 숫자로만 더하므로 기간제면 깨진다.
INSERT INTO kkutu_shop (_id, cost, hit, term, "group", "updatedAt", options) VALUES
('hoppang',     -1, 0, 0, 'eventcol', 1800025200000, '{}'),
('hotteok',     -1, 0, 0, 'eventcol', 1800025200000, '{"ai":true}'),
('bungeoppang', -1, 0, 0, 'eventcol', 1800025200000, '{}'),
('goguma',      -1, 0, 0, 'eventcol', 1800025200000, '{}'),
('eomuk',       -1, 0, 0, 'eventcol', 1800025200000, '{}')
ON CONFLICT (_id) DO NOTHING;

-- 효과는 아이템마다 경험치·핑 비율을 다르게 하고, 분당 효과(hEXP·hMNY)를 조금 섞는다. 아이템 값(간식 1개 = 100)은 그대로:
--   분당 경험치 +2 ≈ 경험치 +1%, 분당 핑 +0.3 ≈ 핑 +1% (보통 유저 기준 분당 경험치 약 200, 핑은 경험치의 0.15배)

-- 3-2. 교환 전용 12종 (구매 불가). 손 5종 = 간식 1개(100), 옷·머리·신발 = 간식 3개(300), 포장마차 = 간식마다 2개(1000), 간식 꾸러미 = 간식마다 1개(500)
INSERT INTO kkutu_shop (_id, cost, hit, term, "group", "updatedAt", options) VALUES
('hand_hoppang',      -1, 0, 0, 'Mhand',    1800025200000, '{"hEXP":2}'),                          -- 분당 경험치
('hand_hotteok',      -1, 0, 0, 'Mhand',    1800025200000, '{"hMNY":0.3}'),                        -- 분당 핑
('hand_bungeoppang',  -1, 0, 0, 'Mhand',    1800025200000, '{"gEXP":0.01}'),                       -- 경험치
('hand_goguma',       -1, 0, 0, 'Mhand',    1800025200000, '{"gMNY":0.01}'),                       -- 핑
('hand_eomuk',        -1, 0, 0, 'Mhand',    1800025200000, '{"hEXP":1.4,"gMNY":0.003}'),            -- 7:3
('bungeoppang_cloth', -1, 0, 0, 'Mclothes', 1800025200000, '{"gEXP":0.025,"gMNY":0.005}'),        -- 5:1
('hotteok_hat',       -1, 0, 0, 'Mhead',    1800025200000, '{"gMNY":0.02,"hEXP":2}'),              -- 1:2
('eomuk_hair',        -1, 0, 0, 'Mhead',    1800025200000, '{"gEXP":0.01,"hMNY":0.6}'),            -- 1:2
('moguma',          -1, 0, 0, 'Mclothes', 1800025200000, '{"gEXP":0.02,"hMNY":0.3}'),            -- 2:1
('hoppang_shoes',     -1, 0, 0, 'Mshoes',   1800025200000, '{"gEXP":0.005,"gMNY":0.025}'),        -- 1:5
('pojangmacha',       -1, 0, 0, 'Mfront',   1800025200000, '{"gEXP":0.06,"gMNY":0.02,"hMNY":0.6}'), -- 6:4
('snack_bundle',      -1, 0, 0, 'Mfront',   1800025200000, '{"gMNY":0.04,"hEXP":2,"ai":true}')               -- 1:4
ON CONFLICT (_id) DO NOTHING;

-- [보류] 겨울 상점 6종은 지금은 넣지 않기로 함 (2026-11-26).
-- → 뒤의 다른 이벤트 상점으로 옮김 (2026-12-17). 여기 주석은 풀지 말 것 (풀면 2027-01에 미리 팔림)
/*
-- 3-3. 상점 6종: 겨울 테마 (01-16 00:00부터 상시 판매)
INSERT INTO kkutu_shop (_id, cost, hit, term, "group", "updatedAt", options) VALUES
('snowflake',     300,  0, 0, 'Mhand',    1800025200000, '{"gMNY":0.01,"hEXP":4}'),               -- 2:1
('muffler',       400,  0, 0, 'Mmouth',   1800025200000, '{"gMNY":0.03,"hEXP":2}'),               -- 1:3
('pompom_beanie', 500,  0, 0, 'Mhead',    1800025200000, '{"gEXP":0.03,"gMNY":0.01,"hEXP":2}'),  -- 4:1
('ski_goggles',   500,  0, 0, 'Meye',     1800025200000, '{"gEXP":0.01,"gMNY":0.04}'),            -- 1:4
('long_padding',  700,  0, 0, 'Mclothes', 1800025200000, '{"gEXP":0.05,"gMNY":0.01,"hMNY":0.3}'), -- 5:2
('snowy_village', 1000, 0, 0, 'Mback',    1800025200000, '{"gEXP":0.02,"gMNY":0.06,"hMNY":0.6}')  -- 2:8
ON CONFLICT (_id) DO NOTHING;
*/

-- =============================================
-- 4. kkutu_shop_desc: 이름·설명 (한국어·영어·냥체·일본어)
-- =============================================
ALTER TABLE kkutu_shop_desc ADD COLUMN IF NOT EXISTS "name_ja_JP" text;
ALTER TABLE kkutu_shop_desc ADD COLUMN IF NOT EXISTS "desc_ja_JP" text;

-- 4-1. 간식 5종
INSERT INTO kkutu_shop_desc (_id, "name_ko_KR", "desc_ko_KR", "name_en_US", "desc_en_US", "name_nya", "desc_nya", "name_ja_JP", "desc_ja_JP") VALUES
('hoppang', '호빵', '겨울엔 역시 호빵이죠!',
            'Steamed Red Bean Bun', 'Winter just isn''t winter without one!',
            '호빵', '겨울엔 역시 호빵이다냥!',
            'あんまん', '冬はやっぱりあんまん!'),
('hotteok', '호떡', '쫄깃한 식감은 못 참죠!',
            'Hotteok', 'Who can resist that chewy bite?!',
            '호떡', '쫄깃한 식감은 못 참는다냥!',
            'ホットク', 'このもちもち食感はたまりません!'),
('bungeoppang', '붕어빵', '머리부터 먹을까, 꼬리부터 먹을까?',
            'Taiyaki', 'Head first or tail first?',
            '붕어빵', '머리부터 먹을까냥, 꼬리부터 먹을까냥?',
            'たい焼き', '頭から食べる?しっぽから食べる?'),
('goguma', '군고구마', '향기만으로도 지나가는 사람들을 홀린다는 군고구마입니다.',
            'Roasted Sweet Potato', 'They say the smell alone is enough to stop passersby in their tracks.',
            '군고구마', '향기만으로도 지냐가는 인간들을 홀린다는 군고구마다냥.',
            '石焼き芋', '香りだけで道行く人を虜にしてしまうという、石焼き芋です。'),
('eomuk', '어묵', '꼬치에 꿰어 뜨끈한 국물에 푹 담근 어묵입니다. 부드러운 것과 꼬들한 것 중 어느 게 취향인가요?',
            'Fish Cake Skewer', 'Fish cake on a stick, simmered in a piping hot savory broth. Do you like it soft or chewy?',
            '어묵', '꼬치에 꿰어 뜨끈한 국물에 푹 담근 어묵이다냥. 부드러운 것과 꼬들한 것 중 어느 게 취향이냥?',
            'おでん', '串に刺して、熱々のおだしでじっくり煮込んだおでんです。やわらかめと歯ごたえあり、どちらがお好みですか?')
ON CONFLICT (_id) DO NOTHING;

-- 4-2. 교환 전용 12종
INSERT INTO kkutu_shop_desc (_id, "name_ko_KR", "desc_ko_KR", "name_en_US", "desc_en_US", "name_nya", "desc_nya", "name_ja_JP", "desc_ja_JP") VALUES
('hand_hoppang', '손에 든 호빵', '난로 대신 호빵! 두 손으로 감싸 쥐면 손끝까지 따끈따끈해집니다.',
            'Handheld Red Bean Bun', 'Who needs a hand warmer? Cup a hot bun in your hands and you''re toasty right to your fingertips.',
            '손에 든 호빵', '난로 대신 호빵이다냥! 두 손으로 감싸 쥐면 손끝까지 따끈따끈해진다냥.',
            '手持ちあんまん', 'カイロの代わりにあんまん!両手で包めば指先までぽかぽかです。'),
('hand_hotteok', '손에 든 호떡', '기름 묻히지 말라고 특별히 종이컵에 드렸어요.',
            'Handheld Hotteok', 'Served in a paper cup, just for you, so your fingers don''t get greasy.',
            '손에 든 호떡', '기름 묻히지 말라고 특별히 종이컵에 담았다냥.',
            '手持ちホットク', '手が油で汚れないように、特別に紙コップでお渡ししました。'),
('hand_bungeoppang', '손에 든 붕어빵', '예전에는 하나에 500원이었다죠.',
            'Handheld Taiyaki', 'Back in the day, these only cost pocket change.',
            '손에 든 붕어빵', '예전에는 하나에 500원이었다냥.',
            '手持ちたい焼き', '昔は1個100円で買えたそうです。'),
('hand_goguma', '손에 든 군고구마', '고구마 호박이 아니라 호박 고구마에요. 음~ 맛있다~',
            'Handheld Sweet Potato', 'Yam? Sweet potato? Whatever you call it... mmm, delicious!',
            '손에 든 군고구마', '고구마 호박이 아니라 호박 고구마다냥. 음~ 맛있다냥~',
            '手持ち焼き芋', 'ホクホク派?ねっとり派?うーん、どっちもおいしい〜!'),
('hand_eomuk', '손에 든 어묵', '추운 밤에 먹으면 얼마나 맛있던지...',
            'Handheld Fish Cake', 'Nothing beats one of these on a freezing night...',
            '손에 든 어묵', '추운 밤에 먹으면 얼마나 맛있던지냥...',
            '手持ちおでん', '寒い夜に食べると、もうたまらないんですよね……'),
('bungeoppang_cloth', '붕어빵 옷', '모레미는! 먹으면! 곤란하다니까요!!!',
            'Taiyaki Costume', 'For the last time, you CAN''T eat Moremi!!!',
            '붕어빵 옷', '모레냥은! 먹으면! 곤란하다니까냥!!!',
            'たい焼きの着ぐるみ', 'モレミは!食べちゃ!ダメだってば!!!'),
('hotteok_hat', '호떡 모자', '빵떡모자 대신 호떡모자입니다.',
            'Hotteok beret', 'A classic beret with a sweet syrup pancake design. It''s not a real pancake, so no worries about dripping syrup!',
            '호떡 모자', '빵떡모자 대신 호떡모자입니다.',
            'ホットクベレー帽', 'ホットク柄のベレー帽です。本物のホットクではないので、蜜がたれる心配はありません!'),
('eomuk_hair', '어묵 머리', '머리 위에 어묵 꼬치가 척! 국물은 흘리지 않았으니 안심하세요!',
            'Fish Cake Hat', 'A fish cake skewer, plop, right on your head! Relax, not a drop of broth was spilled.',
            '어묵 머리', '머리 위에 어묵 꼬치가 척! 국물은 안 흘렸으니 안심하라냥!',
            'おでんヘッド', '頭の上におでんの串がドン!おだしはこぼしていないのでご安心を!'),
('moguma', '모구마', '아니 이사람이 모레미는 먹으면 안된다니까 진짜!',
            'Yam-remi', 'Hey, you! How many times do I have to say it? You can''t eat Moremi, seriously!',
            '모구마', '아니 이 사람이 모레냥은 먹으면 안 된다니까냥 진짜!',
            'モレいも', 'ちょっとそこのあなた!モレミは食べちゃダメだってば、本当に!'),
('hoppang_shoes', '호빵 신발', '폭신폭신 호빵을 신은 듯한 신발입니다. 보온 하나는 잘 될 것 같아요.',
            'Steamed Bun Shoes', 'Like walking in two fluffy steamed buns. They''re sure to keep your feet warm, at least.',
            '호빵 신발', '폭신폭신 호빵을 신은 듯한 신발이다냥. 보온 하나는 잘 될 것 같다냥.',
            'あんまんシューズ', 'ふかふかのあんまんを履いたような靴です。あたたかさだけは間違いなさそうです。'),
('pojangmacha', '포장마차', '저희 가게 단골이 되셨으니, 감사의 의미로 포장마차를 통째로(?!) 드리겠습니다!',
            'Street Food Cart', 'Since you''re one of our regulars now, as a thank-you, we''re giving you the cart. Yes, the whole thing?!',
            '포장마차', '저희 가게 단골이 되셨으니, 감사의 의미로 포장마차를 통째로(?!) 드리겠다냥!',
            '屋台', 'すっかり常連さんになってくださったので、感謝のしるしに屋台を丸ごと(?!)差し上げます!'),
('snack_bundle', '간식 꾸러미', '뭘 좋아할지 몰라서 다 준비해봤어!',
            'Snack Sampler', 'I didn''t know what you''d like, so I got you one of everything!',
            '간식 꾸러미', '뭘 좋아할지 몰라서 다 준비해봤다냥!',
            'おやつの詰め合わせ', '何が好きかわからなかったから、全部用意してみたよ!')
ON CONFLICT (_id) DO NOTHING;

/*
-- 4-3. 상점 6종
INSERT INTO kkutu_shop_desc (_id, "name_ko_KR", "desc_ko_KR", "name_en_US", "desc_en_US", "name_nya", "desc_nya", "name_ja_JP", "desc_ja_JP") VALUES
('snowflake', '눈송이', '다른 모든 눈송이와 아주 비슷하게 생긴 단 하나의...',
            'Snowflake', 'A single snowflake that looks just like all the others.',
            '눈송이', '다른 모든 눈송이와 아주 비슷하게 생긴 단 하나의...',
            '雪の結晶', '他のすべての雪の結晶とそっくりな、たったひとつの...'),
('muffler', '목도리', '코끝까지 칭칭 감으면 찬바람도 문제없습니다. 모레미는 목이 없지만 어쨌든 감깁니다.',
            'Muffler', 'Wrap it up to your nose and the cold wind is no problem. Moremi has no neck, but it wraps anyway.',
            '목도리', '코끝까지 칭칭 감으면 찬바람도 문제없다냥. 모레냥은 목이 없지만 어쨌든 감긴다냥.',
            'マフラー', '鼻先までぐるぐる巻けば、冷たい風もへっちゃら。モレミに首はありませんが、ちゃんと巻けます。'),
('pompom_beanie', '방울 털모자', '꼭대기의 방울이 걸을 때마다 통통 튀는 포근한 털모자입니다.',
            'Pom-pom Beanie', 'A cozy knit hat with a pom-pom that bounces with every step.',
            '방울 털모자', '꼭대기의 방울이 걸을 때마다 통통 튀는 포근한 털모자다냥.',
            'ぼんぼんニット帽', '歩くたびに、てっぺんのぼんぼんがぽよんと跳ねるふわふわニット帽です。'),
('ski_goggles', '스키 고글', '이 고글을 쓰면 눈 덮인 슬로프를 시속 100km로 내달릴 수 있을 것 같습니다. 기분만요.',
            'Ski Goggles', 'Put these on and you feel like you could carve down the slopes at 100 km/h. Feel like, anyway.',
            '스키 고글', '이 고글을 쓰면 눈 덮인 슬로프를 시속 100km로 내달릴 수 있을 것 같다냥. 기분만 그렇다냥.',
            'スキーゴーグル', 'これをかけると、雪のゲレンデを時速100kmで滑れそうな気分に。あくまで気分だけですが。'),
('long_padding', '롱패딩', '발목까지 포근하게 감싸 주는 롱패딩입니다. 겨울의 교복이라 불릴 만큼 누구나 하나쯤은 갖고 있죠.',
            'Long Padded Coat', 'A puffer coat that wraps you in warmth down to your ankles. Practically the winter uniform: everyone owns one.',
            '롱패딩', '발목까지 포근하게 감싸 주는 롱패딩이다냥. 겨울의 교복이라 불릴 만큼 누구나 하나쯤은 갖고 있다냥.',
            'ロングダウン', '足首までふんわり包んでくれるロングダウン。冬の制服と呼ばれるほど、誰もが一着は持っています。'),
('snowy_village', '눈 덮인 마을', '소복소복 눈이 쌓인 조용한 겨울 마을이에요.',
            'Snowy Village', 'A quiet winter village under a soft blanket of snow.',
            '눈 덮인 마을', '꼬마 펭귄이 냐온다는 소문이...',
            '雪におおわれた村', 'しんしんと雪が積もった、静かな冬の村です。')
ON CONFLICT (_id) DO NOTHING;
*/

-- =============================================
-- 5. itemexc: 교환 레시피 (넣은 순서 = 상점 메뉴 순서)
-- 레시피는 고유키가 없어서, 이 이벤트 레시피가 하나도 없을 때만 넣는다 (여러 번 실행해도 두 번 들어가지 않게)
-- 상점은 받을 아이템(result)도 함께 보내서, 재료가 같은 레시피가 생겨도 구분한다 (major.js /exchange)
-- =============================================
INSERT INTO itemexc (recipe, result, eventid)
SELECT v.recipe::json, v.result, 'kkn_27winter'
FROM (VALUES
    (1,  '{"hoppang":1}',     'hand_hoppang'),
    (2,  '{"hotteok":1}',     'hand_hotteok'),
    (3,  '{"bungeoppang":1}', 'hand_bungeoppang'),
    (4,  '{"goguma":1}',      'hand_goguma'),
    (5,  '{"eomuk":1}',       'hand_eomuk'),
    (6,  '{"bungeoppang":3}', 'bungeoppang_cloth'),
    (7,  '{"hotteok":3}',     'hotteok_hat'),
    (8,  '{"eomuk":3}',       'eomuk_hair'),
    (9,  '{"goguma":3}',      'moguma'),
    (10, '{"hoppang":3}',     'hoppang_shoes'),
    (11, '{"hoppang":2,"hotteok":2,"bungeoppang":2,"goguma":2,"eomuk":2}', 'pojangmacha'),
    (12, '{"hoppang":1,"hotteok":1,"bungeoppang":1,"goguma":1,"eomuk":1}', 'snack_bundle')
) AS v(ord, recipe, result)
WHERE NOT EXISTS (SELECT 1 FROM itemexc WHERE eventid = 'kkn_27winter')
ORDER BY v.ord;