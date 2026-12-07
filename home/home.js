// 🏠 홈 화면(v0.1.127) — 롤 클라 없이 투데이 내전만 켰을 때 한 창 · 게스트는 보기만 · 게임 시작 때는 로고만
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let _last = '';
let _commOpen = false, _commSig = '', _commMsg = '';   // 🏘️ v0.1.265 커뮤니티 고르기(홈) — 처음 설치 = 자동으로 열림 · 그 밖 = 「커뮤니티 바꾸기」로 열림

function render(d) {
  if (!d) return;
  _lastD = d;
  const sig = JSON.stringify(d); if (sig === _last) return; _last = sig;   // 같은 내용이면 다시 안 그림
  document.body.classList.toggle('logo', d.mode === 'logo');
  $('h-ver').textContent = d.ver ? 'v' + d.ver : '';
  // 🎬 v0.1.177 게임 시작 화면 — 내전(팀이 짜인 판) = 포스터 · 그 밖 = 제목 카드 · 날짜 = 오늘(새벽 6시 기준 day) · 내전이면 오늘 몇 번째 판
  if (d.mode === 'logo') {
    const mt = d.match || null;
    document.body.classList.toggle('lgp', !!mt); document.body.classList.toggle('lgc', !mt);
    const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(d.day || '');
    $('lg-date').textContent = m ? `${m[1]} . ${m[2]} . ${m[3]}  ${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date(+m[1], +m[2] - 1, +m[3]).getDay()]}` : '';
    $('lg-gotx').textContent = mt && mt.n ? `GAME ${mt.n} · START` : 'GAME START';
  }
  // 나
  const me = $('me');
  me.classList.toggle('guest', !d.me);
  // 🚀 v0.1.227 롤 로그인 전(처음 켠 사람이 가장 먼저 보는 화면) = 「게스트」 한 줄 대신 시작하는 법 3단계 + 「롤 클라이언트 켜기」
  //   예전엔 맨 아래 작은 회색 글(「롤 클라이언트를 켜고 로그인하면…」)이 유일한 안내라 무엇을 해야 하는지 안 보였음
  const st = d.start || {};
  me.classList.toggle('start', !d.me);
  me.innerHTML = d.me
    ? `<i class="dot"></i><span><b>${esc(d.me.name)}</b> <span class="tag">#${esc(d.me.tag)}</span></span><span class="st">${d.room ? `「${esc(d.room.name)}」에 들어가 있음` : '롤 클라이언트가 내려가 있습니다'}</span>`
    : `<div class="st-tx"><span class="col-en">START</span><b>롤 클라이언트에 로그인하면 시작됩니다</b>
        <ol class="st-steps"><li class="now"><i>1</i><span><b>롤 로그인</b><small>그 계정으로 자동 입장</small></span></li>
          <li><i>2</i><span><b>방 들어가기 · 만들기</b><small>만든 사람이 방장</small></span></li>
          <li><i>3</i><span><b>방장이 게임 시작</b><small>기록 · 투표 · 하이라이트 자동</small></span></li></ol></div>
       <div class="st-act">${st.launching ? '<button class="ui-btn-gold" disabled>롤 클라이언트를 켜는 중</button>'
        : st.launch ? '<button class="ui-btn-gold" id="st-go">롤 클라이언트 켜기</button>'
        : `<span class="st-wait"><i></i>${st.lol === 'login' ? '롤 계정을 확인하는 중' : '롤 로그인을 기다리는 중'}</span>`}</div>`;
  const sg = $('st-go'); if (sg) sg.onclick = () => { sg.disabled = true; window.api.lolLaunch().then(r => { if (r && !r.ok && r.err) { sg.disabled = false; sg.textContent = r.err; } }).catch(() => { sg.disabled = false; }); };
  // 방 목록 — 롤 로그인한 사람이 방 밖이면 여기서 바로 들어가거나 만듦(대기실 창이 열림 · v0.1.227)
  const rooms = d.rooms || [], canJoin = !!d.me && !d.room;
  $('rooms-n').textContent = rooms.length ? rooms.length : '';
  { const cm = $('rooms-comm'); if (cm) cm.textContent = d.comm ? ' · ' + (d.comm.name || d.comm.base || '투데이 내전') + ' 서버' : ''; }   // 🏘️ v0.1.258
  commBox(d);
  // 🃏 v0.1.328 방 카드 격자(「접속 중」 칸을 빼고 넓어진 자리) — 이름·태그 / 방장 / 인원 10칸 막대 + 들어가기 / 사람 이름
  const seats = n => { const k = Math.max(0, Math.min(10, Number(n) || 0)); let s = ''; for (let i = 0; i < 10; i++) s += `<i${i < k ? ' class="on"' : ''}></i>`; return s; };
  if (d.ban) {   // 🚫 v0.1.244 운영 정지
    const B = d.ban, dt = new Date(B.until), when = B.perm ? '기간 없이 정지되었습니다' : `${dt.getMonth() + 1}월 ${dt.getDate()}일 ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}에 풀립니다`;
    $('rooms-n').textContent = '';
    $('rooms').innerHTML = `<div class="empty ban">이용이 정지되었습니다<small>${B.reason ? '사유 · ' + esc(B.reason) + ' · ' : ''}${when}</small></div>`;
  } else
  $('rooms').innerHTML = !d.ready ? `<div class="empty">${d.slow ? '서버에 연결하지 못했습니다<small>인터넷 연결을 확인해 주세요 · 연결되면 자동으로 이어집니다</small>' : '방 목록을 불러오는 중입니다'}</div>`
    : rooms.length ? `<div class="rm-grid">${rooms.map(r => `<div class="rm${r.mine ? ' mine' : ''}${canJoin ? ' go' : ''}"${canJoin ? ` data-rid="${esc(r.id)}"` : ''}>
        <div class="rm-top"><span class="rm-nm">${esc(r.name)}</span>${r.mine ? '<span class="rm-tag me">내 방</span>' : ''}${r.priv ? '<span class="rm-tag">비공개</span>' : ''}</div>
        <div class="rm-host">${r.host ? `방장 <b>${esc(r.host)}</b>` : '방장 없음'}</div>
        <div class="rm-mid"><span class="rm-seats" aria-hidden="true">${seats(r.n)}</span><span class="rm-n"><b>${Number(r.n) || 0}</b>/10</span>${r.spec && d.me && !r.mine ? `<button class="rm-spec" data-spec-room="${esc(r.name)}" title="이 방 게임을 롤 관전으로 엽니다">관전</button>` : ''}${canJoin ? '<button class="rm-join">들어가기</button>' : ''}</div>
        <div class="rm-mem">${(r.members || []).length ? (r.members || []).map(m => `<span>${esc(m)}</span>`).join(' · ') : '아직 아무도 없습니다'}</div>
      </div>`).join('')}</div>`
    : d.tn && d.me ? tnHomeEmpty(d.tn)
    : `<div class="empty big"><b>아직 만들어진 방이 없습니다</b><small>${canJoin ? '방을 만들면 같은 서버 사람들이 이 목록에서 보고 들어옵니다' : d.me ? '' : '롤 클라이언트에 로그인하면 방을 만들 수 있습니다'}</small>${canJoin ? '<button class="ui-btn-gold" id="rm-make">방 만들기</button>' : ''}</div>`;
  { const nb = $('rm-new'); if (nb) nb.hidden = !(canJoin && d.ready && rooms.length && !d.ban && !d.tn); }   // 🏆 v0.1.402 큐 서버 = 방 만들기 없음   // 방이 있을 때도 홈에서 만들기(예전 = 빈 목록일 때만)
  if (d.pub && d.pub.need && d.me && !d.ban) $('rooms').insertAdjacentHTML('afterbegin', '<div class="empty pub">내전 기록 공개 동의가 필요합니다<small>방에 들어가면 동의 창이 뜹니다 · 동의하지 않으면 보기만 할 수 있습니다</small></div>');   // 🔒 v0.1.253
  if (window.tnGateMount) window.tnGateMount($('h-gate'), d.ban ? null : d.gate || null);   // 🛂🎟️ v0.1.298·299 방 목록 위 칸
  $('rooms').querySelectorAll('.rm.go').forEach(el => el.onclick = () => window.api.homeJoin(el.dataset.rid));
  // 🟢 v0.1.353 접속 중(지금 서버 · 롤 로그인한 사람) — 나 → 이름순 · 방 이름 / 게임 중 / 방 밖
  { const O = d.online || { list: [] }, L = O.list || [];
    $('c-online').hidden = !(d.me && O.ready);   // 🟢 실제로 받아 왔을 때만 칸을 보임(못 받으면 예전처럼 방 목록 한 칸)
    $('online-n').textContent = O.on && O.ready ? L.length : '';
    $('online').innerHTML = !d.me ? '<div class="empty">롤에 로그인하면 지금 접속한 사람이 보입니다</div>'
      : !O.ready ? '<div class="empty">불러오는 중입니다</div>'
      : L.map(p => `<div class="on${p.game ? ' ig' : ''}"><i class="dot"></i><span class="nm">${esc(p.name)}${p.tag ? `<small>#${esc(p.tag)}</small>` : ''}</span>`
        + (p.me ? '<span class="me-tag">나</span>' : `<span class="where">${p.game ? '게임 중' : p.room ? esc(p.room) : '방 밖'}</span>`)
        + (!p.me && p.spec ? `<button class="on-spec" data-spec-key="${esc(p.key || '')}" title="이 사람 게임을 롤 관전으로 엽니다">관전</button>` : '') + '</div>').join(''); }
  // 👁️ v0.1.386 관전하기 — 롤 관전 창이 열림(롤 클라이언트가 게임 화면을 띄움)
  const specGo = async (btn, arg) => {
    if (btn.disabled) return; const t = btn.textContent; btn.disabled = true; btn.textContent = '여는 중';
    const r = await window.api.spectate(arg).catch(() => null);
    btn.disabled = false; btn.textContent = t;
    if (!r || !r.ok) window.tnAlert((r && r.err) || '관전을 열지 못했습니다');
  };
  document.querySelectorAll('[data-spec-room]').forEach(b => b.onclick = e => { e.stopPropagation(); specGo(b, { room: b.dataset.specRoom }); });
  document.querySelectorAll('[data-spec-key]').forEach(b => b.onclick = e => { e.stopPropagation(); specGo(b, { key: b.dataset.specKey }); });
  const mk = $('rm-make'); if (mk) mk.onclick = () => window.api.homeJoin('+new');
  const tp = $('rm-tnpage'); if (tp) tp.onclick = () => window.api.openTourneyPage && window.api.openTourneyPage(tp.dataset.tid);
  // 아래 줄
  $('foot').innerHTML = d.me
    ? `<span>롤 클라이언트를 켜면 창이 좌우로 붙습니다.</span><button class="ui-btn-ghost" id="f-panels">대기실 창 열기</button>`
    : `<span>지금은 게스트입니다. 방 목록만 볼 수 있습니다.</span><button class="ui-btn-ghost" id="f-tut">사용법 둘러보기</button>`;   // 🧭 v0.1.228 롤을 켜기 전에도 예시 화면으로 따라 해 봄(왼쪽 창이 이 창 위에 뜸)
  const ft = $('f-tut'); if (ft) ft.onclick = () => window.api.openTutorial();
  const fp = $('f-panels'); if (fp) fp.onclick = () => window.api.homePanels();
}

// 🏘️ v0.1.265 커뮤니티 고르기 — 예전엔 롤을 켜야 왼쪽 창 방 목록에서만 고를 수 있었음(사장님: 홈 화면에서도)
//   새로 설치(comm.ask) = 방 목록 위에 카드가 바로 열림 · 이미 고른 사람 = 머리 「커뮤니티 바꾸기」로 열고 닫음 · 방 안이면 버튼 숨김(바꾸면 앱이 다시 켜짐)
//   카드는 방 목록과 따로 그림(방 목록이 20초마다 바뀌어도 입력 중인 코드가 안 지워지게)
function commBox(d) {   // 🖧 v0.1.297 = 처음 설치(comm.ask)만 서버 고르기 카드 · 그다음 바꾸기는 머리 서버 칩(desktop/server.js)
  const C = d.comm || null, box = $('comm-box'), chg = $('comm-chg');
  if (!box || d.mode === 'logo') return;
  if (chg) chg.hidden = true;
  const show = !!(C && C.ask) && !d.ban && !d.room;
  const sig = JSON.stringify([show, C && C.list]);
  if (sig === _commSig) return; _commSig = sig;
  box.hidden = !show;
  if (!show) { box.innerHTML = ''; return; }
  if (window.tnServerPicker) window.tnServerPicker(box, C, { first: true });
}
let _lastD = null;

// 처음 나타날 때·게임 시작 로고 = 한 번만 움직임(무한 애니메이션 없음)
function intro(mode) {
  if (mode === 'plain') return;   // v0.1.165 합쳐진 창에서 이어질 때 = 차례로 나타나는 연출 없이 한 번에(왼쪽 먼저·오른쪽 나중에 보이던 것)
  if (mode === 'zip') {   // 🤐 v0.1.167 좌우 창이 그린 지퍼 테두리를 그대로 이어받아(상자 하나) 천천히 평소 테두리로 가라앉음 · 내용은 한 번에
    document.querySelectorAll('.h-zip').forEach(e => e.remove());
    const z = document.createElement('i'); z.className = 'h-zip'; document.body.appendChild(z);
    z.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 900, easing: 'ease-out', fill: 'forwards' }).onfinish = () => z.remove();
    return;
  }
  const E = 'cubic-bezier(.2,.8,.2,1)';
  const pop = (el, d, dy) => el && el.animate([{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: d, easing: E, fill: 'both' });
  if (mode === 'logo') {   // 문이 맞닿은 가운데 이음선이 위아래로 그어짐 → 선이 옅어지며 그 자리에서 로고가 피어남
    document.querySelector('.seam').animate([{ opacity: .9, transform: 'scaleY(0)' }, { opacity: .9, transform: 'scaleY(1)', offset: .45 }, { opacity: 0, transform: 'scaleY(1)' }], { duration: 760, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
    // v0.1.177 글자 중심(전부 한 번만 · 번쩍임·흔들림 없음): 이음선 → 좌우 팀 빛 → (포스터) 큰 윤곽 글자가 자간을 좁히며 자리 잡음 / (카드) 위아래 금색 선이 가운데서 벌어짐 → 제목 → 날짜 → GAME START 양옆 선
    document.querySelector('.lg-bg').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 620, delay: 140, easing: 'ease-out', fill: 'both' });
    $('lg-big').animate([{ opacity: 0, letterSpacing: '.16em', transform: 'skewX(-8deg) scale(1.05)' }, { opacity: 1, letterSpacing: '.02em', transform: 'skewX(-8deg) scale(1)' }], { duration: 760, delay: 180, easing: E, fill: 'both' });
    document.querySelectorAll('.lg-ln').forEach(e => e.animate([{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 560, delay: 200, easing: E, fill: 'both' }));
    pop($('lg-en'), 340, 8); pop($('lg-ko'), 380, 14); pop($('lg-date'), 520, 8); pop($('lg-go'), 640, 6);
    for (const [el, o] of [[$('lg-go').firstElementChild, '100% 50%'], [$('lg-go').lastElementChild, '0% 50%']]) { el.style.transformOrigin = o; el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420, delay: 740, easing: E, fill: 'both' }); }
    return;
  }
  $('hero').querySelector('.mk').animate([{ opacity: 0, transform: 'rotate(-30deg) scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: E, fill: 'both' });
  pop(document.querySelector('.tt'), 80, 10); pop($('me'), 200, 10); pop($('c-rooms'), 280, 14); pop($('c-online'), 340, 14); pop($('foot'), 400, 6);
  document.querySelectorAll('#rooms .rm').forEach((el, k) => pop(el, 340 + Math.min(k, 5) * 50, 10));   // 방 카드 차례로(한 번만)
}

$('rm-new').onclick = () => window.api.homeJoin('+new');
$('h-min').onclick = () => window.api.homeMin();
$('h-close').onclick = () => window.api.homeClose();
// 🏆 v0.1.402 큐 서버 방 목록이 비었을 때 = 대회 안내(왼쪽 창 overlay.js tnEmptyText와 같은 문구)
function tnHomeEmpty(T) {
  const x = T && T.list && T.list[0];
  let t, sub, tid = null;
  if (!x) { t = T && T.ready === false ? '대회 정보를 불러오는 중입니다' : '열린 대회가 없습니다'; sub = '운영진이 대회를 열면 이곳에 안내됩니다 · 경기 방에는 앱이 자동으로 들어갑니다'; }
  else if (x.st === 'live') { t = '대회 진행 중 · ' + x.name; sub = x.team ? `내 팀 「${x.team}」 · 경기 방이 열리면 앱이 자동으로 들어갑니다 · 롤 클라이언트와 앱을 켜 두세요` : '참가 명단에 없으면 경기 방에 자동으로 들어가지 않습니다 · 참가자라면 운영진에게 알려 주세요'; tid = x.id; }
  else { t = '대회 준비 중 · ' + x.name; sub = '운영진이 팀과 대진을 준비하고 있습니다 · 경기가 시작되면 앱이 자동으로 경기 방에 들어갑니다'; }
  if (x && T.list.length > 1) sub += ` · 다른 대회 ${T.list.length - 1}개도 있습니다`;
  return `<div class="empty big"><b>${esc(t)}</b><small>${esc(sub)}</small>${tid ? `<button class="ui-btn-gold" id="rm-tnpage" data-tid="${esc(tid)}">대진표 보기</button>` : ''}</div>`;
}
window.api.onHome(render);
window.api.onHomeIntro(intro);
window.api.getHome().then(render);

// 📢 v0.1.245 운영 공지(운영 보드에서 씀 · ✕로 닫으면 그 공지는 다시 안 뜸)
(() => {
  let N = null;
  const draw = n => { N = n; const b = $('notice'); if (!b) return; b.hidden = !n || !!n.bar; b.classList.toggle('warn', !!(n && n.lv === 'warn')); $('nt-tx').textContent = n ? n.text : ''; };
  if (window.api.onNotice) { window.api.onNotice(draw); window.api.getNotice().then(draw).catch(() => {}); }
  const x = $('nt-x'); if (x) x.onclick = () => { if (N) window.api.noticeDismiss(N.id); draw(null); };
})();
