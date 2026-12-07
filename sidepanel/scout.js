// 🔎 v0.1.364 상대 팀 정보(협곡 내전 챔피언 선택 동안만 · 사장님: 상대와 많이 해 보지 않았을 수 있어 적당한 정보 전달)
//   main scoutView → {active, mine, teams:[{side, label, blue, players:[{name, pub, cur{q,t,d,lp}, prev{t,d}, rk[{c,n}], rkN, ms[c], ih[{c,n}], ihN, pos}]}], cn{챔피언: 이름}}
//   챔피언 선택이 시작되면 이 탭을 저절로 열고 끝나면 원래 탭으로 · ⚠️ 이 창의 다른 스크립트와 최상위 이름이 겹치지 않게(SCT·sct…)
const SCT = { v: null, from: null };
const SCT_TIER = { IRON: '아이언', BRONZE: '브론즈', SILVER: '실버', GOLD: '골드', PLATINUM: '플래티넘', EMERALD: '에메랄드', DIAMOND: '다이아몬드', MASTER: '마스터', GRANDMASTER: '그랜드마스터', CHALLENGER: '챌린저', UNRANKED: '언랭' };
const SCT_POS = { TOP: '탑', JUNGLE: '정글', MIDDLE: '미드', BOTTOM: '원딜', UTILITY: '서폿' };
const sctIc = id => `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id)}.png`;
// v0.1.365 한 사람 = 한 줄(사장님: 정보가 너무 많음 → 시인성·직관) — [포지션] [이름 / 티어 · 지난 시즌] [챔피언 3]
//   챔피언 3 = 내전에서 고른 것 먼저(금색 테두리) → 랭크 모스트(없으면 숙련도) · 판 수는 마우스를 올리면
const SCT_SHORT = { PLATINUM: '플래', EMERALD: '에메', DIAMOND: '다이아', GRANDMASTER: '그마', CHALLENGER: '챌린저', UNRANKED: '언랭' };
const SCT_DIV = { I: 1, II: 2, III: 3, IV: 4 };
// v0.1.397 티어 딱지(사장님: 글자만이라 빽빽함 → 「현 마스터」 「전 그마」 딱지) — 짧은 이름 + 단계 숫자 · 정식 이름·LP는 마우스를 올리면
const sctBadge = (x, pre, prev) => { const t = x && x.t ? String(x.t) : 'UNRANKED', hi = ['MASTER', 'GRANDMASTER', 'CHALLENGER', 'UNRANKED'].includes(t), nm = (SCT_SHORT[t] || SCT_TIER[t] || t) + (!hi && x.d && SCT_DIV[x.d] ? SCT_DIV[x.d] : ''); return `<span class="sc-bd b-${t.toLowerCase()}${prev ? ' prev' : ''}" title="${escH((prev ? '지난 시즌 최고 ' : '지금 ') + (t === 'UNRANKED' ? '언랭' : sctTierTx(x)))}"><i>${pre}</i>${escH(nm)}</span>`; };
function sctTierTx(x, short) {
  if (!x || !x.t) return '';
  const nm = (short && SCT_SHORT[x.t]) || SCT_TIER[x.t] || x.t, hi = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x.t);
  return nm + (hi ? (x.lp != null && !short ? ` ${x.lp}LP` : '') : (x.d ? ' ' + x.d : ''));
}
function sctPicks(p) {   // → [{c, ih, rk, ms}] 최대 3
  const out = [], at = c => out.find(x => x.c === c) || (out.push({ c }), out[out.length - 1]);
  for (const x of p.ih || []) at(x.c).ih = x.n;
  for (const x of p.rk || []) at(x.c).rk = x.n;
  for (const c of p.ms || []) at(c).ms = 1;
  return out.slice(0, 3);
}
function sctRow(p, cn) {
  const pos = `<span class="sc-pos${p.pos && SCT_POS[p.pos] ? '' : ' none'}">${p.pos && SCT_POS[p.pos] ? SCT_POS[p.pos] : '-'}</span>`;
  if (!p.pub) return `<div class="sc-r off">${pos}<span class="sc-who"><b class="sc-nm"><span class="sc-nt">${escH(p.name)}</span></b><span class="sc-tl dim">기록 비공개</span></span><span class="sc-chs"></span></div>`;
  const cur = sctBadge(p.cur, '현', false), prev = p.prev && p.prev.t && p.prev.t !== 'UNRANKED' ? sctBadge(p.prev, '전', true) : '';
  const chs = sctPicks(p).map(x => {
    const tip = [(cn && cn[x.c]) || '', x.ih ? `내전 ${x.ih}판` : '', x.rk ? `랭크 ${x.rk}판` : '', x.ms && !x.rk ? '숙련도 상위' : ''].filter(Boolean).join(' · ');
    return `<img class="sc-ci${x.ih ? ' ih' : ''}" src="${sctIc(x.c)}" alt="" title="${escH(tip)}" data-err="hide">`;
  }).join('');
  return `<div class="sc-r">${pos}<span class="sc-who"><b class="sc-nm"><span class="sc-nt">${escH(p.name)}</span></b><span class="sc-tl sc-bds">${cur}${prev}</span></span><span class="sc-chs">${chs || '<span class="sc-none">기록 없음</span>'}</span></div>`;
}
function renderScout() {
  const body = $('sc-body'); if (!body) return;
  const v = SCT.v;
  if (!v || !v.active) { body.innerHTML = '<div class="td-state">협곡 내전 챔피언 선택이 시작되면 상대 팀 정보가 여기에 나옵니다</div>'; return; }
  body.innerHTML = (v.teams || []).map(t => `<div class="sc-team ${t.blue ? 'blue' : 'red'}">
      <div class="sc-hd"><span class="sp-en">SCOUTING</span><b>${v.mine ? '상대 팀' : escH(t.label)}</b><span class="sc-side">${t.blue ? '블루' : '레드'}${v.mine ? ' · ' + escH(t.label) : ''}</span></div>
      ${(t.players || []).map(p => sctRow(p, v.cn)).join('')}
    </div>`).join('') +
    `<div class="sc-foot"><span class="sc-key"></span>금색 테두리 = 우리 내전에서 고른 챔피언 · 나머지 = 랭크에서 많이 한 챔피언(없으면 숙련도) · 아이콘에 마우스를 올리면 판 수</div>`;
  setTimeout(sctMarquee, 30);
}
// v0.1.396 긴 닉네임 = 잘린 만큼 왼쪽으로 흘려 보여 줌(사장님) · 칸 폭을 재서 넘친 이름만 .mq + 흘릴 거리
function sctMarquee() {
  document.querySelectorAll('#sc-body .sc-nm').forEach(el => {
    const t = el.firstElementChild; if (!t) return;
    const over = el.scrollWidth - el.clientWidth, on = over > 2 && el.clientWidth > 0;   // ⚠️ 안쪽 인라인 칸의 scrollWidth는 0 → 바깥 칸의 넘친 폭으로
    el.classList.toggle('mq', on);
    if (on) { el.style.setProperty('--mq', `-${over + 6}px`); el.style.setProperty('--mqd', `${(2.6 + over / 45).toFixed(2)}s`); el.title = t.textContent; }
  });
}
function applyScout(d) {
  const was = !!(SCT.v && SCT.v.active), now = !!(d && d.active);
  SCT.v = d || null;
  const tab = $('sp-tab-scout'); if (tab) tab.style.display = now ? '' : 'none';
  if (now && !was && _account && _curCat !== 'scout') { SCT.from = _curCat; switchCat('scout'); return; }   // 챔피언 선택 시작 → 이 탭
  if (!now && was) { const back = SCT.from; SCT.from = null; if (_curCat === 'scout') switchCat(back && back !== 'scout' ? back : 'home'); return; }   // 끝나면 원래 탭
  if (_curCat === 'scout') renderScout();
}
window.renderScout = renderScout;
let _sctRz = 0; window.addEventListener('resize', () => { clearTimeout(_sctRz); _sctRz = setTimeout(() => { if (_curCat === 'scout') sctMarquee(); }, 150); });   // 도킹 폭(300~400)이 바뀌면 다시 잼
window.api.getScout().then(applyScout).catch(() => {});
window.api.onScout(applyScout);
