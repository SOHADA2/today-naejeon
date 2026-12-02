// 🛂 운영 보드 「회원」(가입 승인) 탭 시험(v0.1.298 · 🎟️ 입장 코드 v0.1.299) — 서버·구글 로그인 없이 · 실제 docs/admin/index.html을 화면 밖 창에 띄워 버튼을 눌러 봄
//   사용(리포 루트 · ELECTRON_RUN_AS_NODE 끄고): ./node_modules/electron/dist/electron.exe tools/admin-gate-test.cjs [캡처 폴더]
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
  const seed = { today: { admins: { adm1: { name: '시험', owner: true } }, accounts: {}, communities: { queue: { name: '큐' } }, inquiries, c: { queue: { members } } } };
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
  await win.loadFile(path.join(dir, 'index.html'), { query: { c: 'queue' } }); await sleep(1800);
  const js = code => win.webContents.executeJavaScript(`(async () => { ${code} })()`);
  const db = p => js(`return JSON.parse(JSON.stringify((function(){let o=window.__db;for(const k of ${JSON.stringify(p)}.split('/')){if(o==null)return null;o=o[k];}return o===undefined?null:o;})()))`);
  const shot = async n => { if (!outDir) return; fs.mkdirSync(outDir, { recursive: true }); await sleep(250); fs.writeFileSync(path.join(outDir, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
  const click = sel => js(`const b = document.querySelector(${JSON.stringify(sel)}); if (b) b.click(); return !!b;`);
  const M = 'today/c/queue/members';
  check('회원 탭이 보임(큐 서버)', await js(`return !document.getElementById('tab-mem').classList.contains('hide')`));
  await click('nav.tabs button[data-t="members"]'); await sleep(300);
  check('30일 지난 거절 기록 지워짐', (await db(M + '/p4')) === null && !!(await db(M + '/p5')));
  check('꺼져 있으면 탭 숫자 없음', (await js(`return document.getElementById('mem-n').textContent`)) === '');
  check('기다림 카드 4장', (await js(`return document.querySelectorAll('#mw .m').length`)) === 4);
  await shot('1-off');
  await click('#gate-tg'); await sleep(400);
  let g = await db('today/c/queue/gate');
  check('켜기 = gate.on true', g && g.on === true && g.by === '시험', g);
  check('켜면 탭 숫자 4', (await js(`return document.getElementById('mem-n').textContent`)) === '4');
  await click('[data-mok="p1"]'); await sleep(300);
  let m = await db(M + '/p1');
  check('승인 = st ok · 승인한 사람·시각', m.st === 'ok' && m.by === '시험' && m.ra > 0 && m.n === '가람#KR1', m);
  await click('#mw [data-mno="p2"]'); await sleep(300);
  check('거절 = st no', (await db(M + '/p2')).st === 'no');
  await shot('2-on');
  await js(`window.__prompts.push('디스코드 닉네임 확인함')`); await click('[data-mmemo="p3"]'); await sleep(300);
  check('메모 저장', (await db(M + '/p3/memo')) === '디스코드 닉네임 확인함');
  await click('#mo [data-mno="p3"]'); await sleep(300);
  check('승인 취소 = st no', (await db(M + '/p3')).st === 'no');
  await click('[data-mdel="p5"]'); await sleep(300);
  check('지우기', (await db(M + '/p5')) === null);
  await click('#mw-all'); await sleep(600);
  check('모두 승인(2명)', (await db(M + '/p6')).st === 'ok' && (await db(M + '/p7')).st === 'ok');
  check('기다림 없음', (await js(`return document.querySelectorAll('#mw .m').length`)) === 0 && (await js(`return document.getElementById('mem-n').textContent`)) === '');
  check('기다리는 사람 없으면 그 칸 숨김', await js(`return document.getElementById('mw-sec').classList.contains('hide')`));
  await js(`document.getElementById('mq').value = '바다'; document.getElementById('mq').dispatchEvent(new Event('input'))`); await sleep(200);
  check('찾기', (await js(`return document.querySelectorAll('#mo tr').length`)) === 1);
  await js(`document.getElementById('mq').value = ''; document.getElementById('mq').dispatchEvent(new Event('input'))`);
  await shot('3-members');
  const L = Object.values((await db('today/c/queue/modlog')) || {}).map(x => x.act);
  check('운영 기록(켬·승인·거절·메모·지움)', ['gateon', 'mapprove', 'mreject', 'mmemo', 'mdel'].every(a => L.includes(a)), L);
  // 🎟️ v0.1.299 입장 코드
  await js(`document.getElementById('ps-d').value = '7'; document.getElementById('ps-n').value = '3'; document.getElementById('ps-memo').value = '12월 신규'`);
  await click('#ps-go'); await sleep(500);
  let P = (await db('today/c/queue/passes')) || {}, PK = Object.keys(P);
  check('코드 3개 · 8자 · 7일 · 메모', PK.length === 3 && PK.every(k => /^[A-Z0-9]{8}$/.test(k) && P[k].d === 7 && P[k].memo === '12월 신규' && P[k].by === '시험'), P);
  check('방금 만든 코드 상자', (await js(`return document.querySelectorAll('#ps-new .code').length`)) === 3);
  const PX = (await db('today/passIdx')) || {};
  check('코드 → 서버 찾기 칸(기본 서버 passIdx)', PK.every(k => PX[k] === 'queue'), PX);
  check('코드 표 3줄(안 씀)', (await js(`return document.querySelectorAll('#ps tr').length`)) === 3);
  await shot('4-passes');
  await click(`[data-psdel="${PK[2]}"]`); await sleep(300);
  check('안 쓴 코드 지우기', (await db('today/c/queue/passes/' + PK[2])) === null);
  // 앱이 코드를 쓴 모양을 넣고(앱 쪽은 rules-gate-test·실제 앱으로 확인) 새로고침 → 표에 쓴 사람·회원 표에 기간
  await js(`const q = window.__db.today.c.queue; q.passes[${JSON.stringify(PK[0])}].u = 'p9'; q.passes[${JSON.stringify(PK[0])}].ua = Date.now(); q.members.p9 = { st: 'ok', n: '아라#KR1', at: Date.now(), code: ${JSON.stringify(PK[0])}, exp: Date.now() + 7 * 86400e3 };`);
  await click('#reload2'); await sleep(900); await click('nav.tabs button[data-t="members"]'); await sleep(300);
  check('쓴 코드는 「안 쓴 코드만」에서 빠짐', (await js(`return document.querySelectorAll('#ps tr').length`)) === 1);
  await js(`const c = document.getElementById('ps-unused'); c.checked = false; c.dispatchEvent(new Event('change'))`); await sleep(200);
  check('쓴 사람 이름이 코드 표에', (await js(`return document.getElementById('ps').textContent`)).includes('아라#KR1'));
  check('회원 표에 기간(7일 남음)', (await js(`return document.getElementById('mo').textContent`)).includes('7일 남음'));
  await js(`window.__prompts.push('3')`); await click('[data-mexp="p9"]'); await sleep(300);
  let e9 = await db(M + '/p9/exp');
  check('기간 바꾸기 = 지금부터 3일', e9 > Date.now() + 2.9 * 86400e3 && e9 < Date.now() + 3.1 * 86400e3, e9);
  await js(`window.__prompts.push('0')`); await click('[data-mexp="p9"]'); await sleep(300);
  check('기간 없음 = exp 지움', (await db(M + '/p9/exp')) === null && (await db(M + '/p9/st')) === 'ok');
  await js(`window.__db.today.c.queue.members.p9.exp = Date.now() - 1000;`); await click('#reload2'); await sleep(900); await click('nav.tabs button[data-t="members"]'); await sleep(300);
  check('기간 끝 표시', (await js(`return document.getElementById('mo').textContent`)).includes('기간 끝'));
  await shot('5-members-exp');
  const L2 = Object.values((await db('today/c/queue/modlog')) || {}).map(x => x.act);
  check('운영 기록(코드 만듦·지움·기간)', ['passmake', 'passdel', 'mexp'].every(a => L2.includes(a)), L2);
  await click('#gate-tg'); await sleep(400);
  check('끄기 = gate.on false', (await db('today/c/queue/gate/on')) === false);
  // 💬 v0.1.306 문의
  check('문의 탭 보임 · 답변 대기 2', !(await js(`return document.getElementById('tab-inq').classList.contains('hide')`)) && (await js(`return document.getElementById('inq-n').textContent`)) === '2');
  check('처리 끝난 지 1년 지난 문의 지워짐', (await db('today/inquiries/gu2/k2')) === null && !!(await db('today/inquiries/gu1/k1')));
  await click('nav.tabs button[data-t="inq"]'); await sleep(300);
  check('문의 카드 2장(게스트 표시 포함)', (await js(`return document.querySelectorAll('#iqs .iq').length`)) === 2 && (await js(`return document.getElementById('iqs').textContent`)).includes('게스트'));
  await js(`document.querySelector('[data-iqin="gu1/k1"]').value = '새 코드를 보내 드렸습니다'`); await click('[data-iqsend="gu1/k1"]'); await sleep(400);
  let iq = await db('today/inquiries/gu1/k1');
  check('답변 보내기 = reply·ra·rby·st done', iq.reply === '새 코드를 보내 드렸습니다' && iq.st === 'done' && iq.ra > 0 && iq.rby === '시험', iq);
  await click('[data-iqdone="gu3/k3"]'); await sleep(400);
  iq = await db('today/inquiries/gu3/k3');
  check('답변 없이 처리 끝', iq.st === 'done' && !iq.reply, iq);
  check('답변 대기 0 · 숫자 없음', (await js(`return document.getElementById('inq-n').textContent`)) === '' && (await js(`return document.querySelectorAll('#iqs .iq').length`)) === 0);
  await js(`const c = document.getElementById('iq-all'); c.checked = true; c.dispatchEvent(new Event('change'))`); await sleep(200);
  check('처리 끝난 것도 보기', (await js(`return document.querySelectorAll('#iqs .iq').length`)) === 2);
  await shot('6-inquiry');
  const L3 = Object.values((await db('today/c/queue/modlog')) || {}).concat(Object.values((await db('today/modlog')) || {})).map(x => x.act);
  check('운영 기록(문의 답변·처리 끝)', L3.includes('inqreply') && L3.includes('inqdone'), L3);
  // 🧭 사이드바 서버 카드 = 지금 서버 이름 · 누르면 목록 · 고르면 바뀜
  // 🏘️ 2026-12-02 사람 탭 = 이 서버 사람만(사장님: 큐 서버인데 왜 기본 서버 사람들이 있어?) — 계정은 모든 서버 공통 → 가입·접속·이 서버 기록·정지 등에 나온 사람만 · 이름으로 찾으면 모든 계정
  await js(`const A = window.__db.today.accounts; for (const [k, n] of [['p1','가람'],['p3','다온'],['x1','기본만1'],['x2','기본만2'],['x3','큐에서한판'],['x4','큐정지']]) A[k] = { name: n, tag: 'KR1', lastSeen: Date.now() - 3600e3 };
    const Q = window.__db.today.c.queue; Q.days = { '2026-12-01': { matches: { g1: { ids: { '큐에서한판': 'x3' }, teamA: ['큐에서한판'], teamB: [], winner: 'teamA' } } } }; Q.bans = { x4: { name: '큐정지', until: Date.now() + 86400e3 } };`);
  await click('#reload2'); await sleep(900); await click('nav.tabs button[data-t="people"]'); await sleep(1200);
  { const names = await js(`return [...document.querySelectorAll('#ppl tr[data-k]')].map(r => r.dataset.k).sort().join(',')`);
    check('🏘️ 큐 서버 사람 탭 = 회원·이 서버 기록·정지만(기본 서버 계정 빠짐)', !/x1|x2/.test(names) && /x3/.test(names) && /x4/.test(names) && /p1/.test(names) && /p3/.test(names), names);
    check('🏘️ 안내 줄', /이 서버 사람/.test(await js(`return document.getElementById('ppl-cap').textContent`)), await js(`return document.getElementById('ppl-cap').textContent`)); }
  await js(`const q = document.getElementById('q'); q.value = '기본만1'; q.dispatchEvent(new Event('input'))`); await sleep(300);
  check('🏘️ 이름으로 찾으면 모든 계정', (await js(`return [...document.querySelectorAll('#ppl tr[data-k]')].map(r => r.dataset.k).join(',')`)) === 'x1');
  await js(`const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input'))`);
  check('서버 카드 = 큐', (await js(`return document.getElementById('srv-nm').textContent`)) === '큐');
  await click('#srv-btn'); await sleep(200);
  check('서버 카드 목록 2개(기본 · 큐)', (await js(`return document.querySelectorAll('#srv-menu button').length`)) === 2 && !(await js(`return document.getElementById('srv-menu').classList.contains('hide')`)));
  await shot('7-server-menu');
  await click('#srv-menu button[data-v=""]'); await sleep(900);
  check('서버 카드로 기본 서버 고름', (await js(`return document.getElementById('srv-nm').textContent`)) === '투데이 내전(기본)');
  check('기본 서버 = 회원 탭 숨김', await js(`return document.getElementById('tab-mem').classList.contains('hide')`));
  check('화면 오류 없음', errs.length === 0, errs);
  console.log(`운영 보드 가입 승인 시험 · 통과 ${ok} · 실패 ${bad}`);
  fs.rmSync(dir, { recursive: true, force: true });
  app.exit(bad ? 1 : 0);
});
