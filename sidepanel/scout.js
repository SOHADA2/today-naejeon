// 🔎 v0.1.364 상대 팀 정보(협곡 내전 챔피언 선택 동안만 · 사장님: 상대와 많이 해 보지 않았을 수 있어 적당한 정보 전달)
//   main scoutView → {active, mine, teams:[{side, label, blue, players:[{name, pub, cur{q,t,d,lp}, prev{t,d}, rk[{c,n}], rkN, ms[c], ih[{c,n}], ihN, pos}]}], cn{챔피언: 이름}}
//   챔피언 선택이 시작되면 이 탭을 저절로 열고 끝나면 원래 탭으로 · ⚠️ 이 창의 다른 스크립트와 최상위 이름이 겹치지 않게(SCT·sct…)
const SCT = { v: null, from: null };
const SCT_TIER = { IRON: '아이언', BRONZE: '브론즈', SILVER: '실버', GOLD: '골드', PLATINUM: '플래티넘', EMERALD: '에메랄드', DIAMOND: '다이아몬드', MASTER: '마스터', GRANDMASTER: '그랜드마스터', CHALLENGER: '챌린저', UNRANKED: '언랭' };
const SCT_POS = { TOP: '탑', JUNGLE: '정글', MIDDLE: '미드', BOTTOM: '원딜', UTILITY: '서폿' };
const sctIc = id => `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id)}.png`;
function sctTier(x, cls) {
  if (!x || !x.t) return `<span class="${cls} none">-</span>`;
  const nm = SCT_TIER[x.t] || x.t, hi = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x.t);
  const tail = hi ? (x.lp != null ? ` ${x.lp}LP` : '') : (x.d ? ' ' + x.d : '');
  return `<span class="${cls} t-${String(x.t).toLowerCase()}">${escH(nm + tail)}</span>`;
}
function sctChamps(list, cn, unit) {
  return `<span class="sc-chs">${list.map(x => { const c = x.c || x, n = x.n; return `<span class="sc-ch" title="${escH((cn && cn[c]) || '')}${n ? ` · ${n}${unit}` : ''}"><img src="${sctIc(c)}" alt="" data-err="hide">${n ? `<small class="num">${n}</small>` : ''}</span>`; }).join('')}</span>`;
}
function sctPlayer(p, cn) {
  const head = `<div class="sc-ph">${p.pos && SCT_POS[p.pos] ? `<span class="sc-pos">${SCT_POS[p.pos]}</span>` : ''}<b class="sc-nm">${escH(p.name)}</b></div>`;
  if (!p.pub) return `<div class="sc-p off">${head}<div class="sc-off">기록 공개 전 · 정보 없음</div></div>`;
  const tier = `<div class="sc-tier"><span class="sc-lb">현재${p.cur && p.cur.q === 'flex' ? ' · 자유' : p.cur && p.cur.q === 'solo' ? ' · 솔로' : ''}</span>${sctTier(p.cur, 'sc-tv')}<span class="sc-lb">지난 시즌 최고</span>${sctTier(p.prev, 'sc-tv prev')}</div>`;
  const rk = p.rk && p.rk.length ? `<div class="sc-row"><span class="sc-lb">랭크 모스트</span>${sctChamps(p.rk, cn, '판')}</div>`
    : p.ms && p.ms.length ? `<div class="sc-row"><span class="sc-lb">숙련도</span>${sctChamps(p.ms, cn, '')}</div>`
    : `<div class="sc-row"><span class="sc-lb">랭크 모스트</span><span class="sc-none">최근 랭크 기록 없음</span></div>`;
  const ih = p.ih && p.ih.length ? `<div class="sc-row"><span class="sc-lb">내전 모스트</span>${sctChamps(p.ih, cn, '판')}<span class="sc-n">${p.ihN}판</span></div>`
    : `<div class="sc-row"><span class="sc-lb">내전 모스트</span><span class="sc-none">이 서버 협곡 내전 기록 없음</span></div>`;
  return `<div class="sc-p">${head}${tier}${rk}${ih}</div>`;
}
function renderScout() {
  const body = $('sc-body'); if (!body) return;
  const v = SCT.v;
  if (!v || !v.active) { body.innerHTML = '<div class="td-state">협곡 내전 챔피언 선택이 시작되면 상대 팀 정보가 여기에 나옵니다</div>'; return; }
  body.innerHTML = (v.teams || []).map(t => `<div class="sp-card sc-team ${t.blue ? 'blue' : 'red'}">
      <div class="sp-hd"><div class="sp-hd-tx"><span class="sp-en">SCOUTING</span><span class="sp-t">${v.mine ? '상대 팀' : t.label} <small>${escH(t.label)} · ${t.blue ? '블루' : '레드'}</small></span></div></div>
      ${(t.players || []).map(p => sctPlayer(p, v.cn)).join('')}
    </div>`).join('') +
    `<div class="sc-foot">롤 프로필에서 누구나 볼 수 있는 공식 랭크·숙련도와 이 서버 협곡 내전 기록입니다 · 기록 공개에 동의한 사람만 보입니다</div>`;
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
window.api.getScout().then(applyScout).catch(() => {});
window.api.onScout(applyScout);
