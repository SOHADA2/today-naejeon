// 🖧 v0.1.297 서버(예전 「커뮤니티」) — 사장님: 게임 서버처럼 「어느 서버로 들어갈지」 · 처음 한 번 고르고 그다음은 마지막 서버로 · 지금 서버는 맨 위에 티 나게
//   window.tnServerChip(C)          = 머리 칩 HTML 「● 큐 서버 ▾」(누르면 tnServerMenu)
//   window.tnServerMount(el)        = el 안에 칩을 그리고 설정(S.comm)이 바뀌면 다시 그림(오른쪽 창·홈 머리)
//   window.tnServerMenu(anchor, C)  = 칩 아래 작은 창: 서버 목록(투데이 내전 + 들어가 본 서버) · 「＋ 초대 코드로 서버 추가」
//   window.tnServerPicker(host, C, {first}) = 처음 고르기 카드(홈 방 목록 위 · 왼쪽 창 방 목록 위)
//   C = main communityView() = {name, id, ask, base: '투데이 내전', list: [{id, name}]} · 바꾸면 앱이 다시 켜짐(main communityApply)
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => window.api || {};
  const nameOf = C => (C && C.name) || (C && C.base) || '투데이 내전';
  const CARET = '<svg class="tn-srv-cr" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
  window.tnServerName = nameOf;
  window.tnServerChip = (C, mini) => C ? `<button class="tn-srv${mini ? ' mini' : ''}" type="button" title="지금 서버 · 눌러서 다른 서버로"><i class="tn-srv-dot"></i><span class="tn-srv-n">${esc(nameOf(C))}</span><span class="tn-srv-s">서버</span>${CARET}</button>` : '';

  // 서버 목록(작은 창·처음 카드 공용)
  function rows(C, first) {
    const cur = C && C.id ? C.id : null, list = [{ id: null, name: (C && C.base) || '투데이 내전', base: true }].concat((C && C.list) || []);
    return list.map(s => {
      const on = !first && (s.id || null) === cur;
      return `<button class="tn-srv-row${on ? ' on' : ''}" type="button" data-id="${esc(s.id || '')}"><i class="tn-srv-dot"></i>`
        + `<span class="tn-srv-rt"><b>${esc(s.name)} 서버</b><small>${s.base ? '누구나 · 코드 없이' : '입장 코드로 들어간 서버'}</small></span>`
        + `<em>${on ? '지금' : first ? '시작' : '접속'}</em></button>`;
    }).join('');
  }
  function bind(host, C, o) {
    let adding = !!o.first && !(C && C.list && C.list.length), msg = '';
    const draw = () => {
      const keep = host.querySelector('.tn-srv-in') ? host.querySelector('.tn-srv-in').value : '';
      host.innerHTML = (o.first ? `<span class="tn-srv-en">SERVER</span><b class="tn-srv-q">어느 서버로 들어갈까요?</b><small class="tn-srv-d">운영진에게 받은 입장 코드가 있으면 그 서버로 · 없으면 투데이 내전 서버로 시작합니다 · 서버마다 방·기록·순위가 따로입니다</small>`
          : `<div class="tn-srv-hd"><span class="tn-srv-en">SERVER</span><b>서버 바꾸기</b></div>`)
        + `<div class="tn-srv-list">${rows(C, o.first)}</div>`
        + (adding ? `<div class="tn-srv-add"><input class="tn-srv-in" maxlength="12" placeholder="입장 코드" autocomplete="off" spellcheck="false"><button class="ui-btn-gold tn-srv-go" type="button">들어가기</button></div>`
          : `<button class="tn-srv-plus" type="button">＋ 입장 코드로 서버 추가</button>`)
        + (!o.first && C && C.id ? `<button class="tn-srv-page" type="button">${esc(C.name || C.id)} 서버 소개 페이지 ↗</button>` : '')   // 🖧 v0.1.308
        + (msg ? `<span class="tn-srv-msg">${esc(msg)}</span>` : `<span class="tn-srv-ft">${o.first ? '나중에 맨 위 서버 표시를 눌러 바꿀 수 있습니다' : '바꾸면 앱이 다시 켜집니다 · 방에 있으면 나갑니다'}</span>`);
      const inp = host.querySelector('.tn-srv-in'); if (inp) { inp.value = keep; if (adding && !o.first) setTimeout(() => inp.focus(), 0); inp.addEventListener('keydown', e => { if (e.key === 'Enter') join(inp.value); if (e.key === 'Escape' && o.close) o.close(); }); }
    };
    const done = r => {
      if (!r || !r.ok) { msg = (r && r.err) || '잠깐 문제가 생겼습니다'; draw(); return; }
      msg = r.restart ? `${r.community ? r.community.name : nameOf({ base: C && C.base })} 서버로 다시 켜는 중입니다${r.pass ? ' · 롤에 로그인하면 입장 코드가 그 계정에 묶입니다' : ''}` : r.pass ? '입장 코드를 넣었습니다 · 롤에 로그인하면 그 계정에 묶입니다' : ''; draw();
      if (!r.restart && !r.pass && o.close) o.close();
    };
    const join = code => { if (!String(code || '').trim()) { msg = '입장 코드를 넣어 주세요'; draw(); return; } msg = '확인하는 중…'; draw(); (api().communityJoin ? api().communityJoin(code) : Promise.resolve(null)).then(done, () => done(null)); };
    const go = async id => {
      const cur = C && C.id ? C.id : null;
      if (!o.first && (id || null) === cur) { if (o.close) o.close(); return; }
      const nm = id ? ((C.list || []).find(s => s.id === id) || {}).name : nameOf({ base: C && C.base });
      if (!o.first && typeof window.tnConfirm === 'function' && !(await window.tnConfirm(`${nm} 서버로 바꿀까요?\n\n앱이 다시 켜지고, 방에 있으면 나갑니다.`, { ok: '바꾸기' }))) return;
      msg = '바꾸는 중…'; draw();
      const f = id ? api().communitySwitch : null;
      (id ? (f ? f(id) : Promise.resolve(null)) : (api().communitySwitch ? api().communitySwitch(null) : api().communityJoin(''))).then(done, () => done(null));
    };
    host.onclick = e => {
      const r = e.target.closest('.tn-srv-row'); if (r) return go(r.dataset.id || null);
      if (e.target.closest('.tn-srv-plus')) { adding = true; msg = ''; draw(); return; }
      if (e.target.closest('.tn-srv-page')) { if (api().openServerPage && C && C.id) api().openServerPage(C.id); if (o.close) o.close(); return; }   // 🖧 v0.1.308
      if (e.target.closest('.tn-srv-go')) { const i = host.querySelector('.tn-srv-in'); join(i ? i.value : ''); }
    };
    draw();
  }
  window.tnServerPicker = (host, C, o) => { if (host) bind(host, C, Object.assign({ first: true }, o || {})); };

  // 칩 아래 작은 창
  let pop = null;
  const closeMenu = () => { if (pop) { pop.remove(); pop = null; document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', esck, true); } };
  const outside = e => { if (pop && !pop.contains(e.target) && !e.target.closest('.tn-srv')) closeMenu(); };
  const esck = e => { if (e.key === 'Escape') closeMenu(); };
  window.tnServerMenu = (anchor, C) => {
    if (pop) { closeMenu(); return; }
    pop = document.createElement('div'); pop.className = 'tn-srv-pop'; document.body.appendChild(pop);
    bind(pop, C, { first: false, close: closeMenu });
    const r = anchor.getBoundingClientRect(), W = Math.min(280, window.innerWidth - 16);
    pop.style.width = W + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - W - 8)) + 'px';
    const h = pop.offsetHeight; pop.style.top = Math.round(r.bottom + 6 + h > window.innerHeight - 8 ? Math.max(8, r.top - 6 - h) : r.bottom + 6) + 'px';   // 🖧 v0.1.302 맨 아래 칩 = 위로 열림
    pop.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 140, easing: 'ease-out' });
    setTimeout(() => { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', esck, true); }, 0);
  };

  // 머리에 붙이기(설정이 바뀌면 = 다른 서버로 바뀌거나 목록이 늘면 다시 그림)
  window.tnServerMount = el => {
    if (!el) return; let C = null, sig = '';
    const draw = () => { const s = JSON.stringify(C); if (s === sig) return; sig = s; el.innerHTML = window.tnServerChip(C, el.classList.contains('mini')); el.hidden = !C; };
    el.onclick = e => { const b = e.target.closest('.tn-srv'); if (b && C) window.tnServerMenu(b, C); };
    el.__set = c => { C = c || null; draw(); };
    const a = api();
    if (a.getSettings) a.getSettings().then(v => { if (v && v.comm) el.__set(v.comm); }).catch(() => {});
    if (a.onSettings) a.onSettings(v => { if (v && v.comm) el.__set(v.comm); });
  };
  // 🛂🎟️ v0.1.298·299 가입 승인 · 입장 코드 카드(왼쪽 창 방 목록 위 #rm-gate · 홈 방 목록 위 #h-gate) — G = main gateView() = {st guest|load|wait|exp|no|ok, name, exp}
  //   방 목록이 다시 그려져도 이 칸은 G가 바뀔 때만 다시 그림(넣던 코드가 안 지워지게) · 승인돼 있으면 숨김(기간이 3일 안 남았으면 한 줄로 알림)
  const two = n => String(n).padStart(2, '0');
  const when = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`; };
  window.tnGateMount = (el, G) => {
    if (!el) return;
    const soon = G && G.st === 'ok' && G.exp && G.exp - Date.now() < 3 * 86400e3;
    const show = !!G && (G.st !== 'ok' || soon);
    const sig = JSON.stringify(show ? [G.st, G.name, G.pend, G.me, G.err, soon ? Math.ceil((G.exp - Date.now()) / 3600e3) : 0] : null);
    if (sig === el.__sig) return; el.__sig = sig;
    el.hidden = !show; if (!show) { el.innerHTML = ''; return; }
    const nm = esc(G.name || ''), code = ['guest', 'none', 'wait', 'exp'].includes(G.st);
    const dTx = d => d == null ? '' : d ? ` · 이용 ${d % 7 === 0 ? d / 7 + '주일' : d + '일'}(묶인 때부터)` : ' · 기간 제한 없음';
    if (soon) { el.innerHTML = `<div class="tn-gate slim"><span class="tn-gate-en">MEMBERSHIP</span><span>${nm} 서버 이용 · <b>${when(G.exp)}까지</b> · 끝나면 새 입장 코드가 필요합니다</span></div>`; return; }
    const [t, d] = G.st === 'pend' ? [`입장 코드 ${esc(G.pend.code)} 확인됨`, G.me ? '이 롤 계정에 묶는 중입니다 · 묶이면 바로 참가할 수 있습니다' : `롤 클라이언트에 로그인하면 그 계정에 묶이고 바로 참가할 수 있습니다${dTx(G.pend.d)}`]
      : G.st === 'exp' ? ['이용 기간이 끝났습니다', `${nm} 서버 운영진에게 새 입장 코드를 받아 넣어 주세요 · 지금은 보기만`]
      : G.st === 'no' ? ['운영진이 막은 계정입니다', `${nm} 서버 운영진에게 문의해 주세요 · 지금은 보기만`]
      : G.st === 'load' ? ['가입 정보를 확인하는 중입니다', '롤 계정 확인이 끝나면 바로 이어집니다']
      : ['입장 코드를 넣어 주세요', `${nm} 서버 운영진에게 받은 코드 · ${G.me ? '넣으면 이 롤 계정에 묶입니다' : '롤을 켜기 전에 넣어도 되고, 롤에 로그인하면 그 계정에 묶입니다'} · 지금은 보기만`];
    el.innerHTML = `<div class="tn-gate ${esc(G.st)}"><span class="tn-gate-en">MEMBERSHIP</span><b>${t}</b><span class="tn-gate-d">${d}</span>`
      + (code ? `<div class="tn-gate-add"><input class="tn-gate-in" maxlength="12" placeholder="입장 코드 8자리" autocomplete="off" spellcheck="false"><button class="ui-btn-gold tn-gate-go" type="button">넣기</button></div>` : '')
      + `<span class="tn-gate-msg${G.err ? ' bad' : ''}"${G.err ? '' : ' hidden'}>${esc(G.err || '')}</span></div>`;
    if (!code) return;
    const inp = el.querySelector('.tn-gate-in'), go = el.querySelector('.tn-gate-go'), msg = el.querySelector('.tn-gate-msg');
    const say = (m, bad) => { msg.hidden = !m; msg.textContent = m || ''; msg.classList.toggle('bad', !!bad); };
    const send = async () => {
      const v = inp.value.trim(); if (!v) { say('입장 코드를 넣어 주세요', true); inp.focus(); return; }
      go.disabled = true; say('확인하는 중…');
      const r = await (api().gateRedeem ? api().gateRedeem(v) : Promise.resolve(null)).catch(() => null);
      go.disabled = false;
      if (!r || !r.ok) { say((r && r.err) || '잠깐 문제가 생겼습니다', true); return; }
      say(r.restart ? `${r.community ? r.community.name : ''} 서버 코드입니다 · 그 서버로 다시 켜는 중입니다` : r.pending ? '코드 확인됨 · 롤에 로그인하면 그 계정에 묶입니다' : r.exp ? `이 계정에 묶었습니다 · ${when(r.exp)}까지 이용` : '이 계정에 묶었습니다 · 기간 제한 없음');
    };
    go.onclick = send; inp.onkeydown = e => { if (e.key === 'Enter') send(); };
  };
  if (api().onJoinResult) api().onJoinResult(d => { if (d && window.tnAlert) window.tnAlert(String(d.msg || ''), { title: d.title || '초대장' }); });   // 🎟️ v0.1.307 초대장 링크 결과(main이 보이는 창 하나에만 보냄)
  document.querySelectorAll('.tn-srv-slot').forEach(el => window.tnServerMount(el));   // 머리 칸(오른쪽 창 #s-srv · 홈 #h-srv)
})();
