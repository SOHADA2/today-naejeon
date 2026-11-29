// 🖧 서버 페이지 글 규칙 시험(v0.1.308 · tools/rules-community.cjs의 today/c/{서버}/page) — 게스트(익명) + 관리자(gapi)
//   사용(리포 루트): node tools/rules-page-test.cjs   · 시험 서버 칸 today/c/rt_p(기본 서버) · 끝나면 지움
//   ⚠️ 관리자(gapi) 표식은 규칙을 통째로 건너뜀 → 글 모양 검사는 「시험 서버 운영자로 넣은 익명 계정(O)」으로
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const KEY = (MAIN.match(/FIREBASE_API_KEY = '([^']+)'/) || [])[1], DB = (MAIN.match(/FIREBASE_DB = '([^']+)'/) || [])[1];
const admin = (m, p, body) => execFileSync('node', [path.join(__dirname, 'gapi.cjs'), m, `${DB}/${p}.json`].concat(body !== undefined ? [JSON.stringify(body)] : [])).toString().trim();
let pass = 0, fail = 0;
(async () => {
  const N = (await (await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })).json()).idToken;
  const O = (await (await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })).json()).idToken;
  const OU = JSON.parse(Buffer.from(O.split('.')[1], 'base64url')).user_id;
  const st = async (m, p, b, tok) => (await fetch(`${DB}/${p}.json?auth=${tok || N}`, { method: m, body: b === undefined ? undefined : JSON.stringify(b) })).status;
  const t = async (name, want, m, p, b, tok) => { const s = await st(m, p, b, tok), ok = want === 'ok' ? s === 200 : s === 401 || s === 403; ok ? pass++ : fail++; console.log(ok ? '✅' : '❌', want === 'ok' ? '허용' : '차단', name, s); };
  const a = (name, want, body) => t('서버 운영자 · ' + name, want, 'PUT', 'today/c/rt_p/page', body, O);
  const P = 'today/c/rt_p/page', now = Date.now();
  try {
    admin('PUT', 'today/communities/rt_p', { name: '시험페이지', at: now, by: '시험' });
    admin('PUT', `today/c/rt_p/admins/${OU}`, { name: '시험 운영자', at: now });
    await a('글 저장', 'ok', { tag: '한 줄', intro: '소개 글', links: [{ t: '디스코드', u: 'https://discord.gg/x' }], at: now, by: '시험' });
    await t('게스트가 읽기', 'ok', 'GET', P);
    await t('게스트가 고치기 못 함', 'deny', 'PUT', P, { tag: '장난', at: now });
    await t('게스트가 한 칸만 고치기 못 함', 'deny', 'PUT', `${P}/tag`, '장난');
    await a('http(s 아님) 링크 거절', 'deny', { links: [{ t: 'x', u: 'http://a.b' }], at: now });
    await a('javascript: 링크 거절', 'deny', { links: [{ t: 'x', u: 'javascript:alert(1)' }], at: now });
    await a('링크 4개째 거절', 'deny', { links: { 3: { t: 'x', u: 'https://a.b' } }, at: now });
    await a('600자 넘는 소개 거절', 'deny', { intro: 'ㄱ'.repeat(601), at: now });
    await a('모르는 칸 거절', 'deny', { x: 1, at: now });
    await a('at 없으면 거절', 'deny', { tag: 'a' });
  } finally {
    admin('DELETE', 'today/c/rt_p'); admin('DELETE', 'today/communities/rt_p');
    console.log(`\n서버 페이지 규칙 시험 · 통과 ${pass} · 실패 ${fail} · 정리 ${/null$/.test(admin('GET', 'today/c/rt_p')) ? '됨' : '확인 필요'}`);
    process.exit(fail ? 1 : 0);
  }
})();
