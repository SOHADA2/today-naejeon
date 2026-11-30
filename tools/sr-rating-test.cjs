// 🧪 v0.1.318 협곡 내전 등급 시험 — 리포 루트에서 `node tools/sr-rating-test.cjs` (서버·롤 없이 · 가짜 판)
//   ① rating.js srLadder: 가짜 10명(실력 0.30~0.75) × 60판 → 실력과 점수 상관 · 5분 미만 판 제외 · 주 포지션
//   ② 한 판 방향: 이기면 늘 오름 · 지면 늘 내려감 · 잘한 승리 > 못한 승리 · 잘하고 진 판은 덜 잃음 · 배수 0.75~1.25
//   ③ main.js srLiveExtra(게임 중 수집 → 선수 줄): 10·15분 스냅숏 · 오브젝트·포탑 관여(이름 대소문자·띄어쓰기·#태그 무시) · 다른 판이면 없음
//   ⚠️ 공식(SR_W·K·D)을 바꾸면 이걸 돌리고 · K를 다시 고를 땐 같은 가짜 판으로 시드 여러 개(상관·등급 바뀐 횟수)를 비교(notes v0.1.318)
const path = require('path'), ROOT = path.join(__dirname, '..');
const R = require(path.join(ROOT, 'rating.js'));
let ok = 0, bad = 0; const t = (n, c, v) => { if (c) ok++; else { bad++; console.log('❌', n, JSON.stringify(v)); } };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const POS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
// 10명 · 실력 0.3~0.75 · 주 포지션 = i % 5, 부 = (i+2) % 5
const people = Array.from({ length: 10 }, (_, i) => ({ key: 'p:' + i, skill: 0.3 + 0.05 * i, main: POS[i % 5], sub: POS[(i + 2) % 5] }));
const row = (p, team, pos, good) => ({ summonerName: p.key, teamId: team, pos, kills: Math.round(2 + 6 * good), deaths: Math.round(6 - 4 * good), assists: 6, damage: Math.round(10000 + 20000 * good), cs: pos === 'UTILITY' ? 30 : Math.round(120 + 120 * good), taken: 15000, mitig: 5000, vision: pos === 'UTILITY' ? Math.round(40 + 60 * good) : 20, healMates: pos === 'UTILITY' ? Math.round(3000 * good) : 0, cc: 10, l10: [Math.round(50 + 40 * good), 7], l15: [Math.round(80 + 60 * good), 10], obj: Math.round(3 * good), tw: Math.round(3 * good), dead: Math.round(200 - 150 * good) });
const games = [];
for (let g = 0; g < 60; g++) {
  const sh = people.slice().sort(() => rnd() - 0.5), A = sh.slice(0, 5), B = sh.slice(5);
  const assign = team => { const out = [], used = new Set(); for (const p of team) { const pos = !used.has(p.main) ? p.main : !used.has(p.sub) ? p.sub : POS.find(x => !used.has(x)); used.add(pos); out.push([p, pos]); } return out; };
  const a = assign(A), b = assign(B), sA = A.reduce((x, p) => x + p.skill, 0), sB = B.reduce((x, p) => x + p.skill, 0);
  const winA = rnd() < 1 / (1 + Math.exp(-(sA - sB) * 6));
  const all = [], mk = (L, team, win) => L.map(([p, pos]) => { const r = row(p, team, pos, Math.min(1, Math.max(0, p.skill + (win ? 0.1 : -0.1) + (rnd() - 0.5) * 0.2))); all.push(r); return { key: p.key, row: r }; });
  games.push({ ts: g + 1, sec: g === 3 ? 200 : 1800, winner: winA ? 'teamA' : 'teamB', teamA: mk(a, 100, winA), teamB: mk(b, 200, !winA), all });
}
const L = R.srLadder(games);
const order = people.map(p => [p.skill, L.get(p.key)]).sort((x, y) => x[0] - y[0]);
console.log('실력 → 전체 점수 · 화면(주 포지션) 등급');
for (const [s, x] of order) console.log(` 실력 ${s.toFixed(2)} → 전체 ${x.s} · 주 ${x.pos} ${x.ds}점 ${x.tier} · 부 ${x.pos2} ${x.posS[x.pos2] && x.posS[x.pos2].tier} · ${x.n}판 ${x.w}승`);
const corr = (() => { const a = order.map(o => o[0]), b = order.map(o => o[1].s), ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let n = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db); })();
t('실력과 점수 상관 0.7 이상', corr > 0.7, corr);
t('5분 미만 판 제외(판 수 합 = 59×10)', [...L.values()].reduce((x, v) => x + v.n, 0) === 590);
t('주 포지션 = 지정한 주 포지션', people.filter(p => L.get(p.key).pos === p.main).length >= 8, people.map(p => [p.main, L.get(p.key).pos]));
// 한 판 방향·배수 검사: 같은 판을 처음 한 번만
const one = (winA, perfGood) => { const g = JSON.parse(JSON.stringify(games[0])); g.winner = winA ? 'teamA' : 'teamB'; g.ts = 1;
  for (const m of g.teamA) Object.assign(m.row, perfGood ? { cs: 300, damage: 40000, kills: 10, deaths: 0, l10: [100, 8], l15: [160, 11], obj: 5, tw: 4, dead: 0 } : { cs: 50, damage: 3000, kills: 0, deaths: 10, l10: [20, 5], l15: [40, 7], obj: 0, tw: 0, dead: 400 });
  g.all = [...g.teamA.map(m => m.row), ...g.teamB.map(m => m.row)];
  const l = R.srLadder([g]); return g.teamA.map(m => l.get(m.key).last); };
const wg = one(true, true), wb = one(true, false), lg = one(false, true), lb = one(false, false);
t('이기면 늘 오름', wg.concat(wb).every(x => x.delta > 0), wb.map(x => x.delta));
t('지면 늘 내려감', lg.concat(lb).every(x => x.delta < 0), lg.map(x => x.delta));
t('잘한 승리 > 못한 승리', wg[0].delta > wb[0].delta, [wg[0].delta, wb[0].delta]);
t('잘하고 진 판 < 못하고 진 판(덜 잃음)', Math.abs(lg[0].delta) < Math.abs(lb[0].delta), [lg[0].delta, lb[0].delta]);
t('배수 0.75~1.25', [...wg, ...wb, ...lg, ...lb].every(x => x.mult >= 0.75 && x.mult <= 1.25));
// ③ 게임 중 수집
{
  const src = require('fs').readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const a = src.indexOf('const SR_OBJ'), b = src.indexOf('// ── 폴링 루프');
  const M = new Function('getJson', '_rawPlayers', src.slice(a, b).replace('let _srLive = null;', 'var _srLive = null;') + '\nreturn { set: v => { _srLive = v; }, srLiveExtra };')(() => null, []);
  M.set({ gameId: '123', snap: { 600: { '친구a': [72, 8], '상대b': [60, 7] }, 900: { '친구a': [110, 11] } },
    ev: [{ EventName: 'DragonKill', KillerName: '친구A', Assisters: ['친구 C'] }, { EventName: 'TurretKilled', KillerName: 'Minion_T100', Assisters: ['친구A', '상대B#KR1'] }, { EventName: 'BaronKill', KillerName: '상대B', Assisters: [] }] });
  const x = M.srLiveExtra('123');
  t('10·15분 스냅숏', x['친구a'].l10[0] === 72 && x['친구a'].l15[1] === 11, x['친구a']);
  t('오브젝트·포탑 관여', x['친구a'].obj === 1 && x['친구a'].tw === 1 && x['친구c'].obj === 1 && x['상대b'].obj === 1 && x['상대b'].tw === 1, x);
  t('다른 판이면 없음', M.srLiveExtra('999') === null);
}
console.log(`통과 ${ok} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
