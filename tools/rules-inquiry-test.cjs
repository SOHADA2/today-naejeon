// 💬 문의 칸 규칙 시험(v0.1.306 · tools/rules-riot.cjs의 today/inquiries) — 게스트 둘(N1·N2) + 롤 켜져 있으면 롤 계정(R)
//   사용(리포 루트): node tools/rules-inquiry-test.cjs   · 끝나면 시험 문의를 다 지움(관리자 gapi)
const fs = require('fs'), https = require('https'), path = require('path'), { execFileSync } = require('child_process');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const KEY = (MAIN.match(/FIREBASE_API_KEY = '([^']+)'/) || [])[1], PX = process.env.TN_CLIP_PROXY || (MAIN.match(/RIOT_AUTH_URL = [^']*'(https:[^']+)'/) || [])[1];
const DB = (MAIN.match(/FIREBASE_DB = '([^']+)'/) || [])[1];
const admin = (m, p, body) => execFileSync('node', [path.join(__dirname, 'gapi.cjs'), m, `${DB}/${p}.json`].concat(body !== undefined ? [JSON.stringify(body)] : [])).toString().trim();
const post = (u, b, h) => fetch(u, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h || {}), body: JSON.stringify(b) }).then(r => r.json().catch(() => null));
const uidOf = t => JSON.parse(Buffer.from(t.split('.')[1], 'base64url')).user_id;
let pass = 0, fail = 0;
async function riot() {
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
  const signup = async () => (await post(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { returnSecureToken: true }) || {}).idToken;
  const N1 = await signup(), N2 = await signup(), U1 = uidOf(N1), U2 = uidOf(N2), R = await riot();
  console.log(`게스트 ${U1.slice(0, 6)}… · ${U2.slice(0, 6)}… · ${R ? '롤 계정 ' + R.name : '롤 꺼짐'}\n`);
  const req = async (tok, method, p, body) => (await fetch(`${DB}/${p}.json?auth=${tok}`, { method, body: body === undefined ? undefined : JSON.stringify(body) })).status;
  const t = async (tok, name, want, method, p, body) => { if (!tok) return; const s = await req(tok, method, p, body), ok = want === 'ok' ? s === 200 : s === 401 || s === 403; ok ? pass++ : fail++; console.log(ok ? '✅' : '❌', want === 'ok' ? '허용' : '차단', name, s); };
  const now = Date.now(), Q = (o) => Object.assign({ at: now, cat: '문의', text: '시험 문의입니다', st: 'open', app: '0.1.306' }, o || {});
  const I = 'today/inquiries';
  try {
    await t(N1, '게스트가 내 칸에 문의 보내기', 'ok', 'PUT', `${I}/${U1}/rtq1`, Q());
    await t(N1, '내 문의 다시 덮어쓰기 못 함', 'deny', 'PUT', `${I}/${U1}/rtq1`, Q({ text: '바꿈' }));
    await t(N1, '내 문의 지우기 못 함', 'deny', 'DELETE', `${I}/${U1}/rtq1`);
    await t(N1, '답변 칸을 붙여 보내기 못 함', 'deny', 'PUT', `${I}/${U1}/rtq2`, Q({ reply: '셀프 답변' }));
    await t(N1, '처리 끝(done)으로 보내기 못 함', 'deny', 'PUT', `${I}/${U1}/rtq3`, Q({ st: 'done' }));
    await t(N1, '남의 칸에 보내기 못 함', 'deny', 'PUT', `${I}/${U2}/rtq4`, Q());
    await t(N1, '1000자 넘는 글 못 보냄', 'deny', 'PUT', `${I}/${U1}/rtq5`, Q({ text: 'ㄱ'.repeat(1001) }));
    await t(N1, '빈 글 못 보냄', 'deny', 'PUT', `${I}/${U1}/rtq6`, Q({ text: '' }));
    await t(N1, '모르는 칸 못 붙임', 'deny', 'PUT', `${I}/${U1}/rtq7`, Q({ x: 1 }));
    await t(N1, '미래 시각 못 씀', 'deny', 'PUT', `${I}/${U1}/rtq8`, Q({ at: now + 10 * 60000 }));
    await t(N1, '내 문의 읽기', 'ok', 'GET', `${I}/${U1}`);
    await t(N2, '남의 문의 읽기 못 함', 'deny', 'GET', `${I}/${U1}`);
    await t(N1, '전체 문의 목록 읽기 못 함', 'deny', 'GET', I);
    admin('PATCH', `${I}/${U1}/rtq1`, { reply: '답변입니다', ra: Date.now(), rby: '시험', st: 'done' });
    const got = await (await fetch(`${DB}/${I}/${U1}/rtq1.json?auth=${N1}`)).json();
    const ok = got && got.reply === '답변입니다' && got.st === 'done'; ok ? pass++ : fail++; console.log(ok ? '✅' : '❌', '운영자 답변이 보낸 사람에게 보임');
    await t(N1, '답변 받은 문의 고치기 못 함', 'deny', 'PATCH', `${I}/${U1}/rtq1`, { reply: '바꿈' });
    if (R) { await t(R.tok, '롤 계정으로 문의 보내기', 'ok', 'PUT', `${I}/${R.A}/rtq9`, Q({ name: R.name + '#KR1', cat: '개인정보' })); await t(R.tok, '롤 계정 내 문의 읽기', 'ok', 'GET', `${I}/${R.A}`); }
  } finally {
    for (const u of [U1, U2].concat(R ? [R.A] : [])) for (const k of ['rtq1', 'rtq2', 'rtq3', 'rtq4', 'rtq5', 'rtq6', 'rtq7', 'rtq8', 'rtq9']) { try { admin('DELETE', `${I}/${u}/${k}`); } catch (_) {} }
    const left = [U1, U2].concat(R ? [R.A] : []).map(u => admin('GET', `${I}/${u}`)).filter(x => !/null$/.test(x));
    console.log(`\n문의 규칙 시험 · 통과 ${pass} · 실패 ${fail} · 시험 문의 정리 ${left.length ? '확인 필요' : '됨'}`);
    process.exit(fail ? 1 : 0);
  }
})();
