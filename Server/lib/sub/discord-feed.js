'use strict';

/**
 * 디스코드 소식 채널 자동 알림 (디스코드 봇 프로세스 안에서 돈다).
 * - 업데이트: kkutu_bulletin.html 업데이트 로그에 새 버전이 생기면 업데이트 채널로
 * - 이벤트: event 표의 이벤트를 시작 일주일 전 18시(KST)에 이벤트 채널로 (이벤트 페이지를 마크다운으로 바꿔서)
 * - 경고 처벌: punishment 표에 새 행이 생기면 경고 처벌 채널로
 * - 공지: 관리자 yell을 공지 채널로 (discord-process가 notify-yell을 받으면 yell()을 부름)
 * 1분마다 살피고, 어디까지 보냈는지는 discord-feed-state.json에 적는다 (컴퓨터마다 따로 둠, 저장소에 안 올림).
 */
const fs = require('fs');
const path = require('path');
const { escapeMarkdown } = require('discord.js');
const JLog = require('./jjlog');
const PunishmentLog = require('./punishment-log');

const GUILD_ID = '1447976671805182086';
const NOTICE_CHANNEL_ID = '1447978640913469521';
const EVENT_CHANNEL_ID = '1526553395694145647';
const UPDATE_CHANNEL_ID = '1447978826608152680';
const PUNISH_CHANNEL_ID = '1471893750728101949';
const MENTION_ID = '1447984928720552016'; // 공지·업데이트·이벤트 끝에 붙이는 "유저" 멘션. 역할인지 사람인지는 켤 때 서버 역할 목록으로 정함
const SITE = 'https://kkutu-n.xyz';
const PUBLIC_DIR = path.join(__dirname, '../Web/public');
const BULLETIN_FILE = path.join(PUBLIC_DIR, 'kkutu_bulletin.html');
const STATE_FILE = path.join(__dirname, 'discord-feed-state.json');
const POLL_MS = 60 * 1000;
const DB_TIMEOUT = 8000;
const MAX_LEN = 2000; // 디스코드 메시지 한 개의 글자 수 한도
const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
// 상태 파일이 없을 때(처음 켤 때) 기준: 손으로 이미 보낸 데까지.
// 업데이트는 N0.9.2a까지, 이벤트는 26 성탄(kkn_26xmas, 2026-12-16 시작)까지, 처벌은 그때 표에 있던 것 모두(null이면 첫 확인 때 채움)
const DEFAULT_STATE = { update: 'N0.9.2a', eventsUpTo: 1797346800000, events: [], punishment: null };

let client = null;
let DB = null;
let state = null;
let timer = null;
let busy = false;
let mention = `<@${MENTION_ID}>`;
let mentionAllow = { users: [MENTION_ID] };

function loadState() {
    try {
        return Object.assign({}, DEFAULT_STATE, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')));
    } catch (err) {
        if (err.code === 'ENOENT') return Object.assign({}, DEFAULT_STATE, { events: [] });
        // 파일이 깨졌으면 기준을 모르므로 처음부터 다시 보내지 않게 멈춘다
        JLog.error(`[Discord Feed] 상태 파일을 읽지 못해 자동 알림을 끕니다 (${STATE_FILE}): ${err.message}`);
        return null;
    }
}
function saveState() {
    fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state, null, 1));
    fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
}

// ===== 메시지 나누기·보내기 =====

// 줄 단위로 2000자 이하 조각으로 나눈다. 넘칠 때는 되도록 마지막 제목 줄 앞에서 끊는다. 한 줄이 2000자를 넘으면 그 줄만 잘라서 넣는다.
function splitMessage(text) {
    const out = [];
    let cur = '';
    for (let line of text.split('\n')) {
        while (line.length > MAX_LEN) {
            if (cur) out.push(cur);
            cur = '';
            out.push(line.slice(0, MAX_LEN));
            line = line.slice(MAX_LEN);
        }
        if (cur && cur.length + 1 + line.length > MAX_LEN) {
            const cut = cur.search(/\n#{1,3} [^\n]*(?![\s\S]*\n#{1,3} )/); // 마지막 제목 줄
            const next = cut > MAX_LEN / 2 ? cur.slice(cut + 1) + '\n' + line : line;
            if (next.length <= MAX_LEN && next !== line) {
                out.push(cur.slice(0, cut));
                cur = next;
                continue;
            }
            out.push(cur);
            cur = line;
        } else {
            cur = cur ? cur + '\n' + line : line;
        }
    }
    out.push(cur);
    return out.filter(s => s.trim());
}
// 멘션은 마지막 조각에서만 울리게 하고, 그 밖의 멘션(@everyone, 닉네임 속 멘션 등)은 막는다
async function sendLong(channelId, text, allowed) {
    const ch = await client.channels.fetch(channelId);
    const chunks = splitMessage(text);
    for (let i = 0; i < chunks.length; i++) {
        await ch.send({ content: chunks[i], allowedMentions: (i === chunks.length - 1 && allowed) || { parse: [] } });
    }
}
async function resolveMention() {
    try {
        const guild = await client.guilds.fetch(GUILD_ID);
        const role = await guild.roles.fetch(MENTION_ID);
        if (role) {
            mention = `<@&${MENTION_ID}>`;
            mentionAllow = { roles: [MENTION_ID] };
        }
    } catch (err) {
        JLog.warn(`[Discord Feed] 멘션 역할 확인 실패, 사람 멘션으로 보냅니다: ${err.message}`);
    }
}

// ===== HTML → 디스코드 마크다운 =====

const VOID_TAGS = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'col']);
const SKIP_TAGS = new Set(['head', 'script', 'style', 'svg', 'noscript', 'button', 'canvas', 'iframe', 'video', 'audio', 'select', 'nav']);
const BLOCK_TAGS = new Set(['html', 'body', 'div', 'p', 'section', 'header', 'footer', 'article', 'main', 'aside', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'figure', 'figcaption', 'center', 'details', 'summary', 'dl', 'dt', 'dd']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', times: '×', rarr: '→' };

function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
        if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
        return ENTITIES[e.toLowerCase()] !== undefined ? ENTITIES[e.toLowerCase()] : m;
    });
}
// 닫는 태그가 빠져도 견디는 간단한 파서 (게시판·이벤트 페이지는 우리가 쓴 HTML이라 이 정도면 충분)
function parseHtml(html) {
    const root = { tag: 'root', attrs: {}, children: [] };
    const stack = [root];
    const re = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)|</g;
    let m;
    while ((m = re.exec(html))) {
        const top = stack[stack.length - 1];
        if (m[1]) {
            const tag = m[1].toLowerCase();
            for (let i = stack.length - 1; i > 0; i--) {
                if (stack[i].tag === tag) { stack.length = i; break; }
            }
        } else if (m[2]) {
            const tag = m[2].toLowerCase();
            const attrs = {};
            m[3].replace(/([\w-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g, (a, k, v, v1, v2, v3) => { attrs[k.toLowerCase()] = decodeEntities(v1 || v2 || v3 || ''); });
            const node = { tag: tag, attrs: attrs, children: [] };
            top.children.push(node);
            if (SKIP_TAGS.has(tag) && !VOID_TAGS.has(tag) && !/\/\s*$/.test(m[3])) {
                // 안의 내용은 볼 필요가 없으니 닫는 태그까지 건너뜀 (style·script 안의 '<' 때문에도)
                const end = html.toLowerCase().indexOf('</' + tag, re.lastIndex);
                re.lastIndex = end === -1 ? html.length : html.indexOf('>', end) + 1;
            } else if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(m[3])) {
                stack.push(node);
            }
        } else if (m[4] || m[0] === '<') {
            top.children.push({ text: decodeEntities(m[4] || '<') });
        }
    }
    return root;
}

function hasClass(node, re) { return re.test(node.attrs && node.attrs.class || ''); }
function isHidden(node) {
    // 그림 설명(caption)과 아이템 그림 칸(card-icon 등, 이름 글자 견본이 들어 있음)은 뺀다
    return SKIP_TAGS.has(node.tag) || (node.attrs && node.attrs['aria-hidden'] === 'true') || hasClass(node, /(^|\s)(caption|[\w-]*icon)(\s|$)/);
}
function hasBlock(node) {
    return (node.children || []).some(c => c.tag && !isHidden(c) && (BLOCK_TAGS.has(c.tag) || hasBlock(c)));
}
// **굵게** 표시: 앞뒤 공백은 표시 밖으로 뺀다 (** 안쪽에 공백이 붙으면 디스코드가 굵게 보여 주지 않음)
function wrap(s, mark) {
    const t = s.trim();
    if (!t) return s;
    return (/^\s/.test(s) ? ' ' : '') + mark + t + mark + (/\s$/.test(s) ? ' ' : '');
}
function resolveUrl(href, base) {
    if (/^[a-z]+:/i.test(href)) return href;
    if (href[0] === '/') return SITE + href;
    return SITE + base + href;
}
// 그림은 보통 빼지만, 글자 바로 옆의 그림(예: 간식 그림 + "×1")은 그림 이름(alt)으로 읽는다
function inline(nodes, base) {
    const withText = nodes.some(n => n.tag !== 'img' && inlineNode(n, base).trim());
    return nodes.map(n => n.tag === 'img' ? (withText && n.attrs.alt ? n.attrs.alt + ' ' : '') : inlineNode(n, base)).join('');
}
function inlineNode(n, base) {
    if (n.text !== undefined) return n.text.replace(/\s+/g, ' ');
    if (isHidden(n)) return '';
    const inner = inline(n.children, base);
    switch (n.tag) {
        case 'img': return '';
        case 'br': return '\n';
        case 'strong': case 'b': return wrap(inner, '**');
        case 'em': case 'i': return wrap(inner, '*');
        case 'u': return wrap(inner, '__');
        case 'a': return n.attrs.href && inner.trim() ? `[${inner.trim()}](${resolveUrl(n.attrs.href, base)})` : inner;
    }
    if (BLOCK_TAGS.has(n.tag)) return ' ' + inner + ' ';
    return inner;
}
// 짧은 칸들만 모아 둔 상자(아이템 카드의 단계·이름·설명·가격, 배지 줄 등)는 한 줄로 이어 붙인다.
// 칸 = 안에 div가 두 개 이상 나란히 있지 않고, div 말고 다른 덩어리(제목·문단·목록) 태그도 없는 div
function isFlat(n) {
    const kids = n.children.filter(c => c.tag && !isHidden(c));
    if (kids.filter(c => c.tag === 'div').length >= 2) return false;
    return kids.every(c => (c.tag === 'div' || !BLOCK_TAGS.has(c.tag)) && isFlat(c));
}
function isCardBox(n) {
    const kids = n.children.filter(c => c.tag ? !isHidden(c) : c.text.trim());
    return kids.length >= 2 && kids.every(c => c.tag === 'div' && isFlat(c));
}
function block(n, base, out) {
    if (n.text !== undefined) { out.push(n.text.replace(/\s+/g, ' ')); return; }
    if (isHidden(n)) return;
    if (!BLOCK_TAGS.has(n.tag) && n.tag !== 'root') {
        if (hasBlock(n)) n.children.forEach(c => block(c, base, out));
        else out.push(inlineNode(n, base));
        return;
    }
    const text = () => inline(n.children, base).trim();
    switch (n.tag) {
        case 'h1': case 'h2': case 'h3':
            if (text()) out.push(`\n\n${'#'.repeat(Number(n.tag[1]))} ${text().replace(/\*\*/g, '')}\n`);
            return;
        case 'h4': case 'h5': case 'h6':
            if (text()) out.push(`\n${wrap(text().replace(/\*\*/g, ''), '**')}\n`);
            return;
        case 'li':
            if (!hasBlock(n)) { if (text()) out.push(`\n- ${text()}\n`); return; }
            break;
        case 'tr': {
            const cells = n.children.filter(c => c.tag === 'td' || c.tag === 'th').map(c => inline(c.children, base).trim());
            const head = n.children.some(c => c.tag === 'th');
            if (cells.length) out.push('\n' + (head ? wrap(cells.join(' | ').replace(/\*\*/g, ''), '**') : '- ' + cells.join(' | ')) + '\n');
            return;
        }
    }
    if (n.tag === 'div' && isCardBox(n)) {
        const parts = n.children.filter(c => c.tag && !isHidden(c)).map(c => {
            const t = inline(c.children, base).trim();
            return hasClass(c, /name/) && t ? wrap(t.replace(/\*\*/g, ''), '**') : t;
        }).filter(Boolean);
        if (parts.length) out.push(`\n- ${parts.join(' · ')}\n`);
        return;
    }
    out.push('\n');
    n.children.forEach(c => block(c, base, out));
    out.push('\n');
}
// 빈 줄은 모두 지우고, 제목 앞에만 빈 줄 하나를 둔다
function htmlToMd(html, base) {
    const out = [];
    block(parseHtml(html), base || '/', out);
    const lines = out.join('').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
    return lines.map((l, i) => (i && /^#{1,3} /.test(l) ? '\n' : '') + l).join('\n');
}

// ===== 업데이트 =====

// 업데이트 로그의 버전들을 위(최신)부터. 글의 <article> 짝이 맞지 않은 곳이 있어서 <h3>를 기준으로 자른다
function parseUpdates(html) {
    const sec = /<section id="updates">([\s\S]*?)<\/section>/.exec(html);
    if (!sec) return [];
    return sec[1].split(/<h3>/).slice(1).map(part => {
        const i = part.indexOf('</h3>');
        const title = decodeEntities(part.slice(0, i).replace(/<[^>]*>/g, '')).trim();
        return { title: title, version: title.split(/\s/)[0], body: part.slice(i + 5) };
    });
}
function updateMessage(u) {
    return `# ${u.title}\n${htmlToMd(u.body, '/')}\n${mention}`;
}
async function checkUpdates() {
    const list = parseUpdates(fs.readFileSync(BULLETIN_FILE, 'utf8'));
    if (!list.length) return;
    const at = list.findIndex(u => u.version === state.update);
    if (at === -1) {
        // 마지막으로 보낸 버전이 사라졌으면(이름을 고친 경우 등) 지난 것을 몰아 보내지 않고 지금 맨 위를 기준으로 삼는다
        JLog.warn(`[Discord Feed] 업데이트 로그에서 ${state.update}를 찾지 못해 ${list[0].version}부터 다시 셉니다.`);
        state.update = list[0].version;
        saveState();
        return;
    }
    for (const u of list.slice(0, at).reverse()) {
        await sendLong(UPDATE_CHANNEL_ID, updateMessage(u), mentionAllow);
        state.update = u.version;
        saveState();
        JLog.info(`[Discord Feed] 업데이트 ${u.version} 보냄`);
    }
}

// ===== 이벤트 =====

// 시작일(KST) 일주일 전 18:00 KST
function eventAnnounceAt(start) {
    return (Math.floor((start + KST) / DAY) - 7) * DAY + 18 * 60 * 60 * 1000 - KST;
}
// 공지 글의 "자세히 보기" 링크가 가리키는 이벤트 페이지를 통째로 옮긴다. 페이지가 없으면 공지 글만 보낸다
function eventMessage(ev) {
    const link = /href="(\/event\/[\w.-]+\.html)"/.exec(ev.notice || '');
    const file = link && path.join(PUBLIC_DIR, link[1]);
    if (file && fs.existsSync(file)) {
        return `${htmlToMd(fs.readFileSync(file, 'utf8'), '/event/')}\n\n자세한 사항은 [여기](${SITE}${link[1]})에서 확인할 수 있어요!\n${mention}`;
    }
    return `# ${ev.name}\n${htmlToMd(ev.notice || '', '/')}\n${mention}`;
}
// 해마다 되풀이하는 이벤트(시작 연도 1970)는 기준 시각보다 앞이라 보내지 않는다
async function checkEvents() {
    const now = Date.now();
    const due = (await find(DB.event))
        .map(ev => Object.assign({}, ev, { start: Number(ev.start), end: Number(ev.end) }))
        .filter(ev => ev.start > state.eventsUpTo && state.events.indexOf(ev._id) === -1 && now >= eventAnnounceAt(ev.start) && now < ev.end)
        .sort((a, b) => a.start - b.start);
    for (const ev of due) {
        await sendLong(EVENT_CHANNEL_ID, eventMessage(ev), mentionAllow);
        state.events.push(ev._id);
        saveState();
        JLog.info(`[Discord Feed] 이벤트 ${ev._id} 보냄`);
    }
}

// ===== 경고 처벌 =====

// 예) 유저11159 (111593336474651992155, 이전 닉네임 player0523) / 처벌: / 1, 닉네임 변경 / 사유: / ...
// 별명은 가리지 않고 users 표의 지금 별명을 쓴다. 아이피 차단은 처벌 내역 페이지처럼 아이피를 가린다
async function punishmentMessage(row) {
    const view = PunishmentLog.toView(row);
    let who = view.user;
    if (row.kind.split(',').indexOf('ipban') === -1) {
        const user = await findOne(DB.users, ['_id', row.target]);
        const prev = /^이전 닉네임: (.+)$/.exec(row.note || '');
        const detail = escapeMarkdown(row.target) + (prev ? `, 이전 닉네임 ${escapeMarkdown(prev[1])}` : '');
        who = user && user.nickname ? `${escapeMarkdown(user.nickname)} (${detail})` : detail;
    }
    return `${who}\n처벌:\n${view.types.map((t, i) => `${i + 1}, ${t}`).join('\n')}\n사유:\n${row.reason}`;
}
async function checkPunishments() {
    if (state.punishment === null) {
        state.punishment = (await find(DB.punishment)).reduce((max, r) => Math.max(max, r._id), 0);
        saveState();
        return;
    }
    const rows = (await find(DB.punishment, ['_id', { $gte: state.punishment + 1 }])).sort((a, b) => a._id - b._id);
    for (const row of rows) {
        await sendLong(PUNISH_CHANNEL_ID, await punishmentMessage(row), null);
        state.punishment = row._id;
        saveState();
        JLog.info(`[Discord Feed] 처벌 #${row._id} 보냄`);
    }
}

// ===== DB =====

// find/findOne은 direct와 달리 부를 때마다 로그를 남기지 않는다 (1분마다 도니까)
function dbWait(pointer) {
    return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('DB timeout')), DB_TIMEOUT);
        pointer.on(res => { clearTimeout(t); resolve(res); }, null, err => { clearTimeout(t); reject(err || new Error('DB error')); });
    });
}
function find(table, ...conds) {
    return dbWait(table.find.apply(table, conds)).then(rows => rows || []);
}
function findOne(table, ...conds) {
    return dbWait(table.findOne.apply(table, conds));
}

// ===== 시작 =====

async function tick() {
    if (busy || !state || !client || !client.isReady()) return;
    busy = true;
    // 하나가 실패해도(채널 권한·DB 오류 등) 나머지는 돌고, 실패한 것은 다음 차례에 다시 보낸다
    for (const [name, check] of [['업데이트', checkUpdates], ['이벤트', checkEvents], ['처벌', checkPunishments]]) {
        try {
            await check();
        } catch (err) {
            JLog.error(`[Discord Feed] ${name} 알림 실패: ${err.message}`);
        }
    }
    busy = false;
}

// 봇이 준비되면 부른다. 재접속으로 다시 불리면 새 클라이언트만 바꿔 끼운다
exports.start = function (_client, _DB) {
    client = _client;
    DB = _DB;
    if (timer) return;
    state = loadState();
    resolveMention().then(tick);
    timer = setInterval(tick, POLL_MS);
};

// 관리자 yell(게임 안 #yell, 관리자 창, 디스코드 /yell)을 공지 채널로
exports.yell = function (message) {
    if (!client || !client.isReady() || !message) return;
    sendLong(NOTICE_CHANNEL_ID, `${message}\n${mention}`, mentionAllow)
        .catch(err => JLog.error(`[Discord Feed] yell 공지 실패: ${err.message}`));
};

// 시험용 (네트워크·DB 없이 메시지 모양만 확인)
exports._test = { htmlToMd, splitMessage, parseUpdates, updateMessage, eventMessage, eventAnnounceAt };
