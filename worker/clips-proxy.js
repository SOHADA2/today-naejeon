// 🎞️ 투데이 내전 영상 중계(Cloudflare Workers · 무료) — 2026-11-02
// GitHub 토큰(비공개 저장소 today-naejeon-clips · Contents 읽기쓰기)은 **여기 비밀값 GH_TOKEN에만** 있음.
// 앱은 토큰 없이 이 중계에 「올리기·받기·화면 보내기」만 부탁 → 토큰이 앱·Firebase에 없으니 꺼내 갈 수 없음.
// 🏆 2026-12-02 대회 경기 영상 = &keep=1 → tclips-YYYY-MM-DD(1년 보관) · 대회 페이지 웹 재생 = GET /clip/{id}?auth=표식
// 할 수 있는 것 = 그날 릴리스(clips-YYYY-MM-DD)에 영상 올리기 · 영상 받기(서명된 임시 주소로 넘김) · 증강 화면(aug-shots 릴리스) 올리기
// 못 하는 것 = 지우기·덮어쓰기·다른 파일 읽기(지우기는 매일 정리 cron만 · 3일 지난 clips- 릴리스)
// 경로: POST /upload?day=&name= (video/webm|mp4 · 45MB 이하) → {id} · GET /clip/{id} → 302 · POST /shot?name= (jpg·json 8MB 이하) → {id}
//       POST /upload-token?day= → {token, upload, exp}(2026-11-05 · 앱이 GitHub에 직접 올림 · 아래 appToken)
//       POST /discord/move {moves:[{id, to:'t1'|'t2'|'lobby', back?}]} → {moved:[…]}(2026-11-07 · 디스코드 음성 채널 이동 · 아래 discordMove · 봇 토큰 = 비밀값 DISCORD_BOT_TOKEN)
// x-tn-app 머리말은 지나가는 요청 거르기용일 뿐(앱 코드에 공개) — 보안 장치 아님
// 🛡️ 2026-11-28 보안 점검(앱 v0.1.293~): ① 올리기·직접 올리기 토큰·디스코드 = **롤 계정 로그인 표식(riot)만**(익명 표식은 공개 키로 누구나 만들 수 있어 사실상 무인증이었음 —
//   익명으로도 /upload-token에서 저장소 쓰기 토큰을 받을 수 있었음) ② /discord/move = 부르는 사람이 **그 방 방장**이고 옮길 사람이 **그 방에 디스코드를 올린 사람**일 때만
//   (본문 room · 커뮤니티면 c · 전용 서버 커뮤니티면 머리말 x-tn-ctok = 그 서버 표식) · room 없는 옛 앱 요청은 vars DC_LEGACY="1"인 동안만 ③ /discord/member = 내 디스코드 번호만
//   ④ /shot(증강 화면 · 앱 v0.1.248부터 안 씀) 닫음 ⑤ 오류 응답에 내부 메시지 안 실음
// 🔐 2026-11-02(앱 v0.1.99~): Authorization: Bearer <Firebase 익명 로그인 표식> 확인(구글 공개키로 서명·프로젝트·만료) — 표식이 있는데 가짜면 401
//   표식 없는 요청 = 옛 앱(전환 중) → vars REQUIRE_AUTH="1"이면 거절(친구들 업데이트 뒤 · DB 2단계 규칙과 같이)
const DAY = /^\d{4}-\d\d-\d\d$/, CLIP = /^[\w-]{1,80}\.(webm|mp4)$/, SHOT = /^[\w.-]{1,120}\.(jpg|json)$/;
const MAX_CLIP = 45 * 1048576, MAX_SHOT = 8 * 1048576, KEEP_DAYS = 3;
const PROJECT = 'today-naejeon-sohada';
const DB = 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app';

export default {
  async fetch(req, env) {
    try { return await route(req, env); } catch (e) { console.log('오류', String((e && e.stack) || e)); return json({ err: 'server error' }, 500); }
  },
  async scheduled(_ev, env) { await cleanup(env); },
};

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
function gh(env, method, p, body, headers) {
  const url = /^https?:/.test(p) ? p : `${env.GH_API || 'https://api.github.com'}/repos/${env.REPO}${p}`;
  return fetch(url, { method, body, redirect: 'manual', headers: Object.assign({ Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'today-naejeon-clips' }, headers) });
}
const dayOk = day => DAY.test(day || '') && Math.abs(Date.now() - Date.parse(day + 'T00:00:00Z')) < 3 * 86400000;   // 앱 하루(새벽 6시 기준) ±여유

// 🏆 2026-12-02 keep = 대회 경기 영상 → tclips-날짜(3일 정리에서 빠짐 · 1년 뒤 정리) · 아니면 그날 clips-날짜(3일)
const clipRel = (env, day, keep) => keep ? release(env, `tclips-${day}`, `대회 팟지 영상 ${day}`) : release(env, `clips-${day}`, `팟지 영상 ${day}`);
async function release(env, tag, title) {   // 그 태그 릴리스(없으면 만듦 · 동시에 만들어 422면 다시 찾음)
  let r = await gh(env, 'GET', `/releases/tags/${tag}`); if (r.ok) return r.json();
  r = await gh(env, 'POST', '/releases', JSON.stringify({ tag_name: tag, name: title, body: '투데이 내전 앱이 자동으로 올리고 지움' }), { 'Content-Type': 'application/json' }); if (r.ok) return r.json();
  r = await gh(env, 'GET', `/releases/tags/${tag}`); return r.ok ? r.json() : null;
}
async function upload(env, rel, name, type, buf) {
  const r = await gh(env, 'POST', `${rel.upload_url.replace(/\{.*$/, '')}?name=${encodeURIComponent(name)}`, buf, { 'Content-Type': type });
  const j = await r.json().catch(() => null);
  return r.ok && j && j.id ? json({ id: j.id }) : json({ err: 'upload', status: r.status }, 502);
}

// ⚡ 2026-11-05(앱 v0.1.124~): 앱이 GitHub에 **직접** 올리게 임시 토큰을 줌 — 이 중계는 Cloudflare 무료라 한국 요청이 미국 LA(colo=LAX)로 가서
//   큰 영상을 여기로 보내면 1~3분·자주 끊김(실측 9MB 65~178초) · 한국 → GitHub 직접은 9MB 2~4초 → 토큰만 여기서 받고 영상은 GitHub로 바로
//   토큰 = GitHub App(비공개 · 앱 id/설치 번호 = vars GH_APP_ID·GH_INSTALL_ID · 비밀 키 = 비밀값 GH_APP_KEY PKCS#8) 설치 토큰:
//   clips 저장소 하나 · Contents 쓰기만 · 1시간짜리(로그인 표식 있는 앱만 · 올리기 횟수 제한 같이) — 새도 1시간 뒤 못 쓰고 다른 저장소는 못 건드림
// 🛡️ 2026-12-08(앱 v0.1.414~ · 사장님 「해킹 위험 1번 진행」) — 예전 = 롤 로그인한 아무나에게 **clips 저장소 전체** 쓰기 토큰(1시간) → 대회 영상(1년 보관)까지 지우기·바꾸기 가능했음
//   → 앱에 주는 토큰 = **받은 편지함 저장소(vars INBOX)에만** 쓸 수 있음 · 앱은 받은 편지함 in-날짜 릴리스에 직접 올린 뒤 POST /upload-commit
//   → 이 중계가 그 영상을 받아(GitHub ↔ Cloudflare = 미국 안이라 빠름) 진짜 보관소(GH_TOKEN · clips-/tclips- 릴리스)에 올리고 받은 편지함 것은 지움
//   토큰을 누가 가져가도 받은 편지함(올리는 중인 몇 초짜리 파일)만 건드림 · 옛 앱(in=1 없음) = 토큰 안 줌(410) → 앱이 원래 하던 대로 중계로 올리기(느리지만 됨)
const _tok = {};
const b64uStr = s => btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
async function appToken(env, repo) {   // repo = 'owner/name' · 그 저장소 하나에만 쓸 수 있는 설치 토큰
  repo = repo || env.REPO;
  const c = _tok[repo]; if (c && c.exp - Date.now() > 10 * 60e3) return c;   // 10분 넘게 남은 건 같이 씀
  const now = Math.floor(Date.now() / 1000), head = b64uStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), pay = b64uStr(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(env.GH_APP_ID) }));
  const der = Uint8Array.from(atob(String(env.GH_APP_KEY).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${pay}`)));
  const jwt = `${head}.${pay}.${b64uStr(String.fromCharCode(...sig))}`;
  const r = await fetch(`https://api.github.com/app/installations/${env.GH_INSTALL_ID}/access_tokens`, { method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, Accept: 'application/vnd.github+json', 'User-Agent': 'today-naejeon-clips', 'Content-Type': 'application/json' },
    body: JSON.stringify({ repositories: [String(repo).split('/')[1]], permissions: { contents: 'write' } }) });
  const j = await r.json().catch(() => null); if (!j || !j.token) return null;
  return (_tok[repo] = { token: j.token, exp: Date.parse(j.expires_at) });
}
// 받은 편지함 저장소 API(설치 토큰으로 · 이 중계 안에서만 씀)
async function ibx(env, method, p, body, headers) {
  const t = await appToken(env, env.INBOX); if (!t) return null;
  const url = /^https?:/.test(p) ? p : `https://api.github.com/repos/${env.INBOX}${p}`;
  return fetch(url, { method, body, redirect: 'manual', headers: Object.assign({ Authorization: `Bearer ${t.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'today-naejeon-clips' }, headers) });
}
async function inboxRel(env, day) {   // 받은 편지함 그날 릴리스(in-날짜 · 없으면 만듦)
  const tag = `in-${day}`;
  let r = await ibx(env, 'GET', `/releases/tags/${tag}`); if (r && r.ok) return r.json();
  r = await ibx(env, 'POST', '/releases', JSON.stringify({ tag_name: tag, name: `받은 편지함 ${day}`, body: '앱이 올리면 중계가 보관소로 옮기고 지움(하루 지나면 통째로 지움)' }), { 'Content-Type': 'application/json' });
  if (r && r.ok) return r.json();
  r = await ibx(env, 'GET', `/releases/tags/${tag}`); return r && r.ok ? r.json() : null;
}
async function inboxCommit(env, day, id, keep) {   // 받은 편지함 영상 → 보관소 · → {id} 또는 {err, status}
  const a = await ibx(env, 'GET', `/releases/assets/${id}`); if (!a || !a.ok) return { err: 'not found', status: 404 };
  const m = await a.json();
  if (!CLIP.test(m.name || '') || !/^video\/(webm|mp4)$/.test(m.content_type || '') || !(m.size > 0 && m.size <= MAX_CLIP)) return { err: 'bad file', status: 400 };
  if (!(Date.now() - Date.parse(m.created_at || 0) < 2 * 3600e3)) return { err: 'old', status: 400 };
  if (!String(m.browser_download_url || '').includes(`/download/in-${day}/`)) return { err: 'day', status: 400 };
  const d = await ibx(env, 'GET', `/releases/assets/${id}`, null, { Accept: 'application/octet-stream' });
  let body = null;
  if (d && d.status >= 300 && d.status < 400 && d.headers.get('location')) { const s = await fetch(d.headers.get('location')); if (s.ok) body = await s.arrayBuffer(); }   // 서명된 임시 주소 = 토큰 안 붙임
  else if (d && d.ok) body = await d.arrayBuffer();
  if (!body || body.byteLength !== m.size) return { err: 'download', status: 502 };
  const rel = await clipRel(env, day, keep); if (!rel) return { err: 'release', status: 502 };
  const r = await gh(env, 'POST', `${rel.upload_url.replace(/\{.*$/, '')}?name=${encodeURIComponent(m.name)}`, body, { 'Content-Type': m.content_type });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.id) return { err: 'upload', status: 502 };
  await ibx(env, 'DELETE', `/releases/assets/${id}`).catch(() => null);   // 옮겼으면 받은 편지함 것은 지움(못 지워도 하루 뒤 정리)
  return { id: j.id };
}

let _jwk = null;
async function jwks() {   // 구글 표식 서명 공개키(1시간 보관)
  if (_jwk && Date.now() - _jwk.at < 3600e3) return _jwk.keys;
  const j = await (await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')).json();
  _jwk = { at: Date.now(), keys: j.keys || [] }; return _jwk.keys;
}
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
async function verifyIdToken(tok) {   // 맞으면 {uid, riot(롤 계정 로그인 표식인지)} · 아니면 null
  const [h, p, sig] = String(tok || '').split('.'); if (!sig) return null;
  let H, P; try { H = JSON.parse(new TextDecoder().decode(b64u(h))); P = JSON.parse(new TextDecoder().decode(b64u(p))); } catch (_) { return null; }
  const now = Date.now() / 1000;
  if (H.alg !== 'RS256' || P.aud !== PROJECT || P.iss !== `https://securetoken.google.com/${PROJECT}` || !(P.exp > now) || !(P.iat <= now + 300) || !P.sub) return null;
  const jwk = (await jwks()).find(k => k.kid === H.kid); if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), new TextEncoder().encode(`${h}.${p}`))) ? { uid: P.sub, riot: P.riot === true } : null;
}

// 🔐 2026-11-23(앱 v0.1.242~): 롤 계정 로그인 — 사장님: PC 등록 방식은 같은 PC 여러 계정·남의 PC에서 어긋남 → 「롤에 연결된 정보로 판단」
//   앱이 롤 클라이언트(LCU /entitlements/v1/token)에서 꺼낸 라이엇 로그인 증표(accessToken · RS256 · iss auth.riotgames.com · sub = puuid)를
//   여기서 라이엇 공개 키(https://auth.riotgames.com/jwks.json)로 확인 → 맞으면 Firebase 커스텀 로그인 증표(uid = puuid)를 만들어 줌
//   → 앱이 그걸로 로그인 → 서버 규칙이 auth.uid == puuid로 「내 칸은 내 롤 계정만」을 확인할 수 있음
//   ⚠️ 라이엇 증표 = 1시간 동안 그 계정으로 라이엇 서비스를 쓸 수 있는 열쇠 → **확인만 하고 저장·기록·로그에 남기지 않음**(이 함수 밖으로 안 나감)
//   서명 키 = 비밀값 RIOT_AUTH_SA({client_email, private_key}) = 권한(역할) 없는 전용 서비스 계정 tn-riot-auth — DB 관리자 키(firebase-adminsdk)는 여기 안 둠
const RIOT_ISS = 'https://auth.riotgames.com', PUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let _rjwk = null;
async function riotJwks(fresh) {   // 라이엇 서명 공개키(1시간 보관 · 모르는 kid면 한 번 새로 받음)
  if (!fresh && _rjwk && Date.now() - _rjwk.at < 3600e3) return _rjwk.keys;
  const j = await (await fetch(`${RIOT_ISS}/jwks.json`)).json();
  _rjwk = { at: Date.now(), keys: j.keys || [] }; return _rjwk.keys;
}
async function verifyRiotToken(tok) {   // 맞으면 puuid · 아니면 null
  const [h, p, sig] = String(tok || '').split('.'); if (!sig || tok.length > 8000) return null;
  let H, P; try { H = JSON.parse(new TextDecoder().decode(b64u(h))); P = JSON.parse(new TextDecoder().decode(b64u(p))); } catch (_) { return null; }
  const now = Date.now() / 1000;
  if (H.alg !== 'RS256' || P.iss !== RIOT_ISS || !(P.exp > now) || !(P.iat <= now + 300) || !PUUID.test(P.sub || '') || P.cid !== 'lol') return null;   // cid lol = 롤 클라이언트가 받은 증표만
  let jwk = (await riotJwks()).find(k => k.kid === H.kid); if (!jwk) jwk = (await riotJwks(true)).find(k => k.kid === H.kid); if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), new TextEncoder().encode(`${h}.${p}`))) ? P.sub : null;
}
// 🏘️ v0.1.259 커뮤니티 전용 서버 = 그 Firebase 프로젝트의 서명 키(비밀값 RIOT_AUTH_SA_{프로젝트 대문자·_}) · 없으면 501 · 기본 = RIOT_AUTH_SA(today-naejeon-sohada)
const _sas = {};
const saName = p => p ? 'RIOT_AUTH_SA_' + String(p).toUpperCase().replace(/[^A-Z0-9]/g, '_') : 'RIOT_AUTH_SA';
async function customToken(env, uid, p, claims) {   // Firebase 커스텀 로그인 증표(1시간 · 앱이 accounts:signInWithCustomToken으로 바꿈) · claims = 기본 {riot:true} · 운영 보드용은 {ops}
  const nm = saName(p); let _sa = _sas[nm];
  if (!_sa) { const c = JSON.parse(env[nm]); const der = Uint8Array.from(atob(String(c.private_key).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), x => x.charCodeAt(0));
    _sa = _sas[nm] = { email: c.client_email, key: await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']) }; }
  const now = Math.floor(Date.now() / 1000), head = b64uStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const pay = b64uStr(JSON.stringify({ iss: _sa.email, sub: _sa.email, aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat: now, exp: now + 3600, uid, claims: claims || { riot: true } }));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', _sa.key, new TextEncoder().encode(`${head}.${pay}`)));
  return `${head}.${pay}.${b64uStr(String.fromCharCode(...sig))}`;
}

// 🏘️ 2026-12-03(앱 v0.1.349 · 옛 시안 v0.1.270) 운영 보드(sohada2.github.io)에서 부르는 경로만 브라우저 허용(CORS) — /discord/invite 하나
const BOARDS = ['https://sohada2.github.io', 'https://todaynaejeon.pages.dev'], BOARD_PATHS = ['/discord/invite', '/discord/tm', '/live/token'];   // 🛡️ 2026-12-04 운영 보드 주소가 todaynaejeon.pages.dev/admin으로 옮김(옛 주소도 둠)
async function route(req, env) {
  const u0 = new URL(req.url), BOARD = req.headers.get('origin') || '', cors = BOARDS.includes(BOARD) && BOARD_PATHS.includes(u0.pathname);
  if (cors && req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': BOARD, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type, x-tn-app, x-tn-ctok', 'access-control-max-age': '600' } });
  if (cors) { const r = await route2(req, env); const h = new Headers(r.headers); h.set('access-control-allow-origin', BOARD); return new Response(r.body, { status: r.status, headers: h }); }
  return route2(req, env);
}
async function route2(req, env) {
  const u = new URL(req.url);
  const webClip = req.method === 'GET' && /^\/clip\/\d{1,12}$/.test(u.pathname) && u.searchParams.has('auth');   // 🏆 대회 페이지 <video src>(앱 머리말을 못 붙임 · 표식은 아래에서 확인)
  if (!webClip && req.headers.get('x-tn-app') !== 'today-naejeon') return json({ err: 'forbidden' }, 403);
  if (req.method === 'POST' && u.pathname === '/riot-auth') {   // 🔐 롤 계정 로그인(위 verifyRiotToken) — 익명 표식 없이도 받음(이 증표 자체가 확인 수단) · IP당 1분 10번
    if (env.UP_LIMIT && !(await env.UP_LIMIT.limit({ key: `ra:${req.headers.get('cf-connecting-ip') || ''}` })).success) return json({ err: 'too many' }, 429);
    const b = await req.json().catch(() => null);
    const p = b && b.p && b.p !== 'today-naejeon-sohada' ? String(b.p) : null;   // 🏘️ 커뮤니티 전용 서버
    if (p && !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(p)) return json({ err: 'bad project' }, 400);
    if (!env[saName(p)]) return json({ err: 'no signer' }, 501);
    const puuid = await verifyRiotToken(b && b.token);
    if (!puuid) return json({ err: 'bad riot token' }, 401);
    return json({ token: await customToken(env, puuid, p), uid: puuid });
  }
  const auth = req.headers.get('authorization') || '';
  // 🏆 2026-12-02 대회 페이지(웹) 영상 재생 = <video src>는 머리를 못 붙임 → GET /clip/{id}만 ?auth=표식(익명 게스트 표식도 됨 · 1시간)
  const qtok = !auth && req.method === 'GET' && /^\/clip\/\d{1,12}$/.test(u.pathname) ? (u.searchParams.get('auth') || '') : '';
  const tok = auth.startsWith('Bearer ') ? auth.slice(7) : qtok, who = tok ? await verifyIdToken(tok) : null;
  if (qtok && !who) return json({ err: 'bad token' }, 401);
  const uid = who ? who.uid : null, riot = !!(who && who.riot);   // riot = 롤 계정으로 확인된 사람(uid = puuid) · 익명(게스트) 표식은 false
  if (auth && !uid) return json({ err: 'bad token' }, 401);
  if (!uid && env.REQUIRE_AUTH === '1') return json({ err: 'login required' }, 401);
  // 🛡️ 1분에 올리기 10번·받기 40번까지(Cloudflare 무료 rate limit · 근사치) — 표식 있으면 사람(uid)별(같은 집·PC방 친구끼리 안 나눠 씀), 없으면 IP별
  const lim = req.method === 'POST' && u.pathname !== '/discord/tm' ? env.UP_LIMIT : env.GET_LIMIT;   // 🏟️ /discord/tm = 운영자만(대회 경기 방을 한꺼번에 열면 10번을 넘음)
  if (lim && !(await lim.limit({ key: uid ? `u:${uid}` : `ip:${req.headers.get('cf-connecting-ip') || ''}` })).success) return json({ err: 'too many' }, 429);
  const len = Number(req.headers.get('content-length')) || 0, type = (req.headers.get('content-type') || '').split(';')[0];
  if (req.method === 'POST' && u.pathname === '/upload') {
    if (!riot) return json({ err: 'riot login required' }, 401);
    const day = u.searchParams.get('day'), name = u.searchParams.get('name');
    if (!dayOk(day) || !CLIP.test(name || '') || !/^video\/(webm|mp4)$/.test(type) || !(len > 0 && len <= MAX_CLIP)) return json({ err: 'bad request' }, 400);
    const buf = await req.arrayBuffer(); if (buf.byteLength !== len) return json({ err: 'length' }, 400);
    const rel = await clipRel(env, day, u.searchParams.get('keep') === '1'); if (!rel) return json({ err: 'release' }, 502);
    return upload(env, rel, name, type, buf);
  }
  if (req.method === 'POST' && u.pathname === '/upload-token') {   // ⚡ 직접 올리기용 임시 토큰 + 받은 편지함 그날 릴리스 올리기 주소(롤 로그인 표식 필수)
    if (!riot) return json({ err: 'riot login required' }, 401);
    if (u.searchParams.get('in') !== '1' || !env.INBOX) return json({ err: 'update' }, 410);   // 🛡️ 옛 앱(보관소 전체 토큰을 받던) = 안 줌 → 앱이 중계로 올림
    const day = u.searchParams.get('day'); if (!dayOk(day)) return json({ err: 'bad request' }, 400);
    if (!env.GH_APP_KEY || !env.GH_APP_ID || !env.GH_INSTALL_ID) return json({ err: 'no app' }, 501);
    const t = await appToken(env, env.INBOX); if (!t) return json({ err: 'token' }, 502);
    const rel = await inboxRel(env, day); if (!rel) return json({ err: 'release' }, 502);
    return json({ token: t.token, upload: rel.upload_url.replace(/\{.*$/, ''), exp: t.exp, inbox: 1 });
  }
  if (req.method === 'POST' && u.pathname === '/upload-commit') {   // 🛡️ 받은 편지함에 올린 영상 → 보관소로 옮김(?day=&id=&keep=)
    if (!riot) return json({ err: 'riot login required' }, 401);
    const day = u.searchParams.get('day'), id = u.searchParams.get('id') || '';
    if (!dayOk(day) || !/^\d{1,12}$/.test(id) || !env.INBOX) return json({ err: 'bad request' }, 400);
    const r = await inboxCommit(env, day, id, u.searchParams.get('keep') === '1');
    return r.id ? json({ id: r.id }) : json({ err: r.err }, r.status || 502);
  }
  if (req.method === 'POST' && u.pathname === '/shot') return json({ err: 'gone' }, 410);   // 증강 화면 올리기 = 앱 v0.1.248부터 안 씀 → 닫음(2026-11-28)
  if (req.method === 'POST' && u.pathname === '/discord/move') {   // 🎧 v0.1.130 음성 채널 1팀/2팀 나누기·모으기(로그인 표식 필수 · 아래 discordMove)
    if (!riot) return json({ err: 'riot login required' }, 401);
    if (!env.DISCORD_BOT_TOKEN) return json({ err: 'no bot' }, 501);
    const b = await req.json().catch(() => null), ID = /^\d{15,21}$/;
    let moves = Array.isArray(b && b.moves) ? b.moves.filter(x => x && ID.test(x.id) && ['t1', 't2', 'lobby'].includes(x.to) && (!x.back || ID.test(x.back))).slice(0, 12) : [];
    if (!moves.length) return json({ err: 'bad request' }, 400);
    if (b && b.room) {   // 🛡️ 방장 + 그 방에 디스코드를 올린 사람만
      const ok = await roomDc(tok, req.headers.get('x-tn-ctok') || '', uid, String(b.room), b.c ? String(b.c) : '');
      if (ok.err) return json({ err: ok.err }, 403);
      moves = moves.filter(x => ok.ids.has(x.id));
      if (!moves.length) return json({ moved: [], err: 'no room member' });
      if (ok.dch) return json(await discordMove(env, moves, ok.dch.g, ok.dch));   // 🏟️ 2026-12-04 대회 경기 방 = 운영 보드가 만든 채널(번호)로
    } else if (env.DC_LEGACY !== '1') return json({ err: 'room required' }, 400);
    const gid = ID.test(String((b && b.guild) || '')) ? String(b.guild) : null;   // v0.1.131: 방장이 「서버 연결」한 서버만 봄(없으면 봇이 들어간 서버를 뒤짐)
    return json(await discordMove(env, moves, gid));
  }
  if (req.method === 'POST' && u.pathname === '/discord/guild') {   // 🎧 v0.1.131 「서버 연결」 확인 — 봇이 그 서버에 있는지 · 이름 · 1팀/2팀/대기 채널 있는지
    if (!riot) return json({ err: 'riot login required' }, 401);
    if (!env.DISCORD_BOT_TOKEN) return json({ err: 'no bot' }, 501);
    const b = await req.json().catch(() => null), gid = String((b && b.guild) || '');
    if (!/^\d{15,21}$/.test(gid)) return json({ err: 'bad request' }, 400);
    const g = await dcGuild(env, gid, true); if (!g) return json({ err: 'bot not in guild' }, 404);
    return json({ id: g.id, name: g.name, t1: g.chans.some(c => T1.test(c.name)), t2: g.chans.some(c => T2.test(c.name)), lobby: g.chans.some(c => LOBBY.test(c.name) && !isTeam(c)) });
  }
  if (req.method === 'POST' && u.pathname === '/discord/invite') {   // 🏘️ 운영 보드 「디스코드 정하기」 — 초대 링크(또는 서버 번호) → 서버 번호·이름 · 봇이 들어가 있는지 · 1팀/2팀/대기 채널 · 경기 카테고리 수
    if (!uid) return json({ err: 'login required' }, 401);
    if (!env.DISCORD_BOT_TOKEN) return json({ err: 'no bot' }, 501);
    const b = await req.json().catch(() => null), s = String((b && b.code) || '').trim();
    let gid = /^\d{15,21}$/.test(s) ? s : null, name = '', code = null;
    if (!gid) {
      const m = /^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?$/.exec(s) || (/^[A-Za-z0-9-]{2,32}$/.test(s) ? [0, s] : null);
      if (!m) return json({ err: 'bad request' }, 400);
      const r = await dc(env, 'GET', `/invites/${m[1]}`);
      if (!r.ok) return json({ err: 'bad invite' }, 404);
      const j = await r.json().catch(() => ({})); if (!j.guild || !/^\d{15,21}$/.test(String(j.guild.id || ''))) return json({ err: 'bad invite' }, 404);
      gid = String(j.guild.id); name = String(j.guild.name || '').slice(0, 60); code = m[1];
    }
    const g = await dcGuild(env, gid, true);
    if (!g) return json({ id: gid, name, code, bot: false });
    const slots = [...new Set(g.cats.filter(c => slotOf(c.name) && g.chans.some(v => v.parent === c.id && LOBBY.test(v.name) && !isTeam(v))).map(c => slotOf(c.name)))].sort((x, y) => x - y);
    return json({ id: g.id, name: g.name || name, code, bot: true, t1: g.chans.some(c => T1.test(c.name)), t2: g.chans.some(c => T2.test(c.name)), lobby: g.chans.some(c => LOBBY.test(c.name) && !isTeam(c)), slots });
  }
  if (req.method === 'POST' && u.pathname === '/discord/member') {   // 🎧 v0.1.138 이 사람이 그 서버에 들어와 있는지(대기실 「디스코드 서버 들어가기」를 띄울지)
    if (!riot) return json({ err: 'riot login required' }, 401);
    if (!env.DISCORD_BOT_TOKEN) return json({ err: 'no bot' }, 501);
    const b = await req.json().catch(() => null), gid = String((b && b.guild) || ''), id = String((b && b.id) || '');
    if (!/^\d{15,21}$/.test(gid) || !/^\d{15,21}$/.test(id)) return json({ err: 'bad request' }, 400);
    { const mine = await dbGet(DB, `today/discord/${uid}/id`, tok);   // 🛡️ 내가 앱에 올려 둔 내 디스코드 번호만 물어볼 수 있음(남의 음성 접속 여부 엿보기 막음)
      if (String(mine || '') !== id) return json({ err: 'not yours' }, 403); }
    const r = await dc(env, 'GET', `/guilds/${gid}/members/${id}`);
    if (r.ok) {   // v0.1.157: 들어와 있으면 지금 음성 채널(vc · 없으면 null)과 대기 채널(lobby)도 → 앱이 「음성 채널 들어가기」를 띄울지
      const [vr, g] = await Promise.all([dc(env, 'GET', `/guilds/${gid}/voice-states/${id}`), dcGuild(env, gid)]);
      const vc = vr.ok ? ((await vr.json()).channel_id || null) : null;
      // 🏟️ 2026-12-03 대회 경기 방 = 칸 번호(slot · 운영 보드가 경기 방마다 1, 2, 3 …) → 이름에 그 번호가 든 카테고리의 「대기」 채널(없으면 예전처럼 서버의 첫 대기 채널)
      const slot = Number(b.slot) >= 1 && Number(b.slot) <= 64 ? Math.floor(Number(b.slot)) : 0, cat = slot && g ? g.cats.find(c => slotOf(c.name) === slot && g.chans.some(v => v.parent === c.id && LOBBY.test(v.name) && !isTeam(v))) : null;   // 같은 번호의 다른 용도 카테고리(대기 채널 없음)는 건너뜀
      const hall = /^\d{15,21}$/.test(String(b.ch || '')) && g ? g.chans.find(c => c.id === String(b.ch)) : null;   // 🏟️ 2026-12-04 대회 대강당(운영 보드가 만든 채널) = 앱이 번호를 줌
      if (hall) return json({ in: true, vc, lobby: hall.id, hall: true, cat: hall.name.replace(/^[^0-9A-Za-z가-힣]+/, '').slice(0, 40) || '대강당' });
      const lb = g && ((cat && g.chans.find(c => c.parent === cat.id && LOBBY.test(c.name) && !isTeam(c))) || g.chans.find(c => LOBBY.test(c.name) && !isTeam(c)));
      return json({ in: true, vc, lobby: lb ? lb.id : null, cat: cat && lb && lb.parent === cat.id ? cat.name.slice(0, 40) : null });
    }
    if (r.status === 404) { const j = await r.json().catch(() => ({})); if (j.code !== 10004) return json({ in: false }); }   // 10007 서버에 없음 · 10013 그런 계정 없음 → 없음(10004 = 봇이 그 서버에 없음 → 오류)
    return json({ err: `member ${r.status}` }, 502);
  }
  if (req.method === 'POST' && u.pathname === '/live/token') {   // 📡 2026-12-06 운영 보드 실시간 접속 목록 = 접속 중 전용 서버(today-naejeon-live)를 읽을 증표(운영자만 · 그 서버 칸만 · 읽기 전용 · 1시간)
    if (!uid) return json({ err: 'login required' }, 401);
    const b = await req.json().catch(() => null) || {}, cid = String(b.c || '');
    if (!/^[a-z0-9_-]{2,24}$/.test(cid)) return json({ err: 'bad request' }, 400);
    if (!env[saName('today-naejeon-live')]) return json({ err: 'no signer' }, 501);
    const glob = !!(await dbGet(DB, `today/admins/${uid}`, tok));   // 전체 운영자 = 모든 서버 칸 · 커뮤니티 운영자 = 그 서버 칸만
    if (!glob && !(await isOps(tok, uid, req.headers.get('x-tn-ctok') || '', cid))) return json({ err: 'not ops' }, 403);
    return json({ token: await customToken(env, 'ops_' + uid, 'today-naejeon-live', { ops: glob ? '*' : cid }), srv: cid });
  }
  if (req.method === 'POST' && u.pathname === '/discord/tm') {   // 🏟️ 2026-12-04 대회 디스코드 채널을 그때그때(운영 보드 · 운영자만 · 아래 dcTm)
    if (!uid) return json({ err: 'login required' }, 401);
    if (!env.DISCORD_BOT_TOKEN) return json({ err: 'no bot' }, 501);
    const b = await req.json().catch(() => null) || {}, cid = String(b.c || '');
    if (!/^[a-z0-9_-]{2,24}$/.test(cid)) return json({ err: 'bad request' }, 400);
    if (!(await isOps(tok, uid, req.headers.get('x-tn-ctok') || '', cid))) return json({ err: 'not ops' }, 403);
    const gid = String((await dbGet(DB, `today/communities/${cid}/discord/g`, tok)) || '');   // 서버 = 운영 보드 「디스코드 정하기」로 정한 그 커뮤니티 서버만(요청에 서버 번호를 안 받음)
    if (!/^\d{15,21}$/.test(gid)) return json({ err: 'no discord' }, 404);
    return json(Object.assign({ g: gid }, await dcTm(env, gid, b)));
  }
  if (req.method === 'POST' && u.pathname === '/discord/setup') {   // 🎨 서버 꾸미기(한 번씩 · 배포할 때 --var SETUP_KEY:무작위 를 준 동안만 열림 · 보통 배포엔 없음)
    if (!env.SETUP_KEY || String(env.SETUP_KEY).length < 20 || req.headers.get('x-setup-key') !== env.SETUP_KEY) return json({ err: 'not found' }, 404);
    if (!env.DISCORD_BOT_TOKEN) return json({ err: 'no bot' }, 501);
    const b = await req.json().catch(() => ({}));
    return json(await discordSetup(env, String(b.guild || ''), b.dry === 'drop' || b.dry === 'icon' ? b.dry : !!b.dry, /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(b.icon || '') && b.icon.length < 1.4e6 ? b.icon : null));
  }
  const m = /^\/clip\/(\d{1,12})$/.exec(u.pathname);
  if (req.method === 'GET' && m) {
    const info = await gh(env, 'GET', `/releases/assets/${m[1]}`); if (!info.ok) return json({ err: 'not found' }, 404);
    const a = await info.json();
    if (!/\/releases\/download\/t?clips-\d{4}-\d\d-\d\d\//.test(a.browser_download_url || '')) return json({ err: 'not a clip' }, 404);   // 영상만(증강 화면 등은 안 넘김)
    const r = await gh(env, 'GET', `/releases/assets/${m[1]}`, undefined, { Accept: 'application/octet-stream' });
    const loc = r.headers.get('location'); if (!loc) return json({ err: 'no location', status: r.status }, 502);
    return Response.redirect(loc, 302);   // 서명된 임시 주소(몇 분짜리) — 토큰 없이 받음
  }
  return json({ err: 'not found' }, 404);
}

// 🎧 2026-11-07(앱 v0.1.130~): 디스코드 봇으로 음성 채널 이동 — 봇 토큰 = 비밀값 DISCORD_BOT_TOKEN(저장소·앱에 없음) · 봇은 「멤버 이동」 권한으로 서버에 초대
//   채널은 이름으로 찾음(설정 없음): 「1팀」「2팀」(team 1·팀1도) · 모을 곳 = 앱이 넘긴 원래 채널(back) → 없으면 이름에 「대기·로비·lobby」 · 같은 카테고리 먼저
//   이미 음성 채널에 들어와 있는 사람만 옮김(디스코드 규칙) · 모으기는 지금 1팀/2팀 채널에 있는 사람만(다른 데로 간 사람은 안 끌어옴)
//   앱은 각자 디스코드 앱에서 받은 자기 디스코드 번호를 today/discord/{puuid}에 적고, 방장 앱이 팀이 짜지면 이 경로를 부름
const DAPI = 'https://discord.com/api/v10';
const T1 = /(^|[^0-9])1\s*팀|팀\s*1(?![0-9])|team\s*1(?![0-9])/i, T2 = /(^|[^0-9])2\s*팀|팀\s*2(?![0-9])|team\s*2(?![0-9])/i, LOBBY = /대기|로비|lobby/i;
const isTeam = c => T1.test(c.name) || T2.test(c.name);
function dc(env, method, p, body) {
  return fetch(`${env.DISCORD_API || DAPI}${p}`, { method, body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: `Bot ${String(env.DISCORD_BOT_TOKEN).trim().replace(/^Bot\s+/i, '')}`, 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (https://sohada2.github.io/today-naejeon/, 1)' } });
}
let _dg = null, _dgErr = null;
const _gc = {};   // 서버 번호 → {at, g}(1분)
// 🏟️ 2026-12-03 경기 카테고리 번호 = 카테고리 이름 속 숫자 하나(「경기 3」「3경기」「MATCH 3」「⚔ 3」 · 숫자가 여럿이면 첫 숫자)
const slotOf = name => { const m = /(\d{1,2})/.exec(String(name || '')); return m ? Number(m[1]) : 0; };
const voiceChans = list => list.filter(x => x.type === 2).map(x => ({ id: x.id, name: x.name || '', parent: x.parent_id || null, pos: x.position || 0 })).sort((a, b) => a.pos - b.pos);
async function dcGuild(env, gid, fresh) {   // 그 서버 하나(봇이 없으면 null)
  const c = _gc[gid]; if (!fresh && c && Date.now() - c.at < 60e3) return c.g;
  const [gr, cr] = await Promise.all([dc(env, 'GET', `/guilds/${gid}`), dc(env, 'GET', `/guilds/${gid}/channels`)]);
  if (!gr.ok || !cr.ok) { delete _gc[gid]; _dgErr = `guild ${gr.status}`; return null; }
  const cl = await cr.json(), g = { id: gid, name: String((await gr.json()).name || '').slice(0, 60), chans: voiceChans(cl), cats: (Array.isArray(cl) ? cl : []).filter(x => x.type === 4).map(x => ({ id: x.id, name: x.name || '' })) };
  _gc[gid] = { at: Date.now(), g }; return g;
}
async function dcGuilds(env) {   // 봇이 들어가 있는 서버마다 음성 채널(1분 보관)
  if (_dg && Date.now() - _dg.at < 60e3) return _dg.list;
  const r = await dc(env, 'GET', '/users/@me/guilds'); if (!r.ok) { _dgErr = `guilds ${r.status}`; return []; }
  _dgErr = null;
  const list = await Promise.all((await r.json()).slice(0, 10).map(async g => {
    const c = await dc(env, 'GET', `/guilds/${g.id}/channels`);
    const chans = c.ok ? voiceChans(await c.json()) : [];
    return { id: g.id, chans };
  }));
  _dg = { at: Date.now(), list }; return list;
}
async function dcPatch(env, gid, uid, cid) {   // 429면 디스코드가 말한 만큼 한 번 기다렸다 다시
  for (let i = 0; i < 2; i++) {
    const r = await dc(env, 'PATCH', `/guilds/${gid}/members/${uid}`, { channel_id: cid });
    if (r.status !== 429) return r;
    const j = await r.json().catch(() => ({})); await new Promise(res => setTimeout(res, Math.min(3000, ((j.retry_after || 1) * 1000) | 0)));
  }
  return { ok: false, status: 429 };
}
// 🛡️ 2026-11-28 방 확인 — 부르는 사람의 표식으로 DB를 읽어(규칙이 읽기 권한을 확인) 그 방 방장인지 · 그 방에 올라온 디스코드 번호 모음
//   기본 서버 = today[/c/{커뮤니티}]/rooms/{방} · 전용 서버 커뮤니티 = today/communities/{커뮤니티}/db/url(주인 운영자만 씀)의 서버를 그 서버 표식(ctok)으로
const dbGet = async (base, path, tok) => { try { const r = await fetch(`${base}/${path}.json?auth=${encodeURIComponent(tok)}`); return r.ok ? await r.json() : null; } catch (_) { return null; } };
async function roomDc(tok, ctok, uid, rid, cid) {
  if (!/^[\w-]{1,40}$/.test(rid) || (cid && !/^[a-z0-9_-]{2,24}$/.test(cid))) return { err: 'bad room' };
  let base = DB, t = tok;
  if (cid) { const url = await dbGet(DB, `today/communities/${cid}/db/url`, tok);
    if (url) { if (!/^https:\/\/[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)$/.test(String(url)) || !ctok) return { err: 'community token required' }; base = String(url); t = ctok; } }
  const root = `today${cid ? '/c/' + cid : ''}/rooms/${rid}`, [host, dcs, dch, ser] = await Promise.all([dbGet(base, `${root}/host`, t), dbGet(base, `${root}/dc`, t), dbGet(base, `${root}/lobby/dch`, t), dbGet(base, `${root}/lobby/series`, t)]);
  if (!host || host.puuid !== uid) return { err: 'not host' };
  // 🏟️ 2026-12-04 대회 경기 방 = lobby/dch {g, cat, hall, ch: {대회 팀: 채널}} + lobby/series {ta = 1팀(블루) 대회 팀, tb = 2팀}
  const D = dch && /^\d{15,21}$/.test(String(dch.g || '')) && dch.ch && ser && ser.ta && ser.tb ? { g: String(dch.g), cat: String(dch.cat || ''), hall: String(dch.hall || ''), t1: String(dch.ch[ser.ta] || ''), t2: String(dch.ch[ser.tb] || '') } : null;
  return { ids: new Set(Object.values(dcs || {}).map(v => v && v.id ? String(v.id) : '').filter(Boolean)), dch: D && D.t1 && D.t2 ? D : null };
}
async function discordMove(env, moves, gid, D) {
  const G = gid ? [await dcGuild(env, gid, !!D)].filter(Boolean) : await dcGuilds(env);
  if (!G.length) return { err: _dgErr || 'no guild', moved: [] };
  if (D) {   // 🏟️ 2026-12-04 대회 = 정해진 채널로(이름으로 안 찾음) · 옮길 수 있는 사람 = 대회 카테고리(대강당·경기 채널) 또는 예전 대기·팀 채널에 있는 사람
    const g = G[0], out = [], dst = { t1: D.t1, t2: D.t2, lobby: D.hall };
    for (const m of moves) {
      const to = g.chans.find(c => c.id === dst[m.to]); if (!to) { out.push({ id: m.id, ok: false, why: 'no channel' }); continue; }
      const r = await dc(env, 'GET', `/guilds/${g.id}/voice-states/${m.id}`); const vs = r.ok ? await r.json().catch(() => null) : null;
      if (!vs || !vs.channel_id) { out.push({ id: m.id, ok: false, why: 'not in voice' }); continue; }
      const cur = g.chans.find(c => c.id === vs.channel_id) || { id: vs.channel_id, name: '', parent: null };
      if (m.to === 'lobby' ? !(cur.id === D.t1 || cur.id === D.t2) : !((D.cat && cur.parent === D.cat) || (D.hall && cur.id === D.hall) || LOBBY.test(cur.name) || isTeam(cur))) { out.push({ id: m.id, ok: false, why: m.to === 'lobby' ? 'not in team channel' : 'not near' }); continue; }
      if (cur.id === to.id) { out.push({ id: m.id, ok: true, same: true, from: cur.id, to: to.id }); continue; }
      const p = await dcPatch(env, g.id, m.id, to.id);
      out.push(p.ok ? { id: m.id, ok: true, from: cur.id, to: to.id, name: to.name } : { id: m.id, ok: false, why: `move ${p.status}` });
    }
    return { moved: out };
  }
  const plan = await Promise.all(moves.map(async m => {   // 지금 어느 서버·채널에 있는지(서버마다 물어봄)
    for (const g of G) {
      const r = await dc(env, 'GET', `/guilds/${g.id}/voice-states/${m.id}`);
      if (!r.ok) continue;
      const vs = await r.json().catch(() => null); if (!vs || !vs.channel_id) continue;
      const cur = g.chans.find(c => c.id === vs.channel_id) || { id: vs.channel_id, name: '', parent: null };
      const near = re => g.chans.find(c => c.parent === cur.parent && re.test(c.name)) || g.chans.find(c => re.test(c.name));
      let to = null;
      if (m.to === 'lobby') {
        if (!isTeam(cur)) return { id: m.id, ok: false, why: 'not in team channel' };
        to = (m.back && g.chans.find(c => c.id === m.back && !isTeam(c) && (c.parent === cur.parent || LOBBY.test(c.name)))) || g.chans.find(c => c.parent === cur.parent && LOBBY.test(c.name) && !isTeam(c)) || g.chans.find(c => LOBBY.test(c.name) && !isTeam(c));
        if (!to) return { id: m.id, ok: false, why: 'no lobby channel' };
      } else {
        to = near(m.to === 't1' ? T1 : T2);
        if (!to) return { id: m.id, ok: false, why: 'no team channel' };
        // 🛡️ v0.1.131(봇 공개): 내전 자리에 있는 사람만 — 대기 채널·팀 채널 · 또는 팀 채널과 같은 카테고리(다른 방에서 노는 사람은 안 끌어옴)
        if (!LOBBY.test(cur.name) && !isTeam(cur) && !(cur.parent && cur.parent === to.parent)) return { id: m.id, ok: false, why: 'not near' };
      }
      return { id: m.id, g: g.id, from: cur.id, to: to.id, name: to.name };
    }
    return { id: m.id, ok: false, why: 'not in voice' };
  }));
  const out = [];
  for (const p of plan) {   // 옮기기는 하나씩(디스코드 속도 제한)
    if (!p.g) { out.push(p); continue; }
    if (p.from === p.to) { out.push({ id: p.id, ok: true, same: true, from: p.from, to: p.to }); continue; }
    const r = await dcPatch(env, p.g, p.id, p.to);
    out.push(r.ok ? { id: p.id, ok: true, from: p.from, to: p.to, name: p.name } : { id: p.id, ok: false, why: `move ${r.status}` });
  }
  return { moved: out };
}

// 🏟️ 2026-12-04 대회 디스코드 채널 그때그때(사장님: 대회 방을 미리 만들지 말고 · 대강당에 모여 이야기하다 경기 시작) — 운영 보드가 부름
//   카테고리 「🏆 {대회 이름}」 안에 대강당 음성 채널 「🏟️ {대회 이름}」(대회 동안 모이는 곳) + 경기마다 팀 이름 음성 채널 2개(「불꽃 · 4강 1경기」) · 채널 번호는 운영 보드가 대회 칸 dc · 경기 방 lobby/dch에 적음
//   act: hall(대강당 열기) · open(경기 채널 · 팀 이름이 바뀌었으면 이름도) · close(경기 채널 = 아는 사람(앱 디스코드 번호)을 대강당으로 옮긴 뒤 지움) · who(대강당에 있는 사람) · end(카테고리 안 전부 지움)
//   지우는 건 「🏆」로 시작하는 카테고리(이 기능이 만든 것) 안의 채널만 · 봇 권한 = 채널 관리 + 멤버 이동 · ⚠️ Workers 무료 = 요청 하나에 바깥 요청 50번 → 옮기기 12명 · who 36명까지
async function isOps(tok, uid, ctok, cid) {   // 전체 운영자 · 그 커뮤니티 운영자(기본 DB) · 전용 서버 커뮤니티 운영자(그 서버 표식 = 그 서버가 확인)
  if (await dbGet(DB, `today/admins/${uid}`, tok)) return true;
  if (cid === '_base') return false;
  if (await dbGet(DB, `today/c/${cid}/admins/${uid}`, tok)) return true;
  const url = String((await dbGet(DB, `today/communities/${cid}/db/url`, tok)) || '');
  if (!ctok || !/^https:\/\/[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)$/.test(url)) return false;
  let cu = ''; try { cu = String(JSON.parse(new TextDecoder().decode(b64u(ctok.split('.')[1]))).sub || ''); } catch (_) {}
  if (!/^[\w-]{1,128}$/.test(cu)) return false;
  return !!(await dbGet(url, `today/c/${cid}/admins/${cu}`, ctok)) || !!(await dbGet(url, `today/admins/${cu}`, ctok));   // 읽기 규칙 = 본인 칸만 → 표식이 가짜거나 남의 번호면 null
}
async function dcTm(env, gid, b) {
  const act = String(b.act || ''), ID = /^\d{15,21}$/, nm = (x, n) => String(x || '').replace(/[\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  if (act === 'who') {   // 대강당에 있는 사람(운영 보드 「대강당 n명」)
    if (!ID.test(String(b.hall || ''))) return { err: 'bad request' };
    const ids = (Array.isArray(b.who) ? b.who : []).map(String).filter(x => ID.test(x)).slice(0, 36), inn = [];
    await Promise.all(ids.map(async id => { const r = await dc(env, 'GET', `/guilds/${gid}/voice-states/${id}`); const v = r.ok ? await r.json().catch(() => null) : null; if (v && v.channel_id === String(b.hall)) inn.push(id); }));
    return { in: inn };
  }
  const cl = await dcj(env, 'GET', `/guilds/${gid}/channels`); if (!cl.ok) return { err: `channels ${cl.status}` };
  const L = Array.isArray(cl.j) ? cl.j : [], byId = id => L.find(c => c.id === String(id || ''));
  let cat = byId(b.cat); if (!(cat && cat.type === 4 && /^🏆/.test(cat.name || ''))) cat = null;
  if (act === 'hall' || act === 'open') {
    const tn = nm(b.tn, 60) || '대회', catNm = nm('🏆 ' + tn, 90), hallNm = nm('🏟️ ' + tn, 90);   // 🏟️ 대강당 = 대회 이름 음성 채널(사장님 2026-12-04 · 서버 원래 「대강당」과 헷갈리지 않게)
    if (cat && b.tn && cat.name !== catNm) await dcj(env, 'PATCH', `/channels/${cat.id}`, { name: catNm });
    if (!cat) { const r = await dcj(env, 'POST', `/guilds/${gid}/channels`, { name: catNm, type: 4 }); if (!r.ok || !r.j) return { err: `category ${r.status}` }; cat = r.j; L.push(cat); }
    let hall = byId(b.hall); if (hall && hall.type === 2 && hall.parent_id === cat.id) { if (b.tn && hall.name !== hallNm) await dcj(env, 'PATCH', `/channels/${hall.id}`, { name: hallNm }); } else { const r = await dcj(env, 'POST', `/guilds/${gid}/channels`, { name: hallNm, type: 2, parent_id: cat.id }); if (!r.ok || !r.j) return { err: `hall ${r.status}`, cat: cat.id }; hall = r.j; L.push(hall); }
    const out = { cat: cat.id, hall: hall.id };
    if (act === 'open') {
      out.ch = {};
      for (const t of (Array.isArray(b.teams) ? b.teams : []).slice(0, 2)) {
        const k = String((t && t.k) || ''); if (!/^[\w-]{1,40}$/.test(k)) continue;
        const want = nm(`${nm(t.n, 30) || '팀'} · ${nm(b.label, 30) || '경기'}`, 90);
        let c = byId(t.ch);
        if (c && c.type === 2 && c.parent_id === cat.id) { if (c.name !== want) await dcj(env, 'PATCH', `/channels/${c.id}`, { name: want }); }
        else { const r = await dcj(env, 'POST', `/guilds/${gid}/channels`, { name: want, type: 2, parent_id: cat.id }); if (!r.ok || !r.j) return Object.assign(out, { err: `channel ${r.status}` }); c = r.j; L.push(c); }
        out.ch[k] = c.id;
      }
    }
    return out;
  }
  if (act === 'close' || act === 'end') {
    if (!cat) return { err: 'not ours', deleted: [] };
    const hall = byId(b.hall), kids = L.filter(c => c.parent_id === cat.id), keep = act === 'close' || b.keepHall;
    const want = new Set((Array.isArray(b.chans) ? b.chans : []).map(String));
    const drop = kids.filter(c => !(hall && c.id === hall.id && keep) && (act === 'end' || want.has(c.id)));
    const moved = [];
    if (hall && hall.parent_id === cat.id && keep) for (const id of (Array.isArray(b.who) ? b.who : []).map(String).filter(x => ID.test(x)).slice(0, 12)) {   // 아는 사람 = 대강당으로 먼저(지우면 음성이 끊김)
      const r = await dc(env, 'GET', `/guilds/${gid}/voice-states/${id}`); const v = r.ok ? await r.json().catch(() => null) : null;
      if (v && drop.some(c => c.id === v.channel_id)) { const p = await dcPatch(env, gid, id, hall.id); if (p.ok) moved.push(id); }
    }
    const deleted = [];
    for (const c of drop) { const r = await dcj(env, 'DELETE', `/channels/${c.id}`); if (r.ok || r.status === 404) deleted.push(c.id); }
    if (act === 'end' && !keep) { const r = await dcj(env, 'DELETE', `/channels/${cat.id}`); if (r.ok || r.status === 404) deleted.push(cat.id); }
    delete _gc[gid];
    return { moved, deleted };
  }
  return { err: 'bad act' };
}

// 🎨 2026-11-07 우리 팀 디스코드 서버 꾸미기(관리자 권한을 잠깐 준 동안 한 번 · 다시 돌려도 같은 결과)
//   이름으로 찾아 고치고 없으면 만듦 · 지우는 것 없음(모르는 채널은 그대로 두고 알려 줌) · 1팀/2팀/대기실 이름은 음성 이동이 찾는 이름 그대로
const GOLD = 0xC8AA6E, SITE = 'https://sohada2.github.io/today-naejeon/';
const SETUP = [
  { cat: '📢 안내', chans: [
    { name: '📌┃공지', type: 0, ro: true, topic: '투데이 내전 소식 · 업데이트 안내', post: 'notice' },
    { name: '📖┃사용법', type: 0, ro: true, topic: '처음이면 여기부터 · 설치 · 내전 진행 · 디스코드 연동', post: 'guide' },
  ] },
  { cat: '⚔️ 내전', from: /음성/, chans: [
    { name: '🏠 내전 대기실', type: 2, match: c => LOBBY.test(c.name) || c.name === '일반' },
    { name: '🔵 1팀', type: 2, match: c => T1.test(c.name) },
    { name: '🔴 2팀', type: 2, match: c => T2.test(c.name) },
    { name: '👀 관전석', type: 2, match: c => /관전/.test(c.name) },
  ] },
  { cat: '💬 수다', from: /채팅/, chans: [
    { name: '💬┃잡담', type: 0, topic: '아무 얘기 · 내전 모집', match: c => /일반|잡담/.test(c.name), system: true },
    { name: '🎬┃팟지-자랑', type: 0, topic: '팟지·숨은 영웅 영상 저장해서 올리기', match: c => /팟지/.test(c.name) },
    { name: '🏆┃명예의-전당', type: 0, topic: '오늘의 MVP · 티어 승급 · 펜타킬 박제', match: c => /명예/.test(c.name) },
    { name: '🎮 일반 판', type: 2, match: c => /일반\s*판/.test(c.name) },
  ] },
];
const POSTS = {
  notice: { embeds: [{ color: GOLD, title: '⚔️ 투데이 내전 서버가 열렸어요',
    description: `하루 안에 끝나는 인스턴트 내전 · 롤 클라 옆에 붙는 앱으로 **팀 짜기부터 기록·투표·팟지까지 자동**.\n처음이면 <#GUIDE> 부터 봐 주세요.\n\n[📥 투데이 내전 받기](${SITE})` }] },
  guide: { embeds: [{ color: GOLD, title: '📖 투데이 내전 사용법', url: SITE,
    description: '롤 · 투데이 내전 · 디스코드 앱 **셋 다 켜 두면** 나머지는 앱이 알아서 해요.',
    fields: [
      { name: '① 설치', value: `[홈페이지](${SITE})에서 받기 · 켜 두면 새 버전은 저절로 받아요` },
      { name: '② 모이기', value: '<#LOBBY> 음성 채널에 들어와서 앱에서 방 만들기 · 들어가기' },
      { name: '③ 팀 짜기', value: '방장이 방식(랜덤·드래프트·직접)을 고르고 시작 → 팀이 정해지면 <#T1> · <#T2> 음성 채널로 **자동 이동**' },
      { name: '④ 게임 끝', value: '결과 자동 기록 → 대기실로 **자동 복귀** → MVP·매너왕 투표 → 팟지 영상' },
      { name: '🎧 디스코드 설정', value: '앱 ⚙ 설정 → 디스코드 · 「내 상태 보이기」 · 「음성 채널 자동 나누기」(방장일 때)' },
    ],
    footer: { text: '음성 채널 이름(대기실 · 1팀 · 2팀)을 바꾸면 자동 이동이 못 찾아요' } }] },
};
async function dcj(env, method, p, body) {   // → {ok, status, j} · 429면 한 번 기다렸다 다시
  for (let i = 0; i < 3; i++) {
    const r = await dc(env, method, p, body);
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (r.status !== 429) return { ok: r.ok, status: r.status, j };
    await new Promise(res => setTimeout(res, Math.min(5000, (((j && j.retry_after) || 1) * 1000) | 0)));
  }
  return { ok: false, status: 429, j: null };
}
async function iconUri(url) { const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return `data:image/png;base64,${btoa(s)}`; }
async function discordSetup(env, gid, dry, icon) {   // icon = 서버 아이콘 data URI(없으면 앱 아이콘)
  if (!/^\d{15,21}$/.test(gid)) { const r = await dcj(env, 'GET', '/users/@me/guilds'); return { guilds: (r.j || []).map(x => ({ id: x.id, name: x.name, perm: x.permissions })) }; }   // 서버 번호 없으면 봇이 들어간 서버 목록
  const log = [], step = (what, r) => { log.push(`${r.ok ? '✅' : '❌'} ${what}${r.ok ? '' : ` ${r.status} ${JSON.stringify(r.j || {}).slice(0, 120)}`}`); return r; };
  const g = await dcj(env, 'GET', `/guilds/${gid}`); if (!g.ok) return { err: `guild ${g.status}` };
  if (dry === 'icon') {   // 🎨 2026-11-09 아이콘만 바꿈(서버 아이콘 + 봇 사진) — 채널·안내 글은 안 건드림 · 기본 = 홈페이지 discord-icon.png(512)
    const ic = icon || await iconUri(`${SITE}img/discord-icon.png`);
    step('서버 아이콘', await dcj(env, 'PATCH', `/guilds/${gid}`, { icon: ic }));
    step('봇 프로필 사진', await dcj(env, 'PATCH', '/users/@me', { avatar: ic }));
    return { guild: g.j.name, log };
  }
  const ch = await dcj(env, 'GET', `/guilds/${gid}/channels`); if (!ch.ok) return { err: `channels ${ch.status}` };
  let chans = ch.j;
  if (dry === 'drop') {   // 꾸미기 끝 → 봇 역할을 음성 이동에 필요한 권한만(채널 보기·연결·멤버 이동)으로
    const me = await dcj(env, 'GET', '/users/@me'), roles = await dcj(env, 'GET', `/guilds/${gid}/roles`);
    const mine = (roles.j || []).find(r => r.tags && r.tags.bot_id === (me.j && me.j.id));
    if (!mine) return { err: 'bot role not found' };
    const r = await dcj(env, 'PATCH', `/guilds/${gid}/roles/${mine.id}`, { permissions: '17826816' });
    return { role: mine.name, before: mine.permissions, ok: r.ok, status: r.status, after: r.j && r.j.permissions, msg: r.ok ? null : r.j };
  }
  if (dry) return { guild: g.j.name, chans: chans.map(c => ({ id: c.id, type: c.type, name: c.name, parent: c.parent_id, pos: c.position })) };
  const RO = [{ id: gid, type: 0, allow: '0', deny: '2048' }];   // @everyone 메시지 보내기 막음(읽기 전용)
  const used = new Set(), ids = {}, order = [];
  for (const [ci, S] of SETUP.entries()) {
    let cat = chans.find(c => c.type === 4 && !used.has(c.id) && (c.name === S.cat || (S.from && S.from.test(c.name))));
    if (cat) { if (cat.name !== S.cat) step(`카테고리 ${cat.name} → ${S.cat}`, await dcj(env, 'PATCH', `/channels/${cat.id}`, { name: S.cat })); }
    else { const r = step(`카테고리 ${S.cat} 만듦`, await dcj(env, 'POST', `/guilds/${gid}/channels`, { name: S.cat, type: 4 })); cat = r.j; }
    if (!cat || !cat.id) continue;
    used.add(cat.id); order.push({ id: cat.id, position: ci });
    for (const [k, C] of S.chans.entries()) {
      let c = chans.find(x => x.type === C.type && !used.has(x.id) && (x.name === C.name || (C.match && C.match(x))));
      const want = Object.assign({ name: C.name, parent_id: cat.id }, C.topic ? { topic: C.topic } : {}, C.ro ? { permission_overwrites: RO } : {});
      if (c) step(`${c.name} → ${C.name}`, await dcj(env, 'PATCH', `/channels/${c.id}`, want));
      else { const r = step(`${C.name} 만듦`, await dcj(env, 'POST', `/guilds/${gid}/channels`, Object.assign({ type: C.type }, want))); c = r.j; }
      if (!c || !c.id) continue;
      used.add(c.id); order.push({ id: c.id, position: k });   // 카테고리는 위 PATCH에서 이미 옮김(한꺼번에 순서 맞추기엔 카테고리 바꾸기를 못 넣음)
      ids[C.post || C.name] = c.id;
      if (C.system) ids.system = c.id;
      if (C.type === 2 && /대기실/.test(C.name)) ids.LOBBY = c.id;
      if (/1팀/.test(C.name)) ids.T1 = c.id; if (/2팀/.test(C.name)) ids.T2 = c.id;
    }
  }
  step('순서 맞춤', await dcj(env, 'PATCH', `/guilds/${gid}/channels`, order));
  step('서버 이름·아이콘·환영 메시지 채널', await dcj(env, 'PATCH', `/guilds/${gid}`, Object.assign({ name: '투데이 내전', icon: icon || await iconUri(`${SITE}img/icon.png`) }, ids.system ? { system_channel_id: ids.system } : {})));
  const me = await dcj(env, 'GET', '/users/@me');
  if (me.ok && !me.j.avatar) step('봇 프로필 사진', await dcj(env, 'PATCH', '/users/@me', { avatar: icon || await iconUri(`${SITE}img/icon.png`) }));
  for (const key of ['guide', 'notice']) {   // 안내 글(봇이 쓴 게 있으면 고침 · 없으면 새로)
    const cid = ids[key]; if (!cid) continue;
    const body = JSON.parse(JSON.stringify(POSTS[key]).replace(/<#(GUIDE|LOBBY|T1|T2)>/g, (m, k) => (k === 'GUIDE' ? ids.guide : ids[k]) ? `<#${k === 'GUIDE' ? ids.guide : ids[k]}>` : k === 'LOBBY' ? '내전 대기실' : k === 'T1' ? '1팀' : k === 'T2' ? '2팀' : '사용법'));
    const ms = await dcj(env, 'GET', `/channels/${cid}/messages?limit=20`);
    const mine = ms.ok && me.ok ? (ms.j || []).find(x => x.author && x.author.id === me.j.id) : null;
    step(`${key} 글 ${mine ? '고침' : '올림'}`, await dcj(env, mine ? 'PATCH' : 'POST', mine ? `/channels/${cid}/messages/${mine.id}` : `/channels/${cid}/messages`, body));
  }
  chans = (await dcj(env, 'GET', `/guilds/${gid}/channels`)).j || [];
  const left = chans.filter(c => !used.has(c.id)).map(c => c.name);
  _dg = null;   // 음성 이동이 바뀐 채널 이름을 바로 보게
  return { log, left };
}

async function cleanup(env) {   // 매일: 3일 지난 clips- 릴리스와 태그 지움(앱 KEEP_DAYS와 같음)
  const oldest = new Date(Date.now() + 9 * 3600000 - 6 * 3600000 - (KEEP_DAYS - 1) * 86400000).toISOString().slice(0, 10);   // 한국 새벽 6시 기준 하루
  const oldYear = new Date(Date.now() + 9 * 3600000 - 6 * 3600000 - 365 * 86400000).toISOString().slice(0, 10);
  const r = await gh(env, 'GET', '/releases?per_page=100'); if (!r.ok) return [];
  const gone = [];
  for (const rel of await r.json()) {
    const tk = /^tclips-(\d{4}-\d\d-\d\d)$/.exec(rel.tag_name || '');   // 🏆 대회 영상 = 1년(개인정보 처리방침)
    const mm = tk || /^clips-(\d{4}-\d\d-\d\d)$/.exec(rel.tag_name || ''); if (!mm || mm[1] >= (tk ? oldYear : oldest)) continue;
    const del = await gh(env, 'DELETE', `/releases/${rel.id}`);
    if (del.ok || del.status === 404) { await gh(env, 'DELETE', `/git/refs/tags/${rel.tag_name}`); gone.push(mm[1]); }
  }
  // 🛡️ 2026-12-08 받은 편지함 = 옮기다 남은 것 · 하루 넘은 in- 릴리스 통째로 지움
  if (env.INBOX && env.GH_APP_KEY) {
    const today = new Date(Date.now() + 9 * 3600000 - 6 * 3600000).toISOString().slice(0, 10);
    const ir = await ibx(env, 'GET', '/releases?per_page=100').catch(() => null);
    if (ir && ir.ok) for (const rel of await ir.json()) {
      const m = /^in-(\d{4}-\d\d-\d\d)$/.exec(rel.tag_name || ''); if (!m || m[1] >= today) continue;
      const del = await ibx(env, 'DELETE', `/releases/${rel.id}`);
      if (del && (del.ok || del.status === 404)) { await ibx(env, 'DELETE', `/git/refs/tags/${rel.tag_name}`); gone.push('in-' + m[1]); }
    }
  }
  return gone;
}
export { cleanup, route, discordMove, dcTm, appToken, inboxRel, inboxCommit, ibx, gh, clipRel };   // 뒤 6개 = 시험용(임시 워커에서 직접 부름)
