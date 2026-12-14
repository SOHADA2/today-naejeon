// 🎟️ v0.1.307 서버 초대장(join.html?c=입장 코드) — 코드로 서버·기간을 읽어 보여 주고 「투데이 매치 열기」 = today-naejeon://join?c=코드(앱이 그 서버로 + 코드 기억 → 롤 로그인 때 묶음)
//   읽는 칸(로그인한 누구나 한 칸씩 · 서버 규칙 그대로): 기본 서버 today/passIdx/{코드} → today/communities/{서버} → (전용 서버면 그 서버) today/c/{서버}/passes/{코드}
//   로그인 = 익명(이 브라우저에 갱신 증표를 남겨 다시 씀 · 못 쓰면 매번 새로) · 서버 모양(로고·강조색) = STYLE(없으면 금색 + 이름 첫 글자)
(() => {
  const BASE = window.TN_BASE;   // 🖧 서버 모양·로그인·읽기 = servers.js(서버 페이지와 같이 씀)
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pm = location.pathname.match(/\/j\/([A-Za-z0-9-]{4,16})\/?$/);   // 🎟️ 짧은 주소 …/j/Q7KM-3XPA(초대장 전용 주소) 또는 …/join.html?c=코드(홈페이지)
  const code = ((pm && pm[1]) || new URLSearchParams(location.search).get('c') || (new URLSearchParams(location.search).get('demo') === 'queue' ? 'ABCD2345' : '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const DEMO = new URLSearchParams(location.search).get('demo') === 'queue';   // 🎬 2026-12-13 시연(서버에 안 붙음 · 가짜 코드 ABCD-2345 · 큐 톤·움직임 보기용)
  const fmt = c => c.slice(0, 4) + '-' + c.slice(4);
  const MOBILE = window.TN_DEV.mobile, WIN = window.TN_DEV.win;   // 📱 servers.js
  const anon = window.tnAnon, get = window.tnGet;
  function state(title, text, bad, ch) {   // 🧸 2026-12-13 ch = 큐 캐릭터 자세(큐 서버 톤일 때만 · img/server/char/{ch}.png)
    $('ok').hidden = true; document.body.classList.remove('tk-on'); const s = $('state'); s.hidden = false; s.className = 'state' + (bad ? ' bad' : '');
    const q = ch && document.body.classList.contains('q');
    s.innerHTML = `${q ? `<img class="qch" src="img/server/char/${ch}.png" alt="">` : ''}<b>${esc(title)}</b>${esc(text)}`;
  }
  const look = (id, name) => window.tnLook(id, name, $('logo'), true);   // 🎟️ 2026-12-03 로고만(서버 강조색 안 씀 · 앱 금색)
  // 🎟️ 2026-12-03 배경 = 챔피언 로딩 그림 세 줄이 사선으로 지나감(Data Dragon · 줄마다 두 번 이어 붙여 끊김 없이)
  (() => {
    const C = ['Ahri', 'Yasuo', 'Jinx', 'LeeSin', 'Lux', 'Thresh', 'Ezreal', 'Garen', 'Kaisa', 'Zed', 'Ashe', 'Darius', 'Akali', 'Jhin', 'Leona', 'Vi', 'Yone', 'Seraphine'];
    for (let i = C.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [C[i], C[j]] = [C[j], C[i]]; }
    const row = cs => { const h = cs.map(c => `<img src="https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${c}_0.jpg" alt="" decoding="async">`).join(''); return `<div class="pr">${h}${h}</div>`; };
    const el = document.getElementById('parade'); if (el) el.innerHTML = [0, 1, 2].map(r => row(C.slice(r * 6, r * 6 + 6).concat(C.slice(((r + 1) % 3) * 6, ((r + 1) % 3) * 6 + 4)))).join('');
  })();
  // 🎬 2026-12-13 큐 초대장 움직임(join.html 「큐 초대장 움직임」 주석) — qFx.start() = 큐 서버로 확인된 때 · qFx.ready() = 입장권 내용이 다 찬 때(또는 오류 화면)
  //   둘 다 되면 입장권 뽑기 · 처음이면 그 전에 로고 영상 → 마지막 Q가 로고 칸으로 날아 들어감 · 캡처용 = ?intro=1(다시 보기) · window.__qfx(상태)
  const qFx = (() => {
    const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const FINE = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    const KEY = 'tn-qinv-intro', QS = new URLSearchParams(location.search);
    let on = false, isReady = false, fly = null, waitSwap = null, done = false, introOn = false;
    const B = document.body;
    const land = () => { const lg = $('logo'); lg.classList.remove('qland'); void lg.offsetWidth; lg.classList.add('qland'); };
    function reveal() {   // 번호표 뽑기(+ 날아 들어가는 Q)
      if (done) return; done = true;
      B.style.setProperty('--qd', fly ? '1.05s' : '0.95s');
      if (fly) {   // 도착 자리 = 로고 그림 칸 · ⭕ 2026-12-14 날아가는 그림(queue.png = 512칸에 배율 0.9 · 점 259,214가 가운데)이 로고 그림(queue-c.svg = 배율 0.848 · 링 중심 214,214가 가운데)과 같은 모양으로 내려앉게
        const im = $('logo').querySelector('img'); B.classList.add('qfly');
        if (im) {
          const r = im.getBoundingClientRect(), cs = getComputedStyle(im), pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight), pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
          const cw = r.width - pl - pr, ch = r.height - pt - pb, s = Math.min(cw, ch), bx = r.left + pl + (cw - s) / 2, by = r.top + pt + (ch - s) / 2;
          const u = s / 512, CS = 0.848, k = u * CS / 0.9, o = u * (256 - 214 * CS), tx = bx + o - k * 22.9, ty = by + o - k * 63.4;   // 22.9 = 256 − 0.9×259 · 63.4 = 256 − 0.9×214
          const f = fly.r;
          fly.el.animate([{ transform: `translate(${f.left}px, ${f.top}px) scale(${f.width / 512})` }, { transform: `translate(${tx}px, ${ty}px) scale(${k})` }],
            { duration: 820, delay: 260, easing: 'cubic-bezier(.55,0,.2,1)', fill: 'forwards' }).finished.then(() => { B.classList.remove('qfly'); fly.el.remove(); fly = null; land(); }, () => {});
        } else { fly.el.remove(); fly = null; B.classList.remove('qfly'); }
      }
      B.classList.remove('qfx'); B.classList.add('qgo');
      const tk = $('card'); tk.addEventListener('animationend', e => { if (e.target === tk && e.animationName === 'qout') { B.classList.add('qdone'); tilt(); } });
    }
    function tilt() {   // PC = 마우스 쪽으로 살짝(최대 4.5°) · 아주 옅은 빛
      if (!FINE || RM) return;
      const tk = $('card'); let raf = 0, px = 0, py = 0;
      const apply = () => { raf = 0; const r = tk.getBoundingClientRect(); const x = (px - r.left) / r.width, y = (py - r.top) / r.height;
        const cx = Math.max(-1, Math.min(1, x * 2 - 1)), cy = Math.max(-1, Math.min(1, y * 2 - 1));
        tk.style.setProperty('--ry', (cx * 4.5).toFixed(2) + 'deg'); tk.style.setProperty('--rx', (-cy * 3.5).toFixed(2) + 'deg');
        tk.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); tk.style.setProperty('--my', (y * 100).toFixed(1) + '%'); };
      addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; tk.classList.add('hov'); if (!raf) raf = requestAnimationFrame(apply); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { tk.classList.remove('hov'); tk.style.setProperty('--rx', '0deg'); tk.style.setProperty('--ry', '0deg'); });
    }
    function intro() {   // 로고 영상(대회 페이지 queue-intro.js와 같은 영상 · 아이콘 바꿔치기 자리 = 512칸 → 432.4,14.2 · 1044.2)
      const box = document.createElement('div'); box.id = 'qi'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', '큐 로고');
      const st = document.createElement('div'); st.className = 'qi-st';
      const V = document.createElement('video'); V.muted = true; V.defaultMuted = true; V.playsInline = true; V.setAttribute('playsinline', ''); V.setAttribute('muted', ''); V.preload = 'auto'; V.src = 'img/server/queue-intro.mp4';
      const ic = document.createElement('img'); ic.className = 'qi-ic'; ic.src = 'img/server/queue.png'; ic.alt = '';
      const sk = document.createElement('button'); sk.className = 'qi-skip'; sk.type = 'button'; sk.textContent = '건너뛰기';
      st.append(V, ic); box.append(st, sk); B.appendChild(box);
      const fit = () => { const w = innerWidth, h = Math.max(1, innerHeight), s = w / h >= 1320 / 1080 ? h / 1080 : w / 1320;
        st.style.transform = `translate(${((w - 1920 * s) / 2).toFixed(1)}px, ${((h - 1080 * s) / 2).toFixed(1)}px) scale(${s.toFixed(5)})`; };
      fit(); addEventListener('resize', fit);
      const T0 = 1.0, RATE = 1.3, TH = 6.15;
      let phase = 'video', raf = 0;
      introOn = true;
      const end = () => { introOn = false; removeEventListener('resize', fit); removeEventListener('keydown', key); box.classList.add('out'); setTimeout(() => box.remove(), 600); };
      const swap = () => {   // 영상 마지막 평면 Q → 공식 아이콘(같은 자리·크기) → 입장권 로고 칸으로
        if (phase !== 'video') return; phase = 'swap'; cancelAnimationFrame(raf); clearTimeout(stall);
        ic.style.visibility = 'visible'; V.classList.add('gone'); V.pause();
        const go = () => {
          if (phase !== 'swap') return; phase = 'fly';
          const r = ic.getBoundingClientRect(), el = document.createElement('img'); el.className = 'qfly-ic'; el.src = ic.src; el.alt = ''; el.width = el.height = 512;
          el.style.transform = `translate(${r.left}px, ${r.top}px) scale(${r.width / 512})`; B.appendChild(el); ic.style.visibility = 'hidden';
          fly = { el, r }; end(); reveal();
        };
        if (isReady) go(); else { waitSwap = go; setTimeout(go, 4000); }
      };
      const skip = () => { if (phase === 'skip' || phase === 'fly') return; phase = 'skip'; cancelAnimationFrame(raf); clearTimeout(stall); waitSwap = null; V.pause(); end(); if (isReady) reveal(); };
      const key = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip(); };
      box.addEventListener('click', skip); addEventListener('keydown', key);
      const tick = () => { if (V.currentTime >= TH || V.ended) swap(); else raf = requestAnimationFrame(tick); };
      const stall = setTimeout(() => { if (V.currentTime < T0 + 0.05) swap(); }, 3500);   // 영상이 안 돌면 바로 Q부터
      const startV = () => { try { V.currentTime = T0; } catch (_) {} V.playbackRate = RATE; const p = V.play(); if (p && p.catch) p.catch(() => swap()); raf = requestAnimationFrame(tick); };
      if (V.readyState >= 1) startV(); else V.addEventListener('loadedmetadata', startV, { once: true });
      window.__qfx = () => ({ phase, t: V.currentTime });
    }
    return {
      start() {   // 큐 서버로 확인됨
        if (RM || on) return; on = true; B.classList.add('qfx');
        let seen = false; try { seen = sessionStorage.getItem(KEY) === '1'; } catch (_) {}
        if (QS.get('intro') === '1' || !seen) { try { sessionStorage.setItem(KEY, '1'); } catch (_) {} intro(); }
      },
      ready() {   // 입장권 내용 다 참(또는 오류 화면)
        if (isReady) return; isReady = true; if (!on) return;
        if (waitSwap) { const f = waitSwap; waitSwap = null; f(); }
        else if (!introOn) reveal();
      },
    };
  })();
  setTimeout(() => document.body.classList.remove('pre'), 3500);   // 서버 확인이 늦어도 3.5초 뒤엔 보임
  const dLabel = d => d ? (d % 7 === 0 ? `${d / 7}주일` : d % 30 === 0 ? `${d / 30}개월` : `${d}일`) : '기간 제한 없음';
  function qTone() {   // 🎨 2026-12-13 큐 서버 = 큐 로고 톤(join.html body.q) · 위 글자 로고 = 큐 가로 로고
    document.body.classList.add('q'); const bi = document.querySelector('.brand img'); if (bi) { bi.src = 'img/server/queue-d.svg'; bi.alt = 'QUEUE'; }   // 🟢 2026-12-14 사장님 고름 = D(「(Q)UEUE」)
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = '#121417';
    qFx.start();
  }
  function demo() {   // 🎬 시연 = 서버 읽기 없이 큐 초대장(7일) 그대로 그림
    look('queue', '큐'); qTone(); document.body.classList.remove('pre');
    document.title = '큐 서버 초대장(시연) · 투데이 매치'; $('title').innerHTML = '<b>큐</b> 서버에 초대되었습니다';
    $('period').innerHTML = `${dLabel(7)}<small>롤에 로그인해 코드가 계정에 묶인 때부터</small>`;
    $('code').innerHTML = [...fmt(code)].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join('');
    $('ok').hidden = false; document.body.classList.add('tk-on');
    $('hint').textContent = '시연 화면입니다 · 이 코드는 실제로 쓸 수 없습니다';
    if (MOBILE || !WIN) { $('btns').hidden = true; $('pc-only').hidden = false; $('help').hidden = true; }
    ttCard();
  }
  // 🧩 2026-12-13 팀 플레이 유형 — 사장님: 「이걸 해야 다음으로 넘어가게 강제」 → 마치기 전엔 「투데이 매치 열기」·「설치하기」·「초대장 링크 복사」가 잠김(누르면 테스트가 열림)
  //   배지 = 팀장이 선수를 고를 때 보는 정보(특히 오더 가능 여부) · 하다 만 답 = sessionStorage(닫았다 열면 이어서)
  //   시연(?demo=queue) = 이 탭에만 · 실제 초대장 = 그 코드 칸 passes/{코드}/sv = {t, b 「oc as …」, p 「80,80,60,80」, at}(서버 규칙 = 코드가 안 묶였을 때만)
  //     → 앱이 롤 로그인으로 코드를 묶을 때 계정(accounts/{롤 계정} tt·bdg·ttp·tta)으로 옮김(main.js ttFromPass)
  const ttOf = v => v && typeof v.t === 'string' && window.TT && window.TT.TYPES[v.t] ? { t: v.t, b: Array.isArray(v.b) ? v.b : String(v.b || '').split(' ').filter(Boolean), p: Array.isArray(v.p) ? v.p : String(v.p || '').split(',').filter(Boolean).map(Number), at: v.at || 0 } : null;
  function ttCard(o) {
    if (!window.TT) return;
    o = o || {};
    const K = o.key || 'tn-tt-demo', KP = (o.key || 'tn-tt') + '-prog', N = window.TT.Q.length;
    let r = ttOf(o.init); if (!r && !o.save) { try { r = ttOf(JSON.parse(sessionStorage.getItem(K) || 'null')); } catch (_) {} }
    let err = '';
    const hint0 = $('hint').textContent;
    const keep = v => { try { sessionStorage.setItem(K, JSON.stringify(v)); } catch (_) {} };
    async function store(v) {   // 실제 초대장 = 서버에 · 실패하면 잠긴 채 「다시 저장」
      if (!o.save) { r = v; keep(v); return draw(); }
      keep(v); err = ''; $('ttc-go').disabled = true; $('ttc-go').textContent = '저장하는 중';
      try { await o.save(v); r = v; } catch (e) { err = e && e.message || '저장하지 못했습니다'; r = null; }
      $('ttc-go').disabled = false; draw();
    }
    const go = () => {
      if (!r && o.save) { let p = null; try { p = ttOf(JSON.parse(sessionStorage.getItem(K) || 'null')); } catch (_) {} if (p) return store(p); }   // 저장만 실패했던 결과 = 다시 저장
      window.TT.open({ init: r, resume: KP, onSave: store, onClose: draw });
    };
    function draw() {
      const done = !!r;
      let n = 0; try { const p = JSON.parse(sessionStorage.getItem(KP) || 'null'); n = p && Array.isArray(p.ans) ? p.ans.filter(v => v != null).length : 0; } catch (_) {}
      let pend = null; if (!done && o.save) { try { pend = ttOf(JSON.parse(sessionStorage.getItem(K) || 'null')); } catch (_) {} }
      $('ttc').classList.toggle('need', !done); $('ok').classList.toggle('tt-lockd', !done);
      const pc = $('ttc-pic'); if (done) { if (pc.getAttribute('src') !== window.TT.pic(r.t)) { pc.hidden = true; pc.src = window.TT.pic(r.t); void pc.offsetWidth; } pc.hidden = false; } else pc.hidden = true;
      $('ttc-t').innerHTML = done
        ? `<b><span class="ttc-cd">${esc(r.t)}</span>${esc(window.TT.name(r.t))}</b><span>팀장이 선수를 고를 때 보는 정보입니다 · 앱 설정에서도 바꿀 수 있어요</span><div class="ttc-chips">${window.TT.chips(r)}</div>`
        : pend ? `<small>STEP 1</small><b>결과를 저장하지 못했습니다</b><span>${esc(err || '인터넷 연결을 확인하고 다시 눌러 주세요')}</span>`
        : `<small>STEP 1</small><b>먼저 팀 플레이 유형 테스트를 해 주세요</b><span>질문 ${N}개 · 2분 · 끝나면 아래 버튼이 열립니다 · 팀장이 선수를 고를 때 결과 배지를 봅니다</span>`;
      $('ttc-go').textContent = done ? '다시 하기' : pend ? '다시 저장' : n ? `이어서 하기 (${n}/${N})` : '테스트 시작';
      $('ttc-go').className = 'btn btn-dl';
      $('hint').className = 'hint' + (done ? '' : ' ok');
      $('hint').textContent = done ? hint0 : '팀 플레이 유형 테스트를 마치면 다음 단계로 넘어갈 수 있습니다';
    }
    $('ok').addEventListener('click', e => {   // 잠긴 버튼 = 테스트로
      if (!$('ok').classList.contains('tt-lockd') || !e.target.closest('#open, #dl, #link')) return;
      e.preventDefault(); e.stopImmediatePropagation(); go();
    }, true);
    $('ttc-go').onclick = go;
    draw(); $('ttc').hidden = false;
  }
  async function main() {
    try { await main2(); } finally { document.body.classList.remove('pre'); qFx.ready(); }
  }
  async function main2() {
    if (DEMO) { demo(); return; }
    if (code.length !== 8) { $('title').textContent = '초대장 주소가 올바르지 않습니다'; state('입장 코드를 찾지 못했습니다', '받은 초대장 링크를 그대로 열어 주세요. 주소가 잘렸을 수 있습니다.', true); return; }
    let btok, id, info, pass;
    try {
      btok = await anon(BASE.key);
      id = await get(BASE.db, btok, `today/passIdx/${code}`);
      if (typeof id !== 'string' || !/^[a-z0-9_-]{2,24}$/.test(id)) { $('title').textContent = '없는 초대장입니다'; state('이 입장 코드를 찾지 못했습니다', '운영진에게 초대장을 다시 받아 주세요.', true); return; }
      info = (await get(BASE.db, btok, `today/communities/${id}`)) || {};
      const name = String(info.name || id).slice(0, 20);
      look(id, name);
      if (id === 'queue') qTone();
      document.body.classList.remove('pre');
      const db = window.tnCdb(info);
      const tok = db ? await anon(db.key) : btok;
      pass = await get(db ? db.url : BASE.db, tok, `today/c/${id}/passes/${code}`);
      document.title = `${name} 서버 초대장 · 투데이 매치`;
      $('title').innerHTML = `<b>${esc(name)}</b> 서버에 초대되었습니다`;
      if (!pass || typeof pass.d !== 'number' || pass.u) $('title').innerHTML = `<b>${esc(name)}</b> 서버 초대장`;
      if (!pass || typeof pass.d !== 'number') { state('사라진 초대장입니다', '운영진이 이 입장 코드를 지웠습니다. 새 초대장을 받아 주세요.', true, 'wonder'); return; }
      if (pass.u) { state('이미 사용된 초대장입니다', '이 입장 코드는 다른 롤 계정에 묶였습니다. 초대장은 한 사람만 쓸 수 있습니다.', true, 'bow'); return; }
      $('period').innerHTML = `${dLabel(pass.d)}${pass.d ? '<small>롤에 로그인해 코드가 계정에 묶인 때부터</small>' : ''}`;
      $('code').innerHTML = [...fmt(code)].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join('');   // 🎟️ 2026-12-03 글자가 하나씩 찍힘
      $('ok').hidden = false; document.body.classList.add('tk-on');   // 🎟️ 떼는 칸·구멍·움직임
      if (MOBILE || !WIN) {   // 📱 휴대폰·태블릿 = 앱을 못 엶 → PC에서 열라는 안내 + 링크 복사 · 맥 등 = Windows 전용
        $('btns').hidden = true; $('pc-only').hidden = false; $('help').hidden = true;   // 설치 안내 = PC에서만
        $('hint').textContent = 'PC에서 이 링크를 열고 「투데이 매치 열기」를 누르면 됩니다 · 입장 코드는 PC 앱에 직접 넣어도 됩니다';
        if (!MOBILE) { $('pc-t').textContent = 'Windows PC에서 열어 주세요'; $('pc-d').textContent = '투데이 매치는 Windows용 앱입니다 · 롤을 하는 Windows PC에서 이 링크를 열어 주세요'; }
      }
      { const url = db ? db.url : BASE.db, P = `today/c/${id}/passes/${code}/sv`;   // 🧩 팀 플레이 유형 = 이 코드에 붙임(마쳐야 다음으로)
        ttCard({ init: pass.sv, key: 'tn-tt-' + code, async save(v) {
          const body = { t: v.t, b: (v.b || []).slice(0, 5).join(' '), at: Date.now() }; if (Array.isArray(v.p) && v.p.length === 4) body.p = v.p.map(x => Math.max(0, Math.min(100, Math.round(x)))).join(',');
          const t2 = db ? await anon(db.key) : await anon(BASE.key);
          const rr = await fetch(`${url}/${P}.json?auth=${t2}`, { method: 'PUT', body: JSON.stringify(body) });
          if (rr.status === 401) throw new Error('이 초대장에는 더 저장할 수 없습니다 · 이미 계정에 묶였는지 확인해 주세요');
          if (!rr.ok) throw new Error('서버에 저장하지 못했습니다 (HTTP ' + rr.status + ')');
        } }); }
      qFx.ready();   // 🎬 입장권 내용이 찼음 → 뽑기(대회 줄은 받는 대로)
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
    } catch (e) { $('title').textContent = '초대장을 불러오지 못했습니다'; state('잠시 뒤 다시 열어 주세요', '인터넷 연결을 확인해 주세요. (' + (e && e.message || '오류') + ')', true, 'ouch'); }
  }
  // 복사 · 앱 열기(설치 안 됐으면 페이지가 그대로 = 안내)
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(fmt(code)) : Promise.reject()).then(() => true, () => false);
  $('link').onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(location.href); ok = true; } catch (_) {} $('link').textContent = ok ? '복사했습니다 · PC로 보내 주세요' : '주소창의 링크를 길게 눌러 복사해 주세요'; setTimeout(() => { $('link').textContent = '초대장 링크 복사'; }, 2500); };
  $('copy').onclick = async () => { const ok = await copy(); $('copy').textContent = ok ? '복사됨' : '복사 안 됨'; setTimeout(() => { $('copy').textContent = '복사'; }, 1600); };
  $('open').onclick = e => {
    e.preventDefault(); copy();
    let left = false; const onBlur = () => { left = true; }; window.addEventListener('blur', onBlur, { once: true });
    location.href = `today-naejeon://join?c=${code}`;
    const h = $('hint'); h.className = 'hint ok'; h.textContent = '투데이 매치를 여는 중입니다 · 브라우저가 물으면 「열기」를 눌러 주세요';
    setTimeout(() => { if (!left && document.hasFocus()) { h.className = 'hint'; h.textContent = '앱이 열리지 않으면 아직 설치되지 않은 것입니다 · 「설치하기」로 설치한 뒤 다시 눌러 주세요 (코드는 복사해 두었습니다)'; } }, 2200);
  };
  window.tnDlLinks([$('dl'), ...document.querySelectorAll('.help .js-dl')]);   // 최신 설치 파일
  main();
})();
