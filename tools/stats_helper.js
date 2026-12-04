var DB = require('../Server/lib/Web/db');
var Const = require('../Server/lib/const');
var MissionTable = require('./build_mission_table');
var ClassicTable = require('./build_classic_table');
var SwapTable = require('./swap_table');

// 사용법: node stats_helper.js [stats|mission|classic] [ko] [en] [ja]  (종류를 생략하면 셋 다, 언어를 생략하면 모든 언어)
//   stats   kkutu_stats_ko / kkutu_stats_en
//   mission kkutu_mission_ko / _en / _ja   (레벨 5 봇: 단어대결/자유의 주제 x 미션 글자)
//   classic kkutu_classic_ko / _en         (레벨 5 봇: 끝말잇기 후보)
//   예) node stats_helper.js ko  -> kkutu_stats_ko, kkutu_mission_ko, kkutu_classic_ko 만 다시 만든다 (ja는 미션 표만 있음)
// 세 가지 모두 kkutu_ko / kkutu_en 을 한 번만 읽어서 만든다. 메모리가 모자라면 node --max-old-space-size=4096 로 실행.
var ALL_TARGETS = ['stats', 'mission', 'classic'];
var ALL_LANGS = ['ko', 'en', 'ja'];
var ARGS = process.argv.slice(2);
var TARGETS = ARGS.filter(function (a) { return ALL_TARGETS.indexOf(a) >= 0; });
var LANGS = ARGS.filter(function (a) { return ALL_LANGS.indexOf(a) >= 0; });
if (!TARGETS.length) TARGETS = ALL_TARGETS;
if (!LANGS.length) LANGS = ALL_LANGS;
var MAX_LEN = 80; // 통계에서 뺄 단어: 이보다 긴 단어
var KPT_MAX_LEN = 20; // 통계에서 뺄 단어: 주제에 KPT(국내 특허)가 있고 이보다 긴 단어
if (ARGS.some(function (a) { return ALL_TARGETS.indexOf(a) < 0 && ALL_LANGS.indexOf(a) < 0; })) {
    console.error("Usage: node stats_helper.js [stats|mission|classic] [ko] [en] [ja]");
    process.exit(1);
}

DB.ready = function () {
    console.log("Stats Helper: DB Ready. Starting population...");
    populateStats();
};

function populateStats() {
    var statsKo = {};
    var statsEn = {};
    var rowsByLang = {}; // mission/classic 테이블 생성에도 같은 단어 목록을 쓴다
    var langs = ['ko', 'en'].filter(function (lang) { return LANGS.indexOf(lang) >= 0; });
    var pending = langs.length;
    if (!pending) return finalize(); // ja만 다시 만들 때는 kkutu_ko / kkutu_en 을 읽지 않는다

    langs.forEach(function (lang) {
        console.log(`Fetching words from kkutu_${lang}...`);
        // 풀 기본 statement_timeout(8초)은 전체 단어를 읽기에 빠듯하므로 늘린다
        DB.kkutu[lang].find().limit(['_id', true], ['type', true], ['flag', true], ['hit', true], ['theme', true]).timeout(60000).on(function (words) {
            if (!words) {
                console.error(`No words found for ${lang} or DB error.`);
                if (--pending === 0) finalize();
                return;
            }
            rowsByLang[lang] = words;

            console.log(`Processing ${words.length} words for ${lang}...`);

            words.forEach(function (word) {
                var w = word._id;
                var flag = word.flag || 0;
                var type = word.type || "";

                // Exclude single character words
                if (w.length <= 1) return;
                if (w.length > MAX_LEN) return;
                if (lang === 'ko' && w.length > KPT_MAX_LEN && (word.theme || '').split(',').indexOf('KPT') >= 0) return;

                // Determine Word Properties
                var isInjeong = (flag & Const.KOR_FLAG.INJEONG) ? true : false;
                var isLoan = (flag & Const.KOR_FLAG.LOANWORD) ? true : false;
                var isStrict = (type.match(Const.KOR_STRICT) && flag < 4) ? true : false;
                var isGroup = (type.match(Const.KOR_GROUP)) ? true : false; // Check for valid parts of speech in Normal mode

                if (lang === 'ko') {
                    // Korean Logic
                    // No Dueum Law applied here (Raw Stats)
                    // Length Categories: 2 (>=2), 3 (>=3), 4 (>=4), All (>=2)
                    var startChar = w.charAt(0);
                    var endChar = w.charAt(w.length - 1);

                    var len = w.length;

                    if (!statsKo[startChar]) statsKo[startChar] = createEmptyStatsKo();
                    if (!statsKo[endChar]) statsKo[endChar] = createEmptyStatsKo();

                    for (var state = 0; state < 16; state++) {
                        var reqNoInjeong = (state & 1);
                        var reqStrict = (state & 2);
                        var reqNoLoan = (state & 4);
                        var reqAllpos = (state & 8);

                        var valid = true;
                        if (reqNoInjeong && isInjeong) valid = false;
                        if (reqAllpos) {
                            // allpos: 품사 제한 없음 (모든 단어 허용)
                        } else if (reqStrict) {
                            if (!isStrict) valid = false;
                        } else {
                            // Normal mode: Must match KOR_GROUP (Valid POS)
                            if (!isGroup) valid = false;
                        }
                        if (reqNoLoan && isLoan) valid = false;

                        if (valid) {
                            // Update Start Stats
                            statsKo[startChar].startall[state]++;
                            if (len === 2) statsKo[startChar].start2[state]++;
                            if (len === 3) statsKo[startChar].start3[state]++;
                            if (len === 4) statsKo[startChar].start4[state]++;
                            if (len >= 2 && len <= 8) statsKo[startChar].startshort[state]++;

                            // End Stats
                            statsKo[endChar].endall[state]++;
                            if (len === 2) statsKo[endChar].end2[state]++;
                            if (len === 3) statsKo[endChar].end3[state]++;
                            if (len === 4) statsKo[endChar].end4[state]++;
                            if (len >= 2 && len <= 8) statsKo[endChar].endshort[state]++;
                        }
                    }

                } else {
                    // English Logic
                    // User Request: Only words with length >= 4
                    // Store 1~3 char n-grams (prefixes)
                    // 16 Columns (Start counts only, bit 3 = allpos reserved for EN future use)

                    if (w.indexOf(' ') >= 0) return;

                    if (w.length >= 4) {
                        var prefixes = [];
                        if (w.length >= 1) prefixes.push(w.substring(0, 1));
                        if (w.length >= 2) prefixes.push(w.substring(0, 2));
                        if (w.length >= 3) prefixes.push(w.substring(0, 3));

                        prefixes.forEach(function (pre) {
                            if (!statsEn[pre]) statsEn[pre] = createEmptyStatsEn();

                            for (var state = 0; state < 16; state++) {
                                var reqNoInjeong = (state & 1);
                                var reqStrict = (state & 2);
                                var reqNoLoan = (state & 4);

                                var valid = true;
                                if (reqNoInjeong && isInjeong) valid = false;
                                if (reqStrict && !isStrict) valid = false;
                                if (reqNoLoan && isLoan) valid = false;

                                if (valid) {
                                    statsEn[pre].count[state]++;
                                }
                            }
                        });
                    }
                }
            });

            if (--pending === 0) finalize();
        }, null, function (err) {
            // 읽기 오류면 DB 래퍼가 위 콜백을 부르지 않아 멈추므로 여기서 실패로 끝낸다
            console.error(`Failed to read kkutu_${lang}:`, err);
            process.exit(1);
        });
    });

    function finalize() {
        console.log("Aggregation done. Writing to DB...");
        var chain = Promise.resolve();
        if (TARGETS.indexOf('stats') >= 0) {
            if (LANGS.indexOf('ko') >= 0) chain = chain.then(function () { return saveStatsKo(statsKo); });
            if (LANGS.indexOf('en') >= 0) chain = chain.then(function () { return saveStatsEn(statsEn); });
        }
        if (TARGETS.indexOf('mission') >= 0) {
            chain = chain.then(function () { return buildMissionTables(rowsByLang); });
        }
        if (TARGETS.indexOf('classic') >= 0) {
            chain = chain.then(function () { return buildClassicTables(rowsByLang, statsKo, statsEn); });
        }
        chain.then(function () {
            console.log("\nAll Done!");
            process.exit(0);
        }).catch(function (err) {
            console.error("\nFailed:", err);
            process.exit(1);
        });
    }
}

// 레벨 5 봇용 주제 x 미션 글자 테이블 (한국어/영어는 위에서 읽은 단어, 일본어는 여기서 따로 읽는다)
function buildMissionTables(rowsByLang) {
    var chain = Promise.resolve();
    ['ko', 'en'].forEach(function (lang) {
        if (LANGS.indexOf(lang) < 0) return;
        chain = chain.then(function () {
            console.log("\n[mission:" + lang + "] Building...");
            return MissionTable.save(DB, lang, MissionTable.toRows(MissionTable.build(rowsByLang[lang] || [], lang)));
        });
    });
    if (LANGS.indexOf('ja') < 0) return chain;
    return chain.then(function () {
        return new Promise(function (resolve, reject) {
            console.log("\n[mission:ja] Fetching kkutu_ja...");
            DB.kkutu['ja'].find().limit(['_id', true], ['theme', true], ['flag', true], ['hit', true]).timeout(60000).on(function (rows) {
                if (!rows) return reject(new Error("No words found or DB error for ja"));
                MissionTable.save(DB, 'ja', MissionTable.toRows(MissionTable.build(rows, 'ja'))).then(resolve, reject);
            }, null, reject);
        });
    });
}

// 레벨 5 봇용 끝말잇기 후보 테이블. 한방/공격 판정에 쓰는 통계는 DB를 다시 읽지 않고 방금 집계한 값을 쓴다.
function buildClassicTables(rowsByLang, statsKo, statsEn) {
    var chain = Promise.resolve();
    [['ko', statsKo], ['en', statsEn]].forEach(function (pair) {
        if (LANGS.indexOf(pair[0]) < 0) return;
        chain = chain.then(function () {
            var lang = pair[0];
            var stats = new Map();
            Object.keys(pair[1]).forEach(function (ch) { stats.set(ch, flattenStats(lang, pair[1][ch])); });
            console.log("\n[classic:" + lang + "] Building...");
            var out = ClassicTable.build(rowsByLang[lang] || [], lang, stats);
            console.log("[classic:" + lang + "] Built " + out.length + " rows. Writing to DB...");
            return ClassicTable.save(DB, lang, out);
        });
    });
    return chain;
}

// createEmptyStatsKo/En 의 배열 구조를 DB 컬럼 이름(start2_0, count_0 ...)으로 펼친다
function flattenStats(lang, d) {
    var doc = {};
    for (var i = 0; i < 16; i++) {
        if (lang === 'ko') {
            ['start2', 'start3', 'start4', 'startshort', 'startall', 'end2', 'end3', 'end4', 'endshort', 'endall'].forEach(function (k) {
                doc[k + '_' + i] = d[k][i];
            });
        } else {
            doc['count_' + i] = d.count[i];
        }
    }
    return doc;
}

function createEmptyStatsKo() {
    return {
        start2: new Array(16).fill(0),
        start3: new Array(16).fill(0),
        start4: new Array(16).fill(0),
        startshort: new Array(16).fill(0),
        startall: new Array(16).fill(0),
        end2: new Array(16).fill(0),
        end3: new Array(16).fill(0),
        end4: new Array(16).fill(0),
        endshort: new Array(16).fill(0),
        endall: new Array(16).fill(0)
    };
}

function createEmptyStatsEn() {
    return {
        count: new Array(16).fill(0)
    };
}

function saveStatsKo(stats) {
    return new Promise(function (resolveMain, rejectMain) {
        var keys = Object.keys(stats);
        var total = keys.length;
        var current = 0;
        var table = SwapTable.newName("kkutu_stats_ko"); // 여기에 다 넣은 뒤 원래 표와 바꿔치기한다
        var target = new DB.kkutu_stats_ko.constructor(table); // 같은 DB 풀을 쓰는 표 객체
        var failed = 0;

        // Generate Columns String (16 states: bit0=noInjeong, bit1=strict, bit2=noLoan, bit3=allpos)
        var cols = [];
        for (let i = 0; i < 16; i++) {
            cols.push(`start2_${i} INTEGER DEFAULT 0`);
            cols.push(`start3_${i} INTEGER DEFAULT 0`);
            cols.push(`start4_${i} INTEGER DEFAULT 0`);
            cols.push(`startshort_${i} INTEGER DEFAULT 0`);
            cols.push(`startall_${i} INTEGER DEFAULT 0`);
            cols.push(`end2_${i} INTEGER DEFAULT 0`);
            cols.push(`end3_${i} INTEGER DEFAULT 0`);
            cols.push(`end4_${i} INTEGER DEFAULT 0`);
            cols.push(`endshort_${i} INTEGER DEFAULT 0`);
            cols.push(`endall_${i} INTEGER DEFAULT 0`);
        }

        // 지난번에 만들다 남은 표가 있으면 지운다
        DB.kkutu_stats_ko.direct("DROP TABLE IF EXISTS " + table, function (err) {
            if (err && err.code) { // Ignore error if table doesn't exist? But IF EXISTS should handle it.
                // Just log
                console.log("Notice during DROP TABLE:", err);
            }

            var createTableQuery = `
                CREATE TABLE ${table} (
                    _id VARCHAR(10) PRIMARY KEY,
                    ${cols.join(', ')}
                );
            `;

            // Direct query to create table
            DB.kkutu_stats_ko.direct(createTableQuery, function (err, res) {
                if (err) {
                    console.error("Failed to create table kkutu_stats_ko:", err);
                    process.exit(1);
                }

                console.log("Table " + table + " created. Inserting data...");
                if (total === 0) {
                    swapStatsTable("kkutu_stats_ko", failed, resolveMain, rejectMain);
                    return;
                }

                function processBatch(startIndex) {
                    if (startIndex >= total) {
                        console.log("\nKO Stats Saved.");
                        swapStatsTable("kkutu_stats_ko", failed, resolveMain, rejectMain);
                        return;
                    }
                    var batchEnd = Math.min(startIndex + 15, total);
                    var batchPromises = [];
                    for (let index = startIndex; index < batchEnd; index++) {
                        batchPromises.push(new Promise(function (resolve, reject) {
                            var key = keys[index];
                            var d = stats[key];
                            var data = { _id: key };

                            for (let i = 0; i < 16; i++) {
                                data[`start2_${i}`] = d.start2[i];
                                data[`start3_${i}`] = d.start3[i];
                                data[`start4_${i}`] = d.start4[i];
                                data[`startshort_${i}`] = d.startshort[i];
                                data[`startall_${i}`] = d.startall[i];
                                data[`end2_${i}`] = d.end2[i];
                                data[`end3_${i}`] = d.end3[i];
                                data[`end4_${i}`] = d.end4[i];
                                data[`endshort_${i}`] = d.endshort[i];
                                data[`endall_${i}`] = d.endall[i];
                            }

                            target.upsert(['_id', key]).set(data).on(function (res) {
                                process.stdout.write(`\r[KO] Progress: ${++current}/${total}`);
                                resolve();
                            }, null, function (err) {
                                console.error(`\nError saving ${key}:`, err);
                                failed++;
                                resolve();
                            });
                        }));
                    }
                    Promise.all(batchPromises).then(function () {
                        processBatch(batchEnd);
                    });
                }
                processBatch(0);
            });
        });
    });
}

// 다 넣은 "<표>_new"를 원래 표와 바꿔치기한다. 한 행이라도 못 넣었으면 바꾸지 않고 실패로 끝낸다 (원래 표 유지)
function swapStatsTable(name, failed, resolve, reject) {
    if (failed) return reject(new Error(name + ": " + failed + " rows failed to save, keeping the old table"));
    DB[name].direct(SwapTable.swapSql(name), function (err) {
        if (err) reject(err); else resolve();
    });
}

function saveStatsEn(stats) {
    return new Promise(function (resolveMain, rejectMain) {
        var keys = Object.keys(stats);
        var total = keys.length;
        var current = 0;
        var table = SwapTable.newName("kkutu_stats_en"); // 여기에 다 넣은 뒤 원래 표와 바꿔치기한다
        var target = new DB.kkutu_stats_en.constructor(table); // 같은 DB 풀을 쓰는 표 객체
        var failed = 0;

        var cols = [];
        for (let i = 0; i < 16; i++) {
            cols.push(`count_${i} INTEGER DEFAULT 0`);
        }

        // 지난번에 만들다 남은 표가 있으면 지운다
        var createTableQuery = `
            DROP TABLE IF EXISTS ${table};
            CREATE TABLE ${table} (
                _id VARCHAR(10) PRIMARY KEY,
                ${cols.join(', ')}
            );
        `;

        DB.kkutu_stats_en.direct(createTableQuery, function (err, res) {
            if (err) {
                console.error("Failed to create table kkutu_stats_en:", err);
                process.exit(1);
            }

            console.log("Table " + table + " created. Inserting data...");
            if (total === 0) {
                swapStatsTable("kkutu_stats_en", failed, resolveMain, rejectMain);
                return;
            }

            function processBatch(startIndex) {
                if (startIndex >= total) {
                    console.log("\nEN Stats Saved.");
                    swapStatsTable("kkutu_stats_en", failed, resolveMain, rejectMain);
                    return;
                }
                var batchEnd = Math.min(startIndex + 15, total);
                var batchPromises = [];
                for (let index = startIndex; index < batchEnd; index++) {
                    batchPromises.push(new Promise(function (resolve, reject) {
                        var key = keys[index];
                        var d = stats[key];
                        var data = { _id: key };

                        for (let i = 0; i < 16; i++) {
                            data[`count_${i}`] = d.count[i];
                        }

                        target.upsert(['_id', key]).set(data).on(function (res) {
                            process.stdout.write(`\r[EN] Progress: ${++current}/${total}`);
                            resolve();
                        }, null, function (err) {
                            console.error(`\nError saving ${key}:`, err);
                            failed++;
                            resolve();
                        });
                    }));
                }
                Promise.all(batchPromises).then(function () {
                    processBatch(batchEnd);
                });
            }
            processBatch(0);
        });
    });
}
