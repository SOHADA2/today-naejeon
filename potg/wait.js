// ⏳ 팟지 기다림 화면(2026-11-01 · 사장님: 팟지 녹화하는 1~2분이 붕 뜸) — 녹화하는 동안 가운데 창에서
//   맨 위 = 진행 막대(퍼센트·남은 시간·단계) · 아래 = 탭(자동으로 9초마다 넘어감 · 누르면 20초 멈춤)
//   📇 v0.1.238(사장님: 팟지 누가 받을지 예측 투표는 빼고 본인 관련 정보를 먼저 · 자동 넘김 대신 넘기기 버튼) — 첫 탭 = 「내 판」 카드 · 예측 탭·오늘의 예측왕 없앰
//   · 자동 넘김 없음 → 탭 줄 오른쪽 ‹ n/m › · ← → 키 · 탭을 눌러도 됨
//   🔮 예측(누가 팟지일까? 후보 2~3 · 한 표 · 실시간 표 수) · 📊 기록(피해량·받은 피해·힐·CC 상위 5) · 🎉 재미(캐리·탱커·힐러·CC·버스·최다 데스·퍼블·멀티킬·골드·KDA·천적)
//   🗺️ 킬 지도(칼바람 다리 + 킬 자리 + 시간 줄) · 🧩 증강(10명이 고른 증강) · 🏆 오늘(순위 변화·연승·오늘의 예측왕·투표 현황)
//   데이터 = main waitView(today/potgWait + 경기 기록) 'potg-wait' 3초마다·표 바뀔 때 · 진행 막대 'potg-wait-prog' 0.5초마다(녹화하는 앱)
//   팟지가 공개되면('potg') 이 화면은 숨고 바로 소개로 · 무한 애니메이션 없음(값이 바뀔 때만 transition)
(() => {
  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = id => id ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id)}.png` : '';
  const face = (id, cls, name) => `<span class="wr-av ${cls || ''}" data-n="${E(String(name || '').slice(0, 1))}">${id ? `<img src="${ICON(id)}" alt="" data-err="rm">` : ''}</span>`;
  const num = n => Math.round(n || 0).toLocaleString('en-US');
  const mmss = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
  const room = $('pg-room');
  let lastP = null, V = null, tab = null, autoAt = 0, holdUntil = 0, sigs = {}, timer = null, picked = false, voteEnd = 0, voteDoneAt = 0;   // 🗳️ voteEnd = 투표 마감(이 창 시계) · voteDoneAt = 마감을 처음 본 때(결과를 6초 보여 줌)   // picked = 사람이 탭을 직접 고름(그 전엔 「내 판」이 생기면 그리로)

  const TABS = [
    { k: 'vote', t: '명장면 투표', ok: v => !!(v.vote && v.cands && v.cands.length >= 2) },   // 🗳️ 2026-12-04
    { k: 'me', t: '내 판', ok: v => !!myStat(v) },
    { k: 'stats', t: '이번 판 1위', ok: v => v.stats && v.stats.length },
    { k: 'fun', t: '재미', ok: v => v.stats && v.stats.length },
    { k: 'map', t: '킬 지도', ok: v => v.kills && v.kills.length },
    { k: 'aug', t: '증강', ok: v => v.stats && v.stats.some(p => p.aug && p.aug.length) },
    { k: 'today', t: '오늘', ok: v => v.today && (v.today.rows.length || v.today.kings.length || v.today.normal) },
  ];
  const myStat = v => v && v.meCard && v.stats ? v.stats.find(p => p.n === v.meCard.n) || null : null;
  const teamName = (tm, v) => v.kind === 'normal' ? (tm === 100 ? '블루' : '레드') : (tm === 100 ? '1팀' : '2팀');

  // ── 맨 위: 진행 막대 ──
  const STEPS = v => ['리플레이', v.hero ? '팟지 장면' : '장면 녹화'].concat(v.hero ? ['숨은 영웅'] : []).concat(['올리기']);
  function stepOf(sub, v) {
    const s = String(sub || '');
    if (/올리는 중|정리/.test(s)) return STEPS(v).length - 1;
    if (/장면 2\/2/.test(s)) return 2;
    if (/장면/.test(s)) return 1;
    return 0;
  }
  function prog(p) {
    if (!V) return;
    p = p || V.prog || {};
    if (p.pct == null && lastP && lastP.g === V.gameId) p = lastP.p;   // v0.1.314 다시 보낸 내용에 진행 값이 비면 마지막 값 유지(퍼센트 칸이 사라졌다 돌아오며 본문이 들썩이던 것)
    else if (p.pct != null) lastP = { g: V.gameId, p };
    const pct = p.pct == null ? null : p.pct;
    $('wr-pct').innerHTML = pct == null ? '' : `${pct}<small>%</small>`;
    $('wr-left').textContent = pct == null ? '' : `약 ${p.left}초 남음`;
    $('wr-bar').style.width = (pct || 2) + '%';
    const st = stepOf(p.sub, V);
    [...$('wr-steps').children].forEach((n, i) => { n.classList.toggle('done', i < st); n.classList.toggle('on', i === st); });
  }

  // ── 탭 ──
  function tabs() {
    const list = TABS.filter(x => x.ok(V));
    // 🗳️ 투표 중(+ 끝나고 6초)엔 투표 탭 · 그 뒤엔 예전처럼 「내 판」 — 사람이 탭을 직접 고르면 그대로
    const voteNow = V.vote && (V.vote.open || (voteDoneAt && Date.now() - voteDoneAt < 6000));
    const pref = picked ? null : (voteNow && list.find(x => x.k === 'vote')) || list.find(x => x.k === 'me') || null;
    if (pref) tab = pref.k; else if (!list.some(x => x.k === tab)) tab = list[0] ? list[0].k : null;
    const i = list.findIndex(x => x.k === tab);
    const html = list.map(x => `<button data-k="${x.k}" class="${x.k === tab ? 'on' : ''}">${E(x.t)}</button>`).join('')
      + (list.length > 1 ? `<span class="wr-nav"><button class="wr-nv" data-go="-1" ${i <= 0 ? 'disabled' : ''} aria-label="이전">‹</button><b class="num">${i + 1}<i>/${list.length}</i></b><button class="wr-nv nx" data-go="1" ${i >= list.length - 1 ? 'disabled' : ''}>${i < list.length - 1 ? `${E(list[i + 1].t)} ›` : '›'}</button></span>` : '');
    if ($('wr-tabs').innerHTML !== html) $('wr-tabs').innerHTML = html;
    return list;
  }
  function go(d) { const list = TABS.filter(x => V && x.ok(V)), i = list.findIndex(x => x.k === tab), j = i + d; if (j < 0 || j >= list.length) return; tab = list[j].k; picked = true; render(true); }
  $('wr-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.go) { go(+b.dataset.go); return; } tab = b.dataset.k; picked = true; render(true); });
  document.addEventListener('keydown', e => { if (!V || room.style.display === 'none') return; if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); });

  // ── 🗳️ 명장면 투표(2026-12-04 · 사장님 A안) — 후보 3~4개(시각 순) · 누르면 한 표(마감 전까지 바꿈) · 가장 많이 고른 장면을 리플레이로 찍음 · 동점·표 없음 = 자동 점수 1위 ──
  // 사장님(2026-12-04): 정사각형 말고 큰 카드 · 표 수는 안 보여 줌(보고 따라 고르게 됨) · 톤앤매너 = 남색 판·금색 가는 선·잘린 모서리·영문 라벨
  const VEN = { 처치: 'KILL', 킬: 'KILL', 솔로킬: 'SOLO KILL', 더블킬: 'DOUBLE KILL', 트리플킬: 'TRIPLE KILL', 쿼드라킬: 'QUADRA KILL', 펜타킬: 'PENTA KILL', 셧다운: 'SHUTDOWN',
    '바론 스틸': 'BARON STEAL', '드래곤 스틸': 'DRAGON STEAL', '전령 스틸': 'HERALD STEAL', '공허 유충 스틸': 'VOIDGRUB STEAL',
    '결승 한타': 'GAME-WINNING FIGHT', '바론 한타': 'BARON FIGHT', 난타전: 'SLUGFEST', '에이스 한타': 'ACE', 한타: 'TEAMFIGHT' };
  const SPL = c => c.art || '';   // main potgWaitStart가 넣은 로딩 화면 그림(그 사람 스킨)
  const _pre = new Set();   // 🗳️ 카드 그림 미리 받기(카드가 그려질 때 늦게 뜨지 않게 · 받은 주소는 브라우저가 기억)
  function preload(v) { for (const c of (v && v.cands) || []) for (const u of [c.art].concat((c.ros || []).map(r => r.art))) if (u && !_pre.has(u)) { _pre.add(u); try { const im = new Image(); im.src = u; } catch (_) {} } }
  function vote(v) {
    preload(v);
    const C = v.cands || [], open = !!v.vote.open, win = v.vote.win;
    const head = open
      ? `<div class="wv-h"><b>명장면 투표</b><span class="wv-sub">다시 보고 싶은 장면을 골라 주세요 · 가장 많이 고른 장면을 리플레이로 찍습니다</span><span class="wv-left" id="wv-left"></span></div>`
      : `<div class="wv-h"><b>투표 끝</b><span class="wv-sub">${win != null && C[win] ? `「${E(C[win].label)}」 장면을 찍는 중` : '자동으로 고른 장면을 찍는 중'}</span></div>`;
    const cards = C.map((c, i) => {
      const tm = c.team === 'teamB' ? 2 : c.team === 'teamA' ? 1 : 0, me = v.mine === i, won = !open && win === i, sp = SPL(c);
      const side = c.team === 'teamB' ? '2팀' : c.team === 'teamA' ? '1팀' : '';
      const fr = c.kind === 'fight' && Array.isArray(c.ros) && c.ros.length ? c.ros : null;   // 🗳️ 2026-12-06 한타 카드 = 한 명 그림 대신 이긴 팀 아이콘 5개 + 「4킬 0데스 · 완승」
      const verdict = fr && Number.isFinite(c.fk) && Number.isFinite(c.fd) ? `${c.fk}킬 ${c.fd}데스 · ${c.fd === 0 ? '완승' : c.fk - c.fd <= 1 ? '접전' : '승리'}` : '';
      const who = c.kind === 'fight' ? (fr ? `MVP · ${E(c.name)}${c.champ && c.champ !== c.name ? ` (${E(c.champ)})` : ''}` : `${side} · MVP ${E(c.name)}`) : `${E(c.name)}${c.champ && c.champ !== c.name ? ` · ${E(c.champ)}` : ''}`;
      const mark = won ? '<span class="wv-mk win">선정</span>' : me ? '<span class="wv-mk me">내 선택</span>' : '';
      return `<button class="wv tm${tm}${me ? ' mine' : ''}${won ? ' win' : ''}${!open && !won ? ' lose' : ''}" data-vi="${i}"${open ? '' : ' disabled'} style="--i:${i}">
        ${fr ? `<span class="wv-ros">${fr.map(r => `<span class="wv-ri${r.mvp ? ' mvp' : ''}" title="${E(r.champ || '')}" style="--a:url('${E(r.art || ('https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/' + (Number(r.id) || 0) + '.png'))}')"></span>`).join('')}</span>` : `<span class="wv-art"${sp ? ` style="--sp:url('${E(sp)}')"` : ''}></span>`}
        <span class="wv-top"><b class="num">${mmss(c.t)}</b><i>${c.kind === 'fight' ? '한타' : '플레이'}</i>${mark}</span>
        <span class="wv-bot">
          <strong class="wv-l">${E(c.label)}</strong>
          ${verdict ? `<span class="wv-vd"><b>${side}</b>${E(verdict)}</span>` : ''}
          <span class="wv-n">${who}</span>
          <span class="wv-tags">${(c.tags || []).map(t => `<i>${E(t)}</i>`).join('')}</span>
        </span>
      </button>`;
    }).join('');
    return head + `<div class="wv-grid n${C.length}">${cards}</div>` + (open ? `<p class="wv-foot">${v.mine == null ? '카드를 누르면 선택 · 마감 전까지 바꿀 수 있습니다' : '다른 카드를 누르면 선택이 바뀝니다'} · 결과는 마감 뒤에 공개</p>` : '');
  }
  function voteTick() {   // 남은 초만 바꿈(카드는 안 다시 그림)
    const el = $('wv-left'); if (!el || !V || !V.vote) return;
    const s = Math.ceil((voteEnd - Date.now()) / 1000);
    el.innerHTML = s > 0 ? `<b class="num">${s}</b>초 남음` : '마감 중';
  }
  $('wr-body').addEventListener('click', e => { const b = e.target.closest('[data-vi]'); if (!b || b.disabled || !V || !V.vote || !V.vote.open) return; try { window.api.potgGuess(+b.dataset.vi); } catch (_) {} });

  // ── 📇 내 판(v0.1.238 · v0.1.312 다시 짬) — 왼쪽 = 내 챔피언 스킨 일러스트(승패·모드·시간·챔피언·배지) · 오른쪽 = 큰 피해량 + 수치 6칸(칸마다 「전체 n위 · 팀 n위」) + 증강(이름)·아이템 ──
  //   자료 = 정산(10명 · 서버 경기 기록) + 게임 끝 순간 내 능력치(이 PC 라이브 클라이언트 · 없으면 그 칸만 빠짐)
  // 📊 v0.1.312 숫자만으로는 가늠이 안 됨(사장님) → 그래프: 고리(%·전체 중 비율) · 막대(이번 판 최고 대비 · 흰 눈금 = 10명 평균) · K/D/A 띠 · 10명 막대
  const pctOf = x => Math.max(0, Math.min(100, x)).toFixed(1);
  const ring = (pct, cls) => `<svg class="ring ${cls || ''}" viewBox="0 0 44 44" aria-hidden="true"><circle class="bg" cx="22" cy="22" r="${cls === 'big' ? 20.5 : 18}"/><circle class="fg" cx="22" cy="22" r="${cls === 'big' ? 20.5 : 18}" pathLength="100" style="stroke-dasharray:${pctOf(pct)} 100"/></svg>`;
  const mbar = (val, max, avg) => `<span class="mb"><i style="width:${max ? pctOf(Math.max(3, val / max * 100)) : 0}%"></i>${avg && max ? `<u style="left:${pctOf(avg / max * 100)}%"></u>` : ''}</span>`;
  const rankIn = (list, p, f) => list.slice().sort((a, b) => (+f(b) || 0) - (+f(a) || 0)).indexOf(p) + 1;
  const rkChip = (all, team) => all && all <= 3 ? `<span class="rk${all === 1 ? ' top' : ''}">전체 ${all}위${team && team !== all ? ` · 팀 ${team}위` : ''}</span>` : team && team <= 2 ? `<span class="rk tm">팀 ${team}위</span>` : '';   // 좋은 순위만(전체 3위·팀 2위 안) — 낮은 순위는 안 붙임
  function me(v) {
    const p = myStat(v), M = v.meCard || {}, f = M.fin, S = v.stats;
    const team = S.filter(x => x.tm === p.tm), tk = team.reduce((a, x) => a + x.k, 0), td = team.reduce((a, x) => a + x.dmg, 0);
    const kp = tk ? Math.round((p.k + p.a) / tk * 100) : 0, share = td ? Math.round(p.dmg / td * 100) : 0;
    const R = fn => [rankIn(S, p, fn), rankIn(team, p, fn)];
    const badges = [];
    if (p.dmg && R(x => x.dmg)[0] === 1) badges.push('피해량 1위');
    if (p.multi >= 3) badges.push(['', '', '', '트리플킬', '쿼드라킬', '펜타킬'][p.multi]);
    if (p.tk && R(x => x.tk)[0] === 1) badges.push('받아낸 피해 1위');
    if (p.heal >= 2000 && R(x => x.heal)[0] === 1) badges.push('힐·보호막 1위');
    if (p.cc >= 20 && R(x => x.cc)[0] === 1) badges.push('CC 1위');
    if (p.fb) badges.push('퍼스트 블러드');
    const kda = ((p.k + p.a) / Math.max(1, p.d)).toFixed(1);
    const cell = (l, val, chip, cu, viz, rc) => `<div class="c${rc ? ' rc' : ''}"><small>${E(l)}</small><b class="num${cu ? ' cu' : ''}">${E(val)}</b>${viz || ''}${chip || ''}</div>`;
    const mx = fn => Math.max(0, ...S.map(x => +fn(x) || 0)), avg = fn => S.reduce((a, x) => a + (+fn(x) || 0), 0) / Math.max(1, S.length);
    const vs = (fn, label) => { const m = mx(fn), mine = +fn(p) || 0; return mbar(mine, m, avg(fn)) + `<em class="mbl">${m && mine >= m ? '이번 판 최고' : `최고 ${num(m)}${label || ''}의 ${m ? Math.round(mine / m * 100) : 0}%`}</em>`; };
    const kdab = `<span class="kdab"><i class="k" style="flex:${p.k || 0.0001}"></i><i class="d" style="flex:${p.d || 0.0001}"></i><i class="a" style="flex:${p.a || 0.0001}"></i></span>`;
    const cells = [
      cell('K / D / A', `${p.k} / ${p.d} / ${p.a}`, `<span class="rk">KDA ${E(kda)}</span>`, 0, kdab),
      cell('킬 관여', kp + '%', '', 0, ring(kp) + `<em class="mbl">팀 킬 ${tk}개 중 ${p.k + p.a}개</em>`, 1),
      cell('팀 피해 비중', share + '%', '', 0, ring(share) + `<em class="mbl">팀 피해 중 내 몫</em>`, 1),
      cell('받아낸 피해', num(p.tk), rkChip(...R(x => x.tk)), 1, vs(x => x.tk)),
      p.heal >= 1000 ? cell('아군 힐·보호막', num(p.heal), rkChip(...R(x => x.heal)), 1, vs(x => x.heal)) : p.crit > 0 ? cell('가장 큰 치명타', num(p.crit), rkChip(...R(x => x.crit)), 1, vs(x => x.crit)) : null,
      p.cc >= 5 ? cell('CC 건 시간', num(p.cc) + '초', rkChip(...R(x => x.cc)), 0, vs(x => x.cc, '초')) : cell('골드', num(p.gold), rkChip(...R(x => x.gold)), 1, vs(x => x.gold)),
    ].filter(Boolean).slice(0, 6);
    const dsort = S.slice().sort((a, b) => b.dmg - a.dmg), dmax = Math.max(1, dsort[0] ? dsort[0].dmg : 1);
    const dist = `<div class="me2-dist"><div class="bars">${dsort.map((x, j) => `<i class="tm${x.tm === 200 ? 2 : 1}${x === p ? ' me' : ''}" style="height:${pctOf(Math.max(3, x.dmg / dmax * 100))}%;--j:${j}" title="${E(x.n)} ${num(x.dmg)}"></i>`).join('')}</div><small>이번 판 10명 피해량 · <b>금색 = 나</b></small></div>`;
    const aug = id => { const a = (v.augs || {})[id] || {}; return `<span class="ag2 ${E(a.rarity || '')}"><i>${a.icon ? `<img src="${E(a.icon)}" alt="" data-err="rm">` : ''}</i><em>${E(a.name || '')}</em></span>`; };
    const item = id => `<i class="me-it">${M.itemBase ? `<img src="${E(M.itemBase + id + '.png')}" alt="" data-err="rm">` : ''}</i>`;
    const lvl = (f && f.lvl) || p.lvl, [dA, dT] = R(x => x.dmg);
    return `<div class="me2 tm${p.tm === 200 ? 2 : 1} ${p.win ? 'win' : 'lose'}">
      <div class="me2-art${M.splash ? ' has-sp' : ''}"${M.splash ? ` style="--sp:url('${E(M.splash)}')"` : ''}><i class="me-sheen"></i>
        <div class="me2-res"><b>${p.win ? '승리' : '패배'}</b><span>${E(v.mode || '')}${v.gameTime ? ` · <em class="num">${mmss(v.gameTime)}</em>` : ''}</span></div>
        <div class="me2-who">${face(p.c, 'md', p.cn)}<div><b>${E(p.cn)}</b><small>${E(p.n)}${lvl ? ` · 레벨 ${E(lvl)}` : ''}</small></div></div>
        ${badges.length ? `<div class="me2-bds">${badges.slice(0, 3).map(b => `<em>${E(b)}</em>`).join('')}</div>` : ''}
      </div>
      <div class="me2-main">
        <div class="me2-top"><div class="me2-big"><small>챔피언에게 준 피해</small><b class="num cu">${num(p.dmg)}</b>${rkChip(dA, dT)}</div>${dist}</div>
        <div class="me2-grid">${cells.join('')}</div>
        ${(p.aug || []).length || (p.it || []).length ? `<div class="me2-gear">${(p.aug || []).length ? `<div class="augs">${p.aug.map(aug).join('')}</div>` : ''}${(p.it || []).length ? `<div class="me-items">${p.it.map(item).join('')}</div>` : ''}</div>` : ''}
      </div>
    </div>`;
  }

  // ── 🏆 이번 판 1위(v0.1.312 · 예전 「기록」 막대 차트 4개) — 피해량·받아낸 피해·힐·보호막·CC 1위를 카드로 크게 + 2~5위는 작게 ──
  function stats(v) {
    const card = (title, desc, f, unit) => {
      const g = p => +f(p) || 0, xs = v.stats.slice().sort((a, b) => g(b) - g(a)).filter(p => g(p) > 0).slice(0, 5);
      if (!xs.length) return `<div class="tp none"><div class="tp-h"><b class="tp-k">${E(title)} 1위</b><span class="tp-d">${E(desc)}</span></div><div class="none">기록 없음</div></div>`;
      const top = xs[0], second = xs[1], x = second && g(second) ? g(top) / g(second) : 0, tot = v.stats.reduce((a, p) => a + g(p), 0), sh = tot ? g(top) / tot * 100 : 0;
      return `<div class="tp tm${top.tm === 200 ? 2 : 1}"><i class="sheen"></i>
        <div class="tp-h"><b class="tp-k">${E(title)} <span>1위</span></b><span class="tp-d">${E(desc)}</span></div>
        <div class="tp-who"><div class="tp-ring">${ring(sh, 'big')}${face(top.c, 'big', top.cn)}</div><div><b>${E(top.n)}</b><span>${E(top.cn)}</span></div></div>
        <b class="tp-v num"><span class="cu">${num(g(top))}</span>${unit ? `<small>${E(unit)}</small>` : ''}</b>
        <span class="tp-x">10명 전체의 <b>${Math.round(sh)}%</b> · ${x >= 1.05 ? `2위의 <b>${x.toFixed(1)}배</b>` : second ? `2위와 ${num(g(top) - g(second))}${E(unit || '')} 차이` : '혼자 기록'}</span>
        <ol class="tp-rest">${xs.slice(1).map((p, i) => `<li class="tm${p.tm === 200 ? 2 : 1}"><b class="num">${i + 2}</b>${face(p.c, 'sm', p.cn)}<span class="nm">${E(p.n)}</span><span class="bar"><i style="width:${Math.max(4, g(p) / g(top) * 100).toFixed(1)}%"></i></span><em class="num">${num(g(p))}</em></li>`).join('')}</ol>
      </div>`;
    };
    return `<div class="top4">${card('피해량', '챔피언에게 가장 많은 피해를 줌', p => p.dmg)}${card('받아낸 피해', '받은 피해 + 막아 낸 피해가 가장 많음', p => p.tk)}${card('힐·보호막', '아군을 가장 많이 회복·보호함', p => p.heal || p.selfHeal)}${card('CC', '적을 가장 오래 묶어 둠', p => p.cc, '초')}</div>`;
  }

  // ── 🎉 재미 지표(v0.1.312 · 이모지 대신 영문 라벨 + 팀 색 · 카드 크게) ──
  function fun(v) {
    const S = v.stats, by = f => S.slice().sort((a, b) => f(b) - f(a))[0], out = [];
    const add = (en, t, d, p, val) => { if (p) out.push({ en, t, d, p, val }); };
    const carry = by(p => p.dmg); add('CARRY', '캐리', '피해량 1위', carry, `${num(carry.dmg)}`);
    const tank = by(p => p.tk); if (tank !== carry) add('TANK', '탱커', '받아낸 피해 1위', tank, `${num(tank.tk)}`);
    const heal = by(p => p.heal); if (heal && heal.heal >= 2000) add('HEALER', '힐러', '아군 회복·보호 1위', heal, `${num(heal.heal)}`);
    const cc = by(p => p.cc); if (cc && cc.cc >= 20) add('CC MASTER', 'CC 장인', '적을 가장 오래 묶음', cc, `${num(cc.cc)}초`);
    const multi = by(p => p.multi); if (multi && multi.multi >= 2) { const ko = ['', '', '더블킬', '트리플킬', '쿼드라킬', '펜타킬'][multi.multi]; add(['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUADRA KILL', 'PENTA KILL'][multi.multi], ko, '이번 판 최고 연속 처치', multi, ko); }
    const kda = by(p => (p.k + p.a) / Math.max(1, p.d)); add('KDA KING', 'KDA 왕', '(킬 + 어시) ÷ 데스 1위', kda, `${kda.k} / ${kda.d} / ${kda.a}`);
    const fb = S.find(p => p.fb); add('FIRST BLOOD', '퍼스트 블러드', '이번 판 첫 킬', fb, '첫 킬');
    const gold = by(p => p.gold); add('GOLD KING', '골드왕', '골드 1위', gold, `${num(gold.gold)} 골드`);
    // ⚖️ v0.1.262 「버스 탑승」·「최다 데스」 뺌(라이엇 정책: 지표로 망신 주기 금지)
    const pair = {}; for (const k of (v.kills || [])) if (k.k && k.v) pair[k.k + '>' + k.v] = (pair[k.k + '>' + k.v] || 0) + 1;
    const best = Object.entries(pair).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 2) { const [kc, vc] = best[0].split('>').map(Number), kp = S.find(p => p.c === kc), vp = S.find(p => p.c === vc); if (kp && vp) out.push({ en: 'NEMESIS', t: '천적', d: '같은 상대를 여러 번 처치', p: kp, val: `${vp.n}(${vp.cn})을 ${best[1]}번` }); }
    return `<div class="fn-grid n${Math.min(out.length, 8)}">${out.slice(0, 8).map(x => `<div class="fn tm${x.p.tm === 200 ? 2 : 1}"><div class="fn-h"><span class="fn-en">${E(x.en)}</span><strong>${E(x.t)}</strong><em>${E(x.d)}</em></div>${face(x.p.c, 'big', x.p.cn)}<b>${E(x.p.n)}</b><small>${E(x.p.cn)} · <span class="num">${E(x.val)}</span></small></div>`).join('')}</div>`;
  }

  // ── 🗺️ 킬 지도 — 칼바람 다리(replayrec.js LANE12·TOWERS12와 같은 지도: 이 PC 전적 20판 위치) 가로로 펼침 · 블루 기지 왼쪽 ──
  const LANE = [[-7200,-840,334],[-6600,-1121,1344],[-6000,-1040,935],[-5400,-1251,1085],[-4800,-1308,872],[-4200,-691,779],[-3600,-621,845],[-3000,-544,819],[-2400,-608,791],[-1800,-623,793],[-1200,-559,763],[-600,-583,658],[0,-603,544],[600,-540,722],[1200,-569,771],[1800,-579,741],[2400,-530,825],[3000,-589,617],[3600,-486,678],[4200,-698,701],[4800,-1071,969],[5400,-1143,1005],[6000,-1058,837],[6600,-1138,400],[7200,-607,256]];
  const TOWERS = [[4950, 4950], [3850, 3850], [3100, 3200], [2050, 2600], [2500, 2100], [7900, 7750], [9000, 8850], [9700, 9550], [10350, 10550], [10800, 10100]];
  const A = 43.7 * Math.PI / 180, toSP = (x, y) => { const dx = x - 6534, dy = y - 6335; return [dx * Math.cos(A) + dy * Math.sin(A), -dx * Math.sin(A) + dy * Math.cos(A)]; };
  function map(v) {
    const W = 1000, H = 260, X = s => (s + 7600) / 15200 * W, Y = p => H / 2 - p * (H / 2 - 12) / 1400;
    const band = 'M' + LANE.map(([s, , hi]) => `${X(s).toFixed(1)},${Y(hi).toFixed(1)}`).join(' L') + ' L' + LANE.slice().reverse().map(([s, lo]) => `${X(s).toFixed(1)},${Y(lo).toFixed(1)}`).join(' L') + ' Z';
    const towers = TOWERS.map(([x, y]) => { const [s, p] = toSP(x, y); return `<rect x="${(X(s) - 5).toFixed(1)}" y="${(Y(p) - 5).toFixed(1)}" width="10" height="10" transform="rotate(45 ${X(s).toFixed(1)} ${Y(p).toFixed(1)})" class="${s < 0 ? 'tb' : 'tr'}"/>`; }).join('');
    const ks = v.kills.slice().sort((a, b) => a.t - b.t);
    const dots = ks.map((k, i) => { const [s, p] = toSP(k.x, k.y); return `<circle cx="${X(s).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="7" class="${k.tm === 200 ? 'kr' : 'kb'}" style="animation-delay:${(i * 0.04).toFixed(2)}s"/>`; }).join('');
    const T = Math.max(v.gameTime || 0, ks.length ? ks[ks.length - 1].t + 30 : 60);
    const ticks = ks.map(k => `<i class="${k.tm === 200 ? 'kr' : 'kb'}" style="left:${(k.t / T * 100).toFixed(2)}%"></i>`).join('');
    const nb = ks.filter(k => k.tm !== 200).length, nr = ks.length - nb;
    return `<div class="wr-h"><b>킬 지도</b><span><em class="kb">●</em> ${teamName(100, v)} ${nb}킬 · <em class="kr">●</em> ${teamName(200, v)} ${nr}킬 · 왼쪽 = 블루 기지</span></div>
      <svg class="wr-map" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"><path d="${band}" class="band"/><line x1="${X(0)}" y1="14" x2="${X(0)}" y2="${H - 14}" class="mid"/>${towers}${dots}</svg>
      <div class="wr-time"><div class="ax">${ticks}</div><span class="num">0:00</span><span class="num">${mmss(T)}</span></div>`;
  }

  // ── 🧩 증강 ──
  function aug(v) {
    // v0.1.312 = 줄마다 얼굴·이름·챔피언 + 증강 칸(아이콘 + 이름 · 2열)
    const col = tm => v.stats.filter(p => p.tm === tm).map(p => `<div class="wr-arow">${face(p.c, 'md', p.cn)}<span class="who"><b>${E(p.n)}</b><small>${E(p.cn)}</small></span><span class="augs">${(p.aug || []).map(id => { const a = v.augs[id] || {}; return `<span class="ag2 ${E(a.rarity || '')}" title="${E(a.name || '#' + id)}"><i>${a.icon ? `<img src="${E(a.icon)}" alt="" data-err="rm">` : ''}</i><em>${E(a.name || '?')}</em></span>`; }).join('')}</span></div>`).join('');
    const cnt = {}; for (const p of v.stats) for (const id of (p.aug || [])) cnt[id] = (cnt[id] || 0) + 1;
    const pop = Object.entries(cnt).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => `${E((v.augs[id] || {}).name || '#' + id)} ×${n}`).join(' · ');
    return `<div class="wr-h"><b>이번 판 증강</b><span>${pop ? '여럿이 고른 증강 · ' + pop : '아이콘에 마우스를 올리면 이름'}</span></div>
      <div class="wr-aug"><div class="col tm1"><h4>${teamName(100, v)}</h4>${col(100)}</div><div class="col tm2"><h4>${teamName(200, v)}</h4>${col(200)}</div></div>`;
  }

  // ── 🏆 오늘 ──
  function today(v) {
    const T = v.today || { rows: [], kings: [] };
    const rows = T.rows.filter(r => r.here).concat(T.rows.filter(r => !r.here)).slice(0, 8).sort((a, b) => a.rank - b.rank);
    const ch = r => r.prev == null ? '<i class="new">NEW</i>' : r.prev > r.rank ? `<i class="up">▲${r.prev - r.rank}</i>` : r.prev < r.rank ? `<i class="dn">▼${r.rank - r.prev}</i>` : '<i class="eq">–</i>';
    const left = v.kind === 'match' && rows.length ? `<div class="wr-rank"><h4>오늘 순위 · 이번 판 반영</h4>${rows.map(r => `<div class="row${r.here ? ' here' : ''}${r.name === v.me ? ' me' : ''}"><b class="num rk">${r.rank}</b>${ch(r)}<span class="nm">${E(r.name)}</span><span class="num wl">${r.w}승 ${r.l}패</span>${r.streak >= 2 ? `<em class="st">${r.streak}연승</em>` : r.streak <= -2 ? `<em class="st cold">${-r.streak}연패</em>` : ''}</div>`).join('')}</div>`
      : T.normal ? `<div class="wr-rank"><h4>오늘 같이 한 일반 판</h4><div class="big num">${T.normal.w}승 ${T.normal.l}패</div></div>` : '';
    const kings = !v.votes ? '' : `<div class="wr-kings">
      <h4 class="vt">MVP·매너 투표</h4><div class="vbar"><i style="width:${v.votes.all ? Math.round(v.votes.done / v.votes.all * 100) : 0}%"></i></div><small>${v.votes.done}/${v.votes.all}명 완료</small></div>`;
    return `<div class="wr-today">${left}${kings}</div>`;   // v0.1.238 오늘의 예측왕 뺌(예측 투표가 없어짐)
  }

  const BODY = { vote, me, stats, fun, map, aug, today };
  function render(force) {
    if (!V) return;
    const list = tabs();
    if (!tab) { $('wr-body').innerHTML = '<div class="none">이번 판 기록을 불러오는 중…</div>'; return; }
    // v0.1.238 자동 넘김 없음(사장님: 넘기기 버튼으로 하나씩) — 1초마다는 바뀐 내용(투표 현황·스킨 그림)만 다시 그림
    const html = BODY[tab](V), sig = tab + '|' + html.length + '|' + html.slice(-200) + '|' + html.slice(0, 200);
    if (!force && sigs.body === sig) return;
    const changedTab = sigs.tab !== tab; sigs.body = sig; sigs.tab = tab;
    $('wr-body').innerHTML = html; $('wr-body').className = 'wr-body k-' + tab + (changedTab ? ' fresh' : '');
    if (changedTab) enter($('wr-body'));
    if (tab === 'vote') voteTick();
  }
  // ✨ v0.1.311 탭을 열 때 한 번 — 줄·카드가 차례로 올라옴(--i) · 막대가 자라남(CSS) · 「내 판」 큰 숫자가 0부터 올라감 · 카드 위 빛이 한 번 훑음
  function enter(body) {
    body.classList.add('anim'); clearTimeout(body._anim); body._anim = setTimeout(() => body.classList.remove('anim'), room.classList.contains('enter') ? 2600 : 1900);   // v0.1.314 올라오는 동안 넘침 → 스크롤 막대가 생겼다 사라지며 폭이 바뀌던 것
    body.querySelectorAll('.wv, .wr-chart, .wr-card, .wr-arow, .wr-rank .row, .wr-kings, .me2-big, .me2-grid > .c, .me2-gear, .tp, .fn').forEach((n, i) => n.style.setProperty('--i', Math.min(i, 14)));
    body.querySelectorAll('.cu').forEach((n, i) => {   // 숫자가 0부터 올라감(한 번)
      const raw = String(n.textContent), m = raw.match(/^([0-9,]+)(.*)$/); if (!m) return;
      const to = Number(m[1].replace(/,/g, '')) || 0, t0 = performance.now() + 120 + i * 60 + (room.classList.contains('enter') ? 600 : 0), D = 900; if (!to) return;
      n.textContent = '0' + m[2];
      const step = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / D)), e = 1 - Math.pow(1 - k, 3); n.textContent = num(to * e) + m[2]; if (k < 1 && n.isConnected) requestAnimationFrame(step); }; requestAnimationFrame(step);
    });
  }

  function show(v) {
    const first = !V;
    document.documentElement.classList.remove('cover', 'ended'); document.documentElement.classList.add('wcover');   // v0.1.312 기다림도 롤 클라 전체를 덮음(사장님) · 배치 1280×720
    if (v.meCard && v.meCard.splash) room.style.setProperty('--wsp', `url("${v.meCard.splash}")`); else room.style.removeProperty('--wsp');   // 바탕 = 내 챔피언 일러스트를 아주 흐리게
    if (v.vote) { if (v.vote.open) { voteEnd = Date.now() + (v.vote.left || 0); voteDoneAt = 0; } else if (!voteDoneAt) voteDoneAt = Date.now(); }
    V = v; try { preload(v); } catch (_) {} room.style.display = '';
    if (first) { room.classList.add('enter'); clearTimeout(room._ent); room._ent = setTimeout(() => room.classList.remove('enter'), 2200); if (typeof coverIn === 'function') coverIn(); }   // v0.1.312 뜰 때 효과(재생과 같은 금빛 닦기)
    if (first) { autoAt = Date.now(); $('wr-steps').innerHTML = STEPS(v).map(s => `<span>${E(s)}</span>`).join(''); }
    $('wr-who').textContent = v.skipped ? '이 창은 닫을 때까지 계속 볼 수 있습니다'   // 🚫 v0.1.240 건너뛴 사람은 아래 알림 줄에
      : v.who && v.me && v.who === v.me ? '내 PC에서 리플레이로 찍는 중' : v.who ? `${v.who}님 PC에서 리플레이로 찍는 중` : '리플레이로 찍는 중';   // v0.1.92: 방장 본인은 자기 PC가 찍는 걸 알게
    room.classList.toggle('skipped', !!v.skipped);
    { // 🚫 v0.1.190 건너뛰면 모두에게 안내 · v0.1.240(사장님: 건너뛰었을 때 화면을 못 누르면 안 됨 · 알림만 뜨고 뒤 화면은 봐야 함 · 알림이 두 종류) = 창을 덮던 큰 카드 → 진행 막대 자리의 알림 줄 하나(탭·「내 판」 그대로 누름)
      const sk = $('wr-skipped');
      if (sk) { const was = !sk.hidden; sk.hidden = !v.skipped; if (v.skipped && !was) { $('wr-sk-who').textContent = v.skipped === v.me ? '내가 이번 판 팟지를 건너뛰었습니다' : `${v.skipped}님이 이번 판 팟지를 건너뛰었습니다`; } }
      const t = room.querySelector('.wr-ttl b'); if (t) t.textContent = v.skipped ? '이번 판 기록' : '팟지 준비 중';
    }
    skipBtn(v);
    prog(); render();
    clearInterval(timer); timer = setInterval(() => { render(); if (tab === 'vote') voteTick(); }, 1000);   // 자동 넘김 확인(그리는 건 바뀔 때만)
  }
  // 🚫 v0.1.118 팟지 건너뛰기(사장님: 노잼판) — 녹화하는 PC에만(v.canSkip) · 실수 방지로 두 번 눌러야(3초 안) · 누르면 main 'potg-cancel'
  let armT = null;
  function skipBtn(v) {
    const b = $('wr-skip'); if (!b) return;
    b.hidden = !v.canSkip || !!v.skipped;
    if (b.hidden) { b.classList.remove('arm'); return; }
    b.onclick = () => {
      if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = '한 번 더 누르면 건너뜁니다'; clearTimeout(armT); armT = setTimeout(() => { b.classList.remove('arm'); b.textContent = '팟지 건너뛰기'; }, 3000); return; }
      clearTimeout(armT); b.disabled = true; b.textContent = '건너뛰는 중…';
      try { window.api.potgCancel(); } catch (_) {}
    };
  }
  function hide() { document.documentElement.classList.remove('wcover'); room.style.display = 'none'; V = null; { const sk = $('wr-skipped'); if (sk) sk.hidden = true; } sigs = {}; tab = null; picked = false; voteEnd = 0; voteDoneAt = 0; clearInterval(timer); const b = $('wr-skip'); if (b) { b.hidden = true; b.disabled = false; b.classList.remove('arm'); b.textContent = '팟지 건너뛰기'; } }
  if (window.api && window.api.onPotgWait) {
    window.api.onPotgWait(show);
    window.api.onPotgWaitProg(p => { if (V) prog(p); });
    window.api.onPotg(() => hide());
  }
})();
