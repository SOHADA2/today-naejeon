// 🧪 v0.1.316 앱 사용자 아닌 사람 이름 바꾸기(main.js anonStats·anonCard) 시험 — 리포 루트에서 `node tools/anon-test.cjs` (서버 없이)
//   ⚠️ tools/anon-records.cjs(이미 쌓인 기록용)도 같은 규칙 — 둘 중 하나를 고치면 같이
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'main.js'), 'utf8');
const a = src.indexOf('function anonStats('), b = src.indexOf('// ── 🎮 같이 한 일반 판(v0.1.48)');
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
const { anonStats, anonCard } = new Function('norm', src.slice(a, b) + '\nreturn { anonStats, anonCard };')(norm);
let ok = 0, bad = 0; const t = (n, c) => { if (c) ok++; else { bad++; console.log('FAIL', n); } };
const S = [{ summonerName: '나', puuid: 'P1', championName: '이즈리얼' }, { summonerName: '모르는사람', puuid: 'X9', championName: '쉔', kills: 3 }];
const r = anonStats(S, new Set(['P1']));
t('앱 사용자 그대로', r[0] === S[0]);
t('모르는 사람 = 챔피언', r[1].summonerName === '쉔' && r[1].puuid === null && r[1].anon === 1 && r[1].kills === 3);
t('원본 안 바뀜', S[1].summonerName === '모르는사람');
const card = { name: '나', tags: ['트리플킬'], kills: [{ victim: '모르는사람', champ: '쉔' }, { victim: '친구', champ: '럭스' }], alts: [{ name: '상대A', champ: '가렌' }],
  hero: { name: '친구', tags: ['아군 모르는사람 체력 12% → 45%'], ally: { name: '모르는사람', champ: '쉔' }, hits: [{ name: '상대B', champ: '애쉬' }], assists: null } };
anonCard(card, ['나', '친구']);
t('잡힌 상대', card.kills[0].victim === '쉔' && card.kills[1].victim === '친구');
t('예측 후보', card.alts[0].name === '가렌');
t('위기의 아군', card.hero.ally.name === '쉔' && card.hero.tags[0] === '아군 쉔 체력 12% → 45%');
t('맞은 적', card.hero.hits[0].name === '애쉬');
t('주인공 그대로', card.name === '나' && card.hero.name === '친구');
t('카드 없음', anonCard(null, []) === null);
console.log(`통과 ${ok} · 실패 ${bad}`); process.exit(bad ? 1 : 0);
