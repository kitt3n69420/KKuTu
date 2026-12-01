/*
 * add_tpw.js
 *
 * TPW 주제 단어를 kkutu_ko 테이블에 추가합니다.
 *   - type: -1
 *   - mean: "＂1＂" (\uFF021\uFF02)
 *   - theme: TPW
 *   - flag: 2 (어인정)
 *
 * 이미 존재하는 단어는 추가하지 않습니다.
 *
 * Usage: node add_tpw.js <단어1> <단어2> ...
 *   또는: 같은 디렉토리에 tpw_words.txt 파일을 두고 실행 (한 줄에 한 단어, 또는 쉼표 구분)
 */

var fs = require('fs');
var path = require('path');

module.paths.push(path.join(__dirname, '../Server/lib/node_modules'));
module.paths.push(path.join(__dirname, '../Server/node_modules'));

var pg;
try {
    pg = require('pg');
} catch (e) {
    console.error("Error: 'pg' module not found.");
    process.exit(1);
}

var GLOBAL;
try {
    GLOBAL = require('../Server/lib/sub/global.json');
} catch (e) {
    console.error("Error loading global.json:", e.message);
    process.exit(1);
}

var config = {
    user: GLOBAL.PG_USER || 'postgres',
    password: GLOBAL.PG_PASSWORD,
    host: GLOBAL.PG_HOST || 'localhost',
    port: GLOBAL.PG_PORT || 5432,
    database: GLOBAL.PG_DATABASE || 'kkutu'
};

// 단어를 넣는 규칙(type -1, theme TPW, 어인정)은 관리 페이지 일괄 추가와 같이 쓴다 (Server/lib/sub/word-adder.js)
var WordAdder = require('../Server/lib/sub/word-adder.js');
function log(line, isError) {
    (isError ? console.error : console.log)(line);
}

function getWordsFromArgs() {
    // 커맨드라인 인자에서 단어 수집
    var args = process.argv.slice(2);
    if (args.length > 0) {
        return args.map(function (w) { return w.trim(); }).filter(Boolean);
    }

    // tpw_words.txt 파일 시도
    var txtPath = path.join(__dirname, 'tpw_words.txt');
    if (fs.existsSync(txtPath)) {
        console.log("tpw_words.txt 파일에서 단어를 읽습니다...");
        var content = fs.readFileSync(txtPath, 'utf8');
        var words = [];
        content.split(/\r?\n/).forEach(function (line) {
            line.split(',').forEach(function (w) {
                var trimmed = w.trim();
                if (trimmed) words.push(trimmed);
            });
        });
        return words;
    }

    return [];
}

async function main() {
    var words = getWordsFromArgs();

    if (words.length === 0) {
        console.log("Usage: node add_tpw.js <단어1> <단어2> ...");
        console.log("  또는: tpw_words.txt 파일을 tools 폴더에 두고 실행");
        process.exit(0);
    }

    // 중복 제거
    words = words.filter(function (w, i, arr) { return arr.indexOf(w) === i; });
    console.log("추가할 TPW 단어: " + words.length + "개");

    var pool = new pg.Pool(config);
    var client;
    try {
        client = await pool.connect();

        var stats = await WordAdder.addSpecialWords(client, words, log);
        if (stats.error) process.exitCode = 1; // DB 오류는 실패로 끝내서 prestart.js가 반영됨으로 기록하지 않게 함

        console.log("\n=== 완료 ===");
        console.log("추가: " + stats.inserted + ", 스킵(이미 존재): " + stats.skipped + ", 오류: " + (stats.rejected + stats.error));

    } catch (e) {
        console.error("DB 오류:", e.message);
        process.exitCode = 1;
    } finally {
        if (client) client.release();
        await pool.end();
    }
}

main().catch(function (e) { console.error(e); process.exitCode = 1; });
