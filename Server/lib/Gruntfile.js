const LICENSE = [
	"Rule the words! KKuTu Online",
	"Copyright (C) 2017 JJoriping(op@jjo.kr)",
	"",
	"This program is free software: you can redistribute it and/or modify",
	"it under the terms of the GNU General Public License as published by",
	"the Free Software Foundation, either version 3 of the License, or",
	"(at your option) any later version.",
	"",
	"This program is distributed in the hope that it will be useful,",
	"but WITHOUT ANY WARRANTY; without even the implied warranty of",
	"MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the",
	"GNU General Public License for more details.",
	"",
	"You should have received a copy of the GNU General Public License",
	"along with this program. If not, see <http://www.gnu.org/licenses/>."
].join('\n');

var File = require('fs');

const LIST = [
	"global",

	"in_login",
	"in_game_kkutu",
	"in_game_kkutu_help",
	"in_admin",
	"in_portal",
	"in_loginfail"
];
const KKUTU_LIST = [
	"Web/lib/kkutu/head.js",
	"Web/lib/kkutu/ready.js",
	"Web/lib/kkutu/rule_classic.js",
	"Web/lib/kkutu/rule_jaqwi.js",
	"Web/lib/kkutu/rule_crossword.js",
	"Web/lib/kkutu/rule_typing.js",
	"Web/lib/kkutu/rule_hunmin.js",
	"Web/lib/kkutu/rule_daneo.js",
	"Web/lib/kkutu/rule_free.js",
	"Web/lib/kkutu/rule_sock.js",
	"Web/lib/kkutu/rule_shuk.js",
	"Web/lib/kkutu/rule_wordcollect.js",
	"Web/lib/kkutu/rule_wordgather.js",
	"Web/lib/kkutu/rule_sudoku.js",
	"Web/lib/kkutu/rule_picture.js",
	"Web/lib/kkutu/rule_calcrelay.js",
	"Web/lib/kkutu/rule_fourrelay.js",
	"Web/lib/kkutu/rule_numberclap.js",
	"Web/lib/kkutu/rule_chainbattle.js",
	"Web/lib/kkutu/rule_brawl.js",
	"Web/lib/kkutu/rule_unison.js",
	"Web/lib/kkutu/rule_imground.js",
	"Web/lib/kkutu/rule_market.js",
	"Web/lib/kkutu/rule_calcbattle.js",
	"Web/lib/kkutu/rule_quiz.js",
	"Web/lib/kkutu/rule_flip.js",
	"Web/lib/kkutu/rule_landgrab.js",
	"Web/lib/kkutu/rule_center.js",
	"Web/lib/kkutu/rule_raingame.js",
	"Web/lib/kkutu/rule_wordstack.js",
	"Web/lib/kkutu/rule_rhythm.js",
	"Web/lib/kkutu/rule_rtype.js",
	"Web/lib/kkutu/arcade_sim.js",
	"Web/lib/kkutu/body-render.js",
	"Web/lib/kkutu/minigame.js",
	"Web/lib/kkutu/body.js",
	"Web/lib/kkutu/nk.js",
	"Web/lib/kkutu/tail.js"
];

module.exports = function (grunt) {
	var i, files = {}, cons = {};
	var KKUTU = "Web/public/js/in_game_kkutu.min.js";

	for (i in LIST) {
		files["Web/public/js/" + LIST[i] + ".min.js"] = "Web/lib/" + LIST[i] + ".js";
	}
	files[KKUTU] = KKUTU_LIST;

	grunt.initConfig({
		uglify: {
			options: {
				banner: "/**\n" + LICENSE + "\n*/\n\n"
			},
			build: {
				files: files
			}
		},
		concat: {
			basic: {
				src: KKUTU_LIST,
				dest: "Web/lib/in_game_kkutu.js"
			}
		}
	});
	grunt.loadNpmTasks('grunt-contrib-uglify');
	grunt.loadNpmTasks('grunt-contrib-concat');

	grunt.registerTask('default', ['concat', 'uglify']);
	grunt.registerTask('pack', 'Log', function () {
		var done = this.async();
		var url = __dirname + "/" + KKUTU;

		File.readFile(url, function (err, res) {
			File.writeFile(url, "(function(){" + res.toString() + "})();", function (err, res) {
				done();
			});
		})
	});
};