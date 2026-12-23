// 🏆 대회 페이지(tourney.html?s={서버}[&t={대회}] · /t/{서버}) — 앱처럼 화면을 탭으로 나눔: 홈 · 대진표 · 경기 · 팀 + 경기 상세(주소 끝 #bracket · #matches · #teams/{팀} · #match/{경기})
//   읽기 = 기본 서버 today/communities/{서버}(이름·전용 서버) → 그 서버 today/c/{서버}/tourneys(목록 shallow + 대회마다 st → 진행 중·끝난 대회만 통째 · 준비 중은 안 받음)
//   경기 안(판마다 챔피언·K/D/A·MVP·팟지) = 대회 결과 칸 res/{경기}/{게임} = {w, day} → 그 서버 today/c/{서버}/days/{day}/matches/{게임}(경기 기록 · 처음 한 번만 받아 둠)
//   ⚠️ 실시간 연결(SSE) 쓰지 말 것 — 서버 동시 접속 100에 셈(구경꾼이 선수 자리를 뺏음) · 짧은 REST는 안 셈 → 진행 중이면 30초마다 st·res·matches만 · 탭이 숨으면 멈춤
//   챔피언 그림 = Data Dragon(라이엇 허용 자료 · 2026-12-02 원문 확인) · 팟지 영상 = 중계 GET /clip/{id}?auth=(기본 서버 익명 표식) · 대회 경기 영상은 앱 v0.1.331+가 tclips- 릴리스에 올림(1년) · 그 전 영상은 3일
//   🧪 ?demo=8 | 16 | rr | ih(운영 내전) | sc(스크림) = 서버 없이 가짜 대회(디자인 확인용 · 이름 전부 가짜)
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
  const S = { name: '', db: null, tok: null, list: {}, sel: Q.get('t') || null, view: 'home', team: null, match: null, round: null, mr: 'all', listAt: 0, at: 0, timer: null, T: null, R: null, recs: {}, champ: null, prevSc: {}, logos: {}, doneSeen: {}, advQ: {}, brSeen: new Set(), adv: null, brRv: false, hf: 'all', hs: 'best', rs: 'kda' };
  const fmtT = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ago = ms => { const s = Math.max(0, (Date.now() - ms) / 1000); return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : fmtT(ms); };
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };   // 🔐 2026-12-23 경기 기록은 선수 앱이 씀 → 숫자 칸은 꼭 숫자로(글자·HTML이면 0)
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
    highlights: '<path d="M3.5 5.5h17v13h-17z"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>',
    records: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.2a3 3 0 0 0 2.9 4M16 6h2.8a3 3 0 0 1-2.9 4M12 13v4M8.5 20h7"/>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${ICON[k]}</svg>`;
  const VIEWS = [['home', '홈'], ['bracket', '대진표'], ['matches', '경기'], ['highlights', '하이라이트'], ['records', '기록실'], ['teams', '팀']];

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
  // 🖼️ 2026-12-02(사장님: 챔피언 그림 위치가 안 맞음) = 원본 일러스트(splash · 챔피언이 한쪽에 치우침) → **가운데 맞춘 일러스트(centered · 1280×720 · 챔피언이 가운데)** · 팟지 카드의 스킨 그림(potg.splashFor = CDragon splashPath)도 원래 가운데 맞춘 것
  const chSplash = id => { const c = ch(id); return c ? `https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${c.id}_0.jpg` : ''; };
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
      const [st, hid] = await Promise.all([get(`${base}/${tid}/st`).catch(() => null), get(`${base}/${tid}/hid`).catch(() => null)]);
      const c = S.list[tid];
      if ((st !== 'live' && st !== 'done') || hid) { delete S.list[tid]; return; }   // 🗄️ 숨긴 대회 = 운영 보드에서만
      if (!c || c.st !== st || force) { const t = await get(`${base}/${tid}`).catch(() => null); if (t && t.name && t.matches) { S.list[tid] = t; } else delete S.list[tid]; }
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
    const one = p => ({ n: NAME_MODE === 'team' || p.anon ? chName(p.championId, p.championName) : pname(p.summonerName), c: num(p.championId), cn: chName(p.championId, p.championName), k: num(p.kills), d: num(p.deaths), a: num(p.assists), dmg: num(p.damage), tk: num(p.taken), mvp: !!(mvp && pname(p.summonerName).toLowerCase() === pname(mvp).toLowerCase()) });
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
  const hueOf = id => { const tm = S.T && S.T.teams && S.T.teams[id]; if (!tm) return 210; if (tm.hue != null && tm.hue !== '' && isFinite(tm.hue)) return ((Math.round(Number(tm.hue)) % 360) + 360) % 360; /* 🎨 운영 보드에서 고른 팀 색 */ const seed = Number(tm.seed) || (Object.keys(S.T.teams).indexOf(id) + 1); return HUES[(seed - 1) % HUES.length]; };
  function em(id) {
    // 🔤 2026-12-02(사장님: 팀 문장보다 팀 이름을 타이포 느낌으로) = 글자 넣은 육각 문장을 없앰 → 팀 색 막대(.em.bar) + 이름을 굵게 기울인 글자로(스타일은 tourney.html)
    //   🗑️ 같은 날 팀 로고도 뺌(사장님: 로고는 따로 빼도 될 듯) = tlogos를 안 받음 · 팀 표시는 색 막대 하나
    const T = S.T, tm = id && T.teams && T.teams[id]; if (!tm) return `<span class="em bar tbd"></span>`;
    const champ = S.R && S.R.champ && S.R.champ.id === id;
    return `<span class="em bar${champ ? ' gold' : ''}" style="--h:${hueOf(id)}"></span>`;
  }
  // 🗓️ 경기 시작 시간 = 대회 칸 matches/{경기}/when(운영 보드에서 정함) · 남은 시간은 30초마다 글자만 바꿈
  const whenOf = m => Number(((S.T && S.T.matches) || {})[m.id] && S.T.matches[m.id].when) || 0;
  const cdTx = at => { const mn = Math.round((at - Date.now()) / 60000); if (mn <= 0) return mn > -180 ? '곧 시작' : '시작 시간 지남'; if (mn < 60) return `${mn}분 뒤`; const h = Math.floor(mn / 60); return h < 24 ? `${h}시간 ${mn % 60}분 뒤` : `${Math.floor(h / 24)}일 뒤`; };
  const whenHtml = m => { const w = whenOf(m); return w && m.state !== 'done' && m.state !== 'live' ? `<span class="when">${esc(fmtT(w))}<em class="cd" data-at="${w}">${esc(cdTx(w))}</em></span>` : ''; };
  setInterval(() => document.querySelectorAll('.cd[data-at]').forEach(e => { e.textContent = cdTx(Number(e.dataset.at)); }), 30000);
  const fmtN = n => Math.round(n || 0).toLocaleString('ko-KR');
  const BO = bo => TT.BO_KO(bo);
  const stLabel = m => m.how === 'bye' ? '부전승' : m.how === 'admin' ? '운영자 판정' : { wait: '앞 경기 대기', ready: '대기', live: '진행 중', done: '끝', void: '-' }[m.state] || '';
  const mTitle = m => { if (S.R.scrim) return '스크림'; const r = S.R.byRound.find(x => x.r === m.r); return r && r.matches.length > 1 ? `${m.rn} ${m.no}경기` : m.rn; };
  const lastAt = m => m.games.length ? m.games[m.games.length - 1].at : 0;
  const allM = () => S.R.byRound.flatMap(r => r.matches);
  const real = () => allM().filter(m => m.how !== 'bye' && m.state !== 'void');
  function feeder(m, side) { const raw = S.T.matches[m.id] || {}, f = side === 'a' ? raw.fa : raw.fb; return f && S.R.matches[f] ? `${mTitle(S.R.matches[f])} 승자` : '미정'; }
  function nextOf(m) { if (S.T.fmt !== 'se') return ''; const nx = Object.entries(S.T.matches || {}).find(([, x]) => x.fa === m.id || x.fb === m.id); return nx && S.R.matches[nx[0]] ? mTitle(S.R.matches[nx[0]]) : ''; }
  function teamRec() {
    const rec = {}; for (const id of Object.keys(S.T.teams || {})) rec[id] = { w: 0, l: 0, out: null };
    if (S.R.scrim) { for (const p of S.R.teamRec || []) for (const [id, x] of Object.entries(S.T.teams || {})) if (x && x.src === p.id) rec[id] = { w: p.w, l: p.l, out: null }; return rec; }   // 🥊 스크림 = 같은 팀의 판 승패를 모두 합침
    for (const m of allM()) { if (m.state !== 'done' || m.how === 'bye' || !m.win || !rec[m.win] || !rec[m.lose]) continue; rec[m.win].w++; rec[m.lose].l++; if (S.T.fmt === 'se') rec[m.lose].out = m.rn; }
    return rec;
  }
  function teamStatus(id, r) {
    if (S.R.champ && S.R.champ.id === id) return ['c', '우승'];
    if (S.T.fmt === 'ih') return ['', ''];   // 🎲 운영 내전 = 판마다 새 팀 · 팀 순위 없음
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
    const w = m.state === 'done' || m.state === 'live' ? fmtT(lastAt(m)) : whenOf(m) ? fmtT(whenOf(m)) : (S.R.scrim ? '시간 미정' : m.mode || BO(m.bo));
    return `<div class="mr" data-match="${esc(m.id)}"><div class="w"><b>${esc(title || mTitle(m))}</b>${esc(w)}</div>${side(m.a, m.ta, 'a')}${sc}${side(m.b, m.tb, 'b')}</div>`;
  }
  const head = (k, h, sub) => `<div class="vh"><div><div class="k">${k}</div><h1>${h}</h1></div><span class="sp"></span><span class="sub">${esc(sub || '')}</span></div>`;

  // ── 대결 화면(VS) — 두 팀 대표 챔피언 일러스트를 비스듬히 나눠 깔고 팀 색을 입힘 · 판 칸 = 판마다 이긴 팀 색 ──
  function vs(m, big) {
    const lv = m.state === 'live', done = m.state === 'done', sa = signature(m.a), sb = signature(m.b);
    const bg = (id, sig, side) => `<div class="vs-${side}" style="--h:${hueOf(id)}">${sig ? `<img src="${esc(chSplash(sig))}" alt="" loading="lazy">` : ''}</div>`;
    const flash = S.prevSc[m.id] && S.prevSc[m.id] !== `${m.sa}:${m.sb}` ? ' flash' : '';
    S.prevSc[m.id] = `${m.sa}:${m.sb}`;
    const team = (id, tm, side) => `<div class="vs-t ${side}${m.win && m.win !== id ? ' lose' : ''}${tm ? '' : ' tbd'}"${tm ? ` data-team="${esc(id)}" style="--h:${hueOf(id)}"` : ''}>${em(id)}<b>${tm ? esc(tm.name) : esc(feeder(m, side))}</b><small>${tm && S.T.fmt !== 'ih' ? `SEED ${esc(S.T.teams[id].seed || '-')}` : ''}${tm && m.win === id ? (S.T.fmt !== 'ih' ? ' · ' : '') + '<em>WIN</em>' : ''}</small></div>`;
    const pips = Array.from({ length: m.bo }, (_, i) => { const g = m.games[i]; if (g) return `<i class="w" style="--h:${hueOf(g.w)}" title="${i + 1}판 ${esc((S.T.teams[g.w] || {}).name || '')}">${i + 1}</i>`; if (lv && i === m.games.length) return `<i class="now">${i + 1}</i>`; return `<i>${i + 1}</i>`; }).join('');
    const mid = (m.ta && m.tb && (m.games.length || done)) ? `<div class="vs-sc${flash}"><span class="${m.sa > m.sb ? 'w' : ''}">${m.sa}</span><i>:</i><span class="${m.sb > m.sa ? 'w' : ''}">${m.sb}</span></div>` : `<div class="vs-x">VS</div>`;
    const wn = !lv && !done ? whenOf(m) : 0;
    const sub = lv ? `<span class="g">GAME ${m.games.length + 1}</span>` : done ? '<span class="fin">FINAL</span>' : wn ? `<span class="vs-when"><b>${esc(fmtT(wn))}</b><em class="cd" data-at="${wn}">${esc(cdTx(wn))}</em></span>` : `<span>${esc((m.mode || BO(m.bo)))}</span>`;
    return `<div class="vs${big ? ' big' : ''}${lv ? ' live' : ''}"${big ? '' : ` data-match="${esc(m.id)}"`}><div class="vs-bg">${bg(m.a, sa, 'l')}${bg(m.b, sb, 'r')}<svg class="vs-cut" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="56" y1="-2" x2="44" y2="102"/></svg></div>`
      + `<div class="vs-top"><b>${esc(mTitle(m))}</b><span>${esc((m.mode || BO(m.bo)))}</span><span class="sp"></span>${lv ? '<span class="badge live">LIVE</span>' : done ? '<span class="badge done">끝</span>' : '<span class="badge next">다음</span>'}</div>`
      + `<div class="vs-m">${team(m.a, m.ta, 'a')}<div class="vs-c">${mid}${sub}</div>${team(m.b, m.tb, 'b')}</div>`
      + `<div class="vs-p">${pips}</div></div>`;
  }

  // ── 화면: 홈 ──
  function vHome() {
    const T = S.T, R = S.R, lv = T.st === 'live', ms = real();
    const done = ms.filter(m => m.state === 'done').length;
    const fmt = R.scrim ? '스크림' : T.fmt === 'ih' ? '운영 내전' : T.fmt === 'rr' ? '풀리그' : '싱글 토너먼트';
    const bo = R.scrim ? '본선 전 연습 경기' : T.fmt === 'ih' ? `${R.rounds}판째까지 · 판마다 팀을 새로 짬` : T.fmt === 'rr' ? BO(T.bo) : (T.boF && T.boF !== T.bo ? `${BO(T.bo)} · 결승 ${BO(T.boF)}` : BO(T.bo));
    const steps = R.byRound.map(r => { const rr = r.matches.filter(m => m.how !== 'bye' && m.state !== 'void'), d = rr.filter(m => m.state === 'done').length; return { name: r.name, d, n: rr.length || 1, open: d < rr.length }; });
    const cur = steps.findIndex(s => s.open);
    let champ = '';
    if (R.champ) { const mem = Object.values((T.teams[R.champ.id] || {}).mem || {}).filter(x => x && x.r !== 'sub'), sig = signature(R.champ.id); champ = `<div class="champ" data-team="${esc(R.champ.id)}">${sig ? `<img class="champ-bg" src="${esc(chSplash(sig))}" alt="">` : ''}${em(R.champ.id)}<div><small>CHAMPION</small><b>${esc(R.champ.name)}</b>${NAME_MODE === 'team' ? '' : `<span>${mem.map(x => esc(pname(x.n))).join(' · ')}</span>`}</div></div>`; }
    const hero = `<div class="hero"><div class="k">${lv ? 'NOW PLAYING' : 'FINISHED'}</div><h2>${esc(T.name)}</h2>`
      + `<div class="meta"><span><b>${fmt}</b></span><span>${R.scrim ? R.teamRec.length + '팀' : T.fmt === 'ih' ? (R.standings || []).length + '명' : Object.keys(T.teams || {}).length + '팀'}</span><span>${esc(bo)}</span><span>경기 <b class="num">${done}</b> / ${ms.length}</span></div>`
      + `<span class="badge ${lv ? 'live' : 'done'}">${lv ? 'LIVE' : '종료'}</span>`
      + (T.fmt !== 'se' ? '' : `<div class="steps">${steps.map((s, i) => `<div class="${i === cur ? 'cur' : ''}"><i><b style="width:${Math.round(s.d / s.n * 100)}%"></b></i><span>${esc(s.name)} ${s.d}/${s.n}</span></div>`).join('')}</div>`)
      + champ + `</div>`;
    let L = ms.filter(m => m.state === 'live'), k = 'LIVE', h = '지금 경기';
    if (!L.length) { L = ms.filter(m => m.state === 'ready' && m.ta && m.tb).sort((x, y) => (whenOf(x) || 9e15) - (whenOf(y) || 9e15)).slice(0, 2); k = 'NEXT'; h = '다음 경기'; }
    const boards = lv && L.length ? `<div class="sech"><span class="k">${k}</span><b>${h}</b></div><div class="vss">${L.map(m => vs(m)).join('')}</div>` : '';
    const recent = ms.filter(m => m.state === 'done' || m.state === 'live').sort((x, y) => lastAt(y) - lastAt(x)).slice(0, 5);
    const recentC = `<div class="card"><div class="ch"><span class="k">RESULTS</span><b>최근 결과</b><span class="sp"></span><button class="more" data-go="matches">전체 ›</button></div><div class="ml">${recent.length ? recent.map(m => row(m)).join('') : '<p class="none">아직 끝난 경기가 없습니다</p>'}</div></div>`;
    const pot = hlSorted(hlList(), 'best').slice(0, 1).map(x => potgCard(x, true)).join('');
    const ups = ms.filter(m => m.state !== 'done' && m.state !== 'live' && whenOf(m)).sort((x, y) => whenOf(x) - whenOf(y)).slice(0, 5);
    const upC = ups.length ? `<div class="card"><div class="ch"><span class="k">SCHEDULE</span><b>경기 일정</b><span class="sp"></span><button class="more" data-go="matches">전체 ›</button></div><div class="ups">${ups.map(m => `<div class="up" data-match="${esc(m.id)}"><div class="ut"><b>${esc(fmtT(whenOf(m)))}</b><em class="cd" data-at="${whenOf(m)}">${esc(cdTx(whenOf(m)))}</em></div><div class="un"><small>${esc(mTitle(m))} · ${esc((m.mode || BO(m.bo)))}</small><span>${m.ta ? esc(m.ta.name) : `<i>${esc(feeder(m, 'a'))}</i>`} <em>vs</em> ${m.tb ? esc(m.tb.name) : `<i>${esc(feeder(m, 'b'))}</i>`}</span></div></div>`).join('')}</div></div>` : '';
    let side2 = '';
    if (R.scrim) side2 = `<div class="card"><div class="ch"><span class="k">TEAMS</span><b>팀별 연습</b></div>${scTable(R.teamRec)}</div>`;
    else if (T.fmt === 'ih') side2 = NAME_MODE === 'team' ? '' : `<div class="card"><div class="ch"><span class="k">STANDINGS</span><b>개인 순위</b><span class="sp"></span><button class="more" data-go="bracket">전체 ›</button></div>${ihTable((R.standings || []).slice(0, 8))}</div>`;
    else if (T.fmt === 'rr') side2 = `<div class="card"><div class="ch"><span class="k">STANDINGS</span><b>순위</b><span class="sp"></span><button class="more" data-go="bracket">전체 ›</button></div>${stdTable((R.standings || []).slice(0, 5))}</div>`;
    else if (lv) {
      const rec = teamRec(), alive = Object.keys(T.teams || {}).filter(id => !rec[id].out).sort((a, b) => (Number(T.teams[a].seed) || 99) - (Number(T.teams[b].seed) || 99));
      side2 = `<div class="card"><div class="ch"><span class="k">ALIVE</span><b>남은 팀 ${alive.length}</b><span class="sp"></span><button class="more" data-go="teams">팀 ›</button></div><div class="alive">${alive.map(id => `<button data-team="${esc(id)}" style="--h:${hueOf(id)}">${em(id)}<b>${esc(T.teams[id].name)}</b></button>`).join('')}</div></div>`;
    }
    return head('TOURNAMENT', '홈', S.name ? S.name + ' 서버' : '').replace('class="vh"', 'class="vh hm"')
      + `<div class="home"><div>${hero}${boards}${pot ? `<div class="sech"><span class="k">HIGHLIGHT</span><b>명장면</b><button class="more" data-go="highlights">하이라이트 전체 ›</button></div>${pot}` : ''}</div><div>${upC}${recentC}${side2}</div></div>` + updLine() + mlegal();
  }
  // 팟지 목록(최근 판부터) = 경기 기록의 potg 카드
  function potgList() {
    const out = [];
    for (const m of allM()) for (const g of m.games) { const r = recOf(g.gid); if (r && r.potg && r.potg.championId) out.push({ m, g, p: r.potg, i: m.games.indexOf(g) + 1 }); }
    return out.sort((a, b) => (b.g.at || 0) - (a.g.at || 0));
  }
  // 🎬 2026-12-02 하이라이트 = 판마다 팟지 + 숨은 영웅(경기 기록 potg · potg.hero) · 「명장면 순」 = 이름표 무게(펜타 > 쿼드라 > 트리플 > 스틸 > 에이스 > 더블) + 태그 수
  const HL_W = l => /펜타/.test(l) ? 50 : /쿼드라/.test(l) ? 40 : /트리플/.test(l) ? 30 : /스틸/.test(l) ? 26 : /에이스/.test(l) ? 24 : /더블/.test(l) ? 20 : 10;
  function hlList() {
    const out = [];
    for (const m of allM()) for (const g of m.games) { const r = recOf(g.gid); if (!r || !r.potg) continue; const i = m.games.indexOf(g) + 1;
      if (r.potg.championId) out.push({ m, g, p: r.potg, i, kind: 'potg' });
      const h = r.potg.hero; if (h && h.championId) out.push({ m, g, p: h, i, kind: 'hero' }); }
    return out;
  }
  const hlSorted = (L, how) => L.slice().sort(how === 'best' ? (a, b) => (HL_W(String(b.p.label || '')) + (b.p.tags || []).length + (b.kind === 'potg' ? 1 : 0)) - (HL_W(String(a.p.label || '')) + (a.p.tags || []).length + (a.kind === 'potg' ? 1 : 0)) || (b.g.at || 0) - (a.g.at || 0) : (a, b) => (b.g.at || 0) - (a.g.at || 0));
  function vHighlights() {
    const all = hlList(), nP = all.filter(x => x.kind === 'potg').length, nH = all.length - nP;
    const L = hlSorted(all.filter(x => S.hf === 'all' || x.kind === S.hf), S.hs);
    const top = head('HIGHLIGHTS', '하이라이트', `팟지 ${nP} · 숨은 영웅 ${nH} · 누르면 영상${wide() ? ' · 마우스를 올리면 미리 보기' : ''}`)
      + `<div class="chips">${[['all', '전체', all.length], ['potg', '팟지', nP], ['hero', '숨은 영웅', nH]].map(c => `<button data-hf="${c[0]}" class="${S.hf === c[0] ? 'on' : ''}">${c[1]}<em>${c[2]}</em></button>`).join('')}<span class="chip-sp"></span>${[['best', '명장면 순'], ['new', '최신 순']].map(c => `<button data-hs="${c[0]}" class="${S.hs === c[0] ? 'on' : ''}">${c[1]}</button>`).join('')}</div>`;
    if (!L.length) return top + `<div class="state"><b>아직 하이라이트가 없습니다</b>대회 판이 끝나면 그 판의 팟지와 숨은 영웅 영상이 여기에 모입니다.</div>` + mlegal();
    const feat = S.hs === 'best' ? L[0] : null, rest = feat ? L.slice(1) : L;
    return top + (feat ? `<div class="hl-feat"><span class="hl-rk">BEST PLAY</span>${potgCard(feat, true, true)}</div>` : '') + `<div class="pgrid hl">${rest.map(x => potgCard(x, true)).join('')}</div>` + mlegal();
  }

  // 🏆 2026-12-02 기록실 = 이 대회 판 기록을 모아서(선수·팀·챔피언) — 순위가 아니라 기록·횟수만(라이엇 정책: 공식 랭크 대체처럼 보이는 점수·등급 안 씀)
  function playerChamps(tid) {
    const pc = {};
    for (const m of allM()) { if (m.a !== tid && m.b !== tid) continue; for (const g of m.games) { const sd = sides(m, g); for (const p of (sd && sd[tid]) || []) { const k = p.n.toLowerCase(), o = pc[k] = pc[k] || {}; o[p.c] = (o[p.c] || 0) + 1; } } }
    return n => Object.entries(pc[pname(n).toLowerCase()] || {}).sort((a, b) => b[1] - a[1]).map(([cid]) => cid);
  }
  function agg() {
    const P = {}, C = {}, A = { B: {}, bg: 0, games: 0, kills: 0, time: 0, P: [], C, topDmg: null, topKill: null, longest: null };
    for (const m of allM()) for (const g of m.games) {
      const sd = sides(m, g); if (!sd) continue; const r = sd.rec, gi = m.games.indexOf(g) + 1;
      A.games++; A.time += r.gameTime || 0;
      if (r.gameTime && (!A.longest || r.gameTime > A.longest.v)) A.longest = { v: r.gameTime, m, gi };
      const pot = r.potg && r.potg.name ? pname(r.potg.name).toLowerCase() : null;
      for (const tid of [m.a, m.b]) for (const p of sd[tid] || []) {
        const key = tid + '|' + p.n.toLowerCase(), o = P[key] = P[key] || { n: p.n, tid, g: 0, w: 0, k: 0, d: 0, a: 0, dmg: 0, tk: 0, mvp: 0, pg: 0, ch: {} };
        o.g++; if (tid === g.w) o.w++; o.k += p.k; o.d += p.d; o.a += p.a; o.dmg += p.dmg; o.tk += p.tk; if (p.mvp) o.mvp++; if (pot && p.n.toLowerCase() === pot) o.pg++; o.ch[p.c] = (o.ch[p.c] || 0) + 1;
        A.kills += p.k;
        if (!A.topDmg || p.dmg > A.topDmg.v) A.topDmg = { v: p.dmg, p, tid, m, gi };
        if (!A.topKill || p.k > A.topKill.v) A.topKill = { v: p.k, p, tid, m, gi };
        const c = C[p.c] = C[p.c] || { n: 0, w: 0 }; c.n++; if (tid === g.w) c.w++;
      }
      if (r.draft && Array.isArray(r.draft.seq)) for (const x of r.draft.seq) if (x && x[0] === 'b') { A.B[x[2]] = (A.B[x[2]] || 0) + 1; A.bg = (A.bg || 0); }   // 🏟️ 많이 밴된 챔피언
      if (r.draft) A.bg = (A.bg || 0) + 1;
    }
    A.P = Object.values(P);
    return A;
  }
  const kdaOf = p => (p.k + p.a) / Math.max(1, p.d);
  const favOf = p => Object.entries(p.ch).sort((a, b) => b[1] - a[1])[0][0];
  function vRecords() {
    const A = agg();
    const top = head('RECORDS', '기록실', A.games ? `${A.games}판의 기록 · 판이 끝날 때마다 바뀝니다` : '');
    if (!A.games) return top + `<div class="state"><b>아직 기록된 판이 없습니다</b>경기가 끝나면 선수 기록과 시상이 여기에 쌓입니다.</div>` + mlegal();
    const P = A.P, maxG = Math.max(...P.map(p => p.g)), Q = P.filter(p => p.g >= Math.max(1, Math.ceil(maxG / 2)));
    const best = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a) || b.w - a.w || b.g - a.g)[0];
    const aw = [];
    // 파이널 MVP = 결승(마지막 라운드) 판들에서 MVP를 가장 많이 받은 사람
    const fin = S.T.fmt === 'se' && S.R.champ ? S.R.byRound[S.R.byRound.length - 1].matches.find(m => m.state === 'done') : null;
    if (fin && NAME_MODE !== 'team') { const cnt = {}; for (const g of fin.games) { const sd = sides(fin, g); for (const p of (sd && sd[g.w]) || []) if (p.mvp) { const k = g.w + '|' + p.n.toLowerCase(); cnt[k] = (cnt[k] || 0) + 1; } }
      const kx = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0], fp = kx && P.find(p => p.tid + '|' + p.n.toLowerCase() === kx[0]); if (fp) aw.push(['FINALS MVP', '파이널 MVP', fp, [String(kx[1]), '회 · 결승 MVP'], 'gold']); }
    if (NAME_MODE !== 'team') {
      const mv = best(P, p => p.mvp); if (mv && mv.mvp) aw.push(['MVP', 'MVP 최다', mv, [String(mv.mvp), '회']]);
      const kk = best(P, p => p.k); if (kk && kk.k) aw.push(['KILLS', '킬 왕', kk, [String(kk.k), `킬 · ${kk.g}판`]]);
      const dd = best(Q, p => p.dmg / p.g); if (dd) aw.push(['DAMAGE', '딜량 왕', dd, [fmtN(dd.dmg / dd.g), '판당 딜량']]);
      const ka = best(Q, kdaOf); if (ka) aw.push(['KDA', 'KDA 왕', ka, [kdaOf(ka).toFixed(2), `KDA · ${ka.k}/${ka.d}/${ka.a}`]]);
      if (P.some(p => p.tk)) { const tk = best(Q, p => p.tk / p.g); if (tk && tk.tk) aw.push(['TANK', '철벽', tk, [fmtN(tk.tk / tk.g), '판당 받은 피해']]); }
      const pg = best(P, p => p.pg); if (pg && pg.pg) aw.push(['PLAY OF THE GAME', '팟지 최다', pg, [String(pg.pg), '회']]);
    }
    const awC = aw.length ? `<div class="aws">${aw.map(([en, t, p, v, cls]) => `<div class="aw${cls ? ' ' + cls : ''}" style="--h:${hueOf(p.tid)}" data-team="${esc(p.tid)}"><img class="aw-bg" src="${esc(chSplash(favOf(p)))}" alt="" loading="lazy"><div class="aw-hd"><small>${esc(en)}</small><b class="aw-t">${esc(t)}</b></div><div class="aw-in"><em class="aw-v"><b>${esc(v[0])}</b>${esc(v[1])}</em><div class="aw-who">${em(p.tid)}<span>${esc(p.n)}</span><i>${esc((S.T.teams[p.tid] || {}).name || '')}</i></div></div></div>`).join('')}</div>` : '';
    const rec1 = (k, t, x, v) => x ? `<div class="r1" data-match="${esc(x.m.id)}"><small>${k}</small><b>${esc(t)}</b><span>${v}</span><i>${esc(mTitle(x.m))} ${x.gi}판</i></div>` : '';
    const nm = x => NAME_MODE === 'team' ? esc(chName(x.p.c)) : `${esc(x.p.n)} · ${esc(chName(x.p.c))}`;
    const recs = `<div class="r1s">${[`<div class="r1 sum"><small>TOTAL</small><b>${A.games}판 · ${fmtN(A.kills)}킬</b><span>챔피언 ${Object.keys(A.C).length}종 · 평균 ${esc(mmss(A.time / A.games))}</span></div>`, rec1('MOST DAMAGE', '한 판 최고 딜량', A.topDmg, A.topDmg ? `${fmtN(A.topDmg.v)} · ${nm(A.topDmg)}` : ''), rec1('MOST KILLS', '한 판 최다 킬', A.topKill, A.topKill ? `${A.topKill.v}킬 · ${nm(A.topKill)}` : ''), A.longest ? `<div class="r1" data-match="${esc(A.longest.m.id)}"><small>LONGEST</small><b>가장 긴 판</b><span>${esc(mmss(A.longest.v))}</span><i>${esc(mTitle(A.longest.m))} ${A.longest.gi}판</i></div>` : ''].join('')}</div>`;
    const CL = Object.entries(A.C).sort((a, b) => b[1].n - a[1].n || b[1].w - a[1].w).slice(0, 12);
    const champC = `<div class="card"><div class="ch"><span class="k">CHAMPIONS</span><b>많이 나온 챔피언</b></div><div class="cps">${CL.map(([cid, c], i) => `<div class="cp">${cimg(cid)}<div><b>${esc(chName(cid))}</b><small>${c.n}번 · ${c.w}승</small></div>${i < 3 ? `<i>${i + 1}</i>` : ''}</div>`).join('')}</div></div>`;
    let table = '';
    if (NAME_MODE !== 'team') {
      const SORT = { kda: kdaOf, k: p => p.k, dmg: p => p.dmg / p.g, mvp: p => p.mvp, g: p => p.g };
      const L = P.slice().sort((a, b) => SORT[S.rs](b) - SORT[S.rs](a) || b.g - a.g).slice(0, 40);
      const th = (k, t) => `<th class="srt${S.rs === k ? ' on' : ''}" data-rs="${k}">${t}</th>`, on = k => S.rs === k ? ' on' : '';
      table = `<div class="card"><div class="ch"><span class="k">PLAYERS</span><b>선수 기록</b><span class="sp"></span><span class="more">제목을 누르면 정렬</span></div><div class="tw"><table class="pt"><thead><tr><th>선수</th>${th('g', '판')}<th>승</th>${th('k', 'K/D/A')}${th('kda', 'KDA')}${th('dmg', '판당 딜량')}${th('mvp', 'MVP')}<th>챔피언</th></tr></thead><tbody>${L.map((p, i) => `<tr data-team="${esc(p.tid)}" class="${i < 3 ? 'top' : ''}"><td class="pn"><div><i class="rk">${i + 1}</i>${em(p.tid)}<span>${esc(p.n)}</span></div></td><td class="num${on('g')}">${p.g}</td><td class="num">${p.w}</td><td class="num${on('k')}"><b>${p.k}</b>/${p.d}/${p.a}</td><td class="num${on('kda')}">${kdaOf(p).toFixed(2)}</td><td class="num${on('dmg')}">${fmtN(p.dmg / p.g)}</td><td class="num${on('mvp')}">${p.mvp || '<u>–</u>'}</td><td class="pcs">${Object.entries(p.ch).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cid]) => cimg(cid, 'sm')).join('')}</td></tr>`).join('')}</tbody></table></div></div>`;
    }
    const BL = Object.entries(A.B).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const banC = BL.length ? `<div class="card"><div class="ch"><span class="k">BANS</span><b>많이 밴된 챔피언</b></div><div class="cps">${BL.map(([cid, n], i) => `<div class="cp">${cimg(cid)}<div><b>${esc(chName(cid))}</b><small>${n}번 밴 · 밴픽 기록 ${A.bg}판 중</small></div>${i < 3 ? `<i>${i + 1}</i>` : ''}</div>`).join('')}</div></div>` : '';
    return top + awC + recs + `<div class="rgrid">${table}${champC}${banC}</div>` + mlegal();
  }

  // 🆚 2026-12-02 매치업 미리보기(아직 판이 없는 경기) — 두 팀의 이 대회 기록을 나란히 · 선수마다 많이 고른 챔피언
  function teamAgg(id) {
    const o = { g: 0, gw: 0, k: 0, dmg: 0 };
    for (const m of allM()) { if (m.a !== id && m.b !== id) continue; for (const g of m.games) { const sd = sides(m, g); if (!sd || !sd[id]) continue; o.g++; if (g.w === id) o.gw++; for (const p of sd[id]) { o.k += p.k; o.dmg += p.dmg; } } }
    return o;
  }
  function preview(m) {
    const rec = teamRec(), A = teamAgg(m.a), Bx = teamAgg(m.b), ra = rec[m.a] || { w: 0, l: 0 }, rb = rec[m.b] || { w: 0, l: 0 };
    const rows = [['경기 전적', `${ra.w}승 ${ra.l}패`, `${rb.w}승 ${rb.l}패`, ra.w, rb.w], ['판 전적', `${A.gw}-${A.g - A.gw}`, `${Bx.gw}-${Bx.g - Bx.gw}`, A.g ? A.gw / A.g : 0, Bx.g ? Bx.gw / Bx.g : 0],
      ['판당 킬', A.g ? (A.k / A.g).toFixed(1) : '-', Bx.g ? (Bx.k / Bx.g).toFixed(1) : '-', A.g ? A.k / A.g : 0, Bx.g ? Bx.k / Bx.g : 0], ['판당 딜량', A.g ? fmtN(A.dmg / A.g) : '-', Bx.g ? fmtN(Bx.dmg / Bx.g) : '-', A.g ? A.dmg / A.g : 0, Bx.g ? Bx.dmg / Bx.g : 0]];
    const bars = rows.map(([t, va, vb, na, nb]) => { const s = na + nb, pa = s ? na / s * 100 : 50; return `<div class="cmp"><span class="va${na > nb ? ' hi' : ''}">${esc(va)}</span><div class="cb"><small>${t}</small><div class="cbar"><i class="a" style="width:${pa}%;--h:${hueOf(m.a)}"></i><i class="b" style="width:${100 - pa}%;--h:${hueOf(m.b)}"></i></div></div><span class="vb${nb > na ? ' hi' : ''}">${esc(vb)}</span></div>`; }).join('');
    const path = id => allM().filter(x => x.state === 'done' && x.win === id && x.how !== 'bye').map(x => `<li data-match="${esc(x.id)}"><span>${esc(mTitle(x))}</span><b>${esc((S.T.teams[x.lose] || {}).name || '')}</b><em>${x.win === x.a ? x.sa + ':' + x.sb : x.sb + ':' + x.sa}</em></li>`).join('') || '<li class="none">이 경기가 첫 경기입니다</li>';
    const roster = id => { if (NAME_MODE === 'team') return ''; const tm = S.T.teams[id] || {}, ch = playerChamps(id), mem = Object.values(tm.mem || {}).filter(x => x && x.r !== 'sub').sort((a, b) => (a.r === 'cap' ? -1 : 0) - (b.r === 'cap' ? -1 : 0));
      return `<ul class="pv-ro">${mem.map(x => `<li><span>${esc(pname(x.n))}${x.r === 'cap' ? ' <i>C</i>' : ''}</span><span class="pc">${ch(x.n).slice(0, 3).map(c => cimg(c, 'sm')).join('')}</span></li>`).join('')}</ul>`; };
    const col = (id, side) => `<div class="pv-c ${side}"><div class="lu-h" data-team="${esc(id)}">${em(id)}<b>${esc((S.T.teams[id] || {}).name || '?')}</b></div><h4>올라온 길</h4><ul class="pv-p">${path(id)}</ul>${roster(id) ? `<h4>선수 · 많이 고른 챔피언</h4>${roster(id)}` : ''}</div>`;
    return `<div class="card pv"><div class="ch"><span class="k">PREVIEW</span><b>매치업 미리보기</b><span class="sp"></span>${whenHtml(m)}</div><div class="cmps">${bars}</div><div class="pv-g">${col(m.a, 'a')}${col(m.b, 'b')}</div></div>`;
  }
  // 그 판에서 그 선수의 팀(팀 문장을 붙이려고) — 판 기록의 선수 이름으로 찾음
  function teamOfPlayer(m, g, name) { const sd = sides(m, g), k = pname(name).toLowerCase(); if (!sd) return null; for (const id of [m.a, m.b]) if ((sd[id] || []).some(p => p.n.toLowerCase() === k)) return id; return null; }
  function potgCard(x, withMatch, big) {
    const p = x.p, hero = x.kind === 'hero', c = DEMO ? { id: 'demo' } : clipOf(p), clip = c && c.id ? String(c.id) : null, who = NAME_MODE === 'team' ? chName(p.championId, p.champ) : pname(p.name);
    const sp = (p.splash && /^https:\/\//.test(p.splash)) ? p.splash : chSplash(p.championId), tid = teamOfPlayer(x.m, x.g, p.name);
    const tags = (withMatch ? [`<em class="mt">${esc(mTitle(x.m))} ${x.i}판</em>`] : []).concat((p.tags || []).slice(0, 2).map(t => `<em>${esc(t)}</em>`)).join('');
    return `<div class="pg${hero ? ' hero' : ''}${big ? ' big' : ''}"${clip ? ` data-clip="${esc(clip)}"` : ''}><img class="pg-bg" src="${esc(sp)}" alt="" loading="lazy"><div class="pg-in"><small>${hero ? 'UNSUNG HERO' : 'PLAY OF THE GAME'}</small><b>${esc(p.label || '팟지')}</b><span class="pg-who">${tid ? em(tid) : ''}${cimg(p.championId)}<strong>${esc(who)}</strong>${NAME_MODE === 'team' ? '' : `<i>${esc(chName(p.championId, p.champ))}</i>`}</span>${tags ? `<span class="pg-tags">${tags}</span>` : ''}</div>`
      + (clip ? `<span class="pg-play">${svg('play')}</span>` : `<span class="pg-note">${c && c.gone ? '영상 보관 기간이 지났습니다' : '영상 없음'}</span>`) + `</div>`;
  }
  // 🎲 v0.1.353 운영 내전 개인 순위(이름 = #태그 없이)
  const ihTable = st => `<table class="std"><thead><tr><th>#</th><th>선수</th><th>판</th><th>승</th><th>패</th><th>승률</th></tr></thead><tbody>${st.map(p => `<tr class="${p.rank === 1 ? 'first' : ''}"><td><span class="rk">${p.rank}</span></td><td class="tm"><div><span>${esc(pname(p.name))}</span></div></td><td class="num">${p.g}</td><td class="num">${p.w}</td><td class="num">${p.l}</td><td class="num">${p.g ? Math.round(p.w / p.g * 100) + '%' : '-'}</td></tr>`).join('') || '<tr><td colspan="6" class="mute">아직 끝난 판이 없습니다</td></tr>'}</tbody></table>`;
  const navNm = (k, n) => k === 'bracket' && S.R && S.R.scrim ? '팀별 연습' : n;
  const scTable = L => `<table class="std sct"><thead><tr><th>팀</th><th>끝난 경기</th><th>판 승패</th></tr></thead><tbody>${L.map(p => `<tr><td class="tm"><div><span>${esc(p.name)}</span></div></td><td class="num">${p.done} / ${p.m}</td><td class="num">${p.w} - ${p.l}</td></tr>`).join('') || '<tr><td colspan="3" class="mute">아직 잡힌 스크림이 없습니다</td></tr>'}</tbody></table>`;   // 🥊 순위 아님
  const stdTable = st => `<table class="std"><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>판 득실</th></tr></thead><tbody>${st.map(p => `<tr class="${p.rank === 1 ? 'first' : ''}" data-team="${esc(p.id)}"><td><span class="rk">${p.rank}</span></td><td class="tm"><div>${em(p.id)}<span>${esc(p.name)}</span></div></td><td class="num">${p.w}</td><td class="num">${p.l}</td><td class="num gd">${p.gw}-${p.gl}</td></tr>`).join('')}</tbody></table>`;

  // ── 화면: 경기 상세 ──
  function vMatch() {
    const m = S.R.matches[S.match];
    if (!m) return `<div class="state"><b>없는 경기입니다</b>대진이 바뀌었을 수 있습니다.</div>`;
    const back = `<button class="back show" data-back="1">${svg('back')}뒤로</button>`;
    let body = '';
    if (m.how === 'bye') body = `<p class="none">부전승 경기입니다</p>`;
    else if (m.how === 'admin') body = `<p class="none">운영자가 승자를 정한 경기입니다</p>`;
    else if (!m.games.length) body = m.ta && m.tb ? preview(m) : `<div class="card"><div class="ch"><span class="k">LINEUP</span><b>출전 팀</b></div><div class="lineup">${[m.a, m.b].map(id => lineup(id)).join('')}</div></div>`;
    else body = m.games.map((g, i) => gameCard(m, g, i + 1)).join('') + (m.state === 'live' ? `<div class="gcard wait"><b>GAME ${m.games.length + 1}</b><span>진행 중 · 끝나면 30초 안에 여기에 나옵니다</span></div>` : '');
    return back + vs(m, true) + `<div class="games">${body}</div>` + mlegal();
  }
  function lineup(id) {
    const tm = S.T.teams[id]; if (!tm) return `<div><p class="none">미정</p></div>`;
    const mem = Object.values(tm.mem || {}).filter(x => x && x.r !== 'sub');
    return `<div><div class="lu-h" data-team="${esc(id)}">${em(id)}<b>${esc(tm.name)}</b></div>${NAME_MODE === 'team' ? '' : `<ul>${mem.map(x => `<li>${esc(pname(x.n))}${x.r === 'cap' ? ' <i>C</i>' : ''}</li>`).join('')}</ul>`}</div>`;
  }
  function gameCard(m, g, n) {
    if (g.ff) return `<div class="gcard"><div class="g-h"><b>GAME ${n}</b><span class="gw" style="--h:${hueOf(g.w)}">${esc((S.T.teams[g.w] || {}).name || '?')} 승리</span></div><p class="none">상대 팀 몰수로 끝난 세트입니다</p></div>`;   // ⚖️ 2026-12-22
    const sd = sides(m, g), r = sd && sd.rec, wt = S.T.teams[g.w] || {};
    const hd = `<div class="g-h"><b>GAME ${n}</b><span class="gw" style="--h:${hueOf(g.w)}">${esc(wt.name || '?')} 승리</span><span class="sp"></span><span>${r && r.gameTime ? '게임 시간 ' + mmss(r.gameTime) + ' · ' : ''}${esc(fmtT(g.at))}</span></div>`;
    if (!sd) return `<div class="gcard">${hd}<p class="none">${DEMO ? '' : '이 판의 상세 기록을 불러오는 중이거나 없습니다'}</p></div>`;
    const max = Math.max(1, ...[m.a, m.b].flatMap(id => (sd[id] || []).map(p => p.dmg)));
    const col = id => { const L = (sd[id] || []).slice().sort((a, b) => b.dmg - a.dmg); const tk = L.reduce((s, p) => s + p.k, 0);
      return `<div class="g-col${id === g.w ? ' win' : ''}"><div class="g-ct" data-team="${esc(id)}">${em(id)}<b>${esc((S.T.teams[id] || {}).name || '?')}</b><span class="num">${tk} 킬</span></div>${L.map(p => `<div class="pl">${cimg(p.c)}<div class="pl-n"><b>${esc(p.n)}${p.mvp ? '<em class="mvp">MVP</em>' : ''}</b><small>${esc(p.cn)}</small></div><span class="kda num">${p.k}/<i>${p.d}</i>/${p.a}</span><span class="dm"><i style="width:${Math.round(p.dmg / max * 100)}%;--h:${hueOf(id)}"></i><small class="num">${(p.dmg / 1000).toFixed(1)}k</small></span></div>`).join('')}</div>`; };
    const pot = r.potg && r.potg.championId ? potgCard({ m, g, p: r.potg, i: n }, false) : '';
    return `<div class="gcard">${hd}${draftHtml(r)}<div class="g-b">${col(m.a)}${col(m.b)}</div>${pot}</div>`;
  }
  // 🏟️ 2026-12-03 드래프트(밴픽) — 블루(1팀 · 선픽)·레드 줄마다 밴 5 · 픽 5(고른 순서 번호) · 피어리스 위반 = 빨간 테두리
  function draftHtml(r) {
    const D = r && r.draft; if (!D || !Array.isArray(D.seq) || !D.seq.length || !r.series) return '';
    const V = new Set((D.viol || []).map(v => v && v.s + ':' + v.c)); let pn = 0;
    const row = (sd, tid) => { const tm = S.T.teams[tid] || {}, bans = D.seq.filter(x => x[0] === 'b' && x[1] === sd), picks = [];
      D.seq.forEach(x => { if (x[0] === 'p') { pn++; if (x[1] === sd) picks.push([x, pn]); } });
      return `<div class="gd-r ${sd === 'B' ? 'blue' : 'red'}" style="--h:${hueOf(tid)}"><span class="gd-s">${sd === 'B' ? '블루' : '레드'}</span><b class="gd-t">${esc(tm.name || '?')}</b><span class="gd-b">${bans.map(x => cimg(x[2], 'ban')).join('')}</span><span class="gd-p">${picks.map(([x, i]) => `<span class="gd-pk${V.has(sd + ':' + x[2]) ? ' viol' : ''}" title="${esc((x[3] ? x[3] + ' · ' : '') + chName(x[2]) + (V.has(sd + ':' + x[2]) ? ' · 피어리스 위반' : ''))}">${cimg(x[2])}<i>${i}</i></span>`).join('')}</span></div>`; };
    pn = 0; const blue = row('B', r.series.a); pn = 0; const red = row('R', r.series.b);
    // v0.1.380 다시 한 밴픽(롤 「종료」로 로비에 돌아감)에서 확정했던 위반 = 그 판 기록 draft.vx · 나중에 페널티를 정할 때 보라고 남김
    const VX = Array.isArray(D.vx) ? D.vx.filter(v => v && v.c) : [];
    const vx = VX.length ? `<div class="gd-vx"><em>다시 한 밴픽</em><span>${VX.map(v => `${esc(v.n || '?')}(${v.s === 'B' ? '블루' : '레드'}) · ${esc(chName(v.c))}`).join(' / ')}</span><small>피어리스 위반을 확정한 뒤 「종료」로 밴픽을 다시 함</small></div>` : '';
    return `<div class="g-draft"><div class="gd-h"><b>DRAFT</b><span>밴 · 픽(고른 순서)${D.fl ? ' · 피어리스 ' + (D.fl === 'hard' ? '하드' : '소프트') : ''}${(D.viol || []).length ? ' · <em>피어리스 위반 ' + D.viol.length + '</em>' : ''}${VX.length ? ' · <em>다시 한 밴픽 위반 ' + VX.length + '</em>' : ''}</span></div>${blue}${red}${vx}</div>`;
  }

  // ── 화면: 대진표 ──
  function card(m) {
    const r = side => {
      const id = side === 'a' ? m.a : m.b, tm = side === 'a' ? m.ta : m.tb, sc = side === 'a' ? m.sa : m.sb;
      const cls = !tm ? ' tbd' : m.win ? (m.win === id ? ' win' : ' lose') : '';
      const label = tm ? esc(tm.name) : (m.how === 'bye' ? '부전승' : esc(feeder(m, side)));
      const showSc = tm && m.ta && m.tb && (m.games.length || m.state === 'done') && m.how !== 'admin';
      const adv = S.adv && S.adv.has(m.id) && m.win === id;
      return `<div class="mc-r${cls}${adv ? ' advw' : ''}"${tm ? ` style="--h:${hueOf(id)}"` : ''}>${em(id)}<b>${label}</b><em>${showSc ? sc : (m.how === 'admin' && m.win === id ? 'W' : '')}</em></div>`;
    };
    const fin = S.T.fmt === 'se' && m.r === S.R.rounds, nx = nextOf(m), multi = S.R.byRound.find(x => x.r === m.r).matches.length > 1;
    // 🏆 2026-12-12 크게 보기 창 톤 = 칸 위 꼬리표(LIVE · 방금 끝남(1시간 안) · 진출(방금 이긴 팀이 들어온 칸))
    const just = m.state === 'done' && m.how !== 'bye' && m.how !== 'admin' && lastAt(m) && Date.now() - lastAt(m) < 3600e3;
    const into = S.T.fmt === 'se' && m.state !== 'done' && [m.a, m.b].some(id => id && real().some(p => p.r === m.r - 1 && p.win === id && p.state === 'done' && Date.now() - lastAt(p) < 3600e3));
    const tag = m.state === 'live' ? '<span class="tg lv">LIVE</span>' : just ? '<span class="tg jd">JUST ENDED</span>' : into ? '<span class="tg ad">ADVANCED</span>' : '';
    return `<div class="mw${S.adv && S.adv.has(m.id) ? ' adv' : ''}" data-m="${esc(m.id)}" style="--c:${m.r - 1};--i:${m.i || 0}"><div class="mc-cap"><span>${tag}${multi ? m.no + '경기' : '&nbsp;'}</span><span>${esc((m.mode || BO(m.bo)))}${m.state === 'done' || m.how ? ' · ' + esc(stLabel(m)) : ''}</span></div>`
      + `<div class="mc${m.state === 'live' ? ' live' : ''}${fin ? ' fin' : ''}${m.how === 'bye' ? ' bye' : ''}${just ? ' just' : ''}"${m.how === 'bye' ? '' : ` data-match="${esc(m.id)}"`}>${r('a')}${r('b')}<i class="sheen"></i></div>` + (nx ? `<p class="nx">승자 → <b>${esc(nx)}</b></p>` : '') + `</div>`;
  }
  const EN_R = { '결승': 'GRAND FINAL', '4강': 'SEMIFINALS', '8강': 'QUARTERFINALS', '16강': 'ROUND OF 16', '32강': 'ROUND OF 32', '64강': 'ROUND OF 64' };
  const enRound = r => EN_R[r.name] || (/(\d+)/.test(r.name) ? 'ROUND ' + RegExp.$1 : 'ROUND');
  const rHead = (r, bo) => `<h3><i class="en">${enRound(r)}</i><b>${esc(r.name)}<small>${esc(bo)}</small></b></h3>`;
  const scDays = () => { const G = []; for (const m of real().sort((x, y) => (whenOf(x) || 9e15) - (whenOf(y) || 9e15))) { const w = whenOf(m), d = w ? new Date(w) : null, name = d ? `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]})` : '시간 미정', g = G[G.length - 1]; if (g && g.name === name) g.ms.push(m); else G.push({ name, ms: [m] }); } return G; };   // 🥊 스크림 = 날짜별
  function vBracket() {
    const T = S.T, R = S.R, nT = Object.keys(T.teams || {}).length;
    if (R.scrim) return head('SCRIM', '팀별 연습 · 경기', `본선 전 연습 경기 · ${R.teamRec.length}팀 · 순위가 아닙니다`)
      + `<div class="card">${scTable(R.teamRec)}</div><div class="rr-rounds">${scDays().map(g => `<div><h3>${esc(g.name)}</h3>${g.ms.map(card).join('')}</div>`).join('')}</div>`;
    if (T.fmt === 'ih') return head('STANDINGS', '개인 순위 · 판', `운영 내전 · ${R.rounds}판째까지 · 판마다 팀을 새로 짬 · 승 → 승률 순`)
      + (NAME_MODE === 'team' ? '' : `<div class="card">${ihTable(R.standings || [])}</div>`) + `<div class="rr-rounds">${R.byRound.slice().reverse().map(r => `<div><h3>${esc(r.name)}</h3>${r.matches.map(card).join('')}</div>`).join('')}</div>`;
    if (T.fmt === 'rr') return head('STANDINGS', '순위 · 라운드', `풀리그 · ${nT}팀 · 시리즈 승 → 판 득실 순`)
      + `<div class="card">${stdTable(R.standings || [])}</div><div class="rr-rounds">${R.byRound.map(r => `<div><h3>${esc(r.name)}</h3>${r.matches.map(card).join('')}</div>`).join('')}</div>`;
    const open = R.byRound.find(r => r.matches.some(m => m.state !== 'done' && m.state !== 'void'));
    if (!S.round || !R.byRound.some(r => r.r === S.round)) S.round = (open || R.byRound[R.byRound.length - 1]).r;
    return head('BRACKET', '대진표', `싱글 토너먼트 · ${nT}팀 · 경기를 누르면 상세`)
      + `<div class="rtabs">${R.byRound.map(r => { const d = r.matches.filter(m => m.state === 'done').length; return `<button data-r="${r.r}" class="${r.r === S.round ? 'on' : ''}">${esc(r.name)}<small>${d}/${r.matches.length}</small></button>`; }).join('')}</div>`
      + `<div class="br-wrap"><div class="br${S.brRv ? ' rv' : ''}" id="br">${R.byRound.map(r => `<div class="br-col${r.r === R.rounds ? ' fin' : ''}${r.r === S.round ? ' on' : ''}">${rHead(r, BO(r.matches[0] ? r.matches[0].bo : T.bo))}<div class="br-list">${r.matches.map(card).join('')}</div></div>`).join('')}`
      + `<div class="br-col cpc" style="--c:${R.rounds}"><h3><i class="en">CHAMPION</i><b>우승</b></h3><div class="br-list"><div class="cpb${R.champ ? ' on' : ''}" id="cpb"${R.champ ? ` data-team="${esc(R.champ.id)}" style="--h:${hueOf(R.champ.id)}"` : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8"/></svg><i class="en">CHAMPION</i><b>${R.champ ? esc(R.champ.name) : '결승이 끝나면'}</b></div></div></div>`
      + `<svg class="ln" id="br-ln"></svg></div></div>`;
  }
  // 대진표 선 = 앞 경기 카드 오른쪽 가운데 → 다음 경기 카드 왼쪽(그 팀 줄 높이) · 끝난 경기에서 나온 선 = 금색
  function lines() {
    const br = $('br'), svgEl = $('br-ln'); if (!br || !svgEl || !S.T || S.T.fmt !== 'se') return;
    if (getComputedStyle(svgEl).display === 'none') { svgEl.innerHTML = ''; return; }
    const o = br.getBoundingClientRect(), box = id => { const e = br.querySelector(`.mw[data-m="${CSS.escape(id)}"] .mc`); return e && e.getBoundingClientRect(); };
    svgEl.setAttribute('width', br.scrollWidth); svgEl.setAttribute('height', br.scrollHeight);
    let d = '', dw = '', da = '';
    for (const [id, raw] of Object.entries(S.T.matches || {})) {
      const to = box(id); if (!to) continue;
      [['fa', 0.25], ['fb', 0.75]].forEach(([k, f]) => {
        const src = raw[k] && box(raw[k]); if (!src) return;
        const x1 = src.right - o.left, y1 = src.top + src.height / 2 - o.top, x2 = to.left - o.left, y2 = to.top + to.height * f - o.top, mx = x1 + (x2 - x1) / 2;
        const p = `M${x1} ${y1}H${mx}V${y2}H${x2}`, sm = S.R.matches[raw[k]];
        if (sm && S.adv && S.adv.has(sm.id)) da += p; else if (sm && sm.state === 'done' && sm.how !== 'bye') dw += p; else d += p;
      });
    }
    { const fm = S.R.byRound.find(r => r.r === S.R.rounds), fb = fm && fm.matches[0] && box(fm.matches[0].id), cb = $('cpb') && $('cpb').getBoundingClientRect();
      if (fb && cb && cb.width) { const p = `M${fb.right - o.left} ${fb.top + fb.height / 2 - o.top}H${cb.left - o.left}`; if (S.R.champ) (S.adv && S.adv.has(fm.matches[0].id) ? (da += p) : (dw += p)); else d += p; } }
    const pl = x => x ? ` pathLength="1"` : '';
    svgEl.innerHTML = `<path class="l0" d="${d}"${pl(S.brRv)}/><path class="l1" d="${dw}"${pl(S.brRv)}/><path class="l2" d="${da}" pathLength="1"/>`;
  }

  // ── 화면: 경기 목록 ──
  function vMatches() {
    const R = S.R, ms = real(), lvN = ms.filter(m => m.state === 'live').length, pots = potgList();
    const chips = [['all', '전체', ms.length]].concat(lvN ? [['live', '진행 중', lvN]] : []).concat(pots.length ? [['potg', '팟지', pots.length]] : []).concat((R.scrim ? [] : R.byRound).map(r => ['r' + r.r, r.name, r.matches.filter(m => m.how !== 'bye' && m.state !== 'void').length]).filter(c => c[2]));
    if (!chips.some(c => c[0] === S.mr)) S.mr = 'all';
    const top = head('MATCHES', '경기 일정 · 결과', `끝난 경기 ${ms.filter(m => m.state === 'done').length} / ${ms.length} · 경기를 누르면 상세`)
      + `<div class="chips">${chips.map(c => `<button data-mr="${c[0]}" class="${c[0] === S.mr ? 'on' : ''}">${esc(c[1])}<em>${c[2]}</em></button>`).join('')}</div>`;
    if (S.mr === 'potg') return top + `<div class="pgrid">${pots.map(x => potgCard(x, true)).join('')}</div>` + mlegal();
    let groups;
    if (S.mr === 'live') groups = [{ name: '진행 중', ms: ms.filter(m => m.state === 'live'), full: true }];
    else if (R.scrim) groups = scDays();
    else groups = R.byRound.filter(r => S.mr === 'all' || S.mr === 'r' + r.r).map(r => ({ name: r.name, sub: BO(r.matches[0] ? r.matches[0].bo : S.T.bo), ms: r.matches.filter(m => m.how !== 'bye' && m.state !== 'void') })).filter(g => g.ms.length);
    if (S.mr === 'all' && !R.scrim) groups.reverse();   // 최근 라운드 먼저
    return top + `<div class="mgrid">${groups.map(g => `<div class="card"><div class="ch"><span class="k">${g.full ? 'LIVE NOW' : R.scrim ? 'SCRIM' : enRound(g)}</span><b>${esc(g.name)}</b><span class="sp"></span>${g.sub ? `<span class="more">${esc(g.sub)}</span>` : ''}</div><div class="ml">${g.ms.map(m => row(m, R.scrim ? BO(m.bo) : g.full ? mTitle(m) : (g.ms.length > 1 ? m.no + '경기' : m.rn))).join('')}</div></div>`).join('')}</div>` + mlegal();
  }

  // ── 화면: 팀(넓은 화면 = 목록 + 상세 · 좁은 화면 = 목록 → 누르면 상세가 화면 전체) ──
  function vTeams() {
    const T = S.T, rec = teamRec();
    const ids0 = Object.keys(T.teams || {}).sort((a, b) => (Number(T.teams[a].seed) || 99) - (Number(T.teams[b].seed) || 99)), seen = new Set();
    const ids = S.R.scrim ? ids0.filter(id => { const q = T.teams[id].src; if (!q || seen.has(q)) return false; seen.add(q); return true; }) : ids0;   // 🥊 스크림 = 경기마다 명단 사본이 있어 같은 팀은 하나만
    if (S.R.scrim && S.team && T.teams[S.team] && !ids.includes(S.team)) S.team = ids.find(id => T.teams[id].src === T.teams[S.team].src) || S.team;
    if (wide() && (!S.team || !T.teams[S.team])) S.team = (S.R.champ && S.R.champ.id) || ids[0];
    const list = ids.map(id => { const [c, t] = teamStatus(id, rec[id]); return `<button class="ti${id === S.team ? ' on' : ''}${c === 'out' ? ' out' : ''}" data-team="${esc(id)}" style="--h:${hueOf(id)}">${em(id)}<div><b>${esc(T.teams[id].name)}</b><small class="${c}">${esc(t || (S.R.scrim ? '' : '시드 ' + (T.teams[id].seed || '-')))}</small></div><span class="rec">${rec[id].w}-${rec[id].l}</span></button>`; }).join('');
    const det = S.team && T.teams[S.team] ? teamDetail(S.team, rec) : '';
    return head('TEAMS', '참가 팀', `${ids.length}팀`) + `<div class="tm"><div class="tl">${list}</div><div class="tdw${det && !wide() ? ' open' : ''}">${det}</div></div>` + mlegal();
  }
// 📈 2026-12-02 팀 소개 = 치른 판 수에 따라 차등(사장님: 정보가 없으면 못 넣으니 첫 판 이후부터 차등해서) — 전부 경기 기록에서 자동으로 뽑음(누가 적지 않음)
  //   0판 = 명단만 + 「첫 판이 끝나면…」 한 줄 · 1판~ = 팀 기록 4칸(판 전적·판당 킬·판당 딜량·평균 경기 시간) + 대표 챔피언(위 줄) · 2판~ = 에이스(MVP 많은 순 → KDA) · 3판~ = 팀 성향 꼬리표(대회 평균과 견줌 · 3개까지)
  const PF_ACE = 2, PF_STYLE = 3;
  function teamProfile(id) {
    const o = { g: 0, gw: 0, k: 0, d: 0, dmg: 0, time: 0, tg: 0, P: {} };
    for (const m of allM()) { const my = S.R.scrim ? [m.a, m.b].find(q => S.T.teams[q] && S.T.teams[q].src === S.T.teams[id].src) : m.a === id || m.b === id ? id : null; if (!my) continue; for (const g of m.games) { const sd = sides(m, g); if (!sd || !sd[my]) continue;
      o.g++; if (g.w === my) o.gw++; if (sd.rec.gameTime) { o.time += sd.rec.gameTime; o.tg++; }
      for (const p of sd[my]) { o.k += p.k; o.d += p.d; o.dmg += p.dmg; const q = o.P[p.n.toLowerCase()] = o.P[p.n.toLowerCase()] || { n: p.n, g: 0, k: 0, d: 0, a: 0, dmg: 0, mvp: 0, ch: {} }; q.g++; q.k += p.k; q.d += p.d; q.a += p.a; q.dmg += p.dmg; if (p.mvp) q.mvp++; q.ch[p.c] = (q.ch[p.c] || 0) + 1; } } }
    return o;
  }
  function teamStyle(o) {   // 성향 꼬리표 [이름, 설명] — 대회 전체 평균(판당 한 팀 킬 · 경기 시간)과 견줌
    const A = agg(), avgK = A.games ? A.kills / (A.games * 2) : 0; let tsum = 0, tn = 0;
    for (const m of allM()) for (const g of m.games) { const r = recOf(g.gid); if (r && r.gameTime) { tsum += r.gameTime; tn++; } }
    const avgT = tn ? tsum / tn : 0, k = o.k / o.g, d = o.d / o.g, t = o.tg ? o.time / o.tg : 0, tags = [];
    if (o.gw === o.g) tags.push(['무패', `${o.g}판을 모두 이겼습니다`]);
    if (avgK && k >= avgK * 1.15) tags.push(['난전', `판당 ${k.toFixed(1)}킬 · 대회 평균 ${avgK.toFixed(1)}킬`]);
    if (avgK && d <= avgK * 0.85) tags.push(['단단한 수비', `판당 ${d.toFixed(1)}데스 · 대회 평균 ${avgK.toFixed(1)}데스`]);
    if (avgT && t && t <= avgT * 0.9) tags.push(['속전속결', `평균 ${mmss(t)} · 대회 평균 ${mmss(avgT)}`]);
    if (avgT && t && t >= avgT * 1.1) tags.push(['장기전', `평균 ${mmss(t)} · 대회 평균 ${mmss(avgT)}`]);
    const top = Object.values(o.P).sort((a, b) => b.dmg - a.dmg)[0], share = top && o.dmg ? top.dmg / o.dmg : 0;
    if (NAME_MODE !== 'team' && share >= 0.34) tags.push(['원맨 캐리', `${top.n} 선수가 팀 딜량의 ${Math.round(share * 100)}%`]);
    else if (share && share <= 0.25) tags.push(['고른 화력', `가장 많이 넣은 선수도 팀 딜량의 ${Math.round(share * 100)}%`]);
    return tags.slice(0, 3);
  }
  function teamIntro(id) {
    const o = teamProfile(id);
    if (!o.g) return { tags: '', body: '<p class="td-first">아직 치른 판이 없습니다 · 첫 판이 끝나면 팀 기록과 대표 챔피언이 여기에 나옵니다</p>' };
    const tile = (k, v, s) => `<div class="pf-t"><small>${k}</small><b class="num">${esc(v)}</b>${s ? `<span>${esc(s)}</span>` : ''}</div>`;
    const stats = `<div class="pf-ts">${tile('판 전적', `${o.gw}-${o.g - o.gw}`, `승률 ${Math.round(o.gw / o.g * 100)}%`)}${tile('판당 킬', (o.k / o.g).toFixed(1), `데스 ${(o.d / o.g).toFixed(1)}`)}${tile('판당 딜량', fmtN(o.dmg / o.g))}${o.tg ? tile('평균 경기 시간', mmss(o.time / o.tg)) : ''}</div>`;
    let ace = '';
    if (o.g >= PF_ACE && NAME_MODE !== 'team') { const p = Object.values(o.P).sort((a, b) => (b.mvp - a.mvp) || (kdaOf(b) - kdaOf(a)) || (b.dmg - a.dmg))[0];
      if (p) ace = `<div class="pf-ace"><small>ACE · 에이스</small><div><b>${esc(p.n)}</b><span class="pc">${Object.entries(p.ch).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => cimg(c, 'sm')).join('')}</span></div><span>${p.mvp ? `MVP ${p.mvp}번 · ` : ''}KDA ${kdaOf(p).toFixed(1)} · ${p.k}/${p.d}/${p.a}</span></div>`; }
    const st = o.g >= PF_STYLE ? teamStyle(o) : [];
    const tags = st.length ? `<div class="pf-tags">${st.map(([t, d]) => `<span title="${esc(d)}"><b>${esc(t)}</b>${esc(d)}</span>`).join('')}</div>` : '';
    const next = o.g < PF_ACE ? `${PF_ACE}판부터 에이스 · ${PF_STYLE}판부터 팀 성향이 나옵니다` : o.g < PF_STYLE ? `${PF_STYLE}판부터 팀 성향이 나옵니다` : !st.length ? '아직 뚜렷한 팀 성향이 없습니다 · 대회 평균과 비슷합니다' : '';
    return { tags: '', body: `<div class="td-pf"><div class="pf-row">${stats}${ace}</div>${tags}${next ? `<p class="td-next">${next}</p>` : ''}</div>` };
  }
  function teamDetail(id, rec) {
    const T = S.T, tm = T.teams[id], same = q => q === id || !!(S.R.scrim && T.teams[q] && tm.src && T.teams[q].src === tm.src), r = rec[id], [c, st] = teamStatus(id, r), ORD = { cap: 0, '': 1, sub: 2 };
    const mem = Object.values(tm.mem || {}).filter(Boolean).sort((a, b) => (ORD[a.r || ''] - ORD[b.r || '']) || String(a.n).localeCompare(String(b.n), 'ko'));
    // 선수별 이 대회 챔피언(많이 고른 순 3개) — 경기 기록에서
    const pc = {};
    for (const m of allM()) { const my = same(m.a) ? m.a : same(m.b) ? m.b : null; if (!my) continue; for (const g of m.games) { const sd = sides(m, g); for (const p of (sd && sd[my]) || []) { const k = p.n.toLowerCase(), o = pc[k] = pc[k] || {}; o[p.c] = (o[p.c] || 0) + 1; } } }
    const champsOf = n => Object.entries(pc[pname(n).toLowerCase()] || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cid]) => cimg(cid, 'sm')).join('');
    const sig = signature(id), pf = teamIntro(id);
    const path = allM().filter(m => (same(m.a) || same(m.b)) && m.how !== 'bye').map(m => {
      const mine = same(m.a), opp = mine ? m.b : m.a, otm = mine ? m.tb : m.ta, me = mine ? m.sa : m.sb, ot = mine ? m.sb : m.sa;
      const wl = m.state === 'done' ? (same(m.win) ? ['w', 'W'] : ['l', 'L']) : m.state === 'live' ? ['lv', 'LIVE'] : ['', '–'];
      const sc = m.how === 'admin' ? small('판정') : (m.games.length || m.state === 'done') ? `${me}:${ot}` : small((m.mode || BO(m.bo)));
      return `<div class="pr" data-match="${esc(m.id)}"><span class="r">${esc(S.R.scrim ? (whenOf(m) ? fmtT(whenOf(m)).split(' ')[0] : '미정') : mTitle(m))}</span><span class="wl ${wl[0]}">${wl[1]}</span><span class="o">${em(opp)}<span>${otm ? esc(otm.name) : esc(feeder(m, mine ? 'b' : 'a'))}</span></span><span class="s">${sc}</span></div>`;
    }).join('');
    const bye = allM().some(m => (m.a === id || m.b === id) && m.how === 'bye');
    return `<button class="back" data-back="1">${svg('back')}팀 목록</button><div class="card td" style="--h:${hueOf(id)}">${sig ? `<img class="td-bg" src="${esc(chSplash(sig))}" alt="">` : ''}<div class="td-wm" aria-hidden="true">${esc(tm.tag || tm.name)}</div><div class="td-h">${em(id)}<div><small>${S.R.scrim ? 'SCRIM' : 'SEED ' + esc(tm.seed || '-')}${tm.tag ? ' · ' + esc(tm.tag) : ''}</small><h2>${esc(tm.name)}</h2><div class="st">${c === 'c' ? '<b>우승</b> · ' : st ? esc(st) + ' · ' : ''}<span class="num">${r.w}</span>승 <span class="num">${r.l}</span>패${sig ? ` · 대표 챔피언 ${esc(chName(sig))}` : ''}</div>${pf.tags}</div></div>${pf.body}`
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
    const cnt = { matches: lvN ? `<em class="lv">${lvN} LIVE</em>` : '', teams: T ? `<em>${S.R && S.R.scrim ? S.R.teamRec.length : Object.keys(T.teams || {}).length}</em>` : '' };
    $('nav').innerHTML = `<small>MENU</small>` + VIEWS.map(([k, n]) => `<button data-go="${k}" class="${navOn === k ? 'on' : ''}">${svg(k)}${navNm(k, n)}${cnt[k] || ''}</button>`).join('');
    $('tabbar').innerHTML = VIEWS.map(([k, n]) => `<button data-go="${k}" class="${navOn === k ? 'on' : ''}">${svg(k)}${navNm(k, n)}${k === 'matches' && lvN ? '<i></i>' : ''}</button>`).join('');
    lqNav('nav'); lqNav('tabbar');
  }
  // 🫧 2026-12-16 큐컵 톤 = 고른 메뉴 뒤 판(.lq-nav)이 물방울처럼 옮겨 감(운영 보드 lqSync와 같은 말투) · 메뉴를 다시 그려도 전 자리에서 출발 · 움직임 줄이기면 CSS가 끔
  const LQ = {};
  function lqNav(box) {
    const el = $(box); if (!el) return;
    let i = el.querySelector(':scope > .lq-nav'); if (!i) { i = document.createElement('i'); i.className = 'lq-nav'; i.setAttribute('aria-hidden', 'true'); el.appendChild(i); }
    const on = el.querySelector('button.on');
    if (!on || !on.offsetWidth) { i.style.opacity = 0; delete LQ[box]; return; }
    const r = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight }, p = LQ[box];
    const set = q => { i.style.transform = `translate(${q.x}px,${q.y}px)`; i.style.width = q.w + 'px'; i.style.height = q.h + 'px'; };
    if (p && (p.x !== r.x || p.y !== r.y || p.w !== r.w || p.h !== r.h)) { i.style.transition = 'none'; set(p); i.style.opacity = 1; void i.offsetWidth; i.style.transition = ''; requestAnimationFrame(() => set(r)); }
    else { set(r); i.style.opacity = 1; }
    LQ[box] = r;
  }
  addEventListener('resize', () => { lqNav('nav'); lqNav('tabbar'); });
  function draw(anim) {
    const ids = tourneyIds();
    if (!S.sel || !S.list[S.sel]) S.sel = ids[0] || null;
    S.T = S.sel ? S.list[S.sel] : null; S.R = S.T ? TT.resolve(S.T) : null;
    shell();
    const v = $('view');
    if (!S.T) { v.innerHTML = (QB ? qEmpty() : `<div class="state"><b>아직 공개된 대회가 없습니다</b>운영진이 대회를 시작하면 여기에 대진표가 나옵니다.</div>`) + mlegal(); return; }
    document.title = `${S.T.name} · ${S.name || '투데이 매치'}`;
    const keep = anim ? 0 : v.scrollTop;
    { // 🏆 2026-12-12 크게 보기 창 톤 — 새로 끝난 경기(30초 갱신 때) = 진출 연출 한 번 · 대진표는 그 대회를 처음 볼 때만 전부 펼침
      const dn = new Set(real().filter(m => m.state === 'done').map(m => m.id)), pv = S.doneSeen[S.sel];
      if (pv) dn.forEach(id => { if (!pv.has(id)) S.advQ[S.sel + '/' + id] = Date.now(); }); S.doneSeen[S.sel] = dn;   // 다른 화면을 보던 중 끝났으면 2분 안에 대진표를 열 때 보여 줌
      S.adv = null; if (S.view === 'bracket') { const q = Object.keys(S.advQ).filter(k => k.startsWith(S.sel + '/') && Date.now() - S.advQ[k] < 120e3).map(k => k.slice(S.sel.length + 1)); Object.keys(S.advQ).forEach(k => { if (k.startsWith(S.sel + '/')) delete S.advQ[k]; }); if (q.length) S.adv = new Set(q); }
      S.brRv = S.view === 'bracket' && !S.brSeen.has(S.sel); if (S.view === 'bracket') S.brSeen.add(S.sel);
    }
    const html = { home: vHome, bracket: vBracket, matches: vMatches, highlights: vHighlights, records: vRecords, teams: vTeams, match: vMatch }[S.view]();
    v.innerHTML = `<div class="${anim ? 'page' : ''}">${html}</div>`;
    v.scrollTop = keep;
    if (S.view === 'bracket') requestAnimationFrame(lines);
  }
  // 🟢 2026-12-12 큐 서버 = 새 큐 로고(R2 · notes queue-logo) — 왼쪽 위 가로 로고 · 휴대폰 머리 심볼 · 탭 아이콘 · 대회 없을 때 큰 로고 + 소개 글
  //   들어올 때 로고 애니메이션 = queue-intro.js(이 탭에서 한 번)
  //   🟢 2026-12-14 대회 없을 때 큰 로고 = 세로 조합 F(queue-f.svg · notes queue-logo/lockup-ideas/f-export.cjs) · 왼쪽 위·휴대폰 머리는 그대로
  const QB = SID === 'queue' || !!DEMO;
  function queueBrand() {
    document.body.classList.add('qb');
    $('logo').outerHTML = `<img class="qlock" id="logo" src="img/server/queue-d.svg" alt="QUEUE">`;   // 🟢 2026-12-14 사장님 고름 = D(심볼이 Q 자리 · 「(Q)UEUE」)
    $('logo2').innerHTML = `<img src="img/server/queue.svg" alt="큐">`;
    const ic = document.querySelector('link[rel="icon"]'); if (ic) ic.href = 'img/server/queue-fav.png';
  }
  const qEmpty = () => `<div class="qhome"><img class="ql qf" src="img/server/queue-f.svg" alt="큐 QUEUE"><p class="qt">게임으로 만들어 내는 소중한 인연</p><div class="qr"><i></i><small>TOURNAMENT</small><i></i></div><img class="qch" src="img/server/char/wait.png" alt=""><b>아직 공개된 대회가 없습니다</b><span>운영진이 대회를 시작하면 여기에 대진표가 나옵니다.</span></div>`;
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
    const hf = e.target.closest('[data-hf]'); if (hf) { S.hf = hf.dataset.hf; draw(); return; }
    const hs = e.target.closest('[data-hs]'); if (hs) { S.hs = hs.dataset.hs; draw(); return; }
    const rs = e.target.closest('[data-rs]'); if (rs) { S.rs = rs.dataset.rs; draw(); return; }
    const r = e.target.closest('[data-r]'); if (r) { S.round = Number(r.dataset.r); draw(); return; }
    const c = e.target.closest('[data-mr]'); if (c) { S.mr = c.dataset.mr; draw(); return; }
    const tm = e.target.closest('[data-team]'); if (tm && S.T && S.T.teams[tm.dataset.team]) { go('teams', tm.dataset.team); return; }
    const mt = e.target.closest('[data-match]'); if (mt && S.R && S.R.matches[mt.dataset.match]) go('match', mt.dataset.match);
  });
  let _pv = null;
  document.addEventListener('mouseover', e => {
    if (!wide() || matchMedia('(hover: none)').matches) return;
    const c = e.target.closest('.pg[data-clip]'); if (!c || c.querySelector('video.pv') || (_pv && _pv.c === c)) return;
    if (_pv) clearTimeout(_pv.t);
    const id = c.dataset.clip;
    _pv = { c, t: setTimeout(async () => {
      let u = DEMO_CLIP;
      if (!DEMO) { try { u = `${RELAY}/clip/${encodeURIComponent(id)}?auth=${encodeURIComponent(await window.tnAnon(B.key))}`; } catch (_) { return; } }
      if (!c.isConnected || !c.matches(':hover')) return;
      const v = document.createElement('video'); v.className = 'pv'; v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.src = u; v.onerror = () => v.remove();
      const bg = c.querySelector('.pg-bg'); if (bg) bg.after(v); else c.prepend(v);
    }, 450) };
  });
  document.addEventListener('mouseout', e => {
    const c = e.target.closest('.pg[data-clip]'); if (!c || c.contains(e.relatedTarget)) return;
    if (_pv && _pv.c === c) { clearTimeout(_pv.t); _pv = null; }
    const v = c.querySelector('video.pv'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }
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

  async function main() {
    fromHash();
    $('legal').innerHTML = $('legaltpl').innerHTML;
    const champs = loadChamps();
    if (QB) queueBrand();
    if (DEMO) { S.name = '큐'; $('svname').textContent = $('svname2').textContent = '큐 서버 · 예시 대회'; S.list = demo(DEMO); await champs; draw(true); return; }
    if (!SID || SID.length < 2) { fail('대회 주소가 올바르지 않습니다', '받은 대회 페이지 링크를 그대로 열어 주세요.'); return; }
    try {
      const btok = await window.tnAnon(B.key);
      const info = await window.tnGet(B.db, btok, `today/communities/${SID}`);
      if (!info || !info.name) { fail('없는 서버입니다', '대회 주소를 다시 확인해 주세요.'); return; }
      S.name = String(info.name).slice(0, 20);
      if (!QB) { window.tnLook(SID, S.name, $('logo'), true); window.tnLook(SID, S.name, $('logo2'), true); }   // 🏆 2026-12-12 강조색 = 금색(크게 보기 창 톤) · 로고만 서버 것 · 큐 = queueBrand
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
      teams[id] = Object.assign({ name: TN[i % TN.length], seed: i + 1, mem }, i === 1 ? { hue: 48 } : i === 2 ? { hue: 188 } : {});
    }
    const fav = {}; ids.forEach((id, i) => { fav[id] = [CH[(i * 5) % CH.length], CH[(i * 5 + 1) % CH.length], CH[(i * 5 + 2) % CH.length], CH[(i * 5 + 3) % CH.length], CH[(i * 5 + 4) % CH.length]]; });
    let ihM = null;
    if (kind === 'ih') {   // 🎲 예시 운영 내전 = 20명 · 3판 · 판마다 팀을 새로(2판째 = 고정 2판)
      const pl = []; ids.slice(0, 4).forEach(id => Object.entries(teams[id].mem).filter(([, x]) => x.r !== 'sub').forEach(([k, x]) => pl.push([k, x.n])));
      for (const k of Object.keys(teams)) delete teams[k]; ids.length = 0; ihM = {};
      for (let r = 1; r <= 3; r++) { const sh = pl.map(x => [x, rnd()]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
        for (let i = 0; i < 2; i++) { for (const [sd, off] of [['a', 0], ['b', 5]]) { const id = `r${r}m${i}${sd}`, five = sh.slice(i * 10 + off, i * 10 + off + 5), mem = {};
            five.forEach(([k, n], j) => { mem[k] = { n, r: j ? '' : 'cap' }; }); teams[id] = { name: pname(five[0][1]) + ' 팀', seed: i * 2 + (sd === 'a' ? 1 : 2), mem }; ids.push(id); fav[id] = [CH[(r * 7 + i * 3) % CH.length], CH[(r * 7 + i * 3 + 1) % CH.length], CH[(r * 7 + i * 3 + 2) % CH.length], CH[(r * 7 + i * 3 + 3) % CH.length], CH[(r * 7 + i * 3 + 4) % CH.length]]; }
          ihM[`r${r}m${i}`] = Object.assign({ r, i, a: `r${r}m${i}a`, b: `r${r}m${i}b` }, r === 2 ? { fix: 2 } : { bo: 1 }); } }
    }
    if (kind === 'sc') {   // 🥊 예시 스크림 = 네 팀 · 경기마다 명단 사본(src = 원래 팀)
      const base = ids.slice(0, 4).map(id => [id, teams[id]]), day = new Date(); for (const k of Object.keys(teams)) delete teams[k]; ids.length = 0; ihM = {}; day.setHours(20, 0, 0, 0);
      [[0, 1, -1, 0], [2, 3, -1, 2], [0, 2, 1, 0], [1, 3, 1, 2], [0, 3, null, 0]].forEach(([x, y, d, h], i) => { const id = `r1m${i}`; [['a', x], ['b', y]].forEach(([sd, q]) => { teams[id + sd] = Object.assign({}, base[q][1], { src: base[q][0], hue: [10, 48, 188, 280][q] }); ids.push(id + sd); fav[id + sd] = fav[base[q][0]]; }); ihM[id] = Object.assign({ r: 1, i, a: id + 'a', b: id + 'b', bo: i === 4 ? 1 : 3 }, d == null ? {} : { when: +day + d * 864e5 + h * 3600e3 }); });
    }
    const now = Date.now(), fmt = kind === 'rr' ? 'rr' : kind === 'ih' || kind === 'sc' ? 'ih' : 'se';
    const T = { fearless: kind === '8' ? 'hard' : null, name: kind === 'rr' ? '큐 겨울 리그' : kind === '16' ? '큐 멸망전 시즌 1' : '가을 멸망전', fmt, bo: kind === 'rr' ? 1 : (kind === '16' ? 1 : 3), boF: kind === 'rr' ? undefined : (kind === '16' ? 3 : 5), st: 'live', at: now, teams };
    T.matches = fmt === 'ih' ? ihM : fmt === 'rr' ? TT.makeRR(ids, T.bo) : TT.makeSE(ids, T.bo, T.boF);
    if (fmt === 'ih') { T.name = '큐 금요 내전'; T.bo = 1; delete T.boF; }
    if (kind === 'sc') { T.name = '제1회 큐컵 스크림'; T.scrim = 'demo'; }
    T.res = {}; let k = 0, t0 = now - 3 * 3600e3;
    const LBL = [['트리플킬', ['체력 18%']], ['더블킬', ['에이스']], ['쿼드라킬', ['딜량 1위']], ['펜타킬', ['체력 9%', '에이스']], ['더블킬', ['바론 한타']]];
    const mkRec = (mid, w, l, gid) => {
      const mm = T.matches[mid], used = new Set(), pick = id => { let c = fav[id][ri(0, 4)]; if (used.has(c)) c = CH.find(x => !used.has(x)); used.add(c); return c; };
      const side = (id, win) => Object.values(teams[id].mem).filter(x => x.r !== 'sub').map(x => ({ summonerName: x.n.split('#')[0], championId: pick(id), kills: ri(win ? 4 : 1, win ? 14 : 8), deaths: ri(win ? 1 : 4, win ? 7 : 12), assists: ri(3, 18), damage: ri(9000, 42000), taken: ri(12000, 52000), isWin: win, teamId: win ? 100 : 200 }));
      const stats = side(w, true).concat(side(l, false)), top = stats.filter(p => p.isWin).sort((a, b) => (b.kills + b.assists) / Math.max(1, b.deaths) - (a.kills + a.assists) / Math.max(1, a.deaths))[0];
      const star = stats.filter(p => p.isWin).sort((a, b) => b.kills - a.kills)[0], L = LBL[ri(0, LBL.length - 1)];
      const hp = stats.filter(p => p.isWin && p !== star)[ri(0, 3)], HK = [['버티기', ['받아낸 피해 1위']], ['광역 이니시', ['적 4명']], ['바론 스틸', ['21:40']], ['생명줄', ['아군 2명 살림']]][ri(0, 3)];
      // 🏟️ 예시 밴픽(블루 = 진 팀·이긴 팀 번갈아 · 토너먼트 교차 선택 순서 B R B R B R / 픽 B R R B B R / 밴 R B R B / 픽 R B B R)
      const bl = ri(0, 1) ? w : l, rd = bl === w ? l : w, pkB = stats.filter(p => (p.isWin ? w : l) === bl), pkR = stats.filter(p => (p.isWin ? w : l) === rd), bn = CH.filter(c => !stats.some(p => p.championId === c)).slice(ri(0, 4), ri(0, 4) + 10);
      const ord = [['b', 'B'], ['b', 'R'], ['b', 'B'], ['b', 'R'], ['b', 'B'], ['b', 'R'], ['p', 'B'], ['p', 'R'], ['p', 'R'], ['p', 'B'], ['p', 'B'], ['p', 'R'], ['b', 'R'], ['b', 'B'], ['b', 'R'], ['b', 'B'], ['p', 'R'], ['p', 'B'], ['p', 'B'], ['p', 'R']];
      let bi = 0, ib = 0, ir = 0; const seq = ord.map(([t, sd]) => t === 'b' ? ['b', sd, bn[bi++] || CH[bi], '', ''] : (x => ['p', sd, x.championId, x.summonerName, ''])(sd === 'B' ? pkB[ib++] : pkR[ir++]));
      const draft = { seq, fl: T.fearless || null, viol: gid === 'g1' ? [{ s: 'R', c: seq.find(x => x[0] === 'p' && x[1] === 'R')[2] }] : null, vx: gid === 'g1' ? [{ s: 'B', c: CH[3], n: pkB[0] && pkB[0].summonerName, at: now }] : null };
      S.recs[gid] = { r: { draft, series: { a: bl, b: rd }, stats, winner: mm.a === w ? 'teamA' : 'teamB', gameTime: ri(1080, 1860), mvp: top.summonerName, potg: { name: star.summonerName, championId: star.championId, label: L[0], tags: L[1], hero: ri(0, 2) ? { name: hp.summonerName, championId: hp.championId, label: HK[0], tags: HK[1] } : null } }, at: now };
    };
    const play = (mid, wins) => { T.res[mid] = {}; wins.forEach(w => { const gid = 'g' + (k++); T.res[mid][gid] = { w, at: t0 += 600e3, day: '2026-12-01', n: 1 }; }); };
    if (kind === 'sc') { play('r1m0', ['r1m0a', 'r1m0b', 'r1m0a']); play('r1m1', ['r1m1b', 'r1m1b']); }
    else if (fmt === 'ih') { play('r1m0', ['r1m0a']); play('r1m1', ['r1m1b']); play('r2m0', ['r2m0a', 'r2m0b']); play('r2m1', ['r2m1b']); }
    else if (fmt === 'rr') {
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
    if (kind !== 'sc') { const nx = Object.values(TT.resolve(T).matches).filter(m => m.state !== 'done' && m.state !== 'live' && m.how !== 'bye'); nx.forEach((m, i) => { T.matches[m.id].when = now + (i + 1) * 75 * 60e3 + 20 * 60e3; }); }
    const D = { demo1: T };
    if (kind !== 'rr' && kind !== 'ih' && kind !== 'sc') {
      const P = Object.assign(JSON.parse(JSON.stringify(T)), { name: '여름 멸망전', st: 'done', at: now - 90 * 86400e3 }); P.matches = TT.makeSE(ids.slice(0, 4), 1, 3); P.res = {};
      TT.resolve(P).byRound[0].matches.forEach(m => { P.res[m.id] = { a: { w: m.a, at: now - 90 * 86400e3 } }; });
      const f = TT.resolve(P).byRound[1].matches[0]; P.res[f.id] = { x: { w: f.a, at: now - 89 * 86400e3 }, y: { w: f.b, at: now - 89 * 86400e3 + 1 }, z: { w: f.a, at: now - 89 * 86400e3 + 2 } };
      D.demo0 = P;
    }
    return D;
  }
  main();
})();
