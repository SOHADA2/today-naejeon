// 🩺 운영 보드 「오류」 탭 시험(v0.1.329) — 서버·구글 로그인 없이 · 실제 docs/admin/index.html을 화면 밖 창에 띄워 버튼을 눌러 봄
//   사용(리포 루트 · ELECTRON_RUN_AS_NODE 끄고): ./node_modules/electron/dist/electron.exe tools/admin-err-test.cjs [캡처 폴더]
//   방법 = admin-tourney-test.cjs와 같음(Firebase 가져오기 → 가짜 로그인 · fetch → 메모리 DB) · 커뮤니티 「큐」(?c=queue) 칸에서
//   켜기 → 승인 · 거절 → 30일 지난 거절 지워짐 → 메모 → 승인 취소 → 지우기 → 모두 승인 → 끄기 → 기본 서버에선 탭 숨김
const { app, BrowserWindow } = require('electron');
const cmOf = (e, lv, msg, line, src) => e && typeof e.message === 'string' ? { lv: ({ info: 1, warning: 2, error: 3 })[e.level] || 0, msg: e.message, line: e.lineNumber, src: e.sourceId } : { lv, msg, line, src };
const fs = require('fs'), path = require('path'), os = require('os');
const outDir = process.argv.slice(2).find(a => !a.endsWith('.cjs') && !a.startsWith('-')) || null;
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, bad = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { bad++; console.log('✗', name, extra === undefined ? '' : JSON.stringify(extra)); } };
app.whenReady().then(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tn-admin-')), src = path.join(__dirname, '..', 'docs', 'admin');
  let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\r?\n?/, '');
  let ajs = fs.readFileSync(path.join(src, 'admin.js'), 'utf8');
  const imp = /import \{[^}]*\} from 'https:\/\/www\.gstatic\.com\/firebasejs\/[^']+';\r?\n/g;
  if ((ajs.match(imp) || []).length !== 2) { console.log('✗ Firebase 가져오기 줄을 못 찾음'); app.exit(1); return; }
  ajs = ajs.replace(imp, '');
  ajs = `const FAKE = { currentUser: { uid: 'adm1', displayName: '시험 운영자', getIdToken: async () => 'tok' }, authStateReady: async () => {} };
const initializeApp = () => ({}), getAuth = () => FAKE, GoogleAuthProvider = function () {}, signInWithPopup = async () => {}, signOut = async () => {}, onAuthStateChanged = (a, cb) => setTimeout(() => cb(a.currentUser), 0);
` + ajs;
  const now = Date.now(), D = 86400e3;
  const members = {
    p1: { st: 'wait', n: '가람#KR1', at: now - 5000 }, p2: { st: 'wait', n: '나래#KR1', at: now - 4000 },
    p6: { st: 'wait', n: '바다#KR1', at: now - 3000 }, p7: { st: 'wait', n: '사랑#KR1', at: now - 2000 },
    p3: { st: 'ok', n: '다온#KR1', at: now - 9 * D, by: '사장님', ra: now - 8 * D },
    p4: { st: 'no', n: '라온#KR1', at: now - 45 * D, by: '사장님', ra: now - 40 * D },
    p5: { st: 'no', n: '마루#KR1', at: now - 3 * D, by: '사장님', ra: now - 2 * D },
  };
  const inquiries = { gu1: { k1: { at: now - 3000, cat: '문의', text: '입장 코드를 잃어버렸어요', st: 'open', name: '가람#KR1', app: '0.1.306', c: 'queue' } }, gu2: { k2: { at: now - 400 * D, cat: '기타', text: '옛 문의', st: 'done', ra: now - 399 * D } }, gu3: { k3: { at: now - 2000, cat: '개인정보', text: '기록 지워 주세요', st: 'open' } } };
  const day = n => new Date(now - n * D).toISOString().slice(0, 10);
  const E = (at, o) => Object.assign({ at, kind: 'renderer', where: 'overlay/overlay.html', msg: 'Uncaught TypeError: x is not a function', stack: 'overlay/overlay.js:120', v: '0.1.329', os: '10.0.22631 x64', sc: 1.25, mon: 2, res: '1920x1080', lol: 'D기본', mem: 16, loc: 'ko', up: 30 }, o || {});
  const errors = { [day(0)]: { e1: E(now - 5000), e2: E(now - 4000, { sc: 1.5, os: '10.0.26100 x64' }), e3: E(now - 3000, { kind: 'gone', where: 'potg/potg.html', msg: 'crashed 1', stack: '' }), e4: E(now - 2000, { kind: 'main', where: 'main', msg: "Cannot read properties of null (reading 'x')", stack: 'main.js:4410', lol: 'C기본', c: 'queue' }) },
    [day(2)]: { e5: E(now - 2 * D) }, [day(40)]: { e6: E(now - 40 * D) } };
  const seed = { today: { admins: { adm1: { name: '시험', owner: true } }, accounts: {}, communities: { queue: { name: '큐' } }, errors } };
  const boot = `window.__db = ${JSON.stringify(seed)}; window.__prompts = []; window.__toasts = [];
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
  const win = new BrowserWindow({ width: 1180, height: 1100, show: false, webPreferences: { offscreen: true } });
  const errs = []; win.webContents.on('console-message', (...a) => { const { lv, msg } = cmOf(...a); if (lv >= 3) errs.push(msg); });
  await win.loadFile(path.join(dir, 'index.html')); await sleep(1800);
  const js = code => win.webContents.executeJavaScript(`(async () => { ${code} })()`);
  const db = p => js(`return JSON.parse(JSON.stringify((function(){let o=window.__db;for(const k of ${JSON.stringify(p)}.split('/')){if(o==null)return null;o=o[k];}return o===undefined?null:o;})()))`);
  const shot = async n => { if (!outDir) return; fs.mkdirSync(outDir, { recursive: true }); await sleep(250); fs.writeFileSync(path.join(outDir, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
  const click = sel => js(`const b = document.querySelector(${JSON.stringify(sel)}); if (b) b.click(); return !!b;`);
  check('오류 탭이 보임(전체 운영자)', await js(`return !document.getElementById('tab-err').classList.contains('hide')`));
  check('탭 숫자 = 오늘 4건', (await js(`return document.getElementById('err-n').textContent`)) === '4');
  await click('nav.tabs button[data-t="errs"]'); await sleep(400);
  check('30일 지난 날 지워짐', (await db('today/errors/' + day(40))) === null && !!(await db('today/errors/' + day(2))));
  check('7일 = 묶음 3개(같은 화면 오류 3건이 한 묶음)', (await js(`return document.querySelectorAll('#ers .er').length`)) === 3);
  const t1 = await js(`return document.querySelector('#ers .er').innerText`);
  check('묶음 글 = 화면 오류·횟수·배율·모니터', /3번/.test(await js(`return document.getElementById('ers').innerText`)) && /125%/.test(await js(`return document.getElementById('ers').innerText`)) && /2대/.test(await js(`return document.getElementById('ers').innerText`)), t1.slice(0, 200));
  await shot('1-errors');
  await js(`document.getElementById('er-days').value = '1'; document.getElementById('er-days').onchange()`); await sleep(200);
  check('오늘만 = 3묶음(오늘 4건)', /오늘 4건/.test(await js(`return document.getElementById('er-sp').textContent`)));
  const del = await js(`const b = [...document.querySelectorAll('#ers .er')].find(x => /앱 본체 오류/.test(x.innerText)); const k = b && b.querySelector('[data-erdel]'); if (k) k.click(); return !!k`); await sleep(400);
  check('본체 오류 지우기 = e4 지워짐', del && (await db('today/errors/' + day(0) + '/e4')) === null && !!(await db('today/errors/' + day(0) + '/e1')));
  check('콘솔 오류 없음', !errs.length, errs.slice(0, 3));
  // 🛑 v0.1.330 원격 끄기 스위치(설정 탭)
  await click('nav.tabs button[data-t="admin"]'); await sleep(300);
  check('원격 끄기 칸 보임', await js(`return !document.getElementById('fl-sec').classList.contains('hide') && document.querySelectorAll('[data-fl]').length === 6`));
  await js(`document.querySelector('[data-fl="rec"]').checked = true; document.querySelector('[data-fl="lol"]').checked = true;`); await click('#fl-go'); await sleep(400);
  const fl = await db('today/config/flags');
  check('저장 = rec·lol만 true · at·by', fl && fl.rec === true && fl.lol === true && !fl.potg && fl.by === '시험' && fl.at > 0, fl);
  check('꺼짐 표시 2개', (await js(`return document.querySelectorAll('#fl .tag.red').length`)) === 2);
  await shot('2-flags');
  await js(`document.querySelectorAll('[data-fl]').forEach(c => c.checked = false)`); await click('#fl-go'); await sleep(400);
  const fl2 = await db('today/config/flags');
  check('모두 켬 = true 칸 없음', fl2 && !Object.values(fl2).includes(true), fl2);
  console.log(`운영 보드 오류 탭·원격 끄기 시험 · 통과 ${ok} · 실패 ${bad}`);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  app.exit(bad ? 1 : 0);
});
