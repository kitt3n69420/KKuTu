/**
 * 한국어 타자 대결 시프트(sft) 규칙 단어 목록 생성기 → Server/lib/data/shift_words.txt
 *
 * 실행: cd KKuTu-master/tools && node build_shift_words.js   (kkutu_ko 단어가 바뀌었을 때 다시 실행, 게임 서버 재시작 때 반영)
 *
 * 시프트 점수 = 첫소리가 쌍자음(ㄲ ㄸ ㅃ ㅆ ㅉ)이면서 모음이 ㅐ 또는 ㅔ인 글자 수
 *   (쌍자음은 시프트를 누른 채로, ㅐ·ㅔ는 시프트를 뗀 뒤 쳐야 함. 안 떼면 ㅒ·ㅖ가 나옴)
 * 대상: 타자 대결 기본 단어와 같은 조건(2~5글자, hit >= 1, 공백 없음) 중 점수 1 이상
 * 파일: 한 줄에 "단어<TAB>점수". 점수 높은 순 → 글자 수 → 가나다 순
 */
var File = require('fs');
var Path = require('path');
var DB = require('../Server/lib/Web/db');

var OUT = Path.join(__dirname, '../Server/lib/data/shift_words.txt');
var DOUBLE_INITIALS = [1, 4, 8, 10, 13]; // ㄲ ㄸ ㅃ ㅆ ㅉ
var SHIFT_VOWELS = [1, 5];               // ㅐ ㅔ

function getShiftScore(word) {
	var r = 0;
	for (var i = 0; i < word.length; i++) {
		var c = word.charCodeAt(i) - 0xAC00;
		if (c < 0 || c > 11171) continue;
		if (DOUBLE_INITIALS.indexOf(Math.floor(c / 588)) !== -1 && SHIFT_VOWELS.indexOf(Math.floor((c % 588) / 28)) !== -1) r++;
	}
	return r;
}

DB.ready = function () {
	DB.kkutu.ko.direct("SELECT _id FROM kkutu_ko WHERE LENGTH(_id) BETWEEN 2 AND 5 AND hit >= 1 AND _id NOT LIKE '% %'", function (err, res) {
		if (err || !res || !res.rows) {
			console.error("Failed:", err);
			process.exit(1);
		}
		var list = [];
		var table = {};
		res.rows.forEach(function (r) {
			var s = getShiftScore(r._id);
			if (s > 0) list.push({ word: r._id, score: s });
		});
		list.sort(function (a, b) {
			return (b.score - a.score) || (a.word.length - b.word.length) || (a.word < b.word ? -1 : 1);
		});
		File.writeFileSync(OUT, list.map(function (o) { return o.word + "\t" + o.score; }).join("\n") + "\n");

		list.forEach(function (o) {
			var t = table[o.word.length] = table[o.word.length] || {};
			t[o.score] = (t[o.score] || 0) + 1;
		});
		console.log("Wrote " + list.length + " words to " + OUT);
		Object.keys(table).forEach(function (len) {
			console.log(len + "글자: " + Object.keys(table[len]).map(function (s) { return s + "점 " + table[len][s]; }).join(", "));
		});
		process.exit(0);
	});
};
