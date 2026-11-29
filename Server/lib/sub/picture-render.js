'use strict';

/**
 * 그림퀴즈 그림을 PNG로 만든다 (디스코드 그림 로그용).
 * 사람들 화면(Web/lib/kkutu/rule_picture.js)과 똑같이 그려야 같은 그림이 나온다:
 * 흰 바탕, 안티앨리어싱 없이 동그라미를 찍는 붓(pqDrawPixelLine), 4방향 채우기(pqFloodFill, 허용 오차 5).
 * 캔버스나 rule_picture.js의 그리는 방식을 바꾸면 여기도 같이 고친다.
 */

const Zlib = require('zlib');

const W = 288;
const H = 180;
const SCALE = 2; // 디스코드에서 너무 작게 보이지 않게 두 배로 (픽셀을 그대로 키움)

// rule_picture.js pqHexToRgb와 같음 (#RRGGBB가 아니면 검정)
function hexToRgb(hex) {
    const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return r ? [parseInt(r[1], 16), parseInt(r[2], 16), parseInt(r[3], 16)] : [0, 0, 0];
}

function fillRow(px, x0, x1, y, rgb) {
    if (y < 0 || y >= H) return;
    if (x0 < 0) x0 = 0;
    if (x1 > W - 1) x1 = W - 1;
    for (let x = x0; x <= x1; x++) {
        const i = (y * W + x) * 3;
        px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2];
    }
}

// pqFillCircle
function fillCircle(px, cx, cy, r, rgb) {
    if (r === 0) { fillRow(px, cx, cx, cy, rgb); return; }
    const r2 = r * r;
    for (let ry = -r; ry <= r; ry++) {
        const rx = Math.floor(Math.sqrt(r2 - ry * ry));
        fillRow(px, cx - rx, cx + rx, cy + ry, rgb);
    }
}

// pqDrawPixelLine
function drawLine(px, x0, y0, x1, y1, rgb, width) {
    const r = Math.floor(width / 2);
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        fillCircle(px, Math.round(x0 + t * dx), Math.round(y0 + t * dy), r, rgb);
    }
}

// drawStrokeSegment(ctx, pts, c, w, null): 첫 점은 점 하나, 그 뒤로 이어 그리기
function drawStroke(px, stroke) {
    const pts = stroke.pts;
    if (!pts || !pts.length) return;
    const rgb = hexToRgb(stroke.c);
    drawLine(px, pts[0].x, pts[0].y, pts[0].x, pts[0].y, rgb, stroke.w);
    for (let i = 1; i < pts.length; i++) {
        drawLine(px, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, rgb, stroke.w);
    }
}

// pqFloodFill
function floodFill(px, startX, startY, color) {
    if (startX < 0 || startX >= W || startY < 0 || startY >= H) return;
    startX = Math.floor(startX);
    startY = Math.floor(startY);
    const fc = hexToRgb(color);
    const base = (startY * W + startX) * 3;
    const tr = px[base], tg = px[base + 1], tb = px[base + 2];
    if (Math.abs(tr - fc[0]) < 2 && Math.abs(tg - fc[1]) < 2 && Math.abs(tb - fc[2]) < 2) return;

    const queue = [startX, startY];
    const visited = new Uint8Array(W * H);
    visited[startY * W + startX] = 1;
    while (queue.length > 0) {
        const y = queue.pop();
        const x = queue.pop();
        const i = (y * W + x) * 3;
        px[i] = fc[0]; px[i + 1] = fc[1]; px[i + 2] = fc[2];
        const nb = [x - 1, y, x + 1, y, x, y - 1, x, y + 1];
        for (let k = 0; k < 8; k += 2) {
            const nx = nb[k], ny = nb[k + 1];
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const pos = ny * W + nx;
            if (visited[pos]) continue;
            const ni = pos * 3;
            if (Math.abs(px[ni] - tr) <= 5 && Math.abs(px[ni + 1] - tg) <= 5 && Math.abs(px[ni + 2] - tb) <= 5) {
                visited[pos] = 1;
                queue.push(nx, ny);
            }
        }
    }
}

function pngChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(Zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
}

function encodePng(px) {
    const ow = W * SCALE, oh = H * SCALE;
    const rowLen = 1 + ow * 3; // 줄마다 필터 바이트(0) 하나
    const raw = Buffer.alloc(rowLen * oh);
    for (let oy = 0; oy < oh; oy++) {
        const y = Math.floor(oy / SCALE);
        let o = oy * rowLen + 1;
        for (let ox = 0; ox < ow; ox++) {
            const i = (y * W + Math.floor(ox / SCALE)) * 3;
            raw[o++] = px[i]; raw[o++] = px[i + 1]; raw[o++] = px[i + 2];
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(ow, 0);
    ihdr.writeUInt32BE(oh, 4);
    ihdr[8] = 8;  // 8비트
    ihdr[9] = 2;  // RGB
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', Zlib.deflateSync(raw)),
        pngChunk('IEND', Buffer.alloc(0))
    ]);
}

/**
 * @param {Array} strokes picture.js my.game.strokes 형식: { pts:[{x,y}], c, w } | { fill:true, x, y, c } | { clear:true }
 * @returns {Buffer} PNG
 */
exports.render = function (strokes) {
    const px = new Uint8Array(W * H * 3).fill(255);
    for (const s of strokes || []) {
        if (!s) continue;
        if (s.clear) px.fill(255);
        else if (s.fill) floodFill(px, s.x, s.y, s.c);
        else drawStroke(px, s);
    }
    return encodePng(px);
};
