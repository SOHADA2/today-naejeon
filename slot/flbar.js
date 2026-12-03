// 🏟️ v0.1.360 피어리스 가로줄(slot/flbar.html) — main updateFlBar가 fl-bar로 보냄 · 무한 애니메이션 없음
const ICON = id => `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id)}.png`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bar = document.getElementById('bar'), hd = bar.querySelector('.hd'), gs = bar.querySelector('.gs'), msg = bar.querySelector('.msg');
let _sig = '', _warn = 0;
function fit() {   // 아이콘 크기 = 줄 하나에 다 들어가게(최대 34 · 최소 18)
  const n = gs.querySelectorAll('.ic').length; if (!n) return;
  let lab = 0; gs.querySelectorAll('.gl').forEach(e => { lab += e.offsetWidth + 8; });
  const g = gs.querySelectorAll('.g').length, avail = gs.clientWidth - 32 - lab - 18 * (g - 1) - 3 * n;
  bar.style.setProperty('--s', Math.max(18, Math.min(34, Math.floor(avail / n))) + 'px');
}
function draw(d) {
  d = d || {};
  if (!d.show) { bar.classList.remove('on', 'pop'); _sig = ''; return; }
  document.body.classList.toggle('inside', !!d.inside);
  const hard = d.mode === 'hard', viol = Array.isArray(d.viol) ? d.viol : [], vset = new Set(viol.map(v => Number(v.c)));
  const sig = JSON.stringify([d.mode, d.rn, d.n, d.groups, d.warn, viol]);
  if (sig !== _sig) {
    _sig = sig;
    hd.innerHTML = `<em>FEARLESS</em><b>피어리스 · <i>${hard ? '하드' : '소프트'}</i></b><small>${esc(d.rn ? d.rn + ' · ' : '')}${Number(d.n) || 1}판째 · ${hard ? '두 팀 모두 못 씀' : '쓴 팀만 못 씀'}</small>`;
    let i = 0;
    gs.innerHTML = (d.groups || []).map(g => `<div class="g ${g.side === 'R' ? 'R' : 'B'}${!hard && d.mine && !g.mine ? ' dim' : ''}"><div class="gl"><b>${esc(g.name)}</b><small>${g.side === 'R' ? 'RED' : 'BLUE'}${g.mine ? ' · 내 팀' : ''} · ${g.list.length}</small></div>`
      + `<div class="ics">${g.list.map(c => `<span class="ic${Number(c) === Number(d.warn) || vset.has(Number(c)) ? ' hot' + (Number(c) !== _warn ? ' new' : '') : ''}" style="--i:${i++}"><img src="${ICON(c)}" alt=""></span>`).join('')}</div></div>`).join('');
    const vt = viol.map(v => `${esc(v.n || (v.s === 'B' ? '블루' : '레드'))}(${v.s === 'B' ? '블루' : '레드'})`).join(', ');
    msg.innerHTML = d.warn ? '<em>BLOCKED</em><span>지금 올린 챔피언은 이 시리즈에서 못 씁니다 · 다른 챔피언을 골라 주세요</span>'
      : viol.length ? `<em>VIOLATION</em><span>피어리스 위반 · ${vt} · 운영진에게 기록됩니다</span>` : '';
    msg.classList.toggle('on', !!(d.warn || viol.length));
    _warn = Number(d.warn) || 0;
    fit();
  }
  if (!bar.classList.contains('on')) { bar.classList.add('pop'); void bar.offsetWidth; bar.classList.add('on'); }
}
window.addEventListener('resize', fit);
if (window.api && window.api.onFlBar) window.api.onFlBar(draw);
else {   // 🎨 브라우저로 직접 열어 보기
  const L = [157, 238, 64, 222, 412, 103, 86, 145, 117, 119];
  draw({ show: true, mode: 'hard', rn: '결승', n: 3, groups: [{ side: 'B', name: '개미팀', list: L.slice(0, 5), mine: true }, { side: 'R', name: '웅다이팀', list: L.slice(5) }], mine: 'B' });
}
