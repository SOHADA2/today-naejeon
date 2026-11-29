// 🎟️ 초대장·🖧 서버 페이지 전용 주소(Cloudflare Pages · https://todaynaejeon.pages.dev/j/입장코드 · /s/서버) 만들기 — 원본 = docs/join·server.html·js·servers.js·img(홈페이지와 같은 파일)
//   사용(리포 루트): node tools/invite-build.cjs → .invite-dist/ → cd worker && npx wrangler@3 pages deploy ../.invite-dist --project-name todaynaejeon --branch main
//   /j/* = 초대장(join) · / = 홈페이지로 · 상대 주소는 <base href="/"> · 이용 약관·처리방침·홈페이지 링크는 홈페이지(GitHub Pages)로
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), D = path.join(R, '.invite-dist'), SITE = 'https://sohada2.github.io/today-naejeon/';
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(path.join(D, 'img', 'server'), { recursive: true });
for (const page of ['join', 'server']) {   // 🎟️ 초대장 /j/코드 · 🖧 서버 페이지 /s/서버(v0.1.308)
  let h = fs.readFileSync(path.join(R, 'docs', page + '.html'), 'utf8');
  h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">')
    .replace('<a href="./">투데이 내전 홈페이지</a>', `<a href="${SITE}">투데이 내전 홈페이지</a>`)
    .replace('<a href="terms.html">이용 약관</a>', `<a href="${SITE}terms.html">이용 약관</a>`)
    .replace('<a href="privacy.html">개인정보 처리방침</a>', `<a href="${SITE}privacy.html">개인정보 처리방침</a>`);
  for (const k of ['<base href="/">', `${SITE}terms.html`, `${SITE}privacy.html`]) if (!h.includes(k)) { console.log('⚠️ 못 바꿈', page, k); process.exit(1); }
  fs.writeFileSync(path.join(D, page + '.html'), h);
  fs.copyFileSync(path.join(R, 'docs', page + '.js'), path.join(D, page + '.js'));
}
fs.copyFileSync(path.join(R, 'docs', 'servers.js'), path.join(D, 'servers.js'));
fs.copyFileSync(path.join(R, 'docs', 'img', 'icon.png'), path.join(D, 'img', 'icon.png'));
for (const f of fs.readdirSync(path.join(R, 'docs', 'img', 'server'))) fs.copyFileSync(path.join(R, 'docs', 'img', 'server', f), path.join(D, 'img', 'server', f));
fs.writeFileSync(path.join(D, '_redirects'), `/j/*  /join  200\n/s/*  /server  200\n/  ${SITE}  302\n`);
fs.writeFileSync(path.join(D, '_headers'), `/*\n  X-Robots-Tag: noindex\n  Referrer-Policy: strict-origin-when-cross-origin\n`);
console.log('만듦', fs.readdirSync(D).join(' '));
