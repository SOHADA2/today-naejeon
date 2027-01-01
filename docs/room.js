// 📣 2026-12-27 구인 글 버튼이 여는 화면 — /r/방?g=게임(시험 = room.html?id=방&g=게임) · 방 자료 = /api/room/방(pages/functions/api/room)
//   앱 열기 = today-naejeon://room?id=방 → 앱 main.js roomFromLink(롤 로그인 전이면 앱이 기억했다가 들어감 · 비밀번호·동의도 앱이 물어봄)
//   ⚠️ n = 방에 있는 사람(관전 포함) → 정원이 찼어도 막지 않음(앱이 관전으로 넣음) · 저절로 열기만 안 함
(() => {
  const VER = 3, $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), G = { sr: ['협곡 내전', 10], mayhem: ['아수라장 내전', 10], n2400: ['아수라장', 5], n450: ['칼바람 나락', 5], n440: ['자유 랭크', 5] };
  const id = ((/\/r\/([\w-]{1,40})\/?$/.exec(location.pathname) || [])[1] || Q.get('id') || '').replace(/[^\w-]/g, ''), k = G[Q.get('g')] ? Q.get('g') : 'mayhem', [game, cap] = G[k], pc = !window.TN_DEV.mobile && window.TN_DEV.win;
  const t0 = Date.now(), LOOK = 10 * 60e3; let shown = '', auto = false, over = false, said = 0;
  const pic = n => { const u = `img/rc/${k}-${n}.jpg?v=${VER}`; if (shown === u) return; shown = u; $('pic').hidden = false; $('pic').src = u; $('bg').style.backgroundImage = `url("${u}")`; };
  const hint = (t, on) => { $('hint').textContent = t || ''; $('hint').className = on ? 'hint on' : 'hint'; };
  function open(me) {   // me = 사람이 누름
    said = Date.now(); let left = false; const off = () => { left = true; }; window.addEventListener('blur', off, { once: true });
    hint('큐매치를 여는 중입니다 · 브라우저가 물으면 「열기」를 눌러 주세요', true);
    location.href = `today-naejeon://room?id=${id}`;
    setTimeout(() => { window.removeEventListener('blur', off); if (over) return; if (left) hint('큐매치에서 이어서 진행해 주세요', true); else if (me) hint('앱이 열리지 않으면 아직 설치되지 않은 것입니다 · 설치한 뒤 다시 눌러 주세요'); else hint('위 버튼을 누르면 이 방으로 들어갑니다'); }, 2600);
  }
  function draw(v) {
    if (v.gone) { over = true; pic('end'); $('pic').alt = `${game} 모집이 끝났습니다`; $('title').textContent = '끝난 모집입니다'; $('sub').textContent = '방이 닫혔습니다 · 디스코드에서 다른 구인 글을 찾아 주세요'; $('btns').hidden = $('new').hidden = true; hint(''); return; }
    const n = Math.max(1, Math.min(cap, v.n || 1)), full = v.n >= cap, shut = v.n >= 14; over = false;   // 14 = 앱 main.js ROOM_MAX(뛰는 10 + 관전 4)
    pic(n); $('pic').alt = `${game} ${n}/${cap}명`; $('title').textContent = v.name; document.title = `${v.name} · ${game}`;
    $('sub').textContent = [v.priv && '비밀번호가 있는 방입니다. 방장에게 물어봐 주세요.', shut ? '지금은 방이 꽉 찼습니다. 자리가 나면 들어갈 수 있습니다.' : full && '자리가 없으면 관전으로 들어갑니다.'].filter(Boolean).join(' ');
    if (!pc) { hint('큐매치는 Windows PC에서 롤과 함께 쓰는 앱입니다. PC에서 이 링크를 열어 주세요.', true); return; }
    $('btns').hidden = $('new').hidden = false;
    if (!auto) { auto = true; if (!full && !Q.has('stay')) open(false); else hint('위 버튼을 누르면 이 방으로 들어갑니다'); }
  }
  async function load() {
    const v = await fetch(`/api/room/${id}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (v && (v.gone || v.name)) return draw(v);
    if (!shown) { $('pic').hidden = true; $('title')   // 인원을 모르면 그림(숫자)을 안 보임
     .textContent = `${game} 모집`; if (pc) { $('btns').hidden = $('new').hidden = false; if (Date.now() - said > 3000) hint('인원을 불러오지 못했습니다 · 들어가기는 그대로 할 수 있습니다'); } }
  }
  $('go').onclick = e => { e.preventDefault(); open(true); };
  if (!id) return draw({ gone: true });
  window.tnDlLinks([$('dl')]);
  load();
  setInterval(() => { if (!document.hidden && Date.now() - t0 < LOOK) load(); }, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - t0 >= LOOK) load(); });
})();
