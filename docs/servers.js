// 🖧 서버(커뮤니티)마다 모양 — 초대장(join.html)·서버 페이지(server.html)가 같이 씀
//   logo = docs/img/server/{서버}.png(원형 · 투명 배경) · ac = 강조색 "R,G,B" · 없는 서버 = 금색 + 이름 첫 글자
//   ⚠️ 새 서버 = 여기 한 줄 + 로고 파일 → GitHub Pages(push) + 초대장 주소(node tools/invite-build.cjs → pages deploy) 둘 다
window.TN_SERVERS = {
  queue: { logo: 'img/server/queue-c.svg', ac: '46,230,200' },   // ⭕ 2026-12-14 원형 칸 = 링 중심이 원 중심 · 꼬리 끝이 가장자리(queue-c.svg · notes/queue-logo/lockup-ideas/circle-export.cjs)
};
window.TN_BASE = { db: 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app', key: 'AIzaSyDhVbSzNQ306LUTcPo44Ru9G4_RqV9Dl_E' };
// 익명 로그인 표식(이 브라우저에 갱신 증표를 남겨 다시 씀 · 못 쓰면 새로) · 한 칸 읽기(막혔으면 null)
window.tnAnon = async key => {
  const rk = 'tn_anon_' + key.slice(-8); let rt = null; try { rt = localStorage.getItem(rk); } catch (_) {}
  if (rt) { try { const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${key}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt) }); const j = await r.json(); if (j.id_token) return j.id_token; } catch (_) {} }
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
  const j = await r.json(); if (j.refreshToken) try { localStorage.setItem(rk, j.refreshToken); } catch (_) {}
  return j.idToken;
};
window.tnGet = async (db, tok, p) => { const r = await fetch(`${db}/${p}.json?auth=${tok}`); if (r.status === 401) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
window.tnCdb = info => info && info.db && /^https:\/\/[a-z0-9-]+\.(asia-southeast1\.firebasedatabase\.app|firebaseio\.com)$/.test(info.db.url || '') && info.db.key ? info.db : null;
// 서버 모양 입히기(강조색 · 로고 · 첫 글자)
window.tnLook = (id, name, logoEl, noColor) => {
  const st = window.TN_SERVERS[id] || {};
  if (st.ac && !noColor) { document.documentElement.style.setProperty('--ac-rgb', st.ac); document.documentElement.style.setProperty('--ac', `rgb(${st.ac})`); }
  const m = logoEl.querySelector('.mono'); if (m) m.textContent = (String(name || '?').trim()[0] || '?').toUpperCase();
  if (st.logo) { const im = new Image(); im.alt = name + ' 로고'; im.onload = () => { logoEl.innerHTML = ''; logoEl.appendChild(im); }; im.src = st.logo; }
};
// 기기 — 휴대폰·태블릿(아이패드는 맥 + 터치) / Windows
window.TN_DEV = (() => { const UA = navigator.userAgent || ''; return { mobile: /Android|iPhone|iPad|iPod|Mobile/i.test(UA) || !!(navigator.userAgentData && navigator.userAgentData.mobile) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), win: /Windows/i.test(UA) }; })();
// 최신 설치 파일 주소(GitHub 최신 릴리스 setup.exe · 실패하면 릴리스 페이지 그대로)
window.tnDlLinks = els => fetch('https://api.github.com/repos/SOHADA2/today-naejeon/releases/latest').then(r => r.ok ? r.json() : Promise.reject()).then(d => {
  const a = (d.assets || []).find(x => /setup.*\.exe$/i.test(x.name)); if (a && a.browser_download_url) els.forEach(el => { if (el) el.href = a.browser_download_url; });
}).catch(() => {});
