// 🎟️ v0.1.307 서버 초대장(join.html?c=입장 코드) — 코드로 서버·기간을 읽어 보여 주고 「투데이 내전 열기」 = today-naejeon://join?c=코드(앱이 그 서버로 + 코드 기억 → 롤 로그인 때 묶음)
//   읽는 칸(로그인한 누구나 한 칸씩 · 서버 규칙 그대로): 기본 서버 today/passIdx/{코드} → today/communities/{서버} → (전용 서버면 그 서버) today/c/{서버}/passes/{코드}
//   로그인 = 익명(이 브라우저에 갱신 증표를 남겨 다시 씀 · 못 쓰면 매번 새로) · 서버 모양(로고·강조색) = STYLE(없으면 금색 + 이름 첫 글자)
(() => {
  const BASE = window.TN_BASE;   // 🖧 서버 모양·로그인·읽기 = servers.js(서버 페이지와 같이 씀)
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pm = location.pathname.match(/\/j\/([A-Za-z0-9-]{4,16})\/?$/);   // 🎟️ 짧은 주소 …/j/Q7KM-3XPA(초대장 전용 주소) 또는 …/join.html?c=코드(홈페이지)
  const code = ((pm && pm[1]) || new URLSearchParams(location.search).get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const fmt = c => c.slice(0, 4) + '-' + c.slice(4);
  const MOBILE = window.TN_DEV.mobile, WIN = window.TN_DEV.win;   // 📱 servers.js
  const anon = window.tnAnon, get = window.tnGet;
  function state(title, text, bad) {
    $('ok').hidden = true; document.body.classList.remove('tk-on'); const s = $('state'); s.hidden = false; s.className = 'state' + (bad ? ' bad' : '');
    s.innerHTML = `<b>${esc(title)}</b>${esc(text)}`;
  }
  const look = (id, name) => window.tnLook(id, name, $('logo'), true);   // 🎟️ 2026-12-03 로고만(서버 강조색 안 씀 · 앱 금색)
  // 🎟️ 2026-12-03 배경 = 챔피언 로딩 그림 세 줄이 사선으로 지나감(Data Dragon · 줄마다 두 번 이어 붙여 끊김 없이)
  (() => {
    const C = ['Ahri', 'Yasuo', 'Jinx', 'LeeSin', 'Lux', 'Thresh', 'Ezreal', 'Garen', 'Kaisa', 'Zed', 'Ashe', 'Darius', 'Akali', 'Jhin', 'Leona', 'Vi', 'Yone', 'Seraphine'];
    for (let i = C.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [C[i], C[j]] = [C[j], C[i]]; }
    const row = cs => { const h = cs.map(c => `<img src="https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${c}_0.jpg" alt="" decoding="async">`).join(''); return `<div class="pr">${h}${h}</div>`; };
    const el = document.getElementById('parade'); if (el) el.innerHTML = [0, 1, 2].map(r => row(C.slice(r * 6, r * 6 + 6).concat(C.slice(((r + 1) % 3) * 6, ((r + 1) % 3) * 6 + 4)))).join('');
  })();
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
      { const a = $('about'); a.href = /pages\.dev$/.test(location.hostname) ? `/s/${id}` : `server.html?s=${encodeURIComponent(id)}`; a.textContent = `${name} 서버 소개 보기 →`; a.hidden = false; }   // 🖧 v0.1.308 서버 페이지
      const db = window.tnCdb(info);
      const tok = db ? await anon(db.key) : btok;
      pass = await get(db ? db.url : BASE.db, tok, `today/c/${id}/passes/${code}`);
      document.title = `${name} 서버 초대장 · 투데이 내전`;
      $('title').innerHTML = `<b>${esc(name)}</b> 서버에 초대되었습니다`;
      if (!pass || typeof pass.d !== 'number' || pass.u) $('title').innerHTML = `<b>${esc(name)}</b> 서버 초대장`;
      if (!pass || typeof pass.d !== 'number') { state('사라진 초대장입니다', '운영진이 이 입장 코드를 지웠습니다. 새 초대장을 받아 주세요.', true); return; }
      if (pass.u) { state('이미 사용된 초대장입니다', '이 입장 코드는 다른 롤 계정에 묶였습니다. 초대장은 한 사람만 쓸 수 있습니다.', true); return; }
      $('period').innerHTML = `${dLabel(pass.d)}${pass.d ? '<small>롤에 로그인해 코드가 계정에 묶인 때부터</small>' : ''}`;
      $('code').innerHTML = [...fmt(code)].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join('');   // 🎟️ 2026-12-03 글자가 하나씩 찍힘
      $('ok').hidden = false; document.body.classList.add('tk-on');   // 🎟️ 떼는 칸·구멍·움직임
      try {   // 🏆 2026-12-03 진행 중인 대회가 있으면 입장권에 한 줄(대회 페이지로)
        const base = `today/c/${id}/tourneys`, url = db ? db.url : BASE.db;
        const r = await fetch(`${url}/${base}.json?shallow=true&auth=${tok}`), ks = r.ok ? await r.json() : null;
        for (const k of Object.keys(ks || {}).slice(0, 20)) {
          if ((await get(url, tok, `${base}/${k}/st`).catch(() => null)) !== 'live') continue;
          const nm = await get(url, tok, `${base}/${k}/name`).catch(() => null);
          $('tour-n').textContent = String(nm || '대회').slice(0, 30) + ' 진행 중';
          $('tour').href = /pages\.dev$/.test(location.hostname) ? `/t/${id}?t=${encodeURIComponent(k)}` : `tourney.html?s=${encodeURIComponent(id)}&t=${encodeURIComponent(k)}`;
          $('tour').hidden = false; break;
        }
      } catch (_) {}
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
  window.tnDlLinks([$('dl')]);   // 최신 설치 파일
  main();
})();
