// 🎬 큐 로고 입장 화면(2026-12-12 · 사장님: 「큐 서버 홈페이지에서 이어지는 대회 페이지 → 새 큐 로고 + 로고 애니메이션을 활용해 잘」)
//   그리는 코드 = notes 리포 queue-logo/final/anim2.html(로고 영상 v2 · R2 2026-12-09) 그대로 옮김 · 바꾼 것 = 글꼴 이름(페이지 글꼴)·바탕 사각형·끝 어두워짐 뺌·clipPath 이름
//   ⚠️ 로고 영상을 고치면 여기도 다시: 앱 리포에서 notes/queue-logo/final/anim2.html의 <script> 안을 같은 방식으로 옮김(바꾼 곳 = 위 목록)
//   흐름 = 아홉 명이 모여 원 → 민트 열 번째가 꼬리를 달고 들어와 Q → 「큐」·QUEUE·소개 글 → 금색 TOURNAMENT → 사라지며 대회 화면
//   한 번만(이 탭에서 이 서버 처음 · ?intro=1이면 다시) · 누르기·Esc·「건너뛰기」 = 바로 끝 · 움직임 줄이기 설정이면 안 함 · ⚠️ 무한 애니메이션 금지
(() => {
  const pm = location.pathname.match(/\/t\/([a-z0-9_-]{2,24})\/?$/i), Q = new URLSearchParams(location.search);
  const sid = ((pm && pm[1]) || Q.get('s') || '').toLowerCase(), demo = Q.get('demo');
  const api = window.tnQIntro = { on: false, ends: [], end(f) { if (this.on) this.ends.push(f); else f(); } };
  if (sid !== 'queue' && !demo) return;
  const KEY = 'tn-qintro-' + (sid || 'demo');
  let seen = false; try { seen = sessionStorage.getItem(KEY) === '1'; } catch (_) {}
  if (Q.get('intro') !== '1' && (seen || (matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches))) return;
  try { sessionStorage.setItem(KEY, '1'); } catch (_) {}
  const NS = 'http://www.w3.org/2000/svg';
  const st = document.createElement('style');
  st.textContent = `
#qintro { position:fixed; inset:0; z-index:9999; background:#121417; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:opacity .6s ease; }
#qintro svg.qi-v { width:100%; height:100%; display:block; transition:transform .7s cubic-bezier(.2,.7,.2,1); }
#qintro.out { opacity:0; pointer-events:none; }
#qintro.out svg.qi-v { transform:scale(.965); }
#qintro .qi-skip { position:absolute; right:max(18px, env(safe-area-inset-right)); bottom:max(18px, env(safe-area-inset-bottom)); padding:9px 12px; font:600 12.5px/1 'Pretendard Variable', Pretendard, sans-serif; letter-spacing:.02em; color:rgba(244,241,234,.5); background:none; border:1px solid rgba(244,241,234,.16); cursor:pointer; opacity:0; animation:qiIn .4s .9s ease forwards; }
#qintro .qi-skip:hover, #qintro .qi-skip:focus-visible { color:#F4F1EA; border-color:rgba(244,241,234,.45); outline:none; }
#qintro svg.qi-m { position:absolute; width:0; height:0; visibility:hidden; }
@keyframes qiIn { to { opacity:1; } }
body.qi-on .view *, body.qi-on .view *::before, body.qi-on .view *::after { animation-play-state:paused !important; }`;
  document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'qintro'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', '큐 QUEUE · 게임으로 만들어 내는 소중한 인연');
  const SVG = document.createElementNS(NS, 'svg'); SVG.setAttribute('class', 'qi-v'); SVG.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const MSVG = document.createElementNS(NS, 'svg'); MSVG.setAttribute('class', 'qi-m'); MSVG.setAttribute('viewBox', '0 0 1920 1080');
  const skip = document.createElement('button'); skip.className = 'qi-skip'; skip.type = 'button'; skip.textContent = '건너뛰기';
  box.append(SVG, MSVG, skip); document.body.appendChild(box); document.body.classList.add('qi-on'); api.on = true;
  // 화면 비율에 맞춰 보이는 칸(가로 1280은 늘 보이게 · 세로 화면이면 위아래를 넓힘)
  const fit = () => { const a = innerWidth / Math.max(1, innerHeight), W0 = 1320; let w, h; if (a >= W0 / 1080) { h = 1080; w = 1080 * a; } else { w = W0; h = W0 / a; } SVG.setAttribute('viewBox', `${(960 - w / 2).toFixed(1)} ${(540 - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`); };
  fit(); addEventListener('resize', fit);

  // 큐 로고 영상 v2(2026-12-07) — render(t)로 그 순간을 그림 · ?theme=light = 흰+민트 · ?dbg=1 = 열 번째가 들어오는 길 표시
  // 사장님: 「AI 느낌이 남 · 사람들이 모이는 느낌 · 마지막에 들어오는 움직임이 더 자연스러운 Q로」
  //   → 효과(번지는 빛·질감·충격파·훑는 빛) 전부 뺌 · 납작한 바탕 + 도형 움직임만
  //   ① 모임 = 아홉 명이 한 명씩·둘씩 다른 방향에서 걸어 들어옴 · 올 때마다 서 있던 사람들이 비켜 자리를 내줌 → 원이 커짐
  //   ② 기다림 = 한 명씩 차례로 들썩임(한 바퀴) · 열 번째가 보이면 자리를 틈
  //   ③ 열 번째(2026-12-09 R2로 바꿈) = 민트 한 명이 칼날 꼬리를 달고 곧게 들어와 한 번 꺾여 고리 안으로 · 닿으면 머리만 한 걸음 더(끊은 머리) → Q
  //   ④ 닿으면 양옆으로 한 칸씩 들썩이며 이어짐(동그라미 → 로고의 고리 칸)
  const DBG = false;
  const C = { bg: '#121417', fg: '#F4F1EA', ac: '#5FE3A6' };
  const DUR = 8.0;
  const D2R = Math.PI / 180, f = n => +n.toFixed(2);
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const prog = (t, a, d) => cl((t - a) / d);
  const sm = x => x * x * (3 - 2 * x);
  const eOutC = x => 1 - Math.pow(1 - x, 3), eOutQ = x => 1 - Math.pow(1 - x, 4), eInOutC = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const eOutBack = (x, s = 1.6) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
  const lerp = (a, b, x) => a + (b - a) * x;
  // 일정한 빠르기로 오다가 q0부터 서서히 멈춤(달려와서 서는 느낌)
  const brake = (q, q0) => { const n = q0 + (1 - q0) / 2; return q < q0 ? q / n : (q0 + (q - q0) - Math.pow(q - q0, 2) / (2 * (1 - q0))) / n; };
  // 아이콘 좌표(512 칸 · 고리 가운데 214,214 · 고리 반지름 138 · 칸 굵기 56 · 혜성 머리 반지름 29)
  const CX = 214, CY = 214, RR = 138, W = 56, HR = 29;
  const pol = (r, a) => [CX + r * Math.cos(a * D2R), CY + r * Math.sin(a * D2R)];
  const arc = (r, a0, a1) => { const p = pol(r, a0), q = pol(r, a1); return `M${f(p[0])},${f(p[1])} A${f(r)} ${f(r)} 0 0 1 ${f(q[0])},${f(q[1])}`; };
  // ── 시간표 ──
  const ARR = [0, .70, 1.68, 1.16, 1.96, 1.46, .92, 2.14, 1.22, 1.74];   // k번째 사람이 자리에 닿는 시각(고리 순서 1~9 · 일부러 고르지 않게)
  const JIT = [0, -24, 14, -12, 22, -16, 18, -10, 26, -6];                // 걸어오는 방향 흔들림(도)
  const BLG = [0, 60, -45, 50, -60, 40, -55, 45, -40, 55];                // 걸어오는 길 휘어짐
  const TRAVEL = .95, TW0 = 2.42, T10 = 3.36, D10 = .64, TW = .26, TM = 4.15, TB = TM - 2.4;
  const S0 = 1.45, Y0 = 505;
  // 고리: 사람마다 차지하는 몫 w(0→1) · 몫의 합만큼 원이 커지고 각도는 몫대로 나눔 → 새 사람이 오면 옆 사람들이 비켜 줌
  const wOf = (k, t) => k === 10 ? sm(prog(t, T10 - .56, .44)) : sm(prog(t, ARR[k] - .75, .55));   // 닿기 전에 자리가 다 벌어지게
  function ring(t) {
    const w = [0]; let Wt = 0; for (let k = 1; k <= 10; k++) { w[k] = wOf(k, t); Wt += w[k]; }
    const ang = [0]; let c = 0, d = Math.max(Wt, 1e-6);
    for (let k = 1; k <= 10; k++) { ang[k] = 63 + 360 * (c + w[k] / 2) / d; c += w[k]; }
    return { R: RR * Wt / 10 + 6 * Math.exp(-Math.pow(Wt - 2, 2)), ang, w, Wt };
  }
  const A0 = [0]; for (let k = 1; k <= 9; k++) A0[k] = ring(ARR[k]).ang[k];
  // ── R2(2026-12-09 확정) ── 열 번째 = 민트 한 명이 칼날 꼬리를 달고 칼날 방향(오른쪽 아래 밖)에서 곧게 들어와 → 꺾이는 곳(176)에서 축으로 꺾여 고리 안(머리 자리 75)으로
  //   닿는 순간 머리만 한 걸음 더 들어가 꼬리와 틈 10이 생기고(끊은 머리) · 동그라미 머리가 각진 칸으로 · 꼬리는 그대로 로고의 칼날
  const R = D2R, pt = (r, a) => pol(r, a).map(f);
  const ax = (s, n) => [CX + (s - n) * Math.SQRT1_2, CY + (s + n) * Math.SQRT1_2];
  // ── R2 심볼(2026-12-09 확정 · rev20) = J3 9칸 고리 + 짧은 머리(끊김) + 꺾인 칼날 꼬리 · 곡선 없음 ──
  const segPath = (ro, ri, so, eo, si, ei) => { const P = (r, a) => pt(r, a).join(','), lo = eo - so > 180 ? 1 : 0, li = ei - si > 180 ? 1 : 0;
    return `M${P(ro, so)} A${ro} ${ro} 0 ${lo} 1 ${P(ro, eo)} L${P(ri, ei)} A${ri} ${ri} 0 ${li} 0 ${P(ri, si)}Z`; };
  // 고리 = 9칸(틈 10 · 모서리 9) · 꼬리 양옆 칸(1번·9번)은 꼬리와 나란히 자름(꼬리 반폭 tw + 틈 cl) · solid = 한 덩어리(32px 이하)
  function ringS(fg, o) {
    const { A = 45, gap = 10, cr = 9, rw = W, tw = 28, cl = 12, solid = false } = o;
    const ro = RR + rw / 2 - cr, ri = RR - rw / 2 + cr, hd = (36 - gap / RR / R) / 2, dd = tw + cl + cr;
    const to = Math.asin(dd / ro) / R, ti = Math.asin(dd / ri) / R, st = `fill="${fg}" stroke="${fg}" stroke-width="${cr * 2}" stroke-linejoin="round"`;
    if (solid) return `<path d="${segPath(ro, ri, A + to, A + 360 - to, A + ti, A + 360 - ti)}" ${st}/>`;
    let s = '';
    for (let k = 1; k <= 9; k++) {
      const a = A + 36 * k, oo = hd - cr / ro / R, ii = hd - cr / ri / R;
      let so = a - oo, eo = a + oo, si = a - ii, ei = a + ii;
      if (k === 1) { so = A + to; si = A + ti; } if (k === 9) { eo = A + 360 - to; ei = A + 360 - ti; }
      s += `<path d="${segPath(ro, ri, so, eo, si, ei)}" ${st}/>`;
    }
    return s;
  }
  // 꼬리 조각 = 축 좌표 꺾은선 [s(45° 축 거리), n(−n = 바깥 휨 쪽), 반폭] · 끝 모양 sq(반듯 · 모서리 cr) / pt(뾰족)
  const isect = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], q = [d[0] - c[0], d[1] - c[1]], x = r[0] * q[1] - r[1] * q[0];
    if (Math.abs(x) < 1e-6) return b; const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / x; return [a[0] + r[0] * t, a[1] + r[1] * t]; };
  function outline(pc, o = {}) {
    const P = pc.p, n = P.length, rnd = o.rnd ?? 2.5, cr = o.cr ?? 9, kr = pc.kr ?? 5, sh = rnd;
    const nv = [];
    for (let i = 0; i < n - 1; i++) { const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dy); nv.push([-dy / l, dx / l]); }
    const w = i => Math.max(0, P[i][2] - sh), off = (i, j, sg) => [P[j][0] + nv[i][0] * w(j) * sg, P[j][1] + nv[i][1] * w(j) * sg];
    const side = sg => { const E = [off(0, 0, sg)];
      for (let k = 1; k < n - 1; k++) E.push(isect(off(k - 1, k - 1, sg), off(k - 1, k, sg), off(k, k, sg), off(k, k + 1, sg)));
      E.push(off(n - 2, n - 1, sg)); return E; };
    const Lf = side(1), Rt = side(-1), hr = pc.h === 'pt' ? 0 : cr, er = pc.e === 'pt' ? 0 : cr;
    const out = [{ p: Lf[0], r: hr }];
    for (let k = 1; k < n - 1; k++) out.push({ p: Lf[k], r: kr });
    out.push({ p: Lf[n - 1], r: er });
    if (w(n - 1) > .5) out.push({ p: Rt[n - 1], r: er });
    for (let k = n - 2; k >= 1; k--) out.push({ p: Rt[k], r: kr });
    if (w(0) > .5) out.push({ p: Rt[0], r: hr });
    return out;
  }
  function roundPath(V) {
    const S = V.map(v => ({ p: ax(...v.p), r: v.r })), m = S.length, D = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const tw = (a, b, t) => { const l = D(a, b) || 1; return [a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]; }, Pq = q => q.map(f).join(',');
    let d = '';
    S.forEach((v, i) => { const a = S[(i - 1 + m) % m].p, b = S[(i + 1) % m].p, r = Math.min(v.r, D(a, v.p) * .45, D(v.p, b) * .45);
      const p0 = tw(v.p, a, r), p1 = tw(v.p, b, r); d += (i ? ' L' : 'M') + Pq(p0) + (r > .1 ? ` Q${Pq(v.p)} ${Pq(p1)}` : ''); });
    return d + 'Z';
  }
  const tailPath = (ac, T) => `<path d="${T.pieces.map(pc => roundPath(outline(pc, T))).join(' ')}" fill="${ac}" stroke="${ac}" stroke-width="5" stroke-linejoin="round"/>`;

  // 길(축 좌표) = 머리 자리(75,0) ← 꺾이는 곳(176,0) ← 칼날 끝(292,−66) ← 그 방향으로 쭉 밖 · u = 머리 자리에서 뒤로 잰 거리
  const KL = Math.hypot(116, 66), KD = [116 / KL, -66 / KL], LTOT = 101 + KL + 700;
  const posAt = u => u <= 101 ? [75 + u, 0] : u <= 101 + KL ? [176 + KD[0] * (u - 101), KD[1] * (u - 101)] : [292 + KD[0] * (u - 101 - KL), -66 + KD[1] * (u - 101 - KL)];
  const uOf = t => LTOT * (1 - brake(prog(t, T10 - D10, D10), .45));
  function mint(t) {
    if (t <= T10 - D10) return '';
    const ta = t - T10, ub = uOf(t), uh = ub - (ta > 0 ? 5 * Math.exp(-10 * ta) * Math.sin(19 * ta) : 0);
    const gp = 15 * eOutC(prog(t, T10 - .05, .28)), e = eOutC(prog(t, T10 - .06, .32));
    // 꼬리 = 앞 63은 굵기 그대로 · 뒤 133.5에 걸쳐 뾰족하게(멈추면 로고 칼날 113 → 176 → 292,−66과 같음)
    const uf = ub + 23 + gp, ut = uf + 63, uE = uf + 63 + KL, wd = u => u <= ut ? 28 : 28 * Math.max(0, 1 - (u - ut) / KL);
    const us = [uf, ut, uE, 101, 101 + KL].filter(u => u >= uf - 1e-6 && u <= uE + 1e-6).sort((a, b) => a - b).filter((u, i, A) => !i || u - A[i - 1] > .3);
    let s = tailPath(C.ac, { pieces: [{ p: us.map(u => [...posAt(u), wd(u)]), h: 'sq', e: 'pt', kr: 6 }] });
    // 머리 = 동그라미(지름 56) → 칸(51 × 56 · 모서리 = 고리 칸)
    const a = posAt(uh + 20), b = posAt(uh - 20), c = ax(...posAt(uh));
    if (e >= .999) s += tailPath(C.ac, { pieces: [{ p: [[...posAt(uh - 23), 28], [...posAt(uh + 23), 28]], h: 'sq', e: 'sq' }] });
    else { const sa = ax(...a), sb = ax(...b), ang = Math.atan2(sb[1] - sa[1], sb[0] - sa[0]) / D2R, hl = lerp(28, 25.5, e), rx = lerp(28, 11.5, e);
      s += `<rect x="${f(-hl)}" y="-28" width="${f(hl * 2)}" height="56" rx="${f(rx)}" fill="${C.ac}" transform="translate(${f(c[0])} ${f(c[1])}) rotate(${f(ang)})"/>`; }
    return s;
  }
  // 고리 칸 바뀜(el 0 → 1) = 동그라미(모서리 28) → 로고 고리 칸(모서리 9 · 1번·9번은 꼬리와 나란히 자름)
  function segM(k, r, a, el, rw) {
    const A = 45, crF = 9, roF = RR + W / 2 - crF, riF = RR - W / 2 + crF, hd = (36 - 10 / RR / D2R) / 2, dd = 28 + 12 + crF;
    const to = Math.asin(dd / roF) / D2R, ti = Math.asin(dd / riF) / D2R, a0 = A + 36 * k, oo = hd - crF / roF / D2R, ii = hd - crF / riF / D2R;
    let so = a0 - oo, eo = a0 + oo, si = a0 - ii, ei = a0 + ii;
    if (k === 1) { so = A + to; si = A + ti; } if (k === 9) { eo = A + 360 - to; ei = A + 360 - ti; }
    const cr = Math.min(lerp(W / 2, crF, el), rw / 2), ro = r + rw / 2 - cr, ri = r - rw / 2 + cr, M = x => a + Math.sign(x || 1) * Math.max(.15, Math.abs(x) * el);
    return `<path d="${segPath(ro, ri, M(so - a0), M(eo - a0), M(si - a0), M(ei - a0))}" fill="${C.fg}" stroke="${C.fg}" stroke-width="${f(cr * 2)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  // 사람 한 명(k = 1~9)
  function person(k, t, RG) {
    const q = prog(t, ARR[k] - TRAVEL, TRAVEL); if (q <= 0) return '';
    let sc = 1, rad = 0, da = 0, el = 0;
    const ta = t - ARR[k];
    if (q < 1) sc += .10 * Math.abs(Math.sin(Math.PI * 3 * q)) * (1 - q);                       // 걸어오는 걸음
    if (ta > 0) sc += .15 * Math.exp(-8 * ta) * Math.sin(20 * ta);                               // 도착
    for (const j of [k - 1, k + 1]) if (j >= 1 && j <= 9 && ARR[j] > ARR[k]) { const tj = t - ARR[j]; if (tj > 0) sc += .07 * Math.exp(-8 * tj) * Math.sin(18 * tj); }   // 옆 사람이 오면 들썩
    const tp = t - (TW0 + .07 * (k - 1)); if (tp > 0 && tp < .3) { const b = Math.sin(Math.PI * tp / .3); sc += .14 * b; rad += 6 * b; }   // 기다리며 차례로 들썩(한 바퀴)
    const tau = t - T10;
    if (tau > 0) {
      const dl = Math.min(k, 10 - k), tr = tau - .02 - .05 * dl;                                  // 열 번째가 닿으면 양옆으로 이어지는 물결
      if (k === 1 || k === 9) da += (k === 1 ? 1 : -1) * 3.2 * Math.exp(-8 * tau) * Math.sin(15 * tau);
      if (k === 2 || k === 8) da += (k === 2 ? 1 : -1) * 1.2 * Math.exp(-8 * tau) * Math.sin(15 * tau - .6);
      if (tr > 0) { const b = Math.exp(-7 * tr) * Math.sin(15 * tr); rad += 10 * b; sc += .08 * b; el = eOutBack(prog(tr, 0, .42), 1.4); }
    }
    const r = RG.R + rad, a = RG.ang[k] + da, tg = pol(r, a);
    if (el > .001) return segM(k, r, a, el, W * sc);
    let x = tg[0], y = tg[1];
    if (q < 1) {
      const e = brake(q, .4), st = pol(720, A0[k] + JIT[k]), dx = tg[0] - st[0], dy = tg[1] - st[1], d = Math.hypot(dx, dy) || 1, bl = BLG[k] * Math.sin(Math.PI * e) * (1 - .3 * e);
      x = lerp(st[0], tg[0], e) - dy / d * bl; y = lerp(st[1], tg[1], e) + dx / d * bl;
    }
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(W / 2 * sc)}" fill="${C.fg}"/>`;
  }
  // C3 「큐」 획(512 칸)
  const KU = { top: 'M150,84 H384 V136 H120 V114Z', vert: 'M332,84 H384 V262 H332Z', bar: 'M92,294 H420 V346 H92Z', leg1: 'M168,346 H220 V420 L168,448Z', leg2: 'M292,346 H344 V420 L292,448Z', blocks: [[236, 80, 1], [176, 42, .7], [130, 28, .42]] };
  const TAG = '게임으로 만들어 내는 소중한 인연';   // 소개 글(2026-12-07 사장님 확정 · 옛 임시 문구 = 큐 · 게임 내전 커뮤니티)
  let L = null;
  function init() {
    const s = MSVG;
    s.innerHTML = `<text id="qi-m" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="230">Q</text>`;
    const m = document.getElementById('qi-m'), word = 'QUEUE', sp = 10, ws = [];
    for (const ch of word) { m.textContent = ch; ws.push(m.getComputedTextLength()); }
    const tw = ws.reduce((a, b) => a + b, 0) + sp * (word.length - 1);
    // 소개 글 = 밑줄 폭(tw - 8)에 양끝 맞춤: 30px로 재고 자간을 계산(넘치면 글자를 줄임)
    m.setAttribute('font-family', "'Pretendard Variable', Pretendard, sans-serif"); m.setAttribute('font-weight', '600'); m.setAttribute('font-size', '30'); m.textContent = TAG;
    const g0 = m.getComputedTextLength(), tgt = tw - 8, tfs = 30 * Math.min(1, (tgt - (TAG.length - 1)) / g0), tls = Math.max(1, (tgt - g0 * tfs / 30) / (TAG.length - 1));
    const S = .78, iconL = 166 * S, iconR = (470 - CX) * S, gS = .72, gW = 328 * gS, gap1 = 34, gap2 = 46;   // 시트(system.html lockH)와 같은 간격
    const total = iconL + iconR + gap1 + gW + gap2 + tw, x0 = (1920 - total) / 2;
    const ringX = x0 + iconL, gx = x0 + iconL + iconR + gap1, tx = gx + gW + gap2, top = 540 - 131;
    let xs = [], x = tx; for (let i = 0; i < word.length; i++) { xs.push(x); x += ws[i] + sp; }
    L = { tfs, tls, word, ws, xs, tw, S, ringX, ringY: 522, gx, gy: top, gS, tx, base: top + 162, tag: top + 234 };
  }
  function frame(t) {
    const s = [];
    const mv = eInOutC(prog(t, TM, .8));
    const X = lerp(960, L.ringX, mv), Y = lerp(Y0, L.ringY, mv), S = lerp(S0, L.S, mv);
    const RG = ring(t), g = [];
    for (let k = 1; k <= 9; k++) g.push(person(k, t, RG));
    g.push(mint(t));
    if (DBG) g.push(`<path d="M${[0, 101, 101 + KL, 600].map(u => ax(...posAt(u)).map(f).join(',')).join(' L')}" fill="none" stroke="#3D8BFF" stroke-width="2" stroke-dasharray="6 6"/>`);
    s.push(`<g transform="translate(${f(X)} ${f(Y)}) scale(${f(S * 1000) / 1000}) translate(${-CX} ${-CY})">${g.join('')}</g>`);
    const tt = t - TB;
    // C3 「큐」 — 획이 차례로 그려지고 민트 세 칸이 줄을 섬
    if (tt > 2.9) {
      const gg = [], clip = (id, x, y, w, h) => `<clipPath id="${id}"><rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, h))}"/></clipPath>`;
      const a1 = eOutC(prog(tt, 2.95, .32)), a2 = eOutC(prog(tt, 3.1, .3)), a3 = eOutC(prog(tt, 3.22, .32)), a4 = eOutC(prog(tt, 3.38, .3));
      gg.push(`<defs>${clip('qi-k1', 120, 84, 264 * a1, 52)}${clip('qi-k2', 332, 84, 52, 178 * a2)}${clip('qi-k3', 92, 294, 328 * a3, 52)}${clip('qi-k4', 160, 346, 200, 102 * a4)}</defs>`);
      gg.push(`<path d="${KU.top}" clip-path="url(#qi-k1)" fill="${C.fg}"/><path d="${KU.vert}" clip-path="url(#qi-k2)" fill="${C.fg}"/><path d="${KU.bar}" clip-path="url(#qi-k3)" fill="${C.fg}"/><g clip-path="url(#qi-k4)" fill="${C.fg}"><path d="${KU.leg1}"/><path d="${KU.leg2}"/></g>`);
      KU.blocks.forEach(([x, w, op], i) => { const q = prog(tt, 3.5 + .11 * i, .42); if (q <= 0) return; const e = eOutBack(q, 1.7); gg.push(`<rect x="${f(x - 90 * (1 - e))}" y="172" width="${w}" height="52" fill="${C.ac}" opacity="${f(op * cl(q / .25))}"/>`); });
      s.push(`<g transform="translate(${f(L.gx)} ${f(L.gy)}) scale(${L.gS}) translate(-92 -84)">${gg.join('')}</g>`);
    }
    // QUEUE — 글자가 아래에서 차례로 올라옴 · 민트 밑줄 · 소개 글
    if (tt > 3.4) {
      s.push(`<defs><clipPath id="qi-wc"><rect x="${f(L.tx - 20)}" y="${f(L.base - 200)}" width="${f(L.tw + 60)}" height="214"/></clipPath></defs><g clip-path="url(#qi-wc)">`);
      for (let i = 0; i < L.word.length; i++) { const q = eOutQ(prog(tt, 3.45 + .07 * i, .6)); s.push(`<text x="${f(L.xs[i])}" y="${f(L.base + 190 * (1 - q))}" font-family="'Barlow Condensed', sans-serif" font-weight="700" font-size="230" fill="${C.fg}">${L.word[i]}</text>`); }
      s.push(`</g>`);
      const u = eOutQ(prog(tt, 4.0, .6));
      s.push(`<rect x="${f(L.tx + 4)}" y="${f(L.base + 22)}" width="${f((L.tw - 8) * u)}" height="6" fill="${C.ac}"/>`);
      const tg = eOutC(prog(tt, 4.2, .6));
      s.push(`<text x="${f(L.tx + 4 - 18 * (1 - tg))}" y="${f(L.tag)}" font-family="'Pretendard Variable', Pretendard, sans-serif" font-weight="600" font-size="${f(L.tfs)}" letter-spacing="${f(L.tls)}" fill="${C.fg}" opacity="${f(.72 * tg)}">${TAG}</text>`);
    }
    return s.join('');
  }
  // 금색 TOURNAMENT(대회 페이지 톤 · 소개 글 아래) — 선이 양옆으로 그어지고 글자가 모임
  const GOLD = '#d6b36a';
  function tour(t) {
    const u = eOutC(prog(t, 6.15, .55)); if (u <= 0) return '';
    const y = L.tag + 104, half = 118, ls = 14 + 10 * (1 - u);
    return `<g opacity="${f(u)}"><text x="960" y="${f(y)}" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="600" font-size="30" letter-spacing="${f(ls)}" fill="${GOLD}">TOURNAMENT</text>`
      + `<rect x="${f(960 - half - 22 - 150 * u)}" y="${f(y - 11)}" width="${f(150 * u)}" height="1.5" fill="${GOLD}" opacity=".7"/><rect x="${f(960 + half + 22)}" y="${f(y - 11)}" width="${f(150 * u)}" height="1.5" fill="${GOLD}" opacity=".7"/></g>`;
  }
  const T0 = .3, SP = 1.3, TE = 7.0;
  let t0 = null, fin = false, raf = 0;
  function close(fast) {
    if (fin) return; fin = true; cancelAnimationFrame(raf);
    box.classList.add('out'); document.body.classList.remove('qi-on');
    removeEventListener('keydown', onKey);
    setTimeout(() => { box.remove(); st.remove(); removeEventListener('resize', fit); api.on = false; api.ends.splice(0).forEach(fn => { try { fn(); } catch (_) {} }); }, fast ? 420 : 650);
  }
  function tick(now) {
    if (fin) return;
    if (t0 == null) t0 = now;
    const t = Math.min(TE, T0 + (now - t0) / 1000 * SP);
    SVG.innerHTML = frame(t) + tour(t);
    if (t >= TE) { setTimeout(() => close(false), 380); return; }
    raf = requestAnimationFrame(tick);
  }
  const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(true); };
  box.addEventListener('click', () => close(true)); addEventListener('keydown', onKey);
  // 글꼴을 잠깐(0.7초까지) 기다렸다 시작 · 늦게 오면 Q가 옆으로 가기 전에 다시 잼
  const ready = Promise.race([Promise.all([document.fonts.load("700 230px 'Barlow Condensed'"), document.fonts.load("600 34px 'Pretendard Variable'")]).catch(() => {}), new Promise(r => setTimeout(r, 700))]);
  ready.then(init).then(() => { if (!fin) raf = requestAnimationFrame(tick); document.fonts.ready.then(() => { if (!fin && t0 != null && performance.now() - t0 < 2600) init(); }); }).catch(() => close(true));
  window.__qiSeek = t => { fin = true; cancelAnimationFrame(raf); SVG.innerHTML = frame(t) + tour(t); };   // 🧪 캡처용(그 순간 멈춤)
})();
