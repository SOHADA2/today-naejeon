// 🙈 v0.1.316 이미 쌓인 경기 기록에서 「앱 사용자가 아닌 사람」의 이름·계정 번호를 챔피언 이름으로 바꿈(개인정보 처리방침 제2조 ③)
//   앱은 v0.1.316부터 저장할 때 바꿈(main.js anonStats·anonCard) — 이 도구는 그 전에 쌓인 기록용
//   대상 = 기본 서버 today/days · today/c/{서버}/days + 서버마다 전용 DB(communities/{id}.db)의 today/c/{id}/days
//          matches·normals 기록의 stats(선수 줄) + potg(팟지 카드 · 숨은 영웅)
//   앱 사용자 = 기본 서버 today/accounts에 있는 계정 + 그 기록의 ids(팀을 짤 때 앱으로 들어온 사람) · 팀 명단(teamA·teamB·관전)·우리 팀(us) 이름
//   사용: node tools/anon-records.cjs          → 미리 보기(바꿀 것만 세어 보여 줌 · 아무것도 안 씀)
//         node tools/anon-records.cjs --yes    → 백업 파일(문서\today-naejeon-backup) 먼저 쓰고 기록마다 stats·potg 칸만 PUT
//   준비 = firebase login(관리자 · gapi.cjs와 같음) · ⚠️ 관리자 권한이라 규칙을 무시함
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const BASE = { db: 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app', proj: 'today-naejeon-sohada' };
const YES = process.argv.includes('--yes');
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();

function cliApi() {
  const roots = [process.env.FIREBASE_TOOLS_DIR, (() => { try { return path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'firebase-tools'); } catch (_) { return null; } })()].filter(Boolean);
  for (const r of roots) { try { return require(path.join(r, 'lib', 'api.js')); } catch (_) {} }
  throw new Error('firebase-tools를 못 찾음 — npm i -g firebase-tools 후 firebase login');
}
let TOKEN = null;
async function token() {
  if (TOKEN) return TOKEN;
  const cfg = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE || process.env.HOME, '.config/configstore/firebase-tools.json'), 'utf8'));
  const rt = cfg.tokens && cfg.tokens.refresh_token; if (!rt) throw new Error('firebase login 필요');
  const api = cliApi();
  const t = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: api.clientId(), client_secret: api.clientSecret(), refresh_token: rt, grant_type: 'refresh_token' }) })).json();
  if (!t.access_token) throw new Error('토큰 실패');
  return (TOKEN = t.access_token);
}
async function req(S, m, p, body) {
  const r = await fetch(`${S.db}/${p}.json`, { method: m, headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json', 'X-Goog-User-Project': S.proj }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${m} ${p} → ${r.status} ${(await r.text()).slice(0, 120)}`);
  return r.json();
}

// main.js anonStats·anonCard와 같은 규칙(⚠️ 둘 중 하나를 고치면 같이)
function anonStats(list, keep) {
  let n = 0;
  const out = list.map(p => {
    if (!p || p.anon) return p;
    if ((p.puuid && keep.ids.has(p.puuid)) || keep.names.has(norm(p.summonerName))) return p;   // 팀 명단·우리 팀에 이름이 있는 사람(예전 「손님」 포함)은 명단과 어긋나지 않게 그대로
    n++; return Object.assign({}, p, { summonerName: p.championName || '?', puuid: null, anon: 1 });
  });
  return { out, n };
}
function anonCard(card, okNames) {
  const ok = new Set([...okNames].map(norm)), swap = [];
  const fix = (o, key) => { if (!o || typeof o[key] !== 'string' || !o[key] || ok.has(norm(o[key]))) return; const to = o.champ || '?'; if (to === o[key]) return; swap.push([o[key], to]); o[key] = to; };
  const walk = c => { if (!c) return; for (const k of c.kills || []) fix(k, 'victim'); for (const a of c.alts || []) fix(a, 'name'); for (const h of c.hits || []) fix(h, 'name'); for (const a of c.assists || []) fix(a, 'name'); if (c.ally) fix(c.ally, 'name'); };
  walk(card); walk(card.hero);
  const sw = t => swap.reduce((x, [a, b]) => x.split(a).join(b), String(t));
  if (swap.length) { if (Array.isArray(card.tags)) card.tags = card.tags.map(sw); if (card.hero && Array.isArray(card.hero.tags)) card.hero.tags = card.hero.tags.map(sw); }
  return swap.length;
}

(async () => {
  const accounts = new Set(Object.keys((await req(BASE, 'GET', 'today/accounts', undefined).catch(() => ({}))) || {}));
  // 서버 목록 = 기본 칸 today + 기본 DB의 today/c/{id} + 전용 DB가 있는 서버
  const comms = (await req(BASE, 'GET', 'today/communities').catch(() => null)) || {};
  const targets = [{ S: BASE, root: 'today', label: '기본 서버' }];
  for (const [id, c] of Object.entries(comms)) {
    const db = c && c.db && c.db.url && c.db.proj ? { db: String(c.db.url).replace(/\/+$/, ''), proj: c.db.proj } : BASE;
    targets.push({ S: db, root: `today/c/${id}`, label: `${(c && c.name) || id} 서버${db === BASE ? '' : ' (전용 DB)'}` });
  }
  console.log(`앱 사용자 계정 ${accounts.size}개 · 볼 곳 ${targets.length}곳${YES ? ' · ⚠️ 실제로 바꿈' : ' · 미리 보기(아무것도 안 씀)'}`);
  const backup = {}, plan = [];
  let recN = 0, rowN = 0, cardN = 0;
  for (const T of targets) {
    const days = (await req(T.S, 'GET', `${T.root}/days`).catch(() => null)) || {};
    let tRec = 0, tRow = 0, tCard = 0, seen = 0;
    for (const [day, d] of Object.entries(days)) for (const kind of ['matches', 'normals']) for (const [gid, m] of Object.entries((d && d[kind]) || {})) {
      if (!m || typeof m !== 'object') continue; seen++;
      const okNames = new Set([].concat(m.teamA || [], m.teamB || [], m.spectators || [], m.us || []).map(norm));
      const keep = { ids: new Set([...accounts, ...Object.values(m.ids || {})]), names: okNames };
      const st = Array.isArray(m.stats) ? anonStats(m.stats, keep) : { out: null, n: 0 };
      const card = m.potg && typeof m.potg === 'object' ? JSON.parse(JSON.stringify(m.potg)) : null;
      const cn = card ? anonCard(card, okNames) : 0;
      if (!st.n && !cn) continue;
      const p = `${T.root}/days/${day}/${kind}/${gid}`;
      tRec++; tRow += st.n; tCard += cn;
      backup[`${T.S.proj}|${p}`] = { stats: m.stats || null, potg: m.potg || null };
      plan.push({ S: T.S, p, stats: st.n ? st.out : null, potg: cn ? card : null, day, kind, n: st.n, cn });
    }
    console.log(`· ${T.label} (${T.root}) — 기록 ${seen}개 중 바꿀 기록 ${tRec}개 · 선수 줄 ${tRow}명 · 팟지 이름 ${tCard}곳`);
    recN += tRec; rowN += tRow; cardN += tCard;
  }
  console.log(`합계 = 기록 ${recN}개 · 선수 줄 ${rowN}명 · 팟지 이름 ${cardN}곳`);
  for (const x of plan.slice(0, 8)) console.log(`  예) ${x.day} ${x.kind === 'matches' ? '내전' : '일반'} — 선수 ${x.n}명 · 팟지 ${x.cn}곳`);
  if (!YES || !plan.length) return;
  const dir = path.join(process.env.USERPROFILE || '.', 'Documents', 'today-naejeon-backup');
  fs.mkdirSync(dir, { recursive: true });
  const bf = path.join(dir, `anon-records-before-${new Date().toISOString().slice(0, 10)}.json`);
  fs.writeFileSync(bf, JSON.stringify(backup));
  console.log('백업 = ' + bf);
  let done = 0;
  for (const x of plan) {
    if (x.stats) await req(x.S, 'PUT', `${x.p}/stats`, x.stats);
    if (x.potg) await req(x.S, 'PUT', `${x.p}/potg`, x.potg);
    done++;
  }
  console.log(`바꿈 ${done}/${plan.length}개 기록`);
})().catch(e => { console.log('오류', e.message); process.exit(1); });
