// ── 투데이 내전 (Electron 메인 프로세스) ─────────────────────────────────
// 하루 안에 끝나는 인스턴트 내전 앱. 사이트(시즌2 LP·골드)와 **완전 분리** — 모든 쓰기는 Firebase today/ 아래.
//   · 사이트 데이터는 읽기만: players(이름 목록) · matches(팀 밸런스용 승률)
//   · 흐름: 입장 → 방장 팀짜기 → 게임(내장 브릿지가 EOG 캡처 → today/bridge/eogStats)
//          → 방장 앱이 오늘 기록에 저장(today/days/{날짜}/matches/{gameId}) → MVP·매너 투표 → 결과
//   · 기존 aram-overlay(사이트 프로그램 버전)는 그대로 둠. 이 앱은 별도 설치·별도 업데이트.
const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, shell, nativeImage, screen, dialog, safeStorage, session } = require('electron');
const imgcache = require('./imgcache');   // 🖼️ v0.1.205 CommunityDragon 그림이 느림(한 장 ~21초) → 챔피언·소환사 아이콘은 Data Dragon · 나머지는 PC에 저장해 두고 바로
imgcache.registerScheme();   // 앱 준비 전에
const { pathToFileURL } = require('url');
const { autoUpdater } = require('electron-updater');   // 🔄 GitHub Releases 자동 업데이트(SOHADA2/today-naejeon)
const path = require('path');
const https = require('https');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const WEB_URL = 'https://sohada2.github.io/aram/';
// 🗄️ v0.1.64: 투데이 내전 전용 Firebase 프로젝트(today-naejeon-sohada · 무료 Spark · 싱가포르) — 사이트 DB(aramchaos)와 한도(저장 1GB·내려받기 월 10GB) 분리
//   🔐 v0.1.98: 익명 로그인(사장님이 콘솔에서 켬 · 무료) — 모든 읽기·쓰기·실시간 연결·브릿지에 표식(?auth=) · 규칙은 아직 공개(옛 앱 업데이트 뒤 auth != null로)
const FIREBASE_DB = 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app';
const FIREBASE_API_KEY = 'AIzaSyDhVbSzNQ306LUTcPo44Ru9G4_RqV9Dl_E';   // 웹 앱 키(공개용 식별자 — 비밀 아님)
const TOGGLE_HOTKEY = 'Shift+F7';   // 기존 오버레이(Shift+F5)와 겹치지 않게
const T = 'today';                  // ⚠️ 이 앱의 모든 쓰기 루트 — 사이트 노드(session·lobby·bridge·matches…)에 절대 쓰지 않음

// ── 🩺 오류 자동 보고(v0.1.329) + 🧪 시험 모드 ─────────────────────────────────────────
//   사장님: 사용자 PC는 다 달라 미리 시험할 수 없음 → 오류가 나면 바로 알게 · 배포 전에 깨끗한 윈도우에서 설치·실행 시험
//   ① 보고 = 메인 예외·처리 안 된 약속 거절 · 화면 「Uncaught」 오류 · 화면/GPU 프로세스가 죽음 · 화면 안 열림 · 응답 없음
//     → today/errors/{UTC 날짜}/{키} = {at, kind, where, msg, stack, v, os, sc, mon, res, lol, mem, loc, c, up}(기본 서버 · 운영 보드 「오류」)
//     개인 정보 없음: 오류 글·위치에서 사용자 폴더 이름(C:\Users\이름)·앱 설치 경로를 지움 · 롤 위치는 종류만(C기본·D기본·기타·없음)
//     같은 오류는 한 번 · 실행 한 번에 20개까지 · 개발 실행·시험 모드는 서버로 안 보냄
//   ② 시험 모드 = 환경 변수 TN_SMOKE_OUT(결과 파일) — 배포본에서도 동작(GitHub 윈도우 PC가 설치본을 켤 때)
//     약관 창·서버 접속·익명 로그인·자동 업데이트·롤 연결을 건너뜀 → 창이 다 뜬 뒤 화면 11개를 하나씩 열어 오류를 모으고 결과 파일을 쓰고 꺼짐
const SMOKE = !!process.env.TN_SMOKE_OUT;
const ERR = { sent: new Set(), n: 0, smoke: [], recent: [] };
const errScrub = s => String(s == null ? '' : s)
  .replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/:*?"<>|\r\n]+/gi, 'C:/Users/*')
  .replace(/file:\/\/\/[^\s)'"]*?(app\.asar|today-naejeon)[\\/]/gi, '')
  .replace(/[A-Za-z]:[\\/][^\s)'"]*?(app\.asar|today-naejeon)[\\/]/gi, '');
function errLolKind() { try { const d = bridge && bridge.lolDir && bridge.lolDir(); if (!d) return 'none'; if (/^c:[\\/]+riot games/i.test(d)) return 'C기본'; if (/^d:[\\/]+riot games/i.test(d)) return 'D기본'; return '기타'; } catch (_) { return '?'; } }
function errEnv() {
  const o = { os: `${os.release()} ${process.arch}`.slice(0, 40), mem: Math.round(os.totalmem() / 1073741824), lol: errLolKind(), up: Math.round(process.uptime()) };
  try { o.loc = app.getLocale().slice(0, 12); } catch (_) {}
  try { const ds = screen.getAllDisplays(), p = screen.getPrimaryDisplay(); o.mon = ds.length; o.sc = p.scaleFactor; o.res = `${p.size.width}x${p.size.height}`; } catch (_) {}
  try { if (community && community.id) o.c = String(community.id).slice(0, 30); } catch (_) {}
  return o;
}
const errPage = wc => { try { const u = new URL(wc.getURL()); return decodeURIComponent(u.pathname).split('/').slice(-2).join('/').slice(0, 60); } catch (_) { return '?'; } };
function reportErr(kind, msg, stack, where) {
  const m = errScrub(msg).slice(0, 300), st = errScrub(stack).slice(0, 1500), w = String(where || '').slice(0, 60);
  try { console.log('[err]', kind, w, m); } catch (_) {}
  ERR.recent.push({ at: Date.now(), kind, m: m.slice(0, 80) }); if (ERR.recent.length > 5) ERR.recent.shift();   // 💬 v0.1.330 문의 진단 정보
  if (SMOKE) { ERR.smoke.push({ kind, where: w, msg: m, stack: st.slice(0, 600) }); return; }
  if (!app.isPackaged || flagOff('err')) return;   // 🛑 원격 끄기 err
  const sig = `${kind}|${w}|${m.slice(0, 120)}`;
  if (ERR.sent.has(sig) || ERR.n >= 20) return; ERR.sent.add(sig); ERR.n++;
  const day = new Date().toISOString().slice(0, 10), k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  setTimeout(() => { try { fbSet(`${T}/errors/${day}/${k}`, Object.assign({ at: Date.now(), kind, where: w, msg: m || '(내용 없음)', stack: st, v: app.getVersion() }, errEnv())).catch(() => {}); } catch (_) {} }, 1500);   // 켜자마자 난 오류 = 로그인 준비 뒤
}
// 📝 v0.1.330 앱 기록 파일(userData/logs/today-naejeon.log · 2MB 넘으면 .1로 바꿔 하나만 남김) — 설치본은 콘솔을 못 보니 문의·점검 때 이 파일로 · 이 PC에만(서버로 안 보냄)
const LOG = { buf: [], t: null, dir: null };
function logDir() { if (!LOG.dir) { try { LOG.dir = path.join(app.getPath('userData'), 'logs'); fs.mkdirSync(LOG.dir, { recursive: true }); } catch (_) { LOG.dir = null; } } return LOG.dir; }
function logFlush() {
  LOG.t = null; const d = logDir(); if (!d || !LOG.buf.length) return; const lines = LOG.buf.splice(0).join('');
  const f = path.join(d, 'today-naejeon.log');
  try { if (fs.existsSync(f) && fs.statSync(f).size > 2 * 1024 * 1024) { try { fs.rmSync(f + '.1', { force: true }); } catch (_) {} fs.renameSync(f, f + '.1'); } } catch (_) {}
  fs.appendFile(f, lines, () => {});
}
for (const lv of ['log', 'warn', 'error']) { const orig = console[lv].bind(console); console[lv] = (...a) => { orig(...a); try { const d = new Date(); LOG.buf.push(`${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 8)} ${lv === 'log' ? '' : lv.toUpperCase() + ' '}${a.map(x => typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch (_) { return String(x); } })()).join(' ').slice(0, 2000)}\n`); if (LOG.buf.length > 400) LOG.buf.splice(0, LOG.buf.length - 400); if (!LOG.t) LOG.t = setTimeout(logFlush, 2000); } catch (_) {} }; }
app.on('will-quit', () => { try { const d = logDir(); if (d && LOG.buf.length) fs.appendFileSync(path.join(d, 'today-naejeon.log'), LOG.buf.splice(0).join('')); } catch (_) {} });
process.on('uncaughtException', e => reportErr('main', e && e.message, e && e.stack, 'main'));
process.on('unhandledRejection', r => reportErr('promise', r && r.message ? r.message : String(r), r && r.stack, 'main'));
app.on('render-process-gone', (_e, wc, d) => reportErr('gone', `${d && d.reason} ${d && d.exitCode}`, '', errPage(wc)));
app.on('child-process-gone', (_e, d) => { if (d && d.reason !== 'clean-exit' && d.reason !== 'killed') reportErr('child', `${d.type} ${d.reason} ${d.exitCode}`, '', String(d.name || d.serviceName || '').slice(0, 60)); });
app.on('web-contents-created', (_e, wc) => {
  wc.on('console-message', (ev, lvl, msg, line, src) => {   // Electron 45 = 이벤트 객체(level·message·lineNumber·sourceId) · 옛 = 인자
    const o = ev && typeof ev.message === 'string' ? ev : { level: lvl, message: msg, lineNumber: line, sourceId: src };
    const L = o.level === 'error' || o.level === 3;
    if (L && /^Uncaught/.test(String(o.message || ''))) reportErr('renderer', o.message, `${o.sourceId || ''}:${o.lineNumber || ''}`, errPage(wc));
  });
  wc.on('did-fail-load', (_e2, code, desc, url, isMain) => { if (isMain && code !== -3) reportErr('load', `${code} ${desc}`, '', errScrub(url).slice(-60)); });
  wc.on('unresponsive', () => reportErr('hang', '응답 없음', '', errPage(wc)));
});
async function smokeRun() {   // 🧪 시험 모드: 창이 다 뜬 뒤 화면 11개를 진짜 preload로 하나씩 열어 봄 → 결과 파일 → 끔
  await new Promise(r => setTimeout(r, 12000));
  const wins = BrowserWindow.getAllWindows().map(w => { try { return { page: errPage(w.webContents), crashed: w.webContents.isCrashed(), loading: w.webContents.isLoading() }; } catch (e) { return { err: e.message }; } });
  const PAGES = ['overlay/overlay.html', 'sidepanel/sidepanel.html', 'home/home.html', 'potg/potg.html', 'desktop/foldtab.html', 'desktop/quit-confirm.html', 'desktop/rec.html', 'potg/shrink.html', 'slot/slot.html', 'slot/cping.html', 'slot/flbar.html', 'desktop/terms.html'];
  const pages = [];
  for (const p of PAGES) {
    const w = new BrowserWindow({ width: 900, height: 700, show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const before = ERR.smoke.length; let ok = true;
    try { await w.loadFile(path.join(__dirname, p), p.includes('foldtab') ? { query: { side: 'L' } } : undefined); await new Promise(r => setTimeout(r, 1500)); ok = !w.webContents.isCrashed(); } catch (e) { ok = false; ERR.smoke.push({ kind: 'load', where: p, msg: e.message }); }
    pages.push({ page: p, ok: ok && ERR.smoke.length === before, errors: ERR.smoke.length - before });
    try { w.destroy(); } catch (_) {}
  }
  const out = { v: app.getVersion(), packaged: app.isPackaged, env: errEnv(), windows: wins, pages, errors: ERR.smoke };
  out.ok = !ERR.smoke.length && pages.every(x => x.ok) && wins.length >= 3 && wins.every(w => !w.crashed);
  try { fs.writeFileSync(process.env.TN_SMOKE_OUT, JSON.stringify(out, null, 2)); } catch (_) {}
  app._quitting = true; app.exit(out.ok ? 0 : 1);
}

// ── 🛑 원격 끄기 스위치(v0.1.330 · 사장님: 문제 기능을 업데이트 없이 바로 막기) ─────────────────
//   today/config/flags(기본 서버 · 모든 서버 공통) = { potg, rec, lol, dc, ping, err: true = 끔, at, by } · 운영 보드 「설정 → 원격 끄기」
//   potg = 팟지·숨은 영웅 전체(수집·장면 고르기·기다림 화면) · rec = 리플레이 녹화만(카드는 나옴) · lol = 롤 클라이언트에 보내는 쓰기 요청(방 만들기·초대·자리 이동·큐 · 리플레이 녹화는 rec)
//   dc = 디스코드 음성 채널 옮기기 · ping = 게임 중 롤 화면 위 핑(입력 감지) · err = 오류 자동 보고
//   켤 때 3초 뒤 + 5분마다 읽음(약 100바이트) · 못 읽으면 전에 받은 값 그대로(처음엔 다 켜짐)
let FLAGS = {};
const flagOff = k => !!(FLAGS && FLAGS[k] === true);
async function flagsLoad() {
  if (SMOKE) return;
  if (!app.isPackaged && process.env.TN_FLAGS) { try { FLAGS = JSON.parse(process.env.TN_FLAGS); console.log('[flags] 개발용 TN_FLAGS', process.env.TN_FLAGS); } catch (_) {} return; }   // 🧪 개발 실행만
  try { const f = await getJson(`${FIREBASE_DB}/${T}/config/flags.json`); if (f && typeof f === 'object' && !f.error) { const was = JSON.stringify(FLAGS); FLAGS = f; if (JSON.stringify(f) !== was) console.log('[flags] 원격 끄기', JSON.stringify(Object.keys(f).filter(k => f[k] === true))); if (flagOff('ping')) try { cpingHookStop(); } catch (_) {} } else if (f === null) FLAGS = {}; } catch (_) {}
}
// 🏘️ v0.1.258 커뮤니티 공간(사장님: 한 프로그램 + 커뮤니티마다 따로 · A안 = 같은 서버 안에서 칸만 나눔)
//   기본 커뮤니티 = 지금까지의 today/… 그대로(옮기지 않음 · 옛 앱도 여기) · 다른 커뮤니티 = today/c/{id}/… (CT)
//   커뮤니티마다 따로(CT) = 방 목록·방·접속 중·경기 기록(기록·순위·프로필·내전 등급)·공지·신고·경고·채팅 금지·정지·운영 기록·운영자
//   같이(T) = 롤 계정·기록 공개 동의·디스코드·기기 등록·일반 판 점수·증강 가이드·팟지 재료/영상·서버 자리(conns·connCap)·설정·브릿지 방 밖 칸
//   들어가기 = 초대 코드(today/communityCodes/{코드} = id → today/communities/{id} = {name}) · config.community = {id, name}
//   바꾸면 앱을 다시 켬(실시간 연결·캐시를 깨끗이) · 정지 = 기본 커뮤니티 정지(today/bans)는 모든 커뮤니티에 · 커뮤니티 정지는 그 커뮤니티만
let CT = T, community = null;
// 🏘️ v0.1.259 **커뮤니티 전용 서버** — today/communities/{id}.db = {url, key, proj}가 있으면 그 커뮤니티 칸(CT 아래)과 자리(today/conns · config/connCap)는
//   그 Firebase 프로젝트 DB에(경로는 같음 = today/c/{id}/… · 규칙도 같은 database.rules.json) → 동시 접속 자리·전송량을 커뮤니티가 따로 씀
//   같이 쓰는 칸(계정·점수·디스코드·설정·증강·팟지·영상·커뮤니티 목록)은 그대로 기본 서버 · 로그인 표식도 서버마다 따로(cAuth · 롤 로그인 = 중계 /riot-auth {p: 프로젝트})
//   db가 없으면 예전 그대로(기본 서버 안 today/c/{id})
const cdbOk = d => d && /^https:\/\/[a-z0-9-]+\.(asia-southeast1\.firebasedatabase\.app|firebaseio\.com)$/.test(String(d.url || '')) && /^AIza[0-9A-Za-z_-]{30,40}$/.test(String(d.key || '')) && /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(String(d.proj || '')) ? { url: String(d.url), key: String(d.key), proj: String(d.proj) } : null;
let CDB = null, cAuth = null;
function setCommunity(c) {
  community = c && /^[a-z0-9_-]{2,24}$/.test(String(c.id || '')) ? { id: String(c.id), name: String(c.name || c.id).slice(0, 20), db: cdbOk(c.db) } : null; CT = community ? `${T}/c/${community.id}` : T;
  CDB = community && community.db || null; cAuth = CDB ? mkAuth(CDB) : null;
}
// 이 경로가 커뮤니티 전용 서버로 가는지 · 서버 주소 · 표식
const onC = p => !!CDB && (p === CT || p.startsWith(CT + '/') || p === `${T}/conns` || p.startsWith(`${T}/conns/`) || p === `${T}/config/connCap`);
// 🟢 v0.1.353 접속 중 전용 서버(사장님: 홈 화면 「접속 중」을 다시 · 본 서버 접속량에 영향 없게 따로) — Firebase 프로젝트 today-naejeon-live(Spark · 싱가포르)
//   경로가 'on/'으로 시작하면 이 서버 · on/{서버 = community.id 또는 _base}/{롤 계정} = {n 이름, t 태그, r 방 이름, g 게임 중, at}
//   쓰기 = 롤 로그인 본인 칸만(규칙 · 중계 /riot-auth p = today-naejeon-live · 비밀값 RIOT_AUTH_SA_TODAY_NAEJEON_LIVE) · 게스트는 안 씀
//   본 서버 접속 표시(presence · 20초)와 따로: 상태가 바뀔 때(방·게임) + 3분마다만 씀 · 6분 넘게 소식 없으면 끊김으로 봄 · 홈 화면이 떠 있을 때만 실시간으로 받음(처음 통째 → 바뀐 칸만)
const LIVE = { url: 'https://today-naejeon-live-default-rtdb.asia-southeast1.firebasedatabase.app', key: 'AIzaSyA3QdsXZnOy9kNZiozRv8uwgmv47At3MWs', proj: 'today-naejeon-live' };
let _liveAuth = null; const LA = () => _liveAuth || (_liveAuth = mkAuth(LIVE));
const onL = p => p === 'on' || p.startsWith('on/');
const baseFor = p => onL(p) ? LIVE.url : onC(p) ? CDB.url : FIREBASE_DB;
const tokFor = p => onL(p) ? LA().token() : onC(p) ? cAuth.token() : fbToken();
const uidFor = p => onL(p) ? LA().uid() : onC(p) ? cAuth.uid() : fbUid();
const dropFor = p => { if (onL(p)) LA().drop(); else if (onC(p)) cAuth.drop(); else _fbTok = null; };
// 🛡️ v0.1.293 서버 경로 검사 — 경로에 서버에서 온 값(게임 번호·날짜·계정 번호…)이 들어감 → 누가 그 값에 「..」·「?」를 넣어 다른 칸으로 새게 못 하게(주소가 정리되며 위 칸으로 올라감)
const pathBad = p => typeof p !== 'string' || /[?#\\\u0000-\u001f]/.test(p) || p.split('/').some(s => /^(\.|%2e){1,2}$/i.test(s));
const urlPath = u => String(u).slice(FIREBASE_DB.length + 1).replace(/\.json([?].*)?$/, '');   // 기본 서버 주소(…/경로.json?…) → 경로
const { buildTeams, normName } = require('./teams');   // ⚔️ 홈페이지 makeTeams 1:1 이식(랜덤 팀 짜기에 씀)
const { balanceTeams, playerScore } = require('./balance');   // ⚖️ v0.1.174 티어 점수로 밸런스 팀 짜기
const bridge = require('./bridge');
{ const _lcu = bridge.lcuRaw;   // 🛑 v0.1.330 원격 끄기 lol = 롤 클라이언트에 보내는 쓰기 요청을 막음(읽기·리플레이 녹화는 그대로 · 녹화는 rec 스위치)
  bridge.lcuRaw = (m, p, b) => (String(m || 'GET').toUpperCase() !== 'GET' && !/^\/lol-replays\//.test(String(p || '')) && flagOff('lol')) ? (console.log('[flags] 롤 쓰기 막음', m, String(p).slice(0, 60)), Promise.resolve({ status: 0, data: null, blocked: true })) : _lcu(m, p, b); }                    // 🔌 내장 브릿지(LCU EOG 캡처 → today/bridge)
const makeReplayRec = require('./replayrec');           // 🎬 팟지 영상 = 방장 PC가 리플레이를 열어 그 장면만 녹화(v0.1.33)
const makeRating = require('./rating');                // 🏅 전적 기반 점수(솔로 랭크·칼바람·아수라장)
const makePotg = require('./potg');                    // 🎬 팟지(게임 중 킬·체력 수집 → 방장이 최고 장면 고름 → 가운데 창)
let potg = null, replayRec = null, replayBusy = false;   // replayBusy = 리플레이 녹화 중(그동안 2999가 열려도 「게임 시작」으로 보지 않음)                                        // app ready 뒤 생성(userData 경로 필요)

let overlayWin = null, tray = null;
let inGame = false, userHid = false, latestPlayers = [];
let overlayMinimized = false, leftMinimized = false;   // ◀ 최소화(작업표시줄로 내림) 상태 — show 루프가 다시 띄우지 않게
let sampleActive = false;   // (미리보기 없음 — 도킹 코드 호환용)
let sessionData = null, lastFormed = 0;   // 🧩 today/session(팀 배정·투표·결과)
let config = {};            // { myName, dock, sidePanel, slot, deviceId }

// 설정 파일(userData) — 내 이름 저장
let CONFIG_PATH = '';
// 🛡️ v0.1.293 보안 점검: 로그인 갱신 증표(fbRefresh·fbRiot·cAuth)는 설정 파일에 그대로 쓰지 않고 윈도우 사용자 계정으로 암호화(safeStorage = DPAPI)해 `sec` 한 칸에 —
//   설정 파일이 복사돼 나가거나 같은 PC의 다른 윈도우 사용자가 읽어도 증표를 못 씀 · 메모리 안 config는 예전 모양 그대로(코드 나머지는 그대로)
//   암호화를 못 쓰는 환경이면 예전처럼 그대로 저장 · 못 풀면(다른 PC로 복사한 파일 등) 증표만 버림 = 다시 로그인
const SEC_KEYS = ['fbRefresh', 'fbRiot', 'cAuth'];
// 🔧 v0.1.294(Electron 45): safeStorage 동기 함수(encryptString·decryptString)가 46에서 없어짐 → 비동기 함수로 —
//   읽기 = 켤 때 한 번 기다려서 품(loadConfig = async) · 쓰기 = 증표가 바뀐 때만 뒤에서 다시 암호화하고 끝나면 파일을 한 번 더 씀
//   (그 사이 saveConfig는 직전 암호문을 그대로 씀 = 증표가 그대로 적히는 순간 없음 · 그 틈에 꺼지면 새 증표만 잃음 = 다시 로그인)
let _secPlain = false;   // 읽은 파일에 암호화 안 된 증표가 있었음 → 바로 한 번 다시 저장
let _secOk = false, _secJson = '', _secBlob = null, _secJob = null;   // _secBlob = _secJson(증표 묶음 글)을 암호화한 것
const secPick = c => { const o = {}; for (const k of SEC_KEYS) if (c[k] != null) o[k] = c[k]; return o; };
async function loadConfig(file) {
  let c; try { c = JSON.parse(fs.readFileSync(file || CONFIG_PATH, 'utf8')); } catch (_) { c = {}; }
  if (!c || typeof c !== 'object') c = {};
  try { _secOk = !!(await safeStorage.isAsyncEncryptionAvailable()); } catch (_) { _secOk = false; }
  _secPlain = SEC_KEYS.some(k => c[k] != null);
  if (c.sec) {
    try {
      const d = await safeStorage.decryptStringAsync(Buffer.from(String(c.sec), 'base64')), o = JSON.parse(d.result);
      for (const k of SEC_KEYS) if (o && o[k] != null) c[k] = o[k];
      if (!d.shouldReEncrypt && !_secPlain) { _secBlob = String(c.sec); _secJson = JSON.stringify(secPick(c)); }   // 열쇠가 바뀌었으면 다음 저장 때 다시 암호화
    } catch (_) {}
    delete c.sec;
  }
  return c;
}
function saveConfig() {
  try {
    if (!_secOk) { fs.writeFileSync(CONFIG_PATH, JSON.stringify(config)); return; }
    const out = Object.assign({}, config), o = secPick(out), j = JSON.stringify(o), any = Object.keys(o).length > 0;
    for (const k of SEC_KEYS) delete out[k]; delete out.sec;
    if (!any) { _secJson = j; _secBlob = null; }
    else { if (j !== _secJson) secRefresh(j); if (_secBlob) out.sec = _secBlob; }
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(out));
  } catch (_) {}
}
function secRefresh(j) {   // 뒤에서 다시 암호화 → 끝나면 파일에 반영(겹쳐 불려도 차례대로 · 같은 내용은 건너뜀)
  _secJob = (_secJob || Promise.resolve()).then(async () => {
    if (j === _secJson) return;
    try { const b = (await safeStorage.encryptStringAsync(j)).toString('base64'); _secJson = j; _secBlob = b; saveConfig(); } catch (_) {}
  });
}

// 🖥️ 롤 클라이언트 창에 도킹 — SetWinEventHook(LOCATIONCHANGE)로 이동 즉시 추종(찰싹·덜렁임 없음)
// 이벤트 기반이라 클라를 드래그하면 프레임 단위로 따라옴 + 90ms 폴백(놓친 이벤트·켜짐/꺼짐 감지)
let dockedBounds = null;   // 마지막 적용 좌표(중복 setBounds 방지)
let dockedNow = false, dockProc = null, _dockBuf = '';
let leftWin = null, leftDockedBounds = null, leftUserHid = false;   // 🖥️ 오른쪽 패널(입장·팀짜기·오늘 기록)
let slotWin = null, _slotSig = '', _slotTeam = 0, _slotDoneFormed = 0;   // 📍 클라 로비 위 '내 팀 여기' 마커 (_slotDoneFormed=게임이 시작된 팀결성 시각 → 그 판 끝나도 재등장 안 함)
let _floating = false;   // 클라 없음 = 패널을 독립 창으로 띄운 상태
let _lastRect = null;    // 마지막 감지된 클라 창 좌표(팀 마커 갱신용)
let _clientPresent = false, _goneTimer = null, _quitPromptOpen = false;   // 🚪 클라 창 존재 추적(종료 시 "같이 끌까요?" 확인창)
let _startTs = 0;        // 시작 시각(시작 직후 잠깐은 패널 안 숨김)
const _dockScript = `
$ErrorActionPreference='SilentlyContinue'
Add-Type @'
using System;using System.Runtime.InteropServices;
public class Win{
 [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c,string n);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h,int a,out RECT r,int s);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern IntPtr SetWinEventHook(uint a,uint b,IntPtr m,WinEventProc cb,uint p,uint t,uint f);
 [DllImport("user32.dll")] public static extern IntPtr SetTimer(IntPtr h,IntPtr id,uint ms,IntPtr fn);
 [DllImport("user32.dll")] public static extern int GetMessage(out MSG m,IntPtr h,uint a,uint b);
 [DllImport("user32.dll")] public static extern bool TranslateMessage(ref MSG m);
 [DllImport("user32.dll")] public static extern IntPtr DispatchMessage(ref MSG m);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h,int i);
 [DllImport("user32.dll")] public static extern IntPtr GetTopWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h,uint c);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int cx,int cy,uint f);
 public delegate void WinEventProc(IntPtr hook,uint ev,IntPtr hwnd,int idO,int idC,uint th,uint tm);
 public struct RECT{public int L,T,R,B;}
 public struct POINT{public int X,Y;}
 public struct MSG{public IntPtr hwnd;public uint msg;public IntPtr wp;public IntPtr lp;public uint time;public POINT pt;}
 static IntPtr target=IntPtr.Zero;
 static string last=null;
 static WinEventProc cb;
 static uint ourPid=__OUR_PID__;          // 이 앱 메인 프로세스(패널 창 주인)
 static bool withClient=__WITH_CLIENT__;  // 도킹 켬 = 롤 클라도 묶음에 넣음
 static bool Ours(IntPtr h){ uint p; GetWindowThreadProcessId(h,out p); return p==ourPid; }
 static bool Topmost(IntPtr h){ return (GetWindowLong(h,-20)&8)!=0; }   // WS_EX_TOPMOST(마커·팟지·확인창)
 static bool InGroup(IntPtr h){ return h!=IntPtr.Zero && ((withClient && h==target) || Ours(h)); }
 static string Snap(){
  IntPtr h=FindWindow(null,"League of Legends");
  target=h;
  if(h==IntPtr.Zero) return "gone";                // 클라 창 자체가 없음(=종료) — 최소화와 구분
  if(!IsWindowVisible(h)||IsIconic(h)) return "";  // 최소화/숨김(=종료 아님·플로팅)
  RECT r; if(DwmGetWindowAttribute(h,9,out r,16)!=0 && !GetWindowRect(h,out r)) return "";  // 9=DWMWA_EXTENDED_FRAME_BOUNDS(보이는 실제 경계·투명 테두리 제외)
  IntPtr f=GetForegroundWindow();
  int fg=(f==h || Ours(f))?1:0;                    // 클라 '또는 우리 창'이 활성 = 한 묶음이 활성(클라↔패널 오갈 때 마커 안 깜빡임)
  return r.L+" "+r.T+" "+r.R+" "+r.B+" "+fg;
 }
 // 🪟 한 묶음 올리기 — 클라·왼쪽 창·오른쪽 창 중 하나가 활성이 되면 나머지를 그 바로 아래로(활성은 안 뺏음)
 //   ⚠️ 항상 위(topmost) 창은 빼야 함: 그 아래로 끼우면 끼운 창도 항상 위가 됨
 static void Restack(){
  IntPtr f=GetForegroundWindow();
  if(!InGroup(f) || Topmost(f) || IsIconic(f)) return;
  IntPtr prev=f;
  for(IntPtr h=GetTopWindow(IntPtr.Zero); h!=IntPtr.Zero; h=GetWindow(h,2)){   // 위에서부터(지금 순서 유지)
   if(h==f || !InGroup(h) || !IsWindowVisible(h) || IsIconic(h) || Topmost(h)) continue;
   SetWindowPos(h,prev,0,0,0,0,0x0213);            // NOSIZE|NOMOVE|NOACTIVATE|NOOWNERZORDER
   prev=h;
  }
 }
 static void Emit(){ string s=Snap(); if(s!=last){ last=s; Console.Out.WriteLine(s); Console.Out.Flush(); } }
 static void OnEvent(IntPtr hook,uint ev,IntPtr hwnd,int idO,int idC,uint th,uint tm){
  if(ev==0x800B){ if(idO!=0 || hwnd!=target) return; }   // 위치변경=대상 창 본체만(오버헤드 최소)
  Emit();
  if(ev==0x0003) Restack();
 }
 public static void Run(){
  cb=new WinEventProc(OnEvent);
  SetWinEventHook(0x0003,0x0003,IntPtr.Zero,cb,0,0,0);   // FOREGROUND(전경 전환)
  SetWinEventHook(0x0016,0x0017,IntPtr.Zero,cb,0,0,0);   // MINIMIZE START/END
  SetWinEventHook(0x800B,0x800B,IntPtr.Zero,cb,0,0,0);   // LOCATIONCHANGE(이동/크기=실시간 추종)
  SetTimer(IntPtr.Zero,IntPtr.Zero,90,IntPtr.Zero);      // 폴백 90ms(놓친 이벤트·클라 켜짐/꺼짐)
  Emit();
  MSG m;
  while(GetMessage(out m,IntPtr.Zero,0,0)>0){ if(m.msg==0x0113) Emit(); TranslateMessage(ref m); DispatchMessage(ref m); }
 }
}
'@
[Win]::Run()`;
const _dockText = (withClient) => _dockScript.replace('__OUR_PID__', String(process.pid)).replace('__WITH_CLIENT__', withClient ? 'true' : 'false');
// 🛡️ v0.1.152 PowerShell = 스크립트 파일로 실행(-File) — 예전 -EncodedCommand(인코딩 명령)는 악성코드가 자주 쓰는 모양이라 백신 오탐 위험(배포 위험 점검 #8)
//   스크립트 내용은 그대로 · userData/ps/{이름}.ps1에 UTF-8(BOM · 한글 안 깨지게)로 씀(내용이 같으면 다시 안 씀) · 켜는 속도 같음
//   ⚠️ 회사 PC처럼 그룹 정책으로 실행 정책을 잠가 두면 -File이 거절됨(-ExecutionPolicy Bypass로도 못 넘음) → 그 PC만 예전 인코딩 방식(_psEnc · 레지스트리로 켤 때 한 번 확인)
let _psEnc = false;
const _psWritten = new Map();
function psFile(name, text) {
  try {
    const dir = path.join(app.getPath('userData'), 'ps'), f = path.join(dir, name + '.ps1');
    if (_psWritten.get(f) !== text) {
      fs.mkdirSync(dir, { recursive: true });
      const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '') : null;
      if (cur !== text) fs.writeFileSync(f, '\uFEFF' + text, 'utf8');
      _psWritten.set(f, text);
    }
    return f;
  } catch (_) { return null; }   // 못 쓰면 예전 방식
}
function psArgs(name, text, args = []) {
  const base = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass'], f = !_psEnc && psFile(name, text);
  if (f) return base.concat(['-File', f], args.map(String));
  return base.concat(['-EncodedCommand', Buffer.from(args.length ? `& {${text}} ${args.join(' ')}` : text, 'utf16le').toString('base64')]);
}
if (process.platform === 'win32') for (const k of ['HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\PowerShell', 'HKCU\\SOFTWARE\\Policies\\Microsoft\\Windows\\PowerShell'])
  try { require('child_process').execFile('reg', ['query', k, '/v', 'ExecutionPolicy'], { windowsHide: true, timeout: 5000 }, (e, out) => {
    const m = /ExecutionPolicy\s+REG_SZ\s+(\S+)/i.exec(String(out || ''));
    if (m && !/^(Bypass|Unrestricted)$/i.test(m[1])) { _psEnc = true; console.log('[ps] 그룹 정책 실행 정책 ' + m[1] + ' → 예전 인코딩 방식'); }
  }); } catch (_) {}

let _merged = false;   // 🚪 클라 없음 = 두 창이 맞붙은 한 창(머리줄 하나 — 왼쪽 제목·오른쪽 ⚙–✕)
function setMerged(v) {
  if (v === _merged) return; _merged = v;
  for (const w of [overlayWin, leftWin]) if (w && !w.isDestroyed()) w.webContents.send('merged', v);
}
function setDockedFlag(v) {                    // 도킹 상태 → 오버레이에 알려 모서리 각지게(각/둥금 전환)
  if (v === dockedNow) return; dockedNow = v;
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('docked', v);
}
// 🚪 창 움직임 연출(v0.1.126 · 사장님: 게임 시작 때 문이 닫히듯 · 클라 켜지면 하나였던 창이 좌우로 촥) — 순간 이동 대신 짧게 미끄러짐
//   움직이는 중에 새 자리가 오면(클라를 끌거나 크기 바꿈) 도착점만 바꿔 그대로 따라감 · ms 없이 부르면 움직이는 중이 아닐 때만 바로 옮김
const _winAnim = new Map();
// 🚪 v0.1.127 움직임 곡선(사장님: 진짜 문처럼 · 튕기는 느낌) — close = 점점 빨라져 맞닿는 순간(72%) 살짝 튕겨 물러났다 멈춤 · open = 제자리를 살짝(3.7%) 지나쳤다 돌아옴
const CURVE = {
  smooth: k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2,
  close: k => k < 0.72 ? Math.pow(k / 0.72, 2.2) : 1 - 0.05 * Math.sin(Math.PI * (k - 0.72) / 0.28),
  open: k => { const x = k - 1; return 1 + 2 * x * x * x + x * x; },
  // 🧲 v0.1.163 합쳐짐(사장님: 전에 없던 틈) — close의 튕김(맞닿은 뒤 각자 바깥으로 5% 물러남)이 v0.1.162로 부드러워지며 틈으로 또렷이 보임 → 튕김 없이 감속하며 딱 맞닿음
  merge: k => 1 - Math.pow(1 - k, 3) * (1 - 0.35 * k),
};
// 크기를 끝에 바꾸는 움직임(close·merge)은 움직이는 동안 **안쪽 가장자리**(가는 쪽)를 목표에 맞춰 옮김 — 붙었을 때 폭(402)과 합친 폭(430)이 달라 이음매에 28px 틈이 나던 것 · 세로는 가운데 맞춤
function moveTarget(from, to, sizeAtEnd) {
  if (!sizeAtEnd || (from.width === to.width && from.height === to.height)) return to;
  return { x: to.x > from.x ? to.x + to.width - from.width : to.x, y: Math.round(to.y + (to.height - from.height) / 2) };
}
//   ⚡ v0.1.128 부드럽게(사장님: 최대한 부드럽게) — 실측: 창마다 setInterval(16)이 윈도우 타이머(15.6ms 단위) 때문에 실제론 ~31ms(초당 33번)마다,
//   두 창이 최대 15ms 어긋나게 움직였음 → 모든 창을 한 타이머로 같은 순간에(짧게 다시 확인 = 윈도우가 허락하는 가장 빠른 ~15.6ms · 초당 ~64번)
//   + 움직이는 동안은 위치만(크기를 매번 바꾸면 화면을 다시 그려 무거움) — 크기는 열릴 땐 시작에, 닫힐 땐 끝에 한 번(그때는 홈·로고가 덮거나 막 나타나는 순간)
//   ⚡ v0.1.162(사장님: 합쳐질 때 살짝 버벅임) — 실측(164Hz 모니터 · 화면 164장/초 녹화): 앱 타이머는 15ms로 고름(렉 아님) · 그런데 모니터가 1초에 164번 그리는데 창은 64번만 움직여
//   화면 58~66%가 멈춘 장 + 2장·3장씩 들쭉날쭉 = 버벅여 보임 → 움직이는 동안(0.5초)만 setImmediate로 촘촘히 깨어나 **모니터 한 장마다**(주사율 = 그 화면 displayFrequency) 위치를 바꿈
//   (윈도우 기본 타이머는 15.6ms보다 빨리 못 깨어남 · 움직임이 끝나면 바로 멈춤 → 평소 CPU 그대로)
let _animTimer = null, _animStep = 16, _animLast = 0;
function animStepFor(b) { let hz = 60; try { hz = screen.getDisplayMatching(b).displayFrequency || 60; } catch (_) {} return Math.max(2.5, 1000 / Math.min(Math.max(hz, 30), 360) * (+process.env.TN_ANIM_DIV || 0.5)); }
function animWait() {   // 다음 위치 바꿀 때까지 촘촘히(setImmediate) — 움직이는 창이 없으면 그만
  if (!_winAnim.size) { _animTimer = null; return; }
  _animTimer = setImmediate(() => { if (performance.now() - _animLast >= _animStep) animTick(); else animWait(); });
}
function animTick() {
  _animTimer = null;
  const now = performance.now(); _animLast = now;
  for (const [win, st] of _winAnim) {
    if (win.isDestroyed()) { _winAnim.delete(win); continue; }
    if (global.__animLog) global.__animLog.push([win.id, now]);   // 🧪 TN_DOCK_SIM 부드러움 측정용(배포본엔 없음)
    const k = Math.min(1, (now - st.t0) / st.ms), e = st.curve(k), b = st.to, m = st.mv || b;
    const x = Math.round(st.from.x + (m.x - st.from.x) * e) | 0, y = Math.round(st.from.y + (m.y - st.from.y) * e) | 0;   // | 0 = -0 → 0(Electron은 -0을 정수로 못 받아 오류 창이 뜸)
    if (k >= 1) { win.setBounds(b); _winAnim.delete(win); }
    else if (x !== st.lx || y !== st.ly) { win.setPosition(x, y); st.lx = x; st.ly = y; }
    if (st.fade) try { win.setOpacity(Math.min(1, k * 2.5)); } catch (_) {}   // 처음 나타날 때 = 다가오며 서서히
  }
  if (_winAnim.size) animWait();
}
function moveWin(win, to, ms, opt) {
  if (!win || win.isDestroyed() || !to) return;
  to = { x: Math.round(to.x) | 0, y: Math.round(to.y) | 0, width: Math.round(to.width) | 0, height: Math.round(to.height) | 0 };
  const cur = _winAnim.get(win);
  if (cur) { cur.to = to; cur.mv = moveTarget(cur.from, to, cur.atEnd); return; }
  if (!ms) { win.setBounds(to); return; }
  const curveName = (opt && opt.curve) || 'smooth', from = win.getBounds(), atEnd = curveName === 'close';   // merge(v0.1.163) = 크기를 시작에(끝에 바꾸면 다시 그리기 전 틈이 깜빡임)
  if (from.width !== to.width || from.height !== to.height) {   // 크기는 한 번만: 열림·갈라짐 = 시작에(움직이며 나타남) · 닫힘·합쳐짐 = 끝에(그때는 덮임)
    if (!atEnd) { win.setBounds({ x: from.x, y: from.y, width: to.width, height: to.height }); from.width = to.width; from.height = to.height; }
  }
  _winAnim.set(win, { from, to, mv: moveTarget(from, to, atEnd), atEnd, t0: performance.now(), ms, curve: CURVE[curveName], fade: opt && opt.fade, lx: from.x, ly: from.y });
  _animStep = animStepFor(to);
  if (!_animTimer) { _animLast = 0; animWait(); }
}
const DOOR_MS = 520;   // 문 닫힘·열림·합쳐짐·갈라짐 한 번 길이(v0.1.127: 튕김까지 보이게 420 → 520)
// 🚪 창 안 화면을 문짝처럼(경첩 = 바깥쪽 모서리) 살짝 돌리는 연출 — 창 자체는 못 기울여서 안쪽 #panel만(렌더러 door-fx)
//   v2(v0.1.176 · 사장님: 분리·합체 효과 검토 → 디벨롭): ① 왼쪽(투명 창)·오른쪽(불투명 창) 문짝 틈 바탕을 같게 ② 합체 단계를 겹침(창이 70% 모였을 때 테두리 · 문짝은 끝까지 = keep) ③ 분리 = 갈라지는 동안 안쪽 금빛 선이 옅어짐(unseam · 기다림 없음)
const ZIP_AT = Math.round(DOOR_MS * 0.7), HOME_AT = DOOR_MS + 150;
function doorFx(act, extra) { for (const [w, side] of [[overlayWin, 'left'], [leftWin, 'right']]) if (w && !w.isDestroyed()) try { w.webContents.send('door-fx', Object.assign({ act, side, ms: DOOR_MS, v2: true }, extra || {})); } catch (_) {} }
function clientRect(pb) {   // 도킹 줄 원시 px → 화면 좌표(배율 반영) + 그 모니터 작업 영역
  const sf = (screen.getPrimaryDisplay().scaleFactor) || 1;
  const cx = pb.x / sf, cy = pb.y / sf, cw = pb.w / sf, ch = pb.h / sf;
  return { cx, cy, cw, ch, disp: screen.getDisplayMatching({ x: Math.round(cx), y: Math.round(cy), width: Math.round(cw), height: Math.round(ch) }) };
}
function dockBoundsL(pb) {   // ◀ 팀/명단 오버레이 = 클라 왼쪽 바깥
  const { cx, cy, ch, disp } = clientRect(pb), dispLeft = disp.workArea.x;
  let W = Math.min(400, Math.round(cx - dispLeft)); if (W < 300) W = 300;
  let x = Math.round(cx - W); if (x < dispLeft) x = dispLeft;
  return { x, y: Math.round(cy), width: W + 2, height: Math.round(ch) };
}
function dockBoundsR(pb) {   // ▶ 내 정보 패널 = 클라 오른쪽 바깥
  const { cx, cy, cw, ch, disp } = clientRect(pb), dispRight = disp.workArea.x + disp.workArea.width;
  let x = Math.round(cx + cw) - 2;
  let W = Math.min(400, Math.round(dispRight - x)); if (W < 300) W = 300;
  if (x + W > dispRight) x = Math.max(disp.workArea.x, dispRight - W);
  return { x, y: Math.round(cy), width: W, height: Math.round(ch) };
}
// 📌 v0.1.276 접기 손잡이(사장님: 왼쪽 창을 ✕로 끄면 다시 여는 게 불편 → 「접기 손잡이」 선택)
//   롤 클라에 붙어 있을 때 머리의 —·✕ 대신 「접기」 하나 · 종료는 ⚙ 설정·트레이 · 클라가 없을 때(홈·합친 창·도킹 끔)는 예전 —·✕ 그대로
//   접힘은 저장(config.foldL/foldR) · 팀이 정해지거나 투표·드래프트가 시작되는 등 꼭 봐야 할 때는 저절로 펼침(unfoldL)
// ✨ v0.1.277(사장님: 세로 글자 손잡이는 디자인이 별로 → 빛이 새어 나오는 느낌 · 마우스를 대면 창이 스르륵 나오며 화살표 · 화살표를 누르면 예전처럼 열림)
//   접히면 창(왼쪽·오른쪽)은 숨기고, 클라 가장자리에 따로 띄운 투명 손잡이 창(desktop/foldtab.html · FOLD_HW 폭 · 클라 높이)만 둠
//   = 클라와 창 사이 틈에서 금빛이 새어 나옴 → 마우스를 올리면 창 조각이 스르륵 나오며 화살표 → 누르면 창이 클라 쪽에서 미끄러져 나오며 열림(문 열림 효과)
//   손잡이 창도 우리 프로세스 창이라 도킹 스크립트가 클라와 같이 올림 · 포커스를 안 가져감(focusable false)
const FOLD_HW = 64;   // 창 조각 34 + 바깥 빛 30
const canFold = () => !_floating && !_homeOn && !inGame && _door !== 'closed' && !_bootWait && !_quiet;
const foldOn = side => !!(side === 'L' ? config.foldL : config.foldR) && canFold();
let _foldSig = '';
function sendFold(force) {
  const c = canFold(), sig = `${c}|${!!config.foldL}|${!!config.foldR}`;
  if (force || sig !== _foldSig) {
    _foldSig = sig;
    for (const [w, f] of [[overlayWin, config.foldL], [leftWin, config.foldR]]) if (w && !w.isDestroyed()) try { w.webContents.send('fold', { can: c, fold: c && !!f }); } catch (_) {}
  }
  syncFoldTabs();
}
const _foldTab = { L: null, R: null }, _foldTabSig = { L: '', R: '' };
function foldTabBounds(side, pb) {
  if (side === 'L') { const b = dockBoundsL(pb); return { x: b.x + b.width - FOLD_HW, y: b.y, width: FOLD_HW, height: b.height }; }
  const b = dockBoundsR(pb); return { x: b.x, y: b.y, width: FOLD_HW, height: b.height };
}
function makeFoldTab(side) {
  const w = new BrowserWindow({ width: FOLD_HW, height: 600, show: false, frame: false, transparent: true, hasShadow: false, backgroundColor: '#00000000',
    resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: false, roundedCorners: false, paintWhenInitiallyHidden: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  w.loadFile('desktop/foldtab.html', { query: { side } });
  w.on('closed', () => { _foldTab[side] = null; _foldTabSig[side] = ''; });
  return w;
}
function syncFoldTabs() {   // 손잡이 창 = 접힘 + 클라에 붙어 있음 + 클라 위치를 알 때만 · 위치는 바뀐 때만 옮김
  for (const side of ['L', 'R']) {
    const want = foldOn(side) && !!_lastRect && (side === 'L' || config.sidePanel !== false);
    let w = _foldTab[side];
    if (!want) { if (w && !w.isDestroyed() && w.isVisible()) w.hide(); continue; }
    if (!w || w.isDestroyed()) w = _foldTab[side] = makeFoldTab(side);
    const b = foldTabBounds(side, rectPb(_lastRect)), sig = `${b.x},${b.y},${b.width},${b.height}`;
    if (sig !== _foldTabSig[side]) { _foldTabSig[side] = sig; w.setBounds(b); }
    if (!w.isVisible()) { w.showInactive(); try { w.webContents.send('foldtab-in'); } catch (_) {} }
  }
}
// 🔊 v0.1.281 효과음(사장님: 아주 자연스럽게) = 사람이 누른 접기·펼치기만(user) · 저절로 펼침(팀 정해짐 등)은 조용히
//   소리 파일 = assets/sfx/fold-out·fold-in.ogg(tools/fold-sfx.py · v0.1.285 돌 끄는 「그르륵」 · 힌트 소리 없앰) · 재생 = 렌더러(desktop/fold.js · foldtab.html) · 크기 = ⚙ 효과음
function setFold(side, v, user) {
  const k = side === 'L' ? 'foldL' : 'foldR'; v = !!v;
  if (!!config[k] === v) { sendFold(true); return; }
  const win = side === 'L' ? overlayWin : leftWin, anim = canFold() && !!_lastRect && win && !win.isDestroyed();
  config[k] = v; saveConfig();
  if (side === 'R' && !v) { leftUserHid = false; leftMinimized = false; if (config.sidePanel === false) { config.sidePanel = true; refreshTrayMenu(); } }
  if (side === 'L' && !v) { userHid = false; overlayMinimized = false; }
  if (!anim) { sendFold(true); return; }
  const to = side === 'L' ? dockBoundsL(rectPb(_lastRect)) : dockBoundsR(rectPb(_lastRect)), dir = side === 'L' ? 1 : -1;   // dir = 클라 쪽
  if (side === 'L') dockedBounds = null; else leftDockedBounds = null;
  // v0.1.279(사장님: 접힐 때 창이 클라 위로 들어감 → 뒤로 들어가게) — 창은 제자리 · 창 안 화면(#panel)만 클라 쪽 가장자리로 미끄러져 잘려 나감
  //   = 클라 뒤로 들어가는 것처럼 보임(창 가장자리 = 클라 가장자리) · 오른쪽 창은 바탕이 불투명이라 창 투명도도 같이 줄임 · 렌더러 = desktop/fold.js 'fold-anim'
  const fa = d => { try { win.webContents.send('fold-anim', d); } catch (_) {} };
  const vol = user ? sfxVolNow() : 0;
  const fadeWin = (from, to2, ms) => { if (side !== 'R') return; const t0 = Date.now(), iv = setInterval(() => { const k2 = Math.min(1, (Date.now() - t0) / ms); try { if (!win.isDestroyed()) win.setOpacity(from + (to2 - from) * k2); } catch (_) {} if (k2 >= 1) clearInterval(iv); }, 16); };
  _winAnim.delete(win); if (!win.isDestroyed()) win.setBounds(to);
  if (v) {   // 접기 → 그 자리에 빛 손잡이
    const MS = 260;
    fa({ act: 'out', ms: MS, vol }); fadeWin(1, 0, MS);
    setTimeout(() => {
      if (!win.isDestroyed()) { if (foldOn(side)) win.hide(); try { win.setOpacity(1); } catch (_) {} }
      setTimeout(() => fa({ act: 'reset' }), 60);
      sendFold(true); applyRaise();
    }, MS + 20);
    try { win.webContents.send('fold', { can: true, fold: true }); } catch (_) {}
    return;
  }
  // 펼치기 = 손잡이를 내리고 창 안 화면이 클라 뒤에서 미끄러져 나옴
  const t = _foldTab[side]; if (t && !t.isDestroyed() && t.isVisible()) t.hide();
  sendFold(true);
  fa({ act: 'pre' });   // 화면을 클라 쪽 바깥(잘린 곳)에 둔 채로 창을 띄움
  if (side === 'R') try { win.setOpacity(0); } catch (_) {}
  setTimeout(() => {
    if (win.isDestroyed()) return;
    win.showInactive(); fa({ act: 'in', ms: 380, vol }); fadeWin(0, 1, 160);
    applyRaise();
  }, 50);
}
const unfoldL = () => { if (config.foldL) setFold('L', false); };
let _foldPh = null;
function doorBounds(pb, which) {   // 🚪 문 닫힌 자리 = 두 창이 클라 가운데에서 맞닿음(높이 = 클라 · 폭 = 붙어 있던 폭)
  const { cx, cy, cw, ch } = clientRect(pb), mid = Math.round(cx + cw / 2);
  const wL = dockBoundsL(pb).width, wR = dockBoundsR(pb).width;
  return which === 'left' ? { x: mid - wL, y: Math.round(cy), width: wL, height: Math.round(ch) } : { x: mid, y: Math.round(cy), width: wR, height: Math.round(ch) };
}
function applyDock(pb, ms) {                   // 팀/명단 오버레이 = 클라 '왼쪽' 바깥에 붙임
  if (!overlayWin || !pb) return;
  moveWin(overlayWin, dockBoundsL(pb), ms, { curve: 'open' });
}
function applyDockLeft(pb, ms) {                // 내 정보 패널 = 클라 '오른쪽' 바깥에 붙임
  if (!leftWin || leftWin.isDestroyed() || !pb) return;
  moveWin(leftWin, dockBoundsR(pb), ms, { curve: 'open' });
}
function hideLeftPanel() { if (leftWin && !leftWin.isDestroyed() && leftWin.isVisible()) leftWin.hide(); leftDockedBounds = null; }
// 🚪 게임 시작 = 클라가 사라지는 순간 좌우 창이 클라 가운데로 미끄러져 맞닿고(문 닫힘) 숨음 → 게임 끝나고 클라가 돌아오면 가운데에서 좌우로 열림
//   _door: null | 'closed'(문 닫고 숨김 · 게임 중) · _bootWait = 켠 직후 첫 도킹 줄 기다림(클라가 이미 켜져 있으면 처음부터 붙은 채로 · 없으면 합친 창)
const GAME_PH = new Set(['ChampSelect', 'GameStart', 'InProgress', 'Reconnect']);
let _door = null, _bootWait = true;
// 🖥️ v0.1.154 윈도우 시작 때 자동 실행(사장님) — `--autostart`로 켜지면 _quiet = 창 안 띄우고 트레이에만 · 롤 클라가 뜨면 그때 붙어서 나타남 · 트레이 클릭·바로가기 다시 실행 = 바로 보임
//   업데이트로 다시 켜질 때도 조용히 켜진 상태였으면 그대로(config.quietNext)
let _quiet = false;
function quietOff() {   // 조용한 시작 끝 → 롤 클라 없으면 홈(합친 창)으로
  if (!_quiet) return false;
  _quiet = false;
  if (!_clientPresent && !inGame) { _floating = false; floatPanels(); }
  return true;
}
function applyAutoLaunch() {   // 설정값을 윈도우 시작 프로그램에 반영(설치본만 · 켤 때마다 = 경로가 바뀌어도 맞춤)
  if (!app.isPackaged || process.platform !== 'win32') return;
  try { app.setLoginItemSettings({ openAtLogin: config.autoLaunch !== false, path: process.execPath, args: ['--autostart'], name: 'TodayNaejeon' }); } catch (e) { console.log('[autostart]', e && e.message); }
}
const rectPb = p => ({ x: p[0], y: p[1], w: p[2] - p[0], h: p[3] - p[1] });
function closeDoors() {
  _door = 'closed'; _floating = true; _lastRaise = null; dockedBounds = null; leftDockedBounds = null; setMerged(false);
  hideSlotMarker(); sendFold();   // ✨ 빛 손잡이도 내림
  const pb = _lastRect && rectPb(_lastRect);
  if (pb) {
    moveWin(overlayWin, doorBounds(pb, 'left'), DOOR_MS, { curve: 'close' }); moveWin(leftWin, doorBounds(pb, 'right'), DOOR_MS, { curve: 'close' }); doorFx('close');
    // 🏠 v0.1.127: 맞닿는 순간 하나로 합쳐지며 우리 로고(사장님) — 닫힌 두 문 자리 그대로
    //   v0.1.127 다듬기(사장님: 합쳐진 뒤 로고가 어색) — 맞닿는 순간 화면이 어두워지고, 튕김까지 끝나 문이 멈춘 뒤에 로고를 천천히 겹침
    setTimeout(() => { if (_door === 'closed') doorFx('dim'); }, Math.round(DOOR_MS * 0.72));
    setTimeout(() => { if (_door !== 'closed') return; const a = doorBounds(pb, 'left'), b = doorBounds(pb, 'right'); showHome({ x: a.x, y: a.y, width: b.x + b.width - a.x, height: a.height }, 'logo', 350); setTimeout(() => { if (_door === 'closed') hidePanelsQuiet(); }, 380); }, DOOR_MS + 60);
  }
  setTimeout(() => { if (_door === 'closed') { hideOverlay(); if (leftWin && !leftWin.isDestroyed() && leftWin.isVisible()) leftWin.hide(); hideHome(320); } }, DOOR_MS + 1700);   // 로고를 1초쯤 보여 주고 숨김(로딩 화면이 덮음) · v0.1.159 로고 영상 되돌림 · v0.1.161 v0.1.160 효과도 되돌림(사장님: 과함)
}
// 🪟 Win11 창 모서리 둥글림 강제 해제 (roundedCorners:false가 안 먹는 환경 대비 · DWMWA_WINDOW_CORNER_PREFERENCE=33·DONOTROUND=1)
function forceSquareCorners(win) {
  if (!win || win.isDestroyed()) return;
  let hwnd;
  try { const b = win.getNativeWindowHandle(); hwnd = b.length >= 8 ? b.readBigUInt64LE(0).toString() : String(b.readUInt32LE(0)); } catch (_) { return; }
  const ps = `Add-Type -Namespace Sq -Name W -MemberDefinition '[DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr h,int a,ref int v,int s);'; $v=1; [Sq.W]::DwmSetWindowAttribute([IntPtr]${hwnd},33,[ref]$v,4)`;
  try { spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true }); } catch (_) {}
}
function squareAllPanels() { for (const w of [overlayWin, leftWin, slotWin]) forceSquareCorners(w); }
// 📍 클라 로비 위 '내 팀 여기' 마커 — 팀 컬럼을 네모 테두리로 강조(클릭 통과)
let _slotReady = false;
function createSlotWin() {
  slotWin = new BrowserWindow({
    width: 300, height: 300, show: false, frame: false, transparent: true, hasShadow: false,
    backgroundColor: '#00000000',   // 완전 투명(흰 배경 렌더 방지)
    resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: false, roundedCorners: false, paintWhenInitiallyHidden: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  slotWin.setIgnoreMouseEvents(true, { forward: true });   // 클릭 통과 → 클라 조작 방해 X
  slotWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  _slotReady = false;
  slotWin.webContents.on('did-finish-load', () => { _slotReady = true; _slotMsg = ''; _slotSig = ''; });   // _slotSig 비움 → 다음 updateSlotMarker가 크기·zoom 다시 맞춤   // 내용은 처음 보일 때 updateSlotMarker가 보냄
  slotWin.loadFile('slot/slot.html');
  slotWin.on('closed', () => { slotWin = null; _slotReady = false; });
}
function _hideSlotOnly() { if (slotWin && !slotWin.isDestroyed() && slotWin.isVisible()) slotWin.hide(); _slotSig = ''; _slotMsg = ''; }
function hideSlotMarker() { _hideSlotOnly(); try { cpingSync(null); } catch (_) {} hideFlBar(true); }   // 📍 v0.1.221 롤 클라 핑 창도 같이(조건은 cpingSync가 봄)
function _repaintSlot() {   // 투명창이 흰 박스로 안 그려지는 Win 버그 → 1px 넛지로 강제 리페인트
  if (!slotWin || slotWin.isDestroyed()) return;
  try { const b = slotWin.getBounds(); slotWin.setBounds({ x: b.x, y: b.y, width: b.width + 1, height: b.height }); slotWin.setBounds(b); } catch (_) {}
}
let lobbySeat = null, lobbyPhase = null, lobbyCustom = null, lobbyParty = null, lobbyCust = null, _slotMsg = '';   // 🪑 브릿지 pollSeat(1초): 롤 페이즈 · 커스텀 로비에서 내가 앉은 쪽(1·2·'spec'·null) · 커스텀 방인지
// 🔀 대기실 방식 자동(v0.1.81 · 사장님) — 방장 롤 대기방이 일반 큐(커스텀 아님)면 「일반판」, 롤 로비면 마지막 내전 방식(랜덤·드래프트·직접)
//   바뀔 때만(롤 대기방 종류가 바뀐 순간) · 방장이 그 뒤에 직접 바꾸면 그대로 둠
let _autoModeKey = null;
function autoLobbyMode() {
  if (!config.isHost || lobbyPhase !== 'Lobby' || lobbyCustom == null) { if (lobbyPhase !== 'Lobby') _autoModeKey = null; return; }
  const key = lobbyCustom ? 'custom' : 'queue'; if (key === _autoModeKey) return; _autoModeKey = key;
  const cur = (lobbyRaw && lobbyRaw.mode) || 'random';
  if (tnSeries()) { if (lobbyCustom && cur !== 'manual') { console.log('[lobby] 대회 경기 → 방식 직접(등록 선수)'); lobbySetMode('manual', true).catch(() => {}); } return; }   // 🏆 2026-12-03 대회 경기 중엔 일반 큐 대기방에 들어가도 「일반판」으로 안 바꿈(바뀌면 시작이 막혔음)
  const want = lobbyCustom ? (cur === 'normal' ? (config.lastTeamMode || 'random') : null) : (cur !== 'normal' ? 'normal' : null);
  if (want) { console.log('[lobby] 롤 대기방이', key === 'custom' ? '롤 로비' : '일반 큐', '→ 방식', want); lobbySetMode(want, true).catch(() => {}); }
}
// 🗺️ v0.1.232 방장 롤 로비(사용자 설정 게임)가 협곡(맵 11)/아수라장(맵 12)으로 바뀐 순간 대기실 게임도 따라감(롤 화면에서 직접 만든 방 포함) · 그 뒤 방장이 바꾸면 그대로
let _autoGameKey = null;
function autoLobbyGame() {
  const c = lobbyCust;
  if (!config.isHost || lobbyPhase !== 'Lobby' || lobbyCustom !== true || !c || c.map == null) { if (lobbyPhase !== 'Lobby') _autoGameKey = null; return; }
  const key = c.map + '|' + (c.q || ''); if (key === _autoGameKey) return; _autoGameKey = key;
  const sr = Number(c.map) === 11;
  if (!sr && Number(c.map) !== 12) return;
  { const sc = tnSeries(), t = sc && _tn.raw && _tn.raw[sc.tid]; if (t && tnGameUp(t).hasOwnProperty('game')) return; }   // 🏆 2026-12-03 대회가 게임을 정해 둔 경기 = 롤 로비를 따라가지 않음(팀이 정해지면 롤 로비를 대회 게임으로 바꿈)
  const cur = lobbyGame();
  if (sr ? (cur.game === 'sr' && (!SR_PICKS[c.q] || cur.pick === Number(c.q))) : cur.game !== 'sr') return;
  console.log('[lobby] 롤 로비(사용자 설정 게임)가', sr ? '협곡' : '아수라장', '→ 대기실 게임도');
  lobbySetGame(sr ? 'sr' : null, sr ? c.q : null, true).catch(() => {});
}
// 🎮 v0.1.185 롤 로비(사용자 설정 게임) 만들기 + 방 사람 초대(사장님) — 실기(2026-11-12 사장님 롤): 롤이 허용하는 사용자 설정 = CLASSIC(11)·KIWI(아수라장 12)·JADE(453)
//   (일반 칼바람 ARAM은 목록에 없어 INVALID_LOBBY) · 형식 = 롤 클라 화면 코드(rcp-fe-lol-parties _generateCustomGamePayload) 그대로 = isCustom 대신 queueId + mutators.id(둘 다 3270 = 우리 내전 판과 같은 방식)
//   공개 목록에 안 뜨게(hidePublicly) · 초대 = POST /lol-lobby/v2/lobby/invitations [{toPuuid}] · 받는 쪽 = 방장이 보낸 초대만 대기실에 「수락」(POST received-invitations/{id}/accept)
const LOL_Q = 3270;
//   맵(사장님: 아수라장 방 만들 때 「맵 선택」도 신경 써야) = aramMapMutator · 16.22 롤 화면 CUSTOM_GAME_ARAM_MAP_MUTATOR_OPTIONS = NONE(칼바람 나락)·MapSkin_Map12_Bloom(영혼의 꽃)·MapSkin_HA_Bilgewater(빌지워터)·RANDOM_MAP_SELECTION
//   롤 화면의 「무작위 맵」은 화면이 위 셋 중 하나를 골라 보냄 → 똑같이(비우면 칼바람 나락으로만 만들어짐) · ⚠️ 롤 패치로 맵이 늘면 이 목록도(CommunityDragon latest rcp-fe-lol-parties.js에서 확인)
//   v0.1.187: 롤 화면의 「무작위 맵」 = 고르는 순간 화면이 셋 중 하나를 뽑아 그 값으로 방을 만듦(aramMapMutatorChanged · 서버엔 RANDOM 값을 안 보냄 → 직접 만들어도 그 방은 한 맵으로 고정)
//   → 앱도 똑같이 셋 중 하나를 뽑아 보냄(v0.1.186의 RANDOM_MAP_SELECTION 그대로 보내기는 롤 화면이 쓰지 않는 값이라 처리 보장 없음 · 롤은 없는 값도 200으로 받음)
//   ⚠️ 롤 대기방엔 맵이 안 보임 — 「게임 만들기」 설정 창의 맵 칸은 마지막으로 직접 고른 값을 기억해 보여 줄 뿐(앱이 만든 방과 무관 · 2026-11-12 사장님과 확인) · 맵은 게임을 시작해야 보임
const LOL_MAPS = ['NONE', 'MapSkin_Map12_Bloom', 'MapSkin_HA_Bilgewater'];   // 칼바람 나락 · 코신 다리 · 도살자의 다리
const lolRandMap = () => LOL_MAPS[Math.floor(Math.random() * LOL_MAPS.length)];
//   v0.1.188 map = 판 상태 lolMap(팀 정할 때 정한 다리 · 드래프트 = 선픽 아닌 팀장이 고름) · 없으면 무작위
// 🗺️ v0.1.232 소환사의 협곡 내전(사장님: 칼바람·아수라장 중심인데 일반 협곡 게임도) — 롤이 허용하는 사용자 설정 협곡 = CLASSIC · 맵 11 · 픽 방식(mutators.id = queueId)
//   실측(2026-11-19 /lol-game-queues/v1/custom · queues): 3130 토너먼트 교차 선택 · 3110 교차 선택 · 3100 비공개 선택 · 3120 모두 무작위 · 형식은 아수라장과 같음(롤 화면 _generateCustomGamePayload · aramMapMutator 기본값 NONE)
//   대기실 lobby.game = 'sr'(협곡) | 없음(아수라장) · lobby.srPick = 픽 방식 번호 → 판 상태 session.lolGame·srPick(팀이 정해질 때 그대로 적음)
const SR_PICKS = { 3130: '토너먼트 교차 선택', 3110: '교차 선택', 3100: '비공개 선택', 3120: '모두 무작위' }, SR_PICK_DEF = 3130;
const srPickOf = p => SR_PICKS[p] ? Number(p) : SR_PICK_DEF;
const lobbyGame = () => ({ game: lobbyRaw && lobbyRaw.game === 'sr' ? 'sr' : 'mayhem', pick: srPickOf(lobbyRaw && lobbyRaw.srPick) });   // 지금 대기실에서 고른 내전 게임
const sessGame = s => ({ game: s && s.lolGame === 'sr' ? 'sr' : 'mayhem', pick: srPickOf(s && s.srPick) });   // 이 판(팀이 정해질 때 적은 것)
const gameFields = () => { const g = lobbyGame(); return g.game === 'sr' ? { lolGame: 'sr', srPick: g.pick, lolMap: null } : { lolGame: null, srPick: null }; };
// 👁️ v0.1.412 대회 경기 방 = 관전 지연 켬(사장님: 경기 방에 들어온 사람이 관전석으로 초대돼 지연 없이 봄 = 고스팅 위험) · 일반 내전 방은 그대로(지연 없음)
//   롤이 지연 켠 로비를 거절하면(lolLobbyPost) 이 실행 동안은 지연 없이 만듦 = 대회가 멈추지 않게
let _specDelayOff = false;
const specDelay = () => !_specDelayOff && tmRoomOn();
async function lolLobbyPost(name, map, sg) {   // 롤 로비 만들기 = 방 이름 → 영문 이름(이름 때문에 거절) → 관전 지연 없이
  const post = n => bridge.lcuRaw('POST', '/lol-lobby/v2/lobby', lolLobbyBody(n, map, sg)).catch(() => null);
  let r = await post(name);
  if (!lolOk(r)) r = await post('TODAY IN-HOUSE');
  if (!lolOk(r) && specDelay()) {
    _specDelayOff = true; const r2 = await post(name);
    if (lolOk(r2)) { console.log('[lol] 관전 지연을 켠 채로는 롤 로비를 못 만들어 지연 없이 만듦'); r = r2; } else _specDelayOff = false;
  }
  return r;
}
const lolLobbyBody = (name, map, sg) => sg && sg.game === 'sr'
  ? { customGameLobby: { configuration: { gameMode: 'CLASSIC', gameMutator: '', gameServerRegion: '', mapId: 11, mutators: { id: srPickOf(sg.pick) }, spectatorPolicy: 'AllAllowed', spectatorDelayEnabled: specDelay(), teamSize: 5, hidePublicly: true, aramMapMutator: 'NONE' }, lobbyName: name, hidePublicly: true, lobbyPassword: null }, queueId: srPickOf(sg.pick) }
  : { customGameLobby: { configuration: { gameMode: 'KIWI', gameMutator: '', gameServerRegion: '', mapId: 12, mutators: { id: LOL_Q }, spectatorPolicy: 'AllAllowed', spectatorDelayEnabled: specDelay(), teamSize: 5, hidePublicly: true, aramMapMutator: LOL_MAPS.includes(map) ? map : lolRandMap() }, lobbyName: name, hidePublicly: true, lobbyPassword: null }, queueId: LOL_Q };
// 지금 롤 로비(사용자 설정 게임)가 원하는 게임과 같은지(맵 11/12 · 협곡이면 픽 방식까지) — 모르면(값 없음) 같다고 봄
const lolGameMatch = (cur, sg) => { if (!cur || cur.mapId == null) return true; if (sg.game === 'sr') return cur.mapId === 11 && (cur.queueId == null || Number(cur.queueId) === sg.pick); return cur.mapId === 12; };
const lolOk = r => r && r.status >= 200 && r.status < 300;
// 🎮 v0.1.189 초대 = 롤 화면 코드(rcp-fe-lol-parties invitePlayers)처럼 소환사 번호로 [{toSummonerId}] — v0.1.185~188은 [{toPuuid}]만 보내
//   롤이 200을 돌려줘도 친구에게 초대가 안 갔음(2026-11-12 사장님 실기) · 번호 = /lol-summoner/v2/summoners/puuid/{puuid} · 못 찾으면 예전처럼 toPuuid만
const _lolSid = new Map();
async function lolInvite(puuids) {
  const list = [];
  for (const p of puuids) {
    let sid = _lolSid.get(p);
    if (!sid) { const s = await bridge.lcuRaw('GET', `/lol-summoner/v2/summoners/puuid/${p}`).catch(() => null); sid = lolOk(s) && s.data && Number(s.data.summonerId) || 0; if (sid) _lolSid.set(p, sid); }
    list.push(sid ? { toSummonerId: sid, toPuuid: p } : { toPuuid: p });
  }
  if (!list.length) return 0;
  const r = await bridge.lcuRaw('POST', '/lol-lobby/v2/lobby/invitations', list).catch(() => null);
  if (!lolOk(r)) { console.log('[lol] 초대 실패', r && r.status, r && JSON.stringify(r.data).slice(0, 200)); return 0; }
  const g = await bridge.lcuRaw('GET', '/lol-lobby/v2/lobby/invitations').catch(() => null);   // 실제로 초대 목록에 올라갔는지
  const sent = lolOk(g) && Array.isArray(g.data) ? g.data.filter(x => x && puuids.includes(x.toPuuid) || list.some(l => l.toSummonerId && l.toSummonerId === Number(x && x.toSummonerId))).length : list.length;
  console.log('[lol] 초대', sent, '/', list.length, '(번호 찾음', list.filter(l => l.toSummonerId).length, ')');
  return sent;
}
ipcMain.handle('lol-lobby', async (_e, o) => {
  if (!bridge || !bridge.lcuRaw) return { ok: false, err: '롤 클라이언트가 켜져 있어야 합니다' };
  if (!config.isHost || !room) return { ok: false, err: '방장만 만들 수 있습니다' };
  if (inGame) return { ok: false, err: '게임 중에는 못 만듭니다' };
  const ph = await bridge.lcuRaw('GET', '/lol-gameflow/v1/gameflow-phase').catch(() => null), phase = ph && ph.data;
  if (!lolOk(ph)) return { ok: false, err: '롤 클라이언트에 연결되지 않았습니다' };
  const inCustom = phase === 'Lobby' && lobbyCustom === true;
  if (phase !== 'None' && phase !== 'Lobby') return { ok: false, err: `지금은 못 만듭니다(롤: ${phase})` };
  if (phase === 'Lobby' && !inCustom && !(o && o.force)) return { ok: false, need: 'leave' };   // 일반 큐 대기방에 있음 → 나가도 되는지 먼저 물음
  let made = false;
  const sg = lobbyGame();
  let curL = inCustom ? await lolCurLobby().catch(() => null) : null;
  if (curL && curL.custom && !lolGameMatch(curL, sg)) {   // 🗺️ v0.1.232 들어가 있는 롤 로비가 다른 게임(아수라장 ↔ 협곡)이면 방 안에서 바꿈
    const map0 = lolRandMap(), r0 = await bridge.lcuRaw('POST', '/lol-lobby/v2/lobby', lolLobbyBody(String(curL.name || room.name || 'TODAY IN-HOUSE').slice(0, 24), map0, sg)).catch(() => null);
    console.log('[lol] 롤 로비 게임 바꾸기', sg.game === 'sr' ? '협곡 ' + SR_PICKS[sg.pick] : '아수라장', lolOk(r0) ? '됨' : '실패 ' + (r0 && r0.status));
    if (lolOk(r0) && sg.game !== 'sr') await lolRememberMade(map0);
  }
  if (!inCustom) {
    const name = String(room.name || '투데이 내전').slice(0, 24), map0 = lolRandMap();
    const r = await lolLobbyPost(name, map0, sg);
    if (!lolOk(r)) { console.log('[lol] 방 만들기 실패', sg.game, r && r.status, r && JSON.stringify(r.data).slice(0, 200)); return { ok: false, err: '롤 로비를 만들지 못했습니다' + (r && r.data && r.data.message ? ` (${r.data.message})` : '') }; }
    made = true; lobbyPhase = 'Lobby'; lobbyCustom = true;
    if (sg.game !== 'sr') await lolRememberMade(map0);   // v0.1.214 이 롤 로비 = 이 다리(팀 정할 때 다리가 같으면 그대로 씀)
  }
  let who = (lobbyView().members || []).filter(m => m.online && !m.me && !m.guest && /^[0-9a-f-]{30,}$/i.test(m.key));
  if (!made) { const cur = await lolCurLobby().catch(() => null); if (cur && cur.custom) who = who.filter(m => !cur.ids.includes(m.key)); }   // 🎮 v0.1.217 이미 롤 로비에 있는 사람은 다시 안 부름
  const invited = who.length ? await lolInvite(who.map(m => m.key)) : 0;
  console.log('[lol] 롤 로비', made ? '만듦' : '이미 있음', '· 초대', invited, '/', who.length);
  broadcast('lobby', lobbyView());
  return { ok: true, made, invited, total: who.length };
});
// 받는 쪽 — 방장이 보낸 롤 초대가 오면 대기실에 「수락」(3초마다 · 방 안·게임 밖·방장 아님일 때만)
let _lolInv = null, _hostSid = null;   // {id, from} · {puuid, sid}
async function lolInvTick() {
  if (!bridge || !bridge.lcuRaw || !room || inGame || config.isHost || !hostRec || !hostAlive(hostRec)) { if (_lolInv) { _lolInv = null; broadcast('lobby', lobbyView()); } return; }
  try {
    if (!_hostSid || _hostSid.puuid !== hostRec.puuid) { const s = await bridge.lcuRaw('GET', `/lol-summoner/v2/summoners/puuid/${hostRec.puuid}`).catch(() => null); _hostSid = lolOk(s) && s.data && s.data.summonerId ? { puuid: hostRec.puuid, sid: String(s.data.summonerId) } : null; }
    const r = await bridge.lcuRaw('GET', '/lol-lobby/v2/received-invitations').catch(() => null);
    const inv = lolOk(r) && Array.isArray(r.data) ? r.data.find(x => x && x.state === 'Pending' && _hostSid && String(x.fromSummonerId) === _hostSid.sid) : null;
    let nv = inv ? { id: inv.invitationId || inv.id, from: hostRec.name || inv.fromSummonerName || '방장' } : null;
    if (nv && (config.lolAutoAccept !== false || lolLocked())) {   // 🎮 v0.1.188 방장 초대 자동 수락(팀 정할 때 방장 앱이 롤 로비를 새 다리로 다시 만들고 초대함 · ⚙ 설정에서 끔)
      const a = await bridge.lcuRaw('POST', `/lol-lobby/v2/received-invitations/${encodeURIComponent(nv.id)}/accept`).catch(() => null);
      if (lolOk(a)) { console.log('[lol] 방장 롤 초대 자동 수락'); _seatDone = null; _seatTries = 0; _seatKey = null; nv = null; }   // 새 방이라 자리 이동을 다시
    }
    if (JSON.stringify(nv) !== JSON.stringify(_lolInv)) { _lolInv = nv; broadcast('lobby', lobbyView()); }
  } catch (_) {}
}
// 🎮 v0.1.188 팀이 정해지면 롤 로비를 그 판 다리로 다시 만들고 그 판 사람 전원 초대(사장님: 팀 정할 때 맵도 · 방 하나로 계속하면 다리가 안 바뀜)
//   방장 앱만 · 방장이 롤 로비(사용자 설정 게임)에 있을 때만(직접 만든 방이어도 · 일반 큐 대기방·롤 로비 없음 = 안 함) · 일반판 방식 X · 팀 결성 90초 안 · 결성마다 한 번 · ⚙ 설정 「팀 정할 때 롤 로비 다시 만들기」(기본 켬)
//   초대 대상 = 판 상태 ids(팀 결성 때 이름 → puuid)에 있는 1팀·2팀·관전 · 친구 앱은 방장 초대 자동 수락(lolInvTick) → 자리 자동 이동(autoSeat)을 새 방에서 다시
let _lolMadeFor = null, _lolBusy = false, _lolTry = { key: null, n: 0, at: 0, until: 0 }, _lolFail = null, _lolRe = { key: null, n: 0, at: 0 };
// 🗺️ v0.1.214 롤 로비 번호(partyId) ↔ 앱이 만든 다리 — config.lolMade {partyId, map, at} (앱을 다시 켜도 기억)
async function lolCurLobby() { const r = await bridge.lcuRaw('GET', '/lol-lobby/v2/lobby').catch(() => null); const d = lolOk(r) && r.data; return d ? { partyId: d.partyId || null, name: d.gameConfig && d.gameConfig.customLobbyName || null, custom: !!(d.gameConfig && d.gameConfig.isCustom), mapId: d.gameConfig && d.gameConfig.mapId != null ? Number(d.gameConfig.mapId) : null, queueId: d.gameConfig && d.gameConfig.queueId != null ? Number(d.gameConfig.queueId) : null, ids: (d.members || []).map(m => m && m.puuid).filter(Boolean) } : null; }
async function lolRememberMade(map) { const cur = await lolCurLobby().catch(() => null); if (cur && cur.partyId && LOL_MAPS.includes(map)) { config.lolMade = { partyId: cur.partyId, map, at: Date.now() }; saveConfig(); } }
const lolMadeMap = cur => cur && cur.partyId && config.lolMade && config.lolMade.partyId === cur.partyId ? config.lolMade.map : null;
async function lolRemakeTick() {
  const s = sessionData;
  if (!config.isHost || !room || inGame || (config.lolRemake === false && !lolLocked()) || !bridge || !bridge.lcuRaw) return;
  if (!s || s.phase !== 'teams' || !s.teamsFormedAt || s.mode === 'normal') return;
  const key = String(s.teamsFormedAt);
  if (_lolFail && _lolFail !== key) lolFailSet(null);
  if (_lolMadeFor === key) return lolReinvite(s, key);
  if (_lolBusy) return;
  // 🩹 v0.1.411 만들기 실패 = 8초마다 다시(팀 결성 90초 안 · 예전 = 시도 전에 「했음」으로 찍어 한 번 실패하면 로그만 남고 끝 → 대회 경기 방은 만들기 버튼도 없어 방장이 롤에서 직접 만들어야 했음)
  //   끝내 못 만들면 _lolFail → 방장 팀 화면에 「롤 로비를 만들지 못했습니다 [다시 만들기]」(IPC lol-remake)
  if (_lolTry.key !== key) _lolTry = { key, n: 0, at: 0, until: s.teamsFormedAt + 90000 };
  if (Date.now() > _lolTry.until) { _lolMadeFor = key; lolFailSet(key); console.log('[lol] 팀 확정 뒤 롤 로비 못 만듦 · 시도', _lolTry.n, '· 롤', lobbyPhase); return; }
  // v0.1.193(사장님: 대기실 「롤 로비 만들고 초대」 줄을 빼고 자동으로) — 롤 로비가 없거나(None) 일반 큐 대기방이어도 만듦 · 큐 잡는 중·챔피언 선택·게임 중엔 안 건드림
  if (!(lobbyPhase === 'None' || lobbyPhase === 'Lobby')) return;
  if (Date.now() - _lolTry.at < 8000) return;
  _lolBusy = true; _lolTry.n++; _lolTry.at = Date.now();
  try {
    if (await lolRemakeDo(s)) { _lolMadeFor = key; _lolRe = { key, n: 0, at: Date.now() }; lolFailSet(null); }
  } finally { _lolBusy = false; }
}
// 이번 판 사람(1팀·2팀·관전) 중 나 말고 = 롤 초대 대상(판 상태 ids = 이름 → 계정 번호)
function lolWant(s) {
  const ids = s.ids || {}, me = account && account.puuid;
  const want = new Set([...(s.teamA || []), ...(s.teamB || []), ...(s.spectators || [])].map(n => fbKeyOf(n)));
  return [...new Set(Object.entries(ids).filter(([k, p]) => want.has(k) && p && p !== me && /^[0-9a-f-]{30,}$/i.test(p)).map(([, p]) => p))];
}
function lolFailSet(k) { if (_lolFail === k) return; _lolFail = k; try { broadcast('lobby', lobbyView()); } catch (_) {} }
const lolFailOn = () => !!(_lolFail && config.isHost && sessionData && sessionData.phase === 'teams' && String(sessionData.teamsFormedAt) === _lolFail && !inGame && !(lobbyPhase === 'Lobby' && lobbyCustom === true) && (!lobbyPhase || lobbyPhase === 'None' || lobbyPhase === 'Lobby'));
// 🩹 v0.1.411 초대를 못 받은 사람 다시 초대(대회 경기 방·커뮤니티 서버만 · 롤 로비를 만든 뒤 25초·55초 = 두 번) — 예전 = 초대 한 번(그때 롤이 덜 켜졌거나 다른 대기방에 있던 사람은 방장이 「초대」를 눌러야 했음)
//   롤 로비에 없고 초대 중(Pending)도 아닌 사람만 · 방장이 롤 사용자 설정 대기방에 있을 때만
async function lolReinvite(s, key) {
  if (!lolLocked() || _lolRe.key !== key || _lolRe.n >= 2 || _lolBusy || lobbyPhase !== 'Lobby' || lobbyCustom !== true || !lobbyCust || !Array.isArray(lobbyCust.ids)) return;
  if (Date.now() - _lolRe.at < (_lolRe.n ? 30000 : 25000)) return;
  _lolRe.n++; _lolRe.at = Date.now();
  const inv = lobbyCust.inv || {}, miss = lolWant(s).filter(p => !lobbyCust.ids.includes(p) && inv[p] !== 'Pending');
  if (!miss.length) return;
  _lolBusy = true;
  try { const n = await lolInvite(miss); console.log('[lol] 롤 로비에 없는 사람 다시 초대', n, '/', miss.length, `(${_lolRe.n}번째)`); } finally { _lolBusy = false; }
}
ipcMain.handle('lol-remake', async () => {   // 방장: 팀 확정 뒤 롤 로비 다시 만들기(자동으로 못 만들었을 때)
  const s = sessionData;
  if (!config.isHost || !room) return { ok: false, err: '방장만 만들 수 있습니다' };
  if (!s || s.phase !== 'teams' || !s.teamsFormedAt) return { ok: false, err: '팀이 정해진 뒤에만 만들 수 있습니다' };
  if (!bridge || !bridge.lcuRaw || !(lobbyPhase === 'None' || lobbyPhase === 'Lobby')) return { ok: false, err: '롤 클라이언트가 켜져 있고 대기 화면일 때 다시 눌러 주세요' };
  if (_lolBusy) return { ok: false, err: '만드는 중입니다' };
  const key = String(s.teamsFormedAt);
  _lolMadeFor = null; _lolTry = { key, n: 0, at: 0, until: Date.now() + 60000 };
  await lolRemakeTick().catch(() => {});
  if (_lolMadeFor === key) return { ok: true };
  _lolTry.until = 0; _lolMadeFor = key; lolFailSet(key);   // 한 번 눌러 한 번만(자동으로 되풀이하지 않음)
  return { ok: false, err: '롤 로비를 만들지 못했습니다 · 롤에서 사용자 설정 게임을 직접 만들어도 됩니다' };
});
async function lolRemakeDo(s) {   // true = 롤 로비 있음(만들었거나 이미 있어 맞춤) · false = 못 만듦
  const puuids = lolWant(s);
  // 🗺️ v0.1.215(사장님 실기 2026-11-19: 롤 화면은 대기방 안에서 뒤로가기 → 설정 수정이 됨 → 들어가 있는 방에서 다리만 바꾸면 되지 않나)
  //   확인: 들어가 있는 롤 로비에 방 만들기 요청(POST /lol-lobby/v2/lobby · 롤 화면 changeQueueToCustom과 같음)을 다시 보내면 **방 번호(partyId) 그대로 다리만 바뀜**
  //   (고고욥 방 도살자의 다리 → 코신 다리로 보내고 사장님이 혼자 게임 시작 = 벚꽃 맵) → 방을 닫지 않음 = 아무도 안 나가짐 · 판마다 다리 바뀜(v0.1.188의 원래 뜻)
  //   지금 방 다리를 알면(앱이 만든 방 · config.lolMade) 같을 땐 안 보냄 · 바꾼 뒤 session.lolMapAt → 모두의 앱이 팀 자리 자동 이동을 한 번 더(설정을 다시 보내면 자리가 섞이는지 아직 모름 · 섞여도 바로잡게)
  //   v0.1.214의 「다리가 바뀔 때만 방을 다시 만듦」 대신 · 롤 로비가 없거나 일반 큐 대기방이면 예전처럼 새로 만듦
  if (lobbyPhase === 'Lobby' && lobbyCustom === true) {
    const cur = await lolCurLobby();
    const sg = sessGame(s);
    if (cur && cur.custom && sg.game === 'sr') {   // 🗺️ v0.1.232 협곡 = 다리 없음 · 지금 방이 협곡(같은 픽 방식)이 아니면 방 안에서 바꿈
      let did = '그대로';
      if (!lolGameMatch(cur, sg)) {
        const r0 = await bridge.lcuRaw('POST', '/lol-lobby/v2/lobby', lolLobbyBody(String(cur.name || room.name || 'TODAY IN-HOUSE').slice(0, 24), null, sg)).catch(() => null);
        const after = lolOk(r0) ? await lolCurLobby() : null;
        did = after && after.custom && after.partyId === cur.partyId ? '협곡으로 바꿈' : '협곡으로 바꾸기 실패 → 방 그대로';
        if (after && after.partyId === cur.partyId) await fbCas(`${RP()}/session`, x => x && x.teamsFormedAt === s.teamsFormedAt ? { value: Object.assign({}, x, { lolMapAt: Date.now() }) } : { err: '판이 바뀜' }).catch(() => null);   // 모두 팀 자리 다시 확인
      }
      const miss = puuids.filter(p => !cur.ids.includes(p));
      const n = miss.length ? await lolInvite(miss) : 0;
      console.log('[lol] 팀 확정 → 롤 로비', did, '· 협곡', SR_PICKS[sg.pick], '· 방에 없는 사람 초대', n, '/', miss.length);
      return true;
    }
    if (cur && cur.custom) {
      const have = lolMadeMap(cur) || (cur.mapId === 11 ? '협곡' : null), target = LOL_MAPS.includes(s.lolMap) ? s.lolMap : null;
      let did = '그대로';
      if (target && target !== have) {
        const r0 = await bridge.lcuRaw('POST', '/lol-lobby/v2/lobby', lolLobbyBody(String(cur.name || room.name || 'TODAY IN-HOUSE').slice(0, 24), target)).catch(() => null);
        const after = lolOk(r0) ? await lolCurLobby() : null;
        if (after && after.custom && after.partyId === cur.partyId) {
          did = '다리만 바꿈';
          config.lolMade = { partyId: cur.partyId, map: target, at: Date.now() }; saveConfig();
          await fbCas(`${RP()}/session`, x => x && x.teamsFormedAt === s.teamsFormedAt ? { value: Object.assign({}, x, { lolMapAt: Date.now() }) } : { err: '판이 바뀜' }).catch(() => null);   // 모두 팀 자리 다시 확인
        } else {
          did = '다리 바꾸기 실패 → 방 그대로';
          console.log('[lol] 방 안에서 다리 바꾸기 실패', r0 && r0.status, after && after.partyId);
          if ((s.lolMap || null) !== (have || null)) await fbCas(`${RP()}/session`, x => x && x.teamsFormedAt === s.teamsFormedAt ? { value: Object.assign({}, x, { lolMap: have || null }) } : { err: '판이 바뀜' }).catch(() => null);
        }
      } else if (!target && have && LOL_MAPS.includes(have)) await fbCas(`${RP()}/session`, x => x && x.teamsFormedAt === s.teamsFormedAt ? { value: Object.assign({}, x, { lolMap: have }) } : { err: '판이 바뀜' }).catch(() => null);
      const miss = puuids.filter(p => !cur.ids.includes(p));
      const n = miss.length ? await lolInvite(miss) : 0;
      console.log('[lol] 팀 확정 → 롤 로비', did, '·', target ? LOL_MAP_KO[target] : '다리 정함 없음', '(전', have ? LOL_MAP_KO[have] || have : '모름', ') · 방에 없는 사람 초대', n, '/', miss.length);
      return true;
    }
  }
  if (lobbyPhase === 'Lobby') await bridge.lcuRaw('DELETE', '/lol-lobby/v2/lobby').catch(() => null);
  const sg = sessGame(s), map = LOL_MAPS.includes(s.lolMap) ? s.lolMap : lolRandMap(), name = String(room.name || '투데이 내전').slice(0, 24);
  const r = await lolLobbyPost(name, map, sg);
  if (!lolOk(r)) { console.log('[lol] 팀 확정 뒤 롤 로비 다시 만들기 실패', sg.game, r && r.status, r && JSON.stringify(r.data || '').slice(0, 160)); return false; }
  lobbyPhase = 'Lobby'; lobbyCustom = true; _seatDone = null; _seatTries = 0; _seatKey = null;
  if (sg.game !== 'sr') await lolRememberMade(map);
  const n = puuids.length ? await lolInvite(puuids) : 0;
  console.log('[lol] 팀 확정 → 롤 로비 다시 만듦 ·', sg.game === 'sr' ? '협곡 ' + SR_PICKS[sg.pick] : LOL_MAP_KO[map], '· 초대', n, '/', puuids.length);
  return true;
}
const LOL_MAP_KO = { NONE: '칼바람 나락', MapSkin_Map12_Bloom: '코신 다리', MapSkin_HA_Bilgewater: '도살자의 다리' };
// 드래프트 = 선픽이 아닌 팀장(session.mapBy)이 다리를 고름(사장님) · 방장도 대신 고를 수 있음 · 다 뽑을 때까지 안 고르면 무작위(draftPick)
async function draftMap(map) {
  if (!LOL_MAPS.includes(map)) return { ok: false, err: '없는 맵입니다' };
  const me = normName(config.myName || '');
  const r = await fbCas(`${RP()}/session`, s => {
    if (!s || s.phase !== 'draft') return { err: '드래프트 중이 아닙니다' };
    if (s.lolGame === 'sr') return { err: '협곡 내전은 다리를 고르지 않습니다' };
    const by = (s.captains || {})[s.mapBy];
    if (!config.isHost && normName(by || '') !== me) return { err: '맵은 선픽이 아닌 팀장이 고릅니다' };
    return { value: Object.assign({}, s, { lolMap: map, lolMapBy: normName(by || '') !== me ? config.myName || null : by }) };
  });
  return r.ok ? { ok: true } : r;
}
ipcMain.handle('draft-map', (_e, { map }) => draftMap(map));
// 🎮 v0.1.191 일반판 = 방장이 롤 일반 큐 파티를 만들고 방 사람 초대 → 「큐 시작」(사장님: 내전 말고 일반판도 만들고 시작 · 일반은 5명이 최대)
//   큐 = 아수라장(2400 · 우리 일반 판 기록 전부 이 큐) / 칼바람 나락(450) · ⚙ 대신 대기실 한 줄에서 고름(config.lolNormalQ)
//   초대 = 대기실에 참가(관전 X)로 앉은 앱 켠 사람 · 방장 포함 5명까지 앉은 순서대로 · 이미 파티에 있는 사람은 건너뜀 · 넘치는 사람은 이름을 돌려줌(관전으로 돌려 맞추게)
//   받는 쪽 = 예전 그대로(lolInvTick 방장 초대 자동 수락) · 큐 시작/취소 = 파티장만(롤 규칙) · 방장이 남의 파티에 있으면 나가고 새로 만들지 먼저 물음
// 🗺️ v0.1.232 협곡 일반 큐도(사장님) — 교차 선택(400) · 신속 대전(480) · 자유 랭크(440 · 1·2·3·5명만 = 롤 규칙) · 협곡 큐는 큐 시작 전에 각자 롤에서 포지션을 골라야 함(롤 규칙)
//   v0.1.235(사장님: 많이 하는 것만) = 아수라장 · 칼바람 나락 · 자유 랭크(교차 선택·신속 대전 뺌 · 예전에 고른 값이면 아수라장으로)
const LOL_NQ = [2400, 450, 440], LOL_NQ_KO = { 2400: '아수라장', 450: '칼바람 나락', 440: '자유 랭크' }, LOL_NQ_SR = [440];
function normalInvitees(partyIds) {
  const inParty = new Set(partyIds || []);
  const others = (lobbyView().members || []).filter(m => m.st !== 'spec' && !m.guest && !m.me && m.online && /^[0-9a-f-]{30,}$/i.test(m.key) && !inParty.has(m.key));
  const slots = Math.max(0, 5 - Math.max(1, inParty.size));
  return { invite: others.slice(0, slots), left: others.slice(slots).map(m => m.name) };
}
ipcMain.handle('lol-party', async (_e, o) => {
  if (!bridge || !bridge.lcuRaw) return { ok: false, err: '롤 클라이언트가 켜져 있어야 합니다' };
  if (!config.isHost || !room) return { ok: false, err: '방장만 만들 수 있습니다' };
  if (inGame) return { ok: false, err: '게임 중에는 못 만듭니다' };
  const q = LOL_NQ.includes(o && o.q) ? o.q : LOL_NQ.includes(config.lolNormalQ) ? config.lolNormalQ : 2400;
  if (config.lolNormalQ !== q) { config.lolNormalQ = q; saveConfig(); }
  const ph = await bridge.lcuRaw('GET', '/lol-gameflow/v1/gameflow-phase').catch(() => null), phase = ph && ph.data;
  if (!lolOk(ph)) return { ok: false, err: '롤 클라이언트에 연결되지 않았습니다' };
  if (phase !== 'None' && phase !== 'Lobby') return { ok: false, err: phase === 'Matchmaking' ? '큐를 잡는 중입니다 — 먼저 취소해 주세요' : `지금은 못 만듭니다(롤: ${phase})` };
  let lb = null;
  if (phase === 'Lobby') { const r = await bridge.lcuRaw('GET', '/lol-lobby/v2/lobby').catch(() => null); lb = lolOk(r) ? r.data : null; }
  const gc = lb && lb.gameConfig, leader = !!(lb && lb.localMember && lb.localMember.isLeader);
  if (lb && !leader && !(o && o.force)) return { ok: false, need: 'leave' };   // 남의 파티에 있음 → 나가도 되는지 먼저
  let made = false;
  if (!lb || !gc || gc.isCustom || gc.queueId !== q || !leader) {
    if (lb && !leader) await bridge.lcuRaw('DELETE', '/lol-lobby/v2/lobby').catch(() => null);
    const r = await bridge.lcuRaw('POST', '/lol-lobby/v2/lobby', { queueId: q }).catch(() => null);
    if (!lolOk(r)) { console.log('[lol] 일반 파티 만들기 실패', q, r && r.status, r && JSON.stringify(r.data).slice(0, 200)); return { ok: false, err: `${LOL_NQ_KO[q]} 파티를 만들지 못했습니다` + (r && r.data && r.data.message ? ` (${r.data.message})` : '') }; }
    made = true; lb = r.data && r.data.members ? r.data : lb && !gc.isCustom && leader ? lb : null;
  }
  const ids = ((lb && lb.members) || []).map(m => m && m.puuid).filter(Boolean);
  if (account && account.puuid && !ids.includes(account.puuid)) ids.push(account.puuid);
  const { invite, left } = normalInvitees(ids);
  const invited = invite.length ? await lolInvite(invite.map(m => m.key)) : 0;
  console.log('[lol] 일반 파티', LOL_NQ_KO[q], made ? '만듦' : '그대로', '· 초대', invited, '/', invite.length, left.length ? `· 자리 없음 ${left.join(', ')}` : '');
  broadcast('lobby', lobbyView());
  return { ok: true, made, invited, total: invite.length, left, q };
});
ipcMain.handle('lol-queue', async (_e, o) => {   // 큐 시작(on) / 취소
  if (!bridge || !bridge.lcuRaw || !config.isHost || !room || inGame) return { ok: false, err: '방장만 할 수 있습니다' };
  const r = await bridge.lcuRaw(o && o.on ? 'POST' : 'DELETE', '/lol-lobby/v2/lobby/matchmaking/search').catch(() => null);
  if (lolOk(r)) { console.log('[lol] 큐', o && o.on ? '시작' : '취소'); return { ok: true }; }
  console.log('[lol] 큐', o && o.on ? '시작' : '취소', '실패', r && r.status, r && JSON.stringify(r.data).slice(0, 200));
  const m = r && r.data && (r.data.message || r.data.errorCode) || '';
  const srQ = LOL_NQ_SR.includes(lobbyParty && lobbyParty.q);
  return { ok: false, err: (o && o.on ? '큐를 시작하지 못했습니다' : '큐를 취소하지 못했습니다') + (m ? ` (${m})` : '') + (o && o.on ? (srQ ? ' — 자유 랭크는 모두 롤에서 포지션을 골라야 하고 1·2·3·5명 파티만 됩니다 · 파티장인지도 확인해 주세요' : ' — 롤에서 파티장인지·모두 준비됐는지 확인해 주세요') : '') };
});
ipcMain.on('lol-normal-q', (_e, q) => { if (LOL_NQ.includes(q) && config.lolNormalQ !== q) { config.lolNormalQ = q; saveConfig(); broadcast('lobby', lobbyView()); } });
ipcMain.handle('lol-accept', async () => {
  if (!_lolInv || !bridge || !bridge.lcuRaw) return { ok: false };
  const r = await bridge.lcuRaw('POST', `/lol-lobby/v2/received-invitations/${encodeURIComponent(_lolInv.id)}/accept`).catch(() => null);
  if (lolOk(r)) { _lolInv = null; broadcast('lobby', lobbyView()); return { ok: true }; }
  return { ok: false, err: '수락하지 못했습니다 — 롤 클라이언트에서 직접 수락해 주세요' };
});
// 🪑 자동 자리 이동(2026-11-01 사장님: 팀이 정해지면 1팀/2팀으로 옮겨 줄 수 있나) — 롤 클라 「팀 참가/관전」 버튼과 같은 요청
//   POST /lol-lobby/v2/lobby/team/TEAM1|TEAM2|SPECTATOR(rcp-fe-lol-parties teamToStringQueue · 1팀=customTeam100=왼쪽) · 각자 앱이 「내 자리만」 옮김
//   조건: 롤 로비(Lobby·커스텀) + 판 상태 teams + 내 팀이 정해짐 + 자리를 앎 · 팀 결성(lastFormed)마다 최대 5번(3초 간격 — 상대 팀 칸이 꽉 차 있으면 기다렸다 다시)
//   한 번 맞게 앉으면 그 결성 동안은 다시 안 옮김(그 뒤 손으로 옮긴 건 그대로) · ⚙️ 설정 「팀 자리로 자동 이동」(기본 켬)
//   ⚠️ 예전에 시험한 /lol-lobby/v1/lobby/custom/switch-teams는 404였음
let _seatKey = null, _seatTries = 0, _seatAt = 0, _seatDone = null;
function autoSeat() {
  const s = sessionData, me = config.myName;
  if ((config.autoSeat === false && !lolLocked()) || inGame || lobbyPhase !== 'Lobby' || lobbyCustom !== true || lobbySeat == null || !s || s.phase !== 'teams' || !lastFormed || !me) return;
  const t = teamOf(s, me), want = t === 'teamA' ? 1 : t === 'teamB' ? 2 : (s.spectators || []).some(n => norm(n) === norm(me)) ? 'spec' : null;
  if (want == null) return;
  const key = String(lastFormed) + '|' + (s.lolMapAt || '');   // v0.1.215 방 안에서 다리를 바꾸면(lolMapAt) 자리를 한 번 더 확인
  if (_seatDone === key) return;
  if (lobbySeat === want) { _seatDone = key; tmLanePick(key).catch(() => {}); return; }   // 🏟️ 자리가 맞으면 대회 라인도
  if (_seatKey !== key) { _seatKey = key; _seatTries = 0; }
  if (_seatTries >= 5 || Date.now() - _seatAt < 3000) return;
  _seatTries++; _seatAt = Date.now();
  const team = want === 1 ? 'TEAM1' : want === 2 ? 'TEAM2' : 'SPECTATOR';
  bridge.lcuRaw('POST', `/lol-lobby/v2/lobby/team/${team}`).then(r => console.log('[seat] 자동 자리 이동', team, r && r.status)).catch(() => {});
}
// 🏟️ 2026-12-03 대회 라인(사장님: 각자 정해진 라인도 선택되게) — 대회 경기 팀이 정해지고 롤 로비에서 내 자리가 맞으면 → 내 포지션 선호를 대회에서 정한 라인으로
//   라인 = 운영 보드 팀 등록의 그 팀 포지션(mem.pos) → 없으면 참가자 주 포지션(pts.p1) · 둘째 = 부 포지션(pts.p2) 또는 FILL
//   실측(2026-12-03): 사용자 설정 협곡 로비는 라인 고르는 화면이 없지만(showPositionSelector false) PUT position-preferences가 그 사람 칸 first/secondPositionPreference를 바꿈(기본 TOP/FILL)
//   · 봇 시험(v0.1.326) = 게임 안 포지션이 로비 칸을 따름(안 정한 사람 = TOP) → 판마다(팀 결성·다리 바꿈 키) 한 번 · 실패하면 다음 자리 확인 때 다시
const _flX = { tf: 0, list: [] };   // 🏟️ v0.1.380 다시 한 밴픽(종료로 로비 복귀)에서 확정된 피어리스 위반 — 이번 팀 결성 동안 모아 게임이 시작될 때 기록 draft.vx로
function draftSave(next) {   // 챔피언 선택이 끝남 → 게임으로 넘어가면 방에 기록(로비로 돌아가면 = 닷지 · 밴픽은 안 씀 · 위반만 모아 둠)
  const d = _csDraft, s = sessionData; _csDraft = null;
  if (!room || !d || !s || !s.teamsFormedAt) return;
  if (_flX.tf !== s.teamsFormedAt) { _flX.tf = s.teamsFormedAt; _flX.list = []; }
  const viol = flViolOf(d);   // ⚠️ v0.1.380 전에는 _csDraft를 비운 뒤 flView()로 셈 → 위반이 늘 빈 값으로 기록됐음
  if (!['GameStart', 'InProgress'].includes(next)) {
    if (viol.length) { _flX.list = _flX.list.concat(viol.map(v => Object.assign({ at: Date.now() }, v))).slice(-10); console.log('[fearless] 다시 한 밴픽의 위반', viol.length); }
    return;
  }
  const fv = flView(), c = draftClean(Object.assign({}, d, { viol: viol.length ? viol : null, vx: _flX.list.length ? _flX.list : null, fl: fv ? fv.mode : null })); if (!c) return;
  _flX.list = [];
  fbSet(`${RP()}/bridge/draft`, Object.assign({ tf: s.teamsFormedAt, at: Date.now() }, c)).then(r => console.log('[draft] 밴픽 기록', c.seq.length, '칸', c.viol ? '위반 ' + c.viol.length : '', c.vx ? '다시 한 밴픽 위반 ' + c.vx.length : '', r && r.ok ? '' : '못 씀')).catch(() => {});
}
let _laneDone = null;
async function tmLanePick(key) {
  const s = sessionData, sc = s && s.series;
  if (!sc || !sc.tid || !account || _laneDone === key || !bridge || !bridge.lcuRaw || lobbyPhase !== 'Lobby' || lobbyCustom !== true || !s || s.lolGame !== 'sr') return;
  const t = _tn.raw && _tn.raw[sc.tid]; if (!t) return;
  const me = account.puuid, tmId = [sc.ta, sc.tb].find(id => t.teams && t.teams[id] && t.teams[id].mem && t.teams[id].mem[me]); if (!tmId) return;
  const P = tourney.POS, mm = t.teams[tmId].mem[me] || {}, pp = (t.pts || {})[me] || {};
  const [o1, o2] = myPos().split(' ');   // 🧭 2026-12-07 운영 보드에서 안 정했으면 본인이 정한 주·부 포지션
  const first = P.includes(mm.pos) ? mm.pos : P.includes(pp.p1) ? pp.p1 : P.includes(o1) ? o1 : null; if (!first) return;
  const second = P.includes(pp.p2) && pp.p2 !== first ? pp.p2 : !P.includes(pp.p1) && P.includes(o2) && o2 !== first ? o2 : 'FILL';
  _laneDone = key;
  const r = await bridge.lcuRaw('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', { firstPreference: first, secondPreference: second }).catch(() => null);
  console.log('[seat] 대회 라인', first, '/', second, r && r.status);
  if (!r || r.status >= 300) _laneDone = null;
}
function onLobbySeat(d) {
  const prevPhase = lobbyPhase;
  if (prevPhase === 'ChampSelect' && d && d.phase && d.phase !== 'ChampSelect') draftSave(d.phase);   // 🏟️ 밴픽 기록
  lobbyPhase = d && d.phase || null; lobbySeat = d ? d.seat : null; lobbyCustom = d ? d.custom : null;
  { const pp = JSON.stringify(lobbyParty) + JSON.stringify(lobbyCust); lobbyParty = d && d.party || null; lobbyCust = d && d.cust || null; try { autoLobbyGame(); } catch (_) {} if (room && (pp !== JSON.stringify(lobbyParty) + JSON.stringify(lobbyCust) || prevPhase !== lobbyPhase)) broadcast('lobby', lobbyView()); }   // 🎮 v0.1.217 롤 로비 사람·초대 상태도   // 🎮 v0.1.191 일반 파티 인원·큐 상태를 대기실 버튼에
  autoLobbyMode(); autoSeat();
  if ((prevPhase === 'ChampSelect') !== (lobbyPhase === 'ChampSelect')) { if (lobbyPhase !== 'ChampSelect') { champSel = null; _champSelSig = ''; } pushAugGuide().catch(() => {}); }   // 🧭 증강 가이드 켜고 끄기
  if (!_floating && clientFg && _lastRect) updateSlotMarker(_lastRect); else hideSlotMarker();
  // 🚪 문 닫힌 채 게임이 아니게 됨(게임 끝·닷지·클라 종료) → 3초 안에 클라가 돌아오면 거기서 문이 열리고, 안 돌아오면 합친 창으로
  if (_door === 'closed' && !GAME_PH.has(lobbyPhase)) setTimeout(() => { if (_door === 'closed' && _floating && !inGame && !GAME_PH.has(lobbyPhase)) floatPanels(); }, 3000);
}
// 🙈 2026-12-04 롤 대기방 가림 감지(사장님: 정보 보기에 들어가면 팀 표시가 그 위에 겹침) — 롤은 지금 어느 화면인지 알려 주는 주소가 없음(LCU /help에 없음)
//   → 대기방 줄 구분선(1280×720 기준 y 313·361·409·457 · 두 팀 칸 x 120~500 / 620~1000 · 실측 밝기 차 ~53)이 보이는지 화면 캡처로 봄
//   표시가 떠 있어야 할 때만 2.5초마다(전체 화면 캡처 ~0.47초 · 창 하나만 찍기는 3.3초라 못 씀) · 4줄 중 3줄 이상 두 칸 다 보이면 대기방 · 아니면 가려짐 → 표시 숨김 · 캡처는 메모리에서만(저장 안 함)
let _lobbyCovered = false, _coverBusy = false, _coverAt = 0;
// 🙈 v0.1.357 가림 감지 = 대기방 줄 구분선 부분만 GDI로 읽음(사장님 2026-12-04: 「컴퓨터가 살짝 끊김」 — v0.1.355 desktopCapturer 화면 캡처는 크기와 상관없이
//   한 번에 0.4~0.8초(캡처할 때마다 화면 녹화를 새로 엶 · 3440×1440 164Hz 실측) → 2.5초마다 화면이 툭툭) · PowerShell 도우미 하나를 켜 두고 작은 사각형 하나(1280 기준 880×~150)만 BitBlt
//   줄마다 왼쪽(1팀 칸)·오른쪽(2팀 칸) 밝기 평균을 받음 · 도우미가 안 되면 이번 실행 동안 감지 끔(표시는 그대로)
const COVER_PS = String.raw`
Add-Type @'
using System; using System.Runtime.InteropServices; using System.Text;
public class TNC {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleBitmap(IntPtr dc, int w, int h);
  [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr d, int x, int y, int w, int h, IntPtr s, int sx, int sy, int op);
  [DllImport("gdi32.dll")] static extern int GetDIBits(IntPtr dc, IntPtr bm, uint start, uint n, byte[] bits, int[] bi, uint use);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
  [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
  public static void Init() { SetProcessDPIAware(); }
  public static string Rows(int x, int y, int w, int h, int l0, int l1, int r0, int r1) {
    if (w < 1 || h < 1 || w > 4000 || h > 1000) return "bad";
    IntPtr s = GetDC(IntPtr.Zero), m = CreateCompatibleDC(s), b = CreateCompatibleBitmap(s, w, h), o = SelectObject(m, b);
    BitBlt(m, 0, 0, w, h, s, x, y, 0x00CC0020);
    SelectObject(m, o);
    int[] bi = new int[10]; bi[0] = 40; bi[1] = w; bi[2] = -h; bi[3] = 1 | (32 << 16);
    byte[] px = new byte[w * h * 4]; GetDIBits(m, b, 0, (uint)h, px, bi, 0);
    DeleteObject(b); DeleteDC(m); ReleaseDC(IntPtr.Zero, s);
    StringBuilder L = new StringBuilder(), R = new StringBuilder();
    for (int yy = 0; yy < h; yy++) {
      double tl = 0, tr = 0; int nl = 0, nr = 0;
      for (int xx = l0; xx < Math.Min(w, l1); xx += 3) { int i = (yy * w + xx) * 4; tl += 0.114 * px[i] + 0.587 * px[i + 1] + 0.299 * px[i + 2]; nl++; }
      for (int xx = r0; xx < Math.Min(w, r1); xx += 3) { int i = (yy * w + xx) * 4; tr += 0.114 * px[i] + 0.587 * px[i + 1] + 0.299 * px[i + 2]; nr++; }
      if (yy > 0) { L.Append(','); R.Append(','); }
      L.Append(nl > 0 ? (int)Math.Round(tl / nl * 10) : 0); R.Append(nr > 0 ? (int)Math.Round(tr / nr * 10) : 0);
    }
    return L.ToString() + "|" + R.ToString();
  }
}
'@
[TNC]::Init(); [Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
while ($true) { $q = [Console]::In.ReadLine(); if ($q -eq $null) { break }; $a = $q.Split(' '); if ($a.Length -lt 8) { [Console]::Out.WriteLine('bad'); [Console]::Out.Flush(); continue }
  try { $r = [TNC]::Rows([int]$a[0], [int]$a[1], [int]$a[2], [int]$a[3], [int]$a[4], [int]$a[5], [int]$a[6], [int]$a[7]) } catch { $r = 'err' }
  [Console]::Out.WriteLine($r); [Console]::Out.Flush() }`;
let _coverPs = null, _coverOff = false, _coverFail = 0;
function coverHelper() {   // 켜 두는 도우미(처음 한 번 C# 컴파일 ~1초) · 줄 하나 보내면 줄 하나 답
  if (_coverPs && !_coverPs.dead) return _coverPs;
  const { spawn } = require('child_process'), ps = spawn('powershell.exe', psArgs('cover', COVER_PS), { windowsHide: true });
  const h = { ps, dead: false, ready: false, buf: '', wait: [] };
  ps.stdout.setEncoding('utf8');
  ps.stdout.on('data', c => { h.buf += c; let i; while ((i = h.buf.indexOf('\n')) >= 0) { const ln = h.buf.slice(0, i).trim(); h.buf = h.buf.slice(i + 1); if (ln === 'ready') { h.ready = true; continue; } const w = h.wait.shift(); if (w) w(ln); } });
  const die = () => { h.dead = true; for (const w of h.wait.splice(0)) w(null); };
  ps.on('exit', die); ps.on('error', die);
  return (_coverPs = h);
}
function coverAsk(args) {
  const h = coverHelper();
  return new Promise(res => {
    let done = false; const fin = v => { if (done) return; done = true; res(v); };
    h.wait.push(fin); setTimeout(() => { const i = h.wait.indexOf(fin); if (i >= 0) h.wait.splice(i, 1); fin(null); }, h.ready ? 1500 : 8000);
    try { h.ps.stdin.write(args.join(' ') + '\n'); } catch (_) { fin(null); }
  });
}
function coverStop() { try { if (_coverPs && !_coverPs.dead) _coverPs.ps.kill(); } catch (_) {} _coverPs = null; }
app.on('will-quit', coverStop);
function lobbyCoverTick(p) {
  if (_coverOff || _coverBusy || Date.now() - _coverAt < 2000 || !p) return;
  _coverBusy = true; _coverAt = Date.now();
  const k = (p[2] - p[0]) / 1280, d = Math.max(3, Math.ceil(3 * k));
  const S = Math.ceil(14 * k), X = Math.round(p[0] + 120 * k), Y = Math.round(p[1] + 313 * k) - S - d - 2, W = Math.round(880 * k), H = Math.round(457 * k) - Math.round(313 * k) + 2 * (S + d) + 5;   // 위아래 ±14(기준) 안에서 찾음 = 협곡 토너먼트 로비는 제목 밑 아이콘 줄 때문에 줄이 +7 아래(실측)
  coverAsk([X, Y, W, H, 0, Math.round(380 * k), Math.round(500 * k), W]).then(out => {
    if (!out || !out.includes('|')) { if (++_coverFail >= 3) { _coverOff = true; _lobbyCovered = false; coverStop(); console.log('[slot] 가림 감지 도우미가 안 됨 → 이번 실행 동안 감지 끔', out || '(답 없음)'); } return; }
    _coverFail = 0;
    const [Ls, Rs] = out.split('|'), Lr = Ls.split(',').map(Number), Rr = Rs.split(',').map(Number);
    const at = (a, i) => (i >= 0 && i < a.length ? a[i] / 10 : 0);
    const ok = (a, yy) => Math.max(at(a, yy - 1), at(a, yy), at(a, yy + 1)) - (at(a, yy - d) + at(a, yy + d)) / 2 > 15;
    const n = [313, 361, 409, 457].filter(ry => { const y0 = Math.round(p[1] + ry * k) - Y; for (let dy = -S; dy <= S; dy++) if (ok(Lr, y0 + dy) && ok(Rr, y0 + dy)) return true; return false; }).length, cov = n < 3;
    if (cov !== _lobbyCovered) { _lobbyCovered = cov; console.log('[slot] 롤 대기방', cov ? '가려짐 → 표시 숨김' : '다시 보임', `(구분선 ${n}/4)`); try { if (_lastRect) updateSlotMarker(_lastRect); } catch (_) {} }
  }).catch(() => {}).finally(() => { _coverBusy = false; });
}
// 🙈 v0.1.358 가림 감지는 창 위치·로비가 바뀔 때만 돌던 것(바뀐 게 없으면 「가려짐」에 멈춰 표시가 안 돌아오고 · 정보 보기를 열어도 못 알아챔) → 대기방에 있는 동안 2초마다 따로 확인
setInterval(() => { if (_lastRect && !_floating && clientFg && room && !inGame && config.slot !== false && lobbyPhase === 'Lobby' && lobbyCustom === true) lobbyCoverTick(_lastRect); }, 2000);
function updateSlotMarker(p) {   // p=[L,T,R,B] 원시 px(클라 감지됨)
  // 🎨 v0.1.218(사장님: 자리는 앱이 자동으로 옮겨 주니 「1팀 ✓」 마커는 의미 없음 → 1팀·2팀 칸을 테두리로 잘 보이게 + 투데이 내전 방장을 롤 화면에서도 잘 보이게)
  //   롤 사용자 설정 대기방 + 투데이 방 안 + 클라(또는 우리 창)가 활성일 때만 · 1팀 칸 = 파란 테두리 · 2팀 = 빨간 테두리(내 팀이 정해졌으면 내 팀을 진하게 + 「내 팀」) · 방장 줄 = 금색 띠 + 「투데이 방장」
  //   위치 = docs/screen-layout.md 실측(1280×720 기준 · 클라가 크면 통째로 늘림): 1팀 칸 x 36~523 · 2팀 x 540~1027 · 팀 글자 y ≈ 205 · 자리 첫 줄 y 217 · 줄마다 48px · 다섯째 줄 끝 y 457
  //   창 = 기준 좌표 x 30~1034 · y 186~466 을 덮는 투명 창(클릭 통과) · 그 안은 기준 좌표로 그리고 zoom으로 키움
  const inLobby = lobbyPhase === 'Lobby' && lobbyCustom === true;
  try { cpingSync(p); } catch (_) {}   // 📍 v0.1.221 롤 클라 핑(게임 밖 모든 화면)
  if (config.slot === false || inGame || !room || !clientFg || !inLobby) { _lobbyCovered = false; _hideSlotOnly(); return; }
  lobbyCoverTick(p);   // 🙈 2026-12-04 롤 대기방이 다른 화면(정보 보기·설정 등)에 가려지면 표시를 숨김
  if (_lobbyCovered) { _hideSlotOnly(); return; }
  if (!slotWin || slotWin.isDestroyed()) createSlotWin();
  const sf = (screen.getPrimaryDisplay().scaleFactor) || 1;
  const cx = p[0] / sf, cy = p[1] / sf, cw = (p[2] - p[0]) / sf;
  const k = Math.max(0.6, Math.min(2.4, cw / 1280));
  const OX = 30, OY = 186, BW = 1004, BH = 280;
  const x = Math.round(cx + OX * k), y = Math.round(cy + OY * k), bw = Math.round(BW * k), bh = Math.round(BH * k);
  const sig = `${x},${y},${bw},${bh}`;
  if (sig !== _slotSig) { _slotSig = sig; slotWin.setBounds({ x, y, width: bw, height: bh }); try { slotWin.webContents.setZoomFactor(k); } catch (_) {} }
  if (!_slotReady) return;                               // 콘텐츠 로드 후에 표시(흰 박스 방지)
  const t = teamOf(sessionData, config.myName), me = t === 'teamA' ? 1 : t === 'teamB' ? 2 : 0;
  let host = null;
  const hp = hostRec && hostAlive(hostRec) && hostRec.puuid, lc = lobbyCust || {};
  if (hp) for (const [team, arr] of [[1, lc.t1], [2, lc.t2]]) { const r = Array.isArray(arr) ? arr.indexOf(hp) : -1; if (r >= 0 && r < 5) host = { team, row: r }; }
  const d = { me, host };
  const msg = JSON.stringify(d), appear = !slotWin.isVisible();
  if (appear || msg !== _slotMsg) {   // 처음 뜰 때·바뀔 때만 보냄(처음 뜰 때만 짧은 등장 효과 1번 — 무한 애니메이션 없음)
    _slotMsg = msg; _slotTeam = me;
    try { slotWin.webContents.send('slot-team', Object.assign({ appear }, d)); } catch (_) {}
  }
  if (appear) { slotWin.showInactive(); try { slotWin.setAlwaysOnTop(true, 'screen-saver'); } catch (_) {} _repaintSlot(); }
}
// 🏟️ v0.1.360 피어리스 가로줄(사장님: 피어리스 표시를 롤 클라 위쪽 가로줄로 · 피어리스 판일 때만 숨어 있다 위로 튀어나오게)
//   창 = 클라 폭 × 58(1280 기준 · zoom) 투명·클릭 통과 · 클라 위쪽 가장자리 바로 위(화면 위에 자리가 없으면 클라 안쪽 맨 위)
//   조건 = 대회 시리즈 + 피어리스(앞 판에 쓴 챔피언 있음) + 방 안 + 롤 사용자 설정 대기방 또는 챔피언 선택 + 게임 중 아님 + 클라 창에 붙어 있고 클라(또는 우리 창)가 맨 앞
//   왼쪽 창 팀 화면의 피어리스 칸(flBox)은 이 줄을 쓰면 안 보임(v0.1.374 · 가로줄을 끈 사람만 왼쪽 칸)
let flWin = null, _flReady = false, _flSig = '', _flMsg = '', _flOn = false, _flHideT = null;
function createFlWin() {
  flWin = new BrowserWindow({ width: 1280, height: 58, show: false, frame: false, transparent: true, hasShadow: false, backgroundColor: '#00000000',
    resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: false, roundedCorners: false, paintWhenInitiallyHidden: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  flWin.setIgnoreMouseEvents(true, { forward: true });
  flWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  _flReady = false;
  flWin.webContents.on('did-finish-load', () => { _flReady = true; _flMsg = ''; _flSig = ''; });
  flWin.loadFile('slot/flbar.html');
  flWin.on('closed', () => { flWin = null; _flReady = false; _flOn = false; });
}
function flBarData() {
  const f = flView(), s = sessionData, S = s && s.series, v = _fl.val; if (!f || !S || !v) return null;
  const groups = [['B', S.ta, 'teamA'], ['R', S.tb, 'teamB']].map(([side, tid, tk]) => ({ side, name: String(((S.names || {})[tk]) || (side === 'B' ? '1팀' : '2팀')).slice(0, 20), list: (v.byTeam[tid] || []).slice(0, 30), mine: f.mySide === side })).filter(g => g.list.length);
  return groups.length ? { mode: f.mode, rn: String(S.rn || '').slice(0, 12), n: (Number(f.games) || 0) + 1, groups, mine: f.mySide, warn: Number(f.warn) || 0, viol: (f.viol || []).slice(0, 4) } : null;
}
function flBarSet(on) { if (_flOn === on) return; _flOn = on; try { broadcast('lobby', lobbyView()); } catch (_) {} }
// 📢 v0.1.394 공지도 이 가로줄 가운데에(사장님: 떠다니는 안내 말고 피어리스 줄 자리를 써서) — 대회 경기 방 자동 입장 안내 · 모두 모였습니다(남은 초) · 진영 고르는 중 · 진영 정해짐(6초)
//   가로줄을 띄울 수 없을 때(롤 클라가 앞에 없음·떨어져 있음·게임 중)만 예전처럼 왼쪽 창 안내(tm-note · 안내창 tmPop)
let _barNote = null, _flNoteOn = false; const _tmPickSeenM = {}, TM_PICK_POP_M = 6000;
function barShowable(p) { return !!(p && !_floating && clientFg && !inGame && !replayBusy); }
function barNote(em, t, sub, ms) {   // 짧은 공지(7초) — 가로줄에 띄웠으면 true
  const until = Date.now() + (ms || 7000); _barNote = { em, t, s: sub, until };
  setTimeout(() => { try { if (_lastRect) updateFlBar(_lastRect); else hideFlBar(); } catch (_) {} }, until - Date.now() + 60);
  const ok = barShowable(_lastRect); if (ok) try { updateFlBar(_lastRect); } catch (_) {}
  return ok;
}
// ⏱️ v0.1.413 롤 「게임 시작」 카운트다운 공지(방장 앱이 쓴 lobby.tcs · 방 사람 모두 같은 값) — kind 'go' = 큰 남은 시간·줄어드는 막대·두 팀 자리 칸
//   'start'는 챔피언 선택으로 넘어가며 방장 앱이 곧 지우므로 본 순간부터 4초 동안 이 PC가 기억해 보여 줌
let _tcsStart = null;
function tcsNote(wantWait) {
  const C = room && (lobbyRaw || {}).tcs, s = sessionData, now = Date.now(), L = lobbyRaw || {}, S = L.series || {};
  if (C && C.st === 'start' && (!_tcsStart || _tcsStart.at !== C.at)) _tcsStart = { at: C.at, seen: now };
  if (!wantWait && _tcsStart && now - _tcsStart.seen < 4000 && !inGame) return { k: 's' + _tcsStart.at, kind: 'go', em: 'MATCH START', t: '챔피언 선택을 시작합니다', start: true, pips: null };
  if (!C || !s || s.phase !== 'teams' || C.tf !== s.teamsFormedAt || inGame || lobbyPhase === 'ChampSelect') return null;
  const nA = String(S.a || '1팀').slice(0, 14), nB = String(S.b || '2팀').slice(0, 14);
  if (!wantWait) {
    if (C.st === 'go') return { k: 'g' + C.at + (C.rec ? 'r' : ''), kind: 'go', em: 'MATCH START', t: C.rec ? '팟지 녹화가 끝나면 바로 시작합니다' : '챔피언 선택까지', cd: Number(C.until), sec: Number(C.sec) || 180, rec: !!C.rec,
      pips: { a: { name: nA, have: Number(C.na) || 5, need: Number(C.na) || 5 }, b: { name: nB, have: Number(C.nb) || 5, need: Number(C.nb) || 5 }, full: true } };
    if (C.st === 'fail') return { k: 'f' + C.at, em: 'MATCH START', t: '자동으로 시작하지 못했습니다', s: '방장이 롤에서 「게임 시작」을 눌러 주세요', lv: 'warn' };
    if (C.st === 'hold') return C.err ? { k: 'h' + C.at, em: 'MATCH CHECK', t: '경기를 자동으로 시작하지 못했습니다', s: String(C.err).slice(0, 80) + ' · 운영진이 확인합니다', lv: 'warn' } : { k: 'h' + C.at, em: 'MATCH CHECK', t: '운영진이 시작을 멈춰 두었습니다', s: '운영진이 다시 풀면 카운트다운을 처음부터 시작합니다' };
    return null;
  }
  if (C.st !== 'wait') return null;
  const t = C.why === 'lobby' ? '롤 로비를 준비하는 중' : C.why === 'leader' ? '방장이 롤 로비 주인이 아닙니다' : C.why === 'unk' ? `등록되지 않은 사람 ${Number(C.unk) || 1}명이 롤 로비에 있습니다` : '롤 로비 자리에 모이는 중';
  const sub = C.why === 'unk' ? '나가야 시작합니다' : C.why === 'leader' ? '방장이 만든 롤 로비에서 시작합니다' : (C.miss || []).length ? `기다리는 사람 · ${(C.miss || []).join(', ')}${Number(C.nm) > (C.miss || []).length ? ` 외 ${Number(C.nm) - C.miss.length}명` : ''}` : '모두 자기 팀 자리에 앉으면 카운트다운이 시작됩니다';
  return { k: 'w' + [C.why, C.ha, C.hb, C.nm, C.unk].join('.'), kind: 'wait', em: 'MATCH CHECK', t, s: sub, lv: C.why === 'unk' ? 'warn' : '',
    pips: { a: { name: nA, have: Number(C.ha) || 0, need: Number(C.na) || 5 }, b: { name: nB, have: Number(C.hb) || 0, need: Number(C.nb) || 5 } } };
}
function barNoteView() {
  const now = Date.now(); let T = null; try { T = room ? tmView() : null; } catch (_) {}
  { const g = tcsNote(false); if (g) return g; }   // ⏱️ 게임 시작 카운트다운이 가장 먼저
  if (T && !T.hold) {
    const S = T.side;
    if (T.ready && !S) return { k: 'r' + T.ready.until, em: 'TOURNAMENT', t: '모두 모였습니다', cd: T.ready.until, cdt: '초 뒤 진영을 정하고 시작합니다', s: '롤 클라이언트를 켜 둔 채 기다려 주세요' };
    if (S && !S.pick && now > S.at + FP_MS - 200) {
      const wnm = S.w === 2 ? S.tb : S.ta, mine = !!(account && S.k && S.k === account.puuid);
      return mine ? { k: 'k' + S.at, em: 'SIDE SELECT', t: '줄다리기 승리 · 진영을 골라 주세요', cd: S.until, cdt: '초 안에 왼쪽 창에서 블루 또는 레드', s: '안 고르면 블루(선픽)로 정해집니다' }
        : { k: 'w' + S.at, em: 'SIDE SELECT', t: `${String(wnm || '').slice(0, 16)} 팀장이 진영을 고르는 중`, cd: S.until, cdt: '초 · 안 고르면 블루(선픽)', s: '' };
    }
    if (S && S.pick) {
      const k = 'p' + S.at; if (!_tmPickSeenM[k]) _tmPickSeenM[k] = now;
      if (now - _tmPickSeenM[k] < TM_PICK_POP_M) { const wnm = S.w === 2 ? S.tb : S.ta, blue = S.pick === 'blue';
        return { k, em: 'SIDE', side: blue ? 'B' : 'R', t: `${String(wnm || '').slice(0, 16)} · ${blue ? '블루 · 1팀 · 선픽' : '레드 · 2팀 · 마지막 픽'}`, s: `${S.auto ? '시간이 지나 자동 · ' : ''}롤 초대가 오면 자동으로 들어갑니다 · ${(() => { let x = null; try { x = tmMatch(); } catch (_) {} const sc = tmGoSec(x && x.t); return sc ? `모두 자리에 앉으면 ${sc % 60 ? sc + '초' : sc / 60 + '분'} 뒤 자동 시작` : '방장이 「게임 시작」'; })()}` }; }
    }
  }
  if (_barNote && _barNote.until > now) return { k: 'n' + _barNote.until, em: _barNote.em, t: _barNote.t, s: _barNote.s || '' };
  // 📢 v0.1.403 운영 보드 공지도 가로줄에(사장님: 「공지도 클라이언트 상단에 들어가는 곳에」) — 대회 안내·7초 안내가 먼저
  //   처음 가로줄에 보인 때부터 일반 30초 · 중요 60초(공지는 몇 시간씩이라 계속 두면 클라 위·안쪽 맨 위를 오래 가림) · 그 뒤·전체 글·닫기 = 왼쪽 창 NOTICE 띠
  const N = _notice;
  if (N && N.until > now) {
    const st = _ntBarAt[N.id] || (_ntBarAt[N.id] = now);
    if (now - st < (N.lv === 'warn' ? 60000 : 30000)) return { k: 'o' + N.id, em: N.lv === 'warn' ? 'NOTICE · IMPORTANT' : 'NOTICE', t: N.text, op: true, lv: N.lv };
  }
  return tcsNote(true);   // ⏱️ 롤 로비 자리 기다림(가장 뒤 · 운영 공지가 먼저)
}
const _ntBarAt = {};
function noteSet(on) { if (_flNoteOn === on) return; _flNoteOn = on; try { broadcast('lobby', lobbyView()); } catch (_) {} }
function hideFlBar(now) {
  flBarSet(false); noteSet(false); ntBarSet(false); _flSig = ''; _flMsg = '';
  if (!flWin || flWin.isDestroyed() || !flWin.isVisible()) return;
  if (now) { clearTimeout(_flHideT); flWin.hide(); return; }
  try { flWin.webContents.send('fl-bar', { show: false }); } catch (_) {}
  clearTimeout(_flHideT); _flHideT = setTimeout(() => { if (!_flOn && flWin && !flWin.isDestroyed()) flWin.hide(); }, 420);   // 다시 들어가는 움직임 뒤에 숨김
}
function updateFlBar(p) {
  const okPh = (lobbyPhase === 'Lobby' && lobbyCustom === true) || lobbyPhase === 'ChampSelect' || !!(sessionData && sessionData.phase === 'teams');   // 🏟️ v0.1.374 팀이 정해지면 바로(사장님: 처음부터 클라 위 가로줄로 · 왼쪽 창 칸 안 씀)
  const ok = barShowable(p), d = ok && config.flbar !== false && room && okPh ? flBarData() : null, nt = ok ? barNoteView() : null;
  if (!d && !nt) { hideFlBar(); return; }
  noteSet(!!nt); ntBarSet(!!(nt && nt.op && !(d && (d.warn || (d.viol || []).length))));   // 피어리스 경고·위반이 가운데 칸을 차지하면 공지는 띠로
  if (!flWin || flWin.isDestroyed()) createFlWin();
  const sf = (screen.getPrimaryDisplay().scaleFactor) || 1, cx = p[0] / sf, cy = p[1] / sf, cw = (p[2] - p[0]) / sf;
  const k = Math.max(0.6, Math.min(2.4, cw / 1280)), h = Math.round(58 * k);
  let top = -Infinity; try { top = screen.getDisplayNearestPoint({ x: Math.round(cx + cw / 2), y: Math.round(cy + 10) }).workArea.y; } catch (_) {}
  const inside = Math.round(cy) - h < top, x = Math.round(cx), y = inside ? Math.round(cy) : Math.round(cy) - h, w = Math.round(cw);
  const sig = `${x},${y},${w},${h}`;
  if (sig !== _flSig) { _flSig = sig; flWin.setBounds({ x, y, width: w, height: h }); try { flWin.webContents.setZoomFactor(k); } catch (_) {} }
  if (!_flReady) return;
  clearTimeout(_flHideT);
  const msg = Object.assign({ inside, groups: [] }, d || {}, { note: nt }), show = !flWin.isVisible(), m = JSON.stringify(msg);
  if (show || m !== _flMsg) { _flMsg = m; try { flWin.webContents.send('fl-bar', Object.assign({ show: true }, msg)); } catch (_) {} }
  if (show) { flWin.showInactive(); try { flWin.setAlwaysOnTop(true, 'screen-saver'); } catch (_) {} try { const b = flWin.getBounds(); flWin.setBounds({ x: b.x, y: b.y, width: b.width + 1, height: b.height }); flWin.setBounds(b); } catch (_) {} }
  flBarSet(!!d);
}
setInterval(() => { try { if (_lastRect) updateFlBar(_lastRect); else hideFlBar(); } catch (_) {} }, 1000);
// 🪟 클라와 같은 층위 — 롤 클라(또는 우리 패널)가 활성일 때만 패널을 위로, 아니면 뒤로(다른 앱에 안 가림)
let clientFg = false, panelFg = false, _lastRaise = null, _dropTimer = null;
let _ovFocus = false, _lfFocus = false;
function applyRaise() {
  if (inGame || _door === 'closed' || _bootWait || _homeOn || _quiet) return;   // 게임 중엔 pollGame이 오버레이 관리 · 🚪 문 닫힌 동안·켠 직후 첫 도킹 전·🏠 홈이 떠 있는 동안엔 안 띄움
  // 🪟 도킹/플로팅 모두: 패널은 항상 보임(숨기지 않음)·일반 z-order로.
  //   → 다른 앱을 클릭하면 그 창 뒤로 자연스럽게 가고(사라지지 않음), 클라를 다시 눌러도 억지로 튀어나오지(pop) 않음.
  //   (사장님 요청: "그냥 그 창 뒤로만 가면 되니까 안 사라져도 됨")
  const show = (win, allowed) => {
    if (!win || win.isDestroyed()) return;
    try { if (win.isAlwaysOnTop()) win.setAlwaysOnTop(false, 'normal'); } catch (_) {}   // 바뀔 때만(매 이벤트 재설정=z-order 깜빡임·v0.1.55)
    if (allowed) { if (!win.isVisible()) win.showInactive(); }
    else if (win.isVisible()) win.hide();   // 사용자가 직접 숨긴(userHid/leftUserHid) 경우만 숨김
  };
  show(overlayWin, !userHid && !sampleActive && !overlayMinimized && !foldOn('L'));   // ✨ 접혔으면 창 대신 빛 손잡이(syncFoldTabs)
  show(leftWin, config.sidePanel !== false && !leftUserHid && !leftMinimized && !foldOn('R'));
  syncFoldTabs();
  // 📍 마커는 클라 또는 우리 창이 활성일 때만(도킹 중·다른 앱 위엔 안 뜨게 · v0.1.53: 우리 창 눌러도 유지)
  if (!_floating && clientFg && _lastRect) updateSlotMarker(_lastRect); else hideSlotMarker();
}
function evalRaise() {   // 올릴 땐 즉시, 내릴 땐 살짝 텀(클라↔패널 클릭 전환 깜빡임 방지)
  if (clientFg || panelFg) { if (_dropTimer) { clearTimeout(_dropTimer); _dropTimer = null; } applyRaise(); }
  else if (!_dropTimer) _dropTimer = setTimeout(() => { _dropTimer = null; applyRaise(); }, 300);
}
function setPanelFg() { const v = _ovFocus || _lfFocus; if (v !== panelFg) { panelFg = v; evalRaise(); } }
// 🚪 클라 종료 시 "같이 끌까요?" — OS 기본 다이얼로그 대신 앱 톤(블랙+골드) 커스텀 창
let quitConfirmWin = null;
function closeQuitConfirm() { _quitPromptOpen = false; if (quitConfirmWin && !quitConfirmWin.isDestroyed()) { try { quitConfirmWin.close(); } catch (_) {} } quitConfirmWin = null; }
let _quitMode = 'client';   // 'client'=클라 종료 따라 묻기 · 'close'=오른쪽 창 ✕(숨기기/종료)
function maybePromptQuitOnClientClose() {
  if (app._quitting || _quitPromptOpen || _clientPresent || inGame) return;   // 그새 다시 켜졌거나 게임 중이면 안 띄움
  openQuitConfirm('client');
}
function openQuitConfirm(mode) {
  _quitPromptOpen = true; _quitMode = mode;
  const W = 360, H = mode === 'close' ? 204 : 182;
  const wa = screen.getPrimaryDisplay().workArea;
  const x = mode === 'close' ? wa.x + wa.width - W - 16 : Math.round(wa.x + (wa.width - W) / 2);   // ✕ = 오른쪽 아래(트레이 아이콘 근처)
  const y = mode === 'close' ? wa.y + wa.height - H - 16 : Math.round(wa.y + (wa.height - H) / 2.5);   // 클라 종료 = 화면 중앙(살짝 위)
  quitConfirmWin = new BrowserWindow({
    width: W, height: H, x, y, frame: false, transparent: true, resizable: false, movable: false,
    alwaysOnTop: true, skipTaskbar: true, show: false, focusable: true, roundedCorners: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  quitConfirmWin.setAlwaysOnTop(true, 'screen-saver');
  quitConfirmWin.loadFile('desktop/quit-confirm.html', { query: { mode } });
  quitConfirmWin.once('ready-to-show', () => { if (quitConfirmWin && !quitConfirmWin.isDestroyed()) quitConfirmWin.show(); });
  quitConfirmWin.on('closed', () => { quitConfirmWin = null; _quitPromptOpen = false; });
}
function handleDockLine(line) {
  const raw = String(line).trim();
  if (raw === 'gone') {   // 🚪 클라 창 자체가 사라짐(종료) — 최소화(빈 줄)와 구분
    hideSlotMarker(); floatPanels();
    if (clientFg) { clientFg = false; evalRaise(); }
    if (_clientPresent) {   // 있었다가 사라짐 = 방금 종료 → 잠깐 뒤에도 없으면 "같이 끌까요?" (오탐 방지 디바운스)
      _clientPresent = false;
      if (!_goneTimer && !app._quitting) _goneTimer = setTimeout(() => { _goneTimer = null; maybePromptQuitOnClientClose(); }, 2500);
    }
    return;
  }
  const p = raw.split(/\s+/).map(Number);
  const valid = p.length >= 4 && p.slice(0, 4).every(Number.isFinite) && (p[2] - p[0]) >= 700 && (p[3] - p[1]) >= 400;
  // 🎬 v0.1.92: 팟지 녹화(리플레이) 중엔 롤이 클라 창을 최소화함 → 예전엔 「클라 없음」으로 보고 좌우 창을 화면 가운데로 모아(플로팅)
  //   방장 화면만 배치가 뒤집혔음(사장님: 다른 사람이 방장이면 어리둥절) → 녹화 중 최소화는 무시하고 붙어 있던 자리 그대로(기다림 화면도 그 클라 자리 가운데)
  if (config.dock !== false && !valid && replayBusy && _lastRect && !_floating) { hideSlotMarker(); keepClientShown(); return; }
  if (config.dock === false || !valid) {   // 도킹 끔 or 최소화/숨김 → 독립 창(플로팅)으로 (종료 아님)
    hideSlotMarker(); floatPanels();
    if (clientFg) { clientFg = false; evalRaise(); }
    return;
  }
  if (_goneTimer) { clearTimeout(_goneTimer); _goneTimer = null; }   // 클라 다시 나타남 → 종료 확인 취소
  if (quitConfirmWin) closeQuitConfirm();   // 종료 확인창 떠 있으면 닫음(클라 복귀)
  _clientPresent = true;
  if (_quiet) _quiet = false;   // 🖥️ 조용히 켜져 있다 롤 클라가 뜸 → 이제부터 평소처럼 붙어서 나타남
  const boot = _bootWait; _bootWait = false;
  // 플로팅 → 도킹 전환: 가운데로 옮겨진 창을 '같은 클라 위치'라도 반드시 다시 붙임
  //   (마지막 좌표 기억 때문에 왼쪽 창만 클라를 움직여야 붙던 문제 — 오른쪽은 게임 중 숨기며 기억이 지워져 괜찮았음)
  //   🚪 v0.1.126: 켠 직후 첫 줄 = 바로 붙임 · 합친 창이었으면 좌우로 갈라지며 붙음 · 게임 끝(문 닫힘)이면 클라 가운데에서 문 열리듯
  let ms = 0;
  if (_floating) {
    _floating = false; _lastRaise = null; dockedBounds = null; leftDockedBounds = null; _homePanels = false;
    hideHome(boot ? 0 : 160);
    if (!boot && !inGame) ms = DOOR_MS;
    if (_door) { _door = null; const pb0 = rectPb(p); moveWin(overlayWin, doorBounds(pb0, 'left')); moveWin(leftWin, doorBounds(pb0, 'right')); }
  }
  _lastRect = p;
  const fg = p[4] === 1;                            // 클라 또는 우리 창이 지금 활성인가(한 묶음 — 도킹 스크립트 Snap)
  if (fg !== clientFg) { clientFg = fg; }
  const w = p[2] - p[0], h = p[3] - p[1], sig = `${p[0]},${p[1]},${w},${h}`;
  // ◀ 팀·명단 오버레이 = 클라 왼쪽 (숨김 상태여도 위치는 갱신)
  sendFold();   // 📌 접기 가능(클라에 붙음) 알림
  if (ms) { doorFx('open'); doorFx('unseam'); }   // v0.1.176 갈라지는 동안 안쪽 금빛 선이 옅어짐(합체 지퍼의 짝 · 기다림 없음)
  if (sig !== dockedBounds) { dockedBounds = sig; applyDock({ x: p[0], y: p[1], w, h }, ms); }
  setDockedFlag(true); setMerged(false);
  // ▶ 내 정보 = 클라 오른쪽
  if (config.sidePanel !== false && !leftUserHid && sig !== leftDockedBounds) { leftDockedBounds = sig; applyDockLeft({ x: p[0], y: p[1], w, h }, ms); }
  if (ms || boot) applyRaise(); else evalRaise();   // 표시/숨김·위로 = 클라 활성 여부에 따라(다른 창 위에 안 뜨게) · 움직임 연출 땐 바로 보여야 보임
  updateSlotMarker(p);  // 📍 내 팀 마커
  try { updateFlBar(p); } catch (_) {}   // 🏟️ v0.1.374 피어리스 가로줄도 클라를 움직일 때마다(예전 = 1초마다라 늦게 따라옴)
}
// 🪟 클라 창을 끄는 동안 위치 이벤트가 프레임보다 잦게 쏟아짐 → 줄마다 패널을 옮기면 투명창 재그리기가 밀려 끊김.
//   각 줄은 '현재 상태 전체'(위치·활성)라 최신 1줄만 처리해도 의미 동일 → 최대 60fps로 묶어 처리(v0.1.55)
let _dockPending = null, _dockTimer = null, _dockLastAt = 0;
function queueDockLine(line) {
  _dockPending = line;
  if (_dockTimer) return;
  const wait = Math.max(0, 16 - (Date.now() - _dockLastAt));
  _dockTimer = setTimeout(() => {
    _dockTimer = null; _dockLastAt = Date.now();
    const ln = _dockPending; _dockPending = null;
    if (ln !== null) handleDockLine(ln);
  }, wait);
}
function startDockStream() {
  if (dockProc) return;
  try {
    const proc = dockProc = spawn('powershell', psArgs('dock-' + (config.dock !== false ? 1 : 0), _dockText(config.dock !== false)), { windowsHide: true });
    proc.stdout.on('data', chunk => {
      if (dockProc !== proc) return;
      _dockBuf += chunk.toString(); let i, latest = null;
      while ((i = _dockBuf.indexOf('\n')) >= 0) { latest = _dockBuf.slice(0, i).trim(); _dockBuf = _dockBuf.slice(i + 1); }
      if (latest !== null) queueDockLine(latest);
    });
    proc.on('exit', () => { if (dockProc !== proc) return; dockProc = null; if (!app._quitting) setTimeout(startDockStream, 2000); });  // 죽으면 재기동(stopDockStream으로 끈 건 제외)
    proc.on('error', () => { if (dockProc === proc) dockProc = null; });
  } catch (_) { dockProc = null; }
}
function stopDockStream() { if (dockProc) { try { dockProc.kill(); } catch (_) {} dockProc = null; } }

// ── HTTPS GET (JSON) ────────────────────────────────────────────────────
// 🔐 우리 Firebase 주소(문자열)면 로그인 표식을 붙여 읽음(v0.1.98)
// 🛡️ v0.1.293 보안 점검: 숫자여야 하는 칸(킬·데스·피해량…)은 서버에서 읽는 순간 숫자로 — 남이 그 칸에 글자·태그를 넣어도 화면(innerHTML)·합계에 안 섞이게
const NUMK = new Set(['kills', 'deaths', 'assists', 'damage', 'gold', 'cs', 'doubleKills', 'tripleKills', 'quadraKills', 'pentaKills', 'taken', 'mitig', 'heal', 'healMates', 'shieldMates', 'cc', 'ccTotal', 'gameTime', 'championId', 'profileIconId']);
const numRev = (k, v) => (NUMK.has(k) && v != null && typeof v !== 'number') ? (Number(v) || 0) : v;
// ⏱️ v0.1.356 PC 시계 보정(2026-12-04 사장님 시험: 한 사람 PC 시계가 2분 늦어 접속 신호 시각이 늘 2분 전 → 다른 앱이 「나간 사람」으로 봄 → 대회 자리를 못 받고 자기 화면엔 「후보」)
//   Firebase 응답 Date 머리(초 단위)로 서버와의 차이를 재서(가운데 값 · 3초 넘게 차이 날 때만) main의 Date.now에 더함 + 화면 창(카운트다운)에도 같은 값
//   🧪 개발 실행만 TN_CLOCK_SKEW=ms(이 PC 시계를 일부러 틀리게)
const _realNow = (() => { const r = Date.now.bind(Date), sk = !app.isPackaged ? Number(process.env.TN_CLOCK_SKEW) || 0 : 0; return sk ? () => r() + sk : r; })();
const _clk = { off: 0, s: [] };
function clockSample(host, res, t0) {
  if (!/firebasedatabase\.app$|firebaseio\.com$/.test(String(host || ''))) return;
  const sv = Date.parse((res && res.headers && res.headers.date) || ''); if (!sv) return;
  const t1 = _realNow(); if (t1 - t0 > 3000) return;   // 오래 걸린 응답은 버림
  _clk.s.push(sv + 500 - (t0 + t1) / 2); if (_clk.s.length > 9) _clk.s.shift();   // Date 머리 = 초 내림 → +0.5초 · 요청 가운데 시각
  if (_clk.s.length < 3) return;
  const m = [..._clk.s].sort((a, b) => a - b)[_clk.s.length >> 1], off = Math.abs(m) > 3000 ? Math.round(m) : 0;
  if (Math.abs(off - _clk.off) <= 1500) return;
  console.log(`[clock] PC 시계 ${off ? Math.round(Math.abs(off) / 1000) + '초 ' + (off > 0 ? '늦음' : '빠름') + ' → 서버 시각에 맞춤' : '정상 → 보정 끔'}`);
  _clk.off = off; clockPush();
}
Date.now = () => _realNow() + _clk.off;
function clockPush(wc) {   // 화면 창 Date.now도 같은 차이로(대회 카운트다운·핑 등 서버 시각과 견주는 곳)
  const code = `(()=>{const r=Date.now.__r||Date.now;const f=()=>r.call(Date)+${_clk.off};f.__r=r;Date.now=f;})()`;
  for (const w of wc ? [wc] : require('electron').webContents.getAllWebContents()) { try { if (!w.isDestroyed()) w.executeJavaScript(code).catch(() => {}); } catch (_) {} }
}
app.on('web-contents-created', (_e, wc) => wc.on('dom-ready', () => { if (_clk.off) clockPush(wc); }));
function getJson(opts) {
  if (typeof opts === 'string' && opts.startsWith(FIREBASE_DB + '/')) { const p = urlPath(opts); if (pathBad(p)) return Promise.resolve(null); if (onC(p)) opts = CDB.url + opts.slice(FIREBASE_DB.length); return tokFor(p).then(tok => getJsonRaw(withAuth(opts, tok), numRev)).then(x => x && typeof x === 'object' && x.error === 'Permission denied' ? null : x); }   // 🔐 v0.1.243 읽기가 막힌 칸 = 없음으로
  return getJsonRaw(opts);
}
const withAuth = (url, tok) => !tok || tok === NOAUTH ? url : `${url}${url.includes('?') ? '&' : '?'}auth=${tok}`;
function getJsonRaw(opts, rev) {
  return new Promise(resolve => {
    const t0 = _realNow();
    const req = https.get(opts, res => {
      clockSample(typeof opts === 'string' ? (() => { try { return new URL(opts).hostname; } catch (_) { return ''; } })() : opts && opts.host, res, t0);
      let d = ''; res.setEncoding('utf8'); res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d, rev)); } catch (_) { resolve(null); } });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}
// ⚡ Firebase 실시간 스트림(REST SSE) — 노드가 바뀌는 즉시 onChange 호출(3초 폴링 지연 제거·v0.1.55).
//   끊기면 자동 재연결(1→30초 백오프). 폴링은 안전망으로 그대로 유지.
function fbStream(pathStr, onChange, onDown) {   // onChange(ev, {path, data}) · onDown() = 끊김(다시 연결하면 처음에 전체가 'put /'로 다시 옴) · 반환 = { close() }(🚪 방 바꿀 때)
  let retry = 1000, closed = false, cur = null;
  const start = () => tokFor(pathStr).then(tok => open(withAuth(`${baseFor(pathStr)}/${pathStr}.json`, tok), 0));   // 🔐 표식 1시간 → 만료되면 서버가 auth_revoked → 다시 연결하며 새 표식
  const open = (url, hops) => {
    if (app._quitting || closed) return;
    let lastBeat = Date.now(), buf = '', done = false;
    const again = () => { if (done) return; done = true; clearInterval(idle); if (closed) return; try { if (onDown) onDown(); } catch (_) {} setTimeout(start, retry); retry = Math.min(retry * 2, 30000); };
    const req = cur = https.get(url, { headers: { Accept: 'text/event-stream' } }, res => {
      if ((res.statusCode === 307 || res.statusCode === 302) && res.headers.location && hops < 3) {   // 샤드 호스트로 리다이렉트
        done = true; clearInterval(idle); res.resume(); open(res.headers.location, hops + 1); return;
      }
      if (res.statusCode !== 200) { res.resume(); again(); return; }
      res.setEncoding('utf8');
      res.on('data', chunk => {
        lastBeat = Date.now(); buf += chunk; let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = (block.match(/^event: *(.*)$/m) || [])[1];
          if (ev === 'put' || ev === 'patch') {
            retry = 1000; let msg = null;
            try { msg = JSON.parse((block.match(/^data: *(.*)$/m) || [])[1] || 'null', numRev);
              if (msg && typeof msg.path === 'string') msg.data = numRev(msg.path.split('/').pop(), msg.data); } catch (_) {}   // 🛡️ 잎 칸 하나만 바뀐 소식(…/kills)도 숫자로
            if (!closed) try { onChange(ev, msg); } catch (_) {}
          }
          else if (ev === 'cancel' || ev === 'auth_revoked') { req.destroy(); again(); return; }
        }
      });
      res.on('end', again);
      res.on('error', again);
    });
    req.on('error', again);
    const idle = setInterval(() => { if (Date.now() - lastBeat > 90000) { req.destroy(); again(); } }, 30000);   // keep-alive(30초) 끊김 감지
  };
  start();
  return { close() { closed = true; try { if (cur) cur.destroy(); } catch (_) {} } };
}
// 📡 스트림 사본(v0.1.63 · 내려받기 절약) — 처음 연결 때 전체 1번 + 그 뒤엔 바뀐 부분만 받아 사본에 적용 · 다시 읽기(REST) 없음
//   예전 = 3초마다 session·lobby·host·presence·normalLive·potgRec를 통째로 다시 읽음(앱 하나 시간당 ~6MB · 무료 한도 월 10GB를 사이트와 나눠 씀)
//   끊겨 있는 동안(ready=false)은 pollSession이 그 노드만 예전처럼 REST로 읽음
const MIR = {};
function mirSet(root, ks, val) {
  if (!ks.length) return val === undefined ? null : val;
  const o = root && typeof root === 'object' ? (Array.isArray(root) ? root.slice() : Object.assign({}, root)) : {};
  const v = mirSet(o[ks[0]], ks.slice(1), val);
  if (v == null) delete o[ks[0]]; else o[ks[0]] = v;
  return Object.keys(o).length ? o : null;
}
function fbMirror(name, onData, pathStr) {   // pathStr 없으면 today/{name} · 🚪 방 노드는 rooms/{방}/{name}(방 바꾸면 close 후 다시)
  const m = MIR[name] = { ready: false, data: null };
  m.stream = fbStream(pathStr || `${CT}/${name}`, (ev, msg) => {   // 🏘️ 방 목록 = 커뮤니티 칸
    if (MIR[name] !== m || !msg || typeof msg.path !== 'string') return;
    const ks = msg.path.split('/').filter(Boolean);
    if (ev === 'put') { m.data = mirSet(m.data, ks, msg.data); if (!ks.length) m.ready = true; }
    else if (ev === 'patch' && msg.data && typeof msg.data === 'object') for (const [k, v] of Object.entries(msg.data)) m.data = mirSet(m.data, ks.concat(k.split('/').filter(Boolean)), v);
    if (m.ready) onData(m.data);
  }, () => { m.ready = false; });
  return m;
}
function mirClose(name) { const m = MIR[name]; if (m && m.stream) m.stream.close(); delete MIR[name]; }
const mirOr = (name, fetcher) => MIR[name] && MIR[name].ready ? Promise.resolve(MIR[name].data) : fetcher();
// 같은 폴러가 겹쳐 돌지 않게(스트림 이벤트+타이머 동시 호출) — 실행 중이면 끝난 뒤 1번만 다시
function coalesce(fn) {
  let running = false, again = false;
  return async function run() {
    if (running) { again = true; return; }
    running = true;
    try { await fn(); } catch (_) {}
    finally { running = false; if (again) { again = false; run(); } }
  };
}
const liveClientPlayerList = () => getJson({ host: '127.0.0.1', port: 2999, path: '/liveclientdata/playerlist', rejectUnauthorized: false, timeout: 2000 });

// ── HTTPS 요청(JSON body) — 익명 인증·Firebase 쓰기용 ─────────────────────
function reqJson(method, url, body) {
  return new Promise(resolve => {
    const u = new URL(url), t0 = _realNow();
    const data = body === undefined ? null : JSON.stringify(body);
    const req = https.request({ hostname: u.hostname, path: u.pathname + u.search, method,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} }, res => {
      clockSample(u.hostname, res, t0);
      let d = ''; res.setEncoding('utf8'); res.on('data', c => d += c);
      res.on('end', () => { try { resolve({ status: res.statusCode, json: JSON.parse(d) }); } catch (_) { resolve({ status: res.statusCode, json: null }); } });
    });
    req.on('error', () => resolve({ status: 0, json: null }));
    req.setTimeout(15000, () => { req.destroy(); resolve({ status: 0, json: null }); });
    if (data) req.write(data);
    req.end();
  });
}

// 🔑 Firebase 인증 — 쓰기 규칙(auth != null)용.
//   🔐 v0.1.242 **롤 계정 로그인**(사장님: PC 등록은 같은 PC 여러 계정·남의 PC에서 어긋남 → 롤에 연결된 정보로 판단): 롤에 로그인돼 있으면
//     롤 클라이언트(LCU /entitlements/v1/token)의 라이엇 로그인 증표를 중계(worker /riot-auth)에 보내 → 중계가 라이엇 공개 키로 확인 →
//     Firebase 커스텀 로그인 증표(uid = puuid)를 받아 로그인 → 서버가 「이 요청 = 이 롤 계정 주인」을 앎(3단계에서 규칙을 auth.uid == puuid로 잠금)
//     라이엇 증표는 중계에서 확인만 하고 버림(앱도 저장 안 함) · 그 뒤로는 계정별 갱신 증표(config.fbRiot[puuid])로 이어 씀 = 롤을 잠깐 꺼도 같은 사람
//   롤 로그인 전(게스트)·롤 로그인 실패(중계·롤 문제) = 예전처럼 익명 로그인(v0.1.98 · config.fbRefresh) — 실패하면 1분 뒤 다시 시도
let _fbTok = null, _fbTokAt = 0, _fbTokP = null, _fbWho = null, _riotFailAt = 0;
const NOAUTH = 'noauth';
const authQ = tok => tok === NOAUTH ? '' : `?auth=${tok}`;
// 📉 v0.1.319 쓰기 응답 안 받기(사장님: 전송량) — 서버가 쓴 내용을 통째로 되돌려 보내는 것(내려받기로 셈)을 끔 · 성공 = 204(내용 없음) · 앱은 원래 상태 코드만 봄
//   ⚠️ 조건부 쓰기(if-match: fbPutIfAbsent·fbCas)에는 붙이면 안 됨 — Firebase가 400 「Mixing … print」(2026-11-30 실측)
const silentQ = tok => (tok === NOAUTH ? '?' : `?auth=${tok}&`) + 'print=silent';
const wOk = st => st === 200 || st === 204;
const RIOT_AUTH_URL = (!app.isPackaged && process.env.TN_CLIP_PROXY) || 'https://today-naejeon-clips.shm2644.workers.dev';   // 중계(worker/clips-proxy.js)
const PUUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const jwtPay = t => { try { return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString()); } catch (_) { return null; } };
function fbWant() { const a = account || _away; return a && PUUID_RE.test(a.puuid || '') ? a.puuid : 'anon'; }   // 지금 표식이 누구여야 하는지(클라를 잠깐 꺼도 2분은 그 계정)
async function fbRefresh(rt) {   // 갱신 증표 → {tok, rt}
  const r = await reqJson('POST', `https://securetoken.googleapis.com/v1/token?key=${FIREBASE_API_KEY}`, { grant_type: 'refresh_token', refresh_token: rt });
  return { tok: r.json && r.json.id_token, rt: r.json && r.json.refresh_token };
}
async function riotLogin(puuid) {   // → {tok, rt} | null
  const keep = (config.fbRiot && config.fbRiot[puuid]) || null;
  if (keep) { const g = await fbRefresh(keep); if (g.tok && (jwtPay(g.tok) || {}).user_id === puuid) return g; }
  if (Date.now() - _riotFailAt < 60000) return null;
  const e = await bridge.lcuRaw('GET', '/entitlements/v1/token').catch(() => null);
  const at = e && e.status === 200 && e.data && e.data.accessToken;
  if (!at || (jwtPay(at) || {}).sub !== puuid) { _riotFailAt = Date.now(); return null; }   // 롤 클라가 지금 다른 계정이면 안 씀
  const c = await riotPost(at);
  if (!c || !c.token || c.uid !== puuid) { _riotFailAt = Date.now(); console.log('[riot-auth] 실패', c && c.err); return null; }
  const s = await reqJson('POST', `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${FIREBASE_API_KEY}`, { token: c.token, returnSecureToken: true });
  const tok = s.json && s.json.idToken, rt = s.json && s.json.refreshToken;
  if (!tok || (jwtPay(tok) || {}).user_id !== puuid) { _riotFailAt = Date.now(); return null; }
  return { tok, rt };
}
async function riotPost(accessToken, proj) {   // 중계 /riot-auth(앱 표시 머리말 필요) → {token, uid} | {err} · 🏘️ proj = 커뮤니티 전용 서버 프로젝트(그 프로젝트 서명)
  try {
    const r = await fetch(`${RIOT_AUTH_URL}/riot-auth`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-tn-app': 'today-naejeon' }, body: JSON.stringify(proj ? { token: accessToken, p: proj } : { token: accessToken }), signal: AbortSignal.timeout(15000) });
    return await r.json().catch(() => ({ err: 'http ' + r.status }));
  } catch (e) { return { err: e.message }; }
}
async function fbToken() {
  if (!FIREBASE_API_KEY || SMOKE) return NOAUTH;   // 🧪 시험 모드 = 익명 계정을 만들지 않음
  const who = fbWant();
  if (_fbTok && _fbWho === who && Date.now() - _fbTokAt < 50 * 60 * 1000) return _fbTok;   // idToken 수명 1h → 50분 캐시
  if (_fbTok && _fbWho === 'anon' && who !== 'anon' && Date.now() - _riotFailAt < 60000 && Date.now() - _fbTokAt < 50 * 60 * 1000) return _fbTok;   // 롤 로그인이 방금 실패 = 1분은 익명 그대로
  if (!_fbTokP) _fbTokP = (async () => {
    let tok = null, rt = null, got = 'anon';
    if (who !== 'anon') { const g = await riotLogin(who).catch(() => null); if (g && g.tok) { tok = g.tok; rt = g.rt; got = who; } }
    if (tok) {
      config.fbRiot = config.fbRiot || {};
      if (rt && config.fbRiot[who] !== rt) { config.fbRiot[who] = rt; const ks = Object.keys(config.fbRiot); if (ks.length > 12) delete config.fbRiot[ks[0]]; saveConfig(); }
    } else {   // 🔐 v0.1.98: 익명 — 처음 한 번만 가입 → 갱신 토큰(config.fbRefresh)으로 계속 같은 사람(uid) · 동시에 불러도 한 번만
      if (config.fbRefresh) { const g = await fbRefresh(config.fbRefresh); tok = g.tok; rt = g.rt; }
      if (!tok) { const r = await reqJson('POST', `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_API_KEY}`, { returnSecureToken: true }); tok = r.json && r.json.idToken; rt = r.json && r.json.refreshToken; }
      if (tok && rt && rt !== config.fbRefresh) { config.fbRefresh = rt; saveConfig(); }
    }
    if (tok) { if (_fbWho !== got) console.log('[auth]', got === 'anon' ? '익명' : '롤 계정', '로그인'); _fbTok = tok; _fbTokAt = Date.now(); _fbWho = got; }
    return tok;
  })().catch(() => null).finally(() => { _fbTokP = null; });
  return (await _fbTokP) || (_fbTok && Date.now() - _fbTokAt < 55 * 60 * 1000 ? _fbTok : NOAUTH);   // 실패하면 아직 안 끝난 옛 표식, 그것도 없으면 표식 없이(규칙이 공개인 동안 앱이 멈추지 않게 · 만료 표식은 공개 규칙에서도 401)
}
// 🏘️ v0.1.259 커뮤니티 전용 서버의 로그인 표식 — 위 fbToken과 같은 순서(롤 계정 → 안 되면 익명) · 갱신 증표 = config.cAuth[프로젝트] = {anon, riot:{puuid: 증표}}
function mkAuth(o) {
  const S = { tok: null, at: 0, p: null, who: null, fail: 0, anonFail: 0 };
  const st = () => { config.cAuth = config.cAuth || {}; return (config.cAuth[o.proj] = config.cAuth[o.proj] || {}); };
  const refresh = async rt => { const r = await reqJson('POST', `https://securetoken.googleapis.com/v1/token?key=${o.key}`, { grant_type: 'refresh_token', refresh_token: rt }); return { tok: r.json && r.json.id_token, rt: r.json && r.json.refresh_token }; };
  async function riot(puuid) {
    const keep = (st().riot || {})[puuid];
    if (keep) { const g = await refresh(keep); if (g.tok && (jwtPay(g.tok) || {}).user_id === puuid) return g; }
    if (Date.now() - S.fail < 60000) return null;
    const e = await bridge.lcuRaw('GET', '/entitlements/v1/token').catch(() => null);
    const at = e && e.status === 200 && e.data && e.data.accessToken;
    if (!at || (jwtPay(at) || {}).sub !== puuid) { S.fail = Date.now(); return null; }
    const c = await riotPost(at, o.proj);
    if (!c || !c.token || c.uid !== puuid) { S.fail = Date.now(); console.log('[riot-auth]', o.proj, '실패', c && c.err); return null; }
    const x = await reqJson('POST', `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${o.key}`, { token: c.token, returnSecureToken: true });
    const tok = x.json && x.json.idToken, rt = x.json && x.json.refreshToken;
    if (!tok || (jwtPay(tok) || {}).user_id !== puuid) { S.fail = Date.now(); console.log('[riot-auth]', o.proj, '로그인 실패', x.status); return null; }
    return { tok, rt };
  }
  async function token() {
    const who = fbWant();
    if (S.tok && S.who === who && Date.now() - S.at < 50 * 60 * 1000) return S.tok;
    if (S.tok && S.who === 'anon' && who !== 'anon' && Date.now() - S.fail < 60000 && Date.now() - S.at < 50 * 60 * 1000) return S.tok;
    if (!S.p) S.p = (async () => {
      let tok = null, rt = null, got = 'anon'; const s = st();
      if (who !== 'anon') { const g = await riot(who).catch(() => null); if (g && g.tok) { tok = g.tok; rt = g.rt; got = who; } }
      if (tok) { s.riot = s.riot || {}; if (rt && s.riot[who] !== rt) { s.riot[who] = rt; const ks = Object.keys(s.riot); if (ks.length > 12) delete s.riot[ks[0]]; saveConfig(); } }
      else {
        if (s.anon) { const g = await refresh(s.anon); tok = g.tok; rt = g.rt; }
        if (!tok && Date.now() - S.anonFail > 60000) { const r = await reqJson('POST', `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${o.key}`, { returnSecureToken: true }); tok = r.json && r.json.idToken; rt = r.json && r.json.refreshToken; if (!tok) S.anonFail = Date.now(); }   // 익명 로그인이 꺼진 프로젝트 = 1분에 한 번만 다시
        if (tok && rt && rt !== s.anon) { s.anon = rt; saveConfig(); }
      }
      if (tok) { if (S.who !== got) console.log('[auth]', o.proj, got === 'anon' ? '익명' : '롤 계정', '로그인'); S.tok = tok; S.at = Date.now(); S.who = got; }
      return tok;
    })().catch(() => null).finally(() => { S.p = null; });
    return (await S.p) || (S.tok && Date.now() - S.at < 55 * 60 * 1000 ? S.tok : NOAUTH);
  }
  return { token, uid: () => { try { return S.tok ? (jwtPay(S.tok) || {}).user_id || null : null; } catch (_) { return null; } }, drop: () => { S.tok = null; } };
}
// 🔐 v0.1.236 이 기기의 익명 로그인 번호(uid) — 표식(JWT) 안의 user_id · 서버 규칙이 「이 기기가 누구인지」 보는 값
function fbUid() { try { return _fbTok ? JSON.parse(Buffer.from(_fbTok.split('.')[1], 'base64url').toString()).user_id || null : null; } catch (_) { return null; } }
// session 등 노드 전체 교체(set) — 홈페이지 set(ref(db,'session'), ...)과 동일 시맨틱
async function fbSet(pathStr, value) {
  if (pathBad(pathStr)) return { ok: false, err: '잘못된 경로' };
  const tok = await tokFor(pathStr);
  if (!tok) return { ok: false, err: '인증 실패(네트워크 확인)' };
  const r = await reqJson('PUT', `${baseFor(pathStr)}/${pathStr}.json${silentQ(tok)}`, value);
  if (wOk(r.status)) return { ok: true };
  if (r.status === 401 || r.status === 403) { dropFor(pathStr); }   // 토큰 만료/거부 → 다음 시도에 재발급
  return { ok: false, err: `쓰기 실패(HTTP ${r.status})` };
}
async function fbDelete(pathStr) {   // 특정 키 삭제 — 홈페이지 remove()와 동일(투표 취소용)
  if (pathBad(pathStr)) return { ok: false, err: '잘못된 경로' };
  const tok = await tokFor(pathStr);
  if (!tok) return { ok: false };
  const r = await reqJson('DELETE', `${baseFor(pathStr)}/${pathStr}.json${silentQ(tok)}`);
  if (r.status === 401 || r.status === 403) { dropFor(pathStr); }
  return { ok: wOk(r.status) };
}
async function fbUpdate(pathStr, value) {   // 노드 일부 필드만 갱신(PATCH) — 홈페이지 update()와 동일. items_s2만 덮어씀(다른 필드 유실 방지).
  if (pathBad(pathStr)) return { ok: false, err: '잘못된 경로' };
  const tok = await tokFor(pathStr);
  if (!tok) return { ok: false, err: '인증 실패' };
  const r = await reqJson('PATCH', `${baseFor(pathStr)}/${pathStr}.json${silentQ(tok)}`, value);
  if (r.status === 401 || r.status === 403) { dropFor(pathStr); }
  return { ok: wOk(r.status), err: wOk(r.status) ? null : `쓰기 실패(HTTP ${r.status})` };
}

// ── 창 생성 ──────────────────────────────────────────────────────────────
function createOverlay() {
  overlayWin = new BrowserWindow({
    width: 456, height: 452, x: 24, y: 84, minWidth: 260, minHeight: 220,
    transparent: true, frame: false, resizable: true, movable: true,   // 크기 조절 가능(반응형)
    alwaysOnTop: false, skipTaskbar: true, show: false, focusable: true,   // 로비=클라와 같은 층위, 게임 중만 위로(pollGame)
    roundedCorners: false,   // 🪟 Win11 창 모서리 둥글림 끄기 → 클라에 각지게 딱 맞음
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.loadFile('overlay/overlay.html');
  overlayWin.webContents.on('did-finish-load', () => { try { overlayWin.webContents.send('merged', _merged); } catch (_) {} sendFold(true); });
  overlayWin.on('focus', () => { _ovFocus = true; setPanelFg(); });   // 패널 클릭=활성 유지
  overlayWin.on('blur', () => { _ovFocus = false; setPanelFg(); });
  overlayWin.on('closed', () => { overlayWin = null; _ovFocus = false; setPanelFg(); });
  overlayWin.on('restore', () => { overlayMinimized = false; try { overlayWin.setSkipTaskbar(true); } catch (_) {} });   // 작업표시줄서 복원 → 다시 오버레이 층위로
}
// ▶ 오른쪽 패널(입장·팀짜기·오늘 기록) — 메인 창
function createLeftPanel() {
  leftWin = new BrowserWindow({
    width: 360, height: 600, x: 24, y: 84, minWidth: 260, minHeight: 300,
    frame: false, backgroundColor: '#010A13', show: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    alwaysOnTop: false, skipTaskbar: true, resizable: true, focusable: true,   // 클라와 같은 층위(로비 정보 패널)
    roundedCorners: false,   // 🪟 Win11 창 모서리 둥글림 끄기 → 클라에 각지게 딱 맞음
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  leftWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  leftWin.loadFile('sidepanel/sidepanel.html');
  leftWin.webContents.on('did-finish-load', () => { try { leftWin.webContents.send('merged', _merged); } catch (_) {} sendFold(true); });
  leftWin.on('focus', () => { _lfFocus = true; setPanelFg(); });   // 패널 클릭=활성 유지
  leftWin.on('blur', () => { _lfFocus = false; setPanelFg(); });
  leftWin.on('closed', () => { leftWin = null; _lfFocus = false; setPanelFg(); });
  leftWin.on('restore', () => { leftMinimized = false; try { leftWin.setSkipTaskbar(true); } catch (_) {} });   // 작업표시줄서 복원
}
// ── 독립 창(플로팅) 배치 — 클라 없을 때 좌우에 띄움 ──────────────────────
function standaloneBounds(which) {
  // 클라 없음 = 좌우 끝에 벌리지 않고 두 패널을 화면 가운데에 나란히 모음
  const wa = screen.getPrimaryDisplay().workArea;
  const h = Math.min(680, wa.height - 100);
  const y = Math.round(wa.y + (wa.height - h) / 2);
  const LW = 430, RW = 380, GAP = 0;                           // 좌(팀·명단) · 우(내 정보) · 🚪 v0.1.126: 틈 없이 맞붙여 가로로 긴 한 창처럼
  const startX = Math.round(wa.x + (wa.width - (LW + GAP + RW)) / 2);
  return which === 'left'
    ? { x: startX, y, width: LW, height: h }                   // ◀ 팀·명단 오버레이(가운데 왼쪽)
    : { x: startX + LW + GAP, y, width: RW, height: h };       // ▶ 내 정보(가운데 오른쪽)
}
// ── 🏠 홈 화면(v0.1.127 · 사장님: 롤 클라 없이 투데이 내전만 켰을 때 = 두 창을 붙인 모습 말고 한 화면) ─────────
//   로고·타이틀 + 방 목록(방마다 들어온 사람) + 앱 켠 사람 전체(롤 로그인 전엔 「게스트」 · 게스트는 보기만)
//   게임 시작 = 닫힌 문 위에 로고(mode 'logo') · 도킹 켬일 때만(도킹 끔이면 예전처럼 두 창)
//   홈이 떠 있는 동안 좌우 창은 합친 자리(가운데)에 숨겨 둠 → 클라가 켜지면 그 자리에서 좌우로 갈라짐
let homeWin = null, _homeOn = false, _homeMode = 'home', _homeTimer = null, _homeLoaded = false, _homePanels = false;
const useHome = () => config.dock !== false && !_homePanels;
function homeRect() { const a = standaloneBounds('left'), b = standaloneBounds('right'); return { x: a.x, y: a.y, width: b.x + b.width - a.x, height: a.height }; }
function createHomeWin() {
  homeWin = new BrowserWindow({
    width: 810, height: 680, frame: false, backgroundColor: '#060b10', show: false, skipTaskbar: true, resizable: false, focusable: true, roundedCorners: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  homeWin.loadFile('home/home.html');
  homeWin.webContents.on('did-finish-load', () => { _homeLoaded = true; sendHome(); try { homeWin.webContents.send('home-intro', _homeMode); } catch (_) {} });
  homeWin.on('closed', () => { homeWin = null; _homeLoaded = false; _homeOn = false; });
  homeWin.on('restore', () => { try { homeWin.setSkipTaskbar(true); } catch (_) {} });
  forceSquareCorners(homeWin);
}
// 🚀 v0.1.227 처음 켠 사람(사장님: 처음 들어와도 바로 쓸 수 있게) — 롤 로그인 전 화면에 「롤 클라이언트 켜기」 버튼 + 지금 상태
//   lol: 'ok'(로그인됨) · 'login'(롤 클라는 켜짐 · 계정 확인 중) · 'off'(롤 클라 없음) · launch = 버튼을 보일지(라이엇 클라이언트를 찾았고 롤이 꺼져 있을 때만) · launching = 방금 눌러서 켜는 중
//   라이엇 클라이언트 위치 = %ProgramData%\Riot Games\RiotClientInstalls.json(rc_live → rc_default → rc_beta → associated_client) · 없으면 기본 설치 폴더 · 못 찾으면 버튼 없음(글만)
//   켜기 = 롤 바탕화면 바로가기와 같은 명령(RiotClientServices.exe --launch-product=league_of_legends --launch-patchline=live)
let _riotExe = null, _riotExeAt = 0, _lolLaunchUntil = 0, _startSig = '';
function riotClientPath() {
  if (Date.now() - _riotExeAt < 30000) return _riotExe;
  _riotExeAt = Date.now(); _riotExe = null;
  const cands = [];
  try {
    const f = (!app.isPackaged && process.env.TN_RIOT_INSTALLS) || path.join(process.env.ProgramData || 'C:\\ProgramData', 'Riot Games', 'RiotClientInstalls.json');
    const j = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
    for (const k of ['rc_live', 'rc_default', 'rc_beta']) if (typeof j[k] === 'string') cands.push(j[k]);
    for (const v of Object.values(j.associated_client || {})) if (typeof v === 'string') cands.push(v);
  } catch (_) {}
  cands.push('C:\\Riot Games\\Riot Client\\RiotClientServices.exe', 'D:\\Riot Games\\Riot Client\\RiotClientServices.exe');
  for (const c of cands) { try { const p = path.normalize(c); if (/\.exe$/i.test(p) && fs.existsSync(p)) { _riotExe = p; break; } } catch (_) {} }
  return _riotExe;
}
function startView() {
  const up = !!(bridge.lcuUp && bridge.lcuUp());
  const lol = account ? 'ok' : up ? 'login' : 'off';
  const launching = lol === 'off' && Date.now() < _lolLaunchUntil;
  return { lol, launch: lol === 'off' && !_clientPresent && process.platform === 'win32' && !!riotClientPath(), launching };
}
function pushStart() {   // 바뀌었을 때만(5초마다 확인 · 계정이 바뀌면 바로)
  const v = startView(), sig = JSON.stringify(v);
  if (sig === _startSig) return;
  _startSig = sig; broadcast('start', v); sendHome();
}
function lolLaunch() {
  const exe = riotClientPath();
  if (!exe) return { ok: false, err: '라이엇 클라이언트를 찾지 못했습니다' };
  if (account || (bridge.lcuUp && bridge.lcuUp())) return { ok: true };
  if (Date.now() < _lolLaunchUntil) return { ok: true };   // 연달아 눌러도 한 번만
  try {
    const c = spawn(exe, ['--launch-product=league_of_legends', '--launch-patchline=live'], { detached: true, stdio: 'ignore' });
    c.on('error', () => { _lolLaunchUntil = 0; pushStart(); });
    c.unref();
  } catch (e) { return { ok: false, err: '롤 클라이언트를 켜지 못했습니다' }; }
  _lolLaunchUntil = Date.now() + 40000;   // 라이엇 클라이언트가 뜨고 로그인할 때까지 「켜는 중」(그 뒤에도 꺼져 있으면 버튼이 돌아옴)
  setTimeout(pushStart, 40500);
  pushStart();
  return { ok: true };
}
ipcMain.handle('start-state', () => startView());
ipcMain.handle('lol-launch', () => lolLaunch());
let _todayGames = null;   // 오늘 이 방에서 끝난 내전 판 수(getToday가 채움 · 모르면 null → 「GAME START」만)
function homeView() {
  const rv = roomsView();
  // 🎬 v0.1.177 게임 시작 화면에 이번 판 두 팀(내전 · 팀이 짜인 판만) + 오늘 몇 번째 판인지
  const sd = sessionData, match = _homeMode === 'logo' && sd && sd.phase === 'teams' && sd.mode !== 'normal' && Array.isArray(sd.teamA) && Array.isArray(sd.teamB) && sd.teamA.length && sd.teamB.length
    ? { n: _todayGames != null ? _todayGames + 1 : 0 } : null;
  return { mode: _homeMode, match, day: dayKey(), me: account ? { name: account.gameName, tag: account.tagLine || '' } : null, online: liveList(), rooms: (() => { const sp = liveSpecRooms(); return rv.rooms.map(r => sp.has(String(r.name || '').slice(0, 30)) ? Object.assign({}, r, { spec: true }) : r); })(), room: rv.room, full: rv.full, ban: rv.ban, pub: rv.pub, gate: rv.gate, comm: rv.comm, tn: rv.tn, ready: rv.ready || !!room, slow: rv.slow, start: startView(), ver: app.getVersion() };
}
function sendHome() { if (homeWin && !homeWin.isDestroyed() && _homeLoaded) try { homeWin.webContents.send('home', homeView()); } catch (_) {} }
async function homeRefresh() {   // 홈이 떠 있을 때만 30초마다 · 📉 v0.1.328 「접속 중」 칸을 빼서 접속 표시 전체(presence) 읽기 없앰(사장님: 홈을 띄운 사람마다 서버 전체 명단 · 95명이면 시간당 ~1.4MB · 운영진은 운영 보드 현황) — 방 안일 때 방 목록만
  if (!_homeOn || _homeMode !== 'home') return;
  if (_live) {
    if (room) try { roomListRaw = (await getJson(`${FIREBASE_DB}/${CT}/roomList.json`)) || {}; } catch (_) {}   // 방 안이면 방 목록 스트림이 없음
  }
  sendHome();
}
function fadeWin(win, from, to, ms, done) {
  const t0 = Date.now(); try { win.setOpacity(from); } catch (_) {}
  const iv = setInterval(() => {
    const k = Math.min(1, (Date.now() - t0) / ms);
    try { if (!win.isDestroyed()) win.setOpacity(from + (to - from) * k); } catch (_) {}
    if (k >= 1) { clearInterval(iv); if (done) done(); }
  }, 16);
}
function showHome(rect, mode, fadeMs, intro) {   // intro = 'plain'(v0.1.165 합쳐진 창에서 이어질 때 = 내용을 차례로 말고 한 번에)
  if (!homeWin || homeWin.isDestroyed()) createHomeWin();
  const modeChanged = _homeMode !== mode || !_homeOn;
  _homeMode = mode; _homeOn = true;
  homeWin.setBounds(rect);
  sendHome();
  if (modeChanged && _homeLoaded) try { homeWin.webContents.send('home-intro', intro || mode); } catch (_) {}
  if (!homeWin.isVisible()) { try { homeWin.setOpacity(fadeMs ? 0 : 1); } catch (_) {} homeWin.showInactive(); if (fadeMs) fadeWin(homeWin, 0, 1, fadeMs); }
  try { homeWin.moveTop(); } catch (_) {}   // v0.1.165(사장님: 합쳐질 때 왼쪽이 먼저·오른쪽이 나중에 사라짐) — 활성 창(대개 오른쪽 창) 아래에 깔리지 않게 맨 위로
  clearInterval(_homeTimer); _homeTimer = null;
  if (mode === 'home') { homeRefresh(); _homeTimer = setInterval(homeRefresh, 30000); }
  liveWatch();
}
function hideHome(fadeMs) {
  if (!_homeOn) return;
  _tutHome = false;   // 홈 위에 띄운 사용법 창(v0.1.228)은 홈이 사라지면 평소 왼쪽 창으로 돌아감
  _homeOn = false; clearInterval(_homeTimer); _homeTimer = null;
  liveWatch();
  if (!homeWin || homeWin.isDestroyed() || !homeWin.isVisible()) return;
  if (fadeMs) fadeWin(homeWin, 1, 0, fadeMs, () => { if (!_homeOn && homeWin && !homeWin.isDestroyed()) homeWin.hide(); });
  else homeWin.hide();
}
function hidePanelsQuiet() { for (const w of [overlayWin, leftWin]) if (w && !w.isDestroyed() && w.isVisible()) w.hide(); setTimeout(() => doorFx('reset'), 60); }
// 👤 게스트 접속 표시(롤 로그인 전 · 사장님: 내전을 먼저 켜 두면 게스트로) — today/presence/g_{기기} · 로그인하면 지움
let _guestOn = false;
function guestBeat() {
  const key = `${CT}/presence/g_${config.deviceId}`;
  if (!account && !_away && _live) { _guestOn = true; fbSet(key, { name: '게스트', at: Date.now(), app: app.getVersion() }).then(r => { if (process.env.TN_DOCK_SIM) console.log('[guest] 쓰기', JSON.stringify(r)); }).catch(() => {}); }
  else if (_guestOn) { _guestOn = false; if (process.env.TN_DOCK_SIM) console.log('[guest] 지움', !!account, !!_away, _live); fbSet(key, null).catch(() => {}); }
}
function floatPanels() {   // 클라 없음/도킹 끔 → 독립 창으로 표시(첫 전환 때만 위치 세팅)
  setTimeout(() => sendFold(), 0);   // 📌 떨어진 창 = 접기 없음(예전 —·✕)
  if (inGame) { hideLeftPanel(); return; }
  if (_quiet) {   // 🖥️ 자동 실행으로 조용히 켜짐 → 아무 창도 안 띄움(트레이만) · 좌우 창은 합친 자리에 숨겨 둠
    _bootWait = false; _floating = true; dockedBounds = null; leftDockedBounds = null;
    for (const [win, side] of [[overlayWin, 'left'], [leftWin, 'right']]) if (win && !win.isDestroyed()) { win.setBounds(standaloneBounds(side)); if (win.isVisible()) win.hide(); }
    return;
  }   // 게임 중엔 내 정보 패널 숨김(오버레이는 pollGame이 관리)
  if (_door === 'closed') { if (GAME_PH.has(lobbyPhase)) return; _door = null; }   // 🚪 문 닫힌 채 게임 진행 중 → 그대로 숨김 · 게임이 아니게 됐으면(닷지·클라 종료) 합친 창으로
  const wasDocked = !_floating && !!dockedBounds;
  _bootWait = false;
  // 🚪 v0.1.126: 붙어 있다가 게임 시작으로 클라가 사라짐 → 문 닫히듯 가운데로 모였다가 숨음
  if (wasDocked && GAME_PH.has(lobbyPhase) && _lastRect && config.dock !== false) { closeDoors(); return; }
  const reposition = !_floating;
  _floating = true; _lastRaise = null;
  if (reposition) { dockedBounds = null; leftDockedBounds = null; }   // 가운데로 옮겼으니 다음 도킹 때 무조건 다시 붙이기
  if (useHome()) {   // 🏠 v0.1.127 홈 화면
    if (!reposition) { if (!_homeOn) showHome(homeRect(), 'home'); return; }
    setMerged(false); setDockedFlag(true);
    if (wasDocked) {   // 붙어 있다 클라를 끔 → 좌우 창이 가운데로 모여 맞닿는 순간 홈으로 바뀜
      // 🧲 v0.1.163(사장님: 전에 없던 틈 · 합쳐질 때 살짝 효과 OK) — 튕김·문짝 돌리기 없이 감속하며 딱 맞닿음 → 맞닿는 순간 이음매 금빛(seam) → 어두워지며 홈
      //   v0.1.164(사장님: 아직 틈 · 좌우 창이 사라지는 게 느껴짐 = 합친 창으로 안 이어짐) — 맞닿은 모양이 홈 창과 어긋나 있었음(크기 그대로 = 28px·높이 40px 차이 → 홈이 뜰 때 머리줄이 겹쳐 보임 + 어두워졌다 뜸)
      //   → 움직이기 시작할 때 크기를 홈과 같은 합친 크기로(merge = 크기는 시작에 · 클라가 막 사라지는 순간이라 다시 그리기 깜빡임이 묻힘) → 맞닿은 모양 = 홈 창 그대로
      //   → 이음매 금빛 → 어두워지지 않고 같은 자리에 홈이 0.2초 만에 겹쳐 나타남 → 좌우 창 숨김
      for (const [win, side] of [[overlayWin, 'left'], [leftWin, 'right']]) moveWin(win, standaloneBounds(side), DOOR_MS, { curve: 'merge' });
      doorFx('shut');   // 🚪 v0.1.166 문짝이 돌며 닫힘(사장님: 문 닫히던 효과가 사라짐) — 맞닿는 순간 딱 0°(튕김 없음 = 틈 없음)
      const ok = () => _floating && useHome() && _door !== 'closed';
      // 🤐 v0.1.167(사장님: 이음매만 반짝 = 하나의 상자 느낌이 안 남 → 지퍼 선택) — 맞닿으면 이음매 빛이 위·아래·바깥 테두리로 달려 상자 하나를 감쌈(0.4초) → 같은 자리에 홈이 그 테두리를 이어받아 나타남
      setTimeout(() => { if (ok()) doorFx('zip', { keep: true }); }, ZIP_AT);   // v0.1.176: 다 모인 뒤가 아니라 70% 모였을 때부터(차례대로 1.15초 → 겹쳐서 0.87초)
      setTimeout(() => { if (ok()) { showHome(homeRect(), 'home', 160, 'zip'); setTimeout(() => { if (_homeOn) hidePanelsQuiet(); }, 200); } }, HOME_AT);
    } else {   // 처음(롤 없이 켬) = 홈이 서서히 나타남 · 좌우 창은 합친 자리에 숨겨 둠
      for (const [win, side] of [[overlayWin, 'left'], [leftWin, 'right']]) if (win && !win.isDestroyed()) { win.setBounds(standaloneBounds(side)); if (win.isVisible()) win.hide(); }
      showHome(homeRect(), 'home', 320);
    }
    return;
  }
  hideHome(150);
  const hasRight = config.sidePanel !== false && !leftUserHid;
  let fx = false;
  for (const [win, allowed, side] of [[overlayWin, !userHid && !sampleActive, 'left'], [leftWin, hasRight, 'right']]) {
    if (!win || win.isDestroyed() || !allowed) continue;
    const to = standaloneBounds(side), appear = reposition && !wasDocked && !win.isVisible();
    if (appear) {   // 처음 나타남 = 양옆 바깥에서 다가와 가운데에서 맞붙음
      win.setBounds({ ...to, x: to.x + (side === 'left' ? -70 : 70) }); try { win.setOpacity(0); } catch (_) {}
      moveWin(win, to, DOOR_MS, { curve: 'merge', fade: true }); fx = true;
    } else if (reposition) { moveWin(win, to, wasDocked ? DOOR_MS : 0, { curve: 'merge' }); fx = fx || wasDocked; }   // 붙어 있다 클라를 끄면 좌우에서 가운데로 모여 한 창이 됨(v0.1.163 튕김 없이 · 맞닿으면 이음매 금빛)
    try { if (win.isAlwaysOnTop()) win.setAlwaysOnTop(false, 'normal'); } catch (_) {}   // 바뀔 때만(매 이벤트 재설정=z-order 깜빡임·v0.1.55)
    if (!win.isVisible()) win.showInactive();
  }
  if (fx) { doorFx('shut'); setTimeout(() => { if (_floating) doorFx('zip', { keep: true }); }, ZIP_AT); }   // v0.1.166 문짝 + v0.1.167 지퍼 테두리(홈 없이 합쳐진 창은 테두리가 남음 → reset 때 지움)
  setDockedFlag(hasRight);   // 합친 창 = 두 창이 맞닿는 쪽 테두리 없이(붙었을 때와 같은 모양)
  setMerged(hasRight && !userHid && !sampleActive);
}
function showMainPanel() {   // 트레이/재실행 → 내 정보 패널(메인)을 앞으로
  if (quietOff() && _homeOn) return;   // 🖥️ 조용히 켜져 있던 것 → 홈이 나타남
  if (_homeOn && homeWin && !homeWin.isDestroyed()) { try { homeWin.setSkipTaskbar(true); } catch (_) {} homeWin.show(); homeWin.moveTop(); homeWin.focus(); return; }
  if (!leftWin || leftWin.isDestroyed()) createLeftPanel();
  if (config.sidePanel === false) { config.sidePanel = true; saveConfig(); refreshTrayMenu(); }
  leftUserHid = false; leftMinimized = false; try { leftWin.setSkipTaskbar(true); } catch (_) {}
  if (config.foldR) setFold('R', false, true);   // 📌 트레이 「오른쪽 패널 열기」 = 접혀 있으면 펼침
  if (!leftWin.isVisible() && _floating) leftWin.setBounds(standaloneBounds('right'));   // 플로팅일 때만 위치 리셋
  leftWin.show(); leftWin.moveTop(); leftWin.focus();
}

// ── 오버레이 표시/숨김 ────────────────────────────────────────────────────
function showOverlay() { if (foldOn('L')) return; overlayMinimized = false; if (overlayWin) { try { overlayWin.setSkipTaskbar(true); } catch (_) {} if (!overlayWin.isVisible()) overlayWin.showInactive(); } } // 게임 포커스 뺏지 않게
function hideOverlay() { if (overlayWin && overlayWin.isVisible()) overlayWin.hide(); }
function toggleOverlay() {
  if (!overlayWin) return;
  if (foldOn('L')) { setFold('L', false, true); return; }   // 📌 접혀 있으면 Shift+F7 = 펼치기
  if (overlayWin.isVisible()) { hideOverlay(); userHid = true; }
  else { showOverlay(); userHid = false; }
}

const _lastSent = {};
function broadcast(channel, payload) {
  if (channel === 'session' && payload && typeof payload === 'object') payload.isHost = !!config.isHost;   // 👑 방장 여부 동봉(투표 마감 버튼용)
  if (channel === 'session' || channel === 'lobby') {   // ⚡ 바뀐 게 없으면 안 보냄 → 화면을 괜히 다시 그리지 않음
    const sig = JSON.stringify(payload);
    if (_lastSent[channel] === sig) return;
    _lastSent[channel] = sig;
  }
  for (const w of [overlayWin, leftWin]) if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
}

// 🖥️ 게임 중 정보 창(v0.1.77 · 양 팀 아이템 골드·킬 띠)은 v0.1.136에서 뺌(사장님: 딱히 도움이 안 됨) · _rawPlayers(2999 playerlist)는 내 챔피언 찾기(myRaw·디스코드 상태)에 계속 씀
let _rawPlayers = [];
function borderlessOff() { try { if (replayRec) replayRec.borderlessOff(); } catch (_) {} }   // 옛 증강 순위(≤v0.1.245)가 바꿔 둔 테두리 없는 창을 원래대로(배지는 v0.1.246에서 없앰)

// 🎯 게임 중 증강 순위 배지(v0.1.78~245)는 v0.1.246에서 없앰 — 라이엇 정책: 증강 승률 표시 금지 · 플레이어 결정을 정해 주는 앱 금지
function myRaw() { const me = norm((account && account.gameName) || config.myName); return (_rawPlayers || []).find(p => norm(p.riotIdGameName || p.summonerName || (typeof p.riotId === 'string' ? p.riotId.split('#')[0] : '')) === me) || null; }

// ── 🗺️ v0.1.318 협곡 판 게임 중 수집(협곡 내전 등급 재료) ─────────────────────────
//   팟지 수집은 칼바람 맵만 켜짐(v0.1.233) → 협곡은 따로 가볍게: 5초마다 게임 시간(gamestats) · 10분·15분이 지나면 그때 10명 CS·레벨(playerlist = pollGame이 받은 _rawPlayers)
//   사건(eventdata · 15초마다) = 드래곤·전령·유충·바론 처치/어시 → obj · 포탑·억제기 처치/어시 → tw
//   판이 끝나면 브릿지가 정산을 저장할 때 선수 줄에 붙임(bridge liveExtra · 이름 = 게임 이름) · 서버에 따로 안 씀
const SR_OBJ = /^(DragonKill|HeraldKill|HordeKill|BaronKill)$/, SR_TW = /^(TurretKilled|InhibKilled)$/;
let _srLive = null;
const srName = s => String(s || '').split('#')[0].replace(/\s+/g, '').toLowerCase();
function srLiveStart(gameId) {
  srLiveStop(); const S = _srLive = { gameId: gameId ? String(gameId) : null, snap: {}, ev: [], n: 0, busy: false, pos: null };
  const live = path => getJson({ host: '127.0.0.1', port: 2999, path, rejectUnauthorized: false, timeout: 2000 });
  S.t = setInterval(async () => {
    if (S.busy || _srLive !== S) return; S.busy = true;
    try {
      const gs = await live('/liveclientdata/gamestats'), gt = gs && Number(gs.gameTime);
      if (!S.pos && Array.isArray(_rawPlayers) && _rawPlayers.length) {   // 🗺️ v0.1.326 게임 중 롤이 주는 포지션(봇 시험 2026-12-01: 방에서 고른 자리와 10명 모두 같음 · 롤 전적 「라인」 칸은 나중에 추정한 값이라 틀림)
        const o = {}; for (const p of _rawPlayers) { const n = srName(p.riotIdGameName || p.summonerName || p.riotId), v = String(p.position || '').toUpperCase(); if (n && /^(TOP|JUNGLE|MIDDLE|BOTTOM|UTILITY)$/.test(v)) o[n] = v; }
        if (Object.keys(o).length) S.pos = o;
      }
      if (Array.isArray(_rawPlayers) && _rawPlayers.length >= 2) {   // 🗺️ v0.1.359 이름 숨김 설정인 PC는 사건(eventdata)을 챔피언 이름으로 줌(2026-12-03 큐 대회 3판째 = 저장한 PC가 그래서 obj·tw 10명 모두 0) → 챔피언 이름 → 선수 이름 표(같은 챔피언 둘이면 그 챔피언은 안 씀)
        const al = {}, dup = new Set(), nm = new Set();
        for (const p of _rawPlayers) { const n = srName(p.riotIdGameName || p.summonerName || p.riotId); if (!n) continue; nm.add(n);
          for (const c of [p.championName, p.rawChampionName && String(p.rawChampionName).replace(/^game_character_displayname_/i, '')]) { const k = srName(c); if (!k) continue; if (al[k] && al[k] !== n) dup.add(k); else al[k] = n; } }
        for (const k of dup) delete al[k]; S.alias = al; S.names = nm;
      }
      if (Number.isFinite(gt)) for (const mark of [600, 900]) if (gt >= mark && !S.snap[mark] && Array.isArray(_rawPlayers) && _rawPlayers.length) {
        const o = {}; for (const p of _rawPlayers) { const n = srName(p.riotIdGameName || p.summonerName || p.riotId); if (n) o[n] = [Number((p.scores || {}).creepScore) || 0, Number(p.level) || 0]; }
        S.snap[mark] = o;
      }
      if (S.n++ % 3 === 0) { const e = await live('/liveclientdata/eventdata'); if (e && Array.isArray(e.Events)) S.ev = e.Events.filter(x => SR_OBJ.test(x.EventName) || SR_TW.test(x.EventName)); }
    } catch (_) {} finally { S.busy = false; }
  }, 5000);
  console.log('[sr] 협곡 판 수집 시작');
}
function srLiveStop() { if (_srLive && _srLive.t) { clearInterval(_srLive.t); _srLive.t = null; } }
function srLiveExtra(gameId) {   // → { 이름: { l10:[cs, 레벨], l15:[cs, 레벨], obj, tw } } · 다른 판이면 null
  const S = _srLive; if (!S || (gameId && S.gameId && String(gameId) !== S.gameId)) return null;
  const out = {}, row = n => (out[n] = out[n] || {});
  for (const [mark, key] of [[600, 'l10'], [900, 'l15']]) for (const [n, v] of Object.entries(S.snap[mark] || {})) row(n)[key] = v;
  for (const [n, v] of Object.entries(S.pos || {})) row(n).posL = v;   // 🗺️ v0.1.326
  const al = S.alias || {}, nm = S.names || new Set(), who1 = n => { const k = srName(n); return nm.has(k) || !al[k] ? k : al[k]; };   // 🗺️ v0.1.359 챔피언 이름 → 선수
  const hit = (n, k) => { const x = row(n); x[k] = (x[k] || 0) + 1; };
  for (const e of S.ev) { const k = SR_OBJ.test(e.EventName) ? 'obj' : 'tw'; const who = new Set([e.KillerName, ...(e.Assisters || [])].map(who1).filter(Boolean)); for (const n of who) hit(n, k); }
  if (Object.keys(S.snap).length || S.ev.length) for (const n of Object.keys(out)) { if (out[n].obj == null) out[n].obj = 0; if (out[n].tw == null) out[n].tw = 0; }
  return Object.keys(out).length ? out : null;
}

// ── 폴링 루프 ──────────────────────────────────────────────────────────────
async function pollGame() {
  if (replayBusy) return;   // 🎬 팟지 리플레이 녹화 중 = 리플레이 게임 창이라 실제 게임 아님(패널 숨김·「기록 저장 중」·수집이 잘못 켜지지 않게)
  const list = (global.__simGame !== undefined) ? (global.__simGame ? [] : null) : await liveClientPlayerList();   // 🧪 TN_DOCK_SIM 흉내(배포본엔 없음)
  const nowIn = Array.isArray(list);
  if (nowIn) { sampleActive = false; unmuteLeftover(); }   // 실게임 시작 → 미리보기 해제 · 🔇 지난 녹화에서 못 푼 리플레이 음소거가 있으면 풂
  else if (sampleActive) return;            // 미리보기 유지 중(실게임 아님) → 건드리지 않음
  if (nowIn) {
    _rawPlayers = list;
    latestPlayers = list.filter(p => !p.isBot).map(p => ({
      name: (p.riotIdGameName || p.summonerName || (typeof p.riotId === 'string' ? p.riotId.split('#')[0] : '') || '').trim(),
      champ: p.championName || '',
      teamId: p.team === 'ORDER' ? 100 : p.team === 'CHAOS' ? 200 : 0,
      skin: Number.isFinite(p.skinID) ? p.skinID : null,   // 🖼️ 낀 스킨 번호(팟지 소개 배경 일러스트)
    })).filter(p => p.name);
  }
  if (nowIn !== inGame) {              // 상태 전환
    inGame = nowIn;
    // 게임 중(전체화면)만 위로, 로비/클라에선 같은 층위(클라 활성 시에만 evalRaise가 올림)
    try { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.setAlwaysOnTop(inGame, inGame ? 'screen-saver' : 'normal'); } catch (_) {}
    if (inGame && _exportWin && !_exportWin.isDestroyed()) { try { _exportWin.destroy(); } catch (_) {} console.log('[potg] 게임 시작 → 영상 만들기 그만'); }   // 💾 v0.1.251
    if (inGame) { hideOverlay(); hideLeftPanel(); hideHome(200); _slotDoneFormed = lastFormed; hideSlotMarker(); closePotg(); try { const q = bridge.getQueue && bridge.getQueue(); if (q && String(q.mode || '').toUpperCase() === 'CLASSIC') srLiveStart(bridge.getGameId()); else { srLiveStop(); _srLive = null; } } catch (_) {} if (potg) { const q = bridge.getQueue && bridge.getQueue(); if (!flagOff('potg') && (!q || potgMapOk(q.mode, q.id) || srInhouse(q))) potg.startCollect(bridge.getGameId()); else console.log('[potg] 칼바람 맵이 아님 → 게임 중 수집 안 함', q.mode, q.id); } }   // 🎬 팟지 수집 시작   // 게임 시작 → 양쪽 패널 완전히 숨김(전투 중 정보 미노출, 새 폼 재설계 예정) · 좌측 내 정보 패널도 숨김(클라 창 사라지며 floatPanels가 잠깐 띄우는 레이스 차단) · applyRaise/floatPanels가 inGame return이라 재등장 없음
    else { srLiveStop(); setTimeout(tryInstallUpdate, 90000); hideOverlay(); userHid = false; latestPlayers = []; _lastRaise = null; evalRaise(); recGameEnded(); if (potg) potg.stopCollect(bridge.getGameId()).catch(() => {}); }   // 🎬 수집 올림   // 게임 종료 → 로비 층위 재적용 · 📼 「기록 저장 중」 시작
    broadcast('state', { inGame, label: inGame ? '게임 중' : '대기' });
    if (!inGame) { setTimeout(() => ratingUpdate(true), 90000);   // 🏅 판 끝 → 전적에 들어간 뒤 점수 다시
      _rawPlayers = []; setTimeout(() => { if (!inGame) borderlessOff(); }, 4000); }
  }
  broadcast('players', { players: latestPlayers });
}

// ══════════════════════════════════════════════════════════════════════════
// 📅 투데이 내전 — 데이터(today/)·팀짜기·경기 기록·투표·오늘 순위
// ══════════════════════════════════════════════════════════════════════════
// 하루 = 새벽 6시 기준(밤샘 내전이 자정을 넘겨도 같은 날로 묶임)
const DAY_START_HOUR = 6;
function dayKey(ts) {
  const d = new Date((ts || Date.now()) - DAY_START_HOUR * 3600 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const fbKeyOf = name => normName(name).replace(/\s+/g, '_').replace(/[.#$\[\]\/]/g, '_');   // Firebase 키 금지문자 제거
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();   // 인게임 이름↔등록 이름 느슨한 매칭용
function teamOf(s, name) {
  if (!s || !name) return null;
  const n = normName(name);
  if ((s.teamA || []).some(x => normName(x) === n)) return 'teamA';
  if ((s.teamB || []).some(x => normName(x) === n)) return 'teamB';
  return null;
}

// ── 🚪 방(v0.1.94 · 사장님: 방 만들기 = 만든 사람이 방장 · 방 목록에서 들어가기 · 공개/비공개(비밀번호) · 아무도 없으면 사라짐) ──────────
//   예전엔 대기실·판·방장이 서버 전체에 하나라 다른 무리가 앱을 깔면 같은 방에 섞였음(배포 위험 점검 3번)
//   today/roomList/{방} = { name, priv, pw(비공개 = sha256(방:비밀번호)), host(방장 이름), at(만든 시각), seen(방 사람 앱이 20초마다), by }
//   today/rooms/{방}/{session·lobby·host·normalLive·potgWait·potgRec·bridge} = 예전 today/ 아래 그 노드들 그대로(방마다)
//   방에 있는 사람 = presence.room · 기록(days)은 그대로 한곳 + roomName → 「오늘」 순위는 방 이름별(이름 없는 옛 기록은 모든 방에) · 프로필은 합침
//   📦 v0.1.110 방 단위 데이터(사장님: 다른 팀이 와도 섞이지 않고 서버가 사람 수 제곱으로 안 늘게):
//     · 방 사람 = rooms/{방}/members/{puuid}(방 스트림 안 → 그 방 사람만 받음) · 전역 presence는 쓰기만(아무도 실시간으로 안 받음 · 옛 앱 호환)
//     · 방 목록 스트림 = 방 밖(방 고르는 화면)일 때만 · 방장(방장이 40초 넘게 조용하면 남은 사람)이 roomList에 seen·n(인원)·mem(이름) 갱신
//     · 앱당 실시간 연결 1개(방 밖 = 방 목록 · 방 안 = 방) → 자리 기준 30 → 80
//     · 「오늘」 = 서버에서 방 이름으로 골라 받음(.indexOn roomName) + 같은 방 번호이거나, 이름만 같으면 지금 방 사람이 그 판에 있었을 때만(sameGroup)
//   ⚠️ 비공개 = 목록 자물쇠 + 앱의 비밀번호 확인까지(서버 읽기는 누구나 — 규칙 참고)
let room = null, roomListRaw = null, runSession = null, _autoHostAt = 0, _gcAt = 0;   // room = { id, name, priv, h }
const RP = () => `${CT}/rooms/${room ? room.id : '_none'}`;   // 방 밖이면 쓰지 않음(각 함수가 room 확인 · _none은 규칙상 쓰기 거절)
const roomGet = name => room ? getJson(`${FIREBASE_DB}/${CT}/rooms/${room.id}/${name}.json`) : Promise.resolve(null);
const ROOM_GONE_MS = 90000, ROOM_GRACE_MS = 120000;   // 방 사람 앱이 90초 넘게 소식 없으면 사라짐(업데이트로 다 같이 다시 켜는 30초는 버팀) · 막 만든 방은 2분 봐줌
const pwHash = (id, pw) => require('crypto').createHash('sha256').update(`${id}:${pw}`).digest('hex');
// 🚦 v0.1.96: 자리 — 무료 요금제 동시 연결 100개(앱당 실시간 연결 3개 = 약 33명 · 짧은 요청은 안 셈 · 실측) → 켤 때 자리부터 보고 꽉 찼으면 실시간 연결을 아예 안 엶
//   이미 들어와 있는 사람은 그대로(다시 확인 안 함) · 30초마다 다시 보고 자리 나면 들어감
//   세는 것 = today/conns/{기기} = 마지막 신호 시각(롤 로그인 안 한 앱도 연결은 쓰니 접속 표시 대신 기기 단위) · 기준 = config/connCap(기본 30 · 동시에 켜는 사람 여유)
const CONN_CAP = 80, CONN_MS = 20000, CONN_STALE_MS = 10 * 60 * 1000;   // v0.1.110: 앱당 실시간 연결 1개 → 80(동시에 켜는 여유 20)
let seatFull = null, _live = false, _connN = 0;   // seatFull = { n, cap } = 꽉 차서 기다리는 중
// 🧹 v0.1.247 오래된 기기 정리 = 평균 한 대만(예전 = 연결된 기기가 전부 5분마다 conns 전체를 받아 정리 → 기기 수 × 기기 수로 늘어남)
//   5분마다 「1 / 연결 기기 수」 확률로만 정리 · 기기 수 = 자리 확인·정리 때 센 값(서버 규칙·새 칸 없이) · 정리를 늦게 해도 자리 계산은 1분 안 신호만 세서 상관없음
const GC_EVERY = (!app.isPackaged && Number(process.env.TN_GC_EVERY)) || 15;   // 🧪 개발용 TN_GC_EVERY(신호 몇 번마다)
let _seatN = 1;
function connBeat() {
  fbSet(`${T}/conns/${config.deviceId}`, Date.now()).catch(() => {});
  if (++_connN % GC_EVERY) return;   // 5분마다
  if (Math.random() >= 1 / Math.max(1, _seatN)) return;   // 평균 한 대만
  getJson(`${FIREBASE_DB}/${T}/conns.json`).then(c => {
    const now = Date.now(); let on = 0, gone = 0;
    for (const [k, v] of Object.entries(c || {})) { if (now - v < ONLINE_MS) on++; if (!(now - v < CONN_STALE_MS)) { gone++; fbSet(`${T}/conns/${k}`, null).catch(() => {}); } }
    _seatN = Math.max(1, on);
    console.log(`[conns] 정리 · 연결 ${on}대 · 지움 ${gone}`);
  }).catch(() => {});
}
let _liveAt = 0;   // 🚀 v0.1.227 실시간 연결을 시작한 때 — SLOW_MS 넘게 방 목록을 못 받으면 「서버에 연결하지 못했습니다」(roomsView.slow)
const SLOW_MS = 12000;
// 💤 v0.1.246 대기 상태(사장님: 자동 실행으로 켜 둔 PC가 자리·전송량을 차지하지 않게) — 예전 = 켜자마자(트레이에만 있어도) 실시간 연결 + 20초마다 신호를 PC 끌 때까지
//   지금 = 서버가 필요할 때만 연결: 롤 클라 켜짐·롤 로그인(잠깐 끈 2분 포함)·게임 중·앱 창이 화면에 보임(홈·대기실 — 롤을 끈 채 창을 열어 두면 지금처럼 방 목록·접속 중이 보임)
//   필요 없는 상태(트레이에만 · 롤 꺼짐)가 10분 이어지면 연결을 끊고 자리(conns)·게스트 표시를 비움 · 방 안이었으면 방에서 나감 → 필요해지면 3초 안에 다시 자리 확인부터
//   꽉 차서 기다리는 것도 필요할 때만(예전 = 트레이 PC도 30초마다 하루 종일 다시 확인)
const IDLE_DROP_MS = (!app.isPackaged && Number(process.env.TN_IDLE_MS)) || 10 * 60 * 1000;   // 🧪 개발용 TN_IDLE_MS(시험할 때 짧게)
let _connIv = null, _guestIv = null, _idleSince = 0, _gateBusy = false, _gateNext = 0;
function liveWanted() {
  if (account || _away || inGame) return true;   // 롤 클라가 실제로 응답해 계정이 잡혔을 때만(lockfile만 남은 경우 = 롤이 비정상 종료한 PC · 연결됨/끊김을 되풀이 → 안 셈)
  return [overlayWin, leftWin, homeWin].some(w => { try { return w && !w.isDestroyed() && w.isVisible() && !w.isMinimized(); } catch (_) { return false; } });
}
function liveTick() {
  if (liveWanted()) { _idleSince = 0; if (!_live) seatGate(); return; }
  if (!_live) { if (seatFull) { seatFull = null; broadcastRooms(); } return; }   // 쉬는 중 = 자리 확인도 안 함
  if (!_idleSince) { _idleSince = Date.now(); return; }
  if (Date.now() - _idleSince >= IDLE_DROP_MS) stopLive().catch(e => console.log('[live] 쉬기 실패', e && e.message));
}
function startLive() {   // v0.1.110: 실시간 연결 1개 = 방 밖이면 방 목록 · 방 안이면 그 방(roomStreams가 바꿔 끼움)
  _live = true; _liveAt = Date.now(); _idleSince = 0;
  setTimeout(() => { try { broadcastRooms(); sendHome(); } catch (_) {} }, SLOW_MS + 300);
  roomStreams();
  clearInterval(_connIv); clearInterval(_guestIv);
  connBeat(); _connIv = setInterval(connBeat, CONN_MS);
  guestBeat(); _guestIv = setInterval(guestBeat, PRESENCE_MS);   // 👤 v0.1.127 롤 로그인 전 = 게스트 접속 표시
  noticeCheck().catch(() => {});
  if (gateWant()) gateRead(true).then(() => passPendFill()).then(() => memberCheck(true)).then(() => { broadcastRooms(); sendHome(); }).catch(() => {});   // 🛂🎟️ v0.1.298·300
  console.log('[live] 서버 연결 시작');
}
async function stopLive() {
  if (!_live) return;
  if (room) await roomLeave(false).catch(() => {});   // 트레이에만 · 롤 꺼짐으로 10분 = 방에서도 나감(접속 표시는 이미 사라진 상태)
  _live = false; _idleSince = 0;
  clearInterval(_connIv); clearInterval(_guestIv); _connIv = _guestIv = null;
  mirClose('roomList'); mirClose('room');
  guestBeat();   // _live = false → 게스트 접속 표시 지움
  fbSet(`${T}/conns/${config.deviceId}`, null).catch(() => {});   // 🚦 자리 반납
  console.log('[live] 롤·창 없이 10분 → 서버 연결 쉼(자리 반납)');
  broadcastRooms(); sendHome();
}
async function seatGate() {
  if (_live || _gateBusy || Date.now() < _gateNext) return;
  _gateBusy = true;
  try {
    const [c, capRaw] = await Promise.all([getJson(`${FIREBASE_DB}/${T}/conns.json`), getJson(`${FIREBASE_DB}/${T}/config/connCap.json`)]);
    if (_live) return;
    const cap = Number.isInteger(capRaw) && capRaw > 0 ? capRaw : CONN_CAP, now = Date.now();
    const n = Object.entries(c || {}).filter(([k, v]) => k !== config.deviceId && now - v < ONLINE_MS).length;   // 나는 빼고(업데이트로 다시 켠 건 내 자리 그대로)
    _seatN = n + 1;   // 🧹 정리 확률에 씀
    if (n >= cap) { seatFull = { n, cap }; _gateNext = Date.now() + 30000; broadcastRooms(); return; }   // 30초 뒤 다시(필요할 때만 · liveTick)
    seatFull = null; startLive(); broadcastRooms();
  } finally { _gateBusy = false; }
}
const notLiveErr = () => { seatGate(); return seatFull ? '지금은 자리가 꽉 찼습니다' : '서버에 연결하는 중입니다 · 잠시 뒤 다시 눌러 주세요'; };
function roomMembers(id) {
  const now = Date.now();
  return Object.entries(presenceRaw || {}).filter(([, p]) => p && p.room === id && p.name && now - (p.at || 0) < ONLINE_MS).map(([key, p]) => ({ key, name: roomNameOf(key, p.name, p.tag), icon: p.icon || null }));   // 🩹 v0.1.415 겹치는 이름 = 「이름#태그」
}
function roomsView() {
  const now = Date.now(), rooms = [];
  for (const [id, r] of Object.entries(roomListRaw || {})) {
    if (!r || !r.name) continue;
    const mine = !!(room && room.id === id);
    if (!mine && !r.tm && now - Math.max(r.seen || 0, r.at || 0) > ROOM_GONE_MS) continue;   // 사라지는 중(방 사람 앱이 90초 넘게 소식 없음) · 🏟️ 대회 경기 방은 비어 있어도 보임
    const mem = mine ? roomMembers(id).map(m => m.name) : String(r.mem || '').split('\n').filter(Boolean);   // 다른 방 = 방장이 적어 둔 인원·이름(v0.1.110)
    rooms.push({ id, name: r.name, priv: !!r.priv, host: r.host || null, n: mine ? mem.length : (Number(r.n) || mem.length), members: mem.slice(0, 10), at: r.at || 0, mine, tm: !!r.tm });
  }
  rooms.sort((a, b) => b.mine - a.mine || b.n - a.n || b.at - a.at);
  return { tn: tnBrief(), rooms, room: room ? { id: room.id, name: room.name, priv: room.priv } : null, me: config.myName || '', ready: !!(MIR.roomList && MIR.roomList.ready), slow: !room && _live && !(MIR.roomList && MIR.roomList.ready) && now - _liveAt > SLOW_MS, ban: banOn() ? { until: _ban.until, reason: _ban.reason, perm: _ban.until > 9e14 } : null, full: seatFull, pub: pubView(), gate: gateView(), comm: communityView() };
}
const broadcastRooms = () => broadcast('rooms', roomsView());
// ⚡ v0.1.95: 방 노드 스트림 7개(session·lobby·host·normalLive·potgWait·potgRec·eogStats) → **방 하나에 스트림 1개**(rooms/{방})
//   무료 요금제 동시 연결 100개 — 앱당 9개(약 11명) → 3개(접속 표시·방 목록·방 · 약 33명) · 받는 건 똑같이 바뀐 칸만
//   바뀐 칸 가르기 = 사본은 바뀐 길만 새 객체(mirSet)라 안 바뀐 칸은 같은 객체 → 이전과 === 비교 · 큰 점검 기록·5초 하트비트는 브릿지 FIXED_ROOT(방 밖)로
let _roomPrev = null;
const roomPart = (name, fetcher) => MIR.room && MIR.room.ready ? Promise.resolve(((MIR.room.data || {})[name]) || null) : fetcher();
function roomStreams() {   // 방 바뀜 → 방 스트림 다시(예전 방 데이터는 버림)
  mirClose('room'); _roomPrev = null;
  sessionData = null; lobbyRaw = null; presenceRaw = null; lastFormed = 0; normalLive = null; potgRecRaw = null; potgWaitRaw = null;
  if (room) mirClose('roomList');   // 📦 v0.1.110: 방 안에선 방 목록을 실시간으로 안 받음(방 고르는 화면에서만)
  else if (_live && !MIR.roomList) fbMirror('roomList', d => { roomListRaw = d || null; broadcastRooms(); roomRejoin(); });   // 🚪 방 목록
  onHostRec(null);
  try { bridge.setRoot(room ? `${RP()}/bridge` : null)   /* 🛡️ v0.1.293 방 밖 = 서버에 안 씀 */; } catch (_) {}   // 🏘️ RP() = 커뮤니티 칸 방
  broadcast('lobby', lobbyView()); broadcast('session', { session: null, myName: config.myName || '' });
  if (!room || !runSession) return;
  fbMirror('room', d => {
    if (!d && _roomPrev && Object.keys(_roomPrev).length && room) {   // 🛡️ v0.1.244 방이 통째로 지워짐(운영 보드 「방 지우기」) → 나감 + 안내 · 남아 있으면 방장 앱이 방 목록을 다시 만들어 버림
      const nm = room.name; _roomPrev = null; console.log('[room] 방이 지워짐 →', nm);
      roomLeave(false).then(() => broadcast('kicked', { room: nm, by: '운영자', gone: true })).catch(() => {}); return;
    }
    const first = !_roomPrev, p = _roomPrev || {}, c = d || {}; _roomPrev = c;
    if (p.lobby !== c.lobby) { lobbyRaw = c.lobby || null; broadcast('lobby', lobbyView()); if (!first) { chatDiff((p.lobby || {}).chat, (c.lobby || {}).chat); kickDiff((p.lobby || {}).kick, (c.lobby || {}).kick); pingDiff((p.lobby || {}).ping, (c.lobby || {}).ping); cpingDiff((p.lobby || {}).cping, (c.lobby || {}).cping); } }               // ⚡ 대기실(참가·방식·팀장)
    if (p.members !== c.members) { presenceRaw = c.members || null; broadcast('lobby', lobbyView()); broadcastRooms(); }   // 📦 v0.1.110: 방 사람(들어오고 나감)
    if (['session', 'host', 'normalLive', 'potgWait', 'potgRec'].some(k => p[k] !== c[k])) runSession();     // ⚡ 판·방장·팟지(일반 판·기다림·녹화 안내)
    if ((p.bridge && p.bridge.eogStats) !== (c.bridge && c.bridge.eogStats) && config.isHost) runHost();      // ⚡ 경기 종료 → 방장 앱이 바로 기록
  }, RP());
}
// 🔐 v0.1.243 보안 2단계 준비 — 서버 규칙이 「rooms/{방}/uids/{내 uid}가 있는 사람만 방 안에 쓰기」가 되면 이 칸이 다른 방 쓰기보다 먼저 있어야 함
//   롤 계정 로그인이면 uid = puuid · 표식을 먼저 받아(계정이 막 바뀐 때 익명 uid로 쓰지 않게) 씀 · 실패하면 방에 안 들어감(나중에 써도 다른 쓰기가 다 막힘)
async function roomUidPut(id) {
  if (!account) return { ok: true };
  await tokFor(`${CT}/rooms`).catch(() => null);
  const uid = uidFor(`${CT}/rooms`); if (!uid) return { ok: true };
  const k = id + '|' + account.puuid + '|' + uid; if (_roomUidKey === k) return { ok: true };
  const w = await fbSet(`${CT}/rooms/${id}/uids/${uid}`, account.puuid).catch(() => null);
  if (!w || !w.ok) { console.log('[room] 방 기기 칸 못 씀', w && w.status); return { ok: false, err: '롤 계정 확인이 안 돼서 방에 못 들어갔습니다 · 잠시 뒤 다시 해 주세요' }; }
  _roomUidKey = k; return { ok: true };
}
async function roomJoin(id, pw, hash, rejoin) {   // rejoin = 앱을 다시 켜서 있던 방으로(들어온 순서 그대로 둠)
  if (!account) return { ok: false, err: '롤에 로그인하면 방에 들어갈 수 있습니다' };
  if (banOn()) return { ok: false, err: '이용이 정지된 계정입니다' };   // 🚫 v0.1.244
  if (!pubOk()) return { ok: false, err: PUB_ERR, needPub: true };   // 🔒 v0.1.253
  if (!_live) return { ok: false, err: notLiveErr() };
  { const g = await gateNeed(); if (g) return { ok: false, err: g, needGate: true }; }   // 🛂 v0.1.298 가입 승인
  const r = (roomListRaw || {})[id] || await getJson(`${FIREBASE_DB}/${CT}/roomList/${id}.json`);
  if (!r || !r.name) return { ok: false, err: '없어진 방입니다' };
  let h = null;
  if (r.priv) {
    h = hash || (pw ? pwHash(id, String(pw).trim()) : null);
    if (h !== r.pw) return { ok: false, needPw: true, err: pw || hash ? '비밀번호가 틀렸습니다' : '비밀번호를 넣어주세요' };
  }
  if (room && room.id === id) return { ok: true };
  if (room) await roomLeave(true);
  { const u = await roomUidPut(id); if (!u.ok) return u; }   // 🔐 v0.1.243 맨 먼저
  room = { id, name: r.name, priv: !!r.priv, h };
  config.lastRoom = { id, h }; saveConfig();
  fbSet(`${CT}/rooms/${id}/lobby/kick/${account.puuid}`, null).catch(() => {});   // 🚪 v0.1.217 예전에 내보내졌던 표시는 지움(내가 다시 들어온 것)
  { const op = `${CT}/rooms/${id}/lobby/order/${account.puuid}`, ts = { '.sv': 'timestamp' };   // 🪑 v0.1.275 들어온 순서(자리) · 다시 켜서 돌아온 거면 예전 자리 그대로
    (rejoin ? fbPutIfAbsent(op, ts) : fbSet(op, ts)).catch(() => {}); }
  roomStreams();
  await beatPresence();
  broadcastRooms(); if (runSession) runSession();
  return { ok: true };
}
// 🚪 v0.1.217 방장 강퇴(사장님: 롤 대기방에서 나간 뒤 앱을 안 끈 사람도 내보낼 수 있게) — rooms/{방}/lobby/kick/{puuid} = {at, by}
//   내보내진 사람 앱(v0.1.217+)이 방 스트림에서 내 칸이 새로 생긴 걸 보고 스스로 방을 나감 + 안내 · 다시 들어오는 건 자유(들어올 때 그 칸을 지움)
//   방장이 롤 로비에 있고 그 사람이 롤 로비에도 있으면 롤 로비에서도 내보냄 · ⚠️ v0.1.216 이하 앱은 표시를 못 읽어 안 나가짐(자동 업데이트)
async function lobbyKick(key) {
  if (!config.isHost || !room || !account) return { ok: false, err: '방장만 내보낼 수 있습니다' };
  if (!/^[0-9a-f-]{30,}$/i.test(String(key || '')) || key === account.puuid) return { ok: false, err: '내보낼 수 없는 사람입니다' };
  const w = await fbSet(`${RP()}/lobby/kick/${key}`, { at: Date.now(), by: account.gameName || '방장' });
  if (!w.ok) return { ok: false, err: '내보내지 못했습니다' };
  fbSet(`${RP()}/lobby/join/${key}`, null).catch(() => {});
  fbSet(`${RP()}/lobby/order/${key}`, null).catch(() => {});   // 🪑 다시 들어오면 맨 뒤
  let lol = false;
  if (bridge && bridge.lcuRaw && !inGame && lobbyPhase === 'Lobby' && lobbyCustom === true) {
    const cur = await lolCurLobby().catch(() => null);
    if (cur && cur.custom && cur.ids.includes(key)) {
      let sid = _lolSid.get(key);
      if (!sid) { const s = await bridge.lcuRaw('GET', `/lol-summoner/v2/summoners/puuid/${key}`).catch(() => null); sid = lolOk(s) && s.data && Number(s.data.summonerId) || 0; if (sid) _lolSid.set(key, sid); }
      if (sid) { const r = await bridge.lcuRaw('POST', `/lol-lobby/v2/lobby/members/${sid}/kick`).catch(() => null); lol = lolOk(r); console.log('[lol] 롤 로비에서도 내보냄', r && r.status); }
    }
  }
  console.log('[room] 내보냄', key.slice(0, 8), lol ? '· 롤 로비에서도' : '');
  return { ok: true, lol };
}
function kickDiff(prev, cur) {
  if (!room || !account) return;
  const me = account.puuid, a = (prev || {})[me], b = (cur || {})[me];
  if (!b || (a && a.at === b.at)) return;
  if (config.isHost && !b.admin) return;   // 🛡️ v0.1.244 운영 보드가 내보내면(admin) 방장이어도 나감
  const nm = room.name, by = b.by || '방장';
  fbSet(`${RP()}/lobby/kick/${me}`, null).catch(() => {});
  console.log('[room] 방장이 내보냄 →', nm);
  roomLeave(false).then(() => broadcast('kicked', { room: nm, by, admin: !!b.admin })).catch(() => {});
}
async function roomCreate(name, priv, pw, ser) {   // 🏆 ser = 시리즈 {bo 3|5, a, b} — v0.1.289 방 만들기 선택지는 v0.1.290에서 뺌(사장님: 굳이 · 대회 경기에서만) · 인자는 남김
  if (!account) return { ok: false, err: '롤에 로그인하면 방을 만들 수 있습니다' };
  if (banOn()) return { ok: false, err: '이용이 정지된 계정입니다' };   // 🚫 v0.1.244
  if (!pubOk()) return { ok: false, err: PUB_ERR, needPub: true };   // 🔒 v0.1.253
  if (!_live) return { ok: false, err: notLiveErr() };
  { const g = await gateNeed(); if (g) return { ok: false, err: g, needGate: true }; }   // 🛂 v0.1.298 가입 승인
  const nm = normName(String(name || '')).slice(0, 20) || `${account.gameName}의 방`, p = String(pw || '').trim();
  if (priv && !p) return { ok: false, err: '비밀번호를 정해주세요' };
  const id = 'r' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6), now = Date.now();
  const meta = { name: nm, priv: !!priv, pw: priv ? pwHash(id, p) : null, host: account.gameName, at: now, seen: now, by: account.gameName };
  const w = await fbSet(`${CT}/roomList/${id}`, meta); if (!w.ok) return w;
  { const u = await roomUidPut(id); if (!u.ok) { fbSet(`${CT}/roomList/${id}`, null).catch(() => {}); return u; } }   // 🔐 v0.1.243 방장 칸보다 먼저
  await fbSet(`${CT}/rooms/${id}/host`, { puuid: account.puuid, name: account.gameName, at: now });   // 👑 만든 사람 = 방장(방 스트림이 받아 자동으로 방장이 됨)
  { const c = serCfg(ser); if (c.bo > 1) await fbSet(`${CT}/rooms/${id}/lobby/series`, c).catch(() => {}); }   // 🏆 시리즈 방 = 대기실 칸(서버 규칙 변경 없음)
  roomListRaw = Object.assign({}, roomListRaw, { [id]: meta });
  return roomJoin(id, null, meta.pw);
}
async function roomLeave(quiet) {
  if (!room) return { ok: true };
  const id = room.id;
  const rest = roomMembers(id).filter(m => !account || m.key !== account.puuid);
  // 🚪 v0.1.271 혼자 있던 방에서 나가면 방을 바로 닫음(사장님: 방이 사라질 때까지 90초 동안 방 목록에 방장·사람이 있는 것처럼 보였음)
  //   순서 = 방 목록 칸 지우기(방 사람이라 허용) → 방 데이터 통째(목록에 없는 방이라 허용) · 실패하면 예전처럼 내 칸만 지우고 90초 뒤 정리에 맡김
  //   ⚠️ 먼저 방을 비우고(room = null) 잠깐 기다림 — 20초마다 도는 「방 살아 있음」(beatPresence → roomList seen·n·mem) 쓰기가 이미 나가 있으면
  //      지운 방 목록 칸을 다시 만들어 버리고, 그러면 방 데이터 통째 지우기도 규칙에 막힘(실제 시험에서 생김)
  let closed = false;
  if (String(id).startsWith(TM_PRE) && !_tmAuto && _tmUser) _tmLeft[id] = Date.now();   // 🏟️ 직접 나간 대회 방(v0.1.362 = 나가기·다른 방 고르기만 · 방이 닫힘·롤 꺼짐으로 나간 건 빼고)
  if (!rest.length && account && !String(id).startsWith(TM_PRE)) {   // 🏟️ 대회 경기 방은 비어도 남김(경기가 끝날 때까지 · 운영진이 닫음)
    if (config.isHost) await releaseHost().catch(() => {});
    room = null; config.lastRoom = null; saveConfig(); _roomUidKey = null; _dcRoomKey = null;
    await new Promise(r => setTimeout(r, 1500));
    const ok = await fbSet(`${CT}/roomList/${id}`, null).catch(() => null);
    if (ok && ok.ok) {
      roomListRaw = Object.assign({}, roomListRaw); delete roomListRaw[id];
      const g = await fbSet(`${CT}/rooms/${id}`, null).catch(() => null);
      closed = !!(g && g.ok);
      console.log('[room] 혼자 나감 → 방 닫음', id, closed ? '' : '(방 데이터는 정리에 맡김)');
      if (closed) { roomStreams(); await beatPresence(); broadcastRooms(); if (!quiet) try { showMainPanel(); } catch (_) {} return { ok: true, closed: true }; }
    }
  }
  const next = hostNext(rest), wasHost = !!config.isHost;   // 🩹 v0.1.411 대회 경기 방 = 등록 선수 먼저
  if (wasHost) {   // 👑 남은 사람에게 넘김(없으면 비움)
    if (next) await handHost(next.key).catch(() => {}); else await releaseHost().catch(() => {});
  }
  if ((rest.length || String(id).startsWith(TM_PRE)) && account) {   // 🩹 v0.1.373 대회 경기 방은 비어도 남으니 마지막 사람이 나가도 인원 0으로(예전 = 「방에 1명」이 그대로 남음) · 🚪 v0.1.271 방 목록의 인원·이름·방장을 바로 고침(남은 사람 앱이 20초 뒤 다시 쓸 때까지 내가 남아 보이던 것)
    const mem = rest.map(m => m.name);
    await fbUpdate(`${CT}/roomList/${id}`, Object.assign({ n: mem.length, mem: mem.slice(0, 10).join('\n').slice(0, 400) }, wasHost && next ? { host: next.name } : {})).catch(() => {});
  }
  const uid = uidFor(`${CT}/rooms`), dels = account ? ['lobby/join', 'lobby/order', 'lobby/chat', 'lobby/ping', 'lobby/cping', 'members', 'dc'].map(k => fbSet(`${CT}/rooms/${id}/${k}/${account.puuid}`, null).catch(() => {})) : [];   // 💬 내 한마디·📍 핑·📦 방 사람 칸·디스코드 사본
  room = null; config.lastRoom = null; saveConfig(); _roomUidKey = null; _dcRoomKey = null;   // 먼저 방을 비움(지우는 사이 접속 신호가 방 사람 칸을 다시 쓰지 않게)
  await Promise.all(dels);
  if (uid) fbSet(`${CT}/rooms/${id}/uids/${uid}`, null).catch(() => {});   // 🔐 v0.1.236 · v0.1.243 = 다른 칸을 다 지운 뒤에(먼저 지우면 2단계 규칙에서 나머지가 막힘)
  roomStreams();
  await beatPresence();
  broadcastRooms();
  if (!quiet) try { showMainPanel(); } catch (_) {}
  return { ok: true };
}
// 🩹 v0.1.411 방장을 이어받을 사람 — 보통 방 = 계정 번호순 첫째(예전 그대로)
//   대회 경기 방 = 정해진 방장 → 1팀 등록 선수(팀장 → 선수 → 후보) → 2팀 등록 선수 → 그 밖(관전·운영진)
//   (예전 = 정해진 방장이 없으면 방 사람 전체에서 계정 번호순 → 관전자·운영진이 방장 = 롤 로비 주인이 되고, 팀·관전 명단에 없어 롤 로비 팀 칸에 그대로 앉을 수 있었음)
const tmOnRoster = (x, k) => ['a', 'b'].some(sd => !!(((x.t.teams[x.m[sd]] || {}).mem || {})[k]));
function hostNext(mems) {
  const list = (mems || []).slice().sort((a, b) => a.key.localeCompare(b.key)); if (!list.length) return null;
  const x = tmMatch(); if (!x) return list[0];
  const tw = tmHostWant();
  const rank = k => { if (k === tw) return 0; const sd = ['a', 'b'].findIndex(q => !!(((x.t.teams[x.m[q]] || {}).mem || {})[k])); if (sd < 0) return 9; return 1 + sd * 3 + (TN_ROLE[(x.t.teams[x.m[sd ? 'b' : 'a']].mem[k] || {}).r || ''] ?? 1); };
  return list.map(m => [rank(m.key), m]).sort((p, q) => p[0] - q[0] || p[1].key.localeCompare(q[1].key))[0][1];
}
function roomAutoHost() {   // 👑 방장이 없거나 1분 넘게 응답 없으면 → 방에 남은 사람 중 첫째(계정 번호순)가 자동으로 이어받음(사장님: 방장이 나가면 남은 사람에게)
  if (!room || !account || config.isHost || (hostRec && hostAlive(hostRec)) || Date.now() - _autoHostAt < 10000) return;
  const tw = tmHostWant(), first = hostNext(roomMembers(room.id));   // 🏟️ 대회 경기 방 = 정해진 방장(운영진 지정 · 1팀 팀장) → 등록 선수 먼저(hostNext)
  if (first && first.key === account.puuid) {
    _autoHostAt = Date.now();
    const prev = _lastHost && _lastHost.puuid !== account.puuid ? _lastHost : null;
    claimHost().then(r => { if (r && r.ok) hostNotice(tw && tw === account.puuid ? { why: 'tm' } : { why: 'auto', from: prev ? prev.name : null, fromKey: prev ? prev.puuid : null }); }).catch(() => {});   // 🏟️ 대회 경기 방장(정해진 사람) = 다른 안내
  }
}
async function roomGc() {   // 🧹 아무도 없는 방 지우기(아무 앱이나 · 30초마다)
  if (Date.now() - _gcAt < 30000 || !(MIR.roomList && MIR.roomList.ready) || !account) return;   // 🔐 v0.1.243 게스트는 지울 권한 없음   // 📦 v0.1.110: 방 목록을 보는 앱(방 밖)만
  _gcAt = Date.now();
  for (const [id, r] of Object.entries(roomListRaw || {})) {
    if (room && room.id === id) continue;
    if (r && r.tm) continue;   // 🏟️ 대회 경기 방 = 운영진만 지움
    if (r && r.name && Date.now() - Math.max(r.seen || 0, r.at || 0) < ROOM_GONE_MS) continue;   // 방 사람 앱이 90초 안에 소식 있으면 둠
    await fbSet(`${CT}/roomList/${id}`, null).catch(() => {});
    await fbSet(`${CT}/rooms/${id}`, null).catch(() => {});
  }
  if (Date.now() - _orphanAt < 300000) return;   // 🛡️ v0.1.97: 방 목록에 없는 방 데이터(목록 밖에 만든 쓰레기 등) 5분마다 정리
  _orphanAt = Date.now();
  const all = await getJson(`${FIREBASE_DB}/${CT}/rooms.json?shallow=true`).catch(() => null);
  for (const id of Object.keys(all || {})) {
    if ((roomListRaw || {})[id] || (room && room.id === id)) continue;
    if (await getJson(`${FIREBASE_DB}/${CT}/roomList/${id}.json`).catch(() => 1) !== null) continue;   // 막 만든 방(목록 스트림이 아직 안 옴)은 서버에서 한 번 더 확인
    await fbSet(`${CT}/rooms/${id}`, null).catch(() => {});
  }
}
let _orphanAt = Date.now();
function roomRejoin() {   // 앱을 다시 켜면(업데이트 등) 있던 방으로 — 그 방이 아직 있으면
  const L = config.lastRoom;
  if (room || !account || banOn() || !L || !L.id || !(MIR.roomList && MIR.roomList.ready)) return;
  const r = (roomListRaw || {})[L.id];
  if (!r || !r.name) { config.lastRoom = null; saveConfig(); return; }
  roomJoin(L.id, null, L.h, true).then(x => { if (!x.ok && !x.needPub && !x.needGate) { config.lastRoom = null; saveConfig(); } }).catch(() => {});   // 🔒 v0.1.263 동의 전이라 막힌 건 기억해 둠 → 동의하면 그 방으로(pubSet)
}
const fetchSession   = () => roomGet('session');
const fetchLobby     = () => roomGet('lobby');
const fetchEog       = () => roomGet('bridge/eogStats');
const fetchPresence  = () => room ? roomGet('members') : Promise.resolve(null);   // 👤 v0.1.110: 이 방 사람(rooms/{방}/members · 예전 = 전역 presence 전체)
// 📦 그날 기록 중 이 방 것만 — 서버에서 방 이름으로 골라 받음(.indexOn roomName · 방 생기기 전 날은 통째) · 이름만 같은 다른 모임은 sameGroup으로 거름
const ROOMS_SINCE = '2026-11-02';
async function fetchDayRoom(kind, day) {
  const base = `${FIREBASE_DB}/${CT}/days/${day}/${kind}.json`;
  if (!room || day < ROOMS_SINCE) return getJson(base);
  const r = await getJson(`${base}?orderBy=${encodeURIComponent('"roomName"')}&equalTo=${encodeURIComponent(JSON.stringify(room.name))}`);
  return r && r.error ? getJson(base) : r;   // 서버 규칙에 색인이 없으면(옛 규칙) 통째
}
const fetchDay = day => fetchDayRoom('matches', day);
function sameGroup(m) {   // 이 방 기록인가(방 밖이면 전부 · 방 생기기 전 이름 없는 옛 기록은 모든 방에)
  if (!room || !m || !m.roomName) return true;
  if (m.roomId === room.id) return true;
  if (m.roomName !== room.name) return false;
  // 이름만 같은 다른 방(방을 다시 만들었거나 · 이름이 같은 다른 모임) → 지금 이 방 사람(나 포함)이 그 판에 있었으면 같은 모임
  const mine = new Set(Object.keys(presenceRaw || {}).concat(account ? [account.puuid] : []));
  for (const p of Object.values(m.ids || {}).concat((m.stats || []).map(x => x && x.puuid))) if (p && mine.has(p)) return true;
  return false;
}

// ── 👤 라이엇 계정 = 나 (롤 클라에 로그인된 계정으로 자동 입장 · 사이트 닉네임 안 씀) ──
// 표시 이름 = 라이엇 게임 이름. 저장 키 = puuid(계정 고유 ID·닉변해도 유지).
// 친구가 같은 PC에서 자기 계정으로 바꿔 로그인하면 브릿지가 감지 → 자동 전환(방장은 해제).
let account = null;   // { puuid, gameName, tagLine }
const PRESENCE_MS = 20000, ONLINE_MS = 60000;
let _rlSent = { sig: '', at: 0 }, _memSent = { room: null, sig: '', full: 0 };   // 📉 v0.1.321 방 안 내 칸에 마지막으로 통째로 쓴 것   // 📉 v0.1.320 방 목록에 마지막으로 보낸 것(바뀔 때만 통째)
let _presenceTimer = null;
// 🔐 v0.1.236 보안 1단계(사장님: 모르는 사람에게 베타로 보여 주려면 보안·개인정보부터) — 무료 요금제라 서버 코드가 없고 라이엇 로그인 인증도 없어서
//   서버가 「이 사람이 정말 그 롤 계정 주인인지」 확인할 수 없음 → 기기(익명 로그인 uid)를 계정에 등록해 두고(2단계에서 등록된 기기만 자기 칸을 쓰게 잠금)
//   ① today/owners/{puuid}/{uid} = 등록 시각 — 지금은 자기 기기만 추가(친구들이 쓰는 PC가 다 등록되게 · 잠그기 전) ② 방에 들어온 기기 rooms/{방}/uids/{uid} = puuid(2단계 = 그 방 기기만 방 안에 쓰기)
//   ③ 디스코드 번호 사본 rooms/{방}/dc/{puuid} — 방장 봇이 음성 채널로 옮길 때 필요한 건 같은 방 사람뿐 → 2단계에서 전체 today/discord 읽기를 막아도 됨
let _ownKey = null, _roomUidKey = null, _dcMine = null, _dcRoomKey = null;
// 🚫 v0.1.244 운영 정지 — 운영 보드(docs/admin)가 today/bans/{puuid} = {until, reason, at}를 씀 · 서버 규칙이 그 계정의 쓰기·방 읽기를 막음(기간이 지나면 서버 시각으로 저절로 풀림)
//   앱은 내 정지 칸을 1분마다 읽어 안내(사유·풀리는 시각) + 방에서 나감 + 방 들어가기·만들기 막음 · 롤 계정 로그인 표식이어야 읽힘(익명이면 못 읽음 = 안내 없음 · 쓰기는 어차피 게스트처럼 막힘)
let _ban = null, _banKey = '';
const banOn = () => !!(_ban && _ban.until > Date.now());
// 💬 v0.1.245 채팅 금지(today/mutes/{puuid} · 한마디·이모티콘·핑만 막음 · 서버 규칙도 막음) · ⚠️ 경고(today/warns/{puuid}/{키} · 처음 볼 때 한 번 안내)
let _mute = null, _warnShown = 0;
const muteOn = () => !!(_mute && _mute.until > Date.now());
const untilTxt = ms => { if (ms > 9e14) return '기간 없이'; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}까지`; };
async function modExtra(a) {
  const [mu, wa] = await Promise.all([getJson(`${FIREBASE_DB}/${CT}/mutes/${a.puuid}.json`).catch(() => null), getJson(`${FIREBASE_DB}/${CT}/warns/${a.puuid}.json`).catch(() => null)]);
  if (a !== account) return;
  const nm = mu && typeof mu === 'object' && Number(mu.until) > Date.now() ? { until: Number(mu.until), reason: String(mu.reason || '').slice(0, 200) } : null;
  if (JSON.stringify(nm) !== JSON.stringify(_mute)) { _mute = nm; console.log('[mod] 채팅 금지', nm ? untilTxt(nm.until) : '풀림'); broadcast('lobby', lobbyView()); }
  const ws = wa && typeof wa === 'object' ? Object.values(wa).filter(w => w && Number(w.at) > 0).sort((x, y) => y.at - x.at) : [];
  const w = ws[0];
  if (w && w.at > (config.warnSeen || 0) && w.at !== _warnShown && overlayWin && !overlayWin.isDestroyed()) { _warnShown = w.at; try { overlayWin.webContents.send('mod-warn', { at: w.at, reason: String(w.reason || '').slice(0, 200), n: ws.length }); } catch (_) {} }
}
ipcMain.handle('warn-seen', (_e, at) => { if (Number(at) > (config.warnSeen || 0)) { config.warnSeen = Number(at); saveConfig(); } return { ok: true }; });
// 📢 v0.1.245 공지(today/notice · 운영 보드에서 씀 · 누구나 읽음) — 1분마다 · 닫으면 그 공지는 다시 안 띄움(config.noticeSeen)
let _notice = null;
async function noticeCheck() {
  if (!_live) return;   // 💤 v0.1.246 쉬는 중엔 안 읽음(연결을 다시 시작할 때 바로 한 번)
  const x =await getJson(`${FIREBASE_DB}/${CT}/notice.json`).catch(() => undefined);
  if (x === undefined) return;
  const n = x && typeof x === 'object' && x.id && x.text && Number(x.until) > Date.now() && x.id !== config.noticeSeen ? { id: String(x.id), text: String(x.text).slice(0, 200), lv: x.lv === 'warn' ? 'warn' : 'info', until: Number(x.until) } : null;
  if (JSON.stringify(n) === JSON.stringify(_notice)) return;
  _notice = n; noticeSend();
}
// 📢 v0.1.408 가로줄에 공지가 떠 있는 동안은 왼쪽·오른쪽 창 NOTICE 띠를 숨김(사장님: 같은 공지가 두 군데 겹침) · 가로줄이 들어가면 띠로
let _ntBarOn = false;
const noticeOut = () => _notice ? (_ntBarOn ? Object.assign({ bar: true }, _notice) : _notice) : null;
function noticeSend() { const n = noticeOut(); for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) try { w.webContents.send('notice', n); } catch (_) {} }
function ntBarSet(on) { if (_ntBarOn === on) return; _ntBarOn = on; noticeSend(); }
ipcMain.handle('notice-get', () => noticeOut());
ipcMain.handle('notice-dismiss', (_e, id) => { if (id) { config.noticeSeen = String(id); saveConfig(); } _notice = null; for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) try { w.webContents.send('notice', null); } catch (_) {} return { ok: true }; });
setTimeout(() => noticeCheck().catch(() => {}), 6000); setInterval(() => noticeCheck().catch(() => {}), 60000);
async function banCheck() {
  const a = account;
  let b = null;
  if (a) for (const root of community ? [T, CT] : [T]) { if (b) break; const x = await getJson(`${FIREBASE_DB}/${root}/bans/${a.puuid}.json`).catch(() => null); if (x && typeof x === 'object' && Number(x.until) > Date.now()) b = { until: Number(x.until), reason: String(x.reason || '').slice(0, 200), at: Number(x.at) || 0 }; modExtra(a).catch(() => {}); }
  if (a !== account) return;
  const k = b ? JSON.stringify(b) : ''; if (k === _banKey) return;
  _banKey = k; _ban = b;
  console.log('[ban]', b ? `정지됨 · ${new Date(b.until).toLocaleString()}까지` : '정지 풀림');
  if (b) { if (room) await roomLeave(true).catch(() => {}); if (a) fbSet(`${CT}/presence/${a.puuid}`, null).catch(() => {}); }
  broadcastRooms(); sendHome();
}
setInterval(() => { banCheck().catch(() => {}); if (_ban && !banOn()) banCheck().catch(() => {}); }, 60000);
function privacyTick() {
  const uid = fbUid(); if (!uid || !account) return;
  const ok = account.puuid + '|' + uid;
  if (_ownKey !== ok) { _ownKey = ok; fbSet(`${T}/owners/${account.puuid}/${uid}`, Date.now()).then(w => { if (!w || !w.ok) _ownKey = null; }).catch(() => { _ownKey = null; }); }
  if (!room) return;
  const ru = uidFor(RP()); if (!ru) return;
  const rk = room.id + '|' + account.puuid + '|' + ru;
  if (_roomUidKey !== rk) { _roomUidKey = rk; fbSet(`${RP()}/uids/${ru}`, account.puuid).then(w => { if (!w || !w.ok) _roomUidKey = null; }).catch(() => { _roomUidKey = null; }); }
  dcRoomCopy();
}
function dcRoomCopy() {
  if (!room || !account || !_dcMine) return;
  const k = room.id + '|' + JSON.stringify(_dcMine); if (k === _dcRoomKey) return; _dcRoomKey = k;
  fbSet(`${RP()}/dc/${account.puuid}`, _dcMine).then(w => { if (!w || !w.ok) _dcRoomKey = null; }).catch(() => { _dcRoomKey = null; });
}
// 🟢 v0.1.353 접속 중(전용 서버) — 내 칸 쓰기 · 홈 화면용 목록
const LIVE_EVERY = 3 * 60e3, LIVE_STALE = 6 * 60e3 + 30e3;
const liveSrv = () => community ? community.id : '_base';
let _liveSent = { path: null, sig: '', at: 0 }, _liveMir = null, _liveMirSrv = null;
function liveBeat() {
  const path = account && !banOn() && PUUID_RE.test(account.puuid || '') ? `on/${liveSrv()}/${account.puuid}` : null;
  if (_liveSent.path && _liveSent.path !== path) { fbSet(_liveSent.path, null).catch(() => {}); _liveSent = { path: null, sig: '', at: 0 }; }   // 계정이 바뀜·정지·롤 꺼짐 = 내 칸 지움
  if (!path) return;
  const v = { n: String(account.gameName || '').slice(0, 30), t: String(account.tagLine || '').slice(0, 10) || null, r: room ? String(room.name || '방').slice(0, 30) : null, g: inGame ? true : null, s: inGame && room && _spec ? _spec : null };   // 👁️ v0.1.386 s = 내 게임 관전 정보(사용자 설정 게임만)
  const sig = JSON.stringify(v), now = Date.now();
  if (sig === _liveSent.sig && now - _liveSent.at < LIVE_EVERY) return;
  _liveSent = { path, sig, at: now };
  fbSet(path, Object.assign(v, { at: now })).then(w => { if (!w || !w.ok) _liveSent.sig = ''; }).catch(() => { _liveSent.sig = ''; });
}
function liveWatch() {   // 홈 화면(home 모드)이 떠 있는 동안만 이 서버 칸을 실시간으로 받음
  const want = _homeOn && _homeMode === 'home' && account ? liveSrv() : null;
  if (want === _liveMirSrv) return;
  if (_liveMir && _liveMir.stream) try { _liveMir.stream.close(); } catch (_) {}
  _liveMir = null; _liveMirSrv = want;
  if (want) _liveMir = fbMirror('live', () => sendHome(), `on/${want}`);
}
function liveList() {   // 나 → 이름순 · 6분 넘은 칸 빼고 · 80명까지
  const now = Date.now(), out = [], myKey = account ? account.puuid : null;
  for (const [k, p] of Object.entries((_liveMir && _liveMir.data) || {})) {
    if (!p || !p.n || !(now - (p.at || 0) < LIVE_STALE) || k === myKey) continue;
    out.push({ name: p.n, tag: p.t || '', room: p.r || null, game: !!p.g, me: false, key: k, spec: specOk(p) });
  }
  out.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
  if (account) out.unshift({ name: account.gameName, tag: account.tagLine || '', room: room ? room.name : null, game: !!inGame, me: true });
  return { on: !!_liveMir, ready: !!(_liveMir && _liveMir.ready), list: out.slice(0, 80) };
}
// 👁️ v0.1.386 관전하기(사장님: 「관전하기를 하나 만들어 줘」) — 롤 공식 = 게임 중 관전은 친구 목록 「게임 관전하기」뿐(친구 필요 · 챔피언 선택 시작 2분 30초 뒤부터)
//   롤 클라이언트 친구 관전(rcp-fe-lol-social)이 보내는 요청 그대로 = POST /lol-spectator/v1/spectate/launch {dropInSpectateGameId 이름, gameQueueType, allowObserveMode, puuid, spectatorKey}
//   spectatorKey는 게임 중인 본인 채팅 상태(/lol-chat/v1/me lol.spectatorKey)에만 있음 → 게임 중인 앱이 접속 중 서버 내 칸 s = {k, q, o}로 올림(방 안 · 사용자 설정 게임만)
//   보는 쪽 = 접속 중 서버에서 그 사람(또는 그 방 이름) 칸을 읽어 같은 요청 · 먼저 GET /lol-spectator/v3/buddy/can-spectate/{puuid}/{key}(롤 화면도 이걸로 버튼을 켬)
//   ⚠️ 친구가 아닌 사람의 게임이 열리는지는 사람 2명 실기 전(우리 롤 로비 = spectatorPolicy AllAllowed)
const SPEC_Q = new Set([3100, 3110, 3120, 3130, 3270]);
let _spec = null, _specAt = 0;
const specOk = p => !!(p && p.g && p.s && p.s.k && p.s.o !== 'NONE');
async function specTick() {
  if (!inGame || !room || !account || !bridge || !bridge.lcuRaw) { _spec = null; return; }
  if (_spec || Date.now() - _specAt < 15000) return;
  _specAt = Date.now();
  const r = await bridge.lcuRaw('GET', '/lol-chat/v1/me').catch(() => null);
  const l = r && r.data && r.data.lol; if (!l || !inGame) return;
  const k = String(l.spectatorKey || ''), q = Number(l.queueId) || 0;
  if (!k || k.length > 400 || !(SPEC_Q.has(q) || ['NONE', 'PRACTICE_GAME'].includes(l.gameQueueType))) return;
  _spec = { k, q: String(l.gameQueueType || '').slice(0, 40), o: String(l.isObservable || '').slice(0, 20) };
  console.log('[spectate] 내 게임 관전 정보 올림', q, _spec.o);
  liveBeat();
}
function liveSpecRooms() {   // 홈 방 카드 「관전」 = 그 방 이름으로 게임 중인 사람이 관전 정보를 올렸을 때
  const now = Date.now(), set = new Set();
  for (const p of Object.values((_liveMir && _liveMir.data) || {})) if (specOk(p) && p.r && now - (p.at || 0) < LIVE_STALE) set.add(p.r);
  return set;
}
async function spectateGo(a) {
  a = a || {};
  if (!account || !bridge || !bridge.lcuRaw) return { ok: false, err: '롤 클라이언트에 로그인해 주세요' };
  if (inGame) return { ok: false, err: '게임 중에는 관전할 수 없습니다' };
  if (['Matchmaking', 'ReadyCheck', 'ChampSelect', 'GameStart', 'InProgress', 'Reconnect'].includes(lobbyPhase)) return { ok: false, err: '큐를 잡는 중이나 챔피언 선택 중에는 관전할 수 없습니다' };
  const p = `on/${liveSrv()}`, tok = await tokFor(p).catch(() => null);
  const all = await getJsonRaw(withAuth(`${LIVE.url}/${p}.json`, tok)).catch(() => null) || {};
  const now = Date.now(), rn = a.room ? String(a.room).slice(0, 30) : a.mine && room ? String(room.name || '방').slice(0, 30) : null;
  const cands = Object.entries(all && typeof all === 'object' ? all : {}).filter(([k, v]) => PUUID_RE.test(k) && k !== account.puuid && specOk(v) && now - (v.at || 0) < LIVE_STALE
    && (a.key ? k === a.key : rn ? v.r === rn : false));
  if (!cands.length) return { ok: false, err: '관전할 게임을 아직 찾지 못했습니다 · 챔피언 선택 시작 2분 30초쯤 뒤부터 됩니다(게임 중인 사람 앱이 0.1.386 이상이어야 함)' };
  let last = '';
  for (const [k, v] of cands.slice(0, 3)) {
    const c = await bridge.lcuRaw('GET', `/lol-spectator/v3/buddy/can-spectate/${k}/${encodeURIComponent(v.s.k)}`).catch(() => null);
    if (c && c.data && c.data.availableForWatching === false) { last = String(c.data.reason || '관전 불가'); console.log('[spectate] 관전 안 됨', last); continue; }
    const r = await bridge.lcuRaw('POST', '/lol-spectator/v1/spectate/launch', { dropInSpectateGameId: String(v.n || ''), gameQueueType: v.s.q || '', allowObserveMode: v.s.o || 'ALL', puuid: k, spectatorKey: v.s.k }).catch(() => null);
    console.log('[spectate] 관전 열기', r && r.status, r && r.blocked ? '(원격 끄기)' : '');
    if (lolOk(r)) return { ok: true, who: String(v.n || '') };
    last = String((r && r.data && (r.data.message || r.data.errorCode)) || ('HTTP ' + (r && r.status)));
  }
  return { ok: false, err: `롤이 관전을 열지 않았습니다(${last.slice(0, 80)}) · 롤 친구 목록의 「게임 관전하기」로도 해 보세요` };
}
async function beatPresence() {
  specTick().catch(() => {});   // 👁️ v0.1.386
  liveBeat();
  if (!account) {   // 클라 잠깐 꺼짐 — 방장 자리만 살아있게(2분)
    if (_away && config.isHost && room) fbCas(`${RP()}/host`, cur => cur && cur.puuid === _away.puuid ? { value: { puuid: cur.puuid, name: cur.name, at: Date.now() } } : { err: 'not mine' }).catch(() => {});
    return;
  }
  if (banOn()) return;   // 🚫 v0.1.244 정지 중 = 접속 표시 안 함
  const pres = { name: account.gameName, tag: account.tagLine || null, icon: account.iconId || null, at: Date.now(), host: !!config.isHost, app: app.getVersion(), room: room ? room.id : null };
  await fbSet(`${CT}/presence/${account.puuid}`, pres).catch(() => {});   // 전역(아무도 실시간으로 안 받음 · 옛 앱 호환·관리용)
  if (!room) { privacyTick(); return; }
  {   // 📦 v0.1.110: 방 사람 = 방 스트림 안(그 방 사람만 받음) · 📉 v0.1.321 이름·아이콘·버전·방장이 그대로면 시각(at)만(방 사람 전원이 받음 · 2분마다·방이 바뀌면 통째)
    const mp = `${RP()}/members/${account.puuid}`, ms = JSON.stringify([pres.name, pres.tag, pres.icon, pres.host, pres.app, pres.room]), nowM = Date.now();
    const bad = r => { if (!r || !r.ok) _memSent.sig = ''; };
    if (_memSent.room !== room || ms !== _memSent.sig || nowM - _memSent.full > 120000) { _memSent = { room, sig: ms, full: nowM }; fbSet(mp, pres).then(bad).catch(() => { _memSent.sig = ''; }); }
    else fbUpdate(mp, { at: pres.at }).then(bad).catch(() => { _memSent.sig = ''; });
  }
  privacyTick();   // 🔐 v0.1.236 기기 등록 · 방 기기 칸 · 디스코드 방 사본
  if (config.isHost || !hostRec || Date.now() - (hostRec.at || 0) > 40000) {   // 🚪 방 살아있음 + 인원·이름(방 목록에 보임) — 방장 한 명만(방장이 조용하면 남은 사람이)
    const mem = roomMembers(room.id).map(m => m.name); if (!mem.includes(normName(account.gameName))) mem.unshift(normName(account.gameName));
    const rl = Object.assign({ name: room.name, priv: !!room.priv, pw: room.priv ? room.h : null, n: mem.length, mem: mem.slice(0, 10).join('\n').slice(0, 400) }, config.isHost ? { host: account.gameName } : {});
    // 📉 v0.1.320 방 목록은 방 밖 사람 전원이 실시간으로 받음 → 인원·이름이 바뀔 때만 통째 · 아니면 살아있음(seen)만 38초 지났을 때(20초 박자라 실제 ≤ 58초 · ROOM_GONE_MS 90초 · 옛 앱도 90초로 지움)
    const sig = room.id + '|' + JSON.stringify(rl), now = Date.now();
    if (sig !== _rlSent.sig) { _rlSent = { sig, at: now }; fbUpdate(`${CT}/roomList/${room.id}`, Object.assign(rl, { seen: now })).then(r => { if (!r || !r.ok) _rlSent.sig = ''; }).catch(() => { _rlSent.sig = ''; }); }   // 실패 = 다음 박자에 다시 통째
    else if (now - _rlSent.at >= 38000) { _rlSent.at = now; fbUpdate(`${CT}/roomList/${room.id}`, { seen: now }).catch(() => {}); }
  }
  if (config.isHost) fbCas(`${RP()}/host`, cur => cur && cur.puuid === account.puuid ? { value: { puuid: cur.puuid, name: cur.name, at: Date.now() } } : { err: 'not mine' }).catch(() => {});   // 👑 방장 살아있음 표시
}
// 🔌 롤 클라를 잠깐 끈 것(게임 끝나고 껐다 켜기 등)은 로그아웃으로 치지 않음 — 같은 계정이 2분 안에 돌아오면 방장·참가 그대로
//    (전엔 클라를 끄는 순간 방장이 풀려서, 롤을 다시 켜 전적에서 결과를 복구해도 기록해 줄 방장이 없었음)
const AWAY_GRACE_MS = 2 * 60 * 1000;
let _away = null, _awayTimer = null;   // 클라 꺼짐으로 잠깐 없는 내 계정
function releaseAccount(prev) {   // 이전 계정의 접속 표시·방장·대기실 참가 정리
  fbSet(`${CT}/presence/${prev.puuid}`, null).catch(() => {});
  if (room) fbSet(`${RP()}/members/${prev.puuid}`, null).catch(() => {});
  if (config.isHost) { config.isHost = false; fbSet(`${RP()}/host`, null).catch(() => {}); broadcast('account', { account, isHost: false }); broadcast('host', hostView()); }
  fbSet(`${RP()}/lobby/join/${prev.puuid}`, null).catch(() => {});
  if (room) fbSet(`${RP()}/lobby/order/${prev.puuid}`, null).catch(() => {});
}
function setAccount(acc) {
  const prev = account;
  if (acc && !acc.gameName) acc = null;
  if ((prev && prev.puuid) === (acc && acc.puuid) && (prev && prev.gameName) === (acc && acc.gameName) && (prev && prev.iconId) === (acc && acc.iconId)) return;
  if (prev && !acc) {   // 클라 꺼짐 → 2분 기다림
    _away = prev; clearTimeout(_awayTimer);
    _awayTimer = setTimeout(() => { const a = _away; _away = null; if (a && !account) releaseAccount(a); }, AWAY_GRACE_MS);
  } else if (prev && acc && prev.puuid !== acc.puuid) releaseAccount(prev);   // 다른 계정으로 바뀜 → 바로 정리
  if (acc && _away) {   // 돌아옴: 같은 계정이면 그대로 이어감, 다른 계정이면 이전 계정 정리
    clearTimeout(_awayTimer);
    if (_away.puuid !== acc.puuid) releaseAccount(_away);
    _away = null;
  }
  account = acc;
  if (!acc || (prev && prev.puuid !== acc.puuid)) { _ban = null; _banKey = ''; _mute = null; _mem = null; }   // 🚫 계정이 바뀌면 다시 확인
  config.myName = acc ? acc.gameName : '';
  try { guestBeat(); sendHome(); pushStart(); } catch (_) {}   // 👤 로그인하면 게스트 표시 지움 · 홈의 「나」 갱신 · 시작 상태(v0.1.227)
  if (acc) {
    beatPresence();
    fbUpdate(`${T}/accounts/${acc.puuid}`, { name: acc.gameName, tag: acc.tagLine || null, icon: acc.iconId || null, lastSeen: Date.now(), app: app.getVersion() })   // 🧭 v0.1.334 app = 운영 보드 「앱 버전」(접속 표시는 끄면 지워져서).catch(() => {});
    if (!_presenceTimer) _presenceTimer = setInterval(beatPresence, PRESENCE_MS);
    setTimeout(() => ratingUpdate(true), 20000);   // 🏅 롤 로그인 → 전적 점수
    banCheck().catch(() => {}); setTimeout(() => banCheck().catch(() => {}), 8000);   // 🚫 v0.1.244
    if (!prev || prev.puuid !== acc.puuid) { _myPub = null; _myPos = null; pubCheck().catch(() => {}); }   // 🔒 v0.1.253 기록 공개 동의
    if (!prev || prev.puuid !== acc.puuid) { _mem = null; setTimeout(() => memberCheck(true).catch(() => {}), 1500); }   // 🛂 v0.1.298 가입 승인(그 계정으로 · 서버 로그인이 롤 계정으로 바뀔 틈)
  }
  broadcast('account', { account, isHost: !!config.isHost, switched: !!(prev && acc && prev.puuid !== acc.puuid) });
  broadcast('myname', config.myName);
  broadcast('session', { session: sessionData, myName: config.myName });
  onHostRec(hostRec);
}
async function getRoster() {   // 방장 참가자 목록 = 지금 접속 중 + 오늘 뛴 사람
  const [pres, t] = await Promise.all([fetchPresence(), getToday()]);
  const now = Date.now(), online = [];
  for (const [puuid, p] of Object.entries(pres || {})) if (p && p.name && now - (p.at || 0) < ONLINE_MS && room && p.room === room.id) online.push({ puuid, name: normName(p.name), tag: p.tag || '', host: !!p.host });
  online.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const onSet = new Set(online.map(o => o.name));
  const recent = (t.standings || []).map(p => p.name).filter(n => !onSet.has(n));
  return { ok: true, online, recent, me: account ? account.gameName : '' };
}
// 🩹 v0.1.415 같은 게임 이름 두 명(태그만 다름) = 방 안에서 이름이 겹치는 사람만 「이름#태그」로 부름
//   팀·자리(sides)·계정 짝(ids)·투표 칸이 모두 이름 키(fbKeyOf)라 겹치면 두 사람이 한 칸을 나눠 씀(예: 둘 다 1팀으로 보임 · 결과가 한 사람 계정으로)
//   ① 이미 판(session)에 들어간 사람 = 그 판에 적힌 이름 그대로(판 중간에 같은 이름이 들어와도 안 바뀜)
//   ② 아니면 방 안 다른 사람과 이름이 같을 때만 「이름#태그」(겹치지 않으면 예전처럼 이름만 = 대부분 그대로)
//   모든 앱이 같은 방 사람 목록·판으로 셈 → 같은 결과 · 롤 정산(EOG)은 계정 번호(ids)로 맞추므로 영향 없음
function roomNameOf(puuid, name, tag, pres) {
  const n = normName(name || ''); if (!n || !puuid) return n;
  const s = sessionData, sid = s && s.ids;
  if (sid) for (const x of [...(s.teamA || []), ...(s.teamB || []), ...(s.spectators || []), ...(s.players || [])]) if (x && sid[fbKeyOf(x)] === puuid) return normName(x);
  if (!tag) return n;
  const now = Date.now(), P = pres || presenceRaw || {};
  const dup = Object.entries(P).some(([k, p]) => k !== puuid && p && p.name && normName(p.name) === n && now - (p.at || 0) < ONLINE_MS && (!room || !p.room || p.room === room.id));
  return dup ? `${n}#${String(tag).slice(0, 10)}` : n;
}
function syncMyName() {   // 내 방 안 이름(config.myName)을 위 규칙으로 맞춤 · 바뀌면 화면에 알림
  if (!account) return;
  const nm = room ? roomNameOf(account.puuid, account.gameName, account.tagLine) : normName(account.gameName || '');
  if (nm && nm !== config.myName) { console.log('[name] 방 안 이름', config.myName, '→', nm); config.myName = nm; broadcast('myname', nm); broadcast('session', { session: sessionData, myName: nm }); }
}
async function teamIds(names) {   // 이름 → puuid(경기 결과를 계정 ID로 정확히 판정하기 위해 팀에 같이 저장)
  const pres = await fetchPresence(), ids = {};
  for (const [puuid, p] of Object.entries(pres || {})) { if (!p || !p.name) continue; const rn = roomNameOf(puuid, p.name, p.tag, pres); if (names.includes(rn)) ids[fbKeyOf(rn)] = puuid; }   // 🩹 v0.1.415 겹치는 이름 = 「이름#태그」 키
  return Object.keys(ids).length ? ids : null;
}

// ── 📼 게임 끝난 뒤 「기록 저장 중」 진행 상태 — 왼쪽 창(롤 클라 옆)에 단계별로 보여줌 ─────────
// 단계: end(게임 종료 확인) → get(결과 가져오기: 정산 화면/전적) → save(서버 저장) → rec(방장이 오늘 기록에 반영) → done
// 출처: 내 브릿지(onEog) + 서버(eogStats·session) — 다른 사람 PC가 결과를 잡아도 같이 진행됨
let recState = null;   // { stage, since, gameId, src, tries, max, problem }
const REC_GIVEUP_MS = 4 * 60 * 1000;
function recSet(patch) {
  if (patch === null) { if (recState) { recState = null; broadcast('rec', null); } return; }
  recState = Object.assign({}, recState || { since: Date.now() }, patch);
  broadcast('rec', recState);
}
const REC_ORDER = { end: 0, get: 1, save: 2, rec: 3, done: 4 };
function recAdvance(stage, patch) {   // 뒤로 가지 않게(늦게 온 알림 무시)
  if (!recState) return;
  if (REC_ORDER[stage] < REC_ORDER[recState.stage]) return;
  recSet(Object.assign({ stage }, patch || {}));
}
function recGameEnded() {
  const s = sessionData;
  if (!s || s.phase !== 'teams' || !s.teamsFormedAt) return;   // 진행 중인 내전 판이 없으면(일반 게임 등) 안 띄움
  if (recState && Date.now() - recState.since < 5 * 60 * 1000) return;   // 이미 진행 중(브릿지가 먼저 알림) → 처음으로 되돌리지 않음
  recState = null;
  recSet({ stage: 'get', since: Date.now(), problem: null });
  setTimeout(() => { if (recState && !inGame) { userHid = false; unfoldL(); showOverlay(); } }, 1500);   // 클라 화면이 돌아올 즈음 왼쪽 창 띄움
}
function onBridgeEog(e) {
  if (!e) return;
  if (e.stage === 'skip') return recSet(null);   // 일반 게임
  if (e.stage === 'ended') return recGameEnded();
  if (!recState) { if (!sessionData || sessionData.phase !== 'teams') return; recSet({ stage: 'get', since: Date.now() }); if (!inGame) { userHid = false; unfoldL(); showOverlay(); } }   // 롤이 꺼졌거나 다음 실행 때 전적 복구 등
  if (e.stage === 'history') recSet({ stage: 'get', src: '전적', tries: e.tries || 0, max: e.max || 36, problem: null, gameId: e.gameId });
  else if (e.stage === 'captured') recAdvance('save', { src: e.src, gameId: e.gameId, problem: null });
  else if (e.stage === 'saved') recAdvance('rec', { src: e.src, gameId: e.gameId, problem: null });
  else if (e.stage === 'retry') recSet({ problem: '저장이 늦어지고 있습니다 · 다시 시도 중' });
  else if (e.stage === 'missed') recSet({ problem: 'missed' });
  else if (e.stage === 'closed') recSet({ problem: 'closed' });
}
async function recTick(s) {   // pollSession마다: 서버 상태로 단계 맞추기
  if (!recState) return;
  if (!s || s.phase === 'lobby' || !s.teamsFormedAt) return recSet(null);
  if (s.phase === 'vote' || s.phase === 'result') return recSet(null);   // 기록 완료 → 투표 화면(「1팀 승리」 띠)이 완료 표시
  if (s.pendingEog) return recSet({ stage: 'rec', problem: 'pick' });   // 이름이 안 맞아 방장이 직접 골라야 함
  if (REC_ORDER[recState.stage] < REC_ORDER.rec) {
    const e = await fetchEog();
    if (e && e.gameId && (e.savedAt || 0) >= (s.teamsFormedAt || 0) && (e.savedAt || 0) >= recState.since - 120000) recAdvance('rec', { src: recState.src || (e.source === 'history' ? '전적' : '정산 화면'), gameId: e.gameId });
  }
  if (Date.now() - recState.since > REC_GIVEUP_MS && !recState.problem) recSet({ problem: 'missed' });
}

// ── 👑 방장 = 한 번에 한 명(today/host) · 넘겨주기 · 응답 없으면 이어받기 ──────────
// 방장 앱이 20초마다 at 갱신. 60초 넘게 끊기면 다른 사람이 「방장 이어받기」 가능.
// 내 계정이 방장으로 적혀 있으면(넘겨받음·재시작) 자동으로 방장이 되고, 남의 이름이면 자동으로 내려옴.
let hostRec = null;   // { puuid, name, at, from }
const fetchHost = () => roomGet('host');
const hostAlive = h => !!(h && h.puuid && Date.now() - (h.at || 0) < ONLINE_MS);
function hostView(note) {
  const me = account || _away;
  const h = hostRec && hostRec.puuid ? { name: hostRec.name || '', alive: hostAlive(hostRec), mine: !!(me && hostRec.puuid === me.puuid) } : null;
  return { host: h, isHost: !!config.isHost, note: note || null };
}
function setHostLocal(v, note) {
  v = !!v;
  if (!!config.isHost !== v) {
    config.isHost = v;
    if (!v && _hostNote) hostNotice(null);   // 👑 방장이 아니게 됨(돌려줌 등) → 안내 줄 지움
    beatPresence();
    broadcast('account', { account, isHost: v });
    broadcast('session', { session: sessionData, myName: config.myName || '' });
    if (v) { runHost(); try { showMainPanel(); } catch (_) {} }
  }
  broadcast('host', hostView(note));
  broadcast('lobby', lobbyView());   // 🚪 대기실 방장 표시·조작 버튼
}
// 👑 v0.1.151 방장이 나에게 넘어옴 안내(사장님: 방장이 업데이트 등으로 나가 자동으로 넘어오면 받은 사람이 알아야 돌려줄 수 있음)
//   why = 'auto'(방장이 나가서 자동으로) | 'hand'(넘겨줌) · from/fromKey = 이전 방장 → 왼쪽 창 맨 위 금색 줄 + 「돌려주기」 · 확인 누르거나 방장이 아니게 되면 사라짐
let _hostNote = null, _lastHost = null;
function hostNotice(n) { _hostNote = n ? Object.assign({ at: Date.now() }, n) : null; broadcast('host-notice', _hostNote); }
function onHostRec(h) {
  const prev = hostRec;
  hostRec = h && h.puuid ? h : null;
  const me = account || _away;   // 클라 잠깐 꺼져도 나
  const mine = !!(me && hostRec && hostRec.puuid === me.puuid);
  if (hostRec && !mine) _lastHost = { puuid: hostRec.puuid, name: hostRec.name || '' };
  if (mine && !config.isHost && hostAlive(hostRec)) {
    if (hostRec.from) hostNotice({ why: 'hand', from: hostRec.from, fromKey: hostRec.fromKey || null });
    return setHostLocal(true, hostRec.from ? `${hostRec.from}님이 방장을 넘겨줬습니다` : null);
  }
  if (!mine && config.isHost) return setHostLocal(false, hostRec ? `${hostRec.name}님이 방장이 됐습니다` : null);
  if (JSON.stringify(prev) !== JSON.stringify(hostRec) || !hostAlive(hostRec)) broadcast('host', hostView());
}
async function claimHost() {
  if (!account) return { ok: false, err: '롤에 로그인해야 방장을 할 수 있습니다' };
  if (!room) return { ok: false, err: '먼저 방에 들어가거나 방을 만듭니다' };
  const me = account;
  const r = await fbCas(`${RP()}/host`, cur => {
    if (cur && cur.puuid && cur.puuid !== me.puuid && hostAlive(cur)) return { err: `${cur.name}님이 이미 방장입니다` };
    return { value: { puuid: me.puuid, name: me.gameName, at: Date.now() } };
  });
  if (!r.ok) return r;
  hostRec = r.value; setHostLocal(true);
  return { ok: true };
}
async function releaseHost() {
  if (account) await fbCas(`${RP()}/host`, cur => cur && cur.puuid === account.puuid ? { value: null } : { err: 'not mine' }).catch(() => {});
  hostRec = null; setHostLocal(false);
  return { ok: true };
}
async function handHost(puuid) {
  if (!config.isHost || !account) return { ok: false, err: '방장만 넘겨줄 수 있습니다' };
  const p = ((await fetchPresence()) || {})[puuid];
  if (!p || !p.name || Date.now() - (p.at || 0) >= ONLINE_MS || !room || p.room !== room.id) return { ok: false, err: '지금 이 방에 있는 사람에게만 넘길 수 있습니다' };
  const me = account;
  const r = await fbCas(`${RP()}/host`, cur => cur && cur.puuid === me.puuid
    ? { value: { puuid, name: normName(p.name), at: Date.now(), from: me.gameName, fromKey: me.puuid } } : { err: '방장이 아닙니다' });
  if (!r.ok) return r;
  hostRec = r.value; setHostLocal(false, `${normName(p.name)}님에게 방장을 넘겼습니다`);
  fbUpdate(`${CT}/roomList/${room.id}`, { host: normName(p.name) }).catch(() => {});   // 🚪 방 목록 방장 이름 바로
  return { ok: true };
}

// ── 🚪 대기실 — 접속한 사람 모두가 같은 화면을 봄 ─────────────────────────────
// today/lobby = { mode:'random'|'draft'|'manual', captains:{teamA,teamB}, sides:{fbKey(이름): 'teamA'|'teamB'}, join:{ key:{name, st:'in'|'spec', at, day, guest?} } }
// v0.1.47 🧩 직접(manual) = 방장이 한 명씩 1팀/2팀에 넣음 · sides는 판이 끝나도 남아서 「다음 판 그대로」가 됨
// 각자 자기 참가/관전을 누름(key=puuid) · 방장은 남의 상태도 바꾸고 앱 없는 사람(key='g_'+이름)을 추가 · 방식·팀장은 방장만
// 사람 목록 = 지금 접속 중(presence) + 방장이 추가한 사람. 참가 표시는 그날만 유효(새벽 6시 기준).
// v0.1.16~: 접속 = 기본 참가(아무것도 안 눌러도 자리에 앉음) · 저장된 'spec'만 관전
// 💬 대기실 채팅(v0.1.201 말풍선 → v0.1.202 입력 칸 위 「최근 말」 줄 + 이모티콘은 그 사람 자리에서 — 보여 주는 쪽은 overlay.js) — 사람마다 「가장 최근 한마디 하나」만 서버에(기록 안 남김 · 이모티콘도 같은 칸에 그 글자 하나로)
//   자리 = `rooms/{방}/lobby/chat/{puuid}` {text, at} — 대기실 칸(lobby) 아래라 서버 규칙을 안 바꿔도 되고 방 스트림 하나로 모두에게 감(연결 안 늘어남)
//   받는 쪽 = 방 스트림에서 「바뀐 한마디」만 왼쪽 창으로('chat') · 방에 막 들어왔을 때 남아 있던 옛 한마디는 안 띄움(first) · PC 시계에 안 기댐
//   글은 CHAT_MAX자까지 · 0.8초에 한 번 · 서버 규칙도 같은 길이로 막음(2026-11-13 · database.rules.json `lobby/chat/$k` — CHAT_MAX를 바꾸면 규칙도 같이) · 받을 때도 한 번 더 자름 · 옛 앱은 이 칸을 그냥 무시
const CHAT_MAX = 50;
const chatFilter = require('./overlay/chatfilter.js');   // 💬 v0.1.245 욕설·비속어 가리기(보내기 전에)
const _chatHist = [];   // 🚨 v0.1.245 이 방 최근 말(신고 때 그 사람 말을 같이 보냄 · 15분 · 40개)
function chatHistPush(k, text, at) { _chatHist.push({ k, text: String(text).slice(0, 60), at: Number(at) || Date.now(), room: room ? room.id : null }); const lim = Date.now() - 15 * 60e3; while (_chatHist.length > 40 || (_chatHist[0] && _chatHist[0].at < lim)) _chatHist.shift(); }
let _chatAt = 0;
function chatDiff(a, b) {
  for (const [k, m] of Object.entries(b || {})) {
    if (!m || typeof m.text !== 'string' || !m.text) continue;
    const o = a && a[k];
    if (o && o.at === m.at && o.text === m.text) continue;
    chatHistPush(k, m.text, m.at);
    try { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('chat', { key: k, text: m.text.slice(0, CHAT_MAX), at: Number(m.at) || 0 }); } catch (_) {}
  }
}
// 🚨 v0.1.245 신고(사장님: 문제가 생겨도 증거가 안 남음) — today/reports/{키} = {at, by, byName, target, name, room, roomName, why, memo, lines(그 사람 최근 말 · 이 앱이 받은 것), st:'open'}
//   서버 규칙 = 그 방에 들어온 롤 계정이 「나」 이름으로 새로 쓰기만 · 운영자만 읽음(운영 보드 「신고함」) · 이 앱 = 30초에 한 번 · 같은 사람은 10분에 한 번
const REPORT_WHY = ['욕설·비하', '도배', '게임 방해', '사칭', '기타'];
let _reportAt = 0; const _reportedAt = new Map();
ipcMain.handle('report-send', async (_e, o) => {
  const key = String(o && o.key || ''), memo = String(o && o.memo || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!account || !room) return { ok: false, err: '방 안에서만 신고할 수 있습니다' };
  if (banOn()) return { ok: false, err: '이용이 정지된 계정입니다' };
  if (!/^[0-9a-f-]{30,}$/i.test(key) || key === account.puuid) return { ok: false, err: '신고할 수 없는 사람입니다' };
  const now = Date.now();
  if (now - _reportAt < 30000) return { ok: false, err: '조금 뒤에 다시 신고해 주세요' };
  if (now - (_reportedAt.get(key) || 0) < 600000) return { ok: false, err: '이 사람은 방금 신고했습니다 · 운영자가 확인합니다' };
  const mm = roomMembers(room.id).find(x => x.key === key), lines = {};
  _chatHist.filter(h => h.k === key && h.room === room.id).slice(-5).forEach((h, i) => { lines[i] = { text: h.text, at: h.at }; });
  const why = REPORT_WHY.includes(o && o.why) ? o.why : Object.values(lines).some(l => /●/.test(l.text)) ? '욕설·비하' : '기타';   // 가려진 말이 있으면 욕설
  const rep = { at: now, by: account.puuid, byName: String(account.gameName || '').slice(0, 60), target: key, name: String(mm ? mm.name : (o && o.name) || '?').slice(0, 60), room: room.id, roomName: String(room.name || '').slice(0, 40), why, memo, st: 'open' };
  if (Object.keys(lines).length) rep.lines = lines;
  const tok = await tokFor(`${CT}/reports`).catch(() => null);
  const r = await new Promise(res => { const req = https.request(withAuth(`${baseFor(`${CT}/reports`)}/${CT}/reports.json`, tok), { method: 'POST', headers: { 'Content-Type': 'application/json' } }, x => { x.resume(); x.on('end', () => res(x.statusCode)); }); req.on('error', () => res(0)); req.end(JSON.stringify(rep)); });
  if (r !== 200) return { ok: false, err: '신고를 보내지 못했습니다 · 잠시 뒤 다시 해 주세요' };
  _reportAt = now; _reportedAt.set(key, now);
  console.log('[report] 신고 보냄', why);
  return { ok: true };
});
ipcMain.handle('chat-send', async (_e, text) => {
  const raw = String(text || '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX), t = chatFilter.clean(raw);
  if (!t) return { ok: false };
  if (!account || !room) return { ok: false, err: '방에 들어가야 말할 수 있습니다' };
  if (muteOn()) return { ok: false, err: `채팅 금지 중입니다 · ${untilTxt(_mute.until)}` };   // 💬 v0.1.245
  const now = Date.now();
  if (now - _chatAt < 800) return { ok: false, err: '조금 천천히 보내 주세요', slow: true };   // slow = 이모티콘을 연달아 누른 건 화면이 조용히 넘김
  _chatAt = now;
  const w = await fbSet(`${RP()}/lobby/chat/${account.puuid}`, { text: t, at: now });
  if (w && w.ok) chatHistPush(account.puuid, t, now);
  return w && w.ok ? { ok: true, key: account.puuid, text: t, at: now, masked: t !== raw } : { ok: false, err: '보내지 못했습니다 · 인터넷 연결을 확인해 주세요' };
});
// 📍 v0.1.219 대기실 핑 · v0.1.220 롤 핑 그대로(사장님: 마우스로 찍은 곳에 · 롤처럼 도배 제한) — rooms/{방}/lobby/ping/{puuid} = {k, a, at}(사람마다 마지막 하나 · 기록 안 남김 · 서버 규칙 변경 없음)
//   k = 롤 스마트 핑 8개 + 기본(look) · a = 찍은 곳 {t:'s' 자리 칸 i | 'c' 관전 칩 pk | 'v' 대기실 창, fx, fy(0~1)} → 받는 PC가 자기 창에서 같은 곳을 찾음
//   도배 제한(롤과 비슷하게 · 인터넷 정리 기준 — 같은 종류 6초에 3번 · 연달아 5초에 6번이면 잠깐 막힘) = 같은 핑 6초에 3번 · 모든 핑 5초에 6번 넘으면 10초 못 찍음
//   받는 쪽 = 방 스트림에서 바뀐 것만 왼쪽 창으로('ping') · 내 것은 화면이 바로 띄움 · v0.1.219 앱(얼굴에 띄우던 것)은 모르는 종류라 안 띄움
const PING_K = ['look', 'ready', 'go', 'good', 'lol', 'wait', 'sorry', 'ask', 'thanks'];   // ✏️ v0.1.256 대기실용 스케치 핑(overlay.js PING과 같음 · 옛 앱은 모르는 핑을 안 띄움)
let _pingLog = [], _pingLock = 0;
function pingAnchor(a) {
  if (!a || typeof a !== 'object') return null;
  const n = v => +Math.max(0, Math.min(1, Number(v) || 0)).toFixed(3), o = { t: a.t, fx: n(a.fx), fy: n(a.fy) };
  if (a.t === 's') o.i = Math.max(0, Math.min(40, a.i | 0));
  else if (a.t === 'c') { if (typeof a.pk !== 'string' || !a.pk) return null; o.pk = a.pk.slice(0, 80); }
  else if (a.t !== 'v') return null;
  return o;
}
function pingRate(k) {   // 도배 제한 — 막히면 안내 글 · 통과하면 null(기록에 남김) · 대기실 핑·롤 클라 핑 같이 셈
  if (muteOn()) return '채팅 금지 중이라 핑을 찍을 수 없습니다';   // 💬 v0.1.245
  const now = Date.now();
  if (now < _pingLock) return `핑을 너무 많이 찍었습니다 · ${Math.ceil((_pingLock - now) / 1000)}초 뒤에 다시 찍을 수 있습니다`;
  _pingLog = _pingLog.filter(p => now - p.at < 6000);
  if (_pingLog.filter(p => p.k === k).length >= 3) return '같은 핑은 6초에 3번까지 찍을 수 있습니다';
  if (_pingLog.filter(p => now - p.at < 5000).length >= 6) { _pingLock = now + 10000; return '핑을 너무 많이 찍었습니다 · 10초 뒤에 다시 찍을 수 있습니다'; }
  _pingLog.push({ k, at: now });
  return null;
}
// 📍 v0.1.221 롤 클라이언트 화면 위 핑(사장님: 클라이언트 쪽도 만들어줘) — 롤 클라(게임 밖 · 홈·대기방·챔피언 선택 등)에서 Alt + 왼쪽 누른 채 끌기 → 롤 핑 바퀴 → 놓으면 방 사람 모두의 롤 화면 같은 자리에 핑
//   ① 잡기 = 작은 PowerShell(C#)의 저수준 마우스 훅(WH_MOUSE_LL) — Alt가 눌려 있고 맨 앞 창이 롤 클라(제목 「League of Legends」)이고 커서 아래 창도 그 롤 창일 때만
//      그 왼쪽 누름·뗌을 **롤에 안 넘김**(삼킴 · 그냥 지켜보기만 하면 Alt+클릭이 롤 버튼도 눌러서 「게임 시작」 같은 걸 잘못 누를 수 있음) · 끄는 동안 위치를 12ms마다 「M x y」 · 오른쪽 클릭 = 취소
//      그 밖의 클릭은 전혀 안 건드림(바로 넘김) · 방 안 + 게임 밖 + 롤 클라가 있을 때만 켜 둠 · 게임 시작·방 나감·롤 끔 = 끔
//   ② 보이기 = 롤 클라 창 전체를 덮는 클릭 통과 투명 창(slot/cping.html · 롤 기준 1280×720 · zoom) — 롤 클라(또는 우리 창)가 맨 앞일 때만
//   ③ 보내기 = rooms/{방}/lobby/cping/{puuid} = {k, fx, fy(클라 화면 비율 0~1), ph(보낸 사람 롤 화면 단계), at} · 도배 제한은 대기실 핑과 같이 셈(pingRate)
//      받는 쪽 = 롤 화면 단계가 같을 때만(대기방 핑은 대기방에 있는 사람에게만 · 홈 화면이면 홈끼리) · 보낸 사람 이름 + 핑 이름
const CPING_PS = `
$ProgressPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class TnCp {
  delegate IntPtr Proc(int n, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int x; public int y; }
  [StructLayout(LayoutKind.Sequential)] struct MS { public PT pt; public uint data; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public PT p; }
  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, Proc f, IntPtr mod, uint tid);
  [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr h);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint t, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG m, IntPtr h, uint a, uint b, uint r);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int n, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string n);
  static Proc proc = Hook; static IntPtr hk; static bool drag; static int lastMv;
  static void Out(string s) { Console.Out.WriteLine(s); Console.Out.Flush(); }
  static bool OnLol(PT p) {
    IntPtr fg = GetForegroundWindow(); var sb = new StringBuilder(64); GetWindowText(fg, sb, 64);
    if (sb.ToString() != "League of Legends") return false;
    return GetAncestor(WindowFromPoint(p), 2) == fg;
  }
  static IntPtr Hook(int n, IntPtr w, IntPtr l) {
    if (n >= 0) {
      int m = (int)w; MS d = (MS)Marshal.PtrToStructure(l, typeof(MS));
      if (!drag && m == 0x201 && (GetAsyncKeyState(0x12) & 0x8000) != 0 && OnLol(d.pt)) { drag = true; Out("D " + d.pt.x + " " + d.pt.y); return (IntPtr)1; }
      if (drag) {
        if (m == 0x200) { int t = Environment.TickCount; if (t - lastMv >= 12) { lastMv = t; Out("M " + d.pt.x + " " + d.pt.y); } }
        else if (m == 0x202) { drag = false; Out("U " + d.pt.x + " " + d.pt.y); return (IntPtr)1; }
        else if (m == 0x204) { drag = false; Out("C"); return (IntPtr)1; }
        else if (m == 0x205) return (IntPtr)1;
      }
    }
    return CallNextHookEx(hk, n, w, l);
  }
  // v0.1.382 훅은 「on」일 때만(롤 클라·우리 창이 맨 앞) · 「off」면 풀어 둠 = 다른 프로그램을 쓰는 동안 마우스가 이 도우미를 안 거침 · 도우미는 켜 둔 채(다시 띄우면 컴파일 부하)
  public static void Run() {
    SetProcessDPIAware(); uint tid = GetCurrentThreadId(); MSG msg; PeekMessage(out msg, IntPtr.Zero, 0, 0, 0);   // 이 스레드 메시지 큐 먼저 만듦
    var rd = new System.Threading.Thread(() => { string q; while ((q = Console.In.ReadLine()) != null) { q = q.Trim(); if (q == "on") PostThreadMessage(tid, 0x8001, IntPtr.Zero, IntPtr.Zero); else if (q == "off") PostThreadMessage(tid, 0x8002, IntPtr.Zero, IntPtr.Zero); } Environment.Exit(0); });
    rd.IsBackground = true; rd.Start(); Out("R 1");
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
      if (msg.m == 0x8001 && hk == IntPtr.Zero) { hk = SetWindowsHookEx(14, proc, GetModuleHandle(null), 0); Out("H " + (hk != IntPtr.Zero ? 1 : 0)); }
      else if (msg.m == 0x8002 && hk != IntPtr.Zero) { UnhookWindowsHookEx(hk); hk = IntPtr.Zero; drag = false; Out("H 0"); }
    }
  }
}
'@
[TnCp]::Run()
`;
let _cpProc = null, cpingWin = null, _cpReady = false, _cpSig = '', _cpDrag = null;
const PING_DIR8 = ['ready', 'go', 'good', 'lol', 'wait', 'sorry', 'ask', 'thanks'];
function cpingWant() { return config.lolPing !== false && process.platform === 'win32' && !!room && !!account && !inGame && !!_lastRect; }
function cpingHookStart() {
  if (_cpProc || flagOff('ping')) return;   // 🛑 원격 끄기 ping
  const p = _cpProc = spawn('powershell.exe', psArgs('cping', CPING_PS), { windowsHide: true });
  let buf = '';
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n')) >= 0) { const ln = buf.slice(0, i).trim(); buf = buf.slice(i + 1); cpingLine(ln); } });
  p.on('exit', () => { if (_cpProc === p) { _cpProc = null; _cpArm = null; } _cpDrag = null; });
  p.on('error', () => { if (_cpProc === p) _cpProc = null; });
}
function cpingHookStop() { if (_cpProc) { try { _cpProc.kill(); } catch (_) {} _cpProc = null; } _cpDrag = null; _cpArm = null; }
// 🖱️ v0.1.382 마우스 훅은 롤 클라(또는 우리 창)가 맨 앞일 때만 걸기(사장님: 마우스 버벅임 류 걱정) — 도우미는 방 안 동안 켜 둔 채 on/off만
let _cpArm = null;
function cpingArm() {
  if (!_cpProc) return;
  const on = !!_cpDrag || (clientFg && !_floating && !!_lastRect);
  if (on === _cpArm) return; _cpArm = on;
  try { _cpProc.stdin.write(on ? 'on\n' : 'off\n'); } catch (_) {}
}
setInterval(() => { try { cpingArm(); } catch (_) {} }, 500);
function createCpingWin() {
  cpingWin = new BrowserWindow({
    width: 640, height: 360, show: false, frame: false, transparent: true, hasShadow: false, backgroundColor: '#00000000',
    resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: false, roundedCorners: false, paintWhenInitiallyHidden: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  cpingWin.setIgnoreMouseEvents(true, { forward: true });
  cpingWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  _cpReady = false; _cpSig = '';
  cpingWin.webContents.on('did-finish-load', () => { _cpReady = true; _cpSig = ''; });
  cpingWin.loadFile('slot/cping.html');
  cpingWin.on('closed', () => { cpingWin = null; _cpReady = false; });
}
function cpingHide() { if (cpingWin && !cpingWin.isDestroyed() && cpingWin.isVisible()) cpingWin.hide(); _cpSig = ''; }
const CPING_PAD = 240;   // 🩹 v0.1.309 핑 창 = 롤 클라보다 사방 240(롤 기준 px · slot/cping.html #root와 같게) 크게 — 바퀴(반지름 216)가 클라 가장자리에서 열려도 안 잘림 · 클릭 통과라 우리 옆 창 위로 그려져도 됨
function cpingK() { const p = _lastRect, sf = screen.getPrimaryDisplay().scaleFactor || 1; return p ? Math.max(0.5, Math.min(3, (p[2] - p[0]) / sf / 1280)) : 1; }
function cpingSync(p) {   // 클라 창 좌표가 오거나 상태가 바뀔 때마다(updateSlotMarker·hideSlotMarker에서)
  if (!cpingWant()) { cpingHookStop(); cpingHide(); return; }
  cpingHookStart(); cpingArm();
  if (!p || !clientFg || _floating) { cpingHide(); return; }
  if (!cpingWin || cpingWin.isDestroyed()) createCpingWin();
  const sf = screen.getPrimaryDisplay().scaleFactor || 1, k = cpingK();
  const pad = Math.round(CPING_PAD * k);
  const b = { x: Math.round(p[0] / sf) - pad, y: Math.round(p[1] / sf) - pad, width: Math.round((p[2] - p[0]) / sf) + pad * 2, height: Math.round((p[3] - p[1]) / sf) + pad * 2 };
  const sig = `${b.x},${b.y},${b.width},${b.height}`;
  if (sig !== _cpSig) { _cpSig = sig; cpingWin.setBounds(b); try { cpingWin.webContents.setZoomFactor(k); } catch (_) {} }
  if (_cpReady && !cpingWin.isVisible()) { cpingWin.showInactive(); try { cpingWin.setAlwaysOnTop(true, 'screen-saver'); } catch (_) {} }
}
// 🩹 v0.1.310 핑 창을 맨 앞에 붙잡아 둠(사장님 캡처: 바퀴가 롤 클라 뒤로 가려짐) — 롤 클라가 챔피언 선택 등에서 스스로 맨 위로 올라와 한 번 올린 것만으로는 다시 덮임
//   바퀴가 열려 있는 동안 + 핑이 보이는 동안(3초) 0.2초마다 「항상 위」 + 맨 앞 · 끝나면 멈춤(평소엔 안 돎)
let _cpTopIv = null, _cpTopUntil = 0;
function cpingTop(ms) {
  _cpTopUntil = Math.max(_cpTopUntil, Date.now() + ms);
  const f = () => { if (!cpingWin || cpingWin.isDestroyed() || Date.now() > _cpTopUntil) { clearInterval(_cpTopIv); _cpTopIv = null; return; } try { cpingWin.setAlwaysOnTop(true, 'screen-saver'); cpingWin.moveTop(); } catch (_) {} };
  f(); if (!_cpTopIv) _cpTopIv = setInterval(f, 200);
}
function cpingSend(d) { try { if (cpingWin && !cpingWin.isDestroyed() && _cpReady) { if (d && (d.type === 'wheel' || d.type === 'show' || d.type === 'err')) cpingTop(d.type === 'wheel' ? 60000 : 3000); else if (d && d.type === 'end') _cpTopUntil = Date.now() + 3000; cpingWin.webContents.send('cping', d); } } catch (_) {} }
function cpingLocal(x, y) {   // 실제 픽셀 → 롤 기준 좌표(1280×720)
  const p = _lastRect; if (!p) return null;
  const fx = (x - p[0]) / (p[2] - p[0]), fy = (y - p[1]) / (p[3] - p[1]);
  return { fx, fy, x: fx * 1280, y: fy * 720 };
}
function cpingLine(ln) {
  let m;
  if ((m = /^D (-?\d+) (-?\d+)$/.exec(ln))) {
    const l = cpingLocal(+m[1], +m[2]);
    if (!l || l.fx < 0 || l.fx > 1 || l.fy < 0 || l.fy > 1) return;
    _cpDrag = { fx: l.fx, fy: l.fy, x: l.x, y: l.y, sel: 'look' };
    if (_lastRect && !(cpingWin && cpingWin.isVisible())) { clientFg = true; cpingSync(_lastRect); }
    cpingSend({ type: 'wheel', x: l.x, y: l.y });
  } else if ((m = /^M (-?\d+) (-?\d+)$/.exec(ln)) && _cpDrag) {
    const l = cpingLocal(+m[1], +m[2]); if (!l) return;
    const dx = l.x - _cpDrag.x, dy = l.y - _cpDrag.y, d = Math.hypot(dx, dy);
    _cpDrag.sel = d < 60 ? 'look' : PING_DIR8[Math.floor(((Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360 + 22.5) % 360) / 45) % 8];
    cpingSend({ type: 'move', sel: _cpDrag.sel, x: l.x, y: l.y });
  } else if (/^U /.test(ln) && _cpDrag) {
    const g = _cpDrag; _cpDrag = null; cpingSend({ type: 'end' });
    cpingFire(g.sel, g.fx, g.fy, g.x, g.y).catch(() => {});
  } else if (ln === 'C') { _cpDrag = null; cpingSend({ type: 'end' }); }
  else if (/^R 0/.test(ln)) console.log('[cping] 마우스 훅을 못 걸었음');
}
async function cpingFire(k, fx, fy, x, y) {
  if (!account || !room) return;
  const err = pingRate(k);
  if (err) { cpingSend({ type: 'err', x, y, text: err }); return; }
  const at = Date.now(), ph = lobbyPhase || 'None';
  cpingSend({ type: 'show', k, fx, fy, name: account.gameName || '', vol: sfxVolNow() });
  await fbSet(`${RP()}/lobby/cping/${account.puuid}`, { k, fx: +fx.toFixed(4), fy: +fy.toFixed(4), ph, at }).catch(() => {});
}
const sfxVolNow = () => config.sfxOn === false ? 0 : (typeof config.sfxVol === 'number' ? config.sfxVol : 1);   // 🔊 ⚙ 효과음 크기(롤 클라 핑 소리)
function cpingDiff(a, b) {
  const me = account && account.puuid, ph = lobbyPhase || 'None';
  for (const [k, m] of Object.entries(b || {})) {
    if (!m || k === me || !PING_K.includes(m.k)) continue;
    const o = a && a[k]; if (o && o.at === m.at) continue;
    if (m.ph !== ph || !(cpingWin && cpingWin.isVisible())) continue;   // 같은 롤 화면에 있을 때만
    const fx = Number(m.fx), fy = Number(m.fy); if (!(fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1)) continue;
    const p = (presenceRaw || {})[k];
    cpingSend({ type: 'show', k: m.k, fx, fy, name: p && p.name ? normName(p.name) : '', vol: sfxVolNow() });
  }
}
function pingDiff(a, b) {
  const me = account && account.puuid;
  for (const [k, m] of Object.entries(b || {})) {
    if (!m || k === me || !PING_K.includes(m.k)) continue;
    const o = a && a[k];
    if (o && o.at === m.at) continue;
    const an = pingAnchor(m.a); if (!an) continue;
    try { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('ping', { from: k, k: m.k, a: an, at: Number(m.at) || 0 }); } catch (_) {}
  }
}
ipcMain.handle('ping-send', async (_e, o) => {
  const k = o && PING_K.includes(o.k) ? o.k : null, a = pingAnchor(o && o.a);
  if (!k || !a) return { ok: false };
  if (!account || !room) return { ok: false, err: '방에 들어가야 핑을 찍을 수 있습니다' };
  const now = Date.now(), rerr = pingRate(k);
  if (rerr) return { ok: false, err: rerr };
  const w = await fbSet(`${RP()}/lobby/ping/${account.puuid}`, { k, a, at: now });
  return w && w.ok ? { ok: true, key: account.puuid, k, a, at: now } : { ok: false, err: '핑을 보내지 못했습니다' };
});
let lobbyRaw = null, presenceRaw = null;
function lobbyView() {
  syncMyName();   // 🩹 v0.1.415 같은 이름 구분(방 사람이 바뀔 때마다 여기를 지남)
  const L = lobbyRaw || {}, join = L.join || {}, today = dayKey(), now = Date.now();
  const stOf = k => { const j = join[k]; return j && j.day === today && (j.st === 'in' || j.st === 'spec') ? j.st : null; };
  const members = [];
  for (const [puuid, p] of Object.entries(presenceRaw || {})) {
    if (!p || !p.name || now - (p.at || 0) >= ONLINE_MS || !room || p.room !== room.id) continue;   // 🚪 이 방 사람만
    members.push({ key: puuid, name: roomNameOf(puuid, p.name, p.tag), tag: p.tag || '', icon: p.icon || null, ver: p.app || null, online: true, host: !!(hostRec && hostRec.puuid === puuid && hostAlive(hostRec)), me: !!(account && account.puuid === puuid), dc: dcOn(puuid), st: stOf(puuid) || 'in' });   // 접속하면 바로 자리에(고르는 중 없음) · 관전은 본인/방장이 바꿈
  }
  // 🔒 v0.1.253 앱 없는 사람(g_ 손님) 줄 없앰 — 기록 공개 동의를 받을 수 없어서(옛 앱이 남긴 칸은 무시)
  const ord = { in: 0, null: 1, spec: 2 };
  // 🪑 v0.1.275 자리 순서 = 방에 들어온 순서(사장님 · 예전 = 이름순이라 12명이면 이름이 뒤쪽인 사람이 늘 대기) · lobby/order/{puuid} = 들어온 서버 시각 · 없는 사람(옛 앱)은 뒤에 이름순
  const jo = L.order || {}, oa = m => typeof jo[m.key] === 'number' ? jo[m.key] : Infinity;
  members.sort((a, b) => (ord[a.st] - ord[b.st]) || (b.online - a.online) || (oa(a) - oa(b)) || a.name.localeCompare(b.name, 'ko'));
  const caps = L.captains || {};
  const inNames = members.filter(m => m.st === 'in').map(m => m.name);
  const sd = L.sides || {}, sides = {};
  for (const n of inNames) { const t = sd[fbKeyOf(n)]; if (t === 'teamA' || t === 'teamB') sides[n] = t; }
  const _sc = serCfg(L.series), _tt = _sc.tid && _tn.raw && _tn.raw[_sc.tid] && _tn.raw[_sc.tid].teams, tnRoster = {};   // 🏆 v0.1.292 대회 경기 = 방 사람마다 등록된 팀(없으면 관전만)
  if (_tt) for (const m of members) { if (_tt[_sc.ta] && (_tt[_sc.ta].mem || {})[m.key]) tnRoster[m.key] = 'teamA'; else if (_tt[_sc.tb] && (_tt[_sc.tb].mem || {})[m.key]) tnRoster[m.key] = 'teamB'; }
  const tnPos = {};   // 🧭 2026-12-07 그다음 = 본인이 정한 주 포지션(accounts pos · accPosOf)
  // 🏟️ v0.1.394 자리 = 라인 순서(사장님: 01~05 대신 라인 정보) · 운영 보드 팀 등록 라인(mem.pos) → 없으면 참가자 주 포지션(pts.p1) · 한 팀에 같은 라인이 둘이면 팀장 → 선수 → 후보 순으로 먼저 온 사람만
  if (_tt) { const P = tourney.POS || ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'], pts = (_tn.raw[_sc.tid].pts) || {}, inRoom = new Set(members.map(m => m.key));
    for (const tk of [_sc.ta, _sc.tb]) { const mem = (_tt[tk] && _tt[tk].mem) || {}, used = {};
      for (const k of Object.keys(mem).sort((x, y) => (TN_ROLE[(mem[x] || {}).r || ''] ?? 1) - (TN_ROLE[(mem[y] || {}).r || ''] ?? 1))) { const v = mem[k] || {}, pp = pts[k] || {}, ap = accPosOf(k), p = P.includes(v.pos) ? v.pos : P.includes(pp.p1) ? pp.p1 : P.includes(ap) ? ap : null; if (p && !used[p]) { used[p] = 1; if (inRoom.has(k)) tnPos[k] = p; } } } }
  return { fl: flView(), tm: tmView(), nbar: _flNoteOn, tcs: (room && (lobbyRaw || {}).tcs) || null,tnRoster: _tt ? tnRoster : null, tnPos: _tt ? tnPos : null, series: _sc, myMute: muteOn() ? { until: _mute.until, txt: untilTxt(_mute.until) } : null, members, sides, mode: ['draft', 'manual', 'normal', 'balance'].includes(L.mode) ? L.mode : 'random', captains: { teamA: inNames.includes(caps.teamA) ? caps.teamA : null, teamB: inNames.includes(caps.teamB) ? caps.teamB : null },
    dcGuild: dcRoomGuild(members), dcInv: !!((dcRoomInfo(members) || {}).inv), dcJoin: dcJoinView(members), hostName: hostRec && hostAlive(hostRec) ? hostRec.name : null, hostStale: hostRec && !hostAlive(hostRec) ? hostRec.name : null, isHost: !!config.isHost, latest: latestVer(members), room: room ? { id: room.id, name: room.name, priv: room.priv } : null, lol: room ? { inCustom: lobbyPhase === 'Lobby' && lobbyCustom === true, phase: lobbyPhase || null, invite: _lolInv, party: lobbyCustom === false ? lobbyParty : null, ids: lobbyCustom === true && lobbyCust ? lobbyCust.ids : null, invs: lobbyCustom === true && lobbyCust ? lobbyCust.inv : null, fail: lolFailOn(), cmap: lobbyCustom === true && lobbyCust ? lobbyCust.map : null, cq: lobbyCustom === true && lobbyCust ? lobbyCust.q : null, nq: LOL_NQ.includes(config.lolNormalQ) ? config.lolNormalQ : 2400 } : null, game: lobbyGame().game, srPick: lobbyGame().pick };   // 🎮 v0.1.185 롤 로비
}
// 🔄 버전 비교(v0.1.56) — 대기실 내 자리 「업데이트 필요」·내 안내 줄
const verCmp = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
function latestVer(members) {   // 내 앱 · 받는 중/받은 새 버전 · 접속한 사람들 앱 중 가장 높은 것
  let v = app.getVersion();
  if (upd.version && (upd.state === 'ready' || upd.state === 'downloading')) v = verCmp(upd.version, v) > 0 ? upd.version : v;
  for (const m of members || []) if (m.ver && verCmp(m.ver, v) > 0) v = m.ver;
  return v;
}
function lobbyLocal(mut) {   // ⚡ 내 화면 먼저(서버 왕복 ~0.1~0.3초 안 기다림)
  lobbyRaw = JSON.parse(JSON.stringify(lobbyRaw || {}));
  mut(lobbyRaw);
  broadcast('lobby', lobbyView());
}
async function lobbyWrite(p) {   // 쓰기 실패하면 서버 값으로 되돌림
  const r = await p;
  if (!r || !r.ok) refreshLobby();
  return r;
}
function lobbyJoin(key, st, extra) {
  const k = String(key || '').replace(/[.#$\[\]\/]/g, '_');
  if (!k) return Promise.resolve({ ok: false, err: '잘못된 사람' });
  const val = st ? { ...(extra || {}), st, at: Date.now(), day: dayKey() } : null;
  lobbyLocal(L => { L.join = L.join || {}; if (val) L.join[k] = val; else delete L.join[k]; });
  return lobbyWrite(fbSet(`${RP()}/lobby/join/${k}`, val));
}
// ⚡ 대기실 스트림 → 바뀐 노드만 다시 읽음(세션·방장까지 4개 다 읽던 것 대신)
const refreshLobby = coalesce(async () => { const L = await fetchLobby(); if (L !== undefined) { lobbyRaw = L || null; broadcast('lobby', lobbyView()); } });
const refreshPresence = coalesce(async () => { const P = await fetchPresence(); if (P !== undefined) { presenceRaw = P || null; broadcast('lobby', lobbyView()); } });
async function lobbySetMine(st) {
  if (!account) return { ok: false, err: '롤에 로그인하면 참가할 수 있습니다' };
  return lobbyJoin(account.puuid, st, { name: account.gameName });
}
async function lobbySetFor(key, st) {   // 👑 방장: 다른 사람 상태 바꾸기
  if (!config.isHost) return { ok: false, err: '방장만 할 수 있습니다' };
  const m = lobbyView().members.find(x => x.key === key);
  if (!m) return { ok: false, err: '목록에 없는 사람입니다' };
  return lobbyJoin(key, st, m.guest ? { name: m.name, guest: true } : { name: m.name });
}
async function lobbyRemoveGuest(key) {
  if (!config.isHost || !String(key).startsWith('g_')) return { ok: false };
  return lobbyJoin(key, null);
}
async function lobbySetMode(mode, auto) {
  if (!config.isHost) return { ok: false, err: '방장만 방식을 정할 수 있습니다' };
  if (mode === 'inhouse') mode = config.lastTeamMode || 'random';   // v0.1.134: 「내전」 = 마지막에 고른 팀 짜기 방식
  const m = ['draft', 'manual', 'normal', 'balance'].includes(mode) ? mode : 'random';   // normal = 🎮 일반판 진행(v0.1.60 · 팀짜기 없음)
  if (!auto && m !== 'normal' && config.lastTeamMode !== m) { config.lastTeamMode = m; saveConfig(); }   // 일반판에서 내전으로 돌아올 때 쓸 방식
  lobbyLocal(L => { L.mode = m; });
  return lobbyWrite(fbUpdate(`${RP()}/lobby`, { mode: m }));
}
async function lobbySetGame(game, pick, auto) {   // 🗺️ v0.1.232 내전 게임 = 아수라장 | 협곡(+ 픽 방식)
  if (!config.isHost) return { ok: false, err: '방장만 게임을 정할 수 있습니다' };
  const g = game === 'sr' ? 'sr' : null, p = g ? srPickOf(pick != null ? pick : lobbyRaw && lobbyRaw.srPick) : null;
  if ((lobbyRaw && lobbyRaw.game || null) === g && (!g || srPickOf(lobbyRaw && lobbyRaw.srPick) === p)) return { ok: true };
  if (!auto) console.log('[lobby] 내전 게임', g ? '협곡 · ' + SR_PICKS[p] : '아수라장');
  lobbyLocal(L => { L.game = g; L.srPick = p; });
  return lobbyWrite(fbUpdate(`${RP()}/lobby`, { game: g, srPick: p }));
}
async function lobbyCaptain(name, rand) {   // 🎯 팀장 지정/해제(누르면 빈 자리에, 다시 누르면 해제) · rand=무작위 2명
  if (!config.isHost) return { ok: false, err: '방장만 팀장을 정할 수 있습니다' };
  const v = lobbyView(), inNames = v.members.filter(m => m.st === 'in').map(m => m.name);
  let { teamA, teamB } = v.captains;
  if (rand) { const sh = inNames.slice().sort(() => Math.random() - 0.5); teamA = sh[0] || null; teamB = sh[1] || null; }
  else {
    const n = normName(name || '');
    if (!inNames.includes(n)) return { ok: false, err: '참가자 중에서 골라주세요' };
    if (teamA === n) teamA = null; else if (teamB === n) teamB = null;
    else if (!teamA) teamA = n; else if (!teamB) teamB = n; else teamB = n;
  }
  const caps = (teamA || teamB) ? { teamA, teamB } : null;
  lobbyLocal(L => { L.captains = caps; });
  return lobbyWrite(fbSet(`${RP()}/lobby/captains`, caps));
}
// 🧩 직접 팀 짜기(v0.1.47) — 방장이 한 명씩 1팀/2팀/빼기(team=null) · 한 팀 5명까지
async function lobbySide(name, team) {
  if (!config.isHost) return { ok: false, err: '방장만 팀을 정할 수 있습니다' };
  const n = normName(name || ''), v = lobbyView();
  if (!v.members.some(m => m.st === 'in' && m.name === n)) return { ok: false, err: '참가자 중에서 골라주세요' };
  const t = team === 'teamA' || team === 'teamB' ? team : null;
  if (t && v.sides[n] !== t && Object.values(v.sides).filter(x => x === t).length >= 5) return { ok: false, err: `${t === 'teamA' ? '1' : '2'}팀은 5명까지입니다` };
  if (t && v.series && v.series.tid) {   // 🏆 대회 경기 = 그 팀 등록 선수만(바로 알려 줌 · 시작할 때 서버 자료로 한 번 더 확인)
    const tn = _tn.raw && _tn.raw[v.series.tid], tm = tn && tn.teams && tn.teams[t === 'teamA' ? v.series.ta : v.series.tb], key = (v.members.find(m => m.name === n) || {}).key;
    if (tm && !(tm.mem || {})[key]) return { ok: false, err: `${n}님은 ${t === 'teamA' ? v.series.a : v.series.b} 팀 등록 선수가 아닙니다` };
  }
  const k = fbKeyOf(n);
  lobbyLocal(L => { L.sides = L.sides || {}; if (t) L.sides[k] = t; else delete L.sides[k]; });
  return lobbyWrite(fbSet(`${RP()}/lobby/sides/${k}`, t));
}
async function lobbySidesPrev() {   // 지난 판 팀 그대로(지금 판 → 없으면 오늘 마지막 경기 기록)
  if (!config.isHost) return { ok: false, err: '방장만 할 수 있습니다' };
  let A = sessionData && sessionData.teamA, B = sessionData && sessionData.teamB;
  if (!(A && A.length && B && B.length)) {
    const ms = await fetchDay(dayKey());
    const last = Object.values(ms || {}).filter(m => m && m.teamA && m.teamB && sameGroup(m)).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
    if (last) { A = last.teamA; B = last.teamB; }
  }
  if (!(A && A.length && B && B.length)) return { ok: false, err: '오늘 지난 판 팀이 없습니다' };
  const sides = {}; for (const n of A) sides[fbKeyOf(n)] = 'teamA'; for (const n of B) sides[fbKeyOf(n)] = 'teamB';
  lobbyLocal(L => { L.sides = sides; L.mode = 'manual'; });
  return lobbyWrite(fbUpdate(`${RP()}/lobby`, { sides, mode: 'manual' }));
}
// 🏆 v0.1.288 시리즈(사장님: 4·5·7 묶어서 = 시리즈 · 팀 이름 · 대진표 → 1단계 = 방 안 시리즈 + 팀 이름)
//   lobby/series = {bo: 1|3|5, a: 1팀 이름, b: 2팀 이름}(방장이 대기실 방식 창에서 정함 · 대기실 칸이라 서버 규칙 변경 없음)
//   session.series = {id, bo, need, names:{teamA,teamB}, wins:{teamA,teamB}, n(지난 판 수), games:[게임 번호], done: null|'teamA'|'teamB'}
//   = 팀이 정해질 때(writeTeams·드래프트) 새로 · 「다음 판」(tb-again · 같은 팀) = 이어서 · 판이 기록되면(recordGame) 점수 올림 + 경기 기록에 series 칸
//   v0.1.289 = 이름은 시리즈(3·5판)일 때만 · 방식 창 「판 수」 + 대기실 아래 대진 카드에서 이름
const serName = (v, d, n) => { const t = String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n || 12); return t || d; };
function serCfg(x) {
  if (!x || typeof x !== 'object') return { bo: 1, a: '', b: '' };
  const bo = [3, 5].includes(Number(x.bo)) ? Number(x.bo) : 1;
  const c = { bo, a: serName(x.a, ''), b: serName(x.b, '') };
  if (x.tid && x.mid) Object.assign(c, { tid: serName(x.tid, '', 40), mid: serName(x.mid, '', 20), ta: serName(x.ta, '', 40), tb: serName(x.tb, '', 40), tn: serName(x.tn, '', 30), rn: serName(x.rn, '', 20) });   // 🏆 v0.1.291 대회 경기
  return c;
}
async function lobbySeries(v) {
  if (!config.isHost) return { ok: false, err: '방장만 정할 수 있습니다' };
  const c = serCfg(v);
  lobbyLocal(L => { L.series = c; });
  return lobbyWrite(fbSet(`${RP()}/lobby/series`, c));
}
function newSeries(now) {
  const c = serCfg(lobbyRaw && lobbyRaw.series);
  if (c.bo <= 1 && !c.tid) return null;   // 시리즈 = 3·5판 또는 대회 경기(단판도)
  const S = { id: 's' + now, bo: c.bo, need: Math.ceil(c.bo / 2), names: { teamA: c.a || '1팀', teamB: c.b || '2팀' }, wins: { teamA: 0, teamB: 0 }, n: 0, games: [], done: null, at: now };
  if (c.tid) {   // 🏆 대회 경기 = 서버에 쌓인 결과(res)에서 이어받음(방·방장이 바뀌어도 점수 유지)
    Object.assign(S, { id: 's_' + c.tid + '_' + c.mid, tid: c.tid, mid: c.mid, ta: c.ta, tb: c.tb, tn: c.tn, rn: c.rn });
    const t = _tn.raw && _tn.raw[c.tid], m = t ? tourney.resolve(t).matches[c.mid] : null;
    if (m && m.a === c.ta && m.b === c.tb) { S.wins = { teamA: m.sa, teamB: m.sb }; S.n = m.games.length; S.games = m.games.map(g => g.gid); if (m.state === 'done') S.done = m.win === c.ta ? 'teamA' : 'teamB'; }
    else if (m && m.a === c.tb && m.b === c.ta) { S.wins = { teamA: m.sb, teamB: m.sa }; S.n = m.games.length; S.games = m.games.map(g => g.gid); if (m.state === 'done') S.done = m.win === c.ta ? 'teamA' : 'teamB'; }   // 🏟️ 진영 줄다리기로 대진표 오른쪽 팀이 1팀
  }
  return S;
}
// ── 🏆 대회(v0.1.291 · 사장님: 시리즈·팀 이름·대진표를 묶어 = 2단계) ─────────────────────────────
//   `${CT}/tourneys/{대회}` = 운영자가 운영 보드에서 만듦(이름·형식 se|rr·판수·팀·대진) · 앱은 읽기 + 결과 칸(res)만 씀
//   앱: 오른쪽 창 「대회」 탭(대진표·순위·팀) · 방장이 방 안에서 「이 경기 시작」 → 대기실에 그 두 팀(등록 선수만)·이름·판수 = lobby/series {…tid, mid, ta, tb}
//   → 판이 기록되면 recordGame이 `tourneys/{대회}/res/{경기}/{게임}` = {w: 이긴 팀, day, at, n}(규칙 = 그 경기 기록이 실제로 있고 승자가 같을 때만) → 대진표가 그걸로 계산(tourney.js resolve)
const tourney = require('./tourney.js');
const _tn = { at: 0, raw: null, busy: null, c: {} };   // c[대회] = { t: 대회 자료, at: 통째로 받은 때, lt: 결과·대진만 받은 때 }
// 📉 v0.1.322 대회 자료 = 바뀐 것만(사장님: 리그 날 전송량) — 예전 = 볼 때마다(대회 탭 30초·안 봐도 10분) 지난 대회까지 전부 통째(16팀 대회 하나 ~12KB)
//   지금 = 대회 목록(shallow) + 대회마다 상태(st) 한 칸 → 처음 보는 대회·상태가 바뀐 대회만 통째 · 준비 중(draft)은 안 받음(앱에 안 보임)
//   진행 중(live) = 결과(res)·대진(matches)만 2분마다 · 팀 명단까지 통째 = 10분마다 또는 force(방장 「이 방에서 시작」·경기 시작 확인) · 끝난 대회(done) = 한 번 받으면 그대로
//   ⚠️ 끝난 대회를 관리자가 고치면 이 PC는 앱을 다시 켤 때까지 옛 값
const TN_LIVE_MS = 120000, TN_FULL_MS = 600000;
const tnBad = v => !!(v && typeof v === 'object' && v.error);
async function tnLoad(force) {
  const B = `${FIREBASE_DB}/${CT}/tourneys`;
  const keys = await getJson(`${B}.json?shallow=true`);
  if (keys == null) { _tn.c = {}; return null; }
  if (typeof keys !== 'object' || keys.error) throw new Error('tn');
  for (const tid of Object.keys(_tn.c)) if (!keys[tid]) delete _tn.c[tid];
  const out = {}, now = Date.now();
  await Promise.all(Object.keys(keys).map(async tid => {
    const st = await getJson(`${B}/${tid}/st.json`);
    if (tnBad(st)) throw new Error('st');
    const c = _tn.c[tid];
    if (st !== 'live' && st !== 'done') {   // 준비 중 = 상태 + 이름만(🏆 v0.1.402 큐 서버 방 목록 「대회 준비 중 · 이름」)
      let nm = c && c.t.st === st && typeof c.t.name === 'string' ? c.t.name : null;
      if (nm == null) { const n = await getJson(`${B}/${tid}/name.json`).catch(() => null); nm = tnBad(n) ? '' : String(n || '').slice(0, 40); }
      _tn.c[tid] = { t: { st, name: nm }, at: now, lt: now }; out[tid] = { st, name: nm }; return;
    }
    if (!c || c.t.st !== st || (st === 'live' && (force || now - c.at >= TN_FULL_MS))) {
      const t = await getJson(`${B}/${tid}.json`);
      if (tnBad(t)) throw new Error('t');
      if (t && typeof t === 'object') { _tn.c[tid] = { t, at: now, lt: now }; out[tid] = t; }
      return;
    }
    if (st === 'live' && now - c.lt >= TN_LIVE_MS) {
      const [res, matches, fl, as] = await Promise.all([getJson(`${B}/${tid}/res.json`), getJson(`${B}/${tid}/matches.json`), getJson(`${B}/${tid}/fearless.json`), getJson(`${B}/${tid}/asec.json`)]);   // 🏟️ v0.1.377 피어리스도(운영 보드에서 바꾸면 2분 안 · 예전 = 10분마다 통째로 받을 때만) · ⏱️ v0.1.413 자동 게임 시작 시간도
      if (!tnBad(res) && !tnBad(matches) && !tnBad(fl) && !tnBad(as)) { const t = Object.assign({}, c.t); if (res) t.res = res; else delete t.res; if (matches) t.matches = matches; else delete t.matches; if (fl) t.fearless = fl; else delete t.fearless; if (as != null) t.asec = as; else delete t.asec; c.t = t; c.lt = now; }
    }
    out[tid] = c.t;
  }));
  return out;
}
// 🎨 팀 색 = 운영 보드에서 고른 색(teams/{팀}/hue · 색상 각도) · 안 골랐으면 시드 순서로 정해진 색(대회 페이지·운영 보드와 같은 표)
const TN_HUES = [205, 352, 158, 32, 268, 188, 118, 312, 8, 48, 232, 140, 290, 172, 22, 250];
function tnHue(t, id, idx) { const tm = t.teams[id]; if (tm.hue != null && tm.hue !== '' && isFinite(tm.hue)) return ((Math.round(Number(tm.hue)) % 360) + 360) % 360; const seed = Number(tm.seed) || (idx + 1); return TN_HUES[(((seed - 1) % TN_HUES.length) + TN_HUES.length) % TN_HUES.length]; }
function tnFetch(force) {
  if (_tn.fixed) return Promise.resolve(_tn.raw = _tn.fixed);   // 🧪 개발용(배포본엔 없음 · global.__tnDev.fix) = 서버 대신 정해 둔 대회 자료
  if (!force && _tn.at && Date.now() - _tn.at < 20000) return Promise.resolve(_tn.raw);
  if (_tn.busy) return _tn.busy;
  _tn.busy = (async () => { try { _tn.raw = await tnLoad(force); _tn.at = Date.now(); } catch (_) {} finally { _tn.busy = null; } tnBriefPush(); return _tn.raw; })();
  return _tn.busy;
}
if (!app.isPackaged) global.__tnDev = { fix: raw => { _tn.fixed = raw || null; _tn.at = 0; } };
// 🏆 v0.1.402 큐 서버(커뮤니티 서버 = 대회 중심) 방 목록이 비었을 때 「방 만들기」 대신 대회 안내(사장님: 운영진이 대회를 열고 앱이 자동으로 경기 방에 넣으니 「방이 없습니다 · 방 만들기」는 안 맞음)
//   진행 중 → 준비 중 · 내 팀 있는 대회 먼저 · 이름·내 팀 이름만(준비 중 대회는 팀 명단을 안 받아 내 팀 모름)
function tnBrief() {
  if (!community) return null;
  const me = account && account.puuid, L = [];
  for (const [id, t] of Object.entries(_tn.raw || {})) {
    if (!t || (t.st !== 'live' && t.st !== 'draft')) continue;
    let team = null;
    if (me && t.teams) for (const tm of Object.values(t.teams)) if (tm && tm.mem && tm.mem[me]) { team = String(tm.name || '').slice(0, 30) || '내 팀'; break; }
    L.push({ id, name: String(t.name || '').slice(0, 40) || '대회', st: t.st, team });
  }
  L.sort((a, b) => (a.st === 'live' ? 0 : 1) - (b.st === 'live' ? 0 : 1) || (b.team ? 1 : 0) - (a.team ? 1 : 0) || a.name.localeCompare(b.name));
  return { ready: !!_tn.at, list: L.slice(0, 3) };
}
let _tnBriefSig = '';
function tnBriefPush() { const s = JSON.stringify(tnBrief()); if (s === _tnBriefSig) return; _tnBriefSig = s; try { if (!room) broadcastRooms(); sendHome(); } catch (_) {} }
const TN_ROLE = { cap: 0, '': 1, sub: 2 };
async function tourneyView(force) {
  const raw = (await tnFetch(force)) || {}, me = account ? account.puuid : null, cur = serCfg(lobbyRaw && lobbyRaw.series);
  const list = Object.entries(raw).filter(([, t]) => t && t.name && (t.st === 'live' || t.st === 'done') && t.matches).sort((a, b) => (a[1].st === 'live' ? 0 : 1) - (b[1].st === 'live' ? 0 : 1) || (b[1].at || 0) - (a[1].at || 0)).slice(0, 12).map(([id, t]) => {
    const R = tourney.resolve(t), whenOf = mid => { const w = Number(t.matches[mid] && t.matches[mid].when); return w > 0 ? w : 0; };   // 🎨🗓️ v0.1.335 팀 색·로고 · 경기 시간
    const teams = Object.entries(t.teams || {}).map(([k, tm], ti) => ({ id: k, name: tm.name || '?', tag: tm.tag || '', mine: !!(me && tm.mem && tm.mem[me]), hue: tnHue(t, k, ti),   // 🗑️ v0.1.337 팀 로고 뺌(사장님) = tlogos 안 받음
     
      mem: Object.entries(tm.mem || {}).map(([p2, m]) => ({ key: p2, n: (m && m.n) || '?', r: (m && m.r) || '' })).sort((x, y) => (TN_ROLE[x.r] ?? 1) - (TN_ROLE[y.r] ?? 1) || x.n.localeCompare(y.n, 'ko')) }));
    const ih = R.fmt === 'ih', mineSet = new Set(teams.filter(x => x.mine).map(x => x.id));
    let myTeam = (teams.find(x => x.mine) || {}).id || null;
    if (ih) {   // 🎲 v0.1.353 운영 내전 = 내 팀 = 아직 안 끝난 가장 앞 판의 내 팀 → 없으면 가장 최근 판의 내 팀 · 팀 목록 = 마지막 판 팀만
      const L = Object.values(R.matches).filter(m => mineSet.has(m.a) || mineSet.has(m.b)).sort((x, y) => x.r - y.r), open = L.find(m => m.state !== 'done'), use = open || L[L.length - 1];
      myTeam = use ? (mineSet.has(use.a) ? use.a : use.b) : null;
      const last = R.rounds; for (let i = teams.length - 1; i >= 0; i--) { const m = Object.values(R.matches).find(x => x.a === teams[i].id || x.b === teams[i].id); if (!m || m.r !== last) teams.splice(i, 1); }
    }
    return { id, name: t.name, fmt: R.fmt, rn: R.rounds, bo: t.bo || 1, boF: t.boF || null, st: t.st, at: t.at || 0, champ: R.champ, standings: ih ? (R.standings || []).map(p => Object.assign({}, p, { me: p.k === me })) : R.standings, myTeam, teams,
      rounds: R.byRound.map(r => ({ name: r.name, matches: r.matches.filter(m => m.state !== 'void').map(m => ({ id: m.id, no: m.no, a: m.ta, b: m.tb, sa: m.sa, sb: m.sb, win: m.win, state: m.state, how: m.how, bo: m.bo, n: m.games.length, when: whenOf(m.id),
        mode: m.mode, mine: ih ? (mineSet.has(m.a) || mineSet.has(m.b)) : !!(myTeam && (m.a === myTeam || m.b === myTeam)), cur: cur.tid === id && cur.mid === m.id })) })) };
  });
  return { ok: true, list, canStart: !!(config.isHost && room), inRoom: !!room, cur: cur.tid ? { tid: cur.tid, mid: cur.mid } : null, web: community ? community.id : null };   // 🏆 v0.1.332 web = 대회 페이지(todaynaejeon.pages.dev/t/{서버}) · 기본 서버는 없음
}
// 🗑️ v0.1.352 「이 방에서 시작」(방장이 아무 방에서 대회 경기를 올리던 v0.1.291 방식) 뺌 = 경기 방은 운영 보드가 열고 선수는 자동 입장(v0.1.344) · 같은 경기가 두 방으로 갈라질 수 있었음
// 🗺️ 대회 게임 = 운영 보드 「참가자·점수」의 계산 방법(pcfg.game sr|aram) · 정해 둔 대회만(옛 대회 = 대기실 그대로) · 협곡 픽 방식 = 지금 고른 것 · 없으면 토너먼트 교차 선택
function tnGameUp(t) {
  const g = t && t.pcfg && (t.pcfg.game === 'sr' || t.pcfg.game === 'aram') ? t.pcfg.game : t ? 'sr' : null;   // 🗺️ 2026-12-04 안 정한 대회 = 협곡 토너먼트 교차 선택(사장님 시험: 게임을 안 정해 아수라장 로비가 만들어졌음)
  if (!g) return {};
  return g === 'sr' ? { game: 'sr', srPick: srPickOf(lobbyRaw && lobbyRaw.game === 'sr' ? lobbyRaw.srPick : SR_PICK_DEF) } : { game: null, srPick: null };
}
const tnSeries = () => { const sc = lobbyRaw && lobbyRaw.series; return sc && sc.tid ? sc : null; };   // 지금 대기실이 대회 경기인지
// 🏟️ 2026-12-03 대회 경기 방(사장님: 대회 운영에서 「대회 시작」 → 경기마다 방이 자동으로 · 선수는 롤·앱이 켜져 있으면 그 방으로 자동 접속 · 두 팀이 다 모이면 자동으로 롤 로비·1팀/2팀까지)
//   방 = 운영 보드가 만듦: roomList/{tm_대회_경기} = {name, tm: '대회|경기', by 운영진, …} + rooms/{…}/lobby = {series(대회 경기), mode manual, game}
//     (규칙: tm 칸은 운영자만 · 운영자 말고는 tm 방을 못 지움 = 비어 있어도 경기가 끝날 때까지 남음)
//   ① 자동 입장(모든 앱 · 3초 박자 · 15초마다) = 이 대회 등록 선수(팀장·선수·후보)고 내 팀의 다음 경기 방이 열려 있으면 → 방 밖이면 바로 · 다른 방이면 판 진행 중이 아닐 때 옮김
//      내가 그 방에서 직접 나가면 10분 동안은 다시 안 끌어옴
//   ② 방장 = 운영진이 정한 사람(lobby/thost) → 없으면 대진표 왼쪽 팀(1팀) 팀장 → 그 사람이 방에 없으면 예전처럼 남은 사람이 이어받음 · 정한 사람이 들어오면 지금 방장이 넘김
//   ③ 자동 시작(방장 앱) = 두 팀 등록 선수가 5명씩(팀장 → 선수 → 후보 순) 방에 있으면 lobby/tready(30초 · 운영진 「지금 시작」 = 5초) → 진영 줄다리기(lobby/tside = 두 팀장 · 이긴 쪽 = 블루 1팀)
//      → 대기실 series·sides를 그 진영대로 → lobbyStart(등록 선수 확인 → 팀 확정) → 그 뒤는 보통 내전과 같음(롤 로비 만들기·초대·자동 수락·자리 이동·디스코드)
//      3·5판 = 판이 끝나면(결과) 다시 다 모였는지 → 카운트다운 → 줄다리기(판마다 진영 다시) · 투표는 90초 지나면 자동 마감 · lobby/thold = 멈춤(운영진·방장)
const TM_PRE = 'tm_';
const tmRid = (tid, mid) => TM_PRE + String(tid) + '_' + String(mid);
const tmRoomOn = () => !!(room && String(room.id).startsWith(TM_PRE));
// 🔒 v0.1.401 큐 서버(커뮤니티 서버 = 대회 중심)·대회 경기 방 = 롤 자리 자동 이동·롤 로비 자동으로 만들기·방장 초대 자동 수락을 설정과 상관없이 늘 켬(사장님: 한 사람이 꺼 두면 대회가 안 돌아감) · ⚙ 설정에서도 숨김(settingsView locked)
const lolLocked = () => !!community || tmRoomOn();
const _tmLeft = {};
let _tmAuto = false, _tmJoinAt = 0, _tmFetchAt = 0, _tmStartBusy = false, _tmVoteAt = 0;
// 🏟️ v0.1.362 자동 입장 빠르게·흔들리지 않게(사장님: 운영 보드에서 진행했을 때 애들 옮기는 속도가 엄청 느림 · 12-03 기록으로 원인 셋)
//   ① 새로 시작한 대회는 60초마다 받는 대회 자료에서야 알게 됨(실측 54초) → 처음 보는 경기 방(roomList의 tm_…)이 생기면 바로 대회 자료를 다시 받음
//      방 밖 = 방 목록 실시간 사본으로 3초마다(통신 없음) · 방 안 = 15초마다 방 목록 이름만(shallow) 읽음
//   ② 진행 중 대회 둘에 같은 사람이 있으면 「가장 앞 라운드」가 같아 받을 때마다 순서가 바뀌어 1분마다 두 방을 오감 → 지금 방이 내 경기 방 중 하나면 그대로 · 고를 땐 늦게 시작한 대회 먼저
//   ③ 운영진이 경기 방을 닫았다 다시 열면 「직접 나간 방」으로 쳐서 10분 동안 안 들어감 → 직접 나가기·다른 방 고르기(_tmUser)만 직접 나간 것으로
let _tmUser = false, _tmSeen = null, _tmForceAt = 0, _tmShallowAt = 0;
function tmMine() {   // 내 팀의 남은 대회 경기 후보(두 팀이 정해졌고 안 끝난 경기) · 앞 라운드 → 늦게 만든 대회 순
  if (!account || !_tn.raw) return [];
  const out = [];
  for (const [tid, t] of Object.entries(_tn.raw)) {
    if (!t || t.st !== 'live' || !t.teams) continue;
    const my = new Set(Object.keys(t.teams).filter(id => t.teams[id] && t.teams[id].mem && t.teams[id].mem[account.puuid])); if (!my.size) continue;   // 🎲 v0.1.353 운영 내전 = 판마다 내 팀이 다름 → 내 팀 전부
    let R; try { R = tourney.resolve(t); } catch (_) { continue; }
    for (const m of Object.values(R.matches || {})) if (m && m.a && m.b && m.state !== 'done' && (my.has(m.a) || my.has(m.b))) out.push({ tid, mid: m.id, r: m.r, at: Number(t.at) || 0, rid: tmRid(tid, m.id) });
  }
  return out.sort((a, b) => a.r - b.r || b.at - a.at || (a.rid < b.rid ? -1 : 1));
}
function tmNewRooms(ids) {   // 처음 보는 대회 경기 방이 있으면 true(처음 한 번은 기준만 잡음)
  const tm = ids.filter(k => String(k).startsWith(TM_PRE));
  const fresh = _tmSeen ? tm.filter(k => !_tmSeen.has(k)) : [];
  _tmSeen = new Set(tm);
  return fresh.length > 0;
}
async function tmJoinTick() {
  if (!account || !_live || banOn() || !pubOk() || Date.now() - _tmJoinAt < (room ? 15000 : 3000)) return;
  _tmJoinAt = Date.now();
  if (!community) return;
  const live = !room && MIR.roomList && MIR.roomList.ready;   // 방 밖 = 방 목록 실시간 사본(통신 없음)
  let ids = null;
  if (live) ids = Object.keys(roomListRaw || {});
  else if (Date.now() - _tmShallowAt >= 15000) { _tmShallowAt = Date.now(); const k = await getJson(`${FIREBASE_DB}/${CT}/roomList.json?shallow=true`).catch(() => null); if (k && typeof k === 'object' && !k.error) ids = Object.keys(k); }
  const fresh = ids ? tmNewRooms(ids) : false;
  if (fresh && Date.now() - _tmForceAt > 5000) { _tmForceAt = _tmFetchAt = Date.now(); await tnFetch(true).catch(() => null); }   // 새 경기 방 = 대회 자료 바로 다시
  else if (Date.now() - _tmFetchAt > 60000) { _tmFetchAt = Date.now(); await tnFetch(false).catch(() => null); }   // 대진(다음 경기 상대)이 바뀌었을 수 있음
  const cands = tmMine(); if (!cands.length) return;
  if (room && cands.some(c => c.rid === room.id)) return;   // 이미 내 경기 방 중 하나
  for (const want of cands) {
    if (_tmLeft[want.rid] && Date.now() - _tmLeft[want.rid] < 600000) continue;   // 직접 나간 방
    if (ids && !ids.includes(want.rid)) continue;   // 아직 안 열림
    const r = live ? (roomListRaw || {})[want.rid] : await getJson(`${FIREBASE_DB}/${CT}/roomList/${want.rid}.json`).catch(() => null);
    if (!r || !r.name || !r.tm) continue;
    if (room && (inGame || (sessionData && ['draft', 'teams', 'vote'].includes(sessionData.phase)))) { if (_tmLeft['n' + want.rid] !== room.id) { _tmLeft['n' + want.rid] = room.id; if (!barNote('TOURNAMENT', '대회 경기 방이 열렸습니다', `${r.name} · 이 판이 끝나면 옮겨 갑니다`)) broadcast('tm-note', { text: `대회 경기 방 「${r.name}」이 열렸습니다 · 이 판이 끝나면 옮겨 갑니다` }); } return; }
    console.log('[tm] 대회 경기 방으로 자동 입장 →', r.name, room ? `(있던 방 ${room.name}에서 나옴)` : '');
    _tmAuto = true;
    try { if (room) await roomLeave(true); const j = await roomJoin(want.rid, null, r.pw); if (!j.ok) console.log('[tm] 자동 입장 실패', j.err); else if (!barNote('TOURNAMENT', '대회 경기 방에 들어왔습니다', `${r.name} · 두 팀이 다 모이면 자동으로 시작합니다`)) broadcast('tm-note', { text: `대회 경기 방 「${r.name}」에 들어왔습니다 · 두 팀이 다 모이면 자동으로 시작합니다` }); }
    finally { _tmAuto = false; }
    return;
  }
}
function tmMatch() {   // 지금 방의 대회 경기 {t, m(대진표 기준 a·b)} — 대기실 series 또는 방 이름표(tm_대회_경기)
  if (!tmRoomOn()) return null;
  const sc = tnSeries(), rl = (roomListRaw || {})[room.id], tm = String((rl && rl.tm) || '').split('|');
  const tid = sc ? sc.tid : tm[0], mid = sc ? sc.mid : tm[1];
  const t = tid && _tn.raw && _tn.raw[tid]; if (!t) return null;
  let m = null; try { m = tourney.resolve(t).matches[mid]; } catch (_) {}
  return m && m.a && m.b ? { t, m, tid, mid } : null;
}
// 🎲 v0.1.353 한 팀이 모여야 하는 인원 = 대회 5명 · 운영 내전은 그 판에 넣은 인원(팀 인원을 1~5명으로 정할 수 있음)
function tmNeed(t, m) { if (!t || t.fmt !== 'ih') return tourney.MAIN_MAX; const c = id => Object.values(((t.teams || {})[id] || {}).mem || {}).filter(v => v && v.r !== 'sub').length; return Math.max(1, Math.min(tourney.MAIN_MAX, Math.min(c(m.a), c(m.b)) || tourney.MAIN_MAX)); }
function tmRoster(t, m) {   // 방에 있는 등록 선수(팀장 → 선수 → 후보 · 5명까지) · 빠진 등록 선수 이름
  const here = room ? roomMembers(room.id) : [], out = {};
  for (const side of ['a', 'b']) {
    const id = m[side], mem = (t.teams[id] && t.teams[id].mem) || {};
    const ins = here.filter(x => mem[x.key]).sort((x, y) => (TN_ROLE[mem[x.key].r || ''] ?? 1) - (TN_ROLE[mem[y.key].r || ''] ?? 1));
    const play = ins.slice(0, tourney.MAIN_MAX), cap = ins.find(x => mem[x.key].r === 'cap') || play[0] || null;
    const miss = Object.entries(mem).filter(([k, v]) => v && v.r !== 'sub' && !here.some(x => x.key === k)).map(([k, v]) => String(v.n || (((presenceRaw || {})[k]) || {}).name || '선수').slice(0, 16));
    out[side] = { id, name: (t.teams[id] && t.teams[id].name) || '', play, cap, miss, capKey: (Object.entries(mem).find(([, v]) => v && v.r === 'cap') || [])[0] || null };
  }
  return out;
}
function tmHostWant() {   // 이 방 방장이 될 사람(계정 번호)
  const x = tmMatch(); if (!x) return null;
  const L = lobbyRaw || {};
  if (L.thost && /^[0-9a-f-]{30,}$/i.test(String(L.thost))) return String(L.thost);
  const mem = (x.t.teams[x.m.a] && x.t.teams[x.m.a].mem) || {};
  return (Object.entries(mem).find(([, v]) => v && v.r === 'cap') || [])[0] || null;
}
function tmView() {   // 대기실 화면용(대회 경기 방만)
  const x = tmMatch(); if (!x) return null;
  const L = lobbyRaw || {}, R = tmRoster(x.t, x.m), need = tmNeed(x.t, x.m);
  return { ready: L.tready && L.tready.until ? { until: Number(L.tready.until) } : null, side: L.tside && L.tside.at ? { at: Number(L.tside.at), a: String(L.tside.a || ''), b: String(L.tside.b || ''), ta: String(L.tside.ta || ''), tb: String(L.tside.tb || ''), w: L.tside.w === 2 ? 2 : 1, k: String(L.tside.k || ''), until: Number(L.tside.at) + FP_MS + TM_PICK_MS, pick: tpickSide(L), auto: !!(L.tpick && L.tpick.auto) } : null, hold: !!L.thold, holdErr: tholdErr(L), resFail: !!(L.tresFail && L.tresFail.gid),
    a: { name: R.a.name, have: R.a.play.length, need, miss: R.a.miss.slice(0, 5) }, b: { name: R.b.name, have: R.b.play.length, need, miss: R.b.miss.slice(0, 5) },
    dc: _dcMember && _dcMember.cat && (_dcMember.isHall || (dcSlot() && _dcMember.slot === dcSlot())) ? _dcMember.cat : null };   // 🏟️ 2026-12-04 대강당이면 「대강당」   // 🏟️ v0.1.349 디스코드 경기 카테고리 이름(중계가 찾았을 때만)
}
const tholdErr = L => (L && L.thold && typeof L.thold === 'object' && L.thold.err) ? String(L.thold.err).slice(0, 80) : '';   // 🩹 v0.1.415 thold = true(운영진 멈춤) | {err, at}(시작 실패로 멈춤)
async function tmStartTick() {   // 방장 앱 — 다 모였는지 → 카운트다운 → 진영 줄다리기 → 팀 확정
  if (!config.isHost || !tmRoomOn() || _tmStartBusy) return;
  const x = tmMatch(); if (!x) return;
  const me = account && account.puuid, want = tmHostWant();
  if (want && want !== me && room && roomMembers(room.id).some(m => m.key === want)) { console.log('[tm] 정해진 방장에게 넘김'); handHost(want).catch(() => {}); return; }
  if (want !== me && me && !tmOnRoster(x, me)) { const nx = hostNext(roomMembers(room.id)); if (nx && nx.key !== me && tmOnRoster(x, nx.key)) { console.log('[tm] 등록 선수에게 방장 넘김'); handHost(nx.key).catch(() => {}); return; } }   // 🩹 v0.1.411 관전·운영진이 방장이 됐으면 등록 선수에게
  const s = sessionData, L = lobbyRaw || {}, now = Date.now();
  if (s && s.phase === 'vote' && s.game && s.game.at && now - s.game.at > 90000 && now - _tmVoteAt > 20000) { _tmVoteAt = now; console.log('[tm] 투표 90초 → 자동 마감'); closeVote().catch(() => {}); return; }
  if (inGame || (s && ['draft', 'teams', 'vote'].includes(s.phase)) || x.m.state === 'done' || (lobbyPhase && !['None', 'Lobby'].includes(lobbyPhase))) return;
  if (s && s.series && s.series.done && s.series.mid === x.mid) return;
  const up = o => { lobbyLocal(Lx => Object.assign(Lx, o)); return fbUpdate(`${RP()}/lobby`, o).catch(() => null); };
  if (L.thold) { if (L.tready || L.tside) await up({ tready: null, tside: null }); return; }
  const R = tmRoster(x.t, x.m), need = tmNeed(x.t, x.m), full = R.a.play.length >= need && R.b.play.length >= need;
  { const gu = tnGameUp(x.t); if (gu.game === 'sr' ? L.game !== 'sr' : (gu.hasOwnProperty('game') && L.game)) { console.log('[tm] 대기실 게임을 대회 게임으로', gu.game || '아수라장'); await up(gu); } }   // 🗺️ 대회 게임과 다르면 맞춤(「롤 로비 만들기」도 대회 게임으로)
  if (!L.tside) {   // 🏟️ 기다리는 동안 = 등록 선수를 자기 팀 자리에(대기실 series 진영대로 · 줄다리기 뒤 다시 정함) · 바뀔 때만 씀
    const flip = L.series && L.series.ta === x.m.b, want = {}; R.a.play.forEach(p => { want[fbKeyOf(p.name)] = flip ? 'teamB' : 'teamA'; }); R.b.play.forEach(p => { want[fbKeyOf(p.name)] = flip ? 'teamA' : 'teamB'; });
    const cur = L.sides || {}; if (Object.keys(want).length && (Object.keys(cur).length !== Object.keys(want).length || Object.keys(want).some(k => cur[k] !== want[k]))) await up({ sides: want, mode: 'manual' });
  }
  const go = Number(L.tgo) || 0, forced = go > now - 600000 && R.a.play.length && R.b.play.length;
  if (!full && !forced) { if (L.tready || L.tside) await up({ tready: null, tside: null }); return; }
  _tmStartBusy = true;
  try {
    if (!L.tready || !L.tready.until) { console.log('[tm] 다 모임 → 카운트다운', forced && !full ? '(운영진 지금 시작)' : ''); await up({ tready: { at: now, until: now + (forced ? 5000 : 30000) }, tside: null }); return; }
    if (now < L.tready.until) return;
    if (!L.tside || !L.tside.at || L.tside.at < L.tready.at) {
      const w = !app.isPackaged && /^[12]$/.test(process.env.TN_TM_SIDE || '') ? Number(process.env.TN_TM_SIDE) : Math.random() < 0.5 ? 1 : 2;   // 🧪 개발 시험만 진영 고정(TN_TM_SIDE)
      const wc = w === 1 ? R.a.cap : R.b.cap;
      await up({ tside: { at: now, a: (R.a.cap && R.a.cap.name) || R.a.name, b: (R.b.cap && R.b.cap.name) || R.b.name, ta: R.a.name, tb: R.b.name, w, k: (wc && wc.key) || '' }, tpick: null });
      console.log('[tm] 진영 줄다리기 →', w === 1 ? R.a.name : R.b.name, '승리(진영 선택권)'); return;
    }
    if (now < L.tside.at + FP_MS + 400) return;
    const pk = tpickSide(L);   // 🏟️ 2026-12-03 사장님: 진영은 줄다리기 이긴 팀장이 고름
    if (!pk) { if (now < L.tside.at + FP_MS + TM_PICK_MS) return; await up({ tpick: { side: 'blue', at: now, auto: true, for: L.tside.at } }); console.log('[tm] 진영 안 고름 → 블루'); return; }
    const win = L.tside.w === 2 ? 'b' : 'a', blue = pk === 'blue' ? win : (win === 'a' ? 'b' : 'a'), red = blue === 'a' ? 'b' : 'a', multi = Object.values(x.t.matches || {}).filter(q => q.r === x.m.r).length > 1;
    const c = serCfg({ bo: x.m.bo, a: R[blue].name, b: R[red].name, tid: x.tid, mid: x.mid, ta: x.m[blue], tb: x.m[red], tn: x.t.name, rn: x.m.rn + (multi ? ` ${x.m.no}경기` : '') });
    const sides = {}; R[blue].play.forEach(p => { sides[fbKeyOf(p.name)] = 'teamA'; }); R[red].play.forEach(p => { sides[fbKeyOf(p.name)] = 'teamB'; });
    await up(Object.assign({ series: c, sides, mode: 'manual', captains: null, tready: null, tgo: null }, tnGameUp(x.t)));
    console.log('[tm] 진영', R[win].name, '팀장이', pk === 'blue' ? '블루' : '레드', '고름' + (L.tpick.auto ? '(시간 지나 자동)' : ''));
    for (const p of [...R.a.play, ...R.b.play]) await fbSet(`${RP()}/lobby/join/${p.key}`, null).catch(() => {});   // 관전으로 둔 사람도 이번 판 참가
    const r = await lobbyStart();
    console.log('[tm] 대회 경기 시작', R[blue].name, '(블루) vs', R[red].name, r && r.ok ? '' : '실패 ' + (r && r.err));
    if (!r || !r.ok) await up({ thold: { err: String((r && r.err) || '알 수 없는 오류').slice(0, 80), at: Date.now() } });   // 계속 다시 시도하지 않게 멈춤(운영진·방장이 확인) · 🩹 v0.1.415 실패 이유를 같이(예전 = true만 → 「운영진이 멈춰 두었습니다」로 보임) · 운영진 멈춤 = true 그대로
  } finally { _tmStartBusy = false; }
}
// ⏱️ v0.1.413 대회 경기 = 롤 「게임 시작」(챔피언 선택) 자동 카운트다운(사장님: 롤 로비가 만들어지고 두 팀이 모두 자기 팀 자리에 앉으면 그때부터 3분 · 모르는 사람이 있으면 시작 안 함 · 시간은 언제든 바꿀 수 있게 · 계속 확인해도 과부하 없이)
//   확인 = 브릿지가 이미 1초마다 이 PC 롤에서 읽어 둔 대기방 값(lobbyCust: 1팀·2팀 자리 계정 · 로비 안 사람 · 초대 상태)만 봄 = 서버·롤에 따로 묻지 않음 · 방장 앱만
//   서버(rooms/{방}/lobby/tcs)에는 상태가 바뀔 때만 씀(기다림 줄은 2초에 한 번까지) → 방 사람 모두 같은 남은 시간을 클라 위 가로줄에서 봄
//   tcs = {st:'wait', why('lobby' 롤 로비 없음|'leader' 방장이 로비 주인 아님|'miss' 빈 자리|'unk' 모르는 사람), ha·hb(자리에 앉은 수), na·nb(팀 인원), miss(이름 4), nm, unk}
//       | {st:'go', at, until, sec, rec(팟지 녹화가 끝나길 기다림)} | {st:'start'} | {st:'fail'} | {st:'hold'(운영진 멈춤)} · 모두 tf = 팀 결성 시각(판마다 새로)
//   시간 = 운영 보드 대회 설정 「자동 게임 시작」(대회 칸 asec 초 · 없으면 180 · 0 = 끔 = 방장이 직접) · 카운트다운 중 빠지면(3초 넘게) 취소 → 다시 다 모이면 처음부터
//   시작 = 롤 대기방 「게임 시작」 버튼과 같은 요청(rcp-fe-lol-parties enterChampSelect = POST /lol-lobby/v1/lobby/custom/start-champ-select · 2026-12-08 롤 화면 파일에서 확인)
const TM_GO_DEF = 180;
const tmGoSec = t => { const v = t && t.asec; if (v === 0 || v === '0') return 0; const n = Number(v); return n >= 10 && n <= 1800 ? Math.round(n) : TM_GO_DEF; };
let _tcsBusy = false, _tcsBad = 0, _tcsSig = '', _tcsWAt = 0;
function tmLolCheck(s) {
  const ids = s.ids || {}, me = account && account.puuid, pk = n => ids[fbKeyOf(n)] || null;
  const A = (s.teamA || []).map(n => [n, pk(n)]), B = (s.teamB || []).map(n => [n, pk(n)]);
  const base = { na: A.length, nb: B.length, ha: 0, hb: 0, miss: [], nm: 0, unk: 0 };
  if (lobbyPhase !== 'Lobby' || lobbyCustom !== true || !lobbyCust) return Object.assign(base, { ok: false, why: 'lobby' });
  if (lobbyCust.inv == null) return Object.assign(base, { ok: false, why: 'leader' });   // 초대 상태는 롤 로비 주인일 때만 읽힘(브릿지)
  const t1 = new Set(lobbyCust.t1 || []), t2 = new Set(lobbyCust.t2 || []);
  const offA = A.filter(([, p]) => !p || !t1.has(p)), offB = B.filter(([, p]) => !p || !t2.has(p)), miss = [...offA, ...offB].map(([n]) => String(n).slice(0, 16));
  const allow = new Set([...A, ...B].map(x => x[1]).filter(Boolean)); (s.spectators || []).forEach(n => { const p = pk(n); if (p) allow.add(p); }); if (me) allow.add(me);
  const unk = (lobbyCust.ids || []).filter(p => !allow.has(p)).length;
  const ok = A.length > 0 && B.length > 0 && !miss.length && !unk;
  return Object.assign(base, { ok, why: ok ? '' : miss.length ? 'miss' : unk ? 'unk' : 'team', ha: A.length - offA.length, hb: B.length - offB.length, miss: miss.slice(0, 4), nm: miss.length, unk });
}
async function tmGameTick() {
  if (!config.isHost || !room || _tcsBusy || !tmRoomOn() || !bridge || !bridge.lcuRaw) return;
  const s = sessionData, L = lobbyRaw || {}, C = L.tcs || null, now = Date.now();
  const put = v => { lobbyLocal(Lx => { Lx.tcs = v; }); return fbUpdate(`${RP()}/lobby`, { tcs: v }).catch(() => null); };
  const live = !!(s && s.phase === 'teams' && s.teamsFormedAt && s.mode !== 'normal' && L.series && L.series.tid);
  if (!live || inGame || (lobbyPhase && !['None', 'Lobby'].includes(lobbyPhase))) { if (C) { _tcsSig = ''; await put(null); } return; }   // 챔피언 선택이 시작됐거나 판이 끝남 = 지움
  if (C && C.tf !== s.teamsFormedAt) { _tcsSig = ''; await put(null); return; }
  const x = tmMatch(), sec = tmGoSec(x && x.t);
  if (!sec) { if (C) await put(null); return; }   // 운영 보드에서 끔 = 방장이 직접
  if (L.thold) { const he = tholdErr(L); if (!C || C.st !== 'hold' || (C.err || '') !== he) await put(Object.assign({ st: 'hold', tf: s.teamsFormedAt, at: now }, he ? { err: he } : {})); return; }
  if (C && (C.st === 'start' || C.st === 'fail')) return;   // 시작했거나 실패 = 챔피언 선택으로 넘어가거나 판이 바뀔 때까지 그대로
  const k = tmLolCheck(s);
  if (C && C.st === 'go') {
    if (k.ok) {
      _tcsBad = 0;
      if (now < C.until) return;
      if (replayBusy || recState) { if (!C.rec) await put(Object.assign({}, C, { rec: true })); return; }   // 팟지 녹화 중 챔피언 선택이 시작되면 녹화를 버림 → 끝난 뒤 바로
      _tcsBusy = true;
      try {
        const r = await bridge.lcuRaw('POST', '/lol-lobby/v1/lobby/custom/start-champ-select').catch(() => null);
        if (lolOk(r)) { console.log('[tcs] 카운트다운 끝 → 챔피언 선택 시작'); await put({ st: 'start', tf: s.teamsFormedAt, at: Date.now() }); }
        else { console.log('[tcs] 챔피언 선택 시작 실패', r && r.status, JSON.stringify((r && r.data) || '').slice(0, 160)); await put({ st: 'fail', tf: s.teamsFormedAt, at: Date.now() }); }
      } finally { _tcsBusy = false; }
      return;
    }
    if (!_tcsBad) _tcsBad = now;
    if (now - _tcsBad < 3000) return;   // 자리 옮기는 순간 등 잠깐 빠진 건 봐줌
    _tcsBad = 0; console.log('[tcs] 롤 로비 자리가 바뀜 → 카운트다운 취소', k.why, k.miss.join(', '), k.unk ? `모르는 사람 ${k.unk}` : '');
  }
  if (k.ok) { console.log('[tcs] 두 팀 모두 롤 로비 자기 팀 자리 → 카운트다운', sec, '초'); _tcsSig = ''; await put({ st: 'go', tf: s.teamsFormedAt, at: now, until: now + sec * 1000, sec }); return; }
  const w = { st: 'wait', tf: s.teamsFormedAt, why: k.why, ha: k.ha, hb: k.hb, na: k.na, nb: k.nb, miss: k.miss, nm: k.nm, unk: k.unk }, sig = JSON.stringify(w);
  if (C && C.st === 'wait' && sig === _tcsSig) return;
  if (now - _tcsWAt < 2000) return;
  _tcsSig = sig; _tcsWAt = now; await put(Object.assign(w, { at: now }));
}
setInterval(() => { if (config.isHost && room) tmGameTick().catch(e => console.log('[tcs] 오류', e && e.message)); }, 1000);   // 메모리 값만 봄(통신 = 상태가 바뀔 때만)
// 🩹 v0.1.411 고른 진영 = 그 줄다리기(tside.at)에 묶음(for) — 예전엔 고른 사람 PC 시각(at)이 방장 PC의 줄다리기 시각보다 뒤인지로 봐서 두 PC 시계가 몇 초 어긋나면 고른 게 무시되고 자동 블루(옛 앱이 쓴 칸 = for 없음 → 예전처럼 시각으로)
const tpickSide = L => { const T = L && L.tside, P = L && L.tpick; if (!T || !T.at || !P || (P.side !== 'blue' && P.side !== 'red')) return null; return (P.for != null ? Number(P.for) === Number(T.at) : P.at >= T.at) ? P.side : null; };
const TM_PICK_MS = 20000;   // 🏟️ 진영 고르기 시간(줄다리기 끝난 뒤)
// 🏟️ v0.1.376 진영 줄다리기가 시작되면 왼쪽 창을 펼쳐 보여 줌(접어 두면 이긴 팀장이 고르기 창을 못 보고 자동 블루가 됨) · 줄다리기마다 한 번
let _tmNudge = 0;
setInterval(() => { try { const T = (lobbyRaw || {}).tside; if (!T || !T.at || T.at === _tmNudge || inGame || !account || !tmRoomOn() || Date.now() - T.at > FP_MS + TM_PICK_MS) return; _tmNudge = T.at; userHid = false; unfoldL(); showOverlay(); } catch (_) {} }, 1000);
ipcMain.handle('tm-pick', async (_e, side) => {   // 🏟️ 줄다리기 이긴 팀장 = 블루(1팀)/레드(2팀) 고르기
  const L = lobbyRaw || {}, T = L.tside;
  if (!tmRoomOn() || !account || !T || !T.at) return { ok: false, err: '진영을 고를 때가 아닙니다' };
  if (String(T.k || '') !== account.puuid) return { ok: false, err: '줄다리기에서 이긴 팀장만 고를 수 있습니다' };
  if (tpickSide(L)) return { ok: false, err: '이미 골랐습니다' };
  const v = { side: side === 'red' ? 'red' : 'blue', by: account.puuid, at: Date.now(), for: T.at };
  lobbyLocal(Lx => { Lx.tpick = v; });
  return lobbyWrite(fbUpdate(`${RP()}/lobby`, { tpick: v }));
});
ipcMain.handle('tm-hold', async (_e, on) => {   // 방장: 자동 시작 멈춤/다시
  if (!config.isHost || !tmRoomOn()) return { ok: false, err: '대회 경기 방의 방장만 할 수 있습니다' };
  lobbyLocal(L => { L.thold = on ? true : null; L.tready = null; L.tside = null; });
  return lobbyWrite(fbUpdate(`${RP()}/lobby`, { thold: on ? true : null, tready: null, tside: null }));
});
async function tourneyCancel() {   // 👑 방장: 대회 경기 고른 것 취소(대기실을 보통 내전으로)
  if (!config.isHost) return { ok: false, err: '방장만 할 수 있습니다' };
  lobbyLocal(L => { L.series = null; });
  return lobbyWrite(fbSet(`${RP()}/lobby/series`, null));
}
async function lobbySidesClear() {
  if (!config.isHost) return { ok: false, err: '방장만 할 수 있습니다' };
  lobbyLocal(L => { L.sides = null; });
  return lobbyWrite(fbSet(`${RP()}/lobby/sides`, null));
}
async function lobbyStart() {   // ▶ 방장: 참가자로 팀 짜기 시작(대기실에서 정한 방식)
  if (!config.isHost) return { ok: false, err: '방장만 시작할 수 있습니다' };
  const [L, P] = await Promise.all([fetchLobby(), fetchPresence()]);
  lobbyRaw = L || null; presenceRaw = P || null;
  const v = lobbyView(), names = v.members.filter(m => m.st === 'in').map(m => m.name);
  if (names.length < 2) return { ok: false, err: `참가자가 2명 이상이어야 합니다 (지금 ${names.length}명)` };
  if (v.mode === 'normal') return { ok: false, err: '일반판은 시작 버튼 없이 같은 팀으로 큐를 잡으면 됩니다' };
  if (v.series && v.series.tid) {   // 🏆 v0.1.291 대회 경기 = 두 팀 다 그 팀 등록 선수만(5명까지) · 팀에 안 넣은 사람은 관전
    const sc = v.series, raw = await tnFetch(true), t = raw && raw[sc.tid], m = t && t.st === 'live' ? tourney.resolve(t).matches[sc.mid] : null;
    if (!m || !((m.a === sc.ta && m.b === sc.tb) || (m.a === sc.tb && m.b === sc.ta))) return { ok: false, err: '대회 경기를 찾지 못했습니다 · 「대회」 탭에서 다시 골라 주세요' };   // 🏟️ 진영 줄다리기로 뒤집혀도 됨
    if (m.state === 'done') return { ok: false, err: '이미 끝난 경기입니다' };
    const keyOf = n => (v.members.find(x => x.name === n) || {}).key;
    for (const [team, tmId, nm] of [['teamA', sc.ta, sc.a], ['teamB', sc.tb, sc.b]]) {
      const list = names.filter(n => v.sides[n] === team), mem = (t.teams[tmId] && t.teams[tmId].mem) || {};
      if (!list.length) return { ok: false, err: `${nm} 팀에 선수가 없습니다` };
      if (list.length > tourney.MAIN_MAX) return { ok: false, err: `${nm} 팀은 ${tourney.MAIN_MAX}명까지 출전합니다` };
      const bad = list.find(n => !mem[keyOf(n)]);
      if (bad) return { ok: false, err: `${bad}님은 ${nm} 팀 등록 선수가 아닙니다` };
    }
    const A = names.filter(n => v.sides[n] === 'teamA'), B = names.filter(n => v.sides[n] === 'teamB');
    return writeTeams(A, B, names.filter(n => !v.sides[n]), 'manual');
  }
  // 🪑 v0.1.264 자리 10칸(방식마다 자리만 제한 · 사장님) = 앉은 순서대로 10명 · 11번째부터는 이번 판 관전(대기실 「대기」 줄과 같은 사람)
  const seatOf = (list, keep) => { if (list.length <= SEATS) return [list, []]; const s = list.slice(0, SEATS), x = list.slice(SEATS); for (const k of keep || []) { const i = x.indexOf(k); if (i < 0) continue; const j = s.map(n => (keep || []).includes(n)).lastIndexOf(false); if (j < 0) break; x.splice(i, 1, s[j]); s[j] = k; } return [s, x]; };
  if (v.mode === 'draft') {
    if (!v.captains.teamA || !v.captains.teamB) return { ok: false, err: '팀장 2명을 정해주세요' };
    const [seated, extra] = seatOf(names, [v.captains.teamA, v.captains.teamB]);   // 팀장은 늘 자리 안
    return startDraft(seated, [v.captains.teamA, v.captains.teamB], extra);
  }
  if (v.mode === 'manual') {
    const A = names.filter(n => v.sides[n] === 'teamA'), B = names.filter(n => v.sides[n] === 'teamB'), none = names.length - A.length - B.length;
    if (none) return { ok: false, err: `아직 팀을 안 정한 사람이 ${none}명 있습니다` };
    if (!A.length || !B.length) return { ok: false, err: '두 팀에 한 명 이상씩 넣어주세요' };
    return writeTeams(A, B, [], 'manual');
  }
  const [seated, extra] = seatOf(names);
  return startTeamBuild(seated, v.mode === 'balance' ? 'balance' : 'random', extra);
}
async function lobbyReopen() {   // 👑 지금 판을 접고 대기실로(팀은 남겨둬서 「같은 팀으로 한 판 더」 가능)
  if (!config.isHost) return { ok: false, err: '방장만 할 수 있습니다' };
  if (!sessionData) return { ok: true };
  const r = await fbUpdate(`${RP()}/session`, { phase: 'lobby', pendingEog: null });
  pollSession();
  return r;
}

// 없을 때만 생성(조건부 PUT) — 같은 경기를 두 기기가 동시에 기록해도 한 번만 저장(412=이미 있음)
// 🛡️ v0.1.97: 새 경기 기록엔 서버 시각 sv — 규칙이 sv 6시간 안에만 투표·팟지 칸 쓰기 허용(지난 경기 결과 못 바꿈 · PC 시계가 틀려도 정확)
const withSv = rec => Object.assign({}, rec, { sv: { '.sv': 'timestamp' } });
async function fbPutIfAbsent(pathStr, value) {
  if (pathBad(pathStr)) return { ok: false, err: '잘못된 경로' };
  const tok = await tokFor(pathStr);
  if (!tok) return { ok: false, err: '인증 실패(네트워크 확인)' };
  const u = new URL(`${baseFor(pathStr)}/${pathStr}.json${authQ(tok)}`);   // ⚠️ 조건부(if-match) + print=silent = Firebase 400(2026-11-30 실측) → 여기는 응답을 받음
  const data = JSON.stringify(value);
  const status = await new Promise(resolve => {
    const req = https.request({ hostname: u.hostname, path: u.pathname + u.search, method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), 'if-match': 'null_etag' } }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', () => resolve(0));
    req.setTimeout(15000, () => { req.destroy(); resolve(0); });
    req.write(data); req.end();
  });
  if (wOk(status)) return { ok: true };
  if (status === 412) return { ok: false, conflict: true };
  if (status === 401 || status === 403) dropFor(pathStr);
  return { ok: false, err: `쓰기 실패(HTTP ${status})` };
}

// ── 🧩 세션 폴링 — 팀 배정·투표·결과를 오버레이/패널로 ──────────────────────
async function pollSession() {
  if (!_live) return;   // 🚦 자리 기다리는 중(서버에서 읽지도 않음)
  const [s, lob, h, pres, np, pr, pw] = await Promise.all([roomPart('session', fetchSession), roomPart('lobby', fetchLobby), roomPart('host', fetchHost), roomPart('members', fetchPresence),
    roomPart('normalLive', () => roomGet('normalLive')), roomPart('potgRec', () => roomGet('potgRec')),
    roomPart('potgWait', () => roomGet('potgWait'))]);   // 📡 스트림 사본(끊겼을 때만 서버에서)
  normalLive = np || null; potgRecRaw = pr || null; potgWaitRaw = pw || null;
  sessionData = s || null;
  lobbyRaw = lob || null; presenceRaw = pres || null;
  onHostRec(h);
  roomRejoin(); roomAutoHost(); roomGc().catch(() => {});   // 🚪 다시 켰으면 있던 방으로 · 방장 없으면 남은 사람이 이어받음 · 빈 방 정리
  tmJoinTick().catch(() => {}); tmStartTick().catch(e => console.log('[tm] 시작 오류', e && e.message)); flCompute().catch(() => {});   // 🏟️ 피어리스   // 🏟️ 대회 경기 방 = 자동 입장 · 자동 시작
  const formed = (s && s.teamsFormedAt) || 0;
  if (formed && formed !== lastFormed) {          // 새 팀 배정 → 오버레이 자동 표시
    const first = lastFormed === 0;
    lastFormed = formed;
    _todayGames = null; getToday().then(t => { if (lastFormed === formed && t && Array.isArray(t.matches)) _todayGames = t.matches.length; }).catch(() => {});   // 🎬 v0.1.177 게임 시작 화면 「GAME n」 = 팀이 짜일 때 새로 셈(못 세면 숫자 없이)
    if (!first || (s.phase === 'teams' && Date.now() - formed < 30 * 60 * 1000)) { userHid = false; unfoldL(); showOverlay(); }
  }
  syncMyName();   // 🩹 v0.1.415 판이 바뀌면 그 판에 적힌 내 이름으로
  { const ph = s ? s.phase : null; if (ph !== _foldPh) { _foldPh = ph; if ((ph === 'vote' && teamOf(s, config.myName)) || (ph === 'draft' && (s.players || []).some(n => normName(n) === normName(config.myName)))) unfoldL(); } }   // 📌 v0.1.276 투표·드래프트가 시작되는 순간 = 접힌 대기실을 펼침(그 뒤 다시 접으면 그대로)
  if (s && s.phase === 'vote' && !inGame && !userHid && teamOf(s, config.myName)) showOverlay();   // 🗳️ 투표 = 참가자에게 자동 표시
  if (s && s.phase === 'draft' && !inGame && !userHid && (s.players || []).some(n => normName(n) === normName(config.myName))) showOverlay();   // 🎯 드래프트 = 참가자에게 자동 표시
  broadcast('lobby', lobbyView());
  broadcast('session', { session: sessionData, myName: config.myName || '' });
  if (_lastRect && !inGame && !_floating) updateSlotMarker(_lastRect);   // 📍 팀 상태 변경 → 마커 갱신
  recTick(s).catch(() => {});
  const P = s && s.potg;   // 🎬 팟지 = 모두 같은 시각에 가운데 창(늦게 켠 앱은 20초 지나면 건너뜀 · 결과 화면 「팟지 다시 보기」로 볼 수 있음)
  if (P && P.showAt && !P.none && !inGame && _potgSeen !== P.gameId && Date.now() - P.showAt < 20000) { _potgSeen = P.gameId; openPotg(P, false); }
  const NP = normalLive;   // 🎮 같이 한 일반 판 팟지 = 그 판에 있던 사람만
  if (NP && NP.showAt && NP.normal && !inGame && _potgSeen !== NP.gameId && Date.now() - NP.showAt < 20000 && (NP.normal.us || []).some(n => norm(n) === norm(config.myName))) { _potgSeen = NP.gameId; openPotg(NP, false); }
  { // 🔴 팀원: 다른 PC가 내가 있던 판의 팟지를 녹화 중이면 같은 안내(2분 반 넘게 소식 없으면 끝난 걸로)
    const R = potgRecRaw, me = config.myName;
    const skipT = Date.now() < _skipToastUntil;   // 🚫 v0.1.190 건너뜀 알림 보여 주는 중이면 녹화 안내로 덮지 않음
    const W0 = potgWaitRaw, skipped = !!(W0 && W0.skipped) || (_skipToastFor && Date.now() - _skipToastAt < 300000);   // v0.1.210 건너뛴 판이면 「녹화 중」 안내를 다시 안 띄움
    const on = !skipT && !skipped && !_recLocal && R && R.who && me && norm(R.who) !== norm(me) && Date.now() - (R.at || 0) < 150000 && !inGame
      && (R.players || []).some(n => norm(n) === norm(me)) && !(potgWin && !potgWin.isDestroyed() && potgWin.isVisible());
    if (on) showRecToast(`${R.who}님 PC에서 리플레이로 찍는 중 · 곧 팟지가 떠요`, R.pct ? { pct: R.pct, left: R.left } : null);
    else if (!skipT && !_recLocal && recToastWin) hideRecToast();
  }
  { // ⏳ 팟지 기다림 화면(2026-11-01) — 녹화하는 동안 그 판에 있던 사람(관전 포함)에게 가운데 창으로 예측 투표·이번 판 기록·킬 지도·증강·오늘 순위
    const W = potgWaitRaw, me = config.myName;
    const mine = W && W.gameId && me && Date.now() - (W.at || 0) < 300000 && !inGame && (W.players || []).some(n => norm(n) === norm(me));
    // 🚫 v0.1.190 건너뜀 = 기다림 화면을 안 보고 있는 사람(✕로 닫음 등)에게도 위쪽 알림 6초(사장님: 팀원도 건너뛴 걸 알게) · 녹화한 본인은 안 띄움
    if (mine && W.skipped && !_recLocal && _skipToastFor !== W.gameId && !(_potgMode === 'wait' && potgWin && !potgWin.isDestroyed() && potgWin.isVisible() && _waitClosed !== W.gameId)) {
      _skipToastFor = W.gameId; _skipToastAt = Date.now(); _skipToastUntil = Date.now() + 6000;
      _recToastMsg = { title: '🚫 팟지 건너뜀', sub: `${W.skipped}님이 이번 판 팟지를 건너뛰었습니다`, pct: null };
      showRecToast();
      setTimeout(() => { if (!_recLocal && Date.now() >= _skipToastUntil) hideRecToast(); }, 6100);
    }
    if (mine && W.skipped) _waitKeep = String(W.gameId);   // 🚫 v0.1.240 건너뛴 판 기다림 창은 사람이 닫거나 게임이 시작될 때까지 둠(사장님: 알림만 뜨고 뒤 화면은 계속 봐야)
    if (mine && W.skipped && Date.now() - (W.skippedAt || _skipSeenAt(W.gameId)) > 9000) { _waitClosed = W.gameId; if (_skipToastFor !== W.gameId) { _skipToastFor = W.gameId; _skipToastAt = Date.now(); } }   // v0.1.210 9초 뒤 더는 다시 열지 않음(v0.1.240부터 열린 창은 안 닫음)   // v0.1.210 건너뜀을 9초 보여 준 뒤 닫음(서버 기록이 늦게 지워져도)
    else if (mine) { _waitSeen = Date.now(); if (_potgMode !== 'play' && _waitClosed !== W.gameId) openPotgWait(W).catch(() => {}); }
    else if (_potgMode === 'wait' && Date.now() - _waitSeen > 8000 && !(_waitKeep && _waitCache && String(_waitCache.id) === _waitKeep)) closePotg();   // 팟지가 안 뜨고 끝났으면(카드 없음 등) 닫음 · 공개되면 openPotg가 이어받음
  }
  autoSeat();   // 🪑 팀이 정해진 순간·재시도(자리 감지는 바뀔 때만 와서 여기서도)
  if (config.isHost) runHost();
  dcVoiceTick().catch(() => {});   // 🎧 방장 = 음성 채널 나누기·모으기
}

// ── 🎬 팟지 창 — 롤 클라 가운데(클라 없으면 화면 가운데) · 영상 재생이라 투명 창 아님 ─────────
let potgWin = null, _potgSeen = null, normalLive = null;
function potgBounds() {
  let cx, cy, cw, ch;
  if (_lastRect && !_floating) { const sf = screen.getPrimaryDisplay().scaleFactor || 1; cx = _lastRect[0] / sf; cy = _lastRect[1] / sf; cw = (_lastRect[2] - _lastRect[0]) / sf; ch = (_lastRect[3] - _lastRect[1]) / sf; }
  else { const wa = screen.getPrimaryDisplay().workArea; cx = wa.x; cy = wa.y; cw = wa.width; ch = wa.height; }
  const W = Math.round(Math.max(560, Math.min(960, cw * 0.66))), H = Math.round(Math.min(ch * 0.92, W * 9 / 16 + 36));   // 영상 칸 = 정확히 16:9(위 띠 34+테두리 2) · 2026-11-01: +136이라 칸이 1.51:1 → 영상이 1.17배 커지며 양옆 잘림
  return { x: Math.round(cx + (cw - W) / 2), y: Math.round(cy + (ch - H) / 2), width: W, height: H };
}
let _potgMode = null;   // 'wait'(⏳ 녹화 기다림 화면) · 'play'(팟지 재생)
// 🎬 v0.1.311 팟지 창 자리(사장님: 정산 창이 보기 어려움 → 롤 다음 화면과 맞추기 · A안 = 다 덮는 형식)
//   롤 클라에 붙어 있으면 — 기다림·재생·끝 화면 모두 롤 클라 전체를 같은 자리·크기로 덮음(v0.1.312 · v0.1.311엔 기다림·끝 = 정산 화면 가운데 칸이었음)
//   · 재생(소개·영상·숨은 영웅) = 클라 전체를 같은 자리·크기로 덮음 · 화면 배치는 확대(zoomFactor)로 맞춤 = 재생은 늘 960×540 배치(저장 영상 makeFinal과 같음) · 가운데 칸은 클라 배율 그대로
//   클라에 안 붙어 있으면 예전처럼 화면 가운데(potgBounds · 확대 1)
function potgPlace(mode) {
  if (_lastRect && !_floating) {
    const sf = screen.getPrimaryDisplay().scaleFactor || 1, cx = _lastRect[0] / sf, cy = _lastRect[1] / sf, cw = (_lastRect[2] - _lastRect[0]) / sf, ch = (_lastRect[3] - _lastRect[1]) / sf, k = cw / 1280;
    if (cw >= 640 && ch >= 360) {
      return { b: { x: Math.round(cx), y: Math.round(cy), width: Math.round(cw), height: Math.round(ch) }, z: mode === 'play' ? cw / 960 : k };   // v0.1.312 기다림·끝 화면도 클라 전체(배치 1280×720 · 사장님: 덮는 형식) · 재생 = 960×540 배치
    }
  }
  return { b: potgBounds(), z: 1 };
}
let _potgZoom = 1;
function potgSet(mode) {   // 'wait' · 'play' · 'end'
  if (!potgWin || potgWin.isDestroyed()) return;
  const p = potgPlace(mode); _potgZoom = p.z;
  try { potgWin.setBounds(p.b); potgWin.webContents.setZoomFactor(p.z); } catch (_) {}
}
if (!app.isPackaged) Object.assign(global.__tnDev = global.__tnDev || {}, {   // 🧪 개발용(배포본엔 없음) — 실제 화면 시연: 기다림 화면·진행 막대·팟지 카드
  potgWait: W => { _waitSeen = Date.now() + 180000; return openPotgWait(W); },
  potgProg: p => { try { potgWin.webContents.send('potg-wait-prog', p); } catch (_) {} },
  potgOpen: c => openPotg(c, false), potgClose: () => closePotg(), rect: () => _lastRect && { r: _lastRect, floating: _floating },
  potgExport: async (c, file) => { const r = await makeFinal(c); if (r && r.ok && r.buf) fs.writeFileSync(file, r.buf); return r ? { ok: !!r.ok, ext: r.ext, w: r.w, size: r.buf ? r.buf.length : 0, busy: r.busy } : null; } });   // 🎞️ v0.1.324 「효과 넣어 저장」과 같은 최종 영상(시연·검토용)
ipcMain.on('potg-mode', (e, m) => { if (potgWin && !potgWin.isDestroyed() && e.sender === potgWin.webContents) potgSet(m === 'play' ? 'play' : 'end'); });
function openPotg(card, manual) {
  if (inGame || !card || card.none) return;
  _potgMode = 'play';
  const send = () => { try { potgWin.webContents.send('potg', { card, manual: !!manual }); } catch (_) {} };
  if (potgWin && !potgWin.isDestroyed()) { send(); potgWin.showInactive(); return; }   // v0.1.311 넓히기 = 렌더러 play()가 potg-mode play(showAt까지 기다리는 동안 빈 화면이 클라를 덮지 않게)
  makePotgWin(send, 'end');
}
function makePotgWin(send, mode) {
  const P = potgPlace(mode); _potgZoom = P.z;
  potgWin = new BrowserWindow(Object.assign(P.b, {
    show: false, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, roundedCorners: false, backgroundColor: '#060b10',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
  }));
  try { potgWin.setAlwaysOnTop(true, 'floating'); } catch (_) {}
  potgWin.webContents.on('did-finish-load', () => { try { potgWin.webContents.setZoomFactor(_potgZoom); } catch (_) {} send(); if (potgWin) potgWin.showInactive(); });
  potgWin.loadFile('potg/potg.html');
  potgWin.on("closed", () => { potgWin = null; _potgMode = null; });
}
function closePotg() { if (potgWin && !potgWin.isDestroyed()) { try { potgWin.destroy(); } catch (_) {} } potgWin = null; _potgMode = null; }
// ── ⏳ 팟지 기다림 화면(2026-11-01 사장님: 녹화하는 1~2분이 붕 뜸) ──────────────────────────────────────
//   녹화하는 앱이 today/potgWait {gameId, path, kind, at, who, players, cands(후보 2~3 · 이름순이라 정답을 안 드러냄), hero, kills(롤 전적 타임라인 킬 위치·시각), guess/{키}:{i,name}} 를 쓰고
//   공개할 때 맞힌 사람을 경기 기록 guess·카드 guess로 옮긴 뒤 지움 → 그 판 사람(관전 포함) 앱이 가운데 창에 기다림 화면 · ✕로 닫으면 그 판엔 다시 안 뜸(팟지는 그대로 뜸)
let _waitKeep = null;   // 🚫 v0.1.240 건너뛴 판 = 이 게임 번호의 기다림 창은 저절로 안 닫음
let potgWaitRaw = null, _waitClosed = null, _waitSeen = 0, _waitCache = null, _skipToastFor = null, _skipToastUntil = 0, _skipToastAt = 0;
const _skipSeen = {}; const _skipSeenAt = id => _skipSeen[id] || (_skipSeen[id] = Date.now());   // 건너뜀을 처음 본 시각(옛 앱이 skippedAt을 안 쓸 때)
// 롤 전적 타임라인(게임 끝나고 바로 받아짐 · 실측 4판 모두 첫 시도) → {kills: 챔피언 킬 위치·시각, gold: 분마다 블루(100) − 레드(200) 골드 차} · 게임마다 한 번만 받음
//   🗳️ 2026-12-04 gold = 명장면 기준 「골드 급변·역전」(potg.js goldAt) · 사용자 설정 게임도 나옴(그웬 판 8479969180 실측 · frames 1분 · participantFrames totalGold)
const _tlCache = {};
function tlInfo(gameId) {
  const id = String(gameId);
  if (_tlCache[id]) return _tlCache[id];
  const p = _tlCache[id] = (async () => {
    if (!bridge || !bridge.lcuRaw) return null;
    const [tl, g] = await Promise.all([bridge.lcuRaw('GET', `/lol-match-history/v1/game-timelines/${id}`), bridge.lcuRaw('GET', `/lol-match-history/v1/games/${id}`)]);
    if (!(tl && tl.status === 200 && tl.data && Array.isArray(tl.data.frames))) return null;
    const part = {}; for (const q of ((g && g.data && g.data.participants) || [])) part[q.participantId] = { c: q.championId, tm: q.teamId };
    const kills = [];
    for (const f of tl.data.frames) for (const e of (f.events || [])) if (e.type === 'CHAMPION_KILL' && e.position) {
      const k = part[e.killerId] || {}, v = part[e.victimId] || {};
      kills.push({ t: Math.round((e.timestamp || 0) / 100) / 10, x: e.position.x, y: e.position.y, k: k.c || 0, v: v.c || 0, tm: k.tm || (v.tm === 100 ? 200 : 100) });
    }
    const gold = Object.keys(part).length ? tl.data.frames.map(f => Object.values(f.participantFrames || {}).reduce((a, q) => { const tm = (part[q.participantId] || {}).tm; return a + (tm === 100 ? +q.totalGold || 0 : tm === 200 ? -(+q.totalGold || 0) : 0); }, 0)) : null;
    return { kills: kills.slice(0, 120), gold: gold && gold.length > 2 ? gold : null };
  })().catch(() => null);
  p.then(r => { if (!r) setTimeout(() => { if (_tlCache[id] === p) delete _tlCache[id]; }, 15000); });   // 못 받았으면 15초 뒤 다시 받을 수 있게
  for (const k of Object.keys(_tlCache)) if (k !== id && Object.keys(_tlCache).length > 6) delete _tlCache[k];
  return p;
}
async function killTimeline(gameId) { const r = await tlInfo(gameId); return r ? r.kills : null; }
const tlGold = async gameId => { const r = await Promise.race([tlInfo(gameId), new Promise(res => setTimeout(() => res(null), 6000))]); return r && r.gold ? r.gold : null; };
// 🗳️ 2026-12-04 명장면 투표(사장님 A안) — 후보 카드 = 시각 순 · 이름·챔피언·이름표·시각·태그 3개 · 표 = 예전 예측과 같은 칸 guess/{키}:{i} · vote = {until, done?, win?, n?}
const VOTE_MS = 20000;
const _voteArt = new WeakMap();   // 🗳️ 후보 카드 그림(기록 카드에 안 섞이게 따로)
const _rosArt = new WeakMap();   // 🗳️ 한타 카드 이긴 팀 5명 로딩 화면 그림
const fightRoster = c => (c.kind === 'fight' && c.fight && c.fight.teams && c.team ? (c.fight.teams[c.team] || []) : []).slice(0, 5);
const voteCand = c => { const o = { name: c.name, champ: c.champ || '', championId: c.championId || 0, label: c.label || '', team: c.team || null, t: Math.round(c.t0 || 0), kind: c.kind === 'fight' ? 'fight' : 'kills', tags: (c.tags || []).slice(0, 3), art: _voteArt.get(c) || null };
  const ros = fightRoster(c);   // 🗳️ 2026-12-06 한타 카드 = 이긴 팀 5명 그림 + 「n킬 n데스」(사장님: 한 사람 말고 팀으로)
  if (ros.length >= 2 && c.fight) { const A = c.team === 'teamA'; o.ros = ros.map(r => ({ id: r.championId || 0, champ: r.champ || '', mvp: r.name === c.name, art: _rosArt.get(r) || null })); o.fk = A ? c.fight.sa : c.fight.sb; o.fd = A ? c.fight.sb : c.fight.sa; }
  return o; };
async function potgWaitStart(card, g, V) {   // 녹화하는 앱(방장) — 녹화 시작 때
  const players = card.normal ? (card.normal.us || []) : [...((sessionData && sessionData.teamA) || []), ...((sessionData && sessionData.teamB) || []), ...((sessionData && sessionData.spectators) || [])];
  if (V && potg) await Promise.all(V.list.map(async c => { if (_voteArt.has(c)) return; _voteArt.set(c, null); try { _voteArt.set(c, await Promise.race([potg.splashFor(c.championId, c.skin, 'load'), new Promise(r => setTimeout(() => r(null), 3000))])); } catch (_) {} }));   // 🗳️ 카드 그림 = 그 사람 스킨 로딩 화면(3초 안 · 못 받으면 그림 없이)
  if (V && potg) await Promise.all(V.list.flatMap(fightRoster).map(async r => { if (_rosArt.has(r)) return; _rosArt.set(r, null); try { _rosArt.set(r, await Promise.race([potg.splashFor(r.championId, r.skin, 'load'), new Promise(x => setTimeout(() => x(null), 3000))])); } catch (_) {} }));   // 🗳️ 한타 카드 5명 그림(3초 안)
  const cands = V ? V.order.map(i => voteCand(V.list[i]))
    : [card].concat(card.alts || []).map(c => ({ name: c.name, champ: c.champ || '', championId: c.championId || 0, label: c.label || '', team: c.team || null }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));   // 이름순 = 정답 위치를 안 드러냄
  await fbSet(`${RP()}/potgWait`, { gameId: String(g.id), path: g.path, kind: card.normal ? 'normal' : 'match', at: Date.now(), who: config.myName || null, players, cands: cands.length >= 2 ? cands : null, hero: !!card.hero, vote: V ? { until: V.until } : null });
  const k = await killTimeline(g.id).catch(() => null);
  if (k && k.length) await fbSet(`${RP()}/potgWait/kills`, k).catch(() => {});
}
// 🗳️ 표 모으기(녹화하는 앱) — 마감(VOTE_MS) 또는 그 판 사람이 다 찍으면 끝 · 1위 = 가장 많은 표 → 같으면 자동 점수가 높은 쪽 → 표가 없으면 자동 1위
async function voteDecide(V, players) {
  const need = new Set((players || []).map(n => fbKeyOf(n)));
  let W = null;
  while (Date.now() < V.until) {
    W = potgWaitRaw; const gs = (W && W.guess) || {};
    if (need.size && [...need].every(k => gs[k])) break;
    if (_potgSkip) break;
    await new Promise(r => setTimeout(r, 1000));
  }
  W = await roomPart('potgWait', () => roomGet('potgWait')).catch(() => null) || potgWaitRaw;
  const cnt = V.order.map(() => 0);
  for (const v of Object.values((W && W.guess) || {})) if (v && Number.isInteger(v.i) && v.i >= 0 && v.i < cnt.length) cnt[v.i]++;
  const n = cnt.reduce((a, x) => a + x, 0);
  let win = V.order.indexOf(0);   // 자동 1위
  if (n) win = cnt.map((c, i) => i).sort((a, b) => cnt[b] - cnt[a] || V.order[a] - V.order[b])[0];
  fbUpdate(`${RP()}/potgWait/vote`, { done: true, win, n, cnt }).catch(() => {});
  console.log(`[potg] 명장면 투표 ${n}표 ${JSON.stringify(cnt)} → ${win + 1}번 ${V.list[V.order[win]].label} ${n ? '' : '(표 없음 · 자동 1위)'}`);
  return { idx: V.order[win], n, c: cnt[win], cnt };
}
// 🗳️ 투표로 고른 장면을 card에 그대로 덮어씀(같은 객체 = hostPotg·normalPotg의 publish가 그대로 씀) → 소개 그림·숨은 영웅 다시(V.prep) · card.vote = {n 전체 표, c 고른 장면 표, of 후보 수, auto}
async function voteApply(card, V) {
  const r = await voteDecide(V, _recPlayers);
  const chosen = V.list[r.idx];
  if (chosen && chosen !== card) {
    const keep = { gameId: card.gameId, keep: card.keep, normal: card.normal };
    for (const k of Object.keys(card)) delete card[k];
    Object.assign(card, chosen);
    for (const [k, v] of Object.entries(keep)) if (v !== undefined) card[k] = v;
    await V.prep(card);
    fbUpdate(`${RP()}/potgWait`, { hero: !!card.hero }).catch(() => {});
    console.log(`[potg] 투표로 바뀐 장면 = ${card.label} ${card.name} ${card.clipFrom}~${card.clipTo}초`);
  }
  card.vote = { n: r.n, c: r.c || 0, of: V.list.length, auto: !r.n };
  if (r.n && r.c) card.tags = [`투표 ${r.c}/${r.n}표`].concat((card.tags || []).filter(t => !/^투표 /.test(t)));
}
async function potgWaitFinish(card, recPath) {   // 공개 직전 — 예측 결과를 경기 기록·카드에 남기고 지움
  const W = await roomPart('potgWait', () => roomGet('potgWait')).catch(() => null);
  if (!W || String(W.gameId) !== String(card.gameId)) return;
  const picks = W.guess || {}, cands = W.cands || [];
  if (W.vote) { await fbSet(`${RP()}/potgWait`, null).catch(() => {}); return; }   // 🗳️ 투표 판 = 결과는 카드 vote에(맞히기 아님)
  if (cands.length >= 2 && Object.keys(picks).length) {
    const ans = cands.findIndex(c => norm(c.name) === norm(card.name));
    const right = Object.values(picks).filter(v => v && v.i === ans).map(v => v.name);
    card.guess = { right, n: Object.keys(picks).length };
    const pk = {}; for (const [k, v] of Object.entries(picks)) if (v && cands[v.i]) pk[k] = cands[v.i].name;
    await fbUpdate(recPath, { guess: { answer: card.name, right, picks: pk } }).catch(() => {});
  }
  await fbSet(`${RP()}/potgWait`, null).catch(() => {});
}
async function waitToday(W) {   // 오늘 순위 변화(이 판 빼고 → 넣고) + 오늘의 예측왕 + (일반 판이면) 오늘 같이 한 일반 판
  const day = String(W.path || '').split('/')[2];
  const [raw0, nraw] = await Promise.all([fetchDay(day), fetchDayRoom('normals', day)]);
  const raw = {}; for (const [k, m] of Object.entries(raw0 || {})) if (m && sameGroup(m)) raw[k] = m;   // 📦 v0.1.110: 이 방 기록만(예전엔 그날 모든 방)
  const after = computeToday(raw).standings, rest = {};
  for (const [k, v] of Object.entries(raw || {})) if (String(k) !== String(W.gameId)) rest[k] = v;
  const before = computeToday(rest).standings, pre = {}; before.forEach(p => { pre[p.name] = p.rank; });
  const rows = after.map(p => ({ name: p.name, rank: p.rank, prev: pre[p.name] || null, w: p.wins, l: p.losses, streak: p.streak, mvp: p.mvp, here: (W.players || []).some(n => normName(n) === p.name) }));
  const kings = {};
  for (const m of [...Object.values(raw || {}), ...Object.values(nraw || {})]) for (const n of ((m && m.guess && m.guess.right) || [])) kings[n] = (kings[n] || 0) + 1;
  const ns = Object.values(nraw || {}).filter(m => m && Array.isArray(m.us));
  return { rows, kings: Object.entries(kings).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 5), normal: ns.length ? { w: ns.filter(m => m.win).length, l: ns.filter(m => !m.win).length } : null };
}
async function waitView(W) {
  if (!_waitCache || _waitCache.id !== W.gameId) _waitCache = { id: W.gameId, rec: null, today: null, augs: null, at: 0 };
  const C = _waitCache;
  if ((!C.rec || !C.today) && Date.now() - C.at > 6000) {
    C.at = Date.now();
    const [rec, today, augs] = await Promise.all([getJson(`${FIREBASE_DB}/${W.path}.json`).catch(() => null), waitToday(W).catch(() => null), getAugments().catch(() => ({}))]);
    if (rec) C.rec = rec; if (today) C.today = today; C.augs = augs;
  }
  const rec = C.rec || {}, used = {};
  const stats = (rec.stats || []).map(p => {
    for (const a of (p.augments || [])) if (C.augs && C.augs[a]) used[a] = { name: C.augs[a].name, icon: C.augs[a].icon, rarity: C.augs[a].rarity };
    return { n: p.summonerName, c: p.championId, cn: p.championName, tm: p.teamId, win: !!p.isWin, k: p.kills || 0, d: p.deaths || 0, a: p.assists || 0, dmg: p.damage || 0,
      tk: (p.taken || 0) + (p.mitig || 0), heal: (p.healMates || 0) + (p.shieldMates || 0), selfHeal: p.heal || 0, cc: p.cc || 0, gold: p.gold || 0, cs: p.cs || 0, fb: !!p.firstBlood,
      multi: p.pentaKills ? 5 : p.quadraKills ? 4 : p.tripleKills ? 3 : p.doubleKills ? 2 : 0, aug: p.augments || [],
      it: (p.items || []).slice(0, 6), crit: p.crit || 0, lvl: p.lvl || 0, spree: p.spree || 0, pu: p.puuid || null };
  });
  // 📇 v0.1.238 「내 판」 카드(사장님: 게임 끝나고 본인 관련 정보를 먼저 · 예측 투표는 뺌) — 내 줄(puuid → 이름) · 게임 끝 능력치(potg.myFinal = 이 PC만) · 스킨 일러스트 · 아이템 그림 주소
  const myRow = stats.find(p => account && p.pu && p.pu === account.puuid) || stats.find(p => normName(p.n || '') === normName(config.myName || ''));
  let myCard = null;
  if (myRow) {
    const fin = potg && potg.myFinal ? potg.myFinal(W.gameId) : null;
    if (!C.splash && !C.splashBusy && potg) { C.splashBusy = true; potg.splashFor(myRow.c, fin && fin.skin).then(u => { C.splash = u || ''; }).catch(() => { C.splash = ''; }); }
    if (C.ddv === undefined) { C.ddv = null; getJson('https://ddragon.leagueoflegends.com/api/versions.json').then(v => { C.ddv = (v || [])[0] || ''; }).catch(() => { C.ddv = ''; }); }
    myCard = { n: myRow.n, fin, splash: C.splash || null, itemBase: C.ddv ? `https://ddragon.leagueoflegends.com/cdn/${C.ddv}/img/item/` : null };
  }
  const me = config.myName || '', g = W.guess || {}, counts = {};
  for (const v of Object.values(g)) if (v && Number.isInteger(v.i)) counts[v.i] = (counts[v.i] || 0) + 1;
  const mine = g[fbKeyOf(me)];
  const P = _recLocal ? Object.assign({ sub: _recToastMsg.sub }, recProgNow() || {}) : potgRecRaw ? { pct: potgRecRaw.pct, left: potgRecRaw.left, sub: potgRecRaw.sub } : null;
  const votes = W.kind === 'match' && sessionData && sessionData.game && String(sessionData.game.id) === String(W.gameId) ? { done: Object.keys(sessionData.votes || {}).length, all: [...(sessionData.teamA || []), ...(sessionData.teamB || [])].length } : null;
  return { gameId: W.gameId, kind: W.kind, who: W.who, hero: !!W.hero, me, skipped: W.skipped || null, canSkip: !!_recLocal && !_potgSkip, cands: W.cands || [], counts, mine: mine ? mine.i : null, voters: Object.keys(g).length,
    vote: W.vote ? { open: !W.vote.done && Date.now() < W.vote.until, left: Math.max(0, (W.vote.until || 0) - Date.now()), win: Number.isInteger(W.vote.win) ? W.vote.win : null, n: W.vote.n || 0 } : null,   // 🗳️ 명장면 투표
    kills: W.kills || [], gameTime: rec.gameTime || null, stats, augs: used, today: C.today, prog: P, votes, queue: rec.queue || null, meCard: myCard, mode: rec.game === 'sr' ? '협곡 내전' : W.kind === 'match' ? '아수라장 내전' : (rec.queue || '일반 게임') };
}
let _waitSeq = 0;
async function openPotgWait(W) {
  const seq = ++_waitSeq;
  const v = await waitView(W);
  // 🚫 v0.1.210(사장님: 방장 아닌 사람은 건너뛴 걸 모르고 「준비 중」이 계속 뜸) — waitView가 몇 초 걸리면(그날 순위 받기) 그 전에 시작한 옛 내용이
  //   「건너뜀」이 반영된 새 내용 뒤에 도착해 다시 「준비 중」으로 덮었음 → 더 새로 부른 게 있으면 버림 · 건너뜀은 보내기 직전 서버 사본으로 다시
  if (seq !== _waitSeq) return;
  const cur = potgWaitRaw; if (cur && String(cur.gameId) === String(v.gameId) && cur.skipped) { v.skipped = cur.skipped; v.canSkip = false; }
  if (_potgMode === 'play' && potgWin && !potgWin.isDestroyed()) return;
  _potgMode = 'wait';
  const send = () => { try { potgWin.webContents.send('potg-wait', v); } catch (_) {} };
  if (potgWin && !potgWin.isDestroyed()) { send(); if (!potgWin.isVisible()) { potgSet('wait'); potgWin.showInactive(); } return; }
  makePotgWin(send, 'wait');
}
function waitProgPush() {   // 0.5초마다(녹화하는 앱) — 진행 막대만
  if (_potgMode !== 'wait' || !potgWin || potgWin.isDestroyed()) return;
  const p = recProgNow(); try { potgWin.webContents.send('potg-wait-prog', Object.assign({ sub: _recToastMsg.sub }, p || {})); } catch (_) {}
}

// ── 👑 방장 담당: EOG → 오늘 기록 저장 / 전원 투표 → 결과 확정 ─────────────────
let _hostBusy = false;
async function hostTick() {
  const s = sessionData;
  if (!s) return;
  if (s.phase === 'teams') {
    const eog = await fetchEog();
    if (!eog || !eog.gameId || !Array.isArray(eog.players)) return;
    if ((eog.savedAt || 0) < (s.teamsFormedAt || 0)) return;          // 이번 팀 결성 이전 경기
    if (String(eog.gameId) === String(s.lastGameId || '')) return;      // 이미 기록함
    if (s.pendingEog && String(s.pendingEog.gameId) === String(eog.gameId)) return;   // 승리팀 선택 대기 중
    const winner = matchWinner(s, eog);
    if (winner) await recordGame(winner, eog);
    else await fbUpdate(`${RP()}/session`, { pendingEog: { gameId: eog.gameId, winSide: eog.winSide || null, at: Date.now() } });   // 이름 매칭 실패 → 방장이 승리팀 직접 선택
    return;
  }
  if (s.phase === 'draft') {
    if (s.turnEndsAt && Date.now() > s.turnEndsAt + 1000) await draftPick(null, true);   // ⏱️ 시간 초과 → 남은 사람 중 무작위
    return;
  }
  if ((s.phase === 'vote' || s.phase === 'result') && s.game && (!s.potg || s.potg.gameId !== String(s.game.id))) hostPotg(s).catch(() => {});   // 🎬
  if (s.potg && s.potg.pending && !replayBusy && Date.now() - (s.potg.pendingAt || 0) > (s.potg.hero ? 340000 : 260000)) {   // 🎬 녹화하던 방장 앱이 꺼졌거나 넘겨받음 → 카드로라도 보여줌
    const c = Object.assign({}, s.potg, { pending: null, pendingAt: null, showAt: Date.now() + 1500 });
    if (s.game) await potgWaitFinish(c, `${CT}/days/${s.game.day}/matches/${s.game.id}`).catch(() => {});
    await fbUpdate(`${RP()}/session`, { potg: c }); if (s.game) await fbUpdate(`${CT}/days/${s.game.day}/matches/${s.game.id}`, { potg: c });
  }
  if (s.phase === 'vote' && s.game) {
    const voters = [...(s.teamA || []), ...(s.teamB || [])];
    const votes = s.votes || {};
    if (voters.length && voters.every(n => votes[fbKeyOf(n)])) await closeVote();   // 전원 투표 → 자동 확정
  }
}
// 🎬 팟지 고르기(방장) — 모든 PC의 수집이 모이면(최대 25초 기다림) 점수 1위 장면 → session.potg(showAt=모두 같이 시작할 시각)
let _potgBusy = false, _potgFor = null;
// 🛡️ 숨은 영웅은 판이 클 때만(v0.1.81 · 사장님: 서브 팟지는 최소 6인 대전은 돼야) — 1:1·2:2는 한타라 부를 장면이 없어 평범한 장면이 뽑힘
const HERO_MIN_PLAYERS = 6;
const heroAllowed = n => n >= HERO_MIN_PLAYERS;
// 🗺️ v0.1.233 팟지·숨은 영웅 = 칼바람 나락 맵(칼바람·아수라장)만(사장님: 협곡 콘텐츠는 팟지 따로 넣지 말아 줘 · 나중에 수정) — 모드·큐를 모르면 예전처럼 함
//   칼바람 맵 = 모드 ARAM·KIWI · 큐 450·2400·3270(아수라장 내전) / 그 밖(CLASSIC 협곡·URF·아레나 등) = 팟지 없음(기록·투표·재미 지표는 그대로)
function potgMapOk(gameMode, queueId) {
  if (gameMode) return ['ARAM', 'KIWI'].includes(String(gameMode).toUpperCase());
  if (queueId != null) return [450, 2400, 3270, 3200, 3210, 3220, 3230, 100].includes(Number(queueId));
  return true;
}
// 🗺️ v0.1.324 협곡 내전 = 방 안 + (대기실에서 협곡으로 정함 또는 롤 사용자 설정 협곡 큐 3100~3130) — 게임 중 팟지 수집을 켬
function srInhouse(q) { return !!(room && ((sessionData && sessionData.lolGame === 'sr') || (q && [3100, 3110, 3120, 3130].includes(Number(q.id))))); }
async function potgOffSr(path, gid) {   // 팟지 안 하는 판 = 「팟지 없음」으로만 남김(카드·녹화·기다림 화면 없음)
  console.log('[potg] 칼바람 맵이 아님(협곡 등) → 팟지 안 함', gid);
  await fbUpdate(path, { potg: { none: true, gameId: String(gid), off: 'map' } }).catch(() => {});
}
async function hostPotg(s) {
  if (flagOff('potg')) return;   // 🛑 원격 끄기
  if (!potg || _potgBusy || _potgFor === String(s.game.id) || String(s.game.id).startsWith('m')) return;   // 수동 기록 판은 게임 번호가 없어 수집과 못 이음
  _potgBusy = true;
  try {
    // 🗺️ v0.1.324 협곡 내전도 팟지(사장님: 그웬 판으로 검토 → 「팟지까지 실제로」 · v0.1.233에서 끈 것) · 협곡 일반 판은 그대로 없음(recordNormal potgMapOk)
    const raws = await potg.readRaws(s.game.id);
    const n = raws ? Object.keys(raws).length : 0, age = Date.now() - (s.game.at || 0);
    const expect = (s.teamA || []).length + (s.teamB || []).length;
    if ((n === 0 && age < 60000) || (n > 0 && n < expect && age < 25000)) return;   // 다른 PC 수집 기다림
    _potgFor = String(s.game.id);
    const rec = await getJson(`${FIREBASE_DB}/${CT}/days/${s.game.day}/matches/${s.game.id}.json`);
    // ⚔️ 2026-12-02 협곡 내전 = 개인 팟지는 쿼드라킬 이상 → 없으면 한타 팟지(potg.pickFight) → 그것도 없으면 예전처럼 가장 좋은 개인 장면
    const srGame = !!((rec && rec.game === 'sr') || s.lolGame === 'sr');
    // 🗳️ 2026-12-04 명장면 후보 3~4개(potg.pickCands · 1위 = 예전 규칙 그대로) + 골드 급변·역전(롤 전적 타임라인) → 녹화하는 동안 참가자 투표로 고른 장면만 찍음
    const gold = n ? await tlGold(s.game.id).catch(() => null) : null;
    const pc = !n ? null : potg.pickCands(raws, s, rec && rec.stats, { sr: srGame, gold });
    const card = pc ? pc.main : null;
    if (!card) { await fbUpdate(`${RP()}/session`, { potg: { none: true, gameId: String(s.game.id) } }); return; }
    const prep = async c => {   // 고른 장면 → 게임 번호·소개 그림·숨은 영웅·이름 가리기(투표로 바뀌면 다시)
      c.gameId = String(s.game.id);
      try { c.splash = await potg.splashFor(c.championId, c.skin); } catch (_) {}   // 🖼️ 소개 배경 = 그 사람이 낀 스킨 일러스트
      try {   // 🛡️ 숨은 영웅(v0.1.44) — 팟지 주인공 말고, 킬 아닌 장면(광역 이니시·버티기·세이브·한타 설계) 하나 더
        const hero = heroAllowed((s.teamA || []).length + (s.teamB || []).length) ? potg.pickHero(raws, s, rec && rec.stats, c.name, { avoid: [c.clipFrom, c.clipTo] }) : null;   // 팟지와 같은 한타는 숨은 영웅으로 안 고름 · 인원 적으면 없음
        if (hero) { try { hero.splash = await potg.splashFor(hero.championId, hero.skin); } catch (_) {} c.hero = hero; } else delete c.hero;
      } catch (e) { console.log('[potg] 숨은 영웅 고르기 오류', e && e.message); }
      anonCard(c, (s.teamA || []).concat(s.teamB || [], s.spectators || []));   // 🙈 v0.1.316 이 판 앱 사용자 말고는 챔피언 이름
    };
    await prep(card);
    const vote = pc.list.length >= 2 ? { list: pc.list, prep } : null;
    const publish = async () => {   // 모두에게 보여주기(showAt = 다 같이 시작할 시각)
      if (card.skipped) {   // 🚫 녹화한 사람이 건너뜀 → 팟지 없음(카드도 안 띄움)
        const none = await skipPublish(card, `${CT}/days/${s.game.day}/matches/${s.game.id}`), cur = sessionData && sessionData.game;
        if (!cur || String(cur.id) === card.gameId) await fbUpdate(`${RP()}/session`, { potg: none });
        return;
      }
      await potgWaitFinish(card, `${CT}/days/${s.game.day}/matches/${s.game.id}`).catch(() => {});   // 🔮 예측 결과
      card.pending = null; card.pendingAt = null; card.showAt = Date.now() + 1500;
      await fbUpdate(`${CT}/days/${s.game.day}/matches/${s.game.id}`, { potg: card });
      bakeFinal(card, `${CT}/days/${s.game.day}/matches/${s.game.id}`, s.game.day);   // 💾 v0.1.251 저장용 완성본(뒤에서 한 번)
      const cur = sessionData && sessionData.game;   // 녹화하는 사이 다음 판이 기록됐으면 지금 판 팟지를 덮지 않음(경기 기록에만 남김)
      if (!cur || String(cur.id) === card.gameId) await fbUpdate(`${RP()}/session`, { potg: card });
    };
    if (!app.isPackaged && process.env.TN_FAKE_CLIP) {   // 🧪 개발용: 리플레이 녹화 대신 이 파일을 영상으로 올림
      try { card.clip = await potg.uploadClip(s.game.id, fs.readFileSync(process.env.TN_FAKE_CLIP), /\.mp4$/i.test(process.env.TN_FAKE_CLIP) ? 'video/mp4' : 'video/webm'); } catch (_) {}
      if (card.hero && process.env.TN_FAKE_CLIP2) try { card.hero.clip = await potg.uploadClip(s.game.id + 'h', fs.readFileSync(process.env.TN_FAKE_CLIP2), /\.mp4$/i.test(process.env.TN_FAKE_CLIP2) ? 'video/mp4' : 'video/webm'); } catch (_) {}
      return publish();
    }
    if (!replayRec || process.platform !== 'win32') return publish();
    // 👀 v0.1.150 방장이 이번 판 관전 = 롤 관전은 리플레이가 안 남음(LCU metadata 404) → 녹화 시도 안 하고 바로 카드(킬 타임라인) · 대기실·팀 화면에서 미리 안내함
    if (!teamOf(s, config.myName)) {
      card.noRec = 'host-spec';
      console.log('[potg] 방장이 관전한 판 — 리플레이가 없어 영상 없이 카드로');
      fbUpdate(`${CT}/days/${s.game.day}/matches/${s.game.id}`, { potgRec: { ok: false, why: '방장 관전 · 리플레이 없음', at: Date.now() } }).catch(() => {});
      return publish();
    }
    // 🎬 리플레이 녹화(방장 PC) — 그동안은 「준비 중」(showAt 없음 → 아무 창도 안 뜸) · 3분 넘거나 실패하면 카드로
    await fbUpdate(`${RP()}/session`, { potg: Object.assign({}, card, { pending: true, pendingAt: Date.now() }) });
    if (s.series && s.series.tid && (s.series.games || []).map(String).includes(String(s.game.id))) card.keep = true;   // 🏆 v0.1.331 대회 경기 영상 = 1년 보관(중계 tclips- · 대회 페이지 웹 재생) · v0.1.333 날짜 제한 없앰(사장님: 아직 오픈 전)
    recordPotgClip(card, { id: s.game.id, path: `${CT}/days/${s.game.day}/matches/${s.game.id}`, keep: !!card.keep, vote }).then(([clip, hclip]) => { if (clip) card.clip = clip; if (hclip && card.hero) card.hero.clip = hclip; }).catch(() => {}).finally(() => publish().catch(() => {}));
  } finally { _potgBusy = false; }
}
// ── 🙈 v0.1.316 앱 사용자가 아닌 사람은 이름·계정 번호를 남기지 않음(개인정보 처리방침 · 사장님 B안) ─────────────
//   기록(경기 기록 stats·팟지 카드)에 남기는 이름 = 앱 사용자(서버 계정 칸이 있는 사람 = 이용 약관에 동의하고 앱을 켠 사람) + 이번 판 방 사람만
//   그 밖(일반 판 상대·앱 없는 사람) = 챔피언 이름 · 계정 번호 없음 · anon 1 → 화면엔 챔피언으로 보이고 프로필·점수에 안 묶임
//   ⚠️ 저장할 때만 바꿈(팟지 고르기·리플레이 카메라는 원본 그대로 메모리에서) · 이미 쌓인 기록 = tools/anon-records.cjs
let _accKeys = null, _accKeysAt = 0;
// 🧭 2026-12-07 대회 경기 방 사람의 본인 주 포지션(accounts/{puuid}/pos) — 자리 라인 표시용 · 10분 캐시 · 처음 보면 받아 온 뒤 다시 그림
const _accPos = {};
function accPosOf(k) {
  if (account && k === account.puuid) return myPos().split(' ')[0] || null;
  const c = _accPos[k];
  if (!c || (Date.now() - c.at > 10 * 60000 && !c.busy)) {
    _accPos[k] = { v: c ? c.v : null, at: Date.now(), busy: true };
    getJson(`${FIREBASE_DB}/${T}/accounts/${k}/pos.json`).then(v => { const n = posClean(v).split(' ')[0] || null, old = c ? c.v : null; _accPos[k] = { v: n, at: Date.now() }; if (n !== old) { try { broadcast('lobby', lobbyView()); } catch (_) {} } }).catch(() => { _accPos[k] = { v: c ? c.v : null, at: Date.now() }; });
  }
  return _accPos[k].v;
}
async function knownPuuids(extra) {
  if (!_accKeys || Date.now() - _accKeysAt > 10 * 60000) {
    try { const a = await fetchAccounts(); if (a && typeof a === 'object') { _accKeys = new Set(Object.keys(a)); _accKeysAt = Date.now(); } } catch (_) {}
  }
  const k = new Set(_accKeys || []);
  if (account && account.puuid) k.add(account.puuid);
  if (room) for (const m of roomMembers(room.id)) if (m && m.key) k.add(m.key);
  for (const p of extra || []) if (p) k.add(p);
  return k;
}
function anonStats(list, known) {
  if (!Array.isArray(list)) return list;
  return list.map(p => !p || (p.puuid && known.has(p.puuid)) ? p : Object.assign({}, p, { summonerName: p.championName || '?', puuid: null, anon: 1 }));
}
// 팟지 카드 = 이 판 앱 사용자 이름(okNames)이 아니면 챔피언 이름으로(잡힌 상대·예측 후보·숨은 영웅의 맞은 적·위기의 아군·어시스트 · 태그 글자 안 이름도)
function anonCard(card, okNames) {
  if (!card || typeof card !== 'object') return card;
  const ok = new Set((okNames || []).map(norm)), swap = [];
  const fix = (o, key) => { if (!o || typeof o[key] !== 'string' || !o[key] || ok.has(norm(o[key]))) return; const to = o.champ || '?'; swap.push([o[key], to]); o[key] = to; };
  const walk = c => {
    if (!c) return;
    for (const k of c.kills || []) fix(k, 'victim');
    for (const a of c.alts || []) fix(a, 'name');
    for (const h of c.hits || []) fix(h, 'name');
    for (const a of c.assists || []) fix(a, 'name');
    if (c.ally) fix(c.ally, 'name');
  };
  walk(card); walk(card.hero);
  const sw = t => swap.reduce((x, [a, b]) => x.split(a).join(b), String(t));
  if (swap.length) { if (Array.isArray(card.tags)) card.tags = card.tags.map(sw); if (card.hero && Array.isArray(card.hero.tags)) card.hero.tags = card.hero.tags.map(sw); }
  return card;
}
// ── 🎮 같이 한 일반 판(v0.1.48) — 내전이 아닌 일반 게임(칼바람 등)에 앱 켠 친구가 2명+ 같은 팀이면 ──────────────
//   기록 = today/days/{day}/normals/{gameId}(내전 순위와 따로 · 조건부 PUT으로 1번만) · 저장에 성공한 앱이 팟지·숨은 영웅을 맡음(우리 팀만 주인공 후보)
//   보기 = today/normalLive(가장 최근 일반 판 팟지 카드) → 그 판에 있던 사람 앱만 가운데 창을 띄움 · 「오늘」 탭에서 다시 보기
const NORMAL_MIN = 2;
const QUEUE_NAME = { 400: '협곡 교차 선택', 430: '일반', 480: '신속 대전', 490: '빠른 대전', 3100: '협곡 내전', 3110: '협곡 내전', 3120: '협곡 내전', 3130: '협곡 내전', 420: '솔로 랭크', 440: '자유 랭크', 450: '칼바람', 2400: '칼바람 대혼란', 900: 'URF', 1900: 'URF', 1700: '아레나', 1710: '아레나' };
const MODE_NAME = { ARAM: '칼바람', CLASSIC: '소환사의 협곡', CHERRY: '아레나', URF: 'URF', KIWI: '칼바람 대혼란' };
const queueName = (id, mode) => QUEUE_NAME[id] || MODE_NAME[String(mode || '').toUpperCase()] || '일반 게임';
const _normDone = new Set();
async function recordNormal(e) {
  if (!e || !e.gameId || !Array.isArray(e.players) || _normDone.has(String(e.gameId))) return;
  _normDone.add(String(e.gameId));
  if (!room) { console.log('[normal] 방에 없음 — 같이 한 판 기록 안 함'); return; }
  const acc = {}; for (const m of roomMembers(room.id)) acc[m.key] = true;   // 🚪 v0.1.94: 같은 방 사람끼리만(예전 = 한 번이라도 앱 켠 사람 전부)
  const byTeam = {};
  for (const p of e.players) if (p.puuid && acc[p.puuid] && p.summonerName) (byTeam[p.teamId] = byTeam[p.teamId] || []).push(p);
  const side = Object.keys(byTeam).sort((a, b) => byTeam[b].length - byTeam[a].length)[0];
  const us = side ? byTeam[side] : [];
  if (us.length < NORMAL_MIN) { console.log(`[normal] 앱 켠 친구 ${us.length}명 — 같이 한 판 아님`); return; }
  const gid = String(e.gameId), day = dayKey(), win = us[0].isWin != null ? !!us[0].isWin : (e.winSide === 'blue') === (Number(side) === 100);
  const ids = {}; for (const p of us) ids[fbKeyOf(p.summonerName)] = p.puuid;
  const rec = { gameId: gid, day, ts: Date.now(), source: e.source || 'eog', queueId: e.queueId == null ? null : e.queueId, gameMode: e.gameMode || null, queue: queueName(e.queueId, e.gameMode),
    side: Number(side), win, us: us.map(p => p.summonerName), ids, gameTime: e.gameTime || 0, stats: anonStats(e.players, await knownPuuids(Object.values(ids))), by: config.myName || '', roomName: room.name, roomId: room.id };   // 🙈 v0.1.316 앱 사용자 아닌 사람 = 챔피언 이름
  const w = await fbPutIfAbsent(`${CT}/days/${day}/normals/${gid}`, withSv(rec));
  if (w.ok) { console.log(`[normal] 같이 한 판 저장 ${rec.queue} ${win ? '승' : '패'} · ${rec.us.join(', ')}`); _profIdx = null; }
  else console.log('[normal] ' + (w.conflict ? '다른 친구 앱이 먼저 저장' : w.err));
  // 🎬 팟지 담당 = 내전처럼 **방장 PC**(그 판에 방장이 있으면) · 방장이 그 판에 없거나 방장이 없으면 기록을 먼저 저장한 앱
  const hostIn = !!(hostRec && hostAlive(hostRec) && Object.values(ids).includes(hostRec.puuid));
  const mine = hostIn ? !!(config.isHost && account && hostRec.puuid === account.puuid) : w.ok;
  if (!mine) return;
  let use = rec;
  if (!w.ok) { const cur = await getJson(`${FIREBASE_DB}/${CT}/days/${day}/normals/${gid}.json`); if (!cur || !Array.isArray(cur.us)) return; if (cur.potg) return; use = cur; }   // 다른 앱이 저장한 기록으로(같은 판)
  console.log(`[normal] 팟지 담당 = 이 앱(${hostIn ? '방장' : '먼저 저장'})`);
  normalPotg(use, use === rec ? e.players : null).catch(err => console.log('[normal] 팟지 오류', err && err.message));   // 팟지 고르기는 원본 이름으로(메모리) · 저장은 anonCard
}
async function normalPotg(rec, full) {
  if (flagOff('potg')) return;   // 🛑 원격 끄기
  if (!potg) return;
  const path = `${CT}/days/${rec.day}/normals/${rec.gameId}`, t0 = Date.now();
  if (!potgMapOk(rec.gameMode, rec.queueId)) return potgOffSr(path, rec.gameId);   // 🗺️ v0.1.233 협곡 일반 판 = 팟지 없음
  let raws = null, n = 0;
  for (;;) {   // 우리 팀 각자 수집이 다 모일 때까지(최대 25초 · 하나도 없으면 60초)
    raws = await potg.readRaws(rec.gameId); n = raws ? Object.keys(raws).length : 0;
    const age = Date.now() - t0;
    if (n >= rec.us.length || (n > 0 && age > 25000) || age > 60000) break;
    await new Promise(r => setTimeout(r, 4000));
  }
  const s = { teamA: rec.us, teamB: [] }, opt = { only: rec.us };
  const st = full || rec.stats;
  const gold = n ? await tlGold(rec.gameId).catch(() => null) : null;   // 🗳️ 2026-12-04 골드 급변·역전 + 명장면 투표(우리 팀 앱 사람만 후보)
  const pc = n ? potg.pickCands(raws, s, st, Object.assign({ gold }, opt)) : null, card = pc ? pc.main : null;
  if (!card) { await fbUpdate(path, { potg: { none: true, gameId: rec.gameId } }); return; }
  const NM = { queue: rec.queue, win: rec.win, us: rec.us, day: rec.day, queueId: rec.queueId || null, gameMode: rec.gameMode || null };   // 🎥 v0.1.252 큐·모드도(연출 카메라 = 칼바람 맵만 · 예전엔 없어서 아수라장 일반 판도 협곡으로 봐 연출이 꺼졌음)
  const prep = async c => {
    c.gameId = rec.gameId; c.normal = NM;
    try { c.splash = await potg.splashFor(c.championId, c.skin); } catch (_) {}
    try {
      const hero = heroAllowed(rec.us.length * 2) ? potg.pickHero(raws, s, st, c.name, Object.assign({ avoid: [c.clipFrom, c.clipTo] }, opt)) : null;   // 팟지와 같은 한타는 숨은 영웅으로 안 고름 · 일반 판은 우리 팀 앱 인원 ×2로 셈(3명+)
      if (hero) { hero.normal = NM; try { hero.splash = await potg.splashFor(hero.championId, hero.skin); } catch (_) {} c.hero = hero; } else delete c.hero;
    } catch (err) { console.log('[normal] 숨은 영웅 고르기 오류', err && err.message); }
    anonCard(c, rec.us);   // 🙈 v0.1.316 우리 팀 앱 사용자 말고는 챔피언 이름
  };
  await prep(card);
  const vote = pc.list.length >= 2 ? { list: pc.list, prep } : null;
  const publish = async () => {
    if (card.skipped) { await skipPublish(card, path); return; }   // 🚫 녹화한 사람이 건너뜀 → 팟지 없음
    await potgWaitFinish(card, path).catch(() => {});   // 🔮 예측 결과
    card.pending = null; card.pendingAt = null; card.showAt = Date.now() + 1500;
    await fbUpdate(path, { potg: card });
    await fbSet(`${RP()}/normalLive`, card);
    bakeFinal(card, path, rec.day);   // 💾 v0.1.251 저장용 완성본(뒤에서 한 번)
  };
  if (!app.isPackaged && process.env.TN_FAKE_CLIP) {
    try { card.clip = await potg.uploadClip(rec.gameId, fs.readFileSync(process.env.TN_FAKE_CLIP), /\.mp4$/i.test(process.env.TN_FAKE_CLIP) ? 'video/mp4' : 'video/webm'); } catch (_) {}
    return publish();
  }
  if (!replayRec || process.platform !== 'win32' || replayBusy) return publish();
  const [clip, hclip] = await recordPotgClip(card, { id: rec.gameId, path, vote }).catch(() => [null, null]);
  if (clip) card.clip = clip; if (hclip && card.hero) card.hero.clip = hclip;
  await publish();
}
function normalFun(m) {   // 🎉 우리 팀 안 재미 지표 한 줄(캐리·탱커·힐러·멀티킬 · ⚖️ v0.1.262 「버스 탑승」·「최다 데스」 뺌 = 라이엇 정책 「Shame players based on any metric」)
  const us = (m.stats || []).filter(p => (m.us || []).some(n => norm(n) === norm(p.summonerName)));
  if (us.length < 2) return [];
  const all = (m.stats || []).slice().sort((a, b) => (b.damage || 0) - (a.damage || 0));
  const top = (f, min) => { const xs = us.filter(p => f(p) > (min || 0)).sort((a, b) => f(b) - f(a)); return xs[0] && (!xs[1] || f(xs[0]) > f(xs[1])) ? xs[0] : null; };
  const out = [], nm = p => p.summonerName;
  const carry = top(p => p.damage || 0);
  if (carry) out.push({ k: 'carry', label: '캐리', name: nm(carry), champId: carry.championId, v: `딜 ${Math.round(carry.damage).toLocaleString('en-US')}${all.indexOf(carry) === 0 ? ' · 전체 1위' : ''}` });
  const multi = us.map(p => ({ p, n: p.pentaKills ? 5 : p.quadraKills ? 4 : p.tripleKills ? 3 : 0 })).filter(x => x.n).sort((a, b) => b.n - a.n)[0];
  if (multi) out.push({ k: 'multi', label: ({ 3: '트리플킬', 4: '쿼드라킬', 5: '펜타킬' })[multi.n], name: nm(multi.p), champId: multi.p.championId, v: '' });
  const tank = top(p => (p.taken || 0) + (p.mitig || 0));
  if (tank && tank !== carry) out.push({ k: 'tank', label: '탱커', name: nm(tank), champId: tank.championId, v: `받은 피해 ${Math.round((tank.taken || 0) + (tank.mitig || 0)).toLocaleString('en-US')}` });
  const heal = top(p => (p.healMates || 0) + (p.shieldMates || 0), 2000);
  if (heal) out.push({ k: 'heal', label: '힐러', name: nm(heal), champId: heal.championId, v: `힐·보호막 ${Math.round((heal.healMates || 0) + (heal.shieldMates || 0)).toLocaleString('en-US')}` });
  return out;
}
const CLIP_MAX = 40 * 1048576;   // 이보다 크면 안 올림 → 카드 · v0.1.71: 12→40MB(영상은 GitHub = 받는 양 제한 없음 · 화질 올림)
let _recLog = [];   // 🎬 녹화 기록(경기 기록 potgRec에 남김 → tools/potg-report.cjs로 어디서 멈췄는지 확인)
// 🎬 팟지 녹화 중 안내(v0.1.56 · 방장 PC) — 리플레이 창을 화면 밖에 숨기고 녹화해서 소리만 남(사장님: 방장이 녹화 중인 걸 알아야 함)
//   → 롤 클라 위쪽 가운데(클라 없으면 화면 위쪽 가운데)에 작은 창 · 클릭 통과 · 녹화 로그(onRecLog)에 맞춰 단계 글만 바뀜
let recToastWin = null, _recToastMsg = { title: '팟지 녹화 중', sub: '리플레이 준비 중…' }, _recParts = 1, _recCur = 1;
function recToastBounds() {
  const W = 400, H = 80, sf = (screen.getPrimaryDisplay().scaleFactor) || 1;   // 80 = 퍼센트 막대 줄(2026-11-01)
  if (_lastRect && !_floating) { const cx = _lastRect[0] / sf, cy = _lastRect[1] / sf, cw = (_lastRect[2] - _lastRect[0]) / sf; return { x: Math.round(cx + (cw - W) / 2), y: Math.round(cy + 14), width: W, height: H }; }
  const wa = screen.getPrimaryDisplay().workArea;
  return { x: Math.round(wa.x + (wa.width - W) / 2), y: wa.y + 16, width: W, height: H };
}
function showRecToast(sub, prog) {
  if (_potgSkip && _potgMode === 'wait' && potgWin && !potgWin.isDestroyed() && potgWin.isVisible()) return;   // 🚫 v0.1.240 건너뛴 뒤엔 기다림 창 안 알림 줄 하나만(위쪽 알림 창을 다시 띄우지 않음)
  if (sub != null) _recToastMsg = Object.assign({}, _recToastMsg, { title: '팟지 녹화 중', sub });
  if (prog !== undefined) Object.assign(_recToastMsg, { pct: prog ? prog.pct : null, left: prog ? prog.left : null });
  if (_potgMode === 'wait' && potgWin && !potgWin.isDestroyed() && potgWin.isVisible()) { hideRecToast(); return; }   // ⏳ 기다림 화면에 같은 막대가 있음
  if (recToastWin && !recToastWin.isDestroyed()) { try { recToastWin.webContents.send('rec-toast', _recToastMsg); } catch (_) {} return; }
  recToastWin = new BrowserWindow(Object.assign(recToastBounds(), {
    frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false, roundedCorners: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  }));
  recToastWin.setAlwaysOnTop(true, 'screen-saver'); recToastWin.setIgnoreMouseEvents(true);
  recToastWin.webContents.on('did-finish-load', () => { if (recToastWin && !recToastWin.isDestroyed()) { recToastWin.webContents.send('rec-toast', _recToastMsg); recToastWin.showInactive(); } });
  recToastWin.on('closed', () => { recToastWin = null; });
  recToastWin.loadFile('desktop/rec.html');
}
function showToast(title, sub, ms) {   // 짧은 안내(녹화 안내 창 재사용 · 녹화 중이면 안 띄움)
  if (_recLocal) return;
  _recToastMsg = { title, sub, pct: null }; showRecToast();
  setTimeout(() => { if (!_recLocal) hideRecToast(); }, ms || 3000);
}
function hideRecToast() { if (recToastWin && !recToastWin.isDestroyed()) { try { recToastWin.destroy(); } catch (_) {} } recToastWin = null; }
// 🔴 팀원에게도(v0.1.57) — 녹화하는 앱이 단계마다 today/potgRec {at, who, players, sub}를 적고 끝나면 지움 → 그 판에 있던 사람 앱은 pollSession(3초)에서 읽어 같은 안내
let _recLocal = false, _recPlayers = [], potgRecRaw = null;
function recStage(sub) {   // 내 PC 녹화 단계 → 내 안내 + 서버
  showRecToast(sub, recProgNow());
  recPush();
}
function recPush() { if (_potgSkip) return; const p = recProgNow();   // v0.1.210 건너뛰면 「녹화 중」을 더 안 올림
  fbSet(`${RP()}/potgRec`, { at: Date.now(), who: config.myName || null, players: _recPlayers, sub: _recToastMsg.sub, pct: p ? p.pct : null, left: p ? p.left : null }).catch(() => {}); }
function recEnd() { _recLocal = false; recProgStop(); hideRecToast(); const rp = `${RP()}/potgRec`; fbSet(rp, null).catch(() => {}); setTimeout(() => { if (!_recLocal) fbSet(rp, null).catch(() => {}); }, 2500); }   // v0.1.210 2.5초 뒤 한 번 더(늦게 도착한 진행 올리기가 다시 살리지 않게)
// 📊 녹화 진행 퍼센트(2026-11-01 사장님: 얼마나 걸리는지 보이게) — 시작 때 장면마다 예상 시간(실측 로그 기준: 열기 ~10초 · 연출 카메라 미리 보기 = 구간/2 + 상대마다 2.2초
//   · 녹화 = 구간 실제 시간 + 2.5초 · 올리기 4초/영상)
//   실측 맞춤(자야: 미리 보기 끝 22.2초·녹화 끝 42.2초 → 예상 23.0·44.0 / 제이스: 23.5·45.5 → 24.2·47.6)을 더해 total → 지난 시간으로 차오르되 다음 단계 표시(열림·미리 보기 끝·장면 끝·닫음) 전에는 그 직전에서 기다리고,
//   단계가 실제로 오면 그 지점으로 맞춤(늦으면 멈춰 있다가 따라잡음 · 빠르면 건너뜀) · 0.5초마다 안내 창, 2초마다 서버(팀원 안내)
let _recProg = null, _recProgTimer = null;
function recProgStart(parts, keep) {   // keep = 🗳️ 투표 뒤 장면이 정해짐 → 지난 시간은 그대로 두고 남은 단계만 다시 어림
  const P0 = keep && _recProg ? _recProg : null, est0 = P0 ? Math.min(P0.sec + (Date.now() - P0.at) / 1000, P0.cap) : 0;
  const PRE = makeReplayRec.PRE || 3, marks = [['open', 6]]; let t = 6;   // 리플레이를 새로 받아야 하면 ~8초 더(그동안은 6초 직전에서 기다림)
  parts.forEach((p, i) => {
    const warm = Math.max(0, p.from - PRE - 2); t += 0.5;
    if (p.direct) { t += p.direct.fight ? 28 : (p.to + 0.6 - warm) / 2 + 0.5 + ((p.direct.victims || []).length) * 1.9; marks.push(['scout' + (i + 1), t]); }   // ⚔️ 한타 카메라 미리 보기 = 실측 28초(그웬 판 6명)
    t += (p.to - warm) + 1 + slowExtra(p.speed, warm, p.to); marks.push(['rec' + (i + 1), t]);   // 🐢 슬로 구간을 느리게 찍는 만큼 더
  });
  t += 0.5; marks.push(['close', t]); t += 2 + 4 * parts.length;
  _recProg = { total: t, marks, sec: 0, at: Date.now(), cap: marks[0][1] - 0.5 };
  if (P0) { const P = _recProg; P.sec = Math.max(est0, marks[0][1]); const nx = marks.find(x => x[1] > P.sec + 0.01); P.cap = nx ? nx[1] - 0.5 : t - 0.5; return; }   // 리플레이는 이미 열림(parts()는 열린 뒤 불림) · 타이머는 그대로
  clearInterval(_recProgTimer); let n = 0;
  _recProgTimer = setInterval(() => { if (!_recLocal || !_recProg) return recProgStop(); showRecToast(null, recProgNow()); waitProgPush(); if (++n % 4 === 0) recPush(); }, 500);
}
function recProgNow() {
  const P = _recProg; if (!P) return null;
  const est = Math.min(P.sec + (Date.now() - P.at) / 1000, P.cap);
  return { pct: Math.max(1, Math.min(99, Math.round(est / P.total * 100))), left: Math.max(1, Math.round(P.total - est)) };
}
function recProgMark(key) {
  const P = _recProg; if (!P) return; const m = P.marks.find(x => x[0] === key); if (!m) return;
  const est = Math.min(P.sec + (Date.now() - P.at) / 1000, P.cap);
  P.sec = Math.max(est, m[1]); P.at = Date.now();
  const nx = P.marks.find(x => x[1] > P.sec + 0.01); P.cap = nx ? nx[1] - 0.5 : P.total - 0.5;
}
function recProgStop() { clearInterval(_recProgTimer); _recProgTimer = null; _recProg = null; }
function onRecLog(m) {   // replayrec 로그 → 안내 글
  if (!_recLocal) return;   // ⚠️ v0.1.90: 안내 창(recToastWin) 유무로 막으면 안 됨 — 기다림 화면(v0.1.89)이 뜨면 안내 창을 닫아서 단계 맞춤이 전부 빠져 막대가 첫 단계 직전(몇 %)에서 멈춰 있었음
  const sc =() => _recParts > 1 ? `장면 ${_recCur}/${_recParts}` : '장면';
  const mm = /── 장면 (\d+)/.exec(m); if (mm) _recCur = +mm[1];
  if (m.includes('리플레이 열림')) recProgMark('open');   // 📊 진행 퍼센트 단계 맞춤
  if (m.includes('연출 카메라: 주인공 위치') || m.includes('주인공 위치 기록 실패')) recProgMark('scout' + _recCur);
  if (m.includes('녹화 구간 끝')) recProgMark('rec' + _recCur);
  if (m.includes('리플레이 닫음')) recProgMark('close');
  if (m.includes('리플레이 받기')) recStage('리플레이 받는 중…');
  else if (m.includes('리플레이 준비됨')) recStage('리플레이 여는 중… (소리가 잠깐 나요)');
  else if (m.includes('되감기')) recStage(`${sc()} 준비 중…`);
  else if (m.includes('연출 카메라: 주인공 위치')) recStage(`${sc()} 녹화 준비 중…`);
  else if (m.includes('녹화 중') && !_recToastMsg.sub.startsWith(`${sc()} 녹화 중`)) recStage(`${sc()} 녹화 중 · 들리는 소리는 리플레이입니다`);
  else if (m.includes('리플레이 닫음')) recStage('영상 정리하고 올리는 중… (곧 끝납니다)');
}
// 🎥 팟지 카메라 시야(v0.1.80) — 리플레이 기본 50 + 위에서 비스듬히(56°) 내려다봐 주인공이 화면 아래쪽에 놓이고, 1.15배로 잘라내 아래가 잘렸음
//   (사장님: 본인이 잘 안 보일 때 · 먼 사거리) → 잘라내기 없앰 + 시야 60 · 사거리 500+(Data Dragon stats.attackrange)나 원거리로 바뀌는 챔피언은 68
//   실측(자야 트리플킬 880~893 · 50/55/70 비교): 50은 둘째 킬 때 자야가 화면 맨 아래 가장자리(잘라낸 영역 밖) · 70은 화면 안
const FOV_BASE = 60, FOV_RANGED = 68, RANGED_FORMS = new Set([126, 76, 10, 150, 60]);   // 제이스·니달리·케일·나르·엘리스(기본 사거리는 근접으로 나옴)
let _ranges = null, _rangesAt = 0;
async function champRanges() {
  if (_ranges && Date.now() - _rangesAt < 12 * 3600e3) return _ranges;
  try {
    const v = ((await getJson('https://ddragon.leagueoflegends.com/api/versions.json')) || [])[0];
    const d = v ? await getJson(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`) : null, m = {};
    for (const c of Object.values((d && d.data) || {})) m[Number(c.key)] = c.stats && c.stats.attackrange;
    if (Object.keys(m).length) { _ranges = m; _rangesAt = Date.now(); }
  } catch (_) {}
  return _ranges || {};
}
async function potgFov(championId) { const r = (await champRanges())[championId]; return RANGED_FORMS.has(Number(championId)) || r >= 500 ? FOV_RANGED : FOV_BASE; }
// 🐢 v0.1.120: 슬로 구간을 리플레이에서 **미리 느리게 재생하며** 녹화(사장님: 슬로가 버벅임 — 30장 영상을 팟지 화면이 0.3배로 틀어 1초 9장이었음)
//   롤 리플레이 /replay/sequence `playbackSpeed` 키프레임(게임 시각) → 그 구간도 실제 시간 1초 30장으로 찍힘 → 팟지 화면은 그 구간을 1배속으로(potg/potg.js timeMap·spdAt)
//   구간·속도 ⚠️ potg/potg.js와 같게: 팟지 = 마지막 킬 −0.7~+FREEZE_AFTER 0.3배 · 중간 킬 −0.45~+0.3 0.4배(rateFor) · 숨은 영웅 = 핵심 −0.6~+0.35 0.35배(playHeroVideo rateAt)
const FREEZE_AFTER = 0.15, SLOW_RAMP = 0.03;
const potgSlow = ms => { const last = ms[ms.length - 1]; return g => { for (const m of ms) { if (m === last ? g >= m - 0.7 && g <= m + FREEZE_AFTER : g >= m - 0.45 && g <= m + 0.3) return m === last ? 0.3 : 0.4; } return 1; }; };
const heroSlow = peak => g => (g >= peak - 0.6 && g <= peak + 0.35 ? 0.35 : 1);
function slowKeys(spAt, bounds) {   // 속도 함수 + 바뀌는 지점들 → [[게임 초, 속도], …](바뀌는 곳마다 SLOW_RAMP초 경사) · 슬로 없으면 null
  const bs = [...new Set(bounds.filter(Number.isFinite).map(b => +b.toFixed(3)))].sort((a, b) => a - b), keys = [];
  let prev = 1;
  for (const b of bs) {
    const nx = spAt(b + 1e-4); if (nx === prev) continue;
    const t0 = Math.max(b, keys.length ? keys[keys.length - 1][0] + 0.001 : b);
    keys.push([+t0.toFixed(3), prev], [+(t0 + SLOW_RAMP).toFixed(3), nx]); prev = nx;
  }
  return keys.length ? keys : null;
}
const spdAt = (K, g) => { if (!K || !K.length) return 1; if (g <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (g <= K[i][0]) { const [a, va] = K[i - 1], [b, vb] = K[i]; return va + (vb - va) * ((g - a) / Math.max(1e-6, b - a)); } return K[K.length - 1][1]; };   // potg/potg.js와 같음
const slowExtra = (K, a, b) => { if (!K) return 0; let w = 0; for (let x = a; x < b; x += 0.01) w += Math.min(0.01, b - x) * (1 / Math.max(0.05, spdAt(K, x)) - 1); return w; };   // 게임 a→b초를 찍는 데 더 걸린 실제 시간(= 영상이 늘어난 만큼)
// 🚫 v0.1.118: 팟지 건너뛰기(사장님: 쓸만한 장면 없는 노잼판 — 「팟지 준비 중」일 때 녹화하는 PC가 취소) — 기다림 화면 버튼(녹화하는 사람에게만) → 'potg-cancel'
//   → replayRec.cancel()(녹화 멈춤·리플레이 닫기·소리 켜기) · 영상 안 올림 · potgWait.skipped(다른 사람 화면에 「○○님이 건너뛰었습니다」) → 5초 뒤 지움 · 기록 potg = {none, skipped, by}
let _potgSkip = false;
ipcMain.on('potg-cancel', () => {
  if (!_recLocal || !replayRec || _potgSkip) return;
  _potgSkip = true; try { replayRec.cancel(); } catch (_) {}
  recProgStop();   // v0.1.240 진행 알림이 0.5초마다 위쪽 알림 창을 다시 띄우지 않게
  _recLog.push(`${new Date().toTimeString().slice(0, 8)} 🚫 팟지 건너뛰기(${config.myName || '녹화한 사람'})`);
  // v0.1.240 알림은 한 가지만 — 기다림 창이 보이면 그 안 알림 줄로(위쪽 알림 창은 내림) · 안 보이면 위쪽 알림 창에 「건너뜀」
  if (_potgMode === 'wait' && potgWin && !potgWin.isDestroyed() && potgWin.isVisible()) hideRecToast(); else showRecToast('🚫 팟지 건너뜀 · 이번 판은 팟지 없이 넘어갑니다', null);
  _waitKeep = _waitCache ? String(_waitCache.id) : _waitKeep;
  fbUpdate(`${RP()}/potgWait`, { skipped: config.myName || '녹화한 사람', skippedAt: Date.now() }).catch(() => {});
  fbSet(`${RP()}/potgRec`, null).catch(() => {});   // v0.1.210 친구들 「○○님 PC에서 찍는 중」 안내를 바로 내림
});
async function skipPublish(card, path) {   // 건너뛴 판 = 팟지 없음으로 기록(카드도 안 띄움)
  await new Promise(r => setTimeout(r, 5000));   // 다른 사람 기다림 화면에 「건너뛰었습니다」가 보일 시간
  await potgWaitFinish(card, path).catch(() => {});
  const none = { none: true, skipped: true, gameId: String(card.gameId), by: config.myName || null };
  await fbUpdate(path, { potg: none }).catch(() => {});
  return none;
}
async function recordPotgClip(card, g) {
  if (flagOff('rec')) { console.log('[flags] 리플레이 녹화 꺼짐 → 카드만'); return [null, null]; }   // 🛑 원격 끄기 rec   // g = { id: 게임 번호, path: 녹화 기록 남길 경기 기록 경로 } → [팟지 영상 meta, 숨은 영웅 영상 meta] (실패한 쪽은 null)
  replayBusy = true; _recLog = []; _potgSkip = false;
  // 🗳️ 2026-12-04 명장면 투표(g.vote = {list: 후보 카드(0 = 자동 1위), prep}) — 리플레이를 받고 여는 동안(실측 ~18초) 투표 → 녹화 모듈이 장면을 찍기 직전에 parts()를 부름 = 투표로 고른 장면
  const V = g.vote && Array.isArray(g.vote.list) && g.vote.list.length >= 2 ? Object.assign({}, g.vote, { until: Date.now() + VOTE_MS }) : null;
  if (V) V.order = V.list.map((c, i) => i).sort((a, b) => (V.list[a].t0 || 0) - (V.list[b].t0 || 0));   // 화면 = 시각 순
  let H = card.hero;   // v0.1.44: 숨은 영웅이 있으면 리플레이 한 번 열어 두 장면을 이어서 녹화
  _recParts = H ? 2 : 1; _recCur = 1; _recLocal = true;   // 🎬 방장(과 그 판 팀원)에게 녹화 중 안내
  _recPlayers = card.normal ? (card.normal.us || []) : [...((sessionData && sessionData.teamA) || []), ...((sessionData && sessionData.teamB) || [])];
  recStage(V ? '명장면 투표 중 · 리플레이 준비 중…' : '리플레이 준비 중…');
  potgWaitStart(card, g, V).catch(() => {});   // ⏳ 기다림 화면(투표 판이면 후보 카드)
  if (potg && potg.prepUpload) potg.prepUpload(!!g.keep).catch(() => {});   // ⚡ v0.1.125: 올리기 토큰을 녹화하는 동안 미리(올리기 때 3초 아낌)
  const fov = async id => potgFov(id).catch(() => FOV_BASE);
  // 🎥 연출 카메라(2026-11-01 · replayrec direct): 처음 2.4초 주인공 정면(누구 팟지인지) → 교전은 주인공 + 잡힐 상대가 다 보이게 · 팟지는 소개 몫으로 2초 앞부터
  //   이름이 안 잡히면 영문 챔피언 이름(alias)으로 — 한글 챔피언 이름은 리플레이가 못 알아들음(실측)
  const champs = await getChamps().catch(() => ({})), alias = id => (champs[id] && champs[id].alias) || '';
  // 🗺️ v0.1.232 연출 카메라는 칼바람 다리 지도(replayrec LANE12) 기준 → 협곡(내전 lolGame 'sr' · 일반 CLASSIC 등) 판은 연출 없이 주인공 따라가기
  // 🎥 v0.1.252: 협곡으로 **확실한** 판만 연출 끔(모드 CLASSIC · 협곡 큐 · 큐 이름) — 예전 = 칼바람으로 확실해야 켬 → 일반 판 카드엔 모드·큐가 없어 11/19(v0.1.232)부터 일반 판 연출이 전부 꺼져 있었음(사장님: 주인공 시점이 잘 안 됨)
  const SRQ = [400, 420, 430, 440, 480, 490, 3100, 3110, 3120, 3130], nm = card.normal;
  const aramMap = nm ? !(nm.gameMode === 'CLASSIC' || SRQ.includes(Number(nm.queueId)) || /협곡|랭크|신속|빠른|교차/.test(nm.queue || '')) : !(sessionData && sessionData.lolGame === 'sr');
  if (!aramMap) console.log('[potg] 협곡 판 → 연출 카메라 없이 주인공 따라가기');
  const srIn = !aramMap && !nm;   // 🗺️ v0.1.324 협곡 내전 = 연출 카메라(소개만 기본 방향 · replayrec c.sr) · 그웬 판 실측: 따라붙기 카메라는 협곡 추격에서 주인공이 화면 끝·싸움이 가운데에 없음
  const build = async () => {   // 지금 card(투표로 바뀌었으면 바뀐 장면) → 녹화 장면 목록
    const victims = (card.kills || []).map(k => ({ name: k.victim, alias: alias(k.championId), t: k.t })).filter(v => v.name && Number.isFinite(v.t));
    const kts = (card.kills && card.kills.length ? card.kills.map(k => k.t) : [card.obj ? card.obj.t : card.t1]).filter(Number.isFinite);   // potg/potg.js killsAt과 같은 킬 시각
    H = card.hero; _recParts = H ? 2 : 1;
    return [{ from: Math.max(0, card.clipFrom - 2), to: card.clipTo, focus: card.name, champ: alias(card.championId), fov: card.fight ? 58 : await fov(card.championId), direct: card.fight ? { sr: true, fight: (card.kills || []).map(k => ({ t: k.t, killer: k.killer, kalias: alias(k.kchampId), victim: k.victim, valias: alias(k.championId) })) } : aramMap ? { victims } : srIn ? { victims, sr: true } : null, speed: slowKeys(potgSlow(kts), kts.flatMap(m => [m - 0.7, m - 0.45, m + 0.3, m + FREEZE_AFTER])) }]
  .concat(H ? [{ from: H.clipFrom, to: H.clipTo, focus: H.name, champ: alias(H.championId), fov: await fov(H.championId), direct: aramMap ? { victims: [] } : srIn ? { victims: [], sr: true } : null, speed: slowKeys(heroSlow(H.peak), [H.peak - 0.6, H.peak + 0.35]) }] : []);
  };
  let parts = null;
  const decided = V ? voteApply(card, V).catch(e => console.log('[potg] 투표 오류', e && e.message)) : Promise.resolve();
  const partsFn = async () => { await decided; parts = await build(); recProgStart(parts, true); return parts; };
  if (V) recProgStart(await build());   // 진행 막대 = 우선 자동 1위 장면으로 어림(고른 뒤 다시 맞춤)
  else { parts = await build(); recProgStart(parts); }
  // 🚫 v0.1.206(사장님: 건너뛰기를 바로 눌렀는데 정상으로 돌아가며 녹화가 다시 시작됨) — 녹화 모듈은 record()를 부를 때 건너뛰기 표시(_cancel)를 지움
  //   → 위 준비(챔피언 정보·시야 계산 · 2~3초) 사이에 누른 건너뛰기가 사라져 리플레이를 열었음(11/14 00:38 판: 누름 00:38:17 → 녹화 시작 00:38:20)
  //   → 이미 눌렀으면 녹화를 아예 부르지 않음(record()의 지우기는 부르는 순간 바로 일어나 그 뒤에 누른 건 그대로 먹음)
  if (_potgSkip) _recLog.push(`${new Date().toTimeString().slice(0, 8)} 🚫 녹화 시작 전에 건너뜀 → 리플레이 안 엶`);
  const t0 = Date.now(), recP = _potgSkip ? Promise.resolve(null) : replayRec.record({ gameId: g.id, parts: V ? partsFn : parts });
  recP.catch(() => {}).finally(() => { setTimeout(() => { replayBusy = false; }, 6000); restoreClientAfterRec(); });   // 🪟 2026-12-06 사장님 메모 13: 녹화가 끝난 뒤에도 최소화된 롤 클라를 되살림(예전엔 녹화 중에만 되살려 → 끝난 뒤 클라가 최소화로 남음)   // 리플레이가 실제로 끝나고(닫히고) 조금 더 지나야 풀림(시간 초과로 먼저 카드를 보여줘도)
  const metas = [null, null], whys = [], secs = [null, null], ups = [], LIMIT = (H || V ? 260000 : 180000) + (V ? VOTE_MS : 0);
  try {
    const files = await Promise.race([recP, new Promise(r => setTimeout(() => r(null), LIMIT))]);
    await decided; if (!parts) parts = await build();   // 🗳️ 리플레이를 못 열었어도 투표로 고른 장면 카드로
    if (_potgSkip) { whys.push('건너뜀(녹화한 사람)'); card.skipped = true; for (const f of (Array.isArray(files) ? files : [files])) if (f) try { fs.unlinkSync(f); } catch (_) {} }   // 🚫 v0.1.118 — 영상이 있어도 안 올림 · v0.1.207 찍어 둔 파일은 지움(예전엔 replay-rec 폴더에 남았음)
    else if (!files) whys.push(Date.now() - t0 >= LIMIT - 1000 ? `${LIMIT / 60000}분 초과` : '녹화 안 됨');
    for (let i = 0; files && !_potgSkip && i < parts.length; i++) {
      const file = files[i], tag = i ? '숨은 영웅' : '팟지';
      if (!file) { whys.push(tag + ' 녹화 안 됨'); continue; }
      let buf = fs.readFileSync(file);
      // 🔍 2026-11-01(사장님: 화질이 아직도 떨어짐): 롤 원본(1920×1080·VP8 ~6.7Mbps)을 실시간으로 한 번 더 압축(VP9 8Mbps)하면 그만큼 뭉개짐 → 1920 폭 이하·40MB 이하면 **원본 그대로** 올림(길이만 읽음)
      const pr = buf.length <= CLIP_MAX ? await probeClip(file).catch(() => null) : null;
      const orig = pr && pr.w > 0 && pr.w <= 1920 && pr.sec > 0;
      if (orig) { secs[i] = pr.sec; _recLog.push(`${tag} 원본 그대로 ${(buf.length / 1048576).toFixed(1)}MB ${pr.w}×${pr.h} ${pr.sec.toFixed(2)}초`); }
      const small = orig ? null : await shrinkClip(file).catch(e => { _recLog.push(tag + ' 줄이기 실패 ' + (e && e.message)); return null; });   // 잘라내지 않고 1920×1080 그대로·8Mbps(v0.1.80: 1.15배로 자르면 화면 아래쪽 주인공이 잘림)
      if (small && Number.isFinite(small.sec)) secs[i] = small.sec;   // 롤 원본 영상 길이 → 영상 0초가 게임 몇 초인지 정확히(아래)
      // v0.1.71: 화질을 올려 원본보다 커질 수 있음 → 크기 비교 안 함(잘라 맞춘 화면 = 주인공 중심이 기준)
      if (small && small.buf.length > 100000 && small.buf.length <= CLIP_MAX) { _recLog.push(`${tag} 다시 녹화 ${(buf.length / 1048576).toFixed(1)}→${(small.buf.length / 1048576).toFixed(1)}MB ${small.w}×${small.h}`); buf = small.buf; }
      if (buf.length > CLIP_MAX) whys.push(`${tag} 너무 큼 ${(buf.length / 1048576).toFixed(1)}MB`);
      else ups.push(potg.uploadClip(i ? g.id + 'h' : g.id, buf, 'video/webm', !!g.keep).then(m => { metas[i] = m; if (!m) whys.push(tag + ' 올리기 실패'); }, () => { whys.push(tag + ' 올리기 실패'); }));   // v0.1.117: 두 영상 동시에(예전엔 차례로)
      try { fs.unlinkSync(file); } catch (_) {}   // 내용은 이미 메모리(buf)에
    }
    await Promise.all(ups);
  } catch (e) { whys.push('오류 ' + (e && e.message)); }
  // 🎬 영상 0초 = 롤이 실제로 찍기 시작한 게임 시각 → 영상이 생긴 장면은 clipFrom을 거기로(안 하면 킬 자막·슬로가 어긋남 · v0.1.58)
  //   = 녹화 끝(clipTo) − 원본 영상 길이(실측 540~556 요청 → 18.94초 → 537.06) · 길이를 모르거나 이상하면 되감기 지점(clipFrom − 3)
  //   ⚠️ v0.1.90: 연출 카메라(키프레임) 녹화는 롤이 startTime(= from)부터 찍음(11/1 실기 9장면 모두 clipTo − 길이 = from ±0.11)
  //   → 옛 「되감기 지점 ±2초」 검사에 걸려(차이 3초) 되감기 지점으로 떨어져 킬 자막·슬로가 3초 늦었음 → 되감기 지점 −1 ~ from +1 사이면 실측을 믿음
  //   🐢 v0.1.120: 슬로 구간을 느리게 찍은 만큼 영상이 길어짐 → 길이에서 늘어난 몫(slowExtra · from~to)을 빼고 계산 · K = 그 장면 속도 표
  const vStart = (c, sec, K) => { const g = makeReplayRec.videoStart(c.clipFrom, c.clipTo), f = Math.max(0, Math.min(c.clipFrom, c.clipTo - 3)), m = sec != null ? c.clipTo - (sec - slowExtra(K, f, c.clipTo)) : null; return m != null && m >= g - 1 && m <= f + 1 ? +m.toFixed(2) : g; };
  //   🛡️ 롤이 속도 키프레임을 무시했으면(영상이 안 늘어남) 속도 표를 버리고 예전 방식 — 표만 믿으면 킬 자막이 몇 초씩 어긋남
  //   판단 = 원본 길이가 「늘어난 길이」(구간 + slowExtra)와 「안 늘어난 길이」 중 어디에 가까운가(연출 카메라 녹화는 from부터 찍힘)
  for (const i of [0, 1]) {
    const pt = parts[i], K = pt && pt.speed; if (!K || secs[i] == null) continue;
    const span = (i ? H.clipTo : card.clipTo) - pt.from, ex = slowExtra(K, pt.from, i ? H.clipTo : card.clipTo);
    if (Math.abs(secs[i] - (span + ex)) > Math.abs(secs[i] - span)) { pt.speed = null; _recLog.push(`${i ? '숨은 영웅' : '팟지'} 슬로 녹화 안 먹음(원본 ${secs[i].toFixed(2)}초 · 기대 ${(span + ex).toFixed(2)}초) → 예전 방식으로 재생`); }
    else _recLog.push(`${i ? '숨은 영웅' : '팟지'} 슬로 녹화 ✅ +${ex.toFixed(2)}초(원본 ${secs[i].toFixed(2)}초)`);
  }
  if (metas[0]) { const v0 = vStart({ clipFrom: parts[0].from, clipTo: card.clipTo }, secs[0], parts[0].speed); card.clipLead = +(card.clipFrom - v0).toFixed(2); card.clipFrom = v0; card.directed = true; if (parts[0].speed) card.spd = parts[0].speed; }   // directed = 연출 카메라 영상(팟지 창이 확대 안 함) · spd = 🐢 속도 표
  if (metas[1] && H) { const v0 = vStart(H, secs[1], parts[1].speed); H.clipLead = +(H.clipFrom - v0).toFixed(2); H.clipFrom = v0; H.directed = true; if (parts[1].speed) H.spd = parts[1].speed; }
  if (metas[0] || metas[1]) _recLog.push(`영상 시작 = 게임 ${metas[0] ? card.clipFrom : '-'}초${H && metas[1] ? ` · 숨은 영웅 ${H.clipFrom}초` : ''} (원본 길이 ${secs.map(x => x == null ? '?' : x.toFixed(2)).join('/')}초)`);
  const sec = Math.round((Date.now() - t0) / 1000), mb = m => m ? +(m.size / 1048576).toFixed(1) : null;
  recEnd(); setTimeout(tryInstallUpdate, 8000);   // 녹화 끝 → 안내 닫기 · 업데이트 기다리던 중이면 이제 설치
  fbUpdate(g.path, { potgRec: { ok: !!metas[0], hero: H ? !!metas[1] : null, why: whys.join(' · ') || null, sec, mb: mb(metas[0]), mbHero: mb(metas[1]), lines: _recLog.slice(-40), at: Date.now() } }).catch(() => {});
  return metas;
}
// 🎬 녹화 영상 줄이기(v0.1.34~35) — 숨은 창에서 다시 재생하며 다시 녹화(v0.1.80부터 잘라내기 없음)(소리 포함) · 영상 길이만큼 걸림
//   v0.1.71(사장님: 화질 때문에 잘 안 보임): 1280×720·3.5Mbps → **최대 1920 폭(잘라낸 해상도 그대로, 늘리지 않음)·8Mbps** — 영상은 GitHub라 받는 양 걱정 없음
async function probeClip(file) {   // 원본 영상 길이·크기(다시 녹화 없이)
  const w = new BrowserWindow({ show: false, width: 320, height: 200, skipTaskbar: true, webPreferences: { backgroundThrottling: false, contextIsolation: true } });
  try {
    await w.loadFile('potg/shrink.html');
    return await Promise.race([w.webContents.executeJavaScript(`probe(${JSON.stringify(pathToFileURL(file).href)})`), new Promise((_, no) => setTimeout(() => no(new Error('시간 초과')), 15000))]);
  } finally { try { w.destroy(); } catch (_) {} }
}
async function shrinkClip(file) {
  const w = new BrowserWindow({ show: false, width: 320, height: 200, skipTaskbar: true, webPreferences: { backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', contextIsolation: true } });
  try {
    await w.loadFile('potg/shrink.html');
    const r = await Promise.race([w.webContents.executeJavaScript(`shrink(${JSON.stringify(pathToFileURL(file).href)}, 1920, 8000, 1)`), new Promise((_, no) => setTimeout(() => no(new Error('시간 초과')), 90000))]);
    return r && r.b64 ? { buf: Buffer.from(r.b64, 'base64'), sec: r.sec, w: r.w, h: r.h } : null;
  } finally { try { w.destroy(); } catch (_) {} }
}
// 🎬 리플레이 창 숨기기(v0.1.37) — 리플레이 게임 창(League of Legends.exe)이 뜨면 0.1초마다 확인해 화면 밖(-4000,-4000)으로 옮기고
//    작업 표시줄에서 빼고(도구 창), 포커스를 가져갔으면 원래 창(롤 클라 등)에 돌려줌 · show() = 숨기기 멈추고 화면 안으로(화면 밖에서 롤이 멈출 때 대비)
const HIDE_PS = String.raw`
Add-Type @'
using System; using System.Runtime.InteropServices;
public class TNW {
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr h, int i, int v);
  public struct RECT { public int L, T, R, B; }
}
'@
$mode = $args[0]; $prev = [TNW]::GetForegroundWindow(); $end = (Get-Date).AddSeconds([int]$args[1]); $n = 0
while ((Get-Date) -lt $end) {
  foreach ($p in Get-Process -Name 'League of Legends' -ErrorAction SilentlyContinue) {
    $h = $p.MainWindowHandle; if ($h -eq [IntPtr]::Zero) { continue }
    $r = New-Object TNW+RECT; [void][TNW]::GetWindowRect($h, [ref]$r)
    if ($mode -eq 'show') { [void][TNW]::SetWindowPos($h, [IntPtr]::Zero, 80, 80, 0, 0, 0x15); Write-Output 'shown'; exit }
    if ($r.L -gt -3000) {
      $ex = [TNW]::GetWindowLong($h, -20); [void][TNW]::SetWindowLong($h, -20, (($ex -bor 0x80) -band (-bnot 0x40000)))
      [void][TNW]::SetWindowPos($h, [IntPtr]::Zero, -4000, -4000, 0, 0, 0x15); $n++; Write-Output "moved $n"
      if ($prev -ne [IntPtr]::Zero -and [TNW]::GetForegroundWindow() -eq $h) { [void][TNW]::SetForegroundWindow($prev) }
    }
  }
  Start-Sleep -Milliseconds 100
}`;
function hideReplayWindow() {
  const { spawn } = require('child_process');
  const run = (mode, sec) => spawn('powershell.exe', psArgs('hide', HIDE_PS, [mode, sec]), { windowsHide: true });   // 여러 줄 스크립트는 인코딩해서 넘김
  let moved = 0, ps = run('hide', 300);
  ps.stdout.on('data', b => { const m = String(b).match(/moved (\d+)/g); if (m) moved = +m[m.length - 1].split(' ')[1]; });
  ps.on('error', () => {});
  const stop = () => { try { ps.kill(); } catch (_) {} return moved; };
  return { stop, show: () => { stop(); try { run('show', 10).on('error', () => {}); } catch (_) {} } };
}
// 🔇 v0.1.92: 녹화하는 동안 리플레이 소리를 방장 스피커에서만 끔(사장님: 소리가 계속 나서 별로) — 윈도우 볼륨 믹서의 그 프로세스 세션 음소거(Core Audio)
//   실측(2026-11-02 8442329573): 꺼도 롤이 녹화하는 영상엔 소리가 그대로(평균 −28.4dB · 음소거 안 한 어제 녹화 −30.5dB)
//   ⚠️ 윈도우가 앱별 음소거를 「League of Legends.exe」 전체로 기억함(시험 때 실제로 남아 다음 게임까지 음소거될 뻔) → 리플레이 닫기 전에 꼭 풀고,
//   그 전에 앱이 꺼졌으면(replay-mute.json 남음) 다음 실제 게임 중에 그 게임 프로세스 세션을 풂(unmuteLeftover)
const MUTE_PS = `
Add-Type @'
using System;using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class TNMMDE {}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITNMMDE { int N1(); [PreserveSig] int GetDefaultAudioEndpoint(int f, int r, out ITNMMD d); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITNMMD { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITNASM2 { int N1(); int N2(); [PreserveSig] int GetSessionEnumerator(out ITNASE e); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITNASE { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, out ITNASC2 s); }
[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITNASC2 { int N0(); int N1(); int N2(); int N3(); int N4(); int N5(); int N6(); int N7(); int N8(); int N9(); int N10(); [PreserveSig] int GetProcessId(out uint p); }
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITNSAV { [PreserveSig] int SetMasterVolume(float v, ref Guid g); [PreserveSig] int GetMasterVolume(out float v); [PreserveSig] int SetMute(bool m, ref Guid g); [PreserveSig] int GetMute(out bool m); }
public class TNMute {
  public static string Run(string pids, bool mute) {
    var want = new System.Collections.Generic.HashSet<uint>(); foreach (var x in pids.Split(',')) { uint v; if (uint.TryParse(x, out v)) want.Add(v); }
    var en = (ITNMMDE)(new TNMMDE()); int hit = 0, muted = 0;
    for (int role = 0; role < 3; role++) {
      ITNMMD d; if (en.GetDefaultAudioEndpoint(0, role, out d) != 0) continue;
      object m; var iid = typeof(ITNASM2).GUID; d.Activate(ref iid, 23, IntPtr.Zero, out m); ITNASE e; ((ITNASM2)m).GetSessionEnumerator(out e); int n; e.GetCount(out n);
      for (int i = 0; i < n; i++) { ITNASC2 s; e.GetSession(i, out s); uint p; s.GetProcessId(out p); if (!want.Contains(p)) continue; var g = Guid.Empty; ((ITNSAV)s).SetMute(mute, ref g); bool mm; ((ITNSAV)s).GetMute(out mm); hit++; if (mm) muted++; }
    }
    return "sessions=" + hit + " muted=" + muted;
  }
}
'@
[TNMute]::Run($args[0], $args[1] -eq '1')`;
const MUTE_FLAG = () => path.join(app.getPath('userData'), 'replay-mute.json');
function gameAudioMute(pids, on) {   // → {sessions, muted} · 실패면 null
  return new Promise(r => {
    const ids = [].concat(pids || []).filter(Boolean).join(','); if (!ids || process.platform !== 'win32') return r(null);
    if (on) try { fs.writeFileSync(MUTE_FLAG(), JSON.stringify({ at: Date.now(), pids: ids })); } catch (_) {}
    require('child_process').execFile('powershell.exe', psArgs('mute', MUTE_PS, [ids, on ? 1 : 0]), { windowsHide: true, timeout: 15000 }, (e, out) => {
      const m = /sessions=(\d+) muted=(\d+)/.exec(String(out || '')); if (!m) return r(null);
      const res = { sessions: +m[1], muted: +m[2] };
      if (!on && res.muted === 0) try { fs.unlinkSync(MUTE_FLAG()); } catch (_) {}   // 다 풀림(세션이 없으면 애초에 안 걸린 것)
      r(res);
    });
  });
}
let _unmuteAt = 0;
function unmuteLeftover() {   // 실제 게임 중 · 지난번에 못 푼 음소거가 남았으면 그 게임 세션을 풂(세션이 생길 때까지 10초마다)
  if (Date.now() - _unmuteAt < 10000 || !fs.existsSync(MUTE_FLAG())) return; _unmuteAt = Date.now();
  require('child_process').execFile('tasklist', ['/FI', 'IMAGENAME eq League of Legends.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (e, out) => {
    const pids = String(out || '').split(/\r?\n/).map(l => (l.match(/^"League of Legends\.exe","(\d+)"/) || [])[1]).filter(Boolean);
    gameAudioMute(pids, false).then(res => { if (res && res.sessions) console.log('[mute] 남은 리플레이 음소거 풂', JSON.stringify(res)); }).catch(() => {});
  });
}
// 🪟 v0.1.92: 리플레이가 열리면 롤이 클라 창을 최소화함(실측: RCLIENT 창이 −32000 · 같은 이름의 136×39 보조 창이 여럿이라 FindWindow는 보조 창을 잡음)
//   → 녹화 중엔 최소화된 클라를 포커스 없이 제자리로 되살림(SW_SHOWNOACTIVATE · 실측 20초 동안 다시 안 내려가고 리플레이도 1배속 그대로)
//   방장 화면도 팀원처럼 클라 + 좌우 창 + 가운데 기다림 화면 그대로 · ⚠️ 보이지 않는 보조 창은 절대 띄우지 말 것(왼쪽 위에 빈 창이 뜸 — 시험 때 겪음)
const RESTORE_PS = `
Add-Type @'
using System;using System.Runtime.InteropServices;using System.Text;
public class TNCR {
  public delegate bool P(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  public static int Run() { int n = 0; EnumWindows((h, l) => { var s = new StringBuilder(64); GetWindowText(h, s, 64); var c = new StringBuilder(64); GetClassName(h, c, 64);
    if (s.ToString() == "League of Legends" && c.ToString() == "RCLIENT" && IsWindowVisible(h) && IsIconic(h)) { ShowWindow(h, 4); n++; } return true; }, IntPtr.Zero); return n; }
}
'@
[TNCR]::Run()`;
let _restoreBusy = false, _restoreN = 0, _restoreRec = null;
function keepClientShown() {   // 도킹 줄이 「클라 없음」으로 바뀔 때 1번 불림(줄은 바뀔 때만 옴) → 최소화 애니메이션이 끝날 때를 놓치지 않게 0.3·1.5·4초 뒤 확인
  if (!replayBusy || process.platform !== 'win32') return;
  for (const ms of [300, 1500, 4000]) setTimeout(restoreClientOnce, ms);
}
function restoreClientAfterRec() {   // 녹화 끝 → 1·3.5·8초 뒤 최소화된 롤 클라를 포커스 안 뺏고 되살림(1~3번 · 사용자가 일부러 내린 클라는 건드리지 않게 녹화한 판 직후에만)
  if (process.platform !== 'win32') return;
  for (const ms of [1000, 3500, 8000]) setTimeout(() => {
    require('child_process').execFile('powershell.exe', psArgs('restore', RESTORE_PS), { windowsHide: true, timeout: 15000 }, (e, out) => {
      const n = +((/(\d+)\s*$/.exec(String(out || '')) || [])[1] || 0);
      if (n > 0) console.log('[replay] 녹화 뒤 최소화된 롤 클라 되살림');
    });
  }, ms);
}
function restoreClientOnce() {   // 녹화 중에만 · 녹화 한 번에 최대 8번(롤이 계속 다시 내리면 그만)
  if (!replayBusy || _restoreBusy) return;
  if (_restoreRec !== _recLog) { _restoreRec = _recLog; _restoreN = 0; }
  if (_restoreN >= 8) return; _restoreBusy = true;
  require('child_process').execFile('powershell.exe', psArgs('restore', RESTORE_PS), { windowsHide: true, timeout: 15000 }, (e, out) => {
    _restoreBusy = false;
    const n = +((/(\d+)\s*$/.exec(String(out || '')) || [])[1] || 0);   // ⚠️ 출력 앞에 PowerShell 진행 표시(#< CLIXML …)가 붙을 수 있음 → 끝 숫자만
    if (n > 0) { _restoreN++; _recLog.push(`${new Date().toTimeString().slice(0, 8)} [replay] 최소화된 롤 클라 되살림(${_restoreN})`); }
  });
}
const runHost = coalesce(async () => { if (_hostBusy) return; _hostBusy = true; try { await hostTick(); } finally { _hostBusy = false; } });

// EOG 승리 진영 → 1팀/2팀 판정(인게임 이름 ↔ 등록 이름 매칭). 애매하면 null(방장이 직접 선택)
function matchWinner(s, eog) {
  const winNames = new Set(eog.players.filter(p => p.isWin).map(p => norm(p.summonerName)));
  const loseNames = new Set(eog.players.filter(p => !p.isWin).map(p => norm(p.summonerName)));
  const winIds = new Set(eog.players.filter(p => p.isWin && p.puuid).map(p => p.puuid));
  const loseIds = new Set(eog.players.filter(p => !p.isWin && p.puuid).map(p => p.puuid));
  const ids = s.ids || {};
  const side = n => {   // 👤 계정 ID로 먼저, 없으면 이름으로
    const id = ids[fbKeyOf(n)];
    if (id && (winIds.has(id) || loseIds.has(id))) return winIds.has(id) ? 1 : -1;
    return winNames.has(norm(n)) ? 1 : loseNames.has(norm(n)) ? -1 : 0;
  };
  const score = team => (s[team] || []).reduce((acc, n) => acc + side(n), 0);
  const a = score('teamA'), b = score('teamB');
  if (a > 0 && a > b) return 'teamA';
  if (b > 0 && b > a) return 'teamB';
  return null;
}

// 🩹 v0.1.411 대회 결과 칸(대진표가 이걸로 넘어감) = 실패하면 다시(4·15·45초 뒤) — 예전 = 한 번 쓰고 실패는 로그만(대진이 조용히 안 넘어감)
//   끝내 안 되면 그 경기 방 대기실 칸 tresFail {gid, mid, w, at} → 방 사람 안내(대회 줄) + 운영 보드 알림(「승자 직접 정하기」로) · 나중에 되면 지움
async function tnResPut(tid, mid, gid, val, rp) {
  const path = `${CT}/tourneys/${tid}/res/${mid}/${gid}`;
  for (const wait of [0, 4000, 15000, 45000]) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    const r = await fbPutIfAbsent(path, val).catch(() => null);
    if (r && (r.ok || r.conflict)) { _tn.at = 0; if (wait) { console.log('[tourney] 결과 칸 다시 써서 됨'); fbSet(`${rp}/lobby/tresFail`, null).catch(() => {}); } return true; }
    console.log('[tourney] 결과 칸 쓰기 실패', r && r.err, wait === 45000 ? '→ 운영진 확인 필요' : '→ 다시 시도');
  }
  _tn.at = 0;
  await fbSet(`${rp}/lobby/tresFail`, { gid: String(gid), mid: String(mid), w: String(val.w || ''), at: Date.now() }).catch(() => {});
  try { if (room && RP() === rp && !barNote('TOURNAMENT', '경기 결과가 대진표에 안 들어갔습니다', '운영진에게 알려 주세요')) broadcast('tm-note', { text: '경기 결과가 대진표에 안 들어갔습니다 · 운영진에게 알려 주세요' }); } catch (_) {}
  return false;
}
// 경기 기록 저장(오늘 날짜) → 투표 단계로. eog 없으면 수동 기록.
async function recordGame(winner, eog) {
  const s = sessionData;
  if (!s || !s.teamA || !s.teamB) return { ok: false, err: '진행 중인 팀이 없습니다' };
  if (winner !== 'teamA' && winner !== 'teamB') return { ok: false, err: '승리팀을 골라주세요' };
  const gid = String((eog && eog.gameId) || ('m' + Date.now()));
  const day = dayKey(s.teamsFormedAt);
  const rec = {
    gameId: gid, ts: Date.now(), day, source: eog ? 'auto' : 'manual', by: config.myName || null,
    teamA: s.teamA, teamB: s.teamB, spectators: s.spectators || null, mode: s.mode || null,
    game: s.lolGame === 'sr' || (eog && eog.gameMode === 'CLASSIC') ? 'sr' : null, srPick: s.lolGame === 'sr' ? s.srPick || null : null,   // 🗺️ v0.1.232 협곡 내전(없으면 아수라장)
    winner, winSide: (eog && eog.winSide) || null, gameTime: (eog && eog.gameTime) || 0,
    stats: eog && eog.players ? anonStats(eog.players, await knownPuuids(Object.values(s.ids || {}))) : null, teamsFormedAt: s.teamsFormedAt || null,   // 🙈 v0.1.316 앱 사용자 아닌 사람 = 챔피언 이름
    ids: s.ids || null,   // 👤 이름→puuid(프로필이 닉변해도 같은 사람으로 묶음)
    roomName: room ? room.name : null, roomId: room ? room.id : null,   // 🚪 「오늘」 순위 = 방 이름별
    uid: account ? account.puuid : null,   // 🛡️ v0.1.293 기록한 사람(방장) — 방에서 나간 뒤에도 이 사람은 팟지·투표 칸을 붙일 수 있게(규칙)
  };
  { const dr = await roomGet('bridge/draft').catch(() => null); if (dr && dr.tf === s.teamsFormedAt && Date.now() - (dr.at || 0) < 4 * 3600e3) { const c = draftClean(dr); if (c) rec.draft = c; } }   // 🏟️ 밴픽 기록(이번 팀 결성의 마지막 챔피언 선택)
  let ser = null;   // 🏆 v0.1.288 시리즈 = 점수 올림 · 경기 기록에 몇 번째 판인지
  if (s.series && !s.series.done) {
    const S = s.series, wins = { teamA: (S.wins && S.wins.teamA) || 0, teamB: (S.wins && S.wins.teamB) || 0 };
    if (!(S.games || []).includes(gid)) wins[winner]++;
    const done = S.need && wins[winner] >= S.need ? winner : null;
    ser = Object.assign({}, S, { wins, n: (S.games || []).includes(gid) ? S.n : (S.n || 0) + 1, games: [...new Set([...(S.games || []), gid])], done });
    rec.series = { id: S.id, bo: S.bo, n: ser.n, names: S.names, wins, done, tid: S.tid || null, mid: S.mid || null };
    if (S.tid) {   // 🏆 대회 경기(규칙이 res 칸을 이 값과 대조)
      // 🛡️ v0.1.293 pa·pb = 두 팀에서 지금 이 방에 있는 등록 선수 한 명씩(계정 번호) — 서버 규칙이 「두 팀 등록 선수가 실제로 이 방에 같이 있었던 판」만 대회 결과로 받음(혼자 만든 가짜 기록 차단)
      const TT = (((_tn.raw || {})[S.tid] || {}).teams) || {}, P = presenceRaw || {};
      const pick = (team, id) => { const M = (TT[id] && TT[id].mem) || {}, c = (s[team] || []).map(n => (s.ids || {})[fbKeyOf(n)]).filter(p => p && M[p]);
        const here = p => P[p] && room && String(P[p].room || '') === String(room.id);   // 🩹 v0.1.374 규칙은 이 방 uids를 봄 → 지금 이 방에 있는 사람 먼저(다른 방으로 간 사람을 고르면 401)
        return c.find(p => account && p === account.puuid) || c.find(here) || c.find(p => P[p]) || c[0] || null; };
      Object.assign(rec.series, { a: S.ta, b: S.tb, w: winner === 'teamA' ? S.ta : S.tb, tn: S.tn || null, rn: S.rn || null, pa: pick('teamA', S.ta), pb: pick('teamB', S.tb) });
    }
  }
  const w = await fbPutIfAbsent(`${CT}/days/${day}/matches/${gid}`, withSv(rec));
  _profIdx = null;
  if (!w.ok && !w.conflict) return { ok: false, err: w.err };
  if (ser && ser.tid) {   // 🏆 대회 결과 칸(대진표가 이걸로 점수·진출을 계산) · 시리즈가 끝나면 대기실의 대회 경기 표시를 내림
    tnResPut(ser.tid, ser.mid, gid, { w: rec.series.w, day, at: Date.now(), n: ser.n }, RP()).catch(() => {});
    if (ser.done) { lobbyLocal(L => { L.series = null; }); fbSet(`${RP()}/lobby/series`, null).catch(() => {}); }
  }
  const u = await fbUpdate(`${RP()}/session`, Object.assign({ phase: 'vote', game: { id: gid, day, winner, at: Date.now() }, votes: null, result: null, lastGameId: gid, pendingEog: null, potg: null }, ser ? { series: ser } : {}));
  return { ok: u.ok, err: u.err };
}

// 투표 집계 → 결과 확정(MVP=이긴 팀 중 진 팀이 뽑은 1위 · SVP=진 팀 중 이긴 팀이 뽑은 1위 · 매너왕=전체 매너표 1위)
function tally(list, statsByName) {
  const c = {};
  for (const n of list) if (n) c[normName(n)] = (c[normName(n)] || 0) + 1;
  const keys = Object.keys(c);
  if (!keys.length) return null;
  const kda = n => { const st = statsByName[norm(n)]; return st ? (st.kills + st.assists) / Math.max(1, st.deaths) : 0; };
  keys.sort((x, y) => c[y] - c[x] || kda(y) - kda(x) || x.localeCompare(y, 'ko'));   // 동표 = KDA 높은 쪽
  return keys[0];
}
async function closeVote() {
  const s = await fetchSession();   // 최신으로 다시 읽고 확정(중복 확정 방지)
  if (!s || s.phase !== 'vote' || !s.game) return { ok: false, err: '투표 중이 아닙니다' };
  const votes = s.votes || {};
  const win = s.game.winner, lose = win === 'teamA' ? 'teamB' : 'teamA';
  const inTeam = (team, name) => (s[team] || []).some(x => normName(x) === normName(name));
  const byTeam = team => (s[team] || []).map(n => votes[fbKeyOf(n)]).filter(Boolean);
  let statsByName = {};
  try {
    const rec = await getJson(`${FIREBASE_DB}/${CT}/days/${s.game.day}/matches/${s.game.id}.json`);
    for (const p of (rec && rec.stats) || []) statsByName[norm(p.summonerName)] = p;
  } catch (_) {}
  const mvp = tally(byTeam(lose).map(v => v.mvp).filter(n => inTeam(win, n)), statsByName);
  const svp = tally(byTeam(win).map(v => v.mvp).filter(n => inTeam(lose, n)), statsByName);
  const manner = tally([...byTeam('teamA'), ...byTeam('teamB')].map(v => v.manner), statsByName);
  const result = { mvp: mvp || null, svp: svp || null, manner: manner || null, voteCount: Object.keys(votes).length, closedAt: Date.now() };
  _profIdx = null;
  await fbUpdate(`${CT}/days/${s.game.day}/matches/${s.game.id}`, { mvp: result.mvp, svp: result.svp, manner: result.manner, votes: s.votes || null });
  const u = await fbUpdate(`${RP()}/session`, { phase: 'result', result });
  return { ok: u.ok, err: u.err };
}

// ── ⚔️ 팀 짜기(방장) — 바로 확정(아이템 시간 없음) ───────────────────────────
let _tbBusy = false;
function sendTb(payload) { if (leftWin && !leftWin.isDestroyed()) leftWin.webContents.send('teambuild', payload); }
async function startTeamBuild(names, mode, extra) {   // extra = 자리 밖(11번째부터) = 관전
  if (!config.isHost) return { ok: false, err: '방장만 팀을 짤 수 있습니다' };
  if (_tbBusy) return { ok: false, err: '팀을 짜는 중입니다' };
  names = [...new Set((names || []).map(n => normName(String(n))).filter(Boolean))];
  if (names.length < 2) return { ok: false, err: `최소 2명이 필요합니다 (현재 ${names.length}명)` };
  _tbBusy = true;
  sendTb({ state: 'building' });
  try {
    const prev = await fetchSession();
    if (mode === 'balance') {   // ⚖️ v0.1.174: 아수라장 티어 점수(내전 + 일반)로 두 팀 합이 비슷하게 · 자료 없는 사람 = 50점
      const sc = await balanceScores(names, lobbyGame().game);
      const b = balanceTeams({ names, scores: sc.scores, prevA: (prev && prev.teamA) || [], prevB: (prev && prev.teamB) || [] });
      const avg = (t, sum) => t.length ? Math.round(sum / t.length * 10) / 10 : 0;
      const bal = { a: avg(b.teamA, b.sumA), b: avg(b.teamB, b.sumB), sr: lobbyGame().game === 'sr' || null, known: sc.known, n: b.teamA.length + b.teamB.length, miss: [...b.teamA, ...b.teamB].filter(x => !sc.has[x]).slice(0, 10) };
      console.log('[balance] ' + b.teamA.length + ':' + b.teamB.length + ' 합 ' + b.sumA + '/' + b.sumB + ' (차이 ' + b.diff + ' · 최소 ' + b.min + ' · 후보 ' + b.cands + ') 점수 있는 사람 ' + sc.known + '/' + names.length);
      b.spectators = [...(b.spectators || []), ...(extra || [])];
      const res = await writeTeams(b.teamA, b.teamB, b.spectators, 'balance', bal);
      if (!res.ok) { sendTb({ state: 'error', err: '팀 저장 실패 — ' + res.err }); return res; }
      sendTb({ state: 'done', teamA: b.teamA, teamB: b.teamB, spectators: b.spectators });
      return { ok: true };
    }
    const r = buildTeams({
      names, mode: 'random', matches: {}, season: 0,
      prevTeamA: (prev && prev.teamA) || [], prevTeamB: (prev && prev.teamB) || [],
      spectatorExclude: [],
    });
    r.spectators = [...(r.spectators || []), ...(extra || [])];
    const res = await writeTeams(r.teamA, r.teamB, r.spectators, 'random');
    if (!res.ok) { sendTb({ state: 'error', err: '팀 저장 실패 — ' + res.err }); return res; }
    sendTb({ state: 'done', teamA: r.teamA, teamB: r.teamB, spectators: r.spectators });
    return { ok: true };
  } catch (e) {
    const err = String((e && e.message) || e);
    sendTb({ state: 'error', err });
    return { ok: false, err };
  } finally { _tbBusy = false; }
}
// ── 🎯 드래프트 픽 — 팀장 2명이 번갈아 팀원을 고름(스네이크 A,B,B,A,A…·차례당 30초·시간 초과=무작위) ──
const DRAFT_TURN_MS = 30000;
const SEATS = 10;   // 🪑 v0.1.264 내전 한 판 자리(5:5) · overlay SEATS와 같은 값
// ETag 조건부 갱신(읽고→바꾸고→그 사이 아무도 안 바꿨을 때만 저장) — 팀장 픽과 방장 자동 픽이 동시에 들어와도 한 번만 반영
async function fbCas(pathStr, mutate, tries = 5) {
  if (pathBad(pathStr)) return { ok: false, err: '잘못된 경로' };
  for (let i = 0; i < tries; i++) {
    const tok = await tokFor(pathStr);
    if (!tok) return { ok: false, err: '인증 실패(네트워크 확인)' };
    const url = new URL(`${baseFor(pathStr)}/${pathStr}.json${authQ(tok)}`);
    const cur = await new Promise(resolve => {
      const req = https.get({ hostname: url.hostname, path: url.pathname + url.search, headers: { 'X-Firebase-ETag': 'true' } }, res => {
        let d = ''; res.setEncoding('utf8'); res.on('data', c => d += c);
        res.on('end', () => { let j = null; try { j = JSON.parse(d, numRev); } catch (_) {} resolve({ status: res.statusCode, etag: res.headers.etag, data: j }); });
      });
      req.on('error', () => resolve({ status: 0 }));
      req.setTimeout(15000, () => { req.destroy(); resolve({ status: 0 }); });
    });
    if (cur.status !== 200 || !cur.etag) return { ok: false, err: `읽기 실패(HTTP ${cur.status})` };
    const m = mutate(cur.data);
    if (!m || m.err) return { ok: false, err: (m && m.err) || '변경 없음' };
    const body = JSON.stringify(m.value);
    const status = await new Promise(resolve => {
      const req = https.request({ hostname: url.hostname, path: url.pathname + url.search, method: 'PUT',   // ⚠️ 조건부(if-match) + print=silent = Firebase 400 → 응답을 받음
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'if-match': cur.etag } }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', () => resolve(0));
      req.setTimeout(15000, () => { req.destroy(); resolve(0); });
      req.write(body); req.end();
    });
    if (wOk(status)) return { ok: true, value: m.value, info: m.info };
    if (status !== 412) { if (status === 401 || status === 403) dropFor(pathStr); return { ok: false, err: `쓰기 실패(HTTP ${status})` }; }
    // 412 = 그 사이 다른 기기가 바꿈 → 최신으로 다시 시도
  }
  return { ok: false, err: '다른 기기와 동시에 바뀌어서 실패했습니다 — 다시 눌러주세요' };
}
const FP_MS = 4700;   // ⚔ 선픽 줄다리기 연출 길이(overlay.js FP_MS와 같게 · v0.1.230 동전 3.8초 → 줄다리기 4.7초)
function draftOrder(first, picks) {   // 스네이크: first, other, other, first, first, other…
  const other = first === 'teamA' ? 'teamB' : 'teamA', out = [];
  for (let i = 0; i < picks; i++) out.push(((i + 1) >> 1) % 2 === 0 ? first : other);
  return out;
}
async function startDraft(names, captains, extra) {   // extra = 자리 밖 = 관전(드래프트 끝나면 남은 사람과 같이)
  if (!config.isHost) return { ok: false, err: '방장만 드래프트를 시작할 수 있습니다' };
  names = [...new Set((names || []).map(n => normName(String(n))).filter(Boolean))];
  if (names.length < 2) return { ok: false, err: `최소 2명이 필요합니다 (현재 ${names.length}명)` };
  let caps = [...new Set((captains || []).map(n => normName(String(n))).filter(n => names.includes(n)))];
  if (caps.length !== 2) caps = names.slice().sort(() => Math.random() - 0.5).slice(0, 2);   // 팀장 미지정 → 무작위 2명
  if (names.length < 4) return writeTeams([caps[0]], [caps[1]], [...names.filter(n => !caps.includes(n)), ...(extra || [])], 'draft');   // 2~3명 = 1:1이라 뽑을 차례가 없음 → 팀장끼리 바로 확정(남은 1명=관전)
  const first = Math.random() < 0.5 ? 'teamA' : 'teamB';   // ⚔ 선픽 = 무작위(화면 = 줄다리기 연출)
  const teamSize = Math.min(5, Math.floor(names.length / 2));
  const now = Date.now(), ids = await teamIds(names);
  const w = await fbSet(`${RP()}/session`, {
    phase: 'draft', ids, active: true, mode: 'draft', by: config.myName || null, day: dayKey(now),
    players: names, captains: { teamA: caps[0], teamB: caps[1] }, teamA: [caps[0]], teamB: [caps[1]],
    extraSpec: (extra && extra.length) ? extra : null,
    pool: names.filter(n => !caps.includes(n)), order: draftOrder(first, (teamSize - 1) * 2), pickIdx: 0,
    teamSize, firstPick: first, draftStartedAt: now, turnEndsAt: now + FP_MS + DRAFT_TURN_MS,   // 첫 차례 = 선픽 연출이 끝난 뒤부터 30초
    mapBy: first === 'teamA' ? 'teamB' : 'teamA', lolMap: null,   // 🎮 v0.1.188 다리 = 선픽이 아닌 팀장이 고름(사장님) · 안 고르면 무작위
    ...gameFields(), ...(lobbyGame().game === 'sr' ? { mapBy: null } : {}),   // 🗺️ v0.1.232 협곡 = 다리 고르기 없음
    series: newSeries(now),   // 🏆 v0.1.288
  });
  if (w.ok) fbSet(`${RP()}/lobby/captains`, null).catch(() => {});
  return w;
}
// 한 명 뽑기 — name=null+auto=true면 무작위(시간 초과). 내 차례 팀장 또는 방장만.
async function draftPick(name, auto) {
  const me = normName(config.myName || '');
  const r = await fbCas(`${RP()}/session`, s => {
    if (!s || s.phase !== 'draft') return { err: '드래프트 중이 아닙니다' };
    const team = (s.order || [])[s.pickIdx || 0];
    if (!team) return { err: '이미 끝났습니다' };
    if (auto) { if (!(s.turnEndsAt && Date.now() > s.turnEndsAt)) return { err: '아직 시간이 남았습니다' }; }
    else if (!s.pickIdx && Date.now() < (s.draftStartedAt || 0) + FP_MS) return { err: '선픽을 정하는 중입니다 — 잠깐만요' };
    else if (!config.isHost && normName((s.captains || {})[team] || '') !== me) return { err: '지금은 내 차례가 아닙니다' };
    const pool = s.pool || [];
    const idx = auto ? Math.floor(Math.random() * pool.length) : pool.findIndex(x => normName(x) === normName(name || ''));
    if (idx < 0 || !pool.length) return { err: '이미 뽑혔거나 없는 사람입니다' };
    const picked = pool[idx], now = Date.now();
    const next = Object.assign({}, s, { pool: pool.filter((_, i) => i !== idx), [team]: [...(s[team] || []), picked], pickIdx: (s.pickIdx || 0) + 1,
      lastPick: { name: picked, team, at: now, auto: !!auto, byHost: !auto && config.isHost && normName((s.captains || {})[team] || '') !== me } });
    if (next.pickIdx >= next.order.length || !next.pool.length) {   // 🏁 다 뽑음 → 팀 확정(남은 사람=관전)
      Object.assign(next, { phase: 'teams', teamsFormedAt: now, spectators: [...next.pool, ...(next.extraSpec || [])].length ? [...next.pool, ...(next.extraSpec || [])] : null, extraSpec: null, teamSize: Math.max(next.teamA.length, next.teamB.length), lolMap: next.lolGame === 'sr' ? null : next.lolMap || lolRandMap(),
        pool: null, order: null, pickIdx: null, turnEndsAt: null });
    } else next.turnEndsAt = now + DRAFT_TURN_MS;
    return { value: next };
  });
  return r.ok ? { ok: true } : r;
}

// ⚖️ 밸런스용 점수 — 이름마다 아수라장 내전(서버 경기 기록) + 아수라장 일반(today/ratings · 각자 앱이 올린 요약)을 판 수로 가중 평균(balance.js playerScore)
//   사람 찾기 = 지금 방 접속 표시(puuid) → 없으면 계정 목록 이름 → 그래도 없으면(손님) 이름으로 내전 기록만
// 🗺️ v0.1.232 협곡 밸런스 — 아수라장 점수는 협곡 실력과 달라서 롤 공식 랭크 티어(방장 롤 클라에서 그 사람 puuid로 · 솔로 → 없으면 자유)를 같은 0~100 눈금으로
//   눈금 = rating.js SCORE_TIERS(브론즈 30 · 실버 38 · 골드 46 · 플래 54 · 에메 62 · 다이아 70 · 마스터 78 · 그마 84 · 챌 90 · 한 티어 8점 · 단계마다 2점) · 아이언 = 22
//   + 협곡 내전 기록(우리 서버 · 판 수만큼 무게) · 랭크 = 10판 무게 · 둘 다 없으면 50점
const RANK_LO = { IRON: 22, BRONZE: 30, SILVER: 38, GOLD: 46, PLATINUM: 54, EMERALD: 62, DIAMOND: 70, MASTER: 78, GRANDMASTER: 84, CHALLENGER: 90 };
const DIV_N = { IV: 4, III: 3, II: 2, I: 1 };
async function srRankScore(puuid) {
  if (!bridge || !bridge.lcuRaw || !puuid) return null;
  const r = await bridge.lcuRaw('GET', `/lol-ranked/v1/ranked-stats/${puuid}`).catch(() => null);
  const q = lolOk(r) && r.data && r.data.queueMap || {};
  for (const k of ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR']) {
    const e = q[k], t = e && String(e.tier || '').toUpperCase();
    if (!e || !RANK_LO[t]) continue;
    const d = DIV_N[String(e.division || '').toUpperCase()] || 0;
    const s = d ? RANK_LO[t] + (4 - d) * 2 + 1 : Math.min(RANK_LO[t] + 5, RANK_LO[t] + Math.floor((e.leaguePoints || 0) / 200));
    return { s, n: 10, tier: t, div: e.division || null, q: k };
  }
  return null;
}
async function balanceScores(names, game) {
  const [idx, pres] = await Promise.all([profileIndex().catch(() => null), fetchPresence().catch(() => null)]);
  const byName = {};
  for (const [puuid, p] of Object.entries(pres || {})) if (p && p.name && !String(puuid).startsWith('g_')) byName[normName(p.name)] = puuid;
  const scores = {}, has = {}; let known = 0;
  await Promise.all(names.map(async n => {
    const puuid = byName[n] || (idx && (idx.nameToPuuid[n] || idx.statPuuid[n])) || null, key = puuid ? 'p:' + puuid : 'n:' + n;
    const inh = idx ? inhouseOf(idx, key, game) : null;
    const rt = game === 'sr' ? { mayhem: puuid ? await srRankScore(puuid).catch(() => null) : null }   // 🗺️ 협곡 = 롤 랭크 티어
      : puuid ? await mayhemFor(idx, puuid).catch(() => null) : null;   // v0.1.175: 앱 안 켠 친구도 같이 한 일반 판에서
    const x = playerScore(inh, rt && rt.mayhem);
    scores[n] = x.s; has[n] = x.known; if (x.known) known++;
  }));
  return { scores, has, known };
}
async function writeTeams(teamA, teamB, spectators, mode, bal, keepSeries) {
  const now = Date.now();
  const ps = sessionData && sessionData.series;
  let series = keepSeries && ps && !ps.done ? ps : newSeries(now);   // 🏆 다음 판 = 이어서 · 그 밖 = 대기실 설정으로 새로
  if (series && series.tid && ps && !ps.done && ps.tid === series.tid && ps.mid === series.mid) {   // 대회 경기 = 서버 결과와 이 방 기록 중 더 많이 쌓인 쪽 · 🏟️ 진영이 바뀌었으면 지난 기록도 뒤집어 맞춤
    const sw = ps.ta === series.tb && ps.tb === series.ta, p2 = sw ? Object.assign({}, ps, { ta: ps.tb, tb: ps.ta, names: { teamA: (ps.names || {}).teamB, teamB: (ps.names || {}).teamA }, wins: { teamA: (ps.wins || {}).teamB || 0, teamB: (ps.wins || {}).teamA || 0 } }) : ps;
    if ((p2.n || 0) > (series.n || 0)) series = p2;
  }
  const ids = await teamIds([...teamA, ...teamB]);
  const w = await fbSet(`${RP()}/session`, {
    phase: 'teams', active: true, teamA, teamB, ids,
    spectators: (spectators && spectators.length) ? spectators : null,
    teamSize: Math.max(teamA.length, teamB.length), mode: mode || 'balance',
    teamsFormedAt: now, day: dayKey(now), by: config.myName || null, bal: bal || null,
    lolMap: lolRandMap(),   // 🎮 v0.1.188 이번 판 롤 다리(랜덤·밸런스·직접 = 무작위)
    ...gameFields(),   // 🗺️ v0.1.232 협곡이면 lolGame 'sr' · 픽 방식 · 다리 없음
    series: series || null,
  });
  if (w.ok) fbSet(`${RP()}/lobby/captains`, null).catch(() => {});
  return w;
}

// ── 📊 오늘 기록·순위 ─────────────────────────────────────────────────────
function computeToday(matchesObj) {
  const list = Object.values(matchesObj || {}).filter(m => m && m.teamA && m.teamB).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const P = {};
  const get = n => (P[normName(n)] = P[normName(n)] || { name: normName(n), games: 0, wins: 0, losses: 0, mvp: 0, svp: 0, manner: 0, k: 0, d: 0, a: 0, streak: 0, best: 0 });
  for (const m of list.slice().reverse()) {   // 시간순으로 돌며 연승 계산
    const stats = {}; for (const p of (m.stats || [])) stats[norm(p.summonerName)] = p;
    for (const team of ['teamA', 'teamB']) for (const n of m[team]) {
      const p = get(n), won = m.winner === team;
      p.games++; if (won) { p.wins++; p.streak = Math.max(0, p.streak) + 1; } else { p.losses++; p.streak = Math.min(0, p.streak) - 1; }
      p.best = Math.max(p.best, p.streak);
      const st = stats[norm(n)]; if (st) { p.k += st.kills || 0; p.d += st.deaths || 0; p.a += st.assists || 0; }
    }
    if (m.mvp) get(m.mvp).mvp++;
    if (m.svp) get(m.svp).svp++;
    if (m.manner) get(m.manner).manner++;
  }
  const standings = Object.values(P).sort((x, y) => y.wins - x.wins || (y.wins / y.games) - (x.wins / x.games) || y.mvp - x.mvp || x.name.localeCompare(y.name, 'ko'));
  standings.forEach((p, i) => { p.rank = i + 1; });
  return { matches: list, standings };
}
async function getToday(day) {
  const d = day || dayKey();
  const [raw, nraw] = await Promise.all([fetchDay(d), fetchDayRoom('normals', d)]);
  const inRoom = sameGroup;   // 📦 v0.1.110: 같은 방 번호 또는 (같은 이름 + 지금 방 사람이 그 판에) · 이름 없는 옛 기록은 모든 방 · 방 밖이면 전부
  // 🔒 v0.1.253 기록 공개 동의: 내가 한 판이거나 그 판 사람이 모두 동의한 판만 · 순위표 = 동의한 사람 + 나
  const accs = (await fetchAccounts().catch(() => null)) || {}, myP = account ? account.puuid : null, pubName = new Set();
  const pkOf = (m, n) => { const nn = normName(n); const id = (m.ids || {})[fbKeyOf(nn)]; if (id) return id; const st = (m.stats || []).find(p => p && p.puuid && norm(p.summonerName) === norm(nn)); if (st) return st.puuid; for (const [p, a] of Object.entries(accs)) if (a && a.name && normName(a.name) === nn) return p; return null; };
  const raw2 = {};
  for (const [k, m] of Object.entries(raw || {})) {
    if (!m || !inRoom(m) || !m.teamA || !m.teamB) continue;
    const ps = [...m.teamA, ...m.teamB].map(n => [normName(n), pkOf(m, n)]);
    const mine = !!myP && ps.some(([, p]) => p === myP);
    for (const [n, p] of ps) if (pubOf(accs, p) || (myP && p === myP)) pubName.add(n);
    if (mine || ps.every(([, p]) => pubOf(accs, p))) raw2[k] = m;
  }
  const normals = Object.values(nraw || {}).filter(m => m && Array.isArray(m.us) && inRoom(m)).sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(m => Object.assign({}, m, {
    fun: normalFun(m), players: (m.stats || []).filter(p => m.us.some(n => norm(n) === norm(p.summonerName))).map(p => ({ name: p.summonerName, champId: p.championId, champ: p.championName, k: p.kills, d: p.deaths, a: p.assists, damage: p.damage })),
    stats: undefined, potg: m.potg && !m.potg.none ? m.potg : null, potgSkip: m.potg && m.potg.none && m.potg.skipped ? (m.potg.by || '방장') : null }));   // v0.1.211 건너뛴 판 = 기록에 「팟지 건너뜀 · 누가」
  const T2 = computeToday(raw2);
  T2.standings = T2.standings.filter(p => pubName.has(p.name)); T2.standings.forEach((p, i) => { p.rank = i + 1; });
  return Object.assign({ ok: true, day: d, today: dayKey(), normals, roomName: room ? room.name : null }, T2);
}

// ── 🧩 증강 정보 — CommunityDragon latest(사이트와 같은 출처)를 받아 12시간 캐시 + 디스크 보관(오프라인·CDN 장애 대비) ──
// 증강 번호 자체는 게임 결과(EOG)에 그 판 그대로 담겨 오므로, 여기선 번호 → 이름·아이콘·등급만 붙임
const AUG_URL = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/ko_kr/v1/cherry-augments.json';
const AUG_ICON_BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default';
let _aug = null, _augAt = 0, _augBusy = null;
function augCachePath() { return path.join(app.getPath('userData'), 'augments-cache.json'); }
const AUG_TAG = { kDamage: '피해', kResilience: '생존', kAlly: '아군 지원', kSpeed: '이동 속도', kUtility: '유틸', kEconomy: '골드', kQuest: '퀘스트', kQuestline: '퀘스트', kStatAnvil: '능력치', kGeneral: '일반' };
async function getAugments() {
  if (_aug && Date.now() - _augAt < 12 * 3600e3) return _aug;
  if (_augBusy) return _augBusy;
  _augBusy = (async () => {
    const list = await getJson(AUG_URL);
    if (Array.isArray(list) && list.length) {
      const map = {};
      // 🎸 v0.1.140 헤드라이너 특성 = 펜타킬 아이콘(헤비·파워·스래시·둠·이름 빈칸) — ⚠️ v0.1.209 확인: 증강을 골라서 붙는 게 아니라 **펜타킬 헤드라이너 판**(26.21~ · 판마다 무작위 헤드라이너 하나)에서
      //   그 판 모든 사람이 게임 시작·18레벨에 고르는 스킬 강화(헤비 Q · 파워 W · 스래시 E · 둠 R · 3176 = 그 판 표시) — 우리 기록 78판 중 5판 · 그 판 10명 전원에게 있음
      //   증강이 아니라서 「많이 고른 증강」·우리 기록 짝에서 빼고, 이름은 「펜타킬 · 헤비」(이름이 빈 3176은 「펜타킬 헤드라이너」)
      for (const a of list) if (a && a.id) { const nm = String(a.nameTRA || '').trim(), head = /\/pentakill_(small|large)\.png$/i.test(a.augmentSmallIconPath || ''); map[a.id] = {
        name: head ? (nm ? `펜타킬 · ${nm}` : '펜타킬 헤드라이너') : (nm || '증강 #' + a.id), trait: head ? 'headliner' : undefined,
        icon: a.augmentSmallIconPath ? AUG_ICON_BASE + a.augmentSmallIconPath.replace('/lol-game-data/assets', '').toLowerCase() : '',
        rarity: String(a.rarity || '').replace(/^k/, '').toLowerCase(),   // silver / gold / prismatic
        desc: String(a.descriptionTRA || a.desc || '').replace(/<[^>]+>/g, '').slice(0, 300),   // 설명(있으면 · 증강 가이드 편집 화면용)
        tags: (Array.isArray(a.augmentDisplayTags) ? a.augmentDisplayTags : []).map(t => AUG_TAG[t]).filter(Boolean),   // ⚖️ v0.1.260 증강 분류(라이엇 게임 자료 · 설명 글 대신)
      }; }
      _aug = map; _augAt = Date.now();
      try { fs.writeFileSync(augCachePath(), JSON.stringify({ at: _augAt, map })); } catch (_) {}
    } else if (!_aug) {   // 받기 실패 → 지난번 받아둔 것
      try { const c = JSON.parse(fs.readFileSync(augCachePath(), 'utf8')); _aug = c.map || {}; _augAt = Date.now() - 11 * 3600e3; } catch (_) { _aug = {}; }
    }
    _augBusy = null;
    return _aug || {};
  })();
  return _augBusy;
}

// ── 👤 개인 내전 프로필 — 지금까지의 모든 날 기록을 사람별로 모음 ─────────────────
// 사람 키 = 'p:'+puuid(앱으로 들어온 사람) 또는 'n:'+이름(앱 없이 방장이 추가한 사람·옛 기록)
// 판별 순서: 경기 기록의 ids(이름→puuid) → 게임 결과(stats)의 puuid(이름 매칭) → 계정 목록 이름 → 이름
// 📦 v0.1.110: 지난 날 기록은 한 번만 받아 둠(경기 6시간 뒤면 투표·팟지도 고정) · 오늘·어제만 매번 · 예전 = 열 때마다 모든 날 통째
const _pastDays = {};
async function fetchAllDays() {
  const keys = await getJson(`${FIREBASE_DB}/${CT}/days.json?shallow=true`);
  if (!keys || typeof keys !== 'object' || keys.error) return getJson(`${FIREBASE_DB}/${CT}/days.json`);
  const fresh = new Set([dayKey(), dayKey(Date.now() - 86400e3)]), out = {};
  await Promise.all(Object.keys(keys).map(async k => {
    if (!fresh.has(k) && _pastDays[k]) { out[k] = _pastDays[k]; return; }
    if (fresh.has(k)) { const v = await fetchFreshDay(k).catch(() => undefined); if (v !== undefined) { if (v) out[k] = v; return; } }   // 📉 v0.1.321
    const v = await getJson(`${FIREBASE_DB}/${CT}/days/${k}.json`);
    if (v && typeof v === 'object' && !v.error) { out[k] = v; if (!fresh.has(k)) _pastDays[k] = v; }
  }));
  return out;
}
// 📉 v0.1.321 오늘·어제 기록 = 한 번 받은 판은 다시 안 받음(사장님: 전송량 · 예전 = 판이 끝날 때·챔피언 선택 때마다 그날 통째 = 대회 날 1인당 판마다 수백 KB)
//   판 목록(shallow) → 처음 보는 판만 통째 · 끝난 지 6.5시간 안 된 판 = 그 판 칸 이름만(shallow · ⚠️ 값은 안 옴 = 2026-11-30 실측) → 새로 생긴 mvp·svp·manner·winner 칸만 따로 작게 받음
//   이 길(fetchAllDays = 프로필·우리 기록)은 stats·팀·ids(안 바뀜)와 그 글자 칸만 씀 · 투표·팟지 같은 객체 칸은 「오늘」 탭(getToday)이 따로 통째로 받음
//   ⚠️ 이미 받은 칸의 값을 관리자가 고치면(이긴 팀 바꾸기·이름 지우기 등) 이 PC는 앱을 다시 켤 때까지 옛 값(예전 _pastDays와 같은 한계)
const _gameRec = {}, GAME_FIX_MS = 6.5 * 3600e3;
async function fetchFreshDay(day) {
  const B = `${FIREBASE_DB}/${CT}/days/${day}`;
  const kinds = await getJson(`${B}.json?shallow=true`);
  if (kinds == null) return null;
  if (typeof kinds !== 'object' || kinds.error) throw new Error('day');
  const out = {};
  for (const kind of Object.keys(kinds)) {
    if (kind !== 'matches' && kind !== 'normals') { const v = await getJson(`${B}/${kind}.json`); if (v && !v.error) out[kind] = v; continue; }
    const ids = await getJson(`${B}/${kind}.json?shallow=true`);
    if (!ids || typeof ids !== 'object' || ids.error) { if (ids && ids.error) throw new Error('ids'); continue; }
    const o = out[kind] = {};
    await Promise.all(Object.keys(ids).map(async gid => {
      const ck = `${CT}|${day}|${kind}|${gid}`, c = _gameRec[ck];
      const born = c ? Number(c.rec.sv || c.rec.ts || 0) : 0;
      if (c && born && Date.now() - born > GAME_FIX_MS) { o[gid] = c.rec; return; }
      if (c) {
        const sh = await getJson(`${B}/${kind}/${gid}.json?shallow=true`);
        if (sh === null) { delete _gameRec[ck]; return; }   // 지워진 판
        if (sh && typeof sh === 'object' && !sh.error) {
          const r = Object.assign({}, c.rec);
          for (const f of Object.keys(r)) if (!(f in sh)) delete r[f];
          const need = ['winner', 'mvp', 'svp', 'manner'].filter(f => (f in sh) && !(f in c.rec));   // 투표가 끝나면 생기는 칸
          const got = await Promise.all(need.map(f => getJson(`${B}/${kind}/${gid}/${f}.json`)));
          if (!got.some(v => v && typeof v === 'object' && v.error)) { need.forEach((f, i) => { if (got[i] != null) r[f] = got[i]; }); c.rec = r; o[gid] = r; return; }
        }
      }
      const v = await getJson(`${B}/${kind}/${gid}.json`);
      if (v && typeof v === 'object' && !v.error) { _gameRec[ck] = { rec: v }; o[gid] = v; }
      else if (c) o[gid] = c.rec;
    }));
  }
  return out;
}
// ── 🧭 증강 가이드(v0.1.72 · v0.1.74 플랜 방식) — 챔피언 선택 화면에서 「이 챔피언이면 이런 증강 노려보자」(게임 전 정해진 추천 = 라이엇 정책 허용 범위) ──
// 게임 중 증강 3개가 뜬 순간 등급을 매기는 방식(블리츠·OP.GG)은 안 함 — 정책상 게임 중 실시간 선택 도움은 막혀 있고, 롤이 그 정보를 주지도 않음.
// v0.1.74: 카테고리 4개(성능·꿀잼·조합·함정)는 나눠 채우기 어렵다(사장님) → 챔피언마다 「플랜」 몇 개 = 이름 + 노릴 증강 묶음 + 한 줄 설명
// 데이터 = today/augGuide/champs/{championId} = {plans:[{title, augs:[증강 id…], why, tier?, patch?, date?, link?}], top?:{patch, augs:[{id,tier}]}, avoid?:[증강 id], draft?(초안 표시), src?, at, by}
//   앱 업데이트 없이 오른쪽 창 「증강」 탭에서 채우면 모두에게 바로 반영 · 증강 이름·아이콘은 getAugments(패치되면 자동 최신)
const PLAN_MAX = 6, PLAN_AUGS = 6, TITLE_MAX = 20, WHY_MAX = 80;
const GUIDE_LINKS = ['https://aramgg.com/', 'https://arammayhem.com/', 'https://www.leagueoflegends.com/ko-kr/news/tags/patch-notes'];   // ⚖️ v0.1.260 + 라이엇 공식 패치 노트(홈 「패치 노트」 칸)   // 플랜 원문 링크로 열 수 있는 곳(이 주소로 시작할 때만)
const guideLinkOk = u => typeof u === 'string' && u.length < 200 && GUIDE_LINKS.some(p => u.startsWith(p));
const CHAMP_URL = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/ko_kr/v1/champion-summary.json';
let _champs = null, _champsAt = 0;
async function getChamps() {   // 챔피언 번호 → {name, alias} (편집 화면 목록·챔피언 선택 화면 이름)
  if (_champs && Date.now() - _champsAt < 12 * 3600e3) return _champs;
  const file = path.join(app.getPath('userData'), 'champs-cache.json');
  try {
    const list = await getJson(CHAMP_URL);
    if (Array.isArray(list) && list.length) {
      const map = {}; for (const c of list) if (c && c.id > 0) map[c.id] = { name: c.name || '', alias: c.alias || '' };
      _champs = map; _champsAt = Date.now();
      try { fs.writeFileSync(file, JSON.stringify(map)); } catch (_) {}
      return _champs;
    }
  } catch (_) {}
  if (!_champs) { try { _champs = JSON.parse(fs.readFileSync(file, 'utf8')); _champsAt = Date.now() - 11 * 3600e3; } catch (_) { _champs = {}; } }
  return _champs;
}
let _guide = null, _guideAt = 0;
// 📉 v0.1.320 증강 가이드 = 설치 파일 기본본(assets/augguide-base.json) + PC 저장(userData/augguide-cache.json) + 바뀐 챔피언만(사장님: 전송량)
//   예전 = 챔피언 선택·증강 탭마다 173명 통째(130KB) → 지금 = 「최근 고친 것」(augGuide/recent · 편집하면 앱이 늘 씀)에서 내가 본 키(rk)보다 새 키만 받고 그 챔피언 칸만
//   rk '' = 아직 고친 것 없음 · 기준 키가 지워졌거나(오래됨) champ가 숫자가 아니면('*' = 관리자 통째 교체 표시) 또는 20명 넘게 바뀌면 = 통째로 한 번
//   ⚠️ 관리자 도구로 champs를 통째로 바꿀 땐 recent에 {champ: '*', at, by, sum}를 같이(tools/augguide-snapshot.cjs 머리 주석)
const GUIDE_FILE = () => path.join(app.getPath('userData'), 'augguide-cache.json');
let _guideRk = null, _guideBusy = null;
function guideLoadLocal() {
  if (_guide) return;
  for (const f of [GUIDE_FILE(), path.join(__dirname, 'assets', 'augguide-base.json')]) {
    try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j && j.g && typeof j.g === 'object' && typeof j.rk === 'string') { _guide = j.g; _guideRk = j.rk; return; } } catch (_) {}
  }
}
const guideBad = v => !!(v && typeof v === 'object' && v.error);
async function guideFull() {
  const q = encodeURIComponent('"$key"');
  const [g, last] = await Promise.all([getJson(`${FIREBASE_DB}/${T}/augGuide/champs.json`), getJson(`${FIREBASE_DB}/${T}/augGuide/recent.json?orderBy=${q}&limitToLast=1`)]);
  if (!g || typeof g !== 'object' || guideBad(g) || guideBad(last)) throw new Error('guide');
  _guide = g; _guideRk = last && typeof last === 'object' ? (Object.keys(last).sort().pop() || '') : '';
  console.log('[guide] 통째로 받음 · 챔피언', Object.keys(g).length);
}
async function guideSync() {
  guideLoadLocal();
  if (!_guide || typeof _guideRk !== 'string') return guideFull();
  const q = encodeURIComponent('"$key"'), rk = _guideRk;
  const r = await getJson(rk ? `${FIREBASE_DB}/${T}/augGuide/recent.json?orderBy=${q}&startAt=${encodeURIComponent(JSON.stringify(rk))}`
    : `${FIREBASE_DB}/${T}/augGuide/recent.json?orderBy=${q}&limitToLast=${RECENT_MAX}`);
  if (guideBad(r) || (r != null && typeof r !== 'object')) throw new Error('recent');
  const o = r || {};
  if (rk && !o[rk]) return guideFull();   // 내가 본 키가 지워짐 = 그사이 많이 바뀜
  const keys = Object.keys(o).filter(k => k > rk).sort();
  if (!keys.length) return;
  if (!rk && keys.length >= RECENT_MAX) return guideFull();
  const ids = new Set(); let all = false;
  for (const k of keys) { const c = Number(o[k] && o[k].champ); if (c > 0) ids.add(c); else all = true; }
  if (all || ids.size > 20) return guideFull();
  const got = await Promise.all([...ids].map(async id => [id, await getJson(`${FIREBASE_DB}/${T}/augGuide/champs/${id}.json`)]));
  if (got.some(([, v]) => guideBad(v))) throw new Error('champ');
  for (const [id, v] of got) { if (v && typeof v === 'object') _guide[id] = v; else delete _guide[id]; }
  _guideRk = keys[keys.length - 1];
  console.log('[guide] 바뀐 챔피언', [...ids].join(','));
}
async function getGuide(force) {   // 2분에 한 번만 확인(챔피언 선택 1~2분 동안) · force = 바로 확인(편집 화면 · 확인은 작음)
  if (!force && _guide && Date.now() - _guideAt < 120000) return _guide;
  if (!_guideBusy) _guideBusy = guideSync().then(() => { _guideAt = Date.now(); try { fs.writeFileSync(GUIDE_FILE(), JSON.stringify({ g: _guide, rk: _guideRk, at: Date.now() })); } catch (_) {} })
    .catch(() => { guideLoadLocal(); if (!_guide) _guide = {}; }).finally(() => { _guideBusy = null; });
  await _guideBusy;
  return _guide || {};
}
// ⚖️ v0.1.260 aramgg 자료를 안 씀(라이엇 등록 전 정리 · 사장님: 해당 안내는 빼도 됨) — 패치 노트 탭·증강 설명 글·챔피언 꿀팁·매일 받기를 지움
// 가이드 한 챔피언(v0.1.246) = 사람이 쓴 플랜 → 없으면 우리 기록 짝(이 챔피언으로 두 증강을 같이 고른 판 · 2판+ · 판 수만)
//   예전 aramgg 상위 증강·조합 승률·피하기(T5)·arammayhem 초안은 뺌(라이엇 정책: 증강 승률 표시 금지 · 등급도 승률에서 나온 것)
function guideFor(id, raw) {
  const human = !!(raw && !raw.draft);
  const out = { plans: human ? (cleanGuideEntry(raw).plans || []) : [] };
  if (!out.plans.length) {
    const P = Object.entries(_augPairs[id] || {}).filter(([, v]) => v.g >= 2).sort((a, b) => b[1].g - a[1].g).slice(0, 3);
    if (P.length) out.plans = P.map(([k, v]) => ({ title: '', augs: k.split(',').map(Number), why: '', games: v.g, src: 'ours' }));
  }
  return { guide: out, draft: false, src: human && out.plans.length && !out.plans[0].src ? (raw.src || '') : (out.plans.length ? 'ours' : '') };
}
function cleanGuideEntry(c) {   // 저장 전에 모양·길이 정리(누가 써도 같은 모양)
  const plans = [];
  for (const p of (Array.isArray(c && c.plans) ? c.plans : [])) {
    const augs = [...new Set((Array.isArray(p && p.augs) ? p.augs : []).map(Number).filter(x => x > 0))].slice(0, PLAN_AUGS);
    if (!augs.length) continue;
    const x = { title: String((p && p.title) || '').trim().slice(0, TITLE_MAX), augs, why: String((p && p.why) || '').trim().slice(0, WHY_MAX) };
    if (guideLinkOk(p && p.link)) x.link = p.link;   // 사람이 붙인 원문 링크(v0.1.246: 자료 등급·승률·판 수·패치 칸은 안 남김)
    if (p && p.by) { x.by = String(p.by).slice(0, 24); if (Number(p.at) > 0) x.at = Number(p.at); }   // 이 플랜을 마지막으로 고친 사람(위키처럼 · v0.1.76)
    plans.push(x);
    if (plans.length >= PLAN_MAX) break;
  }
  return plans.length ? { plans } : {};
}
// 우리 기록 = 지금까지 내전·같이 한 일반 판에서 그 챔피언으로 그 증강을 고른 판 수·승 (프로필과 같은 30초 캐시)
let _augRec = null, _augRecAt = 0;
// ⚖️ v0.1.260 「운명의 무기」 첫 템 안내(v0.1.141 · 커뮤니티 가이드 정리)도 뺌(사장님 · 남의 가이드 글)
const isTrait = id => !!(_aug && _aug[id] && _aug[id].trait);   // 🎸 헤드라이너 특성(증강 아님)
let _augPairs = {};   // 🧩 v0.1.140 챔피언 → {'a,b': {g, w}} = 이 챔피언으로 두 증강을 같이 고른 판(조합 자료 없는 챔피언용)
async function augRecords() {
  if (_augRec && Date.now() - _augRecAt < 30000) return _augRec;
  const [days] = await Promise.all([fetchAllDays().catch(() => null), getAugments().catch(() => null)]);
  const rec = {}, pairs = {};
  for (const d of Object.values(days || {})) for (const kind of ['matches', 'normals']) for (const m of Object.values((d && d[kind]) || {})) {
    for (const st of (m && m.stats) || []) {
      if (!st || !st.championId) continue;
      const ids = [...new Set(st.augments || [])].filter(id => !isTrait(id)).sort((a, b) => a - b);
      for (const id of ids) { const k = st.championId + ':' + id; const x = rec[k] = rec[k] || { g: 0, w: 0 }; x.g++; if (st.isWin) x.w++; }
      const P = pairs[st.championId] = pairs[st.championId] || {};
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const x = P[ids[i] + ',' + ids[j]] = P[ids[i] + ',' + ids[j]] || { g: 0, w: 0 }; x.g++; if (st.isWin) x.w++; }
    }
  }
  _augRec = rec; _augPairs = pairs; _augRecAt = Date.now();
  return rec;
}
// 챔피언 선택 화면 상태(브릿지 onChampSelect) → 오른쪽 창 「증강」 탭(v0.1.73: 왼쪽 창은 팀 화면 그대로)
let champSel = null, _champSelSig = '';
// 🏟️ 2026-12-03 밴픽 기록(사장님: 토너먼트 교차 선택 밴픽에 대회적인 도움 = ① 밴픽 기록·대회 페이지 드래프트 ② 피어리스)
//   ① 챔피언 선택이 끝나 게임으로 넘어가면(닷지로 로비로 돌아가면 안 씀) 방 안 앱이 rooms/{방}/bridge/draft = {tf(팀 결성 시각), at, seq, viol} → 방장 recordGame이 그 판 기록 draft로 붙임
//      seq = [b|p, B|R, 챔피언, 이름, 포지션](끝난 순서 · B = 블루 = 1팀) · 대회 페이지 경기 화면 「드래프트」 · 기록실 「많이 밴된 챔피언」
//   ② 피어리스(운영 보드 대회 설정 fearless = 'hard' 양 팀이 이 시리즈에서 쓴 챔피언 전부 | 'soft' 우리 팀이 쓴 챔피언) — 대회 경기 시리즈의 앞 판 기록(대회 res의 day)에서 쓴 챔피언
//      → 팀 화면 「피어리스 · 못 쓰는 챔피언」 · 내 차례에 그 챔피언을 올리면 경고 · 고르면 방 전원에게 「피어리스 위반」 + 기록 draft.viol(대회 페이지에 표시) · 롤 자체는 못 막음
let _csDraft = null;
const _fl = { key: '', val: null, busy: false, rc: {} };
function flTeamOfSide(rec, side) { const S = rec && rec.series; return S ? (side === 'B' ? S.a : S.b) : null; }
async function flCompute() {   // → {mode, games, byTeam: {팀: [챔피언]}, all: [챔피언]} | null
  const s = sessionData, S = s && s.series; if (!S || !S.tid || !S.mid || !room) { _fl.key = ''; _fl.val = null; return; }
  if (s.teamsFormedAt && s.teamsFormedAt !== _fl.tf) { _fl.tf = s.teamsFormedAt; await tnFetch(true).catch(() => null); }   // 🏟️ v0.1.377 팀이 정해진 판마다 대회 자료를 새로(운영 보드에서 방금 바꾼 피어리스·앞 판 결과)
  const t = _tn.raw && _tn.raw[S.tid], mode = t && (t.fearless === 'hard' || t.fearless === 'soft') ? t.fearless : null;
  const res = (t && t.res && t.res[S.mid]) || {}, gids = Object.keys(res).sort((a, b) => ((res[a] || {}).at || 0) - ((res[b] || {}).at || 0));
  const key = [S.tid, S.mid, mode, gids.join(',')].join('|'); if (key === _fl.key || _fl.busy) return; _fl.busy = true;
  try {
    if (!mode) { _fl.key = key; _fl.val = null; return; }
    const byTeam = {}, all = new Set();
    for (const gid of gids) {
      const day = (res[gid] || {}).day; if (!day) continue;
      let r = _fl.rc[gid]; if (!r) { r = await getJson(`${FIREBASE_DB}/${CT}/days/${day}/matches/${gid}.json`).catch(() => null); if (r) _fl.rc[gid] = r; }
      if (!r) continue;
      const add = (tid, c) => { if (!tid || !(c > 0)) return; (byTeam[tid] = byTeam[tid] || []).includes(c) || byTeam[tid].push(c); all.add(c); };
      if (r.draft && Array.isArray(r.draft.seq)) for (const x of r.draft.seq) { if (x && x[0] === 'p') add(flTeamOfSide(r, x[1]), Number(x[2])); }
      else for (const p of (Array.isArray(r.stats) ? r.stats : Object.values(r.stats || {}))) { if (!p) continue; const nm = normName(p.summonerName || ''); const side = (r.teamA || []).some(n => normName(n) === nm) ? 'B' : (r.teamB || []).some(n => normName(n) === nm) ? 'R' : null; add(side && flTeamOfSide(r, side), Number(p.championId)); }
    }
    _fl.key = key; _fl.val = { mode, games: gids.length, byTeam, all: [...all] };
    console.log('[fearless]', mode, '· 앞 판', gids.length, '· 못 쓰는 챔피언', all.size);
    try { broadcast('lobby', lobbyView()); } catch (_) {}
  } finally { _fl.busy = false; }
}
function flBan(side) {   // 그 쪽(B|R)이 못 쓰는 챔피언 번호
  const v = _fl.val, S = sessionData && sessionData.series; if (!v || !S) return [];
  return v.mode === 'hard' ? v.all : (v.byTeam[side === 'B' ? S.ta : S.tb] || []);
}
function flViolOf(d) {   // 그 밴픽에서 확정된 픽 중 못 쓰는 챔피언 = 위반 [{s 진영, c 챔피언, n 이름}]
  return d && _fl.val ? (d.seq || []).filter(x => x[0] === 'p' && flBan(x[1]).includes(Number(x[2]))).map(x => ({ s: x[1], c: Number(x[2]), n: x[3] })) : [];
}
function flView() {   // 대기실·팀 화면용
  const v = _fl.val, s = sessionData; if (!v || !s || !s.series || !s.series.tid || !v.games) return null;
  const me = normName(config.myName || ''), mySide = (s.teamA || []).some(n => normName(n) === me) ? 'B' : (s.teamB || []).some(n => normName(n) === me) ? 'R' : null;
  const ban = mySide ? flBan(mySide) : v.all, d = lobbyPhase === 'ChampSelect' && _csDraft ? _csDraft : null;
  const viol = flViolOf(d);
  const warn = d && mySide && [d.hover, d.mine].find(c => c > 0 && ban.includes(c) && !viol.some(v => v.s === mySide && v.c === c)) || 0;   // 이미 확정한 챔피언 = 경고 말고 위반으로(v0.1.363 · 롤 실기)
  return { mode: v.mode, games: v.games, ban, all: v.all, warn, viol, mySide, bar: _flOn || config.flbar !== false };   // 🏟️ v0.1.360 bar = 클라 위 가로줄이 보이는 중(왼쪽 창 칸은 숨김)
}
function draftClean(d) {   // 기록에 넣을 모양(작게)
  if (!d || !Array.isArray(d.seq)) return null;
  const seq = d.seq.filter(x => Array.isArray(x) && (x[0] === 'b' || x[0] === 'p') && (x[1] === 'B' || x[1] === 'R') && Number(x[2]) > 0).slice(0, 30).map(x => [x[0], x[1], Number(x[2]), String(x[3] || '').slice(0, 24), String(x[4] || '').slice(0, 8)]);
  const vx = Array.isArray(d.vx) ? d.vx.filter(v => v && (v.s === 'B' || v.s === 'R') && Number(v.c) > 0).slice(0, 10).map(v => ({ s: v.s, c: Number(v.c), n: String(v.n || '').slice(0, 24), at: Number(v.at) || 0 })) : [];
  return seq.some(x => x[0] === 'p') ? { seq, viol: Array.isArray(d.viol) ? d.viol.slice(0, 10) : null, vx: vx.length ? vx : null, fl: d.fl || null } : null;
}
function onChampSelect(d) {
  if (d && d.draft) { const nd = d.draft, ch = JSON.stringify([nd.seq, nd.hover, nd.mine]) !== JSON.stringify(_csDraft && [_csDraft.seq, _csDraft.hover, _csDraft.mine]); _csDraft = Object.assign({ at: Date.now() }, nd); if (ch && _fl.val) { try { broadcast('lobby', lobbyView()); } catch (_) {} try { if (_lastRect) updateFlBar(_lastRect); } catch (_) {} } }   // 🏟️ 밴픽 기록 · 피어리스 경고 · v0.1.381 가로줄도 바로(예전 = 1초 박자)
  const sig = d ? JSON.stringify([d.mine, d.bench]) : '';
  if (sig === _champSelSig) return;
  _champSelSig = sig; champSel = d;
  pushAugGuide().catch(() => {});
}
async function augGuideView() {
  if (!champSel || lobbyPhase !== 'ChampSelect' || scoutOn()) return { active: false };   // 🔎 v0.1.364 협곡 내전 = 증강 대신 상대 팀 정보
  const [guide, champs, rec] = await Promise.all([getGuide(), getChamps(), augRecords().catch(() => ({}))]);
  const ids = [...new Set([champSel.mine, ...(champSel.bench || [])].filter(x => x > 0))];
  const list = ids.map(id => {
    const f = guideFor(id, guide[id]), guideC = f.guide, r = {};
    for (const a of (guideC.plans || []).flatMap(p => p.augs)) { const x = rec[id + ':' + a]; if (x) r[a] = { g: x.g }; }   // 판 수만(승 수 = 승률이라 안 보냄)
    return { id, name: (champs[id] && champs[id].name) || '', mine: id === champSel.mine, guide: guideC, draft: f.draft, src: f.src, rec: r };
  });
  return { active: true, list };
}
async function pushAugGuide() { const v = await augGuideView(); broadcast('augguide', v); pushScout().catch(() => {}); }
// 🔎 v0.1.364 상대 팀 정보(사장님: 큐 서버 협곡 내전 대회에서 오른쪽 창에 증강이 뜸 → 게임에 맞춰 · 밴픽 때 상대 팀 = 모스트 3 · 현티어 · 전티어 · 상대와 많이 해 보지 않아 적당한 정보 전달)
//   언제 = 방 안 + 협곡 내전(session.lolGame sr) + 롤 챔피언 선택 · 누구 = 상대 팀(내가 팀에 없으면 두 팀 다) · 기록 공개 동의한 계정만
//   한 사람 = 현티어(솔로 → 자유 → 언랭) · 지난 시즌 최고(pt·pd) · 랭크 모스트 3(ratings most.r = 그 사람 앱이 최근 전적에서 셈 · 없으면 숙련도 most.m) · 내전 모스트 3(이 서버 협곡 내전 기록) · 주 포지션(내전 기록)
//   ⚖️ 라이엇 정책 2026-12-04 확인 = 공식 랭크·숙련도는 롤 클라 프로필에서 누구나 보는 정보 · 내전 기록은 본인 동의(기록 공개) 계정만 · 승률·점수·등급은 안 보냄
const SC_TIER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
const scTierN = (t, d) => { const i = SC_TIER.indexOf(String(t || '').toUpperCase()); return i < 0 ? -1 : i * 10 + Math.max(0, ['IV', 'III', 'II', 'I'].indexOf(d)); };
const scRank = q => q && q.tier && q.tier !== 'UNRANKED' && SC_TIER.includes(q.tier) ? { t: q.tier, d: q.div && q.div !== 'NA' ? q.div : '', lp: typeof q.lp === 'number' ? q.lp : null } : null;
const scMost = str => String(str || '').split(' ').map(x => { const [c, n] = x.split(':'); return { c: Number(c) || 0, n: Number(n) || 0 }; }).filter(x => x.c > 0).slice(0, 3);
function scoutOn() { const s = sessionData; return !!(room && lobbyPhase === 'ChampSelect' && s && s.lolGame === 'sr' && s.teamA && s.teamB && (s.phase === 'teams' || s.phase === 'draft')); }
const _sc = { key: '', at: 0, val: null };
async function scoutView() {
  if (!scoutOn()) return { active: false };
  const s = sessionData, me = normName(config.myName || '');
  const mine = s.teamA.some(n => normName(n) === me) ? 'teamA' : s.teamB.some(n => normName(n) === me) ? 'teamB' : null;
  const sides = mine ? [mine === 'teamA' ? 'teamB' : 'teamA'] : ['teamA', 'teamB'];
  const key = JSON.stringify([room && room.id, s.teamsFormedAt, s.teamA, s.teamB, mine]);
  if (_sc.key === key && _sc.val && Date.now() - _sc.at < 120e3) return _sc.val;
  const idx = await profileIndex().catch(() => null), accs = (idx && idx.accounts) || {}, ids = s.ids || {};
  const one = async name => {
    const n = normName(name), pu = ids[fbKeyOf(n)] || (idx && (idx.nameToPuuid[n] || (idx.statPuuid && idx.statPuuid[n]))) || null;
    const o = { name: String(name).replace(/#.*/, ''), pub: pubOf(accs, pu) };
    if (!o.pub) return o;   // 동의 전 = 이름만
    const R = await getRating(pu).catch(() => null) || {};
    o.cur = scRank(R.solo) ? Object.assign({ q: 'solo' }, scRank(R.solo)) : scRank(R.flex) ? Object.assign({ q: 'flex' }, scRank(R.flex)) : (R.solo || R.flex ? { q: null, t: 'UNRANKED' } : null);
    const prev = [R.solo, R.flex].map(q => q && q.pt && SC_TIER.includes(q.pt) ? { t: q.pt, d: q.pd && q.pd !== 'NA' ? q.pd : '' } : null).filter(Boolean).sort((a, b) => scTierN(b.t, b.d) - scTierN(a.t, a.d))[0];
    if (prev) o.prev = prev;
    const M = R.most || {}; if (M.r) { o.rk = scMost(M.r); o.rkN = M.n || 0; } else if (M.m) o.ms = String(M.m).split(' ').map(Number).filter(x => x > 0).slice(0, 3);
    if (idx) {   // 이 서버 협곡 내전 기록(이 앱으로 진행한 판)
      const k = 'p:' + pu, cnt = {}; let g = 0;
      for (const m of idx.matches) {
        if (m.game !== 'sr') continue;
        const nm = [...m.teamA, ...m.teamB].find(x => matchKeyOf(idx, m, x) === k); if (!nm) continue;
        const st = statOf(m, nm, k); const c = st && Number(st.championId); g++; if (c > 0) cnt[c] = (cnt[c] || 0) + 1;
      }
      if (g) { o.ihN = g; o.ih = Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map(([c, n]) => ({ c: Number(c), n })); const L = srLadderOf(idx).get(k); if (L && L.pos) o.pos = L.pos; }
    }
    return o;
  };
  const teams = [];
  for (const side of sides) teams.push({ side, label: side === 'teamA' ? '1팀' : '2팀', blue: side === 'teamA', players: await Promise.all(s[side].map(one)) });
  const champs = await getChamps().catch(() => ({})) || {}, cn = {};
  for (const t of teams) for (const p of t.players) for (const c of [...(p.rk || []).map(x => x.c), ...(p.ms || []), ...(p.ih || []).map(x => x.c)]) if (champs[c] && champs[c].name) cn[c] = champs[c].name;
  const val = { active: true, mine, teams, cn };
  _sc.key = key; _sc.at = Date.now(); _sc.val = val;
  return val;
}
let _scSig = '';
async function pushScout() { const v = await scoutView(); const sig = JSON.stringify(v); if (sig === _scSig) return; _scSig = sig; broadcast('scout', v); }
ipcMain.handle('scout', () => scoutView());
ipcMain.handle('augguide', () => augGuideView());
ipcMain.handle('augguide-gg', async (_e, champId) => { const id = Number(champId) || 0; const [guide] = await Promise.all([getGuide(), augRecords().catch(() => null)]); return guideFor(id, guide[id]); });   // ✎ 편집 시작 = 보이는 것(우리 기록 짝)부터
ipcMain.on('augguide-link', (_e, url) => { if (guideLinkOk(url)) shell.openExternal(url); });   // 플랜 원문 보기(기본 브라우저)
// 편집(오른쪽 창 「증강」 탭) — 누구나 채울 수 있음 · 저장 = 그 챔피언 칸 통째로 교체(마지막 저장이 이김)
ipcMain.handle('augguide-all', async () => {
  const [guide, champs, augs, rec] = await Promise.all([getGuide(true), getChamps(), getAugments(), augRecords().catch(() => ({}))]);
  const seen = {}, ours = {};
  for (const k of Object.keys(rec)) { const a = k.split(':')[1]; if (isTrait(a)) continue; seen[a] = (seen[a] || 0) + rec[k].g; const o = ours[a] = ours[a] || { g: 0 }; o.g += rec[k].g; }   // 판 수만   // 우리 기록에 나온 증강(편집 목록 위로 · v0.1.135 「우리가 많이 고른 증강」)
  const champsA = {}; for (const [k, v] of Object.entries(champs || {})) if (+k > 0 && +k < 10000) champsA[k] = v;   // v0.1.140: 특수 모드 챔피언(Jade_ 60000번대 · 이름 같음)이 목록에 두 번씩 나오던 것
  const G = {}; for (const [k, v] of Object.entries(guide || {})) if (v && !v.draft) G[k] = v;   // 옛 자료 초안(arammayhem)은 안 보임
  return { guide: G, champs: champsA, augs, seen, ours, planMax: PLAN_MAX, planAugs: PLAN_AUGS, titleMax: TITLE_MAX, whyMax: WHY_MAX };
});
// ✍️ 위키 방식 편집(v0.1.76) — 누구나 고침 · 고친 사람·시각이 플랜마다 남음 · 편집마다 기록(전/후) → 「되돌리기」 · 남이 먼저 고쳤으면 덮어쓰지 않고 알림(편집 충돌)
//   기록 = today/augGuide/hist/{championId}/{키} = {at, by, sum, before:[플랜], after:[플랜]} (챔피언당 최근 30개) · 최근 고친 것 = today/augGuide/recent/{키} = {champ, at, by, sum} (최근 50개)
const HIST_MAX = 30, RECENT_MAX = 50, SUM_MAX = 40;
const planSig = p => JSON.stringify([p.title || '', (p.augs || []).slice().sort((a, b) => a - b), p.why || '']);
const histKey = () => Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 6);   // 시간순으로 정렬되는 키
function planDiff(before, after) {   // 자동 요약(「무엇을 바꿨나요」를 안 썼을 때)
  const b = new Set(before.map(p => JSON.stringify((p.augs || []).slice().sort((x, y) => x - y)))), a = new Set(after.map(p => JSON.stringify((p.augs || []).slice().sort((x, y) => x - y))));
  const add = [...a].filter(x => !b.has(x)).length, del = [...b].filter(x => !a.has(x)).length;
  const bs = new Set(before.map(planSig)); const chg = after.filter(p => !bs.has(planSig(p))).length - add;
  return [add && `플랜 추가 ${add}`, del && `플랜 빼기 ${del}`, chg > 0 && `플랜 수정 ${chg}`].filter(Boolean).join(' · ') || '순서·자잘한 수정';
}
async function augGuideWrite(id, guide, opt) {   // opt = {baseAt?, sum?, force?, restore?}
  const me = (account && account.gameName) || config.myName || '';
  if (!me) return { ok: false, err: '롤에 로그인해야 고칠 수 있습니다(누가 고쳤는지 남깁니다)' };
  const want = cleanGuideEntry(guide || {}), now = Date.now();
  let before = [], after = [];
  const r = await fbCas(`${T}/augGuide/champs/${id}`, cur => {
    cur = cur || {};
    if (!opt.force && opt.baseAt != null && (cur.at || 0) !== opt.baseAt) return { err: 'conflict', info: { by: cur.by || '', at: cur.at || 0 } };
    before = (cleanGuideEntry(cur).plans) || [];
    const prevBySig = {}; for (const p of before) prevBySig[planSig(p)] = p;
    after = (want.plans || []).map(p => { const o = prevBySig[planSig(p)]; return o ? { ...p, by: o.by, at: o.at } : opt.restore ? { ...p } : { ...p, by: me, at: now }; });   // 안 바뀐 플랜은 원래 고친 사람 그대로 · 되돌리기는 그 버전의 고친 사람 그대로(되돌린 사람은 기록에)
    for (const p of after) if (!p.by) delete p.by;
    const v = { plans: after, at: now, by: me };
    if (cur.src) v.src = cur.src;
    if (!opt.force && JSON.stringify(before) === JSON.stringify(after)) return { err: 'same' };
    return { value: after.length ? v : null };
  });
  if (!r.ok) {
    if (r.err === 'conflict') return { ok: false, conflict: true, by: (r.info && r.info.by) || '', err: '그사이 다른 사람이 먼저 고쳤습니다' };
    if (r.err === 'same') return { ok: false, err: '바뀐 게 없습니다' };
    return { ok: false, err: r.err || '저장 실패' };
  }
  const sum = String(opt.sum || '').trim().slice(0, SUM_MAX) || planDiff(before, after), k = histKey();
  await fbSet(`${T}/augGuide/hist/${id}/${k}`, { at: now, by: me, sum, before, after });
  await fbSet(`${T}/augGuide/recent/${k}`, { champ: id, at: now, by: me, sum });
  pruneKeys(`${T}/augGuide/hist/${id}`, HIST_MAX).catch(() => {}); pruneKeys(`${T}/augGuide/recent`, RECENT_MAX).catch(() => {});
  _guideAt = 0; if (champSel) pushAugGuide().catch(() => {});
  return { ok: true, at: now };
}
async function pruneKeys(pathStr, max) {   // 오래된 것부터 지워 max개만 남김
  const keys = await getJson(`${FIREBASE_DB}/${pathStr}.json?shallow=true`).catch(() => null);
  const ks = Object.keys(keys || {}).sort();
  for (const k of ks.slice(0, Math.max(0, ks.length - max))) await fbDelete(`${pathStr}/${k}`);
}
ipcMain.handle('augguide-save', async (_e, arg) => {
  const id = Number(arg && arg.champId); if (!(id > 0)) return { ok: false, err: '챔피언 번호가 이상합니다' };
  return augGuideWrite(id, arg.guide, { baseAt: arg.baseAt, sum: arg.sum });
});
ipcMain.handle('augguide-hist', async (_e, champId) => {   // 그 챔피언 고친 기록(최신 먼저)
  const id = Number(champId); if (!(id > 0)) return [];
  const h = await getJson(`${FIREBASE_DB}/${T}/augGuide/hist/${id}.json`).catch(() => null);
  return Object.entries(h || {}).map(([k, v]) => ({ k, at: v.at, by: v.by, sum: v.sum, n: ((v.after || []).length), before: v.before || [], after: v.after || [] })).sort((a, b) => b.k.localeCompare(a.k));
});
ipcMain.handle('augguide-recent', async () => {   // 최근 고친 것(모든 챔피언)
  const h = await getJson(`${FIREBASE_DB}/${T}/augGuide/recent.json`).catch(() => null);
  return Object.entries(h || {}).map(([k, v]) => ({ k, ...v })).sort((a, b) => b.k.localeCompare(a.k)).slice(0, 20);
});
ipcMain.handle('augguide-restore', async (_e, arg) => {   // 되돌리기 = 그 기록의 내용으로 다시 저장(이것도 기록에 남음)
  const id = Number(arg && arg.champId); if (!(id > 0)) return { ok: false, err: '챔피언 번호가 이상합니다' };
  const v = await getJson(`${FIREBASE_DB}/${T}/augGuide/hist/${id}/${String(arg.k || '').replace(/[^0-9a-z]/g, '')}.json`).catch(() => null);
  if (!v) return { ok: false, err: '기록을 못 찾았습니다' };
  const plans = arg.which === 'before' ? (v.before || []) : (v.after || []);
  return augGuideWrite(id, { plans }, { force: true, restore: true, sum: `되돌리기 — ${new Date(v.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ${v.by || ''} ${arg.which === 'before' ? '편집 전' : '버전'}`.slice(0, SUM_MAX) });
});

const fetchAccounts = () => getJson(`${FIREBASE_DB}/${T}/accounts.json`);
// 🔒 v0.1.253 내전 기록 공개 동의(라이엇 규칙: 커스텀 전적은 본인이 동의해야 남에게 보임 · 사장님: 동의해야 내전 참가 · 안 하면 보기만)
//   서버 = `accounts/{puuid}/pub` = 동의 시각(숫자 · 0 = 철회) · 이 PC = config.pubAt[puuid](서버에 못 쓴 동의를 다음에 다시 씀)
//   남에게 보이는 것 = 동의한 사람의 프로필 · 「기록」 탭의 판(내가 한 판이거나 그 판 사람이 모두 동의) · 순위표 줄(동의한 사람 + 나)
//   그 판을 같이 한 사람끼리 보는 화면(팀·투표·결과·팟지)은 그대로 = 공개 표시가 아님
const pubOf = (accs, puuid) => !!(puuid && accs && accs[puuid] && accs[puuid].pub > 0);
let _pubSeq = 0;   // 🔒 v0.1.263 동의/철회할 때마다 +1(pubCheck가 늦게 받은 옛 값으로 덮지 않게)
let _myPub = null;   // 내 동의 시각 · null = 아직 서버에서 안 읽음
const pubLocal = () => (account && config.pubAt && config.pubAt[account.puuid]) || 0;
function pubOk() { return !!(account && (_myPub || pubLocal())); }
function pubView() { return account ? { need: !pubOk(), at: _myPub || pubLocal() || 0, pos: myPos(), posAsk: !!community } : null; }
// 🧭 2026-12-07 주·부 포지션 = 본인이 정함(사장님: 동의 진행하고 나면 본인의 주·부 포지션을 정하게) · 서버 `accounts/{puuid}/pos` = "JUNGLE" 또는 "JUNGLE MIDDLE"(주 · 부) · 이 PC = config.posOf[puuid]
//   묻는 곳 = 커뮤니티 서버(지금 큐)만(사장님: 큐 서버에만 · posAsk) · 저장은 계정 칸이라 기본 서버 DB(큐 회원도 accounts는 기본 서버)
//   기록 공개 동의 바로 뒤 창(desktop/tip.js tnPubFlow) · 이미 동의한 사람 = 방 목록 카드·⚙ 설정 · 운영 보드가 참가자를 더할 때 이 값을 씀 · 대회 롤 로비 라인도(운영 보드에서 따로 안 정했으면)
const POS5 = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
let _myPos = null;   // null = 아직 서버에서 안 읽음 · '' = 안 정함
const posClean = v => { const a = String(v || '').trim().split(' ').filter(Boolean); if (!POS5.includes(a[0])) return ''; return a[1] && POS5.includes(a[1]) && a[1] !== a[0] ? a[0] + ' ' + a[1] : a[0]; };
function myPos() { if (!account) return ''; const l = (config.posOf || {})[account.puuid]; return posClean(_myPos != null ? _myPos : l); }
async function posSet(v) {
  if (!account) return { ok: false, err: '롤에 로그인하면 정할 수 있습니다' };
  const val = posClean(v); if (!val) return { ok: false, err: '주 포지션을 골라 주세요' };
  const pu = account.puuid, w = await fbSet(`${T}/accounts/${pu}/pos`, val).catch(() => null);
  (config.posOf = config.posOf || {})[pu] = val; saveConfig(); _myPos = val; _laneDone = null;
  pubPush();
  console.log('[pos] 주·부 포지션', val, w && w.ok ? '저장' : '실패(다음에 다시)');
  return { ok: true, saved: !!(w && w.ok), pos: val };
}
function pubPush() { _profIdx = null; try { broadcastRooms(); sendHome(); broadcastSettings(); } catch (_) {} }
async function pubCheck() {
  if (!account) return;
  const p = account.puuid, seq = _pubSeq;
  let v, pv; try { [v, pv] = await Promise.all([getJson(`${FIREBASE_DB}/${T}/accounts/${p}/pub.json`), getJson(`${FIREBASE_DB}/${T}/accounts/${p}/pos.json`).catch(() => undefined)]); } catch (_) { return; }
  if (!account || account.puuid !== p || seq !== _pubSeq) return;   // 🔒 v0.1.263 읽는 사이 동의/철회했으면 옛 값으로 덮지 않음
  const local = (config.pubAt || {})[p] || 0;
  { const lp = posClean((config.posOf || {})[p]); if (typeof pv === 'string' && posClean(pv)) { _myPos = posClean(pv); if (lp !== _myPos) { (config.posOf = config.posOf || {})[p] = _myPos; saveConfig(); } } else if (pv !== undefined && lp) { _myPos = lp; fbSet(`${T}/accounts/${p}/pos`, lp).catch(() => {}); } else if (pv !== undefined) _myPos = ''; }   // 🧭 서버에 못 썼던 포지션 → 다시
  if (typeof v === 'number' && v > 0) { _myPub = v; if (local !== v) { (config.pubAt = config.pubAt || {})[p] = v; saveConfig(); } }
  else if (v === 0) { _myPub = 0; if (local) { delete config.pubAt[p]; saveConfig(); } }   // 다른 PC에서 철회
  else if (local) { _myPub = local; fbSet(`${T}/accounts/${p}/pub`, local).catch(() => {}); }   // 서버에 못 썼던 동의 → 다시
  else _myPub = 0;
  pubPush();
}
async function pubSet(on) {
  if (!account) return { ok: false, err: '롤에 로그인하면 동의할 수 있습니다' };
  const p = account.puuid, at = on ? Date.now() : 0; _pubSeq++;
  const w = await fbSet(`${T}/accounts/${p}/pub`, at).catch(() => null);
  config.pubAt = config.pubAt || {};
  if (at) config.pubAt[p] = at; else delete config.pubAt[p];
  saveConfig(); _myPub = at;
  if (!at && room) await roomLeave(false).catch(() => {});   // 철회 = 보기만 → 방에서 나감
  pubPush();
  if (at && !room && config.lastRoom && config.lastRoom.id) setTimeout(() => { try { roomRejoin(); } catch (_) {} }, 300);   // 🔒 v0.1.263 업데이트·재시작 뒤 동의 전이라 못 들어간 방 → 동의하면 바로 그 방으로
  console.log(`[pub] 기록 공개 ${at ? '동의' : '철회'} · 서버 ${w && w.ok ? '저장' : '실패(다음에 다시)'}`);
  return { ok: true, saved: !!(w && w.ok), at, pos: myPos(), posAsk: !!community };
}
const PUB_ERR = '내전에 참가하려면 기록 공개에 동의해야 합니다';
// 🛂🎟️ 서버 입장 코드(v0.1.300 · 사장님: 매번 승인 절차는 불편 → 코드로 · 롤 없이 앱만 켰을 때 먼저 넣어도 되고 롤 로그인하면 그 계정에 묶임 · 3일·5일·한 달 같은 기간을 붙여서)
//   그 서버 운영진이 운영 보드에서 켬(`${CT}/gate` = {on, at, by}) · 켜져 있으면 「코드를 쓴(또는 운영진이 기간을 준) + 기간이 남은」 사람만 방 만들기·들어가기(서버 규칙도 같이) · 그 밖엔 보기만
//   코드 = 운영진이 미리 만듦(`${CT}/passes/{8자}` = {d 기간 일수 · 0 = 없음, u 쓴 계정, ua}) · 기본 서버 `today/passIdx/{코드}` = 서버 이름표(초대 코드 없이 이 코드 하나로 그 서버를 찾음)
//   순서: ① 코드 넣기(처음 서버 고르기·맨 위 서버 창의 「코드」 칸 또는 방 목록 위 칸 · 롤 없이도 됨) → 이 PC에 「묶을 코드」로 기억(config.passPend[서버] = {c, d}) · 다른 서버 코드면 그 서버로 다시 켬
//         ② 롤 로그인(계정 잡힘) → 그 서버 로그인이 롤 계정으로 바뀐 걸 확인(uid = puuid)한 뒤 코드를 그 계정에 묶음(members/{나} = {st ok, code, exp = 묶은 때 + d일} + passes/{코드}/u = 나 · 한 번에)
//         ③ 기간 끝 = 저절로 보기만(게임 중이면 끝난 뒤 방에서 나감) · 새 코드를 넣으면 다시 · 한 번 쓴 코드는 다른 계정이 못 씀(서버 규칙)
//   가입 칸 = `${CT}/members/{puuid}` = {st ok|no(운영진이 막음)|wait(v0.1.298 옛 신청), n 「이름#태그」, at, code, exp, by·ra·memo(운영진)} · 저장 = 롤 이름#태그·계정 번호·시각뿐
let _gate = null, _gateAt = 0, _mem = null, _memAt = 0, _memBusy = false;   // _gate: null = 아직 모름 · _mem: null = 모름 · {st: ok|no|wait|none(기록 없음), exp}
const gateWant = () => !!(community && community.id);
const passFmt = c => String(c).slice(0, 4) + '-' + String(c).slice(4);
const passPend = () => (gateWant() && config.passPend && config.passPend[community.id]) || null;
function passPendSet(v) { config.passPend = config.passPend || {}; if (v) config.passPend[community.id] = v; else delete config.passPend[community.id]; saveConfig(); }
async function gateRead(force) {
  if (!gateWant()) { _gate = false; return false; }
  if (!force && _gate !== null && Date.now() - _gateAt < 5 * 60 * 1000) return _gate;
  const v = await getJson(`${FIREBASE_DB}/${CT}/gate/on.json`).catch(() => undefined);
  if (v === true || v === false || v === null) { _gate = v === true; _gateAt = Date.now(); }   // 못 읽었으면(네트워크) 예전 값 그대로
  return _gate;
}
async function memberCheck(force) {
  if (!gateWant() || !account || _memBusy) return;
  if (!force && _mem && !passPend() && Date.now() - _memAt < (_mem.st === 'ok' ? 5 * 60 * 1000 : 60000)) return;
  _memBusy = true;
  const a = account, before = JSON.stringify(_mem);
  let bound = null;
  try {
    const on = await gateRead(force);
    const path = `${CT}/members/${a.puuid}`;
    await tokFor(path);
    if (a !== account || uidFor(path) !== a.puuid) return;   // 그 서버 로그인이 아직 롤 계정이 아님(롤 로그인 확인 중) → 다음에 다시
    const pend = passPend();
    if (pend) { const r = await passBind(a, pend.c); if (r.ok) bound = r; else if (r.drop) { console.log('[gate] 묶을 코드 버림 ·', r.err); passPendSet(null); _passErr = r.err; } }
    if (!on && !bound) return;
    const m = bound ? bound.rec : await getJson(`${FIREBASE_DB}/${path}.json`).catch(() => undefined);
    if (a !== account) return;
    if (m === null) { _mem = { st: 'none' }; _memAt = Date.now(); }
    else if (m && typeof m === 'object' && ['wait', 'ok', 'no'].includes(m.st)) { _mem = { st: m.st, at: Number(m.at) || 0, exp: Number(m.exp) || 0 }; _memAt = Date.now(); }
  } finally { _memBusy = false; }
  if (JSON.stringify(_mem) !== before || bound) {
    const was = before && JSON.parse(before);
    console.log('[gate] 가입', _mem ? _mem.st : '모름');
    if (was && memLive(was) && !gateOk() && room) await roomLeave(false).catch(() => {});   // 운영진이 막음 = 보기만
    if (gateOk() && memLive(_mem) && !room && config.lastRoom && config.lastRoom.id) setTimeout(() => { try { roomRejoin(); } catch (_) {} }, 300);   // 업데이트·재시작 뒤 못 들어간 방 → 그 방으로
    broadcastRooms(); sendHome(); broadcastSettings();
  }
}
// 코드를 이 계정에 묶음 — {ok, rec, d} | {ok:false, err, drop(이 코드는 버림)}
async function passBind(a, c) {
  if (_mem && _mem.st === 'no') return { ok: false, err: '운영진이 막은 계정입니다 · 운영진에게 문의해 주세요', drop: true };
  const ps = await getJson(`${FIREBASE_DB}/${CT}/passes/${c}.json`).catch(() => undefined);
  if (ps === undefined) return { ok: false, err: '서버에 연결하지 못했습니다' };
  if (!ps || typeof ps !== 'object' || typeof ps.d !== 'number') return { ok: false, err: '없어진 입장 코드입니다', drop: true };
  if (ps.u === a.puuid) { passPendSet(null); _passErr = ''; return { ok: false, mine: true }; }   // 🩹 v0.1.307 이미 이 계정에 묶임(같은 코드가 두 번 들어옴) = 조용히 끝
  if (ps.u) return { ok: false, err: '이미 다른 계정에 묶인 코드입니다', drop: true };
  const now = Date.now(), d = Math.max(0, Math.min(365, Math.floor(ps.d)));
  const rec = { st: 'ok', n: `${a.gameName}#${a.tagLine || ''}`.slice(0, 40), at: now, code: c };
  if (d) rec.exp = now + d * 86400000;
  const w = await fbUpdate(CT, { [`members/${a.puuid}`]: rec, [`passes/${c}/u`]: a.puuid, [`passes/${c}/ua`]: now }).catch(() => null);
  if (!w || !w.ok) return { ok: false, err: '코드를 묶지 못했습니다 · 잠시 뒤 다시 합니다' };
  passPendSet(null); _passErr = '';
  console.log('[gate] 입장 코드를 계정에 묶음 ·', d ? `${d}일` : '기간 없음');
  return { ok: true, rec, d };
}
let _passErr = '';
async function passPendFill() {   // 서버를 고를 때 넣은 코드(기간 모름) → 기간을 읽어 둠 · 없어졌거나 이미 다른 계정에 묶였으면 버리고 알림
  const p = passPend(); if (!p || p.d != null) return;
  const ps = await getJson(`${FIREBASE_DB}/${CT}/passes/${p.c}.json`).catch(() => undefined);
  if (ps === undefined) return;
  if (!ps || typeof ps.d !== 'number') { passPendSet(null); _passErr = '없어진 입장 코드입니다'; }
  else if (ps.u && (!account || ps.u !== account.puuid)) { passPendSet(null); _passErr = '이미 다른 계정에 묶인 코드입니다'; }
  else { const q = passPend(); if (q && q.c === p.c) passPendSet({ c: p.c, d: Math.max(0, Math.min(365, Math.floor(ps.d))) }); }   // 🩹 읽는 사이 이미 묶였으면(passPend 없어짐) 다시 만들지 않음
  broadcastRooms(); sendHome();
}
const memLive = m => !!(m && m.st === 'ok' && (!m.exp || m.exp > Date.now()));   // 코드를 썼고(또는 운영진이 줌) 기간 남음(exp 없음 = 기간 없음)
function gateOk() { return !gateWant() || _gate === false || memLive(_mem); }
function gateView() {
  if (!gateWant() || !_gate) return null;
  const p = passPend();
  const st = memLive(_mem) ? 'ok' : _mem && _mem.st === 'no' ? 'no' : p ? 'pend' : !account ? 'guest' : !_mem ? 'load' : _mem.st === 'ok' ? 'exp' : 'none';
  return { st, name: community.name, exp: memLive(_mem) ? _mem.exp || 0 : 0, pend: p ? { code: passFmt(p.c), d: p.d } : null, me: !!account, err: _passErr || '' };
}
async function gateNeed() {   // 방 만들기·들어가기 전 — null = 통과 · 아니면 막는 글
  if (!gateWant()) return null;
  if (_gate === null) await gateRead(true);
  if (!_gate) return null;
  if (!memLive(_mem) || Date.now() - _memAt > 30000) await memberCheck(true);   // 운영진이 기간을 줄이거나 막았을 수 있음 → 방 만들기·들어가기 직전엔 최신으로(30초 안에 본 건 그대로)
  if (gateOk()) return null;
  const v = gateView() || {};
  return v.st === 'exp' ? `${community.name} 서버 이용 기간이 끝났습니다 · 새 입장 코드를 넣어 주세요`
    : v.st === 'no' ? `${community.name} 서버 운영진이 막은 계정입니다 · 운영진에게 문의해 주세요`
    : v.st === 'pend' ? '입장 코드를 이 계정에 묶는 중입니다 · 잠시 뒤 다시 해 주세요'
    : v.st === 'load' ? '가입 정보를 확인하는 중입니다 · 잠시 뒤 다시 해 주세요'
    : `${community.name} 서버는 입장 코드가 있어야 참가합니다 · 운영진에게 받은 코드를 넣어 주세요`;
}
let _expSeen = 0;
setInterval(() => {
  if (!_live || !gateWant()) return;
  gateRead().then(() => memberCheck()).catch(() => {});
  if (_gate && _mem && _mem.st === 'ok' && _mem.exp && _mem.exp <= Date.now()) {   // 기간 끝 = 보기만 · 게임 중이면 끝난 뒤 방에서 나감
    if (_expSeen !== _mem.exp) { _expSeen = _mem.exp; console.log('[gate] 이용 기간 끝'); broadcastRooms(); sendHome(); }
    if (room && !inGame) roomLeave(false).catch(() => {});
  }
}, 30000);
// 코드 넣기(이 서버의 방 목록 위 칸) — 코드가 있는지·안 썼는지 확인 → 롤 로그인돼 있으면 바로 묶음 · 아니면 기억해 두고 롤 로그인 때 묶음
async function gateRedeem(code) {
  if (!gateWant()) return { ok: false, err: '입장 코드는 커뮤니티 서버에서만 씁니다' };
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 8) return { ok: false, err: '입장 코드 8자리를 확인해 주세요' };
  const ps = await getJson(`${FIREBASE_DB}/${CT}/passes/${c}.json`).catch(() => undefined);
  if (ps === undefined) return { ok: false, err: '서버에 연결하지 못했습니다 · 잠시 뒤 다시 해 주세요' };
  if (!ps || typeof ps !== 'object' || typeof ps.d !== 'number') {   // 이 서버 코드가 아님 → 다른 서버 코드인지(그 서버로 다시 켬)
    const id = await getJson(`${FIREBASE_DB}/${T}/passIdx/${c}.json`).catch(() => null);
    if (typeof id === 'string' && id !== community.id) return communityJoin(c);
    return { ok: false, err: '없는 입장 코드입니다' };
  }
  if (ps.u && (!account || ps.u !== account.puuid)) return { ok: false, err: '이미 다른 계정에 묶인 코드입니다' };
  if (ps.u) return { ok: false, err: '이미 이 계정에 쓴 코드입니다' };
  const d = Math.max(0, Math.min(365, Math.floor(ps.d)));
  passPendSet({ c, d }); _passErr = '';
  if (!account) { broadcastRooms(); sendHome(); return { ok: true, pending: true, d }; }   // 롤 로그인하면 묶음
  await memberCheck(true);
  const v = gateView();
  if (memLive(_mem)) return { ok: true, d, exp: _mem.exp || 0 };
  return v && v.err ? { ok: false, err: v.err } : { ok: true, pending: true, d };   // 롤 계정 확인 중 = 곧 묶음
}
ipcMain.handle('gate-redeem', (_e, code) => gateRedeem(code));
let _profIdx = null, _profAt = 0;
async function profileIndex() {
  if (_profIdx && Date.now() - _profAt < 30000) return _profIdx;   // 30초 캐시(탭 오갈 때마다 전체를 다시 받지 않게)
  const [days, accounts] = await Promise.all([fetchAllDays(), fetchAccounts()]);
  const matches = [], normals = [];
  for (const [day, d] of Object.entries(days || {})) for (const m of Object.values((d && d.matches) || {})) if (m && m.teamA && m.teamB) matches.push({ ...m, day: m.day || day });
  for (const d of Object.values(days || {})) for (const g of Object.values((d && d.normals) || {})) if (g && Array.isArray(g.stats)) normals.push(g);   // 🏅 아수라장 일반 티어용(같이 한 일반 판)
  matches.sort((a, b) => (a.ts || 0) - (b.ts || 0));   // 시간순
  const nameToPuuid = {};
  for (const [puuid, a] of Object.entries(accounts || {})) if (a && a.name) { const n = normName(a.name); nameToPuuid[n] = nameToPuuid[n] === undefined ? puuid : null; }   // 같은 이름 둘이면 못 씀(null)
  // v0.1.175: 앱을 안 켠 친구(계정 목록에 없음)도 경기 기록 선수 줄의 이름 → puuid로 찾음(내전 기록 먼저 · 같은 이름에 puuid가 둘이면 못 씀)
  const statPuuid = {};
  const addSt = list => { for (const p of list || []) { if (!p || !p.puuid || !p.summonerName) continue; const n = normName(p.summonerName); if (!n) continue; statPuuid[n] = statPuuid[n] === undefined || statPuuid[n] === p.puuid ? p.puuid : null; } };
  for (const x of matches) addSt(x.stats);
  const inMatch = new Set(Object.keys(statPuuid));
  for (const g of normals) addSt((g.stats || []).filter(p => p && p.summonerName && !inMatch.has(normName(p.summonerName))));
  _profIdx = { matches, normals, accounts: accounts || {}, nameToPuuid, statPuuid }; _profAt = Date.now();
  return _profIdx;
}
function matchKeyOf(idx, m, name) {
  const n = normName(name);
  const id = (m.ids || {})[fbKeyOf(n)];
  if (id) return 'p:' + id;
  const st = (m.stats || []).find(p => p.puuid && norm(p.summonerName) === norm(n));
  if (st) return 'p:' + st.puuid;
  if (idx.nameToPuuid[n]) return 'p:' + idx.nameToPuuid[n];
  if (idx.statPuuid && idx.statPuuid[n]) return 'p:' + idx.statPuuid[n];   // v0.1.175: 선수 기록 없는 판(수동 기록)도 같은 사람으로
  return 'n:' + n;
}
function statOf(m, name, key) {
  const list = m.stats || [];
  return (key.startsWith('p:') && list.find(p => p.puuid === key.slice(2))) || list.find(p => norm(p.summonerName) === norm(name)) || null;
}
// 🏠 v0.1.115: 아수라장 내전 점수 = 서버 경기 기록 전부(이 앱으로 진행·기록한 판만 · 사장님) — 프로필과 같은 사람 찾기(matchKeyOf·statOf)로 그 사람 판을 모아 rating.inhouseScore
// 🗺️ v0.1.318 협곡 = 모든 사람 판을 시간순으로 같이(rating.js srLadder · 기대 승률이 그때 팀 점수에 달려서) · 색인(idx)마다 한 번
function srLadderOf(idx) {
  if (idx._srL) return idx._srL;
  const games = [];
  for (const m of idx.matches) {
    if (m.game !== 'sr' || !Array.isArray(m.stats) || !m.teamA || !m.teamB) continue;
    const side = t => m[t].map(n => { const key = matchKeyOf(idx, m, n); return { key, row: statOf(m, n, key) }; });
    games.push({ ts: m.ts, sec: m.gameTime || 0, winner: m.winner, teamA: side('teamA'), teamB: side('teamB'), all: m.stats });
  }
  return (idx._srL = makeRating.srLadder(games));
}
function inhouseOf(idx, key, game) {   // game = 'sr'이면 협곡 내전만 · 아니면 아수라장 내전만(v0.1.232 · 예전 기록 = 아수라장)
  if (game === 'sr') return srLadderOf(idx).get(key) || null;
  const recs = [];
  for (const m of idx.matches) {
    if ((m.game === 'sr') !== (game === 'sr')) continue;
    const me = [...m.teamA, ...m.teamB].find(n => matchKeyOf(idx, m, n) === key); if (!me) continue;
    const st = statOf(m, me, key); if (!st) continue;   // 수동 기록(선수 기록 없음)은 못 셈
    const team = m.teamA.some(x => normName(x) === normName(me)) ? 'teamA' : 'teamB';
    recs.push({ ts: m.ts, stats: m.stats, me: st, win: m.winner === team });
  }
  return makeRating.inhouseScore(recs, game);   // 🗺️ v0.1.317 협곡 = 다른 공식(rating.js srScore)
}
// 🏅 전적 기반 점수(v0.1.111 · rating.js) — 내 롤 클라에서 읽어 today/ratings/{puuid}에 요약만 · 로그인 20초 뒤·판 끝 90초 뒤·30분마다(10분 안 다시 안 함) · 게임 중엔 안 함
let rating = null, _ratingAt = 0, _ratingBusy = false;
async function ratingUpdate(force) {
  if (!rating || !account || inGame || _ratingBusy || (!force && Date.now() - _ratingAt < 10 * 60e3) || (force && Date.now() - _ratingAt < 60e3)) return;
  _ratingBusy = true;
  try {
    // 🗓️ 2026-11-06(사장님): 아수라장 일반 = 롤 전적(이 PC에 계속 모음) + 투데이 내전이 기록한 「같이 한 일반 판」 · 둘 다 시즌(rating.SEASON) 시작 뒤 전부
    const me = account.puuid, idx = await profileIndex().catch(() => null);
    const out = await rating.collect(me, idx ? makeRating.normalGames(idx.normals, me) : []);
    if (!account || account.puuid !== me) return;
    _ratingAt = Date.now();   // 아수라장 일반 판이 없어도 10분 안엔 다시 안 함
    // 🏠 v0.1.115: 아수라장 내전 = 서버 경기 기록(이 앱으로 진행한 판 전부 · 시즌 시작 뒤) → 공개만 여기서(올리지 않음 · 프로필도 기록에서 바로 계산)
    if (idx) { tierReveal(me, inhouseOf(idx, 'p:' + me), 'custom'); tierReveal(me, inhouseOf(idx, 'p:' + me, 'sr'), 'sr'); }   // 🗺️ v0.1.317 협곡 내전 등급도(둘 다 새로 정해지면 카드가 차례로)
    if (out.mayhem || out.solo || out.most) {   // 🔎 v0.1.364 모스트 3도 · 아수라장 일반 = 롤 전적(매칭 큐 2400) · 🏆 공식 랭크(v0.1.339 solo·flex 큐별 · 언랭도 UNRANKED로 · 대회 점수용)만 있어도 올림
      const w = await fbSet(`${T}/ratings/${me}`, out); if (!w.ok) console.log('[rating] 올리기 실패 ' + w.err);
      _ratings[me] = { v: out, at: Date.now() };   // 🔤 v0.1.255 아수라장 일반 점수 = 팀 밸런스에만(공개 카드 안 띄움 · 화면에 안 보임)
    }
  } catch (e) { console.log('[rating] ' + (e && e.message)); } finally { _ratingBusy = false; }
}
// 🏅 v0.1.113: 아수라장 티어 공개(사장님: 처음 티어가 정해질 때 애니메이션으로 · ?에 근거) — 내 아수라장 티어가 **처음 정해지거나 바뀌면**(승급·강등 · 단계만 바뀐 건 안 띄움)
//   왼쪽 창에 한 번(overlay/tierreveal.js) · 계정마다 마지막으로 본 티어 = config.mayhemTier / customTier {puuid: 티어} · 왼쪽 창이 안 보이면 다음 계산(30분) 때 다시 시도
//   v0.1.114: kind = 'custom'(아수라장 내전) | 'mayhem'(아수라장 일반) — 둘 다 새로 정해지면 카드가 차례로(내전 먼저)
function tierReveal(puuid, x, kind) {
  if (!x || x.s == null || !(x.n >= 5) || inGame || !overlayWin || overlayWin.isDestroyed() || !overlayWin.isVisible()) return;
  const key = kind === 'custom' ? 'customTier' : kind === 'sr' ? 'srTier' : 'mayhemTier';
  const t = x.tier ? Object.assign(makeRating.tierOf(x.ds != null ? x.ds : x.s), { tier: x.tier }) : makeRating.tierOf(x.s), seen = config[key] || {}, prev = seen[puuid] || null;   // 🗺️ 협곡 = 주 포지션 등급(경계 여유 적용)
  if (prev === t.tier) return;
  if (prev === 'IRON' && t.tier === 'BRONZE') { config[key] = Object.assign({}, seen, { [puuid]: t.tier }); saveConfig(); return; }   // v0.1.200 아이언 없앰 → 예전 아이언이 브론즈로 보이는 건 승급이 아님(공개 연출 없이 값만 바꿈)
  const order = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  const dir = !prev ? 'first' : order.indexOf(t.tier) > order.indexOf(prev) ? 'up' : 'down';
  try { overlayWin.webContents.send('tier-reveal', { kind: kind || 'mayhem', season: kind === 'sr' ? '' : `${makeRating.SEASON.name} · ${makeRating.SEASON.patch}~`, pos: x.pos || null, ds: x.ds != null ? x.ds : null, tier: t.tier, div: t.div, rank: t.rank, s: x.s, n: x.n, w: x.w, wr: x.wr, kda: x.kda, prev, dir }); } catch (_) { return; }
  config[key] = Object.assign({}, seen, { [puuid]: t.tier }); saveConfig();
  console.log(`[rating] 🏅 ${kind === 'custom' ? '아수라장 내전' : kind === 'sr' ? '협곡 내전' : '아수라장'} 등급 공개 ${prev || '처음'} → ${t.tier} (${x.s}점 · ${x.n}판)`);
}
// v0.1.175(사장님 「진행」 · 앱 안 켜는 친구도 같이 한 판은 다른 친구 기록에서 셈): 아수라장 일반 점수 = 그 사람 앱이 올린 요약(롤 전적)과
//   서버 「같이 한 일반 판」으로 매긴 점수 중 **판 수가 많은 쪽** · 앱을 안 켠 친구는 올린 요약이 없으니 서버 쪽 · srv = 서버 기록으로 매김
async function mayhemFor(idx, puuid) {
  const R = await getRating(puuid).catch(() => null), own = R && R.mayhem, sv = idx ? makeRating.serverMayhem(idx.normals, puuid) : null;
  const useSv = sv && (!own || (sv.n || 0) > (own.n || 0));
  return { R, mayhem: useSv ? sv : own || null, srv: !!useSv };
}
const _ratings = {};
async function getRating(puuid) {   // 프로필용(1분 캐시)
  const x = _ratings[puuid]; if (x && Date.now() - x.at < 60e3) return x.v;
  const v = await getJson(`${FIREBASE_DB}/${T}/ratings/${encodeURIComponent(puuid)}.json`).catch(() => null);
  _ratings[puuid] = { v: v && !v.error ? v : null, at: Date.now() };
  return _ratings[puuid].v;
}
async function getProfile(arg) {
  const idx = await profileIndex();
  let key = null;
  if (arg && arg.me) key = account ? 'p:' + account.puuid : null;
  else if (arg && arg.puuid && !String(arg.puuid).startsWith('g_')) key = 'p:' + arg.puuid;
  else if (arg && arg.name) { const n = normName(arg.name), pk = idx.nameToPuuid[n] || idx.statPuuid[n]; key = pk ? 'p:' + pk : 'n:' + n; }
  if (!key) return { ok: false, err: '롤에 로그인하면 내 프로필을 볼 수 있습니다' };
  const acc = key.startsWith('p:') ? idx.accounts[key.slice(2)] : null;
  if (!(account && key === 'p:' + account.puuid) && !pubOf(idx.accounts, key.startsWith('p:') ? key.slice(2) : null))   // 🔒 v0.1.253 동의 안 한 사람(앱 없는 옛 손님 포함) = 비공개
    return { ok: true, private: true, key, name: (acc && acc.name) || (arg && arg.name) || key.slice(2), tag: (acc && acc.tag) || '', me: false };
  const P = { ok: true, key, name: (acc && acc.name) || (arg && arg.name) || key.slice(2), tag: (acc && acc.tag) || '', me: !!(account && key === 'p:' + account.puuid),
    games: 0, wins: 0, losses: 0, mvp: 0, svp: 0, manner: 0, k: 0, d: 0, a: 0, statGames: 0, damage: 0, gold: 0, cs: 0, time: 0,
    double: 0, triple: 0, quadra: 0, penta: 0, firstBlood: 0, streak: 0, bestStreak: 0, worstStreak: 0, days: 0, first: null, last: null,
    champs: [], recent: [], best: {}, mates: [], rivals: [] };
  const champs = {}, mates = {}, rivals = {}, days = new Set(), augs = {};
  for (const m of idx.matches) {
    const names = [...m.teamA, ...m.teamB];
    const me = names.find(n => matchKeyOf(idx, m, n) === key);
    if (!me) continue;
    const team = m.teamA.some(x => normName(x) === normName(me)) ? 'teamA' : 'teamB', opp = team === 'teamA' ? 'teamB' : 'teamA';
    const win = m.winner === team;
    P.games++; days.add(m.day); if (!P.first) P.first = m.day; P.last = m.day;
    if (win) { P.wins++; P.streak = Math.max(0, P.streak) + 1; } else { P.losses++; P.streak = Math.min(0, P.streak) - 1; }
    P.bestStreak = Math.max(P.bestStreak, P.streak); P.worstStreak = Math.min(P.worstStreak, P.streak);
    const aw = [];
    if (m.mvp && normName(m.mvp) === normName(me)) { P.mvp++; aw.push('mvp'); }
    if (m.svp && normName(m.svp) === normName(me)) { P.svp++; aw.push('svp'); }
    if (m.manner && normName(m.manner) === normName(me)) { P.manner++; aw.push('manner'); }
    const st = statOf(m, me, key);
    if (st) {
      P.statGames++; P.k += st.kills || 0; P.d += st.deaths || 0; P.a += st.assists || 0;
      P.damage += st.damage || 0; P.gold += st.gold || 0; P.cs += st.cs || 0; P.time += m.gameTime || 0;
      P.double += st.doubleKills || 0; P.triple += st.tripleKills || 0; P.quadra += st.quadraKills || 0; P.penta += st.pentaKills || 0;
      if (st.firstBlood) P.firstBlood++;
      for (const id of new Set(st.augments || [])) { const x = augs[id] = augs[id] || { id, games: 0, wins: 0 }; x.games++; if (win) x.wins++; }   // 🧩
      const ck = st.championId || st.championName || '?';
      const c = champs[ck] = champs[ck] || { id: st.championId || null, name: st.championName || '', games: 0, wins: 0, k: 0, d: 0, a: 0 };
      c.games++; if (win) c.wins++; c.k += st.kills || 0; c.d += st.deaths || 0; c.a += st.assists || 0;
      const rec = (field, v) => { if (v > 0 && (!P.best[field] || v > P.best[field].v)) P.best[field] = { v, champ: st.championName || '', champId: st.championId || null, day: m.day, win }; };
      rec('kills', st.kills || 0); rec('damage', st.damage || 0); rec('assists', st.assists || 0);
      const kda = ((st.kills || 0) + (st.assists || 0)) / Math.max(1, st.deaths || 0); rec('kda', Math.round(kda * 10) / 10);
    }
    P.recent.push({ day: m.day, ts: m.ts, win, champ: st ? st.championName || '' : '', champId: st ? st.championId || null : null, k: st ? st.kills : null, d: st ? st.deaths : null, a: st ? st.assists : null, aw, mode: m.mode || null });
    for (const n of m[team]) { if (normName(n) === normName(me)) continue; const k = matchKeyOf(idx, m, n); const x = mates[k] = mates[k] || { name: normName(n), games: 0, wins: 0 }; x.games++; if (win) x.wins++; }
    for (const n of m[opp]) { const k = matchKeyOf(idx, m, n); const x = rivals[k] = rivals[k] || { name: normName(n), games: 0, wins: 0 }; x.games++; if (win) x.wins++; }
  }
  P.days = days.size;
  P.champs = Object.values(champs).sort((x, y) => y.games - x.games || y.wins - x.wins).slice(0, 5);
  P.augs = Object.values(augs).filter(x => !isTrait(x.id)).sort((x, y) => y.games - x.games).slice(0, 6).map(x => ({ id: x.id, games: x.games }));   // 🧩 많이 고른 증강(v0.1.246: 판 수만 — 증강 승률 표시 금지)(🎸 헤드라이너 특성 빼고)
  P.recent = P.recent.slice(-10).reverse();
  const rate = x => x.wins / x.games;
  const MIN = 2;   // 2판 이상 같이(또는 상대로) 한 사람만
  const pubK = k => k.startsWith('p:') && (pubOf(idx.accounts, k.slice(2)) || (account && k === 'p:' + account.puuid));   // 🔒 v0.1.253 찰떡·천적 = 동의한 사람만
  for (const o of [mates, rivals]) for (const k of Object.keys(o)) if (!pubK(k)) delete o[k];
  P.mates = Object.values(mates).filter(x => x.games >= MIN).sort((x, y) => rate(y) - rate(x) || y.games - x.games).slice(0, 3);
  P.rivals = Object.values(rivals).filter(x => x.games >= MIN).sort((x, y) => rate(x) - rate(y) || y.games - x.games).slice(0, 3);
  for (const x of [...Object.values(mates), ...Object.values(rivals)]) { const pk = idx.nameToPuuid[x.name]; const a = pk && idx.accounts[pk]; if (a && a.name) x.name = normName(a.name); }   // 닉변한 사람은 지금 이름으로
  if (key.startsWith('p:')) {   // 🏅 아수라장 일반(서버 요약 = 그 사람 롤 전적) + 🏠 아수라장 내전(서버 경기 기록에서 바로 · v0.1.115 — 옛 v0.1.114 앱이 올린 custom은 무시)
    const mh = await mayhemFor(idx, key.slice(2)), R = mh.R || mh.mayhem ? Object.assign({}, mh.R || {}, { mayhem: mh.mayhem, mhSrv: mh.srv }) : null, ih = inhouseOf(idx, key), ihSr = inhouseOf(idx, key, 'sr');
    // 🗺️ v0.1.317 협곡 내전 등급(sr) · pref = 내 프로필이면 지금 대기실 게임(홈 「나」 카드가 그 등급을 보여 줌)
    P.rating = R || ih || ihSr ? Object.assign({}, R || {}, { custom: ih, sr: ihSr, pref: account && key === 'p:' + account.puuid && room ? lobbyGame().game : null, season: `${makeRating.SEASON.name} · ${makeRating.SEASON.patch}~` }) : null;   // season = 「?」 근거에 「아수라장 시즌 3 · 26.21~」
  }
  return P;
}

// ── 트레이 ──────────────────────────────────────────────────────────────
function toggleDock() {
  config.dock = (config.dock === false);   // 뒤집기(기본 켜짐)
  saveConfig();
  if (config.dock !== false) { dockedBounds = null; }
  stopDockStream(); _dockBuf = ''; startDockStream();   // 🪟 묶음 올리기에 클라를 넣을지(도킹 켬/끔)가 스크립트에 들어가 있어 다시 띄움
  refreshTrayMenu(); try { broadcastSettings(); } catch (_) {}
}
function toggleSidePanel() {                // ▶ 내 정보 패널 on/off
  config.sidePanel = (config.sidePanel === false);
  saveConfig();
  if (config.sidePanel !== false) { leftUserHid = false; leftDockedBounds = null; }
  else hideLeftPanel();
  refreshTrayMenu(); try { broadcastSettings(); } catch (_) {}
}
let _updateReady = false;
function refreshTrayMenu(updateReady) {
  if (!tray) return;
  if (updateReady) _updateReady = true;
  const items = [
    { label: '롤 클라이언트에 붙이기(도킹)', type: 'checkbox', checked: config.dock !== false, click: toggleDock },
    { type: 'separator' },
    { label: `대기실 창 열기/닫기 (${TOGGLE_HOTKEY})`, click: toggleOverlay },
    { label: '오른쪽 패널', type: 'checkbox', checked: config.sidePanel !== false, click: toggleSidePanel },
    { label: '오른쪽 패널 열기', click: showMainPanel },
    { type: 'separator' },
    { label: '내전 홈페이지 (기본 브라우저)', click: () => shell.openExternal(WEB_URL) },
    { type: 'separator' },
    { label: '윈도우 시작할 때 자동 실행', type: 'checkbox', checked: config.autoLaunch !== false, click: () => { config.autoLaunch = (config.autoLaunch === false); saveConfig(); applyAutoLaunch(); refreshTrayMenu(); broadcastSettings(); } },
    { label: '✕ 닫을 때 「숨기기/종료」 묻기', type: 'checkbox', checked: config.closeAsk !== false, click: () => { config.closeAsk = (config.closeAsk === false); saveConfig(); refreshTrayMenu(); try { broadcastSettings(); } catch (_) {} } },
    { type: 'separator' },
    { label: '투데이 내전 종료', click: () => { app._quitting = true; app.quit(); } },
  ];
  if (_updateReady) items.unshift(
    { label: '🔄 지금 업데이트 (재시작)', click: () => installUpdateNow() },
    { type: 'separator' },
  );
  tray.setContextMenu(Menu.buildFromTemplate(items));
}
function makeTray() {
  // 트레이 = 크기마다 따로 그린 그림(16 · 화면 배율 1.5배 24 · 2배 32) → 큰 그림을 줄일 때보다 선명 · 없으면 예전처럼 icon.png 줄여서
  const src = n => path.join(__dirname, 'assets', 'icon-src', n + '.png');
  let icon = nativeImage.createFromPath(src(16));
  if (!icon.isEmpty()) { for (const [n, f] of [[24, 1.5], [32, 2]]) try { icon.addRepresentation({ scaleFactor: f, buffer: require('fs').readFileSync(src(n)) }); } catch (_) {} }
  else { icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')); if (!icon.isEmpty()) icon = icon.resize({ width: 18, height: 18 }); }
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip('투데이 내전 · 실행 중 — 클릭: 패널 열기 · 우클릭: 종료');
  refreshTrayMenu();
  tray.on('click', showMainPanel);
  tray.on('double-click', showMainPanel);
}

// ── IPC ──────────────────────────────────────────────────────────────────
ipcMain.on('overlay-hide', () => { if (tutHomeEnd(true)) return; hideOverlay(); userHid = true; });   // 홈 위에 띄운 사용법 창의 ✕ = 사용법만 닫음(「내가 숨김」으로 치지 않음)
ipcMain.on('overlay-min', () => {
  if (tutHomeEnd(true)) return;
  if (overlayWin && !overlayWin.isDestroyed()) { overlayMinimized = true; try { overlayWin.setSkipTaskbar(false); overlayWin.minimize(); } catch (_) {} }
});
// 🏠 홈 화면 버튼 — 최소화 · ✕(숨기기/종료 묻기 = 오른쪽 창 ✕와 같음) · 「대기실 창 열기」(로그인했는데 클라가 내려가 있을 때 = 예전 두 창)
ipcMain.handle('home-get', () => homeView());
ipcMain.on('home-min', () => { tutHomeEnd(true); if (homeWin && !homeWin.isDestroyed()) { try { homeWin.setSkipTaskbar(false); homeWin.minimize(); } catch (_) {} } });
ipcMain.on('home-close', () => { tutHomeEnd(true); if (homeWin && !homeWin.isDestroyed()) homeWin.hide(); if (config.closeAsk !== false && !app._quitting) { closeQuitConfirm(); openQuitConfirm('close'); } });
function homeOpenPanels() {
  _homePanels = true; hideHome(150);
  for (const [win, side] of [[overlayWin, 'left'], [leftWin, 'right']]) if (win && !win.isDestroyed()) { win.setBounds(standaloneBounds(side)); win.showInactive(); }
  setMerged(config.sidePanel !== false && !leftUserHid);
}
ipcMain.on('home-panels', () => { if (account) homeOpenPanels(); });
ipcMain.on('home-join', (_e, id) => {   // 🚀 v0.1.227 홈의 방 목록에서 「들어가기」
  if (!account || typeof id !== 'string') return;
  homeOpenPanels();
  if (!room || room.id !== id) setTimeout(() => { try { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('room-pick', id); } catch (_) {} }, 250);
});
ipcMain.on('side-min', () => {
  if (leftWin && !leftWin.isDestroyed()) { leftMinimized = true; try { leftWin.setSkipTaskbar(false); leftWin.minimize(); } catch (_) {} }
});
// ✕ = 숨기기만 하면 트레이에서 계속 돌아 모르고 켜져 있던 문제 → 「숨기기 / 완전히 종료」를 물음(다음부터 묻지 않기 가능)
ipcMain.on('side-hide', () => {
  leftUserHid = true; hideLeftPanel();
  if (config.closeAsk !== false && !app._quitting) { closeQuitConfirm(); openQuitConfirm('close'); }
});
ipcMain.on('quit-confirm', (_e, yes, noAsk) => {
  const mode = _quitMode;
  closeQuitConfirm();
  if (mode === 'close') {
    if (noAsk && !yes) { config.closeAsk = false; saveConfig(); try { broadcastSettings(); } catch (_) {} }
    if (yes) { app._quitting = true; app.quit(); }
    else if (tray && process.platform === 'win32') try { tray.displayBalloon({ title: '투데이 내전은 계속 켜져 있습니다', content: '작업 표시줄 오른쪽 아래 숨은 아이콘(^)에서 아이콘을 우클릭 → 「투데이 내전 종료」', iconType: 'info' }); } catch (_) {}
    return;
  }
  if (yes && !_clientPresent) { app._quitting = true; app.quit(); }
});
ipcMain.on('update-now', () => installUpdateNow());
ipcMain.handle('update-info', () => updView());
ipcMain.on('update-check', () => checkUpdate());
// ── 🎧 디스코드(v0.1.130) — ① 디스코드 프로필에 지금 상태 ② 팀이 짜지면 음성 채널 1팀/2팀으로 자동 나누기(방장 앱 → 중계 봇) ─────────
//  디스코드 앱 번호(공개값) = today/config/discordApp(관리자만 씀 · 앱 업데이트 없이 바꿈) · 개발 = env TN_DISCORD_APP
//  내 디스코드 번호 = 각자 디스코드 앱이 알려 줌 → today/discord/{puuid} {id, name, at, on, g, gn} — 방장 앱이 이걸로 누가 누군지 앎
//    on = 지금 디스코드 앱 켜짐(대기실 자리에 🎧 표시 · v0.1.131) · g/gn = 이 사람이 「서버 연결」한 디스코드 서버(같은 방 방장이 그 서버로 옮김)
//  음성 이동: 팀 확정(session teams · 결성 시각마다 한 번) → 1팀/2팀 채널 · 게임 끝(vote·result)·팀 취소(lobby) → 원래 있던 채널(없으면 이름에 「대기·로비」)
//    결과 = session.dcMove {at, n, miss:[{n, w}]} → 모두의 팀 화면에 한 줄(v0.1.131)
//    봇이 없거나(501) 디스코드 번호를 모르는 사람(앱 없는 손님·디스코드 꺼 둔 사람)·음성 채널에 없는 사람은 그냥 건너뜀
//  🔗 서버 연결(v0.1.131 · 다른 팀도): ⚙ 「디스코드 서버 연결」 → 봇 초대 화면(redirect = 이 PC 127.0.0.1:47823) → 고른 서버 번호를 받아 config.discordGuild
//    디스코드 개발자 사이트 OAuth2 Redirects에 http://localhost:47823/discord 등록 필요 · 봇은 Public Bot
const makeDiscord = require('./discord');
const DC_HOME = 'https://sohada2.github.io/today-naejeon/', DC_LOGO = `${DC_HOME}img/icon.png`, DC_PORT = 47823, DC_REDIRECT = `http://localhost:${DC_PORT}/discord`, DC_PERMS = '17826816';
let discord = null, _dcAppAt = 0, _dcLinked = null, _dcSince = { k: null, at: 0 }, _dcSplit = null, _dcBacked = null, _dcBack = {}, _dcBusy = false, _dcNoBot = false;
let _dcMap = null, _dcMapAt = 0, _dcConn = null;
async function dcAppId() {
  if (!discord) return;
  if (!app.isPackaged && process.env.TN_DISCORD_APP) return discord.setApp(process.env.TN_DISCORD_APP);
  if (Date.now() - _dcAppAt < 600000) return; _dcAppAt = Date.now();
  const v = await getJson(`${FIREBASE_DB}/${T}/config/discordApp.json`).catch(() => undefined);
  if (v === null) discord.setApp(null); else if (typeof v === 'string' || typeof v === 'number') discord.setApp(String(v));
}
// 🏘️ v0.1.349 커뮤니티 디스코드 서버(사장님: 대회는 경기마다 방장(1팀 팀장)이 바뀜 → 방장 PC마다 서버를 맞추지 말고 운영자가 커뮤니티마다 정함 · 옛 시안 v0.1.270)
//   today/communities/{커뮤니티 id · 기본 커뮤니티 = _base}/discord = {g 서버 번호, n 이름, inv? 초대 코드, at, by} · 운영 보드 설정 탭 「커뮤니티」에서 주인 운영자가 정함
//   정해져 있으면 그 서버만 씀(음성 채널 나누기·「들어가기」 초대) · ⚙ 「서버 연결」·초대 링크 칸은 안 보임 · 10분마다 다시 읽음 · 안 정해진 커뮤니티 = 예전처럼 방장 PC의 서버
let _commDc = null, _commDcAt = 0;
const commDcId = () => community ? community.id : '_base';
async function commDcLoad(force) {
  if (!force && Date.now() - _commDcAt < 600000) return; _commDcAt = Date.now();
  const v = await getJson(`${FIREBASE_DB}/${T}/communities/${commDcId()}/discord.json`).catch(() => undefined);
  if (v === undefined || (v && typeof v === 'object' && v.error)) { _commDcAt = Date.now() - 540000; return; }   // 못 읽음 = 1분 뒤 다시
  const ID = /^\d{15,21}$/, next = v && ID.test(String(v.g || '')) ? { g: String(v.g), n: String(v.n || '').slice(0, 60) || '서버', inv: /^[A-Za-z0-9-]{2,32}$/.test(String(v.inv || '')) ? String(v.inv) : null } : null;
  if (JSON.stringify(next) === JSON.stringify(_commDc)) return;
  _commDc = next; _dcLinked = null; _dcMember = null;
  console.log('[discord] 커뮤니티 서버', next ? `${next.n}(${next.g})` : '없음');
  try { dcLink(); broadcastSettings(); broadcast('lobby', lobbyView()); } catch (_) {}
}
const dcGuildOf = () => _commDc ? { id: _commDc.g, name: _commDc.n } : (config.discordGuild && /^\d{15,21}$/.test(config.discordGuild.id || '') ? config.discordGuild : null);
// 🏟️ v0.1.349 대회 경기 방 = 디스코드 경기 칸 번호(운영 보드가 방을 열 때 lobby/ds = 1, 2, 3 …) → 그 번호 카테고리의 「대기」 채널로 안내(중계 /discord/member slot)
const dcSlot = () => { const L = room && lobbyRaw, n = L && L.series && L.series.tid ? Number(L.ds) : 0; return n >= 1 && n <= 64 ? Math.floor(n) : 0; };
// 🏟️ 2026-12-04 대회 디스코드 대강당(운영 보드 「대강당 열기」 · 봇이 만든 채널) = 경기 방이면 lobby/dch.hall · 아니면 내가 등록된 안 끝난 대회의 dc.hall(같은 서버일 때)
//   → 「음성 채널 들어가기」가 그 채널을 엶 · 팀이 정해지면 방장 앱의 옮기기 요청을 중계가 dch(팀 이름 채널)로 · 끝나면 대강당으로
function dcHall(gid) {
  const ok = x => /^\d{15,21}$/.test(String(x || '')), L = room && lobbyRaw;
  if (L && L.dch && ok(L.dch.hall) && (!L.dch.g || String(L.dch.g) === gid)) return String(L.dch.hall);
  if (!account || !_tn.raw) return null;
  for (const t of Object.values(_tn.raw)) if (t && t.st !== 'done' && t.dc && ok(t.dc.hall) && String(t.dc.g) === gid && Object.values(t.teams || {}).some(tm => tm && tm.mem && tm.mem[account.puuid])) return String(t.dc.hall);
  return null;
}
function dcLink() {   // 내 디스코드 번호·켜짐·연결한 서버 → today/discord/{puuid}(바뀔 때 · 하루 한 번)
  if (!account || !discord) return;
  const u = discord.user, G = dcGuildOf();
  if (!u) {   // 디스코드 꺼짐 → 켜짐 표시만 내림(번호는 그대로)
    const k = `${account.puuid}:off`;
    if (_dcLinked && _dcLinked !== k && _dcLinked.startsWith(account.puuid + ':')) { _dcLinked = k; fbUpdate(`${T}/discord/${account.puuid}`, { on: false, at: Date.now() }).catch(() => {}); if (_dcMine) { _dcMine = Object.assign({}, _dcMine, { on: false, at: Date.now() }); dcRoomCopy(); } }
    return;
  }
  const inv = dcInvOf();
  const k = `${account.puuid}:${u.id}:${u.name}:${G ? G.id + G.name : ''}:${inv || ''}:${dayKey(Date.now())}`;
  if (k === _dcLinked) return; _dcLinked = k;
  const v = Object.assign({ id: u.id, name: u.name || null, at: Date.now(), on: true }, G ? { g: G.id, gn: String(G.name || '').slice(0, 60) || null } : {}, inv ? { inv } : {});
  _dcMine = v; dcRoomCopy();   // 🔐 v0.1.236 같은 방 사람용 사본
  fbSet(`${T}/discord/${account.puuid}`, v).then(w => { if (!w || !w.ok) _dcLinked = null; else { _dcMap = Object.assign({}, _dcMap, { [account.puuid]: v }); broadcast('lobby', lobbyView()); } }).catch(() => { _dcLinked = null; });
}
async function dcMapGet(fresh) {   // today/discord 전체(작음 · 1분 보관)
  if (!fresh && _dcMap && Date.now() - _dcMapAt < 60000) return _dcMap;
  const own = account ? await getJson(`${FIREBASE_DB}/${T}/discord/${account.puuid}.json`).catch(() => undefined) : null;   // 🔐 v0.1.243 내 칸만(남의 디스코드 = 같은 방 사본)
  let m = own === undefined ? undefined : (own && typeof own === 'object' && own.id ? { [account.puuid]: own } : {});
  const rdc = room ? await roomPart('dc', () => roomGet('dc')).catch(() => null) : null;   // 🔐 v0.1.236 같은 방 사람 사본
  if (rdc && typeof rdc === 'object') m = Object.assign({}, m || {}, rdc);
  if (m !== undefined) { const ch = JSON.stringify(m) !== JSON.stringify(_dcMap); _dcMap = m || {}; _dcMapAt = Date.now(); if (ch) broadcast('lobby', lobbyView()); }
  return _dcMap || {};
}
// 🎧 v0.1.134/138 이 방에서 쓸 디스코드 서버 = 내가 연결한 서버 → 방 사람 중 가장 많이 연결한 서버 · 초대 코드 = 내 것 → 방장 것 → 그 서버를 연결한 아무나
function dcRoomInfo(members) {
  const G = dcGuildOf(), mine = dcInvOf();
  if (G) return { id: G.id, name: G.name || '서버', inv: mine || null };
  const cnt = {}, any = {};
  for (const m of members || []) { const v = _dcMap && _dcMap[m.key]; if (v && v.g) { cnt[v.g] = (cnt[v.g] || 0) + 1; any[v.g] = any[v.g] || v; } }
  const gid = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]; if (!gid) return null;
  const hv = hostRec && _dcMap && _dcMap[hostRec.puuid];
  const withInv = (hv && hv.g === gid && hv.inv) ? hv : (members || []).map(m => _dcMap && _dcMap[m.key]).find(v => v && v.g === gid && v.inv);
  return { id: gid, name: any[gid].gn || '서버', inv: withInv ? withInv.inv : null };
}
const dcRoomGuild = members => { const i = dcRoomInfo(members); return i ? i.name : null; };
// 🎧 대기실 디스코드 칩(v0.1.138 들어가기 · v0.1.157 음성 채널 — 사장님: 접속 방법이 아무 데도 안 뜸 = 서버에 이미 있는 사람은 아무것도 안 보였음)
//   ① 그 서버에 없음(또는 디스코드가 꺼져 확인 못 함) → 「디스코드 들어가기」(초대 · ✕ = 그 서버엔 다시 안 띄움)
//   ② 서버엔 있는데 음성 채널에 없음 → 「음성 채널 들어가기」(🏠 대기 채널을 디스코드 앱으로 · ✕ = 앱을 끌 때까지 안 띄움) ③ 음성 채널에 있음 → 없음
let _dcVoiceOff = {};
function dcJoinView(members) {
  const i = dcRoomInfo(members); if (!i || !room) return null;
  const M = _dcMember && _dcMember.g === i.id ? _dcMember : null;
  if (discord && discord.user && !M) { dcMemberCheck(i.id).catch(() => {}); return null; }   // 아직 확인 전 = 잠깐 숨김
  if (M && M.in) return !M.vc && M.lobby && !_dcVoiceOff[i.id] ? { kind: 'voice', gid: i.id, name: i.name, ch: M.lobby, cat: M.cat || null, hall: !!M.isHall } : null;
  if (!i.inv || (config.dcJoinOff && config.dcJoinOff[i.id])) return null;
  return { kind: 'join', gid: i.id, name: i.name, code: i.inv };
}
let _dcMember = null, _dcMemBusy = false;   // {g, id, in, vc, lobby, at}
async function dcMemberCheck(gid, force) {   // 내가 그 서버에 있는지·음성 채널에 있는지(중계 → 봇) · 📉 v0.1.361 음성 채널에 있음 = 3분 · 그 밖 = 1분 보관(예전 1분·20초) · 게임 중엔 안 물음
  //   (80명 대회면 이 확인만 하루 5~10만 번 = 중계 무료 한도 하루 10만 번에 닿음 · 「음성 채널 들어가기」를 누르면 8·25초 뒤 따로 다시 확인)
  const u = discord && discord.user; if (!u || !gid || _dcMemBusy || !potg) return;
  if (!force && inGame) return;
  const M = _dcMember, slot = dcSlot(), hall = dcHall(gid); if (!force && M && M.g === gid && M.id === u.id && (M.slot || 0) === slot && (M.hall || null) === hall && Date.now() - M.at < (M.in && M.vc ? 180000 : 60000)) return;
  _dcMemBusy = true;
  try {
    const { status, j } = await potg.pxJson('/discord/member', Object.assign({ guild: gid, id: u.id }, slot ? { slot } : {}, hall ? { ch: hall } : {})).catch(() => ({ status: 0 }));
    if (status === 200 && j && typeof j.in === 'boolean') {
      const n = { g: gid, id: u.id, in: j.in, vc: j.vc || null, lobby: j.lobby || null, cat: j.cat ? String(j.cat).slice(0, 40) : null, slot, hall, isHall: !!j.hall, at: Date.now() };
      const ch = !M || M.in !== n.in || M.g !== gid || !!M.vc !== !!n.vc || M.lobby !== n.lobby || M.cat !== n.cat; _dcMember = n; if (ch) broadcast('lobby', lobbyView());
    }
  } finally { _dcMemBusy = false; }
}
const DC_INV = /^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?$/;
const dcInvOf = () => _commDc ? _commDc.inv : (config.discordInvite && /^[A-Za-z0-9-]{2,32}$/.test(config.discordInvite) ? config.discordInvite : null);   // 🏘️ v0.1.349 커뮤니티 서버가 정해져 있으면 그 초대 코드만
ipcMain.handle('discord-invite', (_e, link) => {   // ⚙ 「초대 링크」 저장(비우면 지움)
  if (_commDc) return { ok: false, err: '초대 링크는 운영자가 정합니다' };
  link = String(link || '').trim();
  if (!link) config.discordInvite = null;
  else { const m = DC_INV.exec(link) || (/^[A-Za-z0-9-]{2,32}$/.test(link) ? [0, link] : null); if (!m) return { ok: false, err: 'discord.gg/… 모양의 초대 링크를 넣어 주세요' }; config.discordInvite = m[1]; }
  saveConfig(); _dcLinked = null; dcLink(); broadcastSettings(); broadcast('lobby', lobbyView());
  return { ok: true, code: dcInvOf() };
});
// v0.1.157(사장님: 들어가기가 디스코드 앱이 아니라 인터넷 창으로 열림) — 디스코드 앱이 깔려 있으면(discord:// 등록) 앱으로 바로 · 없으면 예전처럼 브라우저
function dcOpen(appUrl, webUrl) {
  let hasApp = false; try { hasApp = !!app.getApplicationNameForProtocol('discord://'); } catch (_) {}
  if (hasApp) { shell.openExternal(appUrl).catch(() => shell.openExternal(webUrl).catch(() => {})); dcFront(); }
  else shell.openExternal(webUrl).catch(() => {});
}
// 🪟 v0.1.231 디스코드 창을 앞으로(사장님: 디코 아이콘을 눌러도 디스코드가 안 튀어나오고 뒤에서 「내전 대기실」로만 바뀌어 있음)
//   discord:// 주소는 이미 켜진 디스코드에 「이 채널로」만 전함 → 창이 트레이(숨김)·최소화·다른 창 뒤에 있으면 그대로 묻힘
//   → 주소를 연 직후 작은 PowerShell이 디스코드 창(프로세스 Discord · Chrome_WidgetWin_1 · 제목 있음)을 찾아 보이게(숨김 = SW_SHOW · 최소화 = SW_RESTORE) + 맨 앞으로
//   우리 창을 방금 누른 사람이 띄운 프로세스라 맨 앞으로 가져올 수 있음(윈도우 규칙) · 안 되면 입력 스레드를 잠깐 붙여서 · 디스코드가 채널을 바꾸는 시간만큼 조금 기다렸다(0.6초) 한 번 더
const DCFRONT_PS = `
$ProgressPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System; using System.Diagnostics; using System.Runtime.InteropServices; using System.Text; using System.Collections.Generic;
public static class TnDcFront {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  public static string Front(bool dry) {
    var pids = new HashSet<uint>(); foreach (var p in Process.GetProcessesByName("Discord")) pids.Add((uint)p.Id);
    if (pids.Count == 0) return "no-process";
    IntPtr vis = IntPtr.Zero, hid = IntPtr.Zero; string title = "";
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid); if (!pids.Contains(pid)) return true;
      var c = new StringBuilder(64); GetClassName(h, c, 64); if (c.ToString() != "Chrome_WidgetWin_1") return true;
      var t = new StringBuilder(256); GetWindowText(h, t, 256); string s = t.ToString(); if (s.Length == 0 || s.IndexOf("Discord", StringComparison.OrdinalIgnoreCase) < 0) return true;
      if (IsWindowVisible(h)) { if (vis == IntPtr.Zero) { vis = h; title = s; } } else if (hid == IntPtr.Zero) { hid = h; if (title == "") title = s; }
      return true; }, IntPtr.Zero);
    IntPtr w = vis != IntPtr.Zero ? vis : hid;
    if (w == IntPtr.Zero) return "no-window";
    if (dry) return "found " + (vis != IntPtr.Zero ? "visible" : "hidden") + " " + (IsIconic(w) ? "min " : "") + title;
    if (!IsWindowVisible(w)) ShowWindow(w, 5);
    if (IsIconic(w)) ShowWindow(w, 9);
    bool ok = SetForegroundWindow(w);
    if (!ok) { uint fp; uint ft = GetWindowThreadProcessId(GetForegroundWindow(), out fp); uint me = GetCurrentThreadId(); AttachThreadInput(me, ft, true); BringWindowToTop(w); ok = SetForegroundWindow(w); AttachThreadInput(me, ft, false); }
    return (ok ? "ok " : "fail ") + title;
  }
}
'@
$dry = $args.Count -gt 0 -and $args[0] -eq 'dry'
if (-not $dry) { Start-Sleep -Milliseconds 350 }
$r = [TnDcFront]::Front($dry); [Console]::Out.WriteLine($r)
if (-not $dry) { Start-Sleep -Milliseconds 600; $r2 = [TnDcFront]::Front($false); [Console]::Out.WriteLine($r2) }
`;
function dcFront() {
  if (process.platform !== 'win32') return;
  try { require('child_process').execFile('powershell.exe', psArgs('dcfront', DCFRONT_PS), { windowsHide: true, timeout: 15000 }, (e, out) => console.log('[discord] 창 앞으로', String(out || e && e.message || '').trim().replace(/\s+/g, ' ').slice(0, 120))); } catch (_) {}
}
ipcMain.handle('discord-join', (_e, { code, gid, off, ch }) => {   // 대기실 「들어가기」/「음성 채널 들어가기」 · ✕
  const ID = /^\d{15,21}$/;
  if (ch) {   // 🔊 음성 채널(서버엔 이미 있음)
    if (!ID.test(gid || '') || !ID.test(ch)) return false;
    if (off) { _dcVoiceOff[gid] = true; broadcast('lobby', lobbyView()); return true; }
    dcOpen(`discord://-/channels/${gid}/${ch}`, `https://discord.com/channels/${gid}/${ch}`);
    for (const ms of [8000, 25000]) setTimeout(() => dcMemberCheck(gid, true).catch(() => {}), ms);   // 들어갔으면 칩이 사라짐
    return true;
  }
  if (off && gid) { config.dcJoinOff = Object.assign({}, config.dcJoinOff, { [gid]: true }); saveConfig(); broadcast('lobby', lobbyView()); return true; }
  if (!/^[A-Za-z0-9-]{2,32}$/.test(code || '')) return false;
  dcOpen('discord://-/invite/' + code, 'https://discord.gg/' + code);
  if (gid) setTimeout(() => { _dcMember = null; dcMemberCheck(gid).catch(() => {}); }, 30000);   // 들어왔으면 30초 뒤 「음성 채널 들어가기」로 바뀜
  return true;
});
const dcOn = puuid => { const v = _dcMap && _dcMap[puuid]; return !!(v && v.id && v.on !== false); };   // 대기실 🎧
const dcClip = (s, n) => { s = String(s || '').trim(); return s.length >= 2 ? s.slice(0, n || 128) : null; };
function dcPresence() {   // 3초마다 · 같은 내용은 discord.js가 안 보냄
  if (!discord) return;
  dcAppId().catch(() => {}); commDcLoad().catch(() => {}); dcLink();
  if (room && discord.appId) { dcMapGet().catch(() => {}); const i = dcRoomInfo(lobbyView().members); if (i) dcMemberCheck(i.id).catch(() => {}); }   // v0.1.157: 초대 링크가 없어도(음성 채널 칩)
  if (config.discordRpc === false || !discord.ready) return discord.setActivity(null);
  const s = sessionData, me = config.myName, rn = room ? (room.priv ? '비공개 방' : room.name) : null;
  const tl = t => t === 'teamA' ? '1팀' : t === 'teamB' ? '2팀' : null;
  const my = tl(teamOf(s, me)), A = ((s && s.teamA) || []).length, B = ((s && s.teamB) || []).length;
  const n = Object.values(presenceRaw || {}).filter(p => p && Date.now() - (p.at || 0) < 60000).length;
  let d, st = null, party = null;
  if (_recLocal) { d = '팟지 만드는 중'; st = rn; }
  else if (inGame) {
    const p = myRaw(), champ = p && p.championName ? String(p.championName) : null;
    if (room && s && s.phase === 'teams' && my) { d = `내전 중 · ${rn}`; st = `${my} · ${A}:${B}${champ ? ` · ${champ}` : ''}`; }
    else if (room && lobbyRaw && lobbyRaw.mode === 'normal') { d = `같이 일반 판 · ${rn}`; st = champ; }
    else { d = '롤 게임 중'; st = champ; }
  }
  else if (!room) d = account ? '방 고르는 중' : '롤 켜기 기다리는 중';
  else if (!s || !s.phase || s.phase === 'lobby') { d = `대기실 · ${rn}`; if (n) { st = `${n}명 모임`; party = { id: `tn-${room.id}`, size: [n, Math.max(10, n)] }; } }
  else if (s.phase === 'draft') { d = `드래프트 · ${rn}`; st = '팀장들이 픽하는 중'; }
  else if (s.phase === 'teams') { d = `팀 확정 · ${rn}`; st = `${my || '관전'} · ${A}:${B}`; }
  else if (s.phase === 'vote') { d = `투표 중 · ${rn}`; st = 'MVP·매너왕 고르는 중'; }
  else if (s.phase === 'result') { d = `결과 · ${rn}`; st = s.game && tl(s.game.winner) ? `${tl(s.game.winner)} 승리` : null; }
  else d = `대기실 · ${rn}`;
  if (_dcSince.k !== d) _dcSince = { k: d, at: Date.now() };   // 상태가 바뀔 때마다 경과 시간 처음부터
  const act = { details: dcClip(d), timestamps: { start: _dcSince.at }, assets: { large_image: DC_LOGO, large_text: '투데이 내전' }, buttons: [{ label: '투데이 내전 받기', url: DC_HOME }], instance: false };
  if (dcClip(st)) act.state = dcClip(st);
  if (party) act.party = party;
  discord.setActivity(act);
}
async function dcIds(s) {   // 팀 이름 → {puuid, id(디스코드 · 없으면 null)} · 앱 없는 손님은 빠짐
  const map = await dcMapGet(true), ids = s.ids || {}, out = {};
  for (const n of [...(s.teamA || []), ...(s.teamB || [])]) { const pu = ids[fbKeyOf(n)]; if (!pu) continue; const v = map[pu]; out[normName(n)] = { pu, id: v && v.id ? String(v.id) : null }; }
  return out;
}
function dcGuildFor(ids) {   // 옮길 서버 = 내가 연결한 서버 → 팀원 중 가장 많이 연결한 서버 → 없음(봇이 들어간 서버를 뒤짐)
  const G = dcGuildOf(); if (G) return G.id;
  const cnt = {};
  for (const x of Object.values(ids)) { const v = _dcMap && _dcMap[x.pu]; if (v && v.g) cnt[v.g] = (cnt[v.g] || 0) + 1; }
  return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || null;
}
async function dcMove(moves, label, guild) {
  if (!potg || !moves.length || flagOff('dc')) return null;   // 🛑 원격 끄기 dc
  // 🛡️ v0.1.293 중계가 「부른 사람 = 이 방 방장 · 옮길 사람 = 이 방에 디스코드를 올린 사람」을 확인하게 방 번호(+ 커뮤니티 · 전용 서버면 그 서버 표식)를 같이 보냄
  const extra = {}; if (community && community.db) { const ct = await tokFor(`${CT}/rooms`).catch(() => null); if (ct && ct !== NOAUTH) extra['x-tn-ctok'] = ct; }
  const { status, j } = await potg.pxJson('/discord/move', Object.assign({ moves }, guild ? { guild } : {}, room ? { room: room.id } : {}, community ? { c: community.id } : {}), 0, extra).catch(e => ({ status: 0, j: { err: String(e && e.message || e) } }));
  if (status === 501) { if (!_dcNoBot) console.log('🎧 음성 채널 이동: 중계에 디스코드 봇이 아직 없음'); _dcNoBot = true; return null; }
  _dcNoBot = false;
  const M = (j && j.moved) || [], why = {};
  for (const m of M) if (!m.ok) why[m.why] = (why[m.why] || 0) + 1;
  console.log(`🎧 음성 채널 ${label}: ${status} · 옮김 ${M.filter(m => m.ok && !m.same).length} · 그대로 ${M.filter(m => m.same).length}${Object.keys(why).length ? ` · 건너뜀 ${JSON.stringify(why)}` : ''}${j && j.err ? ` · ${j.err}` : ''}`);
  return j || null;
}
const DC_WHY = { 'not in voice': '음성 채널에 없음', 'not near': '다른 채널에 있음', 'no team channel': '1팀·2팀 채널 없음', 'no lobby channel': '대기 채널 없음', 'not in team channel': null };
// 🎧 v0.1.400 운영자가 디스코드 서버를 정한 커뮤니티(큐 등 · 디스코드 필수) · 대회 경기 방 = 방장 설정 「음성 채널 자동 나누기」를 안 봄(1팀 팀장이 예전에 꺼 뒀어도 늘 옮김) · 설정 칸도 숨김
const dcMoveForced = () => !!_commDc || lolLocked();
async function dcVoiceTick() {   // 방장 앱만 · pollSession마다
  if (_dcBusy || !config.isHost || (config.discordMove === false && !dcMoveForced()) || !room || !potg) return;
  const s = sessionData; if (!s) return;
  const formed = s.teamsFormedAt || 0;
  _dcBusy = true;
  try {
    if (s.phase === 'teams' && formed && _dcSplit !== formed && Date.now() - formed < 30 * 60000) {   // 팀 확정 → 나누기
      _dcSplit = formed; _dcBacked = null;
      const ids = await dcIds(s), guild = dcGuildFor(ids), nameOf = {};
      const moves = [];
      for (const [team, to] of [['teamA', 't1'], ['teamB', 't2']]) for (const n of s[team] || []) { const x = ids[normName(n)]; if (x && x.id) { moves.push({ id: x.id, to }); nameOf[x.id] = n; } }
      if (!moves.length) return;   // 디스코드 연결한 사람이 없으면 이 방은 디스코드를 안 쓰는 걸로(안내도 안 띄움)
      const j = await dcMove(moves, '나누기', guild);
      if (!j) return;
      const M = j.moved || [], miss = [];
      for (const m of M) { if (m.ok && !m.same && m.from) _dcBack[m.id] = m.from; if (!m.ok && DC_WHY[m.why] !== null) miss.push({ n: nameOf[m.id], w: DC_WHY[m.why] || (/403/.test(m.why) ? '봇 권한 없음' : '못 옮김') }); }
      for (const [n, x] of Object.entries(ids)) if (!x.id) miss.push({ n, w: '디스코드 연결 안 됨' });
      const note = { at: Date.now(), n: M.filter(m => m.ok).length, miss: miss.slice(0, 10) };
      if (j.err) note.err = String(j.err).slice(0, 40);
      if (sessionData && sessionData.teamsFormedAt === formed) await fbUpdate(`${RP()}/session`, { dcMove: note }).catch(() => {});
    } else if (['vote', 'result', 'lobby'].includes(s.phase) && _dcSplit && _dcBacked !== _dcSplit) {   // 게임 끝·팀 취소 → 원래 채널로 모으기
      _dcBacked = _dcSplit;
      const ids = await dcIds(s), guild = dcGuildFor(ids);
      const moves = Object.values(ids).filter(x => x.id).map(x => ({ id: x.id, to: 'lobby', back: _dcBack[x.id] || undefined }));
      await dcMove(moves, '모으기', guild);
    }
  } catch (e) { console.log('🎧 음성 채널 이동 오류', e && e.message); }
  finally { _dcBusy = false; }
}
// 🔗 디스코드 서버 연결(v0.1.131) — 봇 초대 화면을 브라우저로 열고, 디스코드가 돌려보내는 주소(이 PC 127.0.0.1:47823)에서 고른 서버 번호를 받음
const dcPage = (title, sub, ok) => `<!doctype html><meta charset="utf-8"><title>투데이 내전</title><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1018;color:#e8e2d0;font-family:'Malgun Gothic',sans-serif"><div style="text-align:center;padding:36px 44px;border:1px solid rgba(200,170,110,.45);background:#0f1822;box-shadow:inset 0 2px 0 #c8aa6e"><div style="font-size:12px;letter-spacing:.2em;color:#c8aa6e">TODAY IN-HOUSE</div><h1 style="margin:10px 0 8px;font-size:22px;color:${ok ? '#f0e6d2' : '#e38c8c'}">${title}</h1><p style="margin:0;color:#a09b8c;font-size:14px">${sub}</p></div></body>`;
function dcConnect() {
  if (_commDc) return Promise.resolve({ ok: false, err: `운영자가 정한 커뮤니티 서버(${_commDc.n})를 씁니다` });   // 🏘️ v0.1.349
  if (!discord || !discord.appId) return Promise.resolve({ ok: false, err: '디스코드 연동 준비 중입니다' });
  if (_dcConn) { shell.openExternal(_dcConn.url); return Promise.resolve({ ok: true, waiting: true }); }
  const state = require('crypto').randomBytes(12).toString('hex');
  const url = `https://discord.com/oauth2/authorize?client_id=${discord.appId}&scope=bot&permissions=${DC_PERMS}&response_type=code&redirect_uri=${encodeURIComponent(DC_REDIRECT)}&state=${state}`;
  return new Promise(resolve => {
    const http = require('http');
    const done = r => { if (!_dcConn) return; clearTimeout(_dcConn.timer); try { _dcConn.srv.close(); } catch (_) {} _dcConn = null; broadcastSettings(); resolve(r); };
    const srv = http.createServer(async (req, res) => {
      const u = new URL(req.url, DC_REDIRECT);
      if (u.pathname !== '/discord') { res.writeHead(404); return res.end(); }
      const send = (t, s2, ok) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(dcPage(t, s2, ok)); };
      if (u.searchParams.get('state') !== state) return send('다시 시도해 주세요', '오래된 연결 화면입니다 · 앱에서 「서버 연결」을 다시 눌러 주세요', false);
      const gid = u.searchParams.get('guild_id');
      if (!gid || !/^\d{15,21}$/.test(gid)) { send('연결하지 않았습니다', '취소했거나 서버를 고르지 않았습니다 · 이 창은 닫아도 됩니다', false); return done({ ok: false, err: '취소했습니다' }); }
      const { status, j } = await potg.pxJson('/discord/guild', { guild: gid }).catch(() => ({ status: 0, j: null }));
      if (status !== 200 || !j || !j.id) { send('서버를 확인하지 못했습니다', '봇이 그 서버에 들어갔는지 확인하고 다시 눌러 주세요', false); return done({ ok: false, err: `서버 확인 실패(${status})` }); }
      config.discordGuild = { id: j.id, name: j.name || '' }; saveConfig(); _dcLinked = null; dcLink();
      const lack = [!j.t1 && '「1팀」', !j.t2 && '「2팀」', !j.lobby && '「대기실」'].filter(Boolean);
      send(`「${String(j.name || '').replace(/[<>&]/g, '')}」 연결됐습니다`, lack.length ? `음성 채널 ${lack.join('·')}을 만들어 주세요(이름에 그 글자만 들어가면 됩니다) · 이 창은 닫아도 됩니다` : '팀이 정해지면 1팀·2팀 음성 채널로 옮깁니다 · 이 창은 닫아도 됩니다', true);
      done({ ok: true, guild: config.discordGuild, lack });
    });
    srv.on('error', e => { _dcConn = null; resolve({ ok: false, err: e.code === 'EADDRINUSE' ? '47823 포트를 다른 프로그램이 쓰고 있습니다' : String(e.message || e) }); });
    srv.listen(DC_PORT, '127.0.0.1', () => {
      _dcConn = { srv, url, timer: setTimeout(() => done({ ok: false, err: '시간이 지났습니다(5분)' }), 5 * 60000) };
      shell.openExternal(url); broadcastSettings();
    });
  });
}
ipcMain.handle('discord-connect', () => dcConnect());
ipcMain.handle('discord-unlink', () => { config.discordGuild = null; saveConfig(); _dcLinked = null; dcLink(); broadcastSettings(); return true; });
const dcRoomView = () => { if (!room) return null; try { const i = dcRoomInfo(lobbyView().members); return i ? { gid: i.id, name: i.name, code: i.inv || null, ch: (_dcMember && _dcMember.g === i.id && _dcMember.lobby) || null } : null; } catch (_) { return null; } };   // ⚙ 「이 방 디스코드」(v0.1.157 · 칩을 ✕로 닫아도 여기서)
const dcView = () => ({ room: dcRoomView(), invite: dcInvOf(), app: !!(discord && discord.appId), on: !!(discord && discord.ready), name: (discord && discord.user && discord.user.name) || null, guild: dcGuildOf() ? dcGuildOf().name || '서버' : null, fixed: !!_commDc, connecting: !!_dcConn });   // 🏘️ v0.1.349 fixed = 운영자가 정한 커뮤니티 서버
// ⚙️ 설정(v0.1.39) — 왼쪽·오른쪽 창의 ⚙ 버튼 · 효과음(켜기·크기)·클라 옆에 붙이기·오른쪽 패널·✕ 닫을 때 묻기
const settingsView = () => ({ locked: !!community, tutorialSeen: !!config.tutorialSeen, tutorialQ: !!config.tutorialQ, tutorialDc: !!config.tutorialDc, dcNudgeOff: !!config.dcNudgeOff, autoSeat: config.autoSeat !== false, sfxOn: config.sfxOn !== false, sfxVol: typeof config.sfxVol === 'number' ? config.sfxVol : 1, dock: config.dock !== false, sidePanel: config.sidePanel !== false, closeAsk: config.closeAsk !== false, autoLaunch: config.autoLaunch !== false, lolRemake: config.lolRemake !== false, lolAutoAccept: config.lolAutoAccept !== false, lolPing: config.lolPing !== false, chatFilter: config.chatFilter !== false, chatMute: Array.isArray(config.chatMute) ? config.chatMute : [], hotkey: TOGGLE_HOTKEY, discordRpc: config.discordRpc !== false, discordMove: config.discordMove !== false, discord: dcView(), pub: pubView(), gate: gateView(), comm: communityView(), inqNew: _inqNew, staff: _staff });   // 🛠️ staff = 운영 메뉴(운영진만)
function broadcastSettings() { const v = settingsView(); for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('settings', v); }
ipcMain.handle('settings-get', () => { staffCheck(false, 30e3).catch(() => {}); return settingsView(); });   // 🛠️ 설정을 열 때 운영 메뉴도 확인(30초 안에 본 건 그대로 · 바뀌면 열린 설정 화면이 바로 다시 그려짐)
// 🧭 v0.1.228 홈 화면(롤 없이 켬)에서도 사용법을 볼 수 있게 — 홈 「사용법 둘러보기」 = 숨겨 둔 왼쪽 창만 홈 가운데 위에 띄움(_tutHome) · 닫으면(tutorial-done · 창 ✕/–) 다시 숨기고 합친 자리로
//   그사이 롤 클라가 켜지면 평소대로 좌우로 붙음(홈이 사라지므로 _tutHome만 지움)
let _tutHome = false;
function tutHomeEnd(tell) {
  if (!_tutHome) return false;
  _tutHome = false;
  if (tell) try { overlayWin.webContents.send('tutorial', { end: true }); } catch (_) {}
  try { overlayWin.setAlwaysOnTop(false, 'normal'); } catch (_) {}
  if (_homeOn && overlayWin && !overlayWin.isDestroyed()) { overlayWin.hide(); overlayWin.setBounds(standaloneBounds('left')); setDockedFlag(true); }
  return true;
}
ipcMain.on('tutorial-done', () => { tutHomeEnd(false); });
ipcMain.on('tutorial-open', () => {   // 📘 ⚙ 설정 「사용법 다시 보기」 → 왼쪽 창에 튜토리얼
  if (!overlayWin || overlayWin.isDestroyed()) return;
  if (_homeOn && _homeMode === 'home' && (_tutHome || !overlayWin.isVisible())) {
    const h = homeRect(), b = standaloneBounds('left');
    overlayWin.setBounds({ x: Math.round(h.x + (h.width - b.width) / 2), y: b.y, width: b.width, height: b.height });
    _tutHome = true; setDockedFlag(false);
    try { overlayWin.setOpacity(1); } catch (_) {}
    overlayWin.show(); try { overlayWin.setAlwaysOnTop(true, 'floating'); overlayWin.moveTop(); } catch (_) {}   // 홈 창을 눌러도 뒤로 숨지 않게(닫으면 되돌림)
  } else { userHid = false; unfoldL(); showOverlay(); }
  try { overlayWin.webContents.send('tutorial', { step: 0 }); } catch (_) {}
});
ipcMain.handle('settings-set', (_e, { key, value }) => {
  if (key === 'tutorialDc') config.tutorialDc = !!value;   // 🎧 v0.1.134 튜토리얼 디스코드 단계 봄(업데이트한 사람에게 그 단계만 한 번)
  else if (key === 'dcNudgeOff') config.dcNudgeOff = !!value;   // 🎧 대기실 「서버 연결」 안내 닫음
  else if (key === 'tutorialQ') config.tutorialQ = !!value;   // 🏆 2026-12-07 큐 서버(커뮤니티 서버) 전용 사용법 다 봄
  else if (key === 'tutorialSeen') config.tutorialSeen = !!value;   // 📘 사용법 튜토리얼 다 봄(v0.1.83)
  else if (key === 'sfxOn') config.sfxOn = !!value;
  else if (key === 'chatFilter') config.chatFilter = !!value;   // 💬 v0.1.236 채팅 욕설 가리기(내 화면만)
  else if (key === 'sfxVol') config.sfxVol = Math.max(0, Math.min(1, +value || 0));
  else if (key === 'dock') { if ((config.dock !== false) !== !!value) toggleDock(); }
  else if (key === 'sidePanel') { if ((config.sidePanel !== false) !== !!value) toggleSidePanel(); }
  else if (key === 'closeAsk') { config.closeAsk = !!value; refreshTrayMenu(); }
  else if (key === 'autoLaunch') { config.autoLaunch = !!value; applyAutoLaunch(); refreshTrayMenu(); }   // 🖥️ 윈도우 시작 때 자동 실행
  else if (key === 'discordRpc') { config.discordRpc = !!value; dcPresence(); }   // 🎧 디스코드 프로필 상태
  else if (key === 'discordMove') config.discordMove = !!value;   // 🎧 음성 채널 자동 나누기(방장일 때)
  else if (key === 'lolRemake') config.lolRemake = !!value;   // 🎮 v0.1.188 팀 정할 때 롤 로비 다시 만들기(방장)
  else if (key === 'lolAutoAccept') config.lolAutoAccept = !!value;   // 🎮 방장 롤 초대 자동 수락
  else if (key === 'lolPing') { config.lolPing = !!value; try { if (_lastRect && !_floating && clientFg) cpingSync(_lastRect); else cpingSync(null); } catch (_) {} }   // 📍 v0.1.221 롤 화면 핑(끄면 마우스 훅도 끔)
  else if (key === 'autoSeat') { config.autoSeat = !!value; if (value) { _seatDone = null; _seatKey = null; autoSeat(); } }   // 🪑
  else return settingsView();
  saveConfig(); broadcastSettings();
  return settingsView();
});
ipcMain.on('app-quit', () => { app._quitting = true; app.quit(); });
// 💬 v0.1.236 「이 사람 말 숨기기」(내 화면만 · 롤 고유 번호로 · ⚙에서 모두 다시 보기 = key null)
ipcMain.handle('chat-mute', (_e, { key, on }) => {
  let L = Array.isArray(config.chatMute) ? config.chatMute.slice() : [];
  if (key == null) L = [];
  else if (typeof key === 'string' && key.length <= 80) { L = L.filter(x => x !== key); if (on) L.push(key); }
  config.chatMute = L.slice(-200); saveConfig(); broadcastSettings();
  return settingsView();
});
// 🔐 v0.1.236 「내 정보 지우기」 — 서버의 내 칸(디스코드 연결·계정·전적 점수·접속 표시·방 안 내 칸)을 지우고 앱을 끔
//   경기 기록(같이 한 사람들의 기록)은 남음 = 개인정보 처리방침에 적은 대로 요청하면 이름을 지움 · 앱을 다시 켜고 롤에 로그인하면 계정·접속 칸은 다시 생김(안내 글에 적음)
// 🏘️ v0.1.258 커뮤니티 들어가기(초대 코드) · 빈 코드 = 기본 커뮤니티 · 바뀌면 1초 뒤 앱을 다시 켬
// 🖧 v0.1.297 「커뮤니티」 → 화면 이름 「서버」(사장님: 게임 서버처럼 어느 서버로 들어갈지 · 처음 한 번 고르고 그다음은 마지막 서버로 · 홈·오른쪽 창 맨 위에 지금 서버)
//   기본 커뮤니티 = 「투데이 내전」 서버 · 들어가 본 서버 목록 = config.servers {id: {id, name, db?}}(초대 코드로 한 번 들어가면 다음부터 코드 없이 목록에서 바꿈)
//   내부 이름(community·CT·today/c/…·초대 코드)은 그대로
const BASE_SERVER = '투데이 내전';
function serverList() {
  const S = config.servers = config.servers && typeof config.servers === 'object' ? config.servers : {};
  if (community && community.id && !S[community.id]) { S[community.id] = Object.assign({}, community); saveConfig(); }   // 예전에 들어간 커뮤니티도 목록에
  return Object.values(S).filter(s => s && s.id).map(s => ({ id: s.id, name: String(s.name || s.id).slice(0, 20) }));
}
function communityView() { return { name: community ? community.name : null, id: community ? community.id : null, ask: !config.commAsked, base: BASE_SERVER, hideBase: !!community && !config.baseUsed, list: serverList() }; }   // 🖧 v0.1.387 hideBase = 입장 코드로만 들어온 사람(투데이 내전 서버를 쓴 적 없음) → 서버 메뉴에서 투데이 내전 서버 숨김
async function communityJoin(code) {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  let next = null, pass = null;   // 🩹 v0.1.307 pass를 블록 밖에(v0.1.300~306 = 입장 코드로 들어갈 때 「pass is not defined」 오류)
  if (c) {
    if (c.length !== 8) return { ok: false, err: '입장 코드는 영문·숫자 8자리입니다' };
    let id = null;   // 🗑️ v0.1.351 6자리 커뮤니티 초대 코드(today/communityCodes) 뺌 = 8자리 입장 코드만
    {   // 🎟️ v0.1.300 입장 코드 하나로 그 서버를 찾음
      const pid = await getJson(`${FIREBASE_DB}/${T}/passIdx/${c}.json`).catch(() => null);
      if (typeof pid === 'string' && /^[a-z0-9_-]{2,24}$/.test(pid)) { id = pid; pass = c; }
    }
    if (!id || typeof id !== 'string') return { ok: false, err: '없는 입장 코드입니다' };
    const info = await getJson(`${FIREBASE_DB}/${T}/communities/${id}.json`).catch(() => null);
    if (!info || !info.name) return { ok: false, err: '없는 서버입니다' };
    next = { id, name: String(info.name).slice(0, 20) }; const db = cdbOk(info.db); if (db) next.db = db;   // 🏘️ v0.1.259 전용 서버
    serverList(); config.servers[id] = Object.assign({}, next);   // 🖧 v0.1.297 들어가 본 서버 목록에
    if (pass) { config.passPend = config.passPend || {}; config.passPend[id] = { c: pass, d: null }; }   // 🎟️ 그 서버에서 롤 로그인하면 이 계정에 묶음
  }
  const r = communityApply(next);
  if (pass && !r.restart && community && community.id === next.id) setTimeout(() => { passPendFill().then(() => memberCheck(true)).catch(() => {}).then(() => { broadcastRooms(); sendHome(); }); }, 0);   // 이미 그 서버 = 바로(기간 읽고 · 롤 로그인돼 있으면 묶음)
  return Object.assign({}, r, pass ? { pass: true } : {});
}
// 🖧 v0.1.297 목록에서 서버 바꾸기(코드 없이 · id 없음 = 투데이 내전 서버) — 바꾸기 전에 그 서버 이름·전용 서버를 다시 읽음(없어졌으면 목록에서 뺌)
async function communitySwitch(id) {
  id = id ? String(id) : null; let next = null;
  if (id) {
    const S = config.servers || {}; if (!S[id]) return { ok: false, err: '목록에 없는 서버입니다 · 입장 코드로 들어가 주세요' };
    next = Object.assign({}, S[id]);
    const info = await getJson(`${FIREBASE_DB}/${T}/communities/${id}.json`).catch(() => undefined);
    if (info === null) { delete S[id]; saveConfig(); return { ok: false, err: '없어진 서버입니다 · 목록에서 뺐습니다' }; }
    if (info && info.name) { next = { id, name: String(info.name).slice(0, 20) }; const db = cdbOk(info.db); if (db) next.db = db; S[id] = Object.assign({}, next); }
  }
  return communityApply(next);
}
function communityApply(next) {
  config.community = next; config.commAsked = true; if (!next) config.baseUsed = true; saveConfig();
  const same = (next ? next.id : null) === (community ? community.id : null) && JSON.stringify((next && next.db) || null) === JSON.stringify((community && community.db) || null);
  console.log(`[community] ${next ? next.name + '(' + next.id + ')' : '기본(투데이 내전 서버)'}${same ? ' · 그대로' : ' · 다시 켬'}`);
  if (same) { broadcastRooms(); sendHome(); try { broadcastSettings(); } catch (_) {} return { ok: true, community: next, restart: false }; }
  setTimeout(() => { app.relaunch({ args: process.argv.slice(1).filter(a => a !== '--autostart' && !/^today-naejeon:/i.test(a)) }); app._quitting = true; app.quit(); }, 1000);
  return { ok: true, community: next, restart: true };
}
ipcMain.handle('community-join', (_e, code) => communityJoin(code));
ipcMain.handle('community-switch', (_e, id) => communitySwitch(id));   // 🖧 v0.1.297
// 🏘️ v0.1.259 켤 때 내 커뮤니티의 전용 서버 정보가 바뀌었는지(운영자가 전용 서버를 붙이거나 뗌) → 바뀌었으면 저장하고 다시 켬(한 번)
async function communityRefresh() {
  if (!community) return;
  const info = await getJson(`${FIREBASE_DB}/${T}/communities/${community.id}.json`).catch(() => undefined);
  if (info === undefined || (info && !info.name)) return;   // 못 읽음 = 그대로
  if (info === null) return;   // 커뮤니티가 없어짐 = 그대로(초대 코드로 다시 고르게 둠)
  const db = cdbOk(info.db);
  if (JSON.stringify(db) === JSON.stringify(community.db || null)) return;
  config.community = Object.assign({ id: community.id, name: String(info.name).slice(0, 20) }, db ? { db } : {}); serverList(); config.servers[community.id] = Object.assign({}, config.community); saveConfig();   // 🖧 목록도 같이
  console.log('[community] 전용 서버', db ? db.proj : '없음', '→ 다시 켬');
  app.relaunch({ args: process.argv.slice(1).filter(a => a !== '--autostart' && !/^today-naejeon:/i.test(a)) }); app._quitting = true; app.quit();
}
ipcMain.handle('pub-set', (_e, on) => pubSet(!!on));
ipcMain.handle('pos-set', (_e, v) => posSet(v));   // 🧭 2026-12-07 주·부 포지션   // 🔒 v0.1.253 기록 공개 동의/철회
ipcMain.handle('privacy-wipe', async () => {
  if (!account) return { ok: false, err: '롤에 로그인한 뒤에 지울 수 있습니다(어느 계정인지 알아야 해서)' };
  const p = account.puuid;
  try {
    privacyTick();   // 이 기기를 계정에 등록해 둬야 계정 칸을 지울 수 있음(서버 규칙)
    const uid = fbUid(); if (uid) await fbSet(`${T}/owners/${p}/${uid}`, Date.now()).catch(() => {});
    if (room) await roomLeave(true).catch(() => {});
    const jobs = [`${T}/discord/${p}`, `${T}/ratings/${p}`, `${CT}/presence/${p}`, `${T}/accounts/${p}`].map(x => fbSet(x, null).then(w => ({ x, ok: !!(w && w.ok) })).catch(() => ({ x, ok: false })));
    const res = await Promise.all(jobs), bad = res.filter(r => !r.ok).map(r => r.x.split('/')[1]);
    console.log('[privacy] 내 정보 지우기', bad.length ? '일부 실패 ' + bad.join(',') : '완료');
    if (bad.length) return { ok: false, err: '일부를 지우지 못했습니다(' + bad.join(', ') + ') · 잠시 뒤 다시 해 주세요' };
    if (gateWant() && _mem && _mem.st !== 'no') await fbSet(`${CT}/members/${p}`, null).catch(() => {});   // 🛂 v0.1.298 가입 신청도(거절 기록은 운영진이 30일 뒤 지움)
    _dcLinked = null; _dcMine = null; _ownKey = null;
    if (config.pubAt && config.pubAt[p]) { delete config.pubAt[p]; saveConfig(); }
    if (config.posOf && config.posOf[p]) { delete config.posOf[p]; saveConfig(); }   // 🧭 포지션도   // 🔒 v0.1.253 기록 공개 동의도 지움(다시 켜면 다시 물음)
    setTimeout(() => { app._quitting = true; app.quit(); }, 1500);
    return { ok: true };
  } catch (e) { return { ok: false, err: e && e.message || '지우지 못했습니다' }; }
});
ipcMain.on('open-privacy', () => { shell.openExternal('https://sohada2.github.io/today-naejeon/privacy.html').catch(() => {}); });
// 💬 v0.1.306 문의하기(사장님: 약관·처리방침의 문의처 = 앱 안 「문의하기」 · 개인 아이디·GitHub 이슈를 밖에 안 드러냄)
//   보내기 = 기본 서버 today/inquiries/{내 로그인 번호}/{키} = {at, cat 문의|이의 제기|개인정보|기타, text ≤1000, st open, name(롤 이름#태그), app, c(서버)}
//   읽기 = 본인·운영자 · 답변 = 운영 보드 「문의」 탭(reply·ra·rby·st done) · 앱은 켤 때 30초 뒤·30분마다 새 답변을 보고 ⚙ 계정 탭에 점(config.inqSeen = 마지막으로 본 답변 시각)
//   로그인 번호 = 롤 로그인이면 롤 계정 · 아니면 이 PC 게스트(그래서 「이 PC·이 계정에서 보낸 문의」만 보임)
const INQ_CATS = ['문의', '이의 제기', '개인정보', '기타'];
let _inqSent = [], _inqNew = 0;
function diagText() {   // 💬 v0.1.330 문의 진단 정보 — 앱 버전·PC 환경·연결 상태·최근 오류(이 실행) · 이름·계정·경로 없음 · 300자 안
  const e = errEnv(), on = v => v ? 'O' : 'X';
  let lolUp = false; try { lolUp = !!(bridge.lcuUp && bridge.lcuUp()); } catch (_) {}
  const errs = ERR.recent.slice(-3).map(x => `${x.kind}:${x.m.slice(0, 50)}`).join(' / ');
  return `[진단] v${app.getVersion()} · Win ${e.os} · 배율 ${Math.round((e.sc || 1) * 100)}% · 모니터 ${e.mon || '?'} · ${e.res || '?'} · 메모리 ${e.mem}GB · 롤 위치 ${e.lol} · 롤 연결 ${on(lolUp)} · 롤 로그인 ${on(account)} · 서버 연결 ${on(_live)} · 클라 옆 ${on(!_floating)}${errs ? ' · 최근 오류 ' + errs : ''}`.slice(0, 300);
}
async function inquirySend(o) {
  const cat = INQ_CATS.includes(o && o.cat) ? o.cat : '문의';
  let text = String((o && o.text) || '').replace(/\r/g, '').trim().slice(0, 1000);
  if (text.length < 5) return { ok: false, err: '내용을 5자 이상 적어 주세요' };
  if (o && o.diag) { const dg = diagText(); text = text.slice(0, 1000 - dg.length - 2) + '\n\n' + dg; }   // 💬 v0.1.330 진단 정보(이름·계정 없음)
  _inqSent = _inqSent.filter(t => Date.now() - t < 3600e3);
  if (_inqSent.length >= 5) return { ok: false, err: '문의는 1시간에 5번까지 보낼 수 있습니다' };
  await fbToken(); const uid = fbUid();
  if (!uid) return { ok: false, err: '서버에 연결하지 못했습니다 · 잠시 뒤 다시 해 주세요' };
  const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const rec = { at: Date.now(), cat, text, st: 'open', app: app.getVersion() };
  if (account) rec.name = `${account.gameName}#${account.tagLine || ''}`.slice(0, 60);
  if (community) rec.c = community.id;
  const w = await fbSet(`${T}/inquiries/${uid}/${key}`, rec).catch(() => null);
  if (!w || !w.ok) return { ok: false, err: '보내지 못했습니다 · 잠시 뒤 다시 해 주세요' };
  _inqSent.push(Date.now()); console.log('[inquiry] 보냄 ·', cat);
  return { ok: true };
}
async function inquiryList() {
  await fbToken(); const uid = fbUid();
  if (!uid) return { ok: false, list: [] };
  const v = await getJson(`${FIREBASE_DB}/${T}/inquiries/${uid}.json`).catch(() => null);
  const list = Object.values(v && typeof v === 'object' ? v : {}).filter(x => x && x.at)
    .map(x => ({ at: Number(x.at) || 0, cat: String(x.cat || ''), text: String(x.text || ''), st: x.st === 'done' ? 'done' : 'open', reply: x.reply ? String(x.reply) : '', ra: Number(x.ra) || 0 }))
    .sort((a, b) => b.at - a.at).slice(0, 20);
  return { ok: true, list };
}
async function inquiryCheck() {   // 새 답변 수(⚙ 점)
  const r = await inquiryList().catch(() => null); if (!r || !r.ok) return;
  const seen = Number(config.inqSeen) || 0, n = r.list.filter(x => x.reply && x.ra > seen).length;
  if (n !== _inqNew) { _inqNew = n; try { broadcastSettings(); } catch (_) {} }
}
ipcMain.handle('inquiry-send', (_e, o) => inquirySend(o));
ipcMain.on('open-log-dir', () => { const d = logDir(); if (d) { logFlush(); shell.openPath(d); } });   // 📝 v0.1.330 앱 기록 폴더 열기(설정 → 계정)
ipcMain.handle('diag-text', () => diagText());
ipcMain.handle('inquiry-list', async () => {
  const r = await inquiryList();
  if (r.ok) { const top = Math.max(0, ...r.list.map(x => x.ra || 0)); if (top > (Number(config.inqSeen) || 0)) { config.inqSeen = top; saveConfig(); } if (_inqNew) { _inqNew = 0; try { broadcastSettings(); } catch (_) {} } }   // 열어 봤으면 = 본 것
  return r;
});
setTimeout(() => { if (_live) inquiryCheck().catch(() => {}); }, 30000); setInterval(() => { if (_live) inquiryCheck().catch(() => {}); }, 30 * 60e3);
// 🛠️ 2026-12-03 앱 운영 메뉴(사장님: 프로그램 설정에서 운영 사이트·대회 사이트로 · 권한 없는 사람은 안 보여도 됨)
//   그 서버의 staff/{내 롤 계정}이 있으면(운영 보드 설정 탭 「앱 운영 메뉴」에서 운영자가 넣음) ⚙ 설정 「계정」 탭에 「운영 보드」·「대회 페이지」(커뮤니티 서버만 · 웹 대회 페이지가 그 서버 것만 있음)
//   읽기 = 본인만(서버 규칙) · 10분마다·계정·서버가 바뀔 때 · 못 읽으면(규칙에 막힘·네트워크) 안 보임 · 주소는 앱이 정함(화면에서 주소를 받지 않음)
const ADMIN_URL = 'https://todaynaejeon.pages.dev/admin/';   // 🧭 2026-12-04 GitHub 주소 대신(옛 주소는 go.js가 여기로 넘김)
let _staff = null, _staffAt = 0, _staffKey = '', _staffBusy = false;
async function staffCheck(force, maxAge) {
  if (_staffBusy) return;
  if (!account || !_live) { if (_staff) { _staff = null; _staffKey = ''; try { broadcastSettings(); } catch (_) {} } return; }
  const key = account.puuid + '|' + CT;
  if (!force && key === _staffKey && Date.now() - _staffAt < (maxAge || 10 * 60e3)) return;
  _staffBusy = true;
  try {
    const a = account, path = `${CT}/staff/${a.puuid}`;
    await tokFor(path).catch(() => null);
    if (a !== account || uidFor(path) !== a.puuid) return;   // 롤 로그인 확인 전
    const v = await getJson(`${FIREBASE_DB}/${path}.json`).catch(() => undefined);
    if (v === undefined || a !== account) return;
    const nv = v && typeof v === 'object' && v.at ? { admin: true, tourney: !!community } : null;
    _staffKey = key; _staffAt = Date.now();
    if (JSON.stringify(nv) !== JSON.stringify(_staff)) { _staff = nv; console.log('[staff] 운영 메뉴', nv ? '보임' : '숨김'); try { broadcastSettings(); } catch (_) {} }
  } finally { _staffBusy = false; }
}
setTimeout(() => staffCheck(true).catch(() => {}), 25000); setInterval(() => staffCheck(false).catch(() => {}), 60e3);
ipcMain.on('open-staff', (_e, k) => {
  if (!_staff) return;
  if (k === 'admin') shell.openExternal(ADMIN_URL + (community ? '?c=' + encodeURIComponent(community.id) : '')).catch(() => {});
  else if (k === 'tourney' && community) shell.openExternal(`https://todaynaejeon.pages.dev/t/${community.id}`).catch(() => {});
});
ipcMain.on('open-tourney-page', (_e, tid) => { if (!community) return; const t = String(tid || ''); shell.openExternal(`https://todaynaejeon.pages.dev/t/${community.id}${/^[\w-]{1,40}$/.test(t) ? '?t=' + encodeURIComponent(t) : ''}`).catch(() => {}); });   // 🏆 v0.1.332 대회 페이지(웹)
ipcMain.on('open-terms', () => { shell.openExternal('https://sohada2.github.io/today-naejeon/terms.html').catch(() => {}); });   // 📜 v0.1.303
// 📜 v0.1.303 이용 약관(사장님: 처음 받을 때 약관에 동의하게 · 설치가 어려우면 처음 켰을 때) — 글 = desktop/terms-text.js(ver = TERMS_VER · tools/terms-build.cjs가 맞춤)
//   v0.1.305 사장님: 설치할 때는 안 나와도 됨 · 실제로 쓸 때 뜨는 것만 → 설치 프로그램 약관 화면 뺌
//   처음 켤 때(또는 약관 버전이 바뀌면) 창을 띄우기 전에 약관 창 → 동의해야 앱 시작 · 동의 안 함/닫기 = 앱 끔
//   저장 = 이 PC 설정 config.terms = {v, at, via: app} · 개발 시험(TN_HIDDEN·TN_TERMS_SKIP)은 묻지 않음(저장도 안 함)
const TERMS_VER = '2026-11-30';
let _termsWin = null;
function termsGate() {
  if (SMOKE) return Promise.resolve(true);   // 🧪 시험 모드
  if (config.terms && config.terms.v === TERMS_VER) return Promise.resolve(true);
  if (!app.isPackaged && (process.env.TN_TERMS_SKIP || (process.env.TN_HIDDEN && !process.env.TN_TERMS_TEST))) return Promise.resolve(true);   // TN_TERMS_TEST = 숨긴 앱에서도 약관 창 시험
  return new Promise(resolve => {
    let done = false;
    const end = ok => {
      if (done) return; done = true;
      try { ipcMain.removeHandler('terms-answer'); } catch (_) {}
      if (ok) { config.terms = { v: TERMS_VER, at: Date.now(), via: 'app' }; saveConfig(); }
      console.log('[terms] 이용 약관', ok ? '동의' : '동의 안 함 → 끔');
      const w = _termsWin; _termsWin = null; if (w && !w.isDestroyed()) w.destroy();
      resolve(ok);
    };
    ipcMain.handle('terms-answer', (_e, ok) => { setTimeout(() => end(!!ok), 0); return { ok: true }; });
    const wa = screen.getPrimaryDisplay().workArea, W = Math.min(560, wa.width - 40), H = Math.min(700, wa.height - 40);
    _termsWin = new BrowserWindow({
      width: W, height: H, x: Math.round(wa.x + (wa.width - W) / 2), y: Math.round(wa.y + (wa.height - H) / 2), minWidth: 420, minHeight: 460,
      frame: false, resizable: true, show: false, backgroundColor: '#060b10', title: '투데이 내전 · 이용 약관', roundedCorners: false,
      icon: path.join(__dirname, 'assets', 'icon.ico'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
    });
    _termsWin.loadFile('desktop/terms.html');
    _termsWin.once('ready-to-show', () => { if (_termsWin && !_termsWin.isDestroyed()) { _termsWin.show(); _termsWin.focus(); } });
    _termsWin.on('closed', () => end(false));
  });
}
ipcMain.on('open-web', () => shell.openExternal(WEB_URL));
ipcMain.handle('set-host', (_e, v) => v ? claimHost() : releaseHost());   // 👑 방장 하기/그만하기(한 명만)
ipcMain.handle('hand-host', (_e, { puuid }) => handHost(puuid));            // 👑 방장 넘겨주기
ipcMain.handle('host-notice-get', () => (config.isHost ? _hostNote : null));
ipcMain.handle('host-notice-ok', () => { hostNotice(null); return true; });
ipcMain.handle('host-info', () => hostView());
// 🚪 대기실
ipcMain.handle('lobby-data', () => lobbyView());
ipcMain.handle('lobby-me', (_e, { st }) => lobbySetMine(st));
ipcMain.handle('spectate', (_e, a) => spectateGo(a && typeof a === 'object' ? { key: typeof a.key === 'string' ? a.key : null, room: typeof a.room === 'string' ? a.room : null, mine: !!a.mine } : {}));   // 👁️ v0.1.386 관전하기
ipcMain.handle('lobby-set', (_e, { key, st }) => lobbySetFor(key, st));
ipcMain.handle('lobby-guest-rm', (_e, { key }) => lobbyRemoveGuest(key));
ipcMain.handle('lobby-kick', (_e, { key }) => lobbyKick(key));   // 🚪 v0.1.217 방장 강퇴
ipcMain.handle('lobby-mode', (_e, { mode }) => lobbySetMode(mode));
ipcMain.handle('lobby-game', (_e, { game, pick }) => lobbySetGame(game, pick));
ipcMain.handle('lobby-captain', (_e, { name, rand }) => lobbyCaptain(name, rand));
ipcMain.handle('lobby-start', () => lobbyStart());
ipcMain.handle('lobby-side', (_e, { name, team }) => lobbySide(name, team));
ipcMain.handle('lobby-sides-prev', () => lobbySidesPrev());
ipcMain.handle('lobby-sides-clear', () => lobbySidesClear());
ipcMain.handle('lobby-series', (_e, v) => lobbySeries(v));   // 🏆 v0.1.288 시리즈·팀 이름
ipcMain.handle('tourney-data', (_e, force) => tourneyView(!!force).catch(e => ({ ok: false, err: String(e && e.message || e), list: [] })));   // 🏆 v0.1.291 대회
ipcMain.handle('tourney-cancel', () => tourneyCancel());
ipcMain.handle('lobby-reopen', () => lobbyReopen());
ipcMain.handle('rooms-data', () => roomsView());   // 🚪 방 목록
const tmUserDo = async fn => { _tmUser = true; try { return await fn(); } finally { _tmUser = false; } };   // 🏟️ v0.1.362 사람이 직접 한 방 바꾸기
ipcMain.handle('room-create', (_e, { name, priv, pw, ser }) => tmUserDo(() => roomCreate(name, priv, pw, ser)));
ipcMain.handle('room-join', (_e, { id, pw }) => tmUserDo(() => roomJoin(id, pw)));
ipcMain.handle('room-leave', () => tmUserDo(() => roomLeave()));
ipcMain.on('overlay-show', () => { userHid = false; unfoldL(); showOverlay(); });
ipcMain.on('win-fold', (_e, side, v) => { if (side === 'L' || side === 'R') setFold(side, v, true); });   // 📌 v0.1.276 접기 손잡이
ipcMain.handle('get-players', async () => ({ account, myName: config.myName || '', isHost: !!config.isHost, appVer: app.getVersion(), session: sessionData }));
ipcMain.handle('roster-data', () => getRoster());
ipcMain.handle('tb-start', (_e, { names, mode }) => startTeamBuild(names, mode));
ipcMain.handle('draft-start', (_e, { names, captains }) => startDraft(names, captains));   // 🎯 드래프트 시작(방장)
ipcMain.handle('draft-pick', (_e, { name }) => draftPick(name, false));                  // 🎯 팀장(또는 방장) 픽
ipcMain.handle('tb-again', async () => {   // 🔁 같은 팀으로 한 판 더
  if (!config.isHost) return { ok: false, err: '방장만 할 수 있습니다' };
  const s = sessionData;
  if (!s || !s.teamA || !s.teamB) return { ok: false, err: '직전 팀이 없습니다' };
  if (s.series && s.series.done) return { ok: false, err: '시리즈가 끝났습니다 · 새 시리즈는 대기실에서 시작합니다' };
  return writeTeams(s.teamA, s.teamB, s.spectators || [], s.mode, s.bal || null, true);   // 🏆 시리즈 이어서
});
ipcMain.handle('host-result', async (_e, { winner }) => {   // 🏁 방장 수동 결과(EOG 못 잡았거나 이름 매칭 실패)
  if (!config.isHost) return { ok: false, err: '방장만 결과를 기록할 수 있습니다' };
  const s = sessionData;
  if (!s || s.phase !== 'teams') return { ok: false, err: '팀이 정해진 상태에서만 기록할 수 있습니다' };
  // 🩹 v0.1.411 대회 경기 = 게임이 끝난 뒤에만 손으로 기록(예전 = 방장인 1팀 팀장이 게임 전에도 「○○ 승리 기록」으로 대진을 넘길 수 있었음) · 끝난 게 확인된 때 = 승자 고르기 대기(pendingEog) 또는 이 PC에서 게임이 끝남(recState)
  if (s.series && s.series.tid && !s.pendingEog && !recState) return { ok: false, err: '대회 경기는 게임이 끝난 뒤에만 기록할 수 있습니다 · 결과가 안 들어가면 운영진에게 알려 주세요' };
  let eog = null;
  if (s.pendingEog) { const e = await fetchEog(); if (e && String(e.gameId) === String(s.pendingEog.gameId)) eog = e; }
  return recordGame(winner, eog);
});
ipcMain.handle('vote-cast', async (_e, { mvpPick, mannerPick }) => {
  const s = sessionData, me = config.myName;
  if (!s || s.phase !== 'vote') return { ok: false, err: '지금은 투표 시간이 아닙니다' };
  const team = teamOf(s, me);
  if (!team) return { ok: false, err: '이 경기에 참가하지 않았습니다' };
  const opp = team === 'teamA' ? 'teamB' : 'teamA';
  if (!teamOf(s, mvpPick) || teamOf(s, mvpPick) !== opp) return { ok: false, err: 'MVP는 상대 팀에서 고릅니다' };
  const mates = (s[team] || []).filter(n => normName(n) !== normName(me));   // 우리 팀이 나 혼자(1:1 등)면 매너왕 없이 투표
  if (mates.length && (teamOf(s, mannerPick) !== team || normName(mannerPick) === normName(me))) return { ok: false, err: '매너왕은 우리 팀(본인 제외)에서 고릅니다' };
  const r = await fbSet(`${RP()}/session/votes/${fbKeyOf(me)}`, { mvp: normName(mvpPick), manner: mates.length ? normName(mannerPick) : null, team, at: Date.now() });
  if (r.ok && config.isHost) runHost();
  return r;
});
ipcMain.handle('vote-clear', async () => {
  if (!sessionData || sessionData.phase !== 'vote' || !config.myName) return { ok: false };
  return fbDelete(`${RP()}/session/votes/${fbKeyOf(config.myName)}`);
});
ipcMain.handle('vote-close', async () => {   // ⏭️ 방장: 미투표자 있어도 지금까지의 표로 결과 확정
  if (!config.isHost) return { ok: false, err: '방장만 마감할 수 있습니다' };
  return closeVote();
});
ipcMain.handle('today-data', async (_e, arg) => getToday(arg && arg.day));
ipcMain.handle('profile', (_e, arg) => getProfile(arg || { me: true }));
ipcMain.handle('augments', () => getAugments());   // 🧩 증강 번호 → {name, icon, rarity}
ipcMain.handle('potg-stats', async (_e, a) => {   // 🏁 v0.1.312 팟지 끝 화면 = 주인공의 그 판 기록(K/D/A·딜량·킬 관여·팀 피해 비중 · 사장님)
  try {
    const day = String((a && a.day) || ''), gid = String((a && a.gameId) || '');
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day) || !/^[0-9A-Za-z_-]{1,40}$/.test(gid)) return null;
    const rec = await getJson(`${FIREBASE_DB}/${CT}/days/${day}/${a.normal ? 'normals' : 'matches'}/${gid}.json`);
    const S = rec && Array.isArray(rec.stats) ? rec.stats : null; if (!S || !S.length) return null;
    const n = v => Number(v) || 0, nm = normName(String(a.name || '')), cid = n(a.championId);
    const p = S.find(x => n(x.championId) === cid && normName(String(x.summonerName || '')) === nm) || S.find(x => nm && normName(String(x.summonerName || '')) === nm) || S.find(x => cid && n(x.championId) === cid);
    if (!p) return null;
    const team = S.filter(x => x.teamId === p.teamId), tk = team.reduce((t, x) => t + n(x.kills), 0), td = team.reduce((t, x) => t + n(x.damage), 0);
    return { k: n(p.kills), d: n(p.deaths), a: n(p.assists), dmg: n(p.damage), dmax: Math.max(...S.map(x => n(x.damage))), dmgRank: S.slice().sort((x, y) => n(y.damage) - n(x.damage)).indexOf(p) + 1,
      kp: tk ? Math.round((n(p.kills) + n(p.assists)) / tk * 100) : 0, share: td ? Math.round(n(p.damage) / td * 100) : 0 };
  } catch (_) { return null; }
});
ipcMain.handle('potg-clip', async (_e, meta) => { const p = potg && await potg.getClip(meta); return p ? { url: pathToFileURL(p).href } : null; });   // 🎬 영상 → 내 PC 임시 파일
ipcMain.handle('potg-save', async (_e, { meta, name, hero }) => {   // 🎬 「내 컴퓨터에 저장」
  const p = potg && await potg.getClip(meta); if (!p) return { ok: false };
  const safe = String(name || '팟지').replace(/[\\/:*?"<>|]/g, '_');
  const ext = potg.extOf(meta.mime);
  const r = await dialog.showSaveDialog(potgWin && !potgWin.isDestroyed() ? potgWin : undefined, { title: '팟지 영상 저장', defaultPath: path.join(app.getPath('videos'), `투데이내전_${hero ? '숨은영웅' : '팟지'}_${meta.day}_${safe}.${ext}`), filters: [{ name: ext === 'webm' ? 'WebM 영상' : 'MP4 영상', extensions: [ext] }] });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try { fs.copyFileSync(p, r.filePath); _savedPaths.add(r.filePath); return { ok: true, path: r.filePath }; } catch (_) { return { ok: false }; }
});
// 🎞️ v0.1.212 「효과 넣어 저장」(사장님: 받은 영상엔 카메라 연출만 있음) — 저장 위치를 고르면 화면 밖(offscreen) 1280×720 내보내기 창에서
//   팟지 화면(potg.html?export=…)을 한 번 더 재생하며 그 창의 화면+소리를 탭 녹화(getDisplayMedia · 아래 setDisplayMediaRequestHandler가 이 창만 허락)
//   → MediaRecorder mp4(H.264+AAC · 안 되면 webm) → 파일 · 영상 변환 프로그램 없이 · 실제 재생 시간만큼 걸림 · 동시에 하나만
let _exportWin = null;
const _savedPaths = new Set();   // 📂 v0.1.250 「폴더 열기」 = 이번에 저장한 파일만(창이 아무 경로나 못 열게)
ipcMain.on('potg-reveal', (_e, p) => { if (typeof p === 'string' && _savedPaths.has(p) && fs.existsSync(p)) shell.showItemInFolder(p); });
function exportMediaHandler(req, cb) {
  const w = _exportWin;
  if (w && !w.isDestroyed() && req.frame && req.frame === w.webContents.mainFrame) cb(req.audioRequested ? { video: req.frame, audio: req.frame } : { video: req.frame });   // v0.1.252 소리는 창 안 믹서에서 따로
  else { try { cb({}); } catch (_) {} }
}
// 💾 v0.1.251 팟지 영상 파일(사장님: 저장본 = 방장 화면과 같게 · 「기록」에서 진행 막대로 받게 · 다시 만드는 게 오래 걸림)
//   만들기 = 화면에 띄울 때와 같은 runShow(팟지 → 숨은 영웅 · 음악 이어짐)를 화면 밖 창에서 그대로 녹화 · 배치 = 이 PC 팟지 창 크기(refW)를 1280×720으로 키운 것(zoomFactor) · 60장
//   ① 방장 PC = 팟지가 다 나온 뒤 뒤에서 한 번 만들어 GitHub에 올림(bakeFinal → 경기 기록 potg.final) · 게임이 시작되면 그만둠
//   ② 「기록」 탭 「영상 저장」 = 완성본이 있으면 받기(받는 중 n%) · 방장 PC가 만드는 중이면 기다림 · 없으면 이 PC에서 만들기(만드는 중 n%)
const potgEst = c => 3.2 + Math.max(0, (c.clipTo || 0) - (c.clipFrom || 0)) * 1.25 + 3 + (c.hero ? 2.4 + Math.max(0, (c.hero.clipTo || 0) - (c.hero.clipFrom || 0)) * 1.25 + 3 : 0) + 1;   // 대략 걸리는 초(진행 막대용)
let _exportProg = null;
ipcMain.on('potg-export-tick', (e, sec) => { if (_exportWin && !_exportWin.isDestroyed() && e.sender === _exportWin.webContents && _exportProg) _exportProg(Number(sec) || 0); });
async function makeFinal(card, onProg) {   // → {ok, buf, ext, w} · 하나씩만
  if (_exportWin && !_exportWin.isDestroyed()) return { ok: false, busy: true };
  const refW = 960, zoom = 1280 / refW, est = potgEst(card);   // v0.1.311 화면 재생 배치 = 늘 960×540(potgPlace play)
  const w = _exportWin = new BrowserWindow({ width: 1280, height: 720, show: false, frame: false, skipTaskbar: true, backgroundColor: '#000000',
    webPreferences: { offscreen: true, preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, zoomFactor: zoom } });
  _exportProg = sec => { try { onProg && onProg(Math.min(0.99, sec / est)); } catch (_) {} };
  try {
    w.webContents.setAudioMuted(true);   // 스피커로는 안 나감(녹음은 됨)
    w.webContents.setFrameRate(60);
    await w.loadFile(path.join(__dirname, 'potg', 'potg.html'), { query: { export: '1' } });
    w.webContents.setZoomFactor(zoom);   // 글자·킬 피드 비율 = 팟지 창과 같게(창 폭 refW로 배치한 것을 1280으로 키움)
    const out = await w.webContents.executeJavaScript(`window.__exportGo(${JSON.stringify({ card })})`, true);   // true = 사용자 동작으로 쳐 줌(녹화 시작 허락)
    if (out && out.mix) console.log('[potg] 저장 소리 믹서', out.mix);
    if (!out || !out.ok || !out.data) return { ok: false, err: (out && out.err) || '녹화 실패' };
    let buf = Buffer.from(out.data); const mp4 = out.mime === 'video/mp4';
    if (mp4) { try { require('./mp4fix').fixAnnexB(buf); } catch (e) { console.log('[potg] mp4 바로잡기 실패', e && e.message); } }   // 크롬 mp4 프레임 구분 방식을 mp4 규칙대로
    if (mp4) { try { const fl = require('./mp4flat').flatten(buf); if (fl.changed) buf = fl.buf; } catch (e) { console.log('[potg] 일반 mp4로 바꾸기 실패', e && e.message); } }   // 🎞️ v0.1.249 목차 앞 일반 mp4
    console.log('[potg] 영상 파일 만듦', (buf.length / 1048576).toFixed(1) + 'MB', mp4 ? 'mp4' : 'webm', 'refW', refW);
    return { ok: true, buf, ext: mp4 ? 'mp4' : 'webm', w: refW };
  } catch (e) { return { ok: false, err: String(e && e.message || e).slice(0, 80) }; }
  finally { try { w.destroy(); } catch (_) {} _exportWin = null; _exportProg = null; }
}
if (!app.isPackaged) global.__potgDev = { makeFinal, dialog, save: (p, b) => fs.writeFileSync(p, b), getFinal: (meta, on) => potg.getFinal(meta, on), rec: (day, kind, gid) => getJson(`${FIREBASE_DB}/${CT}/days/${day}/${kind}/${gid}.json`) };   // 🧪 개발용(배포본엔 없음)
const finalKey = (day, gid) => `${day}:${gid}`;
function filePush(key, x) { try { if (leftWin && !leftWin.isDestroyed()) leftWin.webContents.send('potg-file-prog', Object.assign({ key }, x)); } catch (_) {} }
const _bake = {};   // 방장 PC가 만드는 중인 완성본 {key: {p, go, started}}
function bakeFinal(card, recPath, day) {   // 방장 PC: 팟지가 다 나온 뒤 뒤에서 한 번 만들어 올림
  if (!card || card.none || card.skipped || card.final || !(card.clip || card.hero) || !potg) return;
  const key = finalKey(day, card.gameId); if (_bake[key]) return;
  const job = _bake[key] = { started: false };
  const wait = Math.max(0, (card.showAt || Date.now()) - Date.now()) + (potgEst(card) + 6) * 1000;   // 방장 화면의 팟지가 끝날 때까지
  job.p = (async () => {
    await Promise.race([new Promise(r => setTimeout(r, wait)), new Promise(r => { job.go = r; })]);
    if (inGame || replayBusy) { console.log('[potg] 완성본 만들기 건너뜀(게임·녹화 중)'); return null; }
    job.started = true;
    const r = await makeFinal(card, f => filePush(key, { pct: Math.round(f * 100), stage: 'make' }));
    if (!r.ok) { console.log('[potg] 완성본 못 만듦', r.err || (r.busy ? '다른 영상 만드는 중' : '')); return null; }
    if (r.ext === 'mp4') {
      const meta = await potg.uploadFinal(card.gameId + 'v', r.buf, 'video/mp4', !!card.keep).catch(() => null);
      if (meta) { meta.w = r.w; card.final = meta; await fbUpdate(`${recPath}/potg`, { final: meta }).catch(() => {}); console.log('[potg] 완성본 올림', (r.buf.length / 1048576).toFixed(1) + 'MB'); }
    }
    return r;
  })().catch(e => { console.log('[potg] 완성본 오류', e && e.message); return null; }).finally(() => { setTimeout(() => { if (_bake[key] === job) delete _bake[key]; }, 120000); });
}
const _files = {};
ipcMain.handle('potg-file', async (_e, { card, day, key: uiKey }) => {   // 「기록」 탭 「영상 저장」
  if (!card || card.none || !potg) return { ok: false, err: '팟지가 없는 판입니다' };
  day = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day : (card.clip && card.clip.day) || dayKey();
  if (!card.gameId) card.gameId = (card.clip && card.clip.gameId) || '';
  const key = finalKey(day, card.gameId), pk = typeof uiKey === 'string' && uiKey ? uiKey : key;   // pk = 화면이 쓰는 열쇠(진행 표시)
  if (_files[key]) return { ok: false, busy: true };
  const safe = String(card.name || '팟지').replace(/[\\/:*?"<>|]/g, '_');
  const r = await dialog.showSaveDialog(leftWin && !leftWin.isDestroyed() ? leftWin : undefined, { title: '팟지 영상 저장', defaultPath: path.join(app.getPath('videos'), `투데이내전_팟지_${day}_${safe}.mp4`), filters: [{ name: 'MP4 영상', extensions: ['mp4'] }] });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  _files[key] = true;
  try {
    let buf = null, ext = 'mp4';
    // ① 방장 PC가 만들어 올린 완성본(기록이 늦게 왔을 수 있어 서버에서 한 번 더 봄)
    let fin = card.final;
    if (!fin) { try { fin = await getJson(`${FIREBASE_DB}/${CT}/days/${day}/${card.normal ? 'normals' : 'matches'}/${card.gameId}/potg/final.json`); } catch (_) {} }
    if (fin && fin.gh) { filePush(pk, { pct: 0, stage: 'down' }); buf = await potg.getFinal(fin, f => filePush(pk, { pct: Math.round(f * 100), stage: 'down' })).catch(() => null); }
    // ② 이 PC(방장)가 지금 만드는 중이거나 만들 차례면 그걸 씀
    if (!buf && _bake[key]) { if (_bake[key].go) _bake[key].go(); filePush(pk, { pct: 0, stage: 'make' }); const x = await _bake[key].p; if (x && x.ok) { buf = x.buf; ext = x.ext; } }
    // ③ 이 PC에서 만들기
    if (!buf) {
      filePush(pk, { pct: 0, stage: 'make' });
      const m = await makeFinal(card, f => filePush(pk, { pct: Math.round(f * 100), stage: 'make' }));
      if (m.busy) return { ok: false, busy: true };
      if (!m.ok) { console.log('[potg] 영상 파일 실패', m.err); return { ok: false, err: '영상을 만들지 못했습니다' }; }
      buf = m.buf; ext = m.ext;
    }
    let file = r.filePath; if (path.extname(file).toLowerCase() !== '.' + ext) file = file.replace(/\.[^.\\/]*$/, '') + '.' + ext;
    fs.writeFileSync(file, buf); _savedPaths.add(file);
    console.log('[potg] 영상 저장', file, (buf.length / 1048576).toFixed(1) + 'MB');
    return { ok: true, path: file };
  } catch (e) { console.log('[potg] 영상 저장 오류', e && e.message); return { ok: false, err: '저장하지 못했습니다' }; }
  finally { delete _files[key]; }
});
ipcMain.on('potg-to-record', (_e, arg) => {   // 팟지 끝 화면 「영상 저장 ›」 → 오른쪽 창 「기록」의 그 판
  try { showMainPanel(); } catch (_) {}
  try { if (leftWin && !leftWin.isDestroyed()) leftWin.webContents.send('open-record', arg || {}); } catch (_) {}
});
ipcMain.on('potg-close', () => { if (_potgMode === 'wait' && potgWaitRaw) _waitClosed = potgWaitRaw.gameId; closePotg(); });   // ⏳ 기다림 화면을 닫으면 그 판엔 다시 안 띄움
ipcMain.on('potg-guess', (_e, i) => {   // 🔮 팟지 예측 한 표(바꿀 수 있음)
  const W = potgWaitRaw, me = config.myName;
  if (!W || !me || !Array.isArray(W.cands) || !Number.isInteger(i) || i < 0 || i >= W.cands.length) return;
  if (W.vote && (W.vote.done || Date.now() > (W.vote.until || 0) + 1500)) return;   // 🗳️ 마감된 투표
  W.guess = Object.assign({}, W.guess, { [fbKeyOf(me)]: { i, name: me, at: Date.now() } });   // 내 화면 먼저
  openPotgWait(W).catch(() => {});
  fbSet(`${RP()}/potgWait/guess/${fbKeyOf(me)}`, { i, name: me, at: Date.now() }).catch(() => {});
});
ipcMain.on('potg-open', (_e, card) => { if (card && !card.none) openPotg(card, true); });   // 「오늘」 탭 일반 판 「팟지」
ipcMain.on('potg-replay', () => { const P = sessionData && sessionData.potg; if (P && !P.none) openPotg(P, true); });   // 결과 화면 「팟지 다시 보기」
ipcMain.handle('rec-state', () => recState);   // 📼 기록 저장 진행 상태   // 👤 개인 내전 프로필
ipcMain.on('open-profile', (_e, arg) => {   // 왼쪽 대기실에서 이름 누름 → 오른쪽 창 프로필 탭
  try { showMainPanel(); } catch (_) {}
  if (leftWin && !leftWin.isDestroyed()) leftWin.webContents.send('open-profile', arg);
});

// 🎟️ v0.1.307 초대장 링크(홈페이지 join.html?c=코드 → 「투데이 내전 열기」 = today-naejeon://join?c=코드)
//   윈도우에 today-naejeon:// 주소를 이 앱으로 등록(설치 프로그램 package.json build.protocols + 켤 때 setAsDefaultProtocolClient = 예전 설치본도)
//   처음 켤 때 인자 · 이미 켜져 있으면 second-instance 인자로 옴 → 창이 다 뜬 뒤(약관 동의 뒤) communityJoin(코드)
//   = 다른 서버 코드면 그 서버로 다시 켬(코드는 기억 → 롤 로그인 때 묶음) · 지금 서버면 바로 기억/묶음 · 결과는 보이는 창(홈 또는 오른쪽 창)에 알림
const JOIN_SCHEME = 'today-naejeon';
let _bootReady = false, _joinQ = null;
const joinCodeOf = argv => { for (const a of argv || []) { const m = String(a).match(/^today-naejeon:\/\/join\/?\?(?:.*&)?c=([A-Za-z0-9-]{4,16})/i); if (m) return m[1].toUpperCase().replace(/[^A-Z0-9]/g, ''); } return null; };
function joinNotify(title, msg) {
  const w = _homeOn && homeWin && !homeWin.isDestroyed() ? homeWin : leftWin && !leftWin.isDestroyed() ? leftWin : null;
  if (w) try { w.webContents.send('join-result', { title, msg }); } catch (_) {}
}
async function joinFromLink(code) {
  if (!code) return;
  if (!_bootReady) { _joinQ = code; return; }
  console.log('[join] 초대장 링크 ·', code.slice(0, 4) + '-…');
  try { showMainPanel(); } catch (_) {}
  const r = await communityJoin(code).catch(e => ({ ok: false, err: e && e.message || '잠깐 문제가 생겼습니다' }));
  if (!r || !r.ok) { joinNotify('초대장', (r && r.err) || '초대장을 열지 못했습니다'); return; }
  const nm = r.community ? r.community.name : BASE_SERVER;
  if (r.restart) joinNotify('초대장', `${nm} 서버로 다시 켜는 중입니다\n\n롤에 로그인하면 입장 코드가 그 계정에 묶입니다.`);
  else if (r.pass) joinNotify('초대장', account ? `${nm} 서버 입장 코드를 이 롤 계정에 묶는 중입니다.\n방 목록 위 칸에서 결과를 볼 수 있습니다.` : `${nm} 서버 입장 코드를 넣었습니다.\n\n롤에 로그인하면 그 계정에 묶입니다.`);
  else joinNotify('초대장', `${nm} 서버에 들어왔습니다.`);
}
// 🎟️ v0.1.388 초대장 페이지(/j/코드)의 다운로드 = 설치 파일 이름에 「-join-코드」 → 설치 프로그램(build/installer.nsh customInstall)이 설정 폴더 join-code.txt에 적음
//   → 처음 켤 때 읽고 지움 · 아직 서버를 안 고른 PC(새로 설치)만 = 그 서버로 바로(다시 켜지 않음 · 「어느 서버로」 카드 없음 · baseUsed false = 투데이 내전 서버 안 보임)
//   서버를 못 읽으면(인터넷 등) 코드를 _joinQ로 넘겨 창이 뜬 뒤 예전 초대장 링크 흐름으로 · 이미 쓰던 PC에 덮어 설치한 경우도 그쪽(서버를 바꾸고 묶을 코드로 기억)
async function joinCodeBoot() {
  const f = path.join(app.getPath('userData'), 'join-code.txt');
  let c = null; try { c = fs.readFileSync(f, 'utf8'); } catch (_) { return; }
  try { fs.unlinkSync(f); } catch (_) {}
  c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (c.length !== 8) return;
  const fresh = config.commAsked == null && !config.deviceId && !config.tutorialSeen && !config.community;
  console.log('[join] 설치 파일 코드 ·', c.slice(0, 4) + '-…', fresh ? '(새로 설치)' : '(쓰던 PC)');
  if (!fresh) { _joinBoot = c; return; }
  const to = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(undefined), ms))]);
  const pid = await to(getJson(`${FIREBASE_DB}/${T}/passIdx/${c}.json`).catch(() => undefined), 8000);
  const info = typeof pid === 'string' && /^[a-z0-9_-]{2,24}$/.test(pid) ? await to(getJson(`${FIREBASE_DB}/${T}/communities/${pid}.json`).catch(() => undefined), 8000) : null;
  config.commAsked = true;
  if (!info || !info.name) { if (pid === undefined || info === undefined) config.baseUsed = false; saveConfig(); _joinBoot = c; return; }   // 인터넷 탓(코드 확인 전) = 링크 흐름이 그 서버로 다시 켜도 투데이 내전 서버는 숨김 · 없는 코드 = 투데이 내전 서버(보임)   // 못 읽음·없는 코드 = 창이 뜬 뒤 링크 흐름(알림으로 이유)
  const next = { id: pid, name: String(info.name).slice(0, 20) }; const db = cdbOk(info.db); if (db) next.db = db;
  config.community = next; config.servers = config.servers && typeof config.servers === 'object' ? config.servers : {}; config.servers[pid] = Object.assign({}, next);
  config.passPend = config.passPend || {}; config.passPend[pid] = { c, d: null };   // 롤 로그인하면 이 계정에 묶음
  config.baseUsed = false; saveConfig();
  console.log(`[join] 처음부터 ${next.name}(${pid}) 서버`);
}
let _joinBoot = null;
// ── 앱 시작 ──────────────────────────────────────────────────────────────
if ((!app.isPackaged || SMOKE) && process.env.TN_USERDATA) app.setPath('userData', process.env.TN_USERDATA);   // 🧪 개발용: 한 PC에서 앱 두 개(방 시험) — 배포본에선 무시 · v0.1.330 시험 모드(TN_SMOKE_OUT)는 배포본도 = 새 설정 폴더로 처음 켠 PC처럼 · 켜져 있는 앱과 안 부딪힘
const _gotLock = app.requestSingleInstanceLock();
if (!_gotLock) { app.quit(); }
else {
  app.on('second-instance', (_e, argv) => { const c = joinCodeOf(argv); if (c) joinFromLink(c); else showMainPanel(); });   // 🎟️ v0.1.307 초대장 링크
  app.whenReady().then(async () => {
    try { imgcache.install(); } catch (e) { console.log('[img] 설치 실패', e && e.message); }   // 🖼️ 창보다 먼저
    try { require('electron').session.defaultSession.setDisplayMediaRequestHandler(exportMediaHandler); } catch (_) {}
    try {   // 🛡️ v0.1.293 권한(마이크·카메라·위치·알림…) = 기본 거절 · 영상 저장 창의 자기 화면 녹화만 허락
      const mine = wc => !!(wc && _exportWin && !_exportWin.isDestroyed() && wc === _exportWin.webContents);
      session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(mine(wc) && (perm === 'media' || perm === 'display-capture')));
      session.defaultSession.setPermissionCheckHandler((wc, perm) => mine(wc) && (perm === 'media' || perm === 'display-capture'));
    } catch (_) {}   // 🎞️ v0.1.212 효과 넣어 저장 = 내보내기 창만 자기 화면 녹화 허락
    { const cp = path.join(app.getPath('userData'), 'today-naejeon-config.json'); config = await loadConfig(cp); CONFIG_PATH = cp; }   // 🔧 다 읽은 뒤에 경로를 정함(읽는 사이 누가 saveConfig를 불러 빈 설정으로 덮어쓰지 않게)
    if (_secPlain) saveConfig();   // 🛡️ 예전 파일의 증표를 암호화해 다시 씀
    await joinCodeBoot().catch(e => console.log('[join] 설치 코드 실패', e && e.message));   // 🎟️ v0.1.388 초대장에서 받은 설치 파일 = 처음부터 그 서버로
    if (config.commAsked == null) { config.commAsked = !!(config.deviceId || config.tutorialSeen); }   // 🏘️ 이미 쓰던 사람 = 기본 커뮤니티 그대로(묻지 않음) · 새로 설치 = 방 목록에서 한 번 물음
    if (config.baseUsed == null) {   // 🖧 v0.1.387 투데이 내전 서버를 쓰던 사람인지(사장님: 큐 입장 코드로 새로 들어온 사람에겐 서버 메뉴에 투데이 내전 서버를 안 보임)
      let old = false; try { const t = fs.statSync(app.getPath('userData')).birthtimeMs; old = t > 0 && t < Date.parse('2026-11-29T00:00:00+09:00'); } catch (_) {}   // 입장 코드(v0.1.299) 전에 깐 PC = 기존 사용자
      config.baseUsed = !config.community || old; saveConfig();
    }
    setCommunity(config.community);
    setTimeout(() => communityRefresh().catch(() => {}), 2500);
    // 🧪 개발용: TN_HIDDEN=1 → 창을 화면에 한 번도 안 띄우고 테스트(CDP로만 조작 · 배포본에선 무시)
    if (!app.isPackaged && process.env.TN_HIDDEN) app.on('browser-window-created', (_e, w) => {
      w.show = w.showInactive = w.focus = w.moveTop = () => {};
      try { w.webContents.setBackgroundThrottling(false); } catch (_) {}
    });
    config.isHost = false;   // 🔒 방장은 실행마다 초기화
    _quiet = process.argv.includes('--autostart') || !!config.quietNext;   // 🖥️ 윈도우 시작 때 자동 실행 = 트레이에만
    if (config.quietNext) { config.quietNext = false; saveConfig(); }
    applyAutoLaunch();
    config.myName = '';      // 👤 이름은 롤 로그인 계정에서만(옛 버전 저장값 무시)
    if (!config.deviceId) { config.deviceId = 'td_' + Math.random().toString(36).slice(2, 11) + Date.now().toString(36); saveConfig(); }
    if (!(await termsGate())) { app._quitting = true; app.quit(); return; }   // 📜 v0.1.303 이용 약관에 동의해야 시작
    if (app.isPackaged) try { app.setAsDefaultProtocolClient(JOIN_SCHEME); } catch (_) {}   // 🎟️ v0.1.307 초대장 링크를 이 앱으로
    _joinQ = joinCodeOf(process.argv) || _joinBoot;   // 🎟️ v0.1.388 설치 파일 코드를 바로 못 쓴 경우도 여기로
    createOverlay();
    createLeftPanel();
    createSlotWin();
    _startTs = Date.now();
    setTimeout(() => { if (_bootWait) floatPanels(); }, 2000);   // 🚪 v0.1.126: 첫 도킹 줄을 기다림(클라 켜져 있으면 처음부터 붙은 채로) · 2초 안에 안 오면 합친 창
    squareAllPanels(); setTimeout(squareAllPanels, 1500);
    makeTray();
    globalShortcut.register(TOGGLE_HOTKEY, toggleOverlay);
    // 🧪 개발용 TN_DOCK_SIM=1: 롤 없이 창 연출 시험 — 진짜 도킹 감시 대신 global.__dockSim으로 클라 위치·롤 단계·게임 중을 흉내(배포본에선 무시)
    const dockSim = !app.isPackaged && process.env.TN_DOCK_SIM;
    if (dockSim) global.__dockSim = { line: queueDockLine, phase: (ph) => onLobbySeat({ phase: ph, seat: null, custom: null }), game: (v) => { global.__simGame = !!v; pollGame(); },
      bounds: () => [overlayWin, leftWin, homeWin].map(w => w && !w.isDestroyed() ? w.getBounds() : null), state: () => ({ _floating, _door, _bootWait, quiet: _quiet, inGame, home: _homeOn ? _homeMode : null, live: _live, guest: _guestOn, acct: !!account, fold: { can: canFold(), L: !!config.foldL, R: !!config.foldR, tabs: Object.keys(_foldTab).filter(k => _foldTab[k]), rect: !!_lastRect, bw: _bootWait, q: _quiet, home: _homeOn, door: _door, fl: _floating } }) };
    pollGame(); pollSession(); if (!dockSim) startDockStream();
    setInterval(pollGame, 2500);
    setInterval(autoLobbyMode, 3000);
    setInterval(() => { try { sendFold(); } catch (_) {} }, 1000);   // ✨ 게임 시작·홈 등으로 상태가 바뀌면 빛 손잡이를 내리고 올림(바뀐 것만)
    setInterval(() => { lolInvTick().catch(() => {}); lolRemakeTick().catch(() => {}); }, 3000);   // 🎮 v0.1.185 방장 롤 초대 받기 · v0.1.188 팀 정해지면 롤 로비 새 다리로   // 🔀 v0.1.82: 대기방을 먼저 감지하고 방장이 나중에 된 경우(앱 재시작·방장 이어받기)도 판단 — 대기방 종류가 바뀐 때만 실제로 바꿈
    runSession = coalesce(pollSession);
    setInterval(runSession, 3000);                       // 화면·방장 일 3초마다(📡 v0.1.63: 데이터는 스트림 사본 — 끊긴 노드만 서버에서 읽음)
    discord = makeDiscord({ pipe: !app.isPackaged && process.env.TN_DISCORD_PIPE ? (i => `\\\\?\\pipe\\${process.env.TN_DISCORD_PIPE}-${i}`) : undefined, log: m => { try { console.log(m); } catch (_) {} }, onUser: (u) => { if (u) _dcLinked = null; dcLink(); broadcastSettings(); dcPresence(); } });   // 🎧 v0.1.130
    setInterval(dcPresence, 3000); setTimeout(dcPresence, 4000);
    setInterval(pushStart, 5000);                        // 🚀 v0.1.227 롤 켜짐/꺼짐 → 「롤 클라이언트 켜기」 버튼
    if (!_quiet && !SMOKE) seatGate();                             // 🚦 자리 있으면 실시간 연결(접속 표시·방 목록·방) · 꽉 찼으면 안내하고 30초마다 다시
    if (!SMOKE) setInterval(liveTick, 3000);                         // 💤 v0.1.246 자동 실행(트레이에만)은 롤을 켜거나 창을 열 때 연결 · 필요 없는 상태 10분 = 연결 쉼
    if (!SMOKE) { setTimeout(flagsLoad, 3000); setInterval(flagsLoad, 5 * 60e3); }   // 🛑 v0.1.330 원격 끄기
    if (!SMOKE) setupAutoUpdate(); else smokeRun();   // 🧪 시험 모드 = 업데이트 안 함 · 화면 시험 뒤 꺼짐
    setTimeout(() => { _bootReady = true; if (_joinQ) { const c = _joinQ; _joinQ = null; joinFromLink(c); } }, 2500);   // 🎟️ 창이 다 뜬 뒤 초대장 링크
    replayRec = makeReplayRec(Object.assign(makeReplayRec.defaults(), {   // 🎬 방장 PC가 팟지 장면을 리플레이로 녹화
      lcuRaw: bridge.lcuRaw, lolDir: bridge.lolDir, outDir: path.join(app.getPath('userData'), 'replay-rec'),
      kill: (pid) => new Promise(r => require('child_process').execFile('taskkill', pid ? ['/PID', String(pid), '/F'] : ['/IM', 'League of Legends.exe', '/F'], () => r())),   // v0.1.80: 리플레이 프로세스 번호만(실제 게임까지 끄던 것)
      log: (m) => { _recLog.push(`${new Date().toTimeString().slice(0, 8)} ${m}`); try { onRecLog(m); } catch (_) {} try { console.log(m); } catch (_) {} },
      restoreFile: path.join(app.getPath('userData'), 'replay-cfg-restore.json'),
      borderlessFile: path.join(app.getPath('userData'), 'ingame-cfg-restore.json'),
      hideWindow: process.platform === 'win32' ? hideReplayWindow : null,
      muteAudio: process.platform === 'win32' ? gameAudioMute : null,   // 🔇 v0.1.92
    }));
    try { replayRec.restorePending(); } catch (_) {}   // 지난번에 녹화하다 앱이 꺼졌으면 game.cfg 창 설정 되돌림
    // 🧹 v0.1.207 녹화 임시 폴더(userData/replay-rec) 정리 — 올린 뒤 지우기가 실패하거나(롤이 파일을 잡고 있는 순간) 건너뛴 판 파일이 남아 쌓였음(이 PC 33개 387MB)
    //   앱이 녹화용으로만 쓰는 폴더 · 녹화 중이 아닐 때 · 6시간 지난 영상 파일만 · 켤 때 + 30분마다
    const pruneRec = () => { if (replayBusy) return; const dir = path.join(app.getPath('userData'), 'replay-rec'); let n = 0;
      try { for (const f of fs.readdirSync(dir)) { if (!/\.(webm|mp4)$/i.test(f)) continue; const p = path.join(dir, f); try { if (Date.now() - fs.statSync(p).mtimeMs > 6 * 3600e3) { fs.unlinkSync(p); n++; } } catch (_) {} } } catch (_) {}
      if (n) console.log('[replay] 지난 녹화 파일 정리', n); };
    setTimeout(pruneRec, 30000); setInterval(pruneRec, 30 * 60e3);
    setTimeout(() => { if (!inGame && lobbyPhase !== 'ChampSelect') borderlessOff(); }, 15000);   // 🖥️ 옛 증강 순위가 바꿔 둔 화면 모드가 남아 있으면 원래대로(롤이 게임 중이면 기다림)
    if (config.augRank) { delete config.augRank; saveConfig(); }   // v0.1.246 증강 순위 없앰
    rating = makeRating({ userData: app.getPath('userData'), log: m => { try { console.log(m); } catch (_) {} },
      lcuGet: async p => { const r = await bridge.lcuRaw('GET', p); return r && r.status >= 200 && r.status < 300 ? r.data : null; } });
    setInterval(() => ratingUpdate(false), 30 * 60e3);
    potg = makePotg({ T, FIREBASE_DB, fbSet, fbDelete, getJson, getToken: fbToken, dayKey, normName, userData: app.getPath('userData'), getPlayers: () => latestPlayers, log: (m) => { try { console.log(m); } catch (_) {} } });
    setTimeout(() => { if (_live) potg.cleanup().catch(() => {}); }, 8000); setInterval(() => { if (_live) potg.cleanup().catch(() => {}); }, 30 * 60 * 1000);   // 🎬 3일 지난 영상·수집 지우기
    if (!SMOKE) bridge.start({ liveExtra: srLiveExtra, getToken: fbToken, route: p => onC(p) ? { base: CDB.url, tok: () => cAuth.token() } : null, getOperatorName: () => config.myName || null, isHost: () => !!config.isHost, appVer: app.getVersion(), onAccount: setAccount, onEog: onBridgeEog, onLobbySeat, onChampSelect, onNormal: (e) => recordNormal(e).catch(err => console.log('[normal] 오류', err && err.message)), fakeLcu: (!app.isPackaged && process.env.TN_FAKE_LCU) || null, log: (m) => { try { console.log(m); } catch (_) {} } });
    // 🧪 개발용: 롤 없이 테스트 — TN_FAKE_ACCOUNT="이름#태그" (배포본에선 안 씀) · TN_FAKE_DELAY=ms(기본 1500 · 50이면 창 로딩 도중 계정이 잡히는 경우 재현)
    if (!app.isPackaged && process.env.TN_FAKE_ACCOUNT) { const [g, t] = process.env.TN_FAKE_ACCOUNT.split('#'); setTimeout(() => setAccount({ puuid: 'fake-' + g, gameName: g, tagLine: t || 'KR1', iconId: 29 }), +(process.env.TN_FAKE_DELAY || 1500)); }
  });
}

// 🔄 자동 업데이트 — GitHub Releases(SOHADA2/today-naejeon)
// v0.1.39: 업데이트 알림 = 오른쪽 아래 따로 뜨는 창(게임 중에도 튀어나옴) 대신 왼쪽·오른쪽 창 안에(머리 아래 알림 줄 + ⚙ 점 + 설정의 버전 칸)
const upd = { state: 'idle', version: null, pct: 0 };   // idle·checking·downloading·ready·latest·error·dev
const updView = () => Object.assign({ cur: app.getVersion() }, upd);
function setUpd(p) {
  if (upd.state === 'updated' && !p.force && (p.state === 'latest' || p.state === 'checking')) return;   // ✅ 「업데이트됐습니다」 몇 초는 확인 결과로 덮지 않음
  delete p.force; Object.assign(upd, p); broadcast('update', updView());
}
function checkUpdate() {
  if (!app.isPackaged) { setUpd({ state: 'dev' }); return; }
  if (upd.state === 'downloading' || upd.state === 'ready') return;
  setUpd({ state: 'checking' });
  autoUpdater.checkForUpdates().catch(() => setUpd({ state: 'error' }));
}
// 🔄 업데이트 바로 설치(v0.1.56) — 팀원이 알림 줄을 못 찾아 옛 버전으로 남던 것(사장님)
//   _wantInstall = 켠 직후 받음 → 게임·녹화 중이 아닐 때 바로 재시작 설치 (방장 「업데이트 시키기」는 v0.1.62에서 뺌 — 옛 버전은 본인 대기실에 안내 줄)
//   게임 중이면 게임 끝나고 1분 30초 뒤(정산 수집 올린 뒤), 녹화 중이면 녹화 끝난 뒤 다시 시도
let _wantInstall = false;
function tryInstallUpdate() {
  if (!_wantInstall || upd.state !== 'ready' || inGame || replayBusy || !app.isPackaged) return;
  installUpdateNow();
}
// 🔄 v0.1.143 설치 = 언제나 조용히(사장님: 설치할 때 톤앤매너 안 맞는 창 — 「지금 업데이트」는 설치 프로그램 기본 창이 떴음) + 다시 켜기
//   창이 없는 몇 초 동안 모르고 다시 켜지 않게 우리 창 머리 아래 금색 줄 「설치 중」을 1.2초 보여 주고 끔 · 다시 켜지면 「v… 로 업데이트됐습니다」(config.lastVer)
let _installing = false, _updRestart = false;
function installUpdateNow() {
  if (_installing) return; _installing = true;
  setUpd({ state: 'installing' });
  _updRestart = true;
  if (_quiet) { config.quietNext = true; saveConfig(); }   // 🖥️ 조용히 켜진 채 업데이트 → 다시 켜져도 조용히   // 👑 v0.1.151 업데이트로 다시 켜짐 → 방장 자리를 비우지 않고 잠깐 맡아 둠(before-quit)
  setTimeout(() => { app._quitting = true; try { autoUpdater.quitAndInstall(true, true); } catch (_) { app.quit(); } }, 1200);
}
function setupAutoUpdate() {
  { const was = config.lastVer, now = app.getVersion();   // ✅ 방금 업데이트됨 → 몇 초 알림 줄
    if (was !== now) { config.lastVer = now; saveConfig(); if (was) { setTimeout(() => { if (upd.state === 'idle' || upd.state === 'latest' || upd.state === 'checking') setUpd({ state: 'updated', from: was }); }, 2500); setTimeout(() => { if (upd.state === 'updated') setUpd({ state: 'latest', from: null, force: true }); }, 11000); } } }
  if (!app.isPackaged) { upd.state = 'dev'; return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => setUpd({ state: 'downloading', version: info && info.version, pct: 0 }));
  autoUpdater.on('download-progress', (p) => { const pct = Math.round((p && p.percent) || 0); if (pct !== upd.pct) setUpd({ pct }); });
  autoUpdater.on('update-not-available', () => setUpd({ state: 'latest' }));
  autoUpdater.on('update-downloaded', (info) => {
    setUpd({ state: 'ready', version: info && info.version, pct: 100 }); refreshTrayMenu(true);
    if (Date.now() - _startTs < 3 * 60000) _wantInstall = true;   // 🔄 켠 지 3분 안에 받음 = 막 켠 참 → 바로 설치하고 다시 켜짐(옛 버전 팀원이 알림을 못 찾던 것 · v0.1.56)
    tryInstallUpdate();
  });
  autoUpdater.on('error', () => { if (upd.state !== 'ready') setUpd({ state: 'error' }); });
  checkUpdate();
  setInterval(checkUpdate, 30 * 60 * 1000);
}
let _cleanedUp = false;
app.on('before-quit', (e) => {
  app._quitting = true;
  if (!inGame) borderlessOff();   // 🖥️ 바꿔 둔 화면 모드 원래대로(게임 중이면 다음 실행 때)
  try { bridge.stop(); } catch (_) {}
  try { if (discord) discord.stop(); } catch (_) {}   // 🎧 디스코드 상태 지움
  try { stopDockStream(); } catch (_) {}
  if (_cleanedUp) return;
  // 접속 표시·방장 자리를 지우고 끝냄(안 지우면 다른 사람이 1분 기다려야 방장을 이어받음) — 최대 3초
  _cleanedUp = true;
  const jobs = [];
  if (_live) jobs.push(fbSet(`${T}/conns/${config.deviceId}`, null));   // 🚦 내 자리 비움
  if (account) jobs.push(fbSet(`${CT}/presence/${account.puuid}`, null));
  if (_liveSent.path) jobs.push(fbSet(_liveSent.path, null));   // 🟢 접속 중 전용 서버 내 칸
  if (account && _dcLinked && !_dcLinked.endsWith(':off')) jobs.push(fbUpdate(`${T}/discord/${account.puuid}`, { on: false, at: Date.now() }));   // 🎧 대기실 디스코드 표시 내림
  if (_guestOn) jobs.push(fbSet(`${CT}/presence/g_${config.deviceId}`, null));   // 👤 게스트 표시
  if (account && room) jobs.push(fbSet(`${RP()}/members/${account.puuid}`, null));   // 📦 방 사람 칸
  if (account) jobs.push(fbSet(`${RP()}/lobby/join/${account.puuid}`, null));
  // 🚪 v0.1.271 그냥 끌 때(업데이트 재시작 아님) = 방 목록을 바로 고침 — 혼자였으면 방을 닫고(목록 → 방 데이터 순) · 아니면 인원·이름에서 나를 뺌
  //   업데이트 재시작은 그대로 둠(방 90초 · 방장 2분 맡아 둠 → 다시 켜지면 같은 방으로 · roomRejoin)
  if (account && room && !_updRestart) {
    jobs.push(fbSet(`${RP()}/lobby/order/${account.puuid}`, null));   // 🪑 그냥 끄면 자리 순서도 비움(업데이트 재시작은 그대로 = 다시 켜지면 같은 자리)
    const id = room.id, rest = roomMembers(id).filter(m => m.key !== account.puuid), mem = rest.map(m => m.name);
    const later = f => new Promise(r => setTimeout(r, 800)).then(f);   // 이미 나간 「방 살아 있음」 쓰기가 먼저 닿게(roomLeave와 같은 이유)
    if (!rest.length && !String(id).startsWith(TM_PRE)) jobs.push(later(() => fbSet(`${CT}/roomList/${id}`, null)).then(w => w && w.ok ? fbSet(`${CT}/rooms/${id}`, null) : null));   // 🏟️ 대회 경기 방은 지우지 않음(운영진이 닫음 · 규칙도 막음) → 아래에서 인원만 0으로
    else jobs.push(later(() => fbUpdate(`${CT}/roomList/${id}`, { n: mem.length, mem: mem.slice(0, 10).join('\n').slice(0, 400) })));
  }
  // 👑 v0.1.151 업데이트 재시작이면 방장 자리를 비우지 않고 2분 맡아 둠(at = 지금 + 1분 → 살아있음 판정 2분) — 다시 켜지면 onHostRec가 그대로 방장으로 되돌림(받는 사람 없음)
  //   2분 안에 못 돌아오면 그때 남은 사람이 자동으로 이어받고 안내 줄을 봄 · 그냥 끌 때는 예전처럼 비워서 바로 이어받게
  if (config.isHost) jobs.push(fbCas(`${RP()}/host`, cur => cur && account && cur.puuid === account.puuid
    ? { value: _updRestart ? { puuid: cur.puuid, name: cur.name, at: Date.now() + 60000, upd: true } : null } : { err: 'not mine' }));
  if (!jobs.length) return;
  if (room && !_updRestart) room = null;   // 🚪 v0.1.271 끄는 3초 동안 「방 살아 있음」이 방 목록을 다시 쓰지 않게(업데이트 재시작은 그대로 · lastRoom은 남겨 다음에 켜면 그 방으로)
  e.preventDefault();
  Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 3000))]).then(() => app.quit());
});
app.on('window-all-closed', () => { /* 트레이 상주 */ });
// 🛡️ v0.1.293 보안 점검: 우리 창은 처음 띄운 화면 파일에서 다른 주소로 못 감 · 새 창 못 엶 · webview 못 붙임
//   (화면에 남이 넣은 링크·meta refresh가 끼어도 창이 바깥 사이트로 넘어가 window.api를 쥐는 일이 없게 · 바깥 링크는 메인 프로세스가 정해 둔 주소만 기본 브라우저로)
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-navigate', e => e.preventDefault());
  wc.on('will-redirect', e => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-attach-webview', e => e.preventDefault());
});
app.on('will-quit', () => { globalShortcut.unregisterAll(); try { cpingHookStop(); } catch (_) {} });
