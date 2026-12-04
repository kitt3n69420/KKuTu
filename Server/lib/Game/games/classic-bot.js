var Const = require('../../const');
var util = require('./classic-util');
var ClassicTable = require('./classic-table');

var ctx = util.ctx;
var getAuto = util.getAuto;
var getChar = util.getChar;
var getSubChar = util.getSubChar;
var getLinkIndex = util.getLinkIndex;
var isDodoli = util.isDodoli;
var shuffle = util.shuffle;
var getNextTurnLength = util.getNextTurnLength;
var getMannerState = util.getMannerState;
var getMannerCacheKey = util.getMannerCacheKey;
var getAttackChars = util.getAttackChars;
var isMannerLike = util.isMannerLike;
var skipsMannerTable = util.skipsMannerTable;
var getStatsDoc = util.getStatsDoc;
var getMannerMinRemaining = util.getMannerMinRemaining;
var shouldDeepCheck = util.shouldDeepCheck;
var escapeRegExp = util.escapeRegExp;
var ROBOT_START_DELAY = util.ROBOT_START_DELAY;
var ROBOT_TYPE_COEF = util.ROBOT_TYPE_COEF;
var ROBOT_THINK_COEF = util.ROBOT_THINK_COEF;
var ROBOT_HIT_LIMIT = util.ROBOT_HIT_LIMIT;
var ROBOT_LENGTH_LIMIT = util.ROBOT_LENGTH_LIMIT;
var ROBOT_CANDIDATE_LIMIT = util.ROBOT_CANDIDATE_LIMIT;
var SPECIAL_MOVE_PROB = util.SPECIAL_MOVE_PROB;
var PERSONALITY_CONST = util.PERSONALITY_CONST;
var PREFERRED_CHAR_PROB = util.PREFERRED_CHAR_PROB;
var RIEUL_TO_NIEUN = util.RIEUL_TO_NIEUN;
var RIEUL_TO_IEUNG = util.RIEUL_TO_IEUNG;
var NIEUN_TO_IEUNG = util.NIEUN_TO_IEUNG;
var PRIORITY_ATTACK_CHARS = util.PRIORITY_ATTACK_CHARS;
var PRIORITY_ATTACK_CHARS_MANNER = util.PRIORITY_ATTACK_CHARS_MANNER;
var PRIORITY_KAP_ATTACK_CHARS = util.PRIORITY_KAP_ATTACK_CHARS;
var PRIORITY_KAP_ATTACK_CHARS_MANNER = util.PRIORITY_KAP_ATTACK_CHARS_MANNER;
var PRIORITY_KAP_ATTACK_CHARS_EN = util.PRIORITY_KAP_ATTACK_CHARS_EN;
var PRIORITY_ATTACK_CHARS_EN = util.PRIORITY_ATTACK_CHARS_EN;
var PRIORITY_ATTACK_CHARS_MANNER_EN = util.PRIORITY_ATTACK_CHARS_MANNER_EN;
var DUBANG = util.DUBANG;
var DUBANG_KAP = util.DUBANG_KAP;
var AVOID_FD = util.AVOID_FD;
var AVOID_VI = util.AVOID_VI;

exports.readyRobot = function (robot) {
	var my = this;
	var level = robot.level;
	var delay = ROBOT_START_DELAY[level];
	var ended = {};
	var w, text, i;
	var lmax;
	var isRev = (Const.GAME_TYPE[my.mode] == "KAP" || Const.GAME_TYPE[my.mode] == "KAK" || Const.GAME_TYPE[my.mode] == "EAP" || Const.GAME_TYPE[my.mode] == "EAK" || Const.GAME_TYPE[my.mode] == "JAP");
	var personality = robot.data.personality || 0;
	var preferredChar = robot.data.preferredChar;
	var isKKU = (Const.GAME_TYPE[my.mode] === "KKU");

	// KKU 모드: 성격 값이 0보다 크면 0으로 취급
	if (isKKU && personality > 0) {
		personality = 0;
	}


	// Helper: Count next words for a given character
	// Helper: Count next words for a given character using Pre-calculated Stats
	function countNextWords(char) {
		return new Promise(function (resolve, reject) {
			if (!char) return resolve(0);
			// 영어 끝말잇기·앞말잇기: 매너 표를 보지 않음 — 어떤 글자든 이을 단어가 넉넉하다고 봄 (서버도 한방·매너 판정 없음)
			if (skipsMannerTable(my)) return resolve(Infinity);

			// Determine State Index (0-15, bit3=allpos, 에티켓: 항상 injeong OFF 강제)
			var state = getMannerState(my.opts);

			var isKo = my.rule.lang === 'ko';

			// Determine Column
			var col;
			var shortCol = null;
			if (isKo) {
				// noLong 모드: startshort/endshort 컬럼 사용 (2~8글자 단어 수)
				// noShort 모드: 전체(start_all) - startshort = 9글자 이상 단어 수
				// no2 모드: 전체(start_all) - start2 = 3글자 이상 단어 수
				if (my.opts.nolong) {
					col = isRev ? `endshort_${state}` : `startshort_${state}`;
				} else if (my.opts.noshort) {
					col = isRev ? `endall_${state}` : `startall_${state}`;
					shortCol = isRev ? `endshort_${state}` : `startshort_${state}`;
				} else if (my.opts.no2) {
					col = isRev ? `endall_${state}` : `startall_${state}`;
					shortCol = isRev ? `end2_${state}` : `start2_${state}`;
				} else {
					var nextLen = getNextTurnLength.call(my);
					var lenSuffix = (nextLen === 2) ? "2" : (nextLen === 3) ? "3" : (nextLen === 4) ? "4" : "all";
					col = isRev ? `end${lenSuffix}_${state}` : `start${lenSuffix}_${state}`;
				}
			} else {
				// 영어: noLong 모드일 때 countshort 컬럼 사용 (2~8글자)
				// noShort 모드일 때 전체 - countshort = 9글자 이상
				// no2 모드일 때 전체 - count2 = 3글자 이상
				if (my.opts.nolong) {
					col = `countshort_${state}`;
				} else if (my.opts.noshort) {
					col = `count_${state}`;
					shortCol = `countshort_${state}`;
				} else if (my.opts.no2) {
					col = `count_${state}`;
					shortCol = `count2_${state}`;
				} else {
					col = `count_${state}`;
				}
			}

			// Dueum/SubChar Logic (Read-Time)
			// Need to check char AND subChar(s) and SUM them?
			// But for Bot logic, we usually check if *any* next word exists.
			// Summing is safer.
			var chars = [char];
			var subChar = getSubChar.call(my, char);
			if (subChar) {
				subChar.split('|').forEach(sc => {
					if (sc && !chars.includes(sc)) chars.push(sc);
				});
			}

			var total = 0;
			var totalShort = 0;
			var lang = isKo ? 'ko' : 'en';

			chars.forEach(function (c) {
				var doc = getStatsDoc(lang, c);
				var charCount = (doc && doc[col]) ? doc[col] : 0;
				var shortCount = (shortCol && doc && doc[shortCol]) ? doc[shortCol] : 0;
				total += charCount;
				totalShort += shortCount;
			});
			var finalTotal = shortCol ? (total - totalShort) : total;
			resolve(finalTotal);
		});
	}

	// EKT 매너 필터: 연결 가능한 단어가 있는 단어만 반환 (통계 테이블 사용)
	function filterEKTManner(list) {
		return new Promise(function (resolve) {
			if (!list || list.length === 0) return resolve([]);

			var state = getMannerState(my.opts);
			var col = `count_${state}`;
			var results = [];

			list.forEach(function (w) {
				var word = w._id;
				if (word.length < 4) {
					results.push(w);
					return;
				}

				var trigram = getChar.call(my, word);
				var bigram = null;
				if (!(my.opts.first && (Const.GAME_TYPE[my.mode] === 'KKU' || Const.GAME_TYPE[my.mode] === 'EKT'))) {
					bigram = trigram.slice(1);
				}

				var triDoc = getStatsDoc('en', trigram);
				var trigramCount = (triDoc && triDoc[col]) ? triDoc[col] : 0;
				var bigramCount = 0;
				if (bigram) {
					var biDoc = getStatsDoc('en', bigram);
					bigramCount = (biDoc && biDoc[col]) ? biDoc[col] : 0;
				}

				var trigramUsed = 0;
				var bigramUsed = 0;
				if (my.game.chain) {
					var checkChain = my.game.chain;
					if (my.opts.return) checkChain = my.game.chain.slice(-5);
					checkChain.forEach(function (doneWord) {
						if (doneWord.indexOf(trigram) === 0) trigramUsed++;
						if (bigram && doneWord.indexOf(bigram) === 0) bigramUsed++;
					});
				}

				var remaining = (trigramCount - trigramUsed) + (bigramCount - bigramUsed);
				if (remaining >= 1) results.push(w);
			});
			resolve(results);
		});
	}

	// KKU 전용 봇 로직: 단어 가져오기 → 셔플 → 하나씩 매너 체크 → 첫 통과 단어 사용
	function executeKKUBot() {
		var FETCH_SIZE = 50;
		var fetched = [];
		var fetchAttempt = 1;

		function fetchWords(offset) {
			getAuto.call(my, my.game.char, my.game.subChar, 2, 1).then(function (list) {
				if (!list || list.length === 0) {
					if (fetched.length === 0) {
						return denied();
					}
					// 더 이상 가져올 단어가 없으면 현재 fetched에서 시도
					return tryFromList(fetched);
				}

				// 4글자 이상, 사용되지 않은 단어만 필터
				list = list.filter(function (w) {
					if (w._id.length < 4) return false;
					if (robot._done.has(w._id)) return false;
					if (my.game.chain && my.game.chain.includes(w._id)) return false;
					// 도돌이 금지: 봇도 도돌이 단어 제외
					if (my.opts.nododoli && isDodoli.call(my, w._id)) return false;
					if (my.opts.noswear && ctx.checkSwearWords && ctx.checkSwearWords(w._id).length > 0) return false;
					return true;
				});

				if (list.length === 0) {
					if (fetched.length === 0) {
						return denied();
					}
					return tryFromList(fetched);
				}

				// 셔플해서 fetched에 추가
				list = shuffle(list);
				fetched = fetched.concat(list);

				tryFromList(fetched);
			});
		}

		function tryFromList(list) {
			if (list.length === 0) {
				return denied();
			}

			// 매너 모드가 아니면 첫 번째 단어 바로 사용
			if (!isMannerLike(my.opts)) {
				return pickWord(list[0]);
			}

			// 매너 모드: 하나씩 체크
			checkNextWord(list, 0);
		}

		function checkNextWord(list, index) {
			if (index >= list.length) {
				// 모든 단어가 매너 체크 실패 → 더 가져오기
				fetchAttempt++;
				getAuto.call(my, my.game.char, my.game.subChar, 2, fetchAttempt).then(function (moreList) {
					if (!moreList || moreList.length === 0) {
						return denied();
					}
					moreList = moreList.filter(function (w) {
						if (w._id.length < 4) return false;
						if (robot._done.has(w._id)) return false;
						if (my.game.chain && my.game.chain.includes(w._id)) return false;
						if (fetched.some(function (existing) { return existing._id === w._id; })) return false;
						if (my.opts.nododoli && isDodoli.call(my, w._id)) return false;
						if (my.opts.noswear && ctx.checkSwearWords && ctx.checkSwearWords(w._id).length > 0) return false;
						return true;
					});

					if (moreList.length === 0) {
						return denied();
					}

					fetched = fetched.concat(moreList);
					moreList = shuffle(moreList);
					checkNextWord(moreList, 0);
				});
				return;
			}

			var w = list[index];
			var word = w._id;
			var trigram = getChar.call(my, word);
			var bigram = null;
			// KKU First Rule: 2-char connection.
			if (!(my.opts.first && Const.GAME_TYPE[my.mode] === 'KKU')) {
				bigram = trigram.slice(1);
			}

			// DB에서 다음 단어 존재 여부 확인
			var regexStr = `^(${escapeRegExp(trigram)}`;
			if (bigram) {
				regexStr += `|${escapeRegExp(bigram)}`;
			}
			regexStr += ').';

			var query = [
				['_id', new RegExp(regexStr)]
			];

			if (!my.opts.injeong) query.push(['flag', { '$nand': Const.KOR_FLAG.INJEONG }]);
			if (my.opts.loanword) query.push(['flag', { '$nand': Const.KOR_FLAG.LOANWORD }]);
			if (my.opts.allpos) {
				// allpos: 품사 필터 없음
			} else if (my.opts.strict) {
				query.push(['type', Const.KOR_STRICT], ['flag', { $lte: 3 }]);
			} else {
				query.push(['type', Const.KOR_GROUP]);
			}

			util.ctx.DB.kkutu.ko.find(...query).limit(5).on(function (docs) {
				var available = docs ? docs.filter(function (d) {
					return !my.game.chain || !my.game.chain.includes(d._id);
				}).length : 0;


				if (available > 0) {
					// 매너 통과
					return pickWord(w);
				}

				// 다음 단어로
				checkNextWord(list, index + 1);
			}, null, function () {
				// DB 에러 → 다음 단어로
				checkNextWord(list, index + 1);
			});
		}

		function pickWord(w) {
			if (my.game.late) return;
			text = w._id;
			delay += 500 * ROBOT_THINK_COEF[level] * Math.random() / Math.log(1.1 + Math.max(0, w.hit || 0));
			robot._done.add(text);
			if (level >= 5) delay = Math.max(delay, 100); // 레벨 5: 최소 0.1초 텀
			my.game.robotTimer = setTimeout(my.turnRobot, delay, robot, text);
		}

		// 시작
		fetchWords(0);
	}
	if (my.opts.unknown) {
		var gen = "";
		var len;
		var pool = [];
		var repeatBlock = false;
		var usePreferred = false;

		// Check if preferredChar matches the game language
		if (preferredChar) {
			if (my.rule.lang == "ko" && /[가-힣]/.test(preferredChar)) usePreferred = true;
			else if (my.rule.lang == "en" && /[a-zA-Z]/.test(preferredChar)) usePreferred = true;
		}

		if (Const.GAME_TYPE[my.mode] == "KKT" || Const.GAME_TYPE[my.mode] == "EKK") {
			len = my.game.wordLength - 1;
		} else {
			switch (Math.min(level, 4)) {
				case 0:
					len = Math.floor(Math.random() * 2) + 1;
					break; // 1~2
				case 1:
					len = Math.floor(Math.random() * 3) + 2;
					break; // 2~4
				case 2:
					len = Math.floor(Math.random() * 5) + 4;
					break; // 4~8
				case 3:
					len = Math.floor(Math.random() * 9) + 8;
					break; // 8~16
				case 4:
					len = Math.floor(Math.random() * 17) + 16;
					break; // 16~32
				default:
					len = Math.floor(Math.random() * 5) + 2;
					break;
			}
			// nolong 모드: 최대 7글자 (char 포함 8글자)
			if (my.opts.nolong && len > 7) {
				len = Math.floor(Math.random() * 6) + 1; // 1~7 -> 최종 2~8글자
			}
			// noshort 모드: 최소 8글자 (char 포함 9글자), level 0,1은 최대 11글자
			if (my.opts.noshort) {
				var minUnkLen = 8; // char 포함 최소 9글자
				var maxUnkLen = (level <= 1) ? 11 : len; // level 0,1은 최대 12글자
				if (len < minUnkLen) len = minUnkLen;
				if (len > maxUnkLen) len = maxUnkLen;
			}
			// no2 모드: 최소 2글자 (char 포함 최소 3글자)
			// 레벨 5: 미션이 있으면 미션 글자 400~490개, 없으면 랜덤 49글자를 10번 반복(490글자). nolong이면 레벨 4와 동일
				if (level >= 5 && !my.opts.nolong) {
					if (my.game.mission) len = 400 + Math.floor(Math.random() * 91);
					else repeatBlock = true;
				}
				if (my.opts.no2 && len < 2) {
				len = 2;
			}
		}

		if (my.game.mission) {
			// Mission active: use current mission char(s)
			pool = [my.game.mission];
		}

		for (i = 0; i < len; i++) {
			var usePool = pool.length > 0;
			if ((Const.GAME_TYPE[my.mode] == "KKT" || Const.GAME_TYPE[my.mode] == "EKK") && i >= len - 1) usePool = false;

			// Determine if we should force preferred char
			// Normal: Last char of 'gen' (which becomes last char of word)
			// Reverse: First char of 'gen' (which becomes first char of word)
			var forceChar = false;
			if (usePreferred) {
				if (isRev) {
					if (i === 0) forceChar = true;
				} else {
					if (i === len - 1) forceChar = true;
				}
			}

			if (forceChar) {
				gen += preferredChar;
			} else if (usePool) {
				gen += pool[Math.floor(Math.random() * pool.length)];
			} else {
				if (my.rule.lang == "ko") {
					gen += String.fromCharCode(0xAC00 + Math.floor(Math.random() * 11172));
				} else {
					gen += String.fromCharCode(97 + Math.floor(Math.random() * 26));
				}
			}
		}

		if (repeatBlock) {
			var block = "";
			for (i = 0; i < 49; i++) {
				block += (my.rule.lang == "ko")
					? String.fromCharCode(0xAC00 + Math.floor(Math.random() * 11172))
					: String.fromCharCode(97 + Math.floor(Math.random() * 26));
			}
			gen = "";
			for (i = 0; i < 10; i++) gen += block;
		}

		if (isRev) text = gen + my.game.char;
		else text = my.game.char + gen;

		delay += 400; // Basic delay
		after();
		return;
	}

	// 레벨 5: 미리 계산한 후보 테이블(classic-table.js)에서 한방/공격/고득점 단어를 고른다.
	// 지원하지 않는 모드/옵션이거나 후보가 없으면 아래 기존 흐름(startLegacy)으로 폴백한다.
	if (level >= 5) {
		level5Candidates().catch(function (err) {
			console.error("[BOT] level 5 candidate selection failed, falling back:", err);
			return null;
		}).then(function (list) {
			if (list && list.length) pickList(list);
			else startLegacy();
		});
	} else {
		startLegacy();
	}

	function startLegacy() {
	// Priority 1: Preferred Character Logic (Direct Query)
	// 매너 계열 규칙에서 선호 글자가 한번 거부당하면 다시 시도하지 않음
	if (preferredChar && robot.data._preferredCharRejected) {
		preferredChar = null;
	}
	if (preferredChar && Math.random() < PREFERRED_CHAR_PROB[level]) {
		var proceed = Promise.resolve(true);

		// Safety Check: On the first turn, ensure the preferred char doesn't lead to a dead end
		// 일본어는 통계 테이블이 없어 countNextWords가 항상 0을 반환하므로 이 체크를 건너뜀
		if (my.game.chain.length === 0 && my.rule.lang !== 'ja') {
			proceed = countNextWords(preferredChar).then(function (count) {
				if (count === 0) {
					return false;
				}
				return true;
			});
		}

		proceed.then(function (canUse) {
			if (!canUse) {
				decideStrategy();
				return;
			}



			var adc = my.game.char + (my.game.subChar ? ("|" + my.game.subChar) : "");
			var regex;

			// Dynamic Regex Construction for Gaon/Second/First Rules
			// getChar() 우선순위: middle > first > second > default
			// 조합에 따라 연결 위치가 달라지므로 케이스별 분기
			var needJSCheck = false; // true면 DB에서 느슨하게 가져온 뒤 JS에서 getChar() 검증

			if (my.opts.middle) {
				// 미들: 길이에 따라 위치가 변동 → 정규식 불가, JS 필터링
				needJSCheck = true;
				if (isRev) {
					regex = `^.*${preferredChar}.*(${adc})$`;
				} else {
					regex = `^(${adc}).*${preferredChar}.*$`;
				}
			} else if (my.opts.first && my.opts.second) {
				// 첫말+세컨드: 위치 고정 (끝말:idx=1, 앞말:idx=len-2)
				if (isRev) {
					// KAP+first+second: preferredChar at len-2
					regex = `^(${adc}).*${preferredChar}.$`;
				} else {
					// 끝말+first+second: preferredChar at idx=1
					regex = `^.${preferredChar}.*(${adc})$`;
				}
			} else if (my.opts.first) {
				// 첫말만: 위치 고정 (끝말:idx=0, 앞말:idx=len-1)
				if (isRev) {
					regex = `^(${adc}).*${preferredChar}$`;
				} else {
					regex = `^${preferredChar}.*(${adc})$`;
				}
			} else if (my.opts.second) {
				// 세컨드만: 위치 고정 (끝말:idx=len-2, 앞말:idx=1)
				if (isRev) {
					regex = `^.${preferredChar}.*(${adc})$`;
				} else {
					regex = `^(${adc}).*${preferredChar}.$`;
				}
			} else {
				if (isRev) {
					// Ends with game char (adc), starts with preferred char
					var midPattern = ".*";
					if (my.game.wordLength) {
						var midLen = Math.max(0, my.game.wordLength - 2);
						midPattern = `.{${midLen}}`;
					}
					regex = `^${preferredChar}${midPattern}(${adc})$`;
				} else {
					// Starts with game char (adc), ends with preferred char
					var midPattern = ".*";
					if (my.game.wordLength) {
						var midLen = Math.max(0, my.game.wordLength - 2);
						midPattern = `.{${midLen}}`;
					}
					regex = `^(${adc})${midPattern}${preferredChar}$`;
				}
			}

			var query = [
				['_id', new RegExp(regex)]
			];
			var flagMask = 0;

			// Injeong/Loanword: flag 필드는 언어 공통이므로 ko/en/ja 모두 적용
			if (!my.opts.injeong) flagMask |= Const.KOR_FLAG.INJEONG;
			if (my.opts.loanword) flagMask |= Const.KOR_FLAG.LOANWORD;

			// Apply Rule Filters
			if (my.rule.lang == "ko") {
				// Strict: If ON, exclude SPACED, SATURI, OLD, MUNHWA
				if (my.opts.allpos) {
					// allpos: 품사 필터 없음
				} else if (my.opts.strict) {
					flagMask |= (Const.KOR_FLAG.SPACED | Const.KOR_FLAG.SATURI | Const.KOR_FLAG.OLD | Const.KOR_FLAG.MUNHWA);
					query.push(['type', Const.KOR_STRICT]);
				} else {
					query.push(['type', Const.KOR_GROUP]);
				}
			} else if (my.rule.lang == "en") {
				// English rules
				query.push(['_id', Const.ENG_ID]);
			}

			if (flagMask > 0) {
				query.push(['flag', {
					'$nand': flagMask
				}]);
			}

			// needJSCheck: DB에서 넉넉히 가져온 뒤 JS에서 getChar() 위치 필터링
			var dbLimit = needJSCheck ? 200 : 20;
			util.ctx.DB.kkutu[my.rule.lang].find(
				...query
			).limit(dbLimit).on(function (list) {
				// Filter done words + 미들 위치 검증
				if (list && list.length) {
					var minLen = 1;
					var maxLen = ROBOT_LENGTH_LIMIT[level];
					// nolong 모드: 최대 8글자
					if (my.opts.nolong) {
						maxLen = Math.min(maxLen, 8);
					}
					// noshort 모드: 최소 9글자, level 0,1 봇은 최대 12글자로 확장
					if (my.opts.noshort) {
						minLen = 9;
						if (level <= 1) {
							maxLen = Math.max(maxLen, 12);
						}
					}
					// no2 모드: 최소 3글자
					if (my.opts.no2) {
						minLen = Math.max(minLen, 3);
					}
					list = list.filter(function (w) {
						if (my.game.wordLength > 0 && w._id.length !== my.game.wordLength) return false;
						var wLen = w._id.length;
						if (Const.GAME_TYPE[my.mode] === 'KJM') {
							// KJM: ROBOT_LENGTH_LIMIT은 원 문자열 기준
							if (wLen > ROBOT_LENGTH_LIMIT[level]) return false;
							// nolong/noshort/no2는 자모 길이 기준 (submit 검증과 일치)
							if (my.opts.nolong || my.opts.noshort || my.opts.no2) {
								var _jl = Const.decomposeToJamo(w._id).length;
								if (my.opts.nolong && _jl >= 9) return false;
								if (my.opts.noshort && _jl <= 8) return false;
								if (my.opts.no2 && _jl <= 2) return false;
							}
						} else {
							if (wLen < minLen || wLen > maxLen) return false;
						}
						if (robot._done.has(w._id)) return false;
						// JS 위치 검증: getChar()로 실제 연결 글자를 구해서 preferredChar와 비교
						if (needJSCheck) {
							var linkChar = getChar.call(my, w._id);
							if (linkChar !== preferredChar) return false;
						}
						return true;
					});
				}

				if (list && list.length > 0) {
					// Shuffle the list to add randomness
					list = shuffle(list);
					robot.data._usingPreferredChar = true;
					pickList(list);
				} else {
					decideStrategy();
				}
			});
		});
	} else {
		decideStrategy();
	}
	}

	// 다음 차례가 같은 팀이면 공격하지 않는다 (decideStrategy의 팀 검사와 같은 규칙)
	function nextIsTeammate() {
		var currentTeam = robot.game.team || 0;
		if (currentTeam === 0 && !my.opts.randomturn) return false;
		var nextPlayer = my.game.seq[(my.game.turn + 1) % my.game.seq.length];
		if (typeof nextPlayer === 'string') nextPlayer = util.ctx.DIC[nextPlayer];
		if (!nextPlayer) return false;
		var nextTeam = nextPlayer.robot ? (nextPlayer.game.team || 0) : (nextPlayer.team || 0);
		return nextTeam !== 0 && nextTeam === currentTeam;
	}

	// 레벨 5 후보 선택. 낼 만한 단어는 classic-table.js에서 가져오고, 상대가 이을 수 있는 단어 수(한방/공격)는
	// 방 옵션에 맞춰 stats 테이블(countNextWords)로 여기서 계산한다. 폴백해야 하면 null.
	function level5Candidates() {
		var none = Promise.resolve(null);
		var mode = ClassicTable.MODES[Const.GAME_TYPE[my.mode]];
		var o = my.opts;
		if (!mode || mode.lang !== my.rule.lang || !ClassicTable.isReady(mode.lang)) return none;
		// 연결 글자가 바뀌거나 두음 규칙이 달라지는 옵션은 테이블이 다루지 않는다
		if (o.unknown || o.middle || o.first || o.second || o.random || o.nodueum || o.freedueum || o.robloxduum || o.vowelinv || o.nododoli) return none;
		if (my.game.linkOverride || !my.game.chain || !my.game.seq) return none;
		var link = my.game.char;
		if (!link || link.length !== 1) return none;

		var lang = mode.lang;
		var dir = mode.dir;
		var chain = my.game.chain;
		var chainSet = new Set(chain);
		var state = getMannerState(o);
		var wl = my.game.wordLength || 0;
		var mission = null;
		if (typeof my.game.mission === "string" && ClassicTable.MISSION_CHARS[lang].indexOf(my.game.mission) >= 0 && !(lang === "ko" && o.easymission)) {
			mission = my.game.mission;
		}

		var entries = [link];
		var sub = getSubChar.call(my, link);
		if (sub) sub.split("|").forEach(function (c) { if (c && entries.indexOf(c) < 0) entries.push(c); });

		function lenOK(len) {
			if (wl) return len === wl;
			if (o.nolong && len > 8) return false;
			if (o.noshort && len < 9) return false;
			if (o.no2 && len < 3) return false;
			return true;
		}

		var seen = new Set();
		var cands = [];
		function add(list) {
			list.forEach(function (it) {
				if (seen.has(it._id)) return;
				seen.add(it._id);
				if (!ClassicTable.isValid(state, it.wflag) || !lenOK(it.len)) return;
				if (chainSet.has(it._id) || robot._done.has(it._id)) return;
				cands.push(it);
			});
		}
		entries.forEach(function (c) {
			ClassicTable.CLASSES.forEach(function (cl) {
				add(ClassicTable.get(lang, dir, c, "V", cl));
				add(ClassicTable.get(lang, dir, c, wl ? "B" : "A", cl));
			});
			if (mission) add(ClassicTable.get(lang, dir, c, "M", mission));
		});
		if (!cands.length) return none;

		var exitChars = [];
		cands.forEach(function (it) { if (exitChars.indexOf(it.exitc) < 0) exitChars.push(it.exitc); });
		return Promise.all(exitChars.map(countNextWords)).then(function (counts) {
			var countOf = {};
			exitChars.forEach(function (e, idx) { countOf[e] = counts[idx]; });

			var minRem = isMannerLike(o) ? getMannerMinRemaining(o) : (my.game.roundChainCount < 1 ? 1 : 0); // 첫 턴은 항상 매너 검사
			var chainLen = chain.length;
			var list = [];
			cands.forEach(function (it) {
				var word = it._id;
				// 상대가 이을 글자(exit 글자와 두음 대체 글자)로 시작/끝나는, 이미 나온 단어와 이 단어 자신을 뺀 남은 수
				var eset = [it.exitc];
				var esc = getSubChar.call(my, it.exitc);
				if (esc) esc.split("|").forEach(function (c) { if (c && eset.indexOf(c) < 0) eset.push(c); });
				var used = 0;
				chain.forEach(function (cw) {
					if (eset.indexOf(dir === "E" ? cw.charAt(0) : cw.charAt(cw.length - 1)) >= 0) used++;
				});
				var self = dir === "E" ? word.charAt(0) : word.charAt(word.length - 1);
				var remaining = countOf[it.exitc] - used - (eset.indexOf(self) >= 0 ? 1 : 0);
				if (remaining < minRem) return;

				var mc = 0;
				if (mission) for (var k = 0; k < word.length; k++) if (word.charAt(k) === mission) mc++;
				// getPreScore + 미션 보너스(글자당 30%)와 같은 가치
				var value = (Math.pow(5 + 7 * it.len, 0.74) + 1.18 * chainLen) * (1 + 0.3 * mc);
				list.push({ _id: word, hit: it.hit, value: value, remaining: remaining, len: it.len });
			});

			// 공격적인 성격이면 한방(가장 긴 것) > 공격(남은 단어가 적은 순) > 점수, 아니면 점수만
			// (첫 턴에도 공격은 허용하지만 한방은 위의 minRem으로 이미 걸러진다)
			var aggressive = personality > 0 && !robot.fastMode && !nextIsTeammate();
			list.sort(function (a, b) {
				if (aggressive) {
					var ta = a.remaining <= 0 ? 0 : (a.remaining <= 5 ? 1 : 2);
					var tb = b.remaining <= 0 ? 0 : (b.remaining <= 5 ? 1 : 2);
					if (ta !== tb) return ta - tb;
					if (ta === 0 && a.len !== b.len) return b.len - a.len; // 한방: 가장 긴 단어
					if (ta === 1 && a.remaining !== b.remaining) return a.remaining - b.remaining; // 공격: 끝 글자 뒤로 이을 단어가 가장 적은 것
				}
				return b.value - a.value || b.hit - a.hit;
			});
			return list;
		});
	}

	function decideStrategy() {
		// Validate game state
		if (!my.game || !my.game.seq) {
			console.error(`[BOT] ERROR: Game state is invalid (game.seq is undefined). Aborting bot action.`);
			return;
		}

		// KKU 모드: 별도의 간단한 봇 로직 사용
		if (isKKU) {
			executeKKUBot();
			return;
		}

		// KJM 모드: 스탯 테이블 없음, ATTACK 전략 불가
		if (Const.GAME_TYPE[my.mode] === 'KJM') {
			executeStrategy("NORMAL");
			return;
		}

		var strategy = "NORMAL";
		var isKKT = (Const.GAME_TYPE[my.mode] == "KKT" || Const.GAME_TYPE[my.mode] == "EKK" || Const.GAME_TYPE[my.mode] == "KAK" || Const.GAME_TYPE[my.mode] == "EAK");
		var isJa = my.rule.lang === 'ja';
		var decided = false;

		// 첫 턴: 매너 체크와 같은 이유로 Attack 전략 금지
		if (my.game.roundChainCount < 1) {
			strategy = "NORMAL";
			decided = true;
		}

		// Force Retry Logic (일본어는 공격 통계가 없으므로 ATTACK을 강제하지 않음 — 이후 우선순위에서 NORMAL/LONG으로 결정됨)
		if (!decided && robot.data.retryCount > 0 && !isJa) {
			decided = true;
			strategy = "ATTACK";
		}

		// Mode Constraints
		// 일본어는 공격 성향 자체가 없으므로 매너모드와 동일하게 취급 (공격만 금지, LONG은 허용)
		var mannerMode = isMannerLike(my.opts) || isJa;

		// 젠틀 모드: 공격만 금지 (LONG 전략은 매너/젠틀에 영향받지 않음)
		// mannerMode가 이미 isMannerLike(my.opts)로 설정되어 allowAttack에서 처리됨

		// Team Check: Disable attack if next player is teammate
		var currentTeam = robot.game.team || 0;

		if (currentTeam !== 0 || my.opts.randomturn) {
			var nextTurnIndex = (my.game.turn + 1) % my.game.seq.length;
			var nextPlayer = my.game.seq[nextTurnIndex];

			if (typeof nextPlayer === 'string') {
				nextPlayer = util.ctx.DIC[nextPlayer];
			}

			if (nextPlayer) {
				var nextTeam = nextPlayer.robot ? (nextPlayer.game.team || 0) : (nextPlayer.team || 0);

				if (nextTeam !== 0 && nextTeam === currentTeam) {
					strategy = "NORMAL";
					decided = true;
				} else {
				}
			} else {
			}
		} else {
		}

		// First/Random Rules: Disable Attack
		if (!decided && (my.opts.first || my.opts.random)) {
			strategy = "NORMAL"; // Always Normal
			decided = true;
			// Personality Override if Aggressive (>0 -> 0)
			if (personality > 0) personality = 0;
		}

		var effPersonality = personality;
		if (isKKT && effPersonality < 0) effPersonality = 0; // KKT: No Long Word personality

		// Priority 2: Personality Check
		if (!decided && effPersonality !== 0 && level >= 2) {
			var roll = Math.random();
			var prob = PERSONALITY_CONST[level] * Math.abs(effPersonality);
			if (roll < prob) {
				// 매너 모드에서는 공격만 금지
				var allowAttack = !mannerMode;

				if (effPersonality > 0 && allowAttack) strategy = "ATTACK";
				else if (effPersonality < 0 && !isKKT) strategy = "LONG";
				else strategy = "NORMAL"; // Fallback if Attack is blocked or conditions met

				if (strategy !== "NORMAL") decided = true;
			}
		}

		// Priority 3: Fallback (Special Move vs Normal)
		if (!decided && level >= 2) {
			var roll = Math.random();
			var prob = SPECIAL_MOVE_PROB[level];
			if (roll < prob) {
				// 매너 모드에서는 공격만 금지
				var allowAttack = !mannerMode;

				// KKU 모드: 스페셜 무브는 항상 LONG 전략
				if (isKKU) {
					strategy = "LONG";
				}
				// Special Move Triggered
				else if (isKKT && allowAttack) strategy = "ATTACK";
				else {
					// For non-KKT, pick randomly between ATTACK and LONG
					// Also check first turn for Attack
					if (Math.random() < 0.5 && allowAttack) strategy = "ATTACK";
					else strategy = "LONG";
				}
			} else {
				// Normal Strategy
				strategy = "NORMAL";
			}
		}

		// 빠른 모드: ATTACK/LONG 전략 금지
		if (robot.fastMode && (strategy === "ATTACK" || strategy === "LONG")) strategy = "NORMAL";

		executeStrategy(strategy);
	}

	function executeStrategy(strategy) {
		var isKKT = (Const.GAME_TYPE[my.mode] == "KKT" || Const.GAME_TYPE[my.mode] == "EKK");
		var limitMultiplier = 1;
		if (strategy === "ATTACK" || strategy === "LONG") limitMultiplier = 4; // Fetch 4x for advanced selection (2x Freq + 2x Random)

		var sort = (strategy === "LONG") ? {
			'length(_id)': -1
		} : null;

		getAuto.call(my, my.game.char, my.game.subChar, 2, limitMultiplier, sort).then(function (list) {
			// DB 조회 중 게임이 끝나면 game.seq 등이 지워지므로 더 진행하지 않는다
			if (!my.game.seq) return;
			if (list) {
				// Filter by length limit and done list
				// EKT 3-gram 모드: 최소 4글자 이상 필터 추가
				var minLen = 1;
				var maxLen = ROBOT_LENGTH_LIMIT[level];
				if (Const.GAME_TYPE[my.mode] === 'EKT' && my.game.ektTrigramMode) {
					minLen = 4;
				}
				// nolong 모드: 최대 8글자
				if (my.opts.nolong) {
					maxLen = Math.min(maxLen, 8);
				}
				// noshort 모드: 최소 9글자, level 0,1 봇은 최대 12글자로 확장
				if (my.opts.noshort) {
					minLen = Math.max(minLen, 9);
					if (level <= 1) {
						maxLen = Math.max(maxLen, 12);
					}
				}
				// no2 모드: 최소 3글자
				if (my.opts.no2) {
					minLen = Math.max(minLen, 3);
				}
				list = list.filter(function (w) {
					if (my.game.wordLength > 0 && w._id.length !== my.game.wordLength) return false;
					var wLen = w._id.length;
					if (Const.GAME_TYPE[my.mode] === 'KJM') {
						// KJM: ROBOT_LENGTH_LIMIT은 원 문자열 기준
						if (wLen > ROBOT_LENGTH_LIMIT[level]) return false;
						// nolong/noshort/no2는 자모 길이 기준 (submit 검증과 일치)
						if (my.opts.nolong || my.opts.noshort || my.opts.no2) {
							var _jl = Const.decomposeToJamo(w._id).length;
							if (my.opts.nolong && _jl >= 9) return false;
							if (my.opts.noshort && _jl <= 8) return false;
							if (my.opts.no2 && _jl <= 2) return false;
						}
					} else {
						if (wLen < minLen || wLen > maxLen) return false;
					}
					if (robot._done.has(w._id)) return false;
					if (my.opts.nododoli && isDodoli.call(my, w._id)) return false;
					if (my.opts.noswear && ctx.checkSwearWords && ctx.checkSwearWords(w._id).length > 0) return false;
					// JSH/JKT(일본어 끝말잇기 계열): ん으로 끝나는 단어는 다음 사람이 이을 수 없으므로 봇도 제출 금지
					if ((Const.GAME_TYPE[my.mode] === 'JSH' || Const.GAME_TYPE[my.mode] === 'JKT') && w._id.slice(-1) === 'ん') return false;
					return true;
				});

				if (list.length === 0) {
					if (strategy !== "NORMAL") {
						executeStrategy("NORMAL");
					} else {
						denied();
					}
					return;
				}

				if (strategy === "LONG") {
					// 2x Frequency + 2x Random logic
					// Sort by Hit DESC first to identify "Frequency" pool
					// list.sort(function (a, b) { return b.hit - a.hit; }); 
					// User requested: Use DB sort. So 'list' is already sorted by Length DESC.

					// Just pick top ones.
					var top = list.slice(0, 30);
					pickList(shuffle(top)); // Pick randomly from top 30
				} else if (strategy === "ATTACK") {
					// Optimized Attack Strategy: Tiered Reverse Search
					// Tier 1: Priority + One-shots (Count 0)
					// Tier 2: Soft Killers (Count 1-3)

					getAttackChars(my).then(function (tiers) {
						var tier1 = tiers.tier1 || [];
						var tier2 = tiers.tier2 || [];

						// Level-based Constraints
						var heuristicRatio = 1.0;
						var tier2StartProb = 0.0;

						if (level <= 2) {
							heuristicRatio = 0.25;
							tier2StartProb = 0.5;
						} else if (level === 3) {
							heuristicRatio = 0.5;
							tier2StartProb = 0.25;
						}

						// Shuffle Tiers but keeping Priority Chars at the front
						// This ensures that when we slice (e.g. top 150), the Priority chars are included.
						function postShuffle(list) {
							var pList = [];
							var mList = [];
							if (my.rule.lang === 'ko') {
								pList = isRev ? PRIORITY_KAP_ATTACK_CHARS : PRIORITY_ATTACK_CHARS;
								mList = isRev ? PRIORITY_KAP_ATTACK_CHARS_MANNER : PRIORITY_ATTACK_CHARS_MANNER;
							} else {
								if (isRev) {
									pList = PRIORITY_KAP_ATTACK_CHARS_EN;
								} else {
									pList = PRIORITY_ATTACK_CHARS_EN;
									mList = PRIORITY_ATTACK_CHARS_MANNER_EN;
								}
							}

							var pSlice = pList ? pList.slice(0, Math.ceil(pList.length * heuristicRatio)) : [];
							var mSlice = mList ? mList.slice(0, Math.ceil(mList.length * heuristicRatio)) : [];
							var allP = new Set(pSlice.concat(mSlice));

							var p = [],
								n = [];
							list.forEach(c => {
								if (allP.has(c)) p.push(c);
								else n.push(c);
							});
							// Shuffle both parts separately, but put Priority part first
							return shuffle(p).concat(shuffle(n));
						}

						tier1 = postShuffle(tier1);
						tier2 = postShuffle(tier2);

						// Helper to perform attack search (Optimized: Shuffle -> Slice -> Single Query)
						// Initialize Priority Set for Smart Shuffle
						var prioritySet = new Set();
						(function initPrioritySet() {
							var pList = [];
							var mList = [];

							if (my.rule.lang === 'ko') {
								pList = isRev ? PRIORITY_KAP_ATTACK_CHARS : PRIORITY_ATTACK_CHARS;
								mList = isRev ? PRIORITY_KAP_ATTACK_CHARS_MANNER : PRIORITY_ATTACK_CHARS_MANNER;
							} else {
								if (isRev) {
									pList = PRIORITY_KAP_ATTACK_CHARS_EN;
								} else {
									pList = PRIORITY_ATTACK_CHARS_EN;
									mList = PRIORITY_ATTACK_CHARS_MANNER_EN;
								}
							}

							var pSlice = pList ? pList.slice(0, Math.ceil(pList.length * heuristicRatio)) : [];
							var mSlice = mList ? mList.slice(0, Math.ceil(mList.length * heuristicRatio)) : [];
							pSlice.forEach(c => prioritySet.add(c));
							mSlice.forEach(c => prioritySet.add(c));
						})();

						function tryAttack(killers, nextStepCallback) {
							if (my.rule.lang === "ko") tryAttackKO(killers, nextStepCallback);
							else tryAttackEN(killers, nextStepCallback);
						}

						function processList(list, nextStepCallback) {
							if (list && list.length) {
								list = list.filter(function (w) {
									// EKT 3-gram 모드: 최소 4글자 이상 필터
									var minLen = (Const.GAME_TYPE[my.mode] === 'EKT' && my.game.ektTrigramMode) ? 4 : 1;
									var maxLen = ROBOT_LENGTH_LIMIT[level];

									// nolong 모드: 최대 8글자
									if (my.opts.nolong) {
										maxLen = Math.min(maxLen, 8);
									}
									// noshort 모드: 최소 9글자, level 0,1 봇은 최대 12글자로 확장
									if (my.opts.noshort) {
										minLen = Math.max(minLen, 9);
										if (level <= 1) {
											maxLen = Math.max(maxLen, 12);
										}
									}
									// no2 모드: 최소 3글자
									if (my.opts.no2) {
										minLen = Math.max(minLen, 3);
									}
									if (my.game.wordLength > 0 && w._id.length !== my.game.wordLength) return false;
									if (w._id.length < minLen || w._id.length > maxLen) return false;
									if (robot._done.has(w._id)) return false;
									if (my.opts.nododoli && isDodoli.call(my, w._id)) return false;
									if (my.opts.noswear && ctx.checkSwearWords && ctx.checkSwearWords(w._id).length > 0) return false;
									return true;
								});

								if (list.length > 0) {

									if (Const.GAME_TYPE[my.mode] === "KSH" && my.game.seq && my.game.seq.length === 2) {
										var safe = list.filter(w => !DUBANG.includes(w._id.slice(-1)));
										var unsafe = list.filter(w => DUBANG.includes(w._id.slice(-1)));

										if (safe.length > 0) {
											list = smartShuffle(safe).concat(smartShuffle(unsafe));
										} else {
											list = smartShuffle(unsafe);
										}
									} else if (Const.GAME_TYPE[my.mode] === "KSH" && my.opts.freedueum) {
										var safe = list.filter(w => !AVOID_FD.includes(w._id.slice(-1)));
										var unsafe = list.filter(w => AVOID_FD.includes(w._id.slice(-1)));

										if (safe.length > 0) {
											list = smartShuffle(safe).concat(smartShuffle(unsafe));
										} else {
											list = smartShuffle(unsafe);
										}
									} else if (Const.GAME_TYPE[my.mode] === "KAP" && my.game.seq && my.game.seq.length === 2) {
										var safe = list.filter(w => !DUBANG_KAP.includes(w._id.charAt(0)));
										var unsafe = list.filter(w => DUBANG_KAP.includes(w._id.charAt(0)));

										if (safe.length > 0) {
											list = smartShuffle(safe).concat(smartShuffle(unsafe));
										} else {
											list = smartShuffle(unsafe);
										}
									} else {
										list = smartShuffle(list);
									}

									if (list.length > 0) pickList(list);
									else nextStepCallback();
								} else {
									nextStepCallback();
								}
							} else {
								nextStepCallback();
							}
						}

						function smartShuffle(list) {
							// Determine "Killer Char" for each word and check against prioritySet
							// Logic matches tryAttackKO: Standard/KKT/KSH checks last char. KAP checks first char.
							// Middle/Second logic is complex, so we skip prioritization for them (fallback to random).
							if (my.opts.middle || my.opts.second) return shuffle(list);
							if (prioritySet.size === 0) return shuffle(list);

							var p = [], n = [];
							list.forEach(function (w) {
								var char = "";
								if (isRev) char = w._id.charAt(0);
								else char = w._id.slice(-1);

								if (prioritySet.has(char)) p.push(w);
								else n.push(w);
							});

							return shuffle(p).concat(shuffle(n));
						}

						function tryAttackKO(killers, nextStepCallback) {
							if (!killers || killers.length === 0) return nextStepCallback();

							// Optimization: For Middle/Second rules, use ONLY Heuristics
							if (my.opts.middle || my.opts.second) {
								var heuristicSet = new Set();
								var pList = isRev ? PRIORITY_KAP_ATTACK_CHARS : PRIORITY_ATTACK_CHARS;
								var mList = isRev ? PRIORITY_KAP_ATTACK_CHARS_MANNER : PRIORITY_ATTACK_CHARS_MANNER;

								var pSlice = pList ? pList.slice(0, Math.ceil(pList.length * heuristicRatio)) : [];
								var mSlice = mList ? mList.slice(0, Math.ceil(mList.length * heuristicRatio)) : [];

								pSlice.forEach(c => heuristicSet.add(c));
								mSlice.forEach(c => heuristicSet.add(c));

								if (heuristicSet.size > 0) {
									killers = killers.filter(k => heuristicSet.has(k));
								}
								// 숫자도 공격 대상에 추가 (세컨드/미들에서 숫자가 오면 이을 글자가 거의 없음)
								["0","1","2","3","4","5","6","7","8","9"].forEach(function(n) {
									if (killers.indexOf(n) === -1) killers.push(n);
								});
							}

							// 자유 두음법칙 + KSH: AVOID_FD 글자 제외
							if ((Const.GAME_TYPE[my.mode] === "KSH" || Const.GAME_TYPE[my.mode] === "KKT") && my.opts.freedueum) {
								killers = killers.filter(k => !AVOID_FD.includes(k));
								if (killers.length === 0) return nextStepCallback();
							}

							// 모음 반전: AVOID_VI 글자 제외
							if (my.opts.vowelinv) {
								killers = killers.filter(k => !AVOID_VI.includes(k));
								if (killers.length === 0) return nextStepCallback();
							}

							var subsetSize = Math.max(10, Math.floor(150 * heuristicRatio));
							var subset = killers.slice(0, subsetSize);
							if (subset.length === 0) return nextStepCallback();

							var killerString = subset.join("").replace(/[\[\]\^\-\\]/g, "\\$&");
							var adc = escapeRegExp(my.game.char) + (my.game.subChar ? ("|" + my.game.subChar.split("|").map(escapeRegExp).join("|")) : "");
							var regex;

							if (my.opts.middle || my.opts.second) {
								var patterns = [];
								var minLen = 2; // Min word length
								var maxLen = ROBOT_LENGTH_LIMIT[level];

								// Fixed Word Length (KKT/Sami)
								if (my.game.wordLength > 0) {
									minLen = my.game.wordLength;
									maxLen = my.game.wordLength;
								} else {
									// Optimization: Cap Length at 20 for Complex Rules (Middle/Second)
									// Generating 50+ patterns kills performance. 20 is enough for attacks.
									if (maxLen > 20) maxLen = 20;
								}

								for (var len = minLen; len <= maxLen; len++) {
									var idx = -1;
									// Logic must match getChar shared block
									if (my.opts.middle && my.opts.second) {
										if (len % 2 !== 0) idx = Math.floor(len / 2);
										else idx = isRev ? (len / 2) : (len / 2 - 1);
									} else if (my.opts.middle) {
										if (len % 2 !== 0) idx = Math.floor(len / 2);
										else idx = isRev ? (len / 2 - 1) : (len / 2);
									} else { // Second only
										idx = isRev ? 1 : (len - 2);
									}

									if (idx >= 0 && idx < len) {
										// Pattern: .{idx}(killerString).{rest}
										var pre = idx;
										var post = len - 1 - idx;
										patterns.push(`.{${pre}}[${killerString}].{${post}}`);
									}
								}

								if (patterns.length > 0) {
									if (isRev) {
										// Ends with adc: (?=.*adc$)...
										regex = `^(?=.*(${adc})$)(${patterns.join('|')})$`;
									} else {
										// Starts with adc: (?=adc)...
										regex = `^(?=(${adc}))(${patterns.join('|')})$`;
									}
								} else {
									// Fallback
									if (isRev) regex = `^[${killerString}].*(${adc})$`;
									else regex = `^(${adc}).*[${killerString}]$`;
								}
							} else {
								var middlePattern = ".*";
								if (my.game.wordLength) {
									var midLen = Math.max(0, my.game.wordLength - 2);
									middlePattern = `.{${midLen}}`;
								}

								if (isRev) {
									regex = `^[${killerString}]${middlePattern}(${adc})$`;
								} else {
									regex = `^(${adc})${middlePattern}[${killerString}]$`;
								}
							}


							var query = [
								['_id', new RegExp(regex)]
							];
							var flagMask = ((my.game.history && my.game.history.length > 0) ? Const.KOR_FLAG.DELETED : 0);

							if (!my.opts.injeong) flagMask |= Const.KOR_FLAG.INJEONG;
							if (my.opts.loanword) flagMask |= Const.KOR_FLAG.LOANWORD;

							if (my.opts.allpos) {
								// allpos: 품사 필터 없음
							} else if (my.opts.strict) {
								flagMask |= (Const.KOR_FLAG.SPACED | Const.KOR_FLAG.SATURI | Const.KOR_FLAG.OLD | Const.KOR_FLAG.MUNHWA);
								query.push(['type', Const.KOR_STRICT]);
							} else {
								query.push(['type', Const.KOR_GROUP]);
							}

							if (flagMask > 0) query.push(['flag', {
								'$nand': flagMask
							}]);

							util.ctx.DB.kkutu['ko'].find(...query).limit(200).on(function (list) {
								processList(list, nextStepCallback);
							});
						}

						function tryAttackEN(killers, nextStepCallback) {
							if (!killers || killers.length === 0) return nextStepCallback();

							// Optimization: For Middle/Second rules, use ONLY Heuristics (Top 25)
							if (my.opts.middle || my.opts.second) {
								var heuristicSet = new Set();
								var hList = [];
								if (typeof PRIORITY_ATTACK_CHARS_EN !== 'undefined') hList = hList.concat(PRIORITY_ATTACK_CHARS_EN);
								if (typeof PRIORITY_ATTACK_CHARS_MANNER_EN !== 'undefined') hList = hList.concat(PRIORITY_ATTACK_CHARS_MANNER_EN);

								// Limit by Heuristic Ratio and Max 25
								var limitLen = Math.ceil(hList.length * heuristicRatio);
								if (limitLen > 25) limitLen = 25;
								hList = hList.slice(0, limitLen);

								hList.forEach(c => heuristicSet.add(c));

								// Strict Filter: If heuristics exist, use ONLY them.
								if (heuristicSet.size > 0) {
									killers = killers.filter(k => heuristicSet.has(k));
								} else {
									killers = [];
								}
							}

							if (killers.length === 0) return nextStepCallback();

							var subsetSize = Math.max(10, Math.floor(150 * heuristicRatio));
							var subset = killers.slice(0, subsetSize);
							if (subset.length === 0) return nextStepCallback();

							var adc = escapeRegExp(my.game.char) + (my.game.subChar ? ("|" + my.game.subChar.split("|").map(escapeRegExp).join("|")) : "");
							var killerPattern = subset.join("|");

							var regex;
							if (my.opts.middle || my.opts.second) {
								var patterns = [];
								var minLen = 2;
								var maxLen = ROBOT_LENGTH_LIMIT[level];

								// Fixed Word Length (EKK/Sami)
								if (my.game.wordLength > 0) {
									minLen = my.game.wordLength;
									maxLen = my.game.wordLength;
								} else {
									// Optimization: Cap to 20
									if (maxLen > 20) maxLen = 20;
								}
								var isEKT = Const.GAME_TYPE[my.mode] === "EKT";

								for (var len = minLen; len <= maxLen; len++) {
									var idx = -1;
									var rStart = -1;
									var linkLen = isEKT ? 3 : 1;

									if (isEKT) {
										// EKT Specific Logic (from getChar)
										if (my.opts.middle) {
											if (len % 2 !== 0) {
												idx = Math.floor(len / 2);
												rStart = idx - 1;
											} else {
												idx = len / 2;
												rStart = idx - 1;
											}
										} else if (my.opts.second) {
											// EKT Second:
											// if len >= 4: Link = text.slice(len - 4, len - 1) -> Start len-4, Len 3
											// if len === 3: Link = text -> Start 0, Len 3
											if (len >= 4) rStart = len - 4;
											else if (len === 3) rStart = 0;
										}
									} else {
										// EKK / General Logic (from getChar)
										// English EKK usually uses same logic as Korean (1 char link)
										if (my.opts.middle && my.opts.second) {
											if (len % 2 !== 0) idx = Math.floor(len / 2);
											else idx = len / 2 - 1;
										} else if (my.opts.middle) {
											if (len % 2 !== 0) idx = Math.floor(len / 2);
											else idx = len / 2; // Even: Latter
										} else { // Second only
											idx = len - 2;
										}
										rStart = idx;
									}

									if (rStart >= 0 && rStart + linkLen <= len) {
										var pre = rStart;
										var post = len - (rStart + linkLen);
										patterns.push(`.{${pre}}(${killerPattern}).{${post}}`);
									}
								}

								if (patterns.length > 0) {
									regex = `^(?=(${adc}))(${patterns.join('|')})$`;
								} else {
									regex = `^(${adc}).*(${killerPattern})$`;
								}
							} else {
								// End-to-End Attack (Normal)
								var middlePattern = ".*";
								var lenCheck = ""; // Lookahead length check

								// Fixed Word Length (EKK/Sami/KKT)
								if (my.game.wordLength > 0) {
									// Use Lookahead to strictly enforce length
									lenCheck = `(?=.{${my.game.wordLength}}$)`;
									middlePattern = ".*";
								} else if (Const.GAME_TYPE[my.mode] === "EKT") {

								}

								if (isRev) {
									regex = `^${lenCheck}(${killerPattern})${middlePattern}(${adc})$`;
								} else {
									regex = `^${lenCheck}(${adc})${middlePattern}(${killerPattern})$`;
								}
							}


							var query = [
								['_id', new RegExp(regex)]
							];
							query.push(['_id', Const.ENG_ID]);

							util.ctx.DB.kkutu['en'].find(...query).limit(200).on(function (list) {
								processList(list, nextStepCallback);
							});
						}

						// Execution Flow: Tier 1 -> Tier 2 -> Normal
						// Logic:
						// If First Turn (Chain 0): SKIP Tier 1. Go to Tier 2.
						// If Normal Turn: Start Tier 1.

						var startTier1 = true;
						if (!my.game.chain || my.game.chain.length === 0 || isMannerLike(my.opts)) {
							startTier1 = false;
						} else if (Math.random() < tier2StartProb) {
							startTier1 = false;
						}

						// Retry Tier 2 Logic Consumption
						if (robot.data.retryCount > 0) {
							startTier1 = false;
							// Do NOT delete retryCount here, as we need it for subsequent retries if this one fails too.
							// It will be cleared in turnStart or when turn ends successfully.
						}

						if (startTier1) {
							tryAttack(tier1, function () {
								tryAttack(tier2, function () {
									executeStrategy("NORMAL");
								});
							});
						} else {
							// Skip Tier 1, Start at Tier 2
							tryAttack(tier2, function () {
								executeStrategy("NORMAL");
							});
						}
					});




				} else {
					// NORMAL strategy
					list.sort(function (a, b) {
						return b.hit - a.hit;
					});
					var top = list.slice(0, ROBOT_CANDIDATE_LIMIT[level]);
					var rest = list.slice(ROBOT_CANDIDATE_LIMIT[level]);
					list = shuffle(top).concat(rest);

					// Team-based Manner Check: Apply manner filter for teammates
					var isNextTeammate = false;
					var currentTeam = robot.game.team || 0;
					if (currentTeam !== 0) {
						var nextTurnIndex = (my.game.turn + 1) % my.game.seq.length;
						var nextPlayer = my.game.seq[nextTurnIndex];
						if (typeof nextPlayer === 'string') {
							nextPlayer = util.ctx.DIC[nextPlayer];
						}
						if (nextPlayer) {
							var nextTeam = nextPlayer.robot ? (nextPlayer.game.team || 0) : (nextPlayer.team || 0);
							if (nextTeam !== 0 && nextTeam === currentTeam) {
								isNextTeammate = true;
							}
						}
					}

					var isEKT = Const.GAME_TYPE[my.mode] === 'EKT';
					// 일본어는 매너 통계 테이블이 없고 매너/한방 개념 자체가 없으므로 매너 필터를 적용하지 않음 (영어 끝말잇기·앞말잇기도 매너 표를 보지 않음)
					var needsMannerFilter = my.rule.lang !== 'ja' && !skipsMannerTable(my) && (isMannerLike(my.opts) || isNextTeammate);
					var useEKTManner = needsMannerFilter && isEKT && my.game.ektTrigramMode;
					var useGeneralManner = needsMannerFilter && !useEKTManner;

					if (useEKTManner) {
						filterEKTManner(list).then(function (filtered) {
							if (filtered.length > 0) {
								pickList(filtered);
							} else {
								denied();
							}
						});
					} else if (useGeneralManner) {
						filterManner(list).then(function (filtered) {
							if (filtered.length > 0) {
								pickList(filtered);
							} else {
								denied();
							}
						});
					} else {
						pickList(list);
					}
				}
			} else {
				denied();
			}
		});
	}

	// General Manner Filter: Check if next word exists (connectivity check)
	function filterManner(list) {
		return new Promise(function (resolve) {
			if (!list || list.length === 0) return resolve([]);

			// For KKU mode, we use a simple check (already handled in executeKKUBot, but adding here just in case)
			// For standard modes (KKT, KSH, etc.), we use the stats table.
			// 에티켓: 항상 injeong OFF 강제
			var state = getMannerState(my.opts);
			// Note: freedueum bit (8) is not in standard stats tables 0-7, usually handled by query or separate check.
			// Start/End stats cols usually cover standard rules.

			var isKo = my.rule.lang === 'ko';
			var lang = isKo ? 'ko' : 'en';
			var isRev = !!my.rule._back;

			var col;
			if (isKo) {
				var nextLen = getNextTurnLength.call(my);
				var lenSuffix = (nextLen === 2) ? "2" : (nextLen === 3) ? "3" : (nextLen === 4) ? "4" : "all";
				col = isRev ? `end${lenSuffix}_${state}` : `start${lenSuffix}_${state}`;
			} else {
				col = `count_${state}`;
			}

			var results = [];
			var checkList = list.slice(0, 50);
			var restList = list.slice(50);
			if (checkList.length === 0) return resolve([]);

			checkList.forEach(function (w) {
				var linkChar = getChar.call(my, w._id);
				var subChar = getSubChar.call(my, linkChar);
				var charsToCheck = [linkChar];
				if (subChar) {
					subChar.split('|').forEach(function (sc) {
						if (sc && !charsToCheck.includes(sc)) charsToCheck.push(sc);
					});
				}

				var valid = false;
				charsToCheck.forEach(function (c) {
					var doc = getStatsDoc(lang, c);
					if (doc && doc[col] > 0) valid = true;
				});
				if (valid) results.push(w);
			});
			resolve(results.concat(restList));
		});
	}

	function denied() {
		if (robot._rageQuitting) return;
		// 핵 분신 봇은 한방을 받아도 글자 반복 말(charMsg)을 내지 않음 (주인 이름으로 보이므로). 패배 말은 원래 mute라 안 냄
		if (robot.hackOf) return;
		var secondMsg;
		if (robot.anger > 5) { //클래식만 다르게
			secondMsg = Const.ROBOT_ANGRY_MESSAGES[Math.floor(Math.random() * Const.ROBOT_ANGRY_MESSAGES.length)];
		} else {
			secondMsg = Const.ROBOT_DEFEAT_MESSAGES[Math.floor(Math.random() * Const.ROBOT_DEFEAT_MESSAGES.length)];
		}

		// If round is late (ended), only send Defeat Message and exit.
		// Do not send Char Message (spam) or queue any moves (after).
		if (my.game.late) {
			if (!robot.muteGame) {
				setTimeout(function () {
					robot.chat(secondMsg);
				}, 500);
			}
			return;
		}

		var char = my.game.char;
		var charMsgs = [
			`${char}${char}${char}`,
			`${char}..`,
			`${char}??`,
			`${char}... T.T`
		];

		if (isRev) {
			charMsgs = [
				`${char}${char}${char}`,
				`..${char}`,
				`??${char}`,
				`T.T ...${char}`
			];
		}

		var firstMsg = charMsgs[Math.floor(Math.random() * charMsgs.length)];

		text = firstMsg;
		after();

		if (!robot.muteGame) {
			delay += 200;

			text = secondMsg;
			after();
		}
	}

	function pickList(list) {
		if (my.game.late) return; // Prevent move after round end
		if (list && list.length > 0) {
			robot.data.candidates = list;
			robot.data.candidateIndex = 0;
			// Pick from the top of the list (since it's already sorted by Strategy)
			// For Attack: Sorted by NextCount ASC.
			// For Long: Sorted by Length DESC.
			// For Normal: Frequency/Random mix.

			var candidate = list[0];

			if (candidate) {
				w = candidate;
				text = w._id;
				delay += 500 * ROBOT_THINK_COEF[level] * Math.random() / Math.log(1.1 + Math.max(0, w.hit || 0));
				after();
			} else denied();
		} else denied();
	}

	function after() {
		if (my.game.late) return; // Prevent scheduling after round end
		delay += text.length * ROBOT_TYPE_COEF[level];
		robot._done.add(text);
		if (level >= 5) delay = Math.max(delay, 100); // 레벨 5: 최소 0.1초 텀
		my.game.robotTimer = setTimeout(my.turnRobot, delay, robot, text);
	}

	function getWishList(list) {
		var R = new Lizard.Tail();
		var wz = [];
		var res;

		for (i in list) wz.push(getWish(list[i]));
		Lizard.all(wz).then(function ($res) {
			if (!my.game.chain) return;
			$res.sort(function (a, b) {
				return a.length - b.length;
			});

			if (isMannerLike(my.opts) || !my.game.chain.length) {
				while (res = $res.shift())
					if (res.length) break;
			} else res = $res.shift();
			R.go(res ? res.char : null);
		});
		return R;
	}

	function getWish(char) {
		var R = new Lizard.Tail();

		util.ctx.DB.kkutu[my.rule.lang].find(['_id', new RegExp(isRev ? `.${escapeRegExp(char)}$` : `^${escapeRegExp(char)}.`)]).limit(10).on(function ($res) {
			R.go({
				char: char,
				length: $res.length
			});
		});
		return R;
	}
};