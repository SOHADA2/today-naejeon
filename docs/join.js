// 🎟️ v0.1.307 서버 초대장(join.html?c=입장 코드) — 코드로 서버·기간을 읽어 보여 주고 「투데이 내전 열기」 = today-naejeon://join?c=코드(앱이 그 서버로 + 코드 기억 → 롤 로그인 때 묶음)
//   읽는 칸(로그인한 누구나 한 칸씩 · 서버 규칙 그대로): 기본 서버 today/passIdx/{코드} → today/communities/{서버} → (전용 서버면 그 서버) today/c/{서버}/passes/{코드}
//   로그인 = 익명(이 브라우저에 갱신 증표를 남겨 다시 씀 · 못 쓰면 매번 새로) · 서버 모양(로고·강조색) = STYLE(없으면 금색 + 이름 첫 글자)
(() => {
  const BASE = { db: 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app', key: 'AIzaSyDhVbSzNQ306LUTcPo44Ru9G4_RqV9Dl_E' };
  const STYLE = { queue: { logo: 'img/server/queue.png', ac: '46,230,200' } };   // 로고 = 이 페이지 기준 상대 주소(초대장 전용 주소는 <base href="/">)
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pm = location.pathname.match(/\/j\/([A-Za-z0-9-]{4,16})\/?$/);   // 🎟️ 짧은 주소 …/j/Q7KM-3XPA(초대장 전용 주소) 또는 …/join.html?c=코드(홈페이지)
  const code = ((pm && pm[1]) || new URLSearchParams(location.search).get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fmt = c => c.slice(0, 4) + '-' + c.slice(4);
  const UA = navigator.userAgent || '', MOBILE = /Android|iPhone|iPad|iPod|Mobile|KAKAOTALK.*(Android|iPhone)/i.test(UA) || (navigator.userAgentData && navigator.userAgentData.mobile) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), WIN = /Windows/i.test(UA);   // 📱 아이패드는 맥처럼 보임
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  async function anon(key) {   // 익명 로그인 표식(이 브라우저에 갱신 증표 · 실패하면 새로)
    const rk = 'tn_anon_' + key.slice(-8), rt = ls.get(rk);
    if (rt) { try { const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${key}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt) }); const j = await r.json(); if (j.id_token) return j.id_token; } catch (_) {} }
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) });
    const j = await r.json(); if (j.refreshToken) ls.set(rk, j.refreshToken); return j.idToken;
  }
  const get = async (db, tok, p) => { const r = await fetch(`${db}/${p}.json?auth=${tok}`); if (r.status === 401) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  function state(title, text, bad) {
    $('ok').hidden = true; const s = $('state'); s.hidden = false; s.className = 'state' + (bad ? ' bad' : '');
    s.innerHTML = `<b>${esc(title)}</b>${esc(text)}`;
  }
  function look(id, name) {
    const st = STYLE[id] || {};
    if (st.ac) document.documentElement.style.setProperty('--ac-rgb', st.ac), document.documentElement.style.setProperty('--ac', `rgb(${st.ac})`);
    const L = $('logo');
    if (st.logo) { const im = new Image(); im.alt = name + ' 로고'; im.onload = () => { L.innerHTML = ''; L.appendChild(im); }; im.src = st.logo; }
    L.querySelector('.mono').textContent = (String(name || '?').trim()[0] || '?').toUpperCase();
  }
  const dLabel = d => d ? (d % 7 === 0 ? `${d / 7}주일` : d % 30 === 0 ? `${d / 30}개월` : `${d}일`) : '기간 제한 없음';
  async function main() {
    if (code.length !== 8) { $('title').textContent = '초대장 주소가 올바르지 않습니다'; state('입장 코드를 찾지 못했습니다', '받은 초대장 링크를 그대로 열어 주세요. 주소가 잘렸을 수 있습니다.', true); return; }
    let btok, id, info, pass;
    try {
      btok = await anon(BASE.key);
      id = await get(BASE.db, btok, `today/passIdx/${code}`);
      if (typeof id !== 'string' || !/^[a-z0-9_-]{2,24}$/.test(id)) { $('title').textContent = '없는 초대장입니다'; state('이 입장 코드를 찾지 못했습니다', '운영진에게 초대장을 다시 받아 주세요.', true); return; }
      info = (await get(BASE.db, btok, `today/communities/${id}`)) || {};
      const name = String(info.name || id).slice(0, 20);
      look(id, name);
      const db = info.db && /^https:\/\/[a-z0-9-]+\.(asia-southeast1\.firebasedatabase\.app|firebaseio\.com)$/.test(info.db.url || '') && info.db.key ? info.db : null;
      const tok = db ? await anon(db.key) : btok;
      pass = await get(db ? db.url : BASE.db, tok, `today/c/${id}/passes/${code}`);
      document.title = `${name} 서버 초대장 · 투데이 내전`;
      $('title').innerHTML = `<b>${esc(name)}</b> 서버에 초대되었습니다`;
      if (!pass || typeof pass.d !== 'number' || pass.u) $('title').innerHTML = `<b>${esc(name)}</b> 서버 초대장`;
      if (!pass || typeof pass.d !== 'number') { state('사라진 초대장입니다', '운영진이 이 입장 코드를 지웠습니다. 새 초대장을 받아 주세요.', true); return; }
      if (pass.u) { state('이미 사용된 초대장입니다', '이 입장 코드는 다른 롤 계정에 묶였습니다. 초대장은 한 사람만 쓸 수 있습니다.', true); return; }
      $('period').innerHTML = `${dLabel(pass.d)}${pass.d ? '<small>롤에 로그인해 코드가 계정에 묶인 때부터</small>' : ''}`;
      $('code').textContent = fmt(code);
      $('ok').hidden = false;
      if (MOBILE || !WIN) {   // 📱 휴대폰·태블릿 = 앱을 못 엶 → PC에서 열라는 안내 + 링크 복사 · 맥 등 = Windows 전용
        $('btns').hidden = true; $('pc-only').hidden = false;
        $('hint').textContent = 'PC에서 이 링크를 열고 「투데이 내전 열기」를 누르면 됩니다 · 입장 코드는 PC 앱에 직접 넣어도 됩니다';
        if (!MOBILE) { $('pc-t').textContent = 'Windows PC에서 열어 주세요'; $('pc-d').textContent = '투데이 내전은 Windows용 앱입니다 · 롤을 하는 Windows PC에서 이 링크를 열어 주세요'; }
      }
    } catch (e) { $('title').textContent = '초대장을 불러오지 못했습니다'; state('잠시 뒤 다시 열어 주세요', '인터넷 연결을 확인해 주세요. (' + (e && e.message || '오류') + ')', true); }
  }
  // 복사 · 앱 열기(설치 안 됐으면 페이지가 그대로 = 안내)
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(fmt(code)) : Promise.reject()).then(() => true, () => false);
  $('link').onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(location.href); ok = true; } catch (_) {} $('link').textContent = ok ? '복사했습니다 · PC로 보내 주세요' : '주소창의 링크를 길게 눌러 복사해 주세요'; setTimeout(() => { $('link').textContent = '초대장 링크 복사'; }, 2500); };
  $('copy').onclick = async () => { const ok = await copy(); $('copy').textContent = ok ? '복사됨' : '복사 안 됨'; setTimeout(() => { $('copy').textContent = '복사'; }, 1600); };
  $('open').onclick = e => {
    e.preventDefault(); copy();
    let left = false; const onBlur = () => { left = true; }; window.addEventListener('blur', onBlur, { once: true });
    location.href = `today-naejeon://join?c=${code}`;
    const h = $('hint'); h.className = 'hint ok'; h.textContent = '투데이 내전을 여는 중입니다 · 브라우저가 물으면 「열기」를 눌러 주세요';
    setTimeout(() => { if (!left && document.hasFocus()) { h.className = 'hint'; h.textContent = '앱이 열리지 않으면 아직 설치되지 않은 것입니다 · 「설치하기」로 설치한 뒤 다시 눌러 주세요 (코드는 복사해 두었습니다)'; } }, 2200);
  };
  // 최신 설치 파일로 바로 받기(홈페이지와 같음)
  fetch('https://api.github.com/repos/SOHADA2/today-naejeon/releases/latest').then(r => r.ok ? r.json() : Promise.reject()).then(d => {
    const a = (d.assets || []).find(x => /setup.*\.exe$/i.test(x.name)); if (a && a.browser_download_url) $('dl').href = a.browser_download_url;
  }).catch(() => {});
  main();
})();
