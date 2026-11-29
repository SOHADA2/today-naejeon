// 🛂 가입 승인 규칙 시험(v0.1.298 · 🎟️ 입장 코드 v0.1.299 · tools/rules-community.cjs의 today/c/{서버}/gate · members · passes + 방 만들기·들어가기 조건)
//   사용(리포 루트): node tools/rules-gate-test.cjs   · 롤 클라이언트가 켜져 있어야 롤 계정 시험(R)까지 · 없으면 익명(N)만
//   준비·정리 = 관리자(gapi) · 시험 서버 칸 = today/c/rt_g(기본 서버) · 끝나면 다 지움 · ⚠️ 규칙을 서버에 적용한 뒤에 돌릴 것
const fs = require('fs'), https = require('https'), path = require('path'), { execFileSync } = require('child_process');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const KEY = (MAIN.match(/FIREBASE_API_KEY = '([^']+)'/) || [])[1], PX = process.env.TN_CLIP_PROXY || (MAIN.match(/RIOT_AUTH_URL = [^']*'(https:[^']+)'/) || [])[1];
const DB = (MAIN.match(/FIREBASE_DB = '([^']+)'/) || [])[1];
const admin = (m, p, body) => execFileSync('node', [path.join(__dirname, 'gapi.cjs'), m, `${DB}/${p}.json`].concat(body !== undefined ? [JSON.stringify(body)] : [])).toString().trim();
const post = (u, b, h) => fetch(u, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h || {}), body: JSON.stringify(b) }).then(r => r.json().catch(() => null));
const C = 'today/c/rt_g', OTHER = '00000000-0000-4000-8000-0000000000bb';
let pass = 0, fail = 0;
async function riot() {   // 롤 계정 로그인 표식(롤이 켜져 있을 때만)
  const LF = ['D:/Riot Games/League of Legends/lockfile', 'C:/Riot Games/League of Legends/lockfile'].find(p => fs.existsSync(p)); if (!LF) return null;
  const [, , port, pw] = fs.readFileSync(LF, 'utf8').split(':');
  const lcu = p => new Promise(ok => https.get({ host: '127.0.0.1', port, path: p, rejectUnauthorized: false, timeout: 3000, headers: { Authorization: 'Basic ' + Buffer.from('riot:' + pw).toString('base64') } }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { ok(JSON.parse(d)); } catch (_) { ok(null); } }); }).on('error', () => ok(null)));
  const me = await lcu('/lol-summoner/v1/current-summoner'), ent = await lcu('/entitlements/v1/token');
  if (!me || !me.puuid || !ent || !ent.accessToken) return null;
  const ct = await post(PX + '/riot-auth', { token: ent.accessToken }, { 'x-tn-app': 'today-naejeon' });
  const rs = ct && ct.token ? await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${KEY}`, { token: ct.token, returnSecureToken: true }) : null;
  return rs && rs.idToken ? { tok: rs.idToken, A: me.puuid, name: me.gameName } : null;
}
(async () => {
  const NT = (await post(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { returnSecureToken: true }) || {}).idToken;
  const NU = JSON.parse(Buffer.from(NT.split('.')[1], 'base64url')).user_id;
  const R = await riot();
  console.log(`익명 uid ${NU.slice(0, 6)}… · ${R ? '롤 계정 ' + R.name : '롤 꺼짐 — 익명 시험만'}\n`);
  const req = async (tok, method, p, body) => (await fetch(`${DB}/${p}.json?auth=${tok}`, { method, body: body === undefined ? undefined : JSON.stringify(body) })).status;
  const t = async (who, name, want, method, p, body) => {
    if (who === 'R' && !R) return;
    const s = await req(who === 'R' ? R.tok : NT, method, p, body), ok = want === 'ok' ? s === 200 : s === 401 || s === 403;
    ok ? pass++ : fail++; console.log(ok ? '✅' : '❌', want === 'ok' ? '허용' : '차단', who, name, s);
  };
  const now = Date.now(), A = R ? R.A : 'none';
  const room = (nm) => ({ name: nm, priv: false, host: '시험', at: now, seen: now, by: '시험' });
  try {
    admin('PUT', 'today/communities/rt_g', { name: '시험서버', at: now, by: '시험' });
    admin('PUT', `${C}/gate`, { on: true, at: now, by: '시험' });
    admin('PUT', `${C}/roomList/rt_x`, room('남의방'));
    admin('PUT', `${C}/rooms/rt_x/uids/${OTHER}`, OTHER);
    admin('PUT', `${C}/members/${OTHER}`, { st: 'ok', n: '남#KR1', at: now });

    console.log('— 게스트(익명)');
    await t('N', '승인 켜짐 읽기', 'ok', 'GET', `${C}/gate`);
    await t('N', '승인 켜고 끄기', 'deny', 'PUT', `${C}/gate`, { on: false, at: now });
    await t('N', '회원 목록 읽기', 'deny', 'GET', `${C}/members`);
    await t('N', '남의 신청 읽기', 'deny', 'GET', `${C}/members/${OTHER}`);
    await t('N', '익명으로 신청', 'deny', 'PUT', `${C}/members/${NU}`, { st: 'wait', at: now });

    console.log('— 입장 코드 → 서버 찾기(기본 서버 passIdx)');
    await t('N', '코드 → 서버 칸 새로 쓰기', 'ok', 'PUT', 'today/passIdx/RTIDX001', 'rt_g');
    await t('N', '한 칸 읽기', 'ok', 'GET', 'today/passIdx/RTIDX001');
    await t('N', '목록 읽기 못 함', 'deny', 'GET', 'today/passIdx');
    await t('N', '남의 코드를 다른 서버로 덮어쓰기 못 함', 'deny', 'PUT', 'today/passIdx/RTIDX001', 'queue');
    await t('N', '지우기 못 함(주인 운영자만)', 'deny', 'DELETE', 'today/passIdx/RTIDX001');
    await t('N', '없는 서버로 못 씀', 'deny', 'PUT', 'today/passIdx/RTIDX002', 'rt_nope');
    await t('N', '코드 모양이 아니면 못 씀', 'deny', 'PUT', 'today/passIdx/short', 'rt_g');
    console.log('— 롤 계정 · 신청');
    await t('R', '승인 켜고 끄기 못 함', 'deny', 'PUT', `${C}/gate`, { on: false, at: now });
    await t('R', '회원 목록 읽기 못 함', 'deny', 'GET', `${C}/members`);
    await t('R', '남의 신청 읽기 못 함', 'deny', 'GET', `${C}/members/${OTHER}`);
    await t('R', '남 이름으로 신청 못 함', 'deny', 'PUT', `${C}/members/${OTHER}x`, { st: 'wait', at: now });
    await t('R', '스스로 승인(ok) 못 함', 'deny', 'PUT', `${C}/members/${A}`, { st: 'ok', at: now });
    await t('R', '승인한 사람 칸 붙여 신청 못 함', 'deny', 'PUT', `${C}/members/${A}`, { st: 'wait', at: now, by: '나' });
    await t('R', '모르는 칸 못 붙임', 'deny', 'PUT', `${C}/members/${A}`, { st: 'wait', at: now, x: 1 });
    await t('R', '신청(wait)', 'ok', 'PUT', `${C}/members/${A}`, { st: 'wait', n: `${R ? R.name : ''}#KR1`, at: now });
    await t('R', '내 신청 읽기', 'ok', 'GET', `${C}/members/${A}`);
    await t('R', '신청을 승인으로 바꾸기 못 함', 'deny', 'PATCH', `${C}/members/${A}`, { st: 'ok' });
    console.log('— 롤 계정 · 승인 전');
    await t('R', '승인 전 방 만들기 못 함', 'deny', 'PUT', `${C}/roomList/rt_r1`, room('내방'));
    await t('R', '승인 전 남의 방 들어가기 못 함', 'deny', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('R', '신청 취소(지우기)', 'ok', 'DELETE', `${C}/members/${A}`);
    await t('R', '다시 신청', 'ok', 'PUT', `${C}/members/${A}`, { st: 'wait', n: 'x#KR1', at: now });
    if (R) admin('PATCH', `${C}/members/${A}`, { st: 'ok', by: '시험', ra: now });
    console.log('— 롤 계정 · 승인 뒤');
    await t('R', '방 만들기', 'ok', 'PUT', `${C}/roomList/rt_r1`, room('내방'));
    await t('R', '남의 방 들어가기', 'ok', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('R', '남의 방 나가기', 'ok', 'DELETE', `${C}/rooms/rt_x/uids/${A}`);
    await t('R', '승인된 뒤 스스로 기록 지우기(내 정보 지우기)', 'ok', 'DELETE', `${C}/members/${A}`);
    console.log('— 입장 코드');
    admin('PATCH', `${C}/passes`, { RTPASS01: { d: 7, at: now, by: '시험' }, RTPASS02: { d: 0, at: now, by: '시험' }, RTPASS03: { d: 3, at: now, by: '시험' } });
    const use = (code, m, extra) => Object.assign({ [`members/${A}`]: m, [`passes/${code}/u`]: A, [`passes/${code}/ua`]: now }, extra || {});
    const okRec = (code, exp) => Object.assign({ st: 'ok', n: 'x#KR1', at: now, code }, exp ? { exp } : {});
    await t('N', '코드 한 칸 읽기', 'ok', 'GET', `${C}/passes/RTPASS01`);
    await t('N', '코드 목록 읽기 못 함', 'deny', 'GET', `${C}/passes`);
    await t('N', '익명으로 코드 쓰기 못 함', 'deny', 'PATCH', C, { [`members/${NU}`]: { st: 'ok', at: now, code: 'RTPASS01', exp: now }, [`passes/RTPASS01/u`]: NU });
    await t('R', '코드 만들기 못 함', 'deny', 'PUT', `${C}/passes/RTHACK01`, { d: 365, at: now });
    await t('R', '기간을 늘려서 못 씀(7일 코드에 30일)', 'deny', 'PATCH', C, use('RTPASS01', okRec('RTPASS01', now + 30 * 86400000)));
    await t('R', '코드에 「쓴 사람」 안 적고 승인만 못 함', 'deny', 'PUT', `${C}/members/${A}`, okRec('RTPASS01', now + 7 * 86400000));
    await t('R', '「쓴 사람」만 적기 못 함', 'deny', 'PUT', `${C}/passes/RTPASS01/u`, A);
    await t('R', '없는 코드 못 씀', 'deny', 'PATCH', C, use('RTNONE01', okRec('RTNONE01', now + 86400000)));
    await t('R', '7일 코드 쓰기', 'ok', 'PATCH', C, use('RTPASS01', okRec('RTPASS01', now + 7 * 86400000)));
    await t('R', '코드로 승인 뒤 방 들어가기', 'ok', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('R', '나가기', 'ok', 'DELETE', `${C}/rooms/rt_x/uids/${A}`);
    await t('R', '쓴 코드 다시 못 씀', 'deny', 'PATCH', C, use('RTPASS01', okRec('RTPASS01', now + 7 * 86400000)));
    if (R) admin('PATCH', `${C}/members/${A}`, { exp: now - 1000 });
    await t('R', '기간 끝나면 방 들어가기 못 함', 'deny', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('R', '기간 끝나면 방 만들기 못 함', 'deny', 'PUT', `${C}/roomList/rt_r3`, room('내방3'));
    await t('R', '3일 코드를 기간 없이 못 씀', 'deny', 'PATCH', C, use('RTPASS03', okRec('RTPASS03')));
    await t('R', '기간 없는 코드로 다시(끝난 뒤 새 코드)', 'ok', 'PATCH', C, use('RTPASS02', okRec('RTPASS02')));
    await t('R', '기간 없는 코드 뒤 방 들어가기', 'ok', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('R', '나가기', 'ok', 'DELETE', `${C}/rooms/rt_x/uids/${A}`);
    if (R) admin('PUT', `${C}/members/${A}`, { st: 'no', n: 'x#KR1', at: now, by: '시험', ra: now });
    console.log('— 롤 계정 · 거절');
    await t('R', '거절 뒤 남의 방 들어가기 못 함', 'deny', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('R', '거절 뒤 방 만들기 못 함', 'deny', 'PUT', `${C}/roomList/rt_r2`, room('내방2'));
    await t('R', '거절 기록 스스로 지우기 못 함', 'deny', 'DELETE', `${C}/members/${A}`);
    await t('R', '거절을 다시 신청으로 못 바꿈', 'deny', 'PUT', `${C}/members/${A}`, { st: 'wait', at: now });
    await t('R', '거절되면 남은 코드도 못 씀', 'deny', 'PATCH', C, { [`members/${A}`]: { st: 'ok', n: 'x#KR1', at: now, code: 'RTPASS03', exp: now + 3 * 86400000 }, [`passes/RTPASS03/u`]: A, [`passes/RTPASS03/ua`]: now });
    await t('R', '나가기(지우기)는 늘 됨', 'ok', 'DELETE', `${C}/rooms/rt_x/uids/${A}`);
    admin('PUT', `${C}/gate`, { on: false, at: now, by: '시험' });
    console.log('— 승인 꺼짐');
    await t('R', '꺼지면 거절된 사람도 들어감', 'ok', 'PUT', `${C}/rooms/rt_x/uids/${A}`, A);
    await t('N', '꺼져도 게스트는 신청 못 함', 'deny', 'PUT', `${C}/members/${NU}`, { st: 'wait', at: now });
  } finally {
    try { admin('DELETE', C); admin('DELETE', 'today/communities/rt_g'); admin('DELETE', 'today/passIdx/RTIDX001'); admin('DELETE', 'today/passIdx/RTIDX002'); } catch (e) { console.log('⚠️ 정리 실패', e.message); }
    const left = admin('GET', C);
    console.log(`\n가입 승인 규칙 시험 · 통과 ${pass} · 실패 ${fail}${R ? '' : ' (롤 꺼짐 = 익명만)'} · 시험 칸 정리 ${left === 'null' || /null$/.test(left) ? '됨' : '확인 필요 ' + left.slice(0, 80)}`);
    process.exit(fail ? 1 : 0);
  }
})();
