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

var Cluster = require("cluster");
var Const = require('../const');
var JLog = require('../sub/jjlog');
var SID = Number(process.argv[2]);
var CPU = Number(process.argv[3]); //require("os").cpus().length;

if (isNaN(SID)) {
	if (process.argv[2] == "test") {
		global.test = true;
		CPU = 1;
	} else {
		console.log(`Invalid Server ID ${process.argv[2]}`);
		process.exit(1);
	}
}
if (isNaN(CPU)) {
	console.log(`Invalid CPU Number ${process.argv[3]}`);
	process.exit(1);
}
if (Cluster.isMaster) {
	var channels = {}, chan;
	var i;

	var forkWorkers = function () {
		for (i = 0; i < CPU; i++) {
			chan = i + 1;
			channels[chan] = Cluster.fork({ SERVER_NO_FORK: true, KKUTU_PORT: Const.ROOM_PORTS[SID] + i, CHANNEL: chan });
		}
	};
	// runner.js가 띄웠으면(IPC 있음) 준비 작업(tools/prestart.js: 단어 반영·통계/봇용 표 재생성)이 끝났다는 알림을 받고 워커를 띄운다.
	// 워커는 켜질 때 그 표들을 메모리에 올리기 때문. 마스터는 바로 켜고, 표가 다 올라갈 때까지 유저 접속을 붙잡아 둔다(master.js).
	if (process.send) {
		process.on('message', function onRunnerMessage(msg) {
			if (!msg || msg.type !== 'prestart-done') return;
			process.removeListener('message', onRunnerMessage);
			JLog.info('Prestart done, forking game workers');
			forkWorkers();
		});
		process.send({ type: 'waiting-prestart' }); // 알림이 이 리스너보다 먼저 와서 놓쳤으면 러너가 다시 보내 줌
	} else {
		forkWorkers();
	}
	Cluster.on('exit', function (w) {
		for (i in channels) {
			if (channels[i] == w) {
				chan = Number(i);
				break;
			}
		}
		JLog.error(`Worker @${chan} ${w.process.pid} died`);

		// FIX: 죽은 Worker의 유저와 방을 Master에서 정리
		// 주의: 유저 정리를 먼저 해야 ROOM 참조로 채널 판별 가능
		var Master = require("./master.js");
		if (Master.cleanupDeadWorkerUsers) {
			Master.cleanupDeadWorkerUsers(chan);
		}
		if (Master.cleanupDeadWorkerRooms) {
			Master.cleanupDeadWorkerRooms(chan);
		}

		channels[chan] = Cluster.fork({ SERVER_NO_FORK: true, KKUTU_PORT: Const.ROOM_PORTS[SID] + (chan - 1), CHANNEL: chan });
	});
	process.env['KKUTU_PORT'] = (Const.MASTER_PORTS && Const.MASTER_PORTS[SID]) || (Const.MAIN_PORTS[SID] + 30);
	require("./master.js").init(SID.toString(), channels);
	require("../sub/monitor").start('master:' + SID);
} else {
	require("./slave.js");
	require("../sub/monitor").start('slave:' + process.env['KKUTU_PORT']);
}