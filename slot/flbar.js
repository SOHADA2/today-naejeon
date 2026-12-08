// 🏟️ v0.1.360 피어리스 가로줄(slot/flbar.html) — main updateFlBar가 fl-bar로 보냄 · 무한 애니메이션 없음
//   v0.1.374 가운데 정렬 = 블루 묶음(왼쪽 · 가운데 쪽으로 붙음) | 가운데 제목(경고·위반이면 빨간 판) | 레드 묶음(오른쪽)
const ICON = id => `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id)}.png`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bar = document.getElementById('bar'), hd = bar.querySelector('.hd'), sB = bar.querySelector('.sd.B'), sR = bar.querySelector('.sd.R');
let _sig = '', _warn = 0, _ntK = '', _cdT = null;
function cdTick(until) {   // 📢 v0.1.394 공지 남은 초(글자만 바꿈 · 공지가 바뀌거나 사라지면 멈춤)
  clearInterval(_cdT); _cdT = null; if (!until) return;
  const f = () => { const c = hd.querySelector('.cd'); if (!c) { clearInterval(_cdT); _cdT = null; return; } c.textContent = Math.max(0, Math.ceil((until - Date.now()) / 1000)); };
  f(); _cdT = setInterval(f, 250);
}
function fit() {   // 아이콘 크기 = 양쪽 칸 중 좁은 쪽에 맞춰 같은 크기(최대 34 · 최소 18)
  let s = 34;
  for (const sd of [sB, sR]) { const n = sd.querySelectorAll('.ic').length; if (!n) continue; const gl = sd.querySelector('.gl'); const avail = sd.clientWidth - 32 - (gl ? gl.offsetWidth + 8 : 0) - 3 * n; s = Math.min(s, Math.floor(avail / n)); }
  bar.style.setProperty('--s', Math.max(18, s) + 'px');
}
function grp(g, d, hard, vset, i0) {
  let i = i0;
  return `<div class="g ${g.side === 'R' ? 'R' : 'B'}${!hard && d.mine && !g.mine ? ' dim' : ''}"><div class="gl"><b>${esc(g.name)}</b><small>${g.side === 'R' ? 'RED' : 'BLUE'}${!hard && d.mine ? ' · 우리 팀 못 씀' : !hard ? (g.side === 'R' ? ' · 레드만 못 씀' : ' · 블루만 못 씀') : g.mine ? ' · 내 팀' : ''} · ${g.list.length}</small></div>`
    + `<div class="ics">${g.list.map(c => `<span class="ic${Number(c) === Number(d.warn) || vset.has(Number(c)) ? ' hot' + (Number(c) !== _warn ? ' new' : '') : ''}" style="--i:${i++}"><img src="${ICON(c)}" alt=""></span>`).join('')}</div></div>`;
}
// ⏱️ v0.1.413 롤 「게임 시작」 카운트다운 — 큰 남은 시간 · 아래 테두리 금빛 선이 양끝에서 줄어듦 · 마지막 10초 = 붉게 + 1초마다 한 번 튕김
//   1초에 한 번 글자·선 길이만 바꿈(투명 창이라 계속 도는 애니메이션 금지 · 선은 transition 없이 계단식)
let _goT = null, _goLast = -1;
const mmss = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
function goTick(nt) {
  clearInterval(_goT); _goT = null; _goLast = -1;
  const pg = bar.querySelector('.pg');
  if (!nt || nt.kind !== 'go' || nt.start || !nt.cd) { if (pg) pg.style.transform = nt && nt.start ? 'scaleX(0)' : ''; return; }
  const total = Math.max(1, Number(nt.sec) || 180) * 1000;
  const f = () => {
    const c = hd.querySelector('.gcd'); if (!c) { clearInterval(_goT); _goT = null; return; }
    const ms = Math.max(0, Number(nt.cd) - Date.now()), left = Math.ceil(ms / 1000);
    if (left === _goLast) return; _goLast = left;
    c.textContent = mmss(left);
    if (pg) pg.style.transform = `scaleX(${Math.max(0, Math.min(1, ms / total)).toFixed(4)})`;
    const hot = !nt.rec && left <= 10 && left > 0; hd.classList.toggle('hot', hot);
    if (hot) { c.classList.remove('tk'); void c.offsetWidth; c.classList.add('tk'); }   // 한 번 튕김(1초에 한 번 · 10번만)
  };
  f(); _goT = setInterval(f, 200);
}
function pips(p, side) {   // 두 팀 자리 칸(앉은 수만큼 불) — 피어리스 챔피언 칸이 없을 때만 양옆에
  if (!p) return '';
  const x = side === 'R' ? p.b : p.a; if (!x) return '';
  const n = Math.max(1, Math.min(5, Number(x.need) || 5)), h = Math.max(0, Math.min(n, Number(x.have) || 0));
  return `<div class="pp ${side}${p.full ? ' full' : ''}"><div class="gl"><b>${esc(x.name)}</b><small>${side === 'R' ? 'RED' : 'BLUE'} · <i class="num">${h}/${n}</i></small></div><div class="pps">${Array.from({ length: n }, (_, i) => `<span class="pip${i < h ? ' on' : ''}" style="--i:${i}"></span>`).join('')}</div></div>`;
}
function sweep(red) {   // ✨ v0.1.410 테두리 빛 한 번(다시 걸면 처음부터)
  bar.classList.remove('sweep', 'red'); void bar.offsetWidth; bar.classList.add('sweep'); if (red) bar.classList.add('red');
}
function draw(d) {
  d = d || {};
  if (!d.show) { bar.classList.remove('on', 'pop', 'sweep', 'red', 'going'); _sig = ''; _ntK = ''; cdTick(0); goTick(null); return; }
  document.body.classList.toggle('inside', !!d.inside);
  const hard = d.mode === 'hard', viol = Array.isArray(d.viol) ? d.viol : [], vset = new Set(viol.map(v => Number(v.c)));
  const nt = d.note || null, sig = JSON.stringify([d.mode, d.rn, d.n, d.groups, d.warn, viol, nt]);
  if (sig !== _sig) {
    _sig = sig;
    const G = d.groups || [], gB = G.find(g => g.side !== 'R'), gR = G.find(g => g.side === 'R');
    // v0.1.379 소프트 + 내 팀 있음 = 우리 팀이 못 고르는 것만 아이콘 · 상대 쪽은 「써도 됩니다」 글(사장님: 두 팀 것이 다 떠 있어 헷갈림)
    const note = side => `<div class="g-note ${side}"><b>상대 팀</b>이 쓴 챔피언은<br><em>우리가 써도 됩니다</em></div>`;
    const soloMine = !hard && (d.mine === 'B' || d.mine === 'R');
    sB.innerHTML = soloMine && d.mine !== 'B' ? note('B') : gB ? grp(gB, d, hard, vset, 0) : nt && nt.pips ? pips(nt.pips, 'B') : '';
    sR.innerHTML = soloMine && d.mine !== 'R' ? note('R') : gR ? grp(gR, d, hard, vset, gB ? gB.list.length : 0) : nt && nt.pips ? pips(nt.pips, 'R') : '';
    const vt = viol.map(v => `${esc(v.n || (v.s === 'B' ? '블루' : '레드'))}(${v.s === 'B' ? '블루' : '레드'})`).join(', ');
    const bad = !!(d.warn || viol.length), showNt = nt && !bad;   // 📢 공지 = 가운데 칸(피어리스 경고·위반이 먼저)
    const go = showNt && nt.kind === 'go';
    hd.className = 'hd' + (bad ? ' bad' : go ? ' go' + (nt.start ? ' st' : '') + (nt.rec ? ' rec' : '') + (nt.k !== _ntK ? ' new' : '') : showNt ? ' note' + (nt.side ? ' ' + nt.side : '') + (nt.kind === 'wait' ? ' wait' : '') + (nt.op ? ' op' : '') + (nt.lv === 'warn' ? ' warn' : '') + (nt.k !== _ntK ? ' new' : '') : '');
    bar.classList.toggle('going', !!(go && !nt.start && !nt.rec));
    hd.innerHTML = go ? (nt.start || nt.rec ? `<em>${esc(nt.em)}</em><b class="gt">${esc(nt.t)}</b>`
        : `<em>${esc(nt.em)}</em><div class="gw"><b class="gcd num"></b><span>${esc(nt.t)}</span></div>`)   // ⏱️ v0.1.413 게임 시작 카운트다운
      : showNt && nt.op ? `<em>${esc(nt.em || 'NOTICE')}</em><b><span>${esc(nt.t)}</span></b>`   // 📢 v0.1.403 운영 보드 공지 · v0.1.409 한 줄 + 길면 흐름(mqFit)
      : showNt ? `<em>${esc(nt.em || 'NOTICE')}</em><b title="${esc(nt.t)}">${esc(nt.t)}</b>`
        + (nt.cd ? `<small><i class="cd num"></i>${esc(nt.cdt || '초')}${nt.s ? ' · ' + esc(nt.s) : ''}</small>` : nt.s ? `<small title="${esc(nt.s)}">${esc(nt.s)}</small>` : '')
      : d.warn ? '<em>BLOCKED</em><b>못 쓰는 챔피언입니다</b><small>피어리스 · 다른 챔피언을 골라 주세요</small>'
      : viol.length ? `<em>VIOLATION</em><b title="${vt}">피어리스 위반 · ${vt}</b><small>실수라면 「종료」를 눌러 다시 · 기록에 남습니다</small>`   // v0.1.380 사장님: 실수하면 종료 → 다시 시작 안내(롤 「종료」 = 방장 아니어도 · 다시 한 밴픽의 위반도 기록)
      : `<em>FEARLESS</em><b>피어리스 · <i>${hard ? '하드' : '소프트'}</i></b><small>${esc(d.rn ? d.rn + ' · ' : '')}${Number(d.n) || 1}판째 · ${hard ? '두 팀 모두 못 씀' : d.mine ? '우리 팀이 쓴 챔피언만 못 씀' : '쓴 팀만 못 씀'}</small>`;
    if (showNt && nt.k !== _ntK && bar.classList.contains('on') && !(nt.kind === 'wait' && _ntK.startsWith('w'))) sweep(nt.lv === 'warn');   // ✨ 떠 있는 동안 새 공지(자리 기다림 숫자만 바뀐 건 빼고)
    _warn = Number(d.warn) || 0; _ntK = showNt ? nt.k : '';
    cdTick(showNt && nt.cd && !go ? Number(nt.cd) : 0); goTick(go ? nt : null);
    fit(); mqFit(showNt && nt.op ? nt : null);
  }
  if (!bar.classList.contains('on')) { bar.classList.add('pop'); void bar.offsetWidth; bar.classList.add('on'); sweep(!!(nt && nt.lv === 'warn' && !(d.warn || viol.length))); }
}
let _mqNt = null;
function mqFit(nt) {   // 📢 v0.1.409 운영 공지가 칸보다 길면 흐르게 · 횟수 = 가로줄에 떠 있는 시간(일반 30초 · 중요 60초)만큼
  _mqNt = nt; const b = nt && hd.querySelector('b'), sp = b && b.querySelector('span'); if (!sp) return;
  b.classList.add('mq'); const ov = sp.offsetWidth - b.clientWidth;
  if (ov <= 2) { b.classList.remove('mq'); return; }
  const d = 3 + ov / 45, n = Math.max(2, Math.round((nt.lv === 'warn' ? 60 : 30) / d / 2) * 2);   // 짝수 = 끝나면 처음 자리(글 앞부분)로
  b.style.setProperty('--mq', -ov + 'px'); b.style.setProperty('--mqd', d.toFixed(2) + 's'); b.style.setProperty('--mqn', String(n));
}
window.addEventListener('resize', () => { fit(); if (_mqNt) mqFit(_mqNt); });
if (window.api && window.api.onFlBar) window.api.onFlBar(draw);
else {   // 🎨 브라우저로 직접 열어 보기
  const L = [157, 238, 64, 222, 412, 103, 86, 145, 117, 119];
  draw({ show: true, mode: 'hard', rn: '결승', n: 3, groups: [{ side: 'B', name: '개미팀', list: L.slice(0, 5), mine: true }, { side: 'R', name: '웅다이팀', list: L.slice(5) }], mine: 'B' });
}
