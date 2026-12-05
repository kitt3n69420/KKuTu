/**
 * 타자 대결 속담 규칙의 한국어 속담 목록 생성기 → Server/lib/data/proverbs.txt 의 ~~~ko 구역 (~~~en 구역은 그대로 둠)
 *
 * 실행: cd KKuTu-master/tools && node build_proverbs_ko.js   (게임 서버 재시작 때 반영)
 * 원본: 표준국어대사전 내려받기 파일(c:/myKKuTu/word_data/standict/*.json)에서 word_unit이 '속담'인 표제어
 *
 * 표제어 하나를 화면에 띄울 문장 하나로 정리:
 *   한자 풀이  노(老)도령 → 노도령 (rebuild_kkutu_ko.js와 같음)
 *   ( )        생략할 수 있는 말 → 넣음. '/'로 여럿이면 첫 번째   갓 쓰고 망신(한다) → 갓 쓰고 망신한다
 *   [ ]        바꿔 쓸 수 있는 말 → 빼고 앞말을 둠               갈수록 태산[수미산/심산](이라) → 갈수록 태산이라
 * 뺌: 사전 전용 글자(PUA)가 든 것, 괄호를 지우고도 한자가 남는 것,
 *     띄어쓰기를 뺀 글자 수가 MIN_LEN~MAX_LEN 밖인 것 (쉼표 같은 기호는 글자 수에 넣음)
 */
var File = require('fs');
var Path = require('path');

var SRC = Path.join(__dirname, '../../word_data/standict');
var OUT = Path.join(__dirname, '../Server/lib/data/proverbs.txt');
var PUA_RE = /[\uE000-\uF8FF]/;
var HAN_RE = /\p{Script=Han}/u;
var MIN_LEN = 10;
var MAX_LEN = 20;

function toSentence(word) {
	return word
		.replace(/\([^)]*\p{Script=Han}[^)]*\)/gu, '')
		.replace(/\[[^\]]*\]/g, '')
		.replace(/\(([^)]*)\)/g, function (m, alt) { return alt.split('/')[0].trim(); })
		.replace(/\s+/g, ' ')
		.trim();
}

var list = [];
var skipped = [];
var outOfLength = 0;
File.readdirSync(SRC).filter(function (f) { return f.endsWith('.json'); }).forEach(function (f) {
	var items = (JSON.parse(File.readFileSync(Path.join(SRC, f), 'utf8')).channel || {}).item || [];

	items.forEach(function (item) {
		var wi = item.word_info || {};
		var s, len;

		if (wi.word_unit !== '속담') return;
		s = toSentence(wi.word || '');
		if (!s || PUA_RE.test(s) || HAN_RE.test(s) || /[()[\]\/]/.test(s)) return void skipped.push(wi.word);
		len = s.replace(/\s/g, '').length;
		if (len < MIN_LEN || len > MAX_LEN) return void outOfLength++;
		list.push(s);
	});
});
list = list.filter(function (s, i) { return list.indexOf(s) === i; }).sort();

var raw = File.readFileSync(OUT, 'utf8');
var enAt = raw.indexOf('~~~en');
if (enAt < 0) throw new Error('~~~en 구역을 찾지 못함: ' + OUT);
File.writeFileSync(OUT, '\uFEFF~~~ko\n' + list.join('\n') + '\n' + raw.slice(enAt));

console.log('Wrote ' + list.length + ' proverbs to ' + OUT + ' (skipped ' + skipped.length + ', out of ' + MIN_LEN + '~' + MAX_LEN + ' letters ' + outOfLength + ')');
skipped.forEach(function (w) { console.log('  skipped: ' + w); });
