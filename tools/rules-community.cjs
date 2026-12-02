// 🏘️ 커뮤니티 공간 규칙(v0.1.258 · A안 = 같은 서버 안에서 칸만 나눔) — 지금 규칙(database.rules.json)을 받아 커뮤니티 칸 규칙을 붙여 stdout으로
//   node tools/rules-community.cjs < database.rules.json > rules.new.json   (이미 붙어 있으면 지우고 다시 만듦 = 멱등)
//   ⚠️ 규칙을 바꿀 땐 순서 = rules-riot.cjs(본래 칸) → 이 도구(커뮤니티 칸이 본래 칸을 그대로 따라감)
//   today/c/{커뮤니티}/… = 본래 칸(presence·roomList·rooms·days·notice·reports·warns·mutes·bans·modlog)의 규칙을 그대로 복사하고 경로만 바꿈
//     'today/rooms/' → 'today/c/' + $cid + '/rooms/' 식(방 사람 확인·방 목록 확인·채팅 금지 확인이 그 커뮤니티 칸을 봄)
//     운영자 = 전체 운영자(today/admins) 또는 그 커뮤니티 운영자(today/c/{커뮤니티}/admins/{uid})
//     정지 = 기본 커뮤니티 정지(today/bans · 모든 커뮤니티에 적용)와 그 커뮤니티 정지 둘 다 봄
//   today/c/{커뮤니티}/admins/{uid} = 주인 운영자(today/admins/{uid}.owner)만 쓰기 · 본인만 읽기(운영 보드가 「내가 이 커뮤니티 운영자인지」)
//   today/communities/{커뮤니티} = {name, at, by} · 읽기 = 로그인한 누구나(그 칸만 · 목록은 못 읽음) · 쓰기 = 주인 운영자
//   today/communityCodes/{초대 코드} = 커뮤니티 이름표(id) · 읽기 = 그 코드를 아는 사람만(목록 못 읽음) · 쓰기 = 주인 운영자
const fs = require('fs');
const src = JSON.parse(fs.readFileSync(0, 'utf8'));
const t = src.rules.today;
const SCOPED = ['presence', 'roomList', 'rooms', 'days', 'notice', 'reports', 'warns', 'mutes', 'bans', 'modlog', 'tourneys', 'tlogos', 'staff'];   // 🏆 v0.1.291 tourneys · 🎨 2026-12-02 tlogos(대회 팀 로고) · 🛠️ 2026-12-03 staff(앱 운영 메뉴)
const AUTH = 'auth != null';
const ADMIN = "(auth != null && root.child('today/admins/' + auth.uid).exists())";
const CADMIN = "(auth != null && (root.child('today/admins/' + auth.uid).exists() || root.child('today/c/' + $cid + '/admins/' + auth.uid).exists()))";
const NOTBAN = "(!root.child('today/bans/' + auth.uid).exists() || root.child('today/bans/' + auth.uid + '/until').val() < now)";
const NOTBAN_C = `(${NOTBAN} && (!root.child('today/c/' + $cid + '/bans/' + auth.uid).exists() || root.child('today/c/' + $cid + '/bans/' + auth.uid + '/until').val() < now))`;
const OWNER = "auth != null && root.child('today/admins/' + auth.uid + '/owner').val() === true";
const ID_RE = '/^[a-z0-9_-]{2,24}$/', CODE_RE = '/^[A-Z0-9]{4,12}$/';
// 규칙 글 한 줄 바꾸기 — 전체 운영자·전체 정지 확인을 먼저 자리표로 빼 두고(경로 바꾸기에 안 걸리게) 커뮤니티 칸 경로를 바꾼 뒤 되돌림
function tr(x) {
  if (typeof x !== 'string') return x;
  let y = x.split(ADMIN).join('\u0001').split(NOTBAN).join('\u0002');
  for (const k of SCOPED) y = y.split(`'today/${k}/`).join(`'today/c/' + $cid + '/${k}/`).split(`'today/${k}'`).join(`'today/c/' + $cid + '/${k}'`);
  if (/'today\/(presence|roomList|rooms|days|notice|reports|warns|mutes|bans|modlog|tourneys|tlogos|staff)\b/.test(y)) throw new Error('못 바꾼 경로: ' + y.slice(0, 120));
  return y.split('\u0001').join(CADMIN).split('\u0002').join(NOTBAN_C);
}
const copy = o => { if (o === null || typeof o !== 'object') return o; const r = {}; for (const [k, v] of Object.entries(o)) r[k] = k.startsWith('.') ? tr(v) : copy(v); return r; };
delete t.c; delete t.communities; delete t.communityCodes; delete t.passIdx;
const C = { '.read': CADMIN, '.validate': `$cid.matches(${ID_RE})` };
for (const k of SCOPED) if (t[k]) C[k] = copy(t[k]);
// 🛡️ v0.1.293 아는 칸만(name·at·owner) — 예전 = name만 있으면 아무 모양이나 통과(운영 보드가 조작된 경로로 정지 칸 모양을 여기에 쓰게 만들 수 있었음)
C.admins = { $uid: { '.read': `auth != null && auth.uid === $uid`, '.write': OWNER, '.validate': "newData.hasChildren(['name'])", name: { '.validate': 'newData.isString() && newData.val().length <= 40' }, at: { '.validate': 'newData.isNumber()' }, owner: { '.validate': 'newData.isBoolean()' }, $other: { '.validate': false } } };
// 🛂 v0.1.298 가입 승인(커뮤니티 운영진이 켬) — gate = {on, at, by} · members/{롤 계정 번호} = {st wait|ok|no, n 「이름#태그」, at, by 승인한 운영자, ra, memo, code 쓴 입장 코드, exp 이용 끝 시각}
//   켜져 있으면(gate/on = true) 「승인(st ok)이고 기간이 남은(exp 없음 = 무제한)」 사람만 방을 새로 만들고(roomList 새 칸) 방에 들어옴(rooms/$rid/uids 내 칸) · 나가기(지우기)는 늘 됨 · 운영자는 예외
//   🎟️ 입장 코드(v0.1.299 · 사장님: 매번 실시간 승인은 불편 → 미리 발급한 코드 · 코드를 쓰면 그 계정에 묶임 · 3일·1주일 같은 기간이 끝나면 저절로 끊김)
//     passes/{코드 8자} = {d 기간(일 · 0 = 무제한), at, by, memo, u 쓴 계정, ua 쓴 시각} · 만들기·지우기 = 운영자 · 한 칸 읽기 = 로그인한 누구나(목록은 운영자만)
//     쓰기 = 한 번에(PATCH today/c/{서버}) members/{나} = {st ok, n, at, code, exp} + passes/{코드}/u = 나 + ua · 이미 쓴 코드(u 있음)는 못 씀 · exp ≤ 지금 + d일(+2분)
//   본인 = 롤 계정 로그인으로 「대기(wait)」 신청만 새로 씀 · 거절(no)이 아니면 자기 칸 지우기(신청 취소·내 정보 지우기) · 읽기 = 본인·운영자 · 승인·거절·메모 = 운영자
const MOK = `(root.child('today/c/' + $cid + '/gate/on').val() !== true || (root.child('today/c/' + $cid + '/members/' + auth.uid + '/st').val() === 'ok' && (!root.child('today/c/' + $cid + '/members/' + auth.uid + '/exp').exists() || root.child('today/c/' + $cid + '/members/' + auth.uid + '/exp').val() > now)))`;
C.roomList.$rid['.write'] = `(${C.roomList.$rid['.write']}) && (${CADMIN} || !newData.exists() || data.exists() || ${MOK})`;
C.rooms.$rid.uids.$uid['.write'] = `(${C.rooms.$rid.uids.$uid['.write']}) && (!newData.exists() || ${MOK})`;
C.gate = { '.read': AUTH, '.write': CADMIN, '.validate': "newData.hasChildren(['on'])", on: { '.validate': 'newData.isBoolean()' }, at: { '.validate': 'newData.isNumber()' }, by: { '.validate': 'newData.isString() && newData.val().length <= 40' }, $other: { '.validate': false } };
const RIOT_ME = 'auth != null && auth.token.riot === true && auth.uid === $uid';
const PASS = `root.child('today/c/' + $cid + '/passes/' + newData.child('code').val())`;
const SELF_WAIT = `(!data.exists() && newData.child('st').val() === 'wait' && !newData.child('by').exists() && !newData.child('ra').exists() && !newData.child('memo').exists() && !newData.child('code').exists() && !newData.child('exp').exists())`;
const SELF_DEL = `(!newData.exists() && data.child('st').val() !== 'no')`;
const SELF_CODE = `(data.child('st').val() !== 'no' && newData.child('st').val() === 'ok' && newData.child('code').isString() && ${PASS}.child('d').exists() && !${PASS}.child('u').exists() && newData.parent().parent().child('passes/' + newData.child('code').val() + '/u').val() === auth.uid && !newData.child('by').exists() && !newData.child('ra').exists() && !newData.child('memo').exists() && (${PASS}.child('d').val() === 0 ? !newData.child('exp').exists() : (newData.child('exp').isNumber() && newData.child('exp').val() <= now + ${PASS}.child('d').val() * 86400000 + 120000)))`;
C.members = { $uid: {
  '.read': 'auth != null && auth.uid === $uid',
  '.write': `${CADMIN} || (${RIOT_ME} && (${SELF_WAIT} || ${SELF_DEL} || ${SELF_CODE}))`,
  '.validate': "newData.hasChildren(['st', 'at'])",
  st: { '.validate': "newData.val() === 'wait' || newData.val() === 'ok' || newData.val() === 'no'" },
  n: { '.validate': 'newData.isString() && newData.val().length <= 40' },
  at: { '.validate': 'newData.isNumber() && newData.val() <= now + 60000' },
  by: { '.validate': 'newData.isString() && newData.val().length <= 40' },
  ra: { '.validate': 'newData.isNumber()' },
  memo: { '.validate': 'newData.isString() && newData.val().length <= 60' },
  code: { '.validate': 'newData.isString() && newData.val().length <= 12' },
  exp: { '.validate': 'newData.isNumber()' },
  $other: { '.validate': false } } };
const USE = "auth != null && auth.token.riot === true && !data.exists() && root.child('today/c/' + $cid + '/passes/' + $code + '/d').exists() && !root.child('today/c/' + $cid + '/passes/' + $code + '/u').exists()";
C.passes = { $code: {
  '.read': AUTH, '.write': CADMIN,
  '.validate': "$code.matches(/^[A-Z0-9]{8}$/) && newData.hasChildren(['d', 'at'])",
  d: { '.validate': 'newData.isNumber() && newData.val() >= 0 && newData.val() <= 365' },
  at: { '.validate': 'newData.isNumber()' },
  by: { '.validate': 'newData.isString() && newData.val().length <= 40' },
  memo: { '.validate': 'newData.isString() && newData.val().length <= 40' },
  u: { '.write': `${USE} && newData.val() === auth.uid && newData.parent().parent().parent().child('members/' + auth.uid + '/code').val() === $code`, '.validate': 'newData.isString() && newData.val().length <= 100' },
  ua: { '.write': `${USE} && newData.parent().child('u').val() === auth.uid`, '.validate': 'newData.isNumber() && newData.val() <= now + 60000' },
  $other: { '.validate': false } } };
// 🖧 v0.1.308 서버 페이지 글(docs/server.html · /s/{서버}) — page = {tag ≤60, intro ≤600, links/{0~2} = {t 이름 1~16, u https 주소 ≤300}, at, by}
//   읽기 = 로그인한 누구나(게스트·웹 익명 포함) · 쓰기 = 그 서버 운영자
C.page = { '.read': AUTH, '.write': CADMIN, '.validate': "newData.hasChildren(['at'])",
  tag: { '.validate': 'newData.isString() && newData.val().length <= 60' }, intro: { '.validate': 'newData.isString() && newData.val().length <= 600' },
  at: { '.validate': 'newData.isNumber()' }, by: { '.validate': 'newData.isString() && newData.val().length <= 40' },
  links: { $i: { '.validate': "$i.matches(/^[0-2]$/) && newData.hasChildren(['t', 'u'])", t: { '.validate': 'newData.isString() && newData.val().length >= 1 && newData.val().length <= 16' },
    u: { '.validate': "newData.isString() && newData.val().length <= 300 && newData.val().matches(/^https:\\/\\/[^ ]+$/)" }, $other: { '.validate': false } } },
  $other: { '.validate': false } };
t.c = { $cid: C };
t.communities = { $cid: { '.read': AUTH, '.write': OWNER, '.validate': `$cid.matches(${ID_RE}) && newData.hasChildren(['name']) && newData.child('name').isString() && newData.child('name').val().length >= 1 && newData.child('name').val().length <= 20` } };
// 🎟️ v0.1.300 today/passIdx/{입장 코드} = 서버 이름표 — 앱이 입장 코드 하나로 그 서버를 찾음(초대 코드 없이) · 기본 서버에만 의미(전용 서버 운영진도 기본 서버 구글 로그인으로 씀)
//   읽기 = 그 코드를 아는 사람만(목록 못 읽음) · 새로 쓰기만(있는 서버 이름표 · 덮어쓰기 못 함 = 남의 코드를 다른 서버로 못 돌림) · 지우기 = 주인 운영자
t.passIdx = { $code: { '.read': AUTH, '.write': `auth != null && ((!data.exists() && newData.isString() && newData.val().matches(${ID_RE}) && root.child('today/communities/' + newData.val() + '/name').exists()) || (!newData.exists() && ${OWNER.replace('auth != null && ', '')}))`, '.validate': "$code.matches(/^[A-Z0-9]{8}$/) && newData.isString()" } };
t.communityCodes = { $code: { '.read': AUTH, '.write': OWNER, '.validate': `$code.matches(${CODE_RE}) && newData.isString() && newData.val().matches(${ID_RE})` } };
process.stdout.write(JSON.stringify(src, null, 2) + '\n');
