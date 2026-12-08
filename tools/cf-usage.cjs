// 📊 중계(Cloudflare Worker) 요청 수 — 무료 하루 10만 번(UTC 0시 = 한국 오전 9시 초기화) 대비 확인 · 2026-12-08
// 사용: node tools/cf-usage.cjs [시작 날짜] [끝 날짜] [hour]   (날짜 = UTC · 기본 최근 30일 · hour = 시간별)
// 토큰 = 이 PC wrangler 로그인 파일(npx wrangler@3 login)에서 읽기만 · 화면·파일에 안 남김 · 숫자는 Cloudflare 표본 추정치(10 단위)
const fs = require('fs'), path = require('path');
const cfg = fs.readFileSync(path.join(process.env.APPDATA || path.join(process.env.HOME, '.config'), 'xdg.config/.wrangler/config/default.toml'), 'utf8');
const tok = (/oauth_token\s*=\s*"([^"]+)"/.exec(cfg) || [])[1]; if (!tok) { console.log('wrangler 로그인 먼저(cd worker && npx wrangler@3 login)'); process.exit(1); }
const H = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
const iso = d => d.toISOString().slice(0, 10), hour = process.argv[4] === 'hour';
(async () => {
  const acc = await (await fetch('https://api.cloudflare.com/client/v4/accounts', { headers: H })).json();
  if (!acc.success) { console.log('계정 읽기 실패(로그인 만료면 wrangler login 다시)', JSON.stringify(acc.errors)); return; }
  const since = process.argv[2] || iso(new Date(Date.now() - 30 * 864e5)), until = process.argv[3] || iso(new Date());
  const dim = hour ? 'datetimeHour' : 'date';
  const q = `query($a:String!,$s:Date!,$u:Date!){viewer{accounts(filter:{accountTag:$a}){workersInvocationsAdaptive(limit:10000,filter:{date_geq:$s,date_leq:$u,scriptName:"today-naejeon-clips"}){sum{requests errors} dimensions{${dim}}}}}}`;
  const r = await (await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: H, body: JSON.stringify({ query: q, variables: { a: acc.result[0].id, s: since, u: until } }) })).json();
  if (r.errors) { console.log('분석 오류', JSON.stringify(r.errors).slice(0, 300)); return; }
  const m = {}; for (const x of r.data.viewer.accounts[0].workersInvocationsAdaptive) { const k = x.dimensions[dim]; m[k] = m[k] || [0, 0]; m[k][0] += x.sum.requests; m[k][1] += x.sum.errors; }
  let max = 0; for (const k of Object.keys(m).sort()) { max = Math.max(max, m[k][0]); console.log(k, m[k][0], m[k][1] ? `(오류 ${m[k][1]})` : ''); }
  if (!hour) console.log(`가장 많은 날 ${max} · 무료 한도 100000의 ${(max / 1000).toFixed(1)}%`);
})();
