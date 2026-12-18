// 운영 보드 화면 스크립트(2026-11-28 보안 점검: 페이지 안 인라인 스크립트를 파일로 뺌 = CSP가 인라인 실행을 막게) · 대회 계산은 tourney.js(window.tnTourney)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, initializeAuth, inMemoryPersistence, signInWithCustomToken, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const DB = 'https://today-naejeon-sohada-default-rtdb.asia-southeast1.firebasedatabase.app';
const fb = initializeApp({ apiKey: 'AIzaSyDhVbSzNQ306LUTcPo44Ru9G4_RqV9Dl_E', authDomain: 'today-naejeon-sohada.firebaseapp.com', projectId: 'today-naejeon-sohada' });
const auth = getAuth(fb);
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 🛡️ 2026-11-28 보안 점검 — 사람 키(계정 번호)는 이 모양만 · 신고의 「대상」은 신고한 사람이 적어 보내는 값이라 그대로 경로에 넣으면 안 됨(「../」로 다른 칸을 가리키게 할 수 있었음)
const PKEY = /^[A-Za-z0-9_-]{1,100}$/;
if (window.TT) window.TT.setImg('../img/tt/');   // 🧩 팀 플레이 유형 캐릭터 그림(docs/img/tt) · 보드 = docs/admin
const PERM = 9e15, ONLINE_MS = 60000, DAY_START_HOUR = 6;
let ME = null, S = {};   // S = 받은 자료
// 🏘️ v0.1.258 커뮤니티 공간 — CT = 고른 커뮤니티 칸(기본 = today · 다른 커뮤니티 = today/c/{id}) · 같이 쓰는 칸(계정·점수·디스코드·자리·설정·전체 운영자)은 today 그대로
//   주인·전체 운영자 = 모든 커뮤니티 · 커뮤니티 운영자 = 주인이 준 링크(…/admin/?c={id})로만 들어옴(자기 커뮤니티만)
let CT = 'today', COMM = null, COMMS = {}, BASEC = null;   // 🏘️ v0.1.349 BASEC = today/communities/_base(기본 커뮤니티 설정 칸 · 디스코드) · 목록엔 안 보임
const CQ = (new URLSearchParams(location.search).get('c') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || null;
const ADM = () => COMM ? `${CT}/admins` : 'today/admins';
// 🏘️ v0.1.259 커뮤니티 전용 서버 — today/communities/{id}.db = {url, key, proj}면 그 커뮤니티 칸(CT 아래)·자리(today/conns·config/connCap)는 그 서버
//   그 서버 로그인은 따로(같은 구글 계정이어도 서버마다 운영자 번호가 다름) · 운영자 = 그 서버의 today/admins/{번호}(전체) 또는 today/c/{id}/admins/{번호}
let CDB = null, CAUTH = null; const CAPPS = {};
const cdbOf = id => { const d = id && COMMS[id] && COMMS[id].db; return d && d.url && d.key && d.proj ? d : null; };
const onC = p => !!CDB && (p === CT || p.startsWith(CT + '/') || p === 'today/conns' || p.startsWith('today/conns/') || p === 'today/config/connCap');
function useCdb(d) {
  CDB = d || null; CAUTH = null; if (!CDB) return;
  if (!CAPPS[CDB.proj]) CAPPS[CDB.proj] = initializeApp({ apiKey: CDB.key, authDomain: CDB.proj + '.firebaseapp.com', projectId: CDB.proj }, 'c_' + CDB.proj);
  CAUTH = getAuth(CAPPS[CDB.proj]);
}
// 🧭 2026-11-29 서버 카드(사이드바) — 보이지 않는 <select id=comm>의 목록·값을 그대로 보여 주고 고르면 그 select에 change(예전 코드 그대로)
// 🏷️ 2026-12-11 선수에게 보이는 앱 이름 = 큐 서버면 「투데이 매치」(앱 main brandOf와 같음) · 그 밖 서버는 「투데이 내전」
const APPN = () => '투데이 매치';   // 2026-12-11 저녁 = 모든 서버
function srvMark(id, name) {
  const st = (window.TN_SERVERS || {})[id || ''] || {};
  return st.logo ? `<img src="../${esc(st.logo)}" alt="">` : esc((String(name || (id ? id : '투')).trim()[0] || '?').toUpperCase());
}
function renderSrv() {
  const sel = $('comm'), box = $('srv-box'); if (!sel || !box) return;
  const opts = [...sel.options].map(o => ({ v: o.value, t: o.textContent }));
  box.classList.toggle('hide', !opts.length);
  const cur = opts.find(o => o.v === (COMM || '')) || opts[0] || { v: '', t: '' };
  const name = cur.v ? cur.t : '투데이 내전(기본)';
  const st = (window.TN_SERVERS || {})[cur.v] || {};
  document.documentElement.style.setProperty('--sac', st.ac || '214,179,106');
  $('srv-mk').innerHTML = srvMark(cur.v, cur.v ? cur.t : '투');
  $('srv-nm').textContent = name + (cur.v && cdbOf(cur.v) ? '' : '');
  const solo = opts.length < 2; $('srv-btn').classList.toggle('solo', solo); $('srv-cr').hidden = solo;
  $('srv-menu').innerHTML = opts.map(o => `<button type="button" data-v="${esc(o.v)}" class="${o.v === (COMM || '') ? 'on' : ''}"><span class="srv-mk">${srvMark(o.v, o.v ? o.t : '투')}</span>${esc(o.v ? o.t : '투데이 내전(기본)')}<small>${o.v ? (cdbOf(o.v) ? '전용 서버' : '커뮤니티') : '기본'}</small></button>`).join('');
}
$('srv-btn').onclick = e => { e.stopPropagation(); if ($('srv-btn').classList.contains('solo')) return; $('srv-menu').classList.toggle('hide'); };
$('srv-menu').onclick = e => { const b = e.target.closest('button[data-v]'); if (!b) return; $('srv-menu').classList.add('hide'); const sel = $('comm'); if (sel.value === b.dataset.v) return; sel.value = b.dataset.v; sel.dispatchEvent(new Event('change')); };
document.addEventListener('click', e => { if (!e.target.closest('#srv-box')) $('srv-menu').classList.add('hide'); });
new MutationObserver(() => renderSrv()).observe($('comm'), { childList: true });
function setComm(id) { COMM = id || null; CT = COMM ? `today/c/${COMM}` : 'today'; useCdb(cdbOf(COMM)); const sel = $('comm'); if (sel) sel.value = COMM || ''; document.title = `투데이 매치 운영 보드${COMM ? ' · ' + ((COMMS[COMM] || {}).name || COMM) : ''}`; try { renderSrv(); } catch (_) {} }

// ── 서버 읽기·쓰기(운영자 표식) ──
async function api(method, path, body, q) {
  // 🛡️ 경로 검사: 빈 칸·「.」·「..」·물음표 등이 든 경로는 안 보냄 + 칸마다 주소용으로 바꿔서 보냄(서버 값이 경로에 섞여도 다른 칸으로 못 새게)
  if (typeof path !== 'string' || /[?#\\\u0000-\u001f]/.test(path) || path.split('/').some(x => !x || /^(\.|%2e){1,2}$/i.test(x))) throw new Error('잘못된 경로');
  path = path.split('/').map(encodeURIComponent).join('/');
  const c = onC(path), a = c ? CAUTH : auth;   // 🏘️ 전용 서버 칸이면 그 서버 · 그 서버 표식
  if (!a || !a.currentUser) throw new Error(c ? '커뮤니티 서버에 로그인해 주세요' : '로그인해 주세요');
  const tok = await a.currentUser.getIdToken();
  const r = await fetch(`${c ? CDB.url : DB}/${path}.json?auth=${tok}${q ? '&' + q : ''}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
  return j;
}
const get = p => api('GET', p);
function toast(msg, err, ms) { const t = $('toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : ''); clearTimeout(toast._t); toast._t = setTimeout(() => t.className = 'toast', ms || 3200); }

// 🎟️ v0.1.299 입장 코드(사장님: 매번 실시간 승인은 불편) — `${CT}/passes/{코드 8자}` = {d 기간 일수(0 = 없음), at, by, memo, u 쓴 계정, ua 쓴 때}
//   앱에서 회원이 넣으면 그 계정에 묶이고(한 번만) members.exp = 넣은 때 + d일 → 끝나면 저절로 보기만 · 여기서는 만들기·복사·안 쓴 코드 지우기
const PASS_AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeFmt = c => String(c).slice(0, 4) + '-' + String(c).slice(4);
const inviteUrl = c => `https://todaynaejeon.pages.dev/j/${codeFmt(c)}`;   // 🎟️ v0.1.307 초대장 · 전용 주소(Cloudflare Pages · tools/invite-build.cjs · 사장님: 아이디가 보이는 긴 링크 싫음) · 예전 join.html?c= 링크도 그대로 열림
const dLabel = d => d ? (d % 7 === 0 ? `${d / 7}주일` : `${d}일`) : '기간 없음';
const expLabel = m => m.st !== 'ok' ? '—' : !m.exp ? '제한 없음' : m.exp <= Date.now() ? '<b style="color:#ff9ca8">끝남</b> · ' + fmt(m.exp) : `${fmt(m.exp)}까지 · ${Math.ceil((m.exp - Date.now()) / 86400e3)}일 남음`;
let PS_NEW = [];
async function mkPasses(d, memos) {   // 코드 memos.length개(메모 = 칸마다 · 빈 글 = 메모 없음) → 코드 목록(memos와 같은 순서)
  const body = {}, list = [], have = S.passes || {}, now = Date.now();
  while (list.length < memos.length) {
    const r = crypto.getRandomValues(new Uint8Array(8)); let c = ''; for (const v of r) c += PASS_AB[v % PASS_AB.length];
    if (have[c] || body[c]) continue;
    const memo = String(memos[list.length] || '').slice(0, 40);
    body[c] = Object.assign({ d, at: now, by: ME.name.slice(0, 40) }, memo ? { memo } : {}); list.push(c);
  }
  await api('PATCH', `${CT}/passes`, body); S.passes = Object.assign({}, have, body);
  try { await api('PATCH', 'today/passIdx', Object.fromEntries(list.map(c => [c, COMM]))); } catch (er) { toast('코드는 만들었지만 서버 찾기 칸을 못 썼습니다 · 회원은 서버를 먼저 고른 뒤 방 목록 위 칸에 코드를 넣어야 합니다 · ' + er.message, true); }   // 🎟️ v0.1.300 코드 하나로 이 서버를 찾게(기본 서버)
  return list;
}
function renderPasses() {
  const P = Object.entries(S.passes || {}).filter(([k, p]) => p && /^[A-Z0-9]{8}$/.test(k));
  const unused = P.filter(([, p]) => !p.u), only = $('ps-unused').checked;
  $('ps-n2').textContent = `안 씀 ${unused.length}개 · 쓴 것 ${P.length - unused.length}개`;
  $('ps-new').innerHTML = PS_NEW.length ? `<div class="ps-new"><b>방금 만든 초대장 ${PS_NEW.length}개</b> <span class="mute">· 「코드  링크」 한 줄을 한 사람에게 하나씩 보내 주세요 · 링크를 열고 롤 로그인하면 그 계정에 묶입니다</span><div class="codes">${PS_NEW.map(c => `<span class="code">${codeFmt(c)}</span>`).join('')}</div><button class="btn sm gold" id="ps-inv">초대장 링크 다시 복사</button> <button class="btn sm" id="ps-copy">코드만 복사</button></div>` : '';
  const rows = (only ? unused : P).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  $('ps').innerHTML = rows.length ? rows.map(([k, p]) => `<tr><td><span class="code">${codeFmt(k)}</span></td><td>${dLabel(p.d)}</td><td class="mute">${fmt(p.at || 0)}${p.by ? ' · ' + esc(p.by) : ''}${p.memo ? '<br>' + esc(p.memo) : ''}</td>`
    + `<td>${p.u ? `<b>${esc(memName(p.u, (S.members || {})[p.u]))}</b> <span class="mute">${p.ua ? fmt(p.ua) : ''}</span>` : '<span class="tag gold">안 씀</span>'}</td>`
    + `<td style="text-align:right;white-space:nowrap">${p.u ? '' : `<button class="btn sm gold" data-psinv="${esc(k)}" title="이 코드의 초대장 링크 · 한 사람에게 하나씩">초대장</button> <button class="btn sm" data-pscopy="${esc(k)}">코드</button> <button class="btn sm" data-psdel="${esc(k)}">지우기</button>`}</td></tr>`).join('')
    : `<tr><td colspan="5" class="empty">${only && P.length ? '안 쓴 코드가 없습니다' : '아직 만든 코드가 없습니다'}</td></tr>`;
}
const copyText = t => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject(new Error('복사 안 됨'))).then(() => toast('복사했습니다'), () => toast('복사하지 못했습니다 · 직접 골라 복사해 주세요', true));
$('ps-unused').onchange = () => renderPasses();
// 📨 2026-12-13 디스코드로 초대장 보내기(사장님: 「초대장을 보내야 되는 인원 리스트가 있으면 디스코드로 · 1:1로 카톡 보내지 않게」) — 중계 /discord/dm(운영자만 · 이 서버 「디스코드 정하기」 서버의 회원에게만)
//   이름 목록 → 찾기(act find · 40명씩) → 고르고 확인 → 한 사람마다 코드 새로 만듦(메모 「디스코드 @아이디」) → 보내기(act send · 8명씩 · 중계가 한 명마다 1.2초) → 보냈으면 메모 「DM 보냄 @아이디」
//   DM 막힘(받는 사람이 서버 멤버 DM을 끔)·서버에 없음 = 그 줄에 「링크 복사」 · 글은 중계가 만듦(보드가 글을 못 넣음)
const DM = { rows: [], busy: false, sent: false, finding: false, again: false, found: {} };   // found = 적은 이름 → 찾은 결과(실패는 안 남김) · 이름을 더 붙여넣어도 새 이름만 찾음
// 📨 2026-12-17 초대하기 하나로(사장님: 「초대장을 만들고 보내는 게 2단계라 불편 · 합치거나 편하게」) — 모드 = 디스코드로 보내기(붙여넣으면 바로 찾음 → 보내기 = 코드 만들기까지) / 링크로 받기(만들면 바로 복사) · 기간은 하나
const IV = { mode: (() => { try { return localStorage.getItem('tn-ivm') === 'link' ? 'link' : 'dm'; } catch (_) { return 'dm'; } })() };
function renderIv() {
  if (!COMM) return;
  const cfg = dmCfg(), mode = cfg ? IV.mode : 'link', nm = (COMMS[COMM] || {}).name || COMM;
  for (const b of $('iv-mode').querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.ivm === mode);
    if (b.dataset.ivm === 'dm') { b.disabled = !cfg; b.title = cfg ? '' : '이 서버에 디스코드가 정해지지 않았습니다 · 설정 → 커뮤니티 「디스코드 정하기」'; }
  }
  $('iv-dm').classList.toggle('hide', mode !== 'dm'); $('iv-link').classList.toggle('hide', mode !== 'link');
  $('iv-sp').textContent = `${nm} 서버 · 한 사람에게 입장 코드 하나`;
  $('iv-note').textContent = mode === 'dm'
    ? `디스코드 이름을 붙여넣으면 봇이 「${cfg.n || '디스코드'}」 서버에서 바로 찾습니다 · 「보내기」를 누르면 한 사람마다 입장 코드를 새로 만들어 1:1 메시지로 보냅니다`
    : '만들면 「코드  초대장 링크」 줄이 바로 복사됩니다 · 카톡·디스코드 어디로든 한 사람에게 한 줄씩 보내 주세요' + (cfg ? '' : ' · 이 서버엔 디스코드가 정해지지 않아 링크로만 보낼 수 있습니다');
}
$('iv-mode').onclick = e => { const b = e.target.closest('button[data-ivm]'); if (!b || b.disabled) return; IV.mode = b.dataset.ivm; try { localStorage.setItem('tn-ivm', IV.mode); } catch (_) {} renderIv(); };
const dmCfg = () => { const c = COMM && COMMS[COMM]; return c && c.discord && c.discord.g ? c.discord : null; };
const dmWho = m => m ? (m.nick || m.gn || m.u) : '';
const dmPrev = u => { const P = Object.entries(S.passes || {}).filter(([, p]) => p && !p.u && p.memo && new RegExp('@' + u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$').test(p.memo)); return P.length ? P[0][0] : null; };   // 전에 이 사람에게 만든(안 쓴) 코드
const DM_ERR = { dm_closed: ['gold', 'DM 막힘'], not_member: ['ban', '서버에 없음'], used: ['ban', '코드 이미 씀'], bad_code: ['ban', '코드 없음'], rate: ['gold', '잠시 막힘 · 다시'] };
async function dmPost(body) {
  if (_tnPx === undefined) { try { _tnPx = (await get('today/config/clipProxy')) || null; } catch (_) { _tnPx = null; } }
  if (!_tnPx) throw new Error('중계 주소가 없습니다');
  const h = { 'content-type': 'application/json', 'x-tn-app': 'today-naejeon', authorization: 'Bearer ' + await auth.currentUser.getIdToken() };
  if (CDB && CAUTH && CAUTH.currentUser) h['x-tn-ctok'] = await CAUTH.currentUser.getIdToken();
  const r = await fetch(String(_tnPx).replace(/\/$/, '') + '/discord/dm', { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ c: COMM }, body)) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.err) throw new Error(r.status === 403 ? '운영자 확인에 실패했습니다' : j && j.err === 'no discord' ? '이 서버에 디스코드가 정해지지 않았습니다' : r.status === 404 ? '중계가 아직 이 기능을 모릅니다(중계 업데이트 필요)' : (j && j.err) || ('HTTP ' + r.status));
  return j;
}
function renderDm() {
  if (!COMM) return;
  renderIv();
  const R = DM.rows, on = R.filter(r => r.on && r.pick && !r.res);
  $('dm-names').readOnly = DM.busy;
  const n = c => R.filter(c).length;
  if (!R.length) { $('dm-list').innerHTML = ''; $('dm-n').textContent = DM.finding ? '디스코드에서 찾는 중…' : ''; return; }
  $('dm-n').textContent = DM.finding ? `디스코드에서 찾는 중… · 지금까지 ${n(r => r.pick)}명 찾음` : `찾음 ${n(r => r.pick)}명 · 못 찾음 ${n(r => !r.pick && (r.st === 'none' || r.st === 'rate' || r.st === 'err'))}명${n(r => r.st === 'many' && !r.pick) ? ` · 고르기 ${n(r => r.st === 'many' && !r.pick)}명` : ''}`;
  const row = (r, i) => {
    const m = r.m.find(x => x.id === r.pick) || null;
    const who = r.st === 'many' && !r.res
      ? `<select data-dmpick="${i}"${DM.busy ? ' disabled' : ''}><option value="">누구인지 고르기 (${r.m.length}명)</option>${r.m.map(x => `<option value="${esc(x.id)}"${x.id === r.pick ? ' selected' : ''}>${esc(dmWho(x))} @${esc(x.u)}</option>`).join('')}</select>`
      : m ? `<span class="who">${m.av ? `<img src="${esc(m.av)}" alt="">` : '<i></i>'}<b title="${esc(dmWho(m))}">${esc(dmWho(m))}</b><small>@${esc(m.u)}</small></span>` : '<span class="mute">—</span>';
    let st;
    if (r.dup) st = '<span class="tag ban">위와 같은 사람</span>';
    else if (r.res === 'ok') st = '<span class="tag teal">보냄</span>';
    else if (r.res) { const e = DM_ERR[r.res] || ['ban', '못 보냄']; st = `<span class="tag ${e[0]}" title="${esc(r.res)}">${e[1]}</span>`; }
    else if (r.st === 'none') st = '<span class="tag ban">못 찾음</span>';
    else if (r.st === 'rate' || r.st === 'err') st = '<span class="tag ban">찾기 실패</span>';
    else if (r.st === 'many' && !r.pick) st = '<span class="tag gold">여러 명</span>';
    else if (r.st === 'maybe') st = '<span class="tag gold" title="이름이 딱 맞지는 않음 · 맞는 사람인지 확인">비슷한 이름</span>';
    else st = '<span class="tag teal">찾음</span>';
    if (r.prev && !r.res) st += ` <span class="mute" title="이 사람에게 전에 만든 코드가 아직 안 쓰였습니다">전에 보냄 ${codeFmt(r.prev)}</span>`;
    const act = r.code && r.res && r.res !== 'ok' ? `<button class="btn sm gold" data-dmlink="${i}" title="이 사람에게 직접 보낼 초대장 링크">링크 복사</button>` : '';
    const ck = r.pick && !r.res ? `<input type="checkbox" data-dmon="${i}"${r.on ? ' checked' : ''}${DM.busy ? ' disabled' : ''}>` : '';
    return `<tr class="${r.pick && !r.on && !r.res ? 'off' : ''}"><td>${ck}</td><td class="q" title="${esc(r.q0)}">${esc(r.q0)}</td><td>${who}</td><td>${st}</td><td style="text-align:right;white-space:nowrap">${act}</td></tr>`;
  };
  const failed = R.filter(r => r.code && r.res && r.res !== 'ok'), retry = R.filter(r => !r.res && (r.st === 'rate' || r.st === 'err')).length;
  $('dm-list').innerHTML = `<table class="ps-t dm-t"><thead><tr><th></th><th>적은 이름</th><th>디스코드</th><th>상태</th><th></th></tr></thead><tbody>${R.map(row).join('')}</tbody></table>`
    + `<div class="dm-foot"><button class="btn gold" id="dm-send"${DM.busy || DM.finding || !on.length ? ' disabled' : ''}>${DM.busy ? '보내는 중…' : `${on.length}명에게 보내기`}</button>`
    + (retry && !DM.finding && !DM.busy ? `<button class="btn" id="dm-retry">못 찾은 ${retry}명 다시 찾기</button>` : '')
    + (failed.length ? `<button class="btn" id="dm-fail">못 보낸 ${failed.length}명 링크 모두 복사</button>` : '')
    + `<span class="mute">${DM.busy ? '한 사람에 1초 남짓 · 창을 닫지 마세요' : `기간 ${dLabel(Number($('iv-d').value) || 0)} · 코드 메모에 디스코드 아이디가 남음`}</span></div>`;
}
async function dmFind(retry) {
  if (DM.busy || !dmCfg()) return;
  if (DM.finding) { DM.again = true; return; }
  const qs = [...new Set(($('dm-names').value || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean))];
  if (qs.length > 80) { toast(`한 번에 80명까지입니다 (지금 ${qs.length}명)`, true); return; }
  if (DM.sent) { DM.sent = false; DM.rows = []; }   // 보낸 뒤 이름을 고치면 새 목록(보낸 사람은 「전에 보냄」으로 보임)
  if (retry) for (const q of qs) { const f = DM.found[q]; if (f && (f.st === 'rate' || f.st === 'err')) delete DM.found[q]; }
  const need = qs.filter(q => !DM.found[q]);
  let fail = null;
  if (need.length) {
    DM.finding = true; renderDm();
    try {
      for (let i = 0; i < need.length; i += 40) {
        const j = await dmPost({ act: 'find', names: need.slice(i, i + 40) });
        for (const x of j.r || []) { const f = { why: x.why || '', st: x.st, m: x.m || [] }; if (f.st !== 'rate' && f.st !== 'err') DM.found[x.q] = f; else DM.found[x.q] = Object.assign(f, { tmp: 1 }); }
      }
    } catch (e) { fail = e; }
    DM.finding = false;
  }
  const old = new Map(DM.rows.map(r => [r.q0, r])), seen = new Set(), rows = [];
  for (const q of qs) {
    const o = old.get(q), f = DM.found[q] || { why: '', st: 'err', m: [] };
    const r = o && !o.dup && o.m === f.m ? o : { q0: q, why: f.why, st: f.st, m: f.m, pick: f.m.length === 1 && f.st !== 'many' ? f.m[0].id : '', on: null, code: '', res: '' };
    r.dup = false;
    if (r.pick && seen.has(r.pick)) { r.dup = true; r.pick = ''; r.on = false; }   // 같은 사람을 두 번 적었으면 한 번만
    if (r.pick) seen.add(r.pick);
    if (r.on === null) { const m = r.m.find(x => x.id === r.pick); r.prev = m ? dmPrev(m.u) : null; r.on = !!r.pick && r.st === 'ok' && !r.prev; }   // 전에 코드를 받은(안 쓴) 사람은 기본으로 빼 둠
    rows.push(r);
  }
  for (const q of Object.keys(DM.found)) if (DM.found[q].tmp) delete DM.found[q];   // 막힘·실패는 다음에 다시 찾음
  DM.rows = rows;
  if (fail) toast('디스코드에서 찾지 못했습니다 · ' + fail.message, true);
  else if (need.length && rows.some(r => r.why === 'intent' && !r.pick)) toast('별명 앞에 다른 글자(예: 92/)가 붙은 사람은 못 찾았습니다 · 디스코드 사용자 이름이나 별명 맨 앞부분으로 적어 주세요', true);   // 🔎 2026-12-13 봇에 회원 목록 권한(Server Members Intent)이 없을 때
  renderDm();
  if (DM.again) { DM.again = false; dmFind(); }
}
let _dmT = 0;
$('dm-names').oninput = () => { clearTimeout(_dmT); _dmT = setTimeout(() => dmFind(), 900); };
$('dm-names').onblur = () => { if (_dmT) { clearTimeout(_dmT); _dmT = 0; dmFind(); } };
$('iv-d').onchange = () => renderDm();
$('dm-list').onchange = e => {
  const t = e.target, R = DM.rows;
  if (t.dataset.dmon) { R[+t.dataset.dmon].on = t.checked; renderDm(); }
  else if (t.dataset.dmpick) {
    const r = R[+t.dataset.dmpick], id = t.value;
    if (id && R.some((x, k) => x !== r && x.pick === id)) { toast('이미 목록에 있는 사람입니다', true); t.value = r.pick; return; }
    r.pick = id; const m = r.m.find(x => x.id === id); r.prev = m ? dmPrev(m.u) : null; r.on = !!id && !r.prev; renderDm();
  }
};
$('dm-list').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'dm-retry') { dmFind(true); return; }
  if (b.dataset.dmlink) { copyText(inviteUrl(DM.rows[+b.dataset.dmlink].code)); return; }
  if (b.id === 'dm-fail') {
    copyText(DM.rows.filter(r => r.code && r.res && r.res !== 'ok').map(r => { const m = r.m.find(x => x.id === r.pick); return `@${m ? m.u : r.q0}  ${inviteUrl(r.code)}`; }).join('\n')); return;
  }
  if (b.id !== 'dm-send' || DM.busy) return;
  if (DM.finding) return;
  const go = DM.rows.filter(r => r.on && r.pick && !r.res), d = Number($('iv-d').value) || 0, nm = (COMMS[COMM] || {}).name || COMM;
  if (!go.length) return;
  if (!confirm(`${go.length}명에게 디스코드 1:1 메시지로 ${nm} 서버 초대장을 보낼까요?\n\n한 사람마다 입장 코드를 새로 만듭니다 · 기간 ${dLabel(d)}\nDM을 막아 둔 사람은 못 받으니, 끝나면 그 사람만 링크를 직접 보내 주세요`)) return;
  DM.busy = true; renderDm();
  let ok = 0, bad = 0;
  try {
    const mm = go.map(r => r.m.find(x => x.id === r.pick));
    const codes = await mkPasses(d, mm.map(m => `디스코드 @${m.u}`)); go.forEach((r, k) => { r.code = codes[k]; });
    for (let i = 0; i < go.length; i += 8) {
      const part = go.slice(i, i + 8);
      let j = null; try { j = await dmPost({ act: 'send', items: part.map(r => ({ id: r.pick, code: r.code })) }); } catch (er) { toast('보내다 멈췄습니다 · ' + er.message, true); }
      for (const r of part) {
        const x = j && (j.r || []).find(y => y.id === r.pick && y.code === r.code);
        r.res = x ? (x.ok ? 'ok' : String(x.err || 'err')) : 'err';
        if (r.res === 'ok') { ok++; const m = r.m.find(y => y.id === r.pick); try { await api('PATCH', `${CT}/passes/${r.code}`, { memo: `DM 보냄 @${m.u}`.slice(0, 40) }); S.passes[r.code].memo = `DM 보냄 @${m.u}`.slice(0, 40); } catch (_) {} } else bad++;
      }
      renderDm();
      if (!j) break;
    }
    for (const r of go) if (!r.res) { r.res = 'err'; bad++; }
    await logIt({ act: 'passdm', target: COMM, name: `${ok}명 보냄${bad ? ` · ${bad}명 못 보냄` : ''} · ${dLabel(d)}` });
  } catch (er) { toast('초대장을 보내지 못했습니다 · ' + er.message, true); }
  DM.busy = false; DM.sent = true; renderPasses(); renderDm();
  toast(bad ? `${ok}명 보냈고 ${bad}명은 못 보냈습니다 · 그 줄의 「링크 복사」로 직접 보내 주세요` : `${ok}명에게 보냈습니다`, !!bad, 5000);
};
// 🛂 v0.1.298 가입 승인(커뮤니티 서버만 · 기본 서버엔 없음) — `${CT}/gate` = {on, at, by} · `${CT}/members/{계정 번호}` = {st wait|ok|no, n 「이름#태그」, at 신청, by 승인한 운영자, ra, memo ≤60}
//   켜면 앱이 승인된 사람만 방에 들여보냄(서버 규칙도 같이) · 신청은 앱이 롤 로그인 때 저절로 씀 · 거절 기록은 30일 뒤 보드를 열 때 지움
const MST = { wait: '기다림', ok: '승인', no: '거절' };
const memName = (k, m) => (m && m.n) || ((S.accounts && S.accounts[k] && S.accounts[k].name) ? `${S.accounts[k].name}#${S.accounts[k].tag || ''}` : k.slice(0, 8));
function renderMembers() {
  const tab = $('tab-mem'); tab.classList.toggle('hide', !COMM);
  if (!COMM) return;
  const G = S.gate || {}, on = G.on === true, M = S.members || {};
  const all = Object.entries(M).filter(([k, m]) => m && PKEY.test(k));
  const wait = all.filter(([, m]) => m.st === 'wait').sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
  const rest = all.filter(([, m]) => m.st !== 'wait');
  $('mem-n').textContent = on && wait.length ? wait.length : '';
  $('gate-sp').textContent = G.at ? `${G.on ? '켬' : '끔'} · ${G.by || ''} · ${fmt(G.at)}` : '';
  $('gate-box').innerHTML = `<div class="gt${on ? ' on' : ''}"><span class="st"><i></i>${on ? '입장 코드 필요 · 켜짐' : '입장 코드 필요 · 꺼짐'}</span>`
    + `<p>${on ? '입장 코드를 쓴 사람만 방에 들어갑니다 · 코드의 기간이 끝나면 저절로 보기만' : '켜면 입장 코드를 쓴 사람만 방에 들어갑니다 · 지금은 초대 코드만 있으면 누구나'}</p>`
    + `<button class="btn${on ? '' : ' gold'}" id="gate-tg">${on ? '끄기' : '켜기'}</button></div>`;
  $('mw-sec').classList.toggle('hide', !wait.length);   // 🎟️ v0.1.300 승인 기다림은 옛 신청이 남아 있을 때만(이제 입장 코드로 들어옴)
  $('mw-n').textContent = wait.length ? `${wait.length}명 · 먼저 신청한 순` : '';
  $('mw').innerHTML = wait.length ? `<div class="mw">${wait.map(([k, m]) => `<div class="m"><span class="t"><b title="${esc(memName(k, m))}">${esc(memName(k, m))}</b><small>${fmt(m.at || 0)} 신청</small></span><button class="btn sm gold" data-mok="${esc(k)}">승인</button><button class="btn sm" data-mno="${esc(k)}">거절</button></div>`).join('')}</div>`
    + (wait.length > 1 ? `<button class="btn sm mw-all" id="mw-all">기다리는 ${wait.length}명 모두 승인</button>` : '')
    : `<div class="empty">${on ? '기다리는 사람이 없습니다' : '승인 받기를 켜면 신청이 여기 모입니다'}</div>`;
  const q = ($('mq').value || '').trim().toLowerCase();
  const rows = rest.filter(([k, m]) => !q || memName(k, m).toLowerCase().includes(q)).sort((a, b) => (a[1].st === 'no') - (b[1].st === 'no') || (b[1].ra || 0) - (a[1].ra || 0));
  $('mo-n').textContent = `승인 ${rest.filter(([, m]) => m.st === 'ok').length}명 · 거절 ${rest.filter(([, m]) => m.st === 'no').length}명`;
  $('mo').innerHTML = rows.length ? rows.map(([k, m]) => `<tr><td><b>${esc(memName(k, m))}</b></td><td><span class="tag ${m.st === 'ok' ? (m.exp && m.exp <= Date.now() ? 'gold' : 'teal') : 'ban'}">${m.st === 'ok' && m.exp && m.exp <= Date.now() ? '기간 끝' : MST[m.st] || esc(m.st)}</span></td>`
    + `<td class="mute">${expLabel(m)}</td><td class="mute">${m.code ? `코드 ${codeFmt(esc(m.code))} · ${fmt(m.at || 0)}` : `${m.ra ? fmt(m.ra) : '—'}${m.by ? ' · ' + esc(m.by) : ''}`}</td><td class="mute">${esc(m.memo || '')}</td>`
    + `<td style="text-align:right;white-space:nowrap"><button class="btn sm" data-mmemo="${esc(k)}">메모</button> ${m.st === 'ok' ? `<button class="btn sm" data-mexp="${esc(k)}" title="지금부터 며칠 더 쓸 수 있게 · 0 = 기간 없음">기간</button> ` : ''}${m.st === 'ok' ? `<button class="btn sm" data-mno="${esc(k)}">승인 취소</button>` : `<button class="btn sm gold" data-mok="${esc(k)}">승인</button>`} <button class="btn sm" data-mdel="${esc(k)}" title="기록을 지움 · 다시 롤 로그인하면 새로 신청됩니다">지우기</button></td></tr>`).join('')
    : `<tr><td colspan="6" class="empty">${q ? '찾는 회원이 없습니다' : '아직 승인하거나 거절한 사람이 없습니다'}</td></tr>`;
  renderPasses(); renderDm();
}
async function memSet(k, st, quiet) {
  const m = (S.members || {})[k]; if (!m || !PKEY.test(k)) return;
  const nm = memName(k, m);
  if (st === 'no' && !quiet && !confirm(`${nm}님을 ${m.st === 'ok' ? '승인 취소' : '거절'}할까요?\n방에 들어가지 못하고 보기만 할 수 있습니다${m.st === 'ok' ? ' · 방에 있으면 곧 나가집니다' : ''}`)) return false;
  const v = { st, by: ME.name.slice(0, 40), ra: Date.now() };
  if (st === 'ok' && m.exp && m.exp <= Date.now()) v.exp = null;   // 끝난 기간을 운영진이 다시 승인 = 기간 없음(기간은 「기간」 버튼)
  await api('PATCH', `${CT}/members/${k}`, v); Object.assign(m, v); if (v.exp === null) delete m.exp;
  await logIt({ act: st === 'ok' ? 'mapprove' : 'mreject', target: k, name: nm.slice(0, 60) });
  return true;
}
$('mq').oninput = () => renderMembers();
// 🗑️ 2026-12-03 서버 소개 페이지(/s/서버 · today/c/{서버}/page) 편집 뺌(사장님: 필요 없는 것 정리 · 초대장이 설치 안내를 맡음)
$('sec-mem').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.id === 'gate-tg') {
      const on = !(S.gate && S.gate.on === true), name = (COMMS[COMM] || {}).name || COMM;
      if (!confirm(on ? `「${name}」 서버에 입장 코드를 켤까요?\n\n켜면 입장 코드를 쓴 사람만 방에 들어갑니다 · 이미 이 서버를 쓰던 사람도 코드를 넣어야 하니, 먼저 아래 「입장 코드」에서 코드를 만들어 나눠 주세요` : `「${name}」 서버의 입장 코드를 끌까요?\n코드 없이도 누구나 방에 들어갑니다 · 회원 기록·만든 코드는 그대로 남습니다`)) return;
      const g = { on, at: Date.now(), by: ME.name.slice(0, 40) };
      await api('PUT', `${CT}/gate`, g); S.gate = g; await logIt({ act: on ? 'gateon' : 'gateoff', target: COMM });
      toast(on ? '입장 코드를 켰습니다' : '입장 코드를 껐습니다');
    } else if (b.id === 'mw-all') {
      const W = Object.entries(S.members || {}).filter(([k, m]) => m && m.st === 'wait' && PKEY.test(k));
      if (!confirm(`기다리는 ${W.length}명을 모두 승인할까요?`)) return;
      for (const [k] of W) await memSet(k, 'ok');
      toast(`${W.length}명 승인했습니다`);
    } else if (b.id === 'ps-go') {
      const d = Number($('iv-d').value) || 0, n = Math.max(1, Math.min(50, Math.floor(Number($('ps-n').value) || 1))), memo = $('ps-memo').value.trim().slice(0, 40);
      if (n > 10 && !confirm(`초대장 링크 ${n}개를 한 번에 만들까요?\n기간 ${dLabel(d)} · 코드 하나 = 한 계정`)) return;   // 📨 2026-12-17 많을 때만 묻고 바로 복사(사장님: 2단계 불편)
      b.disabled = true;
      try { PS_NEW = await mkPasses(d, Array(n).fill(memo)); } finally { b.disabled = false; }
      await logIt({ act: 'passmake', target: COMM, name: `${n}개 · ${dLabel(d)}`, reason: memo || undefined });
      let cp = false; try { await navigator.clipboard.writeText(PS_NEW.map(c => `${codeFmt(c)}  ${inviteUrl(c)}`).join('\n')); cp = true; } catch (_) {}
      toast(cp ? `초대장 링크 ${n}개를 만들고 복사했습니다 · 한 사람에게 한 줄씩 보내 주세요` : `초대장 링크 ${n}개를 만들었습니다 · 「초대장 링크 다시 복사」를 눌러 주세요`, !cp, 5000);
    } else if (b.id === 'ps-copy') { copyText(PS_NEW.map(codeFmt).join('\n')); return; }
    else if (b.id === 'ps-inv') { copyText(PS_NEW.map(c => `${codeFmt(c)}  ${inviteUrl(c)}`).join('\n')); return; }   // 🎟️ 한 줄에 한 사람
    else if (b.dataset.psinv) { copyText(inviteUrl(b.dataset.psinv)); return; }
    else if (b.dataset.pscopy) { copyText(codeFmt(b.dataset.pscopy)); return; }
    else if (b.dataset.psdel) {
      const k = b.dataset.psdel, p = (S.passes || {})[k]; if (!p || p.u || !/^[A-Z0-9]{8}$/.test(k)) return;
      if (!confirm(`입장 코드 ${codeFmt(k)}를 지울까요?\n아직 안 쓴 코드라 지우면 아무도 못 씁니다`)) return;
      await api('DELETE', `${CT}/passes/${k}`); delete S.passes[k]; PS_NEW = PS_NEW.filter(x => x !== k);
      await logIt({ act: 'passdel', target: COMM, name: codeFmt(k) });
    } else if (b.dataset.mexp) {
      const k = b.dataset.mexp, m = (S.members || {})[k]; if (!m || !PKEY.test(k)) return;
      const t = prompt(`${memName(k, m)} · 지금부터 며칠 쓸 수 있게 할까요? (0 = 기간 없음)`, '7'); if (t === null) return;
      const d = Math.floor(Number(t)); if (!(d >= 0 && d <= 365)) { toast('0~365 사이 숫자로 넣어 주세요', true); return; }
      const v = { st: 'ok', exp: d ? Date.now() + d * 86400e3 : null, by: ME.name.slice(0, 40), ra: Date.now() };
      await api('PATCH', `${CT}/members/${k}`, v); Object.assign(m, v); if (!d) delete m.exp;
      await logIt({ act: 'mexp', target: k, name: memName(k, m).slice(0, 60), reason: d ? `${d}일` : '기간 없음' });
      toast(d ? `${fmt(m.exp)}까지로 바꿨습니다` : '기간 없이 바꿨습니다');
    } else if (b.dataset.mok) { await memSet(b.dataset.mok, 'ok'); toast('승인했습니다'); }
    else if (b.dataset.mno) { if (await memSet(b.dataset.mno, 'no')) toast('바꿨습니다'); }
    else if (b.dataset.mmemo) {
      const k = b.dataset.mmemo, m = (S.members || {})[k]; if (!m || !PKEY.test(k)) return;
      const t = prompt(`${memName(k, m)} 메모(60자 · 운영진만 봄 · 개인 신상·욕설은 적지 마세요)`, m.memo || ''); if (t === null) return;
      const memo = t.trim().slice(0, 60);
      await api(memo ? 'PUT' : 'DELETE', `${CT}/members/${k}/memo`, memo ? memo : undefined); if (memo) m.memo = memo; else delete m.memo;
      await logIt({ act: 'mmemo', target: k, name: memName(k, m).slice(0, 60) });
    } else if (b.dataset.mdel) {
      const k = b.dataset.mdel, m = (S.members || {})[k]; if (!m || !PKEY.test(k)) return;
      if (!confirm(`${memName(k, m)}님의 가입 기록을 지울까요?\n승인 받기가 켜져 있으면 다음에 롤 로그인할 때 새로 신청됩니다`)) return;
      await api('DELETE', `${CT}/members/${k}`); delete S.members[k];
      await logIt({ act: 'mdel', target: k, name: memName(k, m).slice(0, 60) });
    } else return;
    renderMembers();
  } catch (er) { toast('하지 못했습니다 · ' + er.message, true); }
};
async function pruneMembers() {   // 개인정보 처리방침 · 보드를 열 때 = 거절한 지 30일 · 이용 기간이 끝난 지 30일 지난 가입 기록 + 그 계정이 더는 안 쓰는 지 30일 지난 「쓴 코드」를 지움
  const M30 = Date.now() - 30 * 86400e3;
  const old = Object.entries(S.members || {}).filter(([k, m]) => m && PKEY.test(k) && ((m.st === 'no' && m.ra && m.ra < M30) || (m.st === 'ok' && m.exp && m.exp < M30)));
  for (const [k] of old) { try { await api('DELETE', `${CT}/members/${k}`); delete S.members[k]; } catch (_) {} }
  const used = Object.entries(S.passes || {}).filter(([c, p]) => p && p.u && /^[A-Z0-9]{8}$/.test(c) && (p.ua || 0) < M30 && !((S.members || {})[p.u] && S.members[p.u].code === c));
  for (const [c] of used) { try { await api('DELETE', `${CT}/passes/${c}`); delete S.passes[c]; } catch (_) {} }
  if (old.length || used.length) renderMembers();
}

// 💬 v0.1.306 문의(앱 ⚙ → 계정 → 문의하기) — 기본 서버 today/inquiries/{보낸 사람 번호}/{키} = {at, cat, text, st open|done, name, app, c, reply, ra, rby}
//   전체 운영자만(커뮤니티 운영자는 못 읽음) · 답변 = reply·ra·rby + st done(앱 「내 문의」에 보임 · ⚙ 점) · 처리 끝난 지 1년 지난 문의는 보드를 열 때 지움(개인정보 처리방침)
function inqAll() { const out = []; for (const [u, m] of Object.entries(S.inq || {})) if (PKEY.test(u)) for (const [k, x] of Object.entries(m || {})) if (x && x.at && PKEY.test(k)) out.push(Object.assign({ u, k }, x)); return out; }
function renderInq() {
  const tab = $('tab-inq'); tab.classList.toggle('hide', !(ME && ME.global));
  if (!(ME && ME.global)) return;
  const L = inqAll(), open = L.filter(x => x.st !== 'done'), all = $('iq-all').checked;
  $('inq-n').textContent = open.length || '';
  $('iq-sp').textContent = `답변 대기 ${open.length}건 · 전체 ${L.length}건`;
  const rows = (all ? L : open).sort((a, b) => (a.st === 'done') - (b.st === 'done') || b.at - a.at);
  $('iqs').innerHTML = rows.length ? rows.map(x => `<div class="iq ${x.st === 'done' ? 'done' : 'open'}"><div class="top"><b>${esc(x.name || '게스트(롤 로그인 전)')}</b><span class="tag gold">${esc(x.cat)}</span>${x.c ? `<span class="tag">서버 ${esc((COMMS[x.c] || {}).name || x.c)}</span>` : ''}${x.app ? `<span class="mute">v${esc(x.app)}</span>` : ''}<span class="sp">${fmt(x.at)}</span></div>`
    + `<div class="q">${esc(x.text)}</div>`
    + (x.reply ? `<div class="a"><b>답변</b> <span class="mute">${fmt(x.ra || 0)}${x.rby ? ' · ' + esc(x.rby) : ''}</span>\n${esc(x.reply)}</div>` : '')
    + (x.st === 'done' ? '' : `<textarea maxlength="1000" data-iqin="${esc(x.u)}/${esc(x.k)}" placeholder="답변(앱의 「내 문의」에 보입니다 · 1000자)"></textarea><div class="acts"><button class="btn sm" data-iqdone="${esc(x.u)}/${esc(x.k)}">답변 없이 처리 끝</button><button class="btn sm gold" data-iqsend="${esc(x.u)}/${esc(x.k)}">답변 보내기</button></div>`)
    + '</div>').join('') : `<div class="empty">${all ? '문의가 없습니다' : '답변을 기다리는 문의가 없습니다'}</div>`;
}
$('iq-all').onchange = () => renderInq();
$('sec-inq').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.iqsend || b.dataset.iqdone; if (!id) return;
  const [u, k] = id.split('/'); if (!PKEY.test(u || '') || !PKEY.test(k || '')) return;
  const x = ((S.inq || {})[u] || {})[k]; if (!x) return;
  try {
    let v;
    if (b.dataset.iqsend) {
      const ta = document.querySelector(`[data-iqin="${CSS.escape(id)}"]`), t = ta ? ta.value.trim().slice(0, 1000) : '';
      if (!t) { toast('답변을 적어 주세요', true); return; }
      v = { reply: t, ra: Date.now(), rby: ME.name.slice(0, 40), st: 'done' };
    } else { if (!confirm('답변 없이 처리 끝으로 둘까요?')) return; v = { st: 'done', ra: Date.now(), rby: ME.name.slice(0, 40) }; }
    await api('PATCH', `today/inquiries/${u}/${k}`, v); Object.assign(x, v);
    await logIt({ act: b.dataset.iqsend ? 'inqreply' : 'inqdone', target: u, name: (x.name || '게스트').slice(0, 60), reason: String(x.cat || '') });
    toast(b.dataset.iqsend ? '답변을 보냈습니다' : '처리 끝으로 바꿨습니다'); renderInq();
  } catch (er) { toast('하지 못했습니다 · ' + er.message, true); }
};
async function pruneInq() {   // 처리 끝난 지 1년 지난 문의 지움
  const Y = Date.now() - 365 * 86400e3; let n = 0;
  for (const x of inqAll()) if (x.st === 'done' && (x.ra || x.at) < Y) { try { await api('DELETE', `today/inquiries/${x.u}/${x.k}`); delete S.inq[x.u][x.k]; n++; } catch (_) {} }
  if (n) renderInq();
}

// 🩺 v0.1.329 앱 오류(앱이 저절로 보냄) — 기본 서버 today/errors/{UTC 날짜}/{키} = {at, kind, where, msg, stack, v, os, sc, mon, res, lol, mem, loc, c, up}
//   전체 운영자만 · 같은 오류(종류·화면·글 앞부분)끼리 묶어 몇 번·몇 버전·어떤 PC 환경인지 · 30일 지난 날은 보드를 열 때 지움(개인정보 처리방침)
const ER_KIND = { main: '앱 본체 오류', promise: '앱 본체(처리 안 된 실패)', renderer: '화면 오류', gone: '화면이 꺼짐', child: '보조 프로세스 꺼짐', load: '화면 안 열림', hang: '응답 없음' };
const erDay = n => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);
async function loadErrs() {   // 최근 30일 날짜 칸만(날짜 목록 = shallow)
  const days = await api('GET', 'today/errors', undefined, 'shallow=true').catch(() => null); if (!days) return {};
  const keep = Object.keys(days).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= erDay(30)), out = {};
  await Promise.all(keep.map(async d => { out[d] = (await get(`today/errors/${d}`).catch(() => null)) || {}; }));
  return out;
}
function renderErrs() {
  const tab = $('tab-err'); tab.classList.toggle('hide', !(ME && ME.global)); if (!(ME && ME.global)) return;
  const n = Number($('er-days').value) || 7, from = erDay(n - 1), groups = {}; let total = 0;
  for (const [d, m] of Object.entries(S.errs || {})) { if (d < from) continue; for (const [k, x] of Object.entries(m || {})) { if (!x || !x.at) continue; total++;
    const sig = `${x.kind}|${x.where || ''}|${String(x.msg || '').slice(0, 120)}`, g = groups[sig] = groups[sig] || { kind: x.kind, where: x.where || '', msg: x.msg || '', stack: x.stack || '', n: 0, first: x.at, last: x.at, v: {}, os: {}, sc: {}, mon: {}, lol: {}, c: {}, keys: [] };
    g.n++; g.first = Math.min(g.first, x.at); g.last = Math.max(g.last, x.at); g.keys.push(`${d}/${k}`); if (x.stack && !g.stack) g.stack = x.stack;
    const inc = (o, v) => { if (v == null || v === '') return; o[v] = (o[v] || 0) + 1; }; inc(g.v, x.v); inc(g.os, x.os); inc(g.sc, x.sc != null ? Math.round(x.sc * 100) + '%' : null); inc(g.mon, x.mon != null ? x.mon + '대' : null); inc(g.lol, x.lol); inc(g.c, x.c || '기본'); } }
  const today = Object.values((S.errs || {})[erDay(0)] || {}).filter(x => x && x.at).length;
  $('err-n').textContent = today || '';
  const L = Object.values(groups).sort((a, b) => b.last - a.last);
  $('er-sp').textContent = `${n === 1 ? '오늘' : '최근 ' + n + '일'} ${total}건 · 종류 ${L.length}개`;
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${esc(k)}${v > 1 ? ' ×' + v : ''}`).join(' · ') || '-';
  $('ers').innerHTML = L.length ? L.map((g, i) => `<div class="er ${g.n >= 5 ? 'hot' : ''}"><div class="top"><span class="tag ${g.kind === 'gone' || g.kind === 'main' ? 'red' : 'gold'}">${esc(ER_KIND[g.kind] || g.kind)}</span><b>${esc(g.msg)}</b><span class="sp">${g.n}번 · ${fmt(g.first)}${g.n > 1 ? ' ~ ' + fmt(g.last) : ''}</span></div>`
    + `<div class="env">화면 ${esc(g.where || '-')} · 버전 ${top(g.v)}<br>윈도우 ${top(g.os)} · 배율 ${top(g.sc)} · 모니터 ${top(g.mon)} · 롤 위치 ${top(g.lol)} · 서버 ${top(g.c)}</div>`
    + (g.stack ? `<details><summary>자세히(코드 위치)</summary><pre>${esc(g.stack)}</pre></details>` : '')
    + `<div class="acts" style="margin-top:6px"><button class="btn sm" data-erdel="${i}">고쳤음 · 이 오류 지우기</button></div></div>`).join('') : '<div class="empty">이 기간에 들어온 오류가 없습니다</div>';
  $('ers').__groups = L;
}
$('er-days').onchange = () => renderErrs();
$('sec-err').onclick = async e => {
  const b = e.target.closest('button[data-erdel]'); if (!b) return;
  const g = ($('ers').__groups || [])[Number(b.dataset.erdel)]; if (!g) return;
  if (!confirm(`이 오류 기록 ${g.n}건을 지울까요?\n(고친 뒤 정리용 · 다시 나면 새로 들어옵니다)`)) return;
  try { for (const p of g.keys) { const [d, k] = p.split('/'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !PKEY.test(k)) continue; await api('DELETE', `today/errors/${d}/${k}`); delete (S.errs[d] || {})[k]; }
    toast('지웠습니다'); renderErrs(); } catch (er) { toast('하지 못했습니다 · ' + er.message, true); }
};
async function pruneErrs() {   // 30일 지난 날짜 칸 통째로
  const days = await api('GET', 'today/errors', undefined, 'shallow=true').catch(() => null); if (!days) return;
  for (const d of Object.keys(days)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < erDay(30)) { try { await api('DELETE', `today/errors/${d}`); } catch (_) {} }
}

// ── 시간 글자 ──
const pad = n => String(n).padStart(2, '0');
const fmt = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function ago(ms) { if (!ms) return '—'; const s = (Date.now() - ms) / 1000; if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; return Math.floor(s / 86400) + '일 전'; }
const until = b => b.until >= PERM ? '영구' : fmt(b.until) + (b.until > Date.now() ? ` (${ago(Date.now() - (b.until - Date.now())).replace(' 전', ' 남음')})` : '');
function dayKey(ms) { const d = new Date(ms - DAY_START_HOUR * 3600e3); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const vcmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

// ── 로그인 ──
$('login').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => toast('로그인 실패 · ' + (e.code || e.message), true));
onAuthStateChanged(auth, u => onAuthUser(u));
setTimeout(() => { const g = $('gate'), m = $('gate-msg'); if (!ME && g && !g.classList.contains('hide') && m && /확인하는 중/.test(m.textContent)) gate('운영자로 등록된 구글 계정으로 들어갑니다', true); }, 10000);   // 🔐 저장된 로그인을 10초 안에 못 불러오면 로그인 버튼
async function onAuthUser(u) {
  if (!u) { gate('운영자로 등록된 구글 계정으로 들어갑니다', true); $('who').innerHTML = ''; return; }
  $('who').innerHTML = `<span>${esc(u.displayName || u.email || '')}</span><button class="btn sm" id="out">로그아웃</button>`;
  $('out').onclick = () => signOut(auth);
  let a = null, ca = null; try { a = await get(`today/admins/${u.uid}`); } catch (_) {}
  if (!a && CQ) {   // 🏘️ 커뮤니티 운영자
    const ci = await get(`today/communities/${CQ}`).catch(() => null);
    if (ci && ci.db) { COMMS = { [CQ]: ci }; CT = `today/c/${CQ}`; COMM = CQ; useCdb(cdbOf(CQ)); await CAUTH.authStateReady(); if (!CAUTH.currentUser) { cGate(ci.name || CQ, () => onAuthUser(u)); return; } }
    try { ca = await get(`today/c/${CQ}/admins/${CDB ? CAUTH.currentUser.uid : u.uid}`); } catch (_) {}
  }
  if (!a && !ca) {
    gate('');
    const nu = CDB && CAUTH && CAUTH.currentUser ? CAUTH.currentUser.uid : u.uid;   // 🏘️ 전용 서버 = 그 서버 번호
    $('gate').innerHTML = `<div class="en">NOT AN OPERATOR</div><h1>운영자로 등록되지 않은 계정입니다</h1><p>아래 운영자 번호를 관리자에게 전달하면 등록해 줍니다</p><div class="uid">${esc(nu)}</div><button class="btn" id="cp">번호 복사</button>`;
    $('cp').onclick = () => navigator.clipboard.writeText(nu).then(() => toast('복사했습니다'));
    return;
  }
  ME = { uid: u.uid, name: (a || ca).name || u.displayName || '운영자', owner: !!(a && a.owner === true), global: !!a };
  COMMS = {}; if (ME.global) { try { COMMS = (await get('today/communities')) || {}; } catch (_) {} } else COMMS = { [CQ]: (await get(`today/communities/${CQ}`).catch(() => null)) || { name: CQ } };
  BASEC = COMMS._base || null; for (const k of Object.keys(COMMS)) if (k.startsWith('_')) delete COMMS[k];
  $('comm').innerHTML = (ME.global ? '<option value="">기본 커뮤니티</option>' : '') + Object.entries(COMMS).map(([id, c]) => `<option value="${esc(id)}">${esc((c && c.name) || id)}</option>`).join('');
  $('comm').classList.toggle('hide', Object.keys(COMMS).length === 0);
  setComm(ME.global ? (CQ && COMMS[CQ] ? CQ : null) : CQ);
  $('gate').classList.add('hide'); $('app').classList.remove('hide'); $('tabs').classList.remove('hide');
  load();
}
// 🏘️ 전용 서버 로그인 화면(그 서버에 구글로 한 번 더 · 다음부터는 이 브라우저가 기억)
function cGate(name, then) {
  $('app').classList.add('hide'); $('tabs').classList.add('hide'); $('gate').classList.remove('hide');
  $('gate').innerHTML = `<div class="en">COMMUNITY SERVER</div><h1>${esc(name)} 전용 서버</h1><p>이 커뮤니티는 따로 쓰는 서버가 있습니다 · 그 서버에도 같은 구글 계정으로 한 번 로그인합니다</p><button class="btn gold" id="clogin">${esc(name)} 서버에 Google로 로그인</button>`;
  $('clogin').onclick = () => signInWithPopup(CAUTH, new GoogleAuthProvider()).then(() => then()).catch(e => toast('로그인 실패 · ' + (e.code || e.message), true));
}
function gate(msg, showBtn) {
  $('app').classList.add('hide'); $('tabs').classList.add('hide'); $('gate').classList.remove('hide');
  if (!showBtn) return;
  $('gate').innerHTML = `<div class="en">ADMIN</div><h1>운영 보드</h1><p>${esc(msg)}</p><button class="btn gold" id="login2">Google로 로그인</button>`;
  $('login2').onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => toast('로그인 실패 · ' + (e.code || e.message), true));
}

// 🧭 2026-12-06 보던 서버 기억(사장님: 새로고침하면 가끔 기본 서버로 감) = 주소 ?c=서버 — 서버 메뉴로 바꿔도 주소가 그대로라 F5 하면 기본으로 돌아갔음(탭·대회·화면은 #해시로 이미 기억)
function srvSave() { try { const q = new URLSearchParams(location.search); if (COMM) q.set('c', COMM); else q.delete('c'); const qs = q.toString(); history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (_) {} }
$('comm').onchange = () => { setComm($('comm').value || null); srvSave(); S = { tmr: {}, tml: {} }; SEEN = null; for (const k of Object.keys(LEFT)) delete LEFT[k]; TSEL = null; TVIEW = null; TMSEL = null; TSET = false; TNEW = false; _tmLoadAt = 0; if (!DM.busy) DM.rows = []; load(); };   // 🩹 2026-12-06 S를 통째로 비우면 경기 방 칸(tmr·tml)이 없어져 진행 중 대회 화면이 통째로 안 그려졌음(기본 → 큐로 바꾸면 대회 탭이 빔) · 고른 대회·화면도 처음으로   // 🏘️ 커뮤니티 바꾸면 다시 받음
// ── 탭 ──
$('tabs').onclick = e => { const b = e.target.closest('button[data-t]'); if (!b) return; if (window.innerWidth < 900) try { b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (_) {}   /* 📱 고른 탭을 가운데로 */ for (const x of $('tabs').querySelectorAll('button[data-t]')) x.classList.toggle('on', x === b); for (const s of document.querySelectorAll('section[data-p]')) s.classList.toggle('hide', s.dataset.p !== b.dataset.t); };

// ── 자료 받기 ──
let _loadGen = 0;   // 🩹 서버를 빠르게 바꾸면 늦게 온 옛 서버 자료가 새 서버 화면을 덮어쓰던 것 막음(마지막 load만 반영)
async function load() {
  const _g = ++_loadGen;
  if (CDB) {   // 🏘️ 전용 서버 = 그 서버 로그인 · 그 서버 운영자인지
    await CAUTH.authStateReady();
    if (!CAUTH.currentUser) { cGate((COMMS[COMM] || {}).name || COMM, () => { $('gate').classList.add('hide'); $('app').classList.remove('hide'); $('tabs').classList.remove('hide'); load(); }); return; }
    const cu = CAUTH.currentUser.uid; let ok = null;
    try { ok = (await api('GET', `${CT}/admins/${cu}`)); } catch (_) {}
    if (!ok) try { const r = await fetch(`${CDB.url}/today/admins/${cu}.json?auth=${await CAUTH.currentUser.getIdToken()}`); ok = r.ok ? await r.json() : null; } catch (_) {}
    if (!ok) { $('loaded').innerHTML = `이 커뮤니티 서버의 운영자로 등록되지 않았습니다 · 운영자 번호(이 서버) <b>${esc(cu)}</b>를 관리자에게 전달해 주세요`; return; }
  }
  $('loaded').textContent = '불러오는 중…';
  try {
    const [presence, accounts, roomList, rooms, bans, modlog, reports, warns, mutes, notice, conns, connCap, admins] = await Promise.all([`${CT}/presence`, 'today/accounts', `${CT}/roomList`, `${CT}/rooms`, `${CT}/bans`, `${CT}/modlog`, `${CT}/reports`, `${CT}/warns`, `${CT}/mutes`, `${CT}/notice`, 'today/conns', 'today/config/connCap', ADM()].map(p => get(p).catch(() => null)));
    if (_g !== _loadGen) return;
    Object.assign(S, { presence: presence || {}, presenceR: presence || {}, accounts: accounts || {}, roomList: roomList || {}, rooms: rooms || {}, bans: bans || {}, modlog: modlog || {}, reports: reports || {}, warns: warns || {}, mutes: mutes || {}, notice: notice || null, conns: conns || {}, connCap: Number.isInteger(connCap) ? connCap : null, admins: admins || {} });
    S.allDays = null;   // 경기 기록은 다시 받음
    if (COMM) { const [gt, mb, ps] = await Promise.all([`${CT}/gate`, `${CT}/members`, `${CT}/passes`].map(p => get(p).catch(() => null))); S.gate = gt || null; S.members = mb || {}; S.passes = ps || {}; } else { S.gate = null; S.members = {}; S.passes = {}; }   // 🛂🎟️ v0.1.298·299
    PS_NEW = [];
    S.inq = ME && ME.global ? ((await get('today/inquiries').catch(() => null)) || {}) : {};   // 💬 v0.1.306
    S.errs = ME && ME.global ? await loadErrs() : {};   // 🩺 v0.1.329
    S.flags = ME && ME.global ? ((await get('today/config/flags').catch(() => null)) || {}) : {};   // 🛑 v0.1.330
    if (_g !== _loadGen) return;
    S.at = Date.now();
    renderAll(); navRestore();
    $('loaded').textContent = `불러온 시각 ${fmt(S.at)} · `;
    const rb = document.createElement('button'); rb.className = 'btn sm'; rb.textContent = '새로고침'; rb.onclick = load; $('loaded').appendChild(rb);
    loadDays().catch(() => {}); if (COMM) pruneMembers().catch(() => {}); if (ME && ME.global) { pruneInq().catch(() => {}); pruneErrs().catch(() => {}); }
    lvInit();
  } catch (e) { $('loaded').textContent = '불러오지 못했습니다 · ' + e.message; }
}
$('reload2').onclick = load;
// ⚡ 2026-12-04 실시간 반영(사장님: 새로고침 없이 바로 · 앱 사용자가 한 명씩 들어올 때 바로 보여야 참가자 검증)
//   화면이 보이는 동안만 5초마다 가벼운 칸(접속·방 목록·가입·신고)만 REST로 다시 받음 · 30초마다 계정·운영 기록·대회
//   ⚠️ 실시간 연결(SSE)은 쓰지 않음 = 서버 동시 접속 100에 셈 → 선수 자리를 뺏고 꽉 차면 보드가 안 열림(2026-11-30 실측)
//   바뀐 칸만 다시 그림 · 입력 중·끌기 중인 화면은 건드리지 않음 · 경기 기록·방 안 자료(rooms)는 안 받음(크기 때문)
const LIVE_MS = 3000, LIVE_SLOW = 30000;   // 🔴 2026-12-06 사장님 메모 1·4: 접속·방·신고를 3초마다(예전 5초) · 대회 선수 입장도 더 빨리 보이게(전송량: 화면 하나 시간당 ~17MB)
let _lvT = null, _lvBusy = false, _lvSlowAt = 0, _lvOk = 0, _lvFail = 0, _lvSig = {}, SEEN = null;
const LEFT = {};   // 나간 사람 {키: {at, name, tag}} — 10분 동안 「나감」으로 보임
const lvSig = v => JSON.stringify(v == null ? null : v);
const lvOn = p => !!(p && Date.now() - (p.at || 0) < ONLINE_MS);   // 🩹 2026-12-07 꼭 true/false — 접속 기록이 없는 사람은 undefined였고 lvDots의 classList.toggle('live', undefined)가 「뒤집기」로 돌아 다시 그릴 때마다 초록 점이 켜졌다 꺼졌다 함(사장님: 아무도 접속 안 했는데 다 켜짐)
function lvInit() {   // load() 끝에서 = 지금 받은 값을 기준으로
  _lvSig = { presence: psig(lvMergePres()), roomList: lvSig(S.roomList), reports: lvSig(S.reports), members: lvSig(S.members), accounts: lvSig(S.accounts), modlog: lvSig(S.modlog), passes: lvSig(S.passes), inq: lvSig(S.inq) };
  _lvSlowAt = Date.now(); _lvOk = Date.now(); _lvFail = 0;
  if (!SEEN) { SEEN = {}; for (const [k, p] of Object.entries(S.presence || {})) if (PKEY.test(k) && lvOn(p)) SEEN[k] = 0; }   // 0 = 보드를 열기 전부터 접속
  if (!_lvT) { _lvT = setInterval(liveTick, LIVE_MS); setInterval(lvInd, 1000); setInterval(() => { if (LVS.ok) lvApply(); }, 10000); document.addEventListener('visibilitychange', lvVis); }
  lvInd(); renderLive(); lvStart();
}
const busyIn = sel => { const a = document.activeElement, s = document.querySelector(sel); return !!(a && s && s.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== 'q'); };
const secOn = p => { const s = document.querySelector(`section[data-p="${p}"]`); return !!(s && !s.classList.contains('hide')); };
// 📡 2026-12-06 접속 목록 = 접속 중 전용 서버(today-naejeon-live) 실시간 연결(사장님: 3초마다 받는 것 말고 들어오고 나가는 걸 바로 · 접속자 완벽 관리)
//   앱이 이미 `on/{서버}/{롤 계정}` = {n 이름, t 태그, r 방 이름, g 게임 중, at}을 쓰고 지움(v0.1.353+) → 이 보드가 그 칸을 SSE로 받음 = 메인 서버(큐 서버) 연결 수·전송량을 안 씀(접속 중 서버는 따로 100 연결)
//   읽기 증표 = 중계 /live/token(운영자만 · 그 서버 칸만 읽기) → signInWithCustomToken(메모리에만) → EventSource
//   연결이 안 되거나 끊기면 예전처럼 3초 REST(S.presenceR)로 자동 복귀 · 새 앱(0.1.353+)은 라이브 칸이 없으면 꺼진 사람 · 옛 앱·손님은 REST 접속 표시 그대로 합침
const LVD = { url: 'https://today-naejeon-live-default-rtdb.asia-southeast1.firebasedatabase.app', key: 'AIzaSyA3QdsXZnOy9kNZiozRv8uwgmv47At3MWs', proj: 'today-naejeon-live' };
const LV_APP_MIN = '0.1.353', LV_FRESH = 200000;   // 칸은 3분마다 다시 씀 → 200초 넘게 안 갱신된 칸 = 앱이 비정상 종료된 찌꺼기
const LVS = { srv: null, es: null, cells: {}, ok: false, gen: 0, fail: 0, t: null, hide: null, paused: false };
let LVA = null, _lvAT = null;
function lvClose() { clearTimeout(LVS.t); clearTimeout(_lvAT); if (LVS.es) { try { LVS.es.close(); } catch (_) {} } LVS.es = null; LVS.ok = false; LVS.cells = {}; }
function lvRetry(gen) { if (gen !== LVS.gen) return; LVS.fail++; LVS.ok = false; LVS.t = setTimeout(() => { if (gen === LVS.gen && !LVS.paused) lvStart(true); }, Math.min(60000, 4000 * 2 ** Math.min(LVS.fail, 4))); lvApply(); }
async function lvStart(force) {
  const srv = COMM || '_base';
  if (!force && LVS.srv === srv && (LVS.es || LVS.t)) return;
  lvClose(); const gen = ++LVS.gen; LVS.srv = srv; LVS.paused = false;
  try {
    if (_tnPx === undefined) { try { _tnPx = (await get('today/config/clipProxy')) || null; } catch (_) { _tnPx = null; } }
    if (!_tnPx) throw new Error('no relay');
    const h = { 'content-type': 'application/json', 'x-tn-app': 'today-naejeon', authorization: 'Bearer ' + await auth.currentUser.getIdToken() };
    if (CDB && CAUTH && CAUTH.currentUser) h['x-tn-ctok'] = await CAUTH.currentUser.getIdToken();
    const r = await fetch(String(_tnPx).replace(/\/$/, '') + '/live/token', { method: 'POST', headers: h, body: JSON.stringify({ c: srv }) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.token) throw new Error('token ' + r.status);
    if (gen !== LVS.gen) return;
    if (!LVA) LVA = initializeAuth(initializeApp({ apiKey: LVD.key, authDomain: LVD.proj + '.firebaseapp.com', projectId: LVD.proj }, 'live'), { persistence: inMemoryPersistence });
    await signInWithCustomToken(LVA, j.token);
    await lvOpen(gen);
  } catch (e) { lvRetry(gen); }
}
async function lvOpen(gen) {
  if (gen !== LVS.gen) return;
  let tok; try { tok = await LVA.currentUser.getIdToken(); } catch (_) { return lvRetry(gen); }
  if (gen !== LVS.gen) return;
  if (LVS.es) { try { LVS.es.close(); } catch (_) {} }
  const es = LVS.es = new EventSource(`${LVD.url}/on/${encodeURIComponent(LVS.srv)}.json?auth=${tok}`);
  const ev = (patch) => e => {
    if (gen !== LVS.gen || LVS.es !== es) return;
    let m; try { m = JSON.parse(e.data); } catch (_) { return; }
    if (!m || typeof m.path !== 'string') return;
    const parts = m.path.split('/').filter(Boolean);
    if (!parts.length) { if (patch) { for (const [k, v] of Object.entries(m.data || {})) { if (v == null) delete LVS.cells[k]; else LVS.cells[k] = v; } } else LVS.cells = m.data && typeof m.data === 'object' ? m.data : {}; }
    else if (parts.length === 1) { if (m.data == null) delete LVS.cells[parts[0]]; else if (patch && LVS.cells[parts[0]]) Object.assign(LVS.cells[parts[0]], m.data); else LVS.cells[parts[0]] = m.data; }
    else { const c = LVS.cells[parts[0]] || (LVS.cells[parts[0]] = {}); if (m.data == null) delete c[parts[1]]; else c[parts[1]] = m.data; }
    LVS.fail = 0; _lvOk = Date.now(); if (!LVS.ok) { LVS.ok = true; lvApply(); } else lvApplySoon();
  };
  es.addEventListener('put', ev(false)); es.addEventListener('patch', ev(true));
  es.addEventListener('keep-alive', () => { if (LVS.es === es && gen === LVS.gen) _lvOk = Date.now(); });
  es.addEventListener('cancel', () => { if (gen === LVS.gen) { try { es.close(); } catch (_) {} LVS.es = null; lvRetry(gen); } });   // 규칙에 막힘 = 운영자 아님 등
  es.addEventListener('auth_revoked', () => { if (gen === LVS.gen) lvOpen(gen); });   // 증표 만료 → 새 증표로 다시 열기
  es.onerror = () => { if (gen !== LVS.gen || LVS.es !== es) return; if (es.readyState === 2) { LVS.es = null; lvRetry(gen); } else if (LVS.ok) { LVS.ok = false; lvApply(); } };   // 2 = 닫힘(402 한도·401) · 그 밖 = 브라우저가 알아서 다시 연결(그동안 REST)
  clearTimeout(_lvAT); _lvAT = setTimeout(() => lvOpen(gen), 50 * 60e3);   // 증표 1시간 → 50분마다 새 증표로 다시
}
let _lvAS = null; const lvApplySoon = () => { if (_lvAS) return; _lvAS = setTimeout(() => { _lvAS = null; lvApply(); }, 120); };
function lvVis() {
  if (document.hidden) { clearTimeout(LVS.hide); LVS.hide = setTimeout(() => { if (document.hidden && LVS.es) { LVS.paused = true; lvClose(); lvApply(); } }, 5 * 60e3); }   // 5분 넘게 안 보면 연결을 놓음(접속 중 서버 100 연결 한도)
  else { clearTimeout(LVS.hide); if (LVS.paused) lvStart(true); liveTick(); }
}
// 지금 접속 = 라이브 칸(신선한 것) + 옛 앱·손님(REST) · 라이브가 안 되면 REST 그대로
function lvMergePres() {
  const R = S.presenceR || S.presence || {}, now = Date.now(), out = {};
  for (const [k, p] of Object.entries(R)) {
    if (!p) continue;
    if (LVS.ok && !k.startsWith('g_') && p.app && vcmp(p.app, LV_APP_MIN) >= 0) continue;   // 새 앱인데 라이브 칸이 없으면 꺼진 사람
    out[k] = p;
  }
  if (LVS.ok) for (const [k, c] of Object.entries(LVS.cells)) {
    if (!c || !c.n || !PKEY.test(k) || k.startsWith('g_')) continue;
    const r = R[k];
    if (!(now - (c.at || 0) < LV_FRESH) && !(r && now - (r.at || 0) < 100000)) continue;
    let room = r && r.room || null;
    const rn30 = x => String(x && x.name || '').slice(0, 30);   // 🩹 앱이 라이브 서버에 올리는 방 이름은 30자로 잘림 — 대회 방 이름(최대 40자)은 글자 그대로 비교하면 못 찾았음
    if (!c.r) room = null; else if (!(room && S.roomList && S.roomList[room] && rn30(S.roomList[room]) === c.r)) { room = null; for (const [id, x] of Object.entries(S.roomList || {})) if (x && rn30(x) === c.r) { room = id; break; } }
    out[k] = Object.assign({}, r || {}, { name: c.n, tag: c.t || (r && r.tag) || '', at: now, room, lv: 1, ig: c.g ? 1 : 0 });
  }
  return out;
}
const psig = m => LVS.ok ? lvSig(Object.entries(m).map(([k, p]) => [k, p.name, p.tag, p.room, p.app, p.host, p.lv, p.ig]).sort()) : lvSig(m);
function lvApply() {   // 라이브가 바뀌었거나 연결 상태가 바뀜 → 접속 목록만 다시
  if (!S.at || !ME) return;
  const m = lvMergePres(), sg = psig(m), old = S.presence || {};
  S.presence = m;
  if (sg === _lvSig.presence) return;
  _lvSig.presence = sg; lvRender(new Set(['presence']), old); lvInd();
}
function lvRender(ch, old) {
  if (ch.has('presence')) lvArrivals(old, S.presence);
  else for (const k of Object.keys(SEEN || {})) if (!lvOn(S.presence[k])) { lvLeft(k, S.presence[k] || old[k]); }   // 신호가 끊긴 사람(칸이 남은 채 60초)
  if (!ch.size) return;
  const pr = ch.has('presence') || ch.has('accounts') || ch.has('members') || ch.has('roomList');
  if (pr || ch.has('reports') || ch.has('inq') || ch.has('modlog') || ch.has('tn')) { renderKpis(); renderHome(); }
  if (ch.has('roomList') || ch.has('presence')) renderRooms();
  if (pr || ch.has('reports')) renderPeople();
  if (ch.has('reports')) renderReports();
  if (ch.has('inq')) renderInq();
  if (ch.has('modlog')) renderLog();
  if ((ch.has('members') || ch.has('passes')) && !busyIn('#sec-mem')) renderMembers();
  if (ch.has('tn')) renderTour();
  else if (pr && secOn('tour') && TSEL && S.tn && S.tn[TSEL] && !_tnDrag && !_tnPick && $('tn-plist')) tnPoolRender(S.tn[TSEL]);
  else if (pr && secOn('tour') && TSEL && S.tn && S.tn[TSEL] && (S.tn[TSEL].st !== 'draft' || TVIEW === 'start') && TVIEW !== 'teams' && TVIEW !== 'pts' && TVIEW !== 'ih' && TVIEW !== 'pd' && TVIEW !== 'cs' && !busyIn('section[data-p="tour"]')) renderTourDetail();   // 🏟️ 체크인·운영 화면 출석
  renderLive(); lvDots();
}
async function liveTick() {
  if (_lvBusy || document.hidden || !ME || !S.at || !$('app') || $('app').classList.contains('hide')) return;
  _lvBusy = true; const _ct = CT;
  try {
    const slow = Date.now() - _lvSlowAt >= LIVE_SLOW - 500, P = [['roomList', `${CT}/roomList`], ['reports', `${CT}/reports`]];
    if (!LVS.ok || slow) P.push(['presenceR', `${CT}/presence`]);   // 📡 라이브가 되는 동안은 접속 표시(메인 서버)를 30초마다만 = 옛 앱·앱 버전·방 번호용
    if (COMM) P.push(['members', `${CT}/members`]);
    if (slow) { P.push(['accounts', 'today/accounts'], ['modlog', `${CT}/modlog`]); if (COMM) P.push(['passes', `${CT}/passes`]); if (ME.global) P.push(['inq', 'today/inquiries']); if (secOn('tour') || secOn('now')) P.push(['tn', tnP()]); }
    const R = await Promise.all(P.map(([, p]) => get(p).then(v => v || {}, () => undefined)));
    if (R.every(v => v === undefined)) throw new Error('fail');
    if (_ct !== CT) return;   // 받는 사이 서버를 바꿈 → 옛 서버 자료는 버림
    if (slow) _lvSlowAt = Date.now();
    const ch = new Set(), old = S.presence || {};
    P.forEach(([k], i) => { const v = R[i]; if (v === undefined) return; const s = lvSig(v); if (_lvSig[k] === s) return; if (k === 'tn' && (_tnDrag || _tnPick || busyIn('section[data-p="tour"]'))) return; _lvSig[k] = s; S[k] = v; ch.add(k); });
    _lvOk = Date.now(); _lvFail = 0;
    ch.delete('presenceR');
    { const m = lvMergePres(), sg = psig(m); S.presence = m; if (sg !== _lvSig.presence) { _lvSig.presence = sg; ch.add('presence'); } }   // 메인 서버 접속 표시 + 라이브 칸을 합친 것
    try { lvRender(ch, old); } catch (e) { console.error('실시간 화면 갱신', e); }   // 🩹 화면 그리기 오류가 「연결 확인 중」으로 보이고 흔적도 안 남던 것
  } catch (_) { _lvFail++; } finally { _lvBusy = false; lvInd(); }
}
function lvLeft(k, p) { if (!SEEN || !(k in SEEN)) return; delete SEEN[k]; const a = (S.accounts || {})[k] || {}; LEFT[k] = { at: Date.now(), name: (p && p.name) || a.name || '?', tag: (p && p.tag) || a.tag || '' }; }
function lvArrivals(old, now) {
  if (!SEEN) return;
  const T = Date.now(), NEW = [];
  for (const [k, p] of Object.entries(now || {})) if (PKEY.test(k) && lvOn(p) && !(k in SEEN)) { SEEN[k] = T; delete LEFT[k]; NEW.push([k, p]); }
  for (const k of Object.keys(SEEN)) if (!lvOn((now || {})[k])) lvLeft(k, (now || {})[k] || old[k]);
  if (!NEW.length) return;
  if (NEW.length > 2) toast(`${NEW.length}명이 접속했습니다 · 현황 「접속 현황」에서 확인`);
  else for (const [k, p] of NEW) { const v = lvCheck(k); toast(`접속 · ${p.name || '?'}#${p.tag || ''}${v.warn ? ' · ' + v.warn : ''}`, !!v.warn); }
}
// 🔎 참가자 검증 = 대회 명단(진행 중·준비 중) · 기록 공개 동의 · (가입 승인을 켠 서버) 회원 상태
function lvCheck(k) {
  const out = { chips: [], warn: '' }, acc = (S.accounts || {})[k] || {};
  const L = Object.values(S.tn || {}).filter(t => t && t.name && t.st !== 'done');
  let inT = null; for (const t of L) for (const [tk, tm] of Object.entries(t.teams || {})) if (tm && tm.mem && tm.mem[k]) inT = inT || { t: t.name, team: tm.name || tk, r: tm.mem[k].r };
  if (L.length) { if (inT) out.chips.push(['ok', `${inT.team} 팀${inT.r === 'cap' ? '장' : inT.r === 'sub' ? ' 후보' : ''}`]); else { out.chips.push(['w', '대회 명단 없음']); out.warn = '대회 명단에 없음'; } }
  if (!(acc.pub > 0)) { out.chips.push(['w', '기록 공개 동의 전']); out.warn = out.warn || '기록 공개 동의 전'; }
  if (COMM && S.gate && S.gate.on) { const m = (S.members || {})[k]; if (!m || m.st !== 'ok') { out.chips.push(['w', m && m.st === 'wait' ? '가입 승인 대기' : '회원 아님']); out.warn = out.warn || '회원 아님'; } }
  return out;
}
function renderLive() {
  const box = $('lv-list'); if (!box || !SEEN) return;
  const T = Date.now(), PR = S.presence || {}, RL = S.roomList || {};
  for (const [k, x] of Object.entries(LEFT)) if (T - x.at > 600000) delete LEFT[k];
  const on = Object.keys(SEEN).filter(k => lvOn(PR[k])).sort((a, b) => (SEEN[b] - SEEN[a]) || String(PR[a].name).localeCompare(String(PR[b].name)));
  const rows = on.map(k => ({ k, p: PR[k], at: SEEN[k], on: true })).concat(Object.entries(LEFT).sort((a, b) => b[1].at - a[1].at).map(([k, x]) => ({ k, p: x, at: x.at, on: false })));
  const nw = on.filter(k => SEEN[k] && T - SEEN[k] < 600000).length, bad = on.filter(k => lvCheck(k).warn).length;
  $('lv-n').innerHTML = `접속 중 <b>${on.length}</b>명${nw ? ` · 10분 안에 들어옴 <b>${nw}</b>` : ''}${bad ? ` · <span class="w">확인 필요 ${bad}</span>` : ''}`;
  const MAX = 12;   // 🫧 2026-12-15 두·세 칸 줄로 바꿔 12(2·3으로 나눠떨어짐 · 마지막 줄 빈 곳 없게)
  box.innerHTML = rows.length ? rows.slice(0, MAX).map(x => {
    const v = x.on ? lvCheck(x.k) : { chips: [] }, rm = x.on && x.p.room && RL[x.p.room];
    return `<div class="lv-row${x.on ? '' : ' gone'}${x.on && x.at && T - x.at < 600000 ? ' new' : ''}${v.warn ? ' warn' : ''}" data-k="${esc(x.k)}"><time>${x.at ? hhmm(x.at) : '이전'}</time>
      <div class="tx"><b>${esc(x.p.name || '?')}<span class="mute">#${esc(x.p.tag || '')}</span></b><small>${x.on ? (rm ? `방 「${esc(rm.name)}」` : '방 밖') + (x.p.app ? ` · v${esc(x.p.app)}` : '') : '나감 · ' + ago(x.at)}</small></div>
      <div class="ch">${x.on ? v.chips.map(([c, t]) => `<span class="lvc ${c}">${esc(t)}</span>`).join('') : '<span class="lvc">오프라인</span>'}</div></div>`;
  }).join('') + (rows.length > MAX ? `<div class="mute" style="padding-top:8px;font-size:12px">외 ${rows.length - MAX}명 · 회원 탭에서 모두 보기</div>` : '') : '<div class="empty">지금 접속한 회원이 없습니다 · 앱을 켜면 여기에 바로 나타납니다</div>';
}
function lvDots() {   // 대회 화면 선수 칩 = 지금 접속 중이면 초록 점
  const PR = S.presence || {};
  document.querySelectorAll('section[data-p="tour"] [data-drag]').forEach(c => c.classList.toggle('live', lvOn(PR[c.dataset.drag])));
  const o = $('tn-onl'); if (o) { const Z = [...document.querySelectorAll('section[data-p="tour"] .tn-zone [data-drag]')], n = Z.filter(c => c.classList.contains('live')).length; o.innerHTML = Z.length ? `<i></i>접속 중 <b>${n}</b> / ${Z.length}명` : ''; }
}
function lvInd() {
  const el = $('lv-ind'); if (!el) return;
  if (!S.at || !ME) { el.classList.add('hide'); return; }
  el.classList.remove('hide');
  const s = Math.max(0, Math.round((Date.now() - _lvOk) / 1000)), bad = _lvFail >= 2 || s > 30;
  el.classList.toggle('bad', bad); el.classList.toggle('off', document.hidden);
  el.innerHTML = `<i></i>${bad ? '연결 확인 중' : '실시간'}<small>${bad ? `${s}초 전 받음` : LVS.ok ? '즉시 · 접속 서버' : s > 12 ? `${s}초 전` : '연결됨'}</small>`;   // 🔴 매번 「n초 전」이 0으로 되돌아가 3초마다 리셋되는 것처럼 보이던 것 → 정상일 땐 「연결됨」 · 받을 때마다 점만 한 번 빛남
  if (_lvOk !== el._ok) { el._ok = _lvOk; const d = el.querySelector('i'); if (d) { d.classList.remove('rx'); void d.offsetWidth; d.classList.add('rx'); } }
  el.title = LVS.ok ? '접속자는 접속 전용 서버에서 들어오고 나가는 즉시 받습니다 · 방·가입·신고는 3초마다(계정·운영 기록·대회는 30초) · 다른 탭으로 5분 넘게 가 있으면 연결을 놓음' : '화면이 보이는 동안 3초마다 접속·방·가입·신고를 다시 받습니다(계정·운영 기록·대회는 30초) · 다른 탭으로 가면 멈춤';
}
$('lv-list') && ($('lv-list').onclick = e => { const r = e.target.closest('.lv-row[data-k]'); if (r) openPerson(r.dataset.k); });
// 🧭 2026-12-04 보던 화면 기억(사장님: 새로고침하면 홈으로 감) = 주소 끝 #t=탭&tn=대회
function navSave() { try { const b = document.querySelector('nav.tabs button[data-t].on'), q = new URLSearchParams(); if (b && b.dataset.t !== 'now') q.set('t', b.dataset.t); if (b && b.dataset.t === 'tour' && TSEL) { q.set('tn', TSEL); if (TVIEW) q.set('v', TVIEW); } const h = q.toString(); history.replaceState(null, '', location.pathname + location.search + (h ? '#' + h : '')); } catch (_) {} }
let _navDone = false;
function navRestore() {
  if (_navDone) return; _navDone = true;
  try { const q = new URLSearchParams(location.hash.slice(1)), t = q.get('t'); if (q.get('tn')) { TSEL = q.get('tn'); TVIEW = q.get('v') || null; TSEL_R = TSEL; } if (t) { const b = document.querySelector(`nav.tabs button[data-t="${CSS.escape(t)}"]`); if (b && !b.classList.contains('hide')) b.click(); } } catch (_) {}
}
{ const _rtd = renderTourDetail; renderTourDetail = function () { _rtd.apply(this, arguments); lvDots(); navSave(); }; }
$('tabs').addEventListener('click', () => setTimeout(navSave));
async function loadDays() {   // 최근 14일 판 수(내전·일반) — 날짜 칸마다 얕게 읽어 셈
  const keys = []; for (let i = 13; i >= 0; i--) keys.push(dayKey(Date.now() - i * 86400e3));
  const cnt = async (d, k) => { const j = await api('GET', `${CT}/days/${d}/${k}`, undefined, 'shallow=true').catch(() => null); return j && !j.error ? Object.keys(j).length : 0; };
  S.days = await Promise.all(keys.map(async d => ({ d, m: await cnt(d, 'matches'), n: await cnt(d, 'normals') })));
  renderDays(); renderKpis();
}
async function loadAllDays(fresh) {   // 사람 카드용 — 기록 전체(한 번만 · 크면 몇 MB)
  if (S.allDays && !fresh) return S.allDays;
  S.allDays = (await get(`${CT}/days`).catch(() => null)) || {};
  return S.allDays;
}

// ── 사람 목록 ──
// 🏘️ 2026-12-02(사장님: 큐 서버인데 왜 기본 서버 사람들이 있어?) — 계정 목록(today/accounts)은 모든 서버 공통이라 예전엔 커뮤니티 서버를 골라도 모든 계정이 보였음
//   → 커뮤니티 서버면 「그 서버 사람」만: 가입(members) · 지금 접속(presence) · 그 서버 내전·일반 판 기록(days ids · S.allDays를 처음 한 번 받음) · 그 서버 정지·채팅 금지·경고·신고 대상
//   all = true면 전부(이름 검색 = 아직 그 서버에 안 온 사람도 찾기 · 대회 선수 명단 검색)
function commKeys() {
  if (!COMM) return null;
  const s = new Set(), add = k => { if (k && PKEY.test(k) && !String(k).startsWith('g_')) s.add(k); };
  for (const k of Object.keys(S.members || {})) add(k);
  for (const k of Object.keys(S.presence || {})) add(k);
  for (const o of [S.bans, S.mutes, S.warns]) for (const k of Object.keys(o || {})) add(k);
  for (const r of Object.values(S.reports || {})) if (r) add(r.target);
  for (const kinds of Object.values(S.allDays || {})) for (const kind of ['matches', 'normals']) for (const g of Object.values((kinds || {})[kind] || {})) if (g && g.ids) for (const k of Object.values(g.ids)) add(k);
  return s;
}
function commDaysLoad(then) { if (!COMM || S.allDays || commDaysLoad._busy) return; commDaysLoad._busy = true; loadAllDays().then(() => { commDaysLoad._busy = false; then && then(); }).catch(() => { commDaysLoad._busy = false; }); }
function people(all) {
  const out = new Map(), now = Date.now();
  for (const [k, a] of Object.entries(S.accounts)) if (a) out.set(k, { key: k, name: a.name || '?', tag: a.tag || '', last: a.lastSeen || 0 });
  for (const [k, p] of Object.entries(S.presence)) {
    if (!p || k.startsWith('g_')) continue;
    const o = out.get(k) || { key: k, name: p.name || '?', tag: p.tag || '', last: 0 };
    o.p = p; o.last = Math.max(o.last, p.at || 0); o.on = now - (p.at || 0) < ONLINE_MS; out.set(k, o);
  }
  for (const r of Object.values(S.reports || {})) if (r && r.target && PKEY.test(r.target) && !out.has(r.target)) out.set(r.target, { key: r.target, name: r.name || '?', tag: '', last: 0 });
  for (const [k, b] of Object.entries(S.bans)) { const o = out.get(k) || { key: k, name: b.name || '?', tag: '', last: 0 }; o.ban = b; out.set(k, o); }
  const K = !all && commKeys();
  return K ? [...out.values()].filter(x => K.has(x.key)) : [...out.values()];
}
const banOn = b => b && b.until > Date.now();
function roomOf(key) { for (const [id, r] of Object.entries(S.rooms)) if (r && r.uids && r.uids[key]) return id; return null; }
const latest = () => { let v = '0.0.0'; for (const p of Object.values(S.presence)) if (p && p.app && vcmp(p.app, v) > 0) v = p.app; return v; };

function renderAll() { loadTour().catch(() => {}); renderMembers(); renderInq(); renderErrs(); renderKpis(); renderRooms(); renderVers(); renderPeople(); renderBans(); renderLog(); renderReports(); renderNotice(); renderAdmin(); renderGameDays(); renderHome(); }
function renderKpis() {   // 🎨 2026-12-04 시안 2 = 숫자 4칸(접속 중 · 열린 방 · 오늘 판 · 처리할 일)
  const P = people(), on = P.filter(x => x.on).length, guests = Object.entries(S.presence).filter(([k, p]) => k.startsWith('g_') && p && Date.now() - (p.at || 0) < ONLINE_MS).length;
  const openL = Object.entries(S.roomList).filter(([, r]) => r && r.name && Date.now() - Math.max(r.seen || 0, r.at || 0) < 90000), tmN = openL.filter(([, r]) => r.tm).length;
  const td = S.days ? S.days[S.days.length - 1] : null, bans = Object.values(S.bans).filter(banOn).length, T = hmTodoCounts(), todo = T.rep + T.inq + T.err;
  const cap = S.connCap || 80, seats = seatsNow(), pct = Math.min(100, Math.round(seats / cap * 100));
  const k = (en, ko, v, sm, s, cls, extra) => `<div class="kpi ${cls || ''}"><div class="l"><span class="en">${en}</span>${ko}</div><div class="v">${v}${sm ? `<small>${sm}</small>` : ''}</div>${extra || ''}<div class="s">${s}</div></div>`;
  $('kpis').innerHTML = k('ONLINE', '접속 중', on, '', `자리 ${seats} / ${cap}${guests ? ` · 게스트 ${guests}` : ''}`, '', `<div class="ga${pct >= 90 ? ' hi' : ''}"><i style="width:${pct}%"></i></div>`)
    + k('ROOMS', '열린 방', openL.length, '', `대회 경기 방 ${tmN} · 일반 ${openL.length - tmN}`)
    + k('GAMES', '오늘 판', td ? td.m + td.n : '…', '', td ? `내전 ${td.m} · 같이 한 일반 ${td.n}` : '불러오는 중')
    + k('TO DO', '처리할 일', todo, '', `신고 ${T.rep}${ME && ME.global ? ` · 문의 ${T.inq} · 오류 ${T.err}` : ''}${bans ? ` · 정지 중 ${bans}` : ''}`, todo ? 'warn' : '');
}
// 🎨 현황 = 머리 · 진행 중 대회 띠(관제판으로) · 처리할 일(오래된 것 먼저) · 최근 운영 기록
const hhmm = ms => { const d = new Date(ms), t = new Date(); return d.toDateString() === t.toDateString() ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getMonth() + 1}/${d.getDate()}`; };
function hmTodoCounts() { return { rep: openReports().length, inq: ME && ME.global ? inqAll().filter(x => x.st !== 'done').length : 0, err: ME && ME.global ? Object.values((S.errs || {})[erDay(0)] || {}).filter(x => x && x.at).length : 0 }; }
function goTab(t) { const b = document.querySelector(`nav.tabs button[data-t="${t}"]`); if (b) b.click(); try { window.scrollTo(0, 0); } catch (_) {} }
function hmTmState(t, tid) {   // 진행 중 대회 = 경기 방 상태 글(현황 띠용 · 방 자료는 처음 받은 rooms에서)
  const out = []; if (!t || !t.matches) return out;
  const R = TNC.resolve(t);
  for (const m of Object.values(R.matches)) {
    if (m.how === 'bye' || m.state === 'done' || m.state === 'void' || !m.ta || !m.tb) continue;
    const id = tmRid(tid, m.id), r = S.roomList[id], rm = S.rooms[id] || {}, multi = R.byRound[m.r - 1].matches.length > 1, nm = m.rn + (multi ? ` ${m.no}경기` : '');
    if (!r) { out.push({ nm, s: '방 안 열림', w: 1 }); continue; }
    const ph = ((S.tml || {})[id] || {}).phase || (rm.session && rm.session.phase), n = Math.min(10, tnRoomN(id, (S.tmr || {})[id] || r));   // 2026-12-08 경기 진행 화면과 같은 셈(접속 표시 먼저 · 예전엔 처음 받은 방 자료라 「0/10」으로 남았음)
    out.push(ph === 'teams' || ph === 'draft' ? { nm, s: '게임 중' } : ph === 'vote' ? { nm, s: '투표 중' } : { nm, s: `모이는 중(${n}/10)`, w: n < 10 ? 1 : 0 });
  }
  return out;
}
function renderHome() {
  const sub = $('hm-sub'); if (!sub) return;
  const d = new Date(), WD = '일월화수목금토';
  sub.textContent = `${$('srv-nm') && $('srv-nm').textContent ? $('srv-nm').textContent + ' 서버 · ' : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // 대회 띠
  const L = Object.entries(S.tn || {}).filter(([, t]) => t && t.name).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  const live = L.find(([, t]) => t.st === 'live'), prep = L.find(([, t]) => t.st === 'draft'), hero = $('hm-hero');
  if (live || prep) {
    const [id, t] = live || prep, st = live ? hmTmState(t, id) : [], warn = st.filter(x => x.w).length;
    hero.className = 'card hm-hero' + (live ? '' : ' idle');
    hero.innerHTML = `<div class="tx"><span class="st-chip ${live ? 'live' : 'prep'}">${live ? 'LIVE' : 'PREPARING'}</span><b>${esc(t.name)} ${live ? '진행 중' : '준비 중'}</b><small>${live ? (st.length ? esc(st.slice(0, 3).map(x => `${x.nm} ${x.s}`).join(' · ')) + (st.length > 3 ? ` 외 ${st.length - 3}경기` : '') + (warn ? ' — 확인이 필요한 경기가 있습니다' : '') : '지금 진행할 경기가 없습니다') : '팀 구성·대진을 마치고 「대회 시작」을 누르면 앱에 보입니다'}</small></div><button class="btn gold" id="hm-go">${live ? '관제판 열기' : '이어서 준비'} →</button>`;
    hero.classList.remove('hide');
    $('hm-go').onclick = () => { TSEL = id; TVIEW = null; TMSEL = null; goTab('tour'); renderTour(); };
  } else hero.classList.add('hide');
  // 처리할 일
  const items = [];
  for (const r of openReports()) items.push({ at: r.at || 0, k: 'r', kt: '신고', t: `「${r.byName || '?'}」 → 「${r.name || '?'}」 · ${r.why || '기타'}`, s: `방 「${r.roomName || '?'}」 · ${ago(r.at)}`, b: '보기', go: 'reports' });
  if (ME && ME.global) {
    for (const x of inqAll().filter(x => x.st !== 'done')) items.push({ at: x.at, k: 'q', kt: '문의', t: `「${String(x.text || '').replace(/\s+/g, ' ').slice(0, 40)}」`, s: `${x.cat || ''} · ${x.name || '게스트'} · ${ago(x.at)}`, b: '답하기', go: 'inq' });
    const G = {}; for (const x of Object.values((S.errs || {})[erDay(0)] || {})) { if (!x || !x.at) continue; const sig = `${x.kind}|${x.where || ''}|${String(x.msg || '').slice(0, 80)}`, g = G[sig] = G[sig] || { at: x.at, n: 0, x }; g.n++; g.at = Math.min(g.at, x.at); }
    for (const g of Object.values(G)) items.push({ at: g.at, k: 'e', kt: '오류', t: `${g.x.where ? g.x.where + ' · ' : ''}${String(g.x.msg || '').slice(0, 60)}${g.n > 1 ? ` (${g.n}회)` : ''}`, s: `${g.x.v ? 'v' + g.x.v + ' · ' : ''}처음 ${hhmm(g.at)}`, b: '자세히', go: 'errs' });
  }
  items.sort((a, b) => a.at - b.at);
  $('hm-todo-n').textContent = items.length ? items.length + '건' : '';
  $('hm-todo').innerHTML = items.length ? items.slice(0, 8).map(x => `<div class="ti"><span class="k ${x.k}">${x.kt}</span><div class="tx"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><button class="btn sm" data-go="${x.go}">${x.b}</button></div>`).join('') + (items.length > 8 ? `<div class="mute" style="padding-top:8px;font-size:12px">외 ${items.length - 8}건</div>` : '') : '<div class="empty">처리할 일이 없습니다</div>';
  $('hm-todo').querySelectorAll('[data-go]').forEach(b => b.onclick = () => goTab(b.dataset.go));
  // 최근 운영 기록
  const LG = Object.values(S.modlog || {}).filter(x => x && x.at).sort((a, b) => b.at - a.at).slice(0, 7);
  $('hm-log').innerHTML = LG.length ? LG.map(x => `<div class="fe"><time>${hhmm(x.at)}</time><div><b>${esc(x.by || '')}</b> · ${ACT[x.act] || esc(x.act)}${x.name || x.target ? ` · ${esc(String(x.name || x.target).slice(0, 40))}` : ''}</div></div>`).join('') : '<div class="empty">아직 기록이 없습니다</div>';
}
function renderRooms() {
  const list = Object.entries(S.roomList).filter(([, r]) => r && r.name).sort((a, b) => (b[1].seen || 0) - (a[1].seen || 0));
  $('rooms-n').textContent = list.length ? list.length + '개' : '';
  $('rooms').innerHTML = list.length ? list.map(([id, r]) => {
    const live = Date.now() - Math.max(r.seen || 0, r.at || 0) < 90000, mem = r.mem ? String(r.mem).split('\n').filter(Boolean) : Object.values((S.rooms[id] || {}).members || {}).map(m => m.name);   // ⚡ 방 목록 칸(앱이 계속 고침)을 먼저
    return `<div class="room"><div><div class="nm">${esc(r.name)}${r.priv ? '<span class="tag">비공개</span>' : ''}${live ? '' : '<span class="tag old">소식 없음</span>'}</div>
      <div class="mem">방장 ${esc(r.host || '?')} · ${mem.length ? mem.map(esc).join(', ') : esc(String(r.mem || '').split('\n').join(', ')) || '아무도 없음'}</div><div class="mem mute">만든 때 ${fmt(r.at || 0)} · 마지막 소식 ${ago(r.seen || r.at)}</div></div>
      <div class="r"><button class="btn sm red" data-rdel="${esc(id)}">방 지우기</button></div></div>`;
  }).join('') : '<div class="empty">열린 방이 없습니다</div>';
}
$('rooms').onclick = e => { const b = e.target.closest('[data-rdel]'); if (b) roomDelete(b.dataset.rdel); };
function renderVers() {   // 🧭 최근 14일 앱을 켠 계정(accounts.lastSeen · 접속 표시 시각 중 늦은 것) · 버전 = 계정 칸 app(v0.1.334~ 롤 로그인 때) 또는 접속 표시 중 더 최근 것 · 둘 다 없으면 「버전 모름」
  const cnt = {}, L = latest(), since = Date.now() - 14 * 86400e3;
  let unk = 0, all = 0;
  for (const x of people()) { if (x.last <= since) continue; all++; const a = S.accounts[x.key] || {}, pv = x.p && x.p.app, v = a.app && (!pv || (a.lastSeen || 0) >= ((x.p && x.p.at) || 0)) ? a.app : (pv || a.app); if (v) cnt[v] = (cnt[v] || 0) + 1; else unk++; }
  const rows = Object.entries(cnt).sort((a, b) => vcmp(b[0], a[0])), max = Math.max(1, unk, ...rows.map(r => r[1]));
  const bar = (lab, n, cls) => `<div class="bar"><span>${lab}</span><span class="t"><i class="${cls}" style="width:${n / max * 100}%"></i></span><span class="n">${n}명</span></div>`;
  $('vers-n').textContent = all ? `최근 14일 앱을 켠 계정 ${all}명` : '최근 14일 앱을 켠 계정';
  $('vers').innerHTML = all ? rows.map(([v, n]) => bar(`v${esc(v)}${v === L ? ' <span class="tag gold">최신</span>' : ''}`, n, v === L ? '' : 'old')).join('') + (unk ? bar('<span class="mute">버전 모름</span>', unk, 'unk') : '')
    + '<div class="mute vers-note">버전 = 그 계정이 마지막으로 앱을 켤 때의 버전(그 뒤 업데이트됐을 수 있음) · 버전 모름 = v0.1.334 전에 마지막으로 켠 뒤 접속 기록이 지워진 계정(다음에 켜면 채워짐)</div>' : '<div class="empty">최근 14일 앱을 켠 계정이 없습니다</div>';
}
function renderDays() {
  const D = S.days || [], max = Math.max(1, ...D.map(x => x.m + x.n));
  $('days').innerHTML = D.map(x => `<div class="d" title="${x.d} · 내전 ${x.m} · 일반 ${x.n}"><span class="k">${x.m + x.n || ''}</span><div class="c"><i class="m" style="height:${x.m / max * 100}%"></i><i class="n" style="height:${x.n / max * 100}%"></i></div><span class="x">${x.d.slice(5).replace('-', '/')}</span></div>`).join('');
}
let PPLF = 'all';   // 사람 탭 거르기
function renderPeople() {
  const q = $('q').value.trim().toLowerCase().replace(/\s/g, ''), L = latest();
  commDaysLoad(() => { renderPeople(); renderVers(); renderKpis(); });   // 🏘️ 커뮤니티 서버 = 그 서버 기록에 나온 사람(처음 한 번 받음)
  let P = people(!!q);
  if (q) P = P.filter(x => (x.name + '#' + x.tag).toLowerCase().replace(/\s/g, '').includes(q));
  P.sort((a, b) => (b.on - a.on) || (b.last - a.last));
  // 🔎 2026-12-08 거르기(사장님: 많은 인원 관리) = 접속 중 · 방 안 · 대회 참가자 · 옛 버전 · 동의 전 · 신고·제재 — 수와 함께 · 대회가 있으면 「대회」 칸에 팀
  const TM = {}, tnL = Object.values(S.tn || {}).filter(t => t && t.name && t.st !== 'done');
  for (const t of tnL) for (const [tk, tm] of Object.entries(t.teams || {})) for (const [k, m] of Object.entries((tm && tm.mem) || {})) if (m && !TM[k]) TM[k] = (tm.name || tk) + (m.r === 'cap' ? ' · 팀장' : m.r === 'sub' ? ' · 후보' : '');
  for (const t of tnL) for (const k of Object.keys(t.pts || {})) if (!TM[k]) TM[k] = '참가자';
  const opR = new Set(openReports().map(r => r.target));
  const F = { on: x => x.on, room: x => !!(x.on && x.p && x.p.room), tm: x => !!TM[x.key], old: x => !!(x.p && x.p.app && vcmp(x.p.app, L) < 0), nopub: x => !(((S.accounts || {})[x.key] || {}).pub > 0), flag: x => banOn(x.ban) || banOn(S.mutes[x.key]) || warnN(x.key) > 0 || opR.has(x.key) };
  const FN = {}; for (const k of Object.keys(F)) FN[k] = P.filter(F[k]).length;
  if (PPLF !== 'all' && !FN[PPLF]) PPLF = 'all';
  { const fb = $('ppl-f'), chip = (k, lab, cls) => k === 'all' || k === 'on' || FN[k] ? `<button class="${PPLF === k ? 'on' : ''}${cls || ''}" data-pplf="${k}">${lab} <b>${k === 'all' ? P.length : FN[k]}</b></button>` : '';
    if (fb) fb.innerHTML = chip('all', '전체') + chip('on', '접속 중') + chip('room', '방 안') + chip('tm', '대회 참가자') + chip('old', '옛 버전', ' warn') + chip('nopub', '기록 공개 동의 전') + chip('flag', '신고·제재', ' warn'); }
  { const th = $('ppl-th'); if (th) th.hidden = !tnL.length; }
  if (PPLF !== 'all') P = P.filter(F[PPLF]);
  $('ppl').innerHTML = P.length ? P.map(x => {
    const v = x.p && x.p.app, room = x.p && x.p.room && S.roomList[x.p.room];
    return `<tr class="click" data-k="${esc(x.key)}"><td><b>${esc(x.name)}</b><span class="mute">#${esc(x.tag)}</span>${banOn(x.ban) ? '<span class="tag ban">정지</span>' : ''}${banOn(S.mutes[x.key]) ? '<span class="tag old">채팅 금지</span>' : ''}${warnN(x.key) ? `<span class="tag">경고 ${warnN(x.key)}</span>` : ''}${opR.has(x.key) ? '<span class="tag ban">신고</span>' : ''}</td>
      <td>${pStatHtml(pStat(x.key))}${x.on && room ? `<small class="mute" style="margin-left:6px">${esc(room.name)} 방</small>` : ''}</td>${tnL.length ? `<td>${TM[x.key] ? esc(TM[x.key]) : '<span class="mute">—</span>'}</td>` : ''}
      <td>${v ? `v${esc(v)}${vcmp(v, L) < 0 ? ' <span class="tag old">옛 버전</span>' : ''}` : '<span class="mute">—</span>'}</td><td class="mute">${ago(x.last)}</td></tr>`;
  }).join('') : `<tr><td colspan="5" class="empty">${q ? '찾는 회원이 없습니다' : COMM ? '이 서버에 가입했거나 이 서버에서 내전을 한 사람이 아직 없습니다 · 이름으로 찾으면 모든 계정에서 찾습니다' : '찾는 회원이 없습니다'}</td></tr>`;
  const cap = $('ppl-cap'); if (cap) cap.textContent = COMM ? (q ? '모든 계정에서 찾는 중' : `이 서버 회원 ${P.length}명 · 가입·접속·이 서버 기록 기준${S.allDays ? '' : ' · 기록 불러오는 중'} · 이름으로 찾으면 모든 계정`) : '';
}
$('q').oninput = renderPeople;
{ const fb = $('ppl-f'); if (fb) fb.onclick = e => { const b = e.target.closest('[data-pplf]'); if (b) { PPLF = b.dataset.pplf; renderPeople(); } }; }
$('ppl').onclick = e => { const r = e.target.closest('tr[data-k]'); if (r) openPerson(r.dataset.k); };
function renderBans() {
  const all = Object.entries(S.bans).map(([k, b]) => ({ k, ...b })), on = all.filter(banOn).sort((a, b) => a.until - b.until), off = all.filter(b => !banOn(b));
  $('bans-n').textContent = on.length ? on.length + '명' : '';
  $('bans').innerHTML = on.length ? on.map(b => `<tr><td class="click" data-k="${esc(b.k)}"><b>${esc(b.name || b.k.slice(0, 8))}</b></td><td>${esc(b.reason || '—')}</td><td>${until(b)}</td><td class="mute">${esc(b.by || '')} · ${fmt(b.at || 0)}</td><td><button class="btn sm" data-unban="${esc(b.k)}">해제</button></td></tr>`).join('') : '<tr><td colspan="5" class="empty">정지 중인 회원이 없습니다</td></tr>';
  $('bans-old').innerHTML = off.length ? off.map(b => `<tr><td>${esc(b.name || b.k.slice(0, 8))}</td><td>${esc(b.reason || '—')}</td><td class="mute">${fmt(b.until)}에 끝남</td><td><button class="btn sm" data-clear="${esc(b.k)}">기록 지우기</button></td></tr>`).join('') : '<tr><td class="empty">없습니다</td></tr>';
}
document.querySelector('section[data-p="bans"]').onclick = e => {
  const u = e.target.closest('[data-unban]'), c = e.target.closest('[data-clear]'), p = e.target.closest('[data-k]');
  if (u) unban(u.dataset.unban); else if (c) unban(c.dataset.clear, true); else if (p) openPerson(p.dataset.k);
};
const ACT = { tdrcan: '밴픽 취소하고 다시', tdrrf: '롤 화면 새로고침', tcs: '팀장 출사표', tpd: '선수 지명', tasec: '자동 게임 시작 바꿈', tdc: '디스코드 아레나', tpts: '대회 점수', tauto: '자동 배치', commadd: '커뮤니티 만듦', tgame: '대회 게임 바꿈', ihround: '운영 내전 판', commdc: '커뮤니티 디스코드', tfl: '피어리스 바꿈', trpw: '경기 방 공개 설정', tmopen: '경기 방 엶', tmclose: '경기 방 닫음', flags: '원격 끄기 바꿈', pageedit: '서버 페이지 고침', inqreply: '문의 답변', inqdone: '문의 처리 끝', passmake: '입장 코드 만듦', passdm: '초대장 디스코드로 보냄', passdel: '입장 코드 지움', mexp: '이용 기간 바꿈', gateon: '입장 코드 켬', gateoff: '입장 코드 끔', mapprove: '가입 승인', mreject: '가입 거절', mmemo: '가입 메모', mdel: '가입 기록 지움', gamefix: '경기 기록 고침', gamedel: '경기 기록 지움', wipe: '개인정보 지움', cap: '자리 한도 바꿈', tnew: '대회 만듦', tdel: '대회 지움', thide: '대회 숨김·보임', tst: '대회 상태 바꿈', tgen: '대진 짬', twin: '대회 승자 정함', tres: '대회 결과 지움', opadd: '운영자 추가', opdel: '운영자 뺌', ban: '정지', unban: '정지 해제', kick: '방에서 내보냄', roomdel: '방 지움', warn: '경고', mute: '채팅 금지', unmute: '채팅 금지 해제', report: '신고 처리', notice: '공지', unnotice: '공지 내림' };
const warnN = k => Object.keys(S.warns[k] || {}).length;
const openReports = () => Object.entries(S.reports || {}).map(([id, r]) => ({ id, ...r })).filter(r => r && r.st !== 'done');
// ── 🏆 대회(v0.1.291) — `${CT}/tourneys/{대회}` = {name, fmt se|rr, bo, boF, st draft|live|done, at, by, teams{팀: {name, tag, seed, mem{puuid: {n, r cap|sub|''}}}}, matches{…}, res{경기: {게임: {w, day, at}}}}
//   계산(대진 만들기·점수·진출·순위) = tourney.js(앱과 같은 파일 · window.tnTourney) · res는 방장 앱이 판을 기록할 때 씀(규칙이 경기 기록과 대조) · 운영자는 승자 정하기(기권·부전승)·결과 지우기
const TNC = window.tnTourney;
let TSEL = null, TSEL_R = null;   // TSEL_R = 주소(#tn=)에서 되살린 대회 · 🧾 2026-12-18 끝난 대회면 안 띄움
const TN_BAN = /(msi|worlds|월즈|롤드컵|first\s*stand|퍼스트\s*스탠드|\blcs\b|cblol|\blec\b|\blck\b|\blpl\b|\blcp\b|riot|라이엇|league\s*of\s*legends|리그\s*오브\s*레전드|lol\s*esports|공식|official)/i;
const TN_ST = { draft: '준비 중', live: '진행 중', done: '끝남' }, TN_FMT = { se: '싱글 토너먼트', rr: '풀리그', ih: '운영 내전' }, TN_ROLE = { cap: '팀장', '': '선수', sub: '후보' };
const tnP = (id, rest) => `${CT}/tourneys${id ? '/' + id : ''}${rest ? '/' + rest : ''}`;
const rid = pre => pre + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const tnErr = e => /permission/i.test(e.message || '') ? '서버가 거절했습니다 · 대회 규칙이 아직 서버에 적용되지 않았을 수 있습니다' : (e.message || '실패');
async function loadTour() { try { S.tn = (await get(tnP())) || {}; } catch (e) { S.tn = {}; } if (!S.tmr) S.tmr = {}; if (!S.tml) S.tml = {};
  try { renderTour(); } catch (e) { console.error('대회 화면', e); const d = $('tn-detail'); if (d) d.innerHTML = `<div class="sec card"><div class="empty">대회 화면을 그리지 못했습니다 · 새로고침해 주세요<br><small class="mute">${esc(String(e && e.message || e).slice(0, 160))}</small></div></div>`; } }   // 🩹 조용히 빈 화면이 되지 않게
let _tnDcWarn = '';   // 🩹 2026-12-08 디스코드 채널 정리가 덜 됐으면 끝난 알림 뒤에 붙여 알려 줌(예전엔 조용히 넘어감)
async function tnDo(fn, okMsg) { _tnDcWarn = ''; try { await fn(); if (_tnDcWarn) toast((okMsg ? okMsg + ' · ' : '') + _tnDcWarn, true, 9000); else if (okMsg) toast(okMsg); } catch (e) { toast(tnErr(e), true); } _tnDcWarn = ''; await loadTour(); }
let TVIEW = null, TMSEL = null, TNEW = false, TSET = false;   // TSET = 「이 대회 설정」 칸 열림   // v0.1.292 화면 = 'teams' | 'matches'(안 고르면 대진이 있으면 대진) · 고른 경기 · 새 대회 칸 열림
function renderTour() {
  const L = Object.entries(S.tn || {}).filter(([, t]) => t && t.name).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  // 🗂️ 2026-12-18 사장님: 「목록을 펼치면 끝난 대회까지 쭉 나옴」 → 진행 중·준비 중 먼저 · 끝난·숨긴 대회는 「끝난 대회 n개」 아래로 접음
  const LA = L.filter(([, t]) => t.st !== 'done' && !t.hid), LD = L.filter(([, t]) => t.st === 'done' || t.hid);
  if (TSEL_R && S.tn && S.tn[TSEL_R]) { const x = S.tn[TSEL_R]; if (TSEL === TSEL_R && (x.st === 'done' || x.hid)) { TSEL = null; TVIEW = null; } TSEL_R = null; }   // 🧾 2026-12-18 사장님: 끝낸 대회를 보던 주소로 다시 들어오면 그 대회가 떠 있음 → 끝난·숨긴 대회는 되살리지 않음(목록에서 고르면 열림)
  if (TSEL && !(S.tn || {})[TSEL]) TSEL = null; if (!TSEL && LA.length) TSEL = LA[0][0];   // 🧾 2026-12-18 사장님: 다 끝남인데 들어오면 끝난 대회가 떠 있고 새 대회 만들라고 안 뜸 → 진행 중·준비 중이 없으면 안 고름 = 만들기 칸(끝난 대회는 「대회 목록」에서)
  const tnbH = ([id, t]) => `<button class="tnb${id === TSEL ? ' on' : ''}" data-tsel="${esc(id)}"><b>${esc(t.name)}</b><span class="st-chip ${t.st === 'live' ? 'live' : t.st === 'draft' ? 'prep' : 'done'}">${TN_ST[t.st] || esc(t.st)}</span>${t.hid ? '<span class="st-chip done" title="앱·대회 페이지에서 안 보임 · 기록은 남음">숨김</span>' : ''}</button>`;
  // 🧭 2026-12-04 대회 고르기 = 「대회 목록 ▾」 메뉴 하나(사장님: 버튼이 너무 많고 정신 사나움)
  $('tn-list').innerHTML = L.length ? (LA.length ? LA.map(tnbH).join('') : '<span class="mute tn-none">진행 중·준비 중인 대회가 없습니다</span>')
    + (LD.length ? `<button class="tnb fold" data-tdone>${TNDONE ? '▴' : '▾'} 끝난 대회 ${LD.length}개</button>` + (TNDONE ? LD.map(tnbH).join('') + `<button class="tnb dclean" data-tclean title="끝난 대회를 골라 한꺼번에 지웁니다">끝난 대회 정리 · 여러 개 지우기</button>` : '') : '')
    : '<span class="mute">아직 대회가 없습니다</span>';
  $('tn-list').insertAdjacentHTML('beforeend', '<button class="tnb new" data-tnew>＋ 새 대회 만들기</button>');   // 🧭 2026-12-04 위 한 줄(대회 목록·새 대회)을 없앰(사장님: 칸만 차지) → 목록 안으로
  { const fb = $('tn-list').querySelector('[data-tdone]'); if (fb) fb.onclick = e => { e.stopPropagation(); TNDONE = !TNDONE; renderTour(); }; }
  { const cb = $('tn-list').querySelector('[data-tclean]'); if (cb) cb.onclick = e => { e.stopPropagation(); $('tn-list').classList.add('hide'); tnCleanDone(); }; }
  { const nb = $('tn-list').querySelector('[data-tnew]'); if (nb) nb.onclick = () => { $('tn-list').classList.add('hide'); TNEW = true; renderTour(); setTimeout(() => { try { $('tn-name').focus(); window.scrollTo(0, 0); } catch (_) {} }); }; }
  $('tn-list').querySelectorAll('[data-tsel]').forEach(b => b.onclick = () => { TSEL = b.dataset.tsel; TVIEW = null; TMSEL = null; TSET = false; $('tn-list').classList.add('hide'); renderTour(); });
  { const cur = TSEL && S.tn[TSEL]; $('tn-pick').innerHTML = L.length ? `<span>대회 목록</span><b>${LA.length}</b>${LD.length ? `<small class="tn-pd">끝남 ${LD.length}</small>` : ''}<i>▾</i>` : '<span>대회 목록</span><b>0</b>'; $('tn-pick').disabled = !L.length; void cur; }
  const noSel = !TSEL; $('tn-form').classList.toggle('hide', !(TNEW || noSel));
  $('tn-new-btn').textContent = TNEW && L.length ? '닫기' : '＋ 새 대회'; $('tn-new-btn').classList.toggle('hide', noSel); $('tn-cancel').classList.toggle('hide', noSel); $('tn-detail').classList.toggle('hide', !!(TNEW && L.length));   // 새 대회를 만드는 동안 = 그 칸만
  renderTourDetail();
  { const fp = $('tn-fpk'), on = noSel && L.length > 0; fp.classList.toggle('hide', !on); if (on) $('tn-fpk-slot').appendChild($('tn-pick')); }   // 🧾 2026-12-18 안 고름 = 「대회 목록」 버튼을 만들기 칸 위로(위쪽 줄 .tn-bar는 숨김)
  { const lv = $('tn-lv'); if (lv) lv.textContent = L.some(([, t]) => t.st === 'live') ? 'LIVE' : ''; }   // 🎨 왼쪽 메뉴 대회 옆 LIVE
  renderHome();
}
$('tn-cancel').onclick = () => { TNEW = false; renderTour(); };   // 🧭 새 대회 칸 = 취소
$('tn-new-btn').onclick = () => { TNEW = !TNEW; renderTour(); if (TNEW) $('tn-name').focus(); };
document.body.appendChild($('tn-list'));
$('tn-pick').onclick = e => { e.stopPropagation(); const L = $('tn-list'); L.classList.toggle('hide'); if (!L.classList.contains('hide')) { const r = $('tn-pick').getBoundingClientRect(); L.style.position = 'fixed'; L.style.top = Math.round(r.bottom + 4) + 'px'; L.style.left = Math.round(Math.max(8, Math.min(r.right - L.offsetWidth, innerWidth - L.offsetWidth - 8))) + 'px'; } };
window.addEventListener('scroll', () => $('tn-list').classList.add('hide'), { passive: true });
document.addEventListener('click', e => { if (!e.target.closest('#tn-pick') && !e.target.closest('#tn-list')) $('tn-list').classList.add('hide'); });
// 🏷️ 2026-12-18 본선 방식 이름 = 경기 수로(사장님: 「싱글 토너먼트·풀리그가 헷갈림」 → 「C로 · 괄호 안에 A」) · n = 팀 수 · short = 경기 수 빼고
const tnFmtNm = (f, n, short) => { n = Math.max(2, Number(n) || 8); if (f === 'ih') return '운영 내전'; if (f === 'rr') return `${n}팀 리그${short ? '' : ` · ${n * (n - 1) / 2}경기`}`;
  const p = 2 ** Math.ceil(Math.log2(n)); return `${p === 2 ? '결승' : p + '강'} 토너먼트${short ? '' : ` · ${n - 1}경기`}`; };
const TN_FMT_SUB = { se: '대진표 · 이긴 팀만 다음 경기', rr: '순위표 · 전 팀이 서로 한 판씩' };
function tnFormSync() {   // 🧾 2026-12-18 만들 때 경기 규칙(사장님: 피어리스 같은 설정을 처음 단계에서) · 안 쓰는 칸은 흐리게
  const f = $('tn-fmt').value, ih = f === 'ih', bo = Number($('tn-bo').value) || 1, bf = Number($('tn-bof').value) || 0;
  { const n = (document.querySelector('input[name="tn-size"]:checked') || {}).value === '80' ? 16 : 8; for (const o of $('tn-fmt').options) if (TN_FMT_SUB[o.value]) o.textContent = `${tnFmtNm(o.value, n)} (${TN_FMT_SUB[o.value]})`; }
  $('tn-bof').disabled = f !== 'se'; $('tn-bo').disabled = ih;
  const many = !ih && (bo > 1 || (f === 'se' && bf > 1)); $('tn-fl').disabled = !many; if (!many) $('tn-fl').value = '';
  $('tn-fhelp').textContent = ih ? '운영 내전 = 판마다 운영진이 팀을 짜고 한 판씩 · 판 수·피어리스는 쓰지 않습니다'
    : !many ? '피어리스 = 3·5판 경기에서만 씁니다(판 수를 3판 이상으로 하면 고를 수 있음)'
    : $('tn-fl').value ? `피어리스 ${$('tn-fl').value === 'hard' ? '하드 = 두 팀이 앞 판에 쓴 챔피언' : '소프트 = 우리 팀이 앞 판에 쓴 챔피언'}을 같은 경기에서 다시 못 씀 · 앱이 챔피언 선택 때 알려 주고 위반은 기록(롤 자체는 못 막음)`
    : '게임·자동 게임 시작·관전 지연은 기본값(협곡 토너먼트 교차 선택 · 3분 · 실시간) · 만든 뒤 「이 대회 설정」에서 바꿀 수 있습니다';
}
for (const k of ['tn-fmt', 'tn-bo', 'tn-bof', 'tn-fl']) $(k).onchange = tnFormSync;
document.querySelectorAll('input[name="tn-size"]').forEach(r => r.addEventListener('change', tnFormSync));
tnFormSync();   // 🎲 운영 내전 = 판 수는 판마다 정함
$('tn-go').onclick = () => {
  const name = $('tn-name').value.trim().slice(0, 30); if (!name) return toast('대회 이름을 적어 주세요', true);
  if (TN_BAN.test(name)) return toast('라이엇 공식 대회 이름이나 「공식」·「라이엇」은 대회 이름에 쓸 수 없습니다', true);
  const fmt = ['rr', 'ih'].includes($('tn-fmt').value) ? $('tn-fmt').value : 'se', bo = fmt === 'ih' ? 1 : Number($('tn-bo').value) || 1, boF = fmt === 'se' ? Number($('tn-bof').value) || 0 : 0, id = rid('t');
  const kind = fmt === 'ih' ? null : 'qcup', how = kind ? TN_KIND[kind].how : null, size = kind ? ((document.querySelector('input[name="tn-size"]:checked') || {}).value === '80' ? 80 : 40) : 0;   // 🧾 2026-12-18 사장님: 「큐컵 / 소규모 대회는 모두 같은 대회 = 큐컵 · 그 안에서 40명 소규모 / 80명 대규모」 · 규모별로 달라지는 진행은 아직 안 정함
  // 🧾 2026-12-18 경기 규칙도 만들 때 = 게임·피어리스·자동 게임 시작·관전 지연(기본값이면 안 씀 = 예전 대회와 같은 모양)
  const fl = !$('tn-fl').disabled && ['soft', 'hard'].includes($('tn-fl').value) ? $('tn-fl').value : null;
  const ex = Object.assign({}, boF ? { boF } : {}, how ? { how } : {}, kind ? { kind, size } : {}, fl ? { fearless: fl } : {});
  const why = [kind ? tnKindTx({ kind, size }) : '', fl ? `피어리스 ${fl === 'hard' ? '하드' : '소프트'}` : ''].filter(Boolean).join(' · ');
  tnDo(async () => { await api('PUT', tnP(id), Object.assign({ name, fmt, bo, st: 'draft', at: Date.now(), by: ME.name }, ex)); await logIt({ act: 'tnew', target: id, name, reason: why }); TSEL = id; TVIEW = null; TMSEL = null; TNEW = false; $('tn-name').value = ''; $('tn-fl').value = ''; tnFormSync(); }, '대회를 만들었습니다 · 이제 팀을 등록하세요');
};
// 🫧 2026-12-15 팀 짜는 방법(how) = auto 운영진이 짜기 · pd 팀장 지명 · cs 출사표 + 지명 · 없음(예전 대회) = 버튼 모두
const TN_HOW = { auto: '운영진이 짜기', pd: '팀장 지명', cs: '출사표 + 팀장 지명' };
// 🧾 2026-12-18 대회 종류 = 팀 짜는 방법·순서가 고정 · 새 종류는 여기에(사장님: 필요하면 새로 만듦)
const TN_KIND = { qcup: { n: '큐컵', how: 'cs' }, small: { n: '큐컵', how: 'auto' } };   // small = 12-18 잠깐 있던 「소규모 대회」 종류(= 큐컵 40명으로 보임)
const TN_SIZE = { 40: { n: '소규모', tm: 8 }, 80: { n: '대규모', tm: 16 } };
const tnFmtTx = (t, short) => tnFmtNm(t.fmt, tnTeams(t).length || (TN_SIZE[tnSize(t)] || {}).tm || 8, short);   // 🏷️ 머리 줄 = 「8강 토너먼트 · 7경기」(팀이 있으면 그 수)
const tnSize = t => t && t.kind ? (TN_SIZE[t.size] ? Number(t.size) : t.kind === 'small' ? 40 : 0) : 0;
const tnKindTx = t => TN_KIND[t && t.kind] ? TN_KIND[t.kind].n + (tnSize(t) ? ` · ${TN_SIZE[tnSize(t)].n} ${tnSize(t)}명` : '') : '';
const tnHow = t => TN_HOW[t && t.how] ? t.how : '';
const tnHowHas = (t, x) => { const h = tnHow(t); return !h || h === x || (h === 'cs' && x === 'pd'); };
const tnTeams = t => Object.entries(t.teams || {}).map(([id, x]) => Object.assign({ id }, x)).sort((a, b) => (a.seed || 0) - (b.seed || 0) || String(a.name).localeCompare(String(b.name), 'ko'));
const tnResN = t => Object.values(t.res || {}).reduce((n, g) => n + Object.keys(g || {}).length, 0);
const tnCanDel = t => t.st !== 'live';   // 🗄️ 2026-12-18 사장님: 「끝난 테스트 대회를 지울 버튼이 없음」 → 진행 중만 막음 · 결과가 있는 대회는 이름 적기 + 백업 파일을 먼저 내려받고 지움(예전 12-14 = 결과 없는 준비 중만)
const tnDcBusy = t => !!(t && t.dc && t.dc.hall);   // 디스코드 아레나·경기 채널이 남은 대회 = 먼저 정리(안 하면 채널이 남음)
function tnBackupDl(list) {   // 지우기 전 백업 = 대회 칸 통째(JSON) · 되돌리기 = 이 파일로 관리자 PUT
  const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const body = { srv: COMM || '_base', at: Date.now(), by: ME && ME.name || '', tourneys: Object.fromEntries(list.map(([id, t]) => [id, t])) };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 1)], { type: 'application/json' }));
  a.download = `대회백업-${(COMMS[COMM] || {}).name || COMM || '기본'}-${list.length === 1 ? String(list[0][1].name || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 30) : list.length + '개'}-${d}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function tnDcFree(id, t) {   // 🏟️ 2026-12-18 지우기 전 디스코드 정리(큐 테스트 대회 4개 = 끝났는데 dc 기록이 남아 있었음) · 서버 아레나는 그대로 · 이 대회 경기 채널(봇이 만든 것)만 · 이미 지운 카테고리면 중계가 할 일 없이 ok
  if (!tnDcBusy(t)) return true;
  const j = await tnDc({ act: 'end', hall: t.dc.hall, cat: t.dc.cat, tid: id }, true);
  if (!j || j.err) return false;
  tnDcLeft(j); await api('DELETE', tnP(id, 'dc')); t.dc = null; await logIt({ act: 'tdc', target: id, name: t.name, reason: '대회 지우기 전 디스코드 정리' }); return true;
}
async function tnDelOne(id, t) {   // 대회 칸 + 남은 이 대회 경기 방 지움
  if (!(await tnDcFree(id, t))) throw new Error(`「${t.name}」 디스코드 경기 채널을 정리하지 못해 지우지 않았습니다 · 「마무리」 화면 「아레나 닫기」를 먼저 눌러 주세요`);
  let rl = {}; try { rl = (await api('GET', `${CT}/roomList`)) || {}; } catch (_) {}
  for (const rid0 of Object.keys(rl).filter(x => rl[x] && String(rl[x].tm || '').startsWith(id + '|'))) { await api('DELETE', `${CT}/roomList/${rid0}`); await api('DELETE', `${CT}/rooms/${rid0}`); }
  await api('DELETE', tnP(id)); await logIt({ act: 'tdel', target: id, name: t.name, reason: tnResN(t) ? `결과 ${tnResN(t)}판` : '' });
}
let TNDONE = false;   // 대회 목록 「끝난 대회」 펼침
async function tnCleanDone() {   // 🧹 끝난 대회 여러 개 한꺼번에 지우기(번호로 고름) · 🧾 2026-12-18 사장님: 「대회 백업 창이 왜 자꾸 뜨냐」 → 자동 백업 내려받기 뺌(필요하면 대회마다 「백업 받기」)
  const LD = Object.entries(S.tn || {}).filter(([, t]) => t && t.name && (t.st === 'done' || t.hid) && t.st !== 'live').sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  if (!LD.length) return toast('끝난 대회가 없습니다');
  const ln = LD.map(([, t], i) => `${i + 1}. ${t.name}${tnResN(t) ? ` · 결과 ${tnResN(t)}판` : ''}${tnDcBusy(t) ? ' · 디스코드 경기 채널도 정리' : ''}`).join('\n');
  const ans = (prompt(`지울 끝난 대회 번호를 적어 주세요(쉼표로 · 「모두」 = 전부)\n\n${ln}\n\n판 기록 자체는 남습니다`, '') || '').trim(); if (!ans) return;
  const pick = /^(모두|전부|all)$/i.test(ans) ? LD : [...new Set(ans.split(/[\s,·]+/).map(Number).filter(n => n >= 1 && n <= LD.length))].map(n => LD[n - 1]);
  const ok = pick; if (!ok.length) return toast('고른 대회가 없습니다', true);
  if ((prompt(`이 ${ok.length}개 대회를 지웁니다. 되돌릴 수 없습니다.\n${ok.map(([, t]) => '· ' + t.name).join('\n')}${ok.some(([, t]) => tnDcBusy(t)) ? '\n(디스코드 아레나를 쓴 대회 = 이 대회 경기 채널만 정리 · 아레나는 그대로)' : ''}\n\n지우려면 「지우기」라고 적어 주세요.`) || '').trim() !== '지우기') return;
  const fail = [];
  await tnDo(async () => { for (const [id, t] of ok) { try { await tnDelOne(id, t); } catch (e) { fail.push(t.name); } } if (ok.some(([id]) => id === TSEL && !fail.includes(S.tn[id] && S.tn[id].name))) { TSEL = null; TVIEW = null; TMSEL = null; } }, `끝난 대회 ${ok.length - fail.length}개를 지웠습니다`);
  if (fail.length) toast(`못 지운 대회 ${fail.length}개(디스코드 경기 채널 정리 실패): ${fail.join(', ')} · 그 대회 「마무리」 화면에서 아레나를 먼저 정리해 주세요`, true);
}
async function tnDup(t) {   // 🔁 같은 참가자·팀·설정으로 새 준비 중 대회
  const names = new Set(Object.values(S.tn || {}).map(x => x && x.name));
  const base = String(t.name).replace(/\s*\d+$/, '') || t.name; let n0 = 2; while (names.has(`${base} ${n0}`)) n0++;
  const name = (prompt('새 대회 이름(참가자·팀·설정을 그대로 옮깁니다 · 대진·결과는 비어 있음)', `${base} ${n0}`.slice(0, 30)) || '').trim().slice(0, 30); if (!name) return;
  if (TN_BAN.test(name)) return toast('라이엇 공식 대회 이름이나 「공식」·「라이엇」은 쓸 수 없습니다', true);
  const id = rid('t'), keep = ['fmt', 'bo', 'boF', 'how', 'kind', 'size', 'fearless', 'asec', 'spd'], o = { name, st: 'draft', at: Date.now(), by: ME.name };
  for (const k of keep) if (t[k] != null) o[k] = t[k];   // 경기 방 비밀번호(rpw)는 대회 번호에 묶여 있어 안 옮김 → 비공개면 새 대회에서 다시 정하기
  if (t.pcfg) { o.pcfg = Object.assign({}, t.pcfg); delete o.pcfg.lock; }   // 점수 확정은 새 대회를 시작할 때 다시
  if (t.pts) { o.pts = {}; for (const [k, p] of Object.entries(t.pts)) if (p) { const q = Object.assign({}, p); delete q.evf; o.pts[k] = q; } }
  if (t.teams && t.fmt !== 'ih') { o.teams = {}; for (const [k, tm] of Object.entries(t.teams)) if (tm && !/^r\d+m\d+[ab]$/.test(k)) o.teams[k] = tm; }   // 운영 내전 판별 팀(r1m0a 등)은 안 옮김
  return tnDo(async () => { await api('PUT', tnP(id), o); await logIt({ act: 'tnew', target: id, name, reason: `「${t.name}」 복제` }); TSEL = id; TVIEW = null; TMSEL = null; TSET = false; },
    `「${name}」을 만들었습니다 · 참가자 ${Object.keys(o.pts || {}).length}명${o.teams ? ` · 팀 ${Object.keys(o.teams).length}개` : ''} 그대로 · 대진을 짜고 시작하세요`);
}
// 대진표 그림 — 라운드 = 열 · 칸 높이를 똑같이 나눠 선이 맞물림(앱 오른쪽 창과 같은 방식) · pre = 미리 보기(누를 수 없음)
function tnBracket(t, R, pre) {
  const row = (m, tm, sc) => `<div class="t${!tm ? ' tbd' : m.win ? (m.win === tm.id ? ' win' : ' lose') : ''}"><span>${tm ? esc(tm.name) : '미정'}</span>${tm && tm.tag ? `<small>${esc(tm.tag)}</small>` : ''}<em>${tm && m.ta && m.tb && m.games.length ? sc : ''}</em></div>`;
  return `<div class="tn-bk">${R.byRound.map((rd, ri) => `<div class="col"><div class="rn">${esc(rd.name)}</div><div class="cells">${rd.matches.map(m => m.how === 'bye' && ri === 0
    ? `<div class="cell"><div class="m bye"><div class="t"><span>${esc((m.ta || m.tb || {}).name || '')}</span><small>부전승</small></div></div></div>`
    : `<div class="cell"><div class="m${pre ? ' pre' : ''}${m.state === 'live' ? ' live' : ''}${!pre && TMSEL === m.id ? ' sel' : ''}"${pre ? '' : ` data-bm="${esc(m.id)}"`}>${row(m, m.ta, m.sa)}${row(m, m.tb, m.sb)}</div></div>`).join('')}</div></div>`).join('')}</div>`;
}
const tnStt = m => m.how === 'bye' ? '부전승' : m.how === 'admin' ? '운영자 판정' : m.how === 'draw' ? '무승부' : { wait: '앞 경기 대기', ready: '대기', live: '진행 중', done: '끝', void: '' }[m.state];
// 고른 경기 상세 — 점수·기록된 판·승자 정하기(기권·몰수)·결과 지우기
function tnMatchDetail(t, R) {
  const m = R.matches[TMSEL]; if (!m) return '<div class="tn-det"><div class="mute">경기를 누르면 여기에 자세히 나옵니다</div></div>';
  const A = m.ta, B = m.tb, cls = x => m.win && x ? (m.win === x.id ? 'win' : 'lose') : '', multi = R.byRound[m.r - 1].matches.length > 1;
  return `<div class="tn-det"><div class="h"><b>${esc(m.rn)}${multi ? ' ' + m.no + '경기' : ''}</b><span>${esc(m.mode || TNC.BO_KO(m.bo))}</span><span class="tag${m.state === 'live' ? ' gold' : ''}">${tnStt(m)}</span></div>`
    + `<div class="vs"><b class="${cls(A)}">${A ? esc(A.name) : '미정'}</b><em>${A && B ? (m.games.length || m.state === 'done' ? m.sa + ' : ' + m.sb : 'VS') : '–'}</em><b class="${cls(B)}">${B ? esc(B.name) : '미정'}</b></div>`
    + tmRoomHtml(t, m)   // 🛎️ 2026-12-06 사장님 메모 7: 경기 방(지금 시작·멈춤)을 맨 위로 — 아래에 숨어 있었음
    + (t.st === 'live' && m.state !== 'done' ? tnRosterHtml(t, m) : '')   // 🏟️ 두 팀 출석(방 안·접속·미접속)
    + (m.games.length ? `<ul class="gms">${m.games.map((g, i) => `<li>${i + 1}판 · ${esc((t.teams[g.w] || {}).name || '?')} 승${g.day ? ' · ' + esc(g.day.slice(5)) : ''}</li>`).join('')}</ul>` : `<p class="mute" style="margin:0 0 12px;font-size:12.5px">${A && B ? '아직 기록된 판이 없습니다 · 경기 방을 열면 두 팀 선수 앱이 자동으로 들어가고, 판이 끝나면 결과가 여기에 쌓입니다' : '앞 경기가 끝나면 두 팀이 정해집니다'}</p>`)
    + (m.how !== 'bye' && m.state !== 'done' && A && B ? '<details class="tn-adv"><summary>경기 시간 · 승자 직접 정하기(보통은 필요 없음)</summary>' : '')
    + (m.how !== 'bye' && m.state !== 'done' ? `<label>경기 시간(대회 페이지에 「남은 시간」으로 보임)</label><div class="row tn-when"><input type="datetime-local" class="in" data-when="${esc(m.id)}" value="${esc(tnLocal((t.matches[m.id] || {}).when))}"><button class="btn sm gold" data-ta="when" data-k="${esc(m.id)}">저장</button>${(t.matches[m.id] || {}).when ? `<button class="btn sm" data-ta="whenclr" data-k="${esc(m.id)}">지우기</button>` : ''}</div><div class="tn-whenq">${[['30', '30분 뒤'], ['60', '1시간 뒤'], ['t20', '오늘 20시'], ['t21', '오늘 21시'], ['n20', '내일 20시']].map(([v, n]) => `<button class="btn sm" data-ta="whenq" data-k="${esc(m.id)}" data-v="${v}">${n}</button>`).join('')}</div>` : '')
    + (A && B && m.how !== 'bye' ? `<label>승자 정하기(기권·몰수일 때 · 「자동」 = 기록된 판으로)</label><select data-tw="${esc(m.id)}"><option value="">자동</option><option value="${esc(A.id)}"${t.matches[m.id].win === A.id ? ' selected' : ''}>${esc(A.name)} 승</option><option value="${esc(B.id)}"${t.matches[m.id].win === B.id ? ' selected' : ''}>${esc(B.name)} 승</option></select>` : '')
    + (m.how !== 'bye' && m.state !== 'done' && A && B ? '</details>' : '')
    + (m.games.length ? `<div class="row"><button class="btn sm red" data-ta="rclr" data-k="${esc(m.id)}">기록된 판 지우기</button></div>` : '') + '</div>';
}
// 🏟️ 2026-12-03 대회 경기 방(사장님: 대회 시작 → 경기마다 방 자동 · 선수는 앱이 알아서 그 방으로 · 다 모이면 자동 시작 · 운영 페이지에서도 조정)
//   방 = roomList/{tm_대회_경기} {name, tm '대회|경기', by, at, seen, n, mem} + rooms/{…}/lobby {series(대회 경기), mode manual, game}
//   앱 쪽(main.js 🏟️) = 등록 선수 자동 입장 → 방장(지정 → 1팀 팀장) → 두 팀 5명씩 모이면 30초 → 진영 줄다리기 → 팀 확정 → 롤 로비·초대·자리 이동
//   조정 = lobby/tgo(지금 시작 · 모자라도) · thold(멈춤) · thost(방장 지정) · 방 닫기(방 사람은 「운영자가 방을 닫았습니다」)
const tmRid = (tid, mid) => 'tm_' + tid + '_' + mid;
const _tmDsNew = {};   // 🏟️ v0.1.349 이번에 연 방의 디스코드 칸 번호(목록을 다시 읽기 전 겹침 막기)
S.tmr = {}; S.tml = {};
let _tmLoadAt = 0, _tmTimer = null;
async function tmLoad(force) {
  const t = TSEL && S.tn[TSEL]; if (!t || t.st !== 'live') return;
  if (!force && Date.now() - _tmLoadAt < 8000) return; _tmLoadAt = Date.now();
  const _ct = CT, _ts = TSEL;
  let rl = {}; try { rl = (await api('GET', `${CT}/roomList`)) || {}; } catch (_) {}
  const mine = {}; for (const [id, r] of Object.entries(rl)) if (r && r.tm && String(r.tm).startsWith(TSEL + '|')) mine[id] = r;
  const lob = {};
  await Promise.all(Object.keys(mine).map(async id => { try { const [L, ph, h] = await Promise.all([api('GET', `${CT}/rooms/${id}/lobby`), api('GET', `${CT}/rooms/${id}/session/phase`), api('GET', `${CT}/rooms/${id}/host`)]); lob[id] = { tres: L && L.tresFail, tdc: L && L.tdcFail, tready: L && L.tready, thold: L && L.thold, thost: L && L.thost, tside: L && L.tside, ds: L && Number(L.ds) || 0, tdr: L && L.tdr, tcan: L && L.tcan, phase: ph, host: h }; } catch (_) {} }));
  if (_ct !== CT || _ts !== TSEL) return;   // 받는 사이 서버·대회를 바꿈
  S.tmr = mine; S.tml = lob;
  if ($('tn-detail') && TVIEW !== 'teams' && TVIEW !== 'pts' && TVIEW !== 'pd' && TVIEW !== 'cs' && !busyIn('section[data-p="tour"]')) renderTourDetail();   // 입력 중이면 안 건드림(경기 시간·방장 고르기)
  tmAutoOpen().catch(() => {});
}
// 🏟️ 2026-12-04 대회 디스코드 채널 그때그때(사장님: 대회 방을 미리 만들지 말고 · 대강당에 모여 이야기 나누다 경기) — 중계 /discord/tm(운영자만 · 봇 = 채널 관리 + 멤버 이동)
//   대회 칸 dc = {g, cat, hall}(「🏆 대회 이름」 카테고리 · 대강당 음성 채널 「🏟️ 대회 이름」) · 경기 방 lobby/dch = {g, cat, hall, ch: {대회 팀: 음성 채널}} → 앱 방장이 팀이 정해지면 그 채널로 옮기고 끝나면 대강당으로(중계가 dch를 읽음)
//   서버 = 이 커뮤니티의 「디스코드 정하기」 서버 · 안 정했거나 봇 권한이 없으면 예전처럼(미리 만든 「경기 n」 카테고리 · 서버의 1팀·2팀)
// 🎧 2026-12-06 대회 디스코드는 운영 보드에서 모두 큐(Queue) 서버로 통일(사장님) — 큐 화면 = 큐 커뮤니티 · 기본 서버 화면(시험 대회)도 큐 커뮤니티에 정한 디스코드를 씀(안 정했으면 예전처럼 그 커뮤니티 것)
const tnDcId = () => { const q = COMMS && COMMS.queue; return COMM || (q && q.discord && q.discord.g ? 'queue' : '_base'); };
const tnDcCfg = () => { const id = tnDcId(), c = id === '_base' ? BASEC : COMMS[id]; return c && c.discord && c.discord.g ? c.discord : null; };
let _tnPx;
async function tnDc(body, quiet) {   // → 중계 답(j) · 실패 = null(안내)
  if (!tnDcCfg()) return null;
  if (_tnPx === undefined) { try { _tnPx = (await get('today/config/clipProxy')) || null; } catch (_) { _tnPx = null; } }
  if (!_tnPx) return null;
  try {
    const h = { 'content-type': 'application/json', 'x-tn-app': 'today-naejeon', authorization: 'Bearer ' + await auth.currentUser.getIdToken() };
    if (CDB && CAUTH && CAUTH.currentUser) h['x-tn-ctok'] = await CAUTH.currentUser.getIdToken();
    const r = await fetch(String(_tnPx).replace(/\/$/, '') + '/discord/tm', { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ c: tnDcId(), tid: TSEL || '' }, body)) });   // tid = 대회 번호(중계가 같은 대회의 카테고리만 다시 쓰게)
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.err) { if (!quiet) toast(`디스코드 채널을 ${body.act === 'close' || body.act === 'end' ? '정리' : '만들'}지 못했습니다 · ${r.status === 403 ? '운영자 확인 실패' : j && /403/.test(String(j.err)) ? '봇에 「채널 관리」 권한이 없습니다' : (j && j.err) || r.status}`, true); return j && j.cat ? j : null; }
    return j;
  } catch (e) { if (!quiet) toast('디스코드 중계에 연결하지 못했습니다 · ' + e.message, true); return null; }
}
async function tnDcSave(t, j) { const d = t.dc || {}; if (!j || !j.hall || (d.g === j.g && d.cat === j.cat && d.hall === j.hall && !!d.ext === !!j.ext)) return; t.dc = Object.assign({ g: j.g, cat: j.cat || '', hall: j.hall }, j.ext ? { ext: true } : {}); await api('PUT', tnP(TSEL, 'dc'), t.dc); }
// 🏛️ 2026-12-08 서버 원래 대강당 = 고르기(중계 act halls · 서버마다 한 번 받아 둠) · 「new」 = 예전처럼 대회 이름 카테고리·🏟️ 채널을 새로 만듦
const _tnHalls = {}; let _tnHallSel = '';
async function tnHallsLoad() { const c = tnDcCfg(); if (!c || _tnHalls[c.g]) return; _tnHalls[c.g] = { loading: true }; const j = await tnDc({ act: 'halls' }, true); _tnHalls[c.g] = j && Array.isArray(j.halls) ? { halls: j.halls, def: j.def || '' } : { halls: [], def: '', err: true, at: Date.now() }; if ($('tn-detail') && !busyIn('section[data-p="tour"]')) renderTourDetail(); }
const tnHallPick = () => { const c = tnDcCfg(), H = c && _tnHalls[c.g]; if (_tnHallSel) return _tnHallSel; return H && H.halls ? (H.def || (H.halls[0] && H.halls[0].id) || 'new') : ''; };
function tnHallSelHtml() { const c = tnDcCfg(), H = c && _tnHalls[c.g]; if (H && H.err && Date.now() - H.at > 30000) { delete _tnHalls[c.g]; return tnHallSelHtml(); } if (!H || H.loading) { tnHallsLoad(); return '<span class="mute">아레나 찾는 중…</span>'; } const v = tnHallPick();
  return `<select class="tn-fl" data-thall>${H.halls.map(h => `<option value="${esc(h.id)}"${v === h.id ? ' selected' : ''}>${esc(h.n)}${h.p ? ' · ' + esc(h.p) : ''}</option>`).join('')}<option value="new"${v === 'new' ? ' selected' : ''}>새로 만들기 · 대회 이름 채널</option></select>`; }
const tnHallName = t => { const c = tnDcCfg(), H = c && _tnHalls[c.g], h = H && H.halls && t.dc && H.halls.find(x => x.id === t.dc.hall); return t.dc && t.dc.ext ? (h ? h.n : '서버 아레나') : `🏟️ ${t.name}`; };
async function tnDcOpen(t, M, id, rn) {   // 경기 방을 열 때 = 두 팀 이름 음성 채널(다시 열면 같은 채널 · 팀 이름이 바뀌었으면 이름도)
  if (!tnDcCfg()) return;
  const old = (await api('GET', `${CT}/rooms/${id}/lobby/dch`).catch(() => null)) || {};
  if (!old.cat && !(t.dc && t.dc.cat)) { const f = await api('GET', tnP(TSEL, 'dc')).catch(() => null); if (f && f.g && f.hall) t.dc = f; }   // 🩹 2026-12-08 다른 운영진·다른 브라우저가 방금 만든 카테고리가 있으면 그걸 씀(카테고리 두 개 방지)
  if (!old.hall && !(t.dc && t.dc.hall)) {   // 🧾 2026-12-18 사장님: 디스코드는 미리 정해 두는 것 → 아레나를 손으로 열지 않아도 첫 경기 방에서 서버 기본 아레나(중계 halls def)를 씀 · 기본이 없으면 예전처럼 대회 이름 아레나를 만듦
    const c = tnDcCfg(); if (c && (!_tnHalls[c.g] || _tnHalls[c.g].loading || _tnHalls[c.g].err)) { delete _tnHalls[c.g]; await tnHallsLoad(); }
    const pick = tnHallPick(); if (pick && pick !== 'new') { const j0 = await tnDc({ act: 'hall', tn: t.name, hall: pick }, true); if (j0 && j0.hall) { await tnDcSave(t, j0); await logIt({ act: 'tdc', target: TSEL, name: t.name, reason: '서버 아레나 자동' }); } } }
  const d = t.dc || {}, oc = old.ch || {};
  const j = await tnDc({ act: 'open', tn: t.name, cat: old.cat || d.cat, hall: old.hall || d.hall, label: rn, teams: [{ k: M.a, n: M.ta.name, ch: oc[M.a] }, { k: M.b, n: M.tb.name, ch: oc[M.b] }] });
  if (!j || !j.cat) return; await tnDcSave(t, j);
  if (j.ch && j.ch[M.a] && j.ch[M.b]) await api('PUT', `${CT}/rooms/${id}/lobby/dch`, { g: j.g, cat: j.cat, hall: j.hall, ch: j.ch });
}
const tnDcLeft = j => { if (j && Array.isArray(j.left) && j.left.length) _tnDcWarn = `디스코드에 채널 ${j.left.length}개가 남았습니다(봇이 만들지 않은 채널이거나 지우기 실패) · 디스코드에서 직접 확인해 주세요`; };   // 🩹 2026-12-08 끝내기 뒤 남은 것
async function tnDcClose(t, ids) {   // 경기 방을 지우기 전 = 그 방 사람(앱이 올린 디스코드 번호)을 아레나로 옮기고 경기 채널 지움
  if (!tnDcCfg() || !t.dc || !t.dc.hall) return;
  let bad = 0;
  for (const id of ids) {
    const [x, dcs] = await Promise.all([api('GET', `${CT}/rooms/${id}/lobby/dch`).catch(() => null), api('GET', `${CT}/rooms/${id}/dc`).catch(() => null)]);
    const chans = x && x.ch ? Object.values(x.ch).map(String) : []; if (!chans.length) continue;
    const j = await tnDc({ act: 'close', cat: x.cat || t.dc.cat, hall: x.hall || t.dc.hall, chans, who: Object.values(dcs || {}).map(v => v && v.id ? String(v.id) : '').filter(Boolean).slice(0, 12) }, true);
    if (!j || j.err) bad += chans.length; else if (Array.isArray(j.left)) bad += j.left.length;
  }
  if (bad) _tnDcWarn = `디스코드 경기 채널 ${bad}개를 정리하지 못했습니다 · 대회 설정 「${t.dc.ext ? '아레나 사용 끝내기' : '아레나 닫기'}」 때 같이 지웁니다`;   // 🩹 2026-12-08
}
const tmAutoKey = () => 'tn-tmauto:' + (COMM || '_') + ':' + (TSEL || '');   // 🩹 2026-12-06 서버·대회마다 따로(예전엔 한 칸이라 켜 둔 채 다른 대회·서버로 가면 거기서도 경기 방을 저절로 열었음)
function tmAutoOn() { try { return !!TSEL && localStorage.getItem(tmAutoKey()) === '1'; } catch (_) { return false; } }
// 🔒 2026-12-08 경기 방 비공개(사장님: 모르는 사람이 경기 방에 들어오면 롤 관전석으로 초대됨 → 비밀번호 방으로 열 수 있게)
//   대회 칸 rpw = { chk, at } · chk = sha256('tnpw:{대회}:{비밀번호}') = 운영진끼리 같은 비밀번호를 넣었는지 확인용 · 비밀번호 글자는 서버에 안 둠(대회 칸은 로그인한 누구나 읽음) → 브라우저마다 localStorage
//   방 목록 칸 pw = sha256('{방}:{비밀번호}') = 앱 pwHash와 같음 · 등록 선수(후보 포함)는 앱이 방 목록의 pw로 자동 입장(main tmJoinTick · 옛 앱도 됨) · 그 밖은 앱에서 비밀번호
//   ⚠️ 이미 열린 방은 못 바꿈(방 사람 앱이 20초마다 자기가 들어올 때의 공개/비공개 값을 방 목록에 다시 씀) → 닫았다 다시 열기
const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const tmPwKey = () => 'tn-tmpw:' + (COMM || '_') + ':' + (TSEL || '');
const tmPwChk = pw => sha256(`tnpw:${TSEL}:${pw}`);
const tmPwGet = () => { try { return localStorage.getItem(tmPwKey()) || ''; } catch (_) { return ''; } };
const tmPwSet = pw => { try { if (pw) localStorage.setItem(tmPwKey(), pw); else localStorage.removeItem(tmPwKey()); } catch (_) {} };
const tmPriv = t => !!(t && t.rpw && t.rpw.chk);
async function tmPwFor(t, ask) {   // 공개 대회 = null · 비공개 = 비밀번호 글자 · 이 브라우저에 없으면 물어봄(ask) 또는 오류
  if (!tmPriv(t)) return null;
  let pw = tmPwGet(); if (pw && await tmPwChk(pw) === t.rpw.chk) return pw;
  if (!ask) throw new Error('이 대회 경기 방은 비공개입니다 · 이 브라우저에 비밀번호가 없어 방을 열지 못했습니다(경기 방을 한 번 직접 열어 주세요)');
  pw = (prompt('이 대회 경기 방은 비공개입니다.\n운영진이 정한 경기 방 비밀번호를 넣어 주세요(이 브라우저에 저장됩니다).', '') || '').trim();
  if (!pw) throw new Error('비밀번호를 넣지 않아 방을 열지 않았습니다');
  if (await tmPwChk(pw) !== t.rpw.chk) throw new Error('비밀번호가 다릅니다 · 대회 설정 「경기 방 공개」에서 다시 정할 수 있습니다');
  tmPwSet(pw); return pw;
}
let _tmPwWarn = null;
async function tmOpen(t, m, quiet) {   // 경기 방 하나 열기
  const R = TNC.resolve(t), M = R.matches[m.id] || m; if (!M.a || !M.b || M.state === 'done') return false;
  const pv = await tmPwFor(t, !quiet);
  const multi = R.byRound[M.r - 1].matches.length > 1, rn = M.rn + (multi ? ` ${M.no}경기` : ''), id = tmRid(TSEL, M.id), now = Date.now();
  const name = `${rn} · ${M.ta.name} vs ${M.tb.name}`.slice(0, 40), PC = TNC.ptCfg(t), gm = t.pcfg && t.pcfg.game === 'aram' ? { game: null, srPick: null } : { game: 'sr', srPick: 3130 };   // 🗺️ 2026-12-04 안 정한 대회 = 협곡 토너먼트 교차 선택
  // 🏟️ v0.1.349 디스코드 경기 칸 번호(ds) = 지금 열린 이 대회 경기 방들이 안 쓰는 가장 작은 번호 · 다시 열면 원래 번호 · 앱이 그 번호 카테고리의 「대기」 채널로 안내
  const used = new Set(Object.entries(S.tml || {}).filter(([k]) => k !== id && S.tmr[k]).map(([, x]) => x && x.ds).filter(Boolean)); for (const x of Object.values(_tmDsNew)) used.add(x);
  let ds = (S.tml[id] && S.tml[id].ds) || _tmDsNew[id] || 0; if (!ds) { ds = 1; while (used.has(ds)) ds++; } _tmDsNew[id] = ds;
  await api('PUT', `${CT}/roomList/${id}`, Object.assign({ name, priv: !!pv, host: '', by: String(ME.name || '운영진').slice(0, 40), at: now, seen: now, n: 0, mem: '', tm: `${TSEL}|${M.id}` }, pv ? { pw: await sha256(`${id}:${pv}`) } : {}));
  await api('PATCH', `${CT}/rooms/${id}/lobby`, Object.assign({ series: { bo: [3, 5].includes(Number(M.bo)) ? Number(M.bo) : 1, a: M.ta.name, b: M.tb.name, tid: TSEL, mid: M.id, ta: M.a, tb: M.b, tn: String(t.name).slice(0, 30), rn: rn.slice(0, 20) }, mode: 'manual', thold: null, tready: null, tside: null, ds }, gm));
  await tnDcOpen(t, M, id, rn).catch(() => {});   // 🏟️ 디스코드 팀 채널
  if (!quiet) await logIt({ act: 'tmopen', target: TSEL, name: t.name, reason: name });
  void PC; return true;
}
async function tmAutoOpen() {   // 「자동으로 열기」 = 이 화면이 열려 있는 동안 두 팀이 정해진 경기 방을 엶
  const t = TSEL && S.tn[TSEL]; if (!t || t.st !== 'live' || !tmAutoOn()) return;
  const R = TNC.resolve(t); let n = 0;
  const need = Object.values(R.matches).filter(m => m.a && m.b && m.state !== 'done' && m.how !== 'bye' && !S.tmr[tmRid(TSEL, m.id)]); if (!need.length) return;
  try { await tmPwFor(t, false); } catch (e) { if (_tmPwWarn !== TSEL) { _tmPwWarn = TSEL; toast(e.message, true); } return; }   // 🔒 비공개 대회인데 이 브라우저에 비밀번호 없음 = 자동으로 못 엶(한 번만 알림)
  for (const m of need) { try { if (await tmOpen(t, m, true)) n++; } catch (_) {} }
  if (n) { toast(`경기 방 ${n}개를 자동으로 열었습니다`); await logIt({ act: 'tmopen', target: TSEL, name: t.name, reason: `자동 ${n}개` }); _tmLoadAt = 0; tmLoad(true); }
}
function tmRoomHtml(t, m) {
  if (t.st !== 'live' || !m.ta || !m.tb || m.how === 'bye') return '';
  const id = tmRid(TSEL, m.id), r = S.tmr[id], L = S.tml[id] || {};
  if (!r) return m.state === 'done' ? '' : `<label>경기 방</label><div class="tn-room"><span class="mute">아직 안 열림 · 열면 두 팀 선수 앱이 이 방으로 자동으로 들어갑니다</span><button class="btn sm gold" data-ta="rmopen" data-k="${esc(m.id)}">경기 방 열기</button></div>`;
  const mem = String(r.mem || '').split('\n').filter(Boolean), now = Date.now();
  const st = L.phase === 'teams' || L.phase === 'draft' ? '<span class="tag gold">게임 중</span>' : L.phase === 'vote' ? '<span class="tag">투표 중</span>' : L.thold ? (tholdE(L) ? '<span class="tag red" title="' + esc(tholdE(L)) + '">시작 실패</span>' : '<span class="tag">멈춤</span>') : L.tready && L.tready.until > now - 15000 ? '<span class="tag gold">곧 시작</span>' : '<span class="tag">모이는 중</span>';
  const regs = [];
  for (const side of ['a', 'b']) { const tm = t.teams[m[side]]; for (const [k, v] of Object.entries((tm && tm.mem) || {})) if (v) regs.push([k, `${tm.name} · ${v.n || k.slice(0, 6)}${v.r === 'cap' ? ' (팀장)' : v.r === 'sub' ? ' (후보)' : ''}`]); }
  const hostNm = L.host && L.host.name ? L.host.name : '없음';
  const pvTx = r.priv ? '<span class="tag gold" title="등록 선수는 자동 입장 · 그 밖은 비밀번호">비공개</span>' : tmPriv(t) ? '<span class="tag" title="비공개로 정하기 전에 연 방입니다 · 닫았다 다시 열면 비공개로 열립니다">공개로 열림</span>' : '';
  const dsTx = L.ds || _tmDsNew[id] ? `<span class="tag" title="디스코드 서버에서 이름에 이 번호가 든 카테고리(예: 「경기 ${L.ds || _tmDsNew[id]}」)의 「대기」 채널로 선수를 안내합니다">디스코드 경기 ${L.ds || _tmDsNew[id]}</span>` : '';
  // 🔁 2026-12-18 밴픽 다시 하기 — 방장 앱이 lobby/tdr에 밴픽 중(cs)·다시 하는 중(redo) · 팀장 요청 lobby/tcan a·b
  const D = L.tdr && typeof L.tdr === 'object' ? L.tdr : null, Q = L.tcan || {}, csOn = !!(D && D.st === 'cs' && (L.phase === 'teams' || L.phase === 'draft') && now - Number(D.at) < 20 * 60e3);
  const qf = v => v && now - Number(v.at) < 90000, an = (t.teams[m.a] || {}).name || '1팀', bn = (t.teams[m.b] || {}).name || '2팀';
  const drTx = (csOn ? '<span class="tag gold">밴픽 중</span>' : D && D.st === 'redo' && now - Number(D.at) < 5 * 60e3 ? '<span class="tag gold">밴픽 다시 하는 중</span>' : '') + (D && Number(D.n) > 0 ? `<span class="tag" title="이 판에서 밴픽이 끝나지 않고 롤 로비로 돌아간 횟수">밴픽 다시 ${Number(D.n)}번</span>` : '');
  const drReq = csOn ? [qf(Q.a) ? an + ' 팀장' : '', qf(Q.b) ? bn + ' 팀장' : ''].filter(Boolean) : [];
  const drRow = csOn ? `<div class="tr-a tr-dr"><button class="btn sm" data-ta="rmrf" data-k="${esc(m.id)}" title="방 사람 모두의 롤 화면만 다시 켬(밴픽은 그대로) · 롤 화면이 멈춘 듯할 때 먼저">모두 롤 화면 새로고침</button><button class="btn sm red" data-ta="rmcan" data-k="${esc(m.id)}" title="방장 롤이 지금 밴픽을 취소 → 같은 팀·같은 자리로 다시(30초 뒤 자동 시작) · 이번 밴픽은 기록 안 함">밴픽 취소하고 다시</button>`
    + `<span class="mute">${Q.err && now - Number(Q.eat) < 60000 ? '<b style="color:var(--t2)">' + esc(String(Q.err).slice(0, 60)) + '</b>' : qf(Q.op) ? '취소 신호 보냄 · 방장 앱이 받는 중' : drReq.length ? esc(drReq.join('·')) + ' 다시 하기 요청' + (drReq.length < 2 ? ' · 상대 팀장 동의 기다림' : '') : '팀장 두 명이 앱에서 요청해도 다시 합니다'}</span></div>` : '';
  return `<label>경기 방</label><div class="tn-room on"><div class="tr-h">${st}${drTx}${pvTx}${dsTx}<span class="mute">방에 ${tnRoomN(id, r)}명${L.host && L.host.name ? ' · 방장 ' + esc(L.host.name) : ''}</span></div>`
    + `<div class="tr-a"><button class="btn sm gold" data-ta="rmgo" data-k="${esc(m.id)}" title="두 팀이 다 안 모여도 5초 뒤 진영 줄다리기 → 시작(방에 있는 등록 선수로)">지금 시작</button>`
    + (L.thold ? `<button class="btn sm" data-ta="rmhold" data-k="${esc(m.id)}" data-v="0">다시(자동 시작)</button>` : `<button class="btn sm" data-ta="rmhold" data-k="${esc(m.id)}" data-v="1" title="다 모여도 자동으로 시작하지 않음">멈춤</button>`)
    + `<select data-tmhost="${esc(m.id)}" title="롤 로비를 만들고 결과를 기록하는 방장 · 비우면 1팀(대진표 왼쪽) 팀장"><option value="">방장: 자동(${esc(hostNm)})</option>${regs.map(([k, n]) => `<option value="${esc(k)}"${L.thost === k ? ' selected' : ''}>방장: ${esc(n)}</option>`).join('')}</select>`
    + `<button class="btn sm red" data-ta="rmclose" data-k="${esc(m.id)}">방 닫기</button></div>${drRow}</div>`;
}
// 🎨 2026-12-04 시안 2 — 「다음 할 일」 한 칸 + 진행 중 관제판(사장님: 실제 운영 때 진행 상황이 안 보이고 다음에 뭘 할지 모름)
const tnNm = x => String(x || '').toLowerCase().replace(/#.*$/, '').replace(/\s+/g, '');
function tnNextHtml(t, R, teams, nPts, IH, hasM, view) {
  const box = (h3, p, btns, warn) => `<div class="card tn-next${warn ? ' warn' : ''}"><div class="tx"><span class="nx-l"><span class="en">NEXT</span>다음 할 일</span><h3>${h3}</h3><p>${p}</p></div><div class="acts">${btns}</div></div>`;
  const tv = (v, lab, gold) => view === v ? '' : `<button class="btn${gold ? ' gold' : ''}" data-tv="${v}">${lab}</button>`;
  if (t.st === 'draft') {
    if (IH) {
      if (nPts < 2) return box('참가자를 넣어 주세요', '신청 명단을 붙여넣거나 이름으로 찾아 더하면 판을 짤 수 있습니다', tv('pts', '참가 접수 열기 →', 1));
      if (!hasM) return box('첫 판을 짜 주세요', `참가자 <b>${nPts}명</b> · 팀 인원과 판 수를 정하고 미리 보기 → 확정`, tv('ih', '판 짜기 열기 →', 1));
      return box('내전을 시작하세요', '시작하면 앱 대회 탭에 보이고, 경기 방을 열 수 있습니다', '<button class="btn gold" data-ta="st" data-v="live">내전 시작 →</button>');
    }
    if (teams.length < 2) return box('팀을 2개 이상 등록하세요', '팀 이름을 만들고 왼쪽 명단에서 선수를 끌어 넣습니다', tv('teams', '팀 구성 열기 →', 1));
    const short = teams.map(x => ({ x, n: TNC.MAIN_MAX - TNC.rosterCount(x).main })).filter(o => o.n > 0);
    if (short.length && !hasM) return box(`팀 ${short.length}개를 채워 주세요`, short.slice(0, 4).map(o => `${esc(o.x.name)} <b>${o.n}명</b>`).join(' · ') + (short.length > 4 ? ` 외 ${short.length - 4}팀` : '') + '이 비었습니다' + (view === 'teams' ? ' — 왼쪽 명단에서 빈 칸으로 끌어 놓기' + (nPts ? ' 또는 「자동 배치」' : '') : ''),
      tv('teams', '팀 구성 열기', 0) + `<button class="btn" data-tv="matches"${view === 'matches' ? ' disabled' : ''}>그래도 대진 짜기 →</button>`, 1);
    if (!hasM) return box('대진을 짜 주세요', '시드 순서를 정하고(무작위·손으로) 「이대로 대진 만들기」', view === 'matches' ? '<button class="btn gold" data-ta="gen">이대로 대진 만들기 →</button>' : tv('matches', '대진 짜기 열기 →', 1));
    return box('대회를 시작하세요', '시작하면 앱 대회 탭과 대회 페이지에 보이고, 경기 방을 열 수 있습니다', '<button class="btn gold" data-ta="st" data-v="live">대회 시작 →</button>');
  }
  if (t.st === 'live' && !IH && R && !R.allDone) {
    const need = Object.values(R.matches).filter(m => m.a && m.b && m.state !== 'done' && m.how !== 'bye' && !S.tmr[tmRid(TSEL, m.id)] && !S.roomList[tmRid(TSEL, m.id)]);
    if (need.length) { const ck = tnChkData(t), off = ck.tot - ck.on;
      return box(`경기 방 ${need.length}개를 열어 주세요`, (ck.tot ? (off ? `선수 <b>${off}명</b>이 아직 접속하지 않았습니다(접속 ${ck.on}/${ck.tot}) · ` : `선수 <b>${ck.tot}명</b> 모두 접속 · `) : '') + '열면 두 팀 선수 앱이 자기 경기 방으로 자동으로 들어갑니다', (view !== 'chk' && off ? '<button class="btn" data-tv="chk">체크인 보기</button>' : '') + '<button class="btn gold" data-ta="rmall">경기 방 모두 열기 →</button>'); }
  }
  return '';
}
// 🩹 2026-12-07 「방 안」 = 접속 표시(실시간)를 먼저 믿음(사장님: 방에서 나왔는데 보드엔 여전히 방 안) — 방 목록 칸 n·mem은 방 사람 앱이 20초마다 고치는데
//   대회 경기 방은 비어도 안 지워져 마지막 사람이 나가면 아무도 안 고침 → 「방에 1명」이 남았음 · 접속 표시가 없는 사람(손님 등)만 방 목록 칸을 보되 그것도 70초 안에 고친 것만
const tnMemFresh = r => !!r && Date.now() - (r.seen || r.at || 0) < 70000;
function tnInRoom(id, k, n, r, names) { const p = (S.presence || {})[k]; if (lvOn(p)) return String(p.room || '') === id; return tnMemFresh(r) && names.has(tnNm(n)); }
function tnRoomN(id, r) { let n = 0; for (const p of Object.values(S.presence || {})) if (lvOn(p) && String(p.room || '') === id) n++; return n || (tnMemFresh(r) ? (Number(r.n) || String(r.mem || '').split(String.fromCharCode(10)).filter(Boolean).length) : 0); }
function tnRoomSt(t, m) {   // 경기 하나의 지금 상태(관제판 카드 · 알림 줄)
  const id = tmRid(TSEL, m.id), r = S.tmr[id] || S.roomList[id], L = S.tml[id] || {}, rm = S.rooms[id] || {}, now = Date.now();
  if (m.how === 'bye') return { k: 'bye' };
  if (m.state === 'done') return { k: 'done' };
  if (!m.ta || !m.tb) return { k: 'wait' };
  if (!r) return { k: 'closed' };
  const ph = L.phase || (rm.session && rm.session.phase);
  const names = new Set((r.mem ? String(r.mem).split('\n') : Object.values(rm.members || {}).map(x => x && x.name)).filter(Boolean).map(tnNm));
  const side = sd => { const tm = t.teams[m[sd]] || {}, mem = Object.entries(tm.mem || {}).filter(([, x]) => x).map(([k, x]) => Object.assign({ k }, x)), inR = x => tnInRoom(id, x.k, x.n, r, names), inN = mem.filter(inR).length;
    return { n: Math.min(TNC.MAIN_MAX, inN), miss: mem.filter(x => x.r !== 'sub' && !inR(x)).map(x => String(x.n || '?').replace(/#.*$/, '')) }; };
  const A = side('a'), B = side('b'), base = { id, r, L, A, B, age: now - (r.at || now), host: L.host && L.host.name };
  if (ph === 'teams' || ph === 'draft') return Object.assign(base, { k: 'game' });
  if (ph === 'vote') return Object.assign(base, { k: 'vote' });
  if (L.thold) return Object.assign(base, { k: 'hold' });
  if (L.tready && L.tready.until > now - 15000) return Object.assign(base, { k: 'ready' });
  return Object.assign(base, { k: 'gather' });
}
// 🏟️ 2026-12-06 대회 날 운영 화면(사장님: 실제 대회 운영 흐름을 따라 간편하게 · 시인성·직관) — 체크인(팀별 출석) → 경기 진행(경기 카드 | 고른 경기 조작) → 마무리
//   선수 상태 = 접속 표시(라이브 서버 실시간) + 경기 방 사람 목록 · in 방 안 / on 접속 / off 미접속
const tholdE = L => (L && L.thold && typeof L.thold === 'object' && L.thold.err) ? String(L.thold.err).slice(0, 80) : '';   // 🩹 v0.1.415 앱이 경기 시작에 실패해 멈춘 것({err, at}) · true = 운영진 멈춤
const TN_RO = { cap: 0, '': 1, sub: 2 }, tnShort = n => String(n || '?').replace(/#[^#]*$/, '') || String(n || '?');
function tnPSt(k) {
  const p = (S.presence || {})[k], on = lvOn(p), rm = on && p.room ? String(p.room) : '', pre = 'tm_' + TSEL + '_', a = (S.accounts || {})[k] || {};
  return { on, tm: rm.startsWith(pre) ? rm.slice(pre.length) : null, room: rm && !rm.startsWith(pre) ? (((S.roomList || {})[rm] || {}).name || '다른 방') : '', ig: !!(p && p.ig), app: on && p.app ? String(p.app) : '', old: !!(on && p.app && vcmp(p.app, latest()) < 0), pub: a.pub > 0 };
}
function tnChkData(t) {
  const G = [];
  if (t.fmt === 'ih') G.push({ id: '', name: '참가자', hue: 42, mem: Object.entries(t.pts || {}).filter(([, p]) => p).map(([k, p]) => ({ k, n: tnPN(k, p) !== '?' ? tnPN(k, p) : k.slice(0, 6), r: '' })) });
  else for (const tm of tnTeams(t)) G.push({ id: tm.id, name: tm.name, hue: tnHue(t, tm.id), mem: Object.entries(tm.mem || {}).filter(([, m]) => m).map(([k, m]) => Object.assign({ k }, m)).sort((a, b) => TN_RO[a.r || ''] - TN_RO[b.r || '']) });
  let tot = 0, on = 0, all = 0; const miss = [];
  for (const g of G) { g.tot = 0; g.on = 0; for (const m of g.mem) { all++; m.s = tnPSt(m.k); if (m.r === 'sub') continue; tot++; g.tot++; if (m.s.on) { on++; g.on++; } else miss.push({ g: g.name, n: tnShort(m.n) }); } }
  return { G, tot, on, all, miss };
}
function tnChkHtml(t, CK) {
  const pct = CK.tot ? Math.round(CK.on / CK.tot * 100) : 0, okAll = CK.tot > 0 && CK.on >= CK.tot, dc = tnDcCfg(), hall = t.dc && t.dc.hall;
  const by = {}; for (const x of CK.miss) (by[x.g] = by[x.g] || []).push(x.n);
  const row = m => { const s = m.s, st = s.tm ? ['rin', s.ig ? '경기 중' : '경기 방 안'] : s.on ? ['ron', s.ig ? '다른 게임 중' : s.room ? `다른 방 「${esc(s.room)}」` : '앱 켬 · 경기 방 밖'] : ['roff', '미접속'];   // 🩹 2026-12-07 「접속」이 방 안으로 읽혀 헷갈림(사장님) → 앱만 켠 것임을 글로
    return `<div class="ck-p ${st[0]}${m.r === 'sub' ? ' sub' : ''}" data-pk="${esc(m.k)}" title="${esc(m.n || '')} · 누르면 회원 카드"><i></i><b>${esc(tnShort(m.n))}</b>${m.r === 'cap' ? '<em>팀장</em>' : m.r === 'sub' ? '<em>후보</em>' : ''}<span class="st">${st[1]}</span>${!s.pub ? '<u class="w" title="기록 공개 동의 전 = 대회 경기에 못 나갑니다">동의 전</u>' : ''}${s.old ? `<u title="가장 최신 앱보다 낮은 버전 · 앱을 껐다 켜면 업데이트됩니다">v${esc(s.app)}</u>` : ''}</div>`; };
  return `<div class="sec card ck-top${okAll ? ' ok' : ''}"><div class="ck-big"><span class="en">CHECK-IN</span><div class="n"><b>${CK.on}</b><i>/ ${CK.tot}</i></div><small>선수 접속${t.fmt === 'ih' ? '' : ' · 후보 제외'}</small></div>`
    + `<div class="ck-mid"><div class="ck-bar"><i style="width:${pct}%"></i></div>`
    + (okAll ? '<p class="ck-msg ok"><b>모두 접속했습니다</b> · 「경기 진행」에서 경기 방을 열어 주세요</p>'
      : CK.tot ? `<p class="ck-msg"><b>${CK.miss.length}명</b>이 아직 접속하지 않았습니다 · 롤과 ${APPN()}를 켜면 여기에 바로 초록으로 바뀝니다</p><div class="ck-miss">${Object.entries(by).map(([g, L]) => `<span><em>${esc(g)}</em>${L.map(esc).join(', ')}</span>`).join('')}</div>`
        : '<p class="ck-msg">등록된 선수가 없습니다 · 「준비」에서 팀에 선수를 넣어 주세요</p>')
    + `</div><div class="ck-acts">${CK.miss.length ? '<button class="btn" data-ta="ckcopy" title="디스코드·카톡에 붙여 넣을 미접속 명단">미접속 명단 복사</button>' : ''}`
    + (dc ? (hall ? `<span class="tag ok">디스코드 아레나 · ${esc(tnHallName(t))}</span>` : '<span class="tag" title="서버에 정해 둔 아레나를 경기 방을 열 때 자동으로 씁니다">디스코드 = 경기 방을 열면 자동</span>') : '')
    + `<button class="btn gold" data-tv="matches">경기 진행으로 →</button></div></div>`
    + `<div class="ck-leg"><span class="rin"><i></i>경기 방 안</span><span class="ron"><i></i>접속(앱 켬)</span><span class="roff"><i></i>미접속</span><small>접속은 들어오고 나가는 즉시 바뀝니다 · 이름을 누르면 회원 카드</small></div>`
    + `<div class="ck-grid">${CK.G.map(g => `<div class="ck-team${g.tot && g.on >= g.tot ? ' ok' : ''}" style="--h:${g.hue}"><div class="ck-th"><b>${esc(g.name)}</b><span class="cnt">${g.on}<i>/${g.tot}</i></span></div>${g.mem.length ? g.mem.map(row).join('') : '<div class="empty">선수 없음</div>'}</div>`).join('')}</div>`;
}
// 🧾 2026-12-18 시작 전 선수 준비 현황(사장님: 모집 → 앱 설치 → 참가자 정리 → 다 모이면 자동 시작 · 그 과정이 삐걱거림)
//   준비 = 앱 계정(라이엇 아이디로만 넣은 x_ 아님) → 기록 공개 동의 → 지금 접속 · 시작 전에 누가 어디서 막혔는지 보고 안내 글을 복사
const stOpenOn = () => { try { return localStorage.getItem('tn-stopen') !== '0'; } catch (_) { return true; } };
function tnPrepData(t, CK) {
  const P = []; for (const g of CK.G) for (const m of g.mem) if (m.r !== 'sub') { const s = m.s || tnPSt(m.k), app = !String(m.k).startsWith('x_');
    P.push({ g: g.name, n: tnShort(m.n || tnPN(m.k, (t.pts || {})[m.k] || {})), k: m.k, app, pub: app && s.pub, on: app && s.on, old: s.old, why: !app ? 'app' : !s.pub ? 'pub' : !s.on ? 'off' : s.old ? 'old' : '' }); }
  return P;
}
function tnPrepRows(t, CK, ck) {
  const P = tnPrepData(t, CK); if (!P.length) return '';
  const n = f => P.filter(f).length, na = n(p => p.app), np = n(p => p.pub), no = n(p => p.on), nOld = n(p => p.old), nm = f => P.filter(f).slice(0, 4).map(p => esc(p.n)).join(', ') + (n(f) > 4 ? ` 외 ${n(f) - 4}명` : '');
  return ck(na === P.length, '앱 계정', na === P.length ? `${P.length}명 모두 앱 계정으로 들어가 있음` : `${na}/${P.length}명 · 라이엇 아이디로만 넣은 ${P.length - na}명(${nm(p => !p.app)}) = 앱을 깔고 로그인한 뒤 참가 접수에서 「앱 계정과 잇기」`, na < P.length ? 'pts' : '')
    + ck(np === P.length, '기록 공개 동의', np === P.length ? '모두 동의함' : `${np}/${P.length}명 · 동의 전 ${n(p => p.app && !p.pub)}명${n(p => p.app && !p.pub) ? `(${nm(p => p.app && !p.pub)})` : ''} = 앱을 켜면 처음에 묻습니다 · 동의해야 경기 방에 들어갑니다`)
    + ck(no === P.length, '지금 접속', `${no}/${P.length}명${no < P.length ? ' · 시작 전엔 꺼져 있어도 됩니다 · 경기 방을 열 때 롤과 앱이 켜져 있으면 자동으로 들어옵니다' : ' · 모두 앱을 켜 둠'}${nOld ? ` · 옛 버전 ${nOld}명(앱을 껐다 켜면 업데이트)` : ''}`)
    + (na < P.length || np < P.length || no < P.length ? `<div class="wz-ck w"><i>✉</i><b>안내 보내기</b><span>준비 안 된 선수에게 보낼 글(설치 주소·할 일)을 복사해 디스코드·카톡에 붙여 넣으세요</span><button class="btn sm gold" data-ta="rdcopy">안내 글 복사</button></div>` : '');
}
function tnPrepGrid(t, CK) {
  if (!CK.G.length || !CK.all) return '';
  const WHY = { app: ['roff', '앱 계정 없음'], pub: ['roff', '동의 전'], off: ['ron', '앱 꺼짐'], old: ['ron', '옛 버전'], '': ['rin', '준비됨'] };
  const P = {}; for (const p of tnPrepData(t, CK)) P[p.k] = p;
  const row = m => { const p = P[m.k], w = p ? WHY[p.why] : ['ron', '후보']; return `<div class="ck-p ${w[0]}${m.r === 'sub' ? ' sub' : ''}" data-pk="${esc(m.k)}" title="${esc(m.n || '')} · 누르면 회원 카드"><i></i><b>${esc(tnShort(m.n))}</b>${m.r === 'cap' ? '<em>팀장</em>' : m.r === 'sub' ? '<em>후보</em>' : ''}<span class="st">${w[1]}</span></div>`; };
  const ok = g => g.mem.filter(m => m.r !== 'sub' && P[m.k] && !P[m.k].why).length, tot = g => g.mem.filter(m => m.r !== 'sub').length;
  return `<div class="sec card"><div class="sec-h"><span class="en">PLAYERS</span><h2>선수 준비 현황</h2><span class="sp">초록 = 앱 계정·동의·접속 모두 됨 · 접속은 들어오고 나가는 즉시 바뀝니다</span></div>`
    + `<div class="ck-grid">${CK.G.map(g => `<div class="ck-team${tot(g) && ok(g) >= tot(g) ? ' ok' : ''}" style="--h:${g.hue}"><div class="ck-th"><b>${esc(g.name)}</b><span class="cnt">${ok(g)}<i>/${tot(g)}</i></span></div>${g.mem.length ? g.mem.map(row).join('') : '<div class="empty">선수 없음</div>'}</div>`).join('')}</div></div>`;
}
function tnFinHtml(t, R, IH, nM, nDone) {
  const rooms = Object.keys(S.tmr || {}).length, dc = tnDcCfg(), hall = t.dc && t.dc.hall, live = t.st === 'live', allDone = R ? (IH ? nM > 0 && nDone >= nM : R.allDone) : false;
  const left = R ? Object.values(R.matches).filter(m => m.how !== 'bye' && m.state !== 'done' && m.state !== 'void') : [];
  const ck = (ok, lab, val, btn) => `<div class="wz-ck ${ok ? 'ok' : 'w'}"><i>${ok ? '✓' : '!'}</i><b>${lab}</b><span>${val}</span>${btn || ''}</div>`;
  return `<div class="sec card wz-start"><div class="sec-h"><span class="en">WRAP-UP</span><h2>마무리</h2><span class="sp">${t.st === 'done' ? '끝난 대회입니다' : '위에서부터 확인하고 맨 아래 「대회 끝내기」'}</span></div>`
    + ck(allDone, '경기', R ? `${nDone}/${nM}경기 끝${left.length ? ' · 남은 경기 ' + left.slice(0, 3).map(m => esc(m.rn + (m.ta && m.tb ? ` ${m.ta.name} vs ${m.tb.name}` : ''))).join(' · ') + (left.length > 3 ? ` 외 ${left.length - 3}` : '') : ''}` : '아직 짠 경기가 없습니다', left.length ? '<button class="btn sm" data-tv="matches">경기 보기</button>' : '')
    + (IH ? '' : ck(!!(R && R.champ), '우승', R && R.champ ? `<b class="ch">${esc(R.champ.name)}</b>` : '아직 정해지지 않음'))
    + (live ? ck(!rooms, '경기 방', rooms ? `${rooms}개 열려 있음 · 대회를 끝내면 같이 닫힙니다` : '모두 닫힘', rooms ? '<button class="btn sm" data-ta="rmdone">끝난 경기 방 닫기</button>' : '') : '')
    + (dc ? ck(!hall, '디스코드 아레나', hall ? '열려 있음 · 시상·인사가 끝나면 닫아 주세요' : '닫힘', hall ? '<button class="btn sm" data-ta="dchall" data-v="0">아레나 닫기</button>' : '') : '')
    + (COMM ? ck(true, '대회 페이지', `<span class="mute">todaynaejeon.pages.dev/t/${esc(COMM)}</span> · 결과·대진표·기록실이 남습니다`, '<button class="btn sm" data-ta="tpage">링크 복사</button>') : '')
    + ck(t.st === 'done', '대회 상태', TN_ST[t.st] || esc(t.st), live ? `<button class="btn gold" data-ta="st" data-v="done">대회 끝내기</button>` : t.st === 'done' ? '<button class="btn sm" data-ta="st" data-v="live">다시 진행 중으로</button>' : '')
    + `<p class="tn-help" style="margin-top:12px">끝내면 앱 「대회」 탭과 대회 페이지에 「끝남」·우승 팀이 보이고 남은 경기 방이 닫힙니다 · 경기 기록은 그대로 남습니다</p></div>`;
}
// 고른 경기의 두 팀 출석(운영 화면 오른쪽) — 방이 열렸으면 「방 안 n/5」 · 아니면 「접속 n/5」
function tnRosterHtml(t, m) {
  if (!m.ta || !m.tb || m.how === 'bye') return '';
  const id = tmRid(TSEL, m.id), r = t.st === 'live' ? (S.tmr[id] || (S.roomList || {})[id]) : null, names = new Set(r && r.mem ? String(r.mem).split('\n').filter(Boolean).map(tnNm) : []);
  const col = sd => { const tm = t.teams[m[sd]] || {}, mem = Object.entries(tm.mem || {}).filter(([, v]) => v).map(([k, v]) => Object.assign({ k }, v)).sort((a, b) => TN_RO[a.r || ''] - TN_RO[b.r || '']);
    let n = 0; const rows = mem.map(x => { const s = tnPSt(x.k), inR = !!r && tnInRoom(id, x.k, x.n, r, names); if ((r ? inR : s.on) && x.r !== 'sub') n++;
      const st = inR ? ['rin', s.ig ? '경기 중' : '방 안'] : s.on ? ['ron', s.tm ? '다른 경기 방' : s.ig ? '게임 중' : s.room ? '다른 방' : '접속'] : ['roff', '미접속'];
      return `<div class="ck-p ${st[0]}${x.r === 'sub' ? ' sub' : ''}" data-pk="${esc(x.k)}" title="${esc(x.n || '')}"><i></i><b>${esc(tnShort(x.n))}</b>${x.r === 'cap' ? '<em>팀장</em>' : x.r === 'sub' ? '<em>후보</em>' : ''}<span class="st">${st[1]}</span></div>`; }).join('');
    return `<div class="ro-t ${sd}"><div class="ro-h"><b>${esc(tm.name || '?')}</b><span class="${n >= TNC.MAIN_MAX ? 'ok' : ''}">${r ? '방 안' : '접속'} ${Math.min(n, TNC.MAIN_MAX)}/${TNC.MAIN_MAX}</span></div>${rows || '<div class="mute" style="font-size:12px">등록 선수 없음</div>'}</div>`; };
  return `<div class="ro">${col('a')}${col('b')}</div>`;
}
const opvGet = () => { try { return localStorage.getItem('tn-opv') || ''; } catch (_) { return ''; } };   // 경기 진행 보기 = '' 자동(5경기+ 목록) · card · list
function tnOpsHtml(t, R, resN) {
  const list = Object.values(R.matches).filter(m => m.how !== 'bye' && m.state !== 'void');
  const cur = R.byRound.find(rd => rd.matches.some(m => m.how !== 'bye' && m.state !== 'done' && m.state !== 'void')) || R.byRound[R.byRound.length - 1];
  const IH = t.fmt === 'ih', rdOf = m => R.byRound.find(rd => rd.matches.indexOf(m) >= 0) || R.byRound[m.r - 1] || { matches: [m] };
  const nmOf = m => { const multi = rdOf(m).matches.length > 1; return m.rn + (multi ? ` ${m.no}경기` : ''); };
  const ST = {}; for (const m of list) ST[m.id] = tnRoomSt(t, m);
  // ① 알림 줄 = 2분 넘게 다 안 모인 경기
  const alerts = list.filter(m => ST[m.id].k === 'gather' && ST[m.id].age > 120000 && (ST[m.id].A.miss.length || ST[m.id].B.miss.length)).slice(0, 2).map(m => { const s = ST[m.id], miss = s.A.miss.concat(s.B.miss);
    const sh = [s.A.n < TNC.MAIN_MAX ? `${esc(m.ta.name)} ${s.A.n}/${TNC.MAIN_MAX}명` : '', s.B.n < TNC.MAIN_MAX ? `${esc(m.tb.name)} ${s.B.n}/${TNC.MAIN_MAX}명` : ''].filter(Boolean).join(' · ');
    return `<div class="lv-alert"><div class="tx"><b>${esc(nmOf(m))}${sh ? ' · ' + sh : ''}</b> — ${miss.slice(0, 3).map(x => `「${esc(x)}」`).join('·')}${miss.length > 3 ? ` 외 ${miss.length - 3}명` : ''}이 아직 안 들어왔습니다 (${Math.floor(s.age / 60000)}분째)<small>모두 모이면 30초 뒤 자동으로 진영 고르기 → 롤 로비로 넘어갑니다 · 모자라도 시작하려면 「지금 시작」(방에 있는 등록 선수로)</small></div><div class="acts"><button class="btn sm" data-bm="${esc(m.id)}">경기 보기</button><button class="btn sm gold" data-ta="rmgo" data-k="${esc(m.id)}">지금 시작</button></div></div>`; }).join('');
  // 🚨 2026-12-07 문제 경기는 위로 = 멈춤으로 둔 경기 · 방이 열린 지 90분 넘게 게임 중인 경기(판이 안 끝나거나 결과가 안 들어옴) → 알림 줄 + 지금 라운드 맨 위
  const probK = m => { const s = ST[m.id]; return s.k === 'hold' ? 'hold' : s.k === 'game' && s.age > 90 * 60000 ? 'long' : (s.k === 'gather' && s.age > 120000 && (s.A.miss.length || s.B.miss.length)) ? 'gather' : ''; };
  const alerts2 = list.filter(m => { const k = probK(m); return k === 'hold' || k === 'long'; }).slice(0, 2).map(m => { const s = ST[m.id];
    return `<div class="lv-alert"><div class="tx"><b>${esc(nmOf(m))} · ${esc(m.ta.name)} vs ${esc(m.tb.name)}</b> — ${probK(m) === 'hold' ? (tholdE(s.L) ? '경기를 자동으로 시작하지 못했습니다 · ' + esc(tholdE(s.L)) : '운영진이 멈춰 둔 경기입니다') : `방이 열린 지 ${Math.floor(s.age / 60000)}분째 게임 중입니다`}<small>${probK(m) === 'hold' ? '다시 시작하려면 아래 카드의 「다시(자동 시작)」를 누르세요' : '결과가 안 들어오면 경기를 눌러 오른쪽에서 승자를 직접 정하세요'}</small></div><button class="btn sm" data-bm="${esc(m.id)}">경기 보기</button></div>`; }).join('');
  // 🩹 2026-12-08 앱(0.1.411+)이 판 결과를 대회 결과 칸에 못 넣음(경기 방 대기실 tresFail) → 맨 위 알림 · 그 판이 결과에 들어와 있으면 안 띄움
  const alerts3 = list.filter(m => { const f = ST[m.id] && ST[m.id].L && ST[m.id].L.tres; return f && f.gid && m.state !== 'done' && !(m.games || []).some(g => String(g.gid) === String(f.gid)); }).slice(0, 3).map(m => { const f = ST[m.id].L.tres, wn = f.w === m.a ? m.ta.name : f.w === m.b ? m.tb.name : '';
    return `<div class="lv-alert"><div class="tx"><b>${esc(nmOf(m))} · ${esc(m.ta.name)} vs ${esc(m.tb.name)}</b> — 끝난 판 결과가 대진표에 안 들어왔습니다${wn ? ` (앱 기록 = ${esc(wn)} 승)` : ''}<small>경기를 눌러 오른쪽 「승자 직접 정하기」로 넣어 주세요 · 판 기록은 남아 있습니다</small></div><button class="btn sm" data-bm="${esc(m.id)}">경기 보기</button></div>`; }).join('');
  // 🎧 2026-12-09 앱(다음 버전+)이 디스코드 팀 채널로 못 옮긴 사람(경기 방 대기실 tdcFail · 앱이 20초마다 최대 5번 다시 · 다 옮기면 지움) → 알림 · 판 진행 중(teams) · 15분 안만
  const alerts4 = list.filter(m => { const s = ST[m.id], f = s && s.L && s.L.tdc; return f && (f.miss || []).length && m.state !== 'done' && s.L.phase === 'teams' && Date.now() - Number(f.at || 0) < 15 * 60e3; }).slice(0, 3).map(m => { const f = ST[m.id].L.tdc;
    return `<div class="lv-alert"><div class="tx"><b>${esc(nmOf(m))} · ${esc(m.ta.name)} vs ${esc(m.tb.name)}</b> — 디스코드 팀 채널로 못 옮긴 사람 ${f.miss.length}명${f.last ? '' : ' · 앱이 다시 시도 중'}<small>${f.miss.map(x => `${esc(x.n || '?')}(${esc(x.w || '')})`).join(' · ')}${f.last ? ' · 디스코드에서 직접 옮기거나 그 선수에게 팀 채널로 들어가 달라고 해 주세요' : ''}</small></div><button class="btn sm" data-bm="${esc(m.id)}">경기 보기</button></div>`; }).join('');
  const PILL = (m, s) => ({ done: ['var(--ok)', `끝 · ${esc(((m.win === m.a ? m.ta : m.tb) || {}).name || '')} 승`], wait: ['var(--ink-3)', '앞 경기 기다림'], closed: ['var(--gold)', '방 안 열림'], game: ['var(--t2)', `게임 중 · ${m.games.length + 1}판째`], vote: ['var(--t1)', '투표 중'], hold: ['var(--ink-2)', '멈춤'], ready: ['var(--ok)', '곧 시작'], gather: ['var(--warn)', `모이는 중 · ${s.A ? s.A.n + s.B.n : 0}/${TNC.MAIN_MAX * 2}`] }[s.k] || ['var(--ink-3)', '']);
  // ② 지금 라운드 = 큰 카드(상태 · 점수 · 들어온 사람 · 지금 누를 버튼 하나)
  const card = m => { const s = ST[m.id], A = m.ta, B = m.tb, sc = m.games.length || m.state === 'done', P = PILL(m, s);
    const tcls = x => m.state === 'done' && x ? (m.win === x.id ? ' win' : ' out') : !x ? ' out' : '';
    const sub = sd => s.k === 'gather' || s.k === 'hold' ? `<small style="color:${s[sd].n >= TNC.MAIN_MAX ? 'var(--ok)' : 'var(--warn)'}">${s[sd].n}/${TNC.MAIN_MAX} 들어옴</small>` : m.state === 'done' ? `<small>${m.win === m[sd === 'A' ? 'a' : 'b'] ? (IH ? '승' : '진출') : (IH ? '패' : '탈락')}</small>` : '<small>&nbsp;</small>';
    const pips = m.bo > 1 && A && B ? `<div class="lv-pips">${Array.from({ length: m.bo }, (_, i) => { const g = m.games[i]; return `<i class="${g ? (g.w === m.a ? 'a' : 'b') : s.k === 'game' && i === m.games.length ? 'now' : ''}"></i>`; }).join('')}</div>` : '<div class="lv-pips"></div>';
    const seats = s.A ? `<div class="lv-pg"><div class="row1"><span class="seats">${Array.from({ length: TNC.MAIN_MAX }, (_, i) => `<i class="${i < s.A.n ? 'on' : ''}"></i>`).join('')}<u></u>${Array.from({ length: TNC.MAIN_MAX }, (_, i) => `<i class="${i < s.B.n ? 'on' : ''}"></i>`).join('')}</span><span class="r">방 연 지 ${Math.max(0, Math.floor(s.age / 60000))}분</span></div>${s.A.miss.length || s.B.miss.length ? `<div class="miss">안 들어온 사람 ${s.A.miss.concat(s.B.miss).slice(0, 6).map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div>` : '<div></div>';
    const k = esc(m.id), host = s.host ? `<span class="r">방장 ${esc(s.host)}</span>` : '<span class="r"></span>';
    const acts = s.k === 'closed' ? `<div class="hint">방 안 열림 · 위 「다음 할 일」에서 모두 열기 · 누르면 오른쪽에서 이 방만</div>`   // 🫧 2026-12-15 「경기 방 열기」 버튼이 카드·띠·다음 할 일·오른쪽 칸 네 곳 → 다음 할 일 + 오른쪽 칸만(시안 F3)
      : s.k === 'gather' ? `<div class="acts"><button class="btn sm gold" data-ta="rmgo" data-k="${k}">지금 시작</button><button class="btn sm" data-ta="rmhold" data-k="${k}" data-v="1">멈춤</button>${host}</div>`
      : s.k === 'hold' ? `<div class="acts"><button class="btn sm gold" data-ta="rmhold" data-k="${k}" data-v="0">다시(자동 시작)</button><button class="btn sm" data-ta="rmgo" data-k="${k}">지금 시작</button>${host}</div>`
      : s.k === 'ready' ? `<div class="acts"><button class="btn sm" data-ta="rmhold" data-k="${k}" data-v="1">멈춤</button><span class="r">곧 진영 고르기 → 롤 로비</span></div>`
      : `<div class="hint">${s.k === 'game' ? '판이 끝나면 결과가 자동으로 들어옵니다' : s.k === 'vote' ? '투표가 끝나면 다음 판으로 이어집니다' : s.k === 'done' ? '누르면 오른쪽에 판 기록 · 승자 고치기' : tmAutoOn() ? '두 팀이 정해지면 경기 방이 자동으로 열립니다' : '두 팀이 정해지면 「경기 방 열기」'}</div>`;
    return `<div class="card lv-m${['game', 'gather', 'ready', 'vote', 'hold'].includes(s.k) ? ' on' : ''}${probK(m) ? ' prob' : ''}${TMSEL === m.id ? ' sel' : ''}" data-bm="${k}" style="--s:${P[0]}"><div class="top"><span class="en">${esc(nmOf(m))} · ${esc(m.mode || TNC.BO_KO(m.bo))}</span><span class="pill">${P[1]}</span></div>`
      + `<div class="lv-vs"><div class="t${tcls(A)}"><b>${A ? esc(A.name) : '미정'}</b>${sub('A')}</div><div class="sc${A && B && sc ? '' : ' vs'}">${A && B && sc ? `${m.sa}<em>:</em>${m.sb}` : 'VS'}</div><div class="t r${tcls(B)}"><b>${B ? esc(B.name) : '미정'}</b>${sub('B')}</div></div>`
      + pips + (s.k === 'gather' || s.k === 'hold' ? seats : '<div></div>') + acts + (['game', 'vote', 'gather', 'ready', 'hold'].includes(s.k) && s.r && s.r.name ? `<div class="acts spec"><button class="btn sm" data-ta="spec" data-k="${k}" title="관전할 사람에게 보낼 방 이름·관전 방법">관전 안내 복사</button><span class="r">롤 로비 「${esc(String(s.r.name).slice(0, 30))}」</span></div>` : '') + '</div>'; };
  // ③ 끝난 라운드·다음 라운드 = 한 줄씩
  const row = m => { const s = ST[m.id], P = PILL(m, s), c = x => m.win && x ? (m.win === x.id ? 'win' : 'lose') : !x ? 'tbd' : '';
    return `<div class="op-row${TMSEL === m.id ? ' sel' : ''}" data-bm="${esc(m.id)}" style="--s:${P[0]}"><span class="nm">${esc(nmOf(m))}</span><b class="${c(m.ta)}">${m.ta ? esc(m.ta.name) : '미정'}</b><em>${m.ta && m.tb && (m.games.length || m.state === 'done') ? m.sa + ' : ' + m.sb : 'vs'}</em><b class="${c(m.tb)}">${m.tb ? esc(m.tb.name) : '미정'}</b><span class="pill">${P[1]}</span></div>`; };
  // ②-b 2026-12-08 경기가 많은 라운드(5경기+) = 한 줄에 한 경기(목록 · 자리 고정) + 상태별 개수 + 카드/목록 바꾸기(사장님: 많은 인원·대회 운영 중심)
  const opList = ms => { const v = opvGet(); return v === 'list' || (v !== 'card' && ms.length >= 5); };
  const lrow = m => { const s = ST[m.id], A = m.ta, B = m.tb, P = PILL(m, s), k = esc(m.id), sc = m.games.length || m.state === 'done', gz = ['gather', 'hold', 'ready'].includes(s.k) && s.A;
    const c = x => m.state === 'done' && x ? (m.win === x.id ? ' win' : ' lose') : !x ? ' tbd' : '';
    const cnt = sd => gz ? `<i class="${s[sd].n >= TNC.MAIN_MAX ? 'ok' : 'warn'}">${s[sd].n}/${TNC.MAIN_MAX}</i>` : '<i></i>';
    const miss = gz ? s.A.miss.concat(s.B.miss) : [];
    const info = miss.length >= TNC.MAIN_MAX * 2 ? '<span class="ms"><small>아직 아무도 안 들어옴</small></span>' : miss.length ? `<span class="ms" title="${esc(miss.join(' · '))}"><small>안 온 사람 ${miss.length}명</small>${miss.slice(0, 7).map(x => `<u>${esc(x)}</u>`).join('')}${miss.length > 7 ? `<small>외 ${miss.length - 7}명</small>` : ''}</span>` : '';
    const hint = acts0 => acts0 ? '' : `<span class="hint">${s.k === 'game' ? `방 연 지 ${Math.max(0, Math.floor(s.age / 60000))}분${s.host ? ' · 방장 ' + esc(s.host) : ''}` : s.k === 'gather' || s.k === 'ready' ? '모두 들어옴 · 곧 자동으로 시작' : s.k === 'hold' ? (tholdE(s.L) ? '시작 실패 · ' + esc(tholdE(s.L)) : '운영진이 멈춰 둔 경기') : s.k === 'closed' ? '열면 선수 앱이 자동으로 들어옴' : s.k === 'wait' ? '앞 경기가 끝나면 정해짐' : s.k === 'vote' ? '투표가 끝나면 다음 판' : ''}</span>`;
    const ST1 = { gather: '모이는 중', game: `게임 중 · ${m.games.length + 1}판째`, done: '끝' }[s.k] || P[1];   // 목록 = 짧은 상태(인원은 팀 옆 n/5)
    const acts = s.k === 'closed' ? `<button class="btn sm gold" data-ta="rmopen" data-k="${k}">방 열기</button>`
      : s.k === 'gather' ? `<button class="btn sm gold" data-ta="rmgo" data-k="${k}">지금 시작</button><button class="btn sm" data-ta="rmhold" data-k="${k}" data-v="1">멈춤</button>`
      : s.k === 'hold' ? `<button class="btn sm gold" data-ta="rmhold" data-k="${k}" data-v="0">다시</button><button class="btn sm" data-ta="rmgo" data-k="${k}">지금 시작</button>`
      : s.k === 'ready' ? `<button class="btn sm" data-ta="rmhold" data-k="${k}" data-v="1">멈춤</button>` : '';
    return `<div class="op-l${probK(m) ? ' prob' : ''}${TMSEL === m.id ? ' sel' : ''}" data-bm="${k}" style="--s:${P[0]}"><span class="pill">${ST1}</span><span class="nm">${esc(nmOf(m))}</span>`
      + `<div class="tt"><b class="${c(A)}">${A ? esc(A.name) : '미정'}</b>${cnt('A')}<em>${A && B && sc ? m.sa + ' : ' + m.sb : 'vs'}</em>${cnt('B')}<b class="${c(B)}">${B ? esc(B.name) : '미정'}</b></div><span class="acts">${acts}${hint(acts)}</span>${info}</div>`; };
  const curBar = ms => { if (ms.length < 2) return ''; const n = {}; for (const m of ms) { const k0 = ST[m.id].k; n[k0] = (n[k0] || 0) + 1; }
    const chip = (k0, lb, col) => n[k0] ? `<span class="op-ct" style="--s:${col}"><i></i>${lb} <b>${n[k0]}</b></span>` : '', ls = opList(ms);
    return `<div class="op-bar">${chip('closed', '방 안 열림', 'var(--gold)')}${chip('gather', '모이는 중', 'var(--warn)')}${chip('ready', '곧 시작', 'var(--ok)')}${chip('hold', '멈춤', 'var(--ink-2)')}${chip('game', '게임 중', 'var(--t2)')}${chip('vote', '투표 중', 'var(--t1)')}${chip('wait', '앞 경기 기다림', 'var(--ink-3)')}${chip('done', '끝', 'var(--ok)')}`
      + `<span class="sp"></span><span class="op-seg" title="경기가 5개 이상이면 처음엔 목록으로 보입니다"><button class="${ls ? '' : 'on'}" data-opv="card">카드</button><button class="${ls ? 'on' : ''}" data-opv="list">목록</button></span></div>`; };
  const ci = R.byRound.indexOf(cur), rdOrd = [cur].concat(R.byRound.slice(ci + 1), R.byRound.slice(0, ci).reverse());   // 지금 라운드를 맨 위 · 다음 라운드 · 끝난 라운드(최근 먼저)
  const rounds = rdOrd.map(rd => { const ms = rd.matches.filter(m => m.how !== 'bye' && m.state !== 'void'); if (!ms.length) return ''; const dn = ms.filter(m => m.state === 'done').length, isCur = rd === cur, all = dn === ms.length;
    return `<div class="op-rd${isCur ? ' cur' : ''}"><div class="lv-rnd"><b>${esc(rd.name)}</b><span class="en${isCur && !all ? ' now' : ''}">${all ? `${dn} / ${ms.length} COMPLETE` : isCur ? `NOW · ${dn} / ${ms.length}` : R.byRound.indexOf(rd) > ci ? 'NEXT' : `${dn} / ${ms.length}`}</span><div class="bar"><i style="width:${Math.round(dn / ms.length * 100)}%"></i></div></div>`
      + (isCur ? curBar(ms) + (opList(ms) ? `<div class="op-ls">${ms.map(lrow).join('')}</div>` : `<div class="lv-ms">${ms.slice().sort((a, b) => (probK(b) ? 1 : 0) - (probK(a) ? 1 : 0)).map(card).join('')}</div>`) : `<div class="op-rows">${ms.map(row).join('')}</div>`) + '</div>'; }).join('');
  // ④ 실시간 기록 = 이 대회 운영 기록 + 들어온 판 결과
  const feed = [];
  for (const x of Object.values(S.modlog || {})) if (x && x.at && x.target === TSEL) feed.push({ at: x.at, b: ACT[x.act] || x.act, t: (x.reason || '').slice(0, 60) });
  for (const [mid, gs] of Object.entries(t.res || {})) { const m = R.matches[mid]; if (!m) continue; Object.values(gs || {}).filter(g => g && g.at).sort((a, b) => a.at - b.at).forEach((g, i) => feed.push({ at: g.at, b: nmOf(m), t: `${i + 1}판 · ${((t.teams || {})[g.w] || {}).name || '?'} 승`, ok: 1 })); }
  feed.sort((a, b) => b.at - a.at);
  const over = IH ? tnIhLeft(t, R, true) : t.fmt === 'rr'
    ? `<div class="tw"><table><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>판 득실</th></tr></thead><tbody>${R.standings.map(p2 => `<tr><td>${p2.rank}</td><td>${esc(p2.name)}</td><td>${p2.w}</td><td>${p2.l}</td><td>${p2.gw}-${p2.gl}</td></tr>`).join('')}</tbody></table></div>`
    : tnBracket(t, R, false);
  return alerts + alerts3 + alerts4 + alerts2 + `<div class="op-grid"><div class="op-main">`
    + `<label class="lv-auto mini${tmAutoOn() ? ' hx-hi' : ''}" title="이 화면이 열려 있는 동안 앞 경기가 끝나 두 팀이 정해지면 다음 경기 방을 자동으로 엶"><input type="checkbox" id="tm-auto"${tmAutoOn() ? ' checked' : ''}><span class="sw"></span><b>자동 진행 ${tmAutoOn() ? '켜짐' : '꺼짐'}</b><small>두 팀이 정해지면 다음 경기 방을 자동으로 엽니다 · 입장·시작·결과는 앱이 알아서</small></label>`
    + rounds
    + `<div class="card op-over"><div class="sec-h"><h2>${IH ? '개인 순위' : t.fmt === 'se' ? '대진표' : '순위'}</h2><span class="en">${IH ? 'RANKING' : t.fmt === 'se' ? 'BRACKET' : 'STANDINGS'}</span><span class="sp">${t.fmt === 'se' ? '경기를 누르면 오른쪽에 자세히' : ''}</span></div>${over}`
    + (IH ? `<div class="tn-foot"><button class="btn sm gold" data-tv="ih">다음 판 짜기</button><button class="btn sm red" data-ta="ihdel">마지막 판 지우기</button><span>${resN ? `기록된 결과 ${resN}판` : '아직 기록된 판이 없습니다'} · 결과는 방장 앱이 자동으로 넣습니다 · 판 수·경기 수는 판마다 정합니다</span></div></div>`
      : `<div class="tn-foot"><button class="btn sm red" data-ta="mclr">대진 지우고 다시 짜기</button><span>${resN ? '⚠️ 기록된 결과 ' + resN + '판도 대회에서 빠집니다(경기 기록 자체는 남음)' : '아직 기록된 판이 없습니다'} · 결과는 방장 앱이 자동으로 넣습니다</span></div></div>`)
    + `</div><aside class="op-side">${tnMatchDetail(t, R)}`
    + `<div class="card lv-feed"><div class="sec-h"><h2>실시간 기록</h2><span class="en">FEED</span></div>${feed.length ? feed.slice(0, 8).map(f => `<div class="fe${f.ok ? ' ok' : ''}"><time>${hhmm(f.at)}</time><div><b>${esc(f.b)}</b>${f.t ? ' · ' + esc(f.t) : ''}</div></div>`).join('') : '<div class="empty">아직 기록이 없습니다</div>'}</div></aside></div>`;
}
// 🧭 2026-12-04 준비 중 대회 = 아래 고정 줄(이전 · 만들기 취소 | 지금 단계 안내 | 다음)
const WZ_LAB = { pts: '참가 접수', teams: '팀 구성', ih: '판 짜기', matches: '대진', start: '시작 확인' };
function wzFit() {   // 🪟 2026-12-06 사장님 메모 3: 단계 화면 높이 = 창 맨 아래까지(스크롤 위치가 바뀌어도 아래 막대가 창 밑에 붙고 빈 공간 없음)
  const sec = document.querySelector('section.wz:not(.hide)'); if (!sec) return;
  const hd = document.querySelector('header.top'), stick = hd ? Math.round(hd.getBoundingClientRect().bottom) + 8 : 64;
  sec.style.setProperty('--wzStick', stick + 'px');
  sec.style.setProperty('--wzH', Math.max(520, window.innerHeight - Math.max(Math.round(sec.getBoundingClientRect().top), stick) - 12) + 'px');
}
{ let _wzr = 0; const q = () => { if (_wzr) return; _wzr = requestAnimationFrame(() => { _wzr = 0; wzFit(); }); }; window.addEventListener('scroll', q, { passive: true }); window.addEventListener('resize', q); }
function tnWzBar(t, view, WZ, o) {
  const i = Math.max(0, WZ.indexOf(view)), prev = i > 0 ? WZ[i - 1] : null, next = i < WZ.length - 1 ? WZ[i + 1] : null, lab = v => v === 'matches' && t.fmt !== 'se' ? '경기' : WZ_LAB[v];
  const short = o.teams.map(x => ({ x, n: TNC.MAIN_MAX - TNC.rosterCount(x).main })).filter(z => z.n > 0);
  let msg = '', sub = '', right = '';
  if (view === 'pts') { msg = o.nPts ? `참가자 ${o.nPts}명` : '참가 접수는 선택입니다'; sub = o.IH ? '운영 내전은 참가자 2명 이상 · 신청 명단을 붙여넣거나 이름으로 찾아 더하기' : '티어·포지션을 넣으면 팀 점수·자동 배치를 쓸 수 있습니다 · 넣지 않고 다음으로 가도 됩니다'; }
  else if (view === 'teams') { msg = o.teams.length < 2 ? '팀을 2개 이상 만드세요' : short.length ? `팀 ${short.length}개가 덜 찼습니다` : `${o.teams.length}팀 모두 준비 완료`; sub = o.teams.length < 2 ? '오른쪽 「새 팀 이름」으로 팀을 만들고 왼쪽 명단에서 선수를 끌어 넣습니다' : short.length ? short.slice(0, 3).map(z => `${esc(z.x.name)} <b>${z.n}명</b>`).join(' · ') + (short.length > 3 ? ` 외 ${short.length - 3}팀` : '') + ' 비었습니다 · 왼쪽 명단에서 끌어 놓기' : '다음 단계에서 대진을 짭니다'; }
  else if (view === 'ih') { msg = o.hasM ? '판을 짰습니다' : '첫 판을 짜 주세요'; sub = o.hasM ? '다음 = 시작 전 확인' : '팀 인원·판 수를 정하고 미리 보기 → 확정하면 다음으로 갈 수 있습니다'; }
  else if (view === 'matches') { msg = o.hasM ? (o.IH ? '판을 확인하세요' : '대진을 만들었습니다') : '시드 순서를 정하세요'; sub = o.hasM ? '맞으면 다음 = 시작 전 확인' + (o.IH ? '' : ' · 다시 짜려면 아래 「대진 지우고 다시 짜기」') : '무작위로 섞거나 ▲▼로 순서를 바꾼 뒤 「대진 만들기」'; }
  else if (view === 'start') { msg = o.hasM ? (short.length && !o.IH ? `팀 ${short.length}개가 5명이 안 됩니다 · 그래도 시작할 수 있습니다` : '준비가 끝났습니다') : (o.IH ? '판을 먼저 짜 주세요' : '대진을 먼저 만들어 주세요'); sub = o.hasM ? '시작하면 앱 「대회」 탭과 대회 페이지에 보입니다' : '「이전」으로 돌아가 만들어 주세요'; }
  if (view === 'matches' && !o.hasM && !o.IH) right = `<button class="btn gold" data-ta="gen">대진 만들기 →</button>`;
  else if (view === 'start') right = `<button class="btn gold wz-go" data-ta="st" data-v="live"${o.hasM ? '' : ' disabled'}>${o.IH ? '내전' : '대회'} 시작 ▶</button>`;
  else if (next) right = `<button class="btn gold" data-wz="next">다음 · ${lab(next)} →</button>`;
  return `<div class="wz-bar"><div class="wz-l">${prev ? '<button class="btn" data-wz="prev">← 이전</button>' : ''}<button class="btn wz-x" data-ta="del" title="이 대회를 지웁니다(등록한 팀·참가자도 같이)">만들기 취소</button></div>`
    + `<div class="wz-msg"><span class="en">STEP ${i + 1} / ${WZ.length} · ${lab(view)}</span><b>${msg}</b><small>${sub}</small></div><div class="wz-r">${right}</div></div>`;
}
function tnWzOk(t, go, o) {
  if (go === 'ih' && o.IH && o.nPts < 2) { toast('참가자를 2명 이상 넣어 주세요', true); return false; }
  if (go === 'matches' && !o.IH) {
    if (o.teams.length < 2) { toast('팀을 2개 이상 등록해 주세요', true); return false; }
    const short = o.teams.filter(x => TNC.rosterCount(x).main < TNC.MAIN_MAX);
    if (short.length && !o.hasM && !confirm(`${short.map(x => x.name).join(', ')} 팀이 5명이 안 됩니다\n그래도 대진 단계로 갈까요?`)) return false;
  }
  if (go === 'start' && !o.hasM) { toast(o.IH ? '판을 먼저 짜 주세요' : '대진을 먼저 만들어 주세요', true); return false; }
  return true;
}
function renderTourDetail() {
  const box = $('tn-detail'), t = TSEL && S.tn[TSEL]; if (!t) { const pk = $('tn-pick'), home = document.querySelector('.tn-pick'); if (pk && home && box.contains(pk)) home.appendChild(pk); box.innerHTML = ''; { const sec = box.closest('section'); if (sec) sec.classList.remove('wz'); } return; }
  const teams = tnTeams(t), hasM = !!t.matches && Object.keys(t.matches).length > 0, resN = tnResN(t), R = hasM ? TNC.resolve(t) : null;
  // 🧭 2026-12-04 준비 중 = 단계별 진행(사장님: 1234를 눌러 옮기는 건 실제 쓰는 방식과 안 맞음 → 이전·다음·취소 버튼 · 스크롤 아래에서 조작하지 않게)
  const wz = t.st === 'draft', IH0 = t.fmt === 'ih', WZ = IH0 ? ['pts', 'ih', 'matches', 'start'] : ['pts', 'teams', 'matches', 'start'];
  if (TVIEW === 'start' && !wz) TVIEW = null;
  if ((TVIEW === 'chk' || TVIEW === 'fin') && wz) TVIEW = null;
  if ((TVIEW === 'pd' || TVIEW === 'cs') && IH0) TVIEW = null;   // 🎯 팀장 지명·🗳️ 출사표 = 팀 대회만
  const nPts0 = Object.keys(t.pts || {}).length;
  const IH = IH0, view = TVIEW || (wz ? (IH ? (nPts0 < 2 ? 'pts' : hasM ? 'start' : 'ih') : hasM ? 'start' : !teams.length && !nPts0 ? 'pts' : 'teams') : hasM ? 'matches' : IH ? 'pts' : 'teams'), nM = R ? Object.values(R.matches).filter(m => m.how !== 'bye' && m.state !== 'void').length : 0, nDone = R ? Object.values(R.matches).filter(m => m.how !== 'bye' && m.state === 'done').length : 0;
  if (wz && !TVIEW) TVIEW = view;   // 🧭 만드는 중엔 보던 단계 그대로(명단을 붙여 넣었다고 다음 단계로 넘어가지 않게 · 단계 이동 = 「다음」·「이전」만)
  const nPts = Object.keys(t.pts || {}).length, PC = TNC.ptCfg(t), EV = nPts ? (tnEvs(t) || {}) : {};   // ⚖️ 2026-12-02 대회 점수
  const CK = tnChkData(t);   // 🧾 2026-12-18 준비 중에도(시작 전 확인 = 선수 준비 현황)
  const boTx = IH ? `${R ? R.rounds : 0}판까지 짬 · 판 수는 판마다` : TNC.BO_KO(t.bo || 1) + (t.fmt === 'se' && t.boF && t.boF !== t.bo ? ` · 결승 ${TNC.BO_KO(t.boF)}` : '');
  if (R && (!TMSEL || !R.matches[TMSEL])) { const L = Object.values(R.matches).filter(m => m.how !== 'bye' && m.state !== 'void'); TMSEL = (L.find(m => m.state === 'live') || L.find(m => m.state === 'ready') || L[L.length - 1] || {}).id || null; }
  // ① 머리 = 이름·상태·할 일 버튼 + 단계(누르면 그 화면)
  // 🧭 2026-12-04 머리 = 이름·상태·한 줄 정보 + 「이 대회 설정」 하나(사장님: 버튼이 너무 많아 정신 사나움 → 운영진이 쉽게)
  //   할 일 버튼(대회 시작·경기 방 열기·대회 끝내기)은 아래 「다음 할 일」 한 칸에만 · 나머지(게임·피어리스·이름·상태 되돌리기·지우기)는 설정 칸 안
  const gameTx = t.pcfg && t.pcfg.game === 'aram' ? '아수라장' : '협곡 · 토너먼트 교차 선택', flTx = t.fearless === 'hard' ? '피어리스 하드' : t.fearless === 'soft' ? '피어리스 소프트' : '';
  const doneRooms = t.st === 'live' && hasM && Object.keys(S.tmr).some(id => { const m2 = R && R.matches[id.slice(('tm_' + TSEL + '_').length)]; return m2 && m2.state === 'done'; });
  const setRow = (lab, body, help) => `<div class="tn-sr"><span class="lb">${lab}</span><div class="bd">${body}</div>${help ? `<small>${help}</small>` : ''}</div>`;
  let h = `<div class="sec card tn-hd"><div class="tn-hd-t"><span class="en">TOURNAMENT</span><h2><b>${esc(t.name)}</b><span class="st-chip ${t.st === 'live' ? 'live' : t.st === 'draft' ? 'prep' : 'done'}">${TN_ST[t.st] || esc(t.st)}</span>${t.hid ? '<span class="st-chip done" title="앱·대회 페이지에서 안 보임 · 기록은 남음">숨김</span>' : ''}</h2>`
    + `<div class="meta">${TN_KIND[t.kind] ? `<span>${esc(tnKindTx(t))}</span>` : ''}<span>${esc(tnFmtTx(t))}</span><span>${boTx}</span><span>${gameTx}</span>${flTx ? `<span>${flTx}</span>` : ''}${tmPriv(t) ? '<span>경기 방 비공개</span>' : ''}${R && R.champ ? `<span class="ch">우승 ${esc(R.champ.name)}</span>` : ''}</div></div>`
    + `<div class="tn-hd-r"><span class="tn-pk-slot"></span><button class="btn tn-setb${TSET ? ' on' : ''}" data-ta="tset" title="이 대회에만 적용 · 다른 대회·새 대회는 그대로">이 대회 설정 ${TSET ? '▴' : '▾'}</button></div>`
    + `<div class="tn-set${TSET ? '' : ' hide'}">`
    // 🧾 2026-12-18 사장님: 「대회 설정은 대회 만들 때 녹여내기로 하지 않았나 · 중복 많음 · 디스코드는 미리 정해 두는 것」 → 만들기 칸과 같은 「경기 규칙」 칸 + 「관리」 버튼 한 줄 · 디스코드 줄 뺌(경기 방을 열 때 서버 기본 아레나 자동 = tnDcOpen)
    + (() => { const sf = (lab, body) => `<div class="tn-f"><span>${lab}</span>${body}</div>`, flOk = !!t.fearless || (!IH && ((Number(t.bo) || 1) > 1 || (t.fmt === 'se' && (Number(t.boF) || 0) > 1)));
        const av = t.asec === 0 || t.asec === '0' ? 0 : Number(t.asec) >= 10 ? Math.round(Number(t.asec)) : 180, ao = [[0, '끔 · 방장이 직접'], [60, '1분'], [120, '2분'], [180, '3분 (기본)'], [300, '5분'], [600, '10분']]; if (!ao.some(o => o[0] === av)) ao.push([av, av + '초']);
        return `<div class="tn-fh">경기 규칙 <small>이 대회에만 적용 · 바꾸면 바로 저장 · 방식·판 수는 만들 때 정함(${esc(tnFmtTx(t, true))} · ${boTx})</small></div><div class="tn-fg">`
          + sf('게임', `<select class="tn-fl" data-tgame><option value="sr"${!(t.pcfg && t.pcfg.game === 'aram') ? ' selected' : ''}>협곡 · 토너먼트 교차 선택</option><option value="aram"${t.pcfg && t.pcfg.game === 'aram' ? ' selected' : ''}>아수라장</option></select>`)
          + sf('피어리스', `<select class="tn-fl" data-tfl${flOk ? '' : ' disabled title="3·5판 경기에서만 씀"'}><option value=""${!t.fearless ? ' selected' : ''}>끔</option><option value="soft"${t.fearless === 'soft' ? ' selected' : ''}>소프트 · 우리 팀이 쓴 챔피언</option><option value="hard"${t.fearless === 'hard' ? ' selected' : ''}>하드 · 두 팀이 쓴 챔피언</option></select>`)
          + sf('자동 게임 시작', `<select class="tn-fl" data-tasec>${ao.map(([k, l]) => `<option value="${k}"${k === av ? ' selected' : ''}>${l}</option>`).join('')}</select>`)
          + sf('관전 지연', `<select class="tn-fl" data-tspd><option value=""${t.spd ? '' : ' selected'}>끔 · 실시간 (기본)</option><option value="1"${t.spd ? ' selected' : ''}>켬 · 롤 관전 지연</option></select>`)
          + (IH ? '' : sf('팀 짜는 방법', `<select class="tn-fl" data-thow><option value=""${tnHow(t) ? '' : ' selected'}>정하지 않음 · 버튼 모두</option>${Object.entries(TN_HOW).map(([k, v]) => `<option value="${k}"${tnHow(t) === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`))
          + sf('경기 방', `<div class="tn-fb">${tmPriv(t) ? '<span class="tag gold">비공개</span><button class="btn sm" data-ta="rpw" data-v="show">비밀번호 보기</button><button class="btn sm" data-ta="rpw" data-v="set">바꾸기</button><button class="btn sm" data-ta="rpw" data-v="off">공개로</button>' : '<span class="tag">공개</span><button class="btn sm" data-ta="rpw" data-v="set">비공개로 · 비밀번호</button>'}</div>`)
          + '</div>'
          + `<div class="tn-fh">관리</div><div class="tn-mg"><button class="btn sm" data-ta="rename">이름 바꾸기</button>`
          + (t.st === 'live' ? '<button class="btn sm" data-ta="st" data-v="draft">준비 중으로 되돌리기</button><button class="btn sm" data-ta="st" data-v="done">대회 끝내기</button>' : t.st === 'done' ? '<button class="btn sm" data-ta="st" data-v="live">다시 진행 중으로</button>' : '')
          + (t.st === 'live' && hasM ? `<button class="btn sm" data-ta="rmall">경기 방 모두 열기</button>${doneRooms ? '<button class="btn sm" data-ta="rmdone">끝난 경기 방 닫기</button>' : ''}` : '')
          + '<button class="btn sm" data-ta="tdup">같은 참가자·팀으로 새 대회</button>'
          + (t.st === 'done' ? (t.hid ? '<button class="btn sm" data-ta="hide" data-v="0">다시 보이기</button>' : '<button class="btn sm" data-ta="hide" data-v="1">숨기기</button>') : '')
          + '<button class="btn sm" data-ta="bak">백업 받기</button>'
          + (tnCanDel(t) ? '<button class="btn sm red" data-ta="del">대회 지우기</button>' : '')
          + `</div><p class="tn-help">${tnCanDel(t) ? `지우기 = 되돌릴 수 없음(판 기록 자체는 남음)${tnResN(t) ? ` · 결과 ${tnResN(t)}판이 있어 대회 이름을 적어야 지워짐` : ''}` : '진행 중인 대회는 지울 수 없음(끝낸 뒤)'}${t.st === 'done' ? ' · 숨기기 = 앱·대회 페이지에서만 안 보임' : ''} · 새 대회 = 참가자·팀·규칙을 옮긴 준비 중 대회 · 백업 = 대회 칸 통째(JSON)</p>`; })()
    + `</div>`
    + `<div class="tn-steps"><button class="tn-step${view === 'pts' ? ' on' : ''}${nPts ? ' ok' : ''}" data-tv="pts"><i>1</i><span class="sx"><b>참가 접수</b><small>${nPts ? nPts + '명' + (t.pcfg && t.pcfg.lock ? ' · 확정' : '') : '선택'}</small></span></button>`
    + (IH ? `<button class="tn-step${view === 'ih' ? ' on' : ''}${hasM ? ' ok' : ''}" data-tv="ih"><i>2</i><span class="sx"><b>판 짜기</b><small>${R ? R.rounds + '판 짬' : '아직 안 짬'}</small></span></button>`
      : `<button class="tn-step${view === 'teams' || view === 'pd' || view === 'cs' ? ' on' : ''}${teams.length >= 2 ? ' ok' : ''}" data-tv="teams"><i>2</i><span class="sx"><b>팀 구성</b><small>${teams.length}팀</small></span></button>`)
    + `<button class="tn-step${view === 'matches' ? ' on' : ''}${hasM ? ' ok' : ''}" data-tv="matches"><i>3</i><span class="sx"><b>${t.fmt === 'se' ? '대진' : '경기'}</b><small>${hasM ? `${nDone}/${nM}경기 끝` : '아직 안 짬'}</small></span></button>`
    + (wz ? `<button class="tn-step${view === 'start' ? ' on' : ''}" data-tv="start"><i>4</i><span class="sx"><b>${IH ? '내전' : '대회'} 시작</b><small>시작 전 확인</small></span></button></div></div>` : '</div></div>');
  if (!wz) {   // 🏟️ 2026-12-06 진행 중·끝난 대회 = 대회 날 흐름대로(사장님: 실제 대회 운영 흐름을 따라 쉽고 편하게) — 준비 ✓ → 체크인 → (판 짜기) → 경기 진행 → 마무리
    const a = h.lastIndexOf('<div class="tn-steps">'), prep = view === 'pts' || view === 'teams' || view === 'pd' || view === 'cs', curRd = R ? (R.byRound.find(rd => rd.matches.some(m => m.how !== 'bye' && m.state !== 'done' && m.state !== 'void')) || R.byRound[R.byRound.length - 1]) : null;
    let no = 0; const st = (v, on, ok, lab, sm, mark) => `<button class="tn-step${on ? ' on' : ''}${ok ? ' ok' : ''}" data-tv="${v}"><i>${mark || ++no}</i><span class="sx"><b>${lab}</b><small>${sm}</small></span></button>`;
    h = h.slice(0, a) + '<div class="tn-steps flow">'
      + st('pts', view === 'pts', nPts > 0, '참가 접수', nPts ? `${nPts}명` : '없음')   // 🫧 2026-12-15 「준비 ✓」 + 「준비 고치기」 줄 → 막대 하나(사장님: 선택할 게 너무 많음 · 시안 F2)
      + (IH ? '' : st('teams', view === 'teams' || view === 'pd' || view === 'cs', teams.length >= 2, '팀 구성', `${teams.length}팀 · 선수 ${CK.all}명`))
      + st('chk', view === 'chk', CK.tot > 0 && CK.on >= CK.tot, '체크인', CK.tot ? `접속 ${CK.on}/${CK.tot}명` : '선수 없음')
      + (IH ? st('ih', view === 'ih', hasM, '판 짜기', R ? R.rounds + '판 짬' : '아직 안 짬') : '')
      + st('matches', view === 'matches', hasM && nDone >= nM && nM > 0, '경기 진행', hasM ? `${curRd && nDone < nM ? esc(curRd.name) + ' · ' : ''}${nDone}/${nM}경기 끝` : '아직 안 짬')
      + st('fin', view === 'fin', t.st === 'done', '마무리', t.st === 'done' ? '끝난 대회' : R && R.allDone && !IH ? '대회를 끝내 주세요' : '모든 경기 뒤')
      + '</div></div>';
    // (예전 「준비 고치기」 줄 = 2026-12-15 막대에 합침 · 출사표·지명은 팀 구성 화면 위 버튼)
  }
  if (t.st === 'live' && !IH && R && R.allDone && view !== 'fin') h += `<div class="sec card tn-fin"><div><b>모든 경기가 끝났습니다</b>${R.champ ? ` · 우승 <em>${esc(R.champ.name)}</em>` : ''}<p>대회를 끝내면 앱 대회 탭과 대회 페이지에 「끝남」·우승 팀이 보이고, 남아 있는 경기 방도 닫힙니다.</p></div><button class="btn gold" data-ta="st" data-v="done">대회 끝내기</button></div>`;   // 🏁 v0.1.359 큐 대회 시험(12-03) = 다 끝났는데 「진행 중」으로 남음 → 눈에 띄게
  if (!wz && view !== 'chk' && view !== 'fin') h += tnNextHtml(t, R, teams, nPts, IH, hasM, view);   // 체크인·마무리 화면은 그 화면 자체가 할 일
  const hw = h.length;   // 여기부터 = 단계 화면(준비 중이면 wz-work 안 · 그 안에서만 스크롤)
  if (view === 'chk' && !wz) {   // 🏟️ 체크인 = 팀별 출석
    h += tnChkHtml(t, CK);
  } else if (view === 'fin' && !wz) {   // 🏁 마무리 = 끝내기 점검
    h += tnFinHtml(t, R, IH, nM, nDone);
  } else if (view === 'start' && wz) {   // ④ 시작 전 확인
    const ready = teams.filter(x => TNC.rosterCount(x).main >= TNC.MAIN_MAX).length;
    const ck = (ok, lab, val, go) => `<div class="wz-ck ${ok ? 'ok' : 'w'}"><i>${ok ? '✓' : '!'}</i><b>${lab}</b><span>${val}</span>${go ? `<button class="btn sm" data-tv="${go}">고치기</button>` : ''}</div>`;
    h += `<div class="sec card wz-start"><div class="sec-h"><span class="en">READY</span><h2>시작 전 확인</h2><span class="sp">맞으면 아래 「${IH ? '내전' : '대회'} 시작」</span></div>`
      + ck(IH ? nPts >= 2 : true, '참가 접수', nPts ? `${nPts}명${t.pcfg && t.pcfg.lock ? ' · 점수 확정' : ''}` : '넣지 않음(선택)', 'pts')
      + (IH ? '' : ck(teams.length >= 2 && ready === teams.length, '팀', `${teams.length}팀 · 준비 완료 ${ready}팀${ready < teams.length ? ` · ${teams.length - ready}팀은 5명이 안 됨` : ''}`, 'teams'))
      + (IH || TNC.ptCfg(t).game !== 'sr' ? '' : (() => { const no = teams.filter(x => { const m = tnLaneMap(x, t.pts); return Object.keys(m.L).length < TNC.MAIN_MAX || m.rest.length; }).length;   // 🧭 라인 칸
          return ck(!no, '라인', no ? `${no}팀이 다섯 라인을 다 안 정함 · 안 정한 사람은 롤 로비에서 직접 고릅니다` : '모든 팀 다섯 라인 정함 · 앱이 롤 로비 라인을 맞춰 줌', no ? 'teams' : ''); })())
      + ck(hasM, IH ? '판' : '대진', hasM ? (IH ? `${R.rounds}판째까지 짬` : `${nM}경기 · ${tnFmtTx(t, true)}`) : '아직 안 짬', IH ? 'ih' : 'matches')
      + ck(true, '게임', gameTx) + ck(true, '판 수', boTx) + ck(true, '피어리스', flTx || '끔')
      + (tnDcCfg() ? ck(true, '디스코드', t.dc && t.dc.hall ? `아레나 열림 · 경기 방을 열면 팀 채널이 생깁니다` : '경기 방을 열면 서버 아레나를 자동으로 씁니다') : '')
      + tnPrepRows(t, CK, ck)
      + (hasM ? `<label class="lv-auto mini wz-auto"><input type="checkbox" id="tn-stopen"${stOpenOn() ? ' checked' : ''}><span class="sw"></span><b>시작하면 경기 방 바로 열기</b><small>대회 시작과 함께 두 팀이 정해진 경기 방을 열고 「자동 진행」을 켭니다 · 선수 앱이 알아서 들어오고 다 모이면 진영 고르기 → 롤 로비 → 게임 시작</small></label>` : '')
      + `<p class="tn-help" style="margin-top:12px">시작하면 앱 「대회」 탭과 대회 페이지에 보이고 경기 방을 열 수 있습니다 · 게임·피어리스는 위 「이 대회 설정」에서 바꿉니다 · 시작한 뒤에도 「이 대회 설정」에서 준비 중으로 되돌릴 수 있습니다</p></div>`
      + tnPrepGrid(t, CK);
  } else if (view === 'ih' && IH) {   // 🎲 운영 내전 판 짜기
    h += tnIhHtml(t, PC, EV, R);
  } else if (view === 'cs' && !IH) {   // 🗳️ 팀장 출사표
    h += tnCsHtml(t, PC, EV);
  } else if (view === 'pd' && !IH) {   // 🎯 팀장 선수 지명
    h += tnPdHtml(t, PC, EV);
  } else if (view === 'teams' && !IH) {   // ② 팀 = 🧲 2026-12-02 끌어 놓기(사장님: 이름을 써넣는 게 직관적이지 않음) — 왼쪽 선수 명단 → 오른쪽 팀 칸(팀장·선수·후보)
    const PP = t.pts || {}, ptOn = nPts > 0, posOf = m => PC.game === 'sr' ? (m.pos || (PP[m.k] || {}).p1 || tnAccPos(m.k).p1 || null) : null;
    const ptTag = (tm, m) => { if (!ptOn || m.r === 'sub') return ''; const pos = posOf(m), v = PP[m.k] ? TNC.playerPts(PP[m.k], pos, PC, EV[m.k]) : null;
      return (PC.game === 'sr' ? `<button class="tn-pos${pos ? '' : ' no'}${pos && PP[m.k] && PP[m.k].p1 && pos !== PP[m.k].p1 ? ' off' : ''}" title="이 팀에서 뛸 포지션 · 누르면 바뀜" data-ta="mpos" data-k="${esc(tm.id)}" data-p="${esc(m.k)}">${pos ? TNC.POS_KO[pos] : '포지션'}</button>` : '') + `<i class="tn-pv${v == null ? ' no' : ''}" title="${v == null ? '참가 접수에서 티어를 넣어 주세요' : '대회 점수'}">${v == null ? '?' : v}</i>`; };
    const zone = (tm, z, list, slots, lab) => `<div class="tn-zone ${z}${list.length ? ' has' : ''}" data-zone="${z}" data-k="${esc(tm.id)}"><em>${lab}</em><div class="zg">${list.map(m => `<span class="tn-chip in ${m.r === 'cap' || m.r === 'sub' ? m.r : ''}" data-drag="${esc(m.k)}" title="${esc(m.n || '?')} · 끌어서 다른 칸·팀으로 옮기거나 명단으로 빼기">${ttMini(m.k)}<span class="nm">${esc(String(m.n || '?').replace(/#[^#]*$/, '') || m.n || '?')}</span>${ptTag(tm, m)}<button class="tn-ib" title="빼기" data-ta="mdel" data-k="${esc(tm.id)}" data-p="${esc(m.k)}">✕</button></span>`).join('')}${'<i class="tn-slot">＋</i>'.repeat(Math.max(0, slots - list.length))}</div></div>`;
    // 🧭 2026-12-04 라인 칸(사장님: 운영 보드에서 이 사람의 라인을 정하는 부분 → 「라인 칸에 끌어 놓기」) = 협곡 대회 팀 카드 = 탑·정글·미드·원딜·서폿 다섯 칸 + 후보 · 팀장 = 이름 옆 왕관 · 앱이 이 라인을 롤 로비 라인 선택에 넣음(v0.1.346)
    const LANE = PC.game === 'sr', POTS = tnPots(t, PC, EV);
    const DN = (() => { let v = ''; try { v = localStorage.getItem('tn-tdv') || ''; } catch (_) {} return v === 'dense' || (v !== 'full' && teams.length >= 9); })();   // 2026-12-08 팀이 많으면 간단히(한 화면에 더 많은 팀)
    const pvTag = m => { if (!ptOn) return ''; const pos = posOf(m), v = PP[m.k] ? TNC.playerPts(PP[m.k], pos, PC, EV[m.k]) : null, lv = LANE && pos && PP[m.k] ? TNC.posLv(PP[m.k], pos) : -1;
      return (lv > 0 ? `<b class="tn-lv l${lv}" title="이 자리 = ${TNC.LV_KO[lv]} 포지션 · ${TNC.posPen(PP[m.k], pos, PC)}점">${['', '부', '경험', '처음'][lv]}</b>` : '') + `<i class="tn-pv${v == null ? ' no' : ''}" title="${v == null ? '참가 접수에서 티어를 넣어 주세요' : '이 자리에서 대회 점수'}">${v == null ? '?' : v}</i>`; };
    const chipL = (tm, m) => `<span class="tn-chip in ${m.r === 'cap' ? 'cap' : ''}" data-drag="${esc(m.k)}" title="${esc(m.n || '?')} · 다른 라인 칸에 끌면 자리 바꾸기 · 명단으로 끌면 빼기">${m.r === 'cap' ? '<i class="tn-cap" title="팀장 · 진영을 고르고 롤 로비를 엶">♛</i>' : `<button class="tn-capb" title="팀장으로" data-ta="mcap" data-k="${esc(tm.id)}" data-p="${esc(m.k)}">♛</button>`}${ttMini(m.k)}<span class="nm">${esc(String(m.n || '?').replace(/#[^#]*$/, '') || m.n || '?')}</span>${pvTag(m)}<button class="tn-ib" title="빼기" data-ta="mdel" data-k="${esc(tm.id)}" data-p="${esc(m.k)}">✕</button></span>`;
    const lanes = tm => { const { L, rest } = tnLaneMap(tm, PP);
      return TNC.POS.map(p => `<div class="tn-zone lane${L[p] ? ' full' : ''}" data-zone="lane" data-pos="${p}" data-k="${esc(tm.id)}"><em>${TNC.POS_KO[p]}</em><div class="zl">${L[p] ? chipL(tm, L[p]) : '<i class="tn-slot">＋</i>'}</div></div>`).join('')
        + (rest.length ? `<div class="tn-zone main lane-no" data-zone="main" data-k="${esc(tm.id)}"><em title="라인을 안 정한 선수 · 라인 칸으로 끌어 주세요">미정</em><div class="zg">${rest.map(m => chipL(tm, m)).join('')}</div></div>` : ''); };
    let mvw = '';
    if (LANE && ptOn) {   // 🧭 2026-12-12 포지션 바꾼 선수(주 포지션이 아닌 자리) · 수급표
      const mv = []; for (const tm of teams) for (const [k2, m] of Object.entries(tm.mem || {})) { if (!m || m.r === 'sub' || !PP[k2]) continue; const pos = posOf(Object.assign({ k: k2 }, m)), lv = pos ? TNC.posLv(PP[k2], pos) : -1; if (lv > 0) mv.push({ n: tnPN(k2, PP[k2]), tm: tm.name, pos, lv, pen: TNC.posPen(PP[k2], pos, PC) }); }
      mv.sort((a, b) => b.lv - a.lv);
      mvw = `<div class="tn-mvw">${tnSupplyHtml(t, PC, teams.length)}${mv.length ? `<div class="tn-mv"><b>포지션 바꾼 선수 ${mv.length}명</b><span class="mute">본인에게 괜찮은지 확인해 주세요 · 점수는 그 자리 기준으로 이미 계산됨</span><div>${mv.map(x => `<span class="l${x.lv}">${esc(x.n)} <small>${esc(x.tm)} · ${TNC.POS_KO[x.pos]} ${TNC.LV_KO[x.lv]} ${x.pen}</small></span>`).join('')}</div></div>` : ''}</div>`;
    }
    h += `<div class="sec"><div class="tn-reg"><div class="tn-pool" data-zone="pool"><div class="ph"><b>선수 명단</b><small id="tn-pn"></small></div><input id="tn-q" class="in" placeholder="이름 검색" value="${esc(TNQ)}" autocomplete="off"><ul class="tn-how"><li><b>끌어서</b> 팀 칸에 놓기</li><li><b>눌러서</b> 고른 뒤 칸 누르기</li><li>팀에서 빼기 = <b>여기로</b> 끌기</li></ul><p class="tn-help">${COMM ? (S.gate && S.gate.on ? '이 서버 승인 회원' : '이 서버에 가입했거나 이 서버에서 내전을 한 사람 · 이름으로 찾으면 모든 계정') : '최근 30일 앱을 켠 사람'}이 보입니다</p><div class="tn-pf" id="tn-pf"></div><p class="tn-legend"><span><i class="dot"></i>초록 점 = 지금 앱을 켜 둔 사람</span><span><i class="pvx">정글 58</i>= 참가자(주 포지션 · 대회 점수)</span></p><div class="tn-plist" id="tn-plist"></div></div>`
      + `<div><div class="tn-sum"><span class="tn-onl" id="tn-onl"></span>준비된 팀 <b>${teams.filter(x => TNC.rosterCount(x).main >= TNC.MAIN_MAX).length}</b> / ${teams.length}${ptOn && teams.length > 1 ? (() => { const full = teams.every(x => TNC.rosterCount(x).main >= TNC.MAIN_MAX); if (!full) return '<em class="tn-gap">팀 간 점수 차이는 모든 팀이 5명이 차면 나옵니다</em>'; const TP = teams.map(x => TNC.teamPts(x, t, EV)), okT = TP.filter(x => !x.unknown.length), unk = TP.reduce((a2, x) => a2 + x.unknown.length, 0), S2 = okT.map(x => x.sum), d = S2.length > 1 ? Math.round((Math.max(...S2) - Math.min(...S2)) * 10) / 10 : null;   // 2026-12-08 점수 모르는 선수가 있는 팀은 합계가 비어 차이가 100점씩 나 보였음 → 그 팀은 빼고 셈
          return (d == null ? '' : `<em class="tn-gap${d > 8 ? ' warn' : ''}">팀 간 점수 차이 <b>${d}</b>점</em>`) + (unk ? `<em class="tn-gap unk" title="티어를 안 넣은 선수는 점수가 없습니다 · 그 선수가 있는 팀은 점수 차이 계산에서 뺐습니다">점수 모르는 선수 <b>${unk}</b>명(${TP.length - okT.length}팀)은 빼고 셈 <button class="btn sm" data-tv="pts">티어 넣기</button></em>` : ''); })() : ''}<span>${ptOn ? '' : '선수 5명이 차면 준비 완료 · 팀 문장을 누르면 색'}</span><button class="btn sm${t.cs && t.cs.on && t.cs.st === 'open' ? ' gold' : ''}${tnHowHas(t, 'cs') || (t.cs && t.cs.on) ? '' : ' hide'}" data-tv="cs" title="팀장 각오를 받고 참가자가 앱에서 「우승할 팀장」을 고름 · 표 적은 팀장부터 지명 · 방송 도우미가 OBS에 띄움">팀장 출사표${t.cs && t.cs.on ? (t.cs.st === 'rev' ? ' · 공개' : t.cs.st === 'shut' ? ' · 마감' : ' · 투표 중') : ''}</button><button class="btn sm${t.pd && t.pd.on && !t.pd.end ? ' gold' : tnHow(t) === 'pd' || tnHow(t) === 'cs' && t.cs && t.cs.st === 'rev' ? ' gold' : ''}${tnHowHas(t, 'pd') || (t.pd && t.pd.on) ? '' : ' hide'}" data-tv="pd" title="팀장이 차례대로 선수를 고르는 방식(멸망전) · 운영진이 누르면 방송 도우미가 OBS에 띄움">팀장 지명${t.pd && t.pd.on ? (t.pd.end ? ' · 끝남' : ' · 진행 중') : ''}</button>${ptOn && teams.length > 1 ? `<button class="btn sm gold" data-ta="auto" title="참가자를 점수가 고르게 · 포지션이 겹치지 않게 빈자리에 넣어 봅니다(미리 보기 → 적용)">자동 배치</button>` : ''}<span class="op-seg" title="팀이 9개 이상이면 처음엔 간단히 보입니다 · 간단히 = 한 화면에 더 많은 팀"><button class="${DN ? '' : 'on'}" data-tdv="full">자세히</button><button class="${DN ? 'on' : ''}" data-tdv="dense">간단히</button></span></div>${tnAutoHtml(t)}${mvw}<div class="tn-grid${DN ? ' dense' : ''}">` + teams.map((tm, i) => { const c = TNC.rosterCount(tm), mem = Object.entries(tm.mem || {}).map(([k, m]) => Object.assign({ k }, m));
        const cap = mem.filter(m => m.r === 'cap'), main = mem.filter(m => !m.r), sub = mem.filter(m => m.r === 'sub');
        const hue = tnHue(t, tm.id);   // 🗑️ 2026-12-02 팀 로고 뺌(사장님) = 꾸미기 = 팀 색만
        const stx = `<div class="tn-st"><span class="tn-pips" title="선수 ${c.main}/${TNC.MAIN_MAX} · 후보 ${c.sub}/${TNC.SUB_MAX}">${Array.from({ length: TNC.MAIN_MAX }, (_, j) => `<i class="${j < c.main ? 'on' : ''}"></i>`).join('')}<u></u>${Array.from({ length: TNC.SUB_MAX }, (_, j) => `<i class="s${j < c.sub ? ' on' : ''}"></i>`).join('')}</span><span class="cnt">선수 ${c.main}/${TNC.MAIN_MAX} · 후보 ${c.sub}/${TNC.SUB_MAX}</span>${c.main >= TNC.MAIN_MAX ? '<span class="tag ok">준비 완료</span>' : `<span class="need">선수 ${TNC.MAIN_MAX - c.main}명 더</span>`}</div>`;
        return `<div class="tn-team${c.main >= TNC.MAIN_MAX ? ' ready' : ''}${ptOn ? ' pt' : ''}"><div class="top"><span class="sd">${i + 1}</span><button class="tn-emb${TLOOK === tm.id ? ' open' : ''}" style="--h:${hue}" title="팀 색 고르기" data-ta="look" data-k="${esc(tm.id)}">${esc(String(tm.tag || tm.name || '?').slice(0, tm.tag ? 3 : 1))}</button><b title="${esc(tm.name)}${tm.tag ? ' · ' + esc(tm.tag) : ''}">${esc(tm.name)}</b><span class="dn-cnt${c.main >= TNC.MAIN_MAX ? ' ok' : ''}" title="선수 ${c.main}/${TNC.MAIN_MAX} · 후보 ${c.sub}/${TNC.SUB_MAX}">${c.main}/${TNC.MAIN_MAX}${c.sub ? ' +' + c.sub : ''}</span><button class="tn-ib" title="이름·태그 바꾸기" data-ta="trename" data-k="${esc(tm.id)}">✎</button><button class="tn-ib" title="${hasM ? '대진이 있으면 팀을 지울 수 없습니다 · 먼저 대진을 지우세요' : '팀 지우기'}" data-ta="tdel" data-k="${esc(tm.id)}"${hasM ? ' disabled' : ''}>🗑</button></div>`
          + stx + (ptOn ? tnTeamPtsHtml(tm, t, EV, PC) : '') + tnTraitsHtml(tm, t, PC, EV, POTS) + (TLOOK === tm.id ? `<div class="tn-look"><div class="lr"><span class="lb">팀 색</span>${TN_HUES.map(h2 => `<button class="sw${h2 === hue ? ' on' : ''}" style="--h:${h2}" title="이 색으로" data-ta="thue" data-k="${esc(tm.id)}" data-v="${h2}"></button>`).join('')}<span class="sp"></span><button class="btn sm" data-ta="look" data-k="${esc(tm.id)}">닫기</button></div></div>` : '')
          + (LANE ? lanes(tm) : zone(tm, 'cap', cap, 1, '팀장') + zone(tm, 'main', main, TNC.MAIN_MAX - Math.max(1, cap.length), '선수')) + zone(tm, 'sub', sub, TNC.SUB_MAX, '후보') + `</div>`; }).join('')
      + `<div class="tn-team new"><div class="row"><input id="tn-tname" class="in" maxlength="12" placeholder="새 팀 이름(12자)" style="flex:1"><input id="tn-ttag" class="in" maxlength="4" placeholder="태그" style="width:70px"><button class="btn gold" data-ta="tadd"${hasM ? ' disabled' : ''}>팀 추가</button></div><span class="mute" style="font-size:12.5px">${hasM ? '대진이 있으면 팀을 더하거나 지울 수 없습니다(선수 바꾸기는 언제든) · 대진을 지우면 다시 됩니다' : '선수 5명(팀장 포함) + 후보 2명까지 · 기록 공개에 동의한 계정만 · 대회 경기에는 등록 선수만 나갑니다'}</span></div>`
      + `</div></div></div></div>`;
  } else if (view === 'pts') {   // ⚖️ 2026-12-02 참가 접수
    h += tnPtsHtml(t, PC, EV);
  } else if (!hasM && IH) {
    h += '<div class="sec card"><div class="empty">아직 짠 판이 없습니다 · 「2 판 짜기」에서 첫 판을 짜 주세요</div></div>';
  } else if (!hasM) {   // ③-가 대진 짜기 = 왼쪽 시드 순서 · 오른쪽 미리 보기
    if (teams.length < 2) h += '<div class="sec card"><div class="empty">팀을 2개 이상 등록하면 대진을 짤 수 있습니다</div></div>';
    else { const ids = teams.map(x => x.id), PM = t.fmt === 'rr' ? TNC.makeRR(ids, t.bo || 1) : TNC.makeSE(ids, t.bo || 1, t.boF || 0), PR = TNC.resolve(Object.assign({}, t, { matches: PM, res: {} }));
      h += `<div class="sec card"><div class="tn-two"><div><p class="tn-sub">시드 순서</p>${teams.map((tm, i) => `<div class="tn-seed"><i>${i + 1}</i><b>${esc(tm.name)}</b><button class="btn sm" data-ta="sup" data-k="${esc(tm.id)}"${i ? '' : ' disabled'}>▲</button><button class="btn sm" data-ta="sdn" data-k="${esc(tm.id)}"${i < teams.length - 1 ? '' : ' disabled'}>▼</button></div>`).join('')}
        <div class="row" style="margin-top:12px"><button class="btn" data-ta="shuf">무작위로 섞기</button><button class="btn gold" data-ta="gen">이대로 대진 만들기</button></div>
        <p class="tn-help">시드는 무작위나 손으로만 정합니다(라이엇 규정: 점수·랭크로 시드 금지)${t.fmt === 'se' ? ' · 1번 시드가 꼴찌 시드와 만나고, 팀 수가 안 맞으면 위 시드가 부전승' : ''}</p></div>
        <div><p class="tn-sub">미리 보기</p>${t.fmt === 'rr' ? PR.byRound.map(rd => `<p class="tn-sub" style="color:var(--ink-3);margin-top:10px">${esc(rd.name)}</p><div class="tn-rows">${rd.matches.map(m => `<div class="tn-row" style="cursor:default"><b>${esc(m.ta.name)}</b><em>vs</em><b>${esc(m.tb.name)}</b></div>`).join('')}</div>`).join('') : tnBracket(t, PR, true)}</div></div></div>`; }
  } else {   // ③-나 진행 = 대진표 그림(또는 풀리그 순위·경기 줄) + 고른 경기 상세
    const left = IH ? tnIhLeft(t, R) : t.fmt === 'rr'
      ? `<div class="tw"><table><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>판 득실</th></tr></thead><tbody>${R.standings.map(p2 => `<tr><td>${p2.rank}</td><td>${esc(p2.name)}</td><td>${p2.w}</td><td>${p2.l}</td><td>${p2.gw}-${p2.gl}</td></tr>`).join('')}</tbody></table></div>`
        + R.byRound.map(rd => `<p class="tn-sub" style="margin-top:14px">${esc(rd.name)}</p><div class="tn-rows">${rd.matches.map(m => { const c = x => m.win ? (m.win === x.id ? 'win' : 'lose') : ''; return `<div class="tn-row${TMSEL === m.id ? ' sel' : ''}" data-bm="${esc(m.id)}"><b class="${c(m.ta)}">${esc(m.ta.name)}</b><em>${m.games.length || m.state === 'done' ? m.sa + ' : ' + m.sb : 'vs'}</em><b class="${c(m.tb)}">${esc(m.tb.name)}</b></div>`; }).join('')}</div>`).join('')
      : tnBracket(t, R, false);
    if (t.st === 'live') h += tnOpsHtml(t, R, resN);   // 🏟️ 2026-12-06 운영 화면(경기 카드 | 고른 경기 조작 · 아래 대진표)
    else h += (wz ? `<div class="sec card tn-go"><div><b>${IH ? '판이 짜였습니다' : '대진이 만들어졌습니다'}</b> · ${nM}경기 · ${esc(tnFmtTx(t, true))}<small>맞으면 바로 시작 전 확인으로 넘어가 시작합니다</small></div><button class="btn gold" data-tv="start">시작 전 확인 →</button></div>` : '') + `<div class="sec card"><div class="sec-h"><h2>${t.fmt === 'se' ? '대진표' : '경기'}</h2><span class="en">${t.fmt === 'se' ? 'BRACKET' : 'MATCHES'}</span><span class="sp">경기를 누르면 오른쪽에 판 기록 · 승자 정하기 · 경기 방</span></div><div class="tn-view"><div>${left}</div>${tnMatchDetail(t, R)}</div>`
      + `<div class="tn-foot">${IH ? '<button class="btn sm red" data-ta="ihdel">마지막 판 지우기</button>' : '<button class="btn sm red" data-ta="mclr">대진 지우고 다시 짜기</button>'}<span>${resN ? '⚠️ 기록된 결과 ' + resN + '판도 대회에서 빠집니다(경기 기록 자체는 남음)' : '아직 기록된 판이 없습니다'} · 결과는 방장 앱이 자동으로 넣습니다</span></div></div>`;
  }
  if (wz) h = h.slice(0, hw) + `<div class="wz-work${view === 'teams' ? ' fit' : view === 'pts' ? ' pfit' : ''}">` + h.slice(hw) + '</div>' + tnWzBar(t, view === 'pd' || view === 'cs' ? 'teams' : view, WZ, { teams, hasM, nPts, IH });
  { const pk = $('tn-pick'), home = document.querySelector('.tn-pick'); if (pk && home && box.contains(pk)) home.appendChild(pk); }   // 다시 그리기 전에 「대회 목록」 버튼을 제자리로(지워지지 않게)
  // 🧾 2026-12-18 사장님: 「라이엇 정보 받기 = 한 명 받을 때마다 위로 스크롤이 바뀜」 = 단계 화면(.wz-work)·표·회원 목록이 새로 만들어져 스크롤 0 → 같은 대회·같은 화면이면 스크롤 그대로
  const SCR = ['.wz-work', '.op-side', '.tn-ptw', '.tn-mlist', '.tn-pool', '.tn-pside'], keyV = TSEL + '|' + view, keep = box.dataset.v === keyV;
  const scr = keep ? SCR.map(q => { const e = box.querySelector(q); return e ? [e.scrollTop, e.scrollLeft] : null; }) : [];
  box.innerHTML = h; box.dataset.v = keyV;
  { const slot = box.querySelector('.tn-pk-slot'), pk = $('tn-pick'); if (slot && pk) slot.appendChild(pk); }
  { const sec = box.closest('section'); if (sec) { sec.classList.toggle('wz', wz); if (wz) { const y = sec.getBoundingClientRect().top + window.scrollY; sec.style.setProperty('--wzTop', Math.round(y) + 'px'); } } wzFit(); }
  if (keep) SCR.forEach((q, i) => { const e = box.querySelector(q), v = scr[i]; if (e && v && (v[0] || v[1])) { e.scrollTop = v[0]; e.scrollLeft = v[1]; } });
  box.querySelectorAll('[data-wz]').forEach(b => b.onclick = () => { const i = WZ.indexOf(view === 'pd' || view === 'cs' ? 'teams' : view), go = b.dataset.wz === 'prev' ? WZ[Math.max(0, i - 1)] : WZ[Math.min(WZ.length - 1, i + 1)];
    if (b.dataset.wz === 'next' && !tnWzOk(t, go, { teams, hasM, nPts, IH })) return;
    TVIEW = go; renderTourDetail(); try { window.scrollTo(0, 0); } catch (_) {} });
  box.querySelectorAll('[data-tv]').forEach(b => b.onclick = () => { TVIEW = b.dataset.tv; renderTourDetail(); });
  box.querySelectorAll('[data-bm]').forEach(b => b.onclick = e => { if (e.target.closest('label,input,select')) return; TMSEL = b.dataset.bm; renderTourDetail(); });
  box.querySelectorAll('[data-ta]').forEach(b => b.onclick = e => { e.stopPropagation(); tnAct(b); });
  box.querySelectorAll('[data-tdv]').forEach(b => b.onclick = () => { try { localStorage.setItem('tn-tdv', b.dataset.tdv); } catch (_) {} renderTourDetail(); });
  box.querySelectorAll('[data-opv]').forEach(b => b.onclick = () => { try { localStorage.setItem('tn-opv', b.dataset.opv); } catch (_) {} renderTourDetail(); });
  box.querySelectorAll('[data-pk]').forEach(el => el.onclick = e => { e.stopPropagation(); openPerson(el.dataset.pk); });   // 출석 줄 = 사람 카드
  box.querySelectorAll('details.tn-adv').forEach(d => { d.open = !!TADV; d.ontoggle = () => { TADV = d.open; }; });
  box.querySelectorAll('details.tn-cset').forEach(d => { d.ontoggle = () => { TCSET = d.open; }; });   // 다시 그려도 펼친 채로
  box.querySelectorAll('select[data-tw]').forEach(sel => sel.onchange = () => { const mid = sel.dataset.tw, v = sel.value || null, nm = v ? (t.teams[v] || {}).name : '자동';
    if (!confirm(`이 경기 승자를 「${nm}」(으)로 정할까요?`)) { renderTourDetail(); return; }
    tnDo(async () => { await api('PUT', tnP(TSEL, `matches/${mid}/win`), v); await logIt({ act: 'twin', target: TSEL, name: t.name, reason: `${mid} → ${nm}`.slice(0, 200) }); }, '승자를 정했습니다'); });
  { const hs = box.querySelector('select[data-thall]'); if (hs) hs.onchange = () => { _tnHallSel = hs.value; }; }
  { const gs = box.querySelector('select[data-tgame]'); if (gs) gs.onchange = () => { const v = gs.value === 'aram' ? 'aram' : 'sr';   // 🗺️ 대회 게임
    tnDo(async () => { await api('PATCH', tnP(TSEL, 'pcfg'), { game: v }); for (const id of Object.keys(S.tmr || {})) await api('PATCH', `${CT}/rooms/${id}/lobby`, v === 'sr' ? { game: 'sr', srPick: 3130 } : { game: null, srPick: null }).catch(() => {}); await logIt({ act: 'tgame', target: TSEL, name: t.name, reason: v }); }, v === 'sr' ? '게임 = 협곡 · 토너먼트 교차 선택 · 열린 경기 방에도 맞췄습니다' : '게임 = 아수라장 · 열린 경기 방에도 맞췄습니다'); }; }
  { const as = box.querySelector('select[data-tasec]'); if (as) as.onchange = () => { const v = Math.max(0, Math.min(1800, Math.round(Number(as.value) || 0)));   // ⏱️ v0.1.413 자동 게임 시작 시간(초 · 0 = 끔)
    tnDo(async () => { await api('PUT', tnP(TSEL, 'asec'), v); await logIt({ act: 'tasec', target: TSEL, name: t.name, reason: v ? v + '초' : '끔' }); }, v ? `자동 게임 시작 = 모두 자리에 앉고 ${v % 60 ? v + '초' : v / 60 + '분'} 뒤 · 앱은 2분 안에 반영` : '자동 게임 시작을 껐습니다 · 방장이 롤에서 직접 시작합니다'); }; }
  { const sd = box.querySelector('select[data-tspd]'); if (sd) sd.onchange = () => { const v = sd.value === '1' ? 1 : null; tnDo(() => api('PUT', tnP(TSEL, 'spd'), v), v ? '관전 지연 = 켬 · 롤 관전 지연' : '관전 지연 = 끔 · 실시간'); }; }
  { const hw = box.querySelector('select[data-thow]'); if (hw) hw.onchange = () => { const v = TN_HOW[hw.value] ? hw.value : null; tnDo(() => api('PUT', tnP(TSEL, 'how'), v), v ? `팀 짜는 방법 = ${TN_HOW[v]}` : '팀 짜는 방법을 비웠습니다 · 버튼이 모두 보입니다'); }; }
  { const fl = box.querySelector('select[data-tfl]'); if (fl) fl.onchange = () => { const v = fl.value || null; tnDo(async () => { await api('PUT', tnP(TSEL, 'fearless'), v); await logIt({ act: 'tfl', target: TSEL, name: t.name, reason: v || '끔' }); }, v ? `피어리스 ${v === 'hard' ? '하드' : '소프트'}로 바꿨습니다 · 앱은 다음 챔피언 선택부터` : '피어리스를 껐습니다'); }; }   // 🏟️ 피어리스
  box.querySelectorAll('select[data-tmhost]').forEach(sel => sel.onchange = () => { const mid = sel.dataset.tmhost, v = sel.value || null;
    tnDo(async () => { await api('PATCH', `${CT}/rooms/${tmRid(TSEL, mid)}/lobby`, { thost: v }); _tmLoadAt = 0; }, v ? '방장을 정했습니다 · 그 사람이 방에 있으면 바로 넘어갑니다' : '방장 = 자동(1팀 팀장)'); });
  { const so = $('tn-stopen'); if (so) so.onchange = () => { try { localStorage.setItem('tn-stopen', so.checked ? '1' : '0'); } catch (_) {} }; }
  { const au = $('tm-auto'); if (au) au.onchange = () => { try { localStorage.setItem(tmAutoKey(), au.checked ? '1' : '0'); } catch (_) {} if (au.checked) { toast('이 화면이 열려 있는 동안 두 팀이 정해진 경기 방을 자동으로 엽니다'); _tmLoadAt = 0; tmLoad(true); } renderTourDetail(); }; }
  if (t.st === 'live' && hasM && (view === 'matches' || view === 'chk' || view === 'fin')) { if (!_tmTimer) _tmTimer = setInterval(() => { if (document.hidden) return; if (!$('tn-detail') || !TSEL || !S.tn[TSEL] || S.tn[TSEL].st !== 'live') { clearInterval(_tmTimer); _tmTimer = null; return; } tmLoad(false); }, 10000); tmLoad(false); }
  if (view === 'teams') tnRegInit(box, t);
  if (view === 'pts') tnPtsInit(box, t);
  if (view === 'ih') tnIhInit(box, t);
  if (view === 'pd') tnPdInit(box, t);
  if (view === 'cs') tnCsInit(box, t);
  box.querySelectorAll('.tn-add').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { const b = box.querySelector(`[data-ta="madd"][data-k="${CSS.escape(i.dataset.k)}"]`); if (b) b.click(); } });
}
// 🗳️ 2026-12-11 팀장 출사표(사장님: 「팀장이 팀을 꾸렸을 때 얼만큼 이길 것 같은지 투표 · 방송할 부분 · 팀장들의 각오와 롤 정보 · 나머지 팀원들이 고름 · 낮은 순대로 선발권」)
//   대회 칸 cs(tourney.js csState 머리 주석) · 운영진 = 각오 받기 → 열기(투표 중) → 마감 → 공개 · 참가자(팀장 뺌) = 앱 대회 탭에서 한 명 고름(서버 규칙 = 본인 칸 · 투표 중일 때만)
//   표 적은 팀장부터 지명 · 동점 = 대회 점수 낮은 팀장 먼저 · 「이 순서로 지명 준비」 = 팀장 지명 준비 화면 순서에 넣음
let CSX = { msg: {} }, _csTimer = null, _csSig = '';
const csTie = (t, PC, EV) => (k, id) => { const p = (t.pts || {})[k]; if (!p) return null; const m = (((t.teams || {})[id] || {}).mem || {})[k] || {}; return TNC.playerPts(p, PC.game === 'sr' ? (m.pos || p.p1) : null, PC, (EV || {})[k]); };
const csTierTx = (tr, d) => tr ? (TNC.TIER_KO[tr] || tr) + (d && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tr) ? ' ' + (['I', 'II', 'III', 'IV'][Number(d) - 1] || '') : '') : '';
function csOrd(t, capT) {   // 공개된 출사표 순서(지금 팀장 있는 팀과 같을 때만)
  if (!t || !t.cs || t.cs.st !== 'rev') return null; const PC = TNC.ptCfg(t), C = TNC.csState(t, csTie(t, PC, tnEvs(t) || {})); if (!C) return null;
  const ids = (capT || pdTeamsOf(t)).map(x => x.id); return C.ord.length === ids.length && ids.every(id => C.ord.includes(id)) ? C.ord.slice() : null;
}
function csCapsNow(t) { const tms = {}, caps = {}; for (const tm of pdTeamsOf(t)) { const c = pdCap(tm); if (c) { tms[tm.id] = 1; caps[c.k] = tm.id; } } return { tms, caps }; }
function tnCsHtml(t, PC, EV) {
  const cs = t.cs && t.cs.on ? t.cs : null, capT = pdTeamsOf(t), PP = t.pts || {}, sr = PC.game === 'sr', C = cs ? TNC.csState(t, csTie(t, PC, EV)) : null;
  const emb = tm => `<span class="tn-emb pd-emb" style="--h:${tnHue(t, tm.id)}">${esc(String(tm.tag || tm.name || '?').slice(0, tm.tag ? 3 : 1))}</span>`;
  const info = (k, pos) => { const p = PP[k]; if (!p) return '<span class="mute">참가자 명단에 없음 · 티어 안 보임</span>'; const cur = csTierTx(p.t, p.d), hi = csTierTx(p.ht, p.hd);
    return [cur ? '현재 ' + esc(cur) : '티어 없음', hi && hi !== cur ? '최고 ' + esc(hi) : '', sr ? [pos || p.p1, p.p2].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).map(x => TNC.POS_KO[x] || x).join(' · ') : ''].filter(Boolean).join(' · '); };
  const head = `<div class="sec card pd-hd"><div><span class="en">CAPTAIN VOTE</span><h2>팀장 출사표</h2><p class="tn-help">팀장마다 각오 한 줄을 받고, 팀장이 아닌 참가자가 앱 「대회」 탭에서 <b>우승할 것 같은 팀장</b> 한 명을 고릅니다 · 표가 적은 팀장부터 선수를 먼저 지명합니다(동점 = 마감 뒤 「동률 추첨」 · 추첨 전이면 대회 점수 낮은 팀장 먼저) · 방송 도우미 「팀장 출사표」 화면(OBS)에 나옵니다</p></div><button class="btn sm" data-tv="teams">← 팀 구성</button><button class="btn sm" data-tv="pd">팀장 지명 →</button></div>`;
  const voters = Object.keys(PP).filter(k => !capT.some(tm => (pdCap(tm) || {}).k === k)).length;
  if (!cs) {   // ── 준비 = 각오 받기
    const warn = [];
    if (capT.length < 2) warn.push(`팀장이 있는 팀이 ${capT.length}개입니다 · 팀 구성에서 팀을 만들고 팀장(♛)을 정해 주세요`);
    if (!voters) warn.push('투표할 참가자가 없습니다 · 「참가 접수」에서 참가자를 먼저 넣어 주세요(투표 = 참가자 중 팀장이 아닌 사람)');
    const noP = capT.filter(tm => !PP[(pdCap(tm) || {}).k]); if (noP.length) warn.push(`참가자 명단에 없는 팀장 ${noP.length}명(${noP.slice(0, 3).map(tm => pdNm((pdCap(tm) || {}).n)).join(', ')}) · 티어·포지션이 화면에 안 나옵니다`);
    const rows = capT.map(tm => { const c = pdCap(tm), v = CSX.msg[tm.id] != null ? CSX.msg[tm.id] : '';
      return `<div class="cs-row"><div class="cs-who">${emb(tm)}<div><b>${esc(tm.name)}</b><small>팀장 ${pdNm(c && c.n)} · ${info(c && c.k, c && c.pos)}</small></div></div><input class="in" data-csm="${esc(tm.id)}" maxlength="40" placeholder="각오 한 줄(40자 · 비워도 됨)" value="${esc(v)}" autocomplete="off"></div>`; }).join('');
    return head + `<div class="sec card"><p class="tn-sub">팀장 각오 <small>팀장에게 듣고 적어 주세요 · 열린 뒤에도 고칠 수 있음</small></p>${rows || '<div class="empty">팀장이 있는 팀이 없습니다</div>'}`
      + (warn.length ? `<ul class="pd-warn">${warn.map(w => `<li>${w}</li>`).join('')}</ul>` : '')
      + `<div class="pd-go"><span>팀장 ${capT.length}명 · 투표할 사람 ${voters}명</span><button class="btn gold" data-cs="open"${capT.length < 2 || !voters ? ' disabled' : ''}>출사표 열기 · 투표 시작</button></div></div>`;
  }
  // ── 열림
  const now = csCapsNow(t), off = Object.keys(now.tms).length !== Object.keys(cs.tms || {}).length || Object.entries(now.caps).some(([k, id]) => (cs.caps || {})[k] !== id);
  const st = C.st, stTx = st === 'rev' ? '결과 공개' : st === 'shut' ? '투표 마감' : '투표 중', max = Math.max(1, ...C.caps.map(c => c.votes));
  const byRank = C.caps.slice().sort((a, b) => a.rank - b.rank);
  const rows = byRank.map(c => { const tm = Object.assign({ id: c.tm }, (t.teams || {})[c.tm] || {}), m = c.k ? ((tm.mem || {})[c.k] || {}) : {};
    return `<div class="cs-row on"><i class="cs-rk" title="지명 순서">${c.rank}</i><div class="cs-who">${emb(tm)}<div><b>${esc(tm.name || '?')}</b><small>팀장 ${pdNm(c.n)} · ${info(c.k, m.pos)}</small></div></div>`
      + `<input class="in" data-csm2="${esc(c.tm)}" maxlength="40" placeholder="각오 한 줄" value="${esc(c.msg)}" autocomplete="off">`
      + `<div class="cs-bar"><span style="width:${Math.round(c.votes / max * 100)}%"></span><b>${c.votes}</b><small>표</small></div></div>`; }).join('');
  const notYet = Object.keys(PP).filter(k => !(cs.caps || {})[k] && !(cs.v || {})[k]).map(k => ((S.accounts || {})[k] || {}).name || PP[k].n || '?');
  const ctl = (st === 'open' ? '<button class="btn gold" data-cs="shut">투표 마감</button>' : '')
    + (st === 'shut' ? '<button class="btn sm" data-cs="reopen">다시 열기</button><button class="btn gold" data-cs="rev">결과 공개</button>' : '')
    + (st === 'rev' ? '<button class="btn sm" data-cs="unrev">공개 되돌리기</button><button class="btn gold" data-cs="topd">이 순서로 지명 준비 →</button>' : '')
    + '<button class="btn sm red" data-cs="reset">출사표 지우기</button>';
  return head + `<div class="sec card cs-now ${st}"><div class="cs-st"><span class="en">${st === 'rev' ? 'REVEALED' : st === 'shut' ? 'CLOSED' : 'LIVE'}</span><b>${stTx}</b><small>투표 ${C.voted} / ${C.voters}명${C.voters ? ` · ${Math.round(C.voted / C.voters * 100)}%` : ''}${st === 'rev' ? '' : ' · 표 수는 운영진만 봅니다(앱·방송은 공개 전까지 숨김)'}</small></div><div class="pd-ctl">${ctl}</div></div>`
    + (off ? `<ul class="pd-warn"><li>출사표를 연 뒤 팀장이 바뀌었습니다 · 「팀장 다시 맞추기」를 누르면 지금 팀장으로 맞춥니다(빠진 팀에 넣은 표는 안 셈) <button class="btn sm" data-cs="sync">팀장 다시 맞추기</button></li></ul>` : '')
    + (st !== 'open' && C.ties.length ? (() => { const nm = id => esc(((t.teams || {})[id] || {}).name || '?'), g = C.ties.map(x => `<b>${x.map(nm).join(C.lotDone ? ' → ' : ' · ')}</b> <small>(표 ${C.caps.find(c => c.tm === x[0]).votes}개)</small>`).join(' / ');
        return `<ul class="pd-warn cs-lot"><li>${C.lotDone ? `동률 추첨 결과 = ${g} · 앞 팀부터 지명` : `표가 같은 팀이 있습니다 = ${g} · 추첨 전이라 지금은 대회 점수 낮은 팀장 먼저`} ${t.pd && t.pd.on ? '<small>(지명이 시작돼 추첨을 바꾸지 않습니다)</small>' : `<button class="btn sm${C.lotDone ? '' : ' gold'}" data-cs="lot">${C.lotDone ? '다시 추첨' : '동률 추첨'}</button>${C.lotDone ? '<button class="btn sm" data-cs="unlot">추첨 지우기</button>' : ''}`}</li></ul>`; })() : '')
    + `<div class="sec card"><p class="tn-sub">${st === 'rev' ? '지명 순서 = 표가 적은 팀장부터' : '지금 표대로면 지명 순서'} <small>각오는 고치면 바로 앱·방송에 반영</small></p>${rows}</div>`
    + `<div class="sec card"><p class="tn-sub">아직 안 고른 참가자 <small>${notYet.length}명</small></p><div class="cs-yet">${notYet.length ? notYet.slice(0, 80).map(n => `<span>${pdNm(n)}</span>`).join('') + (notYet.length > 80 ? '<span>…</span>' : '') : '<span class="mute">모두 골랐습니다</span>'}</div></div>`;
}
async function csAct(t, a) {
  const now = Date.now(), cs = t.cs;
  if (a === 'open') {
    const N = csCapsNow(t); if (Object.keys(N.tms).length < 2) return toast('팀장이 있는 팀이 2개 이상 있어야 합니다', true);
    const msg = {}; for (const id of Object.keys(N.tms)) { const v = String(CSX.msg[id] || '').trim().slice(0, 40); if (v) msg[id] = v; }
    return tnDo(async () => { await api('PUT', tnP(TSEL, 'cs'), Object.assign({ on: now, st: 'open', at: now, by: ME.name }, N, Object.keys(msg).length ? { msg } : {})); CSX.msg = {};
      await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: `출사표 엶 · 팀장 ${Object.keys(N.tms).length}명` }); }, '출사표를 열었습니다 · 참가자는 앱 「대회」 탭에서 고릅니다');
  }
  if (!cs || !cs.on) return;
  if (a === 'shut') return tnDo(async () => { await api('PATCH', tnP(TSEL, 'cs'), { st: 'shut', end: now }); await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: '투표 마감' }); }, '투표를 마감했습니다 · 「결과 공개」를 누르면 앱·방송에 순위가 나옵니다');
  if (a === 'reopen') return tnDo(() => api('PATCH', tnP(TSEL, 'cs'), { st: 'open', end: null, lot: null }), cs.lot ? '투표를 다시 열었습니다 · 동률 추첨은 지웠습니다(마감 뒤 다시)' : '투표를 다시 열었습니다');
  if (a === 'lot' || a === 'unlot') {   // 🎲 2026-12-18 동률 추첨 = 같은 표 팀끼리만 섞어 순번(cs.lot) · 개막 방송에서 누르면 출사표 결과·지명 순서에 바로
    if (cs.st === 'open') return toast('투표를 마감한 뒤 추첨합니다', true); if (t.pd && t.pd.on) return toast('이미 지명이 시작됐습니다 · 순서는 지명 기록을 지워야 바뀝니다', true);
    const C = TNC.csState(t, csTie(t, TNC.ptCfg(t), tnEvs(t) || {})); if (!C || !C.ties.length) return toast('표가 같은 팀이 없습니다', true);
    if (a === 'unlot') return tnDo(async () => { await api('PUT', tnP(TSEL, 'cs/lot'), null); await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: '동률 추첨 지움' }); }, '동률 추첨을 지웠습니다');
    const lot = {}, nm = id => ((t.teams || {})[id] || {}).name || '?';
    for (const g of C.ties) { const o = g.slice(); for (let j = o.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [o[j], o[r]] = [o[r], o[j]]; } o.forEach((id, i) => { lot[id] = i + 1; }); }
    const tx = C.ties.map(g => g.slice().sort((a, b) => lot[a] - lot[b]).map(nm).join(' → ')).join(' / ');
    return tnDo(async () => { await api('PUT', tnP(TSEL, 'cs/lot'), lot); await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: `동률 추첨 · ${tx}`.slice(0, 200) }); }, `동률 추첨 = ${tx}`);
  }
  if (a === 'rev') return tnDo(async () => { await api('PATCH', tnP(TSEL, 'cs'), { st: 'rev', rv: now }); const C = TNC.csState(Object.assign({}, t, { cs: Object.assign({}, cs, { st: 'rev' }) }), csTie(t, TNC.ptCfg(t), tnEvs(t) || {}));
    await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: `결과 공개 · ${C ? C.ord.map(id => ((t.teams || {})[id] || {}).name || '?').join(' → ') : ''}`.slice(0, 200) }); }, '결과를 공개했습니다 · 표가 적은 팀장부터 지명');
  if (a === 'unrev') return tnDo(() => api('PATCH', tnP(TSEL, 'cs'), { st: 'shut', rv: null }), '공개를 되돌렸습니다(투표 마감 상태)');
  if (a === 'topd') { const c = csOrd(t, pdTeamsOf(t)); if (!c) return toast('지금 팀장 있는 팀과 출사표 팀이 다릅니다 · 「팀장 다시 맞추기」 뒤 다시 공개해 주세요', true); if (t.pd && t.pd.on) return toast('이미 지명이 시작됐습니다 · 순서는 지명 기록을 지워야 바뀝니다', true);
    PDS.ord = c; TVIEW = 'pd'; renderTourDetail(); return toast('지명 순서를 출사표 순서로 넣었습니다 · 확인하고 「지명 시작」'); }
  if (a === 'sync') { const N = csCapsNow(t); return tnDo(async () => { await api('PATCH', tnP(TSEL, 'cs'), Object.assign({ lot: null }, N)); await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: `팀장 다시 맞춤 · ${Object.keys(N.tms).length}명` }); }, '지금 팀장으로 맞췄습니다'); }
  if (a === 'reset') { if (!confirm(`출사표를 지울까요?\n각오와 표 ${Object.keys(cs.v || {}).length}개가 모두 지워집니다`)) return;
    return tnDo(async () => { await api('PUT', tnP(TSEL, 'cs'), null); await logIt({ act: 'tcs', target: TSEL, name: t.name, reason: '출사표 지움' }); }, '출사표를 지웠습니다'); }
}
function csTick() {   // 3초마다 표가 바뀌었으면 다시 받음(각오 칸에 입력 중이면 기다림)
  const t = TSEL && S.tn && S.tn[TSEL];
  if (TVIEW !== 'cs' || !t || !$('tn-detail')) { clearInterval(_csTimer); _csTimer = null; return; }
  if (document.hidden || !t.cs || !t.cs.on || busyIn('section[data-p="tour"]')) return;
  const _ts = TSEL; api('GET', tnP(TSEL, 'cs')).then(f => { if (_ts !== TSEL || TVIEW !== 'cs') return; const sig = x => JSON.stringify([x && x.st, x && x.v, x && x.msg, x && x.caps, x && x.lot]);
    if (sig(f) !== sig(t.cs) && !busyIn('section[data-p="tour"]')) loadTour(); }).catch(() => {});
}
function tnCsInit(box, t) {
  if (!_csTimer) _csTimer = setInterval(csTick, 3000);
  box.querySelectorAll('[data-cs]').forEach(b => b.onclick = e => { e.stopPropagation(); csAct(t, b.dataset.cs); });
  box.querySelectorAll('[data-csm]').forEach(i => i.oninput = () => { CSX.msg[i.dataset.csm] = i.value; });
  box.querySelectorAll('[data-csm2]').forEach(i => { const save = () => { const id = i.dataset.csm2, v = i.value.trim().slice(0, 40), old = String(((t.cs || {}).msg || {})[id] || ''); if (v === old) return;
      tnDo(() => api('PUT', tnP(TSEL, `cs/msg/${id}`), v || null), '각오를 고쳤습니다'); };
    i.onchange = save; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }; });
}
// 🎯 2026-12-10 팀장 선수 지명(사장님: 「실제 대회 진행할 때 드래프트 진행하는 화면 · OBS」 → 팀장 선수 지명 · 운영진이 이 화면에서 입력 → 방송 도우미가 OBS에 실시간)
//   대회 칸 pd(tourney.js pdState 머리 주석) · 지명 = PATCH 한 번(pd/picks/{n} + pd/at + teams/{팀}/mem/{계정}) · 되돌리기 = 마지막 줄과 그 팀원을 같이 지움
//   차례 시간은 보여 주기만(넘겨도 자동으로 안 뽑음 · 운영진이 팀장 말을 듣고 누름) · 다른 운영진이 같은 대회를 보고 있으면 3초마다 맞춤
let PDS = { ord: null, snake: true, rounds: 4, sec: 60, auto: true, sel: null, q: '', pf: '', oc: false },_pdTimer = null, _pdSig = '', _pdBusy = false;
const pdTeamsOf = t => tnTeams(t).filter(tm => Object.values(tm.mem || {}).some(m => m && m.r === 'cap'));
const pdCap = tm => { const e = Object.entries(tm.mem || {}).find(([, m]) => m && m.r === 'cap'); return e ? Object.assign({ k: e[0] }, e[1]) : null; };
const pdNm = n => esc(String(n || '?').replace(/#[^#]*$/, '') || n || '?');
// 🧩 2026-12-13 팀 플레이 유형(기본 서버 accounts/{계정} tt·bdg · 초대장·앱 테스트로 저장 · ../teamtype.js = window.TT)
//   사장님: 「팀장이 오더를 못 할 수도 있으니 오더 가능한 사람을 고를 수 있게 · 정보를 주기 위함」 → 지명 화면·참가 접수 표에 오더 배지 · 고른 선수 = 팀장 카드
const TT_OL = { oc: '오더 가능 · 메인', sb: '오더 가능 · 서브', fo: '오더는 안 함 · 콜 잘 따름' };
const ttOf = k => { const a = (S.accounts || {})[k], T = window.TT; if (!a || !a.tt || !T || !T.TYPES || !T.TYPES[a.tt]) return null; return { t: a.tt, b: String(a.bdg || '').split(' ').filter(Boolean) }; };
const ttOrd = k => { const r = ttOf(k); return r ? (r.b.find(id => TT_OL[id]) || null) : null; };
const ttCan = k => { const o = ttOrd(k); return o === 'oc' || o === 'sb'; };
const ttMini = k => { const o = ttOrd(k); return o ? `<span class="ttm${o === 'fo' ? ' no' : ''}" title="${TT_OL[o]}">${window.TT.icon(o)}</span>` : ''; };
const ttCard = (k, n) => { const r = ttOf(k); return r ? window.TT.card(r, String(n || '?').replace(/#[^#]*$/, '') || n) : ''; };
const pdClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function pdLeftTx(pd) { const ST = TNC.pdState(pd); if (ST.done) return ''; if (ST.left == null) return ST.paused ? '멈춤' : '시간 없음'; return (ST.paused ? '멈춤 · ' : '') + pdClock(ST.left); }
function pdPool(t, PC, EV) {   // 아직 팀에 없는 참가자(대회 점수 높은 순)
  const PP = t.pts || {}, inTeam = {}; for (const tm of tnTeams(t)) for (const k of Object.keys(tm.mem || {})) inTeam[k] = 1;
  return Object.entries(PP).filter(([k, p]) => p && !inTeam[k] && PKEY.test(k)).map(([k, p]) => ({ k, p, v: TNC.playerPts(p, PC.game === 'sr' ? p.p1 : null, PC, EV[k]), n: tnPN(k, p), pub: tnIsX(k) || ((S.accounts || {})[k] || {}).pub > 0 }))
    .sort((a, b) => (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v) || String(a.n).localeCompare(String(b.n)));
}
// 💰 2026-12-18 점수 상한 = 지명을 실제로 막음(제1회 큐컵 확정안 · 사장님 「진행해줘」)
//   이번 선수를 넣고 이 팀의 남은 차례를 남은 선수 중 가장 낮은 점수로 채워도 상한 안이어야 함(뒤에서 못 채우는 일 막기)
//   점수 모르는 선수 = 막지 않음 · 상한 없음(0) = 늘 됨 · 아무도 안 맞으면 막지 않음(pdFitAny)
function pdFit(t, ST, pool, PC, EV) {
  const cap = Number(PC.cap) || 0, cur = ST.cur; if (!cap || !cur || ST.done) return () => true;
  const tm = Object.assign({ id: cur.tm }, (t.teams || {})[cur.tm] || {}), sum = TNC.teamPts(tm, t, EV).sum || 0;
  const rem = ST.seq.filter((q, i) => i > ST.n && q.tm === cur.tm).length, vs = pool.map(x => x.v == null ? 0 : Number(x.v)).sort((a, b) => a - b);
  return x => { if (!x || x.v == null) return true; let low = 0, c = 0, skip = true;
    for (const v of vs) { if (c >= rem) break; if (skip && v === Number(x.v)) { skip = false; continue; } low += v; c++; }
    return sum + Number(x.v) + low <= cap; };
}
const pdCanPub = x => x && (tnIsX(x.k) || ((S.accounts || {})[x.k] || {}).pub > 0);
const pdFitAny = (pool, fit) => pool.some(x => pdCanPub(x) && fit(x));
// ⏱️ 2026-12-18 차례 시간이 지나면 자동 지명 = 남은 선수 중 상한 안 · 이 팀 빈 라인(협곡) · 대회 점수가 가장 높은 사람(같으면 이름순 = 보드 여러 개가 같은 사람을 고름)
function pdAutoPick(t, ST, PC, EV) {
  const pool = pdPool(t, PC, EV).filter(pdCanPub); if (!pool.length || !ST.cur) return null;
  const fit = pdFit(t, ST, pool, PC, EV), ok = pool.filter(fit), tm = Object.assign({ id: ST.cur.tm }, (t.teams || {})[ST.cur.tm] || {});
  if (!ok.length) return pool.slice().sort((a, b) => (a.v == null ? 1e9 : a.v) - (b.v == null ? 1e9 : b.v) || String(a.n).localeCompare(String(b.n)))[0];   // 아무도 안 맞으면 점수 가장 낮은 사람
  const lane = PC.game === 'sr' ? ok.filter(x => TNC.pdLane(tm, x.p, t.pts)) : [];
  return (lane.length ? lane : ok)[0];   // pdPool = 점수 높은 순 → 이름순
}
function pdDefOrd(t, PC, EV) {   // 기본 순서 = 팀장 대회 점수 낮은 팀부터(약한 팀장이 먼저 고름 · 점수 모르면 뒤)
  const PP = t.pts || {};
  return pdTeamsOf(t).map(tm => { const c = pdCap(tm), v = c && PP[c.k] ? TNC.playerPts(PP[c.k], PC.game === 'sr' ? (c.pos || PP[c.k].p1) : null, PC, EV[c.k]) : null; return { id: tm.id, v }; })
    .sort((a, b) => (a.v == null ? 1e9 : a.v) - (b.v == null ? 1e9 : b.v)).map(x => x.id);
}
function tnPdHtml(t, PC, EV) {
  const pd = t.pd && t.pd.on ? t.pd : null, teams = tnTeams(t), capT = pdTeamsOf(t), PP = t.pts || {}, sr = PC.game === 'sr', nPts = Object.keys(PP).length;
  const emb = tm => `<span class="tn-emb pd-emb" style="--h:${tnHue(t, tm.id)}">${esc(String(tm.tag || tm.name || '?').slice(0, tm.tag ? 3 : 1))}</span>`;
  const head = `<div class="sec card pd-hd"><div><span class="en">PLAYER DRAFT</span><h2>팀장 선수 지명</h2><p class="tn-help">팀장이 차례대로 선수를 고르면 운영진이 여기서 누릅니다 · 고른 선수는 바로 그 팀에 들어가고 방송 도우미 「선수 지명」 화면(OBS)에 실시간으로 나옵니다</p></div>${t.cs && t.cs.on ? '<button class="btn sm" data-tv="cs">← 팀장 출사표</button>' : ''}<button class="btn sm" data-tv="teams">← 팀 구성</button></div>`;
  if (!pd) {   // ── 준비
    const miss = teams.filter(tm => !pdCap(tm)), pool = pdPool(t, PC, EV);
    if (!PDS.ord || PDS.ord.length !== capT.length || PDS.ord.some(id => !capT.find(x => x.id === id))) PDS.ord = csOrd(t, capT) || pdDefOrd(t, PC, EV);
    const csO = csOrd(t, capT);
    const R = Math.max(1, Math.min(6, PDS.rounds)), need = capT.length * R, already = capT.filter(tm => Object.values(tm.mem || {}).some(m => m && !m.r)).map(x => x.name);
    const warn = [];
    if (capT.length < 2) warn.push(`팀장이 있는 팀이 ${capT.length}개입니다 · 팀 구성에서 팀을 만들고 팀장(♛)을 정해 주세요`);
    if (miss.length) warn.push(`팀장이 없는 팀 ${miss.length}개(${miss.slice(0, 3).map(x => esc(x.name)).join(', ')}${miss.length > 3 ? ' …' : ''})는 지명에서 빠집니다`);
    if (!nPts) warn.push('참가자가 없습니다 · 「참가 접수」에서 참가자를 먼저 넣어 주세요(지명할 선수 = 참가자 중 팀에 없는 사람)');
    else if (pool.length < need) warn.push(`남은 참가자 ${pool.length}명 · 필요 ${need}명(${capT.length}팀 × ${R}명) · 모자라면 마지막 차례가 비게 됩니다`);
    if (already.length) warn.push(`이미 선수가 있는 팀: ${already.slice(0, 3).map(esc).join(', ')}${already.length > 3 ? ' …' : ''} · 그 선수는 그대로 두고 지명이 더해집니다`);
    const byId = Object.fromEntries(capT.map(x => [x.id, x]));
    const rows = PDS.ord.map((id, i) => { const tm = byId[id], c = pdCap(tm), v = c && PP[c.k] ? TNC.playerPts(PP[c.k], sr ? (c.pos || PP[c.k].p1) : null, PC, EV[c.k]) : null;
      return `<div class="pd-or"><i>${i + 1}</i>${emb(tm)}<b>${esc(tm.name)}</b><small>팀장 ${pdNm(c && c.n)}${v != null ? ` · <em>${v}</em>점` : ''}</small><span class="sp"></span><button class="btn sm" data-pdo="up" data-k="${esc(id)}"${i ? '' : ' disabled'}>▲</button><button class="btn sm" data-pdo="dn" data-k="${esc(id)}"${i < PDS.ord.length - 1 ? '' : ' disabled'}>▼</button></div>`; }).join('');
    const seq = TNC.pdSeq({ ord: PDS.ord, snake: PDS.snake, rounds: R }), prev = seq.slice(0, Math.min(seq.length, capT.length * 2)).map(s => `<i style="--h:${tnHue(t, s.tm)}" title="${esc((byId[s.tm] || {}).name || '')} · ${s.rd}라운드">${esc(String((byId[s.tm] || {}).tag || (byId[s.tm] || {}).name || '?').slice(0, 2))}</i>`).join('');
    const opt = (cur, L) => L.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('');
    return head + `<div class="sec card pd-set"><div class="pd-two"><div><p class="tn-sub">지명 순서 <small>1라운드 · ${csO ? '기본 = 팀장 출사표 표가 적은 팀부터' : '기본 = 팀장 대회 점수가 낮은 팀부터'}</small></p>${rows || '<div class="empty">팀장이 있는 팀이 없습니다</div>'}<div class="row" style="margin-top:10px"><button class="btn sm" data-pdo="shuf">무작위로 섞기</button><button class="btn sm" data-pdo="def">점수 낮은 팀장부터</button>${csO ? '<button class="btn sm" data-pdo="cs">출사표 순서(표 적은 팀부터)</button>' : ''}</div></div>`
      + `<div><p class="tn-sub">방식</p><div class="pd-opt"><label>순서<span class="tn-seg"><button class="${PDS.snake ? 'on' : ''}" data-pdo="snake" data-v="1">ㄹ자</button><button class="${PDS.snake ? '' : 'on'}" data-pdo="snake" data-v="0">매번 같은 순서</button></span></label>`
      + `<label>라운드<select class="in" id="pd-rounds">${opt(R, [1, 2, 3, 4, 5, 6].map(n => [n, `${n}라운드 · 팀마다 ${n}명`]))}</select></label>`
      + `<label>차례 시간<select class="in" id="pd-sec">${opt(PDS.sec, [[0, '없음'], [30, '30초'], [45, '45초'], [60, '60초'], [90, '90초'], [120, '2분']])}</select></label>`
      + (PDS.sec ? `<label>시간이 지나면<span class="tn-seg"><button class="${PDS.auto ? 'on' : ''}" data-pdo="auto" data-v="1">자동 지명</button><button class="${PDS.auto ? '' : 'on'}" data-pdo="auto" data-v="0">기다림</button></span></label>` : '') + '</div>'
      + `<p class="tn-sub" style="margin-top:14px">앞 차례 미리 보기</p><div class="pd-seq">${prev}${seq.length > capT.length * 2 ? '<span>…</span>' : ''}</div>`
      + `<p class="tn-help">ㄹ자 = 2라운드는 거꾸로(마지막 팀이 연달아 두 번) · 자동 지명 = 시간이 지나면 남은 선수 중 점수 상한 안 · 빈 라인 · 대회 점수가 가장 높은 선수를 그 팀에 넣습니다${Number(PC.cap) ? ` · 점수 상한 ${Number(PC.cap)}점 = 남은 차례를 가장 낮은 점수로 채워도 넘지 않는 선수만 지명할 수 있습니다` : ''}</p></div></div>`
      + (warn.length ? `<ul class="pd-warn">${warn.map(w => `<li>${w}</li>`).join('')}</ul>` : '')
      + `<div class="pd-go"><span>${capT.length}팀 · ${R}라운드 · 지명 ${need}번</span><button class="btn gold" data-pd="start"${capT.length < 2 || !nPts ? ' disabled' : ''}>지명 시작</button></div></div>`;
  }
  // ── 진행
  const ST = TNC.pdState(pd), cur = ST.cur, byId = t.teams || {}, pool = pdPool(t, PC, EV), curTm = cur ? Object.assign({ id: cur.tm }, byId[cur.tm] || {}) : null;
  if (PDS.sel && !pool.find(x => x.k === PDS.sel)) PDS.sel = null;
  const capPts = Number(PC.cap) || 0, curSum = curTm ? TNC.teamPts(curTm, t, EV).sum : 0;
  const hint = x => { if (!curTm || !sr) return ''; const L = TNC.pdLane(curTm, x.p, PP); return L ? '' : 'pos'; };
  const fit = pdFit(t, ST, pool, PC, EV), fitAny = pdFitAny(pool, fit), over = x => capPts && curTm && fitAny && !fit(x);
  const nx = ST.seq.slice(ST.n + 1, ST.n + 6).map(s => `<i style="--h:${tnHue(t, s.tm)}" title="${esc((byId[s.tm] || {}).name || '')} · ${s.rd}라운드">${esc(String((byId[s.tm] || {}).tag || (byId[s.tm] || {}).name || '?').slice(0, 2))}</i>`).join('');
  const last = ST.picks[ST.n - 1];
  const status = ST.done ? (ST.n < ST.total ? `지명을 끝냈습니다 · ${ST.n}/${ST.total}` : '지명이 모두 끝났습니다') : `${cur.rd}라운드 · ${cur.no}번째 지명 / ${ST.total}`;
  const top = `<div class="sec card pd-now${ST.done ? ' done' : ''}${ST.paused ? ' ps' : ''}">`
    + (ST.done ? `<div class="pd-cur"><span class="en">${ST.n < ST.total ? 'ENDED' : 'COMPLETE'}</span><b>${status}</b><small>지명된 선수는 이미 팀에 들어가 있습니다 · 라인·후보 정리는 「팀 구성」에서</small></div>`
      : `<div class="pd-cur" style="--h:${tnHue(t, cur.tm)}"><span class="en">ON THE CLOCK · ROUND ${cur.rd}</span><div class="pd-ct">${emb(curTm)}<b>${esc(curTm.name || '?')}</b><small>팀장 ${pdNm((pdCap(curTm) || {}).n)} · ${status}</small></div></div><div class="pd-tm"><span class="en">TIME</span><b id="pd-left">${pdLeftTx(pd)}</b></div>`)
    + `<div class="pd-nx"><span class="en">NEXT</span><div class="pd-seq">${nx || '<span>—</span>'}</div>${last ? `<small>방금 · ${esc((byId[last.tm] || {}).name || '')} ← <b>${pdNm(last.n)}</b></small>` : ''}</div>`
    + `<div class="pd-ctl">${ST.done ? (ST.n < ST.total ? '<button class="btn sm" data-pd="reopen">다시 이어 하기</button>' : '') : `<button class="btn sm" data-pd="${ST.paused ? 'resume' : 'pause'}">${ST.paused ? '▶ 다시' : 'Ⅱ 멈춤'}</button>${Number(pd.sec) ? `<button class="btn sm${pd.auto ? ' on' : ''}" data-pd="auto" title="차례 시간이 지나면 상한 안 · 빈 라인 · 점수가 가장 높은 선수를 자동으로 넣습니다">자동 지명 ${pd.auto ? '켬' : '끔'}</button>` : ''}`}${ST.n ? '<button class="btn sm" data-pd="undo">↶ 마지막 지명 되돌리기</button>' : ''}${ST.done ? '' : '<button class="btn sm" data-pd="end">지명 끝내기</button>'}<button class="btn sm red" data-pd="reset">지명 기록 지우기</button></div></div>`;
  const pf = PDS.pf, posChip = (v, l) => `<button class="${pf === v ? 'on' : ''}" data-pdf="${v}">${l}</button>`;
  const tierTx = p => p.t ? (TNC.TIER_KO[p.t] || p.t) + (p.d && !['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(p.t) ? ' ' + ['I', 'II', 'III', 'IV'][Number(p.d) - 1] : '') : '티어 없음';
  const poolH = `<div class="pd-pool"><div class="ph"><b>남은 선수 <em>${pool.length}</em></b><input id="pd-q" class="in" placeholder="이름 찾기" value="${esc(PDS.q)}" autocomplete="off"></div>`
    + (sr ? `<div class="tn-seg pd-pf">${posChip('', '전체')}${TNC.POS.map(x => posChip(x, TNC.POS_KO[x])).join('')}</div>` : '')
    + (window.TT ? (() => { const nOc = pool.filter(x => ttCan(x.k)).length, nNo = pool.filter(x => !ttOf(x.k)).length;
        return `<div class="pd-oc"><button class="pd-ocb${PDS.oc ? ' on' : ''}" data-pdoc title="메인·서브 오더 태그를 단 선수만">${window.TT.icon('oc')}오더 가능만 <em>${nOc}</em></button>${nNo ? `<small title="케미태그 테스트를 아직 안 한 선수 · 초대장·앱 설정에서 할 수 있습니다">케미태그 없음 ${nNo}명</small>` : ''}</div>`; })() : '')
    + `<div class="pd-list" id="pd-list">${pool.map(x => { const h = hint(x), o = over(x);
        return `<button class="pd-p${PDS.sel === x.k ? ' sel' : ''}${h || o || !x.pub ? ' dim' : ''}" data-pk2="${esc(x.k)}" data-pos="${esc([x.p.p1, x.p.p2].filter(Boolean).join(' '))}" data-oc="${ttCan(x.k) ? 1 : ''}" data-q="${esc(String(x.n).toLowerCase().replace(/\s/g, ''))}" title="${!x.pub ? '아직 「내전 기록 공개」에 동의하지 않아 팀에 넣을 수 없습니다' : h ? '이 팀은 이 선수의 주·부 포지션이 이미 찼습니다(넣을 수는 있음 · 라인은 팀 구성에서)' : o ? `이 선수를 넣으면 남은 차례를 가장 낮은 점수로 채워도 점수 상한(${capPts})을 넘습니다 · 지명할 수 없음` : ''}"><b>${ttMini(x.k)}${pdNm(x.n)}</b><span class="tr">${esc(tierTx(x.p))}</span>${sr ? `<span class="ps">${x.p.p1 ? TNC.POS_KO[x.p.p1] : '—'}${x.p.p2 ? ' · ' + TNC.POS_KO[x.p.p2] : ''}</span>` : ''}<em>${x.v == null ? '?' : x.v}</em></button>`; }).join('') || '<div class="empty">남은 참가자가 없습니다</div>'}</div>`
    + (ST.done || !PDS.sel || !window.TT ? '' : (() => { const x = pool.find(y => y.k === PDS.sel), c = x && ttCard(x.k, x.n); return `<div class="pd-tt${c ? '' : ' none'}">${c || '케미태그 테스트를 아직 안 한 선수입니다'}</div>`; })())
    + (ST.done ? '' : `<div class="pd-pick">${PDS.sel ? (() => { const x = pool.find(y => y.k === PDS.sel), L = sr && curTm ? TNC.pdLane(curTm, x.p, PP) : null; return `<span><b>${pdNm(x.n)}</b> → ${esc(curTm.name || '')}${L ? ` · ${TNC.POS_KO[L]}` : ''}</span><button class="btn gold" data-pd="pick">지명 확정 <small>Enter</small></button>`; })() : '<span class="mute">선수를 누른 뒤 「지명 확정」(또는 Enter)</span>'}</div>`) + '</div>';
  const R = Math.max(1, Math.min(6, Math.floor(Number(pd.rounds) || 4)));
  const cards = (pd.ord || []).filter(id => byId[id]).map(id => { const tm = Object.assign({ id }, byId[id]), c = pdCap(tm), mine = ST.picks.filter(p => p.tm === id), other = Object.entries(tm.mem || {}).filter(([k, m]) => m && m.r !== 'cap' && !mine.find(p => p.k === k)), sum = TNC.teamPts(tm, t, EV).sum;
    const row = (lab, n, pos, cls, k) => `<li class="${cls || ''}"><i>${lab}</i><b>${k ? ttMini(k) : ''}${n}</b>${pos ? `<small>${TNC.POS_KO[pos] || ''}</small>` : ''}</li>`;
    const ks = [c && c.k, ...mine.map(p => p.k), ...other.map(([k]) => k)].filter(Boolean), nOc = ks.filter(ttCan).length, nNo = ks.filter(k => !ttOf(k)).length;
    const ocx = window.TT ? `<span class="pd-ocx${nOc ? '' : ' no'}" title="${nOc ? `오더 가능한 선수 ${nOc}명` : '메인·서브 오더 태그를 단 선수가 없습니다'}${nNo ? ` · 케미태그 없는 선수 ${nNo}명` : ''}">${nOc ? window.TT.icon('oc') + nOc : '오더 없음'}</span>` : '';
    return `<div class="pd-team${cur && cur.tm === id ? ' on' : ''}" style="--h:${tnHue(t, id)}"><div class="top">${emb(tm)}<b>${esc(tm.name)}</b>${ocx}<span class="pt">${sum}${capPts ? `<small>/${capPts}</small>` : ''}</span></div><ul>`
      + row('♛', c ? pdNm(c.n) : '—', c && (c.pos || (PP[c.k] || {}).p1), 'cap', c && c.k)
      + mine.map(p => row(String(ST.picks.indexOf(p) + 1), pdNm(p.n), p.pos, '', p.k)).join('')
      + other.map(([k, m]) => row('·', pdNm(m.n), m.pos || (PP[k] || {}).p1, 'o', k)).join('')
      + Array.from({ length: Math.max(0, R - mine.length) }, () => '<li class="em"><i></i><b>＋</b></li>').join('') + '</ul></div>'; }).join('');
  return head + top + `<div class="pd-body">${poolH}<div class="pd-grid">${cards}</div></div>`;
}
async function pdGetFresh() { const pd = await api('GET', tnP(TSEL, 'pd')); return pd && pd.on ? pd : null; }
async function pdAct(t, a) {
  if (_pdBusy) return; const now = Date.now(), PC = TNC.ptCfg(t), EV = tnEvs(t) || {};
  if (a === 'start') {
    const capT = pdTeamsOf(t); if (capT.length < 2) return toast('팀장이 있는 팀이 2개 이상 있어야 합니다', true);
    const ord = (PDS.ord || pdDefOrd(t, PC, EV)).filter(id => capT.find(x => x.id === id)), R = Math.max(1, Math.min(6, PDS.rounds)), sec = Math.max(0, Math.min(600, Number(PDS.sec) || 0));
    if (t.pd && t.pd.on) return toast('이미 지명 중입니다', true);
    PDS.sel = null;
    return tnDo(async () => { await api('PUT', tnP(TSEL, 'pd'), Object.assign({ on: now, ord, snake: !!PDS.snake, rounds: R, sec, at: now, by: ME.name }, sec && PDS.auto ? { auto: 1 } : {})); await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `지명 시작 · ${ord.length}팀 · ${R}라운드${PDS.snake ? ' · ㄹ자' : ''}${sec ? ` · ${sec}초${PDS.auto ? ' · 자동 지명' : ''}` : ''}` }); }, '지명을 시작했습니다 · 방송 도우미 「선수 지명」에서 띄울 수 있습니다');
  }
  const pd = t.pd; if (!pd || !pd.on) return;
  const ST = TNC.pdState(pd);
  if (a === 'pick') {
    const k = PDS.sel; if (!k || ST.done || !ST.cur) return;
    const p = (t.pts || {})[k] || {}, acc = (S.accounts || {})[k] || {}, n = tnPN(k, p);
    if (!tnIsX(k) && !(acc.pub > 0)) return toast(`${n}님은 아직 「내전 기록 공개」에 동의하지 않았습니다 · 앱에서 동의한 뒤 넣을 수 있습니다`, true);
    if (tnTeams(t).some(tm => tm.mem && tm.mem[k])) return toast(`${n}님은 이미 팀에 있습니다`, true);
    { const pool = pdPool(t, PC, EV), fit = pdFit(t, ST, pool, PC, EV), x = pool.find(y => y.k === k); if (x && pdFitAny(pool, fit) && !fit(x)) return toast(`${n}님을 넣으면 남은 차례를 가장 낮은 점수로 채워도 점수 상한(${Number(PC.cap)}점)을 넘습니다 · 다른 선수를 골라 주세요`, true); }
    const tmId = ST.cur.tm, tm = Object.assign({ id: tmId }, (t.teams || {})[tmId] || {}), pos = TNC.ptCfg(t).game === 'sr' ? TNC.pdLane(tm, p, t.pts) : null;
    _pdBusy = true;
    return tnDo(async () => {
      const f = await pdGetFresh(), F = f ? TNC.pdState(f) : null;   // 다른 운영진이 먼저 눌렀으면 멈춤(같은 차례를 두 번 쓰지 않게)
      if (!F || F.done || F.n !== ST.n) throw new Error('다른 운영진이 먼저 지명했습니다 · 화면을 새로 받았습니다');
      const up = { [`pd/picks/${ST.n}`]: Object.assign({ k, tm: tmId, n, at: now }, pos ? { pos } : {}), 'pd/at': now, [`teams/${tmId}/mem/${k}`]: Object.assign({ n, r: '' }, pos ? { pos } : {}) };
      if (f.ps) up['pd/ps'] = now;
      if (ST.n + 1 >= ST.total) up['pd/end'] = now;
      await api('PATCH', tnP(TSEL), up); PDS.sel = null;
      await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `${ST.n + 1}번 · ${tm.name || '?'} ← ${n}`.slice(0, 200) });
    }, `${tm.name || '?'} ← ${n}${pos ? ' · ' + TNC.POS_KO[pos] : ''}`).finally(() => { _pdBusy = false; });
  }
  if (a === 'auto') return tnDo(async () => { await api('PATCH', tnP(TSEL, 'pd'), { auto: pd.auto ? null : 1 }); await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `자동 지명 ${pd.auto ? '끔' : '켬'}` }); }, pd.auto ? '자동 지명을 껐습니다 · 시간이 지나도 기다립니다' : '자동 지명을 켰습니다');
  if (a === 'pause') return tnDo(() => api('PATCH', tnP(TSEL, 'pd'), { ps: now }), '지명 시간을 멈췄습니다');
  if (a === 'resume') return tnDo(() => api('PATCH', tnP(TSEL, 'pd'), { ps: null, at: (Number(pd.at) || now) + Math.max(0, now - (Number(pd.ps) || now)) }), '지명 시간을 다시 셉니다');
  if (a === 'undo') {
    const L = ST.picks[ST.n - 1]; if (!L) return;
    if (!confirm(`마지막 지명(${ST.n}번 · ${((t.teams || {})[L.tm] || {}).name || '?'} ← ${L.n})을 되돌릴까요?\n그 선수는 팀에서 빠지고 그 팀 차례로 돌아갑니다`)) return;
    return tnDo(async () => {
      const f = await pdGetFresh(), F = f ? TNC.pdState(f) : null; if (!F || F.n !== ST.n) throw new Error('지명이 그사이 바뀌었습니다 · 화면을 새로 받았습니다');
      const m = (((t.teams || {})[L.tm] || {}).mem || {})[L.k], up = { [`pd/picks/${ST.n - 1}`]: null, 'pd/at': now, 'pd/end': null };
      if (f.ps) up['pd/ps'] = now;
      if (m && m.r !== 'cap') up[`teams/${L.tm}/mem/${L.k}`] = null;
      await api('PATCH', tnP(TSEL), up); await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `되돌림 · ${ST.n}번 ${L.n}`.slice(0, 200) });
    }, '마지막 지명을 되돌렸습니다');
  }
  if (a === 'end') { if (!confirm(`남은 차례 ${ST.total - ST.n}개가 있습니다 · 지명을 끝낼까요?\n남은 자리는 「팀 구성」에서 직접 채웁니다`)) return; return tnDo(async () => { await api('PATCH', tnP(TSEL, 'pd'), { end: now }); await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `지명 끝냄 · ${ST.n}/${ST.total}` }); }, '지명을 끝냈습니다'); }
  if (a === 'reopen') return tnDo(() => api('PATCH', tnP(TSEL, 'pd'), { end: null, at: now, ps: null }), '지명을 이어 합니다');
  if (a === 'reset') {
    if (!confirm(`지명 기록을 지우고 처음(준비)으로 돌아갈까요?\n지명된 선수 ${ST.n}명도 팀에서 빠집니다(팀장은 그대로)`)) return;
    return tnDo(async () => { const up = { pd: null }; for (const p of ST.picks) { const m = (((t.teams || {})[p.tm] || {}).mem || {})[p.k]; if (m && m.r !== 'cap') up[`teams/${p.tm}/mem/${p.k}`] = null; }
      await api('PATCH', tnP(TSEL), up); PDS.sel = null; await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `지명 기록 지움 · ${ST.n}명 팀에서 뺌` }); }, '지명 기록을 지웠습니다');
  }
}
let _pdAutoN = -1;
async function pdAutoRun(t) {   // 보드 여러 개가 열려 있어도 = 다시 읽어 같은 차례일 때만 · 고르는 사람이 같아(정해진 규칙) 두 번 써도 같은 값
  const pd = t.pd, ST = pd ? TNC.pdState(pd) : null; if (!ST || ST.done || ST.paused || !ST.cur || ST.left !== 0 || !pd.auto || _pdBusy || _pdAutoN === ST.n) return;
  _pdBusy = true; const now = Date.now(), PC = TNC.ptCfg(t), EV = tnEvs(t) || {};
  try {
    const f = await pdGetFresh(), F = f ? TNC.pdState(f) : null; if (!F || F.done || F.paused || F.n !== ST.n || F.left !== 0 || !f.auto) return;
    _pdAutoN = ST.n;
    const x = pdAutoPick(t, ST, PC, EV); if (!x) { toast('자동 지명할 선수가 없습니다 · 남은 선수가 없거나 모두 「내전 기록 공개」 전입니다', true); return; }
    const tmId = ST.cur.tm, tm = Object.assign({ id: tmId }, (t.teams || {})[tmId] || {}), pos = PC.game === 'sr' ? TNC.pdLane(tm, x.p, t.pts) : null, n = tnPN(x.k, x.p);
    const up = { [`pd/picks/${ST.n}`]: Object.assign({ k: x.k, tm: tmId, n, at: now, auto: 1 }, pos ? { pos } : {}), 'pd/at': now, [`teams/${tmId}/mem/${x.k}`]: Object.assign({ n, r: '' }, pos ? { pos } : {}) };
    if (ST.n + 1 >= ST.total) up['pd/end'] = now;
    await api('PATCH', tnP(TSEL), up); if (PDS.sel === x.k) PDS.sel = null;
    await logIt({ act: 'tpd', target: TSEL, name: t.name, reason: `${ST.n + 1}번 · ${tm.name || '?'} ← ${n} · 시간 지나 자동 지명`.slice(0, 200) });
    toast(`시간이 지나 자동 지명 · ${tm.name || '?'} ← ${n}${pos ? ' · ' + TNC.POS_KO[pos] : ''}`);
  } catch (e) { toast(tnErr(e), true); } finally { _pdBusy = false; }
  await loadTour();
}
function pdTick() {   // 1초마다 남은 시간 · 3초마다 다른 운영진이 바꾼 것 맞추기
  const el = $('pd-left'), t = TSEL && S.tn && S.tn[TSEL];
  if (TVIEW !== 'pd' || !t || !$('tn-detail')) { clearInterval(_pdTimer); _pdTimer = null; return; }
  if (el && t.pd) { el.textContent = pdLeftTx(t.pd); const ST = TNC.pdState(t.pd); el.classList.toggle('over', ST.left === 0 && !ST.paused); if (ST.left === 0 && !ST.paused && !ST.done && t.pd.auto) return void pdAutoRun(t); }
  if (document.hidden || _pdBusy || !t.pd || !t.pd.on) return;
  const s = Math.floor(Date.now() / 1000); if (s % 3) return;
  const _ts = TSEL;
  pdGetFresh().then(f => { if (_ts !== TSEL || _pdBusy) return; const sig = x => x ? JSON.stringify([TNC.pdPicks(x).length, x.at, x.ps || 0, x.end || 0]) : '';
    if (sig(f) !== sig(t.pd)) loadTour(); }).catch(() => {});
}
function tnPdInit(box, t) {
  if (!_pdTimer) _pdTimer = setInterval(pdTick, 1000);
  const re = () => renderTourDetail(), PC = TNC.ptCfg(t), EV = tnEvs(t) || {};
  box.querySelectorAll('[data-pd]').forEach(b => b.onclick = e => { e.stopPropagation(); pdAct(t, b.dataset.pd); });
  box.querySelectorAll('[data-pdo]').forEach(b => b.onclick = () => { const a = b.dataset.pdo, o = PDS.ord || pdDefOrd(t, PC, EV), i = o.indexOf(b.dataset.k);
    if (a === 'up' && i > 0) [o[i - 1], o[i]] = [o[i], o[i - 1]];
    else if (a === 'dn' && i >= 0 && i < o.length - 1) [o[i + 1], o[i]] = [o[i], o[i + 1]];
    else if (a === 'shuf') for (let j = o.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [o[j], o[r]] = [o[r], o[j]]; }
    else if (a === 'def') { PDS.ord = pdDefOrd(t, PC, EV); return re(); }
    else if (a === 'cs') { const c = csOrd(t, pdTeamsOf(t)); if (c) PDS.ord = c; return re(); }
    else if (a === 'snake') PDS.snake = b.dataset.v === '1';
    else if (a === 'auto') { PDS.auto = b.dataset.v === '1'; return re(); }
    PDS.ord = o; re(); });
  { const s = $('pd-rounds'); if (s) s.onchange = () => { PDS.rounds = Number(s.value) || 4; re(); }; }
  { const s = $('pd-sec'); if (s) s.onchange = () => { PDS.sec = Number(s.value) || 0; re(); }; }
  const list = $('pd-list'), filt = () => { if (!list) return; const q = PDS.q.trim().toLowerCase().replace(/\s/g, ''), f = PDS.pf;
    list.querySelectorAll('.pd-p').forEach(el => { el.hidden = !!(q && !el.dataset.q.includes(q)) || !!(f && !(el.dataset.pos || '').split(' ').includes(f)) || !!(PDS.oc && !el.dataset.oc); }); };
  filt();
  { const q = $('pd-q'); if (q) { q.oninput = () => { PDS.q = q.value; filt(); }; q.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const vis = [...(list ? list.querySelectorAll('.pd-p') : [])].filter(el => !el.hidden);
    if (PDS.sel && (vis.length !== 1 || vis[0].dataset.pk2 === PDS.sel)) return pdAct(t, 'pick'); if (vis.length === 1) { PDS.sel = vis[0].dataset.pk2; re(); } }; } }
  box.querySelectorAll('[data-pdoc]').forEach(b => b.onclick = () => { PDS.oc = !PDS.oc; b.classList.toggle('on', PDS.oc); filt(); });
  box.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => { PDS.pf = b.dataset.pdf; box.querySelectorAll('[data-pdf]').forEach(x => x.classList.toggle('on', x === b)); filt(); });
  box.querySelectorAll('[data-pk2]').forEach(b => b.onclick = () => { PDS.sel = PDS.sel === b.dataset.pk2 ? null : b.dataset.pk2; re(); });
}
document.addEventListener('keydown', e => {   // Enter = 지명 확정(입력 칸 밖에서도) · Esc = 고르기 풀기
  if (TVIEW !== 'pd' || !TSEL || !S.tn || !S.tn[TSEL] || (e.target && e.target.closest && e.target.closest('input,select,textarea,button'))) return;
  if (e.key === 'Enter' && PDS.sel) { e.preventDefault(); pdAct(S.tn[TSEL], 'pick'); }
  else if (e.key === 'Escape' && PDS.sel) { PDS.sel = null; renderTourDetail(); }
});
// 🧲 2026-12-02 팀 구성 끌어 놓기 — 명단 = 커뮤니티 서버면 그 서버 가입자(승인·기간 안) / 기본 서버면 최근 30일 앱을 켠 계정 · 검색하면 (기본 서버는) 모든 계정
//   놓기 = tnMove(계정, 팀|null, 'cap'|'main'|'sub'|'pool') → 대회 칸에 PATCH 한 번(팀 옮기기 = 빼기·넣기 같이 · 팀장 자리에 놓으면 예전 팀장은 선수로)
//   마우스·터치 둘 다 = pointer 이벤트로 직접(브라우저 끌기 기능은 터치에서 안 됨) · 움직이지 않고 떼면 = 고르기 → 칸을 누르면 그리로 · Esc = 고르기 풀기
let TPF = null, TOFF = false;   // 📋 2026-12-07 선수 명단 거르기(null = 참가자가 있으면 참가자 · 없으면 전체) · 동의 전 접힘
let TNQ = '', _tnDrag = null, _tnPick = null, _tnJust = null, TLOOK = null, TADV = false;
function tnPoolList(t) {
  const inTeam = {}; for (const tm of tnTeams(t)) for (const k of Object.keys(tm.mem || {})) inTeam[k] = 1;
  const now = Date.now(), q = TNQ.trim().toLowerCase().replace(/\s/g, ''), M = S.members || {};
  const P = people(!!q).filter(x => PKEY.test(x.key) && !inTeam[x.key]);
  const mOk = k => !!(M[k] && M[k].st === 'ok' && !(M[k].exp && M[k].exp < now)), gateOn = !!(S.gate && S.gate.on);
  const ok = x => COMM ? (gateOn ? mOk(x.key) : (!!q || !M[x.key] || mOk(x.key))) : (!!q || x.last > now - 30 * 86400e3);   // 🏘️ 2026-12-02 커뮤니티 = 그 서버 사람(가입 승인을 켰으면 승인 회원만) · 검색하면 모든 계정
  const X = Object.entries(t.pts || {}).filter(([k, p]) => tnIsX(k) && p && !inTeam[k] && (!q || String(p.rid || '').toLowerCase().replace(/\s/g, '').includes(q))).map(([k, p]) => ({ key: k, name: tnPN(k, p), tag: p.tg || '', pub: true, last: 0, x: true }));   // 🪪 라이엇 아이디로 넣은 참가자(앱 없음)
  return P.filter(x => ok(x) && (!q || (x.name + '#' + x.tag).toLowerCase().replace(/\s/g, '').includes(q)))
    .map(x => ({ key: x.key, name: x.name, tag: x.tag, pub: ((S.accounts || {})[x.key] || {}).pub > 0, last: x.last }))
    .concat(X).sort((a, b) => (b.pub - a.pub) || (b.last - a.last)).slice(0, 300);
}
function tnPoolRender(t) {   // 📋 2026-12-07 사장님: 「불이 들어와 있다 안 들어와 있다 뭔 차이인지 모르겠고 60명 넘으면 빡셈」 → 설명 한 줄 + 참가자/접속 중/전체 거르기 + 동의 전 접음
  const el = $('tn-plist'); if (!el) return;
  const L = tnPoolList(t), PP = t.pts || {}, PR = S.presence || {}, isOn = k => lvOn(PR[k]);
  const on = L.filter(x => x.pub), off = L.filter(x => !x.pub), q = TNQ.trim();
  const nPt = on.filter(x => PP[x.key]).length, nOn = on.filter(x => isOn(x.key)).length;
  const f = q ? 'all' : (TPF === 'pt' && !nPt) ? 'all' : (TPF || (nPt ? 'pt' : 'all'));
  const pf = $('tn-pf');
  if (pf) {
    const b = (k, lab, n) => `<button type="button" class="${f === k ? 'on' : ''}" data-pool="${k}"${q ? ' disabled' : ''}>${lab} <b>${n}</b></button>`;
    pf.innerHTML = (nPt ? b('pt', '참가자', nPt) : '') + b('on', '접속 중', nOn) + b('all', '전체', on.length) + (q ? '<small>검색 중 = 전체에서 찾음</small>' : '');
    pf.querySelectorAll('[data-pool]').forEach(x => { x.onclick = () => { TPF = x.dataset.pool; tnPoolRender(t); }; });
  }
  $('tn-pn').textContent = `${on.length}명${off.length ? ` · 동의 전 ${off.length}` : ''}`;
  const EV = Object.keys(PP).length ? (tnEvs(t) || {}) : {}, PC = TNC.ptCfg(t), pv = k => { const p = PP[k]; if (!p) return ''; const v = TNC.playerPts(p, PC.game === 'sr' ? p.p1 : null, PC, EV[k]); return `<i class="tn-pv${v == null ? ' no' : ''}">${PC.game === 'sr' && p.p1 ? TNC.POS_KO[p.p1] + ' ' : ''}${v == null ? '?' : v}</i>`; };
  const rank = x => (PP[x.key] ? 2 : 0) + (isOn(x.key) ? 1 : 0);
  const show = on.filter(x => f === 'pt' ? PP[x.key] : f === 'on' ? isOn(x.key) : true).sort((a, b) => rank(b) - rank(a));
  const tip = x => `${esc(x.name)}#${esc(x.tag)}${isOn(x.key) ? ' · 지금 앱 켜 둠' : ' · 지금 앱 꺼짐'}${PP[x.key] ? ' · 참가자' : ''} · 끌어서 팀 칸에 놓기`;
  const empty = f === 'pt' ? '참가자가 모두 팀에 들어갔습니다 · 「전체」에서 더 찾을 수 있습니다' : f === 'on' ? '지금 앱을 켜 둔 사람이 없습니다(팀에 넣은 사람 빼고)' : q ? '찾는 회원이 없습니다' : COMM ? '팀이 없는 이 서버 사람이 없습니다 · 이름으로 찾아보세요' : '최근 30일 앱을 켠 사람이 모두 팀에 있습니다 · 이름으로 찾아보세요';
  el.innerHTML = (show.map(x => `<span class="tn-chip${PP[x.key] ? ' pt' : ''}" data-drag="${esc(x.key)}" title="${tip(x)}">${esc(x.name)}${PP[x.key] ? pv(x.key) : `<small>#${esc(x.tag)}</small>`}</span>`).join('') || `<span class="mute" style="font-size:12.5px">${empty}</span>`)
    + (off.length ? `<details class="tn-off"${TOFF ? ' open' : ''}><summary>기록 공개 동의 전 ${off.length}명 · 팀에 넣을 수 없음</summary><p class="tn-help">앱에서 「내전 기록 공개」에 동의하면 위로 올라옵니다</p>${off.map(x => `<span class="tn-chip off" title="아직 「내전 기록 공개」에 동의하지 않았습니다 · 앱에서 동의하면 넣을 수 있습니다">${esc(x.name)}<small>동의 전</small></span>`).join('')}</details>` : '');
  const dd = el.querySelector('details.tn-off'); if (dd) dd.ontoggle = () => { TOFF = dd.open; };
  el.querySelectorAll('[data-drag]').forEach(c => c.addEventListener('pointerdown', tnDown));
  try { lvDots(); } catch (_) {}
  if (_tnPick) tnPickSet(_tnPick);
}
function tnRegInit(box, t) {
  _tnPick = null; document.body.classList.remove('tn-picking');
  tnPoolRender(t);
  const q = $('tn-q'); if (q) q.oninput = () => { TNQ = q.value; tnPoolRender(t); };
  box.querySelectorAll('.tn-zone [data-drag]').forEach(c => c.addEventListener('pointerdown', tnDown));
  box.querySelectorAll('[data-tnote]').forEach(el => { el.onkeydown = e => { if (e.key === 'Enter') el.blur(); }; el.onchange = () => { const v = el.value.replace(/\s+/g, ' ').trim().slice(0, 60) || null; tnDo(() => api('PUT', tnP(TSEL, `teams/${el.dataset.tnote}/note`), v), v ? '팀 메모를 저장했습니다' : '팀 메모를 지웠습니다'); }; });   // 🏷️ 팀 특징 메모
  if (_tnJust) { const j = box.querySelector(`.tn-zone [data-drag="${CSS.escape(_tnJust)}"]`); if (j) j.classList.add('just'); _tnJust = null; }
  box.querySelectorAll('[data-zone]').forEach(z => z.addEventListener('click', e => {
    if (!_tnPick || e.target.closest('[data-drag]') || e.target.closest('input')) return;
    const p = _tnPick; tnPickSet(null); tnMove(p, z.dataset.k || null, z.dataset.zone, z.dataset.pos);
  }));
}
function tnPickSet(p) {
  _tnPick = p; document.body.classList.toggle('tn-picking', !!p);
  document.querySelectorAll('.tn-chip.picked').forEach(c => c.classList.remove('picked'));
  if (p) document.querySelectorAll(`[data-drag="${CSS.escape(p)}"]`).forEach(c => c.classList.add('picked'));
}
function tnDown(e) {
  if (e.button || e.target.closest('button')) return;
  const c = e.currentTarget; _tnDrag = { p: c.dataset.drag, c, x: e.clientX, y: e.clientY, on: false, g: null, hot: null, touch: e.pointerType === 'touch' };   // 📱 2026-12-14 손가락 = 끌기 없음(밀면 화면 스크롤 · 그대로 떼면 고르기)
}
const tnZoneAt = (x, y) => { const el = document.elementFromPoint(x, y); return el ? el.closest('[data-zone]') : null; };
document.addEventListener('pointermove', e => {
  const d = _tnDrag; if (!d) return;
  if (d.touch) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 10) _tnDrag = null; return; }   // 📱 손가락으로 밀었으면 스크롤(고르기도 안 함)
  if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.on = true; tnPickSet(null); const r = d.c.getBoundingClientRect(); d.ox = d.x - r.left; d.oy = d.y - r.top;
    d.g = d.c.cloneNode(true); d.g.classList.add('tn-ghost'); d.g.classList.remove('picked'); d.g.querySelectorAll('button').forEach(b => b.remove()); document.body.append(d.g); document.body.classList.add('tn-dragging'); d.c.classList.add('lift'); }
  e.preventDefault();
  d.g.style.transform = `translate(${e.clientX - d.ox}px, ${e.clientY - d.oy}px)`;
  const z = tnZoneAt(e.clientX, e.clientY); if (z !== d.hot) { if (d.hot) d.hot.classList.remove('hot'); d.hot = z; if (z) z.classList.add('hot'); }
}, { passive: false });
document.addEventListener('pointerup', e => {
  const d = _tnDrag; if (!d) return; _tnDrag = null;
  if (!d.on) { tnPickSet(_tnPick === d.p ? null : d.p); return; }   // 움직이지 않고 뗌 = 고르기(다시 누르면 풀림)
  if (d.g) d.g.remove(); if (d.hot) d.hot.classList.remove('hot'); d.c.classList.remove('lift'); document.body.classList.remove('tn-dragging');
  const z = tnZoneAt(e.clientX, e.clientY); if (z) tnMove(d.p, z.dataset.k || null, z.dataset.zone, z.dataset.pos);
});
document.addEventListener('pointercancel', () => { const d = _tnDrag; _tnDrag = null; if (d && d.g) { d.g.remove(); d.c.classList.remove('lift'); if (d.hot) d.hot.classList.remove('hot'); document.body.classList.remove('tn-dragging'); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && _tnPick) tnPickSet(null); });
// 🧭 2026-12-04 라인 칸 = 선수(후보 빼고)마다 라인(mem.pos · 없으면 참가자 주 포지션 = 앱 tmLanePick과 같은 순서) · 같은 라인이 둘이면 팀장 → 먼저 넣은 사람만 칸에 · 나머지 = 「미정」
function tnLaneMap(tm, PP) {
  const L = {}, rest = [];
  const mem = Object.entries(tm.mem || {}).map(([k, m]) => Object.assign({ k }, m)).filter(m => m.r !== 'sub').sort((a, b) => (b.r === 'cap') - (a.r === 'cap'));
  for (const m of mem) { const p = m.pos || ((PP || {})[m.k] || {}).p1 || tnAccPos(m.k).p1 || null; if (p && TNC.POS.includes(p) && !L[p]) L[p] = m; else rest.push(m); }
  return { L, rest };
}
function tnMoveLane(t, p, tm, from, cur, name, pos) {   // 라인 칸에 놓기 = 그 라인 · 차 있으면 같은 팀은 맞바꾸고 · 다른 팀이면 서로 바꾸고(트레이드) · 명단에서 왔으면 원래 사람은 명단으로
  if (!TNC.POS.includes(pos)) return;
  const PP = t.pts || {}, to = tm.id, base = `teams/${to}/mem/`, KO = TNC.POS_KO[pos], up = {};
  const { L } = tnLaneMap(tm, PP), q = L[pos] && L[pos].k !== p ? L[pos] : null, same = !!(from && from.id === to), wasSub = same && cur.r === 'sub';
  const effP = cur && cur.r !== 'sub' ? (cur.pos || (PP[p] || {}).p1 || null) : null;
  if (L[pos] && L[pos].k === p) { if (cur.pos === pos) return; up[base + p + '/pos'] = pos; }   // 주 포지션으로 보이던 자리 = 그대로 확정
  else if (same) {
    if (q) {
      if (wasSub) { up[base + p + '/r'] = q.r === 'cap' ? 'cap' : ''; up[base + p + '/pos'] = pos; up[base + q.k + '/r'] = 'sub'; }
      else { up[base + p + '/pos'] = pos; up[base + q.k + '/pos'] = effP && effP !== pos ? effP : null; }   // 같은 팀 = 라인 맞바꿈(옮긴 사람이 라인이 없었으면 원래 사람은 「미정」)
    } else {
      const mainN = Object.entries(tm.mem || {}).filter(([k, m]) => k !== p && m.r !== 'sub').length;
      if (wasSub && mainN >= TNC.MAIN_MAX) return toast(`「${tm.name}」 선수는 ${TNC.MAIN_MAX}명까지입니다`, true);
      up[base + p + '/pos'] = pos; if (wasSub) up[base + p + '/r'] = mainN ? '' : 'cap';
    }
  } else {
    const rest = Object.entries(tm.mem || {}).filter(([k]) => k !== p), mainN = rest.filter(([, m]) => m.r !== 'sub').length;
    if (from) up[`teams/${from.id}/mem/${p}`] = null;
    if (q) {
      up[base + p] = { n: name, r: q.r === 'cap' ? 'cap' : '', pos }; up[base + q.k] = null;
      if (from) up[`teams/${from.id}/mem/${q.k}`] = Object.assign({ n: q.n || '?', r: cur.r === 'cap' || cur.r === 'sub' ? cur.r : '' }, effP ? { pos: effP } : cur.r === 'sub' && cur.pos ? { pos: cur.pos } : {});
    } else {
      if (mainN >= TNC.MAIN_MAX) return toast(`「${tm.name}」 선수는 ${TNC.MAIN_MAX}명까지입니다 · 한 명을 빼거나 후보 칸에 놓아 주세요`, true);
      up[base + p] = { n: name, r: !mainN && !rest.some(([, m]) => m.r === 'cap') ? 'cap' : '', pos };   // 첫 선수 = 팀장(예전과 같음)
    }
  }
  const msg = q ? (same || !from ? `${name}님 = 「${tm.name}」 ${KO}${same ? ` · ${q.n || '?'}님과 자리 바꿈` : ` · ${q.n || '?'}님은 명단으로`}` : `${name}님 ↔ ${q.n || '?'}님 팀 맞바꿈(${KO})`) : `${name}님 = 「${tm.name}」 ${KO}`;
  _tnJust = p;
  return tnDo(() => api('PATCH', tnP(TSEL), up), msg);
}
function tnMove(p, to, zone, pos) {
  const t = TSEL && S.tn[TSEL]; if (!t || !p || !PKEY.test(p)) return;
  const teams = tnTeams(t), from = teams.find(x => x.mem && x.mem[p]), cur = from ? from.mem[p] : null, acc = (S.accounts || {})[p] || {}, name = (cur && cur.n) || tnPN(p, (t.pts || {})[p]);
  if (zone === 'pool' || !to) { if (!from) return; return tnDo(() => api('DELETE', tnP(TSEL, `teams/${from.id}/mem/${p}`)), `${name}님을 「${from.name}」에서 뺐습니다`); }
  const tm = t.teams && t.teams[to]; if (!tm) return;
  if (!from && !(acc.pub > 0) && !tnIsX(p)) return toast(`${name}님은 아직 「내전 기록 공개」에 동의하지 않았습니다 · 앱에서 동의한 뒤 넣을 수 있습니다`, true);
  if (zone === 'lane') return tnMoveLane(t, p, Object.assign({ id: to }, tm), from, cur, name, pos);
  const rest = Object.entries(tm.mem || {}).filter(([k]) => k !== p), mainN = rest.filter(([, m]) => m.r !== 'sub').length, subN = rest.filter(([, m]) => m.r === 'sub').length, oldCap = rest.find(([, m]) => m.r === 'cap');
  let r = zone === 'cap' ? 'cap' : zone === 'sub' ? 'sub' : '';
  if (from && from.id === to && (cur.r || '') === r) return;
  if (r === 'sub' && subN >= TNC.SUB_MAX) return toast(`「${tm.name}」 후보는 ${TNC.SUB_MAX}명까지입니다`, true);
  if (r !== 'sub' && mainN >= TNC.MAIN_MAX) return toast(`「${tm.name}」 선수는 ${TNC.MAIN_MAX}명까지입니다 · 후보 칸에 놓거나 한 명을 빼 주세요`, true);
  if (r === '' && !oldCap && mainN === 0) r = 'cap';   // 첫 선수 = 팀장(예전과 같음)
  const up = {};
  if (from && from.id !== to) up[`teams/${from.id}/mem/${p}`] = null;
  if (from && from.id === to) up[`teams/${to}/mem/${p}/r`] = r; else up[`teams/${to}/mem/${p}`] = { n: name, r };
  if (r === 'cap' && oldCap) up[`teams/${to}/mem/${oldCap[0]}/r`] = '';
  const rl = r === 'cap' ? '팀장' : r === 'sub' ? '후보' : '선수';
  const msg = from && from.id !== to ? `${name}님을 「${from.name}」 → 「${tm.name}」 ${rl}(으)로 옮겼습니다` : `${name}님 = 「${tm.name}」 ${rl}`;
  _tnJust = p;
  return tnDo(() => api('PATCH', tnP(TSEL), up), msg);
}
// 🎨 2026-12-02 팀 색 = 대회 칸 teams/{팀}/hue(색상 각도 · 대회 페이지·대결 화면 색) · 🗑️ 팀 로고(tlogos)는 같은 날 뺌(사장님) — 서버 규칙·옛 데이터는 남아 있음(안 씀)
//   🗓️ 경기 시간 = 대회 칸 matches/{경기}/when(밀리초) · 대회 페이지가 「12/5 20:00 · 2시간 뒤」로 보여 줌 · 대진을 지우면 같이 지워짐
const TN_HUES = [205, 352, 158, 32, 268, 188, 118, 312, 8, 48, 232, 140];
function tnHue(t, id) { const tm = t.teams && t.teams[id]; if (!tm) return 210; if (tm.hue != null && isFinite(tm.hue)) return ((Math.round(Number(tm.hue)) % 360) + 360) % 360; const seed = Number(tm.seed) || (Object.keys(t.teams).indexOf(id) + 1); return [205, 352, 158, 32, 268, 188, 118, 312, 8, 48, 232, 140, 290, 172, 22, 250][(seed - 1) % 16]; }
function tnLocal(ms) { if (!ms) return ''; const d = new Date(Number(ms)); if (isNaN(d)) return ''; const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; }
// ⚖️ 2026-12-02 대회 점수 · 자동 배치(사장님: 운영진이 팀을 짤 때 실력·공정하게 → 공식 랭크로 시작 → 사전 구간에서 대회 점수 → 팀장이 고르게 고르는 형태(멸망전) · 포지션 중요 · 가중치는 가정값으로)
//   계산 = tourney.js(TNC.ptCfg·playerPts·teamPts·autoAssign·suggestCap · 앱과 같은 파일) · 자료 = 대회 칸 pts/{계정}·pcfg · 규칙 변경 없음(대회 칸 = 운영자 쓰기)
//   평가전 = 이 서버 내전 기록(S.allDays · 최근 evDays일 · 협곡 대회면 협곡 판만)의 승패 + 협곡 포지션 판 수(주 포지션 추천)
//   ⚠️ 공식 랭크는 지금 운영진이 입력(앱이 v0.1.114부터 안 올림) → 2단계 = 앱 「참가 신청」이 자기 랭크·포지션을 자동으로
let TAUTO = null, TAUTO_ALL = false, TAUTO_POT = true, TPQ = '';   // 🧺 2026-12-11 자동 배치 기본 = 묶음마다 한 명
function tnEvs(t) {
  const all = S.allDays; if (!all) { if (!tnEvs._busy) { tnEvs._busy = true; loadAllDays().then(() => { tnEvs._busy = false; renderTourDetail(); }).catch(() => { tnEvs._busy = false; }); } return null; }
  // 🧮 2026-12-08 = 이긴 판 수가 아니라 상대 팀 실력에 비해 이겼나(TNC.evBuild) · 대회 경기(기록 series.tid) = tw배 · 실력 = 이 대회 참가자 칸 → 없으면 앱이 올린 랭크
  const c = TNC.ptCfg(t), from = erDay(c.evDays), PP = t.pts || {}, key = TSEL + '|' + JSON.stringify([c.evDays, c.game, c.tw, c.hiMin, c.hiMax, c.hiK, c.decN, c.flexAdj, c.selfW]) + '|' + Object.keys(all).length + '|' + Object.keys(PP).length + '|' + !!S.ratings;
  if (tnEvs._k === key) return tnEvs._v;
  const sc = {}, str = k => { if (k in sc) return sc[k]; const a = PP[k] ? null : (S.ratings ? tnAppRank(k) : null); return (sc[k] = TNC.basePts(PP[k] || a || null, c)); };
  const games = [], pos = {};
  for (const [day, kinds] of Object.entries(all)) { if (day < from) continue;
    for (const g of Object.values((kinds || {}).matches || {})) {
      if (!g || !g.winner || (g.game === 'sr') !== (c.game === 'sr')) continue;
      const ids = g.ids || {}, rows = Array.isArray(g.stats) ? g.stats : Object.values(g.stats || {});
      const side = x => (g[x] || []).map(nm => ids[nm]).filter(Boolean);
      games.push({ a: side('teamA'), b: side('teamB'), w: g.winner === 'teamA' ? 'a' : g.winner === 'teamB' ? 'b' : '', tm: !!(g.series && g.series.tid) || String(g.roomId || '').startsWith('tm_') });
      for (const k of [...side('teamA'), ...side('teamB')]) { const row = rows.find(r => r && r.puuid === k); if (row && row.pos) { const o = pos[k] = pos[k] || {}; o[row.pos] = (o[row.pos] || 0) + 1; } }
    } }
  const out = TNC.evBuild(games, str, c);
  for (const [k, o] of Object.entries(out)) o.pos = pos[k] || {};
  tnEvs._k = key; tnEvs._v = out; return out;
}
// 🧭 2026-12-07 본인이 앱에서 정한 주·부 포지션(accounts/{계정}/pos = "JUNGLE MIDDLE") — 참가자를 더할 때 이 값 · 기록으로 짐작해 채우던 것(tnTopPos)은 안 씀(롤 전적 라인 값이 틀릴 때가 있음)
const tnAccPos = k => { const v = String(((S.accounts || {})[k] || {}).pos || '').split(' '), P = TNC.POS; return { p1: P.includes(v[0]) ? v[0] : null, p2: P.includes(v[1]) && v[1] !== v[0] ? v[1] : null }; };
const tnTopPos = ev => { const e = Object.entries((ev && ev.pos) || {}).sort((a, b) => b[1] - a[1]); return e.length ? e[0][0] : null; };
function tnTeamPtsHtml(tm, t, EV, PC) {
  const r = TNC.teamPts(tm, t, EV), cap = Number(PC.cap) || 0, over = cap && r.sum > cap;
  const pos = PC.game === 'sr' ? `<span class="tn-pp">${TNC.POS.map(x => `<i class="${r.dup.includes(x) ? 'dup' : r.missing.includes(x) ? '' : 'on'}" title="${TNC.POS_KO[x]}${r.dup.includes(x) ? ' · 겹침' : r.missing.includes(x) ? ' · 비어 있음' : ''}">${TNC.POS_KO[x]}</i>`).join('')}</span>` : '';
  return `<div class="tn-ptl${over ? ' over' : ''}"><span>대회 점수 <b>${r.sum}</b>${cap ? `<small> / 상한 ${cap}</small>` : ''}${r.unknown.length ? `<small class="no"> · 점수 모름 ${r.unknown.length}</small>` : ''}</span>${pos}</div>`
    + (cap ? `<div class="tn-capbar${over ? ' over' : ''}"><i style="width:${Math.min(100, r.sum / cap * 100)}%"></i></div>` : '');
}
function tnAutoRun(t) {
  const PC = TNC.ptCfg(t), PP = t.pts || {}, EV = tnEvs(t) || {}, teams = tnTeams(t), inTeam = {};
  const T = teams.map(tm => { const fixed = [];
    for (const [k, m] of Object.entries(tm.mem || {})) { if (!m) continue; inTeam[k] = m.r === 'sub' ? 'sub' : 'main';
      if (m.r === 'sub') continue; if (TAUTO_ALL && m.r !== 'cap') { inTeam[k] = 'free'; continue; }
      fixed.push({ k, pos: PC.game === 'sr' ? (m.pos || (PP[k] || {}).p1 || null) : null }); }
    return { id: tm.id, fixed }; });
  const free = Object.keys(PP).filter(k => !inTeam[k] || inTeam[k] === 'free');
  if (!free.length) return { err: TAUTO_ALL ? '다시 배치할 참가자가 없습니다' : '팀이 없는 참가자가 없습니다 · 참가 접수에서 참가자를 더하거나 「이미 넣은 선수도 다시」를 켜 주세요' };
  if (TAUTO_POT) return tnPotAssign(t);
  return TNC.autoAssign({ teams: T, free, pts: PP, evs: EV, cfg: PC, cap: PC.cap });
}
function tnAutoHtml(t) {
  if (!TAUTO) return '';
  const teams = tnTeams(t), PP = t.pts || {}, PC = TNC.ptCfg(t), A = TAUTO;
  if (A.err) return `<div class="tn-auto"><p class="tn-help">${esc(A.err)}</p><div class="row"><button class="btn sm" data-ta="autoclose">닫기</button></div></div>`;
  const nm = k => esc(tnPN(k, PP[k]));
  return `<div class="tn-auto"><div class="tn-auto-h"><b>자동 배치 미리 보기</b><span>팀 간 차이 <b>${A.spread}</b>점${PC.game !== 'sr' ? '' : tnMovedTx(A)}${A.over ? ` · <em class="bad">상한 넘김 ${A.over}점</em>` : ''}${A.left.length ? ` · 자리가 없어 남은 참가자 ${A.left.length}명` : ''}</span>`
    + `<label class="tn-ck" title="점수 순으로 팀 수만큼씩 끊은 묶음에서 팀마다 한 명씩(멸망전 방식) · 끄면 묶음 없이 점수 합만 맞춤"><input type="checkbox" data-ta="autopot"${TAUTO_POT ? ' checked' : ''}> 묶음마다 한 명씩</label><label class="tn-ck"><input type="checkbox" data-ta="autoall"${TAUTO_ALL ? ' checked' : ''}> 이미 넣은 선수도 다시(팀장만 고정)</label></div>`
    + `<div class="tn-auto-g">${teams.map(tm => `<div><b>${esc(tm.name)}</b><em>${A.sums[tm.id] != null ? A.sums[tm.id] : ''}</em><p>${(A.assign[tm.id] || []).map(x => `<span>${PC.game === 'sr' && x.pos ? `<i>${TNC.POS_KO[x.pos]}</i>` : ''}${nm(x.k)}</span>`).join('') || '<span class="mute">더할 사람 없음</span>'}</p></div>`).join('')}</div>`
    + `<div class="row"><button class="btn sm" data-ta="auto">다시 섞기</button><button class="btn sm gold" data-ta="autoapply">적용</button><button class="btn sm" data-ta="autoclose">닫기</button><span class="tn-help" style="margin:0">적용한 뒤에도 끌어 놓기로 고칠 수 있습니다 · 팀장·이미 넣은 선수는 그대로${TAUTO_ALL ? '(팀장만)' : ''}</span></div></div>`;
}
// 🎲 v0.1.353 운영 내전 판 짜기 — 참가자 중 이번 판에 뛸 사람(꼭 넣기·빼기·접속 중만) → 경기 수·팀 인원·판 수 방식(선승 N / 고정 N판) · 같은 팀 반복 피하기
//   미리 보기 = TNC.ihPick(지난 판 쉰 사람 → 덜 뛴 사람) + TNC.autoAssign(팀 2×경기 · 점수 고르게 · 포지션 · 짝 반복 벌점) → 합이 가까운 팀끼리 경기로 · 선수 두 명을 차례로 누르면 자리 바꿈
//   확정 = teams/r{판}m{경기}a|b(이름 = 팀장 「○○ 팀」 · 팀장 = 그 팀 점수 1위 · mem.pos) + matches/r{판}m{경기} = { r, i, a, b, bo | fix } · 그 뒤 「경기 방 모두 열기」는 대회와 같음
let IHS = { sel: {}, k: 0, size: 5, mode: 'bo', n: 1, pw: 6, online: false, keep: false, pv: null, sw: null };
const tnOnline = k => { const p = (S.presence || {})[k]; return !!(p && Date.now() - (p.at || 0) < 2 * 60 * 1000); };
function tnIhPlan(t, PC, EV) {
  const H = TNC.ihHistory(t), r = (H.last || 0) + 1, keys = Object.keys(t.pts || {});
  const pool = keys.filter(k => IHS.sel[k] !== 'out' && (!IHS.online || tnOnline(k) || IHS.sel[k] === 'pin'));
  const size = Math.min(5, Math.max(1, Number(IHS.size) || 5)), kAuto = Math.floor(pool.length / (size * 2)), k = IHS.k ? Math.min(Number(IHS.k), kAuto) : kAuto;
  return { H, r, keys, pool, size, kAuto, k };
}
function tnIhBuild(t, PC, EV) {
  const P = tnIhPlan(t, PC, EV); if (!P.k) return null;
  const pin = P.pool.filter(k => IHS.sel[k] === 'pin'), pick = TNC.ihPick({ keys: P.pool, need: P.k * P.size * 2, hist: P.H, pin });
  const T = Array.from({ length: P.k * 2 }, (_, i) => ({ id: 'x' + i, fixed: [] }));
  const A = TNC.autoAssign({ teams: T, free: pick.play, pts: t.pts || {}, cfg: PC, evs: EV, size: P.size, pairs: P.H.pairs, pairW: Number(IHS.pw) || 0 });
  const list = T.map(x => ({ mem: A.assign[x.id] || [], sum: A.sums[x.id] })).sort((a, b) => b.sum - a.sum);
  const matches = []; for (let i = 0; i < P.k; i++) matches.push([list[i * 2], list[i * 2 + 1]]);
  return { r: P.r, size: P.size, mode: IHS.mode, n: Math.max(1, Math.min(9, Number(IHS.n) || 1)), matches, bench: pick.bench.concat(A.left || []), rep: A.rep || 0 };
}
function tnIhKeep(t) {   // 지난 판 팀 그대로(같은 상대)
  const H = TNC.ihHistory(t); if (!H.last) return null; const R = TNC.resolve(t), L = R.byRound[H.last - 1]; if (!L) return null;
  const memOf = tid => Object.entries((t.teams[tid] || {}).mem || {}).filter(([, v]) => v && v.r !== 'sub').map(([k, v]) => ({ k, pos: v.pos || null }));
  return { r: H.last + 1, size: 5, mode: IHS.mode, n: Math.max(1, Math.min(9, Number(IHS.n) || 1)), matches: L.matches.map(m => [{ mem: memOf(m.a), sum: null }, { mem: memOf(m.b), sum: null }]), bench: [], rep: 0, keep: true };
}
function tnIhHtml(t, PC, EV, R) {
  const P = tnIhPlan(t, PC, EV), nm = k => esc(tnPN(k, (t.pts || {})[k])), sr = PC.game === 'sr';
  const pv = IHS.pv && IHS.pv.r === P.r ? IHS.pv : null, live = t.st === 'live';
  const chip = k => { const s = IHS.sel[k] || '', g = P.H.played[k] || 0, sat = P.H.satLast(k), on = tnOnline(k);
    return `<button class="ih-p ${s}" data-ta="ihsel" data-k="${esc(k)}" title="누르면 자동 → 꼭 넣기 → 빼기"><i class="dot${on ? ' on' : ''}"></i><b>${nm(k)}</b><small>${g}판${sat ? ' · 지난 판 쉼' : ''}</small>${s === 'pin' ? '<em>꼭</em>' : s === 'out' ? '<em>빼기</em>' : ''}</button>`; };
  const opt = (v, cur) => v === cur ? ' selected' : '';
  let h = `<div class="sec card ih-set"><div class="ih-h"><b>${P.r}판째 짜기</b><span class="mute">참가자 ${P.keys.length}명 · 이번 판에 뛸 수 있는 사람 ${P.pool.length}명${IHS.online ? '(접속 중만)' : ''}</span></div>`
    + `<div class="ih-row"><label>경기 수<select data-ih="k"><option value="0"${opt(0, Number(IHS.k))}>자동(${P.kAuto}경기)</option>${Array.from({ length: Math.max(P.kAuto, 1) }, (_, i) => i + 1).map(n => `<option value="${n}"${opt(n, Number(IHS.k))}>${n}경기</option>`).join('')}</select></label>`
    + `<label>팀 인원<select data-ih="size">${[5, 4, 3, 2, 1].map(n => `<option value="${n}"${opt(n, Number(IHS.size))}>${n}명</option>`).join('')}</select></label>`
    + `<label>판 수<select data-ih="mode"><option value="bo"${opt('bo', IHS.mode)}>선승(먼저 이기면 끝)</option><option value="fix"${opt('fix', IHS.mode)}>고정(승패 상관없이)</option></select><select data-ih="n">${Array.from({ length: 9 }, (_, i) => i + 1).map(n => `<option value="${n}"${opt(n, Number(IHS.n))}>${IHS.mode === 'fix' ? n + '판' : n === 1 ? '단판' : n + '판 선승'}</option>`).join('')}</select></label>`
    + `<label>같은 팀 반복<select data-ih="pw"><option value="0"${opt(0, Number(IHS.pw))}>상관없음</option><option value="6"${opt(6, Number(IHS.pw))}>덜 겹치게</option><option value="15"${opt(15, Number(IHS.pw))}>최대한 피하기</option></select></label>`
    + `<label class="ih-ck"><input type="checkbox" data-ih="online"${IHS.online ? ' checked' : ''}> 지금 접속 중인 사람만</label></div>`
    + `<p class="tn-help">이번 판 = ${P.k ? `<b>${P.k}경기 · ${P.k * P.size * 2}명</b>` : '<b>사람이 모자랍니다</b>'}${P.pool.length > P.k * P.size * 2 ? ` · 남는 ${P.pool.length - P.k * P.size * 2}명은 대기(지난 판에 쉰 사람·판을 덜 뛴 사람이 먼저 들어감)` : ''} · 선수 칸을 누르면 자동 → <b>꼭 넣기</b> → <b>빼기</b></p>`
    + `<div class="ih-pool">${P.keys.map(chip).join('') || '<span class="mute">참가자가 없습니다 · 「1 참가 접수」에서 넣어 주세요</span>'}</div>`
    + `<div class="row" style="margin-top:12px"><button class="btn gold" data-ta="ihgen"${P.k ? '' : ' disabled'}>${pv ? '다시 섞기' : '팀 짜기 미리 보기'}</button>${P.H.last ? '<button class="btn" data-ta="ihkeep" title="지난 판의 두 팀·상대를 그대로 한 판 더">지난 판 팀 그대로</button>' : ''}</div></div>`;
  if (pv) {
    const ptsOf = x => { const p = (t.pts || {})[x.k]; return p ? TNC.playerPts(p, sr ? x.pos : null, PC, EV[x.k]) : null; };
    const side = (tm, cls, mi, si) => `<div class="ih-t ${cls}"><div class="ih-tt">${cls === 'a' ? '1팀' : '2팀'}${tm.sum != null ? `<span class="num">${tm.sum}</span>` : ''}</div>${tm.mem.map((x, xi) => { const v = ptsOf(x), on = IHS.sw && IHS.sw.join() === [mi, si, xi].join();
      return `<button class="ih-m${on ? ' sw' : ''}" data-ta="ihsw" data-v="${mi}.${si}.${xi}">${sr && x.pos ? `<i>${TNC.POS_KO[x.pos]}</i>` : ''}<b>${nm(x.k)}</b><small>${v == null ? '?' : v}</small></button>`; }).join('')}</div>`;
    h += `<div class="sec card"><div class="ih-h"><b>미리 보기</b><span class="mute">${pv.keep ? '지난 판 팀 그대로' : `팀 간 점수 차이 최대 ${Math.max(...pv.matches.map(([a, b]) => a.sum != null && b.sum != null ? Math.abs(a.sum - b.sum) : 0)).toFixed(1)}점${pv.rep ? ` · 전에 같은 팀이었던 짝 ${pv.rep}쌍` : ''}`} · 선수 두 명을 차례로 누르면 자리를 바꿉니다</span></div>`
      + `<div class="ih-ms">${pv.matches.map(([a, b], mi) => `<div class="ih-mt"><div class="ih-mh">${P.r}판째 ${mi + 1}경기<span>${pv.mode === 'fix' ? `고정 ${pv.n}판` : TNC.BO_KO(pv.n * 2 - 1)}</span></div><div class="ih-two">${side(a, 'a', mi, 0)}${side(b, 'b', mi, 1)}</div></div>`).join('')}</div>`
      + (pv.bench.length ? `<p class="tn-help">대기 ${pv.bench.length}명 · ${pv.bench.map(nm).join(', ')}</p>` : '')
      + `<div class="row" style="margin-top:12px"><button class="btn gold" data-ta="ihsave">이 판 확정</button><button class="btn" data-ta="ihcancel">미리 보기 닫기</button>${live ? '' : '<span class="mute">내전을 시작해야(머리 「내전 시작」) 경기 방을 열 수 있습니다</span>'}</div></div>`;
  }
  return h;
}
function tnIhInit(box, t) {
  box.querySelectorAll('[data-ih]').forEach(el => el.onchange = () => { const k = el.dataset.ih; IHS[k] = el.type === 'checkbox' ? el.checked : el.value; if (k !== 'n') IHS.pv = null; renderTourDetail(); });
}
function tnIhLeft(t, R, only) {
  const rows = (R.standings || []).slice(0, 40);
  return (only ? '' : '<p class="tn-sub">개인 순위</p>') + `<div class="tw"><table><thead><tr><th>#</th><th>선수</th><th>판</th><th>승</th><th>패</th><th>승률</th></tr></thead><tbody>${rows.map(p => `<tr><td>${p.rank}</td><td>${esc(p.name)}</td><td>${p.g}</td><td>${p.w}</td><td>${p.l}</td><td>${p.g ? Math.round(p.w / p.g * 100) + '%' : '-'}</td></tr>`).join('') || '<tr><td colspan="6" class="mute">아직 끝난 판이 없습니다</td></tr>'}</tbody></table></div>`
    + (only ? '' : R.byRound.slice().reverse().map(rd => `<p class="tn-sub" style="margin-top:14px">${esc(rd.name)}</p><div class="tn-rows">${rd.matches.map(m => { const c = x => m.win ? (m.win === x.id ? 'win' : 'lose') : ''; return `<div class="tn-row${TMSEL === m.id ? ' sel' : ''}" data-bm="${esc(m.id)}"><b class="${c(m.ta)}">${esc(m.ta.name)}</b><em>${m.games.length ? m.sa + ' : ' + m.sb : 'vs'}</em><b class="${c(m.tb)}">${esc(m.tb.name)}</b><small>${esc(m.mode)}${m.state === 'done' ? (m.how === 'draw' ? ' · 무승부' : ' · 끝') : m.state === 'live' ? ' · 진행 중' : ''}</small></div>`; }).join('')}</div>`).join(''));
}
function tnIhAct(b, t, a) {
  const PC = TNC.ptCfg(t), EV = tnEvs(t) || {};
  if (a === 'ihsel') { const k = b.dataset.k, s = IHS.sel[k] || ''; IHS.sel[k] = s === '' ? 'pin' : s === 'pin' ? 'out' : ''; if (!IHS.sel[k]) delete IHS.sel[k]; IHS.pv = null; return renderTourDetail(); }
  if (a === 'ihgen') { IHS.pv = tnIhBuild(t, PC, EV); IHS.sw = null; if (!IHS.pv) toast('이번 판에 뛸 사람이 모자랍니다', true); return renderTourDetail(); }
  if (a === 'ihkeep') { IHS.pv = tnIhKeep(t); IHS.sw = null; return renderTourDetail(); }
  if (a === 'ihcancel') { IHS.pv = null; IHS.sw = null; return renderTourDetail(); }
  if (a === 'ihsw') { const v = b.dataset.v.split('.').map(Number); if (!IHS.sw) { IHS.sw = v; return renderTourDetail(); }
    const [m1, s1, x1] = IHS.sw, [m2, s2, x2] = v, T1 = IHS.pv.matches[m1][s1].mem, T2 = IHS.pv.matches[m2][s2].mem, p1 = T1[x1], p2 = T2[x2];
    if (p1 && p2 && p1 !== p2) { T1[x1] = { k: p2.k, pos: p1.pos }; T2[x2] = { k: p1.k, pos: p2.pos }; for (const [mi, si] of [[m1, s1], [m2, s2]]) { const tm = IHS.pv.matches[mi][si]; tm.sum = tm.mem.reduce((acc, x) => { const p = (t.pts || {})[x.k], v2 = p ? TNC.playerPts(p, PC.game === 'sr' ? x.pos : null, PC, EV[x.k]) : null; return acc == null || v2 == null ? null : Math.round((acc + v2) * 10) / 10; }, 0); } }
    IHS.sw = null; return renderTourDetail(); }
  if (a === 'ihsave') { const pv = IHS.pv; if (!pv) return; const H = TNC.ihHistory(t); if (pv.r !== H.last + 1) return toast('그새 다른 판이 생겼습니다 · 다시 짜 주세요', true);
    const up = {}, nm = k => tnPN(k, (t.pts || {})[k]).slice(0, 30);
    pv.matches.forEach(([A, B], i) => { const mid = `r${pv.r}m${i}`;
      [[A, 'a'], [B, 'b']].forEach(([tm, sd]) => { const ranked = tm.mem.map(x => ({ x, v: TNC.playerPts((t.pts || {})[x.k] || {}, PC.game === 'sr' ? x.pos : null, PC, EV[x.k]) || 0 })).sort((p, q) => q.v - p.v), cap = ranked.length ? ranked[0].x.k : null;
        const mem = {}; for (const x of tm.mem) mem[x.k] = Object.assign({ n: nm(x.k), r: x.k === cap ? 'cap' : '' }, x.pos ? { pos: x.pos } : {});
        up[`teams/${mid}${sd}`] = { name: (cap ? nm(cap) : '?').slice(0, 24) + ' 팀', seed: i * 2 + (sd === 'a' ? 1 : 2), mem }; });
      up[`matches/${mid}`] = Object.assign({ r: pv.r, i, a: `${mid}a`, b: `${mid}b` }, pv.mode === 'fix' ? { fix: pv.n } : { bo: pv.n * 2 - 1 }); });
    if (!confirm(`${pv.r}판째 ${pv.matches.length}경기를 확정할까요?${t.st === 'live' ? '\n확정한 뒤 「3 경기」에서 「경기 방 모두 열기」를 누르면 선수 앱이 자기 경기 방으로 들어갑니다.' : ''}`)) return;
    return tnDo(async () => { await api('PATCH', tnP(TSEL), up); await logIt({ act: 'ihround', target: TSEL, name: t.name, reason: `${pv.r}판째 ${pv.matches.length}경기` }); IHS.pv = null; IHS.sw = null; TVIEW = 'matches'; TMSEL = null; }, `${pv.r}판째를 확정했습니다`); }
  if (a === 'ihdel') { const H = TNC.ihHistory(t); if (!H.last) return; const ids = Object.keys(t.matches || {}).filter(id => (t.matches[id] || {}).r === H.last);
    if (ids.some(id => Object.keys((t.res || {})[id] || {}).length)) return toast('이 판에 기록된 결과가 있어 지울 수 없습니다 · 경기마다 「결과 빼기」 뒤에 지워 주세요', true);
    if (ids.some(id => S.tmr && S.tmr[tmRid(TSEL, id)])) return toast('이 판의 경기 방이 열려 있습니다 · 방을 먼저 닫아 주세요', true);
    if (!confirm(`${H.last}판째(${ids.length}경기)를 지울까요?`)) return;
    const up = {}; for (const id of ids) { up[`matches/${id}`] = null; up[`teams/${id}a`] = null; up[`teams/${id}b`] = null; }
    return tnDo(async () => { await api('PATCH', tnP(TSEL), up); await logIt({ act: 'ihround', target: TSEL, name: t.name, reason: `${H.last}판째 지움` }); TMSEL = null; }, `${H.last}판째를 지웠습니다`); }
}
// 📖 2026-12-07 점수 계산 쉬운 설명(사장님: 「계산법이 적혀 있긴 한데 어려움」) — 말 + 지금 설정으로 계산한 예시 한 사람
let TPFL = 'all', TPFQ = '', TQH = false;   // 참가자 표 거르기·찾기
function tnPfApply() {   // 참가자 표 = 거르기·찾기에 안 맞는 줄 숨김
  const q = TPFQ.trim().toLowerCase().replace(/\s/g, ''); let n = 0, all = 0;
  const vis = {};
  document.querySelectorAll('.tn-pt tbody tr[data-k]').forEach(tr => { all++; const ok = (TPFL === 'all' || (' ' + (tr.dataset.f || '') + ' ').includes(' ' + TPFL + ' ')) && (!q || (tr.dataset.n || '').includes(q)); tr.hidden = !ok; vis[tr.dataset.k] = ok; if (ok) n++; });
  document.querySelectorAll('.tn-pt tbody tr.ped').forEach(tr => { tr.hidden = !(vis[tr.dataset.of] && TPED.has(tr.dataset.of)); });   // 🧾 고치기 칸 = 그 줄이 보이고 펼쳤을 때만
  const c = $('tn-pfn'); if (c) c.textContent = n === all ? '' : n ? `${n}명 보임` : '맞는 사람이 없습니다';
  document.querySelectorAll('[data-pfl]').forEach(b => b.classList.toggle('on', b.dataset.pfl === TPFL));
}
let TCSET = false;   // 「계산 방법 바꾸기」 펼침(다시 그려도 유지)
// 🧮 2026-12-08 점수 칸 마우스 = 계산 단계(랭크 → 기록 → 조정 → 포지션)
function tnWhyTx(p, PC, ev) {
  const b = TNC.baseWhy(p, PC); if (!b) return '티어를 넣으면 계산합니다';
  const L = [];
  if (b.ms) L.push(`아수라장 점수 ${b.v}`);
  else if (b.only === 'hi') L.push(`지금 언랭 · 최고 ${b.hi}점${b.self ? '(신청 글 · 확인 전)' : ''}에서 ${b.self ? 6 : 4}점 낮게 = ${b.v}`);
  else if (b.only === 'cur') L.push(`지금 티어 ${b.cur}점${b.flex ? `(자유 랭크뿐 ${PC.flexAdj})` : ''}`);
  else L.push(`지금 ${b.cur}점${b.flex ? `(자유 랭크뿐 ${PC.flexAdj})` : ''} · 최고 ${b.hi}점${b.self ? '(신청 글 · 지금+1티어까지)' : ''} → 최고 ${Math.round(b.w * 100)}%${b.n != null ? ` (이번 시즌 ${b.n}판${b.dec ? ' · 많이 했는데 2티어+ 낮음 = 내려옴' : ''}${b.self ? ' · 신고라 반' : ''})` : ' (판 수 모름)'} = ${b.v}`);
  const e = TNC.evOf(p, ev, PC); if (e) L.push(`기록 보정 ${e > 0 ? '+' : ''}${e}`);
  if (Number(p.adj)) L.push(`운영진 조정 ${p.adj > 0 ? '+' : ''}${p.adj}${p.why ? ' (' + p.why + ')' : ''}`);
  if (PC.game === 'sr') L.push('포지션별 ' + TNC.POS.map(x => { const lv = TNC.posLv(p, x); return `${TNC.POS_KO[x]} ${lv < 0 ? '' : TNC.LV_KO[lv] + ' '}${TNC.playerPts(p, x, PC, ev)}`; }).join(' · '));
  return L.join(' → ');
}
// 🧭 2026-12-12 포지션별 점수 줄(사장님: 「각자 포지션에 대한 점수」) · 색 = 숙련(주 금색 · 부 청록 · 경험 흐림 · 안 해 봄 빨강)
function tnPp5(p, PC, ev) { return `<span class="pp5">${TNC.POS.map(x => { const lv = TNC.posLv(p, x), v = TNC.playerPts(p, x, PC, ev); return `<i class="l${lv < 0 ? 'u' : lv}" title="${TNC.POS_KO[x]} · ${lv < 0 ? '포지션 정보 없음(감점 없음)' : TNC.LV_KO[lv]} · ${v}점">${TNC.POS_KO[x][0]}<b>${v == null ? '?' : Math.round(v)}</b></i>`; }).join('')}</span>`; }
// 자동 배치 결과 → 「포지션 옮김」 글
function tnMovedTx(A) { const L = [A.sub ? `부 ${A.sub}명` : '', A.exp ? `경험 ${A.exp}명` : '', A.off ? `<em class="bad">안 해 본 포지션 ${A.off}명</em>` : ''].filter(Boolean); return L.length ? ` · 포지션 옮김 ${L.join(' · ')}` : ' · 모두 주 포지션'; }
// 🧭 포지션 수급표 = 팀 수만큼 필요 · 주/부/경험으로 채울 수 있나
function tnSupplyHtml(t, PC, nT0) {
  if (PC.game !== 'sr') return '';
  const PP = t.pts || {}, ks = Object.keys(PP), nT = nT0 || tnTeams(t).length || Math.floor(ks.length / TNC.MAIN_MAX); if (nT < 2) return '';
  const unk = ks.filter(k => TNC.posLv(PP[k], 'TOP') < 0).length;
  const rows = TNC.POS.map(x => { let a = 0, b = 0, e = 0; for (const k of ks) { const lv = TNC.posLv(PP[k], x); if (lv === 0) a++; else if (lv === 1) b++; else if (lv === 2) e++; }
    const st = a >= nT ? `<em class="ok">주로 충분${a > nT ? ` · ${a - nT}명 남음` : ''}</em>` : a + b >= nT ? `<em class="warn">주 ${nT - a}명 모자람 → 부에서</em>` : a + b + e >= nT ? `<em class="warn">부까지 ${nT - a - b}명 모자람 → 경험에서</em>` : `<em class="bad">안 해 본 사람 ${nT - a - b - e}명 필요</em>`;
    return `<tr class="${a >= nT ? '' : a + b >= nT ? 'w' : 'b'}"><th>${TNC.POS_KO[x]}</th><td>${a}</td><td>${b}</td><td>${e}</td><td>${st}</td></tr>`; }).join('');
  return `<details class="tn-sup"${a0(nT, ks, PP) ? ' open' : ''}><summary><b>포지션 수급</b><span class="mute">팀 ${nT}개 = 포지션마다 ${nT}명 필요${unk ? ` · 포지션 정보 없는 사람 ${unk}명(신청 포지션 또는 「라이엇 정보 받기」로 채워짐)` : ''}</span></summary><table><thead><tr><th></th><th title="신청 주 포지션 · 없으면 최근 랭크에서 가장 많이 간 곳">주</th><th title="신청 부 포지션 · 최근 랭크 30%+">부</th><th title="최근 랭크 15판 중 3판+">경험</th><th></th></tr></thead><tbody>${rows}</tbody></table><p class="tn-help">모자란 포지션은 팀 짜기 전에 「갈 수 있는 분?」 하고 물어 주·부 포지션을 고쳐 두면 자동 배치가 그대로 씁니다 · 안 물어도 자동 배치가 부 → 경험 → 안 해 봄 순서로 옮기고 팀마다 고르게 나눕니다</p></details>`;
}
const a0 = (nT, ks, PP) => TNC.POS.some(x => ks.filter(k => TNC.posLv(PP[k], x) === 0).length < nT);   // 모자란 포지션이 있으면 펼쳐 둠
function tnPtsHtml(t, PC, EV) {
  const PP = t.pts || {}, lock = !!(t.pcfg && t.pcfg.lock), dis = lock ? ' disabled' : '', sr = PC.game === 'sr', teamOf = {}, IHp = t.fmt === 'ih';
  for (const tm of tnTeams(t)) for (const k of Object.keys(tm.mem || {})) teamOf[k] = tm.name;
  const tierOpt = (v, lab) => `<option value="">${lab}</option>` + TNC.TIERS.map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${TNC.TIER_KO[x]}</option>`).join('');
  const divOpt = v => [1, 2, 3, 4].map(d => `<option value="${d}"${Number(v || 4) === d ? ' selected' : ''}>${['I', 'II', 'III', 'IV'][d - 1]}</option>`).join('');
  const posOpt = (v, lab) => `<option value="">${lab}</option>` + TNC.POS.map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${TNC.POS_KO[x]}</option>`).join('');
  const hiT = x => ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x);
  const rows = Object.entries(PP).map(([k, p]) => ({ k, p: p || {}, v: TNC.playerPts(p || {}, sr ? (p || {}).p1 : null, PC, EV[k]) })).sort((a, b) => (a.v == null ? -1 : 0) - (b.v == null ? -1 : 0) || (b.v || 0) - (a.v || 0));
  const nm = k => esc(tnPN(k, PP[k]));
  const RK = tnRatings(), fillN = RK ? tnFillable(t).length : 0;   // 🏆 앱이 올린 공식 랭크
  const srcTx = (k, p) => { const a = RK ? tnAppRank(k) : null; if (p.src === 'app') return `<small class="src app" title="앱이 롤 클라이언트에서 읽어 올린 공식 랭크${p.qx ? ' · ' + esc(p.qx) : ''}">앱 확인 ${p.sa ? esc(fmt(p.sa).split(' ')[0]) : ''}${p.un ? ' · 언랭' : ''}</small>`;
    if (p.src === 'riot') return `<small class="src riot" title="라이엇 공식 정보로 채운 현재 티어${p.qx ? ' · ' + esc(p.qx) : ''} · 최고 티어는 라이엇이 주지 않아 직접 넣어 주세요">라이엇 확인 ${p.sa ? esc(fmt(p.sa).split(' ')[0]) : ''}${p.un ? ' · 언랭' : ''}</small>`;
    if (p.src === 'admin') return `<small class="src" title="운영진이 고친 값 · 「앱 랭크로 채우기」에서 빠짐${a ? ' · 앱 랭크: ' + esc(TNC.TIER_KO[a.t || a.ht] || '') : ''}">직접 입력</small>`;
    return a ? '<small class="src">앱 랭크 있음</small>' : (p.t ? '' : `<small class="src no" title="「라이엇 정보 받기」로 채우거나 직접 넣어 주세요">랭크 미확인</small>`); };
  const EVp = EV || {}, POTS = tnPots(t, PC, EVp), LINK = tnLinkable(t);
  // ✂️ 2026-12-18 사장님: 「참가 접수 설명·점수 계산 방법 칸은 필요 없음」 → 큰 설명 칸(tnCalcEasy)·게임 고르기(= 「이 대회 설정」에 있음) 뺌 · 상한·확정·계산 바꾸기만 참가자 칸 아래 한 줄로
  const cfgRow = `<div class="tn-pfoot"><span class="tn-capl">팀 점수 상한<span class="u"><input class="in" type="number" step="1" min="0" max="999" value="${PC.cap || ''}" placeholder="없음" data-pc="cap"${dis}>점</span></span><button class="btn sm" data-ta="pcap"${dis} title="자동 배치로 가장 고르게 짰을 때 가장 높은 팀 합 = 이 상한이면 모든 팀을 짤 수 있음">자동 제안</button><span class="sp"></span></div>`
    + `<details class="tn-cset"${TCSET ? ' open' : ''}><summary>점수 계산 바꾸기 <small>보통은 그대로 두세요</small></summary>`
    + `<div class="tn-pcg">`
    + `<div class="tn-pcb"><h4>랭크<small>최고 티어를 얼마나 믿을지</small></h4><label title="이번 시즌 랭크 0판일 때">판 0일 때 최고<span class="u"><input class="in" type="number" step="5" min="0" max="100" value="${Math.round(PC.hiMax * 100)}" data-pc="hiMax"${dis}>%</span></label><label title="판이 아주 많을 때(이 값에 가까워짐)">판 많을 때 최고<span class="u"><input class="in" type="number" step="5" min="0" max="100" value="${Math.round(PC.hiMin * 100)}" data-pc="hiMin"${dis}>%</span></label><label title="이 판 수에서 두 값의 가운데">가운데 판 수<span class="u"><input class="in" type="number" step="1" min="1" max="200" value="${PC.hiK}" data-pc="hiK"${dis}>판</span></label><label title="이 판 넘게 했는데 최고가 2티어 이상 높으면 = 내려온 것(최고를 덜 믿음)">내려옴 기준<span class="u"><input class="in" type="number" step="5" min="0" max="500" value="${PC.decN}" data-pc="decN"${dis}>판</span></label><label title="솔로 랭크가 없어 자유 랭크 티어를 쓸 때">자유 랭크만<span class="u"><input class="in" type="number" step="1" min="-16" max="0" value="${PC.flexAdj}" data-pc="flexAdj"${dis}>점</span></label><label title="최고 티어가 신청 글에 적은 것뿐일 때 위 비율에 곱함 · 앱으로 확인되면 그대로">신고 최고 티어<span class="u"><input class="in" type="number" step="10" min="0" max="100" value="${Math.round(PC.selfW * 100)}" data-pc="selfW"${dis}>%</span></label></div>`
    + `<div class="tn-pcb"><h4>기록 보정</h4><label>기간<span class="u"><input class="in" type="number" step="1" min="1" max="365" value="${PC.evDays}" data-pc="evDays"${dis}>일</span></label><label title="대회 경기 한 판을 내전 몇 판처럼 셀지">대회 경기 무게<span class="u"><input class="in" type="number" step="0.1" min="1" max="3" value="${PC.tw}" data-pc="tw"${dis}>배</span></label></div>`
    + (sr ? `<div class="tn-pcb wide"><h4>포지션 가중치<small>점수에 곱함</small></h4><div class="tn-pwg">${TNC.POS.map(x => `<label>${TNC.POS_KO[x]}<input class="in" type="number" step="0.01" min="0.6" max="1.4" value="${PC.w[x]}" data-pw="${x}"${dis}></label>`).join('')}</div></div>`
      + `<div class="tn-pcb"><h4>포지션 감점<small>주 포지션이 아닐 때</small></h4><label>부 포지션<span class="u"><input class="in" type="number" step="1" max="0" min="-30" value="${PC.sub}" data-pc="sub"${dis}>점</span></label><label title="최근 랭크 15판 중 3판 넘게 간 포지션">경험 있음<span class="u"><input class="in" type="number" step="1" max="0" min="-30" value="${PC.exp}" data-pc="exp"${dis}>점</span></label><label>안 해 봄<span class="u"><input class="in" type="number" step="1" max="0" min="-30" value="${PC.off}" data-pc="off"${dis}>점</span></label></div>` : '')
    + `</div>`
    + `<div class="tn-pcf"><button class="btn sm" data-ta="pdef"${dis}>가정값으로</button><span class="tn-help warn">가중치·감점은 가정값입니다(정글·미드·원딜 조금 높게 · 서폿 조금 낮게 · 원딜은 솔로랭크 2천여 판 라인전 결과로 올림) · 대회를 치르며 고쳐 주세요</span></div>`
    + `</details>`;
  const q = TPQ.trim().toLowerCase().replace(/\s/g, ''), cand = q ? people(true).filter(x => PKEY.test(x.key) && !PP[x.key] && ((S.accounts || {})[x.key] || {}).pub > 0 && (x.name + '#' + x.tag).toLowerCase().replace(/\s/g, '').includes(q)).slice(0, 8) : [];
  const inTeams = tnTeams(t).flatMap(tm => Object.keys(tm.mem || {})).filter(k => !PP[k]).length;
  const ridQ = tnRidSplit(TPQ) && !tnRidFind(t, TPQ) && !cand.some(x => tnRidNorm(x.name + '#' + x.tag) === tnRidNorm(TPQ)) ? tnRidSplit(TPQ) : null;
  // ➕ 2026-12-18 참가자 더하기 = 접지 않고 맨 위 한 칸(사장님: 「참가자 이 부분을 접어 놓지 말고 직관적으로」) · 왼쪽 회원에서 고르기 · 오른쪽 신청 명단 붙여넣기 + 한 명 더하기
  const one = `<div class="tn-padd"><input id="tn-pq" class="in" placeholder="이름#태그 또는 이름 검색" value="${esc(TPQ)}" autocomplete="off"${dis}>${ridQ ? `<button class="btn sm gold" data-ta="pxadd"${dis} title="앱 계정이 있으면 그 계정 · 없으면 라이엇 아이디로">＋ ${esc(ridQ.n)}<small>#${esc(ridQ.t)}</small> 참가자로</button>` : ''}${cand.map(x => `<button class="btn sm" data-ta="padd" data-k="${esc(x.key)}"${dis}>＋ ${esc(x.name)}<small>#${esc(x.tag)}</small></button>`).join('')}${q && !cand.length && !ridQ ? `<span class="mute">${/#/.test(TPQ) ? '「이름#태그」 모양으로 적어 주세요' : '앱 계정이 없으면 「이름#태그」로 적어 주세요'}</span>` : ''}</div>`;
  const mem = tnMemHtml(t, dis);
  const add = `<div class="sec card tn-addc"><div class="tn-pc-h"><b>참가자 더하기</b>${lock ? '<span class="mute">점수 확정 중 · 「확정 풀기」를 누르면 더할 수 있습니다</span>' : ''}<span class="sp"></span>${inTeams ? `<button class="btn sm" data-ta="pteams"${dis}>팀에 넣은 ${inTeams}명 모두 참가자로</button>` : ''}</div>`
    + `<div class="tn-addg${mem ? ' m' : ''}">${mem}<div class="tn-addp"><h4>신청 명단 붙여넣기<small>디스코드·카톡 신청 글 그대로 · 한 줄에 한 사람</small></h4>`
    + `<textarea id="tn-paste" class="in" rows="3" placeholder="예)\n1. 테스터#KR1 정글/미드\n2. 열여섯글자이름#KR1 탑"${dis}>${esc(TPASTE.txt || '')}</textarea><div class="row"><button class="btn sm gold" data-ta="ppaste"${dis}>명단으로 참가자 더하기</button><span class="tn-help">「탑/정글」 낱말 = 주·부 포지션 · 앱이 없어도 라이엇 아이디로 참가</span></div>`
    + `</div><div class="tn-add1"><h4>한 명 더하기<small>앱 계정 이름 검색 또는 이름#태그</small></h4>${one}</div></div>${tnResHtml(t)}</div>`;
  const known = rows.filter(r => r.v != null).length;
  // 🧾 2026-12-18 참가자 표 다시 짬(사장님: 「행이 안 맞고 정보가 너무 많음 · 정보는 없애지 말고 쉽게」) = 줄마다 두 줄 고정(칸마다 위·아래 한 줄씩) · 고치는 칸(티어·포지션·조정)은 「고치기」를 누르면 그 줄 아래 펼침
  //   방금 더한 사람 = 표 맨 위 + 「방금 더함」 · 맨 위 「최종 인원」 = 준비 상태(앱·입장 코드·동의) 수 = 누르면 그 사람만
  const NEW = tnNewKeys(t); if (NEW.size) rows.sort((a, b) => NEW.has(b.k) - NEW.has(a.k));
  const ST = {}; for (const r of rows) ST[r.k] = pStat(r.k, tnRidOf(r.k, r.p));
  // 🔎 2026-12-08 표 안에서 찾기·거르기(사장님: 많은 인원 관리) — 다시 그리지 않고 줄만 숨김(입력 중인 칸을 안 건드림) · 고른 거르기는 다시 그려도 유지
  const hasTm = !IHp && tnTeams(t).length > 0, fl = (k, p, v) => { const F = tnRiFlags(p), st = ST[k]; return [st.why, st.on ? 'on' : 'off', NEW.has(k) ? 'new' : '', v == null ? 'need' : '', sr && !p.p1 && !tnAccPos(k).p1 ? 'nopos' : '', hasTm && !teamOf[k] ? 'noteam' : '', p.ri && p.ri.nf ? 'nf' : '', F.rel === 'few' ? 'few' : '', F.smurf ? 'smurf' : '', ttCan(k) ? 'oc' : ''].filter(Boolean).join(' '); };
  const fN = { rdy: 0, xid: 0, link: 0, nopub: 0, code: 0, on: 0, off: 0, new: 0, need: 0, nopos: 0, noteam: 0, nf: 0, few: 0, smurf: 0, oc: 0 }; for (const r of rows) for (const x of fl(r.k, r.p, r.v).split(' ')) if (x) fN[x]++;
  if (TPFL !== 'all' && !fN[TPFL]) TPFL = 'all';
  const fChip = (x, lab, cls) => x === 'all' || fN[x] ? `<button class="${TPFL === x ? 'on' : ''}${cls ? ' ' + cls : ''}" data-pfl="${x}">${lab} <b>${x === 'all' ? rows.length : fN[x]}</b></button>` : '';
  const rdyBar = rows.length ? `<div class="tn-pfb tn-rdy"><span class="h">최종 인원</span>${fChip('all', '참가자')}${fChip('rdy', '준비됨', 'ok')}${fChip('nopub', '동의 전', 'warn')}${fChip('code', '입장 코드 필요', 'warn')}${fChip('link', '앱 있음 · 잇기 전', 'warn')}${fChip('xid', '앱 없음', 'warn')}<span class="sep"></span>${fChip('on', '지금 접속')}${fChip('off', '앱 꺼짐')}${fChip('new', '방금 더함')}`
    + `<small class="tl" title="앱 = 앱을 깔고 롤에 로그인한 계정 · 입장 코드 = 초대장으로 들어온 회원(커뮤니티 서버) · 동의 = 기록 공개 동의(대회 경기 방에 들어가려면 필요) · 접속은 시작 전엔 꺼져 있어도 됨">준비됨 = 앱 계정 + 기록 공개 동의${COMM && S.gate && S.gate.on === true ? ' + 입장 코드' : ''} · 접속은 시작 전엔 꺼져 있어도 됩니다</small></div>` : '';
  const fbar = rows.length >= 6 ? `<div class="tn-pfb"><input id="tn-pfq" class="in" placeholder="표에서 찾기 · 이름" value="${esc(TPFQ)}" autocomplete="off">${fChip('need', '티어 입력 필요', 'warn')}${fChip('nopos', '포지션 없음')}${fChip('noteam', '팀 미배정')}${fChip('nf', '아이디 못 찾음')}${fChip('few', '판 적음')}${fChip('smurf', '부계정?')}${fChip('oc', '오더 가능')}<span class="cnt" id="tn-pfn"></span></div>` : '';
  const supply = tnSupplyHtml(t, PC);
  const tierB = (tt, d, lp) => `<b>${esc(TNC.TIER_KO[tt] || tt)}${hiT(tt) ? (lp != null && lp !== '' ? ' ' + esc(lp) + 'LP' : '') : ' ' + ['I', 'II', 'III', 'IV'][(Number(d) || 4) - 1]}</b>`;
  const posB = (v, acc, lab) => v ? `<b>${TNC.POS_KO[v]}</b>` : acc ? `<span class="mute" title="참가자 칸은 비어 있고 본인이 앱에서 정한 포지션">본인 ${TNC.POS_KO[acc]}</span>` : `<span class="mute">${lab}</span>`;
  const NC = sr ? 7 : 6;
  const table = rows.length ? `<div class="tw tn-ptw"><table class="tn-pt"><thead><tr><th>선수 <small>준비 상태 = 앱 · ${COMM ? '입장 코드 · ' : ''}동의 · 접속</small></th><th>대회 점수</th><th>티어 <small>현재 · 최고</small></th>${sr ? '<th>포지션 <small>주 · 부</small></th>' : ''}<th title="라이엇 공식 정보 · 이번 시즌 랭크 + 최근 랭크 15판(포지션·많이 한 챔피언)">라이엇 · 최근 랭크</th><th title="기록 보정 = 우리 서버 내전·대회 경기에서 상대 팀 실력에 비해 이겼나 · 조정 = 운영진이 더하고 뺀 점수">기록 · 조정</th><th></th></tr></thead><tbody>${rows.map(({ k, p, v }) => { const ev = EV[k], st = ST[k], ap = tnAccPos(k), ed = TPED.has(k), K = esc(k);
      const acc = tnIsX(k) ? null : (S.accounts || {})[k], tg = acc ? acc.tag : p.tg, eo = TNC.evOf(p, ev, PC), fz = lock && p.evf != null, hasEv = !!(ev && ev.w + ev.l);
      const sTx = srcTx(k, p), qx = p.qx ? esc(p.qx) : '';
      return `<tr class="${v == null ? 'need' : ''}${NEW.has(k) ? ' pnw' : ''}" data-k="${K}" data-f="${fl(k, p, v)}" data-n="${esc(String(tnPN(k, p) + (p.rid ? ' ' + p.rid : '')).toLowerCase().replace(/\s/g, ''))}">`
        + `<td class="nm"><div class="l1">${ttMini(k)}<b>${nm(k)}</b>${tg ? `<small class="tg">#${esc(tg)}</small>` : ''}${NEW.has(k) ? '<em class="pnw-t">방금 더함</em>' : ''}${teamOf[k] ? `<small class="tm">${esc(teamOf[k])}</small>` : ''}</div><div class="l2">${pStatHtml(st)}</div></td>`
        + `<td class="pv" title="${esc(tnWhyTx(p, PC, ev))}"><div class="l1">${v == null ? '<span class="need">티어 입력 필요</span>' : `<b>${v}</b>${tnPotTag(POTS.m[k], POTS.nT)}`}</div><div class="l2">${v != null && sr ? tnPp5(p, PC, ev) : '<span class="mute">—</span>'}</div></td>`
        + `<td class="tq"${qx ? ` title="${qx}"` : ''}><div class="l1"><em>현재</em>${p.t ? tierB(p.t, p.d, p.lp) : p.un ? '<span class="mute">언랭</span>' : ''}${p.fq ? `<small class="tn-hs" title="솔로 랭크가 없어 자유 랭크 티어 · 점수는 ${PC.flexAdj}점">자유</small>` : ''}${sTx}</div>`
        + `<div class="l2"><em>최고</em>${p.ht ? tierB(p.ht, p.hd) : '<span class="mute">모름</span>'}${p.hs ? `<small class="tn-hs" title="신청 글에 적은 최고 티어 · 앱으로 확인 전이라 점수에 조금만(지금 +1티어까지 · 반만) · 앱 계정과 이으면 확인된 값으로 바뀜">신청 글</small>` : ''}${p.hsx ? `<small class="tn-hs bad" title="신청 글에는 ${esc(p.hsx)}라고 적었는데 앱으로 확인한 최고 티어가 1티어 넘게 낮음">신청 글 ${esc(p.hsx)} ≠</small>` : ''}</div></td>`
        + (sr ? `<td class="ps"><div class="l1"><em>주</em>${posB(p.p1, ap.p1, '없음')}${p.pr ? '<small class="tn-hs" title="신청 포지션이 없어 최근 랭크 15판에서 많이 간 포지션으로 채움">최근 판</small>' : ''}</div><div class="l2"><em>부</em>${posB(p.p2, ap.p2, '없음')}</div></td>` : '')
        + `<td class="ri">${tnRiHtml(k, p, dis)}</td>`
        + `<td class="ev"><div class="l1">${hasEv || fz ? `${hasEv ? `${ev.w}승 ${ev.l}패${ev.tg ? ` <small title="대회 경기 = ${PC.tw}배로 셈">대회 ${ev.tg}</small>` : ''}` : '기록'} <b class="${eo > 0 ? 'up' : eo < 0 ? 'dn' : ''}" title="${fz ? '점수 확정 때 고정한 값' : '상대 팀 실력에 비해 이겼나 · 판이 쌓일수록 크게 · 최대 ±' + PC.evMax}">${eo > 0 ? '+' : ''}${eo}${fz ? ' 고정' : ''}</b>` : '<span class="mute">기록 없음</span>'}</div>`
        + `<div class="l2">${Number(p.adj) ? `조정 <b class="${p.adj > 0 ? 'up' : 'dn'}">${p.adj > 0 ? '+' : ''}${esc(p.adj)}</b>${p.why ? ` <small title="${esc(p.why)}">${esc(p.why)}</small>` : ''}` : '<span class="mute">조정 없음</span>'}</div></td>`
        + `<td class="ac"><div class="l1"><button class="btn sm tn-edb${ed ? ' on' : ''}" data-ta="ped" data-k="${K}" title="티어·포지션·조정을 고치는 칸을 이 줄 아래에 펼침">고치기</button><button class="tn-ib" title="참가자에서 빼기" data-ta="pdel" data-k="${K}"${dis}>✕</button></div><div class="l2">${tnRiOne(k, p)}</div></td></tr>`
        + `<tr class="ped" data-of="${K}"${ed ? '' : ' hidden'}><td colspan="${NC}"><div class="tn-pedw">`
        + `<div class="f"><em>현재 티어</em><div class="tn-tier"><select class="in" data-pf="t" data-k="${K}"${dis}>${tierOpt(p.t, '티어')}</select>${hiT(p.t) ? `<input class="in lp" type="number" min="0" step="1" placeholder="LP" value="${p.lp != null ? esc(p.lp) : ''}" data-pf="lp" data-k="${K}"${dis}>` : `<select class="in dv" data-pf="d" data-k="${K}"${dis || (p.t ? '' : ' disabled')}>${divOpt(p.d)}</select>`}</div></div>`
        + `<div class="f"><em>최고 티어</em><div class="tn-tier"><select class="in" data-pf="ht" data-k="${K}"${dis}>${tierOpt(p.ht, '모름')}</select>${hiT(p.ht) ? '' : `<select class="in dv" data-pf="hd" data-k="${K}"${dis || (p.ht ? '' : ' disabled')}>${divOpt(p.hd)}</select>`}</div></div>`
        + (sr ? `<div class="f"><em>주 포지션</em><select class="in" data-pf="p1" data-k="${K}"${dis}>${posOpt(p.p1, ap.p1 ? '본인 ' + TNC.POS_KO[ap.p1] : '주')}</select></div><div class="f"><em>부 포지션</em><select class="in" data-pf="p2" data-k="${K}"${dis}>${posOpt(p.p2, ap.p2 ? '본인 ' + TNC.POS_KO[ap.p2] : '부')}</select></div>` : '')
        + `<div class="f"><em>조정</em><input class="in adj" type="number" step="0.5" min="-30" max="30" value="${p.adj ? esc(p.adj) : ''}" placeholder="±" data-pf="adj" data-k="${K}"${dis}></div><div class="f wide"><em>사유</em><input class="in" maxlength="40" placeholder="사유" value="${esc(p.why || '')}" data-pf="why" data-k="${K}"${dis}></div>`
        + `<div class="f tx"><em>랭크 출처</em><span>${sTx || '<span class="mute">—</span>'}${qx ? `<small class="src qx">${qx}</small>` : ''}</span></div>`
        + `${lock ? '<span class="mute">점수 확정 중 = 고칠 수 없음 · 「확정 풀기」 뒤에</span>' : ''}</div></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">참가자를 더하면 여기에서 준비 상태·티어·포지션·대회 점수를 봅니다</div>';
  const mainH = `<div class="sec card tn-pmain"><div class="tn-pc-h"><b>참가자</b><span class="mute">${rows.length}명 · 점수 있음 ${known}명${S.allDays ? '' : ' · 기록 불러오는 중'}${RK ? '' : ' · 앱 랭크 불러오는 중'}</span>${lock ? `<span class="tag gold">점수 확정 ${esc(fmt(t.pcfg.lock))}</span>` : ''}<span class="sp"></span>${rows.length ? (() => { const rn = rqList(t, false).length, lab = rn ? `라이엇 정보 받기 ${rn}명` : '라이엇 정보 받기'; return `<button class="btn sm${rn ? ' gold' : ''}" id="tn-rqb" data-lab="${lab}" data-ta="priot" title="라이엇 공식 정보로 이번 시즌 랭크·레벨·최근 랭크 15판(포지션·챔피언)을 받습니다 · 한 사람에 약 30초 · 이미 받은 사람(6시간 안)은 건너뜀">${RQ.run ? '멈추기' : lab}</button><button class="btn sm" data-ta="priotall"${RQ.run ? ' disabled' : ''} title="받은 사람도 처음부터 다시">모두 다시</button>`; })() : ''}${rows.length ? `<button class="btn sm${fillN ? ' gold' : ''}" data-ta="pfill"${dis} title="앱이 올린 공식 랭크(현재·최고)를 새로 받아 티어를 채웁니다 · 운영진이 직접 고친 사람은 빼고">앱 랭크로 채우기${fillN ? ' ' + fillN + '명' : ''}</button>` : ''}${rows.length ? `<button class="btn sm${lock ? '' : ' gold'}" data-ta="plock" title="확정하면 실수로 바뀌지 않게 잠김 · 대회를 시작하면 저절로 확정">${lock ? '확정 풀기' : '점수 확정'}</button>` : ''}</div><div class="tn-rq" id="tn-rq" hidden></div>`
    + (LINK.length ? `<div class="tn-link"><span>앱에 들어와 기록 공개에 동의한 참가자 <b>${LINK.length}명</b> · ${LINK.slice(0, 5).map(x => esc(x.n)).join(', ')}${LINK.length > 5 ? ' …' : ''}</span><button class="btn sm gold" data-ta="plink" title="점수는 그대로 · 대회 칸 번호만 앱 계정으로(점수를 잠근 뒤·대회 중에도 됨)">앱 계정과 잇기</button></div>` : '');
  const helpH = `<details class="tn-qh"><summary>표 보는 법</summary><p class="tn-help"><b>준비 상태</b> = 앱(앱을 깔고 롤 로그인한 계정) · 입장 코드(초대장으로 들어온 회원 · 커뮤니티 서버만) · 동의(기록 공개 · 대회 경기 방에 필요) · 접속(지금 앱 · 경기 방) — 칸에 마우스를 올리면 설명 · 티어·포지션·조정은 줄 끝 「고치기」 · 티어 = 앱을 쓰는 사람은 앱이 올린 공식 랭크(현재 · 이번·지난 시즌 최고) · 앱이 없는 사람은 「라이엇 정보 받기」로 현재 티어 · 최고 티어는 라이엇이 주지 않아 <b>신청 글에 적힌 티어</b>(「최고 다이아2」 등)를 읽어 조금만 반영하고 앱으로 확인되면 바뀜 · 직접 고치면 「직접 입력」으로 남고 자동으로 안 바뀝니다 · <b>묶음</b> = 점수 순으로 팀 수만큼씩 끊은 실력 묶음(팀마다 묶음 하나씩이면 고르게) · 점수 칸 아래 = <b>포지션별 점수</b>(주 크림 · 부 민트 · 경험 흐림 · 안 해 봄 빨강)</p></details>`;
  // 🧾 2026-12-18 사장님: 「세로로 너무 김 · 좌우를 더 활용 · 참가자 정보가 많음 · 폰도 고려」 = 넓은 화면(1500px+) = 왼쪽(더하기·최종 인원·포지션 수급·상한) | 오른쪽(참가자 표 · 준비 중이면 표만 안에서 스크롤)
  //   좁은 화면 = 한 줄씩(더하기 → 최종 인원·수급 → 참가자 표 → 상한) · .tn-pside = display:contents + order
  return `<div class="tn-plo"><aside class="tn-pside">${add}<div class="sec card tn-psc top">${rdyBar}${supply}${helpH}</div><div class="sec card tn-psc bot">${cfgRow}</div></aside>`
    + mainH + `${fbar}${table}</div></div>`;
}
// 🧮 2026-12-08 점수 확정 PATCH 조각 = 잠금 시각 + 사람마다 그때 기록 보정(evf · 확정 뒤엔 이 값 · 풀면 지움)
function tnLockUp(t, on) {
  const PC = TNC.ptCfg(t), EV = tnEvs(t) || {}, up = { 'pcfg/lock': on ? Date.now() : null };
  if (on && PC.game === 'sr') up['pcfg/w'] = Object.assign({}, PC.w);   // 📊 2026-12-14 확정 때 포지션 가중치도 대회에 적음(나중에 가정값이 바뀌어도 이 대회 점수는 그대로)
  for (const k of Object.keys(t.pts || {})) up[`pts/${k}/evf`] = on ? TNC.evAdj(EV[k], PC) : null;
  return up;
}
// 🏆 2026-12-02 2단계 = 공식 랭크 자동 채우기(사장님: 대회는 참가자가 정해진 뒤에 열림 → 신청 단계 없이 · 최고 티어도) — 앱 v0.1.338부터 롤 로그인 때 today/ratings/{계정}/solo = {tier, div, lp, q, ht, hd}
//   참가자를 더할 때 그 값으로 티어를 채움(src 'app' · sa = 앱이 올린 시각) · 운영진이 티어를 고치면 src 'admin'(다시 채우기에서 빠짐) · 「앱 랭크로 채우기」 = 앱 값이 있고 직접 고치지 않은 사람 전부
let _tnRk = { at: 0, busy: false };
function tnRatings(force) {   // today/ratings 통째(작음 · 사람마다 요약 한 줄) · 30초 안엔 다시 안 받음
  if (_tnRk.busy) return null;
  if (!force && S.ratings && Date.now() - _tnRk.at < 30000) return S.ratings;
  _tnRk.busy = true;
  const p = get('today/ratings').then(v => { S.ratings = v || {}; _tnRk.at = Date.now(); }).catch(() => { S.ratings = S.ratings || {}; }).finally(() => { _tnRk.busy = false; });
  if (!force && !S.ratings) p.then(() => renderTourDetail());
  return force ? p.then(() => S.ratings) : (S.ratings || null);
}
const TN_DIVN = { I: 1, II: 2, III: 3, IV: 4 };
// 🏆 앱 v0.1.339 = 큐별 {solo, flex} · 큐마다 tier(없으면 'UNRANKED')·div·lp·ht/hd(이번 시즌 최고)·pt/pd(지난 시즌 최고) · v0.1.338 옛 모양 = solo 한 칸(솔로·자유 섞음 · q)
//   대회 점수 칸 = 현재 = 솔로 → 없으면 자유 · 최고 = 두 큐의 이번·지난 시즌 최고 중 가장 높은 것(지금보다 높을 때만) · 둘 다 아무것도 없으면 un(언랭)
const TN_HI = x => ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(x);
const tnTierOk = x => TNC.TIERS.includes(String(x || '').toUpperCase());
const tnDv = (t, d) => TN_HI(t) ? null : (TN_DIVN[String(d || '').toUpperCase()] || 4);
const tnQLab = q => { if (!q) return '모름'; const t = String(q.tier || '').toUpperCase(); if (!tnTierOk(t)) return '언랭'; const dv = tnDv(t, q.div); return (TNC.TIER_KO[t] || t) + (dv ? ' ' + ['I', 'II', 'III', 'IV'][dv - 1] : ''); };
function tnAppRank(k) {   // 앱이 올린 공식 랭크 → 대회 점수 칸 모양 {t, d, lp, ht, hd, sa, un, qx} · 앱이 아직 안 올렸으면 null
  const r = ((S.ratings || {})[k] || {}), so = r.solo, fx = r.flex; if (!so && !fx) return null;
  const o = { sa: Number(r.at) || 0 };
  const nw = !!fx || !!(so && (so.tier === 'UNRANKED' || so.pt));
  if (!nw) {   // v0.1.338 옛 모양
    if (!so.tier && !so.ht) return null;
    if (tnTierOk(so.tier)) { o.t = String(so.tier).toUpperCase(); o.d = tnDv(o.t, so.div); o.lp = Number(so.lp) || 0; }
    if (tnTierOk(so.ht)) { o.ht = String(so.ht).toUpperCase(); o.hd = tnDv(o.ht, so.hd); }
    return o.t || o.ht ? o : null;
  }
  const cur = [so, fx].find(q => q && tnTierOk(q.tier));
  if (cur) { o.t = String(cur.tier).toUpperCase(); o.d = tnDv(o.t, cur.div); o.lp = Number(cur.lp) || 0; if (cur.w != null || cur.l != null) o.n = (Number(cur.w) || 0) + (Number(cur.l) || 0); if (cur === fx) o.fq = 1; }   // fq = 솔로 없이 자유 랭크 티어(점수 flexAdj)   // 🧮 2026-12-08 이번 시즌 그 큐 판 수(적으면 최고 쪽을 더 믿음)
  let best = null;
  for (const q of [so, fx]) for (const [t, d] of q ? [[q.ht, q.hd], [q.pt, q.pd]] : []) { if (!tnTierOk(t)) continue; const T = String(t).toUpperCase(), D = tnDv(T, d), v = TNC.tierPts(T, D, 0); if (v != null && (!best || v > best.v)) best = { v, t: T, d: D }; }
  if (best && best.v > (o.t ? TNC.tierPts(o.t, o.d, o.lp) : -1)) { o.ht = best.t; o.hd = best.d; }
  if (!o.t && !o.ht) o.un = true;
  o.qx = `솔로 ${tnQLab(so)} · 자유 ${tnQLab(fx)}`;
  return o;
}
function tnRankUp(k, a, p) {   // 앱 랭크 → pts 칸 PATCH 조각(un = 솔로·자유 둘 다 언랭 · 점수 모름으로 남고 운영진이 넣음) · p = 지금 칸(신청 글 최고 티어 확인용)
  const o = { [`pts/${k}/t`]: a.t || null, [`pts/${k}/d`]: a.t ? a.d : null, [`pts/${k}/lp`]: a.t ? a.lp : null, [`pts/${k}/ht`]: a.ht || null, [`pts/${k}/hd`]: a.ht ? a.hd : null, [`pts/${k}/un`]: a.un ? true : null, [`pts/${k}/qx`]: a.qx || null, [`pts/${k}/n`]: a.t && a.n != null ? a.n : null, [`pts/${k}/fq`]: a.fq ? 1 : null, [`pts/${k}/src`]: 'app', [`pts/${k}/sa`]: a.sa || Date.now() };
  if (p && p.hs && p.ht) {   // 🧾 신청 글 최고 티어 → 앱이 최고 티어를 알면 확인된 값으로(1티어 넘게 낮으면 「신청 글과 다름」) · 모르면 신청 글 그대로
    if (!a.ht) { delete o[`pts/${k}/ht`]; delete o[`pts/${k}/hd`]; }
    else { o[`pts/${k}/hs`] = null; o[`pts/${k}/hsx`] = tnHsDiff(p.ht, p.hd, a.ht, a.hd); }
  }
  return o;
}
const tnTierLab = (t, d) => t ? TNC.TIER_KO[t] + (['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(t) ? '' : ' ' + (Number(d) || 4)) : '';
function tnHsDiff(st, sd, at, ad) { const sv = TNC.tierPts(st, sd), av = TNC.tierPts(at, ad); return sv != null && av != null && sv - av >= 8 ? tnTierLab(st, sd) : null; }
const tnRkSame = (p, a) => !!p.fq === !!a.fq && (p.t || null) === (a.t || null) && (p.t ? Number(p.d || 0) === Number(a.d || 0) : true) && (p.hs ? !a.ht : (p.ht || null) === (a.ht || null) && (p.ht ? Number(p.hd || 0) === Number(a.hd || 0) : true)) && !!p.un === !!a.un && (p.qx || null) === (a.qx || null) && (p.n == null) === (a.n == null) && (p.n == null || (p.n < TNC.PT_DEF.fewN) === (a.n < TNC.PT_DEF.fewN));   // 판 수는 「적음/충분」이 바뀔 때만 다시 채움
function tnFillable(t) { const PP = t.pts || {}; return Object.keys(PP).filter(k => { const p = PP[k] || {}, a = tnAppRank(k); return a && p.src !== 'admin' && !tnRkSame(p, a); }); }
function tnPtsInit(box, t) {
  const q = $('tn-pq'); if (q) { q.oninput = () => { TPQ = q.value; const pos = q.selectionStart; renderTourDetail(); const q2 = $('tn-pq'); if (q2) { q2.focus(); q2.setSelectionRange(pos, pos); } };
    q.onkeydown = e => { if (e.key !== 'Enter') return; const b = box.querySelector('[data-ta="pxadd"]') || (box.querySelectorAll('[data-ta="padd"]').length === 1 ? box.querySelector('[data-ta="padd"]') : null); if (b && !b.disabled) { e.preventDefault(); b.click(); } }; }
  const lock = !!(t.pcfg && t.pcfg.lock);
  rqPaint();
  box.querySelectorAll('[data-rid]').forEach(el => { el.onkeydown = e => { if (e.key === 'Enter') el.blur(); }; el.onchange = () => {   // 🪪 못 찾은 아이디 고치기 → 다시 받기에 들어감
    const k = el.dataset.rid, r = tnRidSplit(el.value); if (!r) return toast('「이름#태그」로 적어 주세요', true);
    const rid = r.n + '#' + r.t, dk = tnRidFind(t, rid); if (dk && dk !== k) return toast('이미 그 아이디의 참가자가 있습니다', true);
    const up = { [`pts/${k}/rid`]: rid, [`pts/${k}/ri`]: null, [`pts/${k}/rg`]: null }; if (tnIsX(k)) Object.assign(up, { [`pts/${k}/xn`]: r.n, [`pts/${k}/tg`]: r.t });
    tnDo(() => api('PATCH', tnP(TSEL), up), '아이디를 고쳤습니다 · 「라이엇 정보 받기」로 다시 받습니다'); }; });
  { const fq = $('tn-pfq'); if (fq) fq.oninput = () => { TPFQ = fq.value; tnPfApply(); };
    box.querySelectorAll('[data-pfl]').forEach(b => b.onclick = () => { TPFL = b.dataset.pfl; box.querySelectorAll('[data-pfl]').forEach(x => x.classList.toggle('on', x === b)); tnPfApply(); });
    box.querySelectorAll('[data-pmem]').forEach(el => el.onchange = () => { if (el.checked) TPMEM.sel.add(el.dataset.pmem); else TPMEM.sel.delete(el.dataset.pmem); tnMemPaint(el.closest('.tn-mimp')); });
    box.querySelectorAll('details.tn-qh > summary').forEach(sm => { sm.onclick = () => { TQH = !sm.parentNode.open; }; }); box.querySelectorAll('details.tn-qh').forEach(d => { d.open = !!TQH; });
    tnPfApply(); }
  box.querySelectorAll('[data-pf]').forEach(el => el.onchange = () => { if (lock) return; const k = el.dataset.k, f = el.dataset.pf; let v = el.value.trim();
    if (['d', 'hd', 'lp'].includes(f)) v = v === '' ? null : Math.max(0, Math.round(Number(v)) || 0);
    else if (f === 'adj') v = v === '' || !Number(v) ? null : Math.max(-30, Math.min(30, Math.round(Number(v) * 2) / 2));
    else if (f === 'why') v = v.slice(0, 40) || null;
    else v = v || null;
    const up = { [`pts/${k}/${f}`]: v };
    if (['t', 'd', 'lp', 'ht', 'hd'].includes(f)) up[`pts/${k}/src`] = 'admin';   // 🏆 직접 고침 = 앱 랭크로 다시 채우기에서 빠짐
    if (f === 'ht' || f === 'hd') { up[`pts/${k}/hs`] = null; up[`pts/${k}/hsx`] = null; }   // 운영진이 확인한 값
    if (f === 't' || f === 'd') up[`pts/${k}/fq`] = null;
    if (f === 'p1' || f === 'p2') up[`pts/${k}/pr`] = null;
    if (f === 't' && v && !(t.pts[k] || {}).d) up[`pts/${k}/d`] = 4;
    if (f === 'ht' && v && !(t.pts[k] || {}).hd) up[`pts/${k}/hd`] = 4;
    tnDo(() => api('PATCH', tnP(TSEL), up)); });
  box.querySelectorAll('[data-pw]').forEach(el => el.onchange = () => { if (lock) return; const v = Math.round(Number(el.value) * 100) / 100; if (!(v >= 0.6 && v <= 1.4)) return toast('가중치는 0.6~1.4 사이로 적어 주세요', true); tnDo(() => api('PUT', tnP(TSEL, `pcfg/w/${el.dataset.pw}`), v)); });
  box.querySelectorAll('[data-pc]').forEach(el => el.onchange = () => { if (lock) return; const f = el.dataset.pc; let v = el.value.trim() === '' ? null : Number(el.value);
    if (v != null && !isFinite(v)) return; if (f === 'hi' && v != null) v = Math.max(0, Math.min(100, v)) / 100; if (f === 'cap' && v != null) v = v > 0 ? Math.round(v) : null; if ((f === 'sub' || f === 'exp' || f === 'off') && v != null) v = Math.max(-30, Math.min(0, Math.round(v))); if (['hiMax', 'hiMin', 'selfW'].includes(f) && v != null) v = Math.max(0, Math.min(100, v)) / 100; if (f === 'hiK' && v != null) v = Math.max(1, Math.min(200, Math.round(v))); if (f === 'decN' && v != null) v = Math.max(0, Math.min(500, Math.round(v))); if (f === 'flexAdj' && v != null) v = Math.max(-16, Math.min(0, Math.round(v))); if (f === 'evDays' && v != null) v = Math.max(1, Math.min(365, Math.round(v))); if (f === 'hiFew' && v != null) v = Math.max(0, Math.min(100, v)) / 100; if (f === 'fewN' && v != null) v = Math.max(0, Math.min(200, Math.round(v))); if (f === 'tw' && v != null) v = Math.max(1, Math.min(3, Math.round(v * 10) / 10));
    tnDo(() => api('PUT', tnP(TSEL, `pcfg/${f}`), v)); });
}
// 📥 2026-12-17 회원 불러오기(사장님: 「초대는 됐지만 대회엔 안 나오는 사람도 있으니 골라서」) — 이 서버 회원(입장 코드를 쓴 사람 · 이용 기간 남음) 중 아직 이 대회 참가자가 아닌 사람 → 골라서 참가자로
//   기본은 아무도 안 고름 · 기록 공개 동의 전이면 못 고름(팀에 못 넣음) · 이름 옆 = 남은 기간 · 코드 메모(「DM 보냄 @아이디」 등)
let TPMEM = { sel: new Set() };
function tnMemList(t) {
  if (!COMM) return null;
  const now = Date.now(), PP = t.pts || {}, codeOf = {}, L = []; let gone = 0;
  for (const p of Object.values(S.passes || {})) if (p && p.u) codeOf[p.u] = p;
  for (const [k, m] of Object.entries(S.members || {})) {
    if (!m || m.st !== 'ok' || !PKEY.test(k) || PP[k]) continue;
    const n = memName(k, m); if (/#/.test(n) && tnRidFind(t, n)) continue;   // 라이엇 아이디로 이미 넣은 사람
    const end = !!(m.exp && m.exp <= now);
    if (end && S.gate && S.gate.on === true) { gone++; continue; }   // 🛂 2026-12-17 기간 끝 = 「입장 코드로만 참가」가 켜져 있을 때만 뺌(꺼져 있으면 참가는 되니 목록에 「기간 끝」으로 · 리허설 서헬몬·웅다이)
    const ps = codeOf[k];
    L.push({ k, n, end, pub: ((S.accounts || {})[k] || {}).pub > 0, exp: m.exp || 0, at: m.at || 0, memo: (ps && ps.memo) || m.memo || '' });
  }
  L.sort((a, b) => (b.pub - a.pub) || (b.at - a.at));
  for (const k of [...TPMEM.sel]) if (!L.some(x => x.k === k && x.pub)) TPMEM.sel.delete(k);
  return { L, gone };
}
function tnMemHtml(t, dis) {   // ➕ 2026-12-18 접지 않음(사장님) · 줄 누르면 고름 · 고른 줄 밝게
  const R = tnMemList(t); if (!R || (!R.L.length && !R.gone)) return '';
  const ok = R.L.filter(x => x.pub).length, all = ok && TPMEM.sel.size === ok;
  const rows = R.L.map(x => `<label class="tn-mrow${x.pub ? '' : ' off'}"><input type="checkbox" data-pmem="${esc(x.k)}"${x.pub && TPMEM.sel.has(x.k) ? ' checked' : ''}${x.pub ? dis : ' disabled'}><b title="${esc(x.n)}">${esc(x.n)}</b>${x.memo ? `<small class="mmo" title="${esc(x.memo)}">${esc(x.memo)}</small>` : ''}${pStatHtml(pStat(x.k))}</label>`).join('');   // 🧾 2026-12-18 참가자 표와 같은 준비 상태 칸(앱 · 입장 코드 · 동의 · 접속) + 코드 메모
  return `<div class="tn-mimp"><h4>회원에서 고르기<small>입장 코드로 들어온 회원 중 아직 참가자가 아닌 ${R.L.length}명${R.gone ? ` · 이용 기간 끝 ${R.gone}명 뺌` : ''}</small></h4>`
    + (R.L.length ? `<div class="row tn-mbar"><button class="btn sm" data-ta="pmemall"${ok ? dis : ' disabled'}>${all ? '모두 풀기' : `동의한 ${ok}명 모두 고르기`}</button><button class="btn sm gold" data-ta="pmem"${TPMEM.sel.size ? dis : ' disabled'}>고른 ${TPMEM.sel.size}명 참가자로</button></div><div class="tn-mlist">${rows}</div>` : '<p class="tn-help">새로 넣을 회원이 없습니다</p>')
    + '</div>';
}
function tnMemPaint(box) {
  const cs = [...box.querySelectorAll('[data-pmem]')].filter(c => !c.disabled || TPMEM.sel.has(c.dataset.pmem)), ok = cs.length, all = ok && TPMEM.sel.size === ok;
  const g = box.querySelector('[data-ta="pmem"]'); if (g) { g.disabled = !TPMEM.sel.size; g.textContent = `고른 ${TPMEM.sel.size}명 참가자로`; }
  const a = box.querySelector('[data-ta="pmemall"]'); if (a) a.textContent = all ? '모두 풀기' : `동의한 ${ok}명 모두 고르기`;
}
// 📋 v0.1.353 신청 명단 붙여넣기 — 줄마다 「이름#태그」(없으면 이름만) · 번호·기호 떼고 · 포지션 낱말(탑·정글·미드·원딜·서폿 등) = 나온 순서대로 주·부
// 🧾 2026-12-18 더한 결과 한 칸(사장님: 「신청 명단 붙여넣기로 넣으면 바로 맨 아래 선수로 들어가 넣었는지 안 넣었는지 바로 확인하기 어려움」)
//   붙여넣기·회원에서 고르기·한 명 더하기·팀에서 = 같은 결과 칸(참가자 더하기 칸 아래) + 방금 더한 사람은 표 맨 위 「방금 더함」(30분 · 닫으면 지움)
let TPRES = null;   // {tid, at, src, lines, add:[{k,n}], already:[], miss:[], dup:[], nopub:[]}
const TPED = new Set();   // 「고치기」 펼친 줄(다시 그려도 유지)
function tnNewKeys(t) { const R = TPRES; return R && R.tid === TSEL && Date.now() - R.at < 30 * 60e3 ? new Set(R.add.map(x => x.k).filter(k => (t.pts || {})[k])) : new Set(); }
function tnResSet(src, o) { TPRES = Object.assign({ tid: TSEL, at: Date.now(), src, lines: 0, add: [], already: [], miss: [], dup: [], nopub: [] }, o); }
function tnResHtml(t) {
  const R = TPRES; if (!R || R.tid !== TSEL) return '';
  const PP = t.pts || {}, chip = x => { const st = PP[x.k] ? pStat(x.k, tnRidOf(x.k, PP[x.k])) : null; return `<i class="${st ? (st.ready ? 'p-ok' : 'p-w') : 'p-mu'}" title="${st ? esc(PST_W[st.why]) + ' · ' + esc(st.C.map(c => c[1]).join(' · ')) : '참가자에서 빠짐'}">${esc(x.n)}</i>`; };
  const ln = (cls, lab, L, f, tail) => L.length ? `<div class="ln ${cls}"><em>${lab} <b>${L.length}</b></em><span class="nm">${L.map(f).join('')}</span>${tail || ''}</div>` : '', pl = x => `<i>${esc(x)}</i>`;
  return `<div class="tn-pres tn-pmsg"><div class="hd"><b>${esc(R.src)} 결과</b><small>${esc(hhmm(R.at))}${R.lines ? ` · ${R.lines}줄` : ''}</small><span class="sp"></span>${R.add.length ? '<button class="btn sm" data-ta="pgo">표에서 보기 ↓</button>' : ''}<button class="tn-ib" data-ta="pres" title="결과 닫기(표의 「방금 더함」 표시도 지움)">✕</button></div>`
    + (R.add.length ? ln('ok', '새로 더함', R.add, chip, '<small class="tl">표 맨 위에 「방금 더함」 · 초록 = 준비됨 · 노랑 = 앱·동의 확인 필요</small>') : '<div class="ln mu"><em>새로 더한 사람 없음</em></div>')
    + ln('mu', '이미 참가자', R.already, pl)
    + ln('w', '기록 공개 동의 전이라 라이엇 아이디로 넣음', R.nopub, pl, '<small class="tl">동의하면 「앱 계정과 잇기」</small>')
    + ln('no', '#태그가 없어 못 넣음', R.miss, pl, '<small class="tl">「이름#태그」로 고쳐 다시 붙여 넣어 주세요</small>')
    + ln('no', '같은 이름이 여럿', R.dup, pl, '<small class="tl">#태그를 붙여 주세요</small>')
    + `</div>`;
}
let TPASTE = { txt: '' };   // 🫧 2026-12-15 null = 참가자가 없을 때만 펼침(사장님: 빈 공간·비율 — 붙여넣기 칸이 표를 아래로 밀어냄)   // 🪪 2026-12-11 처음엔 펼쳐 둠(접수 = 붙여넣기가 기본)
const TN_POSW = [[/탑|top/i, 'TOP'], [/정글|jg|jungle|jug/i, 'JUNGLE'], [/미드|mid/i, 'MIDDLE'], [/원딜|바텀|봇|adc|bot/i, 'BOTTOM'], [/서폿|서포터|서포트|sup/i, 'UTILITY']];
// 🧾 2026-12-12 신청 글 티어 낱말 → 최고 티어(본인 신고 · hs) · 여러 개면 가장 높은 것(「현재 골드1 최고 다이아4」) · 한 글자(다2·플4·D2)는 숫자가 붙을 때만
const TN_TIERW = [['CHALLENGER', '챌린저|챌|challenger'], ['GRANDMASTER', '그랜드마스터|그마|grandmaster|gm'], ['MASTER', '마스터|master'], ['DIAMOND', '다이아몬드|다이아|diamond|dia'], ['EMERALD', '에메랄드|에메|emerald|eme'], ['PLATINUM', '플래티넘|플레티넘|플래|플레|platinum|plat'], ['GOLD', '골드|gold'], ['SILVER', '실버|silver'], ['BRONZE', '브론즈|bronze'], ['IRON', '아이언|iron']];
const TN_TIER1 = { 다: 'DIAMOND', 에: 'EMERALD', 플: 'PLATINUM', 골: 'GOLD', 실: 'SILVER', 브: 'BRONZE', d: 'DIAMOND', e: 'EMERALD', p: 'PLATINUM', g: 'GOLD', s: 'SILVER', b: 'BRONZE', i: 'IRON' };
function tnTierParse(str) {
  const s = ' ' + String(str || '') + ' ', ROM = { i: 1, ii: 2, iii: 3, iv: 4 }; let best = null;
  const take = (t, d) => { const hi = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(t), dv = hi ? null : Math.min(4, Math.max(1, Number(d) || 4)), v = TNC.tierPts(t, dv); if (v != null && (!best || v > best.v)) best = { t, d: dv, v }; };
  for (const [t, w] of TN_TIERW) { const re = new RegExp(`[^가-힣a-z](?:${w})\\s*([1-4]|iv|iii|ii|i)?(?![가-힣a-z0-9])`, 'gi'); let m; while ((m = re.exec(s))) { take(t, m[1] ? (ROM[m[1].toLowerCase()] || m[1]) : null); re.lastIndex = m.index + 1; } }
  { const re = /[^가-힣a-z]([다에플골실브]|[degpsbi])\s?([1-4])(?![가-힣a-z0-9])/gi; let m; while ((m = re.exec(s))) { take(TN_TIER1[m[1].toLowerCase()], m[2]); re.lastIndex = m.index + 1; } }
  return best ? { t: best.t, d: best.d } : null;
}
function tnPasteParse(txt) {
  const norm = x => String(x || '').toLowerCase().replace(/\s/g, ''), all = people(true).filter(x => PKEY.test(x.key));
  const byFull = {}, byName = {}; for (const x of all) { byFull[norm(x.name + '#' + x.tag)] = x; (byName[norm(x.name)] = byName[norm(x.name)] || []).push(x); }
  const out = { lines: 0, found: [], ext: [], miss: [], nopub: [], dup: [] }, seen = new Set();
  for (let ln of String(txt || '').split(/\r?\n/)) {
    ln = ln.replace(/^[\s\d.)\]-]*[.)\]]\s*|^[-*•·]\s*/, '').trim(); if (!ln) continue; out.lines++;
    const pos = []; for (const w of ln.split(/[\s/,|·]+/)) for (const [re, p] of TN_POSW) if (re.test(w) && !pos.includes(p) && w.length <= 8) pos.push(p);
    const tagM = /([^\s#/,|]+(?:\s[^\s#/,|]+)*)\s*#\s*([0-9A-Za-z가-힣]{2,5})/.exec(ln);
    let hit = null, label = ln; const tier = tnTierParse(tagM ? ln.replace(tagM[0], ' ') : ln);
    if (tagM) { label = tagM[1].trim() + '#' + tagM[2]; hit = byFull[norm(label)] || null; if (!hit) { const L = byName[norm(tagM[1])] || []; if (L.length === 1) hit = L[0]; } }
    else { const w = ln.split(/[\s/,|·]+/).filter(x => !TN_POSW.some(([re]) => re.test(x) && x.length <= 8)); for (let n = w.length; n >= 1 && !hit; n--) { const L = byName[norm(w.slice(0, n).join(' '))] || []; if (L.length === 1) { hit = L[0]; label = w.slice(0, n).join(' '); } else if (L.length > 1) { out.dup.push(w.slice(0, n).join(' ')); label = null; break; } } if (label === null) continue; }
    if (!hit) { if (tagM && tnRidSplit(label)) { const nk = tnRidNorm(label); if (!seen.has(nk)) { seen.add(nk); out.ext.push({ rid: label, p1: pos[0] || null, p2: pos[1] || null, tier }); } } else out.miss.push(label.slice(0, 30)); continue; }   // 🪪 앱에 없는 사람 = 라이엇 아이디로(#태그가 있을 때)
    if (seen.has(hit.key)) continue; seen.add(hit.key);
    if (!(((S.accounts || {})[hit.key] || {}).pub > 0)) { out.nopub.push(hit.name); out.ext.push({ rid: hit.name + '#' + hit.tag, p1: pos[0] || null, p2: pos[1] || null, tier }); continue; }   // 앱 기록 공개 전 = 라이엇 아이디로 넣고 동의하면 「앱 계정과 잇기」
    out.found.push({ k: hit.key, p1: pos[0] || null, p2: pos[1] || null, tier });
  }
  return out;
}
// 🪪 2026-12-11 참가 접수 개편(사장님: 「대회 신청 = 롤 아이디(태그 포함)를 붙여 넣거나 자유롭게 입력 → 참가자 → 티어 분류 · API 정보는 운영 보드에서」)
//   앱 계정이 있고 기록 공개에 동의했으면 그 계정 번호 · 아니면 x_ + 이름#태그 해시 = 대회 칸 pts/{x_…} = {n, tg, rid, x:1, at}(앱 없이도 참가자 · 팀 구성·점수 다 됨)
//   나중에 그 사람이 앱에 들어와 기록 공개에 동의하면 「앱 계정과 잇기」(pts·팀 명단·지명·출사표의 번호를 앱 계정으로 옮김)
const tnRidNorm = r => String(r || '').toLowerCase().replace(/\s/g, '');
//   ⚠️ pts/{k}/n = 이번 시즌 랭크 판 수(tourney.js baseWhy) · 이름이 아님 → 앱 없는 참가자 이름 = xn · 이름은 늘 tnNm으로
const tnPN = (k, p) => ((S.accounts || {})[k] || {}).name || (p && (p.xn || (typeof p.n === 'string' ? p.n : ''))) || '?';
function tnXKey(rid) { const s = tnRidNorm(rid); let a = 0x811c9dc5, b = 0x9747b28c; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 13; } return 'x_' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }
const tnIsX = k => String(k || '').startsWith('x_');
function tnRidOf(k, p) { const a = tnIsX(k) ? null : (S.accounts || {})[k]; if (a && a.name && a.tag) return a.name + '#' + a.tag; return p && p.rid ? p.rid : ''; }   // 🪪 2026-12-17 앱 계정 = 롤 클라가 준 정확한 아이디가 먼저(손으로 「왜 불러」 → 「왜불러」로 고친 칸이 다른 계정(Lv 25·언랭)을 찾던 것 · 라이엇은 이름 띄어쓰기는 무시하지만 태그 띄어쓰기는 다른 계정)
const tnRidApp = k => { const a = tnIsX(k) ? null : (S.accounts || {})[k]; return !!(a && a.name && a.tag); };
function tnRidSplit(r) { const m = /^(.+?)\s*#\s*([0-9A-Za-z가-힣](?:[0-9A-Za-z가-힣 ]{0,3}[0-9A-Za-z가-힣]))$/.exec(String(r || '').trim()); return m && m[1].trim() ? { n: m[1].trim().slice(0, 24), t: m[2] } : null; }   // 🏷️ 2026-12-17 태그 안 띄어쓰기도(「야 김최우제#왜 불러」 = 라이엇 API로 찾아짐 · 예전엔 묻지도 않고 못 찾음)
function tnRidFind(t, rid) { const n = tnRidNorm(rid); for (const [k, p] of Object.entries(t.pts || {})) if (tnRidNorm(tnRidOf(k, p || {})) === n) return k; return null; }
function tnAppByRid(rid) { const n = tnRidNorm(rid); return people(true).find(x => PKEY.test(x.key) && !tnIsX(x.key) && tnRidNorm(x.name + '#' + x.tag) === n) || null; }
// 🧾 2026-12-18 선수 준비 상태 = 한 모양(사장님: 「앱을 깔았는지·초대장(입장 코드)으로 들어왔는지·동의·접속이 운영 보드·앱·대회·사람 탭에 다른 형식으로 흩어져 불편 → 통합하거나 최종 인원을 제대로」)
//   칸 차례 고정 = 앱(롤 로그인한 앱 계정) · 입장 코드(커뮤니티 서버만 = 회원 · 남은 기간) · 기록 공개 동의 · 접속(지금 앱 · 경기 방 · 옛 버전)
//   준비됨 = 앱 + 동의(+ 「입장 코드로만 참가」가 켜져 있으면 회원) · 접속은 그때그때(시작 전엔 꺼져 있어도 됨) · 참가 접수 표·회원에서 고르기·회원 탭·회원 카드·시작 전 준비 현황이 같이 씀
function pStat(k, rid) {
  let key = tnIsX(k) ? null : k; const via = !key && rid ? tnAppByRid(rid) : null; if (via) key = via.key;
  const acc = key ? (S.accounts || {})[key] || null : null, gate = !!(COMM && S.gate && S.gate.on === true), now = Date.now(), C = [];
  if (!key || !acc) C.push(['p-no xid', '앱 없음', '앱 계정이 없습니다(라이엇 아이디로만 넣은 참가자) · 앱을 깔고 롤에 로그인하면 계정이 생깁니다']);
  else if (via) C.push(['p-w', '앱 있음 · 잇기 전', '같은 라이엇 아이디의 앱 계정이 있습니다 · 기록 공개에 동의하면 참가 접수 「앱 계정과 잇기」로 이어 주세요']);
  else C.push(['p-ok', '앱 있음', '앱 계정 있음(앱을 깔고 롤에 로그인함)']);
  let codeOk = true;
  if (COMM) { const m = key ? (S.members || {})[key] : null;
    if (m && m.st === 'ok') { const end = !!(m.exp && m.exp <= now); if (end && gate) codeOk = false;
      C.push(end ? [gate ? 'p-no' : 'p-w', gate ? '코드 기간 끝' : '코드 기간 끝 · 참가는 됨', gate ? '입장 코드 이용 기간이 끝났고 「입장 코드로만 참가」가 켜져 있어 못 들어옵니다 · 회원 탭 입장 코드에서 기간을 늘려 주세요' : '입장 코드 이용 기간이 끝났습니다(「입장 코드로만 참가」가 꺼져 있어 참가는 됨)'] : ['p-ok', m.exp ? `코드 ${Math.max(1, Math.ceil((m.exp - now) / 864e5))}일` : '코드 있음', `입장 코드(초대장)로 들어온 회원${m.exp ? ' · ' + Math.max(1, Math.ceil((m.exp - now) / 864e5)) + '일 남음' : ''}${m.memo ? ' · ' + m.memo : ''}`]); }
    else { if (gate) codeOk = false; C.push(m && m.st === 'wait' ? ['p-w', '가입 대기', '입장 코드 가입 승인을 기다리는 중'] : [gate ? 'p-no' : 'p-mu', '코드 없음', gate ? '입장 코드를 안 썼고 「입장 코드로만 참가」가 켜져 있어 못 들어옵니다 · 초대장을 보내 주세요' : '입장 코드(초대장)를 안 썼습니다 · 지금은 「입장 코드로만 참가」가 꺼져 있어 참가는 됨']); } }
  const pub = !!(acc && acc.pub > 0);
  C.push(!acc ? ['p-mu', '동의 —', '앱 계정이 생기면 앱이 처음에 기록 공개 동의를 묻습니다'] : pub ? ['p-ok', '동의함', '기록 공개에 동의함 = 대회 경기 방에 들어갈 수 있음'] : ['p-no', '동의 전', '기록 공개 동의 전 = 대회 경기 방에 못 들어갑니다 · 앱을 켜면 처음에 묻습니다']);
  const s = acc ? tnPSt(key) : null;
  C.push(!s || !s.on ? ['p-mu', '꺼짐', '지금 앱이 꺼져 있음 · 시작 전엔 꺼져 있어도 됩니다(경기 방을 열 때 롤과 앱이 켜져 있으면 저절로 들어옴)'] : s.tm ? ['p-rm', '경기 방', '이 대회 경기 방 안'] : s.old ? ['p-w', '옛 버전', `지금 접속 · v${s.app} = 최신보다 낮음(앱을 껐다 켜면 업데이트)`] : s.room ? ['p-on', '방 안', `지금 접속 · 「${s.room}」 방`] : ['p-on', '켜짐', '지금 앱을 켜 둠']);
  const why = !acc ? 'xid' : via ? 'link' : !pub ? 'nopub' : !codeOk ? 'code' : 'rdy';
  return { C, why, ready: why === 'rdy', on: !!(s && s.on), key };
}
const PST_W = { rdy: '준비됨', xid: '앱 없음', link: '잇기 전', nopub: '동의 전', code: '코드 필요' };
const pStatHtml = st => `<span class="pst" title="${esc(PST_W[st.why])} · ${esc(st.C.map(c => c[1]).join(' · '))}">${st.C.map(([c, w, tt]) => `<i class="${c}" title="${esc(tt)}">${esc(w)}</i>`).join('')}</span>`;
function tnXUp(rid, p1, p2, sr, tier) {   // 앱 없는 참가자 한 명 PATCH 조각 · tier = 신청 글 최고 티어(본인 신고)
  const r = tnRidSplit(rid); if (!r) return null;
  const k = tnXKey(r.n + '#' + r.t);
  return { k, up: { [`pts/${k}`]: Object.assign({ xn: r.n, tg: r.t, rid: r.n + '#' + r.t, x: 1, at: Date.now() }, sr && p1 ? { p1 } : {}, sr && p2 && p2 !== p1 ? { p2 } : {}, tier ? { ht: tier.t, hd: tier.d || undefined, hs: 1 } : {}) } };
}
function tnLocalPatch(o, up) { for (const [path, v] of Object.entries(up)) { const ks = path.split('/'); let c = o; for (let i = 0; i < ks.length - 1; i++) c = c[ks[i]] = c[ks[i]] && typeof c[ks[i]] === 'object' ? c[ks[i]] : {}; if (v == null) delete c[ks[ks.length - 1]]; else c[ks[ks.length - 1]] = v; } }
// 🔗 앱 계정과 잇기 = x_ 참가자의 이름#태그가 기록 공개에 동의한 앱 계정과 같으면
function tnLinkable(t) {
  const PP = t.pts || {}, by = {}, out = [];
  for (const x of people(true)) if (PKEY.test(x.key) && !tnIsX(x.key) && (((S.accounts || {})[x.key] || {}).pub > 0)) by[tnRidNorm(x.name + '#' + x.tag)] = x;
  for (const [k, p] of Object.entries(PP)) if (tnIsX(k) && p) { const a = by[tnRidNorm(p.rid)]; if (a && !PP[a.key]) out.push({ x: k, k: a.key, n: a.name }); }
  return out;
}
function tnLinkUp(t, L) {
  const up = {}, PC = TNC.ptCfg(t);
  for (const { x, k, n } of L) {
    const p = Object.assign({}, (t.pts || {})[x]); delete p.x; p.xn = n || p.xn;
    const ar = tnAppRank(k);
    up[`pts/${x}`] = null; up[`pts/${k}`] = p;
    if (ar && p.src !== 'admin') { const ru = tnRankUp(k, ar, p); for (const [path, v] of Object.entries(ru)) { if (v == null) delete p[path.split('/').pop()]; else p[path.split('/').pop()] = v; } }
    if (PC.game === 'sr' && !p.p1) { const ap = tnAccPos(k); if (ap.p1) p.p1 = ap.p1; if (ap.p2) p.p2 = ap.p2; }
    for (const tm of tnTeams(t)) if (tm.mem && tm.mem[x]) { up[`teams/${tm.id}/mem/${x}`] = null; up[`teams/${tm.id}/mem/${k}`] = Object.assign({}, tm.mem[x], { n: n || tm.mem[x].n }); }
    const pk = t.pd && t.pd.picks; if (pk) for (const [i, v] of Object.entries(pk)) if (v && v.k === x) up[`pd/picks/${i}/k`] = k;
    const cp = t.cs && t.cs.caps; if (cp && cp[x] != null) { up[`cs/caps/${x}`] = null; up[`cs/caps/${k}`] = cp[x]; }
  }
  return up;
}
// 🔎 라이엇 정보 받기 = 중계 /riot/lookup(운영자 확인 · 키는 중계 비밀값) — 사장님: 「랭크도 있어야 · 일반판은 안 받음 · 20판 정도면 실력 검증」(2026-12-18 = 15판)
//   pts/{k}/ri = {ap(API 번호 · 앱 번호와 다름), lv, at, rid, solo, flex} 또는 못 찾음 {nf:1, at, rid} · pts/{k}/rg = 최근 랭크 판(15 · 예전 20) 요약 {at, n, w, pos{TOP:n…}, ch[[이름, 번호, 판, 승]]×3}
//   티어 칸 = 운영진이 직접 고치지 않았고(src admin 아님) 앱 랭크(src app · 최고 티어까지 있음)도 없으면 라이엇 현재 티어로(src riot · 솔로 → 없으면 자유)
//   한도 = 키 하나 1초 20 · 2분 100 → 보드가 2분 안 95번까지만(한 사람 = 계정 3 + 판 21 = 2분에 약 4명 · 80명 약 40분 · 두 단계: 티어 전원 먼저(80명 약 5분) → 판) · 429면 중계가 알려 준 초만큼 기다렸다 이어서
//   이미 받은 사람(6시간 안)은 건너뜀 = 멈췄다 다시 눌러도 이어서 · 「모두 다시」 = 전부
//   🔎 2026-12-18 사장님: 「라이엇 한도 안에서 더 빡빡하게 · 15판으로」 = 라이엇 한도는 지역마다 따로(kr = 소환사·랭크 · asia = 계정·판 · 요청 두 번으로 확인)
//      → 보드가 kr·asia를 따로 셈(각 2분 98번) · 티어(① kr 2 + asia 1)를 받는 동안 남는 asia로 최근 판(② asia 16)도 같이 · ①이 먼저(②는 asia 8번 남겨 둠)
//      80명 = 티어 약 3~4분 · 전체 약 28분(asia 80 × 17번이 바닥)
let RQ = { run: false, stage: 1, s1: false, d1: 0, t1: 0, d2: 0, t2: 0, fail2: 0, gen: 0, fail: 0, nf: 0, cur: '', cur2: '', wait: 0, win: [], posts: [], msg: '' };
const RQ_WIN = 121000, RQ_MAX = 98, RQ_RES = 8, RQ_FRESH = 6 * 3600e3, RQ_NF_RETRY = 3600e3;   // 못 찾음 = 1시간 뒤 다시
const RQ_N1 = { a: 1, k: 2 }, RQ_N2 = { a: 16, k: 0 };   // 한 사람 요청 수(중계가 실제 수 ca·ck를 돌려주면 그걸로)
// 🧾 2026-12-18 사장님: 「진행 표시가 작아 받는 중인지 모름 · 이 화면을 나가도 진행은 되는데 안 보임」 → 참가자 칸 맨 위 큰 진행 칸 + 다른 탭·다른 대회에 있으면 화면 아래 떠 있는 칸(#rq-dock · 보러 가기·멈추기)
//   남은 시간 = 라이엇 2분 95번 · 중계 1분 9번 기준 어림(1단계 중엔 2단계도 같은 수로 셈)
function rqEta() {
  if (!RQ.run) return 0; const r1 = Math.max(0, RQ.t1 - RQ.d1), r2 = Math.max(0, RQ.t2 - RQ.d2) + (RQ.s1 ? r1 : 0);
  const a = r1 * RQ_N1.a + r2 * RQ_N2.a, k = r1 * RQ_N1.k, posts = r1 + r2;
  return Math.ceil(Math.max(a / RQ_MAX * RQ_WIN, k / RQ_MAX * RQ_WIN, posts / RQ_PM * RQ_PM_WIN, r2 * 2500, r1 * 1200) / 1000);
}
function rqPct() { const T2 = RQ.t2 + (RQ.s1 ? Math.max(0, RQ.t1 - RQ.d1) : 0), all = RQ.t1 * 3 + T2 * 16; return all ? Math.min(100, Math.round((RQ.d1 * 3 + RQ.d2 * 16) / all * 100)) : 0; }
function rqWaitS() { return RQ.wait ? Math.max(0, Math.ceil((RQ.wait - Date.now()) / 1000)) : 0; }
function rqBody(dock) {
  const w = rqWaitS(), eta = rqEta(), pct = rqPct();
  const st = RQ.s1 ? '티어·레벨 받는 중 <small>최근 랭크 15판도 같이 받음</small>' : '티어 다 받음 · 최근 랭크 15판 <small>팀 짜기 해도 됩니다</small>';
  return `<div class="rq-h"><i class="rq-dot"></i><b>라이엇 정보 받는 중</b>${dock ? `<span class="rq-tn">${esc(RQ.tname || '')}</span>` : ''}<span class="rq-st">${st}</span><span class="sp"></span>`
    + `${eta ? `<span class="rq-eta">남은 시간 약 ${eta >= 90 ? Math.round(eta / 60) + '분' : eta + '초'}</span>` : ''}${dock ? '<button class="btn sm" data-rqgo>보러 가기</button>' : ''}<button class="btn sm" data-rqstop>멈추기</button></div>`
    + `<div class="rq-bar"><i style="width:${pct}%"></i></div>`
    + `<div class="rq-sub"><b>티어 ${RQ.d1}/${RQ.t1}명</b><b>최근 판 ${RQ.d2}/${RQ.t2}명</b>${w ? `<span class="rq-w">요청 한도 · ${w}초 뒤 저절로 이어서</span>` : RQ.cur ? `<span>${esc(RQ.cur)}</span>` : RQ.cur2 ? `<span>${esc(RQ.cur2)}</span>` : ''}<span class="sp"></span><small>다른 탭·다른 대회로 가도 계속 받음 · 이 페이지를 닫으면 멈춤</small></div>`;
}
// 다른 화면에 떠 있을 때 기본 = 작은 한 줄(사장님: 「저쪽에 있으면 화면을 가림」) · 누르면 펼침(RQ.big)
function rqMini() {
  const w = rqWaitS(), eta = rqEta(), pct = rqPct();
  return `<button type="button" class="rq-mn" data-rqbig title="펼치기"><i class="rq-dot"></i><b>라이엇 정보 받는 중</b><span>${RQ.s1 ? `티어 ${RQ.d1}/${RQ.t1}명` : `최근 판 ${RQ.d2}/${RQ.t2}명`}</span>`
    + `${w ? `<span class="rq-w">${w}초 뒤 이어서</span>` : eta ? `<span class="rq-eta">약 ${eta >= 90 ? Math.round(eta / 60) + '분' : eta + '초'}</span>` : ''}<span class="rq-up">펼치기</span></button>`
    + `<div class="rq-bar"><i style="width:${pct}%"></i></div>`;
}
function rqGo() { const b = document.querySelector('nav.tabs [data-t="tour"]'); if (b) b.click(); if (RQ.tid && S.tn && S.tn[RQ.tid]) { TSEL = RQ.tid; TVIEW = 'pts'; TMSEL = null; renderTour(); } }
function rqPaint() {
  const el = RQ.tid === TSEL ? $('tn-rq') : null, other = $('tn-rq');
  if (other && other !== el) other.hidden = true;
  const hook = box => { const s1 = box.querySelector('[data-rqstop]'); if (s1) s1.onclick = () => { if (RQ.run) rqRun(null); }; const g = box.querySelector('[data-rqgo]'); if (g) g.onclick = rqGo; const x = box.querySelector('[data-rqx]'); if (x) x.onclick = () => { RQ.dock = false; rqPaint(); }; const bg = box.querySelector('[data-rqbig]'); if (bg) bg.onclick = () => { RQ.big = true; rqPaint(); }; const sm = box.querySelector('[data-rqsm]'); if (sm) sm.onclick = () => { RQ.big = false; rqPaint(); }; };
  if (el) {
    if (RQ.run) { el.innerHTML = rqBody(false); el.className = 'tn-rq run'; el.hidden = false; hook(el); }
    else if (RQ.msg) { el.innerHTML = `<small>${RQ.msg}</small>`; el.className = 'tn-rq'; el.hidden = false; }
    else el.hidden = true;
  }
  let dk = $('rq-dock'); const vis = !!(el && el.offsetParent);
  const showDock = !vis && (RQ.run || (RQ.dock && !!RQ.msg));
  if (showDock && !dk) { dk = document.createElement('div'); dk.id = 'rq-dock'; document.body.appendChild(dk); }
  if (dk) { dk.hidden = !showDock; const big = !RQ.run || RQ.big; dk.className = big ? '' : 'mini'; if (showDock) { dk.innerHTML = RQ.run ? (big ? rqBody(true).replace('<button class="btn sm" data-rqstop>', '<button class="btn sm" data-rqsm>작게</button><button class="btn sm" data-rqstop>') : rqMini()) : `<div class="rq-h"><b>라이엇 정보 받기 끝</b><span class="rq-tn">${esc(RQ.tname || '')}</span><span class="sp"></span><button class="btn sm" data-rqgo>보러 가기</button><button class="btn sm" data-rqx>닫기</button></div><div class="rq-sub"><small>${RQ.msg}</small></div>`; hook(dk); } }
  // 떠 있는 칸이 아래 내용을 가리지 않게 = 그 높이만큼 아래 여백(body.rq-dk · --rqh)
  const on = !!(dk && !dk.hidden), wb = document.querySelector('.wz-bar'); document.body.classList.toggle('rq-dk', on); document.body.classList.toggle('rq-wz', !!(on && wb && wb.offsetParent)); if (on) document.body.style.setProperty('--rqh', (dk.offsetHeight + 16) + 'px');
  if (vis) RQ.dock = false;
  const b = $('tn-rqb'); if (b) { const mine = !RQ.run || RQ.tid === TSEL; b.textContent = RQ.run ? (mine ? '멈추기' : '다른 대회 받는 중') : b.dataset.lab || '라이엇 정보 받기'; b.disabled = !mine; }
}
window.addEventListener('beforeunload', e => { if (RQ.run) { e.preventDefault(); e.returnValue = ''; } });   // 받는 중에 닫으면 멈춤 → 한 번 묻기
// 탭·대회를 옮기면 바로 아래 칸(진행 중 표시)을 다시 맞춤(다음 한 명을 기다리지 않게)
document.addEventListener('click', () => { if (RQ.run || RQ.dock) setTimeout(rqPaint, 60); });
async function rqSleep(ms, gen, show = true) { const end = Date.now() + ms, sh = () => typeof show === 'function' ? show() : show; let was = false; while (Date.now() < end) { if (gen !== RQ.gen) throw new Error('stop'); if (sh()) { RQ.wait = end; was = true; rqPaint(); } await new Promise(f => setTimeout(f, Math.min(1000, Math.max(50, end - Date.now())))); } if (was) { RQ.wait = 0; rqPaint(); } }   // show = 「요청 한도 · n초 뒤」 표시(티어 쪽만 · 최근 판이 한도를 기다리는 건 평소 일)
// 🧾 2026-12-18 사장님: 「라이엇 정보 받기 = 일부 실패」 = 중계가 한 사람(운영자) 요청을 1분 10번까지만 받음(UP_LIMIT · 429 too many) → 10명 티어 뒤 최근 판 요청이 막혀 9명 실패로 셌음
//   → 보드가 1분 9번까지만 보냄(RQ_PM) + 그래도 막히면(다른 창·다른 운영진) 기다렸다 이어서
const RQ_PM = 30, RQ_PM_WIN = 61000;   // 2026-12-18 중계 /riot/lookup 한도 = 1분 40번(예전 10번 UP_LIMIT) → 보드는 30번까지
//   자리 잡기 = 기다림이 끝나는 순간 바로 예약(slot)을 넣음 → ①·② 두 줄이 같이 돌아도 한도를 넘지 않음
async function rqWait(need, gen, low) { for (;;) { if (gen !== RQ.gen) throw new Error('stop'); const now = Date.now(); RQ.win = RQ.win.filter(x => now - x.t < RQ_WIN); RQ.posts = RQ.posts.filter(t => now - t < RQ_PM_WIN);
  const show = low ? () => !RQ.s1 : true;   // 최근 판 쪽 기다림은 티어가 다 끝난 뒤에만 「요청 한도 · n초」로 보임
  if (RQ.posts.length >= (window.__rqPm || RQ_PM)) { await rqSleep(Math.max(300, RQ.posts[0] + RQ_PM_WIN - now), gen, show); continue; }
  const MX = window.__rqMax || RQ_MAX, ua = RQ.win.reduce((s, x) => s + x.a, 0), uk = RQ.win.reduce((s, x) => s + x.k, 0), capA = MX - (low && RQ.s1 ? RQ_RES : 0);
  if ((ua + need.a <= capA && uk + need.k <= MX) || !RQ.win.length) { const slot = { t: now, a: need.a, k: need.k }; RQ.win.push(slot); RQ.posts.push(now); return slot; }
  // 가장 이른 자리가 풀릴 때까지(지역마다 · 모자란 쪽 기준)
  let acc = 0, until = now + 1000; const kk = ua + need.a > capA ? 'a' : 'k', over = kk === 'a' ? ua + need.a - capA : uk + need.k - MX;
  for (const x of RQ.win) { acc += x[kk]; if (acc >= over) { until = x.t + RQ_WIN; break; } }
  await rqSleep(Math.max(300, until - now), gen, show); } }
function rqErr(a) { return a.st === 403 ? '운영자 확인에 실패했습니다(다시 로그인해 주세요)' : a.st === 501 ? '중계에 라이엇 키가 없습니다' : a.st === 401 ? '로그인이 필요합니다' : `라이엇 정보를 받지 못했습니다(${a.st}${a.j && a.j.err ? ' · ' + esc(a.j.err) : ''})`; }
async function rqCall(body, need, gen, low) {
  for (let i = 0, busy = 0; i < 8; i++) {
    const slot = await rqWait(need, gen, low);
    if (_tnPx === undefined) { try { _tnPx = (await get('today/config/clipProxy')) || null; } catch (_) { _tnPx = null; } }
    if (!_tnPx) throw new Error('중계 주소가 없습니다');
    const h = { 'content-type': 'application/json', 'x-tn-app': 'today-naejeon', authorization: 'Bearer ' + await auth.currentUser.getIdToken() };
    if (CDB && CAUTH && CAUTH.currentUser) h['x-tn-ctok'] = await CAUTH.currentUser.getIdToken();
    const r = await fetch(String(_tnPx).replace(/\/$/, '') + '/riot/lookup', { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ c: COMM || '_base' }, body)) });
    const j = (await r.json().catch(() => null)) || {};
    if (j.ca != null || j.ck != null) { slot.a = Number(j.ca) || 0; slot.k = Number(j.ck) || 0; }   // 실제로 쓴 수(못 찾음 = asia 1번뿐)
    if (r.status === 429 && j.err === 'rate') { await rqSleep(Math.max(1, Math.min(130, Number(j.retry) || 10)) * 1000 + 300, gen); continue; }
    if (r.status === 429 && busy < 12) { busy++; i--; slot.a = slot.k = 0; await rqSleep(15000, gen, low ? () => !RQ.s1 : true); continue; }   // 중계 1분 한도(too many) = 라이엇은 안 부름 · 15초씩 기다렸다 다시(3분까지)
    return { st: r.status, j };
  }
  throw new Error('라이엇 요청 한도가 계속 막혀 멈췄습니다 · 잠시 뒤 다시 눌러 주세요');
}
function tnPosFromRg(rg) {   // 최근 랭크 → 주(5판+ 중 3판+ 1위) · 부(3판+ · 20%+)
  const n = Number(rg && rg.n) || 0, c = x => Number(((rg || {}).pos || {})[x]) || 0, L = TNC.POS.slice().sort((a, b) => c(b) - c(a));
  const p1 = n >= 5 && c(L[0]) >= 3 ? L[0] : null, p2 = p1 && c(L[1]) >= 3 && c(L[1]) / n >= 0.2 ? L[1] : null;
  return { p1, p2 };
}
function tnRgSum(games) {
  const pos = {}, ch = {}; let w = 0;
  for (const g of games) { if (g.w) w++; if (TNC.POS.includes(g.p)) pos[g.p] = (pos[g.p] || 0) + 1; const c = ch[g.c] || (ch[g.c] = [g.c, Number(g.ci) || 0, 0, 0]); c[2]++; if (g.w) c[3]++; }
  return { at: Date.now(), n: games.length, w, pos, ch: Object.values(ch).sort((a, b) => b[2] - a[2] || b[3] - a[3]).slice(0, 3) };
}
const tnQLab2 = q => q ? tnQLab(q) : '언랭';
function tnRiotUp(k, p, ri) {   // 라이엇 현재 티어 → 티어 칸(운영진 직접 입력·앱 랭크가 있으면 안 건드림)
  if (p.src === 'admin' || p.src === 'app') return {};
  const q = [ri.solo, ri.flex].find(x => x && tnTierOk(x.tier)), up = { [`pts/${k}/src`]: 'riot', [`pts/${k}/sa`]: Date.now(), [`pts/${k}/qx`]: `솔로 ${tnQLab2(ri.solo)} · 자유 ${tnQLab2(ri.flex)}` };
  if (q) { const T = String(q.tier).toUpperCase(); Object.assign(up, { [`pts/${k}/t`]: T, [`pts/${k}/d`]: tnDv(T, q.div), [`pts/${k}/lp`]: Number(q.lp) || 0, [`pts/${k}/n`]: (Number(q.w) || 0) + (Number(q.l) || 0), [`pts/${k}/un`]: null, [`pts/${k}/fq`]: q === ri.flex ? 1 : null }); }   // fq = 자유 랭크 티어(점수 반 티어 낮게)
  else Object.assign(up, { [`pts/${k}/t`]: null, [`pts/${k}/d`]: null, [`pts/${k}/lp`]: null, [`pts/${k}/n`]: null, [`pts/${k}/un`]: true, [`pts/${k}/fq`]: null });
  return up;
}
function rqList(t, all) {
  const PP = t.pts || {}, now = Date.now();
  return Object.keys(PP).filter(k => { const p = PP[k] || {}, rid = tnRidOf(k, p), ri = p.ri; if (!rid) return false; if (all || !ri) return true; if (tnRidNorm(ri.rid) !== tnRidNorm(rid)) return true; if (ri.nf) return now - (Number(ri.at) || 0) > RQ_NF_RETRY; return now - (Number(ri.at) || 0) > RQ_FRESH || !p.rg; });
}
async function rqRun(t, all, only) {   // only = [참가자 번호] = 그 사람만 처음부터(티어·레벨 → 최근 랭크 15판)
  // 2026-12-11 두 단계 = ① 티어·레벨(→ 바로 팀 짜기 가능) ② 최근 랭크 판 · 2026-12-18 = ①을 받는 동안 ②도 같이(①이 끝난 사람부터 · asia 한도가 남을 때)
  if (RQ.run && only) return toast('라이엇 정보를 받는 중입니다 · 끝난 뒤 눌러 주세요', true);
  if (RQ.run) { RQ.gen++; RQ.run = false; RQ.s1 = false; RQ.wait = 0; RQ.msg = `멈췄습니다 · 티어 ${RQ.d1}/${RQ.t1}명 · 최근 판 ${RQ.d2}/${RQ.t2}명 · 다시 누르면 이어서`; rqPaint(); return; }
  const tid = TSEL, comm0 = COMM, alive = () => COMM === comm0 && !!(S.tn && S.tn[tid]), list = only ? only.filter(k => (t.pts || {})[k] && tnRidOf(k, t.pts[k])) : rqList(t, all); if (only) all = true;
  if (!list.length) { RQ.msg = '새로 받을 사람이 없습니다 · 6시간 안에 받은 사람은 건너뜀(「모두 다시」로 전부)'; rqPaint(); return; }
  const gen = ++RQ.gen, now0 = Date.now(), PP0 = t.pts || {}, inList = new Set(list);
  const need1 = list.filter(k => { const p = PP0[k] || {}, ri = p.ri, rid = tnRidOf(k, p); return all || !ri || ri.nf || !ri.ap || tnRidNorm(ri.rid) !== tnRidNorm(rid) || now0 - (Number(ri.at) || 0) > RQ_FRESH; });
  const n1Set = new Set(need1), q2 = [], inQ = new Set(); let wake = null; const nudge = () => { if (wake) { const f = wake; wake = null; f(); } };   // ② 줄에 사람이 들어오면 바로 깨움
  const push2 = (k, fresh) => { if (inQ.has(k) || !inList.has(k)) return; const p = (((S.tn[tid] || {}).pts) || {})[k] || {}, ri = p.ri; if (!ri || ri.nf || !ri.ap) return;
    if (!(fresh || all || !p.rg || Date.now() - (Number(p.rg.at) || 0) > RQ_FRESH)) return; inQ.add(k); q2.push(k); RQ.t2++; nudge(); };
  Object.assign(RQ, { run: true, s1: need1.length > 0, stage: need1.length ? 1 : 2, d1: 0, t1: need1.length, d2: 0, t2: 0, fail: 0, nf: 0, fail2: 0, msg: '', cur: '', cur2: '', wait: 0, tid, tname: t.name || '', dock: false });
  for (const k of list) if (!n1Set.has(k)) push2(k);   // 계정은 이미 있고 판만 오래된 사람 = 처음부터 ② 줄에
  rqPaint();
  let stopMsg = '', halt = false;
  const live = () => !halt && gen === RQ.gen && alive();
  const save = async up => { if (gen !== RQ.gen || !alive()) return false; await api('PATCH', tnP(tid), up); tnLocalPatch(S.tn[tid], up); return true; };
  const redraw = () => { if (TSEL !== tid) return; const ae = document.activeElement; if (!(ae && ae.closest && ae.closest('#tn-detail') && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName))) renderTourDetail(); };
  const fail = e => { if (e && e.message !== 'stop' && !stopMsg) stopMsg = esc(e.message); halt = true; };
  const st1 = async () => {   // ① 티어·레벨
    try {
      for (const k of need1) {
        if (!live()) break;
        const t2 = S.tn[tid], p = t2 && (t2.pts || {})[k]; if (!p) { RQ.d1++; continue; }
        const rid = tnRidOf(k, p), rs = tnRidSplit(rid); RQ.cur = rid; rqPaint();
        const up = {}; let ok = false;
        if (!rs) { up[`pts/${k}/ri`] = { nf: 1, at: Date.now(), rid }; RQ.nf++; }
        else {
          const useAp = !!(p.ri && p.ri.ap && tnRidNorm(p.ri.rid) === tnRidNorm(rid));
          const a = await rqCall(useAp ? { op: 'acct', ap: p.ri.ap } : { op: 'acct', n: rs.n, t: rs.t }, RQ_N1, gen);
          if (a.st === 404) { up[`pts/${k}/ri`] = { nf: 1, at: Date.now(), rid }; up[`pts/${k}/rg`] = null; RQ.nf++; }
          else if (a.st !== 200 || !a.j.ap) { if (!stopMsg) stopMsg = rqErr(a); if (a.st === 401 || a.st === 403 || a.st === 501) { halt = true; break; } RQ.fail++; RQ.d1++; continue; }
          else {
            const ri = { ap: a.j.ap, at: Date.now(), rid: `${a.j.n}#${a.j.t}` };
            if (a.j.lv != null) ri.lv = a.j.lv; if (a.j.solo) ri.solo = a.j.solo; if (a.j.flex) ri.flex = a.j.flex;
            up[`pts/${k}/ri`] = ri; ok = true;
            if (tnIsX(k)) Object.assign(up, { [`pts/${k}/xn`]: a.j.n, [`pts/${k}/tg`]: a.j.t, [`pts/${k}/rid`]: ri.rid });   // 라이엇이 아는 정확한 글자
            if (!(t2.pcfg && t2.pcfg.lock)) Object.assign(up, tnRiotUp(k, p, ri));   // 점수 확정 중엔 티어 칸은 그대로(라이엇 정보만)
          }
        }
        if (!(await save(up))) break;
        if (ok) push2(k, true);   // 계정을 새로 받은 사람 = 판도 새로
        RQ.d1++; rqPaint(); redraw();
      }
    } catch (e) { fail(e); }
    RQ.s1 = false; RQ.stage = 2; RQ.cur = ''; RQ.wait = 0; nudge(); rqPaint(); redraw();
  };
  const st2 = async () => {   // ② 최근 랭크 15판(①과 같이 · asia 한도가 남을 때)
    try {
      for (;;) {
        if (!live()) break;
        if (!q2.length) { if (!RQ.s1) break; await new Promise(f => { wake = f; setTimeout(f, 1000); }); continue; }
        const k = q2.shift(), p = ((S.tn[tid] || {}).pts || {})[k]; if (!p || !p.ri || !p.ri.ap) { RQ.d2++; continue; }
        RQ.cur2 = tnRidOf(k, p); rqPaint();
        const g = await rqCall({ op: 'games', ap: p.ri.ap }, RQ_N2, gen, true);
        if (g.st === 200 && Array.isArray(g.j.games)) { const rg = tnRgSum(g.j.games), up = { [`pts/${k}/rg`]: rg }, t3 = S.tn[tid] || {}, p3 = (t3.pts || {})[k] || p;
          if (TNC.ptCfg(t3).game === 'sr' && !(t3.pcfg && t3.pcfg.lock) && !p3.p1) { const F = tnPosFromRg(rg); if (F.p1) { up[`pts/${k}/p1`] = F.p1; up[`pts/${k}/pr`] = 1; if (F.p2 && !p3.p2) up[`pts/${k}/p2`] = F.p2; } }   // 🧭 신청 포지션이 없으면 최근 판으로
          if (!(await save(up))) break; }
        else { RQ.fail2++; if (g.st === 401 || g.st === 403 || g.st === 501) { if (!stopMsg) stopMsg = rqErr(g); halt = true; break; } }
        RQ.d2++; RQ.cur2 = ''; rqPaint(); redraw();
      }
    } catch (e) { fail(e); }
  };
  await Promise.all([st1(), st2()]);
  if (gen !== RQ.gen) return;
  RQ.run = false; RQ.s1 = false; RQ.cur = RQ.cur2 = ''; RQ.wait = 0; RQ.dock = true;   // 다른 화면에 있었으면 끝 결과를 아래 칸으로
  RQ.msg = (stopMsg ? `<b class="bad">${stopMsg}</b> · ` : '') + (only && only.length === 1 ? `${esc(tnPN(only[0], ((S.tn[tid] || {}).pts || {})[only[0]]))} · ` : '') + `티어 ${RQ.d1}명${RQ.t2 ? ` · 최근 판 ${RQ.d2}/${RQ.t2}명` : ''} 받음${RQ.nf ? ` · <b>못 찾음 ${RQ.nf}명</b>(아이디를 고쳐 주세요)` : ''}${RQ.fail + RQ.fail2 ? ` · <b class="bad">못 받음 ${RQ.fail + RQ.fail2}명</b>(다시 누르면 못 받은 사람만 이어서)` : ''}`;
  rqPaint(); await loadTour();
}
// 🔎 라이엇 정보 표시(참가자 표) — 판 수가 적으면 티어가 실력과 다를 수 있음 = 「판 적음」 · 레벨이 낮은데 티어가 높으면 「부계정?」(다른 계정이 본계정일 수 있음)
const RI_ICON = id => `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${Number(id) || 0}.png`;
function tnRiQ(ri) { return ri && !ri.nf ? ([ri.solo, ri.flex].find(x => x && tnTierOk(x.tier)) || null) : null; }
function tnRiFlags(p) {
  const ri = p.ri, q = tnRiQ(ri), n = q ? (Number(q.w) || 0) + (Number(q.l) || 0) : 0, f = {};
  if (!ri || ri.nf) return f;
  f.rel = !q ? 'few' : n >= 100 ? 'many' : n >= 30 ? 'mid' : 'few';
  if (q && ri.lv != null && ri.lv < 80 && TNC.TIERS.indexOf(String(q.tier).toUpperCase()) >= TNC.TIERS.indexOf('EMERALD')) f.smurf = true;
  const rg = p.rg; if (rg && rg.n >= 5 && p.p1) { const e = Object.entries(rg.pos || {}).sort((a, b) => b[1] - a[1])[0]; if (e && e[0] !== p.p1 && e[1] / rg.n >= 0.5) f.pmis = e[0]; }
  return f;
}
function tnRiOne(k, p) { const rid = tnRidOf(k, p); return rid ? `<button class="ri-re" data-ta="priot1" data-k="${esc(k)}"${RQ.run ? ' disabled' : ''} title="${esc(rid)} · 이 사람만 라이엇 정보를 다시 받습니다(티어·레벨 → 최근 랭크 15판 · 약 30초 · 점수 잠금 중엔 티어 칸은 그대로)">라이엇 다시 받기</button>` : ''; }   // 🔁 2026-12-17 사장님: 「각 사람마다 각자 갱신」 = 이름 칸 아래(라이엇 칸은 좁아 줄이 늘어남)
function tnRiHtml(k, p, dis) {
  const rid = tnRidOf(k, p), ri = p.ri;
  if (!rid) return '<span class="mute">아이디 없음</span>';
  if (!ri || tnRidNorm(ri.rid) !== tnRidNorm(rid)) return '<span class="mute">아직 안 받음</span>';
  if (ri.nf && tnRidApp(k)) return `<div class="ri-nf"><b>라이엇 아이디를 못 찾음</b><span class="mute">앱 계정 ${esc(rid)}</span></div>`;
  if (ri.nf) return `<div class="ri-nf"><b>라이엇 아이디를 못 찾음</b><input class="in" data-rid="${esc(k)}" value="${esc(rid)}" placeholder="이름#태그" title="고쳐 쓰고 Enter · 다시 받기에 들어감"${dis}></div>`;
  const q = tnRiQ(ri), F = tnRiFlags(p), rg = p.rg, n = q ? (Number(q.w) || 0) + (Number(q.l) || 0) : 0;
  const REL = { many: ['판 많음', 'ok'], mid: ['보통', ''], few: ['판 적음', 'warn'] }[F.rel] || ['', ''];
  const l1 = `<div class="ri-l1">${ri.lv != null ? `<span class="lv">Lv ${esc(ri.lv)}</span>` : ''}<span title="이번 시즌 · ${q === ri.solo ? '솔로 랭크' : '자유 랭크'}">${q ? `${esc(tnQLab(q))} · ${q.w}승 ${q.l}패 ${n ? Math.round(q.w / n * 100) : 0}%` : '언랭'}</span>${REL[0] ? `<em class="rel ${REL[1]}" title="이번 시즌 랭크 ${n}판 · 판이 적으면 티어가 실력과 다를 수 있음">${REL[0]}</em>` : ''}${F.smurf ? `<em class="rel bad" title="레벨 ${esc(ri.lv)}에 ${esc(tnQLab(q))} · 다른 계정이 본계정일 수 있습니다">부계정?</em>` : ''}</div>`;
  if (!rg) return l1 + `<div class="ri-l2 mute">${RQ.run ? '최근 랭크 판 받는 중' : '최근 랭크 판 아직 안 받음'}</div>`;
  if (!rg.n) return l1 + '<div class="ri-l2 mute">최근 랭크 판 없음</div>';
  const PS = TNC.POS.map(x => [x, (rg.pos || {})[x] || 0]).filter(x => x[1]);
  const bar = `<span class="ri-pos" title="최근 랭크 ${rg.n}판 포지션 · ${PS.map(([x, c]) => TNC.POS_KO[x] + ' ' + c).join(' · ')}">${PS.map(([x, c]) => `<i class="p-${x}${p.p1 === x ? ' me' : ''}" style="flex:${c}">${c / rg.n >= 0.2 ? TNC.POS_KO[x] : ''}</i>`).join('')}</span>`;
  const ch = (rg.ch || []).map(c => c[1] ? `<img src="${RI_ICON(c[1])}" alt="" title="${esc(c[0])} ${c[2]}판 ${c[3]}승" loading="lazy">` : `<span title="${esc(c[0])} ${c[2]}판">${esc(String(c[0]).slice(0, 2))}</span>`).join('');
  return l1 + `<div class="ri-l2">${bar}<span class="ri-ch">${ch}</span><span class="ri-w" title="최근 랭크 ${rg.n}판 승률(참고)">${rg.w}승 ${rg.n - rg.w}패</span>${F.pmis ? `<em class="rel warn" title="고른 주 포지션 = ${TNC.POS_KO[p.p1]} · 최근 랭크는 ${TNC.POS_KO[F.pmis]}를 더 많이 함">최근 ${TNC.POS_KO[F.pmis]}</em>` : ''}</div>`;
}
// 🧺 실력 묶음 = 점수 순으로 팀 수만큼씩 끊음(1묶음 = 가장 높은 팀 수만큼) · 팀마다 묶음마다 한 명씩이면 고르게(멸망전 방식) · 5묶음 넘는 사람 = 여분(후보 쪽)
function tnPots(t, PC, EV) {
  const PP = t.pts || {}, nT = Math.max(2, tnTeams(t).length || Math.ceil(Object.keys(PP).length / TNC.MAIN_MAX));
  const L = Object.entries(PP).map(([k, p]) => ({ k, v: TNC.playerPts(p || {}, PC.game === 'sr' ? (p || {}).p1 : null, PC, EV[k]) })).filter(x => x.v != null).sort((a, b) => b.v - a.v);
  const m = {}; L.forEach((x, i) => { const g = Math.floor(i / nT) + 1; m[x.k] = g <= TNC.MAIN_MAX ? g : 0; });
  return { m, nT };
}
const tnPotTag = (g, nT) => g == null ? '' : `<i class="pot p${g}" title="${g ? `실력 묶음 ${g} · 점수 순으로 ${nT}명(팀 수)씩 끊음 · 팀마다 묶음 하나씩이면 고르게` : '여분 · 5묶음 아래(후보로 쓰기 좋음)'}">${g ? g + '묶음' : '여분'}</i>`;
// 🧺 묶음 배치 = 1묶음부터 · 점수 합이 가장 낮은 팀이 그 묶음에서 포지션이 맞는 가장 높은 사람을 가져감 → 같은 묶음끼리 맞바꿔 팀 차이를 줄임
//   포지션 숙련(2026-12-12) = 주 0 · 부 8 · 경험 16 · 안 해 봄 30 + 포지션 바꾼 사람이 한 팀에 몰리면 나쁘게(자동 배치 tourney.js와 같음)
function tnPotAssign(t) {
  const PC = TNC.ptCfg(t), PP = t.pts || {}, EV = tnEvs(t) || {}, teams = tnTeams(t), sr = PC.game === 'sr', POT = tnPots(t, PC, EV).m, MX = TNC.MAIN_MAX;
  const inTeam = {}, T = teams.map(tm => { const fixed = [];
    for (const [k, m] of Object.entries(tm.mem || {})) { if (!m) continue; inTeam[k] = 1; if (m.r === 'sub') continue; if (TAUTO_ALL && m.r !== 'cap') { inTeam[k] = 0; continue; } fixed.push({ k, pos: sr ? (m.pos || (PP[k] || {}).p1 || null) : null }); }
    return { id: tm.id, fixed, add: [] }; });
  const free = Object.keys(PP).filter(k => !inTeam[k]);
  if (!free.length) return { err: TAUTO_ALL ? '다시 배치할 참가자가 없습니다' : '팀이 없는 참가자가 없습니다 · 참가 접수에서 참가자를 더하거나 「이미 넣은 선수도 다시」를 켜 주세요' };
  const pv = (k, pos) => { const v = TNC.playerPts(PP[k] || {}, pos, PC, EV[k]); return v == null ? 50 : v; };
  const all = tm => tm.fixed.concat(tm.add), used = (tm, skip) => new Set(all(tm).filter(x => x !== skip).map(x => x.pos).filter(Boolean));
  const offN = (k, pos) => sr && pos ? Math.max(0, TNC.posLv(PP[k], pos)) : 0, CST = [0, 8, 16, 30];
  const fit = (tm, k, skip) => { if (!sr) return { pos: null, c: 0 }; const u = used(tm, skip), open = TNC.POS.filter(x => !u.has(x)); if (!open.length) return { pos: null, c: 0 };
    const best = open.map(x => ({ pos: x, c: offN(k, x), v: pv(k, x) })).sort((a, b) => a.c - b.c || b.v - a.v)[0]; return { pos: best.pos, c: best.c }; };
  const sum = tm => all(tm).reduce((s, x) => s + pv(x.k, x.pos), 0);
  const left = [];
  const place = list => { for (const k of list) { const open = T.filter(tm => all(tm).length < MX); if (!open.length) { left.push(k); continue; } open.sort((a, b) => fit(a, k).c - fit(b, k).c || sum(a) - sum(b)); const tm = open[0]; tm.add.push({ k, pos: fit(tm, k).pos }); } };
  const byV = (a, b) => pv(b, (PP[b] || {}).p1) - pv(a, (PP[a] || {}).p1);
  for (let g = 1; g <= MX; g++) {
    const pool = free.filter(k => POT[k] === g).sort(byV);
    const need = T.filter(tm => all(tm).length < MX && !all(tm).some(x => POT[x.k] === g)).sort((a, b) => sum(a) - sum(b));
    for (const tm of need) { if (!pool.length) break; let bi = 0, bc = 9; pool.forEach((k, i) => { const c = fit(tm, k).c; if (c < bc) { bc = c; bi = i; } }); const k = pool.splice(bi, 1)[0]; tm.add.push({ k, pos: fit(tm, k).pos }); }
    left.push(...pool);
  }
  const rest = free.filter(k => !(POT[k] >= 1) && !left.includes(k)).sort(byV), extra = left.splice(0).sort(byV);
  place(extra.concat(rest));
  const score = () => { const s = T.map(sum); let sub = 0, exp = 0, off = 0, pen = 0; const mv = T.map(tm => { let n = 0; for (const x of all(tm)) { const o = offN(x.k, x.pos); pen += CST[o]; if (o) n++; if (o === 1) sub++; else if (o === 2) exp++; else if (o === 3) off++; } return n; });
    const spread = Math.max(...s) - Math.min(...s); return { s, spread, sub, exp, off, c: spread + pen + (mv.length > 1 ? (Math.max(...mv) - Math.min(...mv)) * 6 : 0) }; };
  let cur = score();
  for (let it = 0; it < 400; it++) {   // 같은 묶음끼리 맞바꾸기(나아질 때만)
    let best = null;
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) for (const x of T[i].add) for (const y of T[j].add) {
      if ((POT[x.k] || 0) !== (POT[y.k] || 0)) continue;
      const xp = x.pos, yp = y.pos, xk = x.k; x.k = y.k; y.k = xk;
      if (sr) { x.pos = null; y.pos = null; x.pos = fit(T[i], x.k, x).pos; y.pos = fit(T[j], y.k, y).pos; }
      const s = score(); if (s.c < cur.c - 0.01 && (!best || s.c < best.s.c)) best = { x, y, s, xp: x.pos, yp: y.pos };
      y.k = x.k; x.k = xk; x.pos = xp; y.pos = yp;
    }
    if (!best) break;
    const xk = best.x.k; best.x.k = best.y.k; best.y.k = xk; best.x.pos = best.xp; best.y.pos = best.yp; cur = best.s;
  }
  const r1 = v => Math.round(v * 10) / 10, cap = Number(PC.cap) || 0;
  return { assign: Object.fromEntries(T.map(tm => [tm.id, tm.add.map(x => ({ k: x.k, pos: x.pos }))])), sums: Object.fromEntries(T.map((tm, i) => [tm.id, r1(cur.s[i])])), spread: r1(cur.spread), sub: cur.sub, exp: cur.exp, off: cur.off, over: cap ? r1(cur.s.reduce((a, v) => a + Math.max(0, v - cap), 0)) : 0, left, pot: true };
}
// 🏷️ 팀 특징 = 자동 칩(묶음·판 적은 선수·부계정?·최근 승률) + 운영진 메모 teams/{팀}/note(60자)
function tnTraitsHtml(tm, t, PC, EV, POTS) {
  const PP = t.pts || {}, mem = Object.entries(tm.mem || {}).filter(([, m]) => m && m.r !== 'sub').map(([k]) => k);
  const pots = mem.map(k => POTS.m[k]).filter(g => g != null), cnt = {}; for (const g of pots) cnt[g] = (cnt[g] || 0) + 1;
  const few = mem.filter(k => PP[k] && tnRiFlags(PP[k]).rel === 'few').length, smurf = mem.filter(k => PP[k] && tnRiFlags(PP[k]).smurf).length;
  let rw = 0, rn = 0; for (const k of mem) { const g = PP[k] && PP[k].rg; if (g && g.n) { rw += g.w; rn += g.n; } }
  const potRow = Object.keys(PP).length ? `<span class="tn-potrow" title="이 팀 선수의 실력 묶음 · 묶음마다 한 명이면 고르게">${Array.from({ length: TNC.MAIN_MAX }, (_, i) => i + 1).map(g => `<i class="p${g}${cnt[g] > 1 ? ' dup' : cnt[g] ? ' on' : ''}" title="${g}묶음${cnt[g] > 1 ? ' · ' + cnt[g] + '명(겹침)' : cnt[g] ? '' : ' · 없음'}">${g}</i>`).join('')}</span>` : '';
  const nOc = mem.filter(ttCan).length, nTt = mem.filter(k => ttOf(k)).length;   // 🧩 오더 가능(메인·서브 오더 배지) 수 · 유형을 아는 선수가 있을 때만
  const ocChip = window.TT && nTt ? (nOc ? `<em class="oc" title="메인·서브 오더 태그를 단 선수">${window.TT.icon('oc')}오더 ${nOc}</em>` : `<em class="warn" title="메인·서브 오더 태그를 단 선수가 없습니다${nTt < mem.length ? ` · 케미태그 없는 선수 ${mem.length - nTt}명` : ''}">오더 없음</em>`) : '';
  const chips = [ocChip, few ? `<em class="warn" title="이번 시즌 랭크 판이 적은 선수 · 티어가 실력과 다를 수 있음">판 적음 ${few}</em>` : '', smurf ? `<em class="bad" title="레벨이 낮은데 티어가 높은 선수">부계정? ${smurf}</em>` : '', rn >= 20 ? `<em title="이 팀 선수들의 최근 랭크 ${rn}판(참고)">최근 랭크 ${Math.round(rw / rn * 100)}%</em>` : ''].filter(Boolean).join('');
  return `<div class="tn-traits">${potRow}${chips}<input class="in tn-note" data-tnote="${esc(tm.id)}" maxlength="60" placeholder="팀 메모 · 특징·주의할 점" value="${esc(tm.note || '')}"></div>`;
}
function tnPtAct(b, t, a, k, teams) {
  const PP = t.pts || {}, PC = TNC.ptCfg(t), lock = !!(t.pcfg && t.pcfg.lock);
  if (a === 'ped') { if (TPED.has(k)) TPED.delete(k); else TPED.add(k); const tr = [...document.querySelectorAll('.tn-pt tr.ped')].find(x => x.dataset.of === k); if (tr) tr.hidden = !TPED.has(k); b.classList.toggle('on', TPED.has(k)); return; }   // 🧾 2026-12-18 고치기 = 그 줄 아래 칸만 펼침(다시 그리지 않음)
  if (a === 'pres') { TPRES = null; return renderTourDetail(); }
  if (a === 'pgo') { const r = document.querySelector('.tn-pt tr.pnw') || document.querySelector('.tn-pt'); if (r) r.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  if (lock && /^(padd|pxadd|plink|pdel|pteams|pgame|pdef|pcap|pfill|pmem|pmemall)$/.test(a)) return toast('점수가 확정돼 있습니다 · 「확정 풀기」를 누른 뒤 고쳐 주세요', true);
  if (a === 'padd') { const acc = (S.accounts || {})[k] || {}, ap = tnAccPos(k); TPQ = '';
    return tnDo(async () => { await tnRatings(true); const ar = tnAppRank(k), up = { [`pts/${k}/n`]: acc.name || '?', [`pts/${k}/xn`]: acc.name || '?' };   /* xn = 이름(n은 랭크 판 수로 덮임) */ if (PC.game === 'sr') { if (ap.p1) up[`pts/${k}/p1`] = ap.p1; if (ap.p2) up[`pts/${k}/p2`] = ap.p2; } if (ar) Object.assign(up, tnRankUp(k, ar)); await api('PATCH', tnP(TSEL), up); tnResSet('한 명 더하기', { add: [{ k, n: acc.name || '?' }] }); }, `${acc.name || '?'}님을 참가자로 더했습니다`); }
  if (a === 'pmemall') { const box = b.closest('.tn-mimp'), cs = [...box.querySelectorAll('[data-pmem]:not(:disabled)')], all = cs.length && cs.every(c => c.checked);
    for (const c of cs) { c.checked = !all; if (all) TPMEM.sel.delete(c.dataset.pmem); else TPMEM.sel.add(c.dataset.pmem); } tnMemPaint(box); return; }
  if (a === 'pmem') { const ks = [...TPMEM.sel].filter(x => !PP[x] && PKEY.test(x) && (((S.accounts || {})[x] || {}).pub > 0)); if (!ks.length) return;
    return tnDo(async () => { await tnRatings(true); const up = {};
      for (const k2 of ks) { const acc = (S.accounts || {})[k2] || {}, ap = tnAccPos(k2), ar = tnAppRank(k2), nm = acc.name || memName(k2, (S.members || {})[k2]).split('#')[0];
        up[`pts/${k2}/n`] = nm; up[`pts/${k2}/xn`] = nm; if (PC.game === 'sr') { if (ap.p1) up[`pts/${k2}/p1`] = ap.p1; if (ap.p2) up[`pts/${k2}/p2`] = ap.p2; } if (ar) Object.assign(up, tnRankUp(k2, ar)); }
      await api('PATCH', tnP(TSEL), up); TPMEM.sel.clear(); tnResSet('회원에서 고르기', { add: ks.map(k2 => ({ k: k2, n: up[`pts/${k2}/xn`] })) });
      await logIt({ act: 'tpts', target: TSEL, name: t.name, reason: `회원 불러오기 ${ks.length}명` }); }, `회원 ${ks.length}명을 참가자로 더했습니다`); }
  if (a === 'ppaste') { const txt = ($('tn-paste') || {}).value || ''; TPASTE.txt = txt;
    const P = tnPasteParse(txt), EV = tnEvs(t) || {}; if (!P.lines) return toast('붙여 넣은 줄이 없습니다', true);
    return tnDo(async () => { await tnRatings(true); const up = {}, add = [], already = []; let n = 0;
      for (const x of P.found) { if (PP[x.k]) { already.push(tnPN(x.k, PP[x.k])); continue; } n++; const acc = (S.accounts || {})[x.k] || {}, ar = tnAppRank(x.k), ap = tnAccPos(x.k); up[`pts/${x.k}/n`] = acc.name || '?'; up[`pts/${x.k}/xn`] = acc.name || '?';
        if (PC.game === 'sr') { const p1 = x.p1 || ap.p1, p2 = x.p1 ? x.p2 : ap.p2; if (p1) up[`pts/${x.k}/p1`] = p1; if (p2 && p2 !== p1) up[`pts/${x.k}/p2`] = p2; } /* 🧭 신청 글에 포지션이 있으면 그 대회는 그 값 · 없으면 본인이 앱에서 정한 값 */ if (ar) Object.assign(up, tnRankUp(x.k, ar)); add.push({ k: x.k, n: acc.name || '?' });
        if (x.tier) { if (ar && ar.ht) up[`pts/${x.k}/hsx`] = tnHsDiff(x.tier.t, x.tier.d, ar.ht, ar.hd); else { up[`pts/${x.k}/ht`] = x.tier.t; up[`pts/${x.k}/hd`] = x.tier.d || null; up[`pts/${x.k}/hs`] = 1; } } }   // 🧾 신청 글 최고 티어 = 앱이 모를 때만 · 앱이 알면 비교만
      let nx = 0; for (const x of P.ext) { if (tnRidFind(t, x.rid)) { already.push(x.rid); continue; } const r = tnXUp(x.rid, x.p1, x.p2, PC.game === 'sr', x.tier); if (!r || up[`pts/${r.k}`]) continue; Object.assign(up, r.up); nx++; add.push({ k: r.k, n: x.rid }); }
      if (n || nx) await api('PATCH', tnP(TSEL), up);
      tnResSet('신청 명단 붙여넣기', { lines: P.lines, add, already, miss: P.miss, dup: P.dup, nopub: P.nopub });
      if (!P.miss.length && !P.dup.length) { TPASTE.txt = ''; } }, null); }
  if (a === 'pxadd') { const rid = TPQ.trim(), r0 = tnRidSplit(rid); if (!r0) return toast('「이름#태그」로 적어 주세요', true);
    if (tnRidFind(t, rid)) return toast('이미 참가자입니다', true);
    const app = tnAppByRid(rid); if (app && ((S.accounts || {})[app.key] || {}).pub > 0) return tnPtAct(b, t, 'padd', app.key, teams);
    const r = tnXUp(rid, null, null, PC.game === 'sr'); TPQ = '';
    return tnDo(async () => { await api('PATCH', tnP(TSEL), r.up); tnResSet('한 명 더하기', { add: [{ k: r.k, n: r0.n + '#' + r0.t }] }); }, `${r0.n}#${r0.t}님을 라이엇 아이디로 더했습니다 · 「라이엇 정보 받기」로 티어를 채웁니다`); }
  if ((a === 'priot' || a === 'priot1' || a === 'priotall') && RQ.run && RQ.tid !== TSEL) return toast(`「${RQ.tname || '다른 대회'}」 라이엇 정보를 받는 중입니다 · 화면 아래 칸에서 멈추거나 끝난 뒤 눌러 주세요`, true);
  if (a === 'priot') return rqRun(t, false);
  if (a === 'priot1') return k ? rqRun(t, true, [k]) : undefined;   // 🔁 그 사람만 다시 받기(점수 잠금과 상관없음 = 라이엇 정보만)
  if (a === 'priotall') { if (RQ.run) return; if (!confirm('참가자 전원의 라이엇 정보를 처음부터 다시 받을까요? (한 사람에 약 30초 · 80명이면 약 40분)')) return; return rqRun(t, true); }
  if (a === 'plink') { const L = tnLinkable(t); if (!L.length) return; if (!confirm(`${L.map(x => x.n).join(', ')}님이 앱에 들어와 기록 공개에 동의했습니다.\n라이엇 아이디로 넣은 참가자를 앱 계정으로 이을까요? (팀 명단·지명 기록도 같이 옮김)`)) return;
    return tnDo(async () => { await tnRatings(true); await api('PATCH', tnP(TSEL), tnLinkUp(t, L)); await logIt({ act: 'tpts', target: TSEL, name: t.name, reason: `앱 계정과 잇기 ${L.length}명` }); }, `${L.length}명을 앱 계정과 이었습니다`); }   // 다 찾았으면 붙여넣기 칸을 접음(표가 바로 보이게 · 결과 글은 남음)
  if (a === 'pteams') { const EV = tnEvs(t) || {}; let n = 0;
    return tnDo(async () => { await tnRatings(true); const up = {}, add = [];
      for (const tm of teams) for (const [k2, m] of Object.entries(tm.mem || {})) if (!PP[k2]) { n++; add.push({ k: k2, n: (m && m.n) || '?' }); const ap = tnAccPos(k2), ar = tnAppRank(k2); up[`pts/${k2}/n`] = (m && m.n) || '?'; up[`pts/${k2}/xn`] = (m && m.n) || '?'; if (PC.game === 'sr') { if (ap.p1) up[`pts/${k2}/p1`] = ap.p1; if (ap.p2) up[`pts/${k2}/p2`] = ap.p2; } if (ar) Object.assign(up, tnRankUp(k2, ar)); }
      await api('PATCH', tnP(TSEL), up); tnResSet('팀에 넣은 선수', { add }); }, '팀에 넣은 선수를 참가자로 더했습니다'); }
  if (a === 'pfill') { if (lock) return toast('점수가 확정돼 있습니다 · 「확정 풀기」를 누른 뒤 채워 주세요', true);
    return tnDo(async () => { await tnRatings(true); const ks = tnFillable(t), up = {}; for (const k2 of ks) Object.assign(up, tnRankUp(k2, tnAppRank(k2), PP[k2])); if (ks.length) await api('PATCH', tnP(TSEL), up); toast(ks.length ? `${ks.length}명 티어를 앱 랭크로 채웠습니다` : '새로 채울 사람이 없습니다'); }); }
  if (a === 'pdel') { const p = PP[k] || {}; if (!confirm(`${tnPN(k, p)}님을 참가자에서 뺄까요? 넣은 티어·조정도 지워집니다(팀 명단은 그대로).`)) return; return tnDo(() => api('DELETE', tnP(TSEL, `pts/${k}`)), '참가자에서 뺐습니다'); }
  if (a === 'pgame') return tnDo(() => api('PUT', tnP(TSEL, 'pcfg/game'), b.dataset.v === 'aram' ? 'aram' : 'sr'));
  if (a === 'pdef') { if (!confirm('포지션 가중치·감점·최고 티어 반영·판 적음 기준·기록 보정 기간·대회 경기 무게를 가정값으로 되돌릴까요? (상한·게임은 그대로)')) return; const up = { 'pcfg/w': null, 'pcfg/sub': null, 'pcfg/exp': null, 'pcfg/off': null, 'pcfg/hi': null, 'pcfg/hiMin': null, 'pcfg/hiMax': null, 'pcfg/hiK': null, 'pcfg/decN': null, 'pcfg/flexAdj': null, 'pcfg/selfW': null, 'pcfg/evDays': null, 'pcfg/hiFew': null, 'pcfg/fewN': null, 'pcfg/tw': null }; return tnDo(() => api('PATCH', tnP(TSEL), up), '가정값으로 되돌렸습니다'); }
  if (a === 'plock') { const on = !lock; if (on && Object.values(PP).some(p => TNC.basePts(p || {}, PC) == null) && !confirm('티어를 넣지 않은 참가자가 있습니다. 그래도 확정할까요?')) return;
    return tnDo(async () => { await api('PATCH', tnP(TSEL), tnLockUp(t, on)); await logIt({ act: 'tpts', target: TSEL, name: t.name, reason: on ? `점수 확정 · ${Object.keys(PP).length}명` : '점수 확정 풀기' }); }, on ? '점수를 확정했습니다 · 이제 이 점수로 팀을 짭니다' : '확정을 풀었습니다'); }
  if (a === 'pcap') { const EV = tnEvs(t) || {}, inTeam = {}; const T = teams.map(tm => ({ id: tm.id, fixed: Object.entries(tm.mem || {}).filter(([, m]) => m && m.r !== 'sub').map(([k2, m]) => { inTeam[k2] = 1; return { k: k2, pos: PC.game === 'sr' ? (m.pos || (PP[k2] || {}).p1 || null) : null }; }) }));
    for (const tm of teams) for (const [k2, m] of Object.entries(tm.mem || {})) if (m && m.r === 'sub') inTeam[k2] = 1;
    if (teams.length < 2) return toast('팀을 2개 이상 만든 뒤 제안할 수 있습니다(팀장만 먼저 넣어도 됩니다)', true);
    const free = Object.keys(PP).filter(k2 => !inTeam[k2]), r = TNC.suggestCap({ teams: T, free, pts: PP, evs: EV, cfg: PC });
    if (!confirm(`상한 ${r.cap}점을 제안합니다.\n자동으로 가장 고르게 짜면 팀 합이 ${Math.min(...Object.values(r.r.sums))}~${Math.max(...Object.values(r.r.sums))}점이 됩니다(차이 ${r.r.spread}점).\n이 상한이면 모든 팀을 포지션마다 1명씩 짤 수 있습니다. 적용할까요?`)) return;
    return tnDo(() => api('PUT', tnP(TSEL, 'pcfg/cap'), r.cap), `상한 ${r.cap}점`); }
  if (a === 'mpos') { const tm = t.teams && t.teams[k], m = tm && tm.mem && tm.mem[b.dataset.p]; if (!m) return; const cur = m.pos || (PP[b.dataset.p] || {}).p1 || null, nx = TNC.POS[(TNC.POS.indexOf(cur) + 1) % TNC.POS.length];
    return tnDo(() => api('PUT', tnP(TSEL, `teams/${k}/mem/${b.dataset.p}/pos`), nx)); }
  if (a === 'auto') { TAUTO = tnAutoRun(t); return renderTourDetail(); }
  if (a === 'autoall') { TAUTO_ALL = !TAUTO_ALL; TAUTO = tnAutoRun(t); return renderTourDetail(); }
  if (a === 'autopot') { TAUTO_POT = !TAUTO_POT; TAUTO = tnAutoRun(t); return renderTourDetail(); }
  if (a === 'autoclose') { TAUTO = null; return renderTourDetail(); }
  if (a === 'autoapply') { const A = TAUTO; if (!A || A.err) return; const up = {};
    if (TAUTO_ALL) for (const tm of teams) for (const [k2, m] of Object.entries(tm.mem || {})) if (m && m.r !== 'sub' && m.r !== 'cap') up[`teams/${tm.id}/mem/${k2}`] = null;
    let n = 0; for (const [tid, L] of Object.entries(A.assign)) for (const x of L) { for (const tm of teams) if (tm.id !== tid && tm.mem && tm.mem[x.k]) up[`teams/${tm.id}/mem/${x.k}`] = null;
      up[`teams/${tid}/mem/${x.k}`] = Object.assign({ n: tnPN(x.k, PP[x.k]), r: '' }, x.pos ? { pos: x.pos } : {}); n++; }
    TAUTO = null;
    return tnDo(async () => { await api('PATCH', tnP(TSEL), up); await logIt({ act: 'tauto', target: TSEL, name: t.name, reason: `자동 배치 ${n}명 · 차이 ${A.spread}점` }); }, `${n}명을 배치했습니다 · 팀 간 차이 ${A.spread}점`); }
  return false;
}
function tnAct(b) {
  if (b.dataset.ta === 'tset') { TSET = !TSET; renderTourDetail(); return; }
  { const a0 = b.dataset.ta; if (/^ih/.test(a0) && TSEL && S.tn[TSEL]) return tnIhAct(b, S.tn[TSEL], a0); }
  const t = S.tn[TSEL], a = b.dataset.ta, k = b.dataset.k, teams = tnTeams(t); if (!t) return;
  if (/^(p|auto|mpos)/.test(a) && tnPtAct(b, t, a, k, teams) !== false) return;
  if (a === 'st') { const v = b.dataset.v; if (v === 'done' && !confirm('대회를 끝낼까요? 앱에는 「끝남」으로 남고, 남아 있는 이 대회 경기 방과 디스코드 경기 채널도 정리합니다(아레나는 그대로).')) return;
    const autoLock = v === 'live' && t.st === 'draft' && t.fmt !== 'ih' && Object.keys(t.pts || {}).length && !(t.pcfg && t.pcfg.lock);   // 🧮 2026-12-08 대회 시작 = 점수 확정(도중에 랭크·기록이 바뀌어도 그대로) · 운영 내전은 판마다 사람이 바뀌어 안 함
    const openNow = v === 'live' && t.st === 'draft' && !!t.matches && stOpenOn();   // 🚀 2026-12-18 시작 = 경기 방 바로 열기 + 자동 진행 켜기(오늘 테스트 = 매번 시작 1~2분 뒤 손으로 「모두 열기」)
    return tnDo(async () => { if (openNow) await tmPwFor(t, true); await api('PUT', tnP(TSEL, 'st'), v); await logIt({ act: 'tst', target: TSEL, name: t.name, reason: TN_ST[v] });
      if (openNow) { try { localStorage.setItem(tmAutoKey(), '1'); } catch (_) {} const R2 = TNC.resolve(t), L2 = Object.values(R2.matches).filter(m => m.a && m.b && m.state !== 'done' && m.how !== 'bye'); let n2 = 0; for (const m of L2) { try { if (await tmOpen(t, m, true)) n2++; } catch (_) {} } if (n2) await logIt({ act: 'tmopen', target: TSEL, name: t.name, reason: `시작과 함께 ${n2}개` }); TVIEW = 'matches'; _tmLoadAt = 0; }
      if (autoLock) { await api('PATCH', tnP(TSEL), tnLockUp(t, true)); await logIt({ act: 'tpts', target: TSEL, name: t.name, reason: `대회 시작 · 점수 자동 확정 · ${Object.keys(t.pts || {}).length}명` }); }
      if (v === 'done') { let rl = {}; try { rl = (await api('GET', `${CT}/roomList`)) || {}; } catch (_) {}   // 🏁 v0.1.359 끝낸 대회 경기 방 = 같이 닫음(12-03 시험 = 끝난 뒤에도 방이 남음)
        const ids = Object.keys(rl).filter(id => rl[id] && String(rl[id].tm || '').startsWith(TSEL + '|'));
        await tnDcClose(t, ids).catch(() => {});   // 🏟️ 경기 채널 → 아레나 · 아레나는 남김(대회 설정 「아레나 닫기」)
        if (t.dc && t.dc.ext) {   // 🏟️ 2026-12-18 사장님: 「1팀·2팀은 지워지는데 카테고리가 안 사라짐(운영진이 직접 지움)」 = 끝낸 대회도 dc가 남아 있었음 → 서버 아레나를 쓴 대회는 끝낼 때 이 대회 경기 채널 정리까지(아레나는 그대로)
          const j = await tnDc({ act: 'end', hall: t.dc.hall, cat: t.dc.cat }, true);
          if (j && !j.err) { tnDcLeft(j); t.dc = null; await api('DELETE', tnP(TSEL, 'dc')); await logIt({ act: 'tdc', target: TSEL, name: t.name, reason: '대회 끝 · 서버 아레나 사용 끝' }); }
          else _tnDcWarn = '디스코드 경기 채널을 정리하지 못했습니다 · 마무리 칸 「아레나 사용 끝내기」를 눌러 주세요'; }
        for (const id of ids) { await api('DELETE', `${CT}/roomList/${id}`); await api('DELETE', `${CT}/rooms/${id}`); }
        if (ids.length) await logIt({ act: 'tmclose', target: TSEL, name: t.name, reason: ids.join(', ').slice(0, 200) }); S.tmr = {}; S.tml = {}; } }, `「${TN_ST[v]}」(으)로 바꿨습니다`); }
  if (a === 'rpw') { const v = b.dataset.v;   // 🔒 경기 방 공개/비공개(비밀번호)
    if (v === 'show') { const pw = tmPwGet(); return tmPriv(t) && pw ? tmPwChk(pw).then(c => c === t.rpw.chk ? alert('경기 방 비밀번호: ' + pw + '\n\n운영진·중계진에게만 알려 주세요. 등록 선수는 비밀번호 없이 자동으로 들어갑니다.') : toast('이 브라우저에 저장된 비밀번호가 지금 것과 다릅니다 · 경기 방을 열 때 다시 묻습니다', true)) : toast('이 브라우저에는 비밀번호가 저장되어 있지 않습니다 · 정한 운영진에게 물어보세요', true); }
    if (v === 'off') { if (!confirm('경기 방을 공개로 엽니다.\n지금부터 여는 방은 이 서버 사람 누구나 들어올 수 있습니다(이미 열린 방은 그대로).')) return; return tnDo(async () => { await api('PUT', tnP(TSEL, 'rpw'), null); tmPwSet(''); await logIt({ act: 'trpw', target: TSEL, name: t.name, reason: '공개' }); }, '지금부터 여는 경기 방은 공개입니다'); }
    const pw = (prompt('경기 방 비밀번호(4~20자)\n등록 선수(후보 포함)는 비밀번호 없이 자동으로 들어갑니다. 운영진·중계진에게만 알려 주세요.', tmPwGet()) || '').trim(); if (!pw) return;
    if (pw.length < 4 || pw.length > 20) return toast('비밀번호는 4~20자로 정해 주세요', true);
    return tnDo(async () => { await api('PUT', tnP(TSEL, 'rpw'), { chk: await tmPwChk(pw), at: Date.now() }); tmPwSet(pw); _tmPwWarn = null; await logIt({ act: 'trpw', target: TSEL, name: t.name, reason: '비공개' }); }, '지금부터 여는 경기 방은 비공개입니다 · 이미 열린 방은 닫았다 다시 열어야 바뀝니다'); }
  if (a === 'dchall') { const on = b.dataset.v === '1';   // 🏟️ 디스코드 아레나 열기·닫기
    if (on) return tnDo(async () => { if (!(t.dc && t.dc.hall)) { const c = tnDcCfg(); if (c && (!_tnHalls[c.g] || _tnHalls[c.g].loading || _tnHalls[c.g].err)) { delete _tnHalls[c.g]; await tnHallsLoad(); } }
      const pick = t.dc && t.dc.hall ? '' : tnHallPick(), q = t.dc && t.dc.hall ? { hall: t.dc.hall, cat: t.dc.cat } : pick === 'new' || !pick ? { mode: 'new' } : { hall: pick };
      const j = await tnDc(Object.assign({ act: 'hall', tn: t.name }, q)); if (!j || !j.hall) throw new Error('아레나를 정하지 못했습니다'); await tnDcSave(t, j); await logIt({ act: 'tdc', target: TSEL, name: t.name, reason: j.ext ? '서버 아레나 사용' : '아레나 열기' }); }, '디스코드 아레나를 정했습니다 · 선수들에게 아레나로 모이라고 알려 주세요');
    if (t.dc && t.dc.ext) {   // 🏛️ 서버 원래 아레나 = 아레나는 그대로 · 우리 「🏆 대회 이름」 카테고리(경기 채널)만 지움
      if (!confirm(`이 대회에서 아레나 「${tnHallName(t)}」 사용을 끝냅니다.\n아레나와 그 카테고리는 그대로 둡니다${t.dc.cat ? ` · 이 대회 경기 채널(봇이 만든 것)을 지웁니다(경기 채널에 남은 사람은 음성이 끊깁니다)` : ''}.`)) return;
      return tnDo(async () => { if (t.dc.cat) { const j = await tnDc({ act: 'end', hall: t.dc.hall, cat: t.dc.cat }); if (!j) throw new Error('경기 채널을 지우지 못했습니다'); tnDcLeft(j); } t.dc = null; await api('DELETE', tnP(TSEL, 'dc')); await logIt({ act: 'tdc', target: TSEL, name: t.name, reason: '서버 아레나 사용 끝' }); }, '아레나 사용을 끝냈습니다 · 아레나는 그대로입니다'); }
    if (!confirm(`디스코드 「🏆 ${t.name}」 카테고리를 통째로 지웁니다(아레나 · 남은 경기 채널).\n들어가 있는 사람은 음성이 끊깁니다.`)) return;
    return tnDo(async () => { const j = await tnDc({ act: 'end', cat: t.dc && t.dc.cat, hall: t.dc && t.dc.hall }); if (!j) throw new Error('지우지 못했습니다'); tnDcLeft(j); t.dc = null; await api('DELETE', tnP(TSEL, 'dc')); await logIt({ act: 'tdc', target: TSEL, name: t.name, reason: '아레나 닫기' }); }, '디스코드 아레나를 닫았습니다'); }
  if (a === 'rename') { const n = (prompt('대회 이름', t.name) || '').trim().slice(0, 30); if (!n || n === t.name) return; if (TN_BAN.test(n)) return toast('라이엇 공식 대회 이름이나 「공식」·「라이엇」은 쓸 수 없습니다', true);
    return tnDo(async () => { await api('PUT', tnP(TSEL, 'name'), n); if (t.dc && t.dc.hall) await tnDc({ act: 'hall', tn: n, cat: t.dc.cat, hall: t.dc.hall }, true); }, '이름을 바꿨습니다'); }   // 🏟️ 디스코드 아레나·카테고리 이름도 대회 이름으로
  if (a === 'hide') { const on = b.dataset.v === '1';   // 🗄️ 2026-12-14 끝난 대회 숨기기 = 지우지 않음(hid 칸만)
    return tnDo(async () => { if (on) await api('PUT', tnP(TSEL, 'hid'), Date.now()); else await api('DELETE', tnP(TSEL, 'hid')); await logIt({ act: 'thide', target: TSEL, name: t.name, reason: on ? '숨김' : '다시 보임' }); }, on ? '숨겼습니다 · 앱·대회 페이지에서 안 보이고 기록은 남습니다' : '다시 보이게 했습니다'); }
  if (a === 'del') { if (!tnCanDel(t)) return toast('진행 중인 대회는 지울 수 없습니다 · 먼저 「대회 끝내기」', true);
    const quick = b.classList.contains('wz-x') && t.st === 'draft' && !tnResN(t);   // 🧭 준비 중 「만들기 취소」 = 확인 한 번
    if (quick ? !confirm(`만들던 「${t.name}」 대회를 취소할까요?\n등록한 팀·참가자도 같이 지워집니다.`) : (prompt(`「${t.name}」 대회를 지웁니다. 되돌릴 수 없습니다(판 기록 자체는 남음).\n\n지우려면 대회 이름을 그대로 적어 주세요.`) || '').trim() !== t.name) return;
    return tnDo(async () => { await tnDelOne(TSEL, t); TSEL = null; TVIEW = null; TMSEL = null; TSET = false; }, '대회를 지웠습니다'); }
  if (a === 'bak') { tnBackupDl([[TSEL, t]]); return toast('백업 파일(JSON)을 내려받았습니다'); }   // 🧾 2026-12-18 백업 = 누를 때만
  if (a === 'tdup') return tnDup(t);
  if (a === 'tadd') { const name = $('tn-tname').value.trim().slice(0, 12), tag = $('tn-ttag').value.trim().toUpperCase().slice(0, 4); if (!name) return toast('팀 이름을 적어 주세요', true);
    if (teams.some(x => x.name === name)) return toast('같은 이름의 팀이 있습니다', true);
    return tnDo(() => api('PUT', tnP(TSEL, 'teams/' + rid('m')), Object.assign({ name, seed: teams.length + 1 }, tag ? { tag } : {})), `「${name}」 팀을 추가했습니다`); }
  if (a === 'look') { TLOOK = TLOOK === k ? null : k; return renderTourDetail(); }
  if (a === 'rdcopy') { const P = tnPrepData(t, tnChkData(t)), by = w => P.filter(p => p.why === w).map(p => p.n);   // 🧾 2026-12-18 준비 안 된 선수 안내 글
    const A = by('app'), B = by('pub'), C = by('off').concat(by('old')); if (!A.length && !B.length && !C.length) return toast('모두 준비됐습니다');
    return copyText([`[${t.name}] 대회 준비 안내`, A.length ? `① ${APPN()}를 아직 안 깐 분(${A.join(', ')})\n   설치: https://todaynaejeon.pages.dev/dl → 켜고 롤 로그인 → 운영진에게 알려 주세요` : '', B.length ? `② 앱은 켰지만 「내전 기록 공개」 동의 전(${B.join(', ')})\n   앱을 켜면 처음에 묻는 창에서 동의해 주세요 · 동의해야 경기 방에 들어갑니다` : '', C.length ? `③ 경기 시작 전에 롤과 ${APPN()}를 켜 두세요(${C.join(', ')})\n   경기 방이 열리면 앱이 알아서 들어갑니다 · 옛 버전이면 앱을 껐다 켜면 업데이트됩니다` : ''].filter(Boolean).join('\n')); }
  if (a === 'ckcopy') { const ck = tnChkData(t), by = {}; for (const x of ck.miss) (by[x.g] = by[x.g] || []).push(x.n); if (!ck.miss.length) return toast('모두 접속했습니다');
    return copyText(`[${t.name}] 아직 접속하지 않은 선수 ${ck.miss.length}명 — 롤과 ${APPN()}를 켜 주세요\n` + Object.entries(by).map(([g, L]) => `· ${g}: ${L.join(', ')}`).join('\n')); }
  if (a === 'spec') { const m = TNC.resolve(t).matches[k], s = m && tnRoomSt(t, m); if (!s || !s.r || !s.r.name) return toast('열린 경기 방이 없습니다', true);
    return copyText(`[${t.name}] ${m.rn}${m.no > 1 ? ' ' + m.no + '경기' : ''} · ${m.ta.name} vs ${m.tb.name}
관전 방법: 롤 클라이언트 → 플레이 → 사용자 설정 → 「관전」 탭에서 방 이름 「${String(s.r.name).slice(0, 30)}」 찾기
(게임이 시작된 뒤에는 친구 목록에서 선수를 눌러 「게임 관전하기」)`); }
  if (a === 'tpage') return copyText(`https://todaynaejeon.pages.dev/t/${COMM}?t=${TSEL}`);
  if (a === 'rmopen') { const m = TNC.resolve(t).matches[k]; return tnDo(async () => { await tmOpen(t, m); _tmLoadAt = 0; tmLoad(true); }, '경기 방을 열었습니다 · 두 팀 선수 앱이 자동으로 들어갑니다'); }
  if (a === 'rmall') { const R2 = TNC.resolve(t), L2 = Object.values(R2.matches).filter(m => m.a && m.b && m.state !== 'done' && m.how !== 'bye' && !S.tmr[tmRid(TSEL, m.id)]);
    if (!L2.length) return toast('새로 열 경기 방이 없습니다(두 팀이 정해진 경기는 이미 열려 있음)');
    if (!confirm(`경기 방 ${L2.length}개를 엽니다.\n${L2.map(m => '· ' + m.rn + ' ' + m.ta.name + ' vs ' + m.tb.name).join('\n')}\n\n두 팀 선수 앱(롤·앱이 켜져 있으면)이 자기 경기 방으로 자동으로 들어가고, 다 모이면 30초 뒤 진영을 정해 시작합니다.`)) return;
    return tnDo(async () => { await tmPwFor(t, true); for (const m of L2) await tmOpen(t, m, true); await logIt({ act: 'tmopen', target: TSEL, name: t.name, reason: `모두 ${L2.length}개` }); _tmLoadAt = 0; tmLoad(true); }, `경기 방 ${L2.length}개를 열었습니다`); }
  if (a === 'rmclose' || a === 'rmdone') { const R2 = TNC.resolve(t), ids = a === 'rmclose' ? [tmRid(TSEL, k)] : Object.keys(S.tmr).filter(id => { const m2 = R2.matches[id.slice(('tm_' + TSEL + '_').length)]; return m2 && m2.state === 'done'; });
    if (!ids.length) return; if (!confirm(a === 'rmclose' ? '이 경기 방을 닫을까요?\n방에 있는 사람은 「운영자가 방을 닫았습니다」 안내와 함께 나갑니다(진행 중인 판이면 기록이 안 남을 수 있음).' : `끝난 경기 방 ${ids.length}개를 닫을까요?`)) return;
    return tnDo(async () => { await tnDcClose(t, ids).catch(() => {}); for (const id of ids) { await api('DELETE', `${CT}/roomList/${id}`); await api('DELETE', `${CT}/rooms/${id}`); } await logIt({ act: 'tmclose', target: TSEL, name: t.name, reason: ids.join(', ').slice(0, 200) }); _tmLoadAt = 0; tmLoad(true); }, '경기 방을 닫았습니다'); }
  if (a === 'rmgo') {
    { const st = tnRoomSt(t, TNC.resolve(t).matches[k]);   // 🛑 2026-12-06 사장님 메모 10: 한 팀이 방에 없으면 앱이 조용히 시작을 안 했음 → 먼저 알려 줌
      if (st && st.A && st.B && (!st.A.n || !st.B.n)) return toast(`${!st.A.n ? '1팀' : '2팀'} 등록 선수가 아직 방에 없습니다 · 두 팀에서 한 명 이상씩 들어와야 시작할 수 있습니다(혼자 시험은 안 됨 · 부계정이나 다른 선수를 같이 넣어 주세요)`, true); }
    if (!confirm('이 경기를 지금 시작할까요?\n방에 있는 등록 선수로 5초 뒤 진영을 정하고 팀을 확정합니다(방장 앱이 방에 있어야 함).')) return;
    return tnDo(async () => { await api('PATCH', `${CT}/rooms/${tmRid(TSEL, k)}/lobby`, { tgo: Date.now(), thold: null }); _tmLoadAt = 0; }, '시작 신호를 보냈습니다 · 방장 앱이 받으면 5초 뒤 시작'); }
  if (a === 'rmrf' || a === 'rmcan') {   // 🔁 2026-12-18 밴픽 다시 하기 · 롤 화면 새로고침(경기 방 lobby/trf · lobby/tcan/op)
    const rf = a === 'rmrf', m2 = TNC.resolve(t).matches[k], nm2 = m2 && m2.ta && m2.tb ? `${m2.ta.name} vs ${m2.tb.name}` : k;
    if (!confirm(rf ? '방 사람 모두의 롤 화면을 새로고침할까요?\n밴픽 중인 사람 앱마다 롤 화면만 다시 켭니다(몇 초 · 밴픽·남은 시간은 그대로).' : '지금 밴픽을 취소하고 다시 할까요?\n방장 롤이 밴픽을 취소 → 모두 롤 로비로 돌아가 같은 팀·같은 자리로 다시 합니다(30초 뒤 자동 시작).\n이번 밴픽은 기록하지 않고 대진·피어리스도 그대로입니다.\n롤을 껐던 사람은 다시 켜면 초대가 갑니다.')) return;
    return tnDo(async () => { const id = tmRid(TSEL, k), v = { at: Date.now() };
      await api('PATCH', `${CT}/rooms/${id}/lobby`, rf ? { trf: v } : { 'tcan/op': Object.assign({ by: String((ME && ME.name) || '운영진').slice(0, 20) }, v), 'tcan/err': null, 'tcan/eat': null });
      await logIt({ act: rf ? 'tdrrf' : 'tdrcan', target: TSEL, name: t.name, reason: nm2 }); _tmLoadAt = 0; }, rf ? '새로고침 신호를 보냈습니다 · 밴픽 중인 앱이 1분 안에 받으면 롤 화면을 다시 켭니다' : '밴픽 취소 신호를 보냈습니다 · 방장 앱이 받으면 롤이 밴픽을 취소합니다'); }
  if (a === 'rmhold') { const on = b.dataset.v === '1';
    return tnDo(async () => { await api('PATCH', `${CT}/rooms/${tmRid(TSEL, k)}/lobby`, on ? { thold: true, tready: null, tside: null } : { thold: null }); _tmLoadAt = 0; }, on ? '자동 시작을 멈췄습니다' : '자동 시작을 다시 켰습니다'); }
  if (a === 'whenq') { const v = b.dataset.v, d = new Date(); let ms;
    if (v === '30' || v === '60') ms = Math.ceil((Date.now() + Number(v) * 60000) / 300000) * 300000;   // 5분 단위로 올림
    else { d.setHours(v.endsWith('21') ? 21 : 20, 0, 0, 0); if (v[0] === 'n') d.setDate(d.getDate() + 1); ms = d.getTime(); if (ms < Date.now()) return toast('이미 지난 시간입니다 · 「내일 20시」나 직접 골라 주세요', true); }
    return tnDo(() => api('PUT', tnP(TSEL, `matches/${k}/when`), ms), `경기 시간 = ${new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`); }
  if (a === 'when' || a === 'whenclr') { const inp = $('tn-detail').querySelector(`input[data-when="${CSS.escape(k)}"]`), ms = a === 'when' && inp && inp.value ? new Date(inp.value).getTime() : null;
    if (a === 'when' && !(ms > 0)) return toast('날짜와 시간을 골라 주세요', true);
    return tnDo(() => api('PUT', tnP(TSEL, `matches/${k}/when`), ms), ms ? '경기 시간을 정했습니다' : '경기 시간을 지웠습니다'); }
  const tm = t.teams && t.teams[k];
  if (a === 'thue' && tm) { const v = Number(b.dataset.v); if (!TN_HUES.includes(v)) return; return tnDo(() => api('PUT', tnP(TSEL, `teams/${k}/hue`), v), `「${tm.name}」 팀 색을 바꿨습니다`); }
  if (a === 'trename' && tm) { const n = (prompt('팀 이름(12자)', tm.name) || '').trim().slice(0, 12); if (!n) return; const g = (prompt('태그(4자 · 비우면 없음)', tm.tag || '') || '').trim().toUpperCase().slice(0, 4);
    return tnDo(() => api('PATCH', tnP(TSEL, 'teams/' + k), { name: n, tag: g || null }), '바꿨습니다'); }
  if (a === 'tdel' && tm) { if (!confirm(`「${tm.name}」 팀을 지울까요?`)) return; return tnDo(() => api('DELETE', tnP(TSEL, 'teams/' + k)), '팀을 지웠습니다'); }
  if (a === 'madd' && tm) { const inp = $('tn-detail').querySelector(`.tn-add[data-k="${CSS.escape(k)}"]`), q = (inp.value || '').trim(); if (!q) return toast('이름#태그를 적어 주세요', true);
    const low = q.toLowerCase(), P = people(true).filter(x => !x.key.startsWith('g_')), hit = P.filter(x => (x.name + (x.tag ? '#' + x.tag : '')).toLowerCase() === low), byName = hit.length ? hit : P.filter(x => x.name.toLowerCase() === low);
    if (!byName.length) return toast('그 이름의 계정이 없습니다 · 앱을 한 번이라도 켠 계정만 등록됩니다', true);
    if (byName.length > 1) return toast('같은 이름이 여러 명입니다 · 이름#태그로 적어 주세요', true);
    const rs = $('tn-detail').querySelector(`.tn-role[data-k="${CSS.escape(k)}"]`), u = byName[0], acc = S.accounts[u.key] || {}, role = (rs && rs.value) || '', c = TNC.rosterCount(tm);
    if (!(acc.pub > 0)) return toast(`${u.name}님은 아직 「내전 기록 공개」에 동의하지 않았습니다 · 앱에서 동의한 뒤 등록할 수 있습니다`, true);
    const other = teams.find(x => x.mem && x.mem[u.key]); if (other) return toast(`${u.name}님은 이미 「${other.name}」 팀에 있습니다`, true);
    if (role === 'sub' ? c.sub >= TNC.SUB_MAX : c.main >= TNC.MAIN_MAX) return toast(role === 'sub' ? `후보는 ${TNC.SUB_MAX}명까지입니다` : `선수는 ${TNC.MAIN_MAX}명까지입니다 · 후보로 추가하세요`, true);
    return tnDo(() => api('PUT', tnP(TSEL, `teams/${k}/mem/${u.key}`), { n: u.name, r: role === 'sub' ? 'sub' : (c.cap || c.main ? '' : 'cap') }), `${u.name}님을 추가했습니다`); }
  if (a === 'mcap' && tm) { const pk = b.dataset.p, m = tm.mem && tm.mem[pk]; if (!m || m.r === 'cap' || m.r === 'sub') return;   // 🧭 라인 칸 왕관 = 팀장(한 명)
    const up = { [`teams/${k}/mem/${pk}/r`]: 'cap' }; for (const [k2, m2] of Object.entries(tm.mem)) if (k2 !== pk && m2 && m2.r === 'cap') up[`teams/${k}/mem/${k2}/r`] = '';
    _tnJust = pk; return tnDo(() => api('PATCH', tnP(TSEL), up), `${m.n || '?'}님 = 「${tm.name}」 팀장`); }
  if (a === 'mdel' && tm) { const m = tm.mem[b.dataset.p]; if (!m || !confirm(`${m.n}님을 「${tm.name}」 팀에서 뺄까요?`)) return; return tnDo(() => api('DELETE', tnP(TSEL, `teams/${k}/mem/${b.dataset.p}`)), '뺐습니다'); }
  if (a === 'mrole' && tm) { const m = tm.mem[b.dataset.p], c = TNC.rosterCount(tm); if (!m) return; const cur = m.r || '', next = cur === '' ? 'cap' : cur === 'cap' ? 'sub' : '';
    if (next === 'sub' && c.sub >= TNC.SUB_MAX) return toast(`후보는 ${TNC.SUB_MAX}명까지입니다`, true);
    if (next === '' && cur === 'sub' && c.main >= TNC.MAIN_MAX) return toast(`선수는 ${TNC.MAIN_MAX}명까지입니다`, true);
    const up = { [`${b.dataset.p}/r`]: next }; if (next === 'cap') for (const [pk, x] of Object.entries(tm.mem)) if (x.r === 'cap' && pk !== b.dataset.p) up[`${pk}/r`] = '';   // 팀장은 한 명
    return tnDo(() => api('PATCH', tnP(TSEL, `teams/${k}/mem`), up)); }
  if (a === 'sup' || a === 'sdn' || a === 'shuf') { let ord = teams.map(x => x.id); const i = ord.indexOf(k);
    if (a === 'shuf') for (let j = ord.length - 1; j > 0; j--) { const r2 = Math.floor(Math.random() * (j + 1)); [ord[j], ord[r2]] = [ord[r2], ord[j]]; }
    else { const j = a === 'sup' ? i - 1 : i + 1; if (i < 0 || j < 0 || j >= ord.length) return; [ord[i], ord[j]] = [ord[j], ord[i]]; }
    const up = {}; ord.forEach((id2, n) => { up[`${id2}/seed`] = n + 1; });
    return tnDo(() => api('PATCH', tnP(TSEL, 'teams'), up)); }
  if (a === 'gen') { if (teams.length < 2) return; const empty = teams.filter(x => !Object.keys(x.mem || {}).length);
    if (empty.length && !confirm(`선수가 없는 팀이 있습니다(${empty.map(x => x.name).join(', ')}). 그래도 대진을 만들까요?`)) return;
    const ids = teams.map(x => x.id), M = t.fmt === 'rr' ? TNC.makeRR(ids, t.bo || 1) : TNC.makeSE(ids, t.bo || 1, t.boF || 0);
    return tnDo(async () => { TVIEW = 'matches'; TMSEL = null; await api('PUT', tnP(TSEL, 'matches'), M); await logIt({ act: 'tgen', target: TSEL, name: t.name, reason: `${teams.length}팀 · ${Object.keys(M).length}경기` }); }, '대진을 만들었습니다 · 확인한 뒤 「대회 시작」을 누르세요'); }
  if (a === 'mclr') { if (!confirm('대진을 지우고 다시 짤까요?' + (tnResN(t) ? '\n⚠️ 이 대회에 기록된 결과도 함께 빠집니다.' : ''))) return;
    return tnDo(async () => { await api('PATCH', tnP(TSEL), { matches: null, res: null }); await logIt({ act: 'tgen', target: TSEL, name: t.name, reason: '대진 지움' }); }, '대진을 지웠습니다'); }
  if (a === 'rclr') { if (!confirm('이 경기에 기록된 판을 대회에서 뺄까요? (경기 기록 자체는 남습니다 · 다시 하면 새로 쌓임)')) return;
    return tnDo(async () => { await api('DELETE', tnP(TSEL, 'res/' + k)); await logIt({ act: 'tres', target: TSEL, name: t.name, reason: k }); }, '결과를 지웠습니다'); }
}
// 🚨 신고함
function renderReports() {
  const all = Object.entries(S.reports || {}).map(([id, r]) => ({ id, ...r })).filter(r => r && r.at).sort((a, b) => (a.st === 'done') - (b.st === 'done') || b.at - a.at);
  const open = all.filter(r => r.st !== 'done').length; $('rep-n').textContent = open || '';
  $('reps').innerHTML = all.length ? all.map(r => {
    const L = Object.values(r.lines || {}).filter(l => l && l.text).sort((a, b) => a.at - b.at), ok = PKEY.test(String(r.target || '')), done = r.st === 'done';
    return `<div class="rep ${done ? 'done' : ''}"><div class="top"><span class="tag ${done ? '' : 'ban'}">${done ? '처리함' : '대기'}</span><span class="tag">${esc(r.why || '기타')}</span>`
      + (ok ? `<span class="tg" data-k="${esc(r.target)}" title="회원 카드 열기">${esc(r.name || '?')}</span>` : `<span class="tg bad">${esc(r.name || '?')}</span><span class="tag ban" title="대상 계정 번호가 정상 모양이 아닙니다 · 조작된 신고일 수 있어 회원 카드를 열지 않습니다">대상 번호 이상</span>`) + `</div>`
      + `<div class="meta">신고 <b>${esc(r.byName || '?')}</b> · 방 「${esc(r.roomName || '?')}」 · ${fmt(r.at)}</div>`
      + (r.memo ? `<div class="memo">${esc(r.memo)}</div>` : '')
      + (L.length ? `<div class="lines"><div class="lh"><span class="en">CHAT</span><span>신고한 사람 앱이 받은 최근 말 · 서버가 확인한 기록 아님</span></div>${L.map(l => `<div class="l"><small>${fmt(l.at)}</small><span>${esc(l.text)}</span></div>`).join('')}</div>` : '')
      + (done ? `<div class="res">처리 <b>${esc(r.res || '처리함')}</b> · ${esc(r.doneBy || '')} · ${fmt(r.doneAt || 0)}</div>`
        : `<div class="act">${ok ? `<button class="btn sm" data-open="${esc(r.target)}">회원 카드(경고·채팅 금지·정지)</button>` : ''}<button class="btn sm" data-done="${esc(r.id)}">처리함으로</button><button class="btn sm" data-skip="${esc(r.id)}">문제없음</button></div>`) + `</div>`;
  }).join('') : '<div class="empty">신고가 없습니다</div>';
}
document.querySelector('section[data-p="reports"]').onclick = async e => {
  const o = e.target.closest('[data-open],[data-k]'), d = e.target.closest('[data-done]'), sk = e.target.closest('[data-skip]');
  if (d || sk) { const id = (d || sk).dataset.done || (sk && sk.dataset.skip); const res = d ? (prompt('어떻게 처리했나요? (예: 경고 줌 · 채팅 금지 1일)', '') ?? null) : '문제없음'; if (res === null) return; await resolveReport(id, String(res).slice(0, 200) || '처리함'); }
  else if (o) openPerson(o.dataset.open || o.dataset.k);
};
async function resolveReport(id, res) {
  const r = S.reports[id] || {};
  try { await api('PATCH', `${CT}/reports/${id}`, { st: 'done', res, doneBy: ME.name.slice(0, 40), doneAt: Date.now() }); await logIt({ act: 'report', target: r.target || '', name: String(r.name || '').slice(0, 60), reason: res }); toast('처리했습니다'); await load(); }
  catch (e) { toast('처리하지 못했습니다 · ' + e.message, true); }
}
// 📢 공지
function renderNotice() {
  const n = S.notice, live = n && n.until > Date.now();
  $('ntc-now').innerHTML = live ? `<div class="box ${n.lv === 'warn' ? 'banbox' : ''}"><h4>지금 떠 있는 공지 · ${fmt(n.until)}까지</h4><div style="white-space:pre-wrap">${esc(n.text)}</div><div class="row" style="margin-top:10px"><button class="btn sm red" id="ntc-down">공지 내리기</button><span class="mute">${esc(n.by || '')} · ${fmt(n.at)}</span></div></div>` : '<div class="mute">지금 떠 있는 공지가 없습니다</div>';
  const dn = $('ntc-down'); if (dn) dn.onclick = noticeDown;
}
$('ntc-go').onclick = async () => {
  const text = $('ntc-tx').value.trim(), h = Number($('ntc-h').value), lv = $('ntc-lv').value;
  if (!text) { toast('공지 글을 적어 주세요', true); return; }
  if (!confirm(`모든 앱에 이 공지를 ${h >= 24 ? h / 24 + '일' : h + '시간'} 띄울까요?\n\n${text}`)) return;
  try { await api('PUT', `${CT}/notice`, { id: 'n' + Date.now().toString(36), text: text.slice(0, 200), at: Date.now(), until: Date.now() + h * 3600e3, by: ME.name.slice(0, 40), lv }); await logIt({ act: 'notice', reason: text.slice(0, 200), until: Date.now() + h * 3600e3 }); $('ntc-tx').value = ''; toast('공지를 올렸습니다 · 1분 안에 모든 앱에 뜹니다'); await load(); }
  catch (e) { toast('올리지 못했습니다 · ' + e.message, true); }
};
async function noticeDown() {
  if (!confirm('지금 공지를 내릴까요?')) return;
  try { await api('DELETE', `${CT}/notice`); await logIt({ act: 'unnotice' }); toast('공지를 내렸습니다'); await load(); }
  catch (e) { toast('내리지 못했습니다 · ' + e.message, true); }
}
function renderLog() {
  const L = Object.values(S.modlog).filter(Boolean).sort((a, b) => b.at - a.at);
  $('mlog').innerHTML = L.length ? L.map(x => `<li><b>${esc(x.by)}</b> · ${ACT[x.act] || esc(x.act)} · <b>${esc(x.name || x.room || x.target || '')}</b>${['ban', 'mute', 'notice'].includes(x.act) && x.until ? ` · ${x.until >= PERM ? '영구' : fmt(x.until) + '까지'}` : ''}${x.reason ? ` · <span class="mute">${esc(x.reason)}</span>` : ''}<span class="mute" style="float:right">${fmt(x.at)}</span></li>`).join('') : '<li class="empty">아직 기록이 없습니다</li>';
}

// ── 사람 카드 ──
async function openPerson(key) {
  if (!PKEY.test(String(key || ''))) { toast('계정 번호가 올바르지 않은 신고입니다(조작된 값일 수 있음)'); return; }
  const x = people(true).find(p => p.key === key) || { key, name: '?', tag: '' };
  const rid = roomOf(key), room = rid && S.roomList[rid], b = x.ban;
  const hist = Object.values(S.modlog).filter(l => l && l.target === key).sort((a, c) => c.at - a.at);
  $('pn').innerHTML = `<button class="x" data-close>×</button><div class="en">PLAYER</div><h3>${esc(x.name)}<span class="mute" style="font-size:15px">#${esc(x.tag)}</span></h3>
    <dl class="kv"><dt>준비 상태</dt><dd>${pStatHtml(pStat(key))}</dd><dt>접속</dt><dd><span class="dot ${x.on ? 'on' : ''}"></span>${x.on ? '접속 중' : '오프라인'} · 마지막 ${ago(x.last)}</dd>
      <dt>앱 버전</dt><dd>${x.p && x.p.app ? 'v' + esc(x.p.app) : '—'}</dd>
      <dt>지금 있는 방</dt><dd>${room ? esc(room.name) : '—'}</dd>
      <dt>계정 번호</dt><dd class="mute">${esc(key)}</dd>
      <dt>기록</dt><dd id="pn-games" class="mute">불러오는 중…</dd></dl>
    ${window.TT ? `<div class="box pn-tt"><h4>케미태그</h4>${ttCard(key, x.name) || '<div class="mute">아직 테스트를 안 했습니다 · 초대장이나 앱 설정 → 계정에서 할 수 있습니다</div>'}</div>` : ''}
    ${banOn(b) ? `<div class="box banbox"><h4>정지 중 · ${until(b)}</h4><div class="mute">사유 · ${esc(b.reason || '—')} · ${esc(b.by || '')} ${fmt(b.at || 0)}</div><div class="row" style="margin-top:10px"><button class="btn" data-unban="${esc(key)}">정지 해제</button></div></div>`
      : `<div class="box banbox"><h4>정지하기</h4>
        <div class="row"><select id="ban-d"><option value="1">1일</option><option value="3" selected>3일</option><option value="7">7일</option><option value="30">30일</option><option value="0">영구</option></select><span class="mute">정지하면 있던 방에서 바로 내보냅니다 · 기간이 끝나면 저절로 풀립니다</span></div>
        <div class="row"><textarea id="ban-r" maxlength="200" placeholder="사유(정지당한 사람 앱에 그대로 보입니다)"></textarea></div>
        <div class="row"><button class="btn red" id="ban-go">정지</button></div></div>`}
    <div class="box"><h4>경고 · 채팅 금지</h4>
      <div class="mute">경고 ${warnN(key)}번${banOn(S.mutes[key]) ? ` · <b style="color:#ff9ca8">채팅 금지 중 ${until(S.mutes[key])}</b>` : ''} · 받은 신고 ${Object.values(S.reports || {}).filter(r => r && r.target === key).length}건</div>
      <div class="row" style="margin-top:10px"><input class="in" id="wm-r" maxlength="200" placeholder="사유(그 사람 앱에 그대로 보입니다)" style="flex:1;min-width:0"></div>
      <div class="row"><button class="btn" id="warn-go">경고 주기</button>
        ${banOn(S.mutes[key]) ? '<button class="btn" id="unmute-go">채팅 금지 풀기</button>' : '<select id="mute-h"><option value="1">1시간</option><option value="24" selected>1일</option><option value="72">3일</option><option value="168">7일</option></select><button class="btn" id="mute-go">채팅 금지</button>'}</div>
      <div class="mute" style="margin-top:6px">경고 = 그 사람 앱에 한 번 안내 · 채팅 금지 = 한마디·이모티콘·핑만 막음(게임은 그대로)</div></div>
    ${rid ? `<div class="box"><h4>방에서 내보내기</h4><div class="row"><span class="mute">${esc(room ? room.name : rid)} 방에서만 내보냅니다(정지는 아님 · 다시 들어올 수 있음)</span><button class="btn" id="kick-go">내보내기</button></div></div>` : ''}
    <div class="box"><h4>개인정보 지우기(삭제 요청 처리)</h4><div class="mute">계정·전적 점수·디스코드 연결·접속 표시·기기 등록 칸을 지우고, 경기 기록 속 이름·계정 번호를 「지운 이름」으로 바꿉니다. 판 결과(승패·다른 사람 기록)는 그대로입니다. 앱을 다시 켜고 롤에 로그인하면 계정·접속 칸은 다시 생깁니다.</div><div class="row" style="margin-top:10px"><button class="btn red" id="wipe-go">개인정보 지우기</button></div></div>
    <div class="box log"><h4>운영 기록</h4><ul>${hist.length ? hist.map(l => `<li>${fmt(l.at)} · ${ACT[l.act] || esc(l.act)} · ${esc(l.by)}${l.reason ? ' · ' + esc(l.reason) : ''}</li>`).join('') : '<li class="mute">없음</li>'}</ul></div>`;
  $('dr').classList.add('on');
  const bg = $('ban-go'); if (bg) bg.onclick = () => ban(key, x.name, Number($('ban-d').value), $('ban-r').value.trim());
  const kg = $('kick-go'); if (kg) kg.onclick = () => kick(key, x.name, rid, true);
  const wr = () => $('wm-r').value.trim();
  $('warn-go').onclick = () => warn(key, x.name, wr());
  $('wipe-go').onclick = () => wipe(key, x.name);
  const mg = $('mute-go'); if (mg) mg.onclick = () => mute(key, x.name, Number($('mute-h').value), wr());
  const ug = $('unmute-go'); if (ug) ug.onclick = () => unmute(key, x.name);
  $('pn').querySelectorAll('[data-unban]').forEach(b2 => b2.onclick = () => unban(key));
  // 기록 요약(경기 기록 전체에서 이 계정 판)
  const all = await loadAllDays(); let m = 0, w = 0, n = 0, lastDay = '';
  for (const [day, kinds] of Object.entries(all)) {
    for (const g of Object.values((kinds || {}).matches || {})) { if (!g) continue; const ids = g.ids || {}, nm = Object.keys(ids).find(k => ids[k] === key); if (!nm) continue; m++; lastDay = day > lastDay ? day : lastDay; const inA = (g.teamA || []).includes(nm); if (g.winner && ((g.winner === 'teamA') === inA)) w++; }
    for (const g of Object.values((kinds || {}).normals || {})) { if (g && Object.values(g.ids || {}).includes(key)) { n++; lastDay = day > lastDay ? day : lastDay; } }
  }
  const el = $('pn-games'); if (el) el.textContent = m || n ? `내전 ${m}판 ${w}승 ${m - w}패${m ? ` · 승률 ${Math.round(w / m * 100)}%` : ''} · 같이 한 일반 판 ${n} · 마지막 판 ${lastDay || '—'}` : '기록 없음';
}
$('dr').onclick = e => { if (e.target.closest('[data-close]')) $('dr').classList.remove('on'); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('dr').classList.remove('on'); });

// ── 조작 ──
const logIt = o => api('POST', `${CT}/modlog`, Object.assign({ at: Date.now(), by: ME.name }, o));
async function kick(key, name, rid, alone) {   // ① 내보냄 표시(앱 v0.1.217+가 보고 스스로 방을 나가며 안내 · v0.1.244+는 방장이어도) ② 들어왔음·방 사람·참가 칸을 지움(옛 앱도 방 안 쓰기가 바로 막힘)
  if (alone && !confirm(`${name}님을 방에서 내보낼까요?`)) return;
  try {
    await api('PUT', `${CT}/rooms/${rid}/lobby/kick/${key}`, { at: Date.now(), by: '운영자', admin: true });
    await new Promise(r => setTimeout(r, 2500));   // 그 사람 앱이 표시를 보고 나갈 틈
    for (const p of [`uids/${key}`, `members/${key}`, `lobby/join/${key}`, `lobby/chat/${key}`]) await api('DELETE', `${CT}/rooms/${rid}/${p}`);
    if (alone) { await logIt({ act: 'kick', target: key, name, room: String((S.roomList[rid] || {}).name || rid).slice(0, 40) }); toast('내보냈습니다'); await load(); openPerson(key); }
  } catch (e) { toast('내보내지 못했습니다 · ' + e.message, true); }
}
async function ban(key, name, days, reason) {
  if (!reason) { toast('사유를 적어 주세요', true); return; }
  const u = days ? Date.now() + days * 86400e3 : PERM;
  if (!confirm(`${name}님을 ${days ? days + '일' : '영구'} 정지할까요?\n사유: ${reason}`)) return;
  try {
    await api('PUT', `${CT}/bans/${key}`, { until: u, at: Date.now(), reason: reason.slice(0, 200), by: ME.name.slice(0, 40), name: String(name).slice(0, 60) });
    const rid = roomOf(key); if (rid) await kick(key, name, rid, false);
    await api('DELETE', `${CT}/presence/${key}`).catch(() => {});
    await logIt({ act: 'ban', target: key, name: String(name).slice(0, 60), reason: reason.slice(0, 200), until: u });
    toast('정지했습니다'); await load(); openPerson(key);
  } catch (e) { toast('정지하지 못했습니다 · ' + e.message, true); }
}
async function warn(key, name, reason) {
  if (!reason) { toast('사유를 적어 주세요', true); return; }
  if (!confirm(`${name}님에게 경고를 줄까요?\n사유: ${reason}`)) return;
  try { await api('POST', `${CT}/warns/${key}`, { at: Date.now(), reason: reason.slice(0, 200), by: ME.name.slice(0, 40) }); await logIt({ act: 'warn', target: key, name: String(name).slice(0, 60), reason: reason.slice(0, 200) }); toast('경고했습니다 · 그 사람 앱에 1분 안에 뜹니다'); await load(); openPerson(key); }
  catch (e) { toast('경고하지 못했습니다 · ' + e.message, true); }
}
async function mute(key, name, hours, reason) {
  if (!reason) { toast('사유를 적어 주세요', true); return; }
  if (!confirm(`${name}님을 ${hours >= 24 ? hours / 24 + '일' : hours + '시간'} 채팅 금지할까요?\n사유: ${reason}`)) return;
  const u = Date.now() + hours * 3600e3;
  try { await api('PUT', `${CT}/mutes/${key}`, { until: u, at: Date.now(), reason: reason.slice(0, 200), by: ME.name.slice(0, 40), name: String(name).slice(0, 60) }); await logIt({ act: 'mute', target: key, name: String(name).slice(0, 60), reason: reason.slice(0, 200), until: u }); toast('채팅 금지했습니다'); await load(); openPerson(key); }
  catch (e) { toast('채팅 금지하지 못했습니다 · ' + e.message, true); }
}
async function unmute(key, name) {
  if (!confirm(`${name}님 채팅 금지를 풀까요?`)) return;
  try { await api('DELETE', `${CT}/mutes/${key}`); await logIt({ act: 'unmute', target: key, name: String(name).slice(0, 60) }); toast('채팅 금지를 풀었습니다'); await load(); openPerson(key); }
  catch (e) { toast('풀지 못했습니다 · ' + e.message, true); }
}
// 🧾 경기 기록(날짜별 · 이긴 팀 바꾸기 · 지우기)
let GD = null;
function renderGameDays() {
  const keys = []; for (let i = 0; i < 14; i++) keys.push(dayKey(Date.now() - i * 86400e3));
  $('gm-days').innerHTML = keys.map(d => { const c = (S.days || []).find(x => x.d === d); return `<button class="btn sm ${d === GD ? 'on' : ''}" data-d="${d}">${d.slice(5).replace('-', '/')}${c && c.m + c.n ? ` · ${c.m + c.n}` : ''}</button>`; }).join('');
}
$('gm-days').onclick = e => { const b = e.target.closest('[data-d]'); if (b) loadGames(b.dataset.d); };
async function loadGames(d) {
  GD = d; renderGameDays(); $('gm-h').textContent = d + ' 경기 기록'; $('gm-list').innerHTML = '<div class="empty">불러오는 중…</div>';
  const day = (await get(`${CT}/days/${d}`).catch(() => null)) || {};
  const rows = [];
  for (const [kind, set] of Object.entries(day)) for (const [gid, g] of Object.entries(set || {})) if (g) rows.push({ kind, gid, g });
  rows.sort((a, b) => (b.g.ts || 0) - (a.g.ts || 0));
  $('gm-list').innerHTML = rows.length ? rows.map(({ kind, gid, g }) => {
    const A = (g.teamA || []).map(esc).join(', '), B = (g.teamB || []).map(esc).join(', ');
    return `<div class="gm"><div class="top"><span class="tag ${kind === 'matches' ? 'gold' : ''}">${kind === 'matches' ? '내전' : '같이 한 일반 판'}</span><b>${fmt(g.ts || 0)}</b><span class="mute">${esc(g.roomName || '')}${g.queue ? ' · ' + esc(g.queue) : ''} · ${g.source === 'manual' ? '방장이 직접 기록' : '자동 기록'} · ${esc(gid)}</span></div>
      ${kind === 'matches' ? `<div class="tm"><div class="${g.winner === 'teamA' ? 'win' : ''}"><b>1팀</b>${g.winner === 'teamA' ? ' · 승' : ''}<br>${A || '—'}</div><div class="b ${g.winner === 'teamB' ? 'win' : ''}"><b>2팀</b>${g.winner === 'teamB' ? ' · 승' : ''}<br>${B || '—'}</div></div>` : `<div class="mute" style="margin-top:6px">${g.win ? '승' : '패'} · ${(g.us || []).map(esc).join(', ')}</div>`}
      ${g.mvp ? `<div class="mute" style="margin-top:6px">MVP ${esc(g.mvp)}${g.svp ? ' · SVP ' + esc(g.svp) : ''}${g.manner ? ' · 매너 ' + esc(g.manner) : ''}</div>` : ''}
      <div class="act">${kind === 'matches' && g.winner ? `<button class="btn sm" data-flip="${esc(gid)}">이긴 팀을 ${g.winner === 'teamA' ? '2팀' : '1팀'}으로 바꾸기</button>` : ''}<button class="btn sm red" data-gdel="${esc(kind + '/' + gid)}">기록 지우기</button></div></div>`;
  }).join('') : '<div class="empty">이 날 기록이 없습니다</div>';
  $('gm-list').onclick = async e => {
    const fl = e.target.closest('[data-flip]'), dl = e.target.closest('[data-gdel]');
    if (fl) { const g = (day.matches || {})[fl.dataset.flip]; if (!g) return; const to = g.winner === 'teamA' ? 'teamB' : 'teamA', why = prompt(`이긴 팀을 ${to === 'teamA' ? '1팀' : '2팀'}으로 바꿀까요?\nMVP·SVP는 그대로 남습니다. 이유를 적어 주세요`, ''); if (why === null) return;
      try { await api('PATCH', `${CT}/days/${d}/matches/${fl.dataset.flip}`, { winner: to }); await logIt({ act: 'gamefix', target: fl.dataset.flip, room: String(g.roomName || '').slice(0, 40), reason: `${d} 이긴 팀 → ${to === 'teamA' ? '1팀' : '2팀'}${why ? ' · ' + why : ''}`.slice(0, 200) }); toast('바꿨습니다'); loadGames(d); } catch (er) { toast('바꾸지 못했습니다 · ' + er.message, true); } }
    if (dl) { const [kind, gid] = dl.dataset.gdel.split('/'), g = (day[kind] || {})[gid] || {}; const why = prompt(`${d} ${fmt(g.ts || 0)} 기록을 지울까요? 되돌릴 수 없습니다.\n이유를 적어 주세요`, ''); if (why === null) return;
      try { await api('DELETE', `${CT}/days/${d}/${kind}/${gid}`); await logIt({ act: 'gamedel', target: gid, room: String(g.roomName || '').slice(0, 40), reason: `${d}${why ? ' · ' + why : ''}`.slice(0, 200) }); toast('지웠습니다'); loadGames(d); loadDays().catch(() => {}); } catch (er) { toast('지우지 못했습니다 · ' + er.message, true); } }
  };
}
// 🧹 개인정보 지우기 — 내 칸들 지우고 경기 기록 속 이름·계정 번호를 「지운 이름 ○○○○」으로(판 결과는 그대로)
const fbKey = n => String(n || '').trim().replace(/\s+/g, ' ').replace(/\s+/g, '_').replace(/[.#$\[\]\/]/g, '_');
async function wipe(key, name) {
  if (!confirm(`${name}님의 개인정보를 지울까요?\n계정·전적 점수·디스코드·접속·기기 칸을 지우고, 경기 기록 속 이름을 「지운 이름」으로 바꿉니다. 되돌릴 수 없습니다.`)) return;
  const label = '지운 이름 ' + key.replace(/-/g, '').slice(0, 4);
  try {
    toast('경기 기록을 살펴보는 중…');
    const all = await loadAllDays(true); let n = 0;
    for (const [day, kinds] of Object.entries(all)) for (const [kind, set] of Object.entries(kinds || {})) for (const [gid, g] of Object.entries(set || {})) {
      if (!g || !JSON.stringify(g).includes(key)) continue;
      const names = new Set([name]);
      for (const [nm, pu] of Object.entries(g.ids || {})) if (pu === key) names.add(nm);
      for (const p of Object.values(g.stats || {})) if (p && p.puuid === key && p.summonerName) names.add(p.summonerName);
      const hit = new Set([key]), keyed = new Set(); for (const nm of names) if (nm) { hit.add(nm); keyed.add(fbKey(nm)); }
      const subs = [...names].filter(x => x && x.length >= 2);
      const tr = v => typeof v === 'string' ? (hit.has(v) ? label : subs.reduce((t, x) => t.split(x).join(label), v)) : Array.isArray(v) ? v.map(tr) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [hit.has(k) ? label : keyed.has(k) ? fbKey(label) : k, tr(x)])) : v;
      await api('PUT', `${CT}/days/${day}/${kind}/${gid}`, tr(g)); n++;
    }
    for (const p of [`today/accounts/${key}`, `today/ratings/${key}`, `today/discord/${key}`, `${CT}/presence/${key}`, `today/owners/${key}`]) await api('DELETE', p);
    if (COMM) await api('DELETE', `${CT}/members/${key}`).catch(() => {});   // 🛂 v0.1.298 가입 기록
    await logIt({ act: 'wipe', target: key, name: label, reason: `경기 기록 ${n}판 이름 바꿈` });
    toast(`지웠습니다 · 경기 기록 ${n}판`); $('dr').classList.remove('on'); await load();
  } catch (e) { toast('지우다 멈췄습니다 · ' + e.message + ' · 다시 누르면 이어서 합니다', true); }
}
// 🚦 자리 한도 · 👥 운영자
const seatsNow = () => Object.values(S.conns || {}).filter(t => Date.now() - t < 60000).length;
// 🛑 v0.1.330 원격 끄기 스위치 = today/config/flags(기본 서버 · 모든 서버 공통) {potg, rec, lol, dc, ping, err: true = 끔, at, by} · 앱이 5분마다 읽음 · 전체 운영자만
const FLAG_L = [['potg', '팟지·숨은 영웅 전체', '게임 중 수집·장면 고르기·기다림 화면·녹화를 모두 끔'], ['rec', '팟지 리플레이 녹화', '녹화만 끔(장면 카드는 나옴)'], ['lol', '롤 클라이언트 조작', '롤 방 자동 만들기·초대·자리 이동·큐 시작 등 롤에 보내는 요청'], ['dc', '디스코드 음성 채널 옮기기', ''], ['ping', '게임 중 롤 화면 위 핑', '마우스 입력 감지를 끔'], ['err', '오류 자동 보고', '오류가 너무 많이 들어올 때']];
function renderFlags() {
  $('fl-sec').classList.toggle('hide', !ME.global); if (!ME.global) return;
  const F = S.flags || {}, on = FLAG_L.filter(([k]) => F[k] === true);
  $('fl').innerHTML = FLAG_L.map(([k, t, d]) => `<label class="row" style="gap:8px;align-items:center;margin:4px 0"><input type="checkbox" data-fl="${k}" ${F[k] === true ? 'checked' : ''}><b>${esc(t)}</b>${d ? `<span class="mute" style="font-size:12px">${esc(d)}</span>` : ''}${F[k] === true ? ' <span class="tag red">꺼짐</span>' : ''}</label>`).join('')
    + `<div class="row" style="margin-top:10px"><button class="btn" id="fl-go">저장</button><span class="mute">${on.length ? '지금 꺼진 것: ' + on.map(x => esc(x[1])).join(' · ') : '지금 꺼진 기능 없음'}${F.at ? ' · 마지막 바꿈 ' + fmt(F.at) + (F.by ? ' ' + esc(F.by) : '') : ''}</span></div>`;
  $('fl-go').onclick = async () => {
    const v = { at: Date.now(), by: ME.name.slice(0, 40) }; document.querySelectorAll('[data-fl]').forEach(c => { if (c.checked) v[c.dataset.fl] = true; });
    const offs = FLAG_L.filter(([k]) => v[k]).map(x => x[1]);
    if (!confirm(offs.length ? `이 기능을 모든 서버에서 끌까요?\n\n${offs.join('\n')}\n\n앱이 5분 안에 받아 적용합니다` : '꺼 둔 기능을 모두 다시 켤까요?')) return;
    try { await api('PUT', 'today/config/flags', v); await logIt({ act: 'flags', reason: offs.join(', ') || '모두 켬' }); S.flags = v; toast('저장했습니다 · 앱이 5분 안에 적용'); renderFlags(); } catch (e) { toast('저장하지 못했습니다 · ' + e.message, true); }
  };
}
function renderAdmin() {
  renderFlags();
  $('cap').closest('.sec').classList.toggle('hide', !ME.global);   // 자리 한도 = 서버 전체(전체 운영자만)
  $('adm-h').textContent = COMM ? `운영자 · ${(COMMS[COMM] || {}).name || COMM}` : '운영자(전체)';
  renderComms();
  const cap = S.connCap || 80;
  $('cap').innerHTML = `<div class="row"><span style="font:700 26px var(--en)">${seatsNow()} <small class="mute" style="font:500 13px var(--sans)">/ ${cap}${S.connCap ? '' : ' (기본값)'}</small></span><span class="mute">지금 앱을 켠 기기 수 / 한도 · 한도가 차면 새로 켠 사람에게 「자리가 꽉 찼어요」</span></div>
    <div class="row" style="margin-top:10px"><input class="in" id="cap-in" type="number" min="10" max="100" value="${cap}" style="width:90px"><button class="btn" id="cap-go">한도 바꾸기</button><span class="mute">10~100 · 앱마다 연결 1개 + 켜는 순간 여유 · 무료 서버 한도 100</span></div>`;
  $('cap-go').onclick = async () => { const v = Math.round(Number($('cap-in').value)); if (!(v >= 10 && v <= 100)) { toast('10~100 사이로 적어 주세요', true); return; } if (!confirm(`동시 접속 한도를 ${v}로 바꿀까요?`)) return;
    try { await api('PUT', 'today/config/connCap', v); await logIt({ act: 'cap', reason: `${S.connCap || 80} → ${v}` }); toast('바꿨습니다'); load(); } catch (e) { toast('바꾸지 못했습니다 · ' + e.message, true); } };
  const L = Object.entries(S.admins || {});
  $('adm-sp').textContent = ME.owner ? '주인 운영자만 추가·뺄 수 있음' : '추가·빼기는 주인 운영자만';
  $('adms').innerHTML = L.map(([uid, a]) => `<tr><td><b>${esc(a.name || '?')}</b>${a.owner ? ' <span class="tag gold">주인</span>' : ''}${uid === ME.uid ? ' <span class="tag">나</span>' : ''}</td><td class="mute">${esc(uid)}</td><td class="mute">${a.at ? fmt(a.at) : ''}</td><td>${ME.owner && uid !== ME.uid ? `<button class="btn sm red" data-opdel="${esc(uid)}">빼기</button>` : ''}</td></tr>`).join('');
  $('adm-add').innerHTML = ME.owner ? `<div class="row" style="margin-top:12px"><input class="in" id="op-uid" placeholder="운영자 번호(그 사람이 보드에 로그인하면 보임)" style="flex:1;min-width:0"><input class="in" id="op-nm" maxlength="40" placeholder="이름" style="width:130px"><button class="btn" id="op-go">운영자 추가</button></div>` : '';
  const og = $('op-go'); if (og) og.onclick = async () => { const uid = $('op-uid').value.trim(), nm = $('op-nm').value.trim(); if (!/^[A-Za-z0-9]{20,40}$/.test(uid) || !nm) { toast('번호와 이름을 확인해 주세요', true); return; } if (!confirm(`${nm}님을 운영자로 추가할까요?\n정지·경고·기록 고치기를 할 수 있게 됩니다.`)) return;
    try { await api('PUT', `${ADM()}/${uid}`, { name: nm, at: Date.now() }); await logIt({ act: 'opadd', target: uid, name: nm }); toast('추가했습니다'); load(); } catch (e) { toast('추가하지 못했습니다 · ' + e.message, true); } };
  renderStaff();
  $('adms').onclick = async e => { const b = e.target.closest('[data-opdel]'); if (!b) return; const a = S.admins[b.dataset.opdel] || {}; if (!confirm(`${a.name || '이 운영자'}를 운영자에서 뺄까요?`)) return;
    try { await api('DELETE', `${ADM()}/${b.dataset.opdel}`); await logIt({ act: 'opdel', target: b.dataset.opdel, name: String(a.name || '').slice(0, 60) }); toast('뺐습니다'); load(); } catch (er) { toast('빼지 못했습니다 · ' + er.message, true); } };
}
// 🛠️ 2026-12-03 앱 운영 메뉴 = ${CT}/staff/{롤 계정} = {n 「이름#태그」, at, by} — 운영 보드 운영자(구글)와 앱 계정(롤)이 이어져 있지 않아 따로 넣음
//   넣은 롤 계정의 앱 ⚙ 설정 「계정」 탭에 「운영 보드」(이 서버) · 「대회 페이지」(커뮤니티 서버만) 바로 가기 · 앱은 10분마다·설정을 열 때 확인
async function renderStaff() {
  const box = $('staffs'); if (!box) return;
  let L = {}; try { L = (await api('GET', `${CT}/staff`)) || {}; } catch (_) { box.innerHTML = '<tr><td class="mute">읽지 못했습니다(서버 규칙 적용 전일 수 있음)</td></tr>'; }
  const rows = Object.entries(L).filter(([, v]) => v && v.at).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  box.innerHTML = rows.length ? rows.map(([k, v]) => `<tr><td><b>${esc(v.n || '?')}</b></td><td class="mute">${v.by ? esc(v.by) + ' · ' : ''}${fmt(v.at)}</td><td><button class="btn sm red" data-stdel="${esc(k)}">빼기</button></td></tr>`).join('') : '<tr><td class="mute">아직 없음</td></tr>';
  $('staff-add').innerHTML = `<div class="row" style="margin-top:12px"><input class="in" id="st-q" list="st-dl" placeholder="롤 이름#태그(앱을 켠 적 있는 계정)" style="flex:1;min-width:0"><datalist id="st-dl">${people(true).slice().sort((a, b) => (b.last || 0) - (a.last || 0)).slice(0, 300).map(p => `<option value="${esc(p.name)}#${esc(p.tag)}">`).join('')}</datalist><button class="btn" id="st-go">넣기</button></div>`;
  $('st-go').onclick = async () => {
    const q = $('st-q').value.trim().toLowerCase(), [qn, qt] = q.split('#');
    const hit = people(true).filter(p => String(p.name || '').toLowerCase() === qn && (qt === undefined || String(p.tag || '').toLowerCase() === qt));
    if (hit.length !== 1) { toast(hit.length ? '같은 이름이 여럿입니다 · #태그까지 적어 주세요' : '그 롤 계정을 못 찾았습니다(앱을 한 번 켠 계정만)', true); return; }
    const p = hit[0], nm = `${p.name}#${p.tag || ''}`.slice(0, 60);
    if (!confirm(`${nm} 계정의 앱에 운영 메뉴(운영 보드·대회 페이지 바로 가기)를 보이게 할까요?\n운영 보드는 따로 구글 계정 운영자 등록이 있어야 들어갈 수 있습니다.`)) return;
    try { await api('PUT', `${CT}/staff/${p.key}`, { n: nm, at: Date.now(), by: String(ME.name || '운영자').slice(0, 40) }); toast('넣었습니다 · 그 사람 앱은 10분 안에(또는 설정을 열 때) 보입니다'); renderStaff(); } catch (e) { toast('넣지 못했습니다 · ' + e.message, true); }
  };
  box.onclick = async e => { const b = e.target.closest('[data-stdel]'); if (!b) return; const v = L[b.dataset.stdel] || {}; if (!confirm(`${v.n || '이 계정'}의 앱 운영 메뉴를 뺄까요?`)) return;
    try { await api('DELETE', `${CT}/staff/${b.dataset.stdel}`); toast('뺐습니다'); renderStaff(); } catch (er) { toast('빼지 못했습니다 · ' + er.message, true); } };
}
// 🏘️ 커뮤니티 목록·만들기(주인만) — today/communities/{id} = {name, at, by} · 🗑️ 2026-12-03 6자리 커뮤니티 초대 코드(today/communityCodes) 뺌 = 들어가기는 8자리 입장 코드(passes · passIdx)
async function renderComms() {
  const sec = $('cm-sec'); sec.classList.toggle('hide', !ME.owner); if (!ME.owner) return;
  const link = id => `${location.origin}${location.pathname}?c=${encodeURIComponent(id)}`;
  // 🎧 v0.1.349 디스코드 = 커뮤니티마다 주인 운영자가 정함(today/communities/{id}/discord · 기본 커뮤니티 = _base) · 앱은 10분 안에 따라감
  const dcCell = (id, c) => { const d = c && c.discord; return `<td>${d && d.g ? `<span class="tag">${esc(d.n || d.g)}</span>${d.inv ? ` <span class="mute">discord.gg/${esc(d.inv)}</span>` : ' <span class="mute">초대 링크 없음</span>'}${d.slots ? ` <span class="mute">· 경기 카테고리 ${esc(d.slots)}개</span>` : ''}` : '<span class="mute">디스코드 없음</span>'}</td>`
    + `<td><button class="btn sm" data-cmdc="${esc(id)}">디스코드 ${d && d.g ? '다시 확인·바꾸기' : '정하기'}</button>${d && d.g ? ` <button class="btn sm" data-cmdcdel="${esc(id)}">빼기</button>` : ''}</td>`; };
  $('cms').innerHTML = `<tr><td><b>기본 커뮤니티</b> <span class="mute">입장 코드 없이 시작한 사람</span></td><td></td>${dcCell('_base', BASEC)}</tr>` + Object.entries(COMMS).map(([id, c]) => `<tr><td><b>${esc((c && c.name) || id)}</b> <span class="mute">${esc(id)}</span>${c && c.db ? ` <span class="tag">전용 서버 ${esc(c.db.proj)}</span>` : ''}</td><td><button class="btn sm" data-cmlink="${esc(id)}">운영자 링크 복사</button></td>${dcCell(id, c)}</tr>`).join('') || '<tr><td class="mute">아직 없음 · 기본 커뮤니티만 있음</td></tr>';
  $('cm-add').innerHTML = `<div class="row" style="margin-top:12px"><input class="in" id="cm-nm" maxlength="20" placeholder="커뮤니티 이름(앱에 보임 · 예: 큐)" style="flex:1;min-width:0"><input class="in" id="cm-id" maxlength="24" placeholder="영문 이름표(예: que)" style="width:150px"><button class="btn gold" id="cm-go">만들기</button></div>`;
  $('cm-go').onclick = async () => {
    const nm = $('cm-nm').value.trim(), id = $('cm-id').value.trim().toLowerCase();
    if (!nm || !/^[a-z0-9_-]{2,24}$/.test(id)) { toast('이름과 영문 이름표(소문자·숫자 2~24자)를 확인해 주세요', true); return; }
    if (COMMS[id]) { toast('이미 있는 이름표입니다', true); return; }
    if (!confirm(`「${nm}」 커뮤니티를 만들까요?\n이름표 ${id} · 들어가기는 그 서버 「회원」 탭에서 만드는 입장 코드로 합니다`)) return;
    try { await api('PUT', `today/communities/${id}`, { name: nm, at: Date.now(), by: ME.name.slice(0, 40) }); await logIt({ act: 'commadd', target: id, name: nm });
      COMMS[id] = { name: nm }; const o = document.createElement('option'); o.value = id; o.textContent = nm; $('comm').appendChild(o); $('comm').classList.remove('hide');
      toast('만들었습니다'); renderComms(); } catch (e) { toast('만들지 못했습니다 · ' + e.message, true); }
  };
  $('cms').onclick = async e => {
    const l = e.target.closest('[data-cmlink]'), d = e.target.closest('[data-cmdc]'), dd = e.target.closest('[data-cmdcdel]');
    if (d) dcPick(d.dataset.cmdc);
    if (dd) { const id = dd.dataset.cmdcdel, nm = id === '_base' ? '기본 커뮤니티' : ((COMMS[id] || {}).name || id);
      if (!confirm(`「${nm}」의 디스코드 서버를 뺄까요?\n앱이 10분 안에 따라가며, 음성 채널 나누기는 다시 방장 PC 설정을 씁니다`)) return;
      try { await api('DELETE', `today/communities/${id}/discord`); await logIt({ act: 'commdc', target: id, name: '(뺌)' }); commSet(id, null); toast('뺐습니다'); renderComms(); } catch (er) { toast('빼지 못했습니다 · ' + er.message, true); } }
    if (l) navigator.clipboard.writeText(link(l.dataset.cmlink)).then(() => toast('복사했습니다 · 그 커뮤니티 운영자에게 전달(운영자 번호는 아래 「운영자」에 추가)'));
  };
}
// 🎧 v0.1.349 커뮤니티 디스코드 정하기 — 초대 링크(또는 서버 번호) → 중계 /discord/invite가 서버를 찾아 봇이 있는지·채널·경기 카테고리 확인 → today/communities/{id}/discord
function commSet(id, dc) { const o = id === '_base' ? (BASEC = BASEC || { name: '기본 커뮤니티' }) : COMMS[id]; if (!o) return; if (dc) o.discord = dc; else delete o.discord; }
async function dcPick(id) {
  const nm = id === '_base' ? '기본 커뮤니티' : ((COMMS[id] || {}).name || id), cur = (id === '_base' ? BASEC : COMMS[id]) || {};
  const s = prompt(`「${nm}」에서 쓸 디스코드 서버의 초대 링크를 넣어 주세요\n(예: https://discord.gg/abcd · 만료 없는 링크 권장 · 서버에 없는 회원에게 「들어가기」로 쓰임)`, cur.discord && cur.discord.inv ? 'https://discord.gg/' + cur.discord.inv : (cur.discord && cur.discord.g) || '');
  if (!s || !s.trim()) return;
  let px = null, appId = null; try { [px, appId] = await Promise.all([get('today/config/clipProxy'), get('today/config/discordApp')]); } catch (_) {}
  if (!px) { toast('중계 주소를 못 읽었습니다', true); return; }
  let j = null, st = 0;
  try { const r = await fetch(String(px).replace(/\/$/, '') + '/discord/invite', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tn-app': 'today-naejeon', authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ code: s.trim() }) }); st = r.status; j = await r.json().catch(() => null); }
  catch (e) { toast('중계에 연결하지 못했습니다 · ' + e.message, true); return; }
  if (st !== 200 || !j || !j.id) { toast(st === 404 ? '없는 초대 링크이거나 만료된 링크입니다' : st === 400 ? '초대 링크 모양을 확인해 주세요' : `확인하지 못했습니다(${st})`, true); return; }
  if (!j.bot) {
    if (!appId) { toast('봇 번호(today/config/discordApp)를 못 읽었습니다', true); return; }
    if (confirm(`「${j.name || j.id}」 서버에 아직 투데이 내전 봇이 없습니다.\n봇 초대 화면을 열까요? (그 서버의 「서버 관리」 권한이 있는 계정으로)\n\n봇을 넣은 뒤 「디스코드 정하기」를 다시 눌러 주세요.`))
      window.open(`https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(appId)}&scope=bot&permissions=17826832&guild_id=${encodeURIComponent(j.id)}&disable_guild_select=true`, '_blank', 'noopener');
    return;
  }
  const slots = Array.isArray(j.slots) ? j.slots : [], lack = [!j.t1 && '「1팀」', !j.t2 && '「2팀」', !j.lobby && '이름에 「대기」가 들어간'].filter(Boolean);
  if (!confirm(`「${nm}」 디스코드 = 「${j.name}」\n${j.code ? '초대 링크 discord.gg/' + j.code : '초대 링크 없음(서버 번호로 넣음)'}\n${lack.length ? `⚠️ 음성 채널 ${lack.join('·')} 채널이 없습니다 · 만들어야 팀별로 옮겨집니다\n` : '음성 채널 1팀·2팀·대기 확인됨\n'}${slots.length ? `대회 경기 카테고리(대기 채널 있음) ${slots.length}개 = ${slots.slice(0, 12).join(', ')}${slots.length > 12 ? ' …' : ''}\n` : '⚠️ 번호가 붙은 경기 카테고리(예: 「경기 1」 안에 대기·1팀·2팀)가 없습니다 · 대회 경기를 동시에 여러 개 하려면 만들어 주세요\n'}\n이 서버로 정할까요? 앱이 10분 안에 따라갑니다`)) return;
  const dc = Object.assign({ g: j.id, n: String(j.name || '').slice(0, 60), at: Date.now(), by: ME.name.slice(0, 40) }, j.code ? { inv: j.code } : {}, slots.length ? { slots: slots.length } : {});
  try {
    await api('PATCH', `today/communities/${id}`, Object.assign({ discord: dc }, id === '_base' && !(BASEC && BASEC.name) ? { name: '기본 커뮤니티' } : {}));
    await logIt({ act: 'commdc', target: id, name: dc.n }); commSet(id, dc); toast(`정했습니다 · ${dc.n}`); renderComms();
  } catch (e) { toast('저장하지 못했습니다 · ' + e.message, true); }
}
async function unban(key, quiet) {
  const b = S.bans[key] || {}, name = b.name || key.slice(0, 8);
  if (!quiet && !confirm(`${name}님 정지를 풀까요?`)) return;
  try {
    await api('DELETE', `${CT}/bans/${key}`);
    if (!quiet) await logIt({ act: 'unban', target: key, name: String(name).slice(0, 60) });
    toast(quiet ? '기록을 지웠습니다' : '정지를 풀었습니다'); await load(); if ($('dr').classList.contains('on')) openPerson(key);
  } catch (e) { toast('풀지 못했습니다 · ' + e.message, true); }
}
async function roomDelete(id) {
  const r = S.roomList[id] || {};
  if (!confirm(`「${r.name || id}」 방을 지울까요?\n안에 있는 사람은 방 밖으로 나가게 됩니다`)) return;
  try { await api('DELETE', `${CT}/roomList/${id}`); await api('DELETE', `${CT}/rooms/${id}`); await logIt({ act: 'roomdel', room: String(r.name || id).slice(0, 40) }); toast('방을 지웠습니다'); load(); }
  catch (e) { toast('지우지 못했습니다 · ' + e.message, true); }
}

// 📅 2026-12-14 출석부 — ${CT}/att/{YYYY-MM}/{롤 계정}/{DD} = 그날(새벽 6시 기준) 앱을 처음 켠 서버 시각(앱이 씀 · 2026-12-14부터)
//   달 고르기 · 사람마다 출석 일수·이번 연속·마지막 · 날짜 칸 · CSV(엑셀용 BOM) · 날짜는 칸 이름(DD) 대신 남은 서버 시각으로 셈(앱이 날짜를 잘못 적어도 시각은 서버 것)
const ATT_START = '2026-12', ATT_FROM_AT = 1797195600000;
let ATM = null; const _attC = {};
const attYm = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const attNow = () => new Date(Date.now() - 6 * 3600e3);   // 새벽 6시 기준 날짜
function attRows(L, ym) {
  const [y, m] = ym.split('-').map(Number), nd = new Date(y, m, 0).getDate(), cur = attYm(attNow()) === ym, today = cur ? attNow().getDate() : nd;
  const rows = Object.entries(L || {}).map(([k, v]) => {
    const set = new Set(); let last = 0;
    for (const t of Object.values(v || {})) { if (typeof t !== 'number') continue; const d = new Date(t - 6 * 3600e3); if (attYm(d) === ym) set.add(d.getDate()); if (t > last) last = t; }
    let st = 0; for (let d = today; d >= 1 && set.has(d); d--) st++;
    return { k, name: memName(k), days: set, n: set.size, st, last };
  }).filter(r => r.n).sort((a, b) => b.n - a.n || b.last - a.last);
  return { rows, nd, today, cur };
}
async function renderAtt(force) {
  const box = $('att-box'); if (!box) return;
  if (!ATM) ATM = attYm(attNow());
  $('att-m').textContent = ATM.replace('-', '. ');
  const key = CT + '|' + ATM;
  if (Date.now() < ATT_FROM_AT && ATM <= '2026-12') { $('att-sum').textContent = ''; box.innerHTML = '<p class="mute" style="padding:14px">출석 도장은 2026-12-14부터 남습니다 · 앱을 그날 처음 켠 사람이 여기에 날짜별로 쌓입니다</p>'; return; }
  if (force || !_attC[key]) { box.innerHTML = '<p class="mute" style="padding:14px">불러오는 중…</p>'; try { _attC[key] = (await get(`${CT}/att/${ATM}`)) || {}; } catch (e) { box.innerHTML = `<p class="mute" style="padding:14px">불러오지 못했습니다 · ${esc(e.message)}</p>`; return; } }
  if (key !== CT + '|' + ATM) return;
  const { rows, nd, today, cur } = attRows(_attC[key], ATM);
  const per = Array.from({ length: nd }, (_, i) => rows.filter(r => r.days.has(i + 1)).length), upto = per.slice(0, today), avg = upto.length ? (upto.reduce((a, b) => a + b, 0) / upto.length).toFixed(1) : '0';
  $('att-sum').textContent = `출석한 사람 ${rows.length}명 · 하루 평균 ${avg}명${cur ? ` · 오늘 ${per[today - 1] || 0}명` : ''}`;
  const strip = r => `<span class="att-d">${Array.from({ length: nd }, (_, i) => `<i class="${r.days.has(i + 1) ? 'on' : ''}${cur && i + 1 === today ? ' td' : ''}" title="${ATM.slice(5)}/${i + 1}"></i>`).join('')}</span>`;
  box.innerHTML = rows.length ? `<table><thead><tr><th>이름</th><th>출석</th><th>연속</th><th>마지막</th><th>날짜(1~${nd}일)</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td><span class="att-n">${r.n}</span>일</td><td>${r.st ? `<span class="att-n">${r.st}</span>일` : '<span class="mute">-</span>'}</td><td class="mute">${fmt(r.last)}</td><td>${strip(r)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="mute" style="padding:14px">이 달에는 출석 기록이 없습니다</p>';
}
function attCsv() {
  const key = CT + '|' + ATM, L = _attC[key]; if (!L) return toast('먼저 불러와 주세요', true);
  const { rows, nd } = attRows(L, ATM), q = s => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [['이름', '출석 일수', '연속', '마지막 출석', ...Array.from({ length: nd }, (_, i) => `${i + 1}일`)].map(q).join(',')]
    .concat(rows.map(r => [r.name, r.n, r.st, new Date(r.last).toLocaleString('ko-KR'), ...Array.from({ length: nd }, (_, i) => r.days.has(i + 1) ? 1 : '')].map(q).join(',')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' })); a.download = `출석부-${(COMMS[COMM] || {}).name || COMM || '기본'}-${ATM}.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
$('tabs').addEventListener('click', e => { if (e.target.closest('button[data-t="att"]')) renderAtt(); });
$('att-re').onclick = () => renderAtt(true);
$('att-csv').onclick = attCsv;
$('sec-att').addEventListener('click', e => { const b = e.target.closest('[data-am]'); if (!b) return; const [y, m] = (ATM || attYm(attNow())).split('-').map(Number), n = attYm(new Date(y, m - 1 + Number(b.dataset.am), 1)); if (n < ATT_START || n > attYm(attNow())) return; ATM = n; renderAtt(); });
$('comm').addEventListener('change', () => { if (!$('sec-att').classList.contains('hide')) setTimeout(() => renderAtt(), 0); });

// ═══ 🫧 2026-12-15 큐컵 톤 움직임(사장님: 운영 보드 = 대회 톤앤매너 · 물방울 + 리퀴드 · 관련 움직임) ═══
// 탭 묶음 5개(위 줄 data-g) + 그 안 화면(아래 줄 data-t) · 위 줄 고른 칸 = 아래 선에서 솟은 혹(큐컵 틀) · 아래 줄·대회 단계 = 크림 물방울이 늘어나며 옮겨 감
// 움직임은 바뀔 때 한 번만(rAF는 움직이는 동안만) · 3초마다 다시 그려도 그대로 · 움직임 줄이기면 바로 그 자리
const LQ_RM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)'); } catch (_) { return { matches: false }; } })();
const lqBack = (x, k = 1.25) => 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2);   // 한 번 살짝 넘침(bq.js qBack과 같음)
const lqOut = x => 1 - Math.pow(1 - x, 3), lqIn = x => x * x * x, lqCl = x => Math.max(0, Math.min(1, x));
let _lqGoT = 0;
function lqGo() { if (LQ_RM.matches) return; document.body.classList.remove('lq-go'); void document.body.offsetWidth; document.body.classList.add('lq-go'); clearTimeout(_lqGoT); _lqGoT = setTimeout(() => document.body.classList.remove('lq-go'), 760); }
// 혹 = 아래 선(벽)에서 솟은 둥근 칸 · 밑동은 오목하게 벽과 이어짐(bq.js qHole)
function lqBumpD(W, H, x, w, h, closed) {
  const y0 = H - .5; if (w < 1 || h < .5) return closed ? '' : `M0,${y0}H${W}`;
  const r = Math.min(13, h, w / 2), f = Math.min(8, h * .9), top = y0 - h;
  const p = `M${x - f},${y0}Q${x},${y0} ${x},${y0 - f}L${x},${top + r}Q${x},${top} ${x + r},${top}L${x + w - r},${top}Q${x + w},${top} ${x + w},${top + r}L${x + w},${y0 - f}Q${x + w},${y0} ${x + w + f},${y0}`;
  return closed ? p + 'Z' : `M0,${y0}L${x - f},${y0}` + p.slice(p.indexOf('Q')) .replace(/^/, 'Q') .slice(1) + `L${W},${y0}`;
}
const LQB = { cur: null, raf: 0, key: '' };
function lqBumpDraw(s) {
  const gt = $('gtabs'), svg = $('lq-bump'); if (!gt || !svg) return;
  const W = Math.max(gt.scrollWidth, gt.clientWidth), H = gt.clientHeight; svg.setAttribute('width', W); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const [f, l] = svg.querySelectorAll('path');
  f.setAttribute('d', s ? lqBumpD(W, H, s.x, s.w, s.h, true) : ''); l.setAttribute('d', s ? lqBumpD(W, H, s.x, s.w, s.h, false) : lqBumpD(W, H, 0, 0, 0, false));
}
function lqBumpTo(btn) {
  const gt = $('gtabs'); if (!gt || !btn || !gt.clientHeight) return;
  const to = { x: btn.offsetLeft + 2, w: btn.offsetWidth - 4, h: gt.clientHeight - 9 }, key = btn.dataset.g;
  if (LQB.busy && LQB.key === key) return;   // 움직이는 중 = 그대로 두기(딱지만 바뀐 다시 맞추기)
  const from = LQB.cur; cancelAnimationFrame(LQB.raf); LQB.busy = false;
  if (!from || LQ_RM.matches || (LQB.key === key)) { LQB.cur = to; LQB.key = key; lqBumpDraw(to); return; }
  LQB.key = key; LQB.busy = true; const t0 = performance.now(), A = 170, B = 430, cx0 = from.x + from.w / 2, n0 = 22;
  const step = now => {
    const t = now - t0; let s;
    if (t < A) { const p = lqIn(lqCl(t / A)), w = from.w + (n0 - from.w) * lqCl(p * 1.6); s = { x: cx0 - w / 2, w, h: from.h * (1 - lqCl((p - .25) / .75)) }; }   // 양옆이 먼저 모이고 가라앉음
    else { const u = t - A, d = lqBack(lqCl(u / 260)), wp = lqOut(lqCl((u - 70) / (B - 70))), w = n0 + (to.w - n0) * wp, cx = to.x + to.w / 2; s = { x: cx - w / 2, w, h: to.h * d }; }   // 깊이 먼저(한 번 넘침) → 넓어짐
    LQB.cur = s; lqBumpDraw(s);
    if (t < A + B) LQB.raf = requestAnimationFrame(step); else { LQB.cur = to; LQB.busy = false; lqBumpDraw(to); }
  };
  LQB.raf = requestAnimationFrame(step);
}
// 물방울 칸 옮기기 = 가는 쪽 가장자리가 먼저(넘침) · 뒤쪽은 늦게 따라옴 → 늘어났다 모임
function lqStretch(st, to, apply, dur = 520) {
  cancelAnimationFrame(st.raf); const from = st.cur;
  st.to = to; if (!from || LQ_RM.matches) { st.cur = to; st.busy = false; apply(to); return; }
  st.busy = true; const E = ['l', 't', 'r', 'b'], lead = { l: to.l < from.l, t: to.t < from.t, r: to.r > from.r, b: to.b > from.b }, t0 = performance.now();
  const step = now => {
    const t = (now - t0) / dur, s = {};
    for (const e of E) { const p = lead[e] ? lqBack(lqCl(t / .62), 1.1) : lqOut(lqCl((t - .2) / .8)); s[e] = from[e] + (to[e] - from[e]) * p; }
    st.cur = s; apply(s); if (t < 1) st.raf = requestAnimationFrame(step); else { st.cur = to; st.busy = false; apply(to); }
  };
  st.raf = requestAnimationFrame(step);
}
const lqBox = (el, r) => { if (!el) return; el.style.transform = `translate(${r.l}px,${r.t}px)`; el.style.width = Math.max(0, r.r - r.l) + 'px'; el.style.height = Math.max(0, r.b - r.t) + 'px'; };
const LQL = { cur: null, raf: 0 };
function lqLineTo(btn) {
  const st = $('stabs'), line = $('lq-line'); if (!st || !line) return;
  if (!btn || btn.classList.contains('lq-off') || st.classList.contains('one')) { line.style.width = '0'; LQL.cur = null; return; }
  const to = { l: btn.offsetLeft, t: btn.offsetTop, r: btn.offsetLeft + btn.offsetWidth, b: btn.offsetTop + btn.offsetHeight };
  if (LQL.cur && LQL.to && ['l', 't', 'r', 'b'].every(e => Math.abs(LQL.to[e] - to[e]) < .5)) return;
  lqStretch(LQL, to, r => lqBox($('lq-line'), r), 460);
}
// 묶음 탭 ↔ 화면 탭 맞추기 · 묶음 딱지 = 안의 딱지 합
const LQG = { last: {}, t: null, g: null };
function lqSync() {
  const GT = $('gtabs'), ST = $('stabs'); if (!GT || !ST) return;
  const on = ST.querySelector('button[data-t].on'), g = on ? on.dataset.g : 'home';
  if (on) LQG.last[g] = on.dataset.t;
  for (const b of GT.querySelectorAll('button[data-g]')) { const v = b.dataset.g === g; if (b.classList.contains('on') !== v) b.classList.toggle('on', v); }
  let n = 0; for (const b of ST.querySelectorAll('button[data-t]')) { const off = b.dataset.g !== g || b.classList.contains('hide'); if (b.classList.contains('lq-off') !== off) b.classList.toggle('lq-off', off); if (!off) n++; }
  if (ST.classList.contains('one') !== (n < 2)) ST.classList.toggle('one', n < 2);
  const sum = ids => ids.reduce((a, id) => { const e = $(id), b = e && e.closest('button'); return a + (b && !b.classList.contains('hide') ? (parseInt(e.textContent, 10) || 0) : 0); }, 0);
  const ib = $('g-inbox-n'), pb = $('g-people-n'), ni = sum(['rep-n', 'inq-n', 'err-n']), np = sum(['mem-n']);
  if (ib && ib.textContent !== (ni ? String(ni) : '')) ib.textContent = ni || ''; if (pb && pb.textContent !== (np ? String(np) : '')) pb.textContent = np || '';
  if (ib) ib.classList.toggle('hot', !!sum(['rep-n']));
  const t = on ? on.dataset.t : null;
  if (t !== LQG.t) { if (LQG.t !== null) lqGo(); LQG.t = t; }
  requestAnimationFrame(() => { lqBumpTo(GT.querySelector('button[data-g].on')); lqLineTo(on); });
}
if ($('gtabs')) {
  $('gtabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-g]'); if (!b) return; const g = b.dataset.g, ST = $('stabs');
    let tb = LQG.last[g] && ST.querySelector(`button[data-t="${LQG.last[g]}"]`);
    if (!tb || tb.classList.contains('hide')) tb = [...ST.querySelectorAll(`button[data-g="${g}"]`)].find(x => !x.classList.contains('hide'));
    if (tb) tb.click();
  });
  new MutationObserver(() => { clearTimeout(LQG._t); LQG._t = setTimeout(lqSync, 0); }).observe($('stabs'), { subtree: true, attributes: true, attributeFilter: ['class'], childList: true, characterData: true });
  new MutationObserver(() => { if (!$('tabs').classList.contains('hide')) { LQB.cur = null; LQL.cur = null; lqSync(); } }).observe($('tabs'), { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', () => { clearTimeout(LQG._r); LQG._r = setTimeout(() => { LQB.cur = null; LQL.cur = null; lqSync(); }, 120); });
  lqSync();
}
// 대회 단계 막대 = 고른 칸 뒤 물방울(다시 그려도 그 자리 · 고른 칸이 바뀔 때만 옮겨 감)
const LQS = { cur: null, raf: 0, k: '', v: '' };
function lqSteps() {
  const bar = document.querySelector('#tn-detail .tn-steps'); if (!bar) { LQS.cur = null; return; }
  let blob = bar.querySelector(':scope>.lq-blob'); if (!blob) { blob = document.createElement('i'); blob.className = 'lq-blob'; bar.prepend(blob); }
  const on = bar.querySelector('.tn-step.on'), k = String(TSEL || ''), v = String(TVIEW || '');
  if (k + '|' + v !== LQS.k + '|' + LQS.v) { if (LQS.k || LQS.v) lqGo(); }
  const same = k === LQS.k; LQS.k = k; LQS.v = v;
  if (!on) { blob.style.width = '0'; LQS.cur = null; return; }
  const to = { l: on.offsetLeft, t: on.offsetTop, r: on.offsetLeft + on.offsetWidth, b: on.offsetTop + on.offsetHeight };
  if (!same) LQS.cur = null;
  const eq = (a, c) => a && c && ['l', 't', 'r', 'b'].every(e => Math.abs(a[e] - c[e]) < .5);
  if (LQS.cur && eq(LQS.to, to)) { lqBox(blob, LQS.busy ? LQS.cur : to); return; }   // 같은 칸 = 움직이던 그대로
  lqStretch(LQS, to, r => lqBox(document.querySelector('#tn-detail .tn-steps>.lq-blob'), r), 540);
}
// 팀 칸 = 줄마다 같은 수(4팀이면 3+1 대신 2+2 · 사장님: 빈 공간 때문에 비율이 안 맞아 보임)
function lqGrid() {
  document.querySelectorAll('#tn-detail .tn-grid').forEach(g => {
    if (g.classList.contains('dense')) { g.style.gridTemplateColumns = ''; return; }
    const n = g.children.length, W = g.clientWidth; if (!n || !W) return;
    const minW = g.closest('.tn-reg') ? 270 : 330, mx = Math.max(1, Math.floor((W + 10) / (minW + 10))), rows = Math.ceil(n / mx), cols = Math.min(mx, Math.ceil(n / rows));
    g.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  });
}
addEventListener('resize', () => { clearTimeout(lqGrid._t); lqGrid._t = setTimeout(lqGrid, 120); });
{ const _rtd2 = renderTourDetail; renderTourDetail = function () { _rtd2.apply(this, arguments); try { lqGrid(); lqSteps(); } catch (_) {} }; }
