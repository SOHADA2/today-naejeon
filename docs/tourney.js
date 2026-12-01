// 🏆 대회 페이지(tourney.html?s={서버}[&t={대회}] · /t/{서버}) — 앱처럼 화면을 탭으로 나눔: 홈 · 대진표 · 경기 · 팀(주소 끝 #bracket · #matches · #teams/{팀})
//   읽기 = 기본 서버 today/communities/{서버}(이름·전용 서버) → 그 서버 today/c/{서버}/tourneys(목록 shallow + 대회마다 st → 진행 중·끝난 대회만 통째 · 준비 중은 안 받음)
//   ⚠️ 실시간 연결(SSE) 쓰지 말 것 — 서버 동시 접속 100에 셈(구경꾼이 선수 자리를 뺏음) · 짧은 REST는 안 셈 → 진행 중이면 30초마다 st·res·matches만 · 탭이 숨으면 멈춤
//   🧪 ?demo=8 | 16 | rr = 서버 없이 가짜 대회(디자인 확인용 · 이름 전부 가짜)
//   🔒 NAME_MODE = 선수 이름 공개 방식(사장님 결정 대기) — 'name' 롤 이름(#태그 없이) · 'team' 팀 이름만(선수 칸 숨김)
(() => {
  const NAME_MODE = 'name';
  const POLL_MS = 30000, LIST_MS = 120000;
  const $ = id => document.getElementById(id), B = window.TN_BASE, TT = window.tnTourney;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const Q = new URLSearchParams(location.search);
  const pm = location.pathname.match(/\/t\/([a-z0-9_-]{2,24})\/?$/i);
  const SID = ((pm && pm[1]) || Q.get('s') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  const DEMO = Q.get('demo');
  const S = { name: '', db: null, tok: null, list: {}, sel: Q.get('t') || null, view: 'home', team: null, round: null, mr: 'all', listAt: 0, at: 0, timer: null, T: null, R: null };
  const fmtT = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ago = ms => { const s = Math.max(0, (Date.now() - ms) / 1000); return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : fmtT(ms); };
  const pname = n => String(n || '?').split('#')[0].trim().slice(0, 16) || '?';
  const wide = () => matchMedia('(min-width:900px)').matches;
  const ICON = {
    home: '<path d="M3.5 10.5 12 4l8.5 6.5V20H15v-6H9v6H3.5z"/>',
    bracket: '<path d="M3 5h6v4H3zM3 15h6v4H3zM9 7h3v10H9M12 12h3M15 10h6v4h-6z"/>',
    matches: '<path d="M4 6h16M4 12h16M4 18h11"/>',
    teams: '<path d="M12 3.5 19.5 6v5.5c0 4.4-3.1 7.9-7.5 9-4.4-1.1-7.5-4.6-7.5-9V6z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${ICON[k]}</svg>`;
  const VIEWS = [['home', '홈'], ['bracket', '대진표'], ['matches', '경기'], ['teams', '팀']];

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

  // ── 도우미 ──
  const HUES = [205, 352, 158, 32, 268, 188, 118, 312, 8, 48, 232, 140, 290, 172, 22, 250];
  function em(id) {
    const T = S.T, tm = id && T.teams && T.teams[id]; if (!tm) return `<span class="em tbd"><span>?</span></span>`;
    const seed = Number(tm.seed) || (Object.keys(T.teams).indexOf(id) + 1), champ = S.R && S.R.champ && S.R.champ.id === id;
    const lab = String(tm.tag || tm.name || '?').trim().slice(0, tm.tag ? 3 : 1);
    return `<span class="em${champ ? ' gold' : ''}" style="--h:${HUES[(seed - 1) % HUES.length]}"><span>${esc(lab)}</span></span>`;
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
  // 경기 한 줄(홈·경기 화면) — 팀을 누르면 팀 화면
  function row(m, title) {
    const c = id => m.win ? (m.win === id ? 'win' : 'lose') : '';
    const side = (id, tm, s) => tm ? `<div class="${s}" data-team="${esc(id)}">${s === 'a' ? `<span class="${c(id)}">${esc(tm.name)}</span>${em(id)}` : `${em(id)}<span class="${c(id)}">${esc(tm.name)}</span>`}</div>` : `<div class="${s}"><span class="tbd">${esc(feeder(m, s))}</span></div>`;
    let sc;
    if (m.how === 'admin') sc = `<span class="s">${small('판정')}</span>`;
    else if (m.ta && m.tb && (m.games.length || m.state === 'done')) sc = `<span class="s"><span class="${c(m.a)}">${m.sa}</span><i>:</i><span class="${c(m.b)}">${m.sb}</span>${m.state === 'live' ? '<span class="lvt">LIVE</span>' : ''}</span>`;
    else sc = `<span class="s">${small(m.state === 'ready' ? 'vs' : '대기')}</span>`;
    const w = m.state === 'done' || m.state === 'live' ? fmtT(lastAt(m)) : BO(m.bo);
    return `<div class="mr"><div class="w"><b>${esc(title || mTitle(m))}</b>${esc(w)}</div>${side(m.a, m.ta, 'a')}${sc}${side(m.b, m.tb, 'b')}</div>`;
  }
  const head = (k, h, sub) => `<div class="vh"><div><div class="k">${k}</div><h1>${h}</h1></div><span class="sp"></span><span class="sub">${esc(sub || '')}</span></div>`;

  // ── 화면: 홈 ──
  function vHome() {
    const T = S.T, R = S.R, lv = T.st === 'live', ms = real();
    const done = ms.filter(m => m.state === 'done').length;
    const fmt = T.fmt === 'rr' ? '풀리그' : '싱글 토너먼트';
    const bo = T.fmt === 'rr' ? BO(T.bo) : (T.boF && T.boF !== T.bo ? `${BO(T.bo)} · 결승 ${BO(T.boF)}` : BO(T.bo));
    const steps = R.byRound.map(r => { const rr = r.matches.filter(m => m.how !== 'bye' && m.state !== 'void'), d = rr.filter(m => m.state === 'done').length; return { name: r.name, d, n: rr.length || 1, open: d < rr.length }; });
    const cur = steps.findIndex(s => s.open);
    let champ = '';
    if (R.champ) { const mem = Object.values((T.teams[R.champ.id] || {}).mem || {}).filter(x => x && x.r !== 'sub'); champ = `<div class="champ" data-team="${esc(R.champ.id)}">${em(R.champ.id)}<div><small>CHAMPION</small><b>${esc(R.champ.name)}</b>${NAME_MODE === 'team' ? '' : `<span>${mem.map(x => esc(pname(x.n))).join(' · ')}</span>`}</div></div>`; }
    const hero = `<div class="hero"><div class="k">${lv ? 'NOW PLAYING' : 'FINISHED'}</div><h2>${esc(T.name)}</h2>`
      + `<div class="meta"><span><b>${fmt}</b></span><span>${Object.keys(T.teams || {}).length}팀</span><span>${esc(bo)}</span><span>경기 <b class="num">${done}</b> / ${ms.length}</span></div>`
      + `<span class="badge ${lv ? 'live' : 'done'}">${lv ? 'LIVE' : '종료'}</span>`
      + (T.fmt === 'rr' ? '' : `<div class="steps">${steps.map((s, i) => `<div class="${i === cur ? 'cur' : ''}"><i><b style="width:${Math.round(s.d / s.n * 100)}%"></b></i><span>${esc(s.name)} ${s.d}/${s.n}</span></div>`).join('')}</div>`)
      + champ + `</div>`;
    let L = ms.filter(m => m.state === 'live'), k = 'LIVE', h = '지금 경기';
    if (!L.length) { L = ms.filter(m => m.state === 'ready' && m.ta && m.tb).slice(0, 4); k = 'NEXT'; h = '다음 경기'; }
    const boards = lv && L.length ? `<div class="card"><div class="ch"><span class="k">${k}</span><b>${h}</b></div><div class="boards">${L.map(board).join('')}</div></div>` : '';
    const recent = ms.filter(m => m.state === 'done' || m.state === 'live').sort((x, y) => lastAt(y) - lastAt(x)).slice(0, 5);
    const recentC = `<div class="card"><div class="ch"><span class="k">RESULTS</span><b>최근 결과</b><span class="sp"></span><button class="more" data-go="matches">전체 ›</button></div><div class="ml">${recent.length ? recent.map(m => row(m)).join('') : '<p class="none">아직 끝난 경기가 없습니다</p>'}</div></div>`;
    let side2 = '';
    if (T.fmt === 'rr') side2 = `<div class="card"><div class="ch"><span class="k">STANDINGS</span><b>순위</b><span class="sp"></span><button class="more" data-go="bracket">전체 ›</button></div>${stdTable((R.standings || []).slice(0, 5))}</div>`;
    else if (lv) {
      const rec = teamRec(), alive = Object.keys(T.teams || {}).filter(id => !rec[id].out).sort((a, b) => (Number(T.teams[a].seed) || 99) - (Number(T.teams[b].seed) || 99));
      side2 = `<div class="card"><div class="ch"><span class="k">ALIVE</span><b>남은 팀 ${alive.length}</b><span class="sp"></span><button class="more" data-go="teams">팀 ›</button></div><div class="alive">${alive.map(id => `<button data-team="${esc(id)}">${em(id)}<b>${esc(T.teams[id].name)}</b></button>`).join('')}</div></div>`;
    }
    return head('TOURNAMENT', '홈', S.name ? S.name + ' 서버' : '').replace('class="vh"', 'class="vh hm"') + `<div class="home"><div>${hero}${boards}</div><div>${recentC}${side2}</div></div>` + updLine() + mlegal();
  }
  function board(m) {
    const lv = m.state === 'live', g = m.games.length + 1;
    const side = (tm, id, sc) => `<div class="sb-t" data-team="${esc(id)}">${em(id)}<b>${esc(tm ? tm.name : '미정')}</b><div class="pips">${Array.from({ length: m.need }, (_, i) => `<u class="${i < sc ? 'on' : ''}"></u>`).join('')}</div></div>`;
    return `<div class="sb${lv ? ' live' : ''}"><div class="sb-h"><b>${esc(mTitle(m))}</b><span>${esc(BO(m.bo))}</span><span class="sp"></span><span class="badge ${lv ? 'live' : 'next'}">${lv ? 'LIVE' : '다음'}</span></div>`
      + `<div class="sb-m">${side(m.ta, m.a, m.sa)}<div class="sb-sc"><span class="${m.sa > m.sb ? 'w' : ''}">${m.sa}</span><i>:</i><span class="${m.sb > m.sa ? 'w' : ''}">${m.sb}</span></div>${side(m.tb, m.b, m.sb)}</div>`
      + `<div class="sb-f">${lv ? `<span class="g">GAME ${g}</span><span>${m.need}승 먼저 · 마지막 결과 ${esc(ago(lastAt(m)))}</span>` : `<span>${m.need > 1 ? m.need + '승 먼저' : '단판'} · 경기 방이 열리면 시작합니다</span>`}</div></div>`;
  }
  const stdTable = st => `<table class="std"><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>판 득실</th></tr></thead><tbody>${st.map(p => `<tr class="${p.rank === 1 ? 'first' : ''}" data-team="${esc(p.id)}"><td><span class="rk">${p.rank}</span></td><td class="tm"><div>${em(p.id)}<span>${esc(p.name)}</span></div></td><td class="num">${p.w}</td><td class="num">${p.l}</td><td class="num gd">${p.gw}-${p.gl}</td></tr>`).join('')}</tbody></table>`;

  // ── 화면: 대진표 ──
  function card(m) {
    const r = side => {
      const id = side === 'a' ? m.a : m.b, tm = side === 'a' ? m.ta : m.tb, sc = side === 'a' ? m.sa : m.sb;
      const cls = !tm ? ' tbd' : m.win ? (m.win === id ? ' win' : ' lose') : '';
      const label = tm ? esc(tm.name) : (m.how === 'bye' ? '부전승' : esc(feeder(m, side)));
      const showSc = tm && m.ta && m.tb && (m.games.length || m.state === 'done') && m.how !== 'admin';
      return `<div class="mc-r${cls}"${tm ? ` data-team="${esc(id)}"` : ''}>${em(id)}<b>${label}</b><em>${showSc ? sc : (m.how === 'admin' && m.win === id ? 'W' : '')}</em></div>`;
    };
    const fin = S.T.fmt !== 'rr' && m.r === S.R.rounds, nx = nextOf(m), multi = S.R.byRound.find(x => x.r === m.r).matches.length > 1;
    return `<div class="mw" data-m="${esc(m.id)}"><div class="mc-cap"><span>${multi ? m.no + '경기' : '&nbsp;'}</span><span>${m.state === 'live' ? '<span class="lv">■ LIVE</span> · ' : ''}${esc(BO(m.bo))}${m.state === 'done' || m.how ? ' · ' + esc(stLabel(m)) : ''}</span></div>`
      + `<div class="mc${m.state === 'live' ? ' live' : ''}${fin ? ' fin' : ''}${m.how === 'bye' ? ' bye' : ''}">${r('a')}${r('b')}</div>` + (nx ? `<p class="nx">승자 → <b>${esc(nx)}</b></p>` : '') + `</div>`;
  }
  function vBracket() {
    const T = S.T, R = S.R, nT = Object.keys(T.teams || {}).length;
    if (T.fmt === 'rr') return head('STANDINGS', '순위 · 라운드', `풀리그 · ${nT}팀 · 시리즈 승 → 판 득실 순`)
      + `<div class="card">${stdTable(R.standings || [])}</div><div class="rr-rounds">${R.byRound.map(r => `<div><h3>${esc(r.name)}</h3>${r.matches.map(card).join('')}</div>`).join('')}</div>`;
    const open = R.byRound.find(r => r.matches.some(m => m.state !== 'done' && m.state !== 'void'));
    if (!S.round || !R.byRound.some(r => r.r === S.round)) S.round = (open || R.byRound[R.byRound.length - 1]).r;
    return head('BRACKET', '대진표', `싱글 토너먼트 · ${nT}팀`)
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

  // ── 화면: 경기 ──
  function vMatches() {
    const R = S.R, ms = real(), lvN = ms.filter(m => m.state === 'live').length;
    const chips = [['all', '전체', ms.length]].concat(lvN ? [['live', '진행 중', lvN]] : []).concat(R.byRound.map(r => ['r' + r.r, r.name, r.matches.filter(m => m.how !== 'bye' && m.state !== 'void').length]).filter(c => c[2]));
    if (!chips.some(c => c[0] === S.mr)) S.mr = 'all';
    let groups;
    if (S.mr === 'live') groups = [{ name: '진행 중', ms: ms.filter(m => m.state === 'live'), full: true }];
    else groups = R.byRound.filter(r => S.mr === 'all' || S.mr === 'r' + r.r).map(r => ({ name: r.name, sub: BO(r.matches[0] ? r.matches[0].bo : S.T.bo), ms: r.matches.filter(m => m.how !== 'bye' && m.state !== 'void') })).filter(g => g.ms.length);
    if (S.mr === 'all') groups.reverse();   // 최근 라운드 먼저
    return head('MATCHES', '경기 일정 · 결과', `끝난 경기 ${ms.filter(m => m.state === 'done').length} / ${ms.length}`)
      + `<div class="chips">${chips.map(c => `<button data-mr="${c[0]}" class="${c[0] === S.mr ? 'on' : ''}">${esc(c[1])}<em>${c[2]}</em></button>`).join('')}</div>`
      + `<div class="mgrid">${groups.map(g => `<div class="card"><div class="ch"><b>${esc(g.name)}</b><span class="sp"></span>${g.sub ? `<span class="more">${esc(g.sub)}</span>` : ''}</div><div class="ml">${g.ms.map(m => row(m, g.full ? mTitle(m) : (g.ms.length > 1 ? m.no + '경기' : m.rn))).join('')}</div></div>`).join('')}</div>` + mlegal();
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
    const path = allM().filter(m => (m.a === id || m.b === id) && m.how !== 'bye').map(m => {
      const mine = m.a === id, opp = mine ? m.b : m.a, otm = mine ? m.tb : m.ta, me = mine ? m.sa : m.sb, ot = mine ? m.sb : m.sa;
      const wl = m.state === 'done' ? (m.win === id ? ['w', 'W'] : ['l', 'L']) : m.state === 'live' ? ['lv', 'LIVE'] : ['', '–'];
      const sc = m.how === 'admin' ? small('판정') : (m.games.length || m.state === 'done') ? `${me}:${ot}` : small(BO(m.bo));
      return `<div class="pr"><span class="r">${esc(mTitle(m))}</span><span class="wl ${wl[0]}">${wl[1]}</span><span class="o"${opp && otm ? ` data-team="${esc(opp)}"` : ''}>${em(opp)}<span>${otm ? esc(otm.name) : esc(feeder(m, mine ? 'b' : 'a'))}</span></span><span class="s">${sc}</span></div>`;
    }).join('');
    const bye = allM().some(m => (m.a === id || m.b === id) && m.how === 'bye');
    return `<button class="back" data-back="1">${svg('back')}팀 목록</button><div class="card td"><div class="td-h">${em(id)}<div><small>SEED ${esc(tm.seed || '-')}${tm.tag ? ' · ' + esc(tm.tag) : ''}</small><h2>${esc(tm.name)}</h2><div class="st">${c === 'c' ? '<b>우승</b> · ' : st ? esc(st) + ' · ' : ''}<span class="num">${r.w}</span>승 <span class="num">${r.l}</span>패</div></div></div>`
      + `<div class="td-g">${NAME_MODE === 'team' ? '' : `<div><h3>ROSTER · 선수</h3><ul class="roster">${mem.map(x => `<li class="${x.r === 'sub' ? 'sub' : ''}"><span>${esc(pname(x.n))}</span>${x.r === 'cap' ? '<i class="cap">CAPTAIN</i>' : x.r === 'sub' ? '<i>SUB</i>' : ''}</li>`).join('') || '<li><span style="color:var(--ink-3)">등록된 선수 없음</span></li>'}</ul></div>`}`
      + `<div${NAME_MODE === 'team' ? ' style="grid-column:1/-1"' : ''}><h3>MATCHES · 경기</h3><div class="path">${bye ? `<div class="pr"><span class="r">${esc(S.R.byRound[0].name)}</span><span class="wl w">W</span><span class="o"><span style="color:var(--ink-3)">부전승</span></span><span></span></div>` : ''}${path || '<p class="none">경기 없음</p>'}</div></div></div></div>`;
  }

  const updLine = () => S.T && S.T.st === 'live' && !DEMO ? `<p class="upd">30초마다 새로 고침 · 마지막 ${fmtT(S.at || Date.now())}</p>` : '';
  const mlegal = () => `<div class="mlegal">${$('legaltpl').innerHTML}</div>`;

  // ── 틀(왼쪽 메뉴·아래 탭 바·대회 고르기) ──
  function tourneyIds() { return Object.keys(S.list).sort((a, b) => (S.list[a].st === 'live' ? 0 : 1) - (S.list[b].st === 'live' ? 0 : 1) || (S.list[b].at || 0) - (S.list[a].at || 0)); }
  function shell() {
    const ids = tourneyIds(), T = S.T;
    const tb = id => `<button class="tbtn${id === S.sel ? ' on' : ''}" data-t="${esc(id)}"><i class="dot${S.list[id].st === 'live' ? '' : ' off'}"></i><span>${esc(S.list[id].name)}</span></button>`;
    $('tlist').innerHTML = ids.length ? `<small>대회</small>${ids.map(tb).join('')}` : '';
    $('tmenu').innerHTML = ids.map(tb).join('');
    $('ttchev').hidden = ids.length < 2;
    $('tname2').textContent = T ? T.name : '대회';
    $('tbadge2').innerHTML = T ? `<span class="badge ${T.st === 'live' ? 'live' : 'done'}">${T.st === 'live' ? 'LIVE' : '종료'}</span>` : '';
    const lvN = T ? real().filter(m => m.state === 'live').length : 0;
    const cnt = { matches: lvN ? `<em class="lv">${lvN} LIVE</em>` : '', teams: T ? `<em>${Object.keys(T.teams || {}).length}</em>` : '' };
    $('nav').innerHTML = `<small>MENU</small>` + VIEWS.map(([k, n]) => `<button data-go="${k}" class="${S.view === k ? 'on' : ''}">${svg(k)}${n}${cnt[k] || ''}</button>`).join('');
    $('tabbar').innerHTML = VIEWS.map(([k, n]) => `<button data-go="${k}" class="${S.view === k ? 'on' : ''}">${svg(k)}${n}${k === 'matches' && lvN ? '<i></i>' : ''}</button>`).join('');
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
    const html = { home: vHome, bracket: vBracket, matches: vMatches, teams: vTeams }[S.view]();
    v.innerHTML = `<div class="${anim ? 'page' : ''}">${html}</div>`;
    v.scrollTop = keep;
    if (S.view === 'bracket') requestAnimationFrame(lines);
  }
  function fail(t, m) { $('svname').textContent = $('svname2').textContent = t; $('tname2').textContent = ''; $('view').innerHTML = `<div class="state"><b>${esc(t)}</b>${esc(m)}</div>`; }

  // 주소 끝(#bracket · #teams/t3) = 지금 화면 → 휴대폰 뒤로 가기가 앱처럼 동작
  function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1)).split('/');
    S.view = VIEWS.some(v => v[0] === h[0]) ? h[0] : 'home';
    S.team = S.view === 'teams' ? (h[1] || (wide() ? S.team : null)) : S.team;
  }
  function go(view, team) { const h = '#' + view + (team ? '/' + encodeURIComponent(team) : ''); if (location.hash !== h) location.hash = h; else { fromHash(); draw(true); } }
  addEventListener('hashchange', () => { fromHash(); $('tmenu').hidden = true; draw(true); });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'); if (t) { S.sel = t.dataset.t; S.round = null; S.mr = 'all'; S.team = null; $('tmenu').hidden = true; const u = new URL(location.href); u.searchParams.set('t', S.sel); history.replaceState(null, '', u); draw(true); return; }
    if (e.target.closest('#tt')) { if (tourneyIds().length > 1) $('tmenu').hidden = !$('tmenu').hidden; return; }
    if (!e.target.closest('#tmenu')) $('tmenu').hidden = true;
    if (e.target.closest('[data-back]')) { if (history.length > 1) history.back(); else go('teams'); return; }
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
    const r = e.target.closest('[data-r]'); if (r) { S.round = Number(r.dataset.r); draw(); return; }
    const c = e.target.closest('[data-mr]'); if (c) { S.mr = c.dataset.mr; draw(); return; }
    const tm = e.target.closest('[data-team]'); if (tm && S.T && S.T.teams[tm.dataset.team]) go('teams', tm.dataset.team);
  });
  let rz = 0, wasWide = wide();
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (wide() !== wasWide) { wasWide = wide(); draw(); } else if (S.view === 'bracket') lines(); }, 120); });

  // ── 새로 고침(진행 중일 때만 · 창이 보일 때만) ──
  function schedule() {
    clearTimeout(S.timer); if (DEMO) return;
    S.timer = setTimeout(async () => {
      if (document.hidden) return schedule();
      try {
        const ch = Date.now() - S.listAt >= LIST_MS ? (await loadList(false), true) : await refreshLive();
        S.at = Date.now(); if (ch) draw(); else { const u = document.querySelector('.upd'); if (u) u.textContent = `30초마다 새로 고침 · 마지막 ${fmtT(S.at)}`; }
      } catch (_) {}
      schedule();
    }, POLL_MS);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !DEMO) { clearTimeout(S.timer); S.timer = setTimeout(schedule, 0); } });

  async function main() {
    fromHash();
    $('legal').innerHTML = $('legaltpl').innerHTML;
    if (DEMO) { S.name = '큐'; window.tnLook('queue', S.name, $('logo')); window.tnLook('queue', S.name, $('logo2')); $('svname').textContent = $('svname2').textContent = '큐 서버 · 예시 대회'; S.list = demo(DEMO); draw(true); return; }
    if (!SID || SID.length < 2) { fail('대회 주소가 올바르지 않습니다', '받은 대회 페이지 링크를 그대로 열어 주세요.'); return; }
    try {
      const btok = await window.tnAnon(B.key);
      const info = await window.tnGet(B.db, btok, `today/communities/${SID}`);
      if (!info || !info.name) { fail('없는 서버입니다', '대회 주소를 다시 확인해 주세요.'); return; }
      S.name = String(info.name).slice(0, 20);
      window.tnLook(SID, S.name, $('logo')); window.tnLook(SID, S.name, $('logo2'));
      $('svname').textContent = $('svname2').textContent = `${S.name} 서버`;
      S.db = window.tnCdb(info); S.tok = S.db ? await window.tnAnon(S.db.key) : btok;
      await loadList(true); S.at = Date.now(); draw(true); schedule();
    } catch (e) { fail('대회를 불러오지 못했습니다', '인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요. (' + (e && e.message || '오류') + ')'); }
  }

  // ── 🧪 가짜 대회(?demo=8|16|rr) — 이름은 전부 지어낸 것 ──
  function demo(kind) {
    const TN = ['불꽃', '번개', '서리', '바람', '파도', '그림자', '강철', '태양', '달빛', '천둥', '용암', '안개', '별빛', '폭풍', '얼음', '열두글자팀이름열두글자'];
    const PN = ['하늘빛', '새벽', '노을', '은하수', '별똥별', '모래알', '솔바람', '물결', '여우비', '꽃샘', '단풍잎', '눈송이', '아침해', '보름달', '구름'];
    const n = kind === '16' ? 16 : kind === 'rr' ? 6 : 8, teams = {}, ids = [];
    for (let i = 0; i < n; i++) {
      const id = 't' + i, mem = {}; ids.push(id);
      for (let j = 0; j < 6; j++) mem['p' + i + j] = { n: `${PN[(i * 3 + j) % PN.length]}${(i * 7 + j * 3) % 90 + 10}#KR${j}`, r: j === 0 ? 'cap' : j === 5 ? 'sub' : '' };
      teams[id] = { name: TN[i % TN.length], seed: i + 1, mem };
    }
    const now = Date.now(), fmt = kind === 'rr' ? 'rr' : 'se';
    const T = { name: kind === 'rr' ? '큐 겨울 리그' : kind === '16' ? '큐 멸망전 시즌 1' : '가을 멸망전', fmt, bo: kind === 'rr' ? 1 : (kind === '16' ? 1 : 3), boF: kind === 'rr' ? undefined : (kind === '16' ? 3 : 5), st: 'live', at: now, teams };
    T.matches = fmt === 'rr' ? TT.makeRR(ids, T.bo) : TT.makeSE(ids, T.bo, T.boF);
    T.res = {}; let k = 0, t0 = now - 3 * 3600e3;
    const play = (mid, wins) => { T.res[mid] = {}; wins.forEach(w => { T.res[mid]['g' + (k++)] = { w, at: t0 += 600e3, day: '2026-12-01', n: 1 }; }); };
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
