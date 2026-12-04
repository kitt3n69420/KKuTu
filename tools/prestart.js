/*
 * 서버를 켤 때 게임 서버보다 먼저 하는 준비 작업
 * Server/runner.js가 웹 서버를 띄운 뒤 이 스크립트를 실행하고, 끝나면(실패해도) 게임 서버를 띄운다.
 *
 *   1. Server/lib에서 grunt (클라이언트 스크립트 빌드)
 *   2. tools/ 폴더에서 아직 DB에 반영하지 않은 파일 반영
 *        주제 단어: 이름 앞 3글자가 주제 코드인 .txt/.tsv  -> add_multi.js
 *        특수 단어: tpw_words.txt                         -> add_tpw.js
 *        퀴즈:      이름 앞 4글자가 퀴즈 주제인 .tsv        -> add_quiz_multi.js
 *      DB 표 tools_applied에 파일마다 마지막으로 반영한 내용의 해시를 남기고, 지금 내용이 그것과 같으면 다시 반영하지 않는다.
 *      이름이 같아도 내용이 바뀌면(예전 버전으로 되돌린 경우도) 다시 반영한다(세 스크립트 모두 이미 있는 단어·문제는 건너뛰거나 갱신함).
 *      파일에서 지운 단어·문제는 DB에서 지우지 않는다.
 *      tools_applied 표가 없을 때(맨 처음)는 지금 있는 파일을 반영하지 않고 "이미 반영함"으로 기록만 한다.
 *   3. 단어 표(kkutu_ko/en/ja)나 표를 만드는 스크립트(stats_helper.js, build_*_table.js)가 마지막으로 통계를 만든 때와 달라졌으면 stats_helper.js로
 *      통계(kkutu_stats_*)와 봇용 표(kkutu_classic_*, kkutu_mission_*)를 다시 만든다.
 *      단어 표는 언어마다 따로 비교해서 바뀐 언어의 표만 다시 만든다 (ja는 미션 표만 있음). 스크립트가 바뀌면 모든 언어를 다시 만든다.
 *      hit(사용 횟수)는 게임 중에 계속 바뀌므로 비교에서 뺀다.
 *
 * 실패한 단계는 넘어가고 다음 단계를 한다. 실패한 파일은 기록하지 않으므로 다음에 켤 때 다시 시도한다.
 * 실패가 있으면 JLog.error로 알린다(디스코드 봇이 켜져 있으면 오류 채널로 감).
 * 마지막 실행 내용은 tools/prestart.log에 남는다.
 *
 * 직접 실행: node prestart.js          서버가 켤 때와 똑같이 실행
 *           node prestart.js --check  아무것도 바꾸지 않고 할 일만 보여 줌
 */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var childProcess = require('child_process');

module.paths.push(path.join(__dirname, '../Server/lib/node_modules'));
module.paths.push(path.join(__dirname, '../Server/node_modules'));

var pg = require('pg');
var GLOBAL = require('../Server/lib/sub/global.json');
var CONST = require('../Server/lib/const.js');
var JLog = require('../Server/lib/sub/jjlog');
var ErrorReport = require('../Server/lib/sub/error-report');
var resolveTopicFromFilename = require('./add_multi.js').resolveTopicFromFilename;

var CHECK = process.argv.indexOf('--check') >= 0;
var SERVER_LIB = path.join(__dirname, '../Server/lib');
var LOCK_KEY = 517001; // 준비 작업 두 개가 동시에 DB를 고치지 않게 잡는 pg advisory lock 번호
var QUIZ_TOPICS = CONST.QUIZ_TOPIC.concat(CONST.QUIZ_TOPIC_EN);
var KINDS = { // 반영 순서대로
    topic: { label: '주제 단어', script: 'add_multi.js' },
    special: { label: '특수 단어', script: 'add_tpw.js' }, // add_tpw.js는 인자가 없으면 tpw_words.txt를 읽음
    quiz: { label: '퀴즈', script: 'add_quiz_multi.js' }
};
var KIND_ORDER = Object.keys(KINDS);
var STATS_LANGS = ['ko', 'en', 'ja'];
var STATS_KEY = '#words:'; // + 언어. tools_applied에서 "이 언어의 단어 상태로 통계를 만들었음"을 나타내는 행의 file 값

var logFd = CHECK ? null : fs.openSync(path.join(__dirname, 'prestart.log'), 'w');
var failures = [];

function writeLog(text) {
    if (logFd !== null) fs.writeSync(logFd, text);
}
function log(text) {
    var line = '[prestart] ' + text;
    console.log(line);
    writeLog(new Date().toLocaleString() + ' ' + line + '\n');
}
function fail(text) {
    failures.push(text);
    console.error('[prestart] 실패: ' + text);
    writeLog(new Date().toLocaleString() + ' [prestart] 실패: ' + text + '\n');
}
function since(t0) {
    return Math.round((Date.now() - t0) / 1000) + '초';
}
function sha256(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}

function killTree(child) {
    if (process.platform === 'win32') childProcess.spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
    else child.kill('SIGKILL');
}

// 자식 프로세스 출력을 줄 단위로 넘긴다. stats_helper.js는 SQL 전체(줄 하나가 수십 KB)와 "\r진행률"을 찍으므로
// \r로 덮어쓰는 줄은 마지막 상태만, 긴 줄은 앞부분만 넘긴다 (Electron 창과 prestart.log가 넘치지 않게).
function lineForwarder(stream) {
    var buf = '';
    function squeeze(s) {
        var cr = s.lastIndexOf('\r', s.length - 2); // 끝의 \r은 \r\n이 잘려 들어온 것일 수 있어 남김
        if (cr >= 0) s = s.slice(cr + 1);
        return s.length > 2000 ? s.slice(0, 2000) : s;
    }
    function emit(line) {
        line = squeeze(line);
        if (!line.trim()) return;
        if (line.length > 300) line = line.slice(0, 300) + ' …';
        stream.write(line + '\n');
        writeLog(line + '\n');
    }
    return {
        write: function (text) {
            var lines = (buf + text).split(/\r?\n/);
            buf = squeeze(lines.pop());
            lines.forEach(emit);
        },
        end: function () {
            emit(buf);
            buf = '';
        }
    };
}

// node로 스크립트를 실행하고 종료 코드를 돌려준다
function run(label, args, cwd, timeoutMin) {
    return new Promise(function (resolve) {
        var t0 = Date.now();
        var finished = false;
        log('▶ ' + label);
        var child = childProcess.spawn(process.execPath, args, { cwd: cwd });
        var timer = setTimeout(function () {
            log('  ' + timeoutMin + '분이 지나도 끝나지 않아 중지합니다');
            killTree(child);
        }, timeoutMin * 60000);

        var out = lineForwarder(process.stdout);
        var err = lineForwarder(process.stderr);
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', out.write);
        child.stderr.on('data', err.write);

        function done(code) {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            out.end();
            err.end();
            log('  ' + (code === 0 ? '끝' : '실패 (code ' + code + ')') + ', ' + since(t0));
            resolve(code);
        }
        child.on('error', function (err) {
            log('  실행 못 함: ' + err.message);
            done(-1);
        });
        child.on('close', function (code) {
            done(code === null ? -1 : code);
        });
    });
}

// tools/ 파일이 어떤 종류인지. 해당 없으면 null
function classify(file) {
    var ext = path.extname(file).toLowerCase();
    if (file === 'tpw_words.txt') return 'special';
    if (ext === '.tsv' && QUIZ_TOPICS.indexOf(file.substring(0, 4).toUpperCase()) >= 0) return 'quiz';
    if ((ext === '.txt' || ext === '.tsv') && resolveTopicFromFilename(file).topic) return 'topic';
    return null;
}

// 언어 -> 그 언어 단어 표 내용(hit 제외)과 표를 만드는 스크립트 내용의 지문. 단어 쪽은 순서와 상관없는 해시 합이라 정렬 없이 빨리 계산된다.
async function wordsFingerprints(client) {
    var scripts = ['stats_helper.js', 'build_mission_table.js', 'build_classic_table.js'].map(function (file) {
        return file + ':' + sha256(fs.readFileSync(path.join(__dirname, file)));
    }).join('\n');
    var fps = {};
    for (var lang of STATS_LANGS) {
        var table = 'kkutu_' + lang;
        var r = await client.query(
            "SELECT count(*) AS n, sum(hashtextextended(_id || chr(9) || coalesce(type, '') || chr(9) || coalesce(flag::text, '') || chr(9) || coalesce(theme, ''), 0)::numeric) AS h FROM " + table
        );
        fps[lang] = sha256(scripts + '\n' + table + ':' + r.rows[0].n + ':' + r.rows[0].h);
    }
    return fps;
}

// 파일마다 한 줄: 마지막으로 반영한 내용의 해시로 덮어쓴다
function record(client, file, hash, kind, result) {
    return client.query(
        "INSERT INTO tools_applied (file, sha256, kind, result) VALUES ($1, $2, $3, $4) " +
        "ON CONFLICT (file) DO UPDATE SET sha256 = EXCLUDED.sha256, kind = EXCLUDED.kind, result = EXCLUDED.result, applied_at = now()",
        [file, hash, kind, result]
    );
}

async function applyToolFiles(client) {
    var firstRun = !(await client.query("SELECT to_regclass('tools_applied') AS t")).rows[0].t;
    var applied = new Map(); // 파일 이름 -> 마지막으로 반영한 내용의 해시

    if (firstRun) {
        if (!CHECK) {
            await client.query(
                "CREATE TABLE IF NOT EXISTS tools_applied (" +
                "file TEXT PRIMARY KEY, sha256 CHAR(64) NOT NULL, kind TEXT NOT NULL, result TEXT NOT NULL, " +
                "applied_at TIMESTAMPTZ NOT NULL DEFAULT now())"
            );
        }
    } else {
        (await client.query("SELECT file, sha256 FROM tools_applied")).rows.forEach(function (row) {
            applied.set(row.file, row.sha256);
        });
    }

    var todo = [];
    var ignored = [];
    fs.readdirSync(__dirname).forEach(function (file) {
        var full = path.join(__dirname, file);
        if (!fs.statSync(full).isFile()) return;
        var kind = classify(file);
        if (!kind) {
            if (/\.(txt|tsv)$/i.test(file)) ignored.push(file);
            return;
        }
        var hash = sha256(fs.readFileSync(full));
        if (applied.get(file) !== hash) todo.push({ file: file, hash: hash, kind: kind, changed: applied.has(file) });
    });
    todo.sort(function (a, b) {
        return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.file < b.file ? -1 : 1);
    });

    if (ignored.length) log('규칙에 맞지 않아 반영하지 않는 파일: ' + ignored.join(', '));

    if (firstRun) {
        log('처음 실행이라 tools_applied 표를 ' + (CHECK ? '만들고' : '만들었고') + ', 지금 있는 파일 ' + todo.length + '개는 반영하지 않고 "이미 반영함"으로 기록만 ' + (CHECK ? '합니다' : '했습니다'));
        for (var b of todo) {
            log('  - [' + KINDS[b.kind].label + '] ' + b.file);
            if (!CHECK) await record(client, b.file, b.hash, b.kind, 'baseline');
        }
        return;
    }

    if (!todo.length) {
        log('새로 반영할 파일 없음');
        return;
    }

    for (var t of todo) {
        var label = '[' + KINDS[t.kind].label + '] ' + t.file + (t.changed ? ' (내용 바뀜, 다시 반영)' : '');
        if (CHECK) {
            log('반영할 파일: ' + label);
            continue;
        }
        var args = [path.join(__dirname, KINDS[t.kind].script)];
        if (t.kind !== 'special') args.push(t.file);
        var code = await run('DB 반영 ' + label, args, __dirname, 30);
        if (code === 0) await record(client, t.file, t.hash, t.kind, 'applied');
        else fail(label + ' 반영 중 오류 (code ' + code + '). 기록하지 않았으니 다음에 켤 때 다시 시도합니다');
    }
}

async function rebuildStatsIfWordsChanged(client) {
    var t0 = Date.now();
    var fps = await wordsFingerprints(client);
    var hasTable = !!(await client.query("SELECT to_regclass('tools_applied') AS t")).rows[0].t;
    var built = new Map(); // file -> 마지막으로 표를 만든 지문
    if (hasTable) {
        (await client.query(
            "SELECT file, sha256 FROM tools_applied WHERE file = ANY($1)", [STATS_LANGS.map(function (lang) { return STATS_KEY + lang; })]
        )).rows.forEach(function (row) { built.set(row.file, row.sha256); });
    }
    var langs = STATS_LANGS.filter(function (lang) { return built.get(STATS_KEY + lang) !== fps[lang]; });

    if (!langs.length) {
        log('단어와 표를 만드는 스크립트가 바뀌지 않아 통계·봇용 표는 그대로 둡니다 (확인 ' + since(t0) + ')');
        return;
    }
    if (CHECK) {
        log('단어나 표를 만드는 스크립트가 바뀌었거나 아직 기록이 없어 통계·봇용 표를 다시 만들 예정입니다 (stats_helper.js ' + langs.join(' ') + ')');
        return;
    }
    var code = await run('통계·봇용 표 다시 만들기 (stats_helper.js ' + langs.join(' ') + ', 오래 걸림)',
        ['--max-old-space-size=4096', path.join(__dirname, 'stats_helper.js')].concat(langs), __dirname, 90);
    if (code === 0) {
        for (var lang of langs) await record(client, STATS_KEY + lang, fps[lang], 'stats', 'rebuilt');
        await client.query("DELETE FROM tools_applied WHERE file = '#words'"); // 언어를 나누기 전에 쓰던 행
    } else fail('통계·봇용 표 다시 만들기 실패 (code ' + code + '). 다음에 켤 때 다시 시도합니다');
}

async function main() {
    var t0 = Date.now();
    log('준비 작업 시작' + (CHECK ? ' (--check: 아무것도 바꾸지 않고 할 일만 보여 줌)' : ''));

    if (CHECK) log('grunt 빌드는 실제로 켤 때만 합니다');
    else if (await run('grunt 빌드 (Server/lib)', [path.join(SERVER_LIB, 'node_modules/grunt/bin/grunt')], SERVER_LIB, 10) !== 0) {
        fail('grunt 빌드 실패. 클라이언트 스크립트가 예전 것일 수 있습니다');
    }

    var client = new pg.Client({
        user: GLOBAL.PG_USER || 'postgres',
        password: GLOBAL.PG_PASSWORD,
        host: GLOBAL.PG_HOST || 'localhost',
        port: GLOBAL.PG_PORT || 5432,
        database: GLOBAL.PG_DATABASE || 'kkutu',
        connectionTimeoutMillis: 15000
    });
    try {
        await client.connect();
    } catch (e) {
        fail('DB 접속 실패: ' + e.message + '. tools 반영과 통계 확인을 건너뜁니다');
        return finish(t0);
    }
    try {
        if (!CHECK && !(await client.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK_KEY])).rows[0].ok) {
            fail('다른 준비 작업(prestart.js)이 이미 DB를 고치는 중이라 tools 반영과 통계 확인을 건너뜁니다');
        } else {
            try {
                await applyToolFiles(client);
            } catch (e) {
                fail('tools 파일 반영 중 오류: ' + e.message);
            }
            try {
                await rebuildStatsIfWordsChanged(client);
            } catch (e) {
                fail('통계 확인 중 오류: ' + e.message);
            }
        }
    } finally {
        await client.end().catch(function () {});
    }
    return finish(t0);
}

async function finish(t0) {
    log('준비 작업 끝, ' + since(t0) + (failures.length ? ', 실패 ' + failures.length + '건' : ''));
    if (failures.length) {
        process.exitCode = 1;
        if (!CHECK) {
            JLog.error('[prestart] 서버 준비 작업에서 실패가 있었습니다. 게임 서버는 그대로 켭니다.\n' +
                failures.map(function (f) { return '- ' + f; }).join('\n'));
            await ErrorReport.flush(5000);
        }
    }
    if (logFd !== null) {
        fs.closeSync(logFd);
        logFd = null;
    }
}

main().catch(async function (e) {
    fail('예상하지 못한 오류: ' + (e && e.stack || e));
    await finish(Date.now());
});
