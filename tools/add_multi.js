/*
 * KKuTu Word Adder (Multi-file support: .txt + .tsv)
 *
 * Usage: node add_multi.js
 *
 * .txt 파일: 기존 방식 - 파일명 앞 3자리로 주제 결정, 나머지는 단어 목록
 * .tsv 파일: 파일명 앞 3자리로 주제 결정, TSV에서 단어 정보(품사, 플래그, 뜻 등) 추출
 *
 * 파일명 앞 3자리가 KO_THEME/EN_THEME/JA_THEME/KO_INJEONG/EN_INJEONG/JA_INJEONG에 매칭되면 해당 주제로 추가됩니다.
 * 예: 530_화학단어.txt -> 주제 530(화학), 190동물.tsv -> 주제 190(동물), j01경제.tsv -> 주제 j01(일본어 경제)
 *
 * 일본어(kkutu_ja)는 headword(표제어)와 _id(입력어, 히라가나 정규화)가 분리되어 있습니다.
 * .txt: 각 줄의 텍스트를 표제어로 넣고, jmdict_etl.js와 동일한 방식으로 히라가나 정규화한 값을 입력어로 사용합니다.
 * .tsv: 표제어는 TSV의 headword 컬럼에서 그대로 가져오고, input_word 컬럼이 비어 있으면 표제어를 정규화해 입력어를 채웁니다.
 */

var fs = require('fs');
var path = require('path');

module.paths.push(path.join(__dirname, '../Server/lib/node_modules'));
module.paths.push(path.join(__dirname, '../Server/node_modules'));

try {
    var pg = require('pg');
} catch (e) {
    console.error("Error: 'pg' module not found. Please ensure 'pg' is installed in Server/node_modules or Server/lib/node_modules.");
    process.exit(1);
}

var GLOBAL;

try {
    GLOBAL = require('../Server/lib/sub/global.json');
} catch (e) {
    console.error("Error loading global.json:", e.message);
    process.exit(1);
}

// 단어를 넣는 규칙(주제 판단·TSV 파싱 포함)은 관리 페이지 일괄 추가·파일 추가와 같이 쓴다
var WordAdder;
try {
    WordAdder = require('../Server/lib/sub/word-adder.js');
} catch (e) {
    console.error("Error loading word-adder.js:", e.message);
    process.exit(1);
}
function log(line, isError) {
    (isError ? console.error : console.log)(line);
}

// Database Configuration
var config = {
    user: GLOBAL.PG_USER || 'postgres',
    password: GLOBAL.PG_PASSWORD,
    host: GLOBAL.PG_HOST || 'localhost',
    port: GLOBAL.PG_PORT || 5432,
    database: GLOBAL.PG_DATABASE || 'kkutu'
};

var pool = new pg.Pool(config);

// =============================================
// Main
// =============================================
async function main() {
    console.log("=== KKuTu Multi-File Word Adder (txt + tsv) ===");
    console.log("Scanning directory for .txt / .tsv files...");

    // 파일 이름(tools 폴더 안)을 인자로 주면 그 파일만 처리 (prestart.js가 파일을 하나씩 넘김)
    var files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(__dirname).filter(function (file) {
        return file.endsWith('.txt') || file.endsWith('.tsv');
    });

    if (files.length === 0) {
        console.log("No .txt or .tsv files found.");
        pool.end();
        process.exit(0);
    }

    console.log("Found " + files.length + " file(s).");

    for (var file of files) {
        var ext = path.extname(file).toLowerCase();
        if (ext === '.tsv') {
            await processTsvFile(file);
        } else {
            await processTxtFile(file);
        }
    }

    await applyMinimumHit();

    console.log("\n=== All done ===");
    pool.end();
}

// =============================================
// 테마가 'KPT' 단독이 아닌 모든 단어에 대해 hit 최소값(100) 보정
// =============================================
async function applyMinimumHit() {
    var client;
    try {
        client = await pool.connect();
        await WordAdder.applyMinimumHit(client, log);
    } catch (e) {
        console.error("  hit 보정 중 오류:", e.message);
    } finally {
        if (client) client.release();
    }
}

// =============================================
// .txt 파일 처리 (파일명 앞 3자리로 주제 결정)
// =============================================
async function processTxtFile(filename) {
    console.log("\nProcessing [TXT] " + filename + "...");
    var filePath = path.join(__dirname, filename);
    var content = fs.readFileSync(filePath, 'utf8');
    var lines = content.split(/\r?\n/);

    if (lines.length === 0) {
        console.log("  [SKIP] File is empty.");
        return;
    }

    // 파일명 앞 3자리로 주제 결정
    var resolved = WordAdder.resolveTopicFromFilename(filename);

    if (!resolved.topic) {
        console.log("  [SKIP] Could not resolve topic from filename prefix '" + path.basename(filename).substring(0, 3) + "'.");
        return;
    }

    var tableName = resolved.tableName;
    var topic = resolved.topic;
    var lang = resolved.lang;

    console.log("  Topic: " + topic + " (" + lang + ") -> Table: " + tableName);

    // 모든 줄에서 단어 수집 (기존 첫 줄 주제 방식 제거)
    // 일본어(ja)는 원문을 표제어로 두고, 히라가나로 정규화한 값을 입력어(_id)로 사용 (jmdict_etl.js와 동일 정규화)
    var words = WordAdder.parseWordList(content, lang);

    if (words.length === 0) {
        console.log("  [SKIP] No words found in file.");
        return;
    }

    console.log("  Found " + words.length + " words. Updating DB...");
    await updateDatabaseSimple(tableName, topic, words);
}

// =============================================
// .tsv 파일 처리 (파일명 앞 3자리로 주제 결정 + TSV 파싱)
// =============================================
async function processTsvFile(filename) {
    console.log("\nProcessing [TSV] " + filename + "...");
    var filePath = path.join(__dirname, filename);
    var content = fs.readFileSync(filePath, 'utf8');
    var lines = content.split(/\r?\n/);

    if (lines.length === 0) {
        console.log("  [SKIP] File is empty.");
        return;
    }

    // 파일명 앞 3자리로 글로벌 주제 결정
    var resolved = WordAdder.resolveTopicFromFilename(filename);
    var globalTopic = resolved.topic; // null이면 TSV 내부 주제 사용
    var tableName = resolved.tableName || 'kkutu_ko';
    var lang = resolved.lang || 'ko';

    if (globalTopic) {
        console.log("  Global Topic (from filename): " + globalTopic + " (" + lang + ") -> Table: " + tableName);
    } else {
        console.log("  No global topic from filename. Using per-row theme from TSV.");
        console.log("  -> Table: " + tableName);
    }

    // TSV 파싱(같은 단어 집계, 일본어 입력어 정규화)은 관리 페이지 파일 추가와 같이 쓴다
    var parsed = WordAdder.parseTsvWords(content, lang, globalTopic, log);
    if (parsed.count === 0) {
        console.log("  [SKIP] No valid words found in TSV.");
        return;
    }

    console.log("  Parsed " + parsed.count + " unique words. Updating DB...");
    for (var group of parsed.groups) {
        await updateDatabaseSimple(tableName, group.theme, group.words);
    }
}

// =============================================
// DB 업데이트: .txt 단어 (기존 로직 + 덮어씌우기)
// =============================================
async function updateDatabaseSimple(table, theme, words) {
    var client;
    try {
        client = await pool.connect();

        var stats = await WordAdder.addTopicWords(client, table, theme, words, log);
        // DB 오류는 실패로 끝내서 prestart.js가 이 파일을 반영됨으로 기록하지 않게 함
        if (stats.error) process.exitCode = 1;

        console.log("  Stats: Inserted " + stats.inserted + ", Overwritten " + stats.overwritten +
            ", Updated " + stats.updated + ", Skipped " + stats.skipped + ", Errors " + (stats.rejected + stats.error));

    } catch (e) {
        console.error("  DB Connection Error:", e.message);
        process.exitCode = 1;
    } finally {
        if (client) client.release();
    }
}


if (require.main === module) {
    main().catch(function (e) { console.error(e); process.exitCode = 1; });
}

// prestart.js가 파일이 주제 단어 파일인지 같은 규칙으로 판단하도록 내보냄
module.exports = { resolveTopicFromFilename: WordAdder.resolveTopicFromFilename };
