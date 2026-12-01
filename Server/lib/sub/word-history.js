'use strict';

/**
 * 관리 페이지에서 단어를 넣은 기록과 되돌리기, 디스코드 단어 로그.
 *
 * 한 번의 추가(일괄 추가 단추, 파일 하나, 인정 신청 승인 한 번)가 묶음 하나(admin_word_batch)이고,
 * 단어 표를 바꾼 단어마다 바뀌기 전·후 값(admin_word_change)을 남긴다. 건너뛴 단어는 남기지 않는다.
 * 되돌릴 때는 지금 값이 그때 넣은 값 그대로일 때만 되돌리고, 그 뒤에 바뀐 단어는 건너뛴다.
 *
 * 함수들은 pg 클라이언트(client.query가 Promise를 돌려주는 것)를 받는다.
 */
const GLOBAL = require('./global.json');

const WORD_LOG_CHANNEL_ID = '1577323127082320124';
const MAX_CONTENT = 2000;
const ENABLED = !!(GLOBAL.BOT_ENABLED && GLOBAL.DISCORD_TOKEN);
// 되돌릴 때 비교·복원하는 칸 (hit은 게임이 계속 바꾸므로 뺌)
const COLUMNS = {
    kkutu_ko: ['type', 'theme', 'mean', 'flag'],
    kkutu_en: ['type', 'theme', 'mean', 'flag'],
    kkutu_ja: ['type', 'theme', 'mean', 'flag', 'headword']
};
const ACTION_NAME = { inserted: '새로 추가', overwritten: '덮어씀', updated: '주제 덧붙임' };

let tablesReady = null;
function ensureTables(client) {
    if (!tablesReady) {
        tablesReady = client.query(
            "CREATE TABLE IF NOT EXISTS admin_word_batch (" +
            "id SERIAL PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT now(), admin TEXT, source TEXT NOT NULL, lang TEXT NOT NULL, summary TEXT); " +
            "CREATE TABLE IF NOT EXISTS admin_word_change (" +
            "id SERIAL PRIMARY KEY, batch INTEGER NOT NULL REFERENCES admin_word_batch(id) ON DELETE CASCADE, " +
            "tbl TEXT NOT NULL, word TEXT NOT NULL, theme TEXT NOT NULL, action TEXT NOT NULL, " +
            "before JSONB, after JSONB NOT NULL, undone_at TIMESTAMPTZ, undo_note TEXT); " +
            "CREATE INDEX IF NOT EXISTS admin_word_change_batch ON admin_word_change (batch)"
        );
        tablesReady.catch(() => { tablesReady = null; });
    }
    return tablesReady;
}

// 관리자 표시 이름 (닉네임 + ID)
exports.adminName = function (profile) {
    if (!profile) return '?';
    const name = profile.title || profile.name;
    return name ? `${name} (${profile.id})` : String(profile.id);
};

/**
 * 묶음을 시작한다. record(table, theme, change)는 word-adder의 onChange에서 부른다.
 * @param {{admin: string, source: string, lang: string}} info
 */
exports.begin = async function (client, info) {
    await ensureTables(client);
    const id = (await client.query(
        "INSERT INTO admin_word_batch (admin, source, lang) VALUES ($1, $2, $3) RETURNING id",
        [info.admin, info.source, info.lang]
    )).rows[0].id;
    const batch = { id: id, info: info, changes: [] };
    batch.record = function (table, theme, change) {
        batch.changes.push({ word: change.word, theme: theme, action: change.action });
        return client.query(
            "INSERT INTO admin_word_change (batch, tbl, word, theme, action, before, after) VALUES ($1, $2, $3, $4, $5, $6, $7)",
            [id, table, change.word, theme, change.action, change.before && JSON.stringify(change.before), JSON.stringify(change.after)]
        );
    };
    return batch;
};

// 묶음을 끝내고 요약을 남긴 뒤, 바뀐 단어가 있으면 디스코드에 알린다
exports.finish = async function (client, batch, summary) {
    await client.query("UPDATE admin_word_batch SET summary = $2 WHERE id = $1", [batch.id, summary]);
    if (!batch.changes.length) return;
    const themes = new Set(batch.changes.map(c => c.theme));
    const groups = {};
    batch.changes.forEach(c => {
        (groups[c.action] = groups[c.action] || []).push(themes.size > 1 ? `${c.word}(${c.theme})` : c.word);
    });
    exports.notify(
        `📥 **단어 추가 #${batch.id}** · ${batch.info.source} · ${batch.info.lang} · ${batch.info.admin}\n${summary}`,
        Object.keys(ACTION_NAME).filter(a => groups[a]).map(a => `[${ACTION_NAME[a]} ${groups[a].length}] ${groups[a].join(', ')}`).join('\n')
    );
};

// 최근 묶음 목록 (남은 변경 = 아직 되돌리지 않은 단어 수)
exports.list = async function (client, limit) {
    await ensureTables(client);
    return (await client.query(
        "SELECT b.id, b.at, b.admin, b.source, b.lang, b.summary, " +
        "count(c.id)::int AS changes, count(c.id) FILTER (WHERE c.undone_at IS NULL)::int AS remaining " +
        "FROM admin_word_batch b LEFT JOIN admin_word_change c ON c.batch = b.id " +
        "GROUP BY b.id ORDER BY b.id DESC LIMIT $1", [limit]
    )).rows;
};

exports.get = async function (client, batchId) {
    await ensureTables(client);
    return (await client.query(
        "SELECT id, word, theme, action, undone_at, undo_note FROM admin_word_change WHERE batch = $1 ORDER BY id", [batchId]
    )).rows;
};

function same(a, b, cols) {
    const norm = v => (v === null || v === undefined) ? null : String(v);
    return cols.every(c => norm(a[c]) === norm(b[c]));
}

// 변경 하나 되돌리기. { ok, note }
async function undoOne(client, ch) {
    const cols = COLUMNS[ch.tbl];
    if (!cols) return { ok: false, note: '알 수 없는 표' };
    await client.query("BEGIN");
    try {
        const cur = (await client.query(
            "SELECT " + cols.join(", ") + " FROM " + ch.tbl + " WHERE _id = $1 FOR UPDATE", [ch.word]
        )).rows[0];
        let result;
        if (!cur) {
            // 새로 넣은 단어가 이미 없으면 되돌린 것과 같다
            result = ch.action === 'inserted' ? { ok: true, note: '이미 지워져 있었음' } : { ok: false, note: '그 뒤에 단어가 지워짐' };
        } else if (!same(cur, ch.after, cols)) {
            result = { ok: false, note: '그 뒤에 다시 바뀜' };
        } else if (ch.action === 'inserted') {
            await client.query("DELETE FROM " + ch.tbl + " WHERE _id = $1", [ch.word]);
            result = { ok: true, note: '지움' };
        } else {
            await client.query(
                "UPDATE " + ch.tbl + " SET " + cols.map((c, i) => c + " = $" + (i + 2)).join(", ") + " WHERE _id = $1",
                [ch.word].concat(cols.map(c => ch.before[c]))
            );
            result = { ok: true, note: '되돌림' };
        }
        if (result.ok) {
            await client.query("UPDATE admin_word_change SET undone_at = now(), undo_note = $2 WHERE id = $1", [ch.id, result.note]);
        }
        await client.query("COMMIT");
        return result;
    } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        return { ok: false, note: '오류: ' + e.message };
    }
}

/**
 * 묶음 전체(ids 없음) 또는 일부 단어(ids = admin_word_change.id 배열)를 나중에 바꾼 것부터 되돌린다.
 * @returns {{done: Array, skipped: Array}} 항목은 { id, word, theme, note }
 */
exports.undo = async function (client, batchId, ids, admin) {
    await ensureTables(client);
    const rows = (await client.query(
        "SELECT * FROM admin_word_change WHERE batch = $1 AND undone_at IS NULL" + (ids ? " AND id = ANY($2::int[])" : "") + " ORDER BY id DESC",
        ids ? [batchId, ids] : [batchId]
    )).rows;
    const done = [], skipped = [];
    for (const ch of rows) {
        const r = await undoOne(client, ch);
        (r.ok ? done : skipped).push({ id: ch.id, word: ch.word, theme: ch.theme, note: r.note });
    }
    if (done.length) { // 건너뛰기만 했으면 DB가 그대로라 알리지 않음
        exports.notify(
            `↩️ **단어 추가 #${batchId} 되돌림** · ${admin} · 되돌림 ${done.length}개` + (skipped.length ? `, 건너뜀 ${skipped.length}개` : ''),
            [done.length ? `[되돌림 ${done.length}] ${done.map(d => d.word).join(', ')}` : '',
             skipped.length ? `[건너뜀 ${skipped.length}] ${skipped.map(d => `${d.word}(${d.note})`).join(', ')}` : '']
                .filter(Boolean).join('\n')
        );
    }
    return { done: done, skipped: skipped };
};

/**
 * 단어 로그 채널로 보낸다. 단어 목록이 길어 2000자를 넘으면 목록은 첨부 파일로 보낸다.
 * 디스코드 봇이 꺼져 있으면(BOT_ENABLED) 보내지 않는다. 실패해도 단어 추가·되돌리기는 그대로 둔다.
 */
exports.notify = function (header, list) {
    const body = list ? `${header}\n\`\`\`\n${list.replace(/```/g, '`\u200b``')}\n\`\`\`` : header;
    const payload = body.length <= MAX_CONTENT
        ? { body: { content: body, allowed_mentions: { parse: [] } } }
        : { body: { content: `${header.slice(0, MAX_CONTENT - 40)}\n전체 목록은 첨부 파일을 보세요.`, allowed_mentions: { parse: [] } },
            files: [{ name: 'words.txt', data: Buffer.from(list) }] };
    return exports.post(payload);
};

let rest = null;
exports.post = function (payload) {
    if (!ENABLED) return Promise.resolve(false);
    const { REST, Routes } = require('discord.js');
    if (!rest) rest = new REST({ version: '10' }).setToken(GLOBAL.DISCORD_TOKEN);
    return rest.post(Routes.channelMessages(WORD_LOG_CHANNEL_ID), payload).then(() => true, err => {
        console.error('[WordHistory] 디스코드 전송 실패:', err && err.message);
        return false;
    });
};
