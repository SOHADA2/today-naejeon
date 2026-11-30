// 📉 v0.1.320 증강 가이드 기본본 만들기 — 설치 파일에 넣는 assets/augguide-base.json = {g: 챔피언별 가이드, rk: 그때 최근 고친 키, at}
//   앱은 이 파일(또는 PC에 저장한 사본)에서 시작해 augGuide/recent의 rk보다 새 키만 보고 바뀐 챔피언만 받음
//   쓰는 법: node tools/augguide-snapshot.cjs   (익명 로그인 · 어느 PC에서나) → assets/augguide-base.json 커밋
//   언제: 가이드를 크게 고친 뒤 · 버전 올리기 전에 가끔(오래된 기본본이어도 앱이 알아서 따라잡음 = 처음 한 번 통째로 받을 뿐)
//   ⚠️ 관리자 도구로 champs를 통째로 바꿀 땐 recent에 {champ: '*', at, by, sum} 한 칸을 같이 넣을 것 → 모든 앱이 한 번 통째로 다시 받음
const fs = require('fs'), path = require('path'), fb = require('./fb-lib.cjs');
(async () => {
  const tok = await fb.token();
  const g = await (await fetch(`${fb.DB}/augGuide/champs.json?auth=${tok}`)).json();
  const q = encodeURIComponent('"$key"');
  const last = await (await fetch(`${fb.DB}/augGuide/recent.json?orderBy=${q}&limitToLast=1&auth=${tok}`)).json();
  if (!g || typeof g !== 'object' || g.error) throw new Error('가이드 읽기 실패 ' + JSON.stringify(g).slice(0, 200));
  const rk = last && typeof last === 'object' && !last.error ? (Object.keys(last).sort().pop() || '') : '';
  const out = path.join(__dirname, '..', 'assets', 'augguide-base.json');
  fs.writeFileSync(out, JSON.stringify({ g, rk, at: Date.now() }));
  console.log('저장', out, '· 챔피언', Object.keys(g).length, '· rk', rk, '·', (fs.statSync(out).size / 1024).toFixed(1) + 'KB');
})().catch(e => { console.log('실패', e.message); process.exit(1); });
