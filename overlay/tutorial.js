// 📘 사용법 튜토리얼(v0.1.83) — 화면 곳곳에 줄줄이 붙어 있던 설명 글(사장님: 디자인을 해침)을 처음 설치했을 때 한 번 보는 것으로 모음
//   처음 켜면(설정 tutorialSeen 없음) 왼쪽 창에 자동으로 · 다 보거나 「그만 보기」 = 다시 안 뜸 · ⚙ 설정 「사용법 다시 보기」(main 'tutorial')로 다시
// 🧭 v0.1.228 **따라 하기**(사장님: 글 카드를 하나씩 읽는 건 튜토리얼 같지 않고 힘듦 → 그 버튼을 보여 주면서 설명하거나 직접 눌러 보는 형태 · 실제로 작동하는 게 아니라 예시로 보여 주는 화면)
//   = 왼쪽 창에 **예시 화면**(가짜 방·가짜 사람)을 실제 화면 그리는 코드 그대로 띄우고, 지금 설명하는 버튼만 밝게 남긴 채(둘레는 어둡게) 그 옆에 한두 줄 · 「눌러 보세요」 단계는 그 버튼을 누르면 다음 장면으로
//   순서(GUIDE 8단계 + 끝 카드): 방 목록 「들어가기」 → 내 자리 → (방장이라면) 롤 로비 만들기 → 방식 버튼 → 방식 고르는 창 → 팀 짜기 → 팀 화면 → 투표 → 끝(자세한 사용법 보기 / 시작하기)
//   ⚠️ 예시 화면 동안: 서버·롤에 아무것도 안 보냄 — 창 안의 클릭·키는 맨 앞에서 가로채 실제 버튼 동작을 막음(통과 = 튜토리얼 말풍선 · 창 ✕/–) · overlay.js `render()`는 `tnDemo.on`이면 실제 상태로 다시 안 그림
//     끝나면 실제 상태(판·대기실·방 목록)를 main에서 다시 받아 그림 · 실제로 팀이 짜이거나 게임이 시작되면 스스로 끝남 · 판이 진행 중일 때 「사용법 다시 보기」 = 예시 대신 글 카드(MORE)
//   자세한 사용법(MORE 7쪽) = 예전 글 카드 그대로(v0.1.227 · 끝 카드와 ⚙ 설정에서) · tnTutorial(단계, 'more'|undefined) · 디스코드 안내만 못 본 예전 사용자 = MORE의 디스코드 쪽
(function () {
  const api = window.api || {};
  const $ = c => document.querySelector(c);

  // ── 자세한 사용법(글 카드) ─────────────────────────────────────────────
  const MORE = [
    { en: 'ROOM', t: '방과 대기실', l: [
      '이번 판을 쉬려면 내 자리의 <b>관전</b> · 방을 나가려면 <b>방 이름 ▾</b> → 방에서 나가기',
      '채팅 = 아래 「한마디」 칸에 쓰고 Enter · 이모티콘은 <b>내 자리에서</b> 뜹니다',
      '<b>Alt + 끌기 = 핑</b> — 준비 완료·가자!·잠깐만 같은 8방향 · 찍은 곳에 뜹니다(같은 핑은 6초에 3번까지)',
      '방장 넘겨주기·신고 = <b>방 이름 ▾</b>를 눌러 여는 방 메뉴',
      '같은 PC에서 다른 사람이 롤에 로그인하면 그 사람으로 바뀝니다'] },
    { en: 'HOST', t: '방장', l: [
      '방장은 한 명 — <b>팀 짜기 · 경기 기록 · 투표 마감</b>을 맡습니다',
      '방 이름 ▾ 메뉴에서 방장을 넘겨주거나 그만둡니다',
      '방장이 방을 나가거나 응답이 없으면 방에 남은 사람이 <b>자동으로 이어받습니다</b>'] },
    { en: 'MODE', t: '이번 판 · 내전 / 일반', l: [
      '방장은 맨 아래 <b>⚔ 방식 ▾</b>에서 방식을 고릅니다',
      '<b>내전</b> 우리끼리 1팀 vs 2팀 — <b>랜덤</b> 무작위 · <b>밸런스</b> 아수라장 티어 점수로 비슷하게 · <b>드래프트</b> 팀장 둘이 번갈아(30초 지나면 무작위) · <b>직접</b> 방장이 1팀·2팀에',
      '팀이 정해지면 들어가 있는 롤 로비에서 그 판 다리만 바꿉니다 · <b>게임</b>에서 <b>소환사의 협곡</b>을 고르면 협곡 내전(챔피언 = 밴픽·블라인드)',
      '<b>일반</b> 같은 팀으로 아수라장·칼바람 나락·자유 랭크 — 아래 버튼으로 <b>롤 파티 만들고 초대 → 큐 시작</b>(롤 파티는 5명까지)',
      '홀수거나 11명 이상이면 남는 사람은 관전입니다'] },
    { en: 'AFTER THE GAME', t: '게임이 끝나면', l: [
      '결과가 <b>자동으로 기록</b>되고 MVP·매너왕 투표가 열립니다',
      '자동 기록이 안 되면 방장이 오른쪽 창 「홈」에서 이긴 팀을 누릅니다',
      '팀을 다시 짜려면 「팀 취소하고 대기실로」',
      '기록은 홈페이지 시즌 LP·골드와 <b>따로</b> 쌓입니다'] },
    { en: 'PLAY OF THE GAME', t: '팟지(하이라이트)', l: [
      '판이 끝나면 <b>방장 PC</b>가 리플레이로 최고 장면을 찍어 모두에게 보여 줍니다',
      '방장도 그 판에 <b>직접 참가</b>해야 찍힙니다(관전한 판은 리플레이가 없습니다)',
      '찍는 1분쯤 리플레이가 돕니다(소리는 끕니다) — 그동안은 큐를 잡지 마세요',
      '일반판은 앱 켠 사람 <b>2명 이상</b>이 같은 팀이면 기록·하이라이트'] },
    { en: 'DISCORD', t: '디스코드 연동', dc: true, act: '⚙ 디스코드 설정 열기', l: [
      'PC <b>디스코드 앱</b>을 켜 두면 프로필에 「투데이 내전 · 대기실 · 6명」처럼 <b>지금 상태</b>가 뜹니다',
      '방장이 ⚙ 설정 → 디스코드 → <b>「서버 연결」</b>로 봇을 서버에 넣고 <b>초대 링크</b>를 넣어 두면 서버에 없는 친구에게 「들어가기」가 뜹니다',
      '팀이 정해질 때 음성 채널 <b>「1팀」「2팀」으로 자동 이동</b> · 게임이 끝나면 원래 채널로',
      '대기실 자리의 헤드셋 표시 = 디스코드 켠 사람 · 웹 브라우저 디스코드는 안 됩니다'] },
    { en: 'SETTINGS', t: '단축키·설정', l: [
      '창 머리 <b>›</b> = 롤 클라이언트 옆 손잡이로 접기 · 손잡이를 누르면 다시 펼침(<b>Shift+F7</b>도 됨)',
      '⚙ 설정 — 디스코드 · 소리 · 롤 화면 핑',
      '이 사용법은 ⚙ 설정 → <b>「사용법 다시 보기」</b>'] },
  ];
  // 🏆 2026-12-07 큐 서버(커뮤니티 서버 · 대회 전용) 사용법(사장님: 사용법이 투데이 내전에 맞춰져 있음 → 큐 서버 전용으로) — 방 만들기·방장 조작 대신 대회 흐름
  //   QM = 큐 서버(⚙ settings.locked = community 있음 · 또는 방 목록에 대회 안내 tn) · 처음 = settings.tutorialQ 없으면 한 번(투데이 내전 사용법을 이미 본 사람도)
  const QMORE = [
    { en: 'TOURNAMENT', t: '큐 서버 = 대회 진행', l: [
      '방을 만들거나 고르지 않습니다 — 운영진이 <b>내 경기 방</b>을 열면 앱이 <b>자동으로</b> 들어갑니다',
      '경기 시간에는 <b>롤 클라이언트와 앱을 켜 두세요</b>(롤에 로그인돼 있어야 들어갑니다)',
      '대진표·결과 = 방 목록 대회 카드의 <b>「대진표 보기」</b>(대회 페이지)',
      '참가 명단에 없으면 자동으로 들어가지 않습니다 — 운영진에게 알려 주세요',
      '경기 방을 직접 나가면 10분 동안은 자동으로 다시 들어가지 않습니다'] },
    { en: 'PLAYER', t: '기록 공개 · 내 포지션', l: [
      '<b>「내전 기록 공개」</b>에 동의해야 대회 팀에 들어갈 수 있습니다',
      '동의하면 <b>주·부 포지션</b>을 고릅니다 — 팀 라인과 롤 로비 라인에 씁니다',
      '바꾸기 = ⚙ 설정 → 계정 <b>「내 포지션」</b>'] },
    { en: 'MATCH ROOM', t: '경기 방', l: [
      '자리와 팀은 운영진이 등록한 <b>팀 명단대로</b> · 탑·정글·미드·원딜·서폿 줄에 앉습니다',
      '방장 = 1팀 팀장 · 자리 옮기기·내보내기는 없습니다(운영진이 운영 보드에서)',
      '두 팀이 다 모이면 <b>30초 뒤</b> 진영 줄다리기 → 이긴 팀장이 블루·레드를 고름(20초 안 고르면 블루)',
      '그다음 <b>롤 로비 만들기 · 초대 수락 · 자리 · 라인</b>은 앱이 자동(큐 서버는 끌 수 없습니다)',
      '방장이 롤에서 <b>「게임 시작」</b>을 누릅니다'] },
    { en: 'CHAMP SELECT', t: '밴픽', l: [
      '피어리스 경기면 롤 클라이언트 <b>위 가로줄</b>에 앞 판에서 쓴 챔피언이 뜹니다',
      '막힌 챔피언을 올리면 <b>BLOCKED</b> · 실수로 확정했으면 롤 「종료」를 눌러 밴픽을 다시 합니다(위반은 기록에 남습니다)',
      '오른쪽 창 <b>「상대」</b> 탭 = 상대 팀 포지션·티어·많이 한 챔피언(기록 공개에 동의한 사람만)'] },
    { en: 'DISCORD', t: '디스코드 대강당', dc: true, l: [
      'PC <b>디스코드 앱</b>을 켜 두세요(웹 브라우저 디스코드는 안 됩니다)',
      '경기 방의 <b>「참가하기」</b> = 대회 디스코드 <b>대강당</b> 음성 채널',
      '팀이 정해지면 우리 팀 음성 채널로 <b>자동으로</b> 옮겨지고, 게임이 끝나면 대강당으로 돌아갑니다'] },
    { en: 'AFTER THE GAME', t: '게임이 끝나면', l: [
      '결과가 <b>자동으로</b> 대진표에 기록되고 MVP·매너왕 투표가 열립니다',
      '자동 기록이 안 되면 방장이 이긴 팀을 고르고, 그래도 안 되면 운영진이 정합니다',
      '명장면 후보가 여럿이면 <b>투표</b>로 그 판 팟지를 고릅니다',
      '다음 판도 같은 방에서 이어집니다 · 경기 중인 방은 <b>「관전」</b>으로 볼 수 있습니다(게임 시작 2~3분 뒤부터)'] },
    { en: 'SETTINGS', t: '공지·단축키', l: [
      '운영진 공지 = 롤 클라이언트 <b>위 가로줄</b>(전체 글은 왼쪽 창 NOTICE)',
      '<b>Alt + 끌기 = 핑</b> · 창 머리 <b>›</b> = 옆 손잡이로 접기(<b>Shift+F7</b>도 됨)',
      '이 사용법은 ⚙ 설정 → <b>「사용법 다시 보기」</b>'] },
  ];
  let QM = false, QH = false;   // 지금 보여 주는 사용법이 큐 서버용인지(열 때 정함) · QH = 처음 받은 설정의 locked
  const isQ = () => { try { return !!(QH || (typeof _set !== 'undefined' && _set && _set.locked) || (typeof roomData !== 'undefined' && roomData && roomData.tn)); } catch (_) { return false; } };
  let box = null, mi = 0, mView = 'more';   // 글 카드: mView = 'more'(자세한 사용법 mi쪽) | 'end'(따라 하기 끝 카드)
  function card() {
    if (!box) { box = document.createElement('div'); box.className = 'tut'; document.body.appendChild(box); }
    box.style.display = '';
    const q = c => box.querySelector(c);
    if (mView === 'end') {
      box.innerHTML = `<div class="tut-card">
        <div class="tut-hd"><span class="tut-en lb-sec-en">TUTORIAL</span></div>
        <b class="tut-t">여기까지입니다</b>
        <ul class="tut-l">${QM ? '<li>판이 끝나면 그 판 명장면(<b>팟지</b>)을 모두에게 보여 줍니다</li><li>운영진 공지는 롤 클라이언트 <b>위 가로줄</b>에 뜹니다</li><li>다시 보려면 ⚙ 설정 → <b>「사용법 다시 보기」</b></li>' : '<li>판이 끝나면 방장 PC가 그 판 최고 장면(<b>팟지</b>)을 찍어 모두에게 보여 줍니다</li><li>창 머리 <b>›</b> = 옆 손잡이로 접기 · 누르면 다시 펼침</li><li>다시 보려면 ⚙ 설정 → <b>「사용법 다시 보기」</b></li>'}</ul>
        <button class="tut-more">자세한 사용법 보기</button>
        <div class="tut-btns"><button class="tut-prev tut-again">처음부터 다시</button><button class="tut-next ui-btn-gold">시작하기</button></div>
      </div>`;
      q('.tut-more').onclick = () => { mView = 'more'; mi = 0; card(); };
      q('.tut-again').onclick = () => { hideCard(); start(0); };
      q('.tut-next').onclick = done;
      return;
    }
    const MM = QM ? QMORE : MORE, s = MM[mi], last = mi === MM.length - 1;
    box.innerHTML = `<div class="tut-card">
      <div class="tut-hd"><span class="tut-en lb-sec-en">${s.en}</span><span class="tut-no num">${mi + 1}/${MM.length}</span></div>
      <b class="tut-t">${s.t}</b>
      <ul class="tut-l">${s.l.map(x => `<li>${x}</li>`).join('')}</ul>
      ${s.act ? `<button class="tut-act">${s.act}</button>` : ''}
      <div class="tut-dots">${MM.map((_, k) => `<i class="${k === mi ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tut-btns">${last ? '' : '<button class="tut-skip">닫기</button>'}${mi ? '<button class="tut-prev">이전</button>' : ''}<button class="tut-next ui-btn-gold">${last ? '닫기' : '다음'}</button></div>
    </div>`;
    if (q('.tut-skip')) q('.tut-skip').onclick = done;
    if (q('.tut-act')) q('.tut-act').onclick = () => { done(); setTimeout(() => { if (window.tnSettingsOpen) window.tnSettingsOpen('dc'); }, 50); };   // 🎧 설정의 디스코드 칸으로
    if (q('.tut-prev')) q('.tut-prev').onclick = () => { mi--; card(); };
    q('.tut-next').onclick = () => { if (last) done(); else { mi++; card(); } };
  }
  function hideCard() { if (box) box.style.display = 'none'; }
  function seen() { try { api.setSetting('tutorialSeen', true); api.setSetting('tutorialDc', true); if (QM) api.setSetting('tutorialQ', true); } catch (_) {} }   // 🏆 큐 서버용을 봤으면 tutorialQ도
  function done() { hideCard(); seen(); try { if (api.tutorialDone) api.tutorialDone(); } catch (_) {} }

  // ── 따라 하기(예시 화면) ───────────────────────────────────────────────
  const NM = ['칼바람장인', '포로간식', '눈덩이명중', '우물다이브', '다리위의왕'];   // 예시 사람(가짜)
  const ROOM = { id: 'tn-tut', name: '오늘 내전', priv: false };
  let ME = '나';   // 예시 화면 속 내 이름 = 롤 로그인한 이름(없으면 「나」)
  const mems = hostMe => {
    const a = NM.map((name, k) => ({ key: 'tut' + k, name, tag: 'KR1', icon: null, ver: '1', online: true, host: !hostMe && k === 0, me: false, dc: false, st: 'in' }));
    a.splice(2, 0, { key: 'tutme', name: ME, tag: '', icon: null, ver: '1', online: true, host: !!hostMe, me: true, dc: false, st: 'in' });
    return a;
  };
  const LOL_OFF = { inCustom: false, phase: 'None', invite: null, party: null, ids: null, invs: null, nq: 2400 };
  const LOL_IN = () => ({ inCustom: true, phase: 'Lobby', invite: null, party: null, ids: mems(true).map(m => m.key), invs: {}, nq: 2400 });
  const lob = (hostMe, lol) => ({ members: mems(hostMe), sides: {}, mode: 'random', captains: { teamA: null, teamB: null }, dcGuild: 'g', dcInv: true, dcJoin: null, hostName: hostMe ? ME : NM[0], hostStale: null, isHost: !!hostMe, latest: '1', room: ROOM, lol });
  const IN_ROOM = { rooms: [], room: ROOM, ready: true, slow: false, full: null };
  const sess = phase => ({ phase, mode: 'random', teamA: [NM[0], ME, NM[3]], teamB: [NM[1], NM[2], NM[4]], spectators: [], teamsFormedAt: 1, votes: {}, game: phase === 'vote' ? { id: 'tn-tut', winner: 'teamA' } : null });
  const STAT = [[NM[0], 22, '애쉬', 9, 4, 14, 31200], ['', 99, '럭스', 7, 5, 18, 28400], [NM[3], 86, '가렌', 5, 6, 11, 17900], [NM[1], 222, '징크스', 11, 6, 9, 33100], [NM[2], 81, '이즈리얼', 6, 7, 12, 25600], [NM[4], 37, '소나', 2, 8, 19, 12300]];
  const today = () => ({ ok: true, standings: [], matches: [{ gameId: 'tn-tut', ids: {}, stats: STAT.map(s => ({ summonerName: s[0] || ME, championId: s[1], championName: s[2], kills: s[3], deaths: s[4], assists: s[5], damage: s[6], augments: [] })) }] });
  // 단계: st() = 예시 화면 상태 · q = 밝게 남길 곳 · hit = 그곳을 눌러서 넘어가는 단계(「눌러 보세요」) · t/d/sub = 말풍선
  const GUIDE = [
    { st: () => ({ rooms: { rooms: [{ id: ROOM.id, name: ROOM.name, host: NM[0], members: NM.slice(0, 3), n: 3, priv: false, mine: false }], room: null, ready: true, slow: false, full: null } }),
      q: '#rm-list .rm-join', hit: true, t: '방에 들어가기', d: '친구가 만든 방이 여기에 뜹니다. <b>들어가기</b>를 눌러 보세요.', sub: '방이 없으면 위의 「＋ 방 만들기」 · 만든 사람이 방장입니다' },
    { st: () => ({ rooms: IN_ROOM, lobby: lob(false, null) }),
      q: '#lb-seats .seat.me', t: '자리에 앉았습니다', d: '방에 들어오면 바로 자리에 앉습니다. 게임은 <b>방장</b>이 시작하니 기다리면 됩니다.', sub: '이번 판을 쉬려면 내 자리의 「관전」' },
    { st: () => ({ rooms: IN_ROOM, lobby: lob(true, LOL_OFF), host: true }),
      q: '#lb-start', hit: true, t: '내가 방장이라면 — 롤 로비 만들기', d: '이 버튼을 누르면 방 사람 모두에게 롤 초대가 가고, 친구 앱이 <b>자동으로 수락</b>합니다. 눌러 보세요.' },
    { st: () => ({ rooms: IN_ROOM, lobby: lob(true, LOL_IN()), host: true }),
      q: '#lb-mchip', hit: true, t: '팀 짜는 방식', d: '모두 롤 로비에 들어왔습니다. 방식은 여기서 고릅니다. 눌러 보세요.' },
    { st: () => ({ rooms: IN_ROOM, lobby: lob(true, LOL_IN()), host: true, mpop: true }),
      q: '#lb-mpop', t: '랜덤 · 밸런스 · 드래프트 · 직접', d: '고른 방식이 무엇인지는 맨 아래 한 줄에 나옵니다.', sub: '「게임」 = 아수라장 / 소환사의 협곡 · 「일반」 = 같은 팀으로 아수라장·칼바람 나락·자유 랭크를 돌릴 때' },
    { st: () => ({ rooms: IN_ROOM, lobby: lob(true, LOL_IN()), host: true }),
      q: '#lb-start', hit: true, t: '팀 짜기', d: '다 모이면 같은 버튼이 <b>팀 짜기</b>로 바뀌어 있습니다. 눌러 보세요.' },
    { st: () => ({ rooms: IN_ROOM, lobby: lob(true, LOL_IN()), host: true, session: sess('teams') }),
      q: '#tv-band', t: '팀이 정해졌습니다', d: '롤 로비의 자리도 이 팀대로 자동으로 옮겨집니다. 방장이 롤에서 게임을 시작하면 됩니다.' },
    { st: c => ({ rooms: IN_ROOM, lobby: lob(true, LOL_IN()), host: true, session: sess('vote'), mvp: c.mvp ? NM[1] : null }),
      q: '#vt-body .vt-cand.mvp', hit: true, onHit: c => { c.mvp = true; }, t: '게임이 끝나면 투표', d: '결과는 자동으로 기록됩니다. <b>MVP</b>와 <b>매너왕</b>을 한 명씩 고릅니다. 한 명을 눌러 보세요.' },
  ];
  // 🏆 큐 서버 따라 하기 = 대회 경기 방 예시(실제 화면 그리는 코드 그대로 · 대회 줄·안내창 tm-pop도 실제 것)
  const QT = { tn: '겨울 멸망전(예시)', rn: '4강 1경기', a: '불꽃', b: '번개' };
  const QB = ['번개돌이', '눈사람', '협곡산책', '포탑지기', '바론사냥'];
  const QP = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  let QMY = 'BOTTOM';   // 예시 속 내 라인 = 내가 고른 주 포지션(없으면 원딜)
  const QROOM = { id: 'tm_tut', name: `${QT.rn} · ${QT.a} vs ${QT.b}`, priv: false };
  let QCOMM = null;   // 방 목록 머리 서버 이름(실제 값 그대로)
  const qTn = () => ({ ready: true, list: [{ id: 'tut', name: QT.tn, st: 'live', team: QT.a }] });
  const qRooms = inRoom => ({ rooms: [], room: inRoom ? QROOM : null, ready: true, slow: false, full: null, tn: qTn(), comm: QCOMM });
  function qLob(o) {   // o = {miss: 안 온 상대 수, ready, side}
    o = o || {};
    const lanesA = [QMY, ...QP.filter(p => p !== QMY)], A = [ME, ...NM.slice(0, 4)];   // 내 팀(불꽃) · 팀장 = NM[0](방장)
    const nB = 5 - (o.miss || 0), members = [], sides = {}, tnRoster = {}, tnPos = {};
    A.forEach((name, k) => { const key = k ? 'qa' + k : 'tutme'; members.push({ key, name, tag: 'KR1', icon: null, ver: '1', online: true, host: k === 1, me: !k, dc: true, st: 'in' }); sides[name] = 'teamA'; tnRoster[key] = 'teamA'; tnPos[key] = lanesA[k]; });
    QB.slice(0, nB).forEach((name, k) => { const key = 'qb' + k; members.push({ key, name, tag: 'KR1', icon: null, ver: '1', online: true, host: false, me: false, dc: true, st: 'in' }); sides[name] = 'teamB'; tnRoster[key] = 'teamB'; tnPos[key] = QP[k]; });
    const tm = { ready: o.ready ? { until: Date.now() + 27000 } : null, hold: false, a: { name: QT.a, have: 5, need: 5, miss: [] }, b: { name: QT.b, have: nB, need: 5, miss: QB.slice(nB) }, side: o.side || null };
    return { members, sides, mode: 'manual', captains: {}, game: 'sr', dcGuild: 'g', dcInv: true, dcJoin: { kind: 'voice', gid: '1', ch: '2', name: (QCOMM && QCOMM.name) || '큐', hall: true, cat: QT.tn },
      hostName: NM[0], hostStale: null, isHost: false, latest: '1', room: QROOM, lol: LOL_OFF, tm, tnRoster, tnPos,
      series: { bo: 3, a: QT.a, b: QT.b, tid: 'tut', mid: 'r1m0', ta: 'ta', tb: 'tb', tn: QT.tn, rn: QT.rn } };
  }
  const qSess = phase => ({ phase, mode: 'manual', teamA: [NM[0], ME, ...NM.slice(1, 4)], teamB: QB.slice(), spectators: [], teamsFormedAt: 1, votes: {}, game: null });   // 5:5
  const qSide = () => ({ at: Date.now() - 8000, until: Date.now() + 18000, k: 'tutme', w: 1, ta: QT.a, tb: QT.b, a: ME, b: QB[0], pick: null });
  const QGUIDE = [
    { st: () => ({ rooms: qRooms(false) }),
      q: '#rm-list .rm-tn', t: '큐 서버는 대회로 진행됩니다', d: '방을 만들거나 고를 필요가 없습니다. 운영진이 내 경기 방을 열면 앱이 <b>자동으로</b> 들어갑니다.', sub: '「대진표 보기」 = 대회 페이지 · 경기 시간에는 롤 클라이언트와 앱을 켜 두세요' },
    { st: () => ({ rooms: qRooms(true), lobby: qLob({ miss: 1 }) }),
      q: '#lb-vs', t: '경기 방에 들어왔습니다', d: '위 카드가 지금 경기입니다. 몇 판 몇 선승인지, <b>아직 안 온 선수</b>가 누구인지 보입니다.', sub: '경기 방을 직접 나가면 10분 동안은 자동으로 다시 들어가지 않습니다' },
    { st: () => ({ rooms: qRooms(true), lobby: qLob({ miss: 1 }) }),
      q: '#lb-seats .seat.me', t: '내 자리 = 내 라인', d: '운영진이 등록한 <b>팀 명단대로</b> 탑·정글·미드·원딜·서폿 줄에 앉습니다. 라인은 팀에 정해진 라인, 없으면 <b>내가 고른 주 포지션</b>입니다.', sub: '포지션 바꾸기 = ⚙ 설정 → 계정 「내 포지션」 · 방장 = 1팀 팀장' },
    { st: () => ({ rooms: qRooms(true), lobby: qLob({ miss: 1 }) }),
      q: '.lb-stat-dc', t: '디스코드 대강당', d: '대회 디스코드 <b>대강당</b>에 들어와 있으면, 팀이 정해질 때 우리 팀 음성 채널로 <b>자동으로</b> 옮겨집니다.', sub: 'PC 디스코드 앱을 켜 두세요(웹 브라우저 디스코드는 안 됩니다) · 게임이 끝나면 대강당으로 돌아갑니다' },
    { st: () => ({ rooms: qRooms(true), lobby: qLob({ ready: true }) }),
      q: '#tm-pop .tp', t: '모두 모이면 30초 뒤 시작', d: '두 팀 선수가 다 들어오면 카운트다운이 시작되고, 끝나면 <b>진영 줄다리기</b>로 블루·레드를 정합니다.', sub: '운영진이 멈춰 두면 「⏸ 멈춤」이 뜹니다' },
    { st: () => ({ rooms: qRooms(true), lobby: qLob({ side: qSide() }) }),
      q: '#tm-pop .tp', hit: true, t: '줄다리기에서 이긴 팀장이라면', d: '<b>블루</b>(선픽) 또는 <b>레드</b>(마지막 픽)를 고릅니다. 눌러 보세요.', sub: '20초 안에 안 고르면 블루로 정해집니다' },
    { st: () => ({ rooms: qRooms(true), lobby: qLob({}), session: qSess('teams') }),
      q: '#tv-band', t: '롤 로비는 자동입니다', d: '진영이 정해지면 앱이 롤 로비를 만들고 <b>초대 수락·자리·라인</b>까지 맞춥니다. 방장(1팀 팀장)이 롤에서 「게임 시작」을 누릅니다.', sub: '밴픽 때 롤 클라이언트 위 가로줄 = 피어리스로 막힌 챔피언 · 오른쪽 창 「상대」 탭 = 상대 팀 정보' },
    { st: c => ({ rooms: qRooms(true), lobby: qLob({}), session: sess('vote'), mvp: c.mvp ? NM[1] : null }),
      q: '#vt-body .vt-cand.mvp', hit: true, onHit: c => { c.mvp = true; }, t: '게임이 끝나면 투표', d: '결과는 대진표에 <b>자동으로</b> 기록됩니다. <b>MVP</b>와 <b>매너왕</b>을 한 명씩 고릅니다. 한 명을 눌러 보세요.' },
  ];
  let G = GUIDE;   // 지금 따라 하기(투데이 내전 = G · 큐 서버 = QGUIDE)
  const D = window.tnDemo = { on: false, rendering: false, blocked };   // overlay.js render()가 봄
  let gi = 0, layer = null, hole = null, tip = null, ctx = {}, keep = null, pokeAt = 0, holdT = null;
  const busy = () => { try { const s = sessionData, ph = s && s.phase; return !!(inGame || (roster || []).length || recData || ph === 'draft' || ph === 'teams' || ph === 'vote' || (ph === 'result' && !resultSeen())); } catch (_) { return true; } };   // 실제 판이 진행 중 = 예시 화면을 띄우지 않음
  function apply(v) {   // 예시 상태를 넣고 실제 화면 그리는 코드로 그림
    D.rendering = true;
    try {
      myName = ME; myIsHost = !!v.host; roomData = v.rooms || IN_ROOM; lobbyData = v.lobby || null; sessionData = v.session || null;
      _today = today(); _todayAt = Date.now(); _gamePlayed = false; _mpop = !!v.mpop;
      render();
      if (v.session && v.session.phase === 'vote') { _pendMvp = v.mvp || null; _pendManner = null; renderVote(); }
    } catch (e) { console.error('tutorial', e); }
    D.rendering = false;
  }
  function blocked() {   // 예시 화면 동안 실제 상태가 바뀜(overlay.js render가 막고 알려 줌) → 실제로 팀이 짜이거나 게임이 시작됐으면 예시를 끝냄
    if (!D.on) return;
    if (inGame || (roster || []).length) { stop(); return; }
    if (Date.now() - pokeAt < 1500) return;
    pokeAt = Date.now();
    api.getPlayers().then(d => { const ph = d && d.session && d.session.phase; if (D.on && (ph === 'draft' || ph === 'teams' || ph === 'vote')) stop(); }).catch(() => {});
  }
  async function restore() {   // 실제 상태를 다시 받아 그림
    const [p, l, r] = await Promise.all([api.getPlayers().catch(() => null), api.getLobby().catch(() => null), api.getRooms().catch(() => null)]);
    _today = null; _todayAt = 0; _mpop = false; _pendMvp = _pendManner = null; if (keep) _gamePlayed = keep.gamePlayed;
    lobbyData = l || null; myIsHost = !!(l && l.isHost);
    if (r) applyRooms(r); else roomData = null;
    applySession({ session: p ? p.session : null, myName: p ? (p.myName || '') : '', isHost: p ? p.isHost : false });
  }
  const EVS = ['click', 'dblclick', 'auxclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'keydown', 'keyup', 'keypress', 'wheel'];
  function guard(e) {   // 창 안의 클릭·키를 맨 앞에서 가로챔 — 실제 버튼 동작(서버·롤로 보내는 것)이 실행되지 않게
    if (!D.on) return;
    const t = e.target, inside = c => !!(t && t.closest && t.closest(c));
    if (inside('.tg-tip') || inside('#close, #ov-min')) return;   // 말풍선 버튼 · 창 닫기/내리기는 그대로
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'keydown') {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') go(gi + 1);
      else if (e.key === 'ArrowLeft') go(gi - 1);
      return;
    }
    if (e.type !== 'click') return;
    const S = G[gi], el = S && S.q && $(S.q);
    if (el && (el === t || el.contains(t))) {
      if (holdT) return;
      if (S.onHit) { S.onHit(ctx); apply(S.st(ctx)); place(); holdT = setTimeout(() => { holdT = null; go(gi + 1); }, 750); }   // 누른 결과(고른 표시)를 잠깐 보여 주고 다음으로
      else go(gi + 1);
    }
    else if (tip) { tip.classList.remove('nudge'); void tip.offsetWidth; tip.classList.add('nudge'); }   // 다른 곳을 누름 → 말풍선 테두리가 한 번 밝아짐
  }
  function place() {   // 밝게 남길 곳 둘레에 구멍 + 그 위나 아래에 말풍선
    if (!D.on || !layer) return;
    const S = G[gi], el = S.q && $(S.q), W = innerWidth, H = innerHeight;
    const tw = Math.min(340, W - 20); tip.style.width = tw + 'px';
    if (!el || !el.getClientRects().length) {   // 못 찾음 = 가운데 말풍선만
      hole.style.display = 'none'; layer.classList.add('nohole');
      tip.style.left = Math.round((W - tw) / 2) + 'px'; tip.style.top = Math.round((H - tip.offsetHeight) / 2) + 'px'; tip.dataset.side = '';
      return;
    }
    try { el.scrollIntoView({ block: 'nearest' }); } catch (_) {}
    const r = el.getBoundingClientRect(), pad = 5;
    const x = Math.max(3, r.left - pad), y = Math.max(3, r.top - pad), w = Math.min(W - 3, r.right + pad) - x, h = Math.min(H - 3, r.bottom + pad) - y;
    layer.classList.remove('nohole'); hole.style.display = '';
    Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    hole.classList.toggle('hit', !!S.hit);
    const th = tip.offsetHeight, gap = 14, gapUp = S.hit ? 28 : 14;   // 위에 놓을 땐 구멍 위 「눌러 보세요」 표를 안 가리게 더 띄움
    const below = y + h + gap + th <= H - 8, above = y - gapUp - th >= 8;
    const top = below ? y + h + gap : above ? y - gapUp - th : (H - (y + h) >= y ? H - th - 8 : 8);
    const left = Math.max(10, Math.min(W - tw - 10, Math.round(x + w / 2 - tw / 2)));
    tip.style.top = Math.round(top) + 'px'; tip.style.left = left + 'px';
    tip.dataset.side = below ? 'up' : above ? 'down' : '';
    tip.style.setProperty('--ax', Math.max(18, Math.min(tw - 18, Math.round(x + w / 2 - left))) + 'px');
  }
  function show() {
    const S = G[gi];
    try { if (myName && myName !== ME) ME = myName; } catch (_) {}   // 예시 도중 롤에 로그인함 → 예시 속 내 이름도 그 이름으로(myName은 예시가 ME로 덮어쓰니 다르면 실제로 바뀐 것)
    apply(S.st(ctx));
    tip.innerHTML = `<div class="tg-hd"><span class="tg-en lb-sec-en">TUTORIAL · 예시 화면</span><span class="tg-no num">${gi + 1}/${G.length}</span></div>
      <b class="tg-t">${S.t}</b><p class="tg-d">${S.d}</p>${S.sub ? `<small class="tg-sub">${S.sub}</small>` : ''}
      <div class="tg-btns"><button class="tg-skip">그만 보기</button>${gi ? '<button class="tg-prev">이전</button>' : ''}<button class="tg-next${S.hit ? '' : ' ui-btn-gold'}">${S.hit ? '건너뛰기' : '다음'}</button></div>`;
    tip.querySelector('.tg-skip').onclick = finish;
    if (tip.querySelector('.tg-prev')) tip.querySelector('.tg-prev').onclick = () => go(gi - 1);
    tip.querySelector('.tg-next').onclick = () => go(gi + 1);
    tip.classList.remove('in'); void tip.offsetWidth; tip.classList.add('in');
    place(); requestAnimationFrame(place); setTimeout(place, 120); setTimeout(place, 400);   // 그림·글꼴이 늦게 자리 잡는 경우
  }
  function go(k) {
    if (!D.on) return;
    clearTimeout(holdT); holdT = null;
    if (k < 0) k = 0;
    if (k < gi) ctx = {};   // 뒤로 가면 고른 것 지움
    if (k >= G.length) { stop(); mView = 'end'; card(); return; }   // 끝 카드(실제 화면 위)
    gi = k; show();
  }
  function start(k) {
    if (!D.on) qPrep();
    if (D.on) { gi = Math.max(0, Math.min(G.length - 1, k || 0)); show(); return; }
    if (typeof render !== 'function' || busy()) { mView = 'more'; mi = 0; card(); return; }   // 실제 판이 진행 중 = 예시 대신 글 카드
    hideCard();
    try { ME = myName || '나'; keep = { gamePlayed: _gamePlayed }; } catch (_) { ME = '나'; keep = null; }
    ctx = {}; gi = Math.max(0, Math.min(G.length - 1, k || 0));
    if (!layer) {
      layer = document.createElement('div'); layer.className = 'tg';
      layer.innerHTML = '<i class="tg-hole"></i><div class="tg-tip"></div>';
      document.body.appendChild(layer); hole = layer.firstChild; tip = layer.lastChild;
    }
    layer.style.display = ''; hole.style.display = 'none';
    D.on = true;
    document.body.classList.add('tg-on');
    for (const ev of EVS) window.addEventListener(ev, guard, { capture: true, passive: false });
    window.addEventListener('resize', place);
    show();
  }
  function stop() {   // 예시 화면 끝 → 실제 화면으로
    if (!D.on) return;
    clearTimeout(holdT); holdT = null;
    D.on = false;
    for (const ev of EVS) window.removeEventListener(ev, guard, { capture: true });
    window.removeEventListener('resize', place);
    document.body.classList.remove('tg-on');
    if (layer) layer.style.display = 'none';
    restore().catch(() => {});
    setTimeout(() => { if (!D.on) restore().catch(() => {}); }, 600);   // 그사이 바뀐 것까지 한 번 더
  }
  function finish() { stop(); done(); }

  function qPrep() {   // 🏆 큐 서버인지 정하고 예시 값(내 라인·서버 이름)을 실제 값에서
    QM = isQ(); G = QM ? QGUIDE : GUIDE;
    try { const P = roomData && roomData.pub && String(roomData.pub.pos || '').split(' ')[0]; if (QP.includes(P)) QMY = P; QCOMM = (roomData && roomData.comm) || null; } catch (_) {}
  }
  function open(step, mode) {
    if (!D.on) QM = isQ();
    if (mode === 'more') { if (D.on) stop(); mView = 'more'; mi = Math.max(0, Math.min((QM ? QMORE : MORE).length - 1, step || 0)); card(); return; }
    start(step || 0);
  }
  window.tnTutorial = open;
  if (api.onTutorial) api.onTutorial(d => { if (d && d.end) { if (D.on) stop(); hideCard(); return; } open(d && d.step, d && d.more ? 'more' : undefined); });
  if (api.getSettings) api.getSettings().then(s => {
    QH = !!(s && s.locked);
    if (s && s.locked) { if (!s.tutorialQ) { const tryOpen = n => { if (!busy()) start(0); else if (n < 60) setTimeout(() => tryOpen(n + 1), 5000); }; setTimeout(() => tryOpen(0), 600); } }   // 🏆 큐 서버 = 큐 서버용 사용법 한 번(투데이 내전 사용법을 이미 본 사람도)
    else if (s && !s.tutorialSeen) { const tryOpen = n => { if (!busy()) start(0); else if (n < 60) setTimeout(() => tryOpen(n + 1), 5000); }; setTimeout(() => tryOpen(0), 600); }   // 처음 켠 사람 = 따라 하기(판이 진행 중이면 끝난 뒤)
    else if (s && !s.tutorialDc) setTimeout(() => open(MORE.findIndex(x => x.dc), 'more'), 600);   // 🎧 v0.1.134: 이미 본 사람에겐 디스코드 쪽만
  }).catch(() => {});
})();
