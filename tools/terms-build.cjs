// 📜 이용 약관 만들기 — 원본 desktop/terms-text.js 하나에서
//   docs/terms.html(홈페이지) · build/terms.txt(설치 프로그램 약관 화면 · UTF-8 BOM · CRLF) · build/installer.nsh의 TN_TERMS_VER · main.js의 TERMS_VER를 맞춤
//   사용(리포 루트): node tools/terms-build.cjs   (멱등 · 바뀐 파일만 씀)
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const T = require(path.join(R, 'desktop', 'terms-text.js'));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const link = s => esc(s).replace(/(https:\/\/[^\s<)]+)/g, '<a href="$1" rel="noopener">$1</a>');
const [y, m, d] = T.ver.slice(0, 10).split('-').map(Number);   // ver = 「YYYY-MM-DD」 또는 같은 날 고친 「YYYY-MM-DD.n」
const verKo = `${y}년 ${m}월 ${d}일`;
const SITE = 'https://sohada2.github.io/today-naejeon/';
const write = (f, s) => { const p = path.join(R, f); const old = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; if (old === s) { console.log('그대로', f); return; } fs.writeFileSync(p, s); console.log('씀', f); };

// ① 홈페이지 = 개인정보 처리방침과 같은 모양(머리 스타일을 거기서 가져옴)
const priv = fs.readFileSync(path.join(R, 'docs', 'privacy.html'), 'utf8');
const style = (priv.match(/<style>[\s\S]*?<\/style>/) || [''])[0].replace('/* 🔐 v0.1.236 개인정보 처리방침 — 홈페이지(index.html)와 같은 색·글꼴 · 글 위주 한 쪽 */', '/* 📜 이용 약관 — tools/terms-build.cjs가 desktop/terms-text.js로 만듦(직접 고치지 말 것) · 모양은 개인정보 처리방침과 같음 */');
const body = T.sections.map(s => `    <h2>${esc(s.h)}</h2>\n` + (s.p || []).map(x => `    <p>${link(x)}</p>\n`).join('') + (s.ol ? `    <ol>\n${s.ol.map(x => `      <li>${link(x)}</li>`).join('\n')}\n    </ol>\n` : '') + (s.p2 || []).map(x => `    <p>${link(x)}</p>\n`).join('')).join('');
const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>이용 약관 · 투데이 내전</title>
<meta name="description" content="투데이 내전 앱을 쓰는 조건을 안내합니다.">
<meta name="theme-color" content="#0a0e12">
<meta name="color-scheme" content="dark">
<link rel="icon" href="img/icon.png">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
${style}
</head>
<body>
<header>
  <div class="wrap">
    <a class="back" href="./">← 투데이 내전 홈페이지</a>
    <h1>${esc(T.title.replace('투데이 내전 ', ''))}</h1>
    <p class="lead">${esc(T.lead)}</p>
    <p class="date">시행일 ${verKo} · <a href="privacy.html">개인정보 처리방침</a></p>
  </div>
</header>
<main>
  <div class="wrap">
${body}  </div>
</main>
<footer>
  <div class="wrap">
    <p>${esc(T.legal)}</p>
  </div>
</footer>
</body>
</html>
`;
write('docs/terms.html', html);

// ② 설치 프로그램 약관 화면(NSIS 글 상자 · UTF-8 BOM · CRLF)
const lines = [T.title, `시행일 ${verKo}`, '', T.lead, ''];
for (const s of T.sections) { lines.push(s.h); for (const x of s.p || []) lines.push(x); (s.ol || []).forEach((x, i) => lines.push(`  ${i + 1}. ${x}`)); for (const x of s.p2 || []) lines.push(x); lines.push(''); }
lines.push(`전문(홈페이지) ${SITE}terms.html`, `개인정보 처리방침 ${SITE}privacy.html`, '', T.legal, '');
write('build/terms.txt', '﻿' + lines.join('\r\n'));

// ③ 설치 프로그램이 「설치하며 동의함」 표시에 쓰는 버전 · 앱이 비교하는 버전
const nshP = path.join(R, 'build', 'installer.nsh'); let nsh = fs.readFileSync(nshP, 'utf8');
const def = `!define TN_TERMS_VER "${T.ver}"`;
nsh = /!define TN_TERMS_VER "[^"]*"/.test(nsh) ? nsh.replace(/!define TN_TERMS_VER "[^"]*"/, def) : nsh;
if (!nsh.includes(def)) { console.log('⚠️ build/installer.nsh에 TN_TERMS_VER 줄이 없음'); process.exitCode = 1; } else write('build/installer.nsh', nsh);
const mainP = path.join(R, 'main.js'); const mj = fs.readFileSync(mainP, 'utf8');
const m2 = mj.match(/const TERMS_VER = '([^']*)'/);
if (!m2) { console.log('⚠️ main.js에 TERMS_VER가 없음'); process.exitCode = 1; }
else if (m2[1] !== T.ver) { write('main.js', mj.replace(/const TERMS_VER = '[^']*'/, `const TERMS_VER = '${T.ver}'`)); }
else console.log('그대로 main.js TERMS_VER', T.ver);
