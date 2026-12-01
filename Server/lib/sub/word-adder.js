/**
 * 주제 단어·특수 단어(TPW)를 단어 표(kkutu_ko/en/ja)에 넣는 공용 규칙.
 * tools/add_multi.js(주제 단어), tools/add_tpw.js(특수 단어), 관리 페이지 일괄 추가·파일 추가(Web/routes/admin.js)가 같이 쓴다.
 * 함수들은 pg 클라이언트(client.query(sql, params)가 Promise를 돌려주는 것)를 받고, 단어별 안내는 log(줄, DB 오류인가)로 넘긴다.
 * onChange(변경)를 주면 DB를 바꿀 때마다 { word, action, before, after }를 알려 준다 (관리 페이지 되돌리기 기록용).
 *   action: inserted(새로 넣음) / overwritten(덮어씀) / updated(주제 덧붙임)
 *   before/after: { type, theme, mean, flag } (kkutu_ja는 headword도). inserted면 before는 null
 */
var path = require('path');
var Const = require('../const');
var normalizeJaText = require('../Game/games/classic-util').normalizeJaText;

var MEAN_ONE = "＂1＂"; // ＂1＂

// =============================================
// Theme Mapping (from tsv_to_sql.py)
// =============================================
var THEME_MAP = {
    // Original Short Codes
    '0': '0', '1': '320', '2': '380', '3': '410', '4': '270',
    '5': '230', '6': '530', '7': '190', '8': '220', '9': '430',
    '10': '30', '11': '170', '12': '160', '13': '60', '14': '60',
    '15': '100', '16': '240', '17': '0',
    '101': '0', '102': '0', '103': '0', '104': '0',

    // String Mappings
    '경제': '30', '경영': '30', '금융': '30', '무역': '30', '상업': '30',
    '산업 일반': '30', '산업일반': '30', '서비스업': '30',
    '고적': '40', '문화유산': '40',
    '공업': '60', '공학 일반': '60', '공학일반': '60',
    '건설': '60', '기계': '60', '광업': '60', '재료': '60',
    '전기': '60', '전자': '60', '전기·전자': '60',
    '자연 일반': '60', '자연일반': '60', '천연자원': '60',
    '교육': '80',
    '교통': '90', '항공': '90', '해운': '90',
    '농업': '140', '수산업': '140', '임업': '140', '축산': '140',
    '문학': '150',
    '물리': '160',
    '미술': '170', '공예': '170', '서예': '170', '회화': '170',
    '조각': '170', '사진': '170', '예체능 일반': '170', '예체능일반': '170',
    '예술': '170', '무용': '170', '연기': '170', '영상': '170',
    '동물': '190', '수의': '190',
    '사회 일반': '220', '사회일반': '220', '사회': '220',
    '정치': '220', '법률': '220', '행정': '220', '복지': '220',
    '생물': '230', '생명': '230',
    '의학': '230', '약학': '230', '한의': '230', '보건 일반': '230', '보건일반': '230',
    '수학': '240',
    '식물': '270',
    '언어': '310',
    '역사': '320', '민속': '320', '고고학': '320',
    '운동': '350', '체육': '350',
    '음악': '360',
    '지리': '420', '지구': '420', '해양': '420', '기상': '420',
    '지명': '430',
    '책명': '440',
    '천문': '450',
    '컴퓨터': '490', '정보·통신': '490', '통신': '490', '정보': '490',
    '화학': '530',
    '기독교': '120', '불교': '210', '가톨릭': '10',
    '철학': '460', '심리': '280',
    '군사': '100',
    '인명': '380', '고유명 일반': '50', '고유명일반': '50',
    '종교': '410', '종교 일반': '410', '종교일반': '410'
};

var KKUTU_THEMES = new Set([
    "30", "40", "60", "80", "90",
    "140", "150", "160", "170", "190",
    "220", "230", "240", "270", "310",
    "320", "350", "360", "420", "430",
    "440", "450", "490", "530", "1001"
]);

function getMappedTheme(themeStr) {
    var t = (themeStr || '').trim();
    if (KKUTU_THEMES.has(t)) return t;
    if (THEME_MAP[t] !== undefined) return THEME_MAP[t];
    return '0';
}

// =============================================
// 파일명 앞 3자리로 주제 결정
// =============================================
exports.resolveTopicFromFilename = function (filename) {
    var basename = path.basename(filename, path.extname(filename));
    var prefix = basename.substring(0, 3).trim();

    // 숫자인 경우 직접 테마 코드로 시도
    // 문자인 경우 THEME_MAP에서 매칭 시도
    // 또한 KO_INJEONG 코드도 체크 (3글자 코드: IMS, VOC, LOL 등)

    var lang = null;
    var tableName = null;
    var topic = null;

    // 1. KO_THEME에서 직접 매칭 (숫자 코드)
    if (Const.KO_THEME.includes(prefix)) {
        lang = 'ko';
        tableName = 'kkutu_ko';
        topic = prefix;
    }
    // 2. EN_THEME에서 직접 매칭
    else if (Const.EN_THEME.includes(prefix)) {
        lang = 'en';
        tableName = 'kkutu_en';
        topic = prefix;
    }
    // 3. JA_THEME에서 직접 매칭 (j01, j02 등)
    else if (Const.JA_THEME.includes(prefix)) {
        lang = 'ja';
        tableName = 'kkutu_ja';
        topic = prefix;
    }
    // 4. KO_INJEONG에서 직접 매칭 (3글자 코드: IMS, VOC, LOL 등)
    else if (Const.KO_INJEONG.includes(prefix)) {
        lang = 'ko';
        tableName = 'kkutu_ko';
        topic = prefix;
    }
    // 5. EN_INJEONG에서 직접 매칭
    else if (Const.EN_INJEONG.includes(prefix)) {
        lang = 'en';
        tableName = 'kkutu_en';
        topic = prefix;
    }
    // 6. JA_INJEONG에서 직접 매칭 (PLC, EKI 등)
    else if (Const.JA_INJEONG.includes(prefix)) {
        lang = 'ja';
        tableName = 'kkutu_ja';
        topic = prefix;
    }
    // 7. THEME_MAP을 통한 변환 시도 (한국어 전용)
    else if (THEME_MAP[prefix] !== undefined && THEME_MAP[prefix] !== '0') {
        var mapped = THEME_MAP[prefix];
        if (Const.KO_THEME.includes(mapped)) {
            lang = 'ko';
            tableName = 'kkutu_ko';
            topic = mapped;
        } else if (Const.EN_THEME.includes(mapped)) {
            lang = 'en';
            tableName = 'kkutu_en';
            topic = mapped;
        }
    }

    return { lang: lang, tableName: tableName, topic: topic };
};

// 주제 코드가 그 언어(ko/en/ja)의 주제 목록(_THEME, _INJEONG)에 있는가
exports.isTopic = function (lang, code) {
    var L = String(lang).toUpperCase();
    return !!(Const[L + '_THEME'] && (Const[L + '_THEME'].includes(code) || Const[L + '_INJEONG'].includes(code)));
};

// 줄·쉼표로 구분한 단어 목록. 일본어는 원문을 표제어로 두고, 히라가나로 정규화한 값을 입력어(_id)로 쓴다 (jmdict_etl.js와 같은 정규화)
exports.parseWordList = function (text, lang) {
    var words = [];
    String(text).split(/\r?\n/).forEach(function (line) {
        line.split(',').forEach(function (part) {
            var w = part.trim();
            if (!w) return;
            if (lang === 'ja') {
                var jaId = normalizeJaText(w);
                if (jaId) words.push({ id: jaId, headword: w });
            } else {
                words.push(w);
            }
        });
    });
    return words;
};

/**
 * TSV 단어 파일 파싱 (열: headword, input_word, pos, flag, theme, meaning)
 * 같은 단어가 여러 행에 나올 수 있으므로 집계한다.
 * 일본어(ja)는 표제어를 TSV의 headword 열에서 그대로 얻고, input_word 열이 비어 있으면
 * 표제어를 히라가나로 정규화한 값을 입력어(_id)로 쓴다 (jmdict_etl.js와 같은 정규화)
 * @param {string|null} globalTopic 파일 이름에서 정한 주제. 없으면 행마다의 theme 열을 쓴다
 * @returns {{count: number, groups: Array<{theme: string, words: Array}>}} count = 고유 단어 수
 */
exports.parseTsvWords = function (content, lang, globalTopic, log) {
    var lines = String(content).split(/\r?\n/);
    var wordsData = {};

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;

        var cols = line.split('\t');
        if (cols.length < 6) {
            log("  [WARN] Skipping row " + (i + 1) + " (cols < 6): " + line.substring(0, 50));
            continue;
        }

        var headword = cols[0].trim();
        var inputWord = cols[1].trim();
        var flagStr = cols[3].trim();
        var themeStr = cols[4].trim();

        var targetWord, headwordVal;
        if (lang === 'ja') {
            headwordVal = headword;
            targetWord = normalizeJaText(inputWord || headword);
        } else {
            headwordVal = inputWord || headword;
            targetWord = headwordVal;
        }
        if (!targetWord) continue;

        // Flag 계산
        var userFlag = parseInt(flagStr) || 0;
        var dbFlag = 2; // 어인정 기본
        if (userFlag === 1) dbFlag |= 1; // 외래어

        // Theme 결정: 글로벌 주제 우선, 없으면 TSV 행의 theme 사용 (ja는 THEME_MAP 없이 코드 그대로 사용)
        var finalTheme = lang === 'ja' ? (globalTopic || themeStr || '0') : (globalTopic || getMappedTheme(themeStr));

        if (finalTheme.split(',').includes('1001')) {
            dbFlag |= 2;
        }

        if (!wordsData[targetWord]) {
            wordsData[targetWord] = {
                headword: headwordVal,
                themes: new Set(),
                flag: dbFlag
            };
        }

        var entry = wordsData[targetWord];
        if (finalTheme !== '0' && finalTheme !== '') entry.themes.add(finalTheme);
        entry.flag |= dbFlag;
    }

    var groups = [];
    for (var theme of Array.from(new Set(Object.values(wordsData).flatMap(function (d) { return Array.from(d.themes); })))) {
        var idsForTheme = Object.keys(wordsData).filter(function (w) { return wordsData[w].themes.has(theme); });
        var wordsForTheme = lang === 'ja'
            ? idsForTheme.map(function (id) { return { id: id, headword: wordsData[id].headword }; })
            : idsForTheme;
        groups.push({ theme: theme, words: wordsForTheme });
    }
    return { count: Object.keys(wordsData).length, groups: groups };
};

// 덮어씌우기 판단 (add_words.py 기반)
function shouldOverwrite(existingMean, existingTheme) {
    var meanEmptyOrMinimal = !existingMean || existingMean.trim() === '' || existingMean.trim() === MEAN_ONE;
    var themeIsZero = !existingTheme || existingTheme.trim() === '0';

    if (meanEmptyOrMinimal && themeIsZero) return true;
    if (existingTheme && existingTheme.includes('TPW')) return true;

    return false;
}

// 되돌리기 기록에 남기는 칸 (hit은 게임이 계속 바꾸므로 뺌)
function snapshot(row, isJa) {
    var s = { type: row.type, theme: row.theme, mean: row.mean, flag: row.flag };
    if (isJa) s.headword = row.headword;
    return s;
}

/**
 * 주제 단어 추가. 없는 단어는 어인정으로 넣고, 있는 단어에는 주제를 덧붙인다.
 * @param {string} table kkutu_ko / kkutu_en / kkutu_ja
 * @param {Array} words 단어 문자열 배열. kkutu_ja는 parseWordList가 만든 { id, headword } 배열
 * @param {function} [onChange] DB를 바꿀 때마다 부름 (위 설명)
 * @returns {{inserted, overwritten, updated, skipped, rejected, error}} rejected = 숫자로 시작·끝나서 거부, error = DB 오류
 */
exports.addTopicWords = async function (client, table, theme, words, log, onChange) {
    var isJa = (table === 'kkutu_ja');
    var stats = { inserted: 0, overwritten: 0, updated: 0, skipped: 0, rejected: 0, error: 0 };

    for (var entry of words) {
        var word = isJa ? entry.id : entry;
        var headword = isJa ? entry.headword : entry;
        if (/^\d|\d$/.test(word)) {
            log("    ! 오류: '" + word + "' - 숫자로 시작하거나 끝나는 단어는 추가할 수 없습니다.");
            stats.rejected++;
            continue;
        }
        try {
            var res = await client.query(
                "SELECT _id, type, theme, mean, flag" + (isJa ? ", headword" : "") + " FROM " + table + " WHERE _id = $1", [word]
            );
            var change = null;

            if (res.rowCount === 0) {
                if (isJa) {
                    await client.query(
                        "INSERT INTO kkutu_ja (_id, headword, type, theme, mean, flag, hit) VALUES ($1, $2, 'INJEONG', $3, $4, 2, 0)",
                        [word, headword, theme, MEAN_ONE]
                    );
                } else {
                    await client.query(
                        "INSERT INTO " + table + " (_id, type, theme, mean, flag, hit) VALUES ($1, 'INJEONG', $2, $3, 2, 0)",
                        [word, theme, MEAN_ONE]
                    );
                }
                stats.inserted++;
                change = { action: 'inserted', before: null, after: snapshot({ type: 'INJEONG', theme: theme, mean: MEAN_ONE, flag: 2, headword: headword }, isJa) };
            } else {
                var row = res.rows[0];

                if (shouldOverwrite(row.mean, row.theme)) {
                    if (isJa) {
                        await client.query(
                            "UPDATE kkutu_ja SET headword = $1, type = $2, theme = $3, mean = $4, flag = $5 WHERE _id = $6",
                            [headword, 'INJEONG', theme, MEAN_ONE, 2, word]
                        );
                    } else {
                        await client.query(
                            "UPDATE " + table + " SET type = $1, theme = $2, mean = $3, flag = $4 WHERE _id = $5",
                            ['INJEONG', theme, MEAN_ONE, 2, word]
                        );
                    }
                    stats.overwritten++;
                    change = { action: 'overwritten', before: snapshot(row, isJa), after: snapshot({ type: 'INJEONG', theme: theme, mean: MEAN_ONE, flag: 2, headword: headword }, isJa) };
                } else {
                    var existingTheme = row.theme || "";
                    var existingThemes = existingTheme ? existingTheme.split(',') : [];

                    if (existingThemes.includes(theme)) {
                        stats.skipped++;
                    } else {
                        var newTheme = existingTheme ? existingTheme + "," + theme : theme;
                        var newType = row.type ? row.type + ",INJEONG" : "INJEONG";
                        var newN = existingThemes.length + 1;
                        var baseMean = (row.mean && !/^＂\d+＂/.test(row.mean)) ? "＂1＂" + row.mean : (row.mean || "");
                        var newMean = baseMean ? baseMean + " ＂" + newN + "＂" : "＂" + newN + "＂";

                        await client.query(
                            "UPDATE " + table + " SET type = $1, theme = $2, mean = $3 WHERE _id = $4",
                            [newType, newTheme, newMean, word]
                        );
                        stats.updated++;
                        change = { action: 'updated', before: snapshot(row, isJa), after: snapshot({ type: newType, theme: newTheme, mean: newMean, flag: row.flag, headword: row.headword }, isJa) };
                    }
                }
            }
            if (change && onChange) {
                change.word = word;
                await onChange(change);
            }
        } catch (err) {
            log("    ! Error processing word '" + word + "': " + err.message, true);
            stats.error++;
        }
    }
    return stats;
};

/**
 * 특수 단어(TPW) 추가. kkutu_ko에 없는 단어만 type -1, theme TPW, 어인정으로 넣는다.
 * @param {function} [onChange] 넣을 때마다 부름 (action은 늘 inserted)
 * @returns {{inserted, skipped, rejected, error}}
 */
exports.addSpecialWords = async function (client, words, log, onChange) {
    var stats = { inserted: 0, skipped: 0, rejected: 0, error: 0 };

    // 중복 제거
    words = words.filter(function (w, i, arr) { return arr.indexOf(w) === i; });

    for (var word of words) {
        if (/^\d|\d$/.test(word)) {
            log("  [ERR] '" + word + "' - 숫자로 시작하거나 끝나는 단어는 추가할 수 없습니다.");
            stats.rejected++;
            continue;
        }
        try {
            var res = await client.query(
                "SELECT _id FROM kkutu_ko WHERE _id = $1", [word]
            );

            if (res.rowCount > 0) {
                log("  [SKIP] '" + word + "' - 이미 존재함");
                stats.skipped++;
            } else {
                await client.query(
                    "INSERT INTO kkutu_ko (_id, type, theme, mean, flag, hit) VALUES ($1, $2, $3, $4, $5, 0)",
                    [word, '-1', 'TPW', MEAN_ONE, 2]
                );
                log("  [INSERT] '" + word + "'");
                stats.inserted++;
                if (onChange) await onChange({ word: word, action: 'inserted', before: null, after: { type: '-1', theme: 'TPW', mean: MEAN_ONE, flag: 2 } });
            }
        } catch (err) {
            log("  [ERR] '" + word + "': " + err.message, true);
            stats.error++;
        }
    }
    return stats;
};

// 테마가 'KPT' 단독이 아닌 모든 단어에 대해 hit 최소값(100) 보정. DB 오류가 있었으면 false
exports.applyMinimumHit = async function (client, log) {
    var ok = true;
    for (var table of ['kkutu_ko', 'kkutu_en', 'kkutu_ja']) {
        try {
            var res = await client.query(
                "UPDATE " + table + " SET hit = 100 WHERE theme IS DISTINCT FROM 'KPT' AND hit < 100"
            );
            log("\n[" + table + "] hit < 100 보정 (테마가 'KPT' 단독인 경우 제외): " + res.rowCount + "건 -> 100");
        } catch (e) {
            log("  hit 보정 중 오류 (" + table + "): " + e.message, true);
            ok = false;
        }
    }
    return ok;
};
