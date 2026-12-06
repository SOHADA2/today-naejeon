// 📥 2026-12-03 설치 파일 받기(todaynaejeon.pages.dev/dl) — 큐 홈페이지·초대장·서버 페이지의 「설치」 버튼
//   GitHub 최신 릴리스의 setup.exe를 이 주소로 그대로 흘려보냄(받는 사람에게 GitHub 주소가 안 보임 · 파일은 같음)
//   최신 파일 이름 = latest.yml(자동 업데이트가 읽는 파일 · API 횟수 제한 없음) · 실패하면 릴리스 페이지로
//   배포 = Cloudflare Pages 함수 — `cd pages && npx wrangler@3 pages deploy ../.invite-dist --project-name todaynaejeon --branch main --commit-dirty=true`
const REL = 'https://github.com/SOHADA2/today-naejeon/releases/latest';

export async function onRequest({ request }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('', { status: 405 });
  try {
    const y = await fetch(`${REL}/download/latest.yml`, { cf: { cacheTtl: 120, cacheEverything: true } });
    if (!y.ok) throw new Error('yml ' + y.status);
    const m = /^path:\s*(\S+\.exe)\s*$/m.exec(await y.text());
    if (!m || !/^[\w.-]+\.exe$/.test(m[1])) throw new Error('no path');
    const name = m[1];
    // 🎟️ v0.1.388 초대장에서 받기(/dl?c=입장코드) = 내려받는 파일 이름에 「-join-코드」 → 설치 프로그램이 앱에 넘겨 처음부터 그 서버로(build/installer.nsh)
    const code = (new URL(request.url).searchParams.get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const fname = code.length === 8 ? name.replace(/\.exe$/i, `-join-${code}.exe`) : name;
    const h = {}; const rg = request.headers.get('range'); if (rg) h.range = rg;   // 이어 받기
    const r = await fetch(`${REL}/download/${name}`, { method: request.method, headers: h, redirect: 'follow' });
    if (!r.ok && r.status !== 206) throw new Error('exe ' + r.status);
    const out = new Headers({ 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${fname}"`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' });
    for (const k of ['content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) { const v = r.headers.get(k); if (v) out.set(k, v); }
    return new Response(request.method === 'HEAD' ? null : r.body, { status: r.status, headers: out });
  } catch (_) {
    return Response.redirect(REL, 302);
  }
}
