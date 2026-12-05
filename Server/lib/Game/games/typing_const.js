/**
 * Rule the words! KKuTu Online
 * Copyright (C) 2017 JJoriping(op@jjo.kr)
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * 
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 * 
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <http://www.gnu.org/licenses/>.
 */

var File = require('fs');

exports.PROVERBS = {
	'ko': [],
	'en': []
};

File.readFile(`${__dirname}/../../data/proverbs.txt`, function (err, res) {
	if (err) throw Error(err.toString());
	var db = res.toString().split('~~~');

	db.forEach(function (item) {
		var lang = item.slice(0, 2);

		exports.PROVERBS[lang] = item.slice(3).split('\n').filter(Boolean); // 구역 끝 빈 줄이 빈 문제로 나오지 않게
	});
});

// 시프트(sft) 규칙 단어: tools/build_shift_words.js가 만든 "단어<TAB>시프트 점수" 목록 (한국어 2~5글자, 점수 1 이상)
// 파일이 없으면 빈 목록 → typing.js가 기본 단어로 진행
exports.SHIFT_WORDS = [];

File.readFile(`${__dirname}/../../data/shift_words.txt`, function (err, res) {
	if (err) return console.error("[TYPING] shift_words.txt: " + err.toString());
	exports.SHIFT_WORDS = res.toString().split('\n').filter(Boolean).map(function (line) {
		var p = line.split('\t');
		return { word: p[0], score: Number(p[1]) };
	});
});