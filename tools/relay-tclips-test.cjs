// 🏆 대회 영상 보관·웹 재생 시험(2026-12-02) — 롤 클라이언트가 켜진 PC에서 · 중계를 deploy한 뒤
//   사용(리포 루트): node tools/relay-tclips-test.cjs   (gh CLI 로그인 필요 = 시험 영상을 지울 때)
//   확인 = 롤 계정으로 &keep=1 올리기 → tclips-날짜 릴리스 · 그냥 올리기 → clips-날짜 · 웹 재생 GET /clip/{id}?auth=익명 표식 → 302 → 받은 크기 같음
//          가짜 표식 401 · 표식 없음 401 · 끝나면 시험 영상(이름 rt-tclip-*)을 하나씩 지우고, 시험으로 새로 생긴 빈 릴리스도 지움
//   ⚠️ 표식·토큰 값은 화면에 안 찍음
const fs = require('fs'), https = require('https'), path = require('path'), { execFileSync } = require('child_process');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const KEY = (MAIN.match(/FIREBASE_API_KEY = '([^']+)'/) || [])[1], W = process.env.TN_CLIP_PROXY || (MAIN.match(/RIOT_AUTH_URL = [^']*'(https:[^']+)'/) || [])[1];
const REPO = 'SOHADA2/today-naejeon-clips';
const LF = ['D:/Riot Games/League of Legends/lockfile', 'C:/Riot Games/League of Legends/lockfile'].find(p => fs.existsSync(p));
if (!LF) { console.log('lockfile 없음 — 롤 클라이언트를 켜고 다시'); process.exit(1); }
const [, , port, pw] = fs.readFileSync(LF, 'utf8').split(':');
const lcu = p => new Promise(ok => https.get({ host: '127.0.0.1', port, path: p, rejectUnauthorized: false, headers: { Authorization: 'Basic ' + Buffer.from('riot:' + pw).toString('base64') } }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { ok(JSON.parse(d)); } catch (_) { ok(null); } }); }).on('error', () => ok(null)));
const post = (u, b, h) => fetch(u, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', 'x-tn-app': 'today-naejeon' }, h || {}), body: b === undefined ? undefined : JSON.stringify(b) }).then(async r => ({ s: r.status, j: await r.json().catch(() => null) }));
const ghApi = (...a) => { try { return JSON.parse(execFileSync('gh', ['api', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) || 'null'); } catch (e) { return { err: String(e.stderr || e.message).slice(0, 120) }; } };
let pass = 0, fail = 0;
const T = (name, ok, x) => { ok ? pass++ : fail++; console.log(ok ? '✅' : '❌', name, x === undefined ? '' : x); };
(async () => {
  const me = await lcu('/lol-summoner/v1/current-summoner'), ent = await lcu('/entitlements/v1/token');
  if (!me || !me.puuid || !ent || !ent.accessToken) { console.log('롤 로그인 안 됨'); process.exit(1); }
  const ct = await post(W + '/riot-auth', { token: ent.accessToken });
  const rs = ct.j && ct.j.token ? await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${KEY}`, { token: ct.j.token, returnSecureToken: true }) : null;
  const RT = rs && rs.j && rs.j.idToken; T('롤 계정 로그인', !!RT, ct.s);
  const NT = ((await post(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { returnSecureToken: true })).j || {}).idToken;
  const day = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);   // 한국 새벽 6시 기준 날짜(UTC+9−6)
  const before = new Set((ghApi(`repos/${REPO}/releases?per_page=100`) || []).map(r => r.tag_name).filter(Boolean));
  const buf = Buffer.alloc(4096, 7), ids = [];
  const up = async keep => { const r = await fetch(`${W}/upload?day=${day}&name=rt-tclip-${keep ? 'keep' : 'day'}-${Date.now().toString(36)}.webm${keep ? '&keep=1' : ''}`, { method: 'POST', body: buf, headers: { Authorization: 'Bearer ' + RT, 'content-type': 'video/webm', 'x-tn-app': 'today-naejeon' } }); const j = await r.json().catch(() => null); return { s: r.status, id: j && j.id }; };
  const k = await up(true); T('롤 계정 — 대회 영상 올리기(&keep=1)', k.s === 200 && !!k.id, k.s); if (k.id) ids.push(k.id);
  const n = await up(false); T('롤 계정 — 보통 영상 올리기', n.s === 200 && !!n.id, n.s); if (n.id) ids.push(n.id);
  const relOf = id => { const a = ghApi(`repos/${REPO}/releases/assets/${id}`); return a && a.browser_download_url ? (a.browser_download_url.match(/\/download\/([^/]+)\//) || [])[1] : null; };
  if (k.id) T('대회 영상 → tclips-날짜 릴리스', relOf(k.id) === `tclips-${day}`, relOf(k.id));
  if (n.id) T('보통 영상 → clips-날짜 릴리스(그대로)', relOf(n.id) === `clips-${day}`, relOf(n.id));
  const g = async (id, q) => { const r = await fetch(`${W}/clip/${id}${q}`, { redirect: 'manual' }); return { s: r.status, loc: r.headers.get('location') }; };
  if (k.id) {
    const ok = await g(k.id, `?auth=${encodeURIComponent(NT)}`); T('웹 재생 — 익명 표식(?auth=) → 302', ok.s === 302 && /^https:\/\//.test(ok.loc || ''), ok.s);
    if (ok.loc) { const b = Buffer.from(await (await fetch(ok.loc)).arrayBuffer()); T('넘겨받은 주소로 받은 크기 같음', b.length === buf.length, b.length); }
    const bad = await g(k.id, '?auth=xyz.abc.def'); T('웹 재생 — 가짜 표식 401', bad.s === 401, bad.s);
    const none = await g(k.id, ''); T('웹 재생 — 표식 없음 거절(앱 머리말도 없음 → 403)', none.s === 401 || none.s === 403, none.s);
  }
  // 정리 = 시험 영상 하나씩 → 시험으로 새로 생긴 릴리스가 비었으면 그 릴리스·태그도
  for (const id of ids) { const a = ghApi(`repos/${REPO}/releases/assets/${id}`); if (!a || !/^rt-tclip-/.test(a.name || '')) { console.log('⚠️ 지우지 않음(이름 다름)', id); continue; } const d = ghApi('-X', 'DELETE', `repos/${REPO}/releases/assets/${id}`); console.log('지움 시험 영상', a.name, d && d.err ? d.err : 'ok'); }
  for (const tag of [`tclips-${day}`, `clips-${day}`]) {
    if (before.has(tag)) continue;
    const rel = ghApi(`repos/${REPO}/releases/tags/${tag}`); if (!rel || !rel.id) continue;
    if ((rel.assets || []).length) { console.log('릴리스에 다른 파일이 있어 그대로', tag); continue; }
    ghApi('-X', 'DELETE', `repos/${REPO}/releases/${rel.id}`); ghApi('-X', 'DELETE', `repos/${REPO}/git/refs/tags/${tag}`); console.log('지움 시험으로 생긴 빈 릴리스', tag);
  }
  console.log(`\n대회 영상 시험 · 통과 ${pass} · 실패 ${fail}`); process.exit(fail ? 1 : 0);
})();
