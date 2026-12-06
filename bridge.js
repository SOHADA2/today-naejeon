// ── 내장 브릿지 (투데이 내전) ─────────────────────────────────────────────
// 롤 클라이언트(LCU)에 직접 붙어 게임 페이즈·EOG 통계(KDA·딜량·골드·증강·멀티킬)를 캡처해
// **today/bridge/*** 에만 기록한다. 사이트(시즌2)가 읽는 bridge/* · normal_matches/* 는 절대 건드리지 않음
// → 투데이 내전 경기는 사이트 LP·골드·전적에 반영되지 않는다(완전 분리).
// aram-overlay bridge.js에서 이식: 일반게임(비커스텀) 기록·voteStarted 신호 제거, 경로만 today/ 아래로.

const https = require('https');
const fs    = require('fs');
const path  = require('path');
const os    = require('os');
const { EventEmitter } = require('events');
const { execFile }     = require('child_process');

const FIREBASE_URL      = 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app';   // 🗄️ v0.1.64 투데이 내전 전용 프로젝트
const FIXED_ROOT        = 'today/bridge';   // 🚪 v0.1.95: 방과 상관없는 것(접속·5초 하트비트·점검 기록 — 타임라인 원본은 1.5MB까지)은 늘 여기 · 방 스트림 하나로 합치면서 방 안에 두면 모두가 받게 돼서
// 🛡️ v0.1.293 보안 점검: 방 밖일 때는 서버에 쓰지 않음(예전 = 모두가 같이 쓰는 today/bridge 칸에 게임 단계·게임 중 참가자 이름·챔피언 선택을 써서
//   로그인만 하면(게스트 포함) 누구나 읽고 덮어쓸 수 있었음 · 읽는 곳도 없음) → 'local/…' 경로 = 이 앱 메모리에만 · 방에 들어가면 예전처럼 today/rooms/{방}/bridge(setRoot)
const LOCAL_ROOT = 'local/bridge', _mem = new Map(), isLocal = p => String(p).startsWith('local/');
let BRIDGE_ROOT         = LOCAL_ROOT;

// 주입 옵션(startBridge에서 세팅)
let _log        = () => {};
let _getOpName  = () => null;   // 진행자 이름 = 오버레이 config.myName
let _appVer     = '';           // 오버레이 앱 버전(정보용)
let _onAccount  = () => {};     // 👤 롤에 로그인된 라이엇 계정 변경 알림({puuid,gameName,tagLine} | null)
let _onEog      = () => {};     // 📼 게임 결과 수집 단계 알림 → 왼쪽 창 「기록 저장 중」 화면
let _liveExtra  = () => null;   // 🗺️ v0.1.318 협곡 등급 재료(main srLiveExtra · 게임 중 모은 10·15분 CS·레벨, 오브젝트·포탑 관여) → 정산 선수 줄에 붙임
let _onNormal   = () => {};     // 🎮 일반 게임(비커스텀) 결과 → main recordNormal(앱 켠 친구 2명+가 같은 팀이면 「같이 한 일반 판」)
let _fakeLcu    = null;         // 🧪 개발용 "port:password"(TN_FAKE_LCU) — lockfile 대신 이 주소로 붙음
let _onLobbySeat = () => {};
let _onChampSelect = () => {}; // 🧭 챔피언 선택 화면: {mine: 내 챔피언 번호, bench: [벤치 챔피언 번호…]} → main 증강 가이드   // 🪑 커스텀 로비에서 내가 앉은 쪽(1=왼쪽 팀100 · 2=오른쪽 팀200 · 'spec'=관전석 · null=로비 아님) → main 「내 팀」 마커
let _isHost     = () => false;  // 👑 이 PC가 방장인지(리플레이 확인에서 실제 다운로드는 방장만)
let _lolDir     = null;         // 롤 설치 폴더(lockfile 있는 곳) — Config/game.cfg 확인용

function log(msg) { try { _log('[bridge] ' + msg); } catch (_) {} }

// ── Node https 헬퍼 (axios 대체) ────────────────────────────────────────────
// LCU(127.0.0.1)·라이브클라(2999)는 자체서명 인증서라 무시. Firebase는 정상 검증.
function httpReq(method, url, body, extraHeaders) {
  return new Promise(resolve => {
    let u; try { u = new URL(url); } catch (_) { return resolve({ status: 0, data: null, etag: null }); }
    const payload = body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body));
    const headers = Object.assign({}, extraHeaders || {});
    if (payload != null) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(payload); }
    const req = https.request({
      hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, method,
      rejectUnauthorized: !(u.hostname === '127.0.0.1'),   // 로컬(LCU/2999)만 자체서명 무시
      headers, timeout: 6000,
    }, res => {
      let d = ''; res.setEncoding('utf8'); res.on('data', c => d += c);
      res.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (_) {} resolve({ status: res.statusCode, data: j, etag: res.headers.etag || null }); });
    });
    req.on('error', () => resolve({ status: 0, data: null, etag: null }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, data: null, etag: null }); });
    if (payload != null) req.write(payload);
    req.end();
  });
}

// ── Firebase (인증 없는 PUT/GET — 실브릿지와 동일) ───────────────────────────
let fbOk = null, fbErrorLogged = false;
// 🔐 v0.1.98: 익명 로그인 표식(main.js fbToken) — start(opts.getToken)로 받음 · 없거나 실패면 표식 없이(규칙이 아직 공개)
let _getToken = async () => null, _route = null;   // 🏘️ v0.1.259 _route(경로) = 커뮤니티 전용 서버면 {base, tok}
const fbUrl = async p => { const r = _route ? _route(p) : null; const t = await (r ? r.tok() : _getToken()).catch(() => null); return `${r ? r.base : FIREBASE_URL}/${p}.json${t && t !== 'noauth' ? `?auth=${t}` : ''}`; };
async function fbSet(p, data) {
  if (isLocal(p)) { if (data == null) _mem.delete(p); else _mem.set(p, JSON.parse(JSON.stringify(data))); return true; }
  const u = await fbUrl(p);
  const r = await httpReq('PUT', u + (u.includes('?') ? '&' : '?') + 'print=silent', typeof data === 'string' ? JSON.stringify(data) : data);   // 문자열도 JSON으로(안 하면 HTTP 400 — gamePhase가 계속 실패했음) · 💤 v0.1.246 print=silent = 쓴 내용을 되돌려 받지 않음(204 · 내려받기 전송량 절약)
  if (r.status >= 200 && r.status < 300) { fbOk = true; fbErrorLogged = false; return true; }
  fbOk = false;
  if (!fbErrorLogged) { log(`⚠️ Firebase 쓰기 실패(${p} · HTTP ${r.status})`); fbErrorLogged = true; }
  return false;
}
async function fbGet(p) {
  if (isLocal(p)) return _mem.has(p) ? _mem.get(p) : null;
  const r = await httpReq('GET', await fbUrl(p));
  return r.data;
}
// ETag 기반 조건부 GET/PUT — 다른 브릿지/오버레이 동시 실행 시 atomic CAS(중복 EOG 저장 차단)
async function fbGetWithEtag(p) {
  if (isLocal(p)) return { data: _mem.has(p) ? _mem.get(p) : null, etag: 'local' };
  const r = await httpReq('GET', await fbUrl(p), undefined, { 'X-Firebase-ETag': 'true' });
  return { data: r.data, etag: r.etag };
}
async function fbSetIfMatch(p, data, etag) {
  if (isLocal(p)) { await fbSet(p, data); return { ok: true }; }
  const r = await httpReq('PUT', await fbUrl(p), data === null ? null : data, { 'if-match': etag || 'null_etag' });
  if (r.status === 412) return { ok: false, conflict: true };
  if (r.status >= 200 && r.status < 300) { fbOk = true; return { ok: true }; }
  throw new Error('fb ' + r.status);
}

// ── 라이브 클라이언트 데이터(2999) — 진행 중 실제 참가자 명단 ────────────────
async function liveGamePlayerNames() {
  const r = await httpReq('GET', 'https://127.0.0.1:2999/liveclientdata/playerlist');
  const list = Array.isArray(r.data) ? r.data : [];
  return list.filter(p => !p.isBot)
    .map(p => String(p.riotIdGameName || p.summonerName || (typeof p.riotId === 'string' ? p.riotId.split('#')[0] : '') || '').trim())
    .filter(Boolean);
}

// ── lockfile 기반 LCU 커넥터 (aram-bridge와 동일) ────────────────────────────
class LockfileConnector extends EventEmitter {
  constructor() { super(); this._connected = false; this._timer = null; this._curPort = null; this._psAt = 0; this._busy = false; }
  start() { this._poll(); this._timer = setInterval(() => this._poll(), 3000); }
  stop()  { if (this._timer) { clearInterval(this._timer); this._timer = null; } }
  // ⚠️ Electron 메인 프로세스라 blocking(execSync) 금지 — PowerShell 폴백은 async(execFile)로, 자주 안 뜨게 15초 스로틀.
  _findLockfile() {
    return new Promise(resolve => {
      const candidates = [
        'C:\\Riot Games\\League of Legends\\lockfile',
        'D:\\Riot Games\\League of Legends\\lockfile',
        path.join(process.env.LOCALAPPDATA || '', '..\\Local\\Riot Games\\League of Legends\\lockfile'),
      ];
      for (const p of candidates) { try { if (fs.existsSync(p)) return resolve(p); } catch (_) {} }
      if (Date.now() - this._psAt < 15000) return resolve(null);   // 비표준 설치 폴백은 15초에 한 번만
      this._psAt = Date.now();
      execFile('powershell',
        ['-NoProfile', '-NonInteractive', '-Command', "try{(Get-Process LeagueClientUx -EA Stop)[0].Path}catch{''}"],
        { timeout: 4000, windowsHide: true, encoding: 'utf8' },
        (err, stdout) => {
          const out = (!err && stdout) ? String(stdout).trim() : '';
          if (out) { const lf = path.join(path.dirname(out), 'lockfile'); try { if (fs.existsSync(lf)) return resolve(lf); } catch (_) {} }
          resolve(null);
        });
    });
  }
  async _poll() {
    if (_fakeLcu) {   // 🧪 개발용 가짜 LCU
      if (!this._connected) { const [port, password] = _fakeLcu.split(':'); this._connected = true; this._curPort = port; this.emit('connect', { username: 'riot', password, port, protocol: 'https' }); }
      return;
    }
    if (this._busy) return;   // 이전 폴 진행 중이면 겹치지 않게
    this._busy = true;
    let lfPath = null;
    try { lfPath = await this._findLockfile(); } catch (_) {}
    this._busy = false;
    if (lfPath) {
      try {
        const [, , port, password, protocol] = fs.readFileSync(lfPath, 'utf8').trim().split(':');
        if (port && password) {
          if (this._connected && this._curPort !== port) {   // 롤 재시작 → 새 port 로 재연결
            this._connected = false; this._curPort = null; this.emit('disconnect');
          }
          if (!this._connected) {
            this._connected = true; this._curPort = port; _lolDir = path.dirname(lfPath);
            this.emit('connect', { username: 'riot', password, port, protocol: protocol || 'https' });
          }
        }
        return;
      } catch (_) {}
    }
    if (this._connected) { this._connected = false; this._curPort = null; this.emit('disconnect'); }
  }
  forceReset() { if (this._connected) { this._connected = false; this._curPort = null; this.emit('disconnect'); } }
}

// ── 진행자 식별 (오버레이 config.myName + PC별 안정 ID) ──────────────────────
function _stableOperatorId() {
  const seed = (os.hostname() || 'host') + '|' + ((os.userInfo && os.userInfo().username) || '');
  let h = 0; for (let i = 0; i < seed.length; i++) { h = (h * 31 + seed.charCodeAt(i)) | 0; }
  return 'op_' + (h >>> 0).toString(36);
}
const OPERATOR_ID = _stableOperatorId();
function _operatorPayload() {
  return { name: _getOpName() || null, at: Date.now(), app: 'today', appVer: _appVer || null };
}

// ── 상태 변수 ────────────────────────────────────────────────────────────────
const connector = new LockfileConnector();
let basePort = null, baseAuth = null;   // LCU 접속(포트 + Basic 인증 헤더)
let lastPhase = null, pollTimer = null, heartbeatTimer = null;
let activeIsCustom = null, eogSaved = false, gameInProgress = false, activeGameId = null;
let activeQueue = null;   // 🎮 { id, mode } — 일반 게임 기록에 큐 이름(칼바람·일반…) 붙이기용
let _eogBusy = false, eogTimer = null, _missedGame = null, _endedEmitted = false;   // ⚡ 정산 화면 빠른 감시 · 클라를 꺼서 못 잡은 판(다음 연결 때 전적에서 복구)
let inGamePlayersFilled = false, _lastSess = null, _lastPickNames = [], lastSavedGameId = null;
let _running = false, _pollFailCount = 0;

// ── LCU 요청(Basic 인증) ─────────────────────────────────────────────────────
async function lcu(pathStr) {
  if (!basePort) throw new Error('no lcu');
  const r = await httpReq('GET', `https://127.0.0.1:${basePort}${pathStr}`, undefined, { Authorization: baseAuth });
  if (r.status >= 200 && r.status < 300) return r.data;
  throw new Error('lcu ' + r.status);
}
// 상태 코드까지 그대로 돌려줌(리플레이 확인 기록용)
async function lcuRaw(method, pathStr, body) {
  if (!basePort) return { status: 0, data: null };
  return httpReq(method, `https://127.0.0.1:${basePort}${pathStr}`, body, { Authorization: baseAuth });
}

// ── 하트비트(프로세스 생존 신호 + 진행자 표시) ────────────────────────────────
function startHeartbeat() {
  if (heartbeatTimer) return;
  const beat = () => {
    if (!basePort || !_acctKey) return;   // 💤 v0.1.246 롤 클라가 실제로 응답해 계정이 잡혔을 때만(예전 = 앱을 켜 둔 내내 5초마다 · 읽는 곳 없음 · 트레이 PC가 하루 1만 7천 번 쓰던 것 · lockfile만 남은 PC도 안 씀)
    // 🛡️ v0.1.293 today/bridge/operators 쓰기 없앰(읽는 곳 없음 · 서버 규칙에서도 닫음)
  };
  beat();
  heartbeatTimer = setInterval(beat, 5000);
}

// ── 챔피언 선택 수집 (EOG 이름 보완용) ───────────────────────────────────────
// ⚡ v0.1.381 챔피언 선택 중엔 0.6초마다 롤 클라에서만 읽어 앱에 알림(사장님: 피어리스 경고가 늦게 뜸 — 예전 = 3초 폴링 + 서버 쓰기 뒤에 알림)
//   서버(Firebase) 쓰기는 예전처럼 3초 폴링 때만 · 화면은 값이 바뀔 때만 다시 그림(main onChampSelect) → 버벅임 없음
let _csFastT = null, _csFastBusy = false;
function csFast(on) {
  if (!on) { if (_csFastT) { clearInterval(_csFastT); _csFastT = null; } return; }
  if (_csFastT) return;
  _csFastT = setInterval(() => { if (_csFastBusy) return; _csFastBusy = true; handleChampSelect(true).finally(() => { _csFastBusy = false; }); }, 600);
}
async function handleChampSelect(fast = false) {
  try {
    const session = await lcu('/lol-champ-select/v1/session');
    if (!session || !Array.isArray(session.myTeam)) return;
    const mapPlayer = p => ({
      cellId: p.cellId, champId: p.championId,
      name: p.riotIdGameName || p.summonerName || '',
      position: p.assignedPosition || '', rerolls: p.allowedRerolls ?? 2, isSelf: !!p.isSelf,
    });
    if (!fast) fbSet(`${BRIDGE_ROOT}/champSelect`, {
      myTeam: (session.myTeam || []).map(mapPlayer),
      theirTeam: (session.theirTeam || []).map(mapPlayer),
      benchChampions: (session.benchChampions || []).map(c => ({ champId: c.championId })),
      timerPhase: session.timer?.phase || '', updatedAt: Date.now(),
    }).catch(() => {});   // v0.1.381 기다리지 않음(예전 = 서버 쓰기가 끝나야 앱에 알림)
    const me = (session.myTeam || []).find(p => p.cellId === session.localPlayerCellId) || (session.myTeam || []).find(p => p.isSelf);
    // 🏟️ 2026-12-03 밴픽 기록(대회 페이지 드래프트 · 피어리스) — 끝난 밴·픽 순서 [b|p, B(블루 = 팀 1 = 로비 왼쪽 팀 100)|R, 챔피언, 이름, 포지션] · 지금 내 차례에 올려 둔 챔피언(hover)
    let draft = null;
    try {
      const cells = {}; for (const p of [...(session.myTeam || []), ...(session.theirTeam || [])]) cells[p.cellId] = { s: p.team === 2 ? 'R' : 'B', n: String(p.gameName || p.riotIdGameName || p.summonerName || '').slice(0, 24), pos: String(p.assignedPosition || '').toUpperCase().slice(0, 8) };
      const seq = []; let hover = 0;
      for (const g of session.actions || []) for (const a of g || []) {
        if (!a || (a.type !== 'ban' && a.type !== 'pick')) continue;
        const c = cells[a.actorCellId] || {};
        if (a.completed && a.championId > 0) seq.push([a.type === 'ban' ? 'b' : 'p', c.s || (a.isAllyAction ? 'B' : 'R'), a.championId, a.type === 'pick' ? c.n || '' : '', a.type === 'pick' ? c.pos || '' : '']);
        else if (a.actorCellId === session.localPlayerCellId && a.type === 'pick' && a.isInProgress && a.championId > 0) hover = a.championId;
      }
      draft = { seq, hover, phase: session.timer?.phase || '', mine: (me && me.championId) || 0 };
    } catch (_) {}
    try { _onChampSelect({ mine: (me && me.championId) || 0, bench: (session.benchChampions || []).map(c => c.championId).filter(x => x > 0), draft }); } catch (_) {}
  } catch (_) {}
}

// ── 게임 종료 통계 수집 (핵심 — KDA·딜량·골드·증강·멀티킬) ─────────────────────
async function handleEndOfGame(abnormal = false) {
  if (eogSaved || _eogBusy) return;
  _eogBusy = true;   // 1초 감시·3초 폴링이 겹쳐 두 번 저장하지 않게
  try {
    const eog = await lcu('/lol-end-of-game/v1/eog-stats-block');
    if (!eog?.teams) return;
    const currentGameId = eog.gameId || null;
    if (currentGameId && currentGameId === lastSavedGameId) return;   // 직전 게임 재캡처 차단
    if (activeGameId && currentGameId && String(currentGameId) !== String(activeGameId)) return;   // 이번 게임 블록만(클라가 이전 게임 결과를 들고 있을 수 있음)

    const winTeam = eog.teams.find(t => t.isWinningTeam);
    const winSide = winTeam?.teamId === 100 ? 'blue' : 'red';

    let champPickNames = {};
    try { champPickNames = (await fbGet(`${BRIDGE_ROOT}/lastChampPicks`)) || {}; } catch (_) {}

    const players = [];
    for (const team of eog.teams) {
      for (const p of (team.players || [])) {
        const s = p.stats || {};
        players.push({
          summonerName: p.riotIdGameName || p.summonerName || champPickNames[p.championId] || '',
          puuid:        p.puuid || null,   // 👤 계정 고유 ID — 투데이 내전은 이걸로 1팀/2팀 판정
          championId:   p.championId,
          championName: p.championName || p.skinName || '',
          kills:   s.CHAMPIONS_KILLED || 0,
          deaths:  s.NUM_DEATHS || 0,
          assists: s.ASSISTS || 0,
          damage:  s.TOTAL_DAMAGE_DEALT_TO_CHAMPIONS || 0,
          gold:    s.GOLD_EARNED || 0,
          cs:      (s.MINIONS_KILLED || 0) + (s.NEUTRAL_MINIONS_KILLED || 0),
          teamId:  team.teamId,
          isWin:   !!team.isWinningTeam,
          items:   [s.ITEM0, s.ITEM1, s.ITEM2, s.ITEM3, s.ITEM4, s.ITEM5].filter(i => i > 0),
          augments: Object.keys(s).filter(k => /^PLAYER_AUGMENT_\d+$/.test(k))
            .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0])).map(k => s[k]).filter(i => i > 0),
          doubleKills: s.DOUBLE_KILLS || 0, tripleKills: s.TRIPLE_KILLS || 0,
          quadraKills: s.QUADRA_KILLS || 0, pentaKills: s.PENTA_KILLS || 0,
          firstBlood: (s.FIRST_BLOOD_KILL || 0) === 1,
          crit: s.LARGEST_CRITICAL_STRIKE || 0, lvl: s.LEVEL || 0, spree: s.LARGEST_KILLING_SPREE || 0,   // 📇 v0.1.238 「내 판」 카드
          ...srExtra(p.detectedTeamPosition || p.selectedPosition || p.position, '', [p.spell1Id, p.spell2Id], s.VISION_SCORE, { d: p.detectedTeamPosition, s: p.selectedPosition }),   // 🗺️ v0.1.317 협곡 내전 등급(포지션·시야·소환사 주문)
          ...roleStats(s, {   // 🛡️ 서포터·탱커 지표(v0.1.44 숨은 영웅) — 키 이름은 실기 확인 전이라 후보 여러 개
            taken: ['TOTAL_DAMAGE_TAKEN'], mitig: ['TOTAL_DAMAGE_SELF_MITIGATED'], heal: ['TOTAL_HEAL'],
            healMates: ['TOTAL_HEAL_ON_TEAMMATES', 'TOTAL_HEALS_ON_TEAMMATES'], shieldMates: ['TOTAL_DAMAGE_SHIELDED_ON_TEAMMATES'],
            cc: ['TIME_CCING_OTHERS', 'TIME_CC_OTHERS'], ccTotal: ['TOTAL_TIME_CROWD_CONTROL_DEALT'],
            dead: ['TOTAL_TIME_SPENT_DEAD'], wards: ['WARD_PLACED'], wardsKilled: ['WARD_KILLED'], pinks: ['VISION_WARDS_BOUGHT_IN_GAME'],   // 🗺️ v0.1.318 협곡 등급(받아 쌓기 · 키 이름은 실기 확인 전)
            enemyJg: ['NEUTRAL_MINIONS_KILLED_ENEMY_JUNGLE'], turrets: ['TURRETS_KILLED'] }),
        });
      }
    }

    // 🎮 일반게임(비커스텀)은 투데이 내전 기록이 아님 → 저장하지 않음(사이트 normal_matches 에도 안 씀)
    if (activeIsCustom === false) {   // 내전 기록은 아님 → main이 「같이 한 일반 판」인지 판단(today/days/…/normals)
      eogSaved = true; if (currentGameId) lastSavedGameId = currentGameId; log('🎮 일반게임 — 내전 기록 아님(같이 한 일반 판 확인)'); emitEog('skip', currentGameId);
      try { _onNormal({ players, winSide, gameId: currentGameId, gameTime: eog.gameLength || 0, queueId: activeQueue && activeQueue.id, gameMode: activeQueue && activeQueue.mode, savedAt: Date.now(), source: 'eog' }); } catch (_) {}
      return;
    }

    // ⚡ LCU에서 받은 즉시 메모리에 확보 → 그다음 서버에 씀(정산 화면을 바로 나가도 이미 손에 있음)
    eogSaved = true; lastSavedGameId = currentGameId; stopEogWatch();
    emitEog('captured', currentGameId, { src: '정산 화면' });
    await saveEog({ players, winSide, gameId: eog.gameId || null, gameTime: eog.gameLength || 0, savedAt: Date.now() }, '정산 화면');
  } catch (_) {} finally { _eogBusy = false; }
}
// 내전 EOG 저장 — ETag 조건부 PUT(다른 PC의 브릿지가 먼저 썼으면 건너뜀)
function emitEog(stage, gameId, extra) { try { _onEog(Object.assign({ stage, gameId: gameId || null, at: Date.now() }, extra || {})); } catch (_) {} }
async function saveEog(payload, src) {
  try {   // 🗺️ v0.1.318 게임 중 모은 라인전·오브젝트 값(이 PC가 그 판을 봤을 때만 · 없으면 그대로)
    const ex = _liveExtra(payload && payload.gameId), nm = s => String(s || '').split('#')[0].replace(/\s+/g, '').toLowerCase();
    if (ex && payload && Array.isArray(payload.players)) for (const p of payload.players) { const e = ex[nm(p.summonerName)]; if (e) Object.assign(p, e);
      if (p.posL) { p.pos0 = Object.assign({}, p.pos0 || {}, { L: p.posL }); p.pos = p.posL; } delete p.posL; }   // 🗺️ v0.1.326 포지션 = 게임 중 롤이 준 값 우선(정산 detectedTeamPosition·전적 추정은 pos0에 남김)
  } catch (_) {}
  if (payload && payload.gameMode == null && activeQueue && activeQueue.mode) payload.gameMode = activeQueue.mode;   // 🗺️ v0.1.233 협곡(CLASSIC)이면 팟지 안 함
  let etag = null;
  try {
    const { data: existing, etag: e } = await fbGetWithEtag(`${BRIDGE_ROOT}/eogStats`);
    etag = e;
    if (existing && payload.gameId && String(existing.gameId) === String(payload.gameId)) { log('같은 게임 이미 저장됨 — 건너뜀'); emitEog('saved', payload.gameId, { src: '다른 PC' }); return true; }
  } catch (_) {}
  let w;
  try { w = await fbSetIfMatch(`${BRIDGE_ROOT}/eogStats`, payload, etag); }
  catch (e) { log('⚠️ EOG 저장 실패 — 일반 PUT 폴백'); w = { ok: await fbSet(`${BRIDGE_ROOT}/eogStats`, payload) }; }
  if (w && w.conflict) { log('다른 PC가 먼저 저장 — 건너뜀'); emitEog('saved', payload.gameId, { src: '다른 PC' }); return true; }
  if (w && w.ok) { log(`게임 결과 저장 ✅ (${src}) 승리 진영: ${payload.winSide}`); emitEog('saved', payload.gameId, { src }); }
  else emitEog('retry', payload.gameId, { src });
  return !!(w && w.ok);
}

// ⚡ 게임 중엔 1초마다 정산 결과가 나왔는지 확인 — 3초 폴링 사이에 정산 화면을 나가 버려도 놓치지 않게
function startEogWatch() {
  if (eogTimer) return;
  eogTimer = setInterval(() => {
    if (!basePort || !gameInProgress || eogSaved) { stopEogWatch(); return; }
    if (activeGameId) handleEndOfGame(false);   // 이번 게임 ID를 알 때만(이전 게임 결과를 잘못 잡지 않게)
  }, 1000);
}
function stopEogWatch() { if (eogTimer) { clearInterval(eogTimer); eogTimer = null; } }

// 🛟 정산 화면을 끝내 못 잡았으면 롤 클라 「전적(매치 기록)」에서 그 판을 찾아 복구 — 5초 간격 최대 3분
const _histPending = new Set();
let _champNames = null;
async function champNames() {
  if (_champNames) return _champNames;
  try { const list = await lcu('/lol-game-data/assets/v1/champion-summary.json'); _champNames = {}; for (const c of list || []) if (c && c.id > 0) _champNames[c.id] = c.name; } catch (_) {}
  return _champNames || {};
}
function scheduleHistoryBackfill(gameId) {
  if (!gameId || _histPending.has(String(gameId))) return;
  _histPending.add(String(gameId));
  log(`⚠️ 정산 화면을 못 잡음 — 전적에서 게임 ${gameId} 결과를 가져오는 중`);
  let tries = 0;
  emitEog('history', gameId, { tries: 0, max: 36 });
  const tick = async () => {
    tries++;
    if (!basePort) { _histPending.delete(String(gameId)); _missedGame = { gameId, custom: true }; emitEog('closed', gameId); return; }   // 클라 꺼짐 → 다음 연결 때 다시
    if (tries > 36) { _histPending.delete(String(gameId)); log('전적에서도 못 찾음 — 방장이 승리팀을 직접 고르세요'); emitEog('missed', gameId); return; }
    emitEog('history', gameId, { tries, max: 36 });
    try {
      const cur = await fbGet(`${BRIDGE_ROOT}/eogStats`);
      if (cur && String(cur.gameId) === String(gameId)) { _histPending.delete(String(gameId)); log('다른 PC가 이미 저장 — 복구 불필요'); emitEog('saved', gameId, { src: '다른 PC' }); return; }
      const g = await lcu(`/lol-match-history/v1/games/${gameId}`);
      if (g && Array.isArray(g.participants) && g.participants.length) {
        if (g.gameType && g.gameType !== 'CUSTOM_GAME') { _histPending.delete(String(gameId)); log('🎮 일반게임 — 기록 안 함'); emitEog('skip', gameId); return; }
        emitEog('captured', gameId, { src: '전적' });
        if (await saveEog(await historyToEog(g), '전적에서 복구')) { _histPending.delete(String(gameId)); return; }
      }
    } catch (_) {}
    setTimeout(tick, 5000);
  };
  setTimeout(tick, 3000);
}
// 🎮 일반 게임 정산을 놓쳤을 때 — 전적에서 조용히(5초 간격 최대 2분, 화면 알림 없음)
function scheduleNormalBackfill(gameId) {
  if (!gameId || _histPending.has(String(gameId))) return;
  _histPending.add(String(gameId));
  const q = activeQueue; let tries = 0;
  const tick = async () => {
    if (++tries > 24 || !basePort) { _histPending.delete(String(gameId)); return; }
    try {
      const g = await lcu(`/lol-match-history/v1/games/${gameId}`);
      if (g && Array.isArray(g.participants) && g.participants.length) {
        _histPending.delete(String(gameId));
        if (g.gameType === 'CUSTOM_GAME') return;
        const e = await historyToEog(g);
        try { _onNormal(Object.assign(e, { queueId: g.queueId != null ? g.queueId : q && q.id, gameMode: g.gameMode || (q && q.mode) || null, source: 'history' })); } catch (_) {}
        return;
      }
    } catch (_) {}
    setTimeout(tick, 5000);
  };
  setTimeout(tick, 3000);
}
// 🧭 타임라인 확인(v0.1.46 · 팟지/숨은 영웅 재료 조사) — 게임이 끝나면 **방장 앱만** 롤 클라의 경기 타임라인을 받아
//   어떤 정보가 들어 있는지(1분 단위 딜량? 킬마다 누가 어떤 스킬로 얼마나 딜? 위치?) 요약 + 원본을 서버에 남김. 화면엔 아무것도 안 띄움
// 기록: today/bridge/timelineProbe/{gameId} = { name, appVer, at, tries:[{t,status}], ok, sum:{…}, raw(JSON 문자열, 1.5MB 이하면) }
//   → node tools/potg-report.cjs 로 확인 · 커스텀 게임에서도 나오는지 / 형식이 일반 게임(match-v5)과 같은지가 핵심
// 🧹 v0.1.99: 조사용 기록(타임라인·리플레이·대기실) 수집 끔 — 조사 끝남 · 누구나 읽는 서버에 경기 원본이 쌓이던 것 · 다시 조사할 땐 true(규칙 bridge/*Probe도 다시 열 것)
const PROBES = false;
const TL_PATHS = gid => [`/lol-match-history/v1/game-timelines/${gid}`];
const _tlProbed = new Set();
function summarizeTimeline(d) {
  const frames = Array.isArray(d && d.frames) ? d.frames : (d && d.info && Array.isArray(d.info.frames) ? d.info.frames : []);
  const sum = { keys: Object.keys(d || {}).slice(0, 30), frames: frames.length, interval: (d && (d.frameInterval || (d.info && d.info.frameInterval))) || null };
  const f1 = frames[Math.min(1, frames.length - 1)] || {};
  sum.frameKeys = Object.keys(f1).slice(0, 30);
  const pf = f1.participantFrames ? Object.values(f1.participantFrames)[0] || {} : {};
  sum.pfKeys = Object.keys(pf).slice(0, 40);
  if (pf.damageStats) sum.damageKeys = Object.keys(pf.damageStats).slice(0, 40);
  if (pf.championStats) sum.champStatKeys = Object.keys(pf.championStats).slice(0, 40);
  const types = {}, sample = {};
  for (const fr of frames) for (const e of fr.events || []) { const t = String(e.type || '?'); types[t] = (types[t] || 0) + 1; if (!sample[t]) sample[t] = JSON.stringify(e).slice(0, 4000); }
  sum.eventTypes = types; sum.sample = sample;   // 종류마다 하나씩(원본 JSON 문자열 — 키에 서버 금지 문자가 있어도 안전)
  const kill = sample.CHAMPION_KILL ? JSON.parse(sample.CHAMPION_KILL.length < 4000 ? sample.CHAMPION_KILL : '{}') : {};
  sum.killKeys = Object.keys(kill);
  sum.killDamage = !!(kill.victimDamageReceived || kill.victimDamageDealt);   // ★ 킬마다 누가 어떤 스킬로 얼마나 — 있으면 숨은 영웅 CC·딜 판정에 바로 씀
  return sum;
}
function startTimelineProbe(gameId) {
  if (!PROBES) return;
  if (!gameId || _tlProbed.has(String(gameId)) || !_isHost()) return;
  _tlProbed.add(String(gameId));
  const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000);
  const rec = { name: _getOpName() || '', appVer: _appVer, at: t0, tries: [], ok: false };
  const key = `${FIXED_ROOT}/timelineProbe/${gameId}`;
  let n = 0;
  log(`🧭 게임 ${gameId} 타임라인 확인 시작`);
  const tick = async () => {
    n++;
    for (const p of TL_PATHS(gameId)) {
      const r = await lcuRaw('GET', p).catch(() => ({ status: 0, data: null }));
      rec.tries.push({ t: sec(), path: p, status: r.status });
      if (r.status === 200 && r.data && typeof r.data === 'object') {
        rec.ok = true; rec.path = p;
        try { rec.sum = summarizeTimeline(r.data); } catch (e) { rec.sumErr = String(e && e.message); }
        const txt = JSON.stringify(r.data); rec.bytes = txt.length;
        if (txt.length <= 1.5 * 1048576) rec.raw = txt;
        log(`🧭 타임라인 받음 · ${(txt.length / 1024).toFixed(0)}KB · 프레임 ${rec.sum && rec.sum.frames} · 킬 딜 상세 ${rec.sum && rec.sum.killDamage}`);
        await fbSet(key, rec).catch(() => {}); return;
      }
    }
    if (n >= 24) { rec.done = sec(); log('🧭 타임라인 못 받음(6분)'); await fbSet(key, rec).catch(() => {}); return; }   // 15초 × 24 = 6분
    if (n === 1) fbSet(key, rec).catch(() => {});
    setTimeout(tick, 15000);
  };
  setTimeout(tick, 8000);
}
// 🎬 리플레이 확인(v0.1.29 · 팟지 준비) — 내전이 끝나면 「이 판 리플레이를 받아서 볼 수 있나」를 조용히 확인해 서버에 남김
// 화면엔 아무것도 안 띄움. 모든 참가자 앱 = 리플레이 상태만 10초마다 기록 · 방장 앱만 실제로 한 번 받아 파일이 생기는지까지 확인
// 기록: today/bridge/replayProbe/{gameId}/{PC id} = { name, appVer, host, cfg, config, steps:[{t,state}], create, download, file, result }
// t = 게임 끝나고 몇 초 뒤인지. 커스텀 게임 리플레이 지원 여부·준비 시간·리플레이 조작 창구(game.cfg EnableReplayApi) 설정 여부를 실제 게임에서 확인하려는 것
const _probed = new Set();
const REPLAY_DONE = ['watch', 'missingOrExpired', 'unsupported', 'incompatible', 'error'];
function startReplayProbe(gameId) {
  if (!PROBES) return;
  if (!gameId || _probed.has(String(gameId))) return;
  _probed.add(String(gameId));
  const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000);
  const rec = { name: _getOpName() || '', appVer: _appVer, host: !!_isHost(), at: t0, steps: [], result: 'checking' };
  const key = `${FIXED_ROOT}/replayProbe/${gameId}/${OPERATOR_ID}`;
  const save = () => fbSet(key, rec).catch(() => {});
  let tries = 0, created = false, asked = false, last = null;
  log(`🎬 게임 ${gameId} 리플레이 확인 시작`);
  (async () => {
    try {   // 리플레이 조작 창구 설정(읽기만) · 클라 리플레이 설정
      if (_lolDir) { const cfg = fs.readFileSync(path.join(_lolDir, 'Config', 'game.cfg'), 'utf8'); const m = cfg.match(/EnableReplayApi\s*=\s*(\S+)/i); rec.cfg = m ? m[1] : 'none'; }   // v0.1.33 고침: 백슬래시가 빠져 늘 none으로 읽혔음
    } catch (_) { rec.cfg = 'unreadable'; }
    const c = await lcuRaw('GET', '/lol-replays/v1/configuration');
    rec.config = c.status === 200 && c.data ? { enabled: c.data.isReplaysEnabled, patching: c.data.isPatching, forEnd: c.data.isReplaysForEndOfGameEnabled, forHistory: c.data.isReplaysForMatchHistoryEnabled, minVer: c.data.minServerVersion || null } : { status: c.status };
    save();
  })();
  const tick = async () => {
    tries++;
    if (!basePort || tries > 90) { rec.result = rec.result === 'checking' ? (basePort ? 'timeout' : 'client-closed') : rec.result; save(); return; }   // 최대 15분
    const m = await lcuRaw('GET', `/lol-replays/v1/metadata/${gameId}`);
    const state = m.status === 200 && m.data ? String(m.data.state || 'unknown') : 'http' + m.status;
    if (state !== last) { last = state; rec.steps.push({ t: sec(), state }); log(`🎬 리플레이 상태: ${state} (${sec()}초)`); save(); }
    if (!created && (m.status === 404 || state === 'unknown' || state === 'checking') && tries >= 2) {   // 전적 화면이 하듯 정보 만들기 요청
      created = true;
      try {
        const g = await lcu(`/lol-match-history/v1/games/${gameId}`);
        const r = await lcuRaw('POST', `/lol-replays/v1/metadata/${gameId}/create/gameVersion/${encodeURIComponent(g.gameVersion || '')}/gameType/${encodeURIComponent(g.gameType || '')}/queueId/${g.queueId || 0}`, {});
        rec.create = { t: sec(), status: r.status, gameType: g.gameType || null, queueId: g.queueId == null ? null : g.queueId, ver: g.gameVersion || null };
      } catch (_) { rec.create = { t: sec(), status: 'no-history' }; created = false; }
      save();
    }
    if (state === 'download' && !asked && _isHost()) {   // 방장 PC만 실제로 받아 봄(시간당 10개 제한·디스크)
      asked = true;
      const r = await lcuRaw('POST', `/lol-replays/v1/rofls/${gameId}/download/graceful`, { componentType: 'replay-button_match-history' });
      rec.download = { t: sec(), status: r.status };
      save();
    }
    if (state === 'watch') {   // 받아짐 → 파일 확인
      try {
        const p = await lcu('/lol-replays/v1/rofls/path');
        const f = fs.readdirSync(p).find(n => n.includes(String(gameId)) && n.endsWith('.rofl'));
        rec.file = f ? { name: f, mb: +(fs.statSync(path.join(p, f)).size / 1048576).toFixed(1) } : { missing: true };
      } catch (_) { rec.file = { error: true }; }
    }
    if (REPLAY_DONE.includes(state) || (state === 'download' && !_isHost() && tries >= 3)) {   // 끝(방장 아니면 「받을 수 있음」 확인까지만)
      rec.result = state === 'watch' || state === 'download' ? 'ok-' + state : state; rec.done = sec();
      log(`🎬 리플레이 확인 끝: ${rec.result}`); save(); return;
    }
    setTimeout(tick, 10000);
  };
  setTimeout(tick, 5000);
}
// 🛡️ 정산 지표 고르기 — 후보 키 중 처음 있는 값 + 힐·보호막·피해·CC 관련 키 원본(xs, 실제 키 이름 확인용)
// 🗺️ v0.1.317 협곡 내전 등급 재료 — pos = TOP·JUNGLE·MIDDLE·BOTTOM·UTILITY(모르면 없음) · sp = 소환사 주문 2개(강타 11 = 정글 추정) · vision = 시야 점수
//   pos0 = 정산이 준 원래 값(실기에서 어느 칸이 채워지는지 확인용 · 사용자 설정 게임은 배정 포지션이 없어 detectedTeamPosition(롤이 판단한 라인)이 기대값)
function normPos(v, role) {
  const x = String(v || '').toUpperCase(), r = String(role || '').toUpperCase();
  if (x === 'TOP') return 'TOP';
  if (x === 'JUNGLE') return 'JUNGLE';
  if (x === 'MIDDLE' || x === 'MID') return 'MIDDLE';
  if (x === 'UTILITY' || x === 'SUPPORT') return 'UTILITY';
  if (x === 'BOTTOM' || x === 'BOT' || x === 'ADC') return r === 'DUO_SUPPORT' || r === 'SUPPORT' ? 'UTILITY' : 'BOTTOM';
  return '';
}
function srExtra(pos, role, spells, vision, raw) {
  const o = {}, p = normPos(pos, role);
  if (p) o.pos = p;
  const sp = (spells || []).map(Number).filter(n => n > 0); if (sp.length) o.sp = sp;
  if (typeof vision === 'number') o.vision = Math.round(vision);
  if (raw && Object.values(raw).some(v => v)) o.pos0 = Object.fromEntries(Object.entries(raw).filter(([, v]) => v).map(([k, v]) => [k, String(v).slice(0, 16)]));
  return o;
}
function roleStats(s, want) {
  const o = {};
  for (const [k, keys] of Object.entries(want)) { const key = keys.find(x => typeof s[x] === 'number'); if (key) o[k] = s[key]; }
  const xs = {}; for (const [k, v] of Object.entries(s)) if (typeof v === 'number' && v > 0 && /heal|shield|taken|mitigat|cc|crowd|ward|vision|dead|turret|tower|barrack|inhib|jungle|objective|dragon|baron/i.test(k)) xs[k] = v;
  if (Object.keys(xs).length) o.xs = xs;
  return o;
}
async function historyToEog(g) {
  const names = await champNames();
  const who = {}; for (const pi of g.participantIdentities || []) who[pi.participantId] = pi.player || {};
  const players = g.participants.map(p => {
    const s = p.stats || {}, pl = who[p.participantId] || {};
    return {
      summonerName: pl.gameName || pl.summonerName || '', puuid: pl.puuid || null,
      championId: p.championId, championName: names[p.championId] || '',
      kills: s.kills || 0, deaths: s.deaths || 0, assists: s.assists || 0,
      damage: s.totalDamageDealtToChampions || 0, gold: s.goldEarned || 0, cs: (s.totalMinionsKilled || 0) + (s.neutralMinionsKilled || 0),
      teamId: p.teamId, isWin: !!s.win,
      items: [s.item0, s.item1, s.item2, s.item3, s.item4, s.item5].filter(i => i > 0),
      augments: [s.playerAugment1, s.playerAugment2, s.playerAugment3, s.playerAugment4, s.playerAugment5, s.playerAugment6].filter(i => i > 0),
      doubleKills: s.doubleKills || 0, tripleKills: s.tripleKills || 0, quadraKills: s.quadraKills || 0, pentaKills: s.pentaKills || 0,
      firstBlood: !!s.firstBloodKill,
      crit: s.largestCriticalStrike || 0, lvl: s.champLevel || 0, spree: s.largestKillingSpree || 0,   // 📇 v0.1.238
      ...srExtra((p.timeline || {}).lane, (p.timeline || {}).role, [p.spell1Id, p.spell2Id], s.visionScore, { l: (p.timeline || {}).lane, r: (p.timeline || {}).role }),   // 🗺️ v0.1.317 전적 = 롤이 판단한 라인
      ...roleStats(s, { taken: ['totalDamageTaken'], mitig: ['damageSelfMitigated'], heal: ['totalHeal'],
        healMates: ['totalHealsOnTeammates', 'totalHealOnTeammates'], shieldMates: ['totalDamageShieldedOnTeammates'],
        cc: ['timeCCingOthers'], ccTotal: ['totalTimeCrowdControlDealt'],
        dead: ['totalTimeSpentDead'], wards: ['wardsPlaced'], wardsKilled: ['wardsKilled'], pinks: ['visionWardsBoughtInGame'],
        enemyJg: ['neutralMinionsKilledEnemyJungle'], turrets: ['turretKills'] }),
    };
  });
  const win = players.find(p => p.isWin) || (() => { const t = (g.teams || []).find(t => t.win === 'Win'); return t ? { teamId: t.teamId } : null; })();
  return { players, winSide: win ? (win.teamId === 100 ? 'blue' : 'red') : null, gameId: g.gameId, gameTime: g.gameDuration || 0, gameMode: g.gameMode || null, savedAt: Date.now(), source: 'history' };
}

// ── 진행 중 참가자 명단 (Live Client 1순위 → champSelect → gameflow) ──────────
async function updateInGamePlayers(initial = false) {
  if (!gameInProgress || inGamePlayersFilled) return;
  const live = await liveGamePlayerNames();
  if (live.length) {
    await fbSet(`${BRIDGE_ROOT}/inGame`, { isCustom: activeIsCustom, players: live, at: Date.now() });
    inGamePlayersFilled = true; log(`🎮 진행 중 명단 ${live.length}명 (liveclient)`); return;
  }
  if (!initial) return;
  let names = [], src = 'none';
  if (_lastPickNames.length) { names = _lastPickNames.slice(); src = 'champSelect'; }
  else if (_lastSess) {
    try {
      const teams = [ ...((_lastSess?.gameData?.teamOne) || []), ...((_lastSess?.gameData?.teamTwo) || []) ];
      names = teams.map(p => String(p.summonerName || p.gameName || (typeof p.riotId === 'string' ? p.riotId.split('#')[0] : '') || '').trim()).filter(Boolean);
      src = 'gameflow';
    } catch (_) {}
  }
  await fbSet(`${BRIDGE_ROOT}/inGame`, { isCustom: activeIsCustom, players: names, at: Date.now() });
  if (names.length) log(`🎮 진행 중 명단(임시) ${names.length}명 (${src})`);
}

// ── 게임 페이즈 폴링 (3초) ───────────────────────────────────────────────────
async function poll() {
  if (!basePort) return;
  try {
    const phase = await lcu('/lol-gameflow/v1/gameflow-phase');
    _pollFailCount = 0;
    if (phase !== lastPhase) {
      log(`페이즈: ${lastPhase ?? '-'} → ${phase}`);
      lastPhase = phase;
      if (phase === 'GameStart' || phase === 'InProgress') _endedEmitted = false;
      else if (gameInProgress && phase !== 'Reconnect' && !_endedEmitted) { _endedEmitted = true; emitEog('ended', activeGameId); if (activeIsCustom !== false) { startReplayProbe(activeGameId); startTimelineProbe(activeGameId); } }   // 📼 게임 끝남 → 「기록 저장 중」 시작
      if (phase !== 'GameStart' && phase !== 'InProgress') { inGamePlayersFilled = false; fbSet(`${BRIDGE_ROOT}/inGame`, null); }
      switch (phase) {
        case 'ChampSelect':
          await fbSet(`${BRIDGE_ROOT}/gamePhase`, 'ChampSelect'); break;
        case 'GameStart':
        case 'InProgress':
          gameInProgress = true; inGamePlayersFilled = false; _lastPickNames = [];
          try {
            const _sess = await lcu('/lol-gameflow/v1/session');
            if (_sess?.gameData?.gameId) activeGameId = _sess.gameData.gameId;
            if (_sess?.gameData) activeIsCustom = !!_sess.gameData.isCustomGame;
            const _q = _sess?.gameData?.queue; activeQueue = _q ? { id: _q.id != null ? _q.id : null, mode: _q.gameMode || null } : null;
            _lastSess = _sess;
          } catch (_) {}
          await fbSet(`${BRIDGE_ROOT}/gamePhase`, 'InProgress');
          try {
            const picks = await fbGet(`${BRIDGE_ROOT}/champSelect`);
            if (picks) {
              const pickMap = {};
              for (const p of [...(picks.myTeam || []), ...(picks.theirTeam || [])]) { if (p.champId && p.name) pickMap[p.champId] = p.name; }
              if (Object.keys(pickMap).length) { await fbSet(`${BRIDGE_ROOT}/lastChampPicks`, pickMap); _lastPickNames = Object.values(pickMap).filter(Boolean); }
            }
          } catch (_) {}
          await fbSet(`${BRIDGE_ROOT}/champSelect`, null);
          await updateInGamePlayers(true);
          startEogWatch();
          break;
        case 'PreEndOfGame':
        case 'WaitingForStats':
        case 'EndOfGame':
          await fbSet(`${BRIDGE_ROOT}/gamePhase`, 'EndOfGame'); await handleEndOfGame(); break;
        case 'Reconnect':
          await fbSet(`${BRIDGE_ROOT}/gamePhase`, gameInProgress ? 'EndOfGame' : 'Reconnect');
          if (gameInProgress && !eogSaved) await handleEndOfGame(true); break;
        case 'None': case 'Lobby': case 'Matchmaking': case 'ReadyCheck':
          if (gameInProgress && !eogSaved && (phase === 'None' || phase === 'Lobby')) {
            await handleEndOfGame(true);
            if (!eogSaved && activeGameId && activeIsCustom !== false) scheduleHistoryBackfill(activeGameId);   // 🛟 정산 화면을 바로 나감 → 전적에서
            else if (!eogSaved && activeGameId && activeIsCustom === false) { eogSaved = true; scheduleNormalBackfill(activeGameId); }   // 🎮 일반 게임도
          }
          await fbSet(`${BRIDGE_ROOT}/gamePhase`, phase);
          await fbSet(`${BRIDGE_ROOT}/champSelect`, null);
          if (['None', 'Lobby'].includes(phase)) { eogSaved = false; gameInProgress = false; activeGameId = null; activeIsCustom = null; activeQueue = null; stopEogWatch(); }
          break;
      }
    }
    if (phase === 'ChampSelect') await handleChampSelect();
    csFast(phase === 'ChampSelect');
    if (gameInProgress && !eogSaved && ['EndOfGame', 'PreEndOfGame', 'WaitingForStats', 'Reconnect'].includes(phase))
      await handleEndOfGame(phase === 'Reconnect');
    if (gameInProgress && !inGamePlayersFilled && (phase === 'InProgress' || phase === 'GameStart'))
      await updateInGamePlayers(false);
  } catch (_) {
    _pollFailCount++; csFast(false);
    if (_pollFailCount >= 4) { _pollFailCount = 0; log('⚠️ LCU 응답 없음(연속) — 연결 재설정'); connector.forceReset(); }
  }
}

// ── 👤 현재 로그인 계정 감시 — 친구가 같은 PC에서 자기 계정으로 바꿔 로그인해도 바로 반영 ──
let _acctTimer = null, _acctKey = undefined;
async function pollAccount() {
  let acc = null;
  if (basePort) {
    try {
      const me = await lcu('/lol-summoner/v1/current-summoner');
      if (me && me.puuid) acc = { puuid: me.puuid, gameName: String(me.gameName || me.displayName || '').trim(), tagLine: String(me.tagLine || '').trim(), iconId: me.profileIconId || null };
    } catch (_) {}
  }
  const key = acc ? acc.puuid + '|' + acc.gameName + '|' + acc.tagLine + '|' + (acc.iconId || '') : null;
  if (key !== _acctKey) { _acctKey = key; try { _onAccount(acc); } catch (_) {} }
}

// ── 🪑 커스텀 로비 자리 — 팀을 짠 뒤 롤 대기방에서 맞는 쪽에 앉았는지 마커가 알려줌 ──
// 1초마다 페이즈를 직접 읽음(3초 poll을 기다리면 「게임 시작」 뒤 챔피언 선택 화면에 마커가 최대 3초 남음 — v0.1.51)
// main에 {phase, seat, custom}: seat 1=왼쪽 팀100 · 2=오른쪽 팀200 · 'spec'=관전석 · null=모름 / custom false=일반 큐 로비
let _seatTimer = null, _seatKey = undefined, _seatBusy = false, _probeSig = '';
const _teamOf = (gc, mine) => {
  const has = (arr) => Array.isArray(arr) && arr.some(mine);
  return has(gc.customTeam100) ? 1 : has(gc.customTeam200) ? 2 : has(gc.customSpectators) ? 'spec' : null;
};
async function pollSeat() {
  if (_seatBusy) return; _seatBusy = true;
  let phase = null, seat = null, custom = null, party = null, cust = null;
  try {
    if (basePort) {
      try { phase = await lcu('/lol-gameflow/v1/gameflow-phase'); } catch (_) {}
      if (phase === 'Lobby' || phase === 'Matchmaking') {
        try {
          const lb = await lcu('/lol-lobby/v2/lobby');
          const gc = lb && lb.gameConfig, me = lb && lb.localMember;
          if (gc) custom = !!gc.isCustom;
          if (phase === 'Lobby' && gc && gc.isCustom && me) seat = _teamOf(gc, (m) => m && ((me.puuid && m.puuid === me.puuid) || (me.summonerId && m.summonerId === me.summonerId)));
          if (phase === 'Lobby' && gc && gc.isCustom) lobbyProbe(lb, seat);
          // 🎮 v0.1.191 일반 큐 파티 = 큐 번호·인원·내가 파티장인지·파티 사람 puuid(일반판 「파티 만들고 초대 → 큐 시작」)
          // 🎮 v0.1.217 사용자 설정 방 = 방 사람 puuid · 내가 방장이면 초대 상태(대기실 「롤 방에 없는 사람만 초대」)
          if (phase === 'Lobby' && gc && gc.isCustom) {
            const ids = [...(gc.customTeam100 || []), ...(gc.customTeam200 || []), ...(gc.customSpectators || []), ...(lb.members || [])].map(m => m && m.puuid).filter(Boolean);
            let inv = null;
            if (me && me.isLeader) { try { const iv = await lcu('/lol-lobby/v2/lobby/invitations'); if (Array.isArray(iv)) { inv = {}; for (const x of iv) if (x && x.toPuuid) inv[x.toPuuid] = x.state || ''; } } catch (_) {} }
            const ord = a => (Array.isArray(a) ? a : []).map(m => m && m.puuid || '').filter(Boolean);   // 🎨 v0.1.218 자리 순서 그대로(위에서부터) = 롤 화면 줄 · 방장 줄 표시
            cust = { ids: [...new Set(ids)].sort(), inv, t1: ord(gc.customTeam100), t2: ord(gc.customTeam200), map: gc.mapId != null ? Number(gc.mapId) : null, q: gc.queueId != null ? Number(gc.queueId) : null };   // 🗺️ v0.1.232 맵(11 협곡 · 12 아수라장)·큐(픽 방식)
          }
          if (gc && !gc.isCustom) party = { q: gc.queueId || 0, n: Array.isArray(lb.members) ? lb.members.length : 1, max: gc.maxLobbySize || 5, leader: !!(me && me.isLeader), ids: (lb.members || []).map(m => m && m.puuid).filter(Boolean) };
        } catch (_) {}
      }
    }
    const key = `${phase}|${seat}|${custom}|${party ? `${party.q}/${party.n}/${party.leader ? 1 : 0}/${party.ids.join(',')}` : ''}|${cust ? JSON.stringify(cust) : ''}`;
    if (key !== _seatKey) { _seatKey = key; log(`🪑 로비: ${phase || '-'} · 자리 ${seat == null ? '-' : seat}${custom === false ? ` (일반 큐${party ? ` ${party.q} · ${party.n}명` : ''})` : ''}`); try { _onLobbySeat({ phase, seat, custom, party, cust }); } catch (_) {} }
  } finally { _seatBusy = false; }
}
// 🔎 실제 롤 대기방 응답 모양 기록(v0.1.51) — 필드 이름을 실기 없이 짐작해 넣었기 때문. 롤에서 사용자 설정 게임 방만 만들면 됨(게임 안 해도 됨)
// today/bridge/lobbyProbe/{PC id} = {at, appVer, seat, gcKeys, team100/200/spec 인원·멤버 키, localKeys, hasPuuid} — 이름·puuid 값은 안 남김. 확인 = tools/lobby-report.cjs
function lobbyProbe(lb, seat) {
  if (!PROBES) return;
  try {
    const gc = lb.gameConfig || {}, me = lb.localMember || {};
    const cnt = (a) => Array.isArray(a) ? a.length : (a == null ? null : typeof a);
    const sig = `${seat}|${cnt(gc.customTeam100)}|${cnt(gc.customTeam200)}|${cnt(gc.customSpectators)}`;
    if (sig === _probeSig) return; _probeSig = sig;
    const mk = (a) => Array.isArray(a) && a[0] ? Object.keys(a[0]).slice(0, 40) : null;
    const meIn = (a) => Array.isArray(a) && a.some(m => m && me.puuid && m.puuid === me.puuid);
    fbSet(`${FIXED_ROOT}/lobbyProbe/${OPERATOR_ID}`, {
      at: Date.now(), appVer: _appVer, name: _getOpName() || null, seat: seat == null ? null : seat,
      lbKeys: Object.keys(lb).slice(0, 40), gcKeys: Object.keys(gc).slice(0, 60), localKeys: Object.keys(me).slice(0, 40),
      team100: cnt(gc.customTeam100), team200: cnt(gc.customTeam200), spec: cnt(gc.customSpectators),
      memberKeys: mk(gc.customTeam100) || mk(gc.customTeam200) || mk(lb.members), members: cnt(lb.members),
      meIn100: meIn(gc.customTeam100), meIn200: meIn(gc.customTeam200), meInSpec: meIn(gc.customSpectators),
      hasPuuid: !!me.puuid, mapId: gc.mapId != null ? gc.mapId : null, maxTeam: gc.maxTeamSize != null ? gc.maxTeamSize : null,
    }).catch(() => {});
  } catch (_) {}
}

// ── LCU 연결 이벤트 ──────────────────────────────────────────────────────────
connector.on('connect', async data => {
  basePort = data.port;
  baseAuth = 'Basic ' + Buffer.from(`${data.username}:${data.password}`).toString('base64');
  log('롤 클라이언트 연결됨 ✅');
  try { const me = await lcu('/lol-summoner/v1/current-summoner'); log(`접속 계정: ${me.displayName || me.gameName || ''}`); } catch (_) {}
  pollAccount();
  if (!_acctTimer) _acctTimer = setInterval(pollAccount, 5000);   // 로그인 직후엔 계정이 늦게 잡힐 수 있어 5초마다 재확인
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(poll, 3000); poll();
  if (!_seatTimer) _seatTimer = setInterval(pollSeat, 1000);
  if (_missedGame) { const m = _missedGame; _missedGame = null; scheduleHistoryBackfill(m.gameId); }   // 🛟 게임 직후 클라를 꺼서 못 잡은 판
});
connector.on('disconnect', async () => {
  log('롤 클라이언트 종료 — 재연결 대기');
  if (gameInProgress && !eogSaved && activeGameId && activeIsCustom !== false) { _missedGame = { gameId: activeGameId }; emitEog('closed', activeGameId); log('⚠️ 결과 저장 전에 클라 종료 — 다음에 롤을 켜면 전적에서 가져옴(안 되면 방장이 승리팀 직접 선택)'); }
  stopEogWatch();
  basePort = null; baseAuth = null; lastPhase = null; eogSaved = false;
  pollAccount();   // 클라 종료 → 계정 없음
  gameInProgress = false; activeGameId = null; activeIsCustom = null;
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } csFast(false);
  if (_seatTimer) { clearInterval(_seatTimer); _seatTimer = null; } pollSeat();   // 클라 종료 → 자리 없음
  await fbSet(`${BRIDGE_ROOT}/inGame`, null);
});

// ── 시작/종료 ────────────────────────────────────────────────────────────────
async function start(opts) {
  if (_running) return;
  _running = true;
  _log       = (opts && opts.log)            || (() => {});
  _getOpName = (opts && opts.getOperatorName) || (() => null);
  _appVer    = (opts && opts.appVer)          || '';
  if (opts && opts.getToken) _getToken = opts.getToken;
  if (opts && opts.route) _route = opts.route;
  _onAccount = (opts && opts.onAccount)       || (() => {});
  _fakeLcu   = (opts && opts.fakeLcu)         || null;
  _onEog     = (opts && opts.onEog)           || (() => {});
  _onNormal  = (opts && opts.onNormal)        || (() => {});
  _liveExtra = (opts && opts.liveExtra)       || (() => null);
  _isHost    = (opts && opts.isHost)          || (() => false);
  _onLobbySeat = (opts && opts.onLobbySeat)  || (() => {});
  _onChampSelect = (opts && opts.onChampSelect) || (() => {});
  log('내장 브릿지 시작 — LCU 감지 대기');
  startHeartbeat();
  connector.start();
}
// 종료 정리 — connected/operators/inGame 노드 정리(안 하면 홈페이지가 최대 120초간 "연결중" 표시). best-effort.
function stop() {
  if (!_running) return;
  _running = false;
  connector.stop();
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } csFast(false);
  stopEogWatch();
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (_acctTimer) { clearInterval(_acctTimer); _acctTimer = null; }
  if (_seatTimer) { clearInterval(_seatTimer); _seatTimer = null; }
  fbSet(`${BRIDGE_ROOT}/inGame`, null);
}

module.exports = { _summarizeTimeline: summarizeTimeline, start, stop, getQueue: () => activeQueue, setRoot: (r) => { BRIDGE_ROOT = r || LOCAL_ROOT; }, getGameId: () => activeGameId || lastSavedGameId || null,   // 🎬 팟지 수집이 어느 게임인지
  lcuRaw: (m, p, b) => basePort ? lcuRaw(m, p, b) : Promise.resolve({ status: 0, data: null }), lolDir: () => _lolDir, lcuUp: () => !!basePort };   // 🎬 팟지 리플레이 녹화(replayrec.js)   // 🎬 팟지 수집이 어느 게임인지
