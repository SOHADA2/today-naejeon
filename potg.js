// ── 🎬 팟지(PLAY OF THE GAME) — v0.1.30 ─────────────────────────────────────
// 오버워치 「팟지」처럼 판이 끝나면 최고의 장면 하나를 모두가 롤 클라 가운데 창에서 같이 봄.
//  ① 수집(모든 앱, 게임 중): 롤 라이브 클라이언트(2999) 사건 기록(킬·멀티킬·에이스·오브젝트) + **내 체력**(1초마다, 내 것만 보임)
//     → 게임 끝나면 today/potg/raw/{day}/{gameId}/{이름키} 로 올림(모두 앱을 켜니 10명 체력이 다 모임)
//  ② 고르기(방장 앱): 몰아친 킬(10초 안) · 솔로킬 · 에이스 · 퍼블 · 오브젝트 스틸 · 낮은 체력으로 점수 → session.potg
//     ⚠️ 딜량은 게임 중엔 롤이 안 알려줌 → 장면 고르기엔 못 씀(판 전체 딜량은 정산 기록에 있음)
//  ③ 영상(선택): today/clips/{day}/{gameId} = 512KB 조각(base64) — 리플레이 녹화가 붙으면 방장이 올림(지금은 개발용 TN_FAKE_CLIP만)
//  ④ 정리: today/clips·today/potg/raw 는 **3일**(오늘·어제·그제, v0.1.31) — 앱이 켜질 때·30분마다 그보다 오래된 날을 지움. 각자 「내 컴퓨터에 저장」으로 소장
const https = require('https');
const fs = require('fs');
const path = require('path');

const CHUNK = 512 * 1024;        // 영상 조각 크기(base64 전) — Firebase 한 번 쓰기 부담 줄이기
const KEEP_DAYS = 3;             // 영상·수집 보관 일수(오늘 포함 · 하루 = 새벽 6시 기준)
const MULTI_GAP = 10;            // 이 초 안에 이어진 킬 = 한 장면(롤 멀티킬 기준과 같음)
const KEEP_EVENTS = ['ChampionKill', 'Multikill', 'Ace', 'FirstBlood', 'DragonKill', 'BaronKill', 'HeraldKill', 'HordeKill', 'InhibKilled', 'TurretKilled', 'GameEnd'];
const MULTI_LABEL = ['', '킬', '더블킬', '트리플킬', '쿼드라킬', '펜타킬'];
const MULTI_BONUS = [0, 0, 80, 200, 400, 700];
// 🗳️ 2026-12-04 명장면 기준 더하기(사장님 「추가하는 느낌으로」) — 그웬 판 실측: 1분 골드 변화 1위(27~28분 +3,134) = 결승 한타 · 2위(11~12분 +2,700) = 4킬 + 드래곤
const SHUT_MIN = 3;              // 셧다운 = 죽기 전까지 이어 온 킬이 이만큼 이상인 사람을 잡음(롤 현상금 금액은 타임라인에 없어 연속 킬로 어림)
const GOLD_SWING = 1500;         // 그 장면이 낀 1분 동안 그 팀 쪽으로 이만큼 넘게 벌어지면 「골드 급변」
const GOLD_BACK = 1500;          // 이만큼 넘게 뒤지던 팀이 그 장면 뒤 앞서면 「역전」
// opt.gold = [분마다 블루(100) − 레드(200) 골드 차] (롤 전적 타임라인 · main tlInfo) → {score, tags} 또는 null
function goldAt(opt, tm, t0, t1) {
  const G = opt && Array.isArray(opt.gold) && opt.gold.length > 2 ? opt.gold : null;
  if (!G || (tm !== 100 && tm !== 200)) return null;
  const sg = tm === 100 ? 1 : -1, at = m => G[Math.max(0, Math.min(G.length - 1, m))];
  const m0 = Math.floor(t0 / 60), m1 = Math.min(G.length - 1, Math.floor(t1 / 60) + 1);
  if (!(m1 > m0)) return null;
  const before = at(m0) * sg, after = at(m1) * sg, swing = after - before;
  let score = 0; const tags = [];
  if (before <= -GOLD_BACK && after > 0) { score += 150; tags.push('역전'); }
  if (swing >= GOLD_SWING) { score += Math.min(150, Math.round(swing / 20)); tags.push(`골드 +${Math.round(swing).toLocaleString('en-US')}`); }
  return score ? { score, tags } : null;
}

module.exports = function makePotg(d) {
  // d = { T, FIREBASE_DB, fbSet, fbDelete, getJson, dayKey, normName, userData, getPlayers, log }
  const norm = s => String(s || '').split('#')[0].replace(/\s+/g, '').toLowerCase();
  const fbKey = s => d.normName(String(s || '').split('#')[0]).replace(/\s+/g, '_').replace(/[.#$\[\]\/]/g, '_') || 'unknown';
  const log = m => { try { d.log('[potg] ' + m); } catch (_) {} };

  // 라이브 클라이언트(게임 중에만 열림·자체서명 인증서)
  const live = p => new Promise(resolve => {
    const req = https.get({ host: '127.0.0.1', port: 2999, path: p, rejectUnauthorized: false, timeout: 1500 }, res => {
      let s = ''; res.setEncoding('utf8'); res.on('data', c => s += c); res.on('end', () => { try { resolve(JSON.parse(s)); } catch (_) { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); });
  });
  const nameOf = a => String((a && (a.riotIdGameName || (typeof a.riotId === 'string' ? a.riotId.split('#')[0] : '') || a.summonerName)) || '').trim();

  // ── ① 수집 ───────────────────────────────────────────────────────────────
  let col = null;   // { gameId, me, hp:[[t,pct]], events, players, timers }
  let lastFinal = null;   // 📇 v0.1.238 {gameId, lvl, ad, ap, hp, armor, mr, as, crit, skin} — 이 PC 사람의 게임 끝 능력치(서버에 안 올림)
  function startCollect(gameId) {
    if (col) return;
    col = { gameId: gameId || null, me: '', hp: [], ms: [], events: [], players: [], lastHpAt: -99, busy: false };
    const hpTick = async () => {
      if (!col || col.busy) return; col.busy = true;
      try {
        const [a, g] = await Promise.all([live('/liveclientdata/activeplayer'), live('/liveclientdata/gamestats')]);
        if (col && a && g && typeof g.gameTime === 'number') {
          if (!col.me) col.me = nameOf(a);
          const cs = a.championStats || {}; col.fin = { cs, lvl: a.level || 0 };   // 📇 v0.1.238 마지막 능력치(게임 끝 순간 = 「내 판」 카드)
          const pct = cs.maxHealth > 0 ? Math.max(0, Math.round(cs.currentHealth / cs.maxHealth * 100)) : null;
          const t = Math.round(g.gameTime * 2) / 2, last = col.hp[col.hp.length - 1];
          if (pct != null && (!last || Math.abs(last[1] - pct) >= 2 || t - col.lastHpAt >= 5)) { col.hp.push([t, pct]); col.lastHpAt = t; }   // 바뀔 때만(용량)
          const sp = Math.round(cs.moveSpeed || 0), lm = col.ms[col.ms.length - 1];   // 🐢 이동 속도(v0.1.44) — 여러 명이 한꺼번에 느려지면 광역 둔화 신호
          if (sp > 0 && (!lm || Math.abs(lm[1] - sp) / lm[1] >= 0.15)) col.ms.push([t, sp]);
        }
      } finally { if (col) col.busy = false; }
    };
    const evTick = async () => {
      const e = await live('/liveclientdata/eventdata');
      if (col && e && Array.isArray(e.Events)) col.events = e.Events;
      const pl = d.getPlayers(); if (col && pl && pl.length) col.players = pl;
    };
    col.t1 = setInterval(hpTick, 1000); col.t2 = setInterval(evTick, 3000); evTick();
    log(`수집 시작 (게임 ${gameId || '?'})`);
  }
  async function stopCollect(gameId) {
    if (!col) return;
    const c = col; col = null; clearInterval(c.t1); clearInterval(c.t2);
    const gid = gameId || c.gameId;
    if (c.fin && gid) { const s = c.fin.cs || {}, mine = (c.players || []).find(x => x && c.me && norm(x.name) === norm(c.me));
      lastFinal = { gameId: String(gid), at: Date.now(), lvl: c.fin.lvl, ad: Math.round(s.attackDamage || 0), ap: Math.round(s.abilityPower || 0), hp: Math.round(s.maxHealth || 0), armor: Math.round(s.armor || 0), mr: Math.round(s.magicResist || 0), as: +(s.attackSpeed || 0).toFixed(2), crit: Math.round((s.critChance || 0) * 100), skin: mine && mine.skin != null ? mine.skin : null }; }
    if (!gid || !c.me || (!c.events.length && !c.hp.length)) { log('올릴 수집 없음'); return; }
    const events = c.events.filter(e => KEEP_EVENTS.includes(e.EventName)).map(e => {
      const o = { n: e.EventName, t: Math.round((e.EventTime || 0) * 10) / 10 };
      if (e.KillerName) o.k = String(e.KillerName); if (e.VictimName) o.v = String(e.VictimName);
      if (Array.isArray(e.Assisters) && e.Assisters.length) o.a = e.Assisters.map(String);
      if (e.KillStreak) o.s = e.KillStreak; if (e.Acer) o.k = String(e.Acer); if (e.AcingTeam) o.team = e.AcingTeam;
      if (e.Recipient) o.k = String(e.Recipient); if (e.Stolen === 'True' || e.Stolen === true) o.stolen = 1; if (e.DragonType) o.dt = e.DragonType;
      if (e.TurretKilled) o.w = String(e.TurretKilled).slice(0, 40); if (e.InhibKilled) o.w = String(e.InhibKilled).slice(0, 40);   // ⚔️ 어느 건물인지(Turret_T1_… = 1팀 쪽 건물) · 한타 뒤 결과 표시용
      return o;
    });
    const rec = { name: c.me, at: Date.now(), events, hp: c.hp, ms: c.ms, players: c.players.map(p => ({ name: p.name, champ: p.champ, teamId: p.teamId, skin: p.skin == null ? null : p.skin })) };
    const r = await d.fbSet(`${d.T}/potg/raw/${d.dayKey()}/${gid}/${fbKey(c.me)}`, rec);
    log(`수집 올림 ${r.ok ? '✅' : '❌'} 사건 ${events.length} · 체력 ${c.hp.length}`);
  }

  // ── ② 고르기(방장) ────────────────────────────────────────────────────────
  // raws = {이름키: rec} · s = session · eog = 정산 선수 목록(챔피언 id)
  // opt.only = 이 이름들만 주인공 후보(🎮 같이 한 일반 판 = 우리 팀만 · 상대는 모르는 사람)
  // 🙈 v0.1.122: 이름 숨기기 PC의 기록 바로잡기(사장님: 킬 캐치가 어떨 땐 안 맞음 — 실측 8445563287: 상대 「별이냥z」가 「쉔」으로 기록돼 챔피언 번호도 없고 연출 카메라가 「쉔 못 찾음」)
  //   롤 설정 「다른 사람 이름 숨기기」를 켠 PC의 라이브 클라이언트는 다른 사람 이름을 챔피언 이름으로 줌 → 사건이 제일 많은 PC가 그 PC면 킬 기록 이름이 전부 챔피언 이름
  //   → 같은 판 다른 PC 선수 목록에서 그 챔피언을 한 사람의 실제 이름으로 바꿈(킬러·상대·어시·선수 목록) · 실제 이름이 아무도 없으면 그대로
  //   ⚠️ 실측: 숨긴 건 「그 상대 본인」 설정이라 모든 PC 기록에 챔피언 이름으로 들어옴 → 정산(eog: summonerName + championName)으로 실제 이름을 찾음
  //   ⚖️ v0.1.254 라이엇 정책(「cannot identify or analyze players who are deliberately hidden by the game」) → **우리 앱 사람만** 바로잡음:
  //   known = 이 판 우리 앱 사람(내전 = 팀 명단 · 일반 판 = opt.only 우리 팀) — 본인이 앱에 로그인해 들어온 사람이라 숨긴 이름을 「찾아내는」 게 아님
  //   모르는 사람(일반 판 상대 등)이 이름을 숨겼으면 게임처럼 챔피언 이름 그대로 · 카메라는 champId가 챔피언 이름으로 번호를 찾아 영문 이름으로 따라감
  function nameFixer(list, eog, known) {
    const real = {}, realNames = new Set(), ok = n => !!known && known.has(norm(String(n).split('#')[0]));
    for (const r of list) for (const p of r.players || []) if (p && p.name && p.champ && norm(p.name) !== norm(p.champ) && ok(p.name)) { real[norm(p.champ)] = p.name; realNames.add(norm(p.name)); }
    for (const p of eog || []) if (p && p.summonerName && p.championName && norm(p.summonerName) !== norm(p.championName) && ok(p.summonerName)) { real[norm(p.championName)] = p.summonerName; realNames.add(norm(p.summonerName)); }
    return n => { if (n == null) return n; const b = norm(String(n).split('#')[0]); return !realNames.has(b) && real[b] ? real[b] : n; };
  }
  const knownOf = (s, opt) => new Set([...((s && s.teamA) || []), ...((s && s.teamB) || []), ...((opt && opt.only) || [])].map(x => norm(String(x).split('#')[0])));
  // 챔피언 번호 = 이름(정산) → 없으면 챔피언 이름 그대로인 사람(이름 숨김)의 정산 챔피언 이름으로
  const champIdOf = eog => n => { const p = (eog || []).find(x => norm(x.summonerName) === norm(n)) || (eog || []).find(x => x.championName && norm(x.championName) === norm(String(n).split('#')[0])); return p ? p.championId : null; };
  function fixedPlayers(list, fix) { const players = {}; for (const r of list) for (const p of r.players || []) if (p && p.name) { const n = fix(p.name); if (!players[norm(n)] || norm(p.name) !== norm(p.champ)) players[norm(n)] = Object.assign({}, p, { name: n }); } return players; }
  const fixedEvents = (src, fix) => (src.events || []).map(e => Object.assign({}, e, { k: fix(e.k), v: fix(e.v), a: Array.isArray(e.a) ? e.a.map(fix) : e.a })).sort((a, b) => a.t - b.t);
  function pickPotg(raws, s, eog, opt) {
    const list = Object.values(raws || {}).filter(Boolean);
    if (!list.length) return null;
    const src = list.slice().sort((a, b) => (b.events || []).length - (a.events || []).length)[0];   // 사건이 제일 많이 남은 PC(모두 같은 사건)
    const fix = nameFixer(list, eog, knownOf(s, opt)), players = fixedPlayers(list, fix);   // 🙈 우리 앱 사람만(v0.1.254)
    const hpOf = {}; for (const r of list) hpOf[norm(r.name)] = r.hp || [];
    const isPlayer = n => !!players[norm(n)];
    const ev = fixedEvents(src, fix);
    const kills = ev.filter(e => e.n === 'ChampionKill' && isPlayer(e.k) && isPlayer(e.v));
    const champId = champIdOf(eog);
    const teamOfName = n => (s.teamA || []).some(x => norm(x) === norm(n)) ? 'teamA' : (s.teamB || []).some(x => norm(x) === norm(n)) ? 'teamB' : null;
    const minHp = (n, t0, t1) => { const h = hpOf[norm(n)]; if (!h || !h.length) return null; let m = null, prev = null;
      for (const [t, p] of h) { if (t <= t0 && (!prev || t > prev[0])) prev = [t, p]; if (t >= t0 && t <= t1) m = m == null ? p : Math.min(m, p); }
      if (prev) m = m == null ? prev[1] : Math.min(m, prev[1]); return m; };
    const cands = [];
    const byKiller = {};
    for (const k of kills) (byKiller[norm(k.k)] = byKiller[norm(k.k)] || []).push(k);
    for (const ks of Object.values(byKiller)) {
      let cur = [];
      const flush = () => { if (cur.length) cands.push({ kind: 'kills', killer: cur[0].k, ks: cur }); cur = []; };
      for (const k of ks) { if (cur.length && k.t - cur[cur.length - 1].t > MULTI_GAP) flush(); cur.push(k); }
      flush();
    }
    // 🐉 v0.1.325 오브젝트 스틸은 팟지와 안 다툼(사장님: 숨은 영웅처럼 따로) → pickHero가 숨은 영웅 자리로
    const only = opt && opt.only ? new Set(opt.only.map(norm)) : null;
    if (only) for (let i = cands.length - 1; i >= 0; i--) if (!only.has(norm(cands[i].killer))) cands.splice(i, 1);
    if (opt && opt.minKills) for (let i = cands.length - 1; i >= 0; i--) if (cands[i].ks.length < opt.minKills) cands.splice(i, 1);   // ⚔️ 협곡 = 개인 팟지는 쿼드라킬 이상(2026-12-02 사장님)
    if (!cands.length) return null;
    const fb = ev.find(e => e.n === 'FirstBlood');
    // 🗳️ 2026-12-04 명장면 기준 더하기(사장님: 골드가 갑자기 크게 벌어진 순간·첫 솔로킬 등) — 셧다운(연속 킬 끊음) · 첫 솔로킬 · 혼자 여러 킬 · 골드 급변·역전(opt.gold = 롤 전적 타임라인 1분 골드 차)
    { const st = {}; for (const k of ev) { if (k.n !== 'ChampionKill') continue; const sv = st[norm(k.v)] || 0; if (sv >= SHUT_MIN) k.shut = sv; st[norm(k.v)] = 0; st[norm(k.k)] = (st[norm(k.k)] || 0) + 1; } }
    const firstSolo = kills.find(k => !k.a || !k.a.length);
    const tmOf = n => (players[norm(n)] || {}).teamId || null;
    // 💥 딜량(v0.1.45) — 게임 중엔 순간 딜량을 롤이 안 알려줘서 판 전체 딜량(정산)으로: 1위 +50 · 2위의 1.4배+면 +100 · 2위 +20 (킬 장면끼리 비슷할 때 딜러 쪽으로)
    const dmgs = (eog || []).filter(x => x && x.damage > 0).sort((a, b) => b.damage - a.damage);
    const dmgBonus = n => { const i = dmgs.findIndex(x => norm(x.summonerName) === norm(n)); if (i < 0 || i > 1) return null;
      const ratio = i === 0 && dmgs[1] ? dmgs[0].damage / dmgs[1].damage : 0;
      return { score: i === 1 ? 20 : ratio >= 1.4 ? 100 : 50, tag: i === 0 ? `딜량 1위 ${Math.round(dmgs[0].damage).toLocaleString('en-US')}` : null }; };
    for (const c of cands) {
      const n = Math.min(5, c.ks.length), t0 = c.ks.length ? c.ks[0].t : c.obj.t, t1 = c.ks.length ? c.ks[c.ks.length - 1].t : c.obj.t;
      let score = 100 * n + MULTI_BONUS[n]; const tags = [];
      const solo = c.ks.filter(k => !k.a || !k.a.length).length;
      if (solo) { score += 30 * solo; if (n === 1) tags.push('솔로킬'); }
      if (ev.some(e => e.n === 'Ace' && norm(e.k) === norm(c.killer) && e.t >= t0 && e.t <= t1 + 3)) { score += 120; tags.push('에이스'); }
      if (fb && c.ks.some(k => Math.abs(k.t - fb.t) < 1.5)) { score += 40; tags.push('퍼스트 블러드'); }
      {   // 🗺️ v0.1.324 협곡: 오브젝트 → 한타(사장님 그웬 판: 바론 26:39 → 27:23 4킬) = 같은 팀이 오브젝트를 잡기 30초 전~잡고 45초 안의 교전 +60
        const tm = (players[norm(c.killer)] || {}).teamId;
        const ob = tm && ev.find(e => /^(DragonKill|BaronKill|HeraldKill)$/.test(e.n) && e !== c.obj && (players[norm(e.k)] || {}).teamId === tm && t0 >= e.t - 30 && t0 <= e.t + 45);
        if (ob && c.kind !== 'steal') { score += 60; tags.push(({ BaronKill: '바론', DragonKill: '드래곤', HeraldKill: '전령' })[ob.n] + ' 한타'); }   // 🗺️ v0.1.327 아타칸은 2026 시즌 1(26.1)에 협곡에서 삭제됨(사장님 지적 · 라이엇 2026 시즌 1 게임플레이 미리보기) — 지금 오브젝트 = 공허 유충·전령·드래곤·바론
      }
      if (c.kind === 'steal') { const big = /Baron/.test(c.obj.n); score += big ? 350 : 250; tags.unshift(({ BaronKill: '바론', DragonKill: '드래곤', HeraldKill: '전령', HordeKill: '공허 유충' })[c.obj.n] + ' 스틸'); }
      if (n >= 2 && solo === n) { score += 30; tags.push(`혼자 ${n}킬`); }
      if (firstSolo && c.ks.includes(firstSolo) && !(fb && Math.abs(firstSolo.t - fb.t) < 1.5)) { score += 40; tags.push('첫 솔로킬'); }
      { const sh = Math.max(0, ...c.ks.map(k => k.shut || 0)); if (sh) { score += 25 + 15 * Math.min(8, sh); tags.push(`셧다운 · ${sh}연속 킬 끊음`); } }
      { const g = goldAt(opt, tmOf(c.killer), t0, t1); if (g) { score += g.score; tags.push(...g.tags); } }
      const hp = minHp(c.killer, t0 - 2, t1 + 0.5);
      if (hp != null && hp <= 40) { score += hp <= 10 ? 220 : hp <= 25 ? 120 : 40; tags.push(`체력 ${hp}%`); }
      const db = dmgBonus(c.killer); if (db) { score += db.score; if (db.tag) tags.push(db.tag); }
      score += Math.min(60, t1 / 30);   // 같은 점수면 승부처(뒤쪽)
      Object.assign(c, { n, t0, t1, score, tags, hp });
    }
    cands.sort((a, b) => b.score - a.score);
    const labelOf = c => c.kind === 'steal' ? c.tags[0] : (c.n === 1 && c.tags.includes('솔로킬') ? '솔로킬' : c.n === 1 && c.tags.some(t => /^셧다운/.test(t)) ? '셧다운' : MULTI_LABEL[c.n]);   // 🗳️ 한 킬짜리 셧다운 = 「셧다운」
    const nameOf = k => (s.teamA || []).concat(s.teamB || []).find(x => norm(x) === norm(k)) || String(k).split('#')[0];
    const build = (c, alts) => {
      const p = players[norm(c.killer)] || {}, label = labelOf(c), name = nameOf(c.killer);
      // ⚰️ v0.1.123: 주인공이 빌드업 구간(킬 5초 전 + 소개 2초) 동안 죽어 있었으면 부활 뒤부터(사장님: 아크샨이 죽은 상태로 시작 — 8445563287: 332.4 사망 → 354 부활인데
      //   영상은 351부터라 쓰러진 장면 → 부활 순간 카메라가 본진으로 튀었다 돌아옴) · 부활 = 그 사람 체력 기록에서 사망 뒤 처음 0 초과(앱 켠 사람만 · 기록 없으면 그대로)
      //   clipFrom ≥ 부활 + 2.3(연출 카메라 소개가 clipFrom − 2부터라 부활 0.3초 뒤부터 찍힘) · 단 첫 킬 1.5초 전보다 늦추진 않음
      let clipFrom = Math.max(0, Math.floor(c.t0 - 5));
      {
        const d = ev.filter(e => e.n === 'ChampionKill' && norm(e.v) === norm(c.killer) && e.t < c.t0).pop();
        const back = d && (hpOf[norm(c.killer)] || []).find(([t, hpv]) => t > d.t && hpv > 0);
        if (back && back[0] + 2.3 > clipFrom) clipFrom = Math.min(Math.floor(c.t0 - 1.5), Math.ceil(back[0] + 2.3));
      }
      return {
        name, champ: p.champ || '', championId: champId(c.killer), team: teamOfName(c.killer), skin: p.skin == null ? null : p.skin,
        label, tags: c.tags.filter(t => t !== label).map(t => label === '셧다운' && /^셧다운 · /.test(t) ? t.slice(6) : t), score: Math.round(c.score),
        t0: c.t0, t1: c.t1, clipFrom, clipTo: Math.ceil(c.t1 + 2),   // 팟지 공식: 킬 5초 전부터(빌드업) · 끝은 마지막 킬 +2초(2026-11-01: +3초는 정지 화면 뒤 걸어가는 장면만 남음 → 팟지 창이 0.5배 여운 후 페이드) — v0.1.35 8→5초
        kills: c.ks.map(k => { const v = players[norm(k.v)] || {}; return { t: k.t, victim: String(k.v).split('#')[0], champ: v.champ || '', championId: champId(k.v), solo: !k.a || !k.a.length }; }),
        obj: c.obj ? { n: c.obj.n, t: c.obj.t } : null,
        apps: list.length, alts: alts || [],
      };
    };
    // 🗳️ 2026-12-04 명장면 투표 = 사람마다 가장 좋은 장면 하나씩(점수 순 · 최대 6) → pickCands가 3~4개를 고름
    if (opt && opt.list) { const out = [], seen = new Set(); for (const x of cands) { if (out.length >= 6 || seen.has(norm(x.killer))) continue; seen.add(norm(x.killer)); out.push(build(x)); } return out; }
    const c = cands[0];
    // 🔮 팟지 예측(2026-11-01) — 녹화 기다리는 동안 「누가 팟지일까?」 후보 = 1위 + 다른 사람의 다음 장면 최대 2개
    const alts = [], seen = new Set([norm(c.killer)]);
    for (const x of cands.slice(1)) { if (alts.length >= 2 || seen.has(norm(x.killer))) continue; seen.add(norm(x.killer)); const q = players[norm(x.killer)] || {}; alts.push({ name: nameOf(x.killer), champ: q.champ || '', championId: champId(x.killer), label: labelOf(x), team: teamOfName(x.killer) }); }
    return build(c, alts);
  }
  // ── ②-2 숨은 영웅(v0.1.44 · 방장) — 킬이 아닌 서포터·탱커 장면 하나 ─────────────────────
  //  게임 중 시각이 있는 재료 = 킬 기록(어시스트 포함) · 10명 각자의 체력(1초) · 이동 속도 / 시각 없는 재료 = 정산 합계(힐·보호막·받은 피해·CC 시간)
  //  ① 한타 = 이어진 킬(10초 안) + 그 앞으로 이어진 체력 깎임(3초 안 간격) · 우리 팀 킬 ≥ 우리 팀 죽음인 한타만
  //  ② 장면 종류: 광역 이니시(적 여러 명이 1.5초 안에 한꺼번에 깎임 + 그 팀 CC 시간 1위) · 버티기(체력 크게 받아내고 생존)
  //     · 세이브(아군이 25% 아래로 떨어졌다 크게 회복 + 그 팀 힐·보호막 1위) · 한타 설계(어시스트 3+ · 킬 1 이하)
  //  ③ 정산 합계가 압도적(2위의 1.5배+)이면 큰 보너스·낮은 문턱 · 팟지 주인공은 빼고 고름
  const HERO_MIN = 260, HERO_MIN_DOM = 180;
  // v0.1.67: 점수만 넘으면 거의 매 판 나왔음(10/28~29 15판 중 14판 · 어시 3~4개 「한타 설계」가 대부분) → 사장님: 쓸만한 장면 없으면 안 넣어도 됨(평범한 장면이 더 별로)
  //   종류별 「특별함」 문턱을 넘어야 후보: 한타 설계 = 어시 6+(5개면 에이스 + 살아남음 — 칼바람은 5어시 한타가 흔함) · 광역 이니시 = 적 4명+ 동시 적중(3명이면 CC 압도) · 버티기 = 체력 100%+ 받아내고 20% 아래까지 갔다 생존(또는 받은 피해 압도)
  //   · 세이브 = 실제로 아군을 살림 + 점수 350+ · 회복만 많은 「생명줄」은 힐 압도일 때만
  // 🛡️ v0.1.234(사장님: 숨은 영웅이 생각보다 대단하게 안 느껴짐 · 말도 확실해야 함 → A안 「확실한 것만 영상」)
  //   점검(서버 기록 38건): 버티기 14(딜러 조이·에코·케일도) · 한타 설계 10(6건이 어시 5 · 5킬 에이스 = 평범한 한타) · 이니시·세이브는 「그 팀 CC/힐 1위가 했겠지」 추측
  //   롤은 누가 무엇을 했는지 안 알려줌(LCU 타임라인도 킬 위치·어시스트뿐 · 2026-11-20 확인) → **장면 + 그 종류의 판 전체 압도 기록(전체 1위 · 2위의 n배)**이 둘 다 있을 때만
  //   · 광역 CC = CC 시간 1위 · 2위의 1.5배+ · 적 3명+이 1.5초 안에 한꺼번에 맞은 이긴 한타에 관여
  //   · 버티기 = 받아낸 피해 1위 · 2위의 1.4배+ · 그 한타에서 체력 70%+만큼 맞고 30% 아래까지 몰렸다 생존
  //   · 세이브 = 힐·보호막 1위 · 2위의 2배+ · 아군이 25% 아래로 떨어졌다 5초 안에 20%+ 회복(살아남음) / 생명줄 = 같은 압도 + 그 한타 아군 회복 합 100%+
  //   · 한타 설계 = 그 한타 어시스트 7+(킬 1 이하) 또는 어시 5+ · 힐·보호막이나 CC 1위 1.5배+ · 딜량 1·2위는 뺌
  //   글 = 확실한 사실만(추측 「아군 구함」·「적 n명 적중」 대신 「적 n명이 한꺼번에 맞은 한타」·「아군 ○○ 체력 12% → 45%」) · 판 전체 기록은 아래 지표 줄에만(태그에 겹쳐 쓰지 않음)
  const top1 = (x, r) => !!(x && x.rank === 1 && x.ratio != null && x.ratio >= r);
  const heroSpecial = c => c.kind === 'play' ? c.P.assists >= 6 || (c.P.assists >= 5 && c.ace && !c.P.dead) : c.kind === 'engage' ? c.hitWho.length >= 4 || c.dom : c.kind === 'tank' ? (c.P.taken >= 100 && c.P.minHp != null && c.P.minHp <= 20) || c.dom : c.kind === 'save' ? c.score >= 350 || c.dom : c.dom;
  const HERO_LABEL = { engage: ['광역 CC', 'CROWD CONTROL'], tank: ['버티기', 'UNKILLABLE'], save: ['세이브', 'CLUTCH SAVE'], heal: ['생명줄', 'LIFELINE'], play: ['한타 설계', 'PLAYMAKER'] };
  const fmt = n => Math.round(n).toLocaleString('en-US');
  function steps(series) {   // 체력 기록 → 깎임/회복 조각 [{t, d}] (부활로 차오른 건 뺌)
    const out = [];
    for (let i = 1; i < (series || []).length; i++) {
      const [, p0] = series[i - 1], [t1, p1] = series[i];
      if (p1 === p0) continue;
      if (p1 > p0 && p0 <= 3 && p1 - p0 >= 50) continue;   // 부활
      out.push({ t: t1, d: p1 - p0 });
    }
    return out;
  }
  function heroStats(eog) {   // 정산 합계 → 사람별 {sup, tank, cc} 값·전체 순위·팀 순위·2위 대비 배율(1위만)
    const rows = (eog || []).filter(p => p && p.summonerName);
    const val = { sup: p => (p.healMates || 0) + (p.shieldMates || 0), tank: p => (p.taken || 0) + (p.mitig || 0), cc: p => p.cc || 0 };
    const out = {};
    for (const [k, f] of Object.entries(val)) {
      const sorted = rows.map(p => ({ n: norm(p.summonerName), v: f(p), team: p.teamId })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      sorted.forEach((x, i) => {
        const teamRank = sorted.filter(y => y.team === x.team).indexOf(x) + 1;
        (out[x.n] = out[x.n] || {})[k] = { v: x.v, rank: i + 1, teamRank, ratio: i === 0 && sorted[1] ? x.v / sorted[1].v : null };
      });
    }
    return out;
  }
  const fightTag = (k, d) => `한타 ${k}킬 ${d}데스로 이김`;
  function pickHero(raws, s, eog, potgName, opt) {
    const only = opt && opt.only ? new Set(opt.only.map(norm)) : null;
    const list = Object.values(raws || {}).filter(Boolean);
    if (!list.length) return null;
    const src = list.slice().sort((a, b) => (b.events || []).length - (a.events || []).length)[0];
    const fix = nameFixer(list, eog, knownOf(s, opt)), players = fixedPlayers(list, fix);   // 🙈 v0.1.122 이름 숨기기 PC 기록 바로잡기 · 우리 앱 사람만(v0.1.254)
    const side = n => (players[n] || {}).teamId || 0;
    const hpOf = {}, msOf = {}; for (const r of list) { hpOf[norm(r.name)] = r.hp || []; msOf[norm(r.name)] = r.ms || []; }
    const ev = fixedEvents(src, fix);
    { // 🐉 v0.1.325 오브젝트 스틸 = 숨은 영웅 자리(사장님: 팟지와 안 다투고 숨은 영웅처럼) · 롤이 Stolen으로 준 것만 · 바론 > 드래곤·전령 > 공허 유충 · 같으면 뒤쪽
      const OBJ = { BaronKill: ['바론', 'BARON STEAL', 3], DragonKill: ['드래곤', 'DRAGON STEAL', 2], HeraldKill: ['전령', 'HERALD STEAL', 2], HordeKill: ['공허 유충', 'GRUB STEAL', 1] };
      const avoidS = opt && Array.isArray(opt.avoid) ? opt.avoid : null;
      const stl = ev.filter(e => OBJ[e.n] && e.stolen && players[norm(e.k)] && (!only || only.has(norm(e.k))) && !(avoidS && e.t - 6 < avoidS[1] && e.t + 2.5 > avoidS[0])).sort((a, b) => OBJ[b.n][2] - OBJ[a.n][2] || b.t - a.t)[0];
      if (stl) {
        const n = norm(stl.k), p = players[n] || {}, [lab, en] = OBJ[stl.n];
        const name = (s.teamA || []).concat(s.teamB || []).find(x => norm(x) === n) || String(p.name || stl.k).split('#')[0];
        const team = (s.teamA || []).some(x => norm(x) === n) ? 'teamA' : (s.teamB || []).some(x => norm(x) === n) ? 'teamB' : null;
        const clipFrom = Math.max(0, Math.floor(stl.t - 6)), clipTo = Math.ceil(stl.t + 2.5), h = hpOf[n] || [];
        let hp = null; for (const [t, v] of h) { if (t > stl.t + 0.5) break; if (t >= stl.t - 3) hp = hp == null ? v : Math.min(hp, v); }
        const mm = `${Math.floor(stl.t / 60)}:${String(Math.floor(stl.t % 60)).padStart(2, '0')}`;
        return { kind: 'steal', name, champ: p.champ || '', championId: champIdOf(eog)(stl.k), team, skin: p.skin == null ? null : p.skin,
          label: lab + ' 스틸', en, tags: [mm].concat(hp != null && hp <= 40 ? [`체력 ${hp}%`] : []), score: OBJ[stl.n][2] * 300,
          t0: stl.t, t1: stl.t, peak: stl.t, clipFrom, clipTo, stats: [], hp: h.filter(([t]) => t >= clipFrom - 3 && t <= clipTo + 1), taken: 0, minHp: hp, hits: null, ally: null, assists: null, obj: { n: stl.n, t: stl.t } };
      }
    }
    const kills = ev.filter(e => e.n === 'ChampionKill' && players[norm(e.k)] && players[norm(e.v)]);
    if (!kills.length) return null;
    const st = heroStats(eog);
    const dmgRank = {}; (eog || []).slice().sort((a, b) => (b.damage || 0) - (a.damage || 0)).forEach((p, i) => { if (p.damage) dmgRank[norm(p.summonerName)] = i + 1; });
    const champId = champIdOf(eog);
    const dmg = []; for (const [n, h] of Object.entries(hpOf)) for (const x of steps(h)) if (x.d < 0) dmg.push(Object.assign({ n }, x));
    dmg.sort((a, b) => a.t - b.t);
    // ① 한타 나누기
    const fights = []; let cur = [];
    for (const k of kills) { if (cur.length && k.t - cur[cur.length - 1].t > MULTI_GAP) { fights.push(cur); cur = []; } cur.push(k); }
    if (cur.length) fights.push(cur);
    const cands = [];
    for (const ks of fights) {
      const k0 = ks[0].t, kN = ks[ks.length - 1].t;
      let start = k0;   // 첫 킬 앞으로 3초 안 간격으로 이어진 체력 깎임까지(최대 10초)
      for (let i = dmg.length - 1; i >= 0; i--) { const x = dmg[i]; if (x.t > k0) continue; if (x.t < k0 - 12) break; if (start - x.t <= 3) start = x.t; }
      start = Math.max(start, k0 - 10); const end = kN + 2;
      const deadAt = {}; for (const k of ks) if (deadAt[norm(k.v)] == null) deadAt[norm(k.v)] = k.t;
      const inFight = (n, t) => t >= start - 0.5 && t <= end && (deadAt[n] == null || t <= deadAt[n] + 0.5);
      const per = {};
      for (const n of Object.keys(players)) {
        const xs = steps(hpOf[n]).filter(x => inFight(n, x.t));
        let minHp = null, minAt = null;
        for (const [t, p] of hpOf[n] || []) if (inFight(n, t) && (minHp == null || p < minHp)) { minHp = p; minAt = t; }
        per[n] = { taken: -xs.filter(x => x.d < 0).reduce((a, x) => a + x.d, 0), healed: xs.filter(x => x.d > 0).reduce((a, x) => a + x.d, 0),
          minHp, minAt, firstHit: (xs.find(x => x.d < 0) || {}).t, rises: xs.filter(x => x.d > 0),
          kills: ks.filter(k => norm(k.k) === n).length, assists: ks.filter(k => (k.a || []).some(a => norm(a) === n)).length, dead: deadAt[n] != null };
      }
      for (const X of [100, 200]) {
        const mates = Object.keys(players).filter(n => side(n) === X), foes = Object.keys(players).filter(n => side(n) && side(n) !== X);
        const teamK = ks.filter(k => side(norm(k.k)) === X).length, teamD = ks.filter(k => side(norm(k.v)) === X).length;
        if (!teamK || teamK < teamD) continue;   // 이긴(또는 비긴) 한타만
        const ace = ev.some(e => e.n === 'Ace' && e.t >= start && e.t <= end + 3 && side(norm(e.k)) === X);
        // 광역: 적이 1.5초 안에 몇 명이나 한꺼번에 깎였나(6%+) · 그때 이동 속도가 한꺼번에 25%+ 떨어진 적 수
        let hits = 0, hitAt = null, hitWho = [];
        const fd = dmg.filter(x => foes.includes(x.n) && x.d <= -6 && x.t >= start - 0.5 && x.t <= end);
        for (const a of fd) { const who = [...new Set(fd.filter(b => b.t >= a.t && b.t <= a.t + 1.5).map(b => b.n))]; if (who.length > hits) { hits = who.length; hitAt = a.t; hitWho = who; } }
        let slows = 0;
        if (hitAt != null) slows = foes.filter(n => { const m = msOf[n] || []; for (let i = 1; i < m.length; i++) if (m[i][0] >= hitAt - 1 && m[i][0] <= hitAt + 2 && m[i][1] <= m[i - 1][1] * 0.75) return true; return false; }).length;
        const firstMate = mates.filter(n => per[n].firstHit != null).sort((a, b) => per[a].firstHit - per[b].firstHit)[0];
        for (const n of mates) {
          if (potgName && n === norm(potgName)) continue;
          if (only && !only.has(n)) continue;
          const P = per[n], S = st[n] || {}, involved = P.kills + P.assists;
          const base = { n, start, end, teamK, P };
          // 광역 이니시 — 누가 걸었는지는 롤이 안 알려줌 → 그 팀 CC 시간 1위(정산 없으면 우리 팀에서 제일 먼저 맞은 사람)
          if (hits >= 3 && involved >= 1 && top1(S.cc, 1.5)) {
            const dom = true;
            const score = 75 * hits + (hits >= 5 ? 100 : 0) + 45 * teamK + 15 * slows + 110 + (P.dead ? 0 : 30);
            const tags = [`적 ${hits}명이 한꺼번에 맞은 한타`]; if (slows >= 2) tags.push(`적 ${slows}명 느려짐`);
            tags.push(fightTag(teamK, teamD));
            cands.push(Object.assign({}, base, { kind: 'engage', score, peak: hitAt, tags, hitWho, dom }));
          }
          // 버티기 — 한타 동안 깎인 체력 합(%)이 크고 살아남음
          if (!P.dead && P.taken >= 70 && P.minHp != null && P.minHp <= 30 && top1(S.tank, 1.4)) {
            const dom = true;
            const score = 1.3 * Math.min(P.taken, 300) + (P.minHp <= 15 ? 90 : 45) + 45 * teamK + 100 + (n === firstMate ? 35 : 0) + 0.4 * Math.min(P.healed, 150);
            const tags = [`체력 ${P.minHp}%까지 몰리고 생존`, `이 한타에서 체력 ${Math.round(P.taken)}%만큼 맞음`, fightTag(teamK, teamD)];
            cands.push(Object.assign({}, base, { kind: 'tank', score, peak: P.minAt, tags, dom }));
          }
          // 세이브·생명줄 — 누가 살렸는지는 롤이 안 알려줌 → 그 팀 힐·보호막 1위(정산 없으면 어시스트 2+·킬 1 이하)를 살린 사람으로 봄
          if (top1(S.sup, 2)) {
            const saved = []; let allyHeal = 0, bestRise = null;
            for (const m of mates) {
              if (m === n) continue; const Q = per[m]; allyHeal += Q.healed;
              const low = (hpOf[m] || []).find(([t, p]) => inFight(m, t) && p <= 25);
              if (low && !Q.dead) { const rs = Q.rises.filter(r => r.t > low[0] && r.t <= low[0] + 5), up = rs.reduce((a, r) => a + r.d, 0); if (up >= 20) saved.push({ n: m, low: low[1], up, t: low[0], at: rs.slice().sort((a, b) => b.d - a.d)[0].t }); }   // at = 가장 크게 차오른 순간(정지 화면)
              for (const r of Q.rises) if (!bestRise || r.d > bestRise.d) bestRise = r;
            }
            if (saved.length || allyHeal >= 100) {
              const dom = true;
              const score = 90 * saved.length + 0.9 * Math.min(allyHeal, 300) + 40 * teamK - 40 * teamD + 120 + (P.dead ? 0 : 20);
              const sv = saved.sort((a, b) => b.up - a.up)[0];
              const tags = sv ? [`아군 ${String((players[sv.n] || {}).name || sv.n).split('#')[0]} 체력 ${Math.round(sv.low)}% → ${Math.min(100, Math.round(sv.low + sv.up))}%`] : [`이 한타 아군 체력 회복 합계 ${Math.round(allyHeal)}%`];
              tags.push(fightTag(teamK, teamD));
              cands.push(Object.assign({}, base, { kind: sv ? 'save' : 'heal', score, peak: sv ? sv.at : bestRise ? bestRise.t : P.minAt, tags, ally: sv || null, dom }));
            }
          }
          // 한타 설계 — 킬은 안 먹고 어시스트로 판을 만듦 · 칼바람은 한타가 잦아 어시스트 3개가 흔함 → 점수 낮게, 그 판 딜량 1·2위(딜러)는 깎음
          const playDom = top1(S.sup, 1.5) || top1(S.cc, 1.5);
          if (P.kills <= 1 && (dmgRank[n] || 9) > 2 && (P.assists >= 7 || (P.assists >= 5 && playDom))) {
            const score = 60 * P.assists + 35 * teamK + (ace ? 70 : 0) + (P.dead ? 0 : 20) + (playDom ? 80 : 0);
            const myKs = ks.filter(k => (k.a || []).some(a => norm(a) === n) || norm(k.k) === n);
            cands.push(Object.assign({}, base, { kind: 'play', score, ace, dom: true, peak: myKs[myKs.length - 1].t, tags: [`이 한타 어시스트 ${P.assists}`, fightTag(teamK, teamD)].concat(ace ? ['에이스'] : []), myKs }));
          }
        }
      }
    }
    for (const c of cands) { if (c.peak == null) c.peak = c.start; c.score += Math.min(40, c.peak / 45); }   // 같은 점수면 승부처(뒤쪽)
    cands.sort((a, b) => b.score - a.score);
    // v0.1.58: 팟지와 같은 한타면 건너뜀(사장님: 어시스트 많이 묻힌 사람이 팟지 장면 그대로 「한타 설계」로 붙음 — 10/29 540~556 vs 541~553)
    const clipOf = c => { const f = Math.max(0, Math.floor(Math.max(c.start - 2, c.peak - 8))); return [f, Math.ceil(Math.max(c.peak + 2.5, Math.min(c.end + 1, f + 12)))]; };
    const avoid = opt && Array.isArray(opt.avoid) ? opt.avoid : null;
    // v0.1.66: 영상 구간만 비교하면 같은 한타의 「이니시」(바로 앞 장면)가 빠져나감(10/29 이니시 525~537 · 팟지 537~557, 한타는 527~555 하나) → 한타 전체가 팟지 구간과 겹쳐도 건너뜀
    const clash = c => { if (!avoid) return false; const [f, t] = clipOf(c); return (f < avoid[1] && t > avoid[0]) || (c.start < avoid[1] && c.end > avoid[0]); };
    const c = cands.find(x => x.dom && x.score >= HERO_MIN_DOM && !clash(x));   // v0.1.234 판 전체 압도 기록이 있는 후보만(heroSpecial 대신)
    if (!c) return null;
    const p = players[c.n] || {}, S = st[c.n] || {};
    const name = (s.teamA || []).concat(s.teamB || []).find(x => norm(x) === c.n) || String(p.name || c.n).split('#')[0];
    const team = (s.teamA || []).some(x => norm(x) === c.n) ? 'teamA' : (s.teamB || []).some(x => norm(x) === c.n) ? 'teamB' : null;
    const [clipFrom, clipTo] = clipOf(c);
    const trim = h => (h || []).filter(([t]) => t >= clipFrom - 3 && t <= clipTo + 1);
    const who = n => { const v = players[n] || {}; return { name: String(v.name || n).split('#')[0], champ: v.champ || '', championId: champId(n) }; };
    const stats = [];   // 끝 화면 판 전체 지표(정산) — 그 사람이 1위·팀 1위인 것만
    const statRow = (k, label, unit) => { const x = S[k]; if (x && x.teamRank === 1) stats.push({ label, v: Math.round(x.v), unit: unit || '', rank: x.rank, ratio: x.ratio ? +x.ratio.toFixed(1) : null }); };
    statRow('sup', '아군 힐·보호막'); statRow('tank', '받아낸 피해'); statRow('cc', 'CC 건 시간', '초');
    return {
      kind: c.kind, name, champ: p.champ || '', championId: champId(c.n), team, skin: p.skin == null ? null : p.skin,
      label: HERO_LABEL[c.kind][0], en: HERO_LABEL[c.kind][1], tags: c.tags, score: Math.round(c.score),
      t0: c.start, t1: c.end, peak: c.peak, clipFrom, clipTo, stats,
      hp: trim(hpOf[c.n]), taken: Math.round(c.P.taken), minHp: c.P.minHp,
      hits: c.kind === 'engage' ? c.hitWho.map(who) : null,
      ally: c.ally ? Object.assign(who(c.ally.n), { hp: trim(hpOf[c.ally.n]), low: c.ally.low, up: Math.round(c.ally.up), t: c.ally.t }) : null,
      assists: c.kind === 'play' ? c.myKs.map(k => Object.assign(who(norm(k.v)), { t: k.t, mine: norm(k.k) === c.n })) : null,
    };
  }
  // ⚔️ 한타 팟지(협곡 내전 · 2026-12-02 사장님: 트리플킬·더블킬은 개인 팟지로 약함 → 개인은 쿼드라킬 이상 · 한타에서 킬을 주고받으며 결정 난 싸움을 킬·이니시 종합으로)
  //   한타 = 킬을 시간으로 묶음(앞 킬과 FIGHT_GAP초 안) · 3킬 이상 · 게임 중 사건엔 위치가 없어 시간만(동시에 따로 난 싸움이 섞일 수 있음 · 그웬 판 실측 = 3킬 이상 3개 정상)
  //   점수 = 킬 수 · 주고받음(킬 쪽이 바뀐 횟수) · 결과로 이어짐(60초 안 게임 끝 > 바론 > 억제기 > 드래곤·전령·포탑) · 에이스 · 늦은 시간 · CC는 롤이 시각별로 안 알려 줘서 「첫 킬 관여 = 이니시」로 대신
  //   카드 = 팟지와 같은 모양 + fight {sa, sb(1팀·2팀 킬), win, seq[[t, a, b]], alt, contrib[{name, champ, championId, k, a, d, first}], after[{t, what}], ace} · 주인공(name) = 이긴 팀 기여 1위
  const FIGHT_GAP = 15, FIGHT_MIN = 3;
  function pickFight(raws, s, eog, opt) {
    const list = Object.values(raws || {}).filter(Boolean);
    if (!list.length) return null;
    const src = list.slice().sort((a, b) => (b.events || []).length - (a.events || []).length)[0];
    const fix = nameFixer(list, eog, knownOf(s, opt)), players = fixedPlayers(list, fix), ev = fixedEvents(src, fix), champId = champIdOf(eog);
    const posOf = n => { const p = (eog || []).find(x => x && norm(x.summonerName || '') === norm(n)) || (eog || []).find(x => x && x.championName && norm(x.championName) === norm(String(n).split('#')[0])); return p && p.pos ? String(p.pos) : ''; };
    const tid = n => (players[norm(n)] || {}).teamId || null;
    const sideOfTid = t => { const any = Object.values(players).find(p => p.teamId === t); if (!any) return null; return (s.teamA || []).some(x => norm(x) === norm(any.name)) ? 'teamA' : (s.teamB || []).some(x => norm(x) === norm(any.name)) ? 'teamB' : null; };
    const kills = ev.filter(e => e.n === 'ChampionKill' && players[norm(e.v)]).map(e => ({ t: e.t, k: e.k, v: e.v, a: e.a || [], kt: tid(e.k) || (tid(e.v) === 100 ? 200 : tid(e.v) === 200 ? 100 : null) })).filter(k => k.kt);
    const fights = []; let cur = null;
    for (const k of kills) { if (cur && k.t - cur.end <= FIGHT_GAP) { cur.ks.push(k); cur.end = k.t; } else { if (cur) fights.push(cur); cur = { ks: [k], start: k.t, end: k.t }; } }
    if (cur) fights.push(cur);
    const OBJ = { BaronKill: ['바론', 70], InhibKilled: ['억제기', 50], DragonKill: ['드래곤', 25], HeraldKill: ['전령', 25], HordeKill: ['공허 유충', 15], TurretKilled: ['포탑', 20] };
    const cands = [];
    for (const f of fights) {
      if (f.ks.length < FIGHT_MIN) continue;
      let a100 = 0, a200 = 0, alt = 0; const seq = [];
      f.ks.forEach((k, i) => { k.kt === 100 ? a100++ : a200++; if (i && k.kt !== f.ks[i - 1].kt) alt++; seq.push([k.t, a100, a200]); });
      if (a100 === a200) continue;   // 비긴 싸움은 「결정」이 아님
      const win = a100 > a200 ? 100 : 200;
      const after = [];
      for (const e of ev) { if (e.t < f.start - 5 || e.t > f.end + 60) continue;
        if (e.n === 'GameEnd') after.push({ t: e.t, what: '게임 끝', w: 120 });
        else if (OBJ[e.n] && (!e.k || !tid(e.k) || tid(e.k) === win)) after.push({ t: e.t, what: OBJ[e.n][0], w: OBJ[e.n][1] }); }
      const ace = ev.some(e => e.n === 'Ace' && e.t >= f.start - 1 && e.t <= f.end + 3 && (!e.k || tid(e.k) === win));
      const C = {}, add = (n, key) => { if (!players[norm(n)]) return; const o = C[norm(n)] = C[norm(n)] || { n, k: 0, a: 0, d: 0, first: 0 }; o[key]++; };
      f.ks.forEach((k, i) => { add(k.k, 'k'); k.a.forEach(x => add(x, 'a')); add(k.v, 'd'); if (i === 0) { add(k.k, 'first'); k.a.forEach(x => add(x, 'first')); } });
      const contrib = Object.values(C).filter(c => tid(c.n) === win).map(c => Object.assign(c, { sc: c.k * 3 + c.a * 2 + c.first * 2 - c.d * 2 })).sort((x, y) => y.sc - x.sc || y.k - x.k);
      if (!contrib.length) continue;
      const big = after.reduce((m, x) => Math.max(m, x.w), 0);
      const gd = goldAt(opt, win, f.start, f.end);   // 🗳️ 2026-12-04 골드 급변·역전
      const score = 20 * f.ks.length + 25 * alt + big + (ace ? 40 : 0) + Math.min(60, f.start / 30) + (gd ? gd.score : 0);
      cands.push({ f, a100, a200, alt, seq, win, after, ace, contrib, score, gtags: gd ? gd.tags : [] });
    }
    if (opt && opt.only) { const only = new Set(opt.only.map(norm)); for (let i = cands.length - 1; i >= 0; i--) if (!cands[i].contrib.some(c => only.has(norm(c.n)))) cands.splice(i, 1); }
    if (!cands.length) return null;
    cands.sort((x, y) => y.score - x.score);
    const nameOf = k => (s.teamA || []).concat(s.teamB || []).find(x => norm(x) === norm(k)) || String(k).split('#')[0];
    const build = c => {
    const f = c.f, mvp = c.contrib[0], p = players[norm(mvp.n)] || {}, team = sideOfTid(c.win);
    const sideA = sideOfTid(100) === 'teamA', sa = sideA ? c.a100 : c.a200, sb = sideA ? c.a200 : c.a100;
    const end = c.after.find(x => x.what === '게임 끝'), baron = c.after.find(x => x.what === '바론');
    const label = end ? '결승 한타' : baron ? '바론 한타' : c.alt >= 2 ? '난타전' : c.ace ? '에이스 한타' : '한타';
    const tl = team === 'teamA' ? '1팀' : team === 'teamB' ? '2팀' : '';
    const w = Math.max(sa, sb), l = Math.min(sa, sb), mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const nxt = c.after.filter(x => x.t >= f.end - 1).sort((x, y) => y.w - x.w)[0];
    const tags = [`${tl ? tl + ' ' : ''}${w} : ${l}`, mm(f.start)].concat(c.alt >= 2 && label !== '난타전' ? ['주고받은 한타'] : []).concat(c.ace && label !== '에이스 한타' ? ['에이스'] : []).concat(nxt && !end ? [`→ ${nxt.what}`] : []).concat(c.gtags || []);
    const clipFrom = Math.max(0, Math.floor(Math.max(f.start - 6, f.end - 28))), clipTo = Math.ceil(f.end + 2.5);
    const sideOf = n => sideOfTid(tid(n));
    return {
      kind: 'fight', name: nameOf(mvp.n), champ: p.champ || '', championId: champId(mvp.n), team, skin: p.skin == null ? null : p.skin,
      label, tags, score: Math.round(c.score), t0: f.start, t1: f.end, clipFrom, clipTo,
      kills: f.ks.filter(k => k.t >= clipFrom).map(k => { const v = players[norm(k.v)] || {}, q = players[norm(k.k)] || {}; return { t: k.t, victim: String(k.v).split('#')[0], champ: v.champ || '', championId: champId(k.v), solo: !k.a.length, killer: String(k.k).split('#')[0], kchamp: q.champ || '', kchampId: champId(k.k), side: sideOfTid(k.kt) }; }),
      fight: { sa, sb, win: team, alt: c.alt, ace: c.ace, seq: c.seq.map(([t, x, y]) => [t, sideA ? x : y, sideA ? y : x]),
        contrib: c.contrib.slice(0, 5).map(x => { const q = players[norm(x.n)] || {}; return { name: nameOf(x.n), champ: q.champ || '', championId: champId(x.n), k: x.k, a: x.a, d: x.d, first: x.first }; }),
        lose: Object.values(players).filter(q => q.teamId && q.teamId !== c.win).map(q => ({ name: nameOf(q.name), champ: q.champ || '', championId: champId(q.name) })),
        teams: { teamA: Object.values(players).filter(q => sideOfTid(q.teamId) === 'teamA').map(q => ({ name: nameOf(q.name), champ: q.champ || '', championId: champId(q.name), skin: q.skin == null ? null : q.skin, pos: posOf(q.name) })), teamB: Object.values(players).filter(q => sideOfTid(q.teamId) === 'teamB').map(q => ({ name: nameOf(q.name), champ: q.champ || '', championId: champId(q.name), skin: q.skin == null ? null : q.skin, pos: posOf(q.name) })) },   // 🗺️ pos = 정산 포지션(한타 소개를 라인끼리 맞세움)
        after: c.after.map(x => ({ t: x.t, what: x.what })) },
      obj: null, alts: [],
    };
    };
    if (opt && opt.list) { const out = []; for (const x of cands) { if (out.length >= 3 || out.some(y => x.f.start <= y.t1 + 5 && x.f.end >= y.t0 - 5)) continue; out.push(build(x)); } return out; }   // 🗳️ 명장면 투표 후보
    return build(cands[0]);
  }
  // 🗳️ 명장면 투표 후보(2026-12-04 · 사장님: 우리가 정해 주지 말고 3~4개 장면을 올려 참가자 투표로 → A안 「글 카드 투표 → 이긴 장면만 녹화」)
  //   main = 예전 규칙 그대로 고른 1위(표가 없거나 동점이면 이것) · list = main + 다른 장면(서로 다른 사람 · 시각이 안 겹침) 최대 VOTE_MAX개
  //   협곡(opt.sr) = 개인은 쿼드라킬 이상 → 없으면 한타 → 그것도 없으면 가장 좋은 개인(예전과 같음) · 후보엔 한타 + 트리플킬 이상이거나 새 기준(셧다운·첫 솔로킬·역전·골드 급변·혼자 n킬)이 붙은 개인 장면
  //   칼바람·아수라장 = 사람마다 가장 좋은 장면 · 1위 점수의 30% 아래는 뺌(평범한 장면이 후보를 채우지 않게)
  const VOTE_MAX = 4, SPECIAL = /^(셧다운|첫 솔로킬|역전|골드 \+|혼자 \d킬|에이스|퍼스트 블러드)/;
  function pickCands(raws, s, eog, opt) {
    const o = Object.assign({}, opt || {}), sr = !!o.sr; delete o.sr;
    const persons = pickPotg(raws, s, eog, Object.assign({}, o, { list: true })) || [];
    const fights = sr ? (pickFight(raws, s, eog, Object.assign({}, o, { list: true })) || []) : [];
    const main = sr ? (persons.find(c => c.kills.length >= 4) || fights[0] || persons[0]) : persons[0];
    if (!main) return null;
    const top = Math.max(1, ...persons.map(c => c.score)), pool = [];
    for (const c of fights) if (c !== main) pool.push(c);
    for (const c of persons) if (c !== main && (sr ? c.kills.length >= 3 || c.label === '셧다운' || c.tags.some(t => SPECIAL.test(t)) : c.score >= top * 0.3)) pool.push(c);
    pool.sort((a, b) => b.score - a.score);
    const list = [main], over = (a, b) => a.clipFrom < b.clipTo && b.clipFrom < a.clipTo && (Math.min(a.clipTo, b.clipTo) - Math.max(a.clipFrom, b.clipFrom)) > 0.5 * Math.min(a.clipTo - a.clipFrom, b.clipTo - b.clipFrom);
    for (const c of pool) { if (list.length >= VOTE_MAX) break; if (list.some(x => over(x, c) || (x.kind !== 'fight' && c.kind !== 'fight' && norm(x.name) === norm(c.name)))) continue; list.push(c); }
    return { main, list };
  }
  async function readRaws(gameId) {
    for (const day of [d.dayKey(), d.dayKey(Date.now() - 6 * 3600 * 1000)]) {
      const r = await d.getJson(`${d.FIREBASE_DB}/${d.T}/potg/raw/${day}/${gameId}.json`);
      if (r && typeof r === 'object') return r;
    }
    return null;
  }

  // ── ③ 영상 조각 ───────────────────────────────────────────────────────────
  // 🎞️ v0.1.69 영상 = **GitHub 릴리스**(비공개 저장소 · 날마다 릴리스 `clips-YYYY-MM-DD` · 영상 = 그 릴리스 파일 · 받는 양 제한 없음)
  //   사장님: Firebase 무료 한도(내려받기 월 10GB)는 거의 다 「모두가 팟지 영상을 받아 보는 것」 → 영상은 GitHub로
  //   v0.1.68 litterbox는 실패(업로드 500/412 → 집 IP가 BunkerWeb에 차단) → 버림
  //   v0.1.70: GitHub 올리기 실패한 판만 Firebase 조각(예비 · meta.n>0) · 둘 다 실패 = 영상 없음(킬 타임라인 카드)
  //   v0.1.93: 앱은 GitHub 토큰을 **안 가짐**(예전 Firebase `today/config/clips` = 누구나 읽던 토큰) → **중계 서버**(Cloudflare Workers `worker/clips-proxy.js`)가
  //     토큰을 들고 올리기·받기만 해 줌(지우기 못 함 · 3일 정리는 중계의 매일 cron) · 중계 주소 = Firebase `today/config/clipProxy`(쓰기는 관리자만 · 10분 캐시) · 개발 = env TN_CLIP_PROXY
  let _px = null;
  async function proxy() {
    if (process.env.TN_CLIP_PROXY && !require('electron').app.isPackaged) return process.env.TN_CLIP_PROXY;   // 🛡️ v0.1.293 개발 실행에서만
    if (_px && Date.now() - _px.at < 600000) return _px.url;
    const u = await d.getJson(`${d.FIREBASE_DB}/${d.T}/config/clipProxy.json`).catch(() => null);
    _px = { url: typeof u === 'string' && /^https:\/\/[a-z0-9-]+\.shm2644\.workers\.dev\/?$/.test(u) ? u.replace(/\/$/, '') : null   /* 🛡️ v0.1.293 우리 계정의 중계 주소만(서버 설정이 바뀌어도 로그인 표식이 엉뚱한 곳으로 안 감) */, at: Date.now() };
    return _px.url;
  }
  const PX_HEAD = { 'x-tn-app': 'today-naejeon' };
  const pxHead = async () => { const t = d.getToken ? await d.getToken().catch(() => null) : null; return Object.assign({}, PX_HEAD, t && t !== 'noauth' ? { authorization: `Bearer ${t}` } : {}); };   // 🔐 v0.1.99: 로그인 표식(중계가 Firebase 표식 확인)
  async function pxJson(route, body, timeout, extra) {   // 🎧 v0.1.130 중계에 JSON 부탁(디스코드 음성 이동 등) → {status, j} · extra = 덧붙일 머리말(v0.1.293 전용 서버 표식)
    const base = await proxy(); if (!base) return { status: 0, j: null };
    const r = await fetch(`${base}${route}`, { method: 'POST', body: JSON.stringify(body), headers: Object.assign({ 'Content-Type': 'application/json' }, await pxHead(), extra || {}), signal: AbortSignal.timeout(timeout || 20000) });
    return { status: r.status, j: await r.json().catch(() => null) };
  }
  async function pxUpload(route, name, buf, type, timeout) {   // → 파일 id 또는 null
    const base = await proxy(); if (!base) { log('영상 중계 주소 없음(today/config/clipProxy)'); return null; }
    const r = await fetch(`${base}${route}${route.includes('?') ? '&' : '?'}name=${encodeURIComponent(name)}`, { method: 'POST', body: buf, headers: Object.assign({ 'Content-Type': type }, await pxHead()), signal: AbortSignal.timeout(timeout) });
    const j = await r.json().catch(() => null);
    if (r.ok && j && j.id) return j.id;
    log(`중계 올리기 실패 ${r.status} ${JSON.stringify(j || {}).slice(0, 120)}`);
    return null;
  }
  // ⚡ v0.1.124: 중계가 미국 LA(Cloudflare 무료 colo=LAX)라 큰 영상이 1~3분·자주 끊김 → 중계에선 **1시간짜리 올리기 토큰**(GitHub App · clips 저장소만)만 받고
  //   영상은 GitHub(uploads.github.com)로 **직접**(9MB 2~4초) · 토큰/직접이 안 되면 예전처럼 중계로
  //   v0.1.125: 토큰 받기(실측 ~3초)를 녹화 시작 때 미리(`prepUpload` · main recordPotgClip) → 올리기는 GitHub로 보내는 시간만
  //   🏆 2026-12-02 keep = 대회 경기 영상 → 중계가 tclips-날짜 릴리스(1년 보관 · 대회 페이지 웹 재생)에 올리게 &keep=1 · 토큰은 릴리스마다 따로
  const _upTok = {}, _upTokP = {};
  async function upToken(day, keep) {   // → {token, upload, exp} 또는 null(같은 릴리스를 동시에 부르면 한 번만 받음)
    const k = (keep ? 't' : '') + day, c = _upTok[k];
    if (c && c.exp - Date.now() > 5 * 60e3) return c;
    if (_upTokP[k]) return _upTokP[k];
    _upTokP[k] = (async () => {
      const base = await proxy(); if (!base) return null;
      const r = await fetch(`${base}/upload-token?day=${day}&in=1${keep ? '&keep=1' : ''}`, { method: 'POST', headers: await pxHead(), signal: AbortSignal.timeout(20000) });   // 🛡️ v0.1.414 in=1 = 받은 편지함 토큰
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.token || !/^https:\/\/uploads\.github\.com\//.test(j.upload || '')) { log(`올리기 토큰 못 받음 ${r.status} ${JSON.stringify(j || {}).slice(0, 80)}`); return null; }
      return (_upTok[k] = { day, token: j.token, upload: j.upload, exp: Number(j.exp) || Date.now() + 50 * 60e3, inbox: !!j.inbox });
    })().catch(e => { log('올리기 토큰 못 받음 ' + e.message); return null; }).finally(() => { delete _upTokP[k]; });
    return _upTokP[k];
  }
  const prepUpload = keep => upToken(d.dayKey(), keep);
  async function uploadDirect(name, buf, mime, day, keep) {   // → assetId 또는 null
    const tk = await upToken(day, keep); if (!tk) return null;
    const t0 = Date.now();
    const r = await fetch(`${tk.upload}?name=${encodeURIComponent(name)}`, { method: 'POST', body: buf, signal: AbortSignal.timeout(90000),
      headers: { Authorization: `Bearer ${tk.token}`, 'Content-Type': mime, Accept: 'application/vnd.github+json', 'User-Agent': 'today-naejeon' } });
    const j = await r.json().catch(() => null);
    if (r.status === 401) delete _upTok[(keep ? 't' : '') + day];
    if (!r.ok || !j || !j.id) { log(`GitHub 직접 올리기 실패 ${r.status} ${JSON.stringify(j || {}).slice(0, 80)}`); return null; }
    log(`GitHub 직접 올리기 ${((Date.now() - t0) / 1000).toFixed(1)}초`);
    if (!tk.inbox) return j.id;
    // 🛡️ v0.1.414 받은 편지함에 올렸으면 중계가 보관소로 옮김(미국 안 GitHub ↔ 중계라 몇 초) · 받은 id가 영상 번호 · 못 옮기면 null → 중계로 올리기
    const t1 = Date.now(), base = await proxy(); if (!base) return null;
    const c = await fetch(`${base}/upload-commit?day=${day}&id=${j.id}${keep ? '&keep=1' : ''}`, { method: 'POST', headers: await pxHead(), signal: AbortSignal.timeout(90000) }).catch(e => ({ ok: false, status: 0, e }));
    const cj = c && c.json ? await c.json().catch(() => null) : null;
    if (!c.ok || !cj || !cj.id) { log(`보관소로 옮기기 실패 ${c.status} ${JSON.stringify(cj || {}).slice(0, 80)}`); return null; }
    log(`보관소로 옮김 ${((Date.now() - t1) / 1000).toFixed(1)}초`);
    return cj.id;
  }
  async function uploadGh(gameId, buf, mime, day, keep) {   // → assetId 또는 null
    try {
      const name = `${String(gameId).replace(/[^\w-]/g, '')}-${Date.now().toString(36)}.${extOf(mime)}`;   // 같은 판 다시 올려도 안 부딪힘
      const id = await uploadDirect(name, buf, mime, day, keep).catch(e => { log('GitHub 직접 올리기 실패 ' + e.message); return null; })
        || await pxUpload(`/upload?day=${day}${keep ? '&keep=1' : ''}`, name.replace(/(\.\w+)$/, 'r$1'), buf, mime, 180000);   // 직접이 반쯤 올라갔을 수 있어 이름을 바꿔 중계로
      if (id) log(`영상 올림 ✅ ${(buf.length / 1048576).toFixed(1)}MB · GitHub ${name}${keep ? ' · 대회 보관' : ''}`);
      return id;
    } catch (e) { log('GitHub 영상 올리기 실패 ' + e.message); return null; }
  }
  // ⏱️ v0.1.117: 중계(→ GitHub)가 가끔 아주 느림(실측 2026-11-04: 0.5MB 9초 · 3MB 77초 · 9MB 9초 · 실제 판 9MB는 3분 시간 초과 → 99%에서 4분 멈춤)
  //   → 중계가 40초 안에 안 끝나면 Firebase 예비 조각도 **같이** 올려 먼저 끝난 쪽을 씀(늦게 끝난 쪽은 버려져도 3일 정리로 지워짐)
  const GH_WAIT = 40000;
  async function uploadClip(gameId, buf, mime, keep) {
    const day = d.dayKey();
    mime = mime || 'video/webm';
    const ghP = uploadGh(gameId, buf, mime, day, keep).then(id => id ? Object.assign({ day, gameId: String(gameId), n: 0, size: buf.length, mime, at: Date.now(), gh: id }, keep ? { keep: true } : {}) : null, () => null);
    const first = await Promise.race([ghP, new Promise(r => setTimeout(() => r('slow'), GH_WAIT))]);
    if (first && first !== 'slow') return first;
    if (first === null) return uploadChunks(gameId, buf, mime, day);   // 중계가 바로 실패
    log(`중계가 ${GH_WAIT / 1000}초 넘게 걸려 Firebase 예비 조각도 같이 올림`);
    const fbP = uploadChunks(gameId, buf, mime, day);
    return Promise.race([ghP.then(x => x || fbP), fbP.then(x => x || ghP)]);
  }
  async function uploadChunks(gameId, buf, mime, day) {
    // v0.1.70 예비(사장님): GitHub가 실패한 판만 예전처럼 Firebase 조각 — 그 판만 Firebase 한도를 씀
    const base = `${d.T}/clips/${day}/${gameId}`, n = Math.ceil(buf.length / CHUNK);
    for (let i = 0; i < n; i++) {
      const r = await d.fbSet(`${base}/c/${i}`, buf.subarray(i * CHUNK, (i + 1) * CHUNK).toString('base64'));
      if (!r.ok) { log(`영상 조각 ${i} 올리기 실패 → 영상 없음`); return null; }
    }
    const meta = { day, gameId: String(gameId), n, size: buf.length, mime, at: Date.now() };
    await d.fbSet(`${base}/meta`, meta);
    log(`영상 올림 ✅ ${(buf.length / 1048576).toFixed(1)}MB · Firebase 예비 조각 ${n}`);
    return meta;
  }
  async function getGh(meta) {   // 중계가 서명된 임시 주소(GitHub)로 넘겨줌 → 그 주소는 표식 없이 직접 따라감(표식이 GitHub로 따라가지 않게)
    const base = await proxy(); if (!base) { log('영상 중계 주소 없음 → 영상 못 받음'); return null; }
    let res = await fetch(`${base}/clip/${Number(meta.gh)}`, { headers: await pxHead(), redirect: 'manual', signal: AbortSignal.timeout(30000) });
    const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (to) res = await fetch(to, { signal: AbortSignal.timeout(90000) });
    if (!res.ok) { log(`영상 받기 실패 ${res.status}`); return null; }
    return Buffer.from(await res.arrayBuffer());
  }
  // 💾 v0.1.251 저장용 완성본(방장 PC가 한 번 만든 mp4) — GitHub만(Firebase 예비 조각은 한도 때문에 안 씀) · 받을 때 진행 막대
  async function uploadFinal(gameId, buf, mime, keep) {
    const day = d.dayKey(), id = await uploadGh(gameId, buf, mime, day, keep);
    return id ? Object.assign({ day, gameId: String(gameId), n: 0, size: buf.length, mime, at: Date.now(), gh: id }, keep ? { keep: true } : {}) : null;
  }
  async function getFinal(meta, onProg) {   // → Buffer(크기 확인) · onProg(0~1)
    if (!meta || !meta.gh) return null;
    const base = await proxy(); if (!base) return null;
    let res = await fetch(`${base}/clip/${Number(meta.gh)}`, { headers: await pxHead(), redirect: 'manual', signal: AbortSignal.timeout(30000) });
    const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (to) res = await fetch(to, { signal: AbortSignal.timeout(180000) });
    if (!res.ok || !res.body) { log(`완성본 받기 실패 ${res.status}`); return null; }
    const total = Number(meta.size) || Number(res.headers.get('content-length')) || 0, parts = []; let got = 0, last = 0;
    const rd = res.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(Buffer.from(value)); got += value.length; if (total && onProg && Date.now() - last > 200) { last = Date.now(); onProg(Math.min(0.99, got / total)); } }
    const buf = Buffer.concat(parts);
    if (meta.size && buf.length !== meta.size) { log(`완성본 크기 불일치 ${buf.length}/${meta.size}`); return null; }
    if (onProg) onProg(1);
    return buf;
  }
  const clipDir = () => path.join(d.userData, 'clips');
  const extOf = mime => /mp4/.test(mime || '') ? 'mp4' : 'webm';
  async function getClip(meta) {   // → 내 PC 임시 파일 경로(한 번 받으면 재사용)
    if (!meta || (!meta.n && !meta.gh)) return null;
    fs.mkdirSync(clipDir(), { recursive: true });
    const f = path.join(clipDir(), `${String(meta.gameId).replace(/[^\w-]/g, '')}.${extOf(meta.mime)}`);
    try { if (fs.statSync(f).size === meta.size) return f; } catch (_) {}
    if (meta.gh) {   // 🎞️ GitHub(Firebase 한도 안 씀)
      try {
        const buf = await getGh(meta);
        if (buf && buf.length === meta.size) { fs.writeFileSync(f, buf); return f; }
        if (buf) log(`영상 크기 불일치 ${buf.length}/${meta.size}`);
      } catch (e) { log('영상 받기 실패 ' + e.message); }
      return null;
    }
    const parts = new Array(meta.n);
    let next = 0;
    const worker = async () => { while (next < meta.n) { const i = next++; const s = await d.getJson(`${d.FIREBASE_DB}/${d.T}/clips/${meta.day}/${meta.gameId}/c/${i}.json`); if (typeof s !== 'string') throw new Error('chunk ' + i); parts[i] = Buffer.from(s, 'base64'); } };
    try { await Promise.all([worker(), worker(), worker(), worker()]); } catch (e) { log('영상 받기 실패 ' + e.message); return null; }
    const buf = Buffer.concat(parts);
    if (buf.length !== meta.size) { log('영상 크기 불일치'); return null; }
    fs.writeFileSync(f, buf);
    return f;
  }

  // ── ④ 정리: 3일 지난 영상·수집 지우기 + 내 PC 임시 영상도 3일 지난 것 ─────────────
  async function cleanup() {
    const oldest = d.dayKey(Date.now() - (KEEP_DAYS - 1) * 86400000);   // 이 날짜보다 앞이면 삭제(YYYY-MM-DD 문자열 비교)
    for (const root of ['clips', 'potg/raw']) {
      const days = await d.getJson(`${d.FIREBASE_DB}/${d.T}/${root}.json?shallow=true`);
      if (!days || typeof days !== 'object') continue;
      for (const day of Object.keys(days)) if (day < oldest) { await d.fbDelete(`${d.T}/${root}/${day}`); log(`지난 ${root} 삭제: ${day}`); }
    }
    // 🎞️ GitHub 릴리스(영상) 정리는 v0.1.93부터 중계 서버의 매일 cron(앱엔 토큰이 없음)
    try { for (const f of fs.readdirSync(clipDir())) { const p = path.join(clipDir(), f); if (Date.now() - fs.statSync(p).mtimeMs > KEEP_DAYS * 86400000) fs.unlinkSync(p); } } catch (_) {}
  }

  // 🖼️ 스킨 일러스트 주소(v0.1.43) — CommunityDragon 챔피언 정보에서 그 스킨(크로마면 원래 스킨)의 가운데 맞춘 일러스트 1280×720 · 못 찾으면 기본 스킨
  const CD = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default';
  const cdPath = p => p ? CD + '/' + String(p).replace(/^\/lol-game-data\/assets\//i, '').toLowerCase() : null;
  const _splashMemo = new Map();   // 🗳️ 2026-12-06 같은 챔피언·스킨은 그림 주소를 다시 안 받음(성공한 것만 · 앱을 켜 둔 동안)
  async function splashFor(championId, skin, kind) {   // kind 'load' = 로딩 화면 세로 그림(🗳️ 명장면 투표 카드)
    if (!championId) return null;
    const mk = `${Number(championId)}:${Number(skin) || 0}:${kind || ''}`;
    if (_splashMemo.has(mk)) return _splashMemo.get(mk);
    const r = await splashForRaw(championId, skin, kind);
    if (r) _splashMemo.set(mk, r);
    return r;
  }
  async function splashForRaw(championId, skin, kind) {
    const j = await d.getJson(`${CD}/v1/champions/${Number(championId)}.json`);
    const skins = (j && j.skins) || []; if (!skins.length) return null;
    const want = Number(championId) * 1000 + (Number(skin) || 0);
    const s = skins.find(x => x.id === want) || skins.find(x => (x.chromas || []).some(cr => cr.id === want)) || skins.find(x => x.isBase) || skins[0];
    return cdPath(kind === 'load' ? (s.loadScreenPath || s.splashPath) : (s.splashPath || s.uncenteredSplashPath));
  }

  return { myFinal: gid => lastFinal && String(lastFinal.gameId) === String(gid) ? lastFinal : null, splashFor, startCollect, stopCollect, pickPotg, pickFight, pickCands, pickHero, heroStats, readRaws, uploadClip, uploadFinal, getFinal, getClip, prepUpload, cleanup, extOf, pxJson, _pick: pickPotg };
};
