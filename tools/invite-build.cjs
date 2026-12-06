// 🎟️ 초대장·🖧 서버 페이지 전용 주소(Cloudflare Pages · https://todaynaejeon.pages.dev/j/입장코드 · /s/서버) 만들기 — 원본 = docs/join·server.html·js·servers.js·img(홈페이지와 같은 파일)
//   사용(리포 루트): node tools/invite-build.cjs → .invite-dist/ → cd pages && npx wrangler@3 pages deploy ../.invite-dist --project-name todaynaejeon --branch main --commit-dirty=true
//     ⚠️ 2026-12-03부터 `cd pages`(설치 파일 받기 함수 pages/functions/dl.js가 같이 올라감 · 예전 `cd worker`로 올리면 /dl이 빠짐)
//   🟦 2026-12-03 /queue = 큐 전용 홈페이지 · 이 주소 안에서는 GitHub 주소가 안 보이게: 설치 = /dl · 약관·처리방침 = 이 주소에 사본 · 공유 그림 = 이 주소
//   /j/* = 초대장(join) · / = 홈페이지로 · 상대 주소는 <base href="/"> · 이용 약관·처리방침·홈페이지 링크는 홈페이지(GitHub Pages)로
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), D = path.join(R, '.invite-dist'), SITE = 'https://sohada2.github.io/today-naejeon/';
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, 'img', 'server'), { recursive: true });
const REL = 'https://github.com/SOHADA2/today-naejeon/releases/latest', OGI = 'https://sohada2.github.io/today-naejeon/img/';
for (const page of ['join', 'tourney']) {   // 🗑️ 2026-12-03 서버 소개(/s/)·큐 홈페이지(/queue) 뺌 ·   // 🎟️ 초대장 /j/코드 · 🖧 서버 페이지 /s/서버(v0.1.308) · 🏆 대회 /t/서버(2026-12-01 시안) · 🟦 큐 홈페이지 /queue
  let h = fs.readFileSync(path.join(R, 'docs', page + '.html'), 'utf8');
  h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">')
    .replace(/<a href="\.\/">투데이 내전 홈페이지<\/a>\s*·\s*/, '')   // 🟦 이 주소 안에서는 GitHub 홈페이지 링크 안 보임
    .split(REL).join('/dl').split(OGI).join('https://todaynaejeon.pages.dev/img/');   // 약관·처리방침(terms.html·privacy.html) = 상대 주소 그대로 → 아래 사본
  for (const k of ['<base href="/">']) if (!h.includes(k)) { console.log('⚠️ 못 바꿈', page, k); process.exit(1); }
  if (/github\.com\/SOHADA2|sohada2\.github\.io\/today-naejeon\/(terms|privacy)/i.test(h)) { console.log('⚠️ GitHub 주소 남음', page); process.exit(1); }
  fs.writeFileSync(path.join(D, page + '.html'), h);
  fs.copyFileSync(path.join(R, 'docs', page + '.js'), path.join(D, page + '.js'));
}
// 설치 버튼 = /dl(pages/functions/dl.js) — servers.js의 GitHub 최신 파일 찾기를 덮어씀
fs.writeFileSync(path.join(D, 'servers.js'), fs.readFileSync(path.join(R, 'docs', 'servers.js'), 'utf8') + "\n// 🟦 todaynaejeon.pages.dev = 설치 파일을 이 주소(/dl)로\n// 🎟️ v0.1.388 초대장(/j/코드 · ?c=)에서 받으면 /dl?c=코드 = 설치 파일 이름에 코드 → 앱이 처음부터 그 서버로\nwindow.tnDlLinks = els => { const m = location.pathname.match(/^\\/j\\/([A-Za-z0-9-]{4,16})/) || location.search.match(/[?&]c=([A-Za-z0-9-]{4,16})/); const c = m ? m[1].toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; const u = c.length === 8 ? '/dl?c=' + c : '/dl'; els.forEach(el => { if (el) el.href = u; }); };\n");
// 📜 약관·처리방침 사본(이 주소 안에서 열림 · 「홈페이지」 돌아가기 = 뒤로)
for (const page of ['terms', 'privacy']) {
  let h = fs.readFileSync(path.join(R, 'docs', page + '.html'), 'utf8');
  h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">')
    .replace('<a class="back" href="./">← 투데이 내전 홈페이지</a>', '<a class="back" href="/queue" onclick="if (history.length > 1) { history.back(); return false; }">← 돌아가기</a>');
  if (!h.includes('<base href="/">') || !h.includes('← 돌아가기')) { console.log('⚠️ 못 바꿈', page); process.exit(1); }
  fs.writeFileSync(path.join(D, page + '.html'), h);
}
// 🛡️ 2026-12-04 운영 보드도 이 주소(/admin/ · 사장님: 진입 링크에 GitHub 아이디가 보임) — docs/admin 통째(tourney.js = 대회 페이지도 읽음) · 옛 GitHub 주소는 go.js가 여기로 넘김
fs.cpSync(path.join(R, 'docs', 'admin'), path.join(D, 'admin'), { recursive: true });
{ const h = fs.readFileSync(path.join(D, 'admin', 'index.html'), 'utf8'); if (/sohada2|github\.com\/SOHADA2/i.test(h.replace(/<!--[\s\S]*?-->/g, ''))) { console.log('⚠️ 운영 보드에 GitHub 주소 남음'); process.exit(1); } }
for (const f of ['icon.png', 'brand-title.png', 'mark.png']) fs.copyFileSync(path.join(R, 'docs', 'img', f), path.join(D, 'img', f));   // 🎟️ 초대장 글자 로고·마크
for (const f of fs.readdirSync(path.join(R, 'docs', 'img', 'server'))) fs.copyFileSync(path.join(R, 'docs', 'img', 'server', f), path.join(D, 'img', 'server', f));
fs.mkdirSync(path.join(D, 'img', 'og'), { recursive: true }); for (const f of fs.readdirSync(path.join(R, 'docs', 'img', 'og'))) fs.copyFileSync(path.join(R, 'docs', 'img', 'og', f), path.join(D, 'img', 'og', f));   // 🎟️ 초대장 링크 미리보기 그림(pages/functions/j/[code].js)
fs.writeFileSync(path.join(D, '_redirects'), `/j/*  /join  200\n/t/*  /tourney  200\n/s/*  /t/:splat  302\n/queue  /t/queue  302\n/  ${SITE}  302\n`);
fs.writeFileSync(path.join(D, '_headers'), `/*\n  X-Robots-Tag: noindex\n  Referrer-Policy: strict-origin-when-cross-origin\n`);
console.log('만듦', fs.readdirSync(D).join(' '));
