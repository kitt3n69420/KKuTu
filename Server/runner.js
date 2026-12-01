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

const Spawn = require("child_process").spawn;
const Exec = require("child_process").exec;
const SpawnSync = require("child_process").spawnSync;
const JLog = require("./lib/sub/jjlog");
const PKG = require("./package.json");
const LANG = require("../language.json");
const SETTINGS = require("../settings.json");
const SCRIPTS = {
	'server-on': startServer,
	'server-off': stopServer,
	'program-info': () => {
		exports.send('alert', [
			`=== ${PKG.name} ===`,
			`${PKG.description}`, "",
			`Version: ${PKG.version}`,
			`Author: ${PKG.author}`,
			`License: ${PKG.license}`,
			`Repository: ${PKG.repository}`
		].join('\n'));
	},
	'program-blog': () => exports.send('external', "http://blog.jjo.kr/"),
	'program-repo': () => exports.send('external', "https://github.com/JJoriping/KKuTu"),
	'exit': () => process.exit(0)
};
exports.MAIN_MENU = [
	{
		label: LANG['menu-server'],
		submenu: [
			{
				label: LANG['menu-server-on'],
				accelerator: "CmdOrCtrl+O",
				click: () => exports.run("server-on")
			},
			{
				label: LANG['menu-server-off'],
				accelerator: "CmdOrCtrl+P",
				click: () => exports.run("server-off")
			}
		]
	},
	{
		label: LANG['menu-program'],
		submenu: [
			{
				label: LANG['menu-program-info'],
				click: () => exports.run("program-info")
			},
			{
				label: LANG['menu-program-blog'],
				click: () => exports.run("program-blog")
			},
			{
				label: LANG['menu-program-repo'],
				click: () => exports.run("program-repo")
			},
			{
				label: LANG['menu-program-dev'],
				role: "toggledevtools"
			},
			{ type: "separator" },
			{
				label: LANG['menu-program-exit'],
				accelerator: "Alt+F4",
				click: () => exports.run("exit")
			}
		]
	}
];
exports.run = (cmd) => {
	SCRIPTS[cmd]();
};
exports.send = (...argv) => {
	// override this
};

class ChildProcess {
	constructor(id, cmd, ...argv) {
		// 게임 서버(G)에는 준비 작업이 끝났다고 알릴 IPC 통로를 연다 (Game/cluster.js)
		this.process = Spawn(cmd, argv, id === 'G' ? { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] } : {});
		this.process.stdout.on('data', msg => {
			exports.send('log', 'n', msg);
		});
		this.process.stderr.on('data', msg => {
			console.error(`${id}: ${msg}`);
			exports.send('log', 'e', msg);
		});
		this.process.on('close', code => {
			let msg;

			this.process.removeAllListeners();
			JLog.error(msg = `${id}: CLOSED WITH CODE ${code}`);
			this.process = null;

			exports.send('log', 'e', msg);
			exports.send('server-status', getServerStatus());
		});
	}
	kill(sig) {
		if (this.process) this.process.kill(sig || 'SIGINT');
	}
	send(msg) {
		if (this.process && this.process.connected) this.process.send(msg);
	}
}
let webServer, gameServers, prestart;

function setCpuAffinity(pid, core) {
	if (core === undefined || core === null) return;
	var mask = 1 << core;
	if (process.platform === 'win32') {
		Exec('powershell -Command "(Get-Process -Id ' + pid + ').ProcessorAffinity = ' + mask + '"');
	} else {
		Exec('taskset -cp ' + core + ' ' + pid);
	}
}

function startServer() {
	stopServer();
	if (SETTINGS['server-name']) process.env['KKT_SV_NAME'] = SETTINGS['server-name'];

	webServer = new ChildProcess('W', "node", `${__dirname}/lib/Web/cluster.js`, SETTINGS['web-num-cpu']);
	setCpuAffinity(webServer.process.pid, SETTINGS['web-cpu-core']);
	gameServers = [];

	// 웹 서버와 게임 마스터는 바로 띄우고, tools/prestart.js(grunt 빌드, tools 파일 DB 반영, 통계·봇용 표)가 끝나면
	// 게임 서버에 알려 워커를 띄우게 한다 (Game/cluster.js). 그동안 게임 마스터는 유저 접속을 붙잡아 둔다 (Game/master.js).
	// 준비 작업이 실패해도 워커는 띄운다 (실패 내용은 prestart.js가 로그·디스코드로 남김)
	let pre = prestart = Spawn("node", [`${__dirname}/../tools/prestart.js`]);
	pre.stdout.on('data', msg => exports.send('log', 'n', msg));
	pre.stderr.on('data', msg => exports.send('log', 'e', msg));
	pre.on('error', err => exports.send('log', 'e', `P: ${err}`));
	pre.on('close', code => {
		if (prestart !== pre) return; // 그사이 서버를 끄거나 다시 켬
		prestart = null;
		exports.send('log', code ? 'e' : 'n', `P: 준비 작업 끝 (code ${code}), 게임 워커를 켭니다`);
		gameServers.forEach(gs => gs.send({ type: 'prestart-done' }));
		exports.send('server-status', getServerStatus());
	});
	startGameServers();
}
function startGameServers() {
	for (let i = 0; i < SETTINGS['game-num-inst']; i++) {
		let gs = new ChildProcess('G', "node", `${__dirname}/lib/Game/cluster.js`, i, SETTINGS['game-num-cpu']);
		setCpuAffinity(gs.process.pid, SETTINGS['game-cpu-core']);
		// 게임 서버가 알림 받을 준비를 했을 때 준비 작업이 이미 끝나 있으면 바로 알려 준다
		gs.process.on('message', msg => {
			if (msg && msg.type === 'waiting-prestart' && !prestart) gs.send({ type: 'prestart-done' });
		});
		gameServers.push(gs);
	}
	exports.send('server-status', getServerStatus());
}
function stopServer() {
	if (prestart) {
		// 준비 작업이 띄운 add_multi.js·stats_helper.js 등도 같이 끄도록 프로세스 트리째 종료
		if (process.platform === 'win32') SpawnSync('taskkill', ['/pid', String(prestart.pid), '/T', '/F']);
		else prestart.kill();
		prestart = null;
	}
	if (webServer) webServer.kill();
	if (gameServers) gameServers.forEach(v => v.kill());
}
function getServerStatus() {
	if (!webServer || !gameServers) return 0;
	// 준비 작업 중(게임 워커가 아직 없음)에는 노란색
	if (webServer.process && !prestart && gameServers.length && gameServers.every(v => v.process)) return 2;
	return 1;
}