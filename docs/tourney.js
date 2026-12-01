// 🏆 대회 페이지(tourney.html?s={서버}[&t={대회}] · 2026-12-01 시안) — 넓은 화면 = 대진표 그림(선으로 이음) · 휴대폰 = 라운드 탭
//   읽기 = 기본 서버 today/communities/{서버}(이름·전용 서버) → 그 서버 today/c/{서버}/tourneys(목록 shallow + 대회마다 st → 진행 중·끝난 대회만 통째 · 준비 중은 안 받음)
//   ⚠️ 실시간 연결(SSE) 쓰지 말 것 — 서버 동시 접속 100에 셈(구경꾼이 선수 자리를 뺏음) · 짧은 REST는 안 셈 → 진행 중이면 30초마다 res·matches만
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
  const S = { name: '', db: null, tok: null, list: {}, sel: Q.get('t') || null, tab: null, at: 0, listAt: 0, timer: null };
  const fail = (t, m) => { $('svname').textContent = t; $('ok').hidden = true; const s = $('state'); s.hidden = false; s.innerHTML = `<b>${esc(t)}</b>${esc(m)}`; };
  const fmtT = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ago = ms => { const s = Math.max(0, (Date.now() - ms) / 1000); return s < 60 ? '방금' : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : fmtT(ms); };
  const pname = n => String(n || '?').split('#')[0].trim().slice(0, 16) || '?';

  // ── 읽기 ──
  async function get(p) { return window.tnGet(S.db ? S.db.url : B.db, S.tok, p); }
  async function loadList(force) {
    if (DEMO) return;
    const base = `today/c/${SID}/tourneys`;
    const r =await fetch(`${S.db ? S.db.url : B.db}/${base}.json?shallow=true&auth=${S.tok}`);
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

  // ── 그리기 도우미 ──
  const HUES = [205, 352, 158, 32, 268, 188, 118, 312, 8, 48, 232, 140, 290, 172, 22, 250];
  function emOf(T, id) {
    const tm = id && T.teams && T.teams[id]; if (!tm) return `<span class="em tbd"><span>?</span></span>`;
    const seed = Number(tm.seed) || (Object.keys(T.teams).indexOf(id) + 1);
    const champ = S.R && S.R.champ && S.R.champ.id === id;
    const lab = String(tm.tag || tm.name || '?').trim().slice(0, tm.tag ? 3 : 1);
    return `<span class="em${champ ? ' gold' : ''}" style="--h:${HUES[(seed - 1) % HUES.length]}"><span>${esc(lab)}</span></span>`;
  }
  const BO = bo => TT.BO_KO(bo);
  const stLabel = m => m.how === 'bye' ? '부전승' : m.how === 'admin' ? '운영자 판정' : { wait: '앞 경기 대기', ready: '대기', live: '진행 중', done: '끝', void: '-' }[m.state] || '';
  const mTitle = (R, m) => { const r = R.byRound.find(x => x.r === m.r); return r && r.matches.length > 1 ? `${m.rn} ${m.no}경기` : m.rn; };
  function nextOf(T, R, m) {
    if (T.fmt === 'rr') return '';
    const nx = Object.entries(T.matches || {}).find(([, x]) => x.fa === m.id || x.fb === m.id); if (!nx) return '';
    const o = R.matches[nx[0]]; return o ? mTitle(R, o) : '';
  }
  const lastAt = m => m.games.length ? m.games[m.games.length - 1].at : 0;

  function card(T, R, m, opt) {
    opt = opt || {};
    const row = (side) => {
      const id = side === 'a' ? m.a : m.b, tm = side === 'a' ? m.ta : m.tb, sc = side === 'a' ? m.sa : m.sb;
      const cls = !tm ? ' tbd' : m.win ? (m.win === id ? ' win' : ' lose') : '';
      const label = tm ? esc(tm.name) : (m.how === 'bye' ? '부전승' : esc(feederLabel(T, R, m, side)));
      const showSc = tm && m.ta && m.tb && (m.games.length || m.state === 'done') && m.how !== 'admin';
      return `<div class="mc-r${cls}">${emOf(T, id)}<b>${label}</b><em>${showSc ? sc : (m.how === 'admin' && m.win === id ? 'W' : '')}</em></div>`;
    };
    const fin = T.fmt !== 'rr' && m.r === R.rounds;
    const nx = opt.next ? nextOf(T, R, m) : '';
    return `<div class="mw" data-m="${esc(m.id)}">${opt.cap !== false ? `<div class="mc-cap"><span>${esc(opt.capText || (R.byRound.find(x => x.r === m.r).matches.length > 1 ? m.no + '경기' : '')) || '&nbsp;'}</span><span>${m.state === 'live' ? '<span class="lv">■ LIVE</span> · ' : ''}${esc(BO(m.bo))}${m.state === 'done' || m.how ? ' · ' + esc(stLabel(m)) : ''}</span></div>` : ''}`
      + `<div class="mc${m.state === 'live' ? ' live' : ''}${fin ? ' fin' : ''}${m.how === 'bye' ? ' bye' : ''}">${row('a')}${row('b')}</div>`
      + (nx ? `<p class="nx">승자 → <b>${esc(nx)}</b></p>` : '') + `</div>`;
  }
  function feederLabel(T, R, m, side) {
    const raw = T.matches[m.id] || {}, f = side === 'a' ? raw.fa : raw.fb;
    if (!f || !R.matches[f]) return '미정';
    return `${mTitle(R, R.matches[f])} 승자`;
  }

  // ── 구역 ──
  function drawHero(id, T, R) {
    const teams = Object.keys(T.teams || {}).length;
    const fmt = T.fmt === 'rr' ? '풀리그' : '싱글 토너먼트';
    const bo = T.fmt === 'rr' ? BO(T.bo) : (T.boF && T.boF !== T.bo ? `${BO(T.bo)} · 결승 ${BO(T.boF)}` : BO(T.bo));
    const done = R.byRound.flatMap(r => r.matches).filter(m => m.state === 'done' && m.how !== 'bye').length;
    const real = R.byRound.flatMap(r => r.matches).filter(m => m.how !== 'bye' && m.state !== 'void').length;
    const lv = T.st === 'live';
    let champ = '';
    if (R.champ) {
      const tm = T.teams[R.champ.id] || {}; const mem = Object.values(tm.mem || {}).filter(x => x && x.r !== 'sub');
      champ = `<div class="champ">${emOf(T, R.champ.id)}<div><small>CHAMPION</small><b>${esc(R.champ.name)}</b>${NAME_MODE === 'team' ? '' : `<span>${mem.map(x => esc(pname(x.n))).join(' · ')}</span>`}</div></div>`;
    }
    $('hero').innerHTML = `<div class="k">${lv ? 'NOW PLAYING' : 'FINISHED'}</div><h1>${esc(T.name)}</h1>`
      + `<div class="meta"><span><b>${fmt}</b></span><span>${teams}팀</span><span>${esc(bo)}</span><span>경기 <b class="num">${done}</b> / ${real} 끝</span></div>`
      + `<span class="badge ${lv ? 'live' : 'done'}">${lv ? 'LIVE' : '종료'}</span>` + champ;
  }
  function drawNow(T, R) {
    const all = R.byRound.flatMap(r => r.matches).filter(m => m.how !== 'bye');
    let L = all.filter(m => m.state === 'live'), head = '지금 경기', k = 'LIVE';
    if (!L.length) { L = all.filter(m => m.state === 'ready' && m.ta && m.tb).slice(0, 4); head = '다음 경기'; k = 'NEXT'; }
    $('s-now').hidden = T.st !== 'live' || !L.length;
    $('now-h').textContent = head; $('s-now').querySelector('.k').textContent = k;
    $('now').innerHTML = `<div class="boards">${L.map(m => {
      const side = (tm, id, sc) => `<div class="sb-t${m.win && m.win !== id ? ' lose' : ''}">${emOf(T, id)}<b>${esc(tm ? tm.name : '미정')}</b><div class="pips">${Array.from({ length: m.need }, (_, i) => `<u class="${i < sc ? 'on' : ''}"></u>`).join('')}</div></div>`;
      const g = m.games.length + 1, lv = m.state === 'live';
      return `<div class="sb${lv ? ' live' : ''}"><div class="sb-h"><b>${esc(mTitle(R, m))}</b><span>${esc(BO(m.bo))}</span><span class="sp"></span><span class="badge ${lv ? 'live' : 'next'}">${lv ? 'LIVE' : '다음'}</span></div>`
        + `<div class="sb-m">${side(m.ta, m.a, m.sa)}<div class="sb-sc"><span class="${m.sa > m.sb ? 'w' : ''}">${m.sa}</span><i>:</i><span class="${m.sb > m.sa ? 'w' : ''}">${m.sb}</span></div>${side(m.tb, m.b, m.sb)}</div>`
        + `<div class="sb-f">${lv ? `<span class="g">GAME ${g}</span><span>${m.need}승 먼저 · 마지막 결과 ${esc(ago(lastAt(m)))}</span>` : `<span>${m.need > 1 ? m.need + '승 먼저' : '단판'} · 경기 방이 열리면 시작합니다</span>`}</div></div>`;
    }).join('')}</div>`;
  }
  function drawBracket(T, R) {
    const el = $('bracket');
    if (T.fmt === 'rr') {
      $('br-k').textContent = 'STANDINGS'; $('br-h').textContent = '순위'; $('br-sub').textContent = '시리즈 승 → 판 득실 순';
      const st = R.standings || [];
      el.innerHTML = `<table class="std"><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>판 득실</th></tr></thead><tbody>${st.map(p => `<tr class="${p.rank === 1 ? 'first' : ''}"><td><span class="rk">${p.rank}</span></td><td class="tm"><div>${emOf(T, p.id)}<span>${esc(p.name)}</span></div></td><td class="num">${p.w}</td><td class="num">${p.l}</td><td class="num gd">${p.gw}-${p.gl}</td></tr>`).join('')}</tbody></table>`
        + `<div class="rr-rounds">${R.byRound.map(r => `<div><h3>${esc(r.name)}</h3>${r.matches.map(m => card(T, R, m, { cap: false })).join('')}</div>`).join('')}</div>`;
      return;
    }
    $('br-k').textContent = 'BRACKET'; $('br-h').textContent = '대진표'; $('br-sub').textContent = '';
    const open = R.byRound.find(r => r.matches.some(m => m.state !== 'done' && m.state !== 'void'));
    if (!S.tab || !R.byRound.some(r => r.r === S.tab)) S.tab = (open || R.byRound[R.byRound.length - 1]).r;
    const tabs = `<div class="br-tabs">${R.byRound.map(r => { const d = r.matches.filter(m => m.state === 'done').length; return `<button data-r="${r.r}" class="${r.r === S.tab ? 'on' : ''}">${esc(r.name)}<small>${d}/${r.matches.length}</small></button>`; }).join('')}</div>`;
    el.innerHTML = tabs + `<div class="br-wrap"><div class="br" id="br">${R.byRound.map(r => `<div class="br-col${r.r === R.rounds ? ' fin' : ''}${r.r === S.tab ? ' on' : ''}"><h3>${esc(r.name)}<small>${esc(BO(r.matches[0] ? r.matches[0].bo : T.bo))}</small></h3><div class="br-list">${r.matches.map(m => card(T, R, m, { next: true })).join('')}</div></div>`).join('')}<svg class="ln" id="br-ln"></svg></div></div>`;
    el.querySelectorAll('.br-tabs button').forEach(b => b.onclick = () => { S.tab = Number(b.dataset.r); el.querySelectorAll('.br-tabs button').forEach(x => x.classList.toggle('on', x === b)); el.querySelectorAll('.br-col').forEach((c, i) => c.classList.toggle('on', R.byRound[i].r === S.tab)); });
    lines(T, R);
  }
  // 대진표 선 = 앞 경기 카드 오른쪽 가운데 → 다음 경기 카드 왼쪽(그 팀 줄 높이)
  function lines(T, R) {
    const br = $('br'), svg = $('br-ln'); if (!br || !svg) return;
    if (getComputedStyle(svg).display === 'none') { svg.innerHTML = ''; return; }
    const o = br.getBoundingClientRect(), box = id => { const e = br.querySelector(`.mw[data-m="${CSS.escape(id)}"] .mc`); return e && e.getBoundingClientRect(); };
    svg.setAttribute('width', br.scrollWidth); svg.setAttribute('height', br.scrollHeight);
    let d = '', dw = '';
    for (const [id, raw] of Object.entries(T.matches || {})) {
      const to = box(id); if (!to) continue;
      [['fa', 0.25], ['fb', 0.75]].forEach(([k, f]) => {
        const src = raw[k] && box(raw[k]); if (!src) return;
        const x1 = src.right - o.left, y1 = src.top + src.height / 2 - o.top, x2 = to.left - o.left, y2 = to.top + to.height * f - o.top, mx = x1 + (x2 - x1) / 2;
        const p = `M${x1} ${y1}H${mx}V${y2}H${x2}`; const sm = R.matches[raw[k]];
        if (sm && sm.state === 'done' && sm.how !== 'bye') dw += p; else d += p;
      });
    }
    svg.innerHTML = `<path d="${d}" fill="none" stroke="#2c3843" stroke-width="1.5"/><path d="${dw}" fill="none" stroke="rgba(214,179,106,0.65)" stroke-width="1.5"/>`;
  }
  function drawResults(T, R) {
    const L = R.byRound.flatMap(r => r.matches).filter(m => m.how !== 'bye' && (m.state === 'done' || m.state === 'live')).sort((x, y) => (y.state === 'live') - (x.state === 'live') || lastAt(y) - lastAt(x));
    $('res').innerHTML = L.length ? L.map(m => {
      const c = id => m.win ? (m.win === id ? 'win' : 'lose') : '';
      const sc = m.how === 'admin' ? `<span class="s" style="font-size:12px;color:var(--ink-2)">판정</span>` : `<span class="s"><span class="${c(m.a)}">${m.sa}</span><i>:</i><span class="${c(m.b)}">${m.sb}</span></span>`;
      return `<div class="rs"><div class="w"><b>${esc(mTitle(R, m))}</b>${esc(fmtT(lastAt(m)))}</div><div class="a"><span class="${c(m.a)}">${esc(m.ta ? m.ta.name : '?')}</span>${emOf(T, m.a)}</div>${sc}<div class="b">${emOf(T, m.b)}<span class="${c(m.b)}">${esc(m.tb ? m.tb.name : '?')}</span></div><div class="st">${m.state === 'live' ? '<span class="badge live">LIVE</span>' : `<span class="badge done">${esc(BO(m.bo))}</span>`}</div></div>`;
    }).join('') : `<p class="none">아직 끝난 경기가 없습니다</p>`;
  }
  function drawTeams(T, R) {
    const rec = {}; for (const m of Object.values(R.matches)) { if (m.state !== 'done' || m.how === 'bye' || !m.win) continue; (rec[m.win] = rec[m.win] || { w: 0, l: 0, out: null }).w++; const l = rec[m.lose] = rec[m.lose] || { w: 0, l: 0, out: null }; l.l++; if (T.fmt !== 'rr') l.out = m.rn; }
    const ids = Object.keys(T.teams || {}).sort((a, b) => (Number(T.teams[a].seed) || 99) - (Number(T.teams[b].seed) || 99));
    $('teams-sub').textContent = `${ids.length}팀`;
    const ORD = { cap: 0, '': 1, sub: 2 };
    $('teams').innerHTML = ids.map(id => {
      const tm = T.teams[id], r = rec[id] || { w: 0, l: 0 }, champ = R.champ && R.champ.id === id;
      const mem = Object.values(tm.mem || {}).filter(Boolean).sort((a, b) => (ORD[a.r || ''] - ORD[b.r || '']) || String(a.n).localeCompare(String(b.n), 'ko'));
      const status = champ ? '<b style="color:var(--gold)">우승</b>' : r.out ? `${esc(r.out)} 탈락` : (T.st === 'live' ? '진출 중' : '');
      return `<div class="tc${champ ? ' champ-t' : ''}"><div class="tc-h">${emOf(T, id)}<div><b>${esc(tm.name)}</b><small>시드 ${esc(tm.seed || '-')}${tm.tag ? ' · ' + esc(tm.tag) : ''}</small></div></div>`
        + (NAME_MODE === 'team' ? '' : `<ul>${mem.map(x => `<li class="${x.r === 'sub' ? 'sub' : ''}"><span>${esc(pname(x.n))}</span>${x.r === 'cap' ? '<i class="cap">CAPTAIN</i>' : x.r === 'sub' ? '<i>SUB</i>' : ''}</li>`).join('')}</ul>`)
        + `<div class="tr">${T.fmt === 'rr' ? '' : ''}<span class="num">${r.w}</span>승 <span class="num">${r.l}</span>패${status ? ' · ' + status : ''}</div></div>`;
    }).join('');
  }
  function drawSel() {
    const ids = Object.keys(S.list).sort((a, b) => (S.list[a].st === 'live' ? 0 : 1) - (S.list[b].st === 'live' ? 0 : 1) || (S.list[b].at || 0) - (S.list[a].at || 0));
    if (!S.sel || !S.list[S.sel]) S.sel = ids[0] || null;
    const el = $('tsel'); el.hidden = ids.length < 2;
    el.innerHTML = ids.map(id => `<button data-t="${esc(id)}" class="${id === S.sel ? 'on' : ''}">${esc(S.list[id].name)}${S.list[id].st === 'live' ? '<i>LIVE</i>' : ''}</button>`).join('');
    el.querySelectorAll('button').forEach(b => b.onclick = () => { S.sel = b.dataset.t; S.tab = null; const u = new URL(location.href); u.searchParams.set('t', S.sel); history.replaceState(null, '', u); draw(); });
    return ids;
  }
  function draw() {
    const ids = drawSel();
    if (!ids.length) { fail('아직 공개된 대회가 없습니다', '운영진이 대회를 시작하면 이 페이지에 대진표가 나옵니다.'); $('svname').textContent = S.name ? `${S.name} 서버` : '대회'; return; }
    $('state').hidden = true; $('ok').hidden = false;
    const T = S.list[S.sel], R = S.R = TT.resolve(T);
    document.title = `${T.name} · ${S.name || '투데이 내전'}`;
    drawHero(S.sel, T, R); drawNow(T, R); drawBracket(T, R); drawResults(T, R); drawTeams(T, R);
    $('upd').textContent = T.st === 'live' ? `30초마다 새로 고침 · 마지막 ${fmtT(Date.now())}` : '';
  }
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const T = S.list[S.sel]; if (T && S.R && T.fmt !== 'rr') lines(T, S.R); }, 120); });

  // ── 새로 고침(진행 중일 때만 · 창이 보일 때만) ──
  function schedule() {
    clearTimeout(S.timer); if (DEMO) return;
    S.timer = setTimeout(async () => {
      if (document.hidden) return schedule();
      try {
        if (Date.now() - S.listAt >= LIST_MS) { await loadList(false); draw(); }
        else if (await refreshLive()) draw(); else { const T = S.list[S.sel]; if (T && T.st === 'live') $('upd').textContent = `30초마다 새로 고침 · 마지막 ${fmtT(Date.now())}`; }
      } catch (_) {}
      schedule();
    }, POLL_MS);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !DEMO) { clearTimeout(S.timer); S.timer = setTimeout(schedule, 0); } });

  async function main() {
    if (DEMO) { S.name = '큐'; window.tnLook('queue', S.name, $('logo')); $('svname').textContent = '큐 서버 · 예시 대회'; S.list = demo(DEMO); draw(); return; }
    if (!SID || SID.length < 2) { fail('대회 주소가 올바르지 않습니다', '받은 대회 페이지 링크를 그대로 열어 주세요.'); return; }
    try {
      const btok = await window.tnAnon(B.key);
      const info = await window.tnGet(B.db, btok, `today/communities/${SID}`);
      if (!info || !info.name) { fail('없는 서버입니다', '대회 주소를 다시 확인해 주세요.'); return; }
      S.name = String(info.name).slice(0, 20);
      window.tnLook(SID, S.name, $('logo'));
      $('svname').textContent = `${S.name} 서버`;
      const sl = $('srvlink'); sl.href = pm ? `/s/${SID}` : `server.html?s=${encodeURIComponent(SID)}`; sl.hidden = false;
      S.db = window.tnCdb(info); S.tok = S.db ? await window.tnAnon(S.db.key) : btok;
      await loadList(true); draw(); schedule();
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
    const R0 = () => TT.resolve(T);
    if (fmt === 'rr') {
      const order = Object.keys(T.matches).sort((a, b) => T.matches[a].r - T.matches[b].r || T.matches[a].i - T.matches[b].i);
      order.slice(0, 10).forEach((mid, i) => { const m = T.matches[mid]; play(mid, [(i % 3 === 0) ? m.b : m.a]); });
    } else {
      const rounds = R0().rounds;
      for (let r = 1; r <= rounds; r++) {
        const R = R0(), rm = R.byRound[r - 1].matches;
        const last = r === rounds - 1 || rounds === 1;
        rm.forEach((m, i) => {
          if (!m.a || !m.b || m.state === 'done') return;
          const nd = m.need;
          if (last && i === rm.length - 1) { play(m.id, [m.a]); return; }      // 진행 중 1:0
          if (last && i >= 1) return;                                          // 아직 안 함
          const w = (i + r) % 3 === 0 ? m.b : m.a, l = w === m.a ? m.b : m.a;
          play(m.id, nd === 1 ? [w] : nd === 2 ? [w, l, w] : [w, w, l, w]);
        });
        if (last) break;
      }
    }
    if (kind === 'done') T.st = 'done';
    const D = { demo1: T };
    if (kind !== 'rr') D.demo0 = Object.assign(JSON.parse(JSON.stringify(T)), { name: '여름 멸망전', st: 'done', at: now - 90 * 86400e3, res: undefined, matches: undefined });
    if (D.demo0) { const P = D.demo0; P.matches = TT.makeSE(ids.slice(0, 4), 1, 3); P.res = {}; const r1 = TT.resolve(P).byRound[0].matches; r1.forEach(m => { P.res[m.id] = { a: { w: m.a, at: now - 90 * 86400e3 } }; }); const f = TT.resolve(P).byRound[1].matches[0]; P.res[f.id] = { x: { w: f.a, at: now - 89 * 86400e3 }, y: { w: f.b, at: now - 89 * 86400e3 + 1 }, z: { w: f.a, at: now - 89 * 86400e3 + 2 } }; }
    return D;
  }
  main();
})();
