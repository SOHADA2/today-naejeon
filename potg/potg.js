// 🎬 팟지 창(렌더러) — 메인이 'potg' {card, manual, myName}을 보내면: 소개 3초 → 장면(영상 있으면 영상, 없으면 킬 타임라인) → 저장/다시 보기/닫기
// 모두 같은 시각(card.showAt)에 시작 · 효과는 전부 한 번만(무한 애니메이션 금지) · 영상 재생 동안만 requestAnimationFrame(줌·속도)
const el = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const champUrl = id => id ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id)}.png` : '';
const av = (id, cls) => `<span class="${cls || 'pg-av'}">${id ? `<img src="${champUrl(id)}" alt="" data-err="rm">` : ''}</span>`;
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const go = (node, kf, opt) => node.animate(kf, Object.assign({ fill: 'forwards', easing: 'cubic-bezier(.2,.8,.2,1)' }, opt));

let card = null, clipPath = null, clipP = null, heroPath = null, heroP = null, run = 0, idleTimer = null, touched = false;

// 🎵 BGM·효과음(v0.1.40) — 사장님이 수노로 만든 원곡에서 잘라냄(tools/potg-audio.py)
//   BGM = 「Victory Strike」 일부(assets/bgm/potg-bgm.ogg) · 파일 38.9초 = 곡이 크게 터지는 곳 → **정지 화면(마지막 킬) 순간에 오게** 시작 위치를 계산하고 재생 중에 조금씩 맞춤
//   효과음 = 「Impact Sequence」에서 4개: intro(소개 글자) · hit(중간 킬) · slow(점점 느려지는 떨림 → 마지막 킬에 타격) · slam(정지 화면 「쾅」)
//   소리 크기 = ⚙️ 설정의 효과음 크기(window.__tnVol)를 곱함 · 영상 속 게임 소리는 BGM 밑으로(0.6)
const BGM_DROP = 38.9, BGM_VOL = 0.3;
const SFX = { intro: { hit: 0.17, vol: 0.55 }, hit: { hit: 0.12, vol: 0.45 }, slow: { hit: 1.03, vol: 0.5 }, slam: { hit: 0.07, vol: 0.65 } };
// 🎞️ v0.1.212 「효과 넣어 저장」 = 화면 밖 내보내기 창(potg.html?export=potg|hero) — 효과음·BGM은 설정 볼륨과 상관없이 그대로 담음
const EXPORT = new URLSearchParams(location.search).get('export');
if (EXPORT) document.documentElement.classList.add('export');
const VOL = () => (EXPORT ? 1 : window.__tnVol == null ? 1 : window.__tnVol);
// 2026-11-01: BGM 여러 곡(사장님: 늘 같은 곡이라 단조로움) — 모두 파일 38.9초에 터지게 잘라 둠 · 판(gameId)마다 정해져 모두 같은 곡 · 다시 보기도 같은 곡
const BGMS = ['potg-bgm', 'potg-bgm2'];   // Victory Strike · Tense Build-Up
const bgm = { a: new Audio('../assets/bgm/potg-bgm.ogg'), target: null, timers: [], fadeId: 0 };
BGMS.slice(1).forEach(f => { const a = new Audio(`../assets/bgm/${f}.ogg`); a.preload = 'auto'; });   // 미리 불러 둠(캐시)
function bgmPick(c) {
  const n = Number.isInteger(c && c.bgm) ? c.bgm : [...String((c && c.gameId) || '')].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  const f = BGMS[((n % BGMS.length) + BGMS.length) % BGMS.length];
  if (!bgm.a.src.endsWith(`/${f}.ogg`)) { bgmStop(); bgm.a.src = `../assets/bgm/${f}.ogg`; bgm.a.load(); }
}
bgm.a.preload = 'auto'; bgm.a.preservesPitch = true;   // 박자 맞추느라 속도를 ±10% 바꿔도 음높이는 그대로
for (const k of Object.keys(SFX)) { const a = new Audio(`../assets/sfx/potg-${k}.ogg`); a.preload = 'auto'; }   // 미리 불러 둠(캐시)
// 🔊 v0.1.252 저장 영상 소리(사장님: 작거나 기존과 다름) = 화면과 같은 비율 그대로 녹음 직전 믹서에서 전체 +9dB · 리미터(-3dB · 찢어짐 방지) — 화면 재생엔 안 걸림(EXPORT만)
//   크롬은 audio.volume이 웹오디오로 넘어가기 전에 걸림(실측: 1 → -19.7dB · 0.2 → -33.2dB) → 각 소리의 크기·페이드는 그대로 두고 마지막에만 키움
const EXPORT_GAIN = 1.8;
let _mix = null, _mixN = 0, _mixErr = null;
function mixIn(el) {
  if (!EXPORT || !el || el._mixed) return el;
  try {
    if (!_mix) { const ac = new AudioContext(), g = ac.createGain(), lim = ac.createDynamicsCompressor(), out = ac.createGain();
      g.gain.value = EXPORT_GAIN; lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15; out.gain.value = 0.92;
      const dest = ac.createMediaStreamDestination(); g.connect(lim); lim.connect(out); out.connect(dest); _mix = { ac, g, dest }; }   // 녹음 = 이 믹서 출력을 그대로(창 소리 통째 녹음 X)
    if (_mix.ac.state !== 'running') _mix.ac.resume().catch(() => {});
    _mix.ac.createMediaElementSource(el).connect(_mix.g); el._mixed = true; _mixN = (_mixN || 0) + 1;
  } catch (e) { console.log("mixIn " + (e && e.message)); _mixErr = String(e && e.message); }
  return el;
}
function playSfx(name, gain) {
  try { const a = mixIn(new Audio(`../assets/sfx/potg-${name}.ogg`)); a.volume = Math.min(1, SFX[name].vol * (gain || 1) * VOL()); if (a.volume > 0) a.play().catch(() => {}); } catch (_) {}
}
function seekPlay(a, t) { const go2 = () => { try { a.currentTime = Math.max(0, t); } catch (_) {} a.play().catch(() => {}); }; if (a.readyState >= 1) go2(); else a.addEventListener('loadedmetadata', go2, { once: true }); }
function bgmFade(to, ms) {
  const a = bgm.a, from = a.volume, t0 = performance.now(), id = ++bgm.fadeId;
  const step = () => { if (id !== bgm.fadeId) return; const k = Math.min(1, (performance.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k < 1) requestAnimationFrame(step); else if (to === 0) a.pause(); };
  step();
}
function bgmStop() { bgm.timers.forEach(clearTimeout); bgm.timers = []; bgm.fadeId++; bgm.target = null; try { bgm.a.pause(); bgm.a.playbackRate = 1; } catch (_) {} }
function bgmStart(secToDrop) {   // 지금부터 secToDrop초 뒤에 「터짐」
  bgmStop();
  if (VOL() <= 0) return;
  bgm.target = performance.now() + secToDrop * 1000;
  const pos = BGM_DROP - secToDrop;
  bgm.a.volume = 0;
  const begin = () => { seekPlay(bgm.a, BGM_DROP - (bgm.target - performance.now()) / 1000); bgmFade(BGM_VOL * VOL(), 1500); };
  if (pos >= 0) begin(); else bgm.timers.push(setTimeout(begin, -pos * 1000));   // 정지 화면이 아주 멀면(긴 영상) 조금 늦게 시작
}
function bgmRetarget(secToDrop, normal) {   // 영상 재생 중 매 프레임: 남은 시간대로 맞춤
  // v0.1.41: BGM은 늘 원래 속도(사장님: 슬로우 때 노래까지 이상하게 들림 — 속도를 ±10% 바꿔 맞추던 것 뺌)
  //   → 보통 속도 구간에서만, 0.3초 넘게 어긋났을 때 한 번 건너뜀 · 남은 작은 차이는 정지 화면 「쾅」 때 bgmDropNow가 맞춤
  if (bgm.target == null) return;
  bgm.target = performance.now() + secToDrop * 1000;
  const a = bgm.a; if (a.paused || a.readyState < 1) return;
  if (a.playbackRate !== 1) a.playbackRate = 1;
  if (normal && Math.abs((BGM_DROP - secToDrop) - a.currentTime) > 0.3) { try { a.currentTime = BGM_DROP - secToDrop; } catch (_) {} }
}
function bgmDropNow() { bgm.target = null; try { bgm.a.playbackRate = 1; if (!bgm.a.paused && Math.abs(bgm.a.currentTime - BGM_DROP) > 0.12) bgm.a.currentTime = BGM_DROP - 0.02; } catch (_) {} }
function bgmEnd(ms) { bgm.target = null; if (!bgm.a.paused) bgmFade(0, ms); }

window.api.onPotg(async ({ card: c, manual }) => {
  card = c; clipPath = null; touched = !!manual; setTeam(c.team); bgmPick(c);
  document.title = `PLAY OF THE GAME · ${c.name}`;
  clipP = c.clip ? window.api.potgClip(c.clip).then(p => (clipPath = p && p.url)).catch(() => null) : Promise.resolve(null);   // 소개 동안 미리 받음
  heroPath = null; heroP = c.hero && c.hero.clip ? clipP.then(() => window.api.potgClip(c.hero.clip)).then(p => (heroPath = p && p.url)).catch(() => null) : Promise.resolve(null);   // 숨은 영웅 영상은 팟지 영상 다음에
  const wait = manual ? 0 : Math.max(0, (c.showAt || 0) - Date.now());
  if (wait) await sleep(Math.min(wait, 5000));
  play();
});

async function play() {
  const my = ++run;
  clearTimeout(idleTimer);
  el('pg-msg').textContent = '';
  coverOn();
  if (await runShow(my, card)) end(my);
}
// 🎬 v0.1.311 A안 — 재생 = 롤 클라 전체를 같은 자리·크기로 덮음(main potg-mode play · 배치 960×540) · 끝 화면 = 롤 정산 화면 가운데 칸으로 돌아감(potg-mode end)
function coverOn() {
  const h = document.documentElement; h.classList.remove('ended');
  if (EXPORT) return;
  h.classList.add('cover'); try { window.api.potgMode('play'); } catch (_) {}
}
function coverIn() {   // 덮는 순간 = 검은 막을 금빛 선이 왼쪽에서 오른쪽으로 닦아 냄(한 번)
  const n = el('pg-cvin'), sh = n.querySelector('.sh'), ln = n.querySelector('.ln');
  [sh, ln].forEach(x => x.getAnimations().forEach(a => a.cancel()));
  n.style.display = '';
  const o = { duration: 640, delay: 80, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'both' };   // both = 기다리는 0.08초 동안에도 검은 막(안 하면 내용이 한 번 비침)
  go(sh, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], o);
  go(ln, [{ left: '0%', opacity: 1 }, { left: '100%', opacity: 1, offset: 0.92 }, { left: '100%', opacity: 0 }], o).onfinish = () => { n.style.display = 'none'; };
}
// 정지 화면 = 팀 색 빛살 + 충격파 두 겹(한 번 · v0.1.311)
function burst() {
  const b = el('pg-burst'); b.innerHTML = '<i class="rays"></i><i class="ring"></i><i class="ring r2"></i><i class="core"></i>';
  const [rays, r1, r2, core] = b.children, C = 'translate(-50%,-50%) ';
  go(rays, [{ opacity: 0, transform: C + 'scale(.55) rotate(-10deg)' }, { opacity: 1, transform: C + 'scale(.9) rotate(-2deg)', offset: 0.16 }, { opacity: 0, transform: C + 'scale(1.35) rotate(8deg)' }], { duration: 1700, easing: 'cubic-bezier(.2,.8,.2,1)' });
  go(r1, [{ opacity: 1, transform: C + 'scale(.15)' }, { opacity: 0, transform: C + 'scale(2.8)' }], { duration: 760, easing: 'cubic-bezier(.1,.75,.3,1)' });
  go(r2, [{ opacity: 0.8, transform: C + 'scale(.1)' }, { opacity: 0, transform: C + 'scale(2.1)' }], { duration: 980, delay: 110, easing: 'cubic-bezier(.1,.75,.3,1)' });
  go(core, [{ opacity: 0.9, transform: C + 'scale(.4)' }, { opacity: 0, transform: C + 'scale(1.8)' }], { duration: 520, easing: 'ease-out' });
}
// 🎬 팟지 한 편(소개 → 장면 → 숨은 영웅) — 화면에 띄울 때와 영상 파일로 저장할 때가 **같은 함수**(v0.1.251 · 사장님: 저장본과 방장 화면이 달랐음)
// 📐 한타 화면 배율(2026-12-02 사장님: 결과 카드 크기가 롤 클라이언트 크기와 달라 보임) — 고정 px라 저장 영상(960폭)과 실제 클라(1280~1920)에서 크기가 달랐음
//   → 960×540(지금 시안 저장 영상 크기 = 사장님이 본 크기)을 기준으로 창 크기에 비례(--pk) · CSS zoom으로 한타 화면만(칼바람·아수라장 팟지 글자는 원래 vw 기준)
const fitK = () => { try { document.documentElement.style.setProperty('--pk', String(Math.max(0.5, Math.min(innerWidth / 960, innerHeight / 540)))); } catch (_) {} };
fitK(); addEventListener('resize', fitK);
async function runShow(my, c) {
  fitK();
  el('pg-end').style.display = 'none';
  el('pg-stage').style.display = 'none'; el('pg-card').style.display = 'none'; el('pg-wait').style.display = 'none';
  const v = el('pg-video'); v.pause(); v.removeAttribute('src'); v.load(); resetFx();
  coverIn();
  // ① 소개
  bgmStart(3.2 + (c.clip ? 0.25 + realToFreeze(c) : cardDropAt(c)));   // 영상이면 정지 화면, 카드면 마지막 킬 칸에서 「터짐」
  if (c.fight && c.fight.teams) { if (!await showFightIntro(my, c)) return false; }   // ⚔️ 한타 = 양 팀 얼굴
  else if (!await showIntro(my, c, { eyebrow: c.fight ? 'TEAMFIGHT · 한타 MVP' : 'PLAY OF THE GAME', en: enLabel(c.label), ko: c.label, tags: c.tags, dur: 3200 })) return false;
  // ② 장면
  let shown = false;
  if (c.clip) {
    if (!clipPath) { el('pg-wait').style.display = ''; await Promise.race([clipP, sleep(20000)]); if (my !== run) return false; el('pg-wait').style.display = 'none'; }
    if (clipPath && await playVideo(my)) shown = true;
    else if (my !== run) return false;
  }
  if (!shown) { await showCard(my); if (my !== run) return false; }
  if (c.fight) { await showFightResult(my, c); if (my !== run) return false; }   // ⚔️ 한타 결과(스코어 · 이긴 팀 기여 · 이어진 결과) — 저장 영상에도 들어감
  // ③ 숨은 영웅(v0.1.44) — 킬 아닌 서포터·탱커 장면
  if (c.hero) await playHero(my);
  return true;
}

// 소개 화면(팟지·숨은 영웅 공용) — 스킨 일러스트 배경 + 머리글 + 이름 + 큰 영문/한글 띠 · dur 뒤 섬광과 함께 빠짐 → 장면 무대
async function showIntro(my, c, o) {
  setTeam(c.team);
  const intro = el('pg-intro'); intro.style.display = ''; intro.getAnimations().forEach(a => a.cancel()); intro.style.opacity = '1';
  intro.classList.toggle('hero', !!o.hero);
  el('pg-av').outerHTML = av(c.championId).replace('class="pg-av"', 'id="pg-av" class="pg-av"');
  el('pg-name').textContent = c.name;
  const team = c.normal ? (c.normal.queue || '일반 게임') : c.team === 'teamA' ? '1팀' : c.team === 'teamB' ? '2팀' : '';   // 🎮 같이 한 일반 판은 큐 이름
  el('pg-sub').innerHTML = [team ? `<span class="tm">${team}</span>` : '', esc(c.champ || '')].filter(Boolean).join(' · ');
  el('pg-label').innerHTML = `<i class="en">${esc(o.en)}</i><div class="ko"><b>${esc(o.ko)}</b>${(o.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
  // 🖼️ v0.1.43: 그 사람이 낀 스킨 일러스트(card.splash · 방장 앱이 CommunityDragon에서 찾아 줌) — 없거나 못 받으면 어두운 바탕 그대로
  const sp = el('pg-splash'); sp.getAnimations().forEach(a => a.cancel()); sp.style.opacity = '0';
  if (c.splash) { if (sp.getAttribute('src') !== c.splash) sp.src = c.splash; } else sp.removeAttribute('src');
  const en = intro.querySelector('.pg-intro-en'), hero = intro.querySelector('.pg-hero'), lab = el('pg-label'), slash = intro.querySelector('.pg-slash');
  en.innerHTML = `<i></i>${esc(o.eyebrow)}`;
  [en, hero, lab, slash, el('pg-iflash')].forEach(n => n.getAnimations().forEach(a => a.cancel()));
  const k = o.dur / 3200;   // 짧은 소개(숨은 영웅)는 같은 순서로 빠르게
  if (c.splash) go(sp, [{ opacity: 0, transform: 'scale(1.14)', filter: 'brightness(1.6) blur(3px)' }, { opacity: 1, transform: 'scale(1.06)', filter: 'brightness(1) blur(0)', offset: 0.18 }, { opacity: 1, transform: 'scale(1)', filter: 'brightness(1) blur(0)' }], { duration: o.dur + 300, easing: 'cubic-bezier(.2,.7,.3,1)' });   // 천천히 다가오는 줌(한 번만)
  go(slash, [{ opacity: 0, transform: 'skewX(-18deg) translateX(-60%)' }, { opacity: 1, transform: 'skewX(-18deg) translateX(0)' }], { duration: 520, delay: 80 * k, easing: 'cubic-bezier(.15,.9,.25,1)' });
  go(en, [{ opacity: 0, clipPath: 'inset(0 100% 0 0)', letterSpacing: '0.75em' }, { opacity: 1, clipPath: 'inset(0 0 0 0)', letterSpacing: '0.32em' }], { duration: 520, delay: 120 * k });   // 「쿵」(효과음 0.17초)에 맞춰 · v0.1.311 자간이 모이며
  { // v0.1.311 위아래 금빛 선이 가운데서 펼쳐짐 · 이름표가 박힐 때 빛줄기가 한 번 훑음
    const fr = [...intro.querySelectorAll('.pg-frame i')], st = intro.querySelector('.pg-streak');
    [...fr, st].forEach(n => n.getAnimations().forEach(a => a.cancel()));
    fr.forEach((n, i) => go(n, [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 900, delay: (140 + i * 90) * k, easing: 'cubic-bezier(.2,.9,.2,1)' }));
    go(st, [{ opacity: 0, transform: 'translateX(-140%) skewX(-24deg)' }, { opacity: 1, offset: 0.35 }, { opacity: 0, transform: 'translateX(330%) skewX(-24deg)' }], { duration: 760, delay: 930 * k, easing: 'cubic-bezier(.55,0,.25,1)' });
  }
  go(hero, [{ opacity: 0, transform: 'translateY(18px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' }], { duration: 420, delay: 480 * k, easing: 'cubic-bezier(.2,1.2,.4,1)' });
  go(lab, rgbIn('translateX(-30px)'), { duration: 460, delay: 950 * k, easing: 'cubic-bezier(.15,.9,.3,1)' });
  playSfx('intro');   // 머리글이 들어올 때 「쿵」(파일 0.17초)
  await sleep(o.dur); if (my !== run) return false;
  el('pg-stage').style.display = '';
  go(el('pg-iflash'), [{ opacity: 0 }, { opacity: 0.55, offset: 0.25 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
  go(intro, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.05)' }], { duration: 360, easing: 'ease-in' });
  setTimeout(() => { if (my === run) { intro.style.display = 'none'; intro.getAnimations().forEach(a => a.cancel()); } }, 360);
  return true;
}
// ⚔️ 한타 소개(2026-12-02 사장님: 첫 화면에 한 명만 나와 이상함 → 챔피언 얼굴 · 「라인에 맞춰 · 효과 더 · 한 사람 말고 팀으로」)
//   라인 다섯 줄(탑·정글·미드·원딜·서폿) = 왼쪽 1팀 · 가운데 라인 이름 · 오른쪽 2팀이 마주 봄(초상 = 로딩 화면 그림 얼굴 부분)
//   팀 배경이 양쪽에서 들어옴 → 줄마다 양쪽에서 미끄러져 와 가운데서 부딪힘(불꽃 · 라인 이름 박힘) → 제목이 꽂히며 살짝 흔들림
//   → 이긴 팀 쪽 줄을 빛이 훑고 WIN이 찍힘 · 진 팀은 어두워짐 · 3.2초(팟지 소개와 같은 길이 = 음악 박자 그대로) · MVP 한 사람 강조는 안 함(결과 카드에서)
const portraitUrl = id => id ? `https://cdn.communitydragon.org/latest/champion/${Number(id)}/portrait` : '';
const FLANES = [['TOP', 'TOP', '탑'], ['JUNGLE', 'JUNGLE', '정글'], ['MIDDLE', 'MID', '미드'], ['BOTTOM', 'BOT', '원딜'], ['UTILITY', 'SUPPORT', '서폿']];
const laneSlots = list => {   // 포지션 칸에 맞춰 · 모르면 빈 칸에 차례로
  const out = [null, null, null, null, null], rest = [];
  for (const p of list || []) { const i = FLANES.findIndex(l => l[0] === String(p.pos || '').toUpperCase()); if (i >= 0 && !out[i]) out[i] = p; else rest.push(p); }
  for (let i = 0; i < 5 && rest.length; i++) if (!out[i]) out[i] = rest.shift();
  return out;
};
async function showFightIntro(my, c) {
  const F = c.fight || {}, T = F.teams || {}, A = laneSlots(T.teamA), B = laneSlots(T.teamB), win = F.win;
  setTeam(c.team);
  { const o = el('pg-fint'); if (o) o.remove(); }
  { const it = el('pg-intro'); it.getAnimations().forEach(a => a.cancel()); it.style.display = 'none'; }   // 개인 소개 화면(불투명)이 남아 영상을 가리지 않게
  const box = document.createElement('div'); box.className = 'pg-fint'; box.id = 'pg-fint';
  const strip = (p, side) => { const k = side === 'teamA' ? 'a' : 'b', wl = win ? (win === side ? ' w' : ' l') : '';
    if (!p) return `<div class="fl-s ${k} empty${wl}"></div>`;
    return `<div class="fl-s ${k}${wl}"><div class="im" style="background-image:url('${portraitUrl(p.championId)}')"></div><div class="tx"><b>${esc(p.champ || p.name)}</b>${p.name && p.name !== p.champ ? `<span>${esc(p.name)}</span>` : ''}</div><i class="sh"></i></div>`; };
  const tm = side => `<div class="fl-tm ${side === 'teamA' ? 'a' : 'b'}${win === side ? ' w' : ''}"><b>${side === 'teamA' ? '1팀' : '2팀'}</b>${win === side ? '<em>WIN</em>' : ''}</div>`;
  box.innerHTML = `<i class="fi-bg a"></i><i class="fi-bg b"></i><i class="fl-streak"></i><i class="fl-flash"></i>
    <div class="fl-head">${tm('teamA')}<div class="fl-eb"><i></i>TEAMFIGHT<span class="num">${esc(mmss(c.t0))}</span><i></i></div>${tm('teamB')}</div>
    <div class="fl-rows">${FLANES.map((l, i) => `<div class="fl-row">${strip(A[i], 'teamA')}<div class="fl-lane"><b>${l[1]}</b><small>${l[2]}</small><i class="sp"></i></div>${strip(B[i], 'teamB')}</div>`).join('')}</div>
    <div class="fi-lab"><i class="en">${esc(enLabel(c.label))}</i><div class="ko"><b>${esc(c.label)}</b>${(c.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div></div>`;
  el('pg').appendChild(box);
  const q = s => box.querySelector(s), qa = s => [...box.querySelectorAll(s)];
  const OUT = 'cubic-bezier(.2,.9,.2,1)';
  go(q('.fi-bg.a'), [{ transform: 'translateX(-70%) skewX(-14deg)' }, { transform: 'translateX(0) skewX(-14deg)' }], { duration: 480, easing: OUT });
  go(q('.fi-bg.b'), [{ transform: 'translateX(70%) skewX(-14deg)' }, { transform: 'translateX(0) skewX(-14deg)' }], { duration: 480, easing: OUT });
  go(q('.fl-head'), [{ opacity: 0, transform: 'translateY(-14px)', letterSpacing: '0.3em' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 120, easing: OUT, fill: 'backwards' });
  qa('.fl-row').forEach((row, i) => {   // 줄마다 양쪽에서 와 가운데서 부딪힘
    const d = 200 + i * 105, hit = d + 330;
    go(row.querySelector('.fl-s.a'), [{ opacity: 0, transform: 'translateX(-240px) skewX(-14deg)' }, { opacity: 1, transform: 'translateX(10px) skewX(-14deg)', offset: 0.75 }, { opacity: 1, transform: 'translateX(0) skewX(-14deg)' }], { duration: 440, delay: d, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'backwards' });
    go(row.querySelector('.fl-s.b'), [{ opacity: 0, transform: 'translateX(240px) skewX(-14deg)' }, { opacity: 1, transform: 'translateX(-10px) skewX(-14deg)', offset: 0.75 }, { opacity: 1, transform: 'translateX(0) skewX(-14deg)' }], { duration: 440, delay: d, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'backwards' });
    go(row.querySelector('.fl-lane b'), [{ opacity: 0, transform: 'scale(2.2)', filter: 'blur(4px)' }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' }], { duration: 260, delay: hit, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' });
    go(row.querySelector('.fl-lane small'), [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: hit + 80, fill: 'backwards' });
    go(row.querySelector('.fl-lane .sp'), [{ opacity: 0, transform: 'scaleX(0.1)' }, { opacity: 1, transform: 'scaleX(1.15)', offset: 0.3 }, { opacity: 0, transform: 'scaleX(1.6)' }], { duration: 420, delay: hit, easing: 'ease-out' });   // 부딪히는 불꽃
  });
  const LAB = 200 + 4 * 105 + 460;
  go(q('.fi-lab'), rgbIn('translateY(18px) scale(1.06)'), { duration: 440, delay: LAB, easing: 'cubic-bezier(.15,.9,.3,1)', fill: 'backwards' });
  go(q('.fl-rows'), [{ transform: 'none' }, { transform: 'translate(-5px,3px)' }, { transform: 'translate(4px,-3px)' }, { transform: 'translate(-2px,1px)' }, { transform: 'none' }], { duration: 240, delay: LAB + 60 });   // 제목이 꽂힐 때 흔들림
  go(q('.fl-streak'), [{ opacity: 0, transform: 'translateX(-140%) skewX(-24deg)' }, { opacity: 1, offset: 0.35 }, { opacity: 0, transform: 'translateX(330%) skewX(-24deg)' }], { duration: 700, delay: LAB, easing: 'cubic-bezier(.55,0,.25,1)' });
  playSfx('intro');
  setTimeout(() => { if (my !== run) return;   // 이긴 팀 쪽으로: 빛이 훑고 WIN · 진 팀 어둡게
    qa('.fl-s.l').forEach(n => go(n, [{ filter: 'none', opacity: 1 }, { filter: 'grayscale(.8) brightness(.5)', opacity: 0.75 }], { duration: 480, fill: 'forwards' }));
    qa('.fl-s.w .sh').forEach((n, i) => go(n, [{ opacity: 0, transform: 'translateX(-120%) skewX(-20deg)' }, { opacity: 1, offset: 0.4 }, { opacity: 0, transform: 'translateX(220%) skewX(-20deg)' }], { duration: 560, delay: i * 55, easing: 'ease-in-out' }));
    qa('.fl-s.w').forEach((n, i) => go(n, [{ boxShadow: '0 0 0 rgba(0,0,0,0)' }, { boxShadow: '0 0 26px var(--wc)' }, { boxShadow: '0 0 14px var(--wc)' }], { duration: 700, delay: i * 55, fill: 'forwards' }));
    const wm = q('.fl-tm.w em'); if (wm) go(wm, [{ opacity: 0, transform: 'scale(2.4) rotate(-8deg)' }, { opacity: 1, transform: 'scale(1) rotate(-8deg)' }], { duration: 300, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'forwards' });   // WIN은 이때 처음 보임(CSS opacity 0)
    const fl = q('.fl-flash'); if (fl && win) { fl.classList.add(win === 'teamA' ? 'a' : 'b'); go(fl, [{ opacity: 0 }, { opacity: 0.5, offset: 0.2 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' }); }
  }, 1950);
  await sleep(3200); if (my !== run) { box.remove(); return false; }
  el('pg-stage').style.display = '';
  go(el('pg-iflash'), [{ opacity: 0 }, { opacity: 0.55, offset: 0.25 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
  go(box, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.05)' }], { duration: 360, easing: 'ease-in' });
  setTimeout(() => box.remove(), 360);
  return true;
}
// ⚔️ 한타 결과 카드(2026-12-02) — 영상이 끝나면 3.4초 · 큰 스코어(팀 색) · 이긴 팀 기여(킬·어시·이니시 = 첫 킬 관여) · 이어진 결과(게임 끝·바론·억제기…)
//   CC는 롤이 시각별로 안 알려 줘서 「이니시」(첫 킬에 관여)로 대신 · 화면 띄울 때와 저장 영상이 같음(runShow)
async function showFightResult(my, c) {
  const F = c.fight; if (!F) return;
  const box = document.createElement('div'); box.className = 'pg-fres'; box.id = 'pg-fres';
  const mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const winA = F.win === 'teamA', aft = [];
  for (const x of (F.after || []).filter(x => x.t >= c.t1 - 1).sort((x, y) => x.t - y.t)) { const g = aft.find(y => y.what === x.what); if (g) { g.n++; g.t = x.t; } else aft.push(Object.assign({ n: 1 }, x)); }   // 같은 것끼리 묶음(포탑 3)
  box.innerHTML = `<div class="fr-in"><i class="fr-ln t"></i><i class="fr-ln b"></i>
    <div class="fr-eb"><i></i>TEAMFIGHT RESULT<span>${esc(mmss(c.t0))} · ${Math.max(1, Math.round(c.t1 - c.t0))}초</span></div>
    <div class="fr-sc"><span class="tn t1${winA ? ' w' : ''}">1팀</span><b class="num t1${winA ? ' w' : ''}">${F.sa}</b><i>:</i><b class="num t2${!winA ? ' w' : ''}">${F.sb}</b><span class="tn t2${!winA ? ' w' : ''}">2팀</span></div>
    <div class="fr-lab">${esc(c.label)}${F.alt >= 2 ? ' · 주고받은 한타' : ''}${F.ace ? ' · 에이스' : ''}</div>
    <div class="fr-rows">${(F.contrib || []).slice(0, 5).map((x, i) => `<div class="fr-r${i ? '' : ' mvp'}">${av(x.championId)}<b>${esc(x.champ || x.name)}</b><span class="nm">${esc(x.name !== x.champ ? x.name : '')}</span><span class="st num">${x.k}<small>킬</small> ${x.a}<small>어시</small>${x.d ? ` ${x.d}<small>데스</small>` : ''}</span>${x.first ? '<em>이니시</em>' : '<em class="no"></em>'}<strong>${i ? '' : 'MVP'}</strong></div>`).join('')}</div>
    ${aft.length ? `<div class="fr-aft">${aft.map(x => `<span>→ <b>${esc(x.what)}${x.n > 1 ? ' ' + x.n : ''}</b> <small class="num">${mm(x.t)}</small></span>`).join('')}</div>` : ''}
  </div>`;
  el('pg').appendChild(box);
  const rows = [...box.querySelectorAll('.fr-r')];
  go(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
  { const EO = 'cubic-bezier(.2,.8,.2,1)', inn = box.querySelector('.fr-in');   // 판이 가운데에서 열리고 금색 선이 그어짐 → 스코어 · 줄 차례로(시안 6 끝 띠와 같은 결)
    go(inn, [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0% 0 0%)' }], { duration: 460, easing: EO });
    box.querySelectorAll('.fr-ln').forEach((n, i) => go(n, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 720, delay: i * 60, easing: EO, fill: 'backwards' }));
    go(box.querySelector('.fr-sc'), [{ opacity: 0, letterSpacing: '0.3em' }, { opacity: 1, letterSpacing: '0' }], { duration: 560, delay: 140, easing: EO, fill: 'backwards' }); }
  rows.forEach((r, i) => go(r, [{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 360, delay: 380 + i * 90, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  const af = box.querySelector('.fr-aft'); if (af) go(af, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 420 + rows.length * 110 + 150, fill: 'backwards' });
  playSfx('hit');
  await sleep(3400);
  if (EXPORT && !c.hero) return;   // 🎞️ 저장 영상의 마지막 장면이면 카드를 둔 채 끝냄(음악이 잦아드는 동안 같이 흐려짐 · 예전엔 카드가 사라진 뒤 어두운 화면이 ~4초 남았음 — 사장님 2026-12-02)
  go(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
  await sleep(300); box.remove();
}
function setTeam(team) { el('pg').className = 'pg' + (team === 'teamA' ? ' t1' : team === 'teamB' ? ' t2' : ''); }

// 🛡️ 숨은 영웅(v0.1.44) — 팟지 다음에 킬 아닌 장면 하나: 짧은 소개(2.4초) → 영상(핵심 순간 확대·슬로·정지) 또는 지표 카드
//   종류별 화면 표시: 버티기 = 내 체력 막대 + 「받아낸 피해 n%」 · 세이브 = 살린 아군 체력 막대 + 「+n%」 · 광역 이니시 = 맞은 적 아이콘이 한꺼번에 찍힘 「×n」
//   · 한타 설계 = 어시스트 피드 · 생명줄 = 정지 화면 지표만
async function playHero(my) {
  const h = card.hero;
  el('pg-stage').style.display = 'none'; resetFx(); el('pg-card').style.display = 'none';
  const v = el('pg-video'); v.pause(); v.removeAttribute('src'); v.load();
  if (bgm.a && !bgm.a.paused && bgm.a.duration) {   // BGM이 숨은 영웅 도중에 끝나면 끊기지 않게 미리 서서히
    const left = bgm.a.duration - bgm.a.currentTime, need = 2.4 + (h.clip ? (h.clipTo - h.clipFrom) + 2.2 : 4);
    if (left < need + 1) bgm.timers.push(setTimeout(() => bgmEnd(2400), Math.max(0, (left - 2.6) * 1000)));
    else bgmFade(BGM_VOL * VOL() * 0.75, 600);   // 조금 낮춰 효과음이 앞에
  }
  if (!await showIntro(my, h, { eyebrow: 'UNSUNG HERO · 숨은 영웅', en: h.en, ko: h.label, tags: h.tags, dur: 2400, hero: true })) return;
  if (h.clip) {
    if (!heroPath) { el('pg-wait').style.display = ''; await Promise.race([heroP, sleep(15000)]); if (my !== run) return; el('pg-wait').style.display = 'none'; }
    if (heroPath && await playHeroVideo(my)) return;
    if (my !== run) return;
  }
  await showHeroCard(my);
}
const hpAt = (series, g) => {   // 게임 시각 g의 체력(%) — 기록 사이는 1.5초 안이면 선형, 아니면 계단
  let prev = null;
  for (const e of series || []) { if (e[0] > g) { if (prev && e[0] - prev[0] <= 1.5) return prev[1] + (e[1] - prev[1]) * (g - prev[0]) / (e[0] - prev[0]); return prev ? prev[1] : e[1]; } prev = e; }
  return prev ? prev[1] : null;
};
const lossUntil = (series, from, g) => { let sum = 0; for (let i = 1; i < (series || []).length; i++) { const [t, p] = series[i], q = series[i - 1][1]; if (t >= from && t <= g && p < q && !(q <= 3)) sum += q - p; } return sum; };
function heroFreezeHtml(h) {
  const stats = (h.stats || []).map(x => `<span><em>${esc(x.label)}</em> <b class="num">${(Number(x.v) || 0).toLocaleString('en-US')}${esc(x.unit)}</b>${x.ratio && x.ratio >= 1.3 ? ` <small>2위의 ${Number(x.ratio) || 0}배</small>` : x.rank === 1 ? ' <small>1위</small>' : ' <small>팀 1위</small>'}</span>`).join('');
  return `<div class="pg-kbt final"><i class="en">${esc(h.en)}</i><div class="ko"><b>${esc(h.label)}</b>${(h.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>${stats ? `<div class="pg-hstats">${stats}</div>` : ''}</div>`;
}
function playHeroVideo(my) {
  return new Promise(resolve => {
    const v = el('pg-video'), h = card.hero, fx = el('pg-fx'), wrap = el('pg-vwrap'), meter = el('pg-meter'), hits = el('pg-hits');
    const peak = h.peak - h.clipFrom, freezeAt = peak + 0.35;
    let frozen = 0, raf = 0, rate = 1, done = false, slowFired = false, hitFired = false;
    const fired = new Set();
    el('pg-stage').style.display = ''; resetFx(); fxBegin(); fx.style.display = '';
    el('pg').classList.add('hero');
    el('pg-tag').innerHTML = `${av(h.championId)}<div><small>UNSUNG HERO</small><b>${esc(h.name)}${h.champ ? ' · ' + esc(h.champ) : ''}</b></div>`;
    fx.querySelectorAll('.pg-bar').forEach(b => go(b, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 450 }));
    go(fx.querySelector('.pg-vig'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
    go(el('pg-tag'), [{ opacity: 0, transform: 'translateX(-30px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 420, delay: 300 });
    // 종류별 표시 준비
    const who = h.kind === 'save' && h.ally ? h.ally : h;
    const series = h.kind === 'save' && h.ally ? h.ally.hp : h.hp;
    const showMeter = (h.kind === 'tank' || h.kind === 'save') && series && series.length;
    if (showMeter) {
      meter.innerHTML = `<div class="row"><small>${h.kind === 'tank' ? '이 한타 맞은 양' : '위기의 아군'}</small><b class="big num" id="pg-mv">${h.kind === 'tank' ? '0%' : esc(who.name)}</b></div>`
        + `<div class="pg-hpbar">${h.kind === 'save' ? av(who.championId, 'pg-av mini') : ''}<div class="trk"><i class="ghost"></i><i class="cur"></i></div><span class="num" id="pg-hpn"></span></div>`;
      go(meter, [{ opacity: 0, transform: 'translateX(30px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 420, delay: 400 });
    }
    const cur = meter.querySelector('.cur'), ghost = meter.querySelector('.ghost'), hpn = el('pg-hpn'), mv = el('pg-mv');
    let ghostV = null;
    const zoomAt = t => { const x = t - peak, up = smooth((x + 1.4) / 1.0), down = frozen === 2 ? 1 - smooth((x - 0.35) / 1.2) : 1; return 1 + 0.12 * Math.min(up, down); };
    const rateAt = t => (t >= peak - 0.6 && t <= peak + 0.35 ? 0.35 : 1), gOf = timeMap(h.spd, h.clipFrom, (h.clipTo || h.clipFrom + 30) - h.clipFrom);   // ⚠️ main SLOW 숨은 영웅 구간과 같게
    const finish = ok => { if (done) return; done = true; cancelAnimationFrame(raf); v.playbackRate = 1; resolve(ok && my === run); };
    const tick = () => {
      if (my !== run) return finish(false);
      const t = gOf(v.currentTime), g = t + h.clipFrom;   // 🐢
      if (!frozen) { rate = rateAt(t); const pr = playRate(rate / spdAt(h.spd, g)); if (Math.abs(pr - v.playbackRate) > 0.005) v.playbackRate = pr; }
      { const gv = frozen === 1 ? 0 : rate < 1 ? 0.03 : 0.6; v.volume += (gv - v.volume) * 0.25; }
      fxPaint(v, { zoom: h.directed ? 1 : zoomAt(t), punch: frozen ? 0 : punchAt([peak], t), frozen });   // 🎨 연출 카메라 영상은 확대 안 함
      if (showMeter) {   // 실제 체력 기록으로 막대를 움직임(1초 간격 기록 · 사이는 선형)
        const hp = hpAt(series, g);
        if (hp != null) {
          if (ghostV == null || hp > ghostV) ghostV = hp; else ghostV += (hp - ghostV) * 0.06;   // 깎인 만큼 흰 잔상이 천천히 따라옴
          cur.style.width = hp + '%'; ghost.style.width = ghostV + '%'; cur.classList.toggle('low', hp <= 25); hpn.textContent = Math.round(hp) + '%';
        }
        if (h.kind === 'save') for (let i = 1; i < series.length; i++) { const d = series[i][1] - series[i - 1][1]; if (d >= 5 && g >= series[i][0] && !fired.has('h' + i)) { fired.add('h' + i); popHeal(Math.round(d)); } }
        if (h.kind === 'tank') mv.textContent = Math.round(lossUntil(series, h.t0 - 0.5, g)) + '%';
      }
      if (h.kind === 'play') (h.assists || []).forEach((a, i) => { if (!fired.has(i) && g >= a.t) { fired.add(i); assistRow(a); } });
      if (h.kind === 'engage' && !hitFired && t >= peak) { hitFired = true; stampHits(); }
      if (!frozen && !slowFired && t < peak && (peak - t) / 0.35 <= SFX.slow.hit + 0.05) { slowFired = true; playSfx('slow'); }
      if (!frozen && t >= freezeAt) {   // 핵심 순간 = 정지 화면(1.4초) + 판 전체 지표
        frozen = 1; v.pause(); playSfx('slam'); burst();
        go(el('pg-flash'), [{ opacity: 0.45 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
        v.animate([{ filter: 'none' }, { filter: 'saturate(1.4) contrast(1.12) brightness(1.06)' }], { duration: 200, fill: 'forwards' });
        [meter, hits, el('pg-tag')].forEach(n => go(n, [{ opacity: 0 }], { duration: 150 }));   // 정지 화면 글자와 겹치지 않게 잠깐 숨김
        el('pg-kb').className = 'pg-kb final'; el('pg-kb').innerHTML = heroFreezeHtml(h);
        go(el('pg-kb').firstChild, [{ opacity: 0, transform: 'scale(1.5)', filter: 'blur(8px)' }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' }], { duration: 320, easing: 'cubic-bezier(.2,1.3,.4,1)' });
        go(el('pg-kb').querySelector('.en'), rgbIn('none'), { duration: 420 });
        el('pg-kb').querySelectorAll('.pg-hstats span').forEach((n, i) => go(n, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 260 + i * 140 }));
        setTimeout(() => {
          if (my !== run) return;
          frozen = 2; rate = 0.5; v.playbackRate = 0.5; v.getAnimations().forEach(a => a.cancel());
          go(el('pg-kb').firstChild || document.createElement('i'), [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
          v.play().catch(() => {});
          outro(my, () => finish(true));
        }, 1700);
      }
      raf = requestAnimationFrame(tick);
    };
    function popHeal(n) {   // 세이브: 아군 체력이 차오르는 순간 「+n%」
      const p = document.createElement('i'); p.className = 'pg-pop num'; p.textContent = `+${n}%`; fx.appendChild(p);
      go(p, [{ opacity: 0, transform: 'translateY(6px) scale(0.8)' }, { opacity: 1, transform: 'translateY(-10px) scale(1.1)', offset: 0.3 }, { opacity: 0, transform: 'translateY(-26px) scale(1)' }], { duration: 900 });
      setTimeout(() => p.remove(), 950);
    }
    function assistRow(a) {   // 한타 설계: 어시스트(또는 내 킬) 피드
      const row = document.createElement('div'); row.className = 'pg-fk';
      row.innerHTML = feedRow(h.championId, a.championId, a.mine ? '' : '어시스트', !a.mine, h.champ, a.champ);
      el('pg-feed').appendChild(row);
      go(row, [{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 220, easing: 'ease-out' });
      playSfx('hit', 0.7);
    }
    function stampHits() {   // 광역 이니시: 맞은 적이 한꺼번에 찍힘 + 「×n」
      const list = h.hits || [];
      hits.innerHTML = `<div class="row">${list.map(x => `<span class="hit">${av(x.championId)}<em>${esc(x.name)}</em></span>`).join('')}</div><b class="x num">×${list.length}</b>`;
      hits.querySelectorAll('.hit').forEach((n, i) => go(n, [{ opacity: 0, transform: 'scale(1.8)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 220, delay: i * 70, easing: 'cubic-bezier(.3,1.4,.5,1)' }));
      go(hits.querySelector('.x'), rgbIn('scale(1.6)'), { duration: 380, delay: list.length * 70 });
      go(hits, [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 2300 });
      go(el('pg-flash'), [{ opacity: 0.2 }, { opacity: 0 }], { duration: 240, easing: 'ease-out' });
      playSfx('hit');
    }
    v.preservesPitch = false; v.volume = 0.6; v.src = heroPath;
    v.onended = () => finish(true);
    v.onerror = () => finish(false);
    v.play().then(() => { raf = requestAnimationFrame(tick); }).catch(() => { v.muted = true; v.play().then(() => { raf = requestAnimationFrame(tick); }).catch(() => finish(false)); });
  });
}
async function showHeroCard(my) {   // 숨은 영웅 영상이 없을 때: 지표 카드(스킨 일러스트 어둡게 + 큰 영문 + 판 전체 지표)
  const h = card.hero, box = el('pg-card'); resetFx();
  el('pg-stage').style.display = '';
  const stats = (h.stats || []).map(x => `<div class="pg-hs"><small>${esc(x.label)}</small><b class="num">${(Number(x.v) || 0).toLocaleString('en-US')}${esc(x.unit)}</b><span>${x.ratio && x.ratio >= 1.3 ? `2위의 ${Number(x.ratio) || 0}배` : x.rank === 1 ? '전체 1위' : '팀 1위'}</span></div>`).join('');
  box.innerHTML = `<div class="pg-time num">${mmss(h.peak)}</div>`
    + `<div class="pg-killer">${av(h.championId)}<b>${esc(h.name)}</b></div>`
    + `<div class="pg-hcard-en">${esc(h.en)}</div>`
    + `<div class="pg-hcard-tags">${(h.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div>`
    + (stats ? `<div class="pg-hsrow">${stats}</div>` : '')
    + `<div class="pg-card-note">영상 없음 · 게임 기록으로 다시 그린 장면</div>`;
  box.classList.toggle('has-sp', !!h.splash); box.style.setProperty('--sp', h.splash ? `url("${h.splash}")` : 'none');
  box.style.display = '';
  go(box.querySelector('.pg-hcard-en'), rgbIn('scale(1.4)'), { duration: 420, delay: 250 });
  box.querySelectorAll('.pg-hs').forEach((n, i) => go(n, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 600 + i * 180 }));
  bgm.timers.push(setTimeout(() => { if (my === run) playSfx('slam', 0.8); }, 250));
  await sleep(3800);
}

// 🎬 팟지 편집(v0.1.35) — 오버워치 팟지 공식: 시네마 띠+이름표로 시작 → 킬 직전 확대(줌 인)·슬로모션 → 킬 순간 섬광·흔들림·킬 피드·「더블킬」
//   → 마지막 킬은 더 느리게 + 0.15초 뒤 정지 화면(v0.1.119 · 예전 0.45)(1.5초, 큰 글자) → 다시 재생하며 줌 아웃 → 끝. 시각은 전부 영상 기준(킬 시각 - clipFrom)
const MULTI = ['처치', '더블킬', '트리플킬', '쿼드라킬', '펜타킬'];
// 오른쪽 킬 피드 한 줄(2026-11-01 · 사장님: 롤 톤앤매너로) — 롤 인게임 킬 피드처럼 [주인공] 검 [잡힌 상대] · 팀 색 테두리 · 둘째 킬부터 「더블킬…」 금색 작은 글자
//   as = 어시스트(숨은 영웅 한타 설계 · 검 대신 금색 점선)
//   아이콘을 못 받으면(새 챔피언 등) 챔피언 이름 첫 글자(빈 칸 대신)
const fav = (id, cls, name) => `<span class="${cls}" data-n="${esc(String(name || '').slice(0, 1))}">${id ? `<img src="${champUrl(id)}" alt="" data-err="rm">` : ''}</span>`;
const feedRow = (heroId, victimId, label, as, heroName, victimName) => `${label ? `<b class="lb">${esc(label)}</b>` : ''}${fav(heroId, 'pg-av me', heroName)}<i class="sw${as ? ' as' : ''}"></i>${fav(victimId, 'pg-av vic', victimName)}`;
// 큰 영문 자막(v0.1.43) — e스포츠 하이라이트식 · 한글은 아래 팀 색 띠
const EN = { 처치: 'KILL', 킬: 'KILL', 솔로킬: 'SOLO KILL', 더블킬: 'DOUBLE KILL', 트리플킬: 'TRIPLE KILL', 쿼드라킬: 'QUADRA KILL', 펜타킬: 'PENTA KILL',
  '바론 스틸': 'BARON STEAL', '드래곤 스틸': 'DRAGON STEAL', '전령 스틸': 'HERALD STEAL', '공허 유충 스틸': 'VOIDGRUB STEAL',
  '결승 한타': 'GAME-WINNING FIGHT', '바론 한타': 'BARON FIGHT', '난타전': 'SLUGFEST', '에이스 한타': 'ACE', 한타: 'TEAMFIGHT' };   // ⚔️ 2026-12-02 한타 팟지(potg.js pickFight)
const enLabel = ko => EN[ko] || 'PLAY OF THE GAME';
const rgbIn = from => [   // 들어올 때만 빨강·청록으로 한 번 갈라졌다 붙음
  { opacity: 0, transform: from, textShadow: '-7px 0 rgba(255,40,80,0.9), 7px 0 rgba(0,230,255,0.9)' },
  { opacity: 1, transform: 'none', textShadow: '-3px 0 rgba(255,40,80,0.6), 3px 0 rgba(0,230,255,0.6)', offset: 0.45 },
  { opacity: 1, transform: 'none', textShadow: '0 0 transparent, 0 0 transparent' }];
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const killsAt = c => (c.kills && c.kills.length ? c.kills.map(k => k.t) : [c.obj ? c.obj.t : c.t1]).map(t => t - c.clipFrom);   // 영상 기준 킬 시각
// ⏱️ v0.1.119: 마지막 킬 정지 화면 = 킬 FREEZE_AFTER초 뒤(사장님: 킬 캐치가 살짝 느림 — 0.45초 뒤였고 0.3배 슬로라 사망 빛기둥이 뜨고 실제 1.5초 뒤에야 멈췄음 ·
//   실측 2026-11-05: 영상 속 사망 빛기둥은 기록된 킬 시각 0.1초 전부터 = 기록·영상 시각은 정확) → 0.15초(실제 0.5초 뒤 · 빛기둥·킬 골드가 막 뜬 순간)
const FREEZE_AFTER = 0.15;
const rateFor = ms => { const last = ms[ms.length - 1]; return t => { for (const m of ms) { if (m === last ? t >= m - 0.7 && t <= m + FREEZE_AFTER : t >= m - 0.45 && t <= m + 0.3) return m === last ? 0.3 : 0.4; } return 1; }; };
// 🐢 v0.1.120: 슬로 구간을 리플레이에서 미리 느리게 재생하며 녹화(사장님: 슬로가 버벅임 — 30장 영상을 0.3배로 틀어 1초 9장이었음)
//   card.spd / hero.spd = 녹화 때 건 재생 속도 키프레임 [[게임 초, 속도], …](선형 · 밖은 끝 값 · main SLOW와 같은 구간) → 영상 시각 ↔ 게임 시각을 이 표로 바꿈
//   재생 속도 = 원하는 속도(rateFor) ÷ 녹화 속도 → 미리 느리게 찍은 구간은 1배속으로 틀어 30장 그대로 · 표가 없는 옛 영상은 예전처럼(영상 시각 = 게임 시각)
const spdAt = (K, g) => { if (!K || !K.length) return 1; if (g <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (g <= K[i][0]) { const [a, va] = K[i - 1], [b, vb] = K[i]; return va + (vb - va) * ((g - a) / Math.max(1e-6, b - a)); } return K[K.length - 1][1]; };
function timeMap(K, clipFrom, len) {   // → 영상 초 → 게임 상대 초(클립 시작 = 0)
  if (!K || !K.length) return vt => vt;
  const vt = [0], step = 0.01; let acc = 0;
  for (let x = step; x <= len + 2; x += step) { acc += step / Math.max(0.05, spdAt(K, clipFrom + x - step / 2)); vt.push(acc); }
  return t => { let lo = 0, hi = vt.length - 1; if (t <= 0) return t; if (t >= vt[hi]) return hi * step + (t - vt[hi]); while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (vt[mid] <= t) lo = mid; else hi = mid; } return (lo + (t - vt[lo]) / Math.max(1e-6, vt[hi] - vt[lo])) * step; };
}
const playRate = r => Math.max(0.0625, Math.min(4, r));   // 브라우저가 받는 범위
function realBetween(rateAt, a, b) { let w = 0; for (let x = a; x < b; x += 0.02) w += 0.02 / rateAt(x); return w; }   // 영상 a→b초가 실제로 걸리는 시간(슬로모션 감안)
function realToFreeze(c) { const ms = killsAt(c); return realBetween(rateFor(ms), 0, ms[ms.length - 1] + FREEZE_AFTER); }
const cardDropAt = c => (400 + Math.max(0, ((c.kills || []).length || 1) - 1) * 380) / 1000;   // 카드: 마지막 킬 칸이 찍히는 시각(소개 뒤)
// 🎨 화면 효과(v0.1.65 · 레퍼런스 v2 「팟지 업그레이드」에서 옮김) — WebGL 셰이더 한 장으로 영상 위에:
//   색 보정(대비·채도·밝은 곳 따뜻하게/어두운 곳 차갑게) · 필름 그레인 · 천천히 밀기 · 킬 순간 펀치 줌+방사형 모션 블러+RGB 분리
//   · 정지 화면 = 임팩트 프레임(반전 2장) → 주인공 둘레만 컬러(스포트라이트) · 확대(zoomAt)도 셰이더가 함
//   WebGL이 없거나 이 PC에서 느리면(처음 1.5초 평균 25fps 아래) 예전처럼 영상 그대로(CSS 확대) — 효과 있는 버전과 타이밍·자막·소리는 같음
const FS = `precision highp float;
uniform sampler2D tex; uniform vec2 res; uniform float vasp, zoom, rblur, ca, sat, flash, desat, grain, tm, vig, inv;
varying vec2 uv;
vec3 grade(vec3 c) {
  c = (c - 0.5) * 1.12 + 0.5;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, sat);
  c += vec3(0.035, 0.012, -0.03) * smoothstep(0.45, 1.0, l) + vec3(-0.025, 0.006, 0.035) * (1.0 - smoothstep(0.0, 0.45, l));
  return c;
}
void main() {
  vec2 c = vec2(0.5), p = uv; float sa = res.x / res.y;
  if (sa < vasp) p.x = (p.x - 0.5) * sa / vasp + 0.5; else p.y = (p.y - 0.5) * vasp / sa + 0.5;
  p = (p - c) / zoom + c;
  vec3 col = vec3(0.0);
  if (rblur > 0.0005) {   // 킬 펀치 순간: 방사형 모션 블러 + RGB 분리
    for (int i = 0; i < 6; i++) {
      float s = 1.0 - rblur * float(i) / 6.0; vec2 q = (p - c) * s + c;
      col.r += texture2D(tex, (q - c) * (1.0 - ca) + c).r;
      col.g += texture2D(tex, q).g;
      col.b += texture2D(tex, (q - c) * (1.0 + ca) + c).b;
    }
    col /= 6.0;
  } else {   // 평소: 출력 한 칸 안을 2×2로 나눠 평균(줄일 때 계단·반짝임 없이) + 둘레와의 차이를 조금 더해 선명하게
    vec2 h = 0.25 / (res * zoom);
    vec3 a = texture2D(tex, p + vec2(-h.x, -h.y)).rgb + texture2D(tex, p + vec2(h.x, -h.y)).rgb + texture2D(tex, p + vec2(-h.x, h.y)).rgb + texture2D(tex, p + vec2(h.x, h.y)).rgb;
    a *= 0.25;
    vec3 b = texture2D(tex, p + vec2(-4.0 * h.x, 0.0)).rgb + texture2D(tex, p + vec2(4.0 * h.x, 0.0)).rgb + texture2D(tex, p + vec2(0.0, -4.0 * h.y)).rgb + texture2D(tex, p + vec2(0.0, 4.0 * h.y)).rgb;
    col = a + (a - b * 0.25) * 0.35;
  }
  col = grade(col);
  float d = distance((uv - c) * vec2(sa, 1.0), vec2(0.0));
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(l) * 0.8, desat * smoothstep(0.16, 0.42, d));
  col = mix(col, 1.0 - col, inv);
  col *= 1.0 - vig * smoothstep(0.45, 1.05, d);
  col += flash;
  float n = fract(sin(dot(uv * res + tm * 61.7, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n - 0.5) * grain;
  gl_FragColor = vec4(col, 1.0);
}`;
function makeGL(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: false, alpha: false });
  if (!gl) return null;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
  const U = {}; ['res', 'vasp', 'zoom', 'rblur', 'ca', 'sat', 'flash', 'desat', 'grain', 'tm', 'vig', 'inv'].forEach(k => U[k] = gl.getUniformLocation(pr, k));
  return (video, u) => {
    if (video.readyState < 2) return false;
    const w = canvas.clientWidth * devicePixelRatio | 0, h = canvas.clientHeight * devicePixelRatio | 0;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); } catch (_) { return false; }
    gl.uniform2f(U.res, w, h); gl.uniform1f(U.vasp, video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9);
    for (const k of ['zoom', 'rblur', 'ca', 'sat', 'flash', 'desat', 'grain', 'tm', 'vig', 'inv']) gl.uniform1f(U[k], u[k]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  };
}
let _glDraw, _glSlow = false;   // _glDraw: undefined=아직 · null=이 PC에선 못 씀 · _glSlow=느려서 끔(이 창이 열려 있는 동안)
const GF = { on: false, t0: 0, n: 0, last: 0, sum: 0, freezeAt: 0, thawAt: 0 };
function fxBegin() {   // 영상 장면 시작마다
  const cv = el('pg-canvas'), v = el('pg-video');
  if (_glDraw === undefined) { try { _glDraw = makeGL(cv); } catch (e) { _glDraw = null; } }
  GF.on = !!_glDraw && !_glSlow; Object.assign(GF, { t0: performance.now(), n: 0, last: 0, sum: 0, freezeAt: 0, thawAt: 0 });
  cv.style.display = GF.on ? '' : 'none'; v.style.opacity = GF.on ? '0' : '';
  if (GF.on) v.style.transform = '';
}
function fxOff() { el('pg-canvas').style.display = 'none'; el('pg-video').style.opacity = ''; GF.on = false; }
// o = { zoom, punch(0~1 킬 순간), frozen(0 재생·1 정지·2 다시 재생) }
function fxPaint(v, o) {
  const nw = performance.now();
  if (o.frozen === 1 && !GF.freezeAt) GF.freezeAt = nw;
  if (o.frozen === 2 && !GF.thawAt) GF.thawAt = nw;
  if (!GF.on) { v.style.transform = `scale(${o.zoom.toFixed(4)})`; return; }
  if (GF.last) { const dt = nw - GF.last; if (dt < 500) { GF.n++; GF.sum += dt; } }   // 이 PC가 버티나: 처음 45장 평균 40ms(25fps) 넘으면 끔
  GF.last = nw;
  if (GF.n === 45 && GF.sum / GF.n > 40) { _glSlow = true; fxOff(); v.style.transform = `scale(${o.zoom.toFixed(4)})`; return; }
  const fz = o.frozen === 1 ? Math.min(1, (nw - GF.freezeAt) / 160) : o.frozen === 2 ? Math.max(0, 1 - (nw - GF.thawAt) / 400) : 0, p = o.punch || 0;
  const ok = _glDraw(v, {
    zoom: o.zoom * (1 + 0.012 * Math.min(1, (nw - GF.t0) / 6000)) + 0.02 * p,   // 킬 펀치 확대 5% → 2%   // 천천히 밀기 + 킬 펀치 (2026-11-01 2.5%·8% → 1.2%·5%)
    rblur: 0.015 * p, ca: 0.004 * p, sat: 1.15 + 0.15 * fz, flash: 0.05 * p,   // 번짐·색 분리·밝아짐 1/3(2026-11-01)   // RGB 분리는 펀치 순간만(늘 0.003이던 것 — 가장자리가 번져 보였음)
    desat: 0.8 * fz, grain: 0.018, tm: (nw % 10000) / 1000, vig: 0.22 + 0.3 * fz,
    inv: 0,   // 2026-11-01: 정지 순간 색 반전 프레임 없앰(과했음)
  });
  if (ok === false && !GF.n) v.style.opacity = '';   // 아직 첫 장면이 없으면 영상을 그대로 보여 둠
  else if (ok) v.style.opacity = '0';
}
const punchAt = (ms, t) => { let p = 0; for (const m of ms) { const x = t - m; if (x >= 0 && x < 0.7) p = Math.max(p, Math.exp(-x * 7)); else if (x > -0.06 && x < 0) p = Math.max(p, (x + 0.06) / 0.06); } return p; };
function playVideo(my) {
  return new Promise(resolve => {
    const v = el('pg-video'), c = card, fx = el('pg-fx'), wrap = el('pg-vwrap');
    const ms = killsAt(c);
    const last = ms[ms.length - 1], fired = new Set();
    let frozen = 0, raf = 0, rate = 1, done = false, slowFired = false;
    resetFx(); fxBegin();
    fx.style.display = '';
    el('pg-tag').innerHTML = (c.fight ? `<span class="pg-tteam">${c.fight.win === 'teamA' ? '1팀' : c.fight.win === 'teamB' ? '2팀' : '한타'}</span><div><small>TEAMFIGHT · ${esc(mmss(c.t0))}</small><b>${esc(c.label || '한타')}</b>` : `${av(c.championId)}<div><small>PLAY OF THE GAME</small><b>${esc(c.name)}${c.champ ? ' · ' + esc(c.champ) : ''}</b>`)   // ⚔️ 한타 = 한 사람 말고 이긴 팀
      + (c.fight ? '' : `<span class="pg-pips">${ms.map(() => '<i></i>').join('')}</span>`) + `</div>`;   // 킬 칸 — 킬마다 하나씩 팀 색으로(한타는 위 스코어가 대신)
    { const sc = el('pg-score'); if (sc) sc.remove(); }
    if (c.fight) {   // ⚔️ 위 가운데 스코어 = 1팀 n : m 2팀 · 킬마다 오름(주고받는 흐름이 보이게)
      const sc = document.createElement('div'); sc.id = 'pg-score'; sc.className = 'pg-score';
      sc.innerHTML = `<span class="tn t1">1팀</span><b class="sa num">0</b><i>:</i><b class="sb num">0</b><span class="tn t2">2팀</span>`;
      fx.appendChild(sc); go(sc, [{ opacity: 0, transform: 'translate(-50%,-10px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: 420, delay: 200 });
    }
    fx.querySelectorAll('.pg-bar').forEach(b => go(b, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 450 }));
    go(fx.querySelector('.pg-vig'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
    go(el('pg-tag'), [{ opacity: 0, transform: 'translateX(-30px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 420, delay: 300 });
    const zoomAt = t => {   // 킬 1.2초 전부터 확대 → 킬 0.3초 뒤까지 유지 → 0.9초에 걸쳐 원래대로 · 마지막 킬은 정지 끝날 때까지 유지
      let z = 0;
      for (const m of ms) {
        const x = t - m, outEnd = m === last ? (frozen === 2 ? FREEZE_AFTER + 1.2 : 99) : 0.9, hold = m === last ? FREEZE_AFTER : 0.3;
        const up = smooth((x + 1.2) / 0.9), down = x <= hold ? 1 : 1 - smooth((x - hold) / Math.max(0.01, outEnd - hold));
        z = Math.max(z, Math.min(up, down));
      }
      for (let i = 0; i < ms.length - 1; i++) if (ms[i + 1] - ms[i] < 3 && t >= ms[i] && t <= ms[i + 1]) z = 1;   // 킬 사이가 3초 안이면 확대 유지(들썩이지 않게)
      return 1 + 0.12 * z;   // 2026-11-01 0.32 → 0.12(답답·흐릿 — 카메라가 주인공을 따라가 가운데라 크게 키울 필요 없음)
    };
    const rateAt = rateFor(ms), gOf = timeMap(c.spd, c.clipFrom, (c.clipTo || c.clipFrom + 30) - c.clipFrom);
    const finish = ok => { if (done) return; done = true; cancelAnimationFrame(raf); v.playbackRate = 1; resolve(ok && my === run); };
    const tick = () => {
      if (my !== run) return finish(false);
      const t = gOf(v.currentTime);   // 🐢 게임 상대 초(미리 느리게 찍은 구간이 있으면 표로 바꿈)
      if (!frozen) { rate = rateAt(t); const pr = playRate(rate / spdAt(c.spd, t + c.clipFrom)); if (Math.abs(pr - v.playbackRate) > 0.005) v.playbackRate = pr; }
      { const gv = frozen === 1 ? 0 : rate < 1 ? 0.03 : 0.6; v.volume += (gv - v.volume) * 0.25; }   // 🎵 슬로모션 땐 게임 소리를 확 줄임(느리고 낮아진 게임 소리가 이상한 음악처럼 들렸음) — BGM·효과음이 이끔 · v0.1.61: 0.15도 웅웅거려서(사장님 「후반 소리가 왜 이래」) 거의 끔(0.03)
      fxPaint(v, { zoom: c.directed ? 1 : zoomAt(t), punch: frozen || c.fight ? 0 : punchAt(ms, t), frozen });   // 🎨 연출 카메라로 찍은 영상은 확대 안 함(상대가 화면 밖으로 잘리지 않게) · ⚔️ 한타는 킬 펀치(번짐·색 갈라짐) 없음
      ms.forEach((m, i) => { if (!fired.has(i) && t >= m) { fired.add(i); onKill(i); } });
      if (!frozen) {   // 🎵 BGM 「터짐」을 정지 화면에 맞추고, 「느려지는 떨림」의 타격을 마지막 킬에 맞춤
        bgmRetarget(realBetween(rateAt, t, last + FREEZE_AFTER), rate === 1);
        if (!slowFired && t < last && realBetween(rateAt, t, last) <= SFX.slow.hit) { slowFired = true; playSfx('slow'); }
      }
      if (!frozen && t >= last + FREEZE_AFTER) {   // 마지막 킬 = 정지 화면
        frozen = 1; v.pause();
        if (c.fight) fightEnd(); else {
        playSfx('slam'); bgmDropNow(); burst();
        go(el('pg-flash'), [{ opacity: 0.32 }, { opacity: 0 }], { duration: 300, easing: 'ease-out' });
        v.animate([{ filter: 'none' }, { filter: 'saturate(1.5) contrast(1.15) brightness(1.08)' }], { duration: 200, fill: 'forwards' });
        const lab = c.label || MULTI[Math.min(ms.length, 5) - 1];
        el('pg-kb').className = 'pg-kb final';
        el('pg-kb').innerHTML = `<div class="pg-kbt final"><i class="en">${esc(enLabel(lab))}</i><div class="ko"><b>${esc(lab)}</b>${(c.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div></div>`;
        go(el('pg-kb').firstChild, [{ opacity: 0, transform: 'scale(1.6)', filter: 'blur(8px)' }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' }], { duration: 320, easing: 'cubic-bezier(.2,1.3,.4,1)' });
        go(el('pg-kb').querySelector('.en'), rgbIn('none'), { duration: 420 });
        }
        setTimeout(() => {
          if (my !== run) return;
          frozen = 2; rate = 0.5; v.playbackRate = 0.5;
          v.getAnimations().forEach(a => a.cancel());
          go(el('pg-kb').firstChild || document.createElement('i'), [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
          v.play().catch(() => {});
          outro(my, () => finish(true));
        }, 1500);
      }
      raf = requestAnimationFrame(tick);
    };
    // ⚔️ 한타 정지 화면(2026-12-02 사장님: 끝 효과가 고급스럽지 못함 · 톤앤매너) — 앱 디자인(짙은 남색 · 금색 가는 선)에 맞춘 가운데 띠
    //   띠가 가운데에서 양옆으로 열림 + 위아래 금색 선이 그어짐 → 왼쪽 큰 스코어(이긴 팀 숫자가 은은히 빛남) | 오른쪽 TEAMFIGHT·시각 / 금빛 영문 이름표(자간이 모이며) / 한글 띠·「n팀 승리」
    //   영상은 조금 어둡고 차분하게(채도 올림·빛살·고리·흰 섬광 없음)
    function fightEnd() {
      playSfx('slam'); bgmDropNow();
      v.animate([{ filter: 'none' }, { filter: 'brightness(0.6) saturate(0.85)' }], { duration: 380, fill: 'forwards' });
      const F = c.fight, lab = c.label || '한타', wt = F.win === 'teamA' ? '1팀' : F.win === 'teamB' ? '2팀' : '';
      el('pg-kb').className = 'pg-kb fend';
      el('pg-kb').innerHTML = `<div class="pg-fend ${F.win === 'teamA' ? 'wa' : 'wb'}"><i class="ln t"></i><i class="ln b"></i><div class="in"><div class="sc num"><b class="a">${F.sa || 0}</b><i></i><b class="b">${F.sb || 0}</b></div><div class="tx"><small>TEAMFIGHT · ${esc(mmss(c.t0))}</small><i class="en">${esc(enLabel(lab))}</i><div class="ko"><b>${esc(lab)}</b>${wt ? `<span>${wt} 승리</span>` : ''}</div></div></div></div>`;
      const E = el('pg-kb').firstChild, q = x => E.querySelector(x), EO = 'cubic-bezier(.2,.8,.2,1)';
      go(E, [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0% 0 0%)' }], { duration: 480, easing: EO });
      go(q('.ln.t'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 760, easing: EO });
      go(q('.ln.b'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 760, delay: 60, easing: EO, fill: 'backwards' });
      go(q('.sc'), [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 140, easing: EO, fill: 'backwards' });
      go(q('small'), [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 200, fill: 'backwards' });
      go(q('.en'), [{ opacity: 0, letterSpacing: '0.4em' }, { opacity: 1, letterSpacing: '0.08em' }], { duration: 760, delay: 120, easing: EO, fill: 'backwards' });
      go(q('.ko'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 420, easing: EO, fill: 'backwards' });
      go(q('.sc .' + (F.win === 'teamA' ? 'a' : 'b')), [{ textShadow: '0 0 0 rgba(0,0,0,0)' }, { textShadow: '0 0 26px var(--glow)' }, { textShadow: '0 0 12px var(--glow)' }], { duration: 900, delay: 320, fill: 'forwards' });
    }
    function onKill(i) {
      const k = (c.kills || [])[i];
      if (!c.fight) go(el('pg-flash'), [{ opacity: 0.16 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });   // 2026-11-01: 0.55 섬광 + 6px 흔들림은 과했음(사장님) → 은은한 빛만
      if (k && c.fight) {   // ⚔️ 한타 = 누가 누구를(양 팀) · 스코어 올림 · 흰 섬광 대신 킬 낸 팀 색이 가장자리에서 은은하게(2026-12-02 사장님: 킬 효과가 톤앤매너와 안 맞음)
        let kg = el('pg-kglow'); if (!kg) { kg = document.createElement('i'); kg.id = 'pg-kglow'; fx.insertBefore(kg, fx.firstChild); }
        kg.className = 'pg-kglow ' + (k.side === 'teamA' ? 'ka' : 'kb'); go(kg, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
        const row = document.createElement('div'); row.className = 'pg-fk ' + (k.side === 'teamA' ? 'ka' : 'kb');
        row.innerHTML = feedRow(k.kchampId, k.championId, '', false, k.kchamp, k.champ);
        el('pg-feed').appendChild(row); while (el('pg-feed').children.length > 5) el('pg-feed').firstChild.remove();
        go(row, [{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 220, easing: 'ease-out' });
        const sq = (c.fight.seq || [])[i], sc = el('pg-score');
        if (sq && sc) { const b = sc.querySelector(k.side === 'teamA' ? '.sa' : '.sb'); sc.querySelector('.sa').textContent = sq[1]; sc.querySelector('.sb').textContent = sq[2]; go(b, [{ transform: 'scale(1.7)', color: '#fff' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.2,1.4,.4,1)' }); }
      } else if (k) {
        const row = document.createElement('div'); row.className = 'pg-fk';
        row.innerHTML = feedRow(c.championId, k.championId, i ? MULTI[Math.min(i, 4)] : '', false, c.champ, k.champ);
        el('pg-feed').appendChild(row);
        go(row, [{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 220, easing: 'ease-out' });
      }
      const pip = el('pg-tag').querySelectorAll('.pg-pips i')[i];   // 이름표 킬 칸 채움
      if (pip) { pip.classList.add('on'); go(pip, [{ transform: 'skewX(-20deg) scaleY(2.4)' }, { transform: 'skewX(-20deg) scaleY(1)' }], { duration: 300 }); }
      if (i !== ms.length - 1) playSfx('hit');   // 중간 킬 「쾅」(마지막 킬은 「느려지는 떨림」의 타격 → 정지 화면 「쾅」)
      if (i !== ms.length - 1 && ms.length > 1 && !c.fight) {   // 중간 킬 = 「KILL」「DOUBLE KILL」… 은은하게(2026-11-01 사장님: 가운데 킬 자막에 시선이 가면 안 되고 게임 플레이가 느껴지게)
        //   화면 아래쪽 · 작고 반투명한 흰 글자가 살짝 떠올랐다 사라짐 · 한글 띠·상대 이름은 오른쪽 킬 피드에 있으니 뺌 · 색 갈라짐·닦아 들어옴 없음 · 마지막 킬(정지 화면)은 그대로 크게
        const ko = MULTI[Math.min(i, 4)];
        el('pg-kb').className = 'pg-kb soft';
        el('pg-kb').innerHTML = `<div class="pg-kbt soft"><i class="en">${esc(enLabel(ko))}</i></div>`;
        go(el('pg-kb').firstChild, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)', offset: 0.22 }, { opacity: 1, transform: 'translateY(-2px)', offset: 0.7 }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 1300, easing: 'ease-out' });
      }
    }
    v.preservesPitch = false;   // 슬로모션 때 소리도 낮고 무겁게
    v.volume = 0.6;             // 게임 소리는 BGM 밑으로
    v.src = clipPath;
    v.onended = () => finish(true);
    v.onerror = () => finish(false);
    v.play().then(() => { raf = requestAnimationFrame(tick); }).catch(() => { v.muted = true; v.play().then(() => { raf = requestAnimationFrame(tick); }).catch(() => finish(false)); });
  });
}
// 끝맺음(2026-11-01): 정지 화면이 풀린 뒤 0.5배로 1.1초 여운 → 0.5초 동안 어둡게 가라앉으며 멈추고 다음(숨은 영웅·끝 화면)으로
//   예전 = 정지 뒤 1배속으로 녹화 끝(마지막 킬 +3초)까지 재생 → 다들 걸어가는 장면이 2초 넘게 남았음
function outro(my, done) {
  setTimeout(() => {
    if (my !== run) return;
    const st = el('pg-stage'), v = el('pg-video'), v0 = v.volume, t0 = performance.now();
    const fade = () => { const k = Math.min(1, (performance.now() - t0) / 500); v.volume = v0 * (1 - k); if (k < 1 && my === run) requestAnimationFrame(fade); };
    fade();
    const a = st.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(0.35)' }], { duration: 500, easing: 'ease-in', fill: 'forwards' });
    a.onfinish = () => { if (my !== run) return; v.pause(); done(); };   // 멈춘 채 어둡게 = 끝 화면 배경(숨은 영웅이면 소개가 덮음)
  }, 1100);
}
function resetFx() {
  const fx = el('pg-fx'), v = el('pg-video');
  el('pg-stage').getAnimations().forEach(a => a.cancel());   // 끝맺음 페이드(fill) 되돌림
  fx.style.display = 'none';
  fx.querySelectorAll('*').forEach(n => n.getAnimations().forEach(a => a.cancel()));
  el('pg-feed').innerHTML = ''; el('pg-kb').innerHTML = ''; el('pg-burst').innerHTML = ''; el('pg-kb').className = 'pg-kb'; el('pg-meter').innerHTML = ''; el('pg-hits').innerHTML = ''; el('pg').classList.remove('hero');
  v.getAnimations().forEach(a => a.cancel()); v.style.transform = ''; v.playbackRate = 1; fxOff();
  el('pg-vwrap').getAnimations().forEach(a => a.cancel());
}

async function showCard(my) {   // 영상 없을 때: 킬 타임라인
  const c = card, box = el('pg-card'); resetFx();
  const t = c.kills && c.kills.length ? (c.t1 - c.t0 >= 1 ? `${mmss(c.t0)} – ${mmss(c.t1)} · ${Math.round(c.t1 - c.t0)}초 동안` : mmss(c.t0)) : mmss(c.t0);
  box.innerHTML = `<div class="pg-time num">${t}</div>`
    + `<div class="pg-killer">${av(c.championId)}<b>${esc(c.name)}</b></div>`
    + (c.kills && c.kills.length ? `<div class="pg-row">${c.kills.map(k => `<div class="pg-kill">${av(k.championId)}<span>${esc(k.victim)}</span><small class="num">${mmss(k.t)}</small></div>`).join('')}</div>` : '')
    + `<div class="pg-card-note">영상 없음 · 킬 기록으로 다시 그린 장면</div>`;
  box.classList.toggle('has-sp', !!c.splash); box.style.setProperty('--sp', c.splash ? `url("${c.splash}")` : 'none');   // 스킨 일러스트를 어둡게 깔아 줌
  box.style.display = '';
  const ks = [...box.querySelectorAll('.pg-kill')];
  ks.forEach((k, i) => go(k, [{ opacity: 0, transform: 'scale(1.6)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 260, delay: 400 + i * 380, easing: 'cubic-bezier(.3,1.4,.5,1)' }));
  const my2 = run;   // 🎵 킬 칸마다 「쾅」 · 마지막 칸 = 정지 「쾅」+BGM 터짐
  ks.forEach((_, i) => bgm.timers.push(setTimeout(() => { if (my2 !== run) return; if (i === ks.length - 1) { playSfx('slam'); bgmDropNow(); } else playSfx('hit'); }, 400 + i * 380)));
  if (!ks.length) bgm.timers.push(setTimeout(() => { if (my2 === run) { playSfx('slam'); bgmDropNow(); } }, 400));
  await sleep(400 + ks.length * 380 + 2600);
}

// 🏁 v0.1.312 끝 화면 주인공 기록 판 — K/D/A(크게) · 챔피언에게 준 피해(크게 + 이번 판 최고 대비 막대) · 킬 관여·팀 피해 비중(고리) · 숫자가 0부터 올라감
function peStats(st, chips) {
  const box = el('pe-stats'); if (!box) return;
  if (!st) { box.innerHTML = `<div class="pe-chips">${chips}</div>`; box.classList.add('in', 'fb'); return; }
  const N = v => Math.round(Number(v) || 0), kda = ((N(st.k) + N(st.a)) / Math.max(1, N(st.d))).toFixed(1), pct = v => Math.max(0, Math.min(100, Number(v) || 0)).toFixed(1);
  const ring = v => `<svg class="ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="bg" cx="22" cy="22" r="18"/><circle class="fg" cx="22" cy="22" r="18" pathLength="100" style="stroke-dasharray:${pct(v)} 100"/></svg>`;
  box.innerHTML = `<div class="ps ps-kda"><small>K / D / A</small><b class="num"><span class="cu">${N(st.k)}</span><i>/</i><span class="d cu">${N(st.d)}</span><i>/</i><span class="cu">${N(st.a)}</span></b><em>KDA <b class="num">${esc(kda)}</b></em></div>`
    + `<div class="ps ps-dmg"><small>챔피언에게 준 피해</small><b class="num cu">${N(st.dmg).toLocaleString('en-US')}</b><span class="mb"><i style="width:${st.dmax ? pct(Math.max(3, st.dmg / st.dmax * 100)) : 0}%"></i></span>${st.dmgRank === 1 ? '<em class="top">이번 판 1위</em>' : st.dmgRank && st.dmgRank <= 3 ? `<em>이번 판 ${N(st.dmgRank)}위</em>` : ''}</div>`
    + `<div class="ps ps-ring">${ring(st.kp)}<div><small>킬 관여</small><b class="num"><span class="cu">${N(st.kp)}</span>%</b></div></div>`
    + `<div class="ps ps-ring">${ring(st.share)}<div><small>팀 피해 비중</small><b class="num"><span class="cu">${N(st.share)}</span>%</b></div></div>`;
  box.classList.add('in');
  box.querySelectorAll('.cu').forEach((n, i) => {   // 숫자가 0부터 올라감(한 번)
    const to = Number(String(n.textContent).replace(/,/g, '')) || 0, t0 = performance.now() + 250 + i * 70, D = 900; if (!to) return;
    n.textContent = '0';
    const step = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / D)), e = 1 - Math.pow(1 - k, 3); n.textContent = Math.round(to * e).toLocaleString('en-US'); if (k < 1 && n.isConnected) requestAnimationFrame(step); }; requestAnimationFrame(step);
  });
}

function end(my) {
  if (my !== run) return;
  const c = card;
  setTeam(c.team);
  [...el('pg-card').children].forEach(n => { n.getAnimations().forEach(x => x.cancel()); go(n, [{ opacity: 0 }], { duration: 400, easing: 'ease-out' }); });   // 영상 없던 판 = 킬·지표 카드 글자는 걷고 일러스트 바탕만(끝 화면 카드와 안 겹치게)
  { const h = document.documentElement; h.classList.remove('cover'); if (!EXPORT) { h.classList.add('ended'); try { window.api.potgMode('end'); } catch (_) {} } }   // v0.1.311 정산 화면 가운데 칸으로
  // 🏁 v0.1.312 끝 화면(사장님: 너무 밋밋함) — 롤 클라 전체 · 왼쪽 = 주인공 크게(머리글·이름·이름표·태그·큰 수치 칸 · 킬 타임라인은 톤이 안 맞아 뺌(사장님)) · 오른쪽 = 숨은 영웅 카드·예측·큰 버튼 3개(닫기 = 자동 닫힘 막대)
  //   배경 = 끝맺음에서 어둡게 멈춘 장면 + 주인공 스킨 일러스트(오른쪽) · 나타날 때 = 차례로 들어옴(한 번)
  const pe = el('pg-end'), team = c.normal ? '' : c.team === 'teamA' ? '1팀' : c.team === 'teamB' ? '2팀' : '';
  const day = String((c.clip && c.clip.day) || (c.normal && c.normal.day) || c.day || ''), dd = /^\d{4}-(\d\d)-(\d\d)$/.exec(day);
  const meta = [c.normal ? c.normal.queue : null, c.normal && c.normal.win != null ? (c.normal.win ? '승리' : '패배') : null, dd ? `${+dd[1]}/${+dd[2]}` : null].filter(Boolean);
  const ks = (c.kills || []).slice().sort((x, y) => x.t - y.t), lab = c.label || '';
  const dur = ks.length > 1 ? ks[ks.length - 1].t - ks[0].t : 0;
  const chips = [`<span><em>시각</em><b class="num">${mmss(c.t0)}</b></span>`, ks.length ? `<span><em>처치</em><b class="num">${ks.length}</b></span>` : '', dur >= 1 ? `<span><em>걸린 시간</em><b class="num">${Math.round(dur)}초</b></span>` : ''].join('');
  el('pg-sum').innerHTML = `<div class="pe-main">
      <div class="pe-eb"><i></i>PLAY OF THE GAME${meta.length ? `<span>${meta.map(esc).join(' · ')}</span>` : ''}</div>
      <div class="pe-who">${av(c.championId)}<div><b class="pe-name">${esc(c.name)}</b><span>${[c.champ, team].filter(Boolean).map(esc).join(' · ')}</span></div></div>
      <div class="pe-lab"><i class="en">${esc(enLabel(lab))}</i><div class="ko">${lab ? `<b>${esc(lab)}</b>` : ''}${(c.tags || []).map(t => `<span>${esc(t)}</span>`).join('')}</div></div>
      <div class="pe-stats" id="pe-stats"></div>
    </div>`;
  { // 🏁 주인공의 그 판 기록(경기 기록에서) — 못 받으면 예전 칩(시각·처치·걸린 시간)
    const gid = String(c.gameId || (c.clip && c.clip.gameId) || '');
    Promise.resolve(EXPORT ? null : window.api.potgStats && window.api.potgStats({ day, gameId: gid, normal: !!c.normal, name: c.name, championId: c.championId })).catch(() => null)
      .then(st => { if (my === run) peStats(st, chips); });
  }
  { // 숨은 영웅 카드 · 예측
    const h = c.hero;
    el('pe-hero').innerHTML = (h ? `<div class="pe-hc"><i class="sp"></i><small>UNSUNG HERO · 숨은 영웅</small><div class="pe-hw">${av(h.championId)}<div><b>${esc(h.name)}</b><span>${[h.champ, h.label].filter(Boolean).map(esc).join(' · ')}${h.peak != null ? ` · <em class="num">${mmss(h.peak)}</em>` : ''}</span></div></div></div>` : '')
      + (c.guess && c.guess.n ? `<div class="pg-guess"><span class="hs">예측</span> ${c.guess.right.length ? `맞힌 사람 <b>${c.guess.right.map(esc).join(', ')}</b>` : '아무도 못 맞혔습니다'} · ${c.guess.right.length}/${Number(c.guess.n) || 0}명</div>` : '');
    const sp = el('pe-hero').querySelector('.sp'); if (sp) sp.style.setProperty('--sp', h && h.splash ? `url("${h.splash}")` : 'none');
  }
  pe.style.setProperty('--sp', c.splash ? `url("${c.splash}")` : 'none');
  pe.classList.toggle('auto', !touched && !EXPORT); el('pe-auto').textContent = !touched ? '15초 뒤 자동으로 닫힘' : '자동 닫힘 멈춤';
  pe.classList.remove('show'); void pe.offsetWidth; pe.classList.add('show');   // 나타나는 효과(CSS · 한 번)
  setTimeout(() => { const n = pe.querySelector('.pe-lab .en'); if (n && my === run) go(n, rgbIn('translateX(-24px)'), { duration: 520, easing: 'cubic-bezier(.15,.9,.3,1)' }); }, 380);
  el('pg-save').style.display = EXPORT ? 'none' : '';   // 💾 v0.1.251 영상 저장 = 오른쪽 창 「기록」에서(진행 막대)
  el('pg-end').style.display = '';
  bgm.timers.push(setTimeout(() => bgmEnd(2500), 2500));   // 터진 뒤 조금 더 들려주고 서서히
  if (!touched) idleTimer = setTimeout(() => window.api.potgClose(), 15000);   // 아무도 안 누르면 15초 뒤 닫힘
}

document.addEventListener('pointerdown', () => { touched = true; clearTimeout(idleTimer); const pe = el('pg-end'); if (pe.classList.contains('auto')) { pe.classList.remove('auto'); el('pe-auto').textContent = '자동 닫힘 멈춤'; } });
el('pg-x').onclick = el('pg-close').onclick = () => { bgmStop(); window.api.potgClose(); };
el('pg-again').onclick = () => play();
// 💾 v0.1.251 영상 저장 = 오른쪽 창 「기록」 탭에서(사장님: 기록에서 저장하게 안내 · 진행 막대) — 이 버튼은 기록 탭의 그 판을 열고 「영상 저장」을 밝혀 줌
el('pg-save').onclick = () => {
  const c = card || {}, day = (c.clip && c.clip.day) || (c.normal && c.normal.day) || c.day || '';
  window.api.potgToRecord({ day, gameId: String(c.gameId || (c.clip && c.clip.gameId) || '') });
  el('pg-msg').textContent = '오른쪽 창 「기록」에서 「영상 저장」을 누르면 진행 막대와 함께 받아집니다';
};
// 내보내기 창(main이 executeJavaScript로 부름 · 사용자 동작으로 쳐 줌) — 자기 화면+소리를 탭 녹화(main setDisplayMediaRequestHandler가 이 창만 허락)
//   팟지 = 소개 → 영상(킬 자막·슬로·정지·끝맺음) 또는 킬 카드 · 숨은 영웅 = 짧은 소개 → 영상 또는 지표 카드 · 끝 화면·버튼은 안 담음
window.__exportGo = async ({ card: c }) => {   // v0.1.251: 화면에 띄울 때와 같은 runShow(팟지 → 숨은 영웅 · 음악 이어짐) · 진행은 1초마다 main으로
  card = c; touched = true; setTeam(c.team); bgmPick(c);
  mixIn(bgm.a); mixIn(el('pg-video'));   // 🔊 v0.1.252 음악·게임 소리도 저장용 믹서로
  clipPath = null; heroPath = null;
  clipP = c.clip ? window.api.potgClip(c.clip).then(r => (clipPath = r && r.url)).catch(() => null) : Promise.resolve(null);
  heroP = c.hero && c.hero.clip ? window.api.potgClip(c.hero.clip).then(r => (heroPath = r && r.url)).catch(() => null) : Promise.resolve(null);
  await Promise.all([clipP, heroP]);   // 녹화 전에 영상 둘 다 받아 둠(화면에선 소개 동안 받음 = 저장본엔 「영상 받는 중」이 안 끼게)
  { // 소개에 쓰는 스킨 일러스트·챔피언 얼굴을 녹화 전에 미리 받아 둠(안 하면 영상 첫 1초가 빈 소개 화면)
    const pre = u => new Promise(r => { if (!u) return r(); const i = new Image(); i.onload = i.onerror = () => r(); i.src = u; setTimeout(r, 5000); });
    await Promise.all([c, c.hero].filter(Boolean).flatMap(w => [pre(w.splash), pre(w.championId ? champUrl(w.championId) : null)])
      .concat(c.fight && c.fight.teams ? [...(c.fight.teams.teamA || []), ...(c.fight.teams.teamB || [])].flatMap(p => [pre(portraitUrl(p.championId)), pre(champUrl(p.championId))]) : []));   // ⚔️ 한타 소개 초상
  }
  await sleep(400);   // 글꼴·그림 자리 잡기
  let s;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60, width: 1280, height: 720 }, audio: false }); }
  catch (e) { return { ok: false, err: '녹화 시작 실패 ' + (e && e.name || '') }; }
  const MT = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  const st = new MediaStream([...s.getVideoTracks(), ...(_mix ? _mix.dest.stream.getAudioTracks() : [])]);   // 🔊 v0.1.252 화면 = 창 녹화 · 소리 = 저장용 믹서 출력
  const rec = new MediaRecorder(st, { mimeType: MT, videoBitsPerSecond: 4e6, audioBitsPerSecond: 192e3 }), ch = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); };
  rec.start(500);
  await sleep(250);
  const my = ++run, t0 = performance.now();
  const tick = setInterval(() => { try { window.api.potgExportTick((performance.now() - t0) / 1000); } catch (_) {} }, 1000);
  const guard = sleep(240000);   // 아무리 길어도 4분
  const job = (async () => { await runShow(my, c); await sleep(c.fight && !c.hero ? 0 : 2500); })();   // ⚔️ 한타 = 결과 카드가 마지막 장면(바로 음악을 줄이며 끝냄)   // 끝 장면 = 화면에서 끝 화면이 뜬 뒤 음악이 2.5초 더 들리는 것과 같게
  await Promise.race([job, guard]);
  clearInterval(tick);
  run++; bgmEnd(1200); if (c.fight && !c.hero) go(el('pg'), [{ opacity: 1 }, { opacity: 0 }], { duration: 1200, fill: 'forwards' });   // ⚔️ 결과 카드째 검게 사라짐 await sleep(1250);
  rec.stop(); await new Promise(r => { rec.onstop = r; }); s.getTracks().forEach(t => t.stop());
  const buf = await new Blob(ch, { type: MT.split(';')[0] }).arrayBuffer();
  return { ok: buf.byteLength > 10000, mime: MT.split(';')[0], data: buf, err: buf.byteLength > 10000 ? null : '녹화된 내용이 없음', mix: (_mix ? _mix.ac.state + ' ' + _mixN : 'none') + (_mixErr ? ' ERR ' + _mixErr : '') };
};
