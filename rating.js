// ── 🏅 전적 기반 점수(v0.1.111 · 사장님: 솔로 랭크 티어 + 칼바람 점수 + 아수라장 점수 — 한 사람당 3개 · v0.1.114부터 아수라장 내전·아수라장 일반 2개) ─────────────
// 각자 앱이 자기 롤 클라이언트(LCU)에서 조용히 읽음(화면·마우스 안 건드림) → today/ratings/{puuid}에 요약만 올림 → 프로필에서 누구 것이든 봄
//  · 솔로 랭크 = 공식 티어 그대로(/lol-ranked/v1/current-ranked-stats · 솔로 없으면 자유 랭크)
//  · 칼바람(큐 450)·아수라장(큐 2400 · 모드 KIWI) = 최근 전적(/lol-match-history/v1/products/lol/current-summoner/matches)에서 각 40판까지
//    판마다 상세(/lol-match-history/v1/games/{id} · 10명)로 팀 안 딜 순위·킬 관여·KDA → 경기력 · 상세는 userData에 보관(한 번만 받음)
//  · 점수 0~100 = 승률(판 수 적으면 50% 쪽으로 당김) 55% + 경기력 45% · 최근 판일수록 무게(0.96^n) · 5판 안 되면 「배치 중 n/5」
//  · 등급 = S+ S A+ A B+ B C+ C D(공식 랭크와 헷갈리지 않게 글자 등급 · 「MMR」이라 부르지 않음 — 라이엇 정책)
//  ⚠️ 실기(2026-11-04 집 PC): 롤 전적 목록은 begIndex/endIndex를 **무시하고 늘 최근 20판**만 줌(current-summoner·puuid 주소 둘 다 · 0~199도 20판)
//    → 첫 쪽에서 새 판이 없으면 그만 읽음 + 받은 판 요약을 이 PC에 **모아 둠**(큐마다 최근 40판 · 예전엔 이번 목록에 없는 판을 지워 20판을 못 넘었음)
//  ⚙️ v0.1.114(사장님): **아수라장 일반**(매칭 큐 2400)과 **아수라장 내전**(사용자 설정 게임 · 실측 큐 3270 · gameType CUSTOM_GAME · 모드 KIWI)을 따로 ·
//    솔로 랭크·칼바람은 뺌(안 읽고 안 올림 · 서버 규칙은 옛 앱 때문에 그 칸들을 그대로 허용) → 🏆 2026-12-02 솔로 랭크는 다시 올림(대회 점수용 · 최고 티어 ht·hd 더함 · 화면엔 안 띄움)
//    → v0.1.115: 내전은 롤 전적이 아니라 우리 서버 경기 기록으로(아래 inhouseScore · 프로필에서 계산) · 롤 전적에선 아수라장 일반만 모음(내전 판별은 일반에서 빼려고만)
//  🗓️ 2026-11-06(사장님: 20판밖에 안 들어감 → 투데이 내전으로 한 판은 전부 · 아수라장 **큰 업데이트마다 기준점**이 바뀌니 그때부터 계속 누적)
//    → SEASON(아래) 시작 뒤 판만 · 판 수 상한 없음(예전 40판) · 아수라장 일반 = 롤 전적(이 PC에 계속 모아 둠) + 투데이 내전이 서버에 기록한 「같이 한 일반 판」(main이 extra로 넘김)
//    ⚠️ 다음 큰 업데이트(시즌) 때 SEASON만 바꾸면 모두 그 날부터 새로 쌓임(잔바리 패치 = 증강 몇 개·수치 조정은 안 바꿈)
const fs = require('fs'), path = require('path');
const SEASON = { name: '시즌 3', patch: '26.21', since: Date.parse('2026-10-21T00:00:00+09:00') };   // 아수라장 시즌 3 = 패치 26.21(2026-10-21 · 증강 35개 추가·14개 삭제) · 26.22는 증강 2개 추가 = 잔바리
const Q = { mayhem: 1 };   // 모아 두는 큐(이름만 · 판별은 queueOf)
const MAX_GAMES = 2000, MIN_GAMES = 5, PAGE = 20, MAX_PAGES = 10;   // MAX_GAMES = 이 PC 보관 파일 안전 상한(시즌 안 판은 사실상 전부)
const GRADES = [[75, 'S+'], [70, 'S'], [65, 'A+'], [60, 'A'], [55, 'B+'], [50, 'B'], [45, 'C+'], [40, 'C'], [-1, 'D']];
const gradeOf = s => GRADES.find(([min]) => s >= min)[1];
// v0.1.113: 화면은 글자 등급 대신 롤 티어 이름(사장님: 롤 티어표처럼) — 8점마다 한 티어 · 2점마다 한 단계(4 → 1) · 마스터부터 단계 없음
//   ⚠️ sidepanel.js `scoreTier`와 같은 표(렌더러는 이 파일을 못 불러서 두 군데 · 바꾸면 둘 다)
const SCORE_TIERS = [[90, 'CHALLENGER'], [84, 'GRANDMASTER'], [78, 'MASTER'], [70, 'DIAMOND'], [62, 'EMERALD'], [54, 'PLATINUM'], [46, 'GOLD'], [38, 'SILVER'], [30, 'BRONZE']];   // v0.1.200(사장님: 아이언은 없애도 됨) — 가장 낮은 티어 = 브론즈(30점 아래는 전부 브론즈 4)
function tierOf(s) {
  const f = SCORE_TIERS.findIndex(([lo]) => s >= lo), i = f < 0 ? SCORE_TIERS.length - 1 : f, [lo, tier] = SCORE_TIERS[i];
  return { tier, div: ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(tier) ? null : Math.max(1, 4 - Math.max(0, Math.floor((s - lo) / 2))), rank: SCORE_TIERS.length - 1 - i };   // rank = 브론즈 0 ~ 챌린저 8
}
const r3 = v => Math.round(v * 1000) / 1000;

function queueOf(g) {   // 이 판이 아수라장 내전(custom)/아수라장 일반(mayhem)인지 — 내전을 먼저(같은 KIWI 모드라서)
  const q = g.queueId == null ? null : Number(g.queueId);
  if (q === 3270 || (g.gameType === 'CUSTOM_GAME' && g.gameMode === 'KIWI')) return 'custom';
  if (q === 2400 || (q == null && g.gameMode === 'KIWI')) return 'mayhem';
  return null;
}
// 상세(10명) → 나 한 사람 요약 { q, t, win, k, d, a, dr(팀 안 딜 순위 0~1 · 1 = 1등), kp(킬 관여), sec }
function compactGame(g, puuid) {
  const q = queueOf(g); if (!q || !Array.isArray(g.participants)) return null;
  const who = {}; for (const pi of g.participantIdentities || []) who[pi.participantId] = (pi.player || {}).puuid;
  const me = g.participants.find(p => who[p.participantId] === puuid); if (!me) return null;
  const team = g.participants.filter(p => p.teamId === me.teamId), s = me.stats || {};
  const dmg = p => (p.stats && p.stats.totalDamageDealtToChampions) || 0;
  const above = team.filter(p => dmg(p) > dmg(me)).length, tie = team.filter(p => p !== me && dmg(p) === dmg(me)).length;   // 딜 같은 팀원은 반씩
  const teamKills = team.reduce((x, p) => x + ((p.stats && p.stats.kills) || 0), 0);
  return { q, t: g.gameCreation || 0, win: !!s.win, k: s.kills || 0, d: s.deaths || 0, a: s.assists || 0,
    dr: team.length > 1 ? r3(1 - (above + tie / 2) / (team.length - 1)) : 0.5, kp: teamKills ? r3(Math.min(1, ((s.kills || 0) + (s.assists || 0)) / teamKills)) : 0, sec: g.gameDuration || 0 };
}
// 한 큐 점수 — games = 최신순 요약
function scoreQueue(games) {
  const n = games.length;
  if (!n) return null;
  const wins = games.filter(g => g.win).length;
  if (n < MIN_GAMES) return { pl: n, n, w: wins };   // 배치 중
  let sw = 0, sWin = 0, sPerf = 0, k = 0, d = 0, a = 0;
  games.forEach((g, i) => {
    const w = Math.pow(0.96, i), kda = (g.k + g.a) / Math.max(1, g.d);
    sw += w; sWin += w * (g.win ? 1 : 0);
    sPerf += w * (0.4 * g.dr + 0.3 * g.kp + 0.3 * (kda / (kda + 3)));
    k += g.k; d += g.d; a += g.a;
  });
  const bayes = (sWin + 3 * 0.5) / (sw + 3), perf = sPerf / sw;
  const s = Math.round(100 * (0.55 * bayes + 0.45 * perf));
  return { s, gr: gradeOf(s), n, w: wins, wr: r3(wins / n), kda: Math.round((k + a) / Math.max(1, d) * 100) / 100 };
}
// 🏆 2026-12-02(사장님: 대회 2단계 · 최고 티어도) — 최고 = 솔로·자유의 이번 시즌 최고·지난 시즌 최고 중 가장 높은 것 → soloOf 결과에 ht·hd(지금보다 높을 때만)
const RK_T = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'], RK_D = { IV: 0, III: 1, II: 2, I: 3 };
const rkVal = (t, d) => { const i = RK_T.indexOf(String(t || '').toUpperCase()); return i < 0 ? -1 : i * 4 + (i >= 7 ? 3 : (RK_D[String(d || '').toUpperCase()] || 0)); };
function highOf(rk) {
  if (!rk) return null; const list = Array.isArray(rk.queues) ? rk.queues : Object.values(rk.queueMap || {}); let hi = null;
  for (const x of list) { if (!x || !['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'].includes(x.queueType)) continue;
    for (const [tk, dk] of [['highestTier', 'highestDivision'], ['previousSeasonHighestTier', 'previousSeasonHighestDivision']]) { const v = rkVal(x[tk], x[dk]); if (v >= 0 && (!hi || v > hi.v)) hi = { v, t: String(x[tk]).toUpperCase().slice(0, 20), d: x[dk] && x[dk] !== 'NA' && v < 28 ? String(x[dk]).slice(0, 4) : null }; } }
  return hi;
}
function rankOf(rk) {   // (v0.1.338 옛 모양 · 솔로·자유를 섞은 한 칸) — 지금은 rankQueues를 씀 · 시험용으로 남김
  const cur = soloOf(rk), hi = highOf(rk), out = cur ? Object.assign({}, cur) : {};
  if (hi && hi.v > (cur ? rkVal(cur.tier, cur.div) : -1)) { out.ht = hi.t; if (hi.d) out.hd = hi.d; }
  return Object.keys(out).length ? out : null;
}
// 🏆 v0.1.339(사장님: 솔로·자유 구분 · 티어 없으면 언랭) — 큐마다 {tier(없으면 'UNRANKED'), div, lp, w, l, ht·hd(이번 시즌 최고), pt·pd(지난 시즌 최고)}
//   ⚠️ 응답 맨 위 highestPreviousSeasonEndTier·highestCurrentSeasonReachedTierSR은 안 씀 — 롤토체스(TFT) 티어가 섞여 있음(2026-12-02 친구 40명 실측: 협곡 랭크 없는 5명의 값이 전부 TFT)
const RK_Q = { solo: 'RANKED_SOLO_5x5', flex: 'RANKED_FLEX_SR' };
function rankQueues(rk) {   // → {solo, flex} · 응답을 못 읽으면 null(언랭과 구분)
  if (!rk || typeof rk !== 'object' || !(rk.queueMap || Array.isArray(rk.queues))) return null;
  const list = Array.isArray(rk.queues) ? rk.queues : [], out = {};
  const tv = (t, d) => { const v = rkVal(t, d); return v < 0 ? null : { t: String(t).toUpperCase().slice(0, 20), d: d && d !== 'NA' && v < 28 ? String(d).toUpperCase().slice(0, 4) : null }; };
  for (const [k, qt] of Object.entries(RK_Q)) {
    const x = (rk.queueMap && rk.queueMap[qt]) || list.find(v => v && v.queueType === qt) || {};
    const cur = tv(x.tier, x.division), hi = tv(x.highestTier, x.highestDivision), pv = tv(x.previousSeasonHighestTier, x.previousSeasonHighestDivision);
    const o = cur ? { tier: cur.t, lp: Number(x.leaguePoints) || 0, w: Number(x.wins) || 0, l: Number(x.losses) || 0 } : { tier: 'UNRANKED' };
    if (cur && cur.d) o.div = cur.d;
    if (hi) { o.ht = hi.t; if (hi.d) o.hd = hi.d; }
    if (pv) { o.pt = pv.t; if (pv.d) o.pd = pv.d; }
    out[k] = o;
  }
  return out;
}
function soloOf(rk) {   // 공식 랭크 → {tier, div, lp, w, l, q}(솔로 우선 · 없으면 자유)
  if (!rk) return null;
  const list = Array.isArray(rk.queues) ? rk.queues : Object.values(rk.queueMap || {});
  for (const qt of ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR']) {
    const x = list.find(v => v && v.queueType === qt) || (rk.queueMap && rk.queueMap[qt]);
    if (x && x.tier && x.tier !== 'NONE' && x.tier !== 'UNRANKED') return { tier: String(x.tier).slice(0, 20), div: x.division && x.division !== 'NA' ? String(x.division).slice(0, 4) : null, lp: Number(x.leaguePoints) || 0, w: Number(x.wins) || 0, l: Number(x.losses) || 0, q: qt === 'RANKED_SOLO_5x5' ? 'solo' : 'flex' };
  }
  return null;
}

// 🏠 v0.1.115: 아수라장 **내전** 점수 = 우리 서버 경기 기록(today/days/*/matches · 이 앱으로 진행·기록한 판만 · 처음 기록부터 전부)
//   (사장님: 했던 기록은 모두 적용 · 내전은 이 앱을 통해 진행한 것만) — 롤 전적의 사용자 설정 게임(큐 3270)은 이제 안 셈(앱 밖 커스텀까지 섞이고 최근 20판뿐이라)
//   아수라장 판 = 그 판 선수 중 누구든 증강이 있음(칼바람 내전이 생기면 빠짐) · 한 판 요약은 롤 전적과 같은 모양 → scoreQueue 그대로(최근 판일수록 크게)
//   records = [{ ts, stats(10명), me(이 사람 stats 한 줄), win }] 시간순 아무거나
//   v2026-11-06: 시즌(SEASON) 시작 뒤 판만
function statGame(r) {   // 서버 기록 한 판(10명 stats · 투데이 내전 형식) → 요약(롤 전적 요약과 같은 모양) · 아수라장(누구든 증강 있음)이 아니거나 시즌 전이면 null
  const all = Array.isArray(r.stats) ? r.stats : [], me = r.me;
  if (!me || (r.ts || 0) < SEASON.since || !all.some(p => Array.isArray(p.augments) && p.augments.length)) return null;
  const team = all.filter(p => p.teamId === me.teamId), dmg = p => p.damage || 0;
  const above = team.filter(p => dmg(p) > dmg(me)).length, tie = team.filter(p => p !== me && dmg(p) === dmg(me)).length;
  const teamKills = team.reduce((x, p) => x + (p.kills || 0), 0);
  return { t: r.ts || 0, win: !!r.win, k: me.kills || 0, d: me.deaths || 0, a: me.assists || 0,
    dr: team.length > 1 ? r3(1 - (above + tie / 2) / (team.length - 1)) : 0.5, kp: teamKills ? r3(Math.min(1, ((me.kills || 0) + (me.assists || 0)) / teamKills)) : 0 };
}
function inhouseScore(records, game) {
  if (game === 'sr') return null;   // 🗺️ 협곡 내전 = srLadder(모든 사람 판을 시간순으로 같이 계산 · main srLadderOf)
  const games = (records || []).map(statGame).filter(Boolean);
  return scoreQueue(games.sort((x, y) => y.t - x.t));
}

// ── 🗺️ 협곡 내전 등급(v0.1.317 → v0.1.318 「승리 기여 중심」 · 사장님: 팀 게임이라 결국 승률 · 지표는 승패의 크기만 조절 · 주/부 포지션 2개) ─────────────
//   세는 판 = 투데이 내전으로 기록된 협곡 내전(경기 기록 game 'sr') 전부(아수라장 시즌과 무관) · 5분 미만 판(리메이크·튕김)은 안 셈
//   판을 시간순으로 돌며 모든 사람 점수를 함께 움직임(시작 50점):
//     ① 기대 승률 E = 1 / (1 + 10^((상대 팀 평균 − 우리 팀 평균) / 40))  · 팀 평균 = 그 판 직전 각자 전체 점수(기록 없는 사람 50)
//        → 10점 차이 ≈ 64% · 공식 랭크는 안 씀(라이엇 「공식 랭크 대체·MMR 계산기 금지」 · 화면에 Elo·MMR이라고 안 부름)
//     ② 변화량 = K × (결과 − E) × 경기력 배수 · K = 4(처음 10판 = 8) → 반반 판에서 이기면 +2 · 지면 −2(처음 10판 ±4)
//        K는 가짜 10명 × 60판 × 20번 시뮬레이션으로 고름: K 3~8 모두 실력 맞히기 상관 0.92~0.93으로 같고 20~60판 사이 등급 바뀐 횟수 K 8 = 5.1번 · K 4 = 2.4번
//        경기력 배수 = 이기면 1 + a · 지면 1 − a · a = (경기력 − 0.5) × 1.25를 ±0.25로 자름 → 0.75~1.25배 · **이기면 늘 오르고 지면 늘 내려감**
//     ③ 경기력(0~1) = 같은 판 상대 팀 같은 포지션(맞라이너)과 지표마다 「내 몫」 나 ÷ (나 + 상대)(둘 다 없으면 0.5) · 포지션별 무게 SR_W
//        라인전 = 10·15분 CS·15분 레벨 몫(게임 중 수집 l10·l15) · 오브젝트 = 드래곤·전령·유충·바론 관여 + 포탑·억제기 관여(obj·tw)
//        생존 = KDA 몫 반 + 죽어 있던 시간이 상대보다 짧은 몫 반(dead 없으면 KDA만) · 맞라이너를 못 찾으면 역할 무관(팀 안 딜·받아낸 피해·지원 중 가장 잘한 순위)
//   포지션 점수 = 그 포지션으로 한 판만 따로 같은 방식 · 그 포지션 첫 판 직전 전체 점수에서 출발(배치 2배 없음) · 점수는 0~100 안 · 주 = 가장 많이 한 포지션 · 부 = 두 번째(각 3판 이상)
//   화면 등급 = 주 포지션 점수(없으면 전체) · 등급 경계 여유 1점(오를 땐 경계 +1, 내릴 땐 경계 −1을 넘어야 바뀜) · 5판부터
//   전체 점수(s) = 팀 밸런스·기대 승률용(화면엔 등급만)
const SR_POS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const SR_W = {   // 각 포지션 합 = 1 · CS가 라이너 중심 · 골드는 CS·라인전에 들어 있어 따로 안 셈
  TOP:     { cs: 0.2, lane: 0.15, dmg: 0.15, tank: 0.15, obj: 0.1, kp: 0.1, kda: 0.15 },
  JUNGLE:  { cs: 0.1, lane: 0.1, dmg: 0.1, tank: 0.05, obj: 0.25, vision: 0.1, kp: 0.2, kda: 0.1 },
  MIDDLE:  { cs: 0.2, lane: 0.15, dmg: 0.2, obj: 0.05, vision: 0.05, kp: 0.15, kda: 0.2 },
  BOTTOM:  { cs: 0.25, lane: 0.15, dmg: 0.2, obj: 0.05, kp: 0.15, kda: 0.2 },
  UTILITY: { lane: 0.1, obj: 0.1, vision: 0.3, sup: 0.2, kp: 0.15, kda: 0.15 },
};
const SR_K = 4, SR_D = 40, SR_PLACE = 10, SR_POS_PLACE = 5, SR_MIN_SEC = 300, SR_HYST = 1, SR_POS_MIN = 3;
const SUPPORT_ITEMS = new Set([3865, 3866, 3867, 3869, 3870, 3871, 3876, 3877]);   // 세계 지도집 계열(서포터 퀘스트 아이템)
const SMITE = 11;
function srPositions(team) {   // team = 한 팀 선수 줄 → Map(줄 → 포지션)
  const out = new Map(), used = new Set();
  const cnt = {}; for (const p of team) if (SR_POS.includes(p.pos)) cnt[p.pos] = (cnt[p.pos] || 0) + 1;
  for (const p of team) if (SR_POS.includes(p.pos) && cnt[p.pos] === 1) { out.set(p, p.pos); used.add(p.pos); }
  const rest = () => team.filter(p => !out.has(p));
  if (!used.has('JUNGLE')) { const j = rest().filter(p => (p.sp || []).includes(SMITE)); if (j.length === 1) { out.set(j[0], 'JUNGLE'); used.add('JUNGLE'); } }
  if (!used.has('UTILITY')) { const u = rest().filter(p => (p.items || []).some(i => SUPPORT_ITEMS.has(Number(i)))); if (u.length === 1) { out.set(u[0], 'UTILITY'); used.add('UTILITY'); } }
  { const left = SR_POS.filter(x => !used.has(x)), r = rest(); if (left.length === 1 && r.length === 1) { out.set(r[0], left[0]); used.add(left[0]); } }   // 🗺️ v0.1.325 남은 포지션 하나 + 모르는 사람 하나 = 그 사람(사장님 그웬 판: 롤 전적이 그웬을 정글로 = 정글 둘 → 그웬 탑)
  return out;
}
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
const share = (a, b) => { a = num(a); b = num(b); if (a == null || b == null) return 0.5; return a + b > 0 ? a / (a + b) : 0.5; };
const avg = l => { const v = l.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0.5; };
const kdaN = p => { const k = ((p.kills || 0) + (p.assists || 0)) / Math.max(1, p.deaths || 0); return k / (k + 3); };
const tankOf = p => (p.taken || 0) + (p.mitig || 0), supOf = p => (p.healMates || 0) + (p.shieldMates || 0);
const at = (p, k, i) => (Array.isArray(p[k]) ? num(p[k][i]) : null);
// 한 판 한 사람 경기력 → { perf(0~1), pos, lane(맞라인 비교였나), v(지표별 몫 · 근거 표시용) }
function srPerf(all, me) {
  const team = all.filter(p => p.teamId === me.teamId), foe = all.filter(p => p.teamId !== me.teamId);
  const teamKills = team.reduce((x, p) => x + (p.kills || 0), 0);
  const kp = teamKills ? Math.min(1, ((me.kills || 0) + (me.assists || 0)) / teamKills) : 0;
  const myPos = srPositions(team).get(me) || '', fp = srPositions(foe);
  const opp = myPos ? foe.find(p => fp.get(p) === myPos) : null;
  if (!opp) {   // 역할 무관(포지션을 모를 때)
    const rank = f => { const above = team.filter(p => f(p) > f(me)).length, tie = team.filter(p => p !== me && f(p) === f(me)).length; return team.length > 1 ? 1 - (above + tie / 2) / (team.length - 1) : 0.5; };
    const contrib = Math.max(rank(p => p.damage || 0), rank(tankOf), rank(p => supOf(p) + 100 * (p.cc || 0)));
    return { perf: r3(0.35 * contrib + 0.3 * kp + 0.35 * kdaN(me)), pos: myPos, lane: false, v: { contrib: r3(contrib), kp: r3(kp), kda: r3(kdaN(me)) } };
  }
  const kdaShare = share(kdaN(me), kdaN(opp)), deadShare = me.dead != null && opp.dead != null ? share(opp.dead, me.dead) : null;
  const v = {
    cs: share(me.cs, opp.cs), dmg: share(me.damage, opp.damage), tank: share(tankOf(me), tankOf(opp)),
    lane: avg([at(me, 'l10', 0) != null ? share(at(me, 'l10', 0), at(opp, 'l10', 0)) : null, at(me, 'l15', 0) != null ? share(at(me, 'l15', 0), at(opp, 'l15', 0)) : null, at(me, 'l15', 1) != null ? share(at(me, 'l15', 1), at(opp, 'l15', 1)) : null]),
    obj: avg([me.obj != null || opp.obj != null ? share(me.obj || 0, opp.obj || 0) : null, me.tw != null || opp.tw != null ? share(me.tw || 0, opp.tw || 0) : null]),
    vision: share(me.vision, opp.vision), sup: (share(supOf(me), supOf(opp)) + share(me.cc, opp.cc)) / 2,
    kp, kda: deadShare == null ? kdaShare : (kdaShare + deadShare) / 2,
  };
  const W = SR_W[myPos];
  return { perf: r3(Object.entries(W).reduce((x, [k, w]) => x + w * v[k], 0)), pos: myPos, lane: true, v: Object.fromEntries(Object.keys(W).map(k => [k, r3(v[k])])) };
}
const SR_TIERS = [[90, 'CHALLENGER'], [84, 'GRANDMASTER'], [78, 'MASTER'], [70, 'DIAMOND'], [62, 'EMERALD'], [54, 'PLATINUM'], [46, 'GOLD'], [38, 'SILVER'], [-1e9, 'BRONZE']];
function hystTier(prev, s) {   // 등급 경계 여유(SR_HYST) — prev = 지금까지 등급
  const idx = t => SR_TIERS.findIndex(x => x[1] === t), raw = SR_TIERS.find(([lo]) => s >= lo)[1];
  if (!prev || raw === prev) return raw;
  const ri = idx(raw), pi = idx(prev);
  if (ri < pi) return s >= SR_TIERS[ri][0] + SR_HYST ? raw : prev;   // 오름(앞쪽 = 높은 등급)
  return s < SR_TIERS[pi][0] - SR_HYST ? raw : prev;                 // 내림
}
// games = [{ ts, sec(게임 시간), winner 'teamA'|'teamB', teamA: [{ key, row }], teamB: [...] }] (row = 그 사람 선수 줄 · all = 판 전체 선수 줄)
// → Map(key → { s(전체 · 밸런스용), n, w, wr, kda, pos(주), pos2(부), posS{포지션: {s, n, w, tier}}, tier(화면), ds(화면 점수), lane, last(마지막 판 근거) } | { pl, n, w })
function srLadder(games) {
  const P = new Map();
  const get = k => { if (!P.has(k)) P.set(k, { s: 50, n: 0, w: 0, k: 0, d: 0, a: 0, lane: 0, pos: {}, tier: null, last: null }); return P.get(k); };
  const list = (games || []).filter(g => g && (g.teamA || []).length && (g.teamB || []).length && !(g.sec && g.sec < SR_MIN_SEC)).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  for (const g of list) {
    const avgS = t => g[t].reduce((x, m) => x + get(m.key).s, 0) / g[t].length;
    const aA = avgS('teamA'), aB = avgS('teamB'), eA = 1 / (1 + Math.pow(10, (aB - aA) / SR_D));
    const moves = [];
    for (const t of ['teamA', 'teamB']) for (const m of g[t]) {
      const win = g.winner === t, E = t === 'teamA' ? eA : 1 - eA;
      const pf = m.row && Array.isArray(g.all) ? srPerf(g.all, m.row) : { perf: 0.5, pos: '', lane: false, v: null };
      const a = Math.max(-0.25, Math.min(0.25, (pf.perf - 0.5) * 1.25)), mult = win ? 1 + a : 1 - a;
      moves.push({ m, win, E, pf, mult });
    }
    for (const x of moves) {   // 같은 판 안에서는 직전 점수로 다 같이 계산한 뒤 한꺼번에 움직임
      const p = get(x.m.key), K = SR_K * (p.n < SR_PLACE ? 2 : 1), d = K * ((x.win ? 1 : 0) - x.E) * x.mult;
      p.s = Math.max(0, Math.min(100, p.s + d)); p.n++; if (x.win) p.w++;   // 0~100 안으로(오래 지거나 이겨도 등급표 밖으로 안 나감)
      const r = x.m.row || {}; p.k += r.kills || 0; p.d += r.deaths || 0; p.a += r.assists || 0; if (x.pf.lane) p.lane++;
      if (x.pf.pos) { const q = p.pos[x.pf.pos] = p.pos[x.pf.pos] || { s: p.s - d, n: 0, w: 0, tier: null }; const Kp = SR_K; /* 포지션 점수 = 그 포지션을 처음 한 때의 전체 점수에서 출발(배치 2배 없음 · 판 수가 적어도 안 튐) */ q.s = Math.max(0, Math.min(100, q.s + Kp * ((x.win ? 1 : 0) - x.E) * x.mult)); q.n++; if (x.win) q.w++; if (q.n >= SR_PLACE / 2) q.tier = hystTier(q.tier, q.s); }
      if (p.n >= MIN_GAMES) p.tier = hystTier(p.tier, p.s);
      p.last = { ts: g.ts, win: x.win, E: r3(x.E), perf: x.pf.perf, mult: r3(x.mult), delta: Math.round(d * 10) / 10, pos: x.pf.pos || null, v: x.pf.v };
    }
  }
  const out = new Map();
  for (const [k, p] of P) {
    const pos = Object.entries(p.pos).filter(([, q]) => q.n >= SR_POS_MIN).sort((a, b) => b[1].n - a[1].n || b[1].s - a[1].s);
    const main = pos[0], sub = pos[1];
    if (p.n < MIN_GAMES) { out.set(k, { pl: p.n, n: p.n, w: p.w, pos: main ? main[0] : null, last: p.last }); continue; }
    const posS = Object.fromEntries(Object.entries(p.pos).map(([q, x]) => [q, { s: Math.round(x.s), n: x.n, w: x.w, tier: x.tier || null }]));
    const dsrc = main && main[1].tier ? main[1] : p;
    out.set(k, { s: Math.round(p.s * 10) / 10, n: p.n, w: p.w, wr: r3(p.w / p.n), kda: Math.round((p.k + p.a) / Math.max(1, p.d) * 100) / 100, lane: p.lane,
      pos: main ? main[0] : null, pos2: sub ? sub[0] : null, posS, tier: dsrc.tier || p.tier, ds: Math.round(dsrc.s), last: p.last, gr: gradeOf(Math.round(p.s)) });
  }
  return out;
}
// 🎮 투데이 내전이 기록한 「같이 한 일반 판」(today/days/*/normals) 중 이 사람 아수라장 일반 판 → [{id, …요약}] (collect의 extra)
function normalGames(normals, puuid) {
  const out = [];
  for (const g of normals || []) {
    if (!g || !(Number(g.queueId) === 2400 || g.gameMode === 'KIWI')) continue;
    const me = (g.stats || []).find(p => p && p.puuid === puuid); if (!me) continue;
    const c = statGame({ ts: g.ts, stats: g.stats, me, win: me.isWin != null ? !!me.isWin : (Number(g.side) === Number(me.teamId) ? !!g.win : !g.win) });
    if (c) out.push(Object.assign({ id: String(g.gameId), q: 'mayhem' }, c));
  }
  return out;
}

module.exports = makeRating;
makeRating.tierOf = tierOf;
makeRating.inhouseScore = inhouseScore;
makeRating.srLadder = srLadder;
makeRating.srTier = hystTier;
makeRating.normalGames = normalGames;
// v0.1.175: 서버 「같이 한 일반 판」만으로 매긴 아수라장 일반 점수(앱을 안 켠 친구용 · 한 판 기록에 10명이 다 있음)
makeRating.serverMayhem = (normals, puuid) => scoreQueue(normalGames(normals, puuid).sort((x, y) => y.t - x.t));
makeRating.SEASON = SEASON;
// 🔎 v0.1.364 모스트 3(사장님: 협곡 내전 밴픽 때 상대 팀 정보 = 모스트 챔피언 3 · 현티어 · 지난 시즌 최고)
//   r = 최근 전적 목록(롤이 주는 ~100판)의 솔로·자유 랭크(420·440) 챔피언 판 수 「64:5 86:3 99:2」 · n = 그 랭크 판 수 · m = 숙련도 점수 위 3 「67 22 99」(랭크 판이 없을 때 대신)
//   ⚖️ 둘 다 롤 클라이언트 프로필에서 누구나 볼 수 있는 정보(게임 중 정보 아님)
function mostOf(list, mastery) {
  const cnt = {}; let n = 0;
  for (const g of list || []) {
    const q = Number(g && g.queueId); if (q !== 420 && q !== 440) continue;
    const p = g.participants && g.participants[0], c = p && Number(p.championId); if (!(c > 0)) continue;
    cnt[c] = (cnt[c] || 0) + 1; n++;
  }
  const r = Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map(([c, k]) => `${c}:${Math.min(999, k)}`).join(' ');
  const m = (Array.isArray(mastery) ? mastery : []).filter(x => x && Number(x.championId) > 0).sort((a, b) => (b.championPoints || 0) - (a.championPoints || 0)).slice(0, 3).map(x => String(Number(x.championId))).join(' ');
  if (!r && !m) return null;
  const out = { n: Math.min(999, n) }; if (r) out.r = r; if (m) out.m = m;
  return out;
}
makeRating.mostOf = mostOf;
function makeRating(d) {   // d = { lcuGet(path) → data|null, userData, log }
  const cacheFile = path.join(d.userData, 'rating-games.json');
  let cache = {}; try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) || {}; } catch (_) {}
  async function collect(puuid, extra) {   // extra = normalGames(서버 「같이 한 일반 판」) — 롤 전적과 같은 판(gameId)이면 롤 전적 쪽을 씀
    const list = [], ids = new Set();
    for (let p = 0; p < MAX_PAGES; p++) {   // 최근 전적 목록(한 번에 20판씩 — 실제로는 롤이 늘 같은 최근 20판을 줌)
      const r = await d.lcuGet(`/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=${p * PAGE}&endIndex=${(p + 1) * PAGE}`).catch(() => null);
      const games = (r && r.games && r.games.games) || [];
      let fresh = 0; for (const g of games) if (g && !ids.has(g.gameId)) { ids.add(g.gameId); list.push(g); fresh++; }
      if (games.length < PAGE || !fresh) break;   // 새 판이 없으면 그만(같은 20판 반복)
    }
    const seen = new Set(), want = { mayhem: [] };
    for (const g of list.sort((x, y) => (y.gameCreation || 0) - (x.gameCreation || 0))) {
      const q = queueOf(g); if (!want[q] || seen.has(g.gameId) || (g.gameCreation || 0) < SEASON.since) continue;   // 내전(custom)은 안 모음 · 시즌 전 판은 안 셈
      seen.add(g.gameId); want[q].push(g.gameId);
    }
    let fetched = 0;
    for (const id of want.mayhem) {   // 상세 = 처음 한 번만(판 기록은 안 바뀜)
      if (cache[id] && cache[id].p === puuid) continue;
      const g = await d.lcuGet(`/lol-match-history/v1/games/${id}`).catch(() => null);
      const c = g && compactGame(g, puuid);
      if (c) { cache[id] = Object.assign({ p: puuid }, c); fetched++; }
    }
    // 모아 둔 판 = 이번에 받은 판 + 예전에 받아 둔 판(롤이 최근 20판만 줘서 지난 판은 여기 모아 둔 게 유일한 기록) · 시즌 전 판은 지움(상한 = 안전용 MAX_GAMES)
    const pool = q => Object.entries(cache).filter(([, c]) => c && c.p === puuid && c.q === q).sort((x, y) => y[1].t - x[1].t);
    for (const q of Object.keys(Q)) for (const [id, c] of pool(q)) if (c.t < SEASON.since) delete cache[id];
    for (const q of Object.keys(Q)) for (const [id] of pool(q).slice(MAX_GAMES)) delete cache[id];
    for (const [id, c] of Object.entries(cache)) if (c && c.p === puuid && !Q[c.q]) delete cache[id];   // 예전 칼바람(aram) 요약 등 이제 안 쓰는 큐
    try { fs.writeFileSync(cacheFile, JSON.stringify(cache)); } catch (_) {}
    // + 서버 「같이 한 일반 판」(롤 전적에 없는 판만 · 다른 PC에서 했거나 앱이 롤 전적을 못 읽었던 판)
    const lcu = pool('mayhem'), have = new Set(lcu.map(([id]) => String(id)));
    const add = (extra || []).filter(c => c && c.q === 'mayhem' && !have.has(String(c.id)) && c.t >= SEASON.since);
    const games = [...lcu.map(([, c]) => c), ...add].sort((x, y) => y.t - x.t);
    const out = { at: Date.now(), v: 3, mayhem: scoreQueue(games), src: { list: list.length, mayhem: games.length } };
    // 🏆 2026-12-02 공식 랭크 다시 올림(대회 점수 · 운영 보드가 참가자 티어를 자동으로 채움 · 프로필·화면엔 안 띄움) — v0.1.114에 뺐던 것
    try { const q = rankQueues(await d.lcuGet('/lol-ranked/v1/current-ranked-stats').catch(() => null)); if (q) { out.solo = q.solo; out.flex = q.flex; } } catch (_) {}   // 🏆 v0.1.339 큐별 · 없으면 UNRANKED
    try { const m = mostOf(list, await d.lcuGet('/lol-champion-mastery/v1/local-player/champion-mastery').catch(() => null)); if (m) out.most = m; } catch (_) {}   // 🔎 v0.1.364 상대 팀 정보(협곡 내전 밴픽) = 랭크 모스트 3 · 없으면 숙련도 3
    const lab = x => x ? (x.gr ? `${x.s}점(${x.n}판)` : '배치 ' + x.pl) : '-';
    d.log(`🏅 점수(아수라장 ${SEASON.name} · ${SEASON.patch}~) — 전적 목록 ${list.length}판(이번에 아수라장 일반 ${want.mayhem.length} · 새로 받은 상세 ${fetched}) · 모아 둔 롤 전적 ${lcu.length} + 투데이 내전 기록 ${add.length} · 아수라장 일반 ${lab(out.mayhem)}`);
    return out;
  }
  return { collect, _compactGame: compactGame, _scoreQueue: scoreQueue, _soloOf: soloOf, _rankOf: rankOf, _rankQueues: rankQueues, _gradeOf: gradeOf };
}
