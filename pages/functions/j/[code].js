// 🎟️ 2026-12-03 초대장(/j/코드) 링크 미리보기 — 카톡·디스코드가 이 주소를 읽을 때 그 코드의 서버 이름·그림을 넣어 줌
//   코드 → 기본 서버 today/passIdx/{코드}(서버 id) → today/communities/{id}/name → og:title·og:image(/img/og/{id}.png · 없으면 invite.png)
//   읽기 = 익명 로그인 하나(갱신 증표 = Pages 비밀값 TN_ANON_RT · 없거나 실패하면 기본 미리보기) · 화면은 join.html 그대로(join.js가 다시 확인)
const DB = 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app';
const KEY = 'AIzaSyDhVbSzNQ306LUTcPo44Ru9G4_RqV9Dl_E';   // 웹 공개 키(docs/servers.js와 같음)
const OG = { queue: 1 };   // docs/img/og/{id}.png가 있는 서버
const VER = '1';           // 그림을 바꾸면 올림(카톡이 옛 그림을 붙잡지 않게)
let tok = null, tokAt = 0;

async function token(env) {
  if (tok && Date.now() - tokAt < 50 * 60e3) return tok;
  if (!env.TN_ANON_RT) return null;
  const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${KEY}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(env.TN_ANON_RT) });
  const j = await r.json().catch(() => ({}));
  if (!j.id_token) return null;
  tok = j.id_token; tokAt = Date.now();
  return tok;
}
async function get(p, t) {
  const r = await fetch(`${DB}/${p}.json?auth=${t}`, { cf: { cacheTtl: 60 } });
  return r.ok ? r.json() : null;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function onRequestGet({ request, env, params }) {
  const page = await env.ASSETS.fetch(new URL('/join', request.url));
  const code = String(params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  let id = null, name = null;
  if (code.length === 8) {
    try {
      const t = await Promise.race([token(env), new Promise(r => setTimeout(() => r(null), 1500))]);
      if (t) {
        const s = await get(`today/passIdx/${code}`, t);
        if (typeof s === 'string' && /^[a-z0-9_-]{2,24}$/.test(s)) { id = s; const n = await get(`today/communities/${s}/name`, t); if (typeof n === 'string') name = n.slice(0, 20); }
      }
    } catch (_) {}
  }
  const origin = new URL(request.url).origin;
  const img = `${origin}/img/og/${id && OG[id] ? id : 'invite'}.png?v=${VER}`;
  const title = name ? `${name} 서버 초대장 · 투데이 내전` : '서버 초대장 · 투데이 내전';
  const desc = name ? `${name} 서버에 초대되었습니다 · PC에서 링크를 열고 「투데이 내전 열기」를 누르세요` : '초대받은 서버로 바로 들어가세요 · PC에서 링크를 열고 「투데이 내전 열기」를 누르세요';
  const set = (sel, v) => ({ element(e) { e.setAttribute('content', v); } });
  const out = new HTMLRewriter()
    .on('meta[property="og:title"]', set(0, title))
    .on('meta[property="og:description"]', set(0, desc))
    .on('meta[name="description"]', set(0, desc))
    .on('meta[property="og:image"]', set(0, img))
    .on('meta[property="og:image"]', { element(e) { e.after(`<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta property="og:url" content="${esc(request.url)}">`, { html: true }); } })
    .on('title', { element(e) { e.setInnerContent(title); } })
    .transform(page);
  const h = new Headers(out.headers); h.set('cache-control', 'no-store');
  return new Response(out.body, { status: 200, headers: h });
}
