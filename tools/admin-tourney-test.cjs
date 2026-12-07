// 🏆 운영 보드 「대회」 탭 시험(v0.1.291) — 서버·구글 로그인 없이 · 실제 docs/admin/index.html을 화면 밖 창에 띄워 버튼을 눌러 봄
//   사용(리포 루트 · ELECTRON_RUN_AS_NODE 끄고): ./node_modules/electron/dist/electron.exe tools/admin-tourney-test.cjs [캡처 폴더]
//   방법 = 페이지의 Firebase 가져오기 두 줄을 가짜 로그인으로 바꾸고 fetch를 메모리 DB(window.__db)로 돌림 → 대회 만들기 → 팀 4개 → 선수 → 대진 → 시작 → 결과 넣기 → 승자 정하기
const { app, BrowserWindow } = require('electron');
const cmOf = (e, lv, msg, line, src) => e && typeof e.message === 'string' ? { lv: ({ info: 1, warning: 2, error: 3 })[e.level] || 0, msg: e.message, line: e.lineNumber, src: e.sourceId } : { lv, msg, line, src };   // Electron 35+ = 이벤트 객체(47에서 옛 인자 없어짐)
const fs = require('fs'), path = require('path'), os = require('os');
const outDir = process.argv.slice(2).find(a => !a.endsWith('.cjs') && !a.startsWith('-')) || null;
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, bad = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { bad++; console.log('✗', name, extra === undefined ? '' : JSON.stringify(extra)); } };
app.whenReady().then(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-admin-')), src = path.join(__dirname, '..', 'docs', 'admin');
  // 2026-11-28: 보드 스크립트 = admin.js(모듈 파일) · 페이지에 CSP가 있어 시험용 인라인 스크립트가 막힘 → 시험 사본에선 CSP 줄을 빼고 씀(CSP 자체는 tools/admin-csp-test.cjs)
  let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\r?\n?/, '');
  let ajs = fs.readFileSync(path.join(src, 'admin.js'), 'utf8');
  const imp = /import \{[^}]*\} from 'https:\/\/www\.gstatic\.com\/firebasejs\/[^']+';\r?\n/g;
  if ((ajs.match(imp) || []).length !== 2) { console.log('✗ Firebase 가져오기 줄을 못 찾음'); app.exit(1); return; }
  ajs = ajs.replace(imp, '');
  ajs = `const FAKE = { currentUser: { uid: 'adm1', displayName: '시험 운영자', getIdToken: async () => 'tok' }, authStateReady: async () => {} };
const initializeApp = () => ({}), getAuth = () => FAKE, GoogleAuthProvider = function () {}, signInWithPopup = async () => {}, signOut = async () => {}, onAuthStateChanged = (a, cb) => setTimeout(() => cb(a.currentUser), 0);
` + ajs + `
window.__tmset = (rid, r, L) => { S.tmr[rid] = r; S.tml[rid] = L; renderTourDetail(); };
window.__tnDcCfg = () => JSON.stringify([tnDcId(), tnDcCfg() && tnDcCfg().g]);
window.__comms = c => { COMMS = c; }; window.__lvDots = () => lvDots();
window.__lvt = (rl, cells) => { const o = S.roomList; S.roomList = Object.assign({}, S.roomList, rl); LVS.ok = true; LVS.cells = cells; LVS.srv = '_base'; try { return lvMergePres(); } finally { LVS.ok = false; LVS.cells = {}; S.roomList = o; } };
`;
  const acc = {}; const NM = ['가람', '나래', '다온', '라온', '마루', '바다', '사랑', '아라', '자람', '차오름', '카이', '타래', '파랑', '하늘', '동의안함'];
  NM.forEach((n, i) => { acc['p' + i] = Object.assign({ name: n, tag: 'KR1', lastSeen: Date.now() - i * 60000 }, n === '동의안함' ? {} : { pub: 1 }); });
  const APOS = { p0: 'MIDDLE', p1: 'TOP JUNGLE', p2: 'JUNGLE UTILITY', p10: 'UTILITY BOTTOM' };   // 🧭 2026-12-07 본인이 앱에서 고른 주·부 포지션(accounts pos)
  for (const [k, v] of Object.entries(APOS)) acc[k].pos = v;
  const boot = `window.__db = ${JSON.stringify({ today: { admins: { adm1: { name: '시험', owner: true } }, accounts: acc, ratings: { p1: { at: Date.now() - 3600e3, solo: { tier: 'PLATINUM', div: 'II', lp: 50, q: 'solo', ht: 'EMERALD', hd: 'IV' } }, p10: { at: Date.now(), solo: { tier: 'EMERALD', div: 'I', lp: 10, q: 'flex' } } } } })}; window.__prompts = []; window.__toasts = [];
    window.confirm = () => true; window.prompt = () => window.__prompts.length ? window.__prompts.shift() : null;
    (function () { const seg = u => decodeURIComponent(new URL(u).pathname).replace(/\\.json$/, '').split('/').filter(Boolean);
      const at = (p, mk) => { let o = window.__db; for (const k of p) { if (o[k] == null || typeof o[k] !== 'object') { if (!mk) return undefined; o[k] = {}; } o = o[k]; } return o; };
      const set = (p, v) => { if (!p.length) return; const par = at(p.slice(0, -1), v !== null); if (!par) return; if (v === null || v === undefined) delete par[p[p.length - 1]]; else par[p[p.length - 1]] = JSON.parse(JSON.stringify(v)); };
      const get = p => { let o = window.__db; for (const k of p) { if (o == null || typeof o !== 'object') return null; o = o[k]; } return o === undefined ? null : o; };
      window.fetch = async (url, opt) => { opt = opt || {}; const m = (opt.method || 'GET').toUpperCase(), p = seg(url), body = opt.body ? JSON.parse(opt.body) : undefined; let res = null;
        if (m === 'GET') { res = get(p); if (/shallow=true/.test(url) && res && typeof res === 'object') res = Object.fromEntries(Object.keys(res).map(k => [k, true])); }
        else if (m === 'PUT') { set(p, body); res = body; }
        else if (m === 'PATCH') { for (const [k, v] of Object.entries(body || {})) set(p.concat(k.split('/')), v); res = body; }
        else if (m === 'DELETE') { set(p, null); }
        else if (m === 'POST') { const k = 'k' + Date.now() + Math.random().toString(36).slice(2, 6); set(p.concat(k), body); res = { name: k }; }
        return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(res === undefined ? null : res)) }; }; })();`;
  html = html.replace(/<script src="tourney\.js[^"]*"><\/script>/, `<script>${boot}</script>\n<script src="tourney.js"></script>`);   // ?v= 버전이 붙어도
  fs.writeFileSync(path.join(dir, 'index.html'), html); fs.writeFileSync(path.join(dir, 'admin.js'), ajs); fs.copyFileSync(path.join(src, 'tourney.js'), path.join(dir, 'tourney.js'));
  const win = new BrowserWindow({ width: 1180, height: 1500, show: false, webPreferences: { offscreen: true } });
  const errs = []; win.webContents.on('console-message', (...a) => { const { lv, msg } = cmOf(...a); if (lv >= 3) errs.push(msg); });
  await win.loadFile(path.join(dir, 'index.html')); await sleep(1500);
  const js = code => win.webContents.executeJavaScript(`(async () => { ${code} })()`).catch(e => { console.log('⚠️ 실행 오류', e.message, '←', code.slice(0, 140)); bad++; return null; });
  const db = p => js(`return JSON.parse(JSON.stringify((function(){let o=window.__db;for(const k of ${JSON.stringify(p)}.split('/')){if(o==null)return null;o=o[k];}return o===undefined?null:o;})()))`);
  const shot = async n => { if (!outDir) return; fs.mkdirSync(outDir, { recursive: true }); await sleep(250); fs.writeFileSync(path.join(outDir, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
  const toast = () => js(`return document.getElementById('toast').textContent`);
  await js(`document.querySelector('nav.tabs button[data-t="tour"]').click()`); await sleep(300);
  check('대회 탭이 열림', await js(`return !document.querySelector('section[data-p="tour"]').classList.contains('hide')`));
  // 이름 검사
  await js(`document.getElementById('tn-name').value = 'LCK 멸망전'; document.getElementById('tn-go').click()`); await sleep(300);
  check('공식 대회 이름 거절', Object.keys((await db('today/tourneys')) || {}).length === 0, await toast());
  await js(`document.getElementById('tn-name').value = '가을 멸망전'; document.getElementById('tn-bof').value = '5'; document.getElementById('tn-go').click()`); await sleep(600);
  let T = await db('today/tourneys'); const tid = Object.keys(T || {})[0];
  check('대회 만들기', tid && T[tid].name === '가을 멸망전' && T[tid].fmt === 'se' && T[tid].bo === 3 && T[tid].boF === 5 && T[tid].st === 'draft', T);
  await shot('1-new');
  // 🧭 2026-12-04 만들기 = 단계별(1 참가자 → 「다음」 → 2 팀) · 아래 막대 버튼
  check('🧭 새 대회 = 1단계 + 아래 막대(이전·취소·다음)', await js(`return !!document.querySelector('.wz-bar [data-wz="next"]') && !!document.querySelector('.wz-bar .wz-x') && document.querySelector('.tn-step.on')?.dataset.tv === 'pts'`));
  await js(`document.querySelector('.wz-bar [data-wz="next"]').click()`); await sleep(400);
  check('🧭 다음 → 팀 등록', await js(`return document.querySelector('.tn-step.on')?.dataset.tv === 'teams' && !!document.getElementById('tn-tname')`));
  // 팀 4개
  for (const [n, g] of [['불꽃', 'FIR'], ['번개', 'BLT'], ['바람', 'WND'], ['파도', 'WAV']]) { await js(`document.getElementById('tn-tname').value = ${JSON.stringify(n)}; document.getElementById('tn-ttag').value = ${JSON.stringify(g)}; document.querySelector('[data-ta="tadd"]').click()`); await sleep(450); }
  T = await db('today/tourneys/' + tid); const teamIds = Object.entries(T.teams || {}).sort((a, b) => a[1].seed - b[1].seed).map(x => x[0]);
  check('팀 4개 · 시드 1~4', teamIds.length === 4 && teamIds.map(k => T.teams[k].seed).join() === '1,2,3,4', T.teams);
  // 선수: 첫 팀에 3명(첫 사람 = 팀장) + 후보 1 · 동의 안 한 사람 거절 · 다른 팀 중복 거절
  const view = async v => { await js(`document.querySelector('[data-tv="${v}"]').click()`); await sleep(250); };   // v0.1.292 「팀」/「대진」 화면
  const pick = async mid => { await js(`document.querySelector('[data-bm="${mid}"]').click()`); await sleep(250); };   // 대진표에서 경기 고르기
  // 🧲 2026-12-02 끌어 놓기 = 실제 pointer 이벤트(누름 → 움직임 → 뗌)로 명단 칩을 팀 칸에 · 다른 팀으로 · 명단으로
  const drag = async (p, k, zone) => { const r = await js(`const c = document.querySelector('[data-drag="${p}"]'), z = document.querySelector(${JSON.stringify(!k ? '[data-zone="pool"]' : /^lane:/.test(zone) ? `[data-zone="lane"][data-pos="${zone.slice(5)}"][data-k="${k}"]` : `[data-zone="${zone}"][data-k="${k}"]`)});
      if (!c || !z) return 'no ' + (!c ? 'chip' : 'zone');
      const a = c.getBoundingClientRect(), b = z.getBoundingClientRect(), x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + Math.min(b.width - 6, 60), y1 = b.top + b.height / 2;
      const ev = (t, x, y, el) => (el || document).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, isPrimary: true }));
      ev('pointerdown', x0, y0, c); for (let i = 1; i <= 6; i++) ev('pointermove', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6); ev('pointerup', x1, y1); return 'ok';`);
    await sleep(450); return r; };
  const tap = async sel => { await js(`const e = document.querySelector(${JSON.stringify(sel)}); const b = e.getBoundingClientRect(), x = b.left + 8, y = b.top + b.height / 2;
      const ev = t => e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 2, isPrimary: true }));
      ev('pointerdown'); ev('pointerup'); e.click();`); await sleep(200); };
  check('명단에 동의한 사람 14명', (await js(`return document.querySelectorAll('#tn-plist [data-drag]').length`)) === 14, await js(`return document.getElementById('tn-pn').textContent`));
  check('동의 안 한 사람 = 흐리게 · 끌 수 없음', await js(`const c = [...document.querySelectorAll('#tn-plist .tn-chip')].find(x => x.textContent.includes('동의안함')); return !!c && c.classList.contains('off') && !c.dataset.drag`));
  check('협곡 대회 = 팀마다 라인 칸 5개', await js(`return document.querySelectorAll('.tn-zone.lane[data-k="${teamIds[0]}"]').length === 5 && !document.querySelector('.tn-zone.cap')`));
  check('끌어 놓기 p0 → 1팀 탑', (await drag('p0', teamIds[0], 'lane:TOP')) === 'ok');
  await drag('p1', teamIds[0], 'lane:JUNGLE'); await drag('p2', teamIds[0], 'lane:MIDDLE'); await drag('p3', teamIds[0], 'sub');
  await drag('p4', teamIds[1], 'lane:TOP'); await drag('p5', teamIds[1], 'lane:JUNGLE');
  T = await db('today/tourneys/' + tid);
  { const M = T.teams[teamIds[0]].mem; check('선수 등록 · 라인 저장', Object.keys(M).length === 4 && M.p0.r === 'cap' && M.p0.pos === 'TOP' && M.p1.pos === 'JUNGLE' && M.p2.pos === 'MIDDLE' && M.p3.r === 'sub' && M.p1.n === '나래' && Object.keys(T.teams[teamIds[1]].mem).length === 2, M); }
  check('팀에 넣은 사람은 명단에서 빠짐', (await js(`return document.querySelectorAll('#tn-plist [data-drag]').length`)) === 8);
  check('라인 칸에 이름', await js(`return /나래/.test(document.querySelector('.tn-zone.lane[data-pos="JUNGLE"][data-k="${teamIds[0]}"]').textContent)`));
  await js(`document.querySelector('[data-tdv="dense"]').click()`); await sleep(300);   // 🗜️ 2026-12-08 팀이 많을 때 「간단히」(칸은 그대로 · 크기만)
  check('🗜️ 팀 등록 「간단히」 = 라인 칸 그대로', await js(`return !!document.querySelector('.tn-grid.dense') && document.querySelectorAll('.tn-zone.lane[data-k="${teamIds[0]}"]').length === 5 && /나래/.test(document.querySelector('.tn-zone.lane[data-pos="JUNGLE"][data-k="${teamIds[0]}"]').textContent)`));
  await js(`document.querySelector('[data-tdv="full"]').click(); localStorage.removeItem('tn-tdv')`); await sleep(300);
  // 팀장 = 왕관(나래) → 가람은 선수로
  await js(`document.querySelector('[data-ta="mcap"][data-p="p1"]').click()`); await sleep(450);
  T = await db('today/tourneys/' + tid); check('왕관 = 팀장은 한 명', T.teams[teamIds[0]].mem.p1.r === 'cap' && T.teams[teamIds[0]].mem.p0.r === '', T.teams[teamIds[0]].mem);
  // 같은 팀 라인 맞바꾸기: 미드(p2)를 탑(p0) 칸에
  await drag('p2', teamIds[0], 'lane:TOP');
  T = await db('today/tourneys/' + tid); check('같은 팀 = 라인 맞바꿈', T.teams[teamIds[0]].mem.p2.pos === 'TOP' && T.teams[teamIds[0]].mem.p0.pos === 'MIDDLE', T.teams[teamIds[0]].mem);
  // 다른 팀으로 옮기기 = 한 번에(빼기·넣기)
  await drag('p5', teamIds[2], 'lane:TOP');
  T = await db('today/tourneys/' + tid); check('다른 팀으로 옮김(첫 선수 = 팀장)', !T.teams[teamIds[1]].mem.p5 && T.teams[teamIds[2]].mem.p5 && T.teams[teamIds[2]].mem.p5.r === 'cap' && T.teams[teamIds[2]].mem.p5.pos === 'TOP', [T.teams[teamIds[1]].mem, T.teams[teamIds[2]].mem]);
  // 명단으로 = 빼기
  await drag('p5', null, 'pool');
  T = await db('today/tourneys/' + tid); check('명단으로 끌면 팀에서 빠짐', !(T.teams[teamIds[2]].mem || {}).p5, T.teams[teamIds[2]].mem);
  // 누르고 칸 누르기(휴대폰) = 바다 → 2팀 미드
  await tap('#tn-plist [data-drag="p5"]'); check('누르면 골라짐', await js(`return document.body.classList.contains('tn-picking') && !!document.querySelector('#tn-plist .tn-chip.picked')`));
  await js(`document.querySelector('[data-zone="lane"][data-pos="MIDDLE"][data-k="${teamIds[1]}"]').click()`); await sleep(450);
  T = await db('today/tourneys/' + tid); check('누르고 칸 누르기로 넣기', T.teams[teamIds[1]].mem.p5 && T.teams[teamIds[1]].mem.p5.r === '' && T.teams[teamIds[1]].mem.p5.pos === 'MIDDLE', T.teams[teamIds[1]].mem);
  // 다섯 라인이 차면 준비 완료 · 찬 칸에 명단 사람 = 바꿈(원래 사람은 명단으로)
  await drag('p6', teamIds[0], 'lane:BOTTOM'); await drag('p7', teamIds[0], 'lane:UTILITY');
  check('5명이 차면 준비 완료', await js(`return document.querySelectorAll('.tn-team.ready').length === 1 && !!document.querySelector('.tn-team.ready .tag.ok')`));
  await drag('p8', teamIds[0], 'lane:TOP');
  T = await db('today/tourneys/' + tid); check('찬 라인에 명단 사람 = 바꿈 · 원래 사람은 명단으로', T.teams[teamIds[0]].mem.p8 && T.teams[teamIds[0]].mem.p8.pos === 'TOP' && !T.teams[teamIds[0]].mem.p2 && Object.keys(T.teams[teamIds[0]].mem).length === 6, T.teams[teamIds[0]].mem);
  await drag('p2', teamIds[0], 'lane:TOP');
  T = await db('today/tourneys/' + tid); check('되돌리기', T.teams[teamIds[0]].mem.p2 && T.teams[teamIds[0]].mem.p2.pos === 'TOP' && !T.teams[teamIds[0]].mem.p8, T.teams[teamIds[0]].mem);
  // 다른 팀 사람끼리 = 트레이드(팀장 자리는 그 팀에 남음)
  await drag('p4', teamIds[0], 'lane:TOP');
  T = await db('today/tourneys/' + tid); check('다른 팀끼리 맞바꿈', T.teams[teamIds[0]].mem.p4 && T.teams[teamIds[0]].mem.p4.pos === 'TOP' && T.teams[teamIds[0]].mem.p4.r === '' && T.teams[teamIds[1]].mem.p2 && T.teams[teamIds[1]].mem.p2.pos === 'TOP' && T.teams[teamIds[1]].mem.p2.r === 'cap' && !T.teams[teamIds[0]].mem.p2, [T.teams[teamIds[0]].mem, T.teams[teamIds[1]].mem]);
  await drag('p2', teamIds[0], 'lane:TOP');
  T = await db('today/tourneys/' + tid); check('트레이드 되돌리기', T.teams[teamIds[0]].mem.p2 && T.teams[teamIds[1]].mem.p4 && T.teams[teamIds[1]].mem.p4.r === 'cap', [T.teams[teamIds[0]].mem, T.teams[teamIds[1]].mem]);
  await drag('p9', teamIds[0], 'sub'); await drag('p10', teamIds[0], 'sub'); check('후보 2명 넘으면 거절', /후보는 2명까지/.test(await toast()), await toast());
  for (const p of ['p6', 'p7', 'p8', 'p9']) await drag(p, null, 'pool');
  T = await db('today/tourneys/' + tid); check('정리 = 1팀 4명 · 2팀 2명', Object.keys(T.teams[teamIds[0]].mem).length === 4 && Object.keys(T.teams[teamIds[1]].mem).length === 2, [T.teams[teamIds[0]].mem, T.teams[teamIds[1]].mem]);
  check('검색', await js(`const q = document.getElementById('tn-q'); q.value = '하늘'; q.dispatchEvent(new Event('input')); return document.querySelectorAll('#tn-plist [data-drag]').length === 1`));
  await js(`const q = document.getElementById('tn-q'); q.value = ''; q.dispatchEvent(new Event('input'))`);
  // 🎨 팀 색(v0.1.337 팀 로고는 뺌)
  check('꾸미기 칸은 평소엔 닫힘', !(await js(`return !!document.querySelector('.tn-look')`)));
  await js(`document.querySelector('[data-ta="look"][data-k="${teamIds[0]}"]').click()`); await sleep(200);
  check('팀 문장을 누르면 꾸미기 칸', await js(`return document.querySelectorAll('.tn-look').length === 1`));
  await js(`document.querySelector('[data-ta="thue"][data-k="${teamIds[0]}"][data-v="48"]').click()`); await sleep(450);
  check('팀 색 = teams/{팀}/hue', (await db('today/tourneys/' + tid + '/teams/' + teamIds[0] + '/hue')) === 48);
  check('고른 색 표시', await js(`return !!document.querySelector('[data-ta="thue"][data-k="${teamIds[0]}"][data-v="48"].on')`));
  check('로고 칸 없음(뺌)', !(await js(`return !!document.querySelector('input[data-logo]')`)));
  // ⚖️ 2026-12-02 참가자·점수 → 팀 카드 점수 → 자동 배치 → 확정
  await view('pts');
  check('참가자·점수 화면', await js(`return !!document.querySelector('.tn-pcfg') && /참가자를 더하면/.test(document.getElementById('tn-detail').textContent)`));
  await js(`document.querySelector('[data-ta="pteams"]').click()`); await sleep(450);
  { const P = (await db('today/tourneys/' + tid + '/pts')) || {}, T2 = await db('today/tourneys/' + tid), inT = Object.values(T2.teams).reduce((s, tm) => s + Object.keys(tm.mem || {}).length, 0);
    check('팀에 넣은 사람 모두 참가자로', Object.keys(P).length === inT && inT > 0, [Object.keys(P).length, inT]);
    const bad = Object.entries(P).filter(([k, q]) => { const [a, b] = String(APOS[k] || '').split(' '); return (q.p1 || '') !== (a || '') || (q.p2 || '') !== (b || ''); });
    check('🧭 팀에서 참가자로 = 본인이 고른 주·부 포지션 · 안 고른 사람은 빈칸(기록으로 짐작 안 함)', !bad.length && Object.keys(P).some(k => APOS[k]), bad); }
  { const q = await db('today/tourneys/' + tid + '/pts/p1'); check('🏆 참가자로 더하면 앱 랭크(현재·최고)로 채움', q && q.t === 'PLATINUM' && q.d === 2 && q.lp === 50 && q.ht === 'EMERALD' && q.hd === 4 && q.src === 'app' && q.sa > 0, q); }
  check('🏆 출처 표시(앱 확인 · 랭크 미확인)', await js(`return !!document.querySelector('.tn-pt small.src.app') && !!document.querySelector('.tn-pt small.src.no')`));
  const setF = async (k, f, v) => { await js(`const e = document.querySelector('[data-pf="${f}"][data-k="${k}"]'); e.value = ${JSON.stringify(String(v))}; e.dispatchEvent(new Event('change'));`); await sleep(400); };
  await setF('p0', 't', 'GOLD'); await setF('p0', 'd', '2'); await setF('p0', 'p1', 'MIDDLE');
  { const p = await db('today/tourneys/' + tid + '/pts/p0'); check('티어·포지션 저장', p && p.t === 'GOLD' && p.d === 2 && p.p1 === 'MIDDLE', p); }
  check('대회 점수 표시(골드2 미드 = 50 × 1.06 = 53)', /53/.test(await js(`return [...document.querySelectorAll('.tn-pt tr')].find(r => /가람/.test(r.textContent)).querySelector('td.pv').textContent`)));
  await setF('p0', 'ht', 'PLATINUM');
  check('최고 티어 반영(현재 50 · 최고 플래4 54 → 52 × 1.06 = 55.1)', /55\.1/.test(await js(`return [...document.querySelectorAll('.tn-pt tr')].find(r => /가람/.test(r.textContent)).querySelector('td.pv').textContent`)));
  await js(`const e = document.querySelector('[data-pw="JUNGLE"]'); e.value = '1.1'; e.dispatchEvent(new Event('change'))`); await sleep(400);
  check('포지션 가중치 저장', (await db('today/tourneys/' + tid + '/pcfg/w/JUNGLE')) === 1.1);
  for (const [k, t2, pos] of [['p1', 'PLATINUM', 'TOP'], ['p2', 'SILVER', 'JUNGLE'], ['p4', 'EMERALD', 'BOTTOM'], ['p6', 'GOLD', 'UTILITY'], ['p7', 'DIAMOND', 'MIDDLE']]) { if (await js(`return !!document.querySelector('[data-pf="t"][data-k="${k}"]')`)) { await setF(k, 't', t2); await setF(k, 'p1', pos); } }
  { const q = await db('today/tourneys/' + tid + '/pts/p1'); check('🏆 직접 고치면 src admin', q && q.src === 'admin', q); }
  await js(`const q = document.getElementById('tn-pq'); q.value = '카이'; q.dispatchEvent(new Event('input'))`); await sleep(250);
  await js(`document.querySelector('[data-ta="padd"]').click()`); await sleep(450);
  const kai = 'p10'; check('검색해서 참가자 더하기', !!(await db('today/tourneys/' + tid + '/pts/' + kai)));
  { const q = await db('today/tourneys/' + tid + '/pts/' + kai); check('🧭 검색해서 더해도 본인 포지션(서폿 · 원딜)', q && q.p1 === 'UTILITY' && q.p2 === 'BOTTOM', q); }
  { const q = await db('today/tourneys/' + tid + '/pts/' + kai); check('🏆 검색해서 더해도 앱 랭크(자유 에메1)', q && q.t === 'EMERALD' && q.d === 1 && !q.ht && q.src === 'app', q); }
  await js(`window.__db.today.ratings.p10.solo = { tier: 'DIAMOND', div: 'III', lp: 0, q: 'solo', ht: 'DIAMOND', hd: 'I' }; window.__db.today.ratings.p1.solo.tier = 'DIAMOND'`);
  await js(`document.querySelector('[data-tv="pts"]').click()`); await sleep(300); await js(`document.querySelector('[data-pw="TOP"]').dispatchEvent(new Event('change'))`); await sleep(500);
  await js(`const b = document.querySelector('[data-ta="pfill"]'); if (b) b.click()`); await sleep(600);
  { const q = await db('today/tourneys/' + tid + '/pts/' + kai), q1 = await db('today/tourneys/' + tid + '/pts/p1'); check('🏆 앱 랭크로 채우기 = 바뀐 사람만 · 직접 입력은 그대로', q && q.t === 'DIAMOND' && q.d === 3 && q.ht === 'DIAMOND' && q.hd === 1 && q1.t === 'PLATINUM' && q1.src === 'admin', [q, q1]); }
  // 🏆 앱 v0.1.339 큐별 모양(solo·flex · 없으면 UNRANKED · pt/pd = 지난 시즌 최고)
  const refill = async () => { await js(`document.querySelector('[data-tv="pts"]').click()`); await sleep(300); await js(`document.querySelector('[data-pw="TOP"]').dispatchEvent(new Event('change'))`); await sleep(500); await js(`const b = document.querySelector('[data-ta="pfill"]'); if (b) b.click()`); await sleep(600); };
  await js(`window.__db.today.ratings.p10 = { at: Date.now(), solo: { tier: 'UNRANKED', pt: 'PLATINUM', pd: 'II' }, flex: { tier: 'GOLD', div: 'I', lp: 20, w: 5, l: 3, ht: 'EMERALD', hd: 'IV' } }`); await refill();
  { const q = await db('today/tourneys/' + tid + '/pts/' + kai); check('🏆 큐별 = 솔로 언랭이면 자유 현재 · 최고는 두 큐 중 가장 높은 것 · 솔로/자유 글', q && q.t === 'GOLD' && q.d === 1 && q.ht === 'EMERALD' && q.hd === 4 && !q.un && q.qx === '솔로 언랭 · 자유 골드 I', q); }
  await js(`window.__db.today.ratings.p10 = { at: Date.now(), solo: { tier: 'UNRANKED' }, flex: { tier: 'UNRANKED' } }`); await refill();
  { const q = await db('today/tourneys/' + tid + '/pts/' + kai); check('🏆 솔로·자유 모두 언랭 = un · 티어 비움(점수 모름) · 화면에 「언랭」', q && !q.t && !q.ht && q.un === true && q.qx === '솔로 언랭 · 자유 언랭', q);
    check('🏆 참가자 줄에 솔로/자유 글', await js(`return [...document.querySelectorAll('small.src.qx')].some(e => e.textContent === '솔로 언랭 · 자유 언랭')`)); }
  await setF(kai, 't', 'DIAMOND'); await setF(kai, 'p1', 'JUNGLE');
  await view('teams');
  check('팀 카드에 대회 점수·포지션 줄', await js(`return document.querySelectorAll('.tn-ptl').length === 4 && document.querySelectorAll('.tn-pp').length === 4`));
  check('명단 칩에 참가자 점수', await js(`return !!document.querySelector('#tn-plist .tn-chip.pt .tn-pv')`));
  check('점수 켜도 라인 칸(포지션 버튼 없음)', await js(`return !document.querySelector('.tn-zone [data-ta="mpos"]') && document.querySelectorAll('.tn-zone.lane').length === 20`));
  await js(`document.querySelector('[data-ta="auto"]').click()`); await sleep(400);
  check('자동 배치 미리 보기', await js(`return !!document.querySelector('.tn-auto .tn-auto-g') && /팀 간 차이/.test(document.querySelector('.tn-auto').textContent)`), await js(`return (document.querySelector('.tn-auto')||{}).textContent`));
  await js(`document.querySelector('[data-ta="autoapply"]').click()`); await sleep(500);
  { const T2 = await db('today/tourneys/' + tid); check('자동 배치 적용 = 카이가 팀에', Object.values(T2.teams).some(tm => tm.mem && tm.mem[kai]), Object.values(T2.teams).map(tm => Object.keys(tm.mem || {}))); }
  check('팀이 덜 찼으면 차이 대신 안내', await js(`return /모든 팀이 5명이 차면/.test(document.querySelector('.tn-sum').textContent)`));
  await view('pts'); await js(`document.querySelector('[data-ta="pcap"]').click()`); await sleep(500);
  check('상한 자동 제안', (await db('today/tourneys/' + tid + '/pcfg/cap')) > 0, await db('today/tourneys/' + tid + '/pcfg'));
  await js(`document.querySelector('[data-ta="plock"]').click()`); await sleep(450);
  check('점수 확정 = 입력 잠김', (await db('today/tourneys/' + tid + '/pcfg/lock')) > 0 && await js(`return document.querySelector('[data-pf="t"]').disabled`));
  await js(`document.querySelector('[data-ta="plock"]').click()`); await sleep(450);
  check('확정 풀기', !(await db('today/tourneys/' + tid + '/pcfg/lock')));
  await shot('2b-pts'); await view('teams'); await shot('2c-teams-pts');
  { const n = await js(`let m = 0; for (let i = 0; i < 5; i++) { window.__lvDots(); m = Math.max(m, document.querySelectorAll('section[data-p="tour"] [data-drag].live').length); } return m`);   // 🩹 2026-12-07 접속 기록 없는 사람 = undefined → classList.toggle 뒤집기로 다시 그릴 때마다 초록 점이 켜졌다 꺼졌음
    check('🩹 접속 기록 없는 선수 = 다시 그려도 초록 점 없음', n === 0, n); }
  // 시드: 2번을 위로 → 대진 만들기
  await shot('2-teams'); await view('matches');
  check('대진 짜기 화면 = 미리 보기 대진표', await js(`return !!document.querySelector('.tn-bk .m.pre')`));
  await js(`document.querySelector('[data-ta="sup"][data-k="${teamIds[1]}"]').click()`); await sleep(450);
  T = await db('today/tourneys/' + tid); check('시드 바꾸기', T.teams[teamIds[1]].seed === 1 && T.teams[teamIds[0]].seed === 2, [T.teams[teamIds[0]].seed, T.teams[teamIds[1]].seed]);
  await shot('3-seed');
  await js(`document.querySelector('[data-ta="gen"]').click()`); await sleep(600);
  T = await db('today/tourneys/' + tid);
  check('대진 = 3경기 · 결승 5판', T.matches && Object.keys(T.matches).length === 3 && T.matches.r2m0.bo === 5 && T.matches.r1m0.a === teamIds[1] && T.matches.r1m0.b === teamIds[3], T.matches);
  check('대진을 만들면 대진표 그림이 보임', await js(`return document.querySelectorAll('.tn-bk [data-bm]').length`) === 3);
  await view('teams'); check('대진이 있으면 팀 추가 막힘', await js(`return document.querySelector('[data-ta="tadd"]').disabled`)); await view('matches');
  check('🧭 대진을 만든 뒤 아래 막대 = 「다음 · 시작 전 확인」', await js(`return /시작 확인/.test(document.querySelector('.wz-bar [data-wz="next"]')?.textContent || '')`));
  await js(`document.querySelector('.wz-bar [data-wz="next"]').click()`); await sleep(400);
  check('🧭 시작 전 확인 = 점검 줄 + 시작 버튼', await js(`return document.querySelectorAll('.wz-start .wz-ck').length >= 3 && !document.querySelector('.wz-bar [data-ta="st"][data-v="live"]').disabled`));
  await shot('3b-start');
  await js(`document.querySelector('.wz-bar [data-ta="st"][data-v="live"]').click()`); await sleep(500);
  check('대회 시작', (await db('today/tourneys/' + tid + '/st')) === 'live');
  // 🏟️ v0.1.349 경기 방 = 디스코드 경기 칸 번호(lobby/ds) · 모두 열기 = 1, 2 · 화면에 「디스코드 경기 n」
  // 🔒 2026-12-08 경기 방 비공개 = 대회 설정에서 비밀번호 → 대회 칸엔 확인값(chk)만 · 여는 방 = priv + pw(앱 pwHash와 같은 sha256('{방}:{비밀번호}'))
  await js(`window.__prompts.push('abcd12'); const b = document.querySelector('[data-ta="rpw"][data-v="set"]'); b && b.click()`); await sleep(700);
  { const rp = await db('today/tourneys/' + tid + '/rpw');
    check('🔒 경기 방 비공개로 = 대회 칸에 확인값만(비밀번호 글자 없음)', !!rp && /^[0-9a-f]{64}$/.test(rp.chk || '') && !JSON.stringify(rp).includes('abcd12') && /비공개/.test(await js(`return document.querySelector('.tn-set').textContent`)), rp); }
  await js(`const b = document.querySelector('[data-ta="rmall"]'); b && b.click()`); await sleep(900);
  { const RL = (await db('today/roomList')) || {}, ids = Object.keys(RL).filter(k => k.startsWith('tm_' + tid + '_')), ds = await Promise.all(ids.map(k => db('today/rooms/' + k + '/lobby/ds')));
    check('🏟️ 경기 방 모두 열기 = 디스코드 칸 번호 1·2(겹치지 않음)', ids.length === 2 && ds.slice().sort().join() === '1,2', [ids, ds]);
    const h = id => require('crypto').createHash('sha256').update(id + ':abcd12').digest('hex');
    check('🔒 비공개 대회 = 여는 방이 비공개 + 앱과 같은 비밀번호 값', ids.length === 2 && ids.every(id => RL[id].priv === true && RL[id].pw === h(id)), ids.map(id => [RL[id].priv, RL[id].pw])); }
  await js(`const b = [...document.querySelectorAll('[data-bm]')][0]; b && b.click()`); await sleep(500);
  check('🏟️ 경기 상세에 「디스코드 경기 n」', /디스코드 경기 [12]/.test(await js(`return document.getElementById('tn-detail').textContent`)));
  // 🏟️ 2026-12-06 대회 날 화면 = 흐름 막대(준비 → 체크인 → 경기 진행 → 마무리) · 체크인(팀별 출석) · 경기 진행(경기 카드 | 고른 경기) · 마무리
  check('🏟️ 진행 중 = 흐름 막대(체크인·경기 진행·마무리) + 경기 진행 화면', await js(`const f = document.querySelector('.tn-steps.flow'); return !!f && !!f.querySelector('[data-tv="chk"]') && !!f.querySelector('[data-tv="fin"]') && f.querySelector('.tn-step.on')?.dataset.tv === 'matches' && !!document.querySelector('.op-grid .op-side .tn-det') && document.querySelectorAll('.op-rd.cur .lv-m[data-bm]').length === 2`));
  check('🏟️ 고른 경기 = 두 팀 출석 칸', await js(`return document.querySelectorAll('.op-side .ro .ro-t').length === 2`));
  { const T2 = await db('today/tourneys/' + tid), tm0 = Object.entries(T2.teams).find(([, x]) => Object.keys(x.mem || {}).length), pk = tm0 && Object.keys(tm0[1].mem)[0], rid = Object.keys((await db('today/roomList')) || {}).find(k => k.startsWith('tm_' + tid + '_'));
    const nAll = Object.values(T2.teams).reduce((n, x) => n + Object.values(x.mem || {}).filter(m => m && m.r !== 'sub').length, 0);
    await js(`document.querySelector('.tn-steps.flow [data-tv="chk"]').click()`); await sleep(300);
    check('🏟️ 체크인 = 팀 카드 4 · 접속 0/' + nAll + ' · 미접속 명단 복사', await js(`return document.querySelectorAll('.ck-team').length === 4 && document.querySelector('.ck-big .n').textContent.replace(/[^0-9/]/g, '') === '0/${nAll}' && !!document.querySelector('[data-ta="ckcopy"]')`), await js(`return [document.querySelectorAll('.ck-team').length, document.querySelector('.ck-big .n').textContent.replace(/[^0-9/]/g, ''), !!document.querySelector('[data-ta="ckcopy"]')]`));
    await js(`window.__db.today.presence = { ${JSON.stringify(pk)}: { name: 'x', tag: 'KR1', at: Date.now() + 60000, room: ${JSON.stringify(rid)}, app: '0.1.371' } }`); await sleep(4500);
    check('🏟️ 선수가 접속하면 체크인에 바로(접속 1 · 경기 방 안)', await js(`return document.querySelector('.ck-big .n b').textContent === '1' && document.querySelectorAll('.ck-p.rin').length === 1 && document.querySelector('.tn-steps.flow [data-tv="chk"] small').textContent.includes('1/')`), await js(`return document.querySelector('.ck-big')?.innerText`));
    await js(`delete window.__db.today.presence`);
    await js(`document.querySelector('.tn-steps.flow [data-tv="fin"]').click()`); await sleep(300);
    check('🏟️ 마무리 = 점검 줄 + 「대회 끝내기」', await js(`return document.querySelectorAll('.wz-start .wz-ck').length >= 4 && !!document.querySelector('.wz-start [data-ta="st"][data-v="done"]') && !document.querySelector('.tn-next')`));
    await view('matches');
    // 🚨 2026-12-07 문제 경기 = 멈춤은 알림 줄 + 카드 표시 · 관전 안내 복사 버튼
    await js(`window.__tmset(${JSON.stringify(rid)}, { name: '8강 1경기 · 가 vs 나', at: Date.now() - 600000, mem: '' }, { thold: true })`); await sleep(400);
    check('🚨 멈춘 경기 = 알림 줄 + 카드 표시 + 관전 안내 버튼', await js(`return !!document.querySelector('.lv-alert') && !!document.querySelector('.lv-m.prob') && !!document.querySelector('.lv-m [data-ta="spec"]')`));
    // 🩹 2026-12-08 앱(0.1.411+)이 판 결과를 대회 결과 칸에 못 넣음(대기실 tresFail) = 알림 줄 「대진표에 안 들어왔습니다」 · 표시가 없으면 안 뜸
    await js(`window.__tmset(${JSON.stringify(rid)}, { name: '8강 1경기 · 가 vs 나', at: Date.now() - 600000, mem: '' }, { tres: { gid: 'G999', mid: 'x', w: '', at: Date.now() } })`); await sleep(400);
    const rf1 = await js(`return [...document.querySelectorAll('.lv-alert')].filter(e => e.textContent.includes('대진표에 안 들어왔습니다')).length`);
    await js(`window.__tmset(${JSON.stringify(rid)}, { name: '8강 1경기 · 가 vs 나', at: Date.now() - 600000, mem: '' }, {})`); await sleep(400);
    const rf0 = await js(`return [...document.querySelectorAll('.lv-alert')].filter(e => e.textContent.includes('대진표에 안 들어왔습니다')).length`);
    check('🩹 결과가 대진표에 안 들어간 경기 = 알림 줄(표시 없으면 안 뜸)', rf1 === 1 && rf0 === 0, [rf1, rf0]);
    // 🩹 2026-12-07 방에서 나간 사람 = 방 목록 칸(n·mem)이 그대로 남아도 「방 안」으로 안 보임(사장님 지적 · 대회 방은 비어도 안 지워져 마지막 사람이 나가면 아무도 안 고침)
    { const mid = rid.slice(('tm_' + tid + '_').length), MM = (T2.matches || {})[mid] || {}, tmM = [MM.a, MM.b].map(x => T2.teams[x]).find(x => x && Object.keys(x.mem || {}).length) || tm0[1], pk = Object.keys(tmM.mem)[0], pn = tmM.mem[pk].n;
      await js(`window.__db.today.presence = { ${JSON.stringify(pk)}: { name: 'x', tag: 'KR1', at: Date.now() + 60000, app: '0.1.372' } }; window.__tmset(${JSON.stringify(rid)}, { name: '8강 1경기 · 가 vs 나', at: Date.now() - 900000, seen: Date.now() - 360000, n: 1, mem: ${JSON.stringify(pn)} }, {})`); await sleep(4500);
      await js(`window.__tmset(${JSON.stringify(rid)}, { name: '8강 1경기 · 가 vs 나', at: Date.now() - 900000, seen: Date.now() - 360000, n: 1, mem: ${JSON.stringify(pn)} }, {}); const c = document.querySelector('[data-bm="${mid}"]'); c && c.click()`); await sleep(500);
      const st = await js(`const e = document.querySelector('.op-side .ro .ck-p[data-pk=${JSON.stringify(pk)}]'); return JSON.stringify([e ? e.className : null, (document.querySelector('.op-side .tn-room .mute') || {}).textContent || ''])`);
      check('🩹 방에서 나간 사람 = 방 목록 칸이 남아도 「방 안」 아님 · 방에 0명', !!st && JSON.parse(st)[0] && !/rin/.test(JSON.parse(st)[0]) && /방에 0명/.test(JSON.parse(st)[1]), st);
      await js(`delete window.__db.today.presence`); }
    // 🎧 2026-12-07 디스코드 = 기본 서버 화면에서도 큐 커뮤니티에 정한 디스코드를 씀(사장님: 운영 보드는 모두 큐 서버로 통일)
    await js(`window.__comms({ queue: { name: '큐', discord: { g: '1566809462537322496', n: 'Queue' } } })`);
    check('🎧 기본 서버 화면에서도 대회 디스코드 = 큐 서버', JSON.parse(await js(`return window.__tnDcCfg()`)).join('|') === 'queue|1566809462537322496'); }
  // 🩹 2026-12-06 서버 메뉴로 서버를 바꾼 뒤(그 자리에서 다시 받음)에도 진행 중 대회 화면이 그려짐 — 예전엔 경기 방 칸이 비워져 대회 탭이 통째로 비었음(기본 → 큐)
  await js(`document.querySelector('#tn-detail .op-grid').dataset.old = '1'; document.getElementById('comm').dispatchEvent(new Event('change'))`); await sleep(450);   // 바꾼 직후(10초마다 도는 경기 방 확인이 화면을 다시 그려 주기 전)
  check('🩹 서버를 바꾼 뒤에도 진행 중 대회 화면이 나옴', await js(`return !!document.querySelector('#tn-detail .tn-steps.flow') && !!document.querySelector('#tn-detail .op-grid:not([data-old])')`), await js(`return document.getElementById('tn-detail').innerText.slice(0, 200)`));
  await sleep(1500); await js(`document.querySelector('nav.tabs button[data-t="tour"]').click()`); await sleep(500);
  // 🩹 라이브 서버 방 이름은 앱이 30자로 자름 — 대회 방 이름(최대 40자)도 방으로 찾아짐
  { const LN = '8강 1경기 · 아주긴팀이름열두자 vs 다른긴팀이름열두자', k = Object.keys(JSON.parse(await js(`return JSON.stringify(window.__db.today.accounts)`)))[0];
    const out = await js(`const m = window.__lvt({ tm_long_1: { name: ${JSON.stringify(LN)}, at: Date.now() } }, { ${JSON.stringify(k)}: { n: 'x', t: 'KR1', r: ${JSON.stringify(LN.slice(0, 30))}, at: Date.now() } }); return JSON.stringify([${LN.length}, (m[${JSON.stringify(k)}] || {}).room])`);
    check('🩹 30자로 잘린 방 이름도 방을 찾음(긴 대회 방 이름)', JSON.parse(out)[0] > 30 && JSON.parse(out)[1] === 'tm_long_1', out); }
  // 🩹 자동 진행 켜기 = 이 서버·이 대회에만(예전엔 전체 한 칸)
  await js(`const c = document.getElementById('tm-auto'); c.checked = true; c.dispatchEvent(new Event('change'))`); await sleep(500);
  check('🩹 자동 진행은 대회마다 저장(다른 대회로는 안 번짐)', await js(`return localStorage.getItem('tn-tmauto:_:${tid}') === '1' && localStorage.getItem('tn-tmauto') === null`));
  await js(`const c = document.getElementById('tm-auto'); c.checked = false; c.dispatchEvent(new Event('change'))`); await sleep(400);
  check('🩹 자동 진행 끄면 저장도 꺼짐', await js(`return localStorage.getItem('tn-tmauto:_:${tid}') === '0' && !document.getElementById('tm-auto').checked`));
  // 방장 앱이 넣는 결과 흉내: 1경기 2:0
  await js(`window.__db.today.tourneys[${JSON.stringify(tid)}].res = { r1m0: { g1: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 1 }, g2: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 2 } } }; document.getElementById('reload2').click()`); await sleep(900);
  await js(`document.querySelector('nav.tabs button[data-t="tour"]').click()`); await sleep(300);
  await pick('r1m0');
  const txt = await js(`return document.getElementById('tn-detail').innerText`);
  check('결과가 대진에 보임(2 : 0 · 끝)', /2 : 0/.test(txt) && /1판 · 번개 승/.test(txt), txt.slice(0, 600));
  // 2경기 = 운영자가 승자 정하기(기권)
  await pick('r1m1');
  await js(`const s = document.querySelector('select[data-tw="r1m1"]'); s.value = ${JSON.stringify(teamIds[2])}; s.dispatchEvent(new Event('change'))`); await sleep(600);
  T = await db('today/tourneys/' + tid); check('운영자 승자', T.matches.r1m1.win === teamIds[2], T.matches.r1m1);
  await pick('r2m0');
  const txt2 = await js(`return document.querySelector('.tn-det').innerText`);
  check('결승 대진이 채워짐', /결승/.test(txt2) && /번개/.test(txt2) && /바람/.test(txt2), txt2);
  await shot('4-bracket');
  // 🔒⚡ 2026-12-08 자동 진행 + 비공개 경기 방(사장님: 자동 진행을 켰을 때 잘 되는지) — 앞 경기가 끝나 두 팀이 정해진 결승 방을 보드가 스스로 엶
  //   이 브라우저에 비밀번호가 없으면(다른 운영진 PC) 안 열고 알림 · 있으면 비공개로 엶 · 이미 열린 방은 다시 안 엶
  { const fin = 'tm_' + tid + '_r2m0', h = id => require('crypto').createHash('sha256').update(id + ':abcd12').digest('hex');
    check('⚡ 자동 진행 끈 동안 = 결승 방 안 열림', !(await db('today/roomList/' + fin)));
    await js(`localStorage.removeItem('tn-tmpw:_:${tid}'); const c = document.getElementById('tm-auto'); c.checked = true; c.dispatchEvent(new Event('change'))`); await sleep(1300);
    check('⚡ 자동 진행 · 비공개인데 이 브라우저에 비밀번호 없음 = 안 엶 + 알림', !(await db('today/roomList/' + fin)) && /비밀번호/.test(await js(`return document.getElementById('toast').textContent`)), await js(`return document.getElementById('toast').textContent`));
    await js(`localStorage.setItem('tn-tmpw:_:${tid}', 'zzzz99'); const c = document.getElementById('tm-auto'); c.checked = false; c.dispatchEvent(new Event('change'))`); await sleep(300);
    await js(`const c = document.getElementById('tm-auto'); c.checked = true; c.dispatchEvent(new Event('change'))`); await sleep(1300);
    check('⚡ 자동 진행 · 다른 비밀번호가 저장돼 있음 = 안 엶', !(await db('today/roomList/' + fin)));
    await js(`localStorage.setItem('tn-tmpw:_:${tid}', 'abcd12'); const c = document.getElementById('tm-auto'); c.checked = false; c.dispatchEvent(new Event('change'))`); await sleep(300);
    const before = Object.keys((await db('today/roomList')) || {}).filter(k => k.startsWith('tm_' + tid + '_')).length;
    await js(`const c = document.getElementById('tm-auto'); c.checked = true; c.dispatchEvent(new Event('change'))`); await sleep(1800);
    const RL = (await db('today/roomList')) || {}, r = RL[fin], after = Object.keys(RL).filter(k => k.startsWith('tm_' + tid + '_')).length, L = await db('today/rooms/' + fin + '/lobby');
    check('⚡ 자동 진행 = 결승 방을 스스로 엶(비공개 · 앱과 같은 비밀번호 값 · 두 팀·판 수 실림)', !!r && r.priv === true && r.pw === h(fin) && /결승/.test(r.name) && after === before + 1 && !!L && !!L.series && L.series.mid === 'r2m0' && !!L.series.ta && !!L.series.tb, [r, before, after, L && L.series]);
    check('⚡ 자동으로 연 것이 운영 기록에 남음', Object.values((await db('today/modlog')) || {}).some(l => l.act === 'tmopen' && /자동/.test(l.reason || '')));
    await sleep(1500); const again = Object.keys((await db('today/roomList')) || {}).filter(k => k.startsWith('tm_' + tid + '_')).length;
    check('⚡ 이미 열린 방은 다시 안 엶', again === after, [after, again]);
    await js(`const c = document.getElementById('tm-auto'); c.checked = false; c.dispatchEvent(new Event('change'))`); await sleep(300); }
  // 🗓️ 경기 시간
  const wm = await js(`const i = document.querySelector('input[data-when]'); if (!i) return null; i.value = '2026-12-24T20:00'; return i.dataset.when`);
  if (wm) { await js(`document.querySelector('[data-ta="when"][data-k="${wm}"]').click()`); await sleep(450);
    const want = await js(`return new Date('2026-12-24T20:00').getTime()`);
    check('경기 시간 = matches/{경기}/when', (await db('today/tourneys/' + tid + '/matches/' + wm + '/when')) === want, await db('today/tourneys/' + tid + '/matches/' + wm));
    check('경기 시간 다시 보임', (await js(`const i = document.querySelector('input[data-when="${wm}"]'); return i && i.value`)) === '2026-12-24T20:00');
    await js(`document.querySelector('[data-ta="whenq"][data-k="${wm}"][data-v="60"]').click()`); await sleep(450);
    { const w2 = await db('today/tourneys/' + tid + '/matches/' + wm + '/when'), d = w2 - Date.now(); check('빠른 선택 「1시간 뒤」(5분 단위)', d > 55 * 60000 && d < 66 * 60000 && w2 % 300000 === 0, d); }
    await js(`document.querySelector('[data-ta="whenclr"][data-k="${wm}"]').click()`); await sleep(450);
    check('경기 시간 지우기', (await db('today/tourneys/' + tid + '/matches/' + wm + '/when')) == null);
  } else check('경기 시간 칸이 있음', false);
  await pick('r1m0');
  // 결과 지우기 · 운영 기록
  await js(`document.querySelector('[data-ta="rclr"][data-k="r1m0"]').click()`); await sleep(500);
  check('결과 지우기', !(await db('today/tourneys/' + tid + '/res/r1m0')));
  const log = Object.values((await db('today/modlog')) || {}).map(l => l.act);
  check('운영 기록', ['tnew', 'tgen', 'tst', 'twin', 'tres'].every(a => log.includes(a)), log);
  // 🏁 v0.1.359 모든 경기 끝 = 「대회 끝내기」 안내 → 끝내면 이 대회 경기 방도 닫힘
  check('🏁 아직 안 끝남 = 끝 안내 없음', !(await js(`return !!document.querySelector('.tn-fin')`)));
  await js(`window.__db.today.tourneys[${JSON.stringify(tid)}].res = { r1m0: { g1: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 1 }, g2: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 2 } }, r2m0: { g1: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 3 }, g2: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 4 }, g3: { w: ${JSON.stringify(teamIds[1])}, day: '2026-11-28', at: 5 } } }; document.getElementById('reload2').click()`); await sleep(900);
  await js(`document.querySelector('nav.tabs button[data-t="tour"]').click()`); await sleep(300);
  { const fin = await js(`const f = document.querySelector('.tn-fin'); return f && f.innerText`); check('🏁 모든 경기 끝 = 「대회 끝내기」 안내 + 우승 팀', !!fin && /모든 경기가 끝났습니다/.test(fin) && /번개/.test(fin), fin); }
  await shot('4b-finish');
  await js(`document.querySelector('.tn-fin [data-ta="st"][data-v="done"]').click()`); await sleep(900);
  { const RL = (await db('today/roomList')) || {}, left = Object.keys(RL).filter(k => k.startsWith('tm_' + tid + '_'));
    check('🏁 대회 끝내기 = 끝남 + 경기 방 닫힘', (await db('today/tourneys/' + tid + '/st')) === 'done' && left.length === 0 && !(await db('today/rooms/tm_' + tid + '_r1m0')), [await db('today/tourneys/' + tid + '/st'), left]);
    check('🏁 끝낸 뒤 안내 없음', !(await js(`return !!document.querySelector('.tn-fin')`))); }
  // 풀리그 대회 하나 더 → 지우기
  await js(`document.getElementById('tn-name').value = '리그 시험'; document.getElementById('tn-fmt').value = 'rr'; document.getElementById('tn-go').click()`); await sleep(600);
  T = await db('today/tourneys'); const rid = Object.keys(T).find(k => k !== tid);
  check('풀리그 대회 만들기', rid && T[rid].fmt === 'rr' && !T[rid].boF, T[rid]);
  await js(`window.__prompts.push('리그 시험'); document.querySelector('[data-ta="del"]').click()`); await sleep(600);
  check('대회 지우기(이름 확인)', !(await db('today/tourneys/' + rid)) && !!(await db('today/tourneys/' + tid)));
  // 🎲 v0.1.353 운영 내전 — 만들기 → 신청 명단 붙여넣기 → 판 짜기(미리 보기·자리 바꾸기·확정) → 고정 2판 · 대기 우선 → 개인 순위 → 마지막 판 지우기
  { await js(`document.getElementById('tn-name').value = '운영 내전 시험'; document.getElementById('tn-fmt').value = 'ih'; document.getElementById('tn-fmt').onchange(); document.getElementById('tn-go').click()`); await sleep(700);
    let T2 = await db('today/tourneys'); const ih = Object.keys(T2).find(k => T2[k].fmt === 'ih');
    check('운영 내전 만들기', ih && T2[ih].fmt === 'ih' && T2[ih].st === 'draft', ih && T2[ih]);
    const lines = ['1. 가람#KR1 정글/미드', '나래 탑', '다온#KR1', '- 라온 원딜', '마루#kr1 서폿', '바다', '사랑', '아라', '자람', '차오름', '카이', '타래', '파랑', '하늘', '동의안함#KR1', '없는사람#KR1'].join('\n');
    await js(`document.querySelector('.tn-paste').open = true; document.getElementById('tn-paste').value = ${JSON.stringify(lines)}; document.querySelector('[data-ta="ppaste"]').click()`); await sleep(900);
    const pts = await db('today/tourneys/' + ih + '/pts') || {}, ga = Object.values(pts).find(p => p.n === '가람') || {};
    check('명단 붙여넣기 = 동의한 14명', Object.keys(pts).length === 14, Object.keys(pts).length);
    check('명단 포지션 = 주 정글·부 미드', ga.p1 === 'JUNGLE' && ga.p2 === 'MIDDLE', ga);
    { const msg = await js(`return (document.querySelector('.tn-pmsg') || {}).innerText || ''`); check('명단 결과 = 동의 전·못 찾음 알려 줌(붙여넣기 칸 밖 · 못 찾은 사람이 있으면 칸은 펼친 채)', !!(await js(`return (document.querySelector('details.tn-paste') || {}).open`)) && /동의 전[\s\S]*동의안함/.test(msg) && /못 찾음[\s\S]*없는사람/.test(msg), msg.slice(-160)); }
    await js(`document.querySelector('[data-tv="ih"]').click()`); await sleep(400);
    check('판 짜기 = 자동 1경기(14명 → 10명)', /1판째 짜기/.test(await js(`return document.getElementById('tn-detail').innerText`)) && (await js(`return document.querySelector('select[data-ih="k"]').options[0].textContent`)) === '자동(1경기)');
    await js(`document.querySelector('[data-ta="ihgen"]').click()`); await sleep(1500);
    check('미리 보기 = 1경기 · 팀마다 5명 · 대기 4명', (await js(`return document.querySelectorAll('.ih-mt').length`)) === 1 && (await js(`return [...document.querySelectorAll('.ih-t')].map(x => x.querySelectorAll('.ih-m').length).join()`)) === '5,5' && /대기 4명/.test(await js(`return document.getElementById('tn-detail').innerText`)));
    await shot('ih-preview');
    const before = await js(`return [...document.querySelectorAll('.ih-m b')].map(b => b.textContent)`);
    await js(`document.querySelectorAll('.ih-m')[0].click()`); await sleep(250); await js(`document.querySelectorAll('.ih-m')[5].click()`); await sleep(300);
    const after = await js(`return [...document.querySelectorAll('.ih-m b')].map(b => b.textContent)`);
    check('두 명 눌러 자리 바꾸기', after[0] === before[5] && after[5] === before[0], [before[0], before[5], after[0], after[5]]);
    await js(`document.querySelector('[data-ta="ihsave"]').click()`); await sleep(900);
    let t3 = await db('today/tourneys/' + ih); const m1 = (t3.matches || {}).r1m0, ta = (t3.teams || {}).r1m0a || {};
    check('확정 = 경기 r1m0 단판 · 팀 5명 · 팀장 1명 · 이름 「○○ 팀」', m1 && m1.bo === 1 && m1.a === 'r1m0a' && Object.keys(ta.mem || {}).length === 5 && Object.values(ta.mem).filter(x => x.r === 'cap').length === 1 && / 팀$/.test(ta.name), [m1, ta.name]);
    const played1 = new Set([...Object.keys(ta.mem || {}), ...Object.keys(((t3.teams || {}).r1m0b || {}).mem || {})]), bench1 = Object.keys(pts).filter(k => !played1.has(k));
    await js(`document.querySelector('[data-tv="ih"]').click()`); await sleep(300);
    await js(`const s = document.querySelector('select[data-ih="mode"]'); s.value = 'fix'; s.onchange(); `); await sleep(300);
    await js(`const s = document.querySelector('select[data-ih="n"]'); s.value = '2'; s.onchange(); `); await sleep(300);
    await js(`document.querySelector('[data-ta="ihgen"]').click()`); await sleep(1500);
    await js(`document.querySelector('[data-ta="ihsave"]').click()`); await sleep(900);
    t3 = await db('today/tourneys/' + ih); const m2 = (t3.matches || {}).r2m0;
    const played2 = new Set([...Object.keys(((t3.teams || {}).r2m0a || {}).mem || {}), ...Object.keys(((t3.teams || {}).r2m0b || {}).mem || {})]);
    check('2판째 = 고정 2판', m2 && m2.fix === 2 && !m2.bo, m2);
    check('2판째 = 지난 판에 쉰 4명이 먼저 들어감', bench1.length === 4 && bench1.every(k => played2.has(k)), bench1);
    await js(`window.__db.today.tourneys[${JSON.stringify(ih)}].res = { r1m0: { g1: { w: 'r1m0a', day: '2026-12-04', at: 1 } } }; document.getElementById('reload2').click()`); await sleep(900);
    await js(`document.querySelector('nav.tabs button[data-t="tour"]').click()`); await sleep(300);
    await js(`const b = document.querySelector('[data-tsel="${ih}"]'); b && b.click()`); await sleep(400);
    await js(`document.querySelector('[data-tv="matches"]').click()`); await sleep(400);
    { const tx = await js(`return document.getElementById('tn-detail').innerText`); check('경기 화면 = 개인 순위 · 판별 경기 · 고정 2판 표시', /개인 순위/.test(tx) && /2판째/.test(tx) && /1판째/.test(tx) && /고정 2판/.test(tx), tx.slice(0, 200));
      check('개인 순위 = 이긴 팀 5명 1승', (await js(`return [...document.querySelectorAll('.tn-view table tbody tr')].filter(r => r.children[3] && r.children[3].textContent === '1').length`)) === 5); }
    await shot('ih-matches');
    check('🏁 대진 단계(준비 중) = 위쪽에 「시작 전 확인」 안내', await js(`return !!document.querySelector('.tn-go [data-tv="start"]')`));
    await js(`window.__db.today.tourneys[${JSON.stringify(ih)}].st = 'live'; document.getElementById('reload2').click()`); await sleep(900);
    await js(`document.querySelector('nav.tabs button[data-t="tour"]').click()`); await sleep(300);
    await js(`const b = document.querySelector('[data-tsel="${ih}"]'); b && b.click()`); await sleep(400);
    await js(`document.querySelector('[data-tv="matches"]').click()`); await sleep(400);
    check('🏟️ 운영 내전도 대회 날 화면(경기 카드 · 개인 순위 · 다음 판 짜기)', await js(`return !!document.querySelector('.op-grid .lv-m') && /개인 순위/.test(document.querySelector('.op-over').innerText) && !!document.querySelector('.op-over [data-tv="ih"]') && !!document.querySelector('.op-over [data-ta="ihdel"]')`), await js(`return document.getElementById('tn-detail').innerText.slice(0, 200)`));
    await js(`document.querySelector('[data-ta="ihdel"]').click()`); await sleep(800);
    t3 = await db('today/tourneys/' + ih);
    check('마지막 판 지우기 = 2판째만', !(t3.matches || {}).r2m0 && !(t3.teams || {}).r2m0a && !!(t3.matches || {}).r1m0);
    await js(`document.querySelector('[data-ta="ihdel"]').click()`); await sleep(800);
    check('결과 있는 판은 안 지움', !!((await db('today/tourneys/' + ih + '/matches')) || {}).r1m0);
    // 🧰 2026-12-08 많은 인원·대회 운영(사장님) = 경기 목록 보기 · 참가자 표 찾기·거르기 · 사람 탭 거르기
    await js(`localStorage.setItem('tn-opv', 'list'); document.querySelector('[data-tv="matches"]').click()`); await sleep(400);
    check('📋 경기 진행 = 목록 보기(한 줄에 한 경기)', await js(`return !!document.querySelector('.op-rd.cur .op-ls .op-l[data-bm]') && !document.querySelector('.op-rd.cur .lv-m')`));
    await js(`localStorage.setItem('tn-opv', 'card'); document.querySelector('[data-tv="matches"]').click()`); await sleep(400);
    check('📋 카드 보기로 되돌림', await js(`return !!document.querySelector('.op-rd.cur .lv-m') && !document.querySelector('.op-ls')`));
    await js(`localStorage.removeItem('tn-opv'); const b = document.querySelector('[data-tv="pts"]'); if (b) b.click()`); await sleep(500);
    check('🔎 참가자 표 = 찾기(맞는 줄만 남음 · 지우면 다시 다 보임)', await js(`const q = document.getElementById('tn-pfq'), R = () => [...document.querySelectorAll('.tn-pt tbody tr')], all = R().length; if (!q || all < 6) return false; q.value = R()[0].dataset.n; q.oninput(); const hit = R().filter(r => !r.hidden).length; q.value = ''; q.oninput(); return hit >= 1 && hit < all && R().every(r => !r.hidden)`), await js(`return document.querySelectorAll('.tn-pt tbody tr').length + ' ' + !!document.getElementById('tn-pfq')`));
    check('🔎 참가자 표 = 설명은 접힘(10명 넘음) · 머리줄 고정', await js(`const d = document.querySelector('details.tn-intro'); return !!d && !d.open && getComputedStyle(document.querySelector('.tn-pt thead th')).position === 'sticky'`));
    await js(`document.querySelector('nav.tabs button[data-t="people"]').click()`); await sleep(300);
    check('👥 사람 탭 = 거르기(수와 줄 수가 같음 · 대회 칸)', await js(`const b = document.querySelector('#ppl-f [data-pplf="tm"]'); if (!b) return false; const n = Number(b.querySelector('b').textContent); b.click(); const ok = n > 0 && document.querySelectorAll('#ppl tr[data-k]').length === n && !document.getElementById('ppl-th').hidden; document.querySelector('#ppl-f [data-pplf="all"]').click(); return ok`), await js(`return document.getElementById('ppl-f').innerText`)); }
  check('화면 오류 없음', errs.length === 0, errs.slice(0, 3));
  console.log(`운영 보드 대회 시험 ${ok + bad}건 · 통과 ${ok} · 실패 ${bad}`);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  app.exit(bad ? 1 : 0);
});
