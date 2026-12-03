// 🏆 대회 계산 시험(v0.1.291) — node tools/tourney-test.cjs   (서버·앱 없이 · tourney.js 순수 함수 + 운영 보드 사본이 같은지)
const fs = require('fs'), path = require('path'), T = require('../tourney.js');
let ok = 0, bad = 0;
const eq = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { bad++; console.log('✗', name, '\n   got ', a, '\n   want', b); } };
const teams = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['t' + (i + 1), { name: '팀' + (i + 1), tag: 'T' + (i + 1) }]));
const ids = n => Array.from({ length: n }, (_, i) => 't' + (i + 1));
const play = (R, res, mid, w, n) => { const m = R.matches[mid]; res[mid] = res[mid] || {}; for (let i = 0; i < n; i++) { const k = Object.keys(res[mid]).length + 1; res[mid]['g' + mid + '_' + k] = { w: m[w], day: '2026-11-28', at: k }; } };

// 시드 자리
eq('seedOrder 8', T.seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
// 4팀 싱글 = 2경기 + 결승
{ const M = T.makeSE(ids(4), 3, 5), tn = { fmt: 'se', teams: teams(4), matches: M, res: {} };
  eq('se4 경기 수', Object.keys(M).length, 3);
  eq('se4 1라운드', [M.r1m0.a, M.r1m0.b, M.r1m1.a, M.r1m1.b], ['t1', 't4', 't2', 't3']);
  eq('se4 결승 판수', M.r2m0.bo, 5);
  let R = T.resolve(tn);
  eq('se4 처음 상태', [R.matches.r1m0.state, R.matches.r2m0.state, R.byRound.map(r => r.name)], ['ready', 'wait', ['4강', '결승']]);
  play(R, tn.res, 'r1m0', 'a', 1); R = T.resolve(tn);
  eq('se4 1:0 진행', [R.matches.r1m0.state, R.matches.r1m0.sa, R.matches.r1m0.win], ['live', 1, null]);
  play(R, tn.res, 'r1m0', 'a', 1); play(R, tn.res, 'r1m1', 'b', 2); R = T.resolve(tn);
  eq('se4 결승 대진', [R.matches.r2m0.a, R.matches.r2m0.b, R.matches.r2m0.state], ['t1', 't3', 'ready']);
  play(R, tn.res, 'r2m0', 'b', 3); R = T.resolve(tn);
  eq('se4 우승', [R.champ && R.champ.id, R.allDone], ['t3', true]);
}
// 5팀 싱글 = 8강 틀 · 부전승 3
{ const M = T.makeSE(ids(5), 1), tn = { fmt: 'se', teams: teams(5), matches: M, res: {} };
  let R = T.resolve(tn);
  eq('se5 부전승', Object.values(R.matches).filter(m => m.how === 'bye').map(m => m.win).sort(), ['t1', 't2', 't3']);
  eq('se5 실제 1라운드', Object.values(R.matches).filter(m => m.r === 1 && m.state === 'ready').map(m => [m.a, m.b]), [['t4', 't5']]);
  eq('se5 4강 한쪽 확정', [R.matches.r2m0.a, R.matches.r2m0.b, R.matches.r2m0.state, R.matches.r2m1.state], ['t1', null, 'wait', 'ready']);
  eq('se5 라운드 이름', R.byRound.map(r => r.name), ['8강', '4강', '결승']);
}
// 3팀 싱글 = 4강 틀 · 1번 시드 부전승
{ const M = T.makeSE(ids(3), 3), tn = { fmt: 'se', teams: teams(3), matches: M, res: {} }; const R = T.resolve(tn);
  eq('se3', [R.matches.r1m0.how, R.matches.r1m0.win, R.matches.r2m0.a, R.matches.r2m0.state], ['bye', 't1', 't1', 'wait']); }
// 운영자가 승자 정하기(기권) · 틀린 팀이면 무시
{ const M = T.makeSE(ids(4), 3), tn = { fmt: 'se', teams: teams(4), matches: M, res: {} };
  M.r1m0.win = 't4'; M.r1m1.win = 't9'; const R = T.resolve(tn);
  eq('운영자 승자', [R.matches.r1m0.win, R.matches.r1m0.how, R.matches.r1m1.state], ['t4', 'admin', 'ready']); }
// 다른 팀 게임이 끼어도 그 경기 두 팀 것만 셈
{ const M = T.makeSE(ids(2), 3), tn = { fmt: 'se', teams: teams(2), matches: M, res: { r1m0: { x: { w: 'tX', at: 1 }, y: { w: 't2', at: 2 } } } }; const R = T.resolve(tn);
  eq('엉뚱한 게임', [R.matches.r1m0.sa, R.matches.r1m0.sb, R.byRound[0].name], [0, 1, '결승']); }
// 풀리그 4팀 = 6경기 3라운드 · 모두 한 번씩
{ const M = T.makeRR(ids(4), 1), tn = { fmt: 'rr', teams: teams(4), matches: M, res: {} };
  eq('rr4 경기 수', [Object.keys(M).length, Math.max(...Object.values(M).map(m => m.r))], [6, 3]);
  const pairs = Object.values(M).map(m => [m.a, m.b].sort().join('-')).sort();
  eq('rr4 모두 한 번씩', pairs, ['t1-t2', 't1-t3', 't1-t4', 't2-t3', 't2-t4', 't3-t4']);
  let R = T.resolve(tn);
  for (const m of Object.values(R.matches)) play(R, tn.res, m.id, [m.a, m.b].sort()[0] === m.a ? 'a' : 'b', 1);   // 번호가 작은 팀이 이김
  R = T.resolve(tn);
  eq('rr4 순위', R.standings.map(p => [p.id, p.w, p.l]), [['t1', 3, 0], ['t2', 2, 1], ['t3', 1, 2], ['t4', 0, 3]]);
  eq('rr4 우승', R.champ && R.champ.id, 't1'); }
// 풀리그 5팀(홀수) = 10경기 5라운드 · 라운드마다 2경기
{ const M = T.makeRR(ids(5), 3); eq('rr5', [Object.keys(M).length, [1, 2, 3, 4, 5].map(r => Object.values(M).filter(m => m.r === r).length)], [10, [2, 2, 2, 2, 2]]); }
// 풀리그 동률 = 승자승
{ const M = { r1m0: { r: 1, i: 0, a: 't1', b: 't2', bo: 1 }, r1m1: { r: 1, i: 1, a: 't3', b: 't1', bo: 1 }, r2m0: { r: 2, i: 0, a: 't2', b: 't3', bo: 1 } };
  const tn = { fmt: 'rr', teams: teams(3), matches: M, res: { r1m0: { g: { w: 't2', at: 1 } }, r1m1: { g: { w: 't1', at: 1 } }, r2m0: { g: { w: 't3', at: 1 } } } };
  eq('rr 3팀 물고 물림 = 이름순', T.resolve(tn).standings.map(p => p.id), ['t1', 't2', 't3']); }
// 팀 인원
eq('인원', T.rosterCount({ mem: { a: { r: 'cap' }, b: { r: '' }, c: { r: 'sub' } } }), { main: 2, sub: 1, cap: 1 });
// ⚖️ 2026-12-02 대회 점수 · 자동 배치
{ const c = T.ptCfg({});
  eq('티어 눈금', [T.tierPts('GOLD', 4), T.tierPts('GOLD', 1), T.tierPts('DIAMOND', 2), T.tierPts('MASTER', 0, 450), T.tierPts('CHALLENGER', 0, 9999), T.tierPts('NONE')], [46, 52, 74, 80, 95, null]);
  eq('기본 점수 = 현재·최고 반반 · 최고만 = 반 티어 낮게 · 최고가 더 낮으면 현재', [T.basePts({ t: 'GOLD', d: 2, ht: 'PLATINUM', hd: 4 }, c), T.basePts({ ht: 'GOLD', hd: 4 }, c), T.basePts({ t: 'GOLD', d: 1, ht: 'SILVER' }, c), T.basePts({}, c)], [52, 42, 52, null]);
  const p = { t: 'GOLD', d: 4, p1: 'MIDDLE', p2: 'TOP' };
  eq('포지션 = 주 × 가중치 · 부 −4 · 그 밖 −10', [T.playerPts(p, 'MIDDLE', c), T.playerPts(p, 'TOP', c), T.playerPts(p, 'UTILITY', c)], [48.8, 42, 33.1]);
  eq('평가전 보정', [T.evAdj({ w: 7, l: 3 }, c), T.evAdj({ w: 0, l: 4 }, c), T.evAdj({ w: 40, l: 0 }, c), T.evAdj(null, c)], [2, -3.2, 7, 0]);
  eq('운영진 조정 · 아수라장 = 포지션 없음', [T.playerPts(Object.assign({ adj: 3 }, p), 'MIDDLE', c), T.playerPts(p, 'UTILITY', T.ptCfg({ pcfg: { game: 'aram' } }))], [51.9, 46]);
  eq('설정 이상값 = 기본값', T.ptCfg({ pcfg: { w: { TOP: 9 }, sub: 'x' } }).w.TOP === 1 && T.ptCfg({ pcfg: { sub: 'x' } }).sub === -4, true);
  const tn = { pts: { a: { t: 'GOLD', p1: 'TOP' }, b: { t: 'GOLD', p1: 'TOP' }, c: { p1: 'MIDDLE' } }, teams: { x: { mem: { a: { r: 'cap' }, b: { r: '' }, c: { r: '' }, d: { r: 'sub' } } } } };
  const r = T.teamPts(tn.teams.x, tn);
  eq('팀 합계 = 후보 빼고 · 점수 모름 · 포지션 겹침·빈칸', [r.sum, r.n, r.unknown, r.dup, r.missing], [92, 3, ['c'], ['TOP'], ['JUNGLE', 'BOTTOM', 'UTILITY']]); }
{ let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const TI = ['SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'], pts = {}, ks = [];
  for (let i = 0; i < 40; i++) { const k = 'p' + i; ks.push(k); pts[k] = { t: TI[Math.floor(rnd() * 5)], d: 1 + Math.floor(rnd() * 4), p1: T.POS[i % 5], p2: T.POS[(i + 1 + Math.floor(rnd() * 4)) % 5] }; }
  const caps = ks.filter((_, i) => i % 5 === 0), teams = caps.map((k, i) => ({ id: 't' + i, fixed: [{ k, pos: pts[k].p1 }] })), free = ks.filter(k => !caps.includes(k)), c = T.ptCfg({});
  const R = T.autoAssign({ teams, free, pts, cfg: c, rnd });
  const posOk = teams.every(tm => new Set([tm.fixed[0].pos, ...R.assign[tm.id].map(x => x.pos)]).size === 5 && R.assign[tm.id].length === 4);
  eq('자동 배치 8팀 40명 = 팀마다 4명 · 포지션 안 겹침 · 남는 사람 없음', [posOk, R.left.length], [true, 0]);
  eq('자동 배치 = 팀 차이 작음(4점 안 · 그 밖 포지션 없음)', R.spread <= 4 && R.off === 0, true);
  // 무작위로 나눈 것과 비교
  const naive = teams.map(tm => tm.fixed[0].k); let sh = free.slice().sort(() => rnd() - 0.5), sums = teams.map((tm, i) => T.playerPts(pts[naive[i]], pts[naive[i]].p1, c));
  sh.forEach((k, i) => { sums[i % teams.length] += T.playerPts(pts[k], pts[k].p1, c); });
  eq('무작위보다 고름', R.spread < Math.max(...sums) - Math.min(...sums), true, [R.spread, Math.max(...sums) - Math.min(...sums)]);
  const sc = T.suggestCap({ teams, free, pts, cfg: c, rnd }), R2 = T.autoAssign({ teams, free, pts, cfg: c, rnd, cap: sc.cap });
  eq('상한 제안 = 그 상한으로 짤 수 있음', R2.over === 0 && Object.values(R2.sums).every(v => v <= sc.cap), true, [sc.cap, R2.sums]);
  const R3 = T.autoAssign({ teams: teams.slice(0, 2), free: free.slice(0, 5), pts, cfg: c, rnd });
  eq('참가자가 모자라면 빈자리', Object.values(R3.assign).reduce((s, L) => s + L.length, 0), 5); }
// 🎲 v0.1.353 운영 내전(ih) — 판마다 팀 · 선승/고정 N판 · 개인 순위 · 판에 넣을 사람 고르기 · 같은 팀 반복 벌점
{ const mem = (...ks) => Object.fromEntries(ks.map((k, i) => [k, { n: k.toUpperCase(), r: i ? '' : 'cap' }]));
  const tn = { fmt: 'ih', teams: { r1m0a: { name: 'A', mem: mem('a', 'b') }, r1m0b: { name: 'B', mem: mem('c', 'd') }, r2m0a: { name: 'C', mem: mem('a', 'c') }, r2m0b: { name: 'D', mem: mem('b', 'd') } },
    matches: { r1m0: { r: 1, i: 0, a: 'r1m0a', b: 'r1m0b', bo: 3 }, r2m0: { r: 2, i: 0, a: 'r2m0a', b: 'r2m0b', fix: 2 } }, res: {} };
  let R = T.resolve(tn);
  eq('ih 형식·판 이름', [R.fmt, R.byRound.map(x => x.name), R.matches.r1m0.mode, R.matches.r2m0.mode], ['ih', ['1판째', '2판째'], '3판 2선승', '고정 2판']);
  play(R, tn.res, 'r1m0', 'a', 2); play(R, tn.res, 'r2m0', 'a', 1); R = T.resolve(tn);
  eq('ih 선승 끝 · 고정은 진행 중', [R.matches.r1m0.state, R.matches.r1m0.win, R.matches.r2m0.state], ['done', 'r1m0a', 'live']);
  play(R, tn.res, 'r2m0', 'b', 1); R = T.resolve(tn);
  eq('ih 고정 2판 1:1 = 무승부', [R.matches.r2m0.state, R.matches.r2m0.win, R.matches.r2m0.how], ['done', null, 'draw']);
  eq('ih 개인 순위(승 → 승률 → 판)', R.standings.map(p => [p.k, p.g, p.w, p.l, p.rank]), [['a', 4, 3, 1, 1], ['b', 4, 3, 1, 2], ['c', 4, 1, 3, 3], ['d', 4, 1, 3, 4]]);
  eq('ih 우승 없음', R.champ, null);
  eq('BO_KO 7판', T.BO_KO(7), '7판 4선승');
  const H = T.ihHistory(tn);
  eq('ih 기록 = 뛴 판·짝', [H.last, H.played.a, H.pairs['a|b'], H.pairs['a|c'], H.pairs['c|d']], [2, 2, 1, 1, 1]);
  const H2 = { played: { a: 3, b: 1, c: 2, d: 0 }, satLast: k => k === 'c' }, seq = [0.1, 0.9, 0.5, 0.3, 0.7], rnd = () => seq.shift() || 0.5;
  eq('ih 판에 넣을 사람 = 꼭 넣기 → 지난 판 쉼 → 덜 뜀', T.ihPick({ keys: ['a', 'b', 'c', 'd', 'e'], need: 3, hist: H2, pin: ['a'], rnd }), { play: ['a', 'c', 'd'], bench: ['e', 'b'] });
  const c = T.ptCfg({ pcfg: { game: 'aram' } }), pts = Object.fromEntries('abcdefgh'.split('').map(k => [k, { t: 'GOLD', d: 2 }])), tms = [{ id: 'x', fixed: [] }, { id: 'y', fixed: [] }];
  const pairs = { 'a|b': 5, 'c|d': 5, 'e|f': 5, 'g|h': 5 };
  const RA = T.autoAssign({ teams: tms, free: 'abcdefgh'.split(''), pts, cfg: c, size: 4, pairs, pairW: 6, rnd: Math.random });
  const same = (k1, k2) => Object.values(RA.assign).some(L => L.some(x => x.k === k1) && L.some(x => x.k === k2));
  eq('같은 팀 반복 벌점 = 짝을 떼어 놓음', [same('a', 'b'), same('c', 'd'), same('e', 'f'), same('g', 'h'), RA.rep], [false, false, false, false, 0]); }
// 운영 보드 사본
{ const a = fs.readFileSync(path.join(__dirname, '..', 'tourney.js'), 'utf8').replace(/\r\n/g, '\n'), p = path.join(__dirname, '..', 'docs', 'admin', 'tourney.js');
  const b = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : null;
  eq('docs/admin/tourney.js = tourney.js', a === b, true); }
// 🎨 팀 색(main.js tnHue · 함수 글을 그대로 떼어) = 고른 색 → 시드 → 순서 · v0.1.337 팀 로고는 뺌
(async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const cut = (from, to) => { const i = src.indexOf(from), j = src.indexOf(to, i); if (i < 0 || j < 0) throw new Error('main.js에서 못 찾음: ' + from); return src.slice(i, j); };
  const { tnHue } = new Function(cut('const TN_HUES', 'function tnFetch(force)') + '; return { tnHue };')();
  const th = { teams: { a: { hue: 48 }, b: { seed: 2 }, c: {}, d: { hue: -30 }, e: { hue: 'x' } } };
  eq('팀 색 = 고른 색 → 시드 → 순서', [tnHue(th, 'a', 0), tnHue(th, 'b', 1), tnHue(th, 'c', 2), tnHue(th, 'd', 3), tnHue(th, 'e', 4)], [48, 352, 158, 330, 268]);
  console.log(`대회 계산 시험 ${ok + bad}건 · 통과 ${ok} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
