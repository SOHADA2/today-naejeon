// 🎬 큐 로고 입장 화면(2026-12-12 · 사장님: 「큐 서버 홈페이지에서 이어지는 대회 페이지 → 새 큐 로고 + 로고 애니메이션」 → 「내가 귀엽게 만들었던 그거」)
//   ① 영상 = 큐 로고 모션 캐릭터판(눈 달린 아홉 명이 걸어와 둥글게 → 민트 열 번째가 칼날 꼬리로 들어와 Q · notes promo/logo3d/logo-char.html로 만든 7.2초 영상)
//      → docs/img/server/queue-intro.mp4 = 0.3초부터 6.3초(1280×720 · 소리 없음 · 큐컵 홍보 영상 _작업폴더/lg/logo-char.mp4와 같은 영상)
//   ② 영상 마지막(위에서 본 평면 Q)에 공식 아이콘을 같은 자리·크기로 겹쳐 바꿔치기(큐컵 홍보 영상 lg/logoA.html과 같은 방식 · 아이콘 512칸 → 왼쪽 위 432.4,14.2 · 1044.2)
//      → 왼쪽으로 옮겨 가며 「큐」 획·QUEUE·밑줄·소개 글(로고 영상 v2 queue-logo/final/anim2.html의 글자 부분을 그대로) → 금색 TOURNAMENT → 사라지며 대회 화면
//   한 번만(이 탭에서 이 서버 처음 · ?intro=1이면 다시) · 누르기·Esc·「건너뛰기」 = 바로 끝 · 움직임 줄이기 설정이면 안 함 · 영상이 안 돌면 바로 ②부터 · ⚠️ 무한 애니메이션 금지
(() => {
  const pm = location.pathname.match(/\/t\/([a-z0-9_-]{2,24})\/?$/i), Q = new URLSearchParams(location.search);
  const sid = ((pm && pm[1]) || Q.get('s') || '').toLowerCase(), demo = Q.get('demo');
  const api = window.tnQIntro = { on: false, ends: [], end(f) { if (this.on) this.ends.push(f); else f(); } };
  if (sid !== 'queue' && !demo) return;
  const KEY = 'tn-qintro-' + (sid || 'demo');
  let seen = false; try { seen = sessionStorage.getItem(KEY) === '1'; } catch (_) {}
  if (Q.get('intro') !== '1' && (seen || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches))) return;
  try { sessionStorage.setItem(KEY, '1'); } catch (_) {}
  const NS = 'http://www.w3.org/2000/svg', BG = '#121417';
  const st = document.createElement('style');
  st.textContent = `
#qintro { position:fixed; inset:0; z-index:9999; background:${BG}; overflow:hidden; cursor:pointer; transition:opacity .6s ease; }
#qintro .qi-st { position:absolute; left:0; top:0; width:1920px; height:1080px; transform-origin:0 0; transition:scale .7s cubic-bezier(.2,.7,.2,1); }
#qintro video { position:absolute; inset:0; width:100%; height:100%; display:block; transition:opacity .14s linear;
  -webkit-mask-image:linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent), linear-gradient(transparent, #000 9%, #000 91%, transparent); -webkit-mask-composite:source-in;
  mask-image:linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent), linear-gradient(transparent, #000 9%, #000 91%, transparent); mask-composite:intersect; }
#qintro video.gone { opacity:0; }
#qintro svg.qi-v { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
#qintro.out { opacity:0; pointer-events:none; }
#qintro.out .qi-st { scale:.965; }
#qintro .qi-skip { position:absolute; right:max(18px, env(safe-area-inset-right)); bottom:max(18px, env(safe-area-inset-bottom)); padding:9px 12px; font:600 12.5px/1 'Pretendard Variable', Pretendard, sans-serif; letter-spacing:.02em; color:rgba(244,241,234,.5); background:none; border:1px solid rgba(244,241,234,.16); cursor:pointer; opacity:0; animation:qiIn .4s .9s ease forwards; }
#qintro .qi-skip:hover, #qintro .qi-skip:focus-visible { color:#F4F1EA; border-color:rgba(244,241,234,.45); outline:none; }
#qintro svg.qi-m { position:absolute; width:0; height:0; visibility:hidden; }
@keyframes qiIn { to { opacity:1; } }
body.qi-on .view *, body.qi-on .view *::before, body.qi-on .view *::after { animation-play-state:paused !important; }`;
  document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'qintro'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', '큐 QUEUE · 게임으로 만들어 내는 소중한 인연');
  const stage = document.createElement('div'); stage.className = 'qi-st';
  const V = document.createElement('video'); V.muted = true; V.defaultMuted = true; V.playsInline = true; V.setAttribute('playsinline', ''); V.setAttribute('muted', ''); V.preload = 'auto'; V.src = 'img/server/queue-intro.mp4';
  const SVG = document.createElementNS(NS, 'svg'); SVG.setAttribute('class', 'qi-v'); SVG.setAttribute('viewBox', '0 0 1920 1080');
  const MSVG = document.createElementNS(NS, 'svg'); MSVG.setAttribute('class', 'qi-m'); MSVG.setAttribute('viewBox', '0 0 1920 1080');
  const skip = document.createElement('button'); skip.className = 'qi-skip'; skip.type = 'button'; skip.textContent = '건너뛰기';
  stage.append(V, SVG); box.append(stage, MSVG, skip); document.body.appendChild(box); document.body.classList.add('qi-on'); api.on = true;
  // 1920×1080 무대를 화면에 맞춤(가로 1320은 늘 보이게 · 세로 화면이면 위아래가 남음 = 바탕색)
  const fit = () => { const w = innerWidth, h = Math.max(1, innerHeight), s = w / h >= 1320 / 1080 ? h / 1080 : w / 1320;
    stage.style.transform = `translate(${((w - 1920 * s) / 2).toFixed(1)}px, ${((h - 1080 * s) / 2).toFixed(1)}px) scale(${s.toFixed(5)})`; };
  fit(); addEventListener('resize', fit);

  // ── 로고 영상 v2(anim2.html)에서 가져온 것: 색·이징·「큐」 획·글자 자리(init) ──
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
  const CX = 214, CY = 214, RR = 138, W = 56, HR = 29;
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
  const TB = 0;   // 글자 시각 = anim2의 tt(아래 text(tt))
  function text(tt) {
    const s = [];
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

  // ── 아이콘(공식 R2 · queue.svg 안쪽 그대로) — 영상 마지막 Q 자리 → 가로 로고 자리 ──
  const ICON = "<path d=\"M284.82,354.12 A157 157 0 0 1 204.03,370.68 L208.62,332.88 A119 119 0 0 0 256.03,325.33Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M175.06,366.09 A157 157 0 0 1 113.84,334.9 L139.77,307.01 A119 119 0 0 0 182.38,328.72Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M93.1,314.16 A157 157 0 0 1 61.91,252.94 L99.28,245.62 A119 119 0 0 0 120.99,288.23Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M57.32,223.97 A157 157 0 0 1 68.07,156.1 L102.6,172.15 A119 119 0 0 0 95.12,219.38Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M81.38,129.97 A157 157 0 0 1 129.97,81.38 L148.48,114.66 A119 119 0 0 0 114.66,148.48Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M156.1,68.07 A157 157 0 0 1 223.97,57.32 L219.38,95.12 A119 119 0 0 0 172.15,102.6Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M252.94,61.91 A157 157 0 0 1 314.16,93.1 L288.23,120.99 A119 119 0 0 0 245.62,99.28Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M334.9,113.84 A157 157 0 0 1 366.09,175.06 L328.72,182.38 A119 119 0 0 0 307.01,139.77Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M370.68,204.03 A157 157 0 0 1 354.12,284.82 L325.33,256.03 A119 119 0 0 0 332.88,208.62Z\" fill=\"#F4F1EA\" stroke=\"#F4F1EA\" stroke-width=\"18\" stroke-linejoin=\"round\"/><path d=\"M239.1,262.44 Q232.74,268.8 239.1,275.16 L258.91,294.97 Q265.27,301.33 271.63,294.97 L294.97,271.63 Q301.33,265.27 294.97,258.91 L275.16,239.1 Q268.8,232.74 262.44,239.1Z M282.23,305.57 Q275.87,311.93 282.23,318.29 L322.33,358.39 Q326.57,362.63 332.55,363.11 L467.14,373.81 L359.87,321.07 Q354.49,318.42 350.25,314.18 L318.29,282.23 Q311.93,275.87 305.57,282.23Z\" fill=\"#5FE3A6\" stroke=\"#5FE3A6\" stroke-width=\"5\" stroke-linejoin=\"round\"/>";
  const V0 = { x: 432.4 + (256 - .9 * 45) * 1044.2 / 512, y: 14.2 + 256 * 1044.2 / 512, s: .9 * 1044.2 / 512 };   // 고리 가운데·배율(영상 마지막 장면)
  const GOLD = '#d6b36a';
  function tour(p) {
    const u = eOutC(prog(p, 2.3, .55)); if (u <= 0) return '';
    const y = L.tag + 104, half = 118, ls = 14 + 10 * (1 - u);
    return `<g opacity="${f(u)}"><text x="960" y="${f(y)}" text-anchor="middle" font-family="'Barlow Condensed', sans-serif" font-weight="600" font-size="30" letter-spacing="${f(ls)}" fill="${GOLD}">TOURNAMENT</text>`
      + `<rect x="${f(960 - half - 22 - 150 * u)}" y="${f(y - 11)}" width="${f(150 * u)}" height="1.5" fill="${GOLD}" opacity=".7"/><rect x="${f(960 + half + 22)}" y="${f(y - 11)}" width="${f(150 * u)}" height="1.5" fill="${GOLD}" opacity=".7"/></g>`;
  }
  // p = 바꿔치기 뒤 시간(초) · 아이콘 옮기기 .12~.92 · 글자 = anim2 tt(2.4 = 옮기기 시작)
  function draw(p) {
    const mv = eInOutC(prog(p, .12, .8)), x = lerp(V0.x, L.ringX, mv), y = lerp(V0.y, L.ringY, mv), sc = lerp(V0.s, L.S, mv);
    SVG.innerHTML = `<g transform="translate(${f(x)} ${f(y)}) scale(${f(sc * 1000) / 1000}) translate(${-CX} ${-CY})">${ICON}</g>` + text(p - .12 + 2.4) + tour(p);
  }
  const TEND = 3.0, SP = 1.3, RATE = 1.25, TH = 6.15;   // 영상 1.25배 · 바꿔치기 = 영상 6.15초(원본 6.45초) · 글자 1.3배
  let fin = false, raf = 0, ts = null, phase = 'video';
  function close(fast) {
    if (fin) return; fin = true; cancelAnimationFrame(raf); clearTimeout(stall);
    box.classList.add('out'); document.body.classList.remove('qi-on'); removeEventListener('keydown', onKey);
    try { V.pause(); } catch (_) {}
    setTimeout(() => { box.remove(); st.remove(); removeEventListener('resize', fit); api.on = false; api.ends.splice(0).forEach(fn => { try { fn(); } catch (_) {} }); }, fast ? 420 : 650);
  }
  function toLogo() { if (phase !== 'video') return; phase = 'logo'; ts = null; clearTimeout(stall); init(); draw(0); V.classList.add('gone'); try { V.pause(); } catch (_) {} }
  function tick(now) {
    if (fin) return;
    if (phase === 'video') { if (V.currentTime >= TH || V.ended) toLogo(); }
    if (phase === 'logo') {
      if (ts == null) ts = now;
      const p = Math.min(TEND, (now - ts) / 1000 * SP); draw(p);
      if (p >= TEND) { setTimeout(() => close(false), 380); return; }
    }
    raf = requestAnimationFrame(tick);
  }
  const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(true); };
  box.addEventListener('click', () => close(true)); addEventListener('keydown', onKey);
  // 영상이 안 돌면(자동 재생 막힘·못 받음·3.5초 넘게 멈춤) 바로 로고부터
  let stall = setTimeout(() => { if (V.currentTime < .05) toLogo(); }, 3500);
  V.addEventListener('error', toLogo);
  const fonts = Promise.race([Promise.all([document.fonts.load("700 230px 'Barlow Condensed'"), document.fonts.load("600 34px 'Pretendard Variable'")]).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  init();
  V.playbackRate = RATE;
  const pl = V.play(); if (pl && pl.catch) pl.catch(() => fonts.then(toLogo));
  fonts.then(() => { if (phase === 'video') init(); });
  raf = requestAnimationFrame(tick);
  window.__qiSeek = (p, vt) => { fin = true; cancelAnimationFrame(raf); clearTimeout(stall); if (vt != null) { V.pause(); V.currentTime = vt; V.classList.remove('gone'); SVG.innerHTML = ''; } else { init(); V.classList.add('gone'); draw(p); } };   // 🧪 캡처용(그 순간 멈춤 · vt = 영상 초)
})();
