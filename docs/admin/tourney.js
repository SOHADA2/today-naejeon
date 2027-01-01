// 🏆 대회 핵심 계산(v0.1.291) — 대진 만들기(싱글 토너먼트·풀리그) · 점수·진출·순위 계산 · 순수 함수(서버·화면 없음)
//   쓰는 곳 = 앱 main.js(require) · 운영 보드 docs/admin/tourney.js(같은 파일의 사본 · <script> → window.tnTourney)
//   ⚠️ 이 파일을 고치면 docs/admin/tourney.js에도 그대로 복사(tools/tourney-test.cjs가 두 파일이 같은지 검사)
//   🎲 v0.1.353 운영 내전(fmt 'ih' · 사장님: 일반 대회 말고 운영진이 짜 주는 내전 · 판마다 팀을 새로 · 최대한 자유롭게 직접 설정)
//     = 참가자(pts) → 판(r)마다 운영 보드가 그 판의 팀 teams/{r{판}m{경기}a|b}(mem = 그 판 선수 · cap = 진영 고르는 사람)과 경기 matches/{r{판}m{경기}} = { r, i, a, b, bo | fix } 를 새로 넣음
//     · bo = 선승(먼저 need판) · fix = 고정 N판(승패 상관없이 N판 · 같으면 무승부) · 대진(fa·fb) 없음 = 경기마다 따로 · 순위 = 개인(판·승·패) · 우승 없음
//     · 경기 방·자동 입장·진영·롤 로비·결과(res)는 대회와 같은 길(팀이 판마다 새로 생길 뿐)
//   대회 = { name, fmt: 'se'|'rr'|'ih', bo, boF(결승 판수 · se만), st: 'draft'|'live'|'done', at, by,
//            teams: { 팀id: { name, tag, seed, mem: { puuid: { n: 이름, r: 'cap'|'sub'|'' } } } },
//            matches: { 경기id: { r: 라운드(1~), i: 그 라운드 안 순서(0~), a, b(팀id · se 2라운드부터는 없음), fa, fb(앞 경기 id = 그 승자가 올라옴), bo, win(운영자가 정한 승자 팀id · 기권·부전승) } },
//            res: { 경기id: { 게임번호: { w: 이긴 팀id, day, at, n } } } }   ← res만 선수(방장 앱)가 씀 · 나머지는 운영자
//   ⚖️ 라이엇 규정(2025-05-29 General Policies): 시드는 무작위·운영자 손으로만(MMR·ELO 같은 점수로 시드 금지)
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.tnTourney = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const need = bo => Math.ceil((Number(bo) || 1) / 2);
  const BO_KO = bo => { bo = Number(bo) || 1; return bo <= 1 ? '단판' : `${bo}판 ${need(bo)}선승`; };
  const MODE_KO = m => m && m.fix ? `고정 ${m.fix}판` : BO_KO(m && m.bo);   // 🎲 운영 내전 판 수 방식
  const roundName = (fmt, r, rounds, sc) => { if (fmt === 'ih') return r + (sc ? '회차' : '판째'); if (fmt === 'rr') return r + '라운드'; const left = rounds - r; return left === 0 ? '결승' : left === 1 ? '4강' : left === 2 ? '8강' : left === 3 ? '16강' : Math.pow(2, left + 1) + '강'; };
  // 시드 자리(1 vs 꼴찌 · 2 vs 그다음…) — 크기 n(2의 거듭제곱)의 표준 대진 순서
  function seedOrder(n) { let o = [1]; while (o.length < n) { const m = o.length * 2 + 1, x = []; for (const s of o) x.push(s, m - s); o = x; } return o; }
  // 싱글 토너먼트 — ids = 시드 순서(1번 시드부터) · 팀 수가 2의 거듭제곱이 아니면 높은 시드가 부전승(1라운드 경기에 bye)
  function makeSE(ids, bo, boF) {
    const n = ids.length; if (n < 2) throw new Error('팀이 2개 이상이어야 합니다');
    let size = 1; while (size < n) size *= 2;
    const rounds = Math.log2(size), ord = seedOrder(size), M = {};
    for (let i = 0; i < size / 2; i++) {
      const a = ids[ord[i * 2] - 1] || null, b = ids[ord[i * 2 + 1] - 1] || null;
      const m = { r: 1, i, bo: rounds === 1 ? (boF || bo) : bo }; if (a) m.a = a; if (b) m.b = b; if (!a || !b) m.bye = true;
      M['r1m' + i] = m;
    }
    for (let r = 2; r <= rounds; r++) for (let i = 0; i < size / Math.pow(2, r); i++)
      M['r' + r + 'm' + i] = { r, i, bo: r === rounds ? (boF || bo) : bo, fa: 'r' + (r - 1) + 'm' + (i * 2), fb: 'r' + (r - 1) + 'm' + (i * 2 + 1) };
    return M;
  }
  // 풀리그 — 모든 팀이 한 번씩(원 돌리기) · 홀수면 한 팀씩 쉼
  function makeRR(ids, bo) {
    const n0 = ids.length; if (n0 < 2) throw new Error('팀이 2개 이상이어야 합니다');
    const arr = ids.slice(); if (arr.length % 2) arr.push(null);
    const n = arr.length, M = {};
    for (let r = 0; r < n - 1; r++) {
      let k = 0;
      for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; if (a && b) { M['r' + (r + 1) + 'm' + k] = { r: r + 1, i: k, a: r % 2 ? b : a, b: r % 2 ? a : b, bo }; k++; } }
      arr.splice(1, 0, arr.pop());
    }
    return M;
  }
  // ⚖️ 2026-12-22 세트 몰수 = 운영 보드가 res/{경기}/ff_… 로 적은 판(하지 않은 판 · day '' → 기록·피어리스에는 안 들어감)
  const isFF = gid => /^ff_/.test(String(gid));
  // 🏟️ 2026-12-22 진영 선택권 = 앞 세트에서 진 팀('a'|'b') · 실제로 한 판이 아직 없으면(1세트 · 몰수만 있음) null = 줄다리기
  //   last = 방금 끝나 대진표에 아직 안 올라온 판 {gid, w}(방장 앱) · 몰수 판은 건너뜀(몰수한 팀이 선택권까지 받지 않게)
  function sideLoser(m, last) {
    if (!m || !m.a || !m.b) return null;
    const L = (m.games || []).filter(g => !isFF(g.gid) && (g.w === m.a || g.w === m.b));
    let g = L[L.length - 1] || null;
    if (last && last.gid && (last.w === m.a || last.w === m.b) && !L.some(q => q.gid === last.gid)) g = last;
    return g ? (g.w === m.a ? 'b' : 'a') : null;
  }
  // 계산 — 경기마다 두 팀·점수·승자·상태 · 라운드 묶음 · (풀리그) 순위 · 우승
  function resolve(T) {
    const teams = (T && T.teams) || {}, MS = (T && T.matches) || {}, RES = (T && T.res) || {}, out = {}, fmt = T && (T.fmt === 'rr' || T.fmt === 'ih') ? T.fmt : 'se';
    const ids = Object.keys(MS).sort((x, y) => (MS[x].r - MS[y].r) || (MS[x].i - MS[y].i));
    const rounds = ids.reduce((mx, k) => Math.max(mx, MS[k].r || 1), 0);
    const scrim = fmt === 'ih' && T.scrim ? String(T.scrim) : null;   // 🥊 2026-12-24 스크림 = 드래프트로 정해진 팀끼리 연습(경기마다 그 경기 명단 사본 · src = 큐컵의 팀 번호)
    const tm = id => (id && teams[id]) ? Object.assign({ id, name: teams[id].name || '?', tag: teams[id].tag || '' }, teams[id].src ? { src: String(teams[id].src) } : {}) : null;
    for (const id of ids) {   // 라운드 순서라 앞 경기가 먼저 계산돼 있음
      const m = MS[id], fix = Math.max(0, Math.floor(Number(m.fix) || 0)), bo = fix || Number(m.bo) || 1, nd = fix || need(bo);
      const wl = m.lo ? 'lose' : 'win', a = m.a || (m.fa && out[m.fa] && out[m.fa][wl]) || null, b = m.b || (m.fb && out[m.fb] && out[m.fb][wl]) || null;   // lo = 진 팀끼리(20인 토너먼트 3·4위전)
      const vd = (m.void && typeof m.void === 'object') ? m.void : {};   // ⚖️ 2026-12-22 운영진이 뺀 판(재경기) = 세지 않음
      const games = Object.entries(RES[id] || {}).filter(([gid, g]) => g && g.w && !vd[gid]).map(([gid, g]) => ({ gid, w: g.w, day: g.day || null, at: g.at || 0, n: g.n || 0, ff: isFF(gid) })).sort((x, y) => x.at - y.at);
      const sa = games.filter(g => g.w === a).length, sb = games.filter(g => g.w === b).length;
      // 부전승 = 한쪽 자리가 비었고 앞 경기도 없음(1라운드 bye) · 또는 앞 경기가 「둘 다 없음」으로 끝난 경우
      const emptyA = !a && (!m.fa || (out[m.fa] && out[m.fa].state === 'void')), emptyB = !b && (!m.fb || (out[m.fb] && out[m.fb].state === 'void'));
      let win = null, state = 'wait', how = null;
      if (m.win && (m.win === a || m.win === b)) { win = m.win; state = 'done'; how = 'admin'; }
      else if (a && b && fix) { if (games.length >= fix) { state = 'done'; win = sa > sb ? a : sb > sa ? b : null; if (!win) how = 'draw'; } else state = games.length ? 'live' : 'ready'; }   // 🎲 고정 N판
      else if (a && b) { if (sa >= nd) { win = a; state = 'done'; } else if (sb >= nd) { win = b; state = 'done'; } else state = games.length ? 'live' : 'ready'; }
      else if (a && emptyB) { win = a; state = 'done'; how = 'bye'; }
      else if (b && emptyA) { win = b; state = 'done'; how = 'bye'; }
      else if (emptyA && emptyB) state = 'void';
      out[id] = { id, r: m.r, i: m.i, bo, fix: fix || null, mode: MODE_KO(m), need: nd, a, b, ta: tm(a), tb: tm(b), sa, sb, games, vd: Object.keys(vd), win, lose: win ? (win === a ? b : a) : null, state, how, rn: m.lo ? '3·4위전' : roundName(fmt, m.r, rounds, scrim), no: m.i + 1 };
      if (m.lo) out[id].lo = true;
      if (Number(m.when) > 0) out[id].when = Number(m.when);
    }
    const byRound = [];
    for (let r = 1; r <= rounds; r++) byRound.push({ r, name: roundName(fmt, r, rounds, scrim), matches: ids.filter(k => MS[k].r === r).map(k => out[k]) });
    let standings = null, champ = null;
    const real = ids.map(k => out[k]).filter(m => m.how !== 'bye' && m.state !== 'void');
    const allDone = real.length > 0 && real.every(m => m.state === 'done');
    if (fmt === 'ih') {   // 🎲 운영 내전 = 개인 순위(판 단위 · 후보 빼고) · 승 → 승률 → 판 수 → 이름 · 우승 없음
      const P = {}, memOf = tid => Object.entries(((teams[tid] || {}).mem) || {}).filter(([, v]) => v && v.r !== 'sub');
      for (const m of real) for (const tid of [m.a, m.b]) for (const [k, v] of memOf(tid)) { if (!P[k]) P[k] = { k, name: v.n || '?', g: 0, w: 0, l: 0, m: 0 }; else if (v.n) P[k].name = v.n; P[k].m++; }
      for (const m of real) for (const g of m.games) { const W = g.w === m.a || g.w === m.b ? g.w : null; if (!W) continue; const L = W === m.a ? m.b : m.a;
        for (const [k] of memOf(W)) { P[k].g++; P[k].w++; } for (const [k] of memOf(L)) { P[k].g++; P[k].l++; } }
      standings = Object.values(P).sort((x, y) => (y.w - x.w) || ((y.g ? y.w / y.g : 0) - (x.g ? x.w / x.g : 0)) || (y.g - x.g) || String(x.name).localeCompare(String(y.name), 'ko'));
      standings.forEach((p, i) => { p.rank = i + 1; });
    } else if (fmt === 'rr') {
      const P = {}; for (const id of Object.keys(teams)) P[id] = { id, name: teams[id].name || '?', tag: teams[id].tag || '', w: 0, l: 0, gw: 0, gl: 0, beat: {} };
      for (const m of real) { if (!P[m.a] || !P[m.b]) continue; P[m.a].gw += m.sa; P[m.a].gl += m.sb; P[m.b].gw += m.sb; P[m.b].gl += m.sa;
        if (m.state === 'done' && m.win) { P[m.win].w++; P[m.lose].l++; P[m.win].beat[m.lose] = 1; } }
      // 순위 = 시리즈 승 → 판 득실 → (딱 두 팀만 같으면) 승자승 → 이긴 판 수 → 이름
      const key = p => p.w + '|' + (p.gw - p.gl), cnt = {}; for (const p of Object.values(P)) cnt[key(p)] = (cnt[key(p)] || 0) + 1;
      standings = Object.values(P).sort((x, y) => (y.w - x.w) || ((y.gw - y.gl) - (x.gw - x.gl)) || (cnt[key(x)] === 2 ? (y.beat[x.id] || 0) - (x.beat[y.id] || 0) : 0) || (y.gw - x.gw) || String(x.name).localeCompare(String(y.name), 'ko'));
      standings.forEach((p, i) => { p.rank = i + 1; delete p.beat; });
      if (allDone && standings.length) champ = standings[0].id;
    } else if (fmt === 'se') { const fi = ids.filter(k => !MS[k].lo), f = fi.length ? out[fi[fi.length - 1]] : null; if (f && f.state === 'done') champ = f.win; }
    let teamRec = null;   // 🥊 스크림 = 팀별 전적(판 단위 · 큐컵 팀 번호로 묶음) · 순서 = 이름(순위 아님)
    if (scrim) {
      const P = {}, row = t => t && t.src ? (P[t.src] || (P[t.src] = { id: t.src, name: t.name, tag: t.tag, m: 0, done: 0, g: 0, w: 0, l: 0, met: {} })) : null;
      for (const m of real) { const A = row(m.ta), B = row(m.tb); if (!A || !B) continue; A.name = m.ta.name; B.name = m.tb.name;
        A.m++; B.m++; A.met[B.id] = (A.met[B.id] || 0) + 1; B.met[A.id] = (B.met[A.id] || 0) + 1; if (m.state === 'done') { A.done++; B.done++; }
        A.g += m.sa + m.sb; B.g += m.sa + m.sb; A.w += m.sa; A.l += m.sb; B.w += m.sb; B.l += m.sa; }
      teamRec = Object.values(P).sort((x, y) => String(x.name).localeCompare(String(y.name), 'ko'));
    }
    return { scrim, teamRec, fmt, rounds, byRound, matches: out, standings, champ: champ ? tm(champ) : null, allDone };
  }
  // 팀 인원 검사 — 선수 5명(팀장 포함) + 후보 2명까지
  const MAIN_MAX = 5, SUB_MAX = 2;
  // ⚖️ 대회 점수(2026-12-02 · 사장님: 운영진이 팀을 짤 때 실력·공정하게 → 「공식 랭크로 시작 → 사전 구간에서 대회 점수를 새로 정하기 · 팀장이 고르게 고르는 형태(멸망전처럼) · 포지션 중요」)
  //   대회 칸 pts/{계정} = { t, d(1~4), lp, ht, hd(최고 티어), p1·p2(주·부 포지션), adj(운영진 ±), why(사유) } · pcfg = { game: 'sr'|'aram', w: {포지션: 가중치}, sub, off, hi, cap, lock }
  //   점수 = (공식 랭크 → 0~100 눈금 · 현재와 최고를 hi 비율로) + 포지션(주 0 · 부 sub · 그 밖 off) + 평가전 보정(그 서버 내전 승패 · 판이 쌓일수록 커짐 · ±evMax) + 운영진 adj → × 포지션 가중치
  //   ⚠️ 포지션 가중치·부/그 밖 감점은 실제 대회 전이라 **가정값**(멸망전처럼 정글·미드를 조금 높게 · 서포터를 조금 낮게) → 운영 보드에서 바꿀 수 있음
  //   ⚖️ 라이엇 「공식 랭크 대체 금지」 → 이 점수는 대회 안(운영 보드)에서만 · 일반 등급처럼 보이지 않게
  const POS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  const POS_KO = { TOP: '탑', JUNGLE: '정글', MIDDLE: '미드', BOTTOM: '원딜', UTILITY: '서폿' };
  const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  const TIER_LO = { IRON: 22, BRONZE: 30, SILVER: 38, GOLD: 46, PLATINUM: 54, EMERALD: 62, DIAMOND: 70, MASTER: 78, GRANDMASTER: 84, CHALLENGER: 90 };   // 앱 협곡 밸런스(main srRankScore)와 같은 눈금 · 한 티어 8점 · 단계마다 2점
  const TIER_KO = { IRON: '아이언', BRONZE: '브론즈', SILVER: '실버', GOLD: '골드', PLATINUM: '플래티넘', EMERALD: '에메랄드', DIAMOND: '다이아몬드', MASTER: '마스터', GRANDMASTER: '그랜드마스터', CHALLENGER: '챌린저' };
  // 🧮 2026-12-08 개선(사장님: 대회에서 실력 기준 · 「말한 대로 조정」) = ① 이번 시즌 랭크 판이 적거나(fewN 판 미만) 최고가 현재보다 2티어(16점) 이상 높으면 최고 쪽을 hiFew만큼 믿음
  //   ② 기록 보정 = 상대 팀 실력에 비해 이겼나(evBuild · 이긴 판 수가 아니라) · 대회 경기는 tw배 · 기간 기본 90일 ③ 점수 확정(대회 시작 때 자동) = 기록 보정을 pts/{계정}/evf로 고정
  // 🧮 2026-12-12 (사장님: 「각자 포지션에 대한 점수」 · 「어떤 정보를 넣고 빼는지 세심하게」)
  //   ① 최고 티어 비율 = 판 수로 부드럽게 hiMin + (hiMax − hiMin) × hiK ÷ (판 + hiK) · 판 0 = 85% · 20판 = 55% · 100판 = 35%(옛 = 20판 기준으로 50/70% 뚝 바뀜)
  //   ② 판을 decN판 넘게 했는데 최고가 2티어+ 높으면 = 실력이 내려온 것 → 최고 비율 × decW(옛 규칙은 차이가 크면 무조건 최고 쪽 · 판이 적을 때만 맞음)
  //   ③ 현재 티어가 자유 랭크뿐(fq) = flexAdj(반 티어 낮게) ④ 최고 티어가 본인 신고(hs · 확인 전) = 현재 +1티어까지만 · 비율 × selfW
  //   ⑤ 포지션 숙련 = 주 0 · 부 sub · 경험(최근 랭크 3판+) exp · 안 해 봄 off — 근거 = 신청 포지션 + 최근 랭크 20판(pts/{k}/rg.pos) · posLv
  //   점수에 안 넣는 것 = 최근 승률·KDA·챔피언 폭(20판은 운이 큼 · 표시만) · 부계정 의심(틀리면 억울 · 표시만)
  //   📊 2026-12-14 원딜 1 → 1.06 = 솔로랭크 2,247판에서 10분 CS 앞섬이 승패에 걸리는 정도가 탑이 가장 낮고 정글·미드·원딜이 비슷하게 높았음(notes/balance-interview-2026-12-13.md · 서폿은 잴 지표가 없어 그대로)
  //     그 전에 점수를 확정했거나 시작·끝난 대회는 원딜 1 그대로(W_BOT_AT · 대회에 원딜 가중치를 따로 적었으면 그 값) · 확정할 때 가중치를 대회에 적어 둠(운영 보드 tnLockUp)
  const W_BOT_AT = 1797238800000;   // 2026-12-14 18:00 한국
  const PT_DEF = { game: 'sr', w: { TOP: 1, JUNGLE: 1.06, MIDDLE: 1.06, BOTTOM: 1.06, UTILITY: 0.92 }, sub: -4, exp: -8, off: -12, hiMin: 0.25, hiMax: 0.85, hiK: 20, decN: 50, decW: 0.6, flexAdj: -4, selfW: 0.5, fewN: 20, evMax: 8, evK: 6, evDays: 90, tw: 1.5, cap: 0 };
  function ptCfg(t) {
    const c = Object.assign({}, PT_DEF, (t && t.pcfg) || {}); c.w = Object.assign({}, PT_DEF.w, ((t && t.pcfg) || {}).w || {});
    { const pw = ((t && t.pcfg) || {}).w || {}, lk = Number(c.lock) || 0; if (pw.BOTTOM == null && t && ((lk && lk < W_BOT_AT) || ((t.st === 'done' || t.st === 'live') && (Number(t.at) || 0) < W_BOT_AT))) c.w.BOTTOM = 1; }
    for (const k of POS) { const v = Number(c.w[k]); c.w[k] = v > 0.5 && v < 1.5 ? v : PT_DEF.w[k]; }
    for (const k of ['sub', 'exp', 'off', 'hiMin', 'hiMax', 'hiK', 'decN', 'decW', 'flexAdj', 'selfW', 'fewN', 'evMax', 'evK', 'evDays', 'tw', 'cap']) { const v = Number(c[k]); c[k] = isFinite(v) ? v : PT_DEF[k]; }
    c.game = c.game === 'aram' ? 'aram' : 'sr'; return c;
  }
  const hiTier = t => ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(t);
  function tierPts(t, d, lp) {   // 공식 랭크 → 0~100 · d = 1(I)~4(IV) · 마스터부터 = LP 200마다 +1(최대 +5)
    t = String(t || '').toUpperCase(); if (!(t in TIER_LO)) return null;
    if (hiTier(t)) return TIER_LO[t] + Math.min(5, Math.floor((Number(lp) || 0) / 200));
    const dv = Math.min(4, Math.max(1, Number(d) || 4)); return TIER_LO[t] + (4 - dv) * 2;
  }
  const r1 = v => Math.round(v * 10) / 10;
  function baseWhy(p, c) {   // 기본 점수 근거 → { v, cur, hi, w(최고 비율), n(판), few, dec(내려옴), flex, self, only('hi' | 'cur'), ms }
    if (!p) return null; c = c || PT_DEF;
    if (c.game === 'aram' && isFinite(p.ms) && p.ms != null) return { v: r1(Number(p.ms)), ms: true };
    const cur0 = tierPts(p.t, p.d, p.lp), hi0 = tierPts(p.ht, p.hd), flex = cur0 != null && !!p.fq, self = hi0 != null && !!p.hs;
    const cur = cur0 == null ? null : cur0 + (flex ? (c.flexAdj != null ? c.flexAdj : PT_DEF.flexAdj) : 0);
    const hi = hi0 == null ? null : self && cur != null ? Math.min(hi0, cur + 8) : hi0;
    if (cur == null && hi == null) return null;
    if (cur == null) return { v: r1(hi - 4 - (self ? 2 : 0)), cur, hi, only: 'hi', self };   // 언랭 = 최고에서 반 티어 낮게(본인 신고면 조금 더)
    if (hi == null || hi <= cur) return { v: r1(cur), cur, hi, only: 'cur', flex, self };
    const n = p.n != null && p.n !== '' && isFinite(p.n) ? Number(p.n) : null, g = k => c[k] != null ? c[k] : PT_DEF[k];
    let w = n == null ? (g('hiMin') + g('hiMax')) / 2 : g('hiMin') + (g('hiMax') - g('hiMin')) * g('hiK') / (n + g('hiK'));
    const dec = n != null && n >= g('decN') && hi - cur >= 16; if (dec) w *= g('decW');
    if (self) w *= g('selfW');
    return { v: r1(cur + (hi - cur) * w), cur, hi, w: Math.round(w * 100) / 100, n, few: n != null && n < g('fewN'), dec, flex, self };
  }
  // 🧭 포지션 숙련 → 0 주 · 1 부 · 2 경험 · 3 안 해 봄 · −1 모름(신청 포지션도 최근 판도 없음 = 감점 없음)
  //   주 = 신청 주 포지션(없으면 최근 랭크에서 가장 많이 간 곳) · 부 = 신청 부 포지션 또는 최근 판 30%+ · 경험 = 최근 판 3판+
  function posLv(p, pos) {
    if (!p || !pos) return -1;
    const rg = p.rg, rn = rg && rg.n ? Number(rg.n) : 0, cnt = x => rg && rg.pos ? Number(rg.pos[x]) || 0 : 0;
    let p1 = p.p1 || null;
    if (!p1 && rn >= 5) { const top = POS.slice().sort((a, b) => cnt(b) - cnt(a))[0]; if (cnt(top) >= 3) p1 = top; }
    if (!p1 && !p.p2 && !rn) return -1;
    if (pos === p1) return 0;
    if (pos === p.p2 || (rn >= 10 && cnt(pos) / rn >= 0.3)) return 1;
    if (cnt(pos) >= 3) return 2;
    return 3;
  }
  const LV_KO = ['주', '부', '경험', '안 해 봄'];
  function posPen(p, pos, c) { c = c || PT_DEF; const lv = posLv(p, pos); return lv <= 0 ? 0 : Number([0, c.sub, c.exp != null ? c.exp : PT_DEF.exp, c.off][lv]) || 0; }
  function basePts(p, c) { const b = baseWhy(p, c); return b ? b.v : null; }   // 현재·최고 → 기본 점수 · 아수라장 대회는 아수라장 점수(ms)가 있으면 그것
  function evAdj(ev, c) {   // 기록 보정 · 끝까지 ±evMax 안 · 판이 적으면 작게(evK)
    c = c || PT_DEF; if (!ev || !(ev.w + ev.l)) return 0;
    //   새 모양(evBuild) = evMax × 2 × Σ무게(결과 − 기대 승률) ÷ (Σ무게 + evK) · 기대 승률 반반·무게 1이면 옛 식과 같음
    //   옛 모양 {w, l} = evMax × (승 − 패) ÷ (판 + evK) · 7승 3패 ≈ +2 · 15승 5패 ≈ +3
    const v = ev.s != null && ev.n != null ? c.evMax * 2 * ev.s / (ev.n + c.evK) : c.evMax * (ev.w - ev.l) / (ev.w + ev.l + c.evK);
    return r1(Math.max(-c.evMax, Math.min(c.evMax, v)));
  }
  // 기록 → 사람마다 { w, l, tg(대회 판), s, n } · games = [{ a: [계정], b: [계정], w: 'a'|'b', tm(대회 경기) }] · str(계정) → 그 사람 기본 점수(모르면 null)
  //   기대 승률 E = 1 / (1 + 10^((상대 팀 평균 − 우리 팀 평균) / 40)) · 10점(한 티어 남짓) 차이 ≈ 64% · 모르는 사람 = 그 판 아는 사람 평균(아무도 모르면 50)
  //   점수는 판마다 안 바뀜(기본 점수로만 기대 승률) = 같은 기록이면 늘 같은 값 · 대회 경기 = 무게 tw(기본 1.5)
  function evBuild(games, str, c) {
    c = c || PT_DEF; const out = {}, tw = c.tw > 0 ? c.tw : 1;
    for (const g of games || []) {
      if (!g || !(g.a || []).length || !(g.b || []).length || (g.w !== 'a' && g.w !== 'b')) continue;
      const kn = [...g.a, ...g.b].map(k => str(k)).filter(v => v != null && isFinite(v)), mid = kn.length ? kn.reduce((x, y) => x + y, 0) / kn.length : 50;
      const avg = L => L.reduce((x, k) => { const v = str(k); return x + (v != null && isFinite(v) ? v : mid); }, 0) / L.length;
      const A = avg(g.a), B = avg(g.b), eA = 1 / (1 + Math.pow(10, (B - A) / 40)), wt = g.tm ? tw : 1;
      for (const [side, L, E] of [['a', g.a, eA], ['b', g.b, 1 - eA]]) for (const k of L) {
        const o = out[k] = out[k] || { w: 0, l: 0, tg: 0, s: 0, n: 0 }, win = g.w === side;
        if (win) o.w++; else o.l++; if (g.tm) o.tg++;
        o.s += wt * ((win ? 1 : 0) - E); o.n += wt;
      }
    }
    for (const o of Object.values(out)) { o.s = Math.round(o.s * 1000) / 1000; o.n = Math.round(o.n * 100) / 100; }
    return out;
  }
  function evOf(p, ev, c) { return c && c.lock && p && p.evf != null && isFinite(p.evf) ? Number(p.evf) : evAdj(ev, c); }   // 점수 확정 뒤 = 확정 때 고정한 값
  function playerPts(p, pos, c, ev) {   // 그 포지션으로 뛸 때 대회 점수 · 티어 모르면 null
    c = c || PT_DEF; const b = basePts(p, c); if (b == null) return null;
    let v = b + evOf(p, ev, c) + (Number(p.adj) || 0);
    if (c.game === 'sr' && pos) { v += posPen(p, pos, c); v *= c.w[pos] || 1; }
    return r1(v);
  }
  // 팀 합계 — mem = { 계정: { r, pos } } · 후보 빼고 · 포지션 = mem.pos → 주 포지션 · 점수 모르는 선수·포지션 빈칸·겹침
  function teamPts(team, t, evs) {
    const c = ptCfg(t), P = (t && t.pts) || {}, out = { sum: 0, n: 0, unknown: [], pos: {}, missing: [], dup: [], rows: [] };
    for (const [k, m] of Object.entries((team && team.mem) || {})) {
      if (!m || m.r === 'sub') continue;
      const p = P[k] || {}, pos = c.game === 'sr' ? (m.pos || p.p1 || null) : null, v = playerPts(p, pos, c, evs && evs[k]);
      out.rows.push({ k, n: m.n, pos, v, lv: pos ? posLv(p, pos) : -1 }); out.n++;
      if (v == null) out.unknown.push(k); else out.sum += v;
      if (pos) (out.pos[pos] = out.pos[pos] || []).push(k);
    }
    out.sum = r1(out.sum);
    if (c.game === 'sr') for (const x of POS) { const L = out.pos[x] || []; if (!L.length) out.missing.push(x); else if (L.length > 1) out.dup.push(x); }
    return out;
  }
  // 🤖 자동 배치 — teams = [{ id, fixed: [{ k, pos }] }] · free = 아직 팀 없는 참가자 · 남은 자리를 「팀 합 차이 최소 · 주 포지션 우선 · 상한 안」으로
  //   방법 = 욕심(점수 높은 사람부터 합이 가장 낮은 팀의 빈 포지션) → 맞바꾸기 탐색 · 여러 번 다시 시작해서 가장 좋은 것들 중 무작위(다시 섞기 = 다른 답)
  function autoAssign(o) {
    const c = o.cfg || PT_DEF, P = o.pts || {}, evs = o.evs || {}, rnd = o.rnd || Math.random, SIZE = o.size || MAIN_MAX, cap = Number(o.cap) || 0;
    const PAIR = o.pairs || null, PW = o.pairW != null ? Number(o.pairW) : 6;   // 🎲 운영 내전 = 전에 같은 팀이었던 두 사람(pairs['가|나'] = 횟수)이 또 같은 팀이면 한 번마다 PW점 나쁘게
    const pv = (k, pos) => { const v = playerPts(P[k] || {}, pos, c, evs[k]); return v == null ? 50 : v; };
    const offN = (k, pos) => c.game === 'sr' ? Math.max(0, posLv(P[k], pos)) : 0;   // 0 주 · 1 부 · 2 경험 · 3 안 해 봄
    const OFF_COST = [0, 8, 16, 30];   // 포지션 중요(사장님) → 옮겨야 하면 부 → 경험 → 안 해 봄 순서 · 감점은 팀 합계에도 들어가 다른 자리로 메움
    const T = o.teams.map(tm => { const used = new Set(tm.fixed.map(x => x.pos).filter(Boolean)); const fsum = tm.fixed.reduce((s, x) => s + pv(x.k, x.pos), 0);
      const open = c.game === 'sr' ? POS.filter(x => !used.has(x)).slice(0, Math.max(0, SIZE - tm.fixed.length)) : Array.from({ length: Math.max(0, SIZE - tm.fixed.length) }, () => null);
      return { id: tm.id, fsum, open, fixedK: tm.fixed.map(x => x.k) }; });
    const slots = []; T.forEach((tm, ti) => tm.open.forEach(pos => slots.push({ ti, pos })));
    const free = o.free.slice();
    const fixOff = T.map(tm => (o.teams.find(x => x.id === tm.id) || { fixed: [] }).fixed.filter(x => x.pos && offN(x.k, x.pos) > 0).length);
    const score = A => { const sums = T.map(tm => tm.fsum); let off = 0, over = 0, empty = 0, nSub = 0, nExp = 0, nOff = 0; const moved = fixOff.slice();
      A.forEach((k, si) => { const sl = slots[si]; if (k == null) { empty++; return; } sums[sl.ti] += pv(k, sl.pos); const o2 = offN(k, sl.pos); off += OFF_COST[o2]; if (o2) moved[sl.ti]++; if (o2 === 1) nSub++; if (o2 === 2) nExp++; if (o2 === 3) nOff++; });
      if (moved.length > 1) off += (Math.max(...moved) - Math.min(...moved)) * 6;   // 포지션 바꾼 사람이 한 팀에 몰리지 않게
      if (cap) for (const x of sums) if (x > cap) over += x - cap;
      let rep = 0; if (PAIR && PW) { const G = T.map(tm => (tm.fixedK || []).slice()); A.forEach((k, si) => { if (k != null) G[slots[si].ti].push(k); });
        for (const g of G) for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) rep += PAIR[g[x] < g[y] ? g[x] + '|' + g[y] : g[y] + '|' + g[x]] || 0; }
      const mean = sums.reduce((x, y) => x + y, 0) / sums.length, sd = Math.sqrt(sums.reduce((x, y) => x + (y - mean) * (y - mean), 0) / sums.length), spread = Math.max(...sums) - Math.min(...sums);
      return { v: spread * 0.5 + sd * 1.5 + off + over * 30 + empty * 40 + rep * PW, sums, nSub, nExp, nOff, over, spread, rep }; };   // 차이만 보면 가운데 팀을 바꿔도 값이 안 변해 탐색이 막힘 → 표준편차를 같이(매끄럽게)
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const greedy = () => {
      const A = new Array(slots.length).fill(null), sums = T.map(tm => tm.fsum);
      const order = shuffle(free.slice()).sort((a, b) => (pv(b, (P[b] || {}).p1) - pv(a, (P[a] || {}).p1)) + (rnd() - 0.5) * 3);
      for (const k of order) { let best = -1, bv = Infinity;
        slots.forEach((sl, si) => { if (A[si] != null) return; const v = sums[sl.ti] + OFF_COST[offN(k, sl.pos)] * 3; if (v < bv) { bv = v; best = si; } });
        if (best < 0) break; A[best] = k; sums[slots[best].ti] += pv(k, slots[best].pos); }
      return A; };
    const bench = A => free.filter(k => !A.includes(k));
    // 담금질(조금 나빠지는 것도 처음엔 받아들여 막힌 곳을 빠져나감) · 같은 포지션 자리끼리 맞바꾸기를 더 자주 · 가장 좋았던 배치를 남김
    const all = [], RUNS = o.runs || 6, IT = o.iters || Math.max(3000, slots.length * 400), samePos = {};
    slots.forEach((sl, si) => { (samePos[sl.pos] = samePos[sl.pos] || []).push(si); });
    for (let run = 0; run < RUNS && slots.length; run++) {
      let A = greedy(), cur = score(A), best = { A: A.slice(), sc: cur }, temp = 4;
      const cool = Math.pow(0.02 / temp, 1 / IT);
      for (let it = 0; it < IT; it++, temp *= cool) {
        const i = Math.floor(rnd() * slots.length), B = A.slice(), out = bench(A);
        if (out.length && rnd() < 0.15) B[i] = out[Math.floor(rnd() * out.length)];
        else { const same = samePos[slots[i].pos], j = same && same.length > 1 && rnd() < 0.75 ? same[Math.floor(rnd() * same.length)] : Math.floor(rnd() * slots.length); if (i === j || slots[i].ti === slots[j].ti) continue; [B[i], B[j]] = [B[j], B[i]]; }
        const nx = score(B), d = nx.v - cur.v;
        if (d <= 0 || rnd() < Math.exp(-d / temp)) { A = B; cur = nx; if (cur.v < best.sc.v) best = { A: A.slice(), sc: cur }; }
      }
      all.push(best);
    }
    if (!all.length) all.push({ A: [], sc: score([]) });
    all.sort((a, b) => a.sc.v - b.sc.v);
    const bestV = all[0].sc.v, pick = all.filter(x => x.sc.v <= bestV + 1.5), ch = pick[Math.floor(rnd() * pick.length)];
    const assign = {}; T.forEach(tm => { assign[tm.id] = []; });
    ch.A.forEach((k, si) => { if (k != null) assign[T[slots[si].ti].id].push({ k, pos: slots[si].pos }); });
    return { assign, sums: Object.fromEntries(T.map((tm, i) => [tm.id, r1(ch.sc.sums[i])])), spread: r1(ch.sc.spread), sub: ch.sc.nSub, exp: ch.sc.nExp, off: ch.sc.nOff, over: r1(ch.sc.over), rep: ch.sc.rep || 0, left: bench(ch.A), slots: slots.length };
  }
  // 상한 제안 = 자동 배치로 가장 고르게 짰을 때 가장 높은 팀 합(올림) → 「이 상한이면 모든 팀을 포지션마다 1명씩 짤 수 있음」이 보장됨
  function suggestCap(o) { const r = autoAssign(Object.assign({}, o, { cap: 0 })); return { cap: Math.ceil(Math.max(...Object.values(r.sums))), r }; }

  // 🎲 운영 내전 도우미 — 지난 판들에서 사람마다 뛴 판 수·마지막으로 쉰 판 · 같은 팀이었던 짝 횟수
  function ihHistory(T) {
    const MS = (T && T.matches) || {}, teams = (T && T.teams) || {}, played = {}, pairs = {}, rounds = {};
    let last = 0; for (const m of Object.values(MS)) last = Math.max(last, Number(m.r) || 0);
    for (const m of Object.values(MS)) for (const tid of [m.a, m.b]) {
      const ks = Object.entries(((teams[tid] || {}).mem) || {}).filter(([, v]) => v && v.r !== 'sub').map(([k]) => k);
      for (const k of ks) { played[k] = (played[k] || 0) + 1; (rounds[k] = rounds[k] || {})[m.r] = 1; }
      for (let x = 0; x < ks.length; x++) for (let y = x + 1; y < ks.length; y++) { const key = ks[x] < ks[y] ? ks[x] + '|' + ks[y] : ks[y] + '|' + ks[x]; pairs[key] = (pairs[key] || 0) + 1; }
    }
    return { last, played, pairs, satLast: k => last > 0 && !(rounds[k] && rounds[k][last]) };
  }
  // 이번 판에 뛸 사람 고르기 — need명만 · 지난 판에 쉰 사람 → 판을 덜 뛴 사람 → 무작위 · pin = 운영진이 꼭 넣은 사람 · 나머지 = 대기
  function ihPick(o) {
    const keys = (o.keys || []).slice(), need0 = Math.max(0, Number(o.need) || 0), H = o.hist || { played: {}, satLast: () => false }, rnd = o.rnd || Math.random, pin = new Set(o.pin || []);
    const sh = keys.map(k => ({ k, r: rnd() })).sort((a, b) => (pin.has(b.k) - pin.has(a.k)) || ((H.satLast(b.k) ? 1 : 0) - (H.satLast(a.k) ? 1 : 0)) || ((H.played[a.k] || 0) - (H.played[b.k] || 0)) || (a.r - b.r));
    return { play: sh.slice(0, need0).map(x => x.k), bench: sh.slice(need0).map(x => x.k) };
  }

  // 🎯 팀장 선수 지명(2026-12-10 · 사장님: 「실제 대회 진행할 때 드래프트 진행하는 화면 · OBS」 → 팀장 선수 지명 · 운영진이 운영 보드에서 입력)
  //   대회 칸 pd = { on: 시작 시각, ord: [팀id](1라운드 지명 순서), snake(ㄹ자 · 기본 켬), rounds(팀마다 몇 명 · 기본 4 = 팀장 빼고), sec(차례 시간 초 · 0 = 없음),
  //                  at: 이번 차례 시작 시각, ps: 멈춘 시각(멈춤 중) | 없음, picks: [{ k: 계정, tm: 팀id, n: 이름, pos, at }], end: 끝난 시각 }
  //   지명 = picks에 한 줄 + teams/{팀}/mem/{계정} = { n, r: '', pos } 를 같이 씀(팀 명단이 곧 결과) · 되돌리기 = 마지막 줄과 그 팀원을 같이 지움
  function pdSeq(pd) {   // 차례 목록 [{tm, rd(1~), i(그 라운드 안 0~)}]
    const o = (pd && Array.isArray(pd.ord) ? pd.ord : []).filter(Boolean), R = Math.max(1, Math.min(6, Math.floor(Number(pd && pd.rounds) || 4))), sn = !pd || pd.snake !== false, out = [];
    for (let r = 0; r < R; r++) { const row = sn && r % 2 ? o.slice().reverse() : o; row.forEach((tm, i) => out.push({ tm, rd: r + 1, i })); }
    return out;
  }
  function pdPicks(pd) {   // 서버가 배열(0,1,2…) 또는 객체로 줌 · 빈 칸 거름
    const p = pd && pd.picks;
    const L = Array.isArray(p) ? p : p && typeof p === 'object' ? Object.keys(p).sort((a, b) => Number(a) - Number(b)).map(k => p[k]) : [];
    return L.filter(x => x && x.k && x.tm);
  }
  function pdState(pd, now) {   // → { seq, picks, n, total, cur: {tm, rd, i, no} | null, done, left(남은 ms | null), paused }
    const seq = pdSeq(pd), picks = pdPicks(pd), n = picks.length, cur = n < seq.length ? Object.assign({ no: n + 1 }, seq[n]) : null;
    const sec = Math.max(0, Number(pd && pd.sec) || 0), paused = !!(pd && pd.ps), t = paused ? Number(pd.ps) : (now || Date.now());
    const left = cur && sec && pd.at ? Math.max(0, Number(pd.at) + sec * 1000 - t) : null;
    return { seq, picks, n, total: seq.length, cur, done: !cur || !!(pd && pd.end), left, paused };
  }
  // 지명한 선수의 라인 = 그 팀에 빈 라인 중 주 → 부 포지션 · 둘 다 차 있으면 없음(운영 보드 팀 칸에서 끌어 정함)
  function pdLane(team, p, pts) {
    const used = new Set();
    for (const [k, m] of Object.entries((team && team.mem) || {})) { if (!m || m.r === 'sub') continue; const x = m.pos || ((pts || {})[k] || {}).p1; if (x) used.add(x); }
    for (const x of [p && p.p1, p && p.p2]) if (x && POS.includes(x) && !used.has(x)) return x;
    return null;
  }
  // 🗳️ 팀장 출사표(2026-12-11 · 사장님: 「팀장 사전 투표 = 팀장이 팀을 꾸렸을 때 얼만큼 이길 것 같은지 · 팀장 각오·롤 정보를 보여 주고 나머지가 고름 · 낮은 순서대로 선발권」 · 이름 = 팀장 출사표)
  //   대회 칸 cs = { on: 연 시각, st: 'open'(투표 중)|'shut'(마감)|'rev'(결과 공개), tms: { 팀id: 1 }, caps: { 팀장 계정: 팀id }, msg: { 팀id: 각오 }, v: { 투표한 계정: 팀id }, end(마감 시각), rv(공개 시각), by }
  //   투표 = 참가자(pts)인데 팀장이 아닌 사람만 · 한 사람 한 표(마감 전까지 바꿀 수 있음) · 쓰기 = 앱이 자기 칸 v/{내 계정}(서버 규칙이 본인·투표 중·참가자·팀장 아님·있는 팀인지 확인)
  //   지명 순서 = 표가 적은 팀장부터 · 같으면 tie(팀장 계정) 값이 낮은 쪽(= 대회 점수 낮은 팀장) · 그래도 같으면 팀id
  function csState(t, tie) {
    const cs = t && t.cs && typeof t.cs === 'object' ? t.cs : null, teams = (t && t.teams) || {}, pts = (t && t.pts) || {};
    if (!cs || !cs.on) return null;
    const tms = Object.keys(cs.tms || {}).filter(id => teams[id]), capOf = {};
    for (const [k, id] of Object.entries(cs.caps || {})) if (tms.includes(id)) capOf[id] = k;
    const cnt = Object.fromEntries(tms.map(id => [id, 0])), capSet = new Set(Object.keys(cs.caps || {}));
    let voted = 0;
    for (const [k, id] of Object.entries(cs.v || {})) { if (capSet.has(k) || !pts[k] || !(id in cnt)) continue; cnt[id]++; voted++; }
    const voters = Object.keys(pts).filter(k => !capSet.has(k)).length;
    const tv = id => { const k = capOf[id], v = k && tie ? tie(k, id) : null; return v == null || !isFinite(v) ? 1e9 : Number(v); };
    // 🎲 2026-12-18 동률 = 추첨(제1회 큐컵 확정안) · cs.lot = { 팀: 순번 } = 운영 보드 「동률 추첨」 · 같은 표 두 팀이 둘 다 순번이 있을 때만 · 없으면 예전처럼 대회 점수 낮은 팀장 먼저
    const lot = cs.lot && typeof cs.lot === 'object' ? cs.lot : {}, lv = id => lot[id] != null && isFinite(Number(lot[id])) ? Number(lot[id]) : null;
    const lt = (a, b) => { const x = lv(a), y = lv(b); return x != null && y != null ? x - y : 0; };
    const ord = tms.slice().sort((a, b) => cnt[a] - cnt[b] || lt(a, b) || tv(a) - tv(b) || (a < b ? -1 : a > b ? 1 : 0));
    const grp = {}; for (const id of tms) (grp[cnt[id]] = grp[cnt[id]] || []).push(id);
    const ties = Object.values(grp).filter(g => g.length > 1).map(g => g.slice().sort((a, b) => ord.indexOf(a) - ord.indexOf(b)));
    const lotDone = ties.length > 0 && ties.every(g => g.every(id => lv(id) != null));
    const caps = tms.map(id => { const k = capOf[id] || null, m = k && teams[id].mem ? teams[id].mem[k] : null;
      return { tm: id, k, n: (m && m.n) || (k && pts[k] && pts[k].n) || null, msg: String((cs.msg || {})[id] || ''), votes: cnt[id], rank: ord.indexOf(id) + 1 }; });
    return { st: cs.st === 'rev' ? 'rev' : cs.st === 'shut' ? 'shut' : 'open', on: Number(cs.on) || 0, end: Number(cs.end) || 0, rv: Number(cs.rv) || 0, caps, ord, voted, voters, ties, lotDone };
  }
  // 👁️ 2026-12-22 해설·관전 자리(사장님: 사용자 설정 게임은 친구여도 게임 중에 관전이 안 됨 → 롤 로비 관전 자리에 같이 들어가 있어야 함 · 운영 보드에서 등록 → 앱이 방에 자동으로)
  //   대회 칸 cast = { 계정: { n: 이름, at } } · air = 방송할 경기(없으면 앞 경기부터) → 해설이 지금 들어갈 경기 = air가 안 끝났으면 그 경기 · 아니면 안 끝난 앞 경기
  //   모든 앱(해설 앱·방장 앱)·운영 보드가 같은 답을 내도록 대회 자료로만 계산
  const CAST_MAX = 4;   // 롤 로비 관전 자리 수
  function castMid(t, R) {
    if (!t || t.st !== 'live' || !t.cast || typeof t.cast !== 'object' || !Object.keys(t.cast).length) return null;
    try { R = R || resolve(t); } catch (_) { return null; }
    const M = (R && R.matches) || {}, ok = m => !!(m && m.a && m.b && m.state !== 'done');
    if (t.air && ok(M[t.air])) return String(t.air);
    const L = Object.values(M).filter(ok).sort((a, b) => a.r - b.r || (a.no || 0) - (b.no || 0) || (a.id < b.id ? -1 : 1));
    return L.length ? L[0].id : null;
  }
  function rosterCount(team) { const mem = Object.values((team && team.mem) || {}); const sub = mem.filter(x => x && x.r === 'sub').length; return { main: mem.length - sub, sub, cap: mem.filter(x => x && x.r === 'cap').length }; }
  // 🎪 매치데이 대진 = 적힌 순서대로 이웃끼리(1팀 vs 2팀 · 3팀 vs 4팀 …) → makeSE에 넣을 순서로 바꿈(부전승은 앞 팀부터 · 점수로 시드를 안 정함)
  function dayOrder(ids, fmt) { const n = ids.length; if (fmt === 'rr' || n < 3) return ids.slice(); let z = 1; while (z < n) z *= 2; const out = []; let i = 0; for (const s of seedOrder(z)) if (s <= n) out[s - 1] = ids[i++]; return out; }
  // 🎪 2026-12-29 큐 매치데이(이벤트) = 운영진이 짠 팀 목록을 그대로 붙여넣기 → 팀(순수 함수 · 서버 없음)
  //   app = 앱 회원 [{ key, name, tag, pub }] · 돌려줌 = { teams: [{ name, ppl: [{ st, k, rid, name, tag, pos, cap, sub, raw }] }], five } · five = 팀 표시가 없어 5명씩 끊음
  //   wait = 「대기자 명단」 아래 사람들(팀에 안 넣음) · 「내전대기실 1」 같은 방 이름 줄은 건너뜀(2026-12-29 실제 명단 = 16팀이 25팀으로 읽히던 것)
  //   st = ok 앱 회원 · nopub 기록 공개 동의 전 · noapp 앱에 없음(이름#태그로 넣음) · miss 태그가 없어 누구인지 모름 · same 같은 이름이 여럿 · twice 두 번 적힘 → miss·same·twice는 안 넣음
  //   읽는 모양 = 「1팀」 줄 아래 한 줄에 한 명 · 「1팀: a#1, b#2…」 · 「1팀 a#1」을 줄마다 · 표(윗줄이 팀 이름 / 첫 칸이 팀 이름) · 빈 줄로 나눔 · 아무 표시가 없으면 5명씩
  const DAY_POS = { TOP: '탑 top', JUNGLE: '정글 정 jg jgl jug jungle', MIDDLE: '미드 mid middle', BOTTOM: '원딜 바텀 봇 adc ad bot bottom', UTILITY: '서폿 서포터 서포트 sup spt support' }, DAY_W = {};
  for (const [p, s] of Object.entries(DAY_POS)) for (const w of s.split(' ')) DAY_W[w] = p;
  const DAY_CAP = /^(팀장|주장|캡틴|캡|c|cap|captain)$/i, DAY_SUB = /^(후보|서브|예비|대기|sub)$/i, DAY_TAG = '[0-9A-Za-z가-힣\ue000]{2,5}';
  // 🏷️ 2026-12-29 태그 안 띄어쓰기(「루 투#루 투 (E)」 · 사장님: 체킹이 안 됨) — 태그 속 빈칸을 \ue000으로 바꿔 한 낱말로 만들고 tagBack으로 되돌림
  //   앱 회원의 태그와 맞으면 그대로 · 아니면 # 뒤 첫 낱말이 한 글자일 때만(태그는 3글자부터 = 한 글자면 뒤 낱말까지가 태그) · 「#KR1 정글」「#KR1 E」는 안 붙임
  const DAY_TTL = /(?:팀\s?(?:구성|명단|편성|목록)|팀\s?편성표|참가자\s?명단)$/;   // 맨 위 제목 줄(「12월 29일 내전 팀 구성」)
  const DAY_ROOM = /^(?:내전\s?|경기\s?)?(?:대기실|대기방|대강당|음성방)\s?\d{0,2}\s?[ox]?$/i, DAY_WAIT = /^(?:(?:남은|추가|현재)\s?)?(?:대기자|대기\s?인원|대기\s?명단|예비자|예비\s?명단|예비\s?인원)(?![\p{L}\p{N}])/u;
  const tagBack = s => String(s || '').replace(/\ue000/g, ' ');
  function tagJoin(line, app) {
    const nz = x => String(x || '').toLowerCase().replace(/\s/g, ''), sp = (app || []).filter(a => /\S\s+\S/.test(String(a.tag || '')));
    const word = w => { const c = w.toLowerCase(); return Object.prototype.hasOwnProperty.call(DAY_W, c) || DAY_CAP.test(c) || DAY_SUB.test(c); };
    return String(line || '').replace(/#([ \u00a0]*)([0-9A-Za-z가-힣]{1,4}(?:[ \u00a0][0-9A-Za-z가-힣]{1,3}(?![0-9A-Za-z가-힣]|\s*#))+)/g, (all, gap, run, at, src) => {
      const W = run.split(/[ \u00a0]/), before = nz(src.slice(0, at)); let n = 0;
      for (let i = W.length; i > 1 && !n; i--) { const c = W.slice(0, i).join(' '); if (c.length <= 5 && sp.some(a => nz(a.tag) === nz(c) && before.endsWith(nz(a.name)))) n = i; }
      if (!n && W[0].length === 1) for (let i = 2; i <= W.length && !n; i++) { const c = W.slice(0, i).join(' '); if (c.length >= 3 && c.length <= 5 && !W.slice(1, i).some(word)) n = i; }
      return n ? '#' + gap + W.slice(0, n).join('\ue000') + W.slice(n).map(w => ' ' + w).join('') : all;
    });
  }
  function dayParse(txt, app) {
    const norm = x => String(x || '').toLowerCase().replace(/\s/g, ''), core = s => String(s || '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), full = {}, byN = {};
    for (const a of app || []) { full[norm(a.name + '#' + a.tag)] = a; (byN[norm(a.name)] = byN[norm(a.name)] || []).push(a); }
    const pos = w => { const c = core(w).toLowerCase(); return Object.prototype.hasOwnProperty.call(DAY_W, c) ? DAY_W[c] : null; }, tags = s => (s.match(new RegExp('#\\s*' + DAY_TAG, 'g')) || []).length;
    const head = s => { if (s.includes('#')) return null; const c = core(s).replace(/\s+/g, ' '); if (!c || /^(팀장|팀원|팀명|주장)$/.test(c)) return null;
      const n = /^(?:팀명|팀 이름|팀이름)\s*[:：]?\s*(.+)$/.exec(c); if (n) return n[1]; return /^(제?\s?\d{1,2}\s?(팀|조)|(team|팀|조)\s?[\p{L}\p{N}]{1,3}|[a-z]\s?(팀|조)?|.{1,14}\s?(팀|조|team))$/iu.test(c) ? c : null; };
    const T = [], seen = new Set(), wait = { name: '', ppl: [] }; let cur = null, five = false;
    const team = n => { if (n) { const x = T.find(t => t.name && norm(t.name) === norm(n)); if (x) return (cur = x); } cur = { name: n ? n.slice(0, 12) : '', ppl: [] }; T.push(cur); return cur; };
    // 한 사람 글(이름#태그 앞뒤로 라인·팀장·후보·티어가 붙어 있어도)
    function who(raw) {
      const s = raw.replace(/^\s*(?:\d{1,2}\s*[.)]|[①-⑳])\s*/, '').trim(); if (!core(s)) return null; const o = { raw: tagBack(s).slice(0, 40), pos: null, cap: /👑|⭐/.test(s), sub: false }, bit = w => { const c = core(w); if (!c) return true; const p = pos(w); if (p) { if (!o.pos) o.pos = p; return true; } if (DAY_CAP.test(c)) { o.cap = true; return true; } if (DAY_SUB.test(c)) { o.sub = true; return true; } return false; };
      const m = new RegExp('^(.*?)\\s*#\\s*(' + DAY_TAG + ')(?![0-9A-Za-z가-힣])(.*)$').exec(s) || new RegExp('^(.*?)\\s*#\\s*(' + DAY_TAG + ')(.*)$').exec(s);
      const chop = x => x.split(/[\s/|,:：()[\]{}<>]+/).filter(Boolean);
      if (m) {
        const tg = tagBack(m[2]); chop(m[3]).forEach(bit); const seg = m[1].split(/[/|,:：()[\]{}<>]+/), last = (seg.pop() || '').trim(); seg.forEach(x => chop(x).forEach(bit));
        let W = last.split(/\s+/).filter(Boolean); while (W.length > 1 && bit(W[0])) W.shift(); W[0] = (W[0] || '').replace(/^[-*•·▶>☆★👑⭐✅]+/u, ''); W = W.filter(Boolean); if (!W.length) return Object.assign(o, { st: 'miss' });
        let hit = null; for (let i = 0; i < W.length && !hit; i++) hit = full[norm(W.slice(i).join('') + '#' + tg)] || null;
        const nm = W.join(' ').slice(0, 24); if (!hit) return Object.assign(o, { st: 'noapp', name: nm, tag: tg, rid: nm + '#' + tg });
        return Object.assign(o, { st: hit.pub ? 'ok' : 'nopub', k: hit.key, name: hit.name, tag: hit.tag, rid: hit.name + '#' + hit.tag });
      }
      const W = chop(s).filter(w => !bit(w)).map((w, i) => i ? w : w.replace(/^[-*•·▶>☆★👑⭐✅]+/u, '')).filter(Boolean); if (!W.length) return null;
      for (let n = W.length; n >= 1; n--) for (let i = 0; i + n <= W.length; i++) { const L = byN[norm(W.slice(i, i + n).join(''))]; if (!L) continue; if (L.length > 1) return Object.assign(o, { st: 'same', name: L[0].name }); const a = L[0]; return Object.assign(o, { st: a.pub ? 'ok' : 'nopub', k: a.key, name: a.name, tag: a.tag, rid: a.name + '#' + a.tag }); }
      return Object.assign(o, { st: 'miss', name: W.join(' ').slice(0, 24) });
    }
    const add = (raw, to, p) => { const x = who(raw); if (!x) return; if (!x.pos && p) x.pos = p; const id = x.rid ? norm(x.rid) : null; if (id) { if (seen.has(id)) x.st = 'twice'; else seen.add(id); } (to || cur || team('')).ppl.push(x); };
    // 한 칸에 여러 명(「a#1 b#2 c#3」 · 「탑 a#1 정글 b#2」 · 「a#1 / b#2」)
    const cut = s => { if (tags(s) < 2) return [s]; const bySlash = s.split(/\s*[/+·]\s*/); if (bySlash.length > 1 && bySlash.every(x => tags(x) === 1)) return bySlash;
      const lead = !!pos(s.trim().split(/\s+/)[0]), W = s.trim().split(/\s+/), out = []; let b = [], done = false;
      for (const w of W) { const c = core(w), mark = !!pos(w) || DAY_CAP.test(c) || DAY_SUB.test(c); if (done && (lead || !mark)) { out.push(b.join(' ')); b = []; done = false; } b.push(w); if (new RegExp('#' + DAY_TAG).test(w) || (/^[0-9A-Za-z가-힣\ue000]{2,5}$/.test(w) && /#$/.test(b[b.length - 2] || ''))) done = true; } if (b.length) out.push(b.join(' ')); return out; };
    const cells = s => s.split(/\s*[\t|;,，]\s*/).map(x => x.trim());
    const lines = String(txt || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\*\*|__|~~|`/g, '').split(/\r?\n/).map(x => x.replace(/^\s*>\s?/, '').replace(/^\s*\|(.*)\|\s*$/, '$1').replace(/ +$/, '')).map(x => tagJoin(x, app)); let col = null, gap = false, pc = null;
    lines.forEach((ln, li) => {
      if (!ln.trim()) { gap = true; col = null; return; } if (/^[\s\-=_*|:]+$/.test(ln)) return;
      if (!ln.includes('#') && !byN[norm(core(ln))]) { if (DAY_ROOM.test(core(ln)) || DAY_TTL.test(core(ln))) { gap = true; col = null; return; } if (DAY_WAIT.test(core(ln))) { cur = wait; gap = false; col = null; pc = null; return; } }
      const C = cells(ln), H = C.map(head), named = C.filter(Boolean), wasGap = gap; gap = false;
      if (!ln.includes('#') && C.length > 1 && C.some(pos) && named.every(x => pos(x) || /^(팀|조|팀명|팀 ?이름|이름|번호|no\.?)$/i.test(x))) { pc = C.map(pos); return; }   // 표 윗줄 = 「팀 · 탑 · 정글 …」
      if (!ln.includes('#') && C.length > 1) { const hs = H.map((h, i) => h && !pos(C[i]) ? i : -1).filter(i => i >= 0); if (hs.length > 1 && hs.length >= named.length - 1) { col = hs.map(i => ({ i, t: team(H[i]) })); return; } }   // 표 = 윗줄이 팀 이름
      if (col && C.length > 1) { const p = pos(C[0]); for (const x of col) if (C[x.i]) add(C[x.i], x.t, p); return; } col = null;
      if (!ln.includes('#') && /(^|\s)vs\.?(\s|$)/i.test(ln)) return;   // 「1팀 vs 2팀」 = 대진 줄
      if (pc && C.length > 1 && C[0]) { const t = team(head(C[0]) || core(C[0])); C.forEach((x, i) => { if (i && x) add(x, t, pc[i]); }); return; }
      let rest = ln.trim(); const one = named.length === 1 ? head(ln) : null; if (one && !(byN[norm(core(ln))])) { team(one); return; }
      const a = /^([^:：#]{1,20}?)\s*[:：]\s*(.+)$/.exec(rest), b = /^(제?\s?\d{1,2}\s?(?:팀|조)|[A-Za-z]\s?(?:팀|조)|(?:team|팀)\s?[A-Za-z0-9]{1,2})(?:\s*[-–—)\]】]\s*|\s+|\t)(.+)$/i.exec(rest.replace(/^[^\p{L}\p{N}]+/u, ''));
      if (a && !pos(a[1]) && !DAY_CAP.test(core(a[1])) && !DAY_SUB.test(core(a[1])) && !/^팀원$/.test(core(a[1])) && (head(a[1]) || tags(a[2]) > 1 || cells(a[2]).length > 2)) { team(head(a[1]) || core(a[1])); rest = a[2]; }
      else if (b) { team(core(b[1])); rest = b[2]; } else if (C.length > 1 && H[0] && !pos(C[0])) { team(H[0]); rest = C.slice(1).join('\t'); }
      else {
        const nx = lines.slice(li + 1).find(x => x.trim()) || '', w = !ln.includes('#') && named.length === 1 ? who(ln) : null;
        if (w && cur !== wait && w.st === 'miss' && !w.pos && !w.cap && !w.sub && tags(nx) && (!cur || wasGap || cur.ppl.length >= MAIN_MAX || !cur.ppl.length) && !(cur && cur.name && !cur.ppl.length)) { team(core(ln)); return; }   // 마음대로 지은 팀 이름
        if (wasGap && cur && cur !== wait && cur.ppl.length && (!cur.name || cur.ppl.length >= MAIN_MAX)) team('');
      }
      const Q = cells(rest).filter(Boolean); if (Q.length > 1 && Q.length <= 3 && tags(rest) === 1) add(Q.join(' / ').replace(/^(.*?) \/ ([^/]*#.*)$/, '$1/$2')); else for (const c of Q) for (const x of cut(c)) add(x);
    });
    let L = T.filter(t => t.ppl.length); if (L.length === 1 && !L[0].name && L[0].ppl.length > MAIN_MAX) { const all = L[0].ppl; L = []; five = true; for (let i = 0; i < all.length; i += MAIN_MAX) L.push({ name: '', ppl: all.slice(i, i + MAIN_MAX) }); }
    const used = new Set(L.map(t => t.name).filter(Boolean)); let n = 0; for (const t of L) { n++; if (!t.name) { let x = n; while (used.has(x + '팀')) x++; t.name = x + '팀'; used.add(t.name); } }
    for (const t of L) { const G = t.ppl.filter(x => ['ok', 'nopub', 'noapp'].includes(x.st)); G.filter(x => !x.sub).slice(MAIN_MAX).forEach(x => { x.sub = true; }); const c = G.find(x => x.cap && !x.sub) || G.find(x => !x.sub && x.st === 'ok') || G.find(x => !x.sub); for (const x of t.ppl) x.cap = x === c; }
    wait.ppl.forEach(x => { x.cap = x.sub = false; }); return { teams: L, five, wait: wait.ppl };
  }
  // 🛡️ 결과 교차 확인(선수들이 본 이긴 팀 chk ↔ 대진표) — 보드와 중계(자동 진행)가 같이 씀
  function chkInfo(t, m, g) {
    const C = (((t.chk || {})[m.id] || {})[g.gid]) || {}, keys = Object.keys(C);
    if (!keys.length) return null;   // 아직 아무도 안 올림(옛 버전 앱)
    const mem = {};
    for (const id of [m.ta && m.ta.id, m.tb && m.tb.id]) if (id) for (const p of Object.keys(((t.teams || {})[id] || {}).mem || {})) mem[p] = id;
    let agree = 0, disagree = 0; const bad = [];
    for (const p of keys) { if (!mem[p]) continue; const w = C[p] && C[p].w; if (w === g.w) agree++; else { disagree++; bad.push(((t.teams || {})[w] || {}).name || '?'); } }
    return { agree, disagree, bad, n: agree + disagree };
  }
  function chkBad(t, R) {
    const out = [];
    for (const m of Object.values((R && R.matches) || {})) for (const g of (m.games || [])) { const info = chkInfo(t, m, g); if (info && info.disagree) out.push({ m, g, info }); }
    return out;
  }
  const badIn = (t, R, m) => chkBad(t, R).some(x => x.m.r < m.r && x.info.disagree * 2 >= x.info.n && [x.m.a, x.m.b].some(q => q && (q === m.a || q === m.b)));   // 앞 경기 결과가 엇갈림 = 다음 경기 방을 저절로 안 엶
  return { chkInfo, chkBad, badIn, need, BO_KO, MODE_KO, ihHistory, ihPick, roundName, seedOrder, makeSE, makeRR, resolve, isFF, sideLoser, rosterCount, MAIN_MAX, SUB_MAX, CAST_MAX, castMid,
    POS, POS_KO, TIERS, TIER_KO, TIER_LO, PT_DEF, ptCfg, tierPts, basePts, baseWhy, posLv, posPen, LV_KO, evAdj, evBuild, evOf, playerPts, teamPts, autoAssign, suggestCap, pdSeq, pdPicks, pdState, pdLane, csState, dayParse, tagJoin, tagBack, dayOrder };
});
