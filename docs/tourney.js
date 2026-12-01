// 🏆 대회 페이지(tourney.html?s={서버}[&t={대회}] · /t/{서버}) — 앱처럼 화면을 탭으로 나눔: 홈 · 대진표 · 경기 · 팀 + 경기 상세(주소 끝 #bracket · #matches · #teams/{팀} · #match/{경기})
//   읽기 = 기본 서버 today/communities/{서버}(이름·전용 서버) → 그 서버 today/c/{서버}/tourneys(목록 shallow + 대회마다 st → 진행 중·끝난 대회만 통째 · 준비 중은 안 받음)
//   경기 안(판마다 챔피언·K/D/A·MVP·팟지) = 대회 결과 칸 res/{경기}/{게임} = {w, day} → 그 서버 today/c/{서버}/days/{day}/matches/{게임}(경기 기록 · 처음 한 번만 받아 둠)
//   ⚠️ 실시간 연결(SSE) 쓰지 말 것 — 서버 동시 접속 100에 셈(구경꾼이 선수 자리를 뺏음) · 짧은 REST는 안 셈 → 진행 중이면 30초마다 st·res·matches만 · 탭이 숨으면 멈춤
//   챔피언 그림 = Data Dragon(라이엇 허용 자료 · 2026-12-02 원문 확인) · 팟지 영상 = 중계 GET /clip/{id}?auth=(기본 서버 익명 표식) · 대회 경기 영상은 앱 v0.1.331+가 tclips- 릴리스에 올림(1년) · 그 전 영상은 3일
//   🧪 ?demo=8 | 16 | rr = 서버 없이 가짜 대회(디자인 확인용 · 이름 전부 가짜)
//   🔒 NAME_MODE = 선수 이름 공개 방식(사장님 결정 대기) — 'name' 롤 이름(#태그 없이) · 'team' 팀 이름만(선수 칸 = 챔피언 이름)
(() => {
  const NAME_MODE = 'name';
  const POLL_MS = 30000, LIST_MS = 120000;
  const DEMO_CLIP = 'https://sohada2.github.io/today-naejeon/img/potg.mp4';
  const RELAY = 'https://today-naejeon-clips.shm2644.workers.dev';   // 영상 중계(worker/clips-proxy.js) GET /clip/{id}?auth=기본 서버 익명 표식 → GitHub 임시 주소로 넘김
  // 팟지 영상 = 효과 넣은 완성본(final mp4) 먼저 · 없으면 녹화 원본(clip) · 대회 경기 영상(keep) = 1년 · 그 밖 = 3일(중계 정리) → 지난 건 버튼 대신 안내
  const clipOf = p => { for (const m of [p && p.final, p && p.clip]) { if (!m || !m.gh) continue; const age = Date.now() - (m.at || 0); if (m.keep ? age < 360 * 86400e3 : age < 2 * 86400e3) return { id: Number(m.gh) }; return { gone: true }; } return null; };
  const $ = id => document.getElementById(id), B = window.TN_BASE, TT = window.tnTourney;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const Q = new URLSearchParams(location.search);
  const pm = location.pathname.match(/\/t\/([a-z0-9_-]{2,24})\/?$/i);
  const SID = ((pm && pm[1]) || Q.get('s') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  const DEMO = Q.get('demo');
  const S = { name: '', db: null, tok: null, list: {}, sel: Q.get('t') || null, view: 'home', team: null, match: null, round: null, mr: 'all', listAt: 0, at: 0, timer: null, T: null, R: null, recs: {}, champ: null, prevSc: {} };
  const fmtT = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ago = ms => { const s = Math.max(0, (Date.now() - ms) / 1000); return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : fmtT(ms); };
  const mmss = sec => sec ? `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}` : '';
  const pname = n => String(n || '?').split('#')[0].trim().slice(0, 16) || '?';
  const wide = () => matchMedia('(min-width:900px)').matches;
  const ICON = {
    home: '<path d="M3.5 10.5 12 4l8.5 6.5V20H15v-6H9v6H3.5z"/>',
    bracket: '<path d="M3 5h6v4H3zM3 15h6v4H3zM9 7h3v10H9M12 12h3M15 10h6v4h-6z"/>',
    matches: '<path d="M4 6h16M4 12h16M4 18h11"/>',
    teams: '<path d="M12 3.5 19.5 6v5.5c0 4.4-3.1 7.9-7.5 9-4.4-1.1-7.5-4.6-7.5-9V6z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${ICON[k]}</svg>`;
  const VIEWS = [['home', '홈'], ['bracket', '대진표'], ['matches', '경기'], ['teams', '팀']];

  // ── 챔피언(Data Dragon · 한국어 이름) ──
  async function loadChamps() {
    if (S.champ) return;
    try {
      const v = (await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json())[0];
      const j = await (await fetch(`https://ddragon.leagueoflegends.com/cdn/${v}/data/ko_KR/champion.json`)).json();
      const m = {}; for (const c of Object.values(j.data || {})) m[c.key] = { id: c.id, name: c.name };
      S.champ = { v, m };
    } catch (_) { S.champ = { v: null, m: {} }; }
  }
  const ch = id => (S.champ && S.champ.m[String(id)]) || null;
  const chIcon = id => { const c = ch(id); return c && S.champ.v ? `https://ddragon.leagueoflegends.com/cdn/${S.champ.v}/img/champion/${c.id}.png` : ''; };
  const chSplash = id => { const c = ch(id); return c ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${c.id}_0.jpg` : ''; };
  const chName = (id, fb) => (ch(id) || {}).name || fb || '';
  const cimg = (id, cls) => { const u = chIcon(id); return u ? `<img class="ci${cls ? ' ' + cls : ''}" src="${esc(u)}" alt="" loading="lazy">` : `<span class="ci${cls ? ' ' + cls : ''} none"></span>`; };

  // ── 읽기 ──
  const dbUrl = () => S.db ? S.db.url : B.db;
  const get = p => window.tnGet(dbUrl(), S.tok, p);
  async function loadList(force) {
    if (DEMO) return;
    const base = `today/c/${SID}/tourneys`;
    const r = await fetch(`${dbUrl()}/${base}.json?shallow=true&auth=${S.tok}`);
    if (r.status === 401) throw new Error('읽기 권한이 없습니다');
    const ks = r.ok ? await r.json() : null;
    const ids = ks && typeof ks === 'object' ? Object.keys(ks) : [];
    for (const k of Object.keys(S.list)) if (!ids.includes(k)) delete S.list[k];
    await Promise.all(ids.map(async tid => {
      const st = await get(`${base}/${tid}/st`).catch(() => null);
      const c = S.list[tid];
      if (st !== 'live' && st !== 'done') { delete S.list[tid]; return; }
      if (!c || c.st !== st || force) { const t = await get(`${base}/${tid}`).catch(() => null); if (t && t.name && t.matches) S.list[tid] = t; else delete S.list[tid]; }
    }));
    S.listAt = Date.now();
  }
  async function refreshLive() {
    const t = S.list[S.sel]; if (DEMO || !t || t.st !== 'live') return false;
    const base = `today/c/${SID}/tourneys/${S.sel}`;
    const [st, res, matches] = await Promise.all([get(`${base}/st`), get(`${base}/res`), get(`${base}/matches`)]);
    if (st !== t.st) { await loadList(true); return true; }
    const n = Object.assign({}, t); if (res) n.res = res; else delete n.res; if (matches) n.matches = matches;
    const changed = JSON.stringify([n.res, n.matches]) !== JSON.stringify([t.res, t.matches]);
    S.list[S.sel] = n; return changed;
  }
  // 경기 기록 = 판마다 한 번만 받음(끝난 판 기록은 안 바뀜 · 투표가 늦게 붙는 MVP는 6분 뒤 한 번 더)
  async function loadRecs() {
    if (!S.T || DEMO) return false;
    const want = [];
    for (const g of Object.values(S.T.res || {})) for (const [gid, x] of Object.entries(g || {})) { const c = S.recs[gid]; if (x && x.day && (!c || (!c.r && Date.now() - c.at > 60e3) || (c.r && !c.r.mvp && Date.now() - c.at > 360e3 && Date.now() - (x.at || 0) < 6 * 3600e3))) want.push([gid, x.day]); }
    if (!want.length) return false;
    await Promise.all(want.slice(0, 40).map(async ([gid, day]) => { const r = await get(`today/c/${SID}/days/${day}/matches/${gid}`).catch(() => null); S.recs[gid] = { r: r && typeof r === 'object' ? r : null, at: Date.now() }; }));
    return true;
  }
  const recOf = gid => (S.recs[gid] && S.recs[gid].r) || null;
  // 그 판 선수 줄을 두 팀으로(이긴 쪽 = res의 w) · 선수 이름 = 공개 방식대로
  function sides(m, g) {
    const r = recOf(g.gid); if (!r || !r.stats) return null;
    const P = (Array.isArray(r.stats) ? r.stats : Object.values(r.stats)).filter(Boolean);
    const winT = g.w, loseT = winT === m.a ? m.b : m.a, mvp = r.mvp ? String(r.mvp).toLowerCase() : null;
    const one = p => ({ n: NAME_MODE === 'team' || p.anon ? chName(p.championId, p.championName) : pname(p.summonerName), c: p.championId, cn: chName(p.championId, p.championName), k: p.kills || 0, d: p.deaths || 0, a: p.assists || 0, dmg: p.damage || 0, mvp: !!(mvp && pname(p.summonerName).toLowerCase() === pname(mvp).toLowerCase()) });
    const w = P.filter(p => p.isWin).map(one), l = P.filter(p => !p.isWin).map(one);
    return { [winT]: w, [loseT]: l, rec: r };
  }
  // 팀 대표 챔피언 = 이 대회에서 가장 많이 고른 챔피언(같으면 피해량 합이 큰 쪽) — 대결 화면 배경
  function signature(tid) {
    const cnt = {};
    for (const m of allM()) { if (m.a !== tid && m.b !== tid) continue; for (const g of m.games) { const sd = sides(m, g); if (!sd || !sd[tid]) continue; for (const p of sd[tid]) { const c = cnt[p.c] = cnt[p.c] || { n: 0, d: 0 }; c.n++; c.d += p.dmg; } } }
    const best = Object.entries(cnt).sort((a, b) => b[1].n - a[1].n || b[1].d - a[1].d)[0];
    return best ? best[0] : null;
  }

  // ── 도우미 ──
  const HUES = [205, 352, 158, 32, 268, 188, 118, 312, 8, 48, 232, 140, 290, 172, 22, 250];
  const hueOf = id => { const tm = S.T && S.T.teams && S.T.teams[id]; if (!tm) return 210; const seed = Number(tm.seed) || (Object.keys(S.T.teams).indexOf(id) + 1); return HUES[(seed - 1) % HUES.length]; };
  function em(id) {
    const T = S.T, tm = id && T.teams && T.teams[id]; if (!tm) return `<span class="em tbd"><span>?</span></span>`;
    const champ = S.R && S.R.champ && S.R.champ.id === id, lab = String(tm.tag || tm.name || '?').trim().slice(0, tm.tag ? 3 : 1);
    return `<span class="em${champ ? ' gold' : ''}" style="--h:${hueOf(id)}"><span>${esc(lab)}</span></span>`;
  }
  const BO = bo => TT.BO_KO(bo);
  const stLabel = m => m.how === 'bye' ? '부전승' : m.how === 'admin' ? '운영자 판정' : { wait: '앞 경기 대기', ready: '대기', live: '진행 중', done: '끝', void: '-' }[m.state] || '';
  const mTitle = m => { const r = S.R.byRound.find(x => x.r === m.r); return r && r.matches.length > 1 ? `${m.rn} ${m.no}경기` : m.rn; };
  const lastAt = m => m.games.length ? m.games[m.games.length - 1].at : 0;
  const allM = () => S.R.byRound.flatMap(r => r.matches);
  const real = () => allM().filter(m => m.how !== 'bye' && m.state !== 'void');
  function feeder(m, side) { const raw = S.T.matches[m.id] || {}, f = side === 'a' ? raw.fa : raw.fb; return f && S.R.matches[f] ? `${mTitle(S.R.matches[f])} 승자` : '미정'; }
  function nextOf(m) { if (S.T.fmt === 'rr') return ''; const nx = Object.entries(S.T.matches || {}).find(([, x]) => x.fa === m.id || x.fb === m.id); return nx && S.R.matches[nx[0]] ? mTitle(S.R.matches[nx[0]]) : ''; }
  function teamRec() {
    const rec = {}; for (const id of Object.keys(S.T.teams || {})) rec[id] = { w: 0, l: 0, out: null };
    for (const m of allM()) { if (m.state !== 'done' || m.how === 'bye' || !m.win || !rec[m.win] || !rec[m.lose]) continue; rec[m.win].w++; rec[m.lose].l++; if (S.T.fmt !== 'rr') rec[m.lose].out = m.rn; }
    return rec;
  }
  function teamStatus(id, r) {
    if (S.R.champ && S.R.champ.id === id) return ['c', '우승'];
    if (S.T.fmt === 'rr') { const p = (S.R.standings || []).find(x => x.id === id); return ['in', p ? `${p.rank}위` : '']; }
    return r.out ? ['out', `${r.out} 탈락`] : S.T.st === 'live' ? ['in', '진출 중'] : ['', ''];
  }
  const small = t => `<small>${esc(t)}</small>`;
  // 경기 한 줄(홈·경기 화면) — 줄을 누르면 경기 상세 · 팀 이름을 누르면 팀
  function row(m, title) {
    const c = id => m.win ? (m.win === id ? 'win' : 'lose') : '';
    const side = (id, tm, s) => tm ? `<div class="${s}" data-team="${esc(id)}">${s === 'a' ? `<span class="${c(id)}">${esc(tm.name)}</span>${em(id)}` : `${em(id)}<span class="${c(id)}">${esc(tm.name)}</span>`}</div>` : `<div class="${s}"><span class="tbd">${esc(feeder(m, s))}</span></div>`;
    let sc;
    if (m.how === 'admin') sc = `<span class="s">${small('판정')}</span>`;
    else if (m.ta && m.tb && (m.games.length || m.state === 'done')) sc = `<span class="s"><span class="${c(m.a)}">${m.sa}</span><i>:</i><span class="${c(m.b)}">${m.sb}</span>${m.state === 'live' ? '<span class="lvt">LIVE</span>' : ''}</span>`;
    else sc = `<span class="s">${small(m.state === 'ready' ? 'vs' : '대기')}</span>`;
    const w = m.state === 'done' || m.state === 'live' ? fmtT(lastAt(m)) : BO(m.bo);
    return `<div class="mr" data-match="${esc(m.id)}"><div class="w"><b>${esc(title || mTitle(m))}</b>${esc(w)}</div>${side(m.a, m.ta, 'a')}${sc}${side(m.b, m.tb, 'b')}</div>`;
  }
  const head = (k, h, sub) => `<div class="vh"><div><div class="k">${k}</div><h1>${h}</h1></div><span class="sp"></span><span class="sub">${esc(sub || '')}</span></div>`;

  // ── 대결 화면(VS) — 두 팀 대표 챔피언 일러스트를 비스듬히 나눠 깔고 팀 색을 입힘 · 판 칸 = 판마다 이긴 팀 색 ──
  function vs(m, big) {
    const lv = m.state === 'live', done = m.state === 'done', sa = signature(m.a), sb = signature(m.b);
    const bg = (id, sig, side) => `<div class="vs-${side}" style="--h:${hueOf(id)}">${sig ? `<img src="${esc(chSplash(sig))}" alt="" loading="lazy">` : ''}</div>`;
    const flash = S.prevSc[m.id] && S.prevSc[m.id] !== `${m.sa}:${m.sb}` ? ' flash' : '';
    S.prevSc[m.id] = `${m.sa}:${m.sb}`;
    const team = (id, tm, side) => `<div class="vs-t ${side}${m.win && m.win !== id ? ' lose' : ''}"${tm ? ` data-team="${esc(id)}"` : ''}>${em(id)}<b>${tm ? esc(tm.name) : esc(feeder(m, side))}</b><small>${tm ? `SEED ${esc(S.T.teams[id].seed || '-')}` : ''}${m.win === id ? ' · <em>WIN</em>' : ''}</small></div>`;
    const pips = Array.from({ length: m.bo }, (_, i) => { const g = m.games[i]; if (g) return `<i class="w" style="--h:${hueOf(g.w)}" title="${i + 1}판 ${esc((S.T.teams[g.w] || {}).name || '')}">${i + 1}</i>`; if (lv && i === m.games.length) return `<i class="now">${i + 1}</i>`; return `<i>${i + 1}</i>`; }).join('');
    const mid = (m.ta && m.tb && (m.games.length || done)) ? `<div class="vs-sc${flash}"><span class="${m.sa > m.sb ? 'w' : ''}">${m.sa}</span><i>:</i><span class="${m.sb > m.sa ? 'w' : ''}">${m.sb}</span></div>` : `<div class="vs-x">VS</div>`;
    const sub = lv ? `<span class="g">GAME ${m.games.length + 1}</span>` : done ? '<span class="fin">FINAL</span>' : `<span>${esc(BO(m.bo))}</span>`;
    return `<div class="vs${big ? ' big' : ''}${lv ? ' live' : ''}"${big ? '' : ` data-match="${esc(m.id)}"`}><div class="vs-bg">${bg(m.a, sa, 'l')}${bg(m.b, sb, 'r')}<svg class="vs-cut" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="56" y1="-2" x2="44" y2="102"/></svg></div>`
      + `<div class="vs-top"><b>${esc(mTitle(m))}</b><span>${esc(BO(m.bo))}</span><span class="sp"></span>${lv ? '<span class="badge live">LIVE</span>' : done ? '<span class="badge done">끝</span>' : '<span class="badge next">다음</span>'}</div>`
      + `<div class="vs-m">${team(m.a, m.ta, 'a')}<div class="vs-c">${mid}${sub}</div>${team(m.b, m.tb, 'b')}</div>`
      + `<div class="vs-p">${pips}</div></div>`;
  }

  // ── 화면: 홈 ──
  function vHome() {
    const T = S.T, R = S.R, lv = T.st === 'live', ms = real();
    const done = ms.filter(m => m.state === 'done').length;
    const fmt = T.fmt === 'rr' ? '풀리그' : '싱글 토너먼트';
    const bo = T.fmt === 'rr' ? BO(T.bo) : (T.boF && T.boF !== T.bo ? `${BO(T.bo)} · 결승 ${BO(T.boF)}` : BO(T.bo));
    const steps = R.byRound.map(r => { const rr = r.matches.filter(m => m.how !== 'bye' && m.state !== 'void'), d = rr.filter(m => m.state === 'done').length; return { name: r.name, d, n: rr.length || 1, open: d < rr.length }; });
    const cur = steps.findIndex(s => s.open);
    let champ = '';
    if (R.champ) { const mem = Object.values((T.teams[R.champ.id] || {}).mem || {}).filter(x => x && x.r !== 'sub'), sig = signature(R.champ.id); champ = `<div class="champ" data-team="${esc(R.champ.id)}">${sig ? `<img class="champ-bg" src="${esc(chSplash(sig))}" alt="">` : ''}${em(R.champ.id)}<div><small>CHAMPION</small><b>${esc(R.champ.name)}</b>${NAME_MODE === 'team' ? '' : `<span>${mem.map(x => esc(pname(x.n))).join(' · ')}</span>`}</div></div>`; }
    const hero = `<div class="hero"><div class="k">${lv ? 'NOW PLAYING' : 'FINISHED'}</div><h2>${esc(T.name)}</h2>`
      + `<div class="meta"><span><b>${fmt}</b></span><span>${Object.keys(T.teams || {}).length}팀</span><span>${esc(bo)}</span><span>경기 <b class="num">${done}</b> / ${ms.length}</span></div>`
      + `<span class="badge ${lv ? 'live' : 'done'}">${lv ? 'LIVE' : '종료'}</span>`
      + (T.fmt === 'rr' ? '' : `<div class="steps">${steps.map((s, i) => `<div class="${i === cur ? 'cur' : ''}"><i><b style="width:${Math.round(s.d / s.n * 100)}%"></b></i><span>${esc(s.name)} ${s.d}/${s.n}</span></div>`).join('')}</div>`)
      + champ + `</div>`;
    let L = ms.filter(m => m.state === 'live'), k = 'LIVE', h = '지금 경기';
    if (!L.length) { L = ms.filter(m => m.state === 'ready' && m.ta && m.tb).slice(0, 2); k = 'NEXT'; h = '다음 경기'; }
    const boards = lv && L.length ? `<div class="sech"><span class="k">${k}</span><b>${h}</b></div><div class="vss">${L.map(m => vs(m)).join('')}</div>` : '';
    const recent = ms.filter(m => m.state === 'done' || m.state === 'live').sort((x, y) => lastAt(y) - lastAt(x)).slice(0, 5);
    const recentC = `<div class="card"><div class="ch"><span class="k">RESULTS</span><b>최근 결과</b><span class="sp"></span><button class="more" data-go="matches">전체 ›</button></div><div class="ml">${recent.length ? recent.map(m => row(m)).join('') : '<p class="none">아직 끝난 경기가 없습니다</p>'}</div></div>`;
    const pot = potgList().slice(0, 1).map(x => potgCard(x, true)).join('');
    let side2 = '';
    if (T.fmt === 'rr') side2 = `<div class="card"><div class="ch"><span class="k">STANDINGS</span><b>순위</b><span class="sp"></span><button class="more" data-go="bracket">전체 ›</button></div>${stdTable((R.standings || []).slice(0, 5))}</div>`;
    else if (lv) {
      const rec = teamRec(), alive = Object.keys(T.teams || {}).filter(id => !rec[id].out).sort((a, b) => (Number(T.teams[a].seed) || 99) - (Number(T.teams[b].seed) || 99));
      side2 = `<div class="card"><div class="ch"><span class="k">ALIVE</span><b>남은 팀 ${alive.length}</b><span class="sp"></span><button class="more" data-go="teams">팀 ›</button></div><div class="alive">${alive.map(id => `<button data-team="${esc(id)}">${em(id)}<b>${esc(T.teams[id].name)}</b></button>`).join('')}</div></div>`;
    }
    return head('TOURNAMENT', '홈', S.name ? S.name + ' 서버' : '').replace('class="vh"', 'class="vh hm"')
      + `<div class="home"><div>${hero}${boards}${pot ? `<div class="sech"><span class="k">HIGHLIGHT</span><b>최근 팟지</b></div>${pot}` : ''}</div><div>${recentC}${side2}</div></div>` + updLine() + mlegal();
  }
  // 팟지 목록(최근 판부터) = 경기 기록의 potg 카드
  function potgList() {
    const out = [];
    for (const m of allM()) for (const g of m.games) { const r = recOf(g.gid); if (r && r.potg && r.potg.championId) out.push({ m, g, p: r.potg, i: m.games.indexOf(g) + 1 }); }
    return out.sort((a, b) => (b.g.at || 0) - (a.g.at || 0));
  }
  function potgCard(x, withMatch) {
    const p = x.p, c = DEMO ? { id: 'demo' } : clipOf(p), clip = c && c.id ? String(c.id) : null, who = NAME_MODE === 'team' ? chName(p.championId, p.champ) : pname(p.name);
    const sp = (p.splash && /^https:\/\//.test(p.splash)) ? p.splash : chSplash(p.championId);
    return `<div class="pg"${clip ? ` data-clip="${esc(clip)}"` : ''}><img class="pg-bg" src="${esc(sp)}" alt="" loading="lazy"><div class="pg-in"><small>PLAY OF THE GAME${withMatch ? ` · ${esc(mTitle(x.m))} ${x.i}판` : ''}</small><b>${esc(p.label || '팟지')}</b><span>${cimg(p.championId)}${esc(who)} · ${esc(chName(p.championId, p.champ))}${(p.tags || []).length ? ' · ' + (p.tags || []).slice(0, 2).map(esc).join(' · ') : ''}</span></div>`
      + (clip ? `<span class="pg-play">${svg('play')}</span>` : `<span class="pg-note">${c && c.gone ? '영상 보관 기간이 지났습니다' : '영상 없음'}</span>`) + `</div>`;
  }
  const stdTable = st => `<table class="std"><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>판 득실</th></tr></thead><tbody>${st.map(p => `<tr class="${p.rank === 1 ? 'first' : ''}" data-team="${esc(p.id)}"><td><span class="rk">${p.rank}</span></td><td class="tm"><div>${em(p.id)}<span>${esc(p.name)}</span></div></td><td class="num">${p.w}</td><td class="num">${p.l}</td><td class="num gd">${p.gw}-${p.gl}</td></tr>`).join('')}</tbody></table>`;

  // ── 화면: 경기 상세 ──
  function vMatch() {
    const m = S.R.matches[S.match];
    if (!m) return `<div class="state"><b>없는 경기입니다</b>대진이 바뀌었을 수 있습니다.</div>`;
    const back = `<button class="back show" data-back="1">${svg('back')}뒤로</button>`;
    let body = '';
    if (m.how === 'bye') body = `<p class="none">부전승 경기입니다</p>`;
    else if (m.how === 'admin') body = `<p class="none">운영자가 승자를 정한 경기입니다</p>`;
    else if (!m.games.length) body = `<div class="card"><div class="ch"><span class="k">LINEUP</span><b>출전 팀</b></div><div class="lineup">${[m.a, m.b].map(id => lineup(id)).join('')}</div></div>`;
    else body = m.games.map((g, i) => gameCard(m, g, i + 1)).join('') + (m.state === 'live' ? `<div class="gcard wait"><b>GAME ${m.games.length + 1}</b><span>진행 중 · 끝나면 30초 안에 여기에 나옵니다</span></div>` : '');
    return back + vs(m, true) + `<div class="games">${body}</div>` + mlegal();
  }
  function lineup(id) {
    const tm = S.T.teams[id]; if (!tm) return `<div><p class="none">미정</p></div>`;
    const mem = Object.values(tm.mem || {}).filter(x => x && x.r !== 'sub');
    return `<div><div class="lu-h" data-team="${esc(id)}">${em(id)}<b>${esc(tm.name)}</b></div>${NAME_MODE === 'team' ? '' : `<ul>${mem.map(x => `<li>${esc(pname(x.n))}${x.r === 'cap' ? ' <i>C</i>' : ''}</li>`).join('')}</ul>`}</div>`;
  }
  function gameCard(m, g, n) {
    const sd = sides(m, g), r = sd && sd.rec, wt = S.T.teams[g.w] || {};
    const hd = `<div class="g-h"><b>GAME ${n}</b><span class="gw" style="--h:${hueOf(g.w)}">${esc(wt.name || '?')} 승리</span><span class="sp"></span><span>${r && r.gameTime ? '게임 시간 ' + mmss(r.gameTime) + ' · ' : ''}${esc(fmtT(g.at))}</span></div>`;
    if (!sd) return `<div class="gcard">${hd}<p class="none">${DEMO ? '' : '이 판의 상세 기록을 불러오는 중이거나 없습니다'}</p></div>`;
    const max = Math.max(1, ...[m.a, m.b].flatMap(id => (sd[id] || []).map(p => p.dmg)));
    const col = id => { const L = (sd[id] || []).slice().sort((a, b) => b.dmg - a.dmg); const tk = L.reduce((s, p) => s + p.k, 0);
      return `<div class="g-col${id === g.w ? ' win' : ''}"><div class="g-ct" data-team="${esc(id)}">${em(id)}<b>${esc((S.T.teams[id] || {}).name || '?')}</b><span class="num">${tk} 킬</span></div>${L.map(p => `<div class="pl">${cimg(p.c)}<div class="pl-n"><b>${esc(p.n)}${p.mvp ? '<em class="mvp">MVP</em>' : ''}</b><small>${esc(p.cn)}</small></div><span class="kda num">${p.k}/<i>${p.d}</i>/${p.a}</span><span class="dm"><i style="width:${Math.round(p.dmg / max * 100)}%;--h:${hueOf(id)}"></i><small class="num">${(p.dmg / 1000).toFixed(1)}k</small></span></div>`).join('')}</div>`; };
    const pot = r.potg && r.potg.championId ? potgCard({ m, g, p: r.potg, i: n }, false) : '';
    return `<div class="gcard">${hd}<div class="g-b">${col(m.a)}${col(m.b)}</div>${pot}</div>`;
  }

  // ── 화면: 대진표 ──
  function card(m) {
    const r = side => {
      const id = side === 'a' ? m.a : m.b, tm = side === 'a' ? m.ta : m.tb, sc = side === 'a' ? m.sa : m.sb;
      const cls = !tm ? ' tbd' : m.win ? (m.win === id ? ' win' : ' lose') : '';
      const label = tm ? esc(tm.name) : (m.how === 'bye' ? '부전승' : esc(feeder(m, side)));
      const showSc = tm && m.ta && m.tb && (m.games.length || m.state === 'done') && m.how !== 'admin';
      return `<div class="mc-r${cls}">${em(id)}<b>${label}</b><em>${showSc ? sc : (m.how === 'admin' && m.win === id ? 'W' : '')}</em></div>`;
    };
    const fin = S.T.fmt !== 'rr' && m.r === S.R.rounds, nx = nextOf(m), multi = S.R.byRound.find(x => x.r === m.r).matches.length > 1;
    return `<div class="mw" data-m="${esc(m.id)}"><div class="mc-cap"><span>${multi ? m.no + '경기' : '&nbsp;'}</span><span>${m.state === 'live' ? '<span class="lv">■ LIVE</span> · ' : ''}${esc(BO(m.bo))}${m.state === 'done' || m.how ? ' · ' + esc(stLabel(m)) : ''}</span></div>`
      + `<div class="mc${m.state === 'live' ? ' live' : ''}${fin ? ' fin' : ''}${m.how === 'bye' ? ' bye' : ''}"${m.how === 'bye' ? '' : ` data-match="${esc(m.id)}"`}>${r('a')}${r('b')}</div>` + (nx ? `<p class="nx">승자 → <b>${esc(nx)}</b></p>` : '') + `</div>`;
  }
  function vBracket() {
    const T = S.T, R = S.R, nT = Object.keys(T.teams || {}).length;
    if (T.fmt === 'rr') return head('STANDINGS', '순위 · 라운드', `풀리그 · ${nT}팀 · 시리즈 승 → 판 득실 순`)
      + `<div class="card">${stdTable(R.standings || [])}</div><div class="rr-rounds">${R.byRound.map(r => `<div><h3>${esc(r.name)}</h3>${r.matches.map(card).join('')}</div>`).join('')}</div>`;
    const open = R.byRound.find(r => r.matches.some(m => m.state !== 'done' && m.state !== 'void'));
    if (!S.round || !R.byRound.some(r => r.r === S.round)) S.round = (open || R.byRound[R.byRound.length - 1]).r;
    return head('BRACKET', '대진표', `싱글 토너먼트 · ${nT}팀 · 경기를 누르면 상세`)
      + `<div class="rtabs">${R.byRound.map(r => { const d = r.matches.filter(m => m.state === 'done').length; return `<button data-r="${r.r}" class="${r.r === S.round ? 'on' : ''}">${esc(r.name)}<small>${d}/${r.matches.length}</small></button>`; }).join('')}</div>`
      + `<div class="br-wrap"><div class="br" id="br">${R.byRound.map(r => `<div class="br-col${r.r === R.rounds ? ' fin' : ''}${r.r === S.round ? ' on' : ''}"><h3>${esc(r.name)}<small>${esc(BO(r.matches[0] ? r.matches[0].bo : T.bo))}</small></h3><div class="br-list">${r.matches.map(card).join('')}</div></div>`).join('')}<svg class="ln" id="br-ln"></svg></div></div>`;
  }
  // 대진표 선 = 앞 경기 카드 오른쪽 가운데 → 다음 경기 카드 왼쪽(그 팀 줄 높이) · 끝난 경기에서 나온 선 = 금색
  function lines() {
    const br = $('br'), svgEl = $('br-ln'); if (!br || !svgEl || !S.T || S.T.fmt === 'rr') return;
    if (getComputedStyle(svgEl).display === 'none') { svgEl.innerHTML = ''; return; }
    const o = br.getBoundingClientRect(), box = id => { const e = br.querySelector(`.mw[data-m="${CSS.escape(id)}"] .mc`); return e && e.getBoundingClientRect(); };
    svgEl.setAttribute('width', br.scrollWidth); svgEl.setAttribute('height', br.scrollHeight);
    let d = '', dw = '';
    for (const [id, raw] of Object.entries(S.T.matches || {})) {
      const to = box(id); if (!to) continue;
      [['fa', 0.25], ['fb', 0.75]].forEach(([k, f]) => {
        const src = raw[k] && box(raw[k]); if (!src) return;
        const x1 = src.right - o.left, y1 = src.top + src.height / 2 - o.top, x2 = to.left - o.left, y2 = to.top + to.height * f - o.top, mx = x1 + (x2 - x1) / 2;
        const p = `M${x1} ${y1}H${mx}V${y2}H${x2}`, sm = S.R.matches[raw[k]];
        if (sm && sm.state === 'done' && sm.how !== 'bye') dw += p; else d += p;
      });
    }
    svgEl.innerHTML = `<path d="${d}" fill="none" stroke="#2c3843" stroke-width="1.5"/><path d="${dw}" fill="none" stroke="rgba(214,179,106,0.65)" stroke-width="1.5"/>`;
  }

  // ── 화면: 경기 목록 ──
  function vMatches() {
    const R = S.R, ms = real(), lvN = ms.filter(m => m.state === 'live').length, pots = potgList();
    const chips = [['all', '전체', ms.length]].concat(lvN ? [['live', '진행 중', lvN]] : []).concat(pots.length ? [['potg', '팟지', pots.length]] : []).concat(R.byRound.map(r => ['r' + r.r, r.name, r.matches.filter(m => m.how !== 'bye' && m.state !== 'void').length]).filter(c => c[2]));
    if (!chips.some(c => c[0] === S.mr)) S.mr = 'all';
    const top = head('MATCHES', '경기 일정 · 결과', `끝난 경기 ${ms.filter(m => m.state === 'done').length} / ${ms.length} · 경기를 누르면 상세`)
      + `<div class="chips">${chips.map(c => `<button data-mr="${c[0]}" class="${c[0] === S.mr ? 'on' : ''}">${esc(c[1])}<em>${c[2]}</em></button>`).join('')}</div>`;
    if (S.mr === 'potg') return top + `<div class="pgrid">${pots.map(x => potgCard(x, true)).join('')}</div>` + mlegal();
    let groups;
    if (S.mr === 'live') groups = [{ name: '진행 중', ms: ms.filter(m => m.state === 'live'), full: true }];
    else groups = R.byRound.filter(r => S.mr === 'all' || S.mr === 'r' + r.r).map(r => ({ name: r.name, sub: BO(r.matches[0] ? r.matches[0].bo : S.T.bo), ms: r.matches.filter(m => m.how !== 'bye' && m.state !== 'void') })).filter(g => g.ms.length);
    if (S.mr === 'all') groups.reverse();   // 최근 라운드 먼저
    return top + `<div class="mgrid">${groups.map(g => `<div class="card"><div class="ch"><b>${esc(g.name)}</b><span class="sp"></span>${g.sub ? `<span class="more">${esc(g.sub)}</span>` : ''}</div><div class="ml">${g.ms.map(m => row(m, g.full ? mTitle(m) : (g.ms.length > 1 ? m.no + '경기' : m.rn))).join('')}</div></div>`).join('')}</div>` + mlegal();
  }

  // ── 화면: 팀(넓은 화면 = 목록 + 상세 · 좁은 화면 = 목록 → 누르면 상세가 화면 전체) ──
  function vTeams() {
    const T = S.T, rec = teamRec();
    const ids = Object.keys(T.teams || {}).sort((a, b) => (Number(T.teams[a].seed) || 99) - (Number(T.teams[b].seed) || 99));
    if (wide() && (!S.team || !T.teams[S.team])) S.team = (S.R.champ && S.R.champ.id) || ids[0];
    const list = ids.map(id => { const [c, t] = teamStatus(id, rec[id]); return `<button class="ti${id === S.team ? ' on' : ''}" data-team="${esc(id)}">${em(id)}<div><b>${esc(T.teams[id].name)}</b><small class="${c}">${esc(t || '시드 ' + (T.teams[id].seed || '-'))}</small></div><span class="rec">${rec[id].w}-${rec[id].l}</span></button>`; }).join('');
    const det = S.team && T.teams[S.team] ? teamDetail(S.team, rec) : '';
    return head('TEAMS', '참가 팀', `${ids.length}팀`) + `<div class="tm"><div class="tl">${list}</div><div class="tdw${det && !wide() ? ' open' : ''}">${det}</div></div>` + mlegal();
  }
  function teamDetail(id, rec) {
    const T = S.T, tm = T.teams[id], r = rec[id], [c, st] = teamStatus(id, r), ORD = { cap: 0, '': 1, sub: 2 };
    const mem = Object.values(tm.mem || {}).filter(Boolean).sort((a, b) => (ORD[a.r || ''] - ORD[b.r || '']) || String(a.n).localeCompare(String(b.n), 'ko'));
    // 선수별 이 대회 챔피언(많이 고른 순 3개) — 경기 기록에서
    const pc = {};
    for (const m of allM()) { if (m.a !== id && m.b !== id) continue; for (const g of m.games) { const sd = sides(m, g); for (const p of (sd && sd[id]) || []) { const k = p.n.toLowerCase(), o = pc[k] = pc[k] || {}; o[p.c] = (o[p.c] || 0) + 1; } } }
    const champsOf = n => Object.entries(pc[pname(n).toLowerCase()] || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cid]) => cimg(cid, 'sm')).join('');
    const sig = signature(id);
    const path = allM().filter(m => (m.a === id || m.b === id) && m.how !== 'bye').map(m => {
      const mine = m.a === id, opp = mine ? m.b : m.a, otm = mine ? m.tb : m.ta, me = mine ? m.sa : m.sb, ot = mine ? m.sb : m.sa;
      const wl = m.state === 'done' ? (m.win === id ? ['w', 'W'] : ['l', 'L']) : m.state === 'live' ? ['lv', 'LIVE'] : ['', '–'];
      const sc = m.how === 'admin' ? small('판정') : (m.games.length || m.state === 'done') ? `${me}:${ot}` : small(BO(m.bo));
      return `<div class="pr" data-match="${esc(m.id)}"><span class="r">${esc(mTitle(m))}</span><span class="wl ${wl[0]}">${wl[1]}</span><span class="o">${em(opp)}<span>${otm ? esc(otm.name) : esc(feeder(m, mine ? 'b' : 'a'))}</span></span><span class="s">${sc}</span></div>`;
    }).join('');
    const bye = allM().some(m => (m.a === id || m.b === id) && m.how === 'bye');
    return `<button class="back" data-back="1">${svg('back')}팀 목록</button><div class="card td" style="--h:${hueOf(id)}">${sig ? `<img class="td-bg" src="${esc(chSplash(sig))}" alt="">` : ''}<div class="td-h">${em(id)}<div><small>SEED ${esc(tm.seed || '-')}${tm.tag ? ' · ' + esc(tm.tag) : ''}</small><h2>${esc(tm.name)}</h2><div class="st">${c === 'c' ? '<b>우승</b> · ' : st ? esc(st) + ' · ' : ''}<span class="num">${r.w}</span>승 <span class="num">${r.l}</span>패${sig ? ` · 대표 챔피언 ${esc(chName(sig))}` : ''}</div></div></div>`
      + `<div class="td-g">${NAME_MODE === 'team' ? '' : `<div><h3>ROSTER · 선수</h3><ul class="roster">${mem.map(x => `<li class="${x.r === 'sub' ? 'sub' : ''}"><span>${esc(pname(x.n))}</span><span class="pc">${champsOf(x.n)}</span>${x.r === 'cap' ? '<i class="cap">CAPTAIN</i>' : x.r === 'sub' ? '<i>SUB</i>' : ''}</li>`).join('') || '<li><span style="color:var(--ink-3)">등록된 선수 없음</span></li>'}</ul></div>`}`
      + `<div${NAME_MODE === 'team' ? ' style="grid-column:1/-1"' : ''}><h3>MATCHES · 경기</h3><div class="path">${bye ? `<div class="pr"><span class="r">${esc(S.R.byRound[0].name)}</span><span class="wl w">W</span><span class="o"><span style="color:var(--ink-3)">부전승</span></span><span></span></div>` : ''}${path || '<p class="none">경기 없음</p>'}</div></div></div></div>`;
  }

  const updLine = () => S.T && S.T.st === 'live' && !DEMO ? `<p class="upd">30초마다 새로 고침 · 마지막 ${fmtT(S.at || Date.now())}</p>` : '';
  const mlegal = () => `<div class="mlegal">${$('legaltpl').innerHTML}</div>`;

  // ── 틀(왼쪽 메뉴·아래 탭 바·대회 고르기) ──
  function tourneyIds() { return Object.keys(S.list).sort((a, b) => (S.list[a].st === 'live' ? 0 : 1) - (S.list[b].st === 'live' ? 0 : 1) || (S.list[b].at || 0) - (S.list[a].at || 0)); }
  function shell() {
    const ids = tourneyIds(), T = S.T, navOn = S.view === 'match' ? 'matches' : S.view;
    const tb = id => `<button class="tbtn${id === S.sel ? ' on' : ''}" data-t="${esc(id)}"><i class="dot${S.list[id].st === 'live' ? '' : ' off'}"></i><span>${esc(S.list[id].name)}</span></button>`;
    $('tlist').innerHTML = ids.length ? `<small>대회</small>${ids.map(tb).join('')}` : '';
    $('tmenu').innerHTML = ids.map(tb).join('');
    $('ttchev').hidden = ids.length < 2;
    $('tname2').textContent = T ? T.name : '대회';
    $('tbadge2').innerHTML = T ? `<span class="badge ${T.st === 'live' ? 'live' : 'done'}">${T.st === 'live' ? 'LIVE' : '종료'}</span>` : '';
    const lvN = T ? real().filter(m => m.state === 'live').length : 0;
    const cnt = { matches: lvN ? `<em class="lv">${lvN} LIVE</em>` : '', teams: T ? `<em>${Object.keys(T.teams || {}).length}</em>` : '' };
    $('nav').innerHTML = `<small>MENU</small>` + VIEWS.map(([k, n]) => `<button data-go="${k}" class="${navOn === k ? 'on' : ''}">${svg(k)}${n}${cnt[k] || ''}</button>`).join('');
    $('tabbar').innerHTML = VIEWS.map(([k, n]) => `<button data-go="${k}" class="${navOn === k ? 'on' : ''}">${svg(k)}${n}${k === 'matches' && lvN ? '<i></i>' : ''}</button>`).join('');
  }
  function draw(anim) {
    const ids = tourneyIds();
    if (!S.sel || !S.list[S.sel]) S.sel = ids[0] || null;
    S.T = S.sel ? S.list[S.sel] : null; S.R = S.T ? TT.resolve(S.T) : null;
    shell();
    const v = $('view');
    if (!S.T) { v.innerHTML = `<div class="state"><b>아직 공개된 대회가 없습니다</b>운영진이 대회를 시작하면 여기에 대진표가 나옵니다.</div>` + mlegal(); return; }
    document.title = `${S.T.name} · ${S.name || '투데이 내전'}`;
    const keep = anim ? 0 : v.scrollTop;
    const html = { home: vHome, bracket: vBracket, matches: vMatches, teams: vTeams, match: vMatch }[S.view]();
    v.innerHTML = `<div class="${anim ? 'page' : ''}">${html}</div>`;
    v.scrollTop = keep;
    if (S.view === 'bracket') requestAnimationFrame(lines);
  }
  function fail(t, m) { $('svname').textContent = $('svname2').textContent = t; $('tname2').textContent = ''; $('view').innerHTML = `<div class="state"><b>${esc(t)}</b>${esc(m)}</div>`; }

  // 주소 끝(#bracket · #teams/t3 · #match/r2m0) = 지금 화면 → 휴대폰 뒤로 가기가 앱처럼 동작
  function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1)).split('/');
    if (h[0] === 'match' && h[1]) { S.view = 'match'; S.match = h[1]; return; }
    S.view = VIEWS.some(v => v[0] === h[0]) ? h[0] : 'home';
    S.team = S.view === 'teams' ? (h[1] || (wide() ? S.team : null)) : S.team;
  }
  function go(view, id) { const h = '#' + view + (id ? '/' + encodeURIComponent(id) : ''); if (location.hash !== h) location.hash = h; else { fromHash(); draw(true); } }
  addEventListener('hashchange', () => { fromHash(); $('tmenu').hidden = true; draw(true); });
  async function playClip(id) {
    const o = document.createElement('div'); o.className = 'vmodal'; o.innerHTML = `<div class="vbox"><p class="vmsg">영상을 불러오는 중입니다</p><button class="vx" aria-label="닫기">✕</button></div>`;
    o.onclick = e => { if (e.target === o || e.target.closest('.vx')) o.remove(); }; document.body.appendChild(o);
    let u = DEMO_CLIP;
    if (!DEMO) { try { u = `${RELAY}/clip/${encodeURIComponent(id)}?auth=${encodeURIComponent(await window.tnAnon(B.key))}`; } catch (_) { o.querySelector('.vmsg').textContent = '영상을 불러오지 못했습니다'; return; } }
    const v = document.createElement('video'); v.controls = true; v.autoplay = true; v.playsInline = true; v.src = u;
    v.onerror = () => { const m = o.querySelector('.vmsg'); if (m) { m.textContent = '영상을 불러오지 못했습니다 · 보관 기간이 지났거나 아직 올라가지 않았을 수 있습니다'; m.hidden = false; } v.remove(); };
    v.onloadeddata = () => { const m = o.querySelector('.vmsg'); if (m) m.hidden = true; };
    o.querySelector('.vbox').prepend(v);
  }
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'); if (t) { S.sel = t.dataset.t; S.round = null; S.mr = 'all'; S.team = null; $('tmenu').hidden = true; const u = new URL(location.href); u.searchParams.set('t', S.sel); u.hash = ''; history.replaceState(null, '', u); fromHash(); draw(true); afterLoad(); return; }
    if (e.target.closest('#tt')) { if (tourneyIds().length > 1) $('tmenu').hidden = !$('tmenu').hidden; return; }
    if (!e.target.closest('#tmenu')) $('tmenu').hidden = true;
    if (e.target.closest('[data-back]')) { if (history.length > 1) history.back(); else go(S.view === 'match' ? 'matches' : 'teams'); return; }
    const cl = e.target.closest('[data-clip]'); if (cl) { playClip(cl.dataset.clip); return; }
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    const r = e.target.closest('[data-r]'); if (r) { S.round = Number(r.dataset.r); draw(); return; }
    const c = e.target.closest('[data-mr]'); if (c) { S.mr = c.dataset.mr; draw(); return; }
    const tm = e.target.closest('[data-team]'); if (tm && S.T && S.T.teams[tm.dataset.team]) { go('teams', tm.dataset.team); return; }
    const mt = e.target.closest('[data-match]'); if (mt && S.R && S.R.matches[mt.dataset.match]) go('match', mt.dataset.match);
  });
  let rz = 0, wasWide = wide();
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (wide() !== wasWide) { wasWide = wide(); draw(); } else if (S.view === 'bracket') lines(); }, 120); });

  // ── 새로 고침(진행 중일 때만 · 창이 보일 때만) ──
  async function afterLoad() { try { if (await loadRecs()) draw(); } catch (_) {} }
  function schedule() {
    clearTimeout(S.timer); if (DEMO) return;
    S.timer = setTimeout(async () => {
      if (document.hidden) return schedule();
      try {
        const ch = Date.now() - S.listAt >= LIST_MS ? (await loadList(false), true) : await refreshLive();
        S.at = Date.now(); const rc = await loadRecs();
        if (ch || rc) draw(); else { const u = document.querySelector('.upd'); if (u) u.textContent = `30초마다 새로 고침 · 마지막 ${fmtT(S.at)}`; }
      } catch (_) {}
      schedule();
    }, POLL_MS);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !DEMO) { clearTimeout(S.timer); S.timer = setTimeout(schedule, 0); } });

  const OPEN_AT = Date.parse('2026-12-09T00:00:00+09:00');   // 🔒 대회 페이지 공개 = 개인정보 처리방침 제7조 ⑦ 시행일(2026-12-02 공지)
  async function main() {
    fromHash();
    $('legal').innerHTML = $('legaltpl').innerHTML;
    const champs = loadChamps();
    if (DEMO) { S.name = '큐'; window.tnLook('queue', S.name, $('logo')); window.tnLook('queue', S.name, $('logo2')); $('svname').textContent = $('svname2').textContent = '큐 서버 · 예시 대회'; S.list = demo(DEMO); await champs; draw(true); return; }
    if (!SID || SID.length < 2) { fail('대회 주소가 올바르지 않습니다', '받은 대회 페이지 링크를 그대로 열어 주세요.'); return; }
    if (Date.now() < OPEN_AT) { fail('대회 페이지는 12월 9일부터 공개됩니다', '개인정보 처리방침 변경(대회 페이지 공개)이 시행된 뒤에 대진표와 경기 기록이 나옵니다.'); return; }
    try {
      const btok = await window.tnAnon(B.key);
      const info = await window.tnGet(B.db, btok, `today/communities/${SID}`);
      if (!info || !info.name) { fail('없는 서버입니다', '대회 주소를 다시 확인해 주세요.'); return; }
      S.name = String(info.name).slice(0, 20);
      window.tnLook(SID, S.name, $('logo')); window.tnLook(SID, S.name, $('logo2'));
      $('svname').textContent = $('svname2').textContent = `${S.name} 서버`;
      S.db = window.tnCdb(info); S.tok = S.db ? await window.tnAnon(S.db.key) : btok;
      await loadList(true); S.at = Date.now(); await champs; draw(true); afterLoad(); schedule();
    } catch (e) { fail('대회를 불러오지 못했습니다', '인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요. (' + (e && e.message || '오류') + ')'); }
  }

  // ── 🧪 가짜 대회(?demo=8|16|rr) — 이름은 전부 지어낸 것 · 경기 기록(챔피언·K/D/A·MVP·팟지)도 지어냄 ──
  function demo(kind) {
    const TN = ['불꽃', '번개', '서리', '바람', '파도', '그림자', '강철', '태양', '달빛', '천둥', '용암', '안개', '별빛', '폭풍', '얼음', '열두글자팀이름열두글자'];
    const PN = ['하늘빛', '새벽', '노을', '은하수', '별똥별', '모래알', '솔바람', '물결', '여우비', '꽃샘', '단풍잎', '눈송이', '아침해', '보름달', '구름'];
    const CH = [103, 222, 157, 64, 412, 51, 99, 238, 86, 89, 360, 145, 81, 117, 887, 141, 234, 523, 777, 875, 147, 350, 498, 497, 236, 267, 21, 22, 25, 54];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const n = kind === '16' ? 16 : kind === 'rr' ? 6 : 8, teams = {}, ids = [];
    for (let i = 0; i < n; i++) {
      const id = 't' + i, mem = {}; ids.push(id);
      for (let j = 0; j < 6; j++) mem['p' + i + j] = { n: `${PN[(i * 3 + j) % PN.length]}${(i * 7 + j * 3) % 90 + 10}#KR${j}`, r: j === 0 ? 'cap' : j === 5 ? 'sub' : '' };
      teams[id] = { name: TN[i % TN.length], seed: i + 1, mem };
    }
    const fav = {}; ids.forEach((id, i) => { fav[id] = [CH[(i * 5) % CH.length], CH[(i * 5 + 1) % CH.length], CH[(i * 5 + 2) % CH.length], CH[(i * 5 + 3) % CH.length], CH[(i * 5 + 4) % CH.length]]; });
    const now = Date.now(), fmt = kind === 'rr' ? 'rr' : 'se';
    const T = { name: kind === 'rr' ? '큐 겨울 리그' : kind === '16' ? '큐 멸망전 시즌 1' : '가을 멸망전', fmt, bo: kind === 'rr' ? 1 : (kind === '16' ? 1 : 3), boF: kind === 'rr' ? undefined : (kind === '16' ? 3 : 5), st: 'live', at: now, teams };
    T.matches = fmt === 'rr' ? TT.makeRR(ids, T.bo) : TT.makeSE(ids, T.bo, T.boF);
    T.res = {}; let k = 0, t0 = now - 3 * 3600e3;
    const LBL = [['트리플킬', ['체력 18%']], ['더블킬', ['에이스']], ['쿼드라킬', ['딜량 1위']], ['펜타킬', ['체력 9%', '에이스']], ['더블킬', ['바론 한타']]];
    const mkRec = (mid, w, l, gid) => {
      const mm = T.matches[mid], used = new Set(), pick = id => { let c = fav[id][ri(0, 4)]; if (used.has(c)) c = CH.find(x => !used.has(x)); used.add(c); return c; };
      const side = (id, win) => Object.values(teams[id].mem).filter(x => x.r !== 'sub').map(x => ({ summonerName: x.n.split('#')[0], championId: pick(id), kills: ri(win ? 4 : 1, win ? 14 : 8), deaths: ri(win ? 1 : 4, win ? 7 : 12), assists: ri(3, 18), damage: ri(9000, 42000), isWin: win, teamId: win ? 100 : 200 }));
      const stats = side(w, true).concat(side(l, false)), top = stats.filter(p => p.isWin).sort((a, b) => (b.kills + b.assists) / Math.max(1, b.deaths) - (a.kills + a.assists) / Math.max(1, a.deaths))[0];
      const star = stats.filter(p => p.isWin).sort((a, b) => b.kills - a.kills)[0], L = LBL[ri(0, LBL.length - 1)];
      S.recs[gid] = { r: { stats, winner: mm.a === w ? 'teamA' : 'teamB', gameTime: ri(1080, 1860), mvp: top.summonerName, potg: { name: star.summonerName, championId: star.championId, label: L[0], tags: L[1] } }, at: now };
    };
    const play = (mid, wins) => { T.res[mid] = {}; wins.forEach(w => { const gid = 'g' + (k++); T.res[mid][gid] = { w, at: t0 += 600e3, day: '2026-12-01', n: 1 }; }); };
    if (fmt === 'rr') {
      const order = Object.keys(T.matches).sort((a, b) => T.matches[a].r - T.matches[b].r || T.matches[a].i - T.matches[b].i);
      order.slice(0, 10).forEach((mid, i) => { const m = T.matches[mid]; play(mid, [(i % 3 === 0) ? m.b : m.a]); });
    } else {
      const rounds = TT.resolve(T).rounds;
      for (let r = 1; r <= rounds; r++) {
        const rm = TT.resolve(T).byRound[r - 1].matches, last = r === rounds - 1 || rounds === 1;
        rm.forEach((m, i) => {
          if (!m.a || !m.b || m.state === 'done') return;
          if (last && i === rm.length - 1) { play(m.id, [m.a]); return; }   // 진행 중 1:0
          if (last && i >= 1) return;
          const w = (i + r) % 3 === 0 ? m.b : m.a, l = w === m.a ? m.b : m.a;
          play(m.id, m.need === 1 ? [w] : m.need === 2 ? [w, l, w] : [w, w, l, w]);
        });
        if (last) break;
      }
    }
    const R0 = TT.resolve(T);   // 판마다 기록(진 팀 = 그 경기 상대)
    for (const m of Object.values(R0.matches)) for (const g of m.games) mkRec(m.id, g.w, g.w === m.a ? m.b : m.a, g.gid);
    const D = { demo1: T };
    if (kind !== 'rr') {
      const P = Object.assign(JSON.parse(JSON.stringify(T)), { name: '여름 멸망전', st: 'done', at: now - 90 * 86400e3 }); P.matches = TT.makeSE(ids.slice(0, 4), 1, 3); P.res = {};
      TT.resolve(P).byRound[0].matches.forEach(m => { P.res[m.id] = { a: { w: m.a, at: now - 90 * 86400e3 } }; });
      const f = TT.resolve(P).byRound[1].matches[0]; P.res[f.id] = { x: { w: f.a, at: now - 89 * 86400e3 }, y: { w: f.b, at: now - 89 * 86400e3 + 1 }, z: { w: f.a, at: now - 89 * 86400e3 + 2 } };
      D.demo0 = P;
    }
    return D;
  }
  main();
})();
