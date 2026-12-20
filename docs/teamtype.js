// 🧩 2026-12-13 팀 플레이 유형 테스트(시안 · 기준 문서 = notes/team-type-survey.md)
//   사장님: 대회 참가 때 성격 테스트 느낌의 설문 → 배지 · 초대장 링크에서 먼저(필수) · 앱을 깐 뒤엔 프로필·설정에서 바꿈 · 팀원 고를 때 활용
//   사장님(2차): 「너무 직접적인 질문 말고 잘 이끌어 내게 · 게임 성향을 더 잘 뽑아내게」 → 「나는 리드한다?」처럼 묻지 않고 그 순간 무엇을 보고·하고·느끼는지로 물음
//   ⚠️ 이름에 「MBTI」·E/I 같은 글자를 쓰지 않음(등록 상표) · 「헬퍼」 안 씀(옛 롤 불법 프로그램 이름 → 어시스트)
//   네 축 = 콜 L리드/F팔로우 · 역할 C캐리/A어시스트 · 플레이 S세이프/R리스크 · 소통 M무드/Q콰이엇
//   축마다 4문항(게임 상황 3 + 일상 1) · 축마다 한 문항(w 2)이 무게 두 배 → 합 5점이라 비김 없음 · 점수 = 앞 글자 쪽 비율(%)
//   + 상황 문항 4개 = 배지용 사실(라인전 도움·챔피언 폭·라인전 자신감·마이크)
//   쓰는 법 = window.TT.open({ init: {t, b}, resume: 'sessionStorage 키', onSave(res), onClose() }) → res = { t: 'LCSM', p: [리드%, 캐리%, 세이프%, 무드%], b: ['oc', …], at } · 답 자체는 넘기지 않음(결과만)
//   웹(초대장)·앱이 같은 파일을 쓰게 짬 · 화면 색 = 그 페이지 변수(--ink·--dim·--bg-1 …) · 무한 움직임 없음
(() => {
  const AB = (a, b) => [['a', a], ['b', b]];
  // 순서 = 화면에 나오는 순서(같은 축이 이어지지 않게 섞음) · x = 축(0~3) · w = 무게(기본 1) · k = 배지용 사실
  const Q = [
    { x: 0, w: 2, q: '드래곤 앞 시야 싸움 중, 팀원 넷이 저마다 다른 곳에 핑을 찍고 있다', o: AB('모일 곳 한 군데에 내가 핑을 다시 찍는다', '핑이 가장 많이 모인 쪽으로 몸을 맞춘다') },
    { x: 1, w: 2, q: '게임이 끝나고 결과 화면이 떴다. 눈이 가장 먼저 가는 곳은?', o: AB('내 KDA와 피해량', '우리 팀에서 누가 제일 잘했는지') },
    { x: 2, w: 2, q: '내 체력 30%, 눈앞의 상대 원딜도 체력이 얼마 남지 않았다', o: AB('일단 빠지고 다음 기회를 본다', '점멸을 쓰고 끝까지 쫓아간다') },
    { x: 3, w: 2, q: '경기 시작 4분, 우리 팀 첫 데스가 났다', o: AB('「괜찮아, 아직 초반이야」 먼저 한마디 건넨다', '말없이 미니맵을 보며 다음 할 일을 찾는다') },
    { k: 'lane', q: '3분, 상대 정글이 내 라인 근처에서 보였다는 핑이 찍혔다. 그 순간 드는 생각은?', o: [['me', '우리 정글도 이쪽으로 와 주면 좋겠다'], ['sl', '내 라인은 버틸 테니 반대쪽을 먹으러 가 줬으면'], ['-', '정글이 알아서 판단하겠지']] },
    { x: 0, q: '로딩 화면에서 상대 다섯 명의 챔피언을 처음 봤다', o: AB('우리가 이길 그림부터 떠올리고 팀 채팅에 한 줄 남긴다', '내 라인 상대가 무슨 챔피언인지부터 확인한다') },
    { x: 1, q: '다시 떠올려 봐도 기분 좋은 판은?', o: AB('내가 상대를 쓸어 담고 끝낸 판', '내가 살려 둔 팀원이 펜타킬을 한 판') },
    { x: 2, q: '20분, 두 팀 골드가 거의 같다', o: AB('시야를 넓히며 상대가 먼저 실수하길 기다린다', '지금 한 번 싸움을 걸어 흐름을 가져온다') },
    { x: 3, q: '게임 중 아무 일도 없는 조용한 30초', o: AB('음성 채널에 가벼운 잡담을 던진다', '다음 드래곤 시간과 상대 위치를 계산한다') },
    { k: 'pool', q: '밴픽 시간, 내가 하려던 챔피언이 밴당했다', o: [['wd', '괜찮다. 할 줄 아는 챔피언은 많다'], ['ot', '곤란하다. 그 챔피언으로 한 판이 압도적으로 많다'], ['-', '비슷하게 하는 두세 개 중에서 고른다']] },
    { x: 0, q: '누가 「바론 칠까?」 하고 물었는데 몇 초째 아무도 답이 없다', o: AB('「치자」든 「아직」이든 내가 먼저 정해 준다', '누가 정하면 바로 움직일 수 있게 자리를 잡아 둔다') },
    { x: 1, q: '골드가 넉넉하게 모였다. 다음 아이템은?', o: AB('내 피해량을 한 번 더 끌어올리는 아이템', '팀원 모두가 덕을 보는 아이템(보호막·회복·방어 등)') },
    { x: 2, q: '우리가 지고 있는 판', o: AB('끝까지 버티면 상대가 실수하는 순간이 온다', '바론 스틸이나 백도어 한 방을 노린다') },
    { x: 3, q: '팀원이 큰 실수로 오브젝트를 넘겨줬다', o: AB('농담으로 넘기며 분위기를 푼다', '말 대신 다음 플레이로 메운다') },
    { k: 'lnw', q: '라인전이 끝나는 6레벨쯤, 상대와 CS를 비교해 보면 보통', o: [['y', '내가 앞서 있는 경우가 많다'], ['n', '비슷하거나 조금 밀리는 경우가 많다']] },
    { x: 0, q: '친구들과 저녁 메뉴를 정할 때', o: AB('「여기 가자」 내가 먼저 고르는 편', '다들 좋다는 곳이면 어디든 좋은 편') },
    { x: 1, q: '단체 과제를 할 때 맡고 싶은 일은?', o: AB('발표처럼 앞에 서서 보여 주는 일', '자료 정리처럼 뒤에서 받쳐 주는 일') },
    { x: 2, q: '처음 가 보는 식당에서 주문할 때', o: AB('가장 많이 시키는 인기 메뉴', '처음 보는 궁금한 메뉴') },
    { x: 3, q: '처음 보는 사람이 많은 자리에서', o: AB('먼저 말을 거는 편', '듣다가 필요할 때 말하는 편') },
    { k: 'mic', q: '내전 날, 디스코드 음성 채널에 들어갔다', o: [['y', '마이크를 켜고 같이 이야기한다'], ['n', '듣기만 하고 채팅과 핑으로 답한다']] },
  ];
  const AX = [['L', '리드', 'F', '팔로우', '콜'], ['C', '캐리', 'A', '어시스트', '역할'], ['S', '세이프', 'R', '리스크', '플레이'], ['M', '무드', 'Q', '콰이엇', '소통']];
  // 🧩 2026-12-17 결과 화면 = 축마다 「게임에서 어떻게 움직이는지」(사장님: 캐릭터 작게 · 성향 특성이 확실히 드러나게) · [한 줄, 설명]
  const TRAIT = {
    L: ['콜을 먼저 냅니다', '싸움과 오브젝트 타이밍을 먼저 정하고, 모일 곳에 핑을 찍습니다'],
    F: ['콜에 빠르게 맞춥니다', '정해진 콜을 믿고 따라가며, 맡은 자리에서 할 일을 해냅니다'],
    C: ['직접 끝내려 합니다', '킬과 피해량으로 판을 가져오고, 성장 자원을 먼저 챙깁니다'],
    A: ['팀원을 키웁니다', '보호막·시야·합류로 팀원이 잘하게 만들고, 그걸로 이깁니다'],
    S: ['기회를 기다립니다', '무리하지 않고 시야와 거리를 지키다가 상대 실수를 잡습니다'],
    R: ['먼저 걸어 봅니다', '흐름이 막히면 과감한 진입이나 스틸로 판을 흔듭니다'],
    M: ['분위기를 띄웁니다', '음성으로 말을 자주 건네고, 실수가 나와도 팀을 다독입니다'],
    Q: ['말보다 핑입니다', '말수는 적고, 핑과 플레이로 필요한 정보만 전합니다'],
  };
  const AXMAX = AX.map((_, x) => Q.filter(q => q.x === x).reduce((s, q) => s + (q.w || 1), 0));   // 축마다 5
  const TYPES = {
    LCSM: ['총사령관', '판을 짜고, 말로 이끌고, 마무리까지 직접 한다'],
    LCSQ: ['냉정한 지휘관', '짧은 콜 한마디로 판을 정리하고 직접 끝낸다'],
    LCRM: ['돌격대장', '「가자!」 한마디에 팀이 따라 들어간다'],
    LCRQ: ['승부사', '말은 적지만 결정적인 순간 가장 먼저 몸을 던진다'],
    LASM: ['작전 참모', '팀원 모두가 클 수 있는 판을 짜고 분위기도 챙긴다'],
    LASQ: ['조용한 설계자', '시야와 동선을 깔아 두고 핑으로 길을 연다'],
    LARM: ['선봉장', '앞장서 싸움을 열고 마무리는 팀원에게 맡긴다'],
    LARQ: ['말없는 개척자', '말없이 길을 뚫고 공은 팀원에게 넘긴다'],
    FCSM: ['믿음직한 에이스', '콜을 믿고 따라가다 결국 해결한다'],
    FCSQ: ['침착한 해결사', '조용히 성장해 가장 중요한 한타를 가져간다'],
    FCRM: ['하이라이트 메이커', '팀이 열어 준 판에서 명장면을 만든다'],
    FCRQ: ['그림자 암살자', '보이지 않다가 한 번에 끝낸다'],
    FASM: ['팀의 비타민', '팀 분위기와 팀원 성장을 함께 챙긴다'],
    FASQ: ['든든한 수호자', '끝까지 자리를 지키며 팀원을 지킨다'],
    FARM: ['의리파 탱커', '팀원을 위해서라면 기꺼이 먼저 뛰어든다'],
    FARQ: ['보이지 않는 방패', '말없이 대신 맞고, 이기면 그걸로 됐다'],
  };
  // 🧸 2026-12-13 결과 그림 = 큐 캐릭터(img/tt/{유형}.png · 만드는 곳 notes/promo/logo3d/chars.html tt_ 자세) · 캐리(C) = 혼자 · 어시스트(A) = 민트 팀원과 둘
  //   유형마다 움직임 하나(teamtype.css .m-이름 · 결과가 뜰 때 한 번만)
  const MO = { LCSM: 'cmd', LCSQ: 'nod', LCRM: 'dash', LCRQ: 'pounce', LASM: 'sway', LASQ: 'ponder', LARM: 'charge', LARQ: 'walk',
    FCSM: 'wave', FCSQ: 'breathe', FCRM: 'jump', FCRQ: 'sneak', FASM: 'bounce', FASQ: 'stomp', FARM: 'dive', FARQ: 'plop' };
  let IMG = 'img/tt/';
  const pic = t => `${IMG}${t}.png?v=2`;   // ?v = 그림을 바꿀 때 올림(2026-12-17 소품 그림 = 2)
  // 배지 14개 · 순서 = 우선순위(추천이 5개를 넘으면 앞에서부터) · g = 묶음 · 같은 x끼리는 함께 못 고름 · d = 팀장이 보는 설명
  // 🎯 2026-12-13 사장님: 배지는 이름 옆 장식이 아니라 「팀장이 누구를 고를지」 정보 · 특히 팀장이 오더를 못 하면 오더 가능한 사람을 고르게
  //   → 오더 묶음은 꼭 하나(뺄 수 없음 · 바꾸기만) · 팀장 카드에 맨 앞 크게 · 배지마다 모양이 다른 그림(ICO)
  const BADGES = [
    { id: 'oc', n: '메인 오더', g: '오더', x: 'call', d: '오더를 맡아 콜을 냅니다' },
    { id: 'sb', n: '서브 오더', g: '오더', x: 'call', d: '메인 오더를 돕고, 필요하면 콜을 냅니다' },
    { id: 'fo', n: '콜 잘 따름', g: '오더', x: 'call', d: '콜을 믿고 빠르게 따라갑니다' },
    { id: 'ca', n: '캐리형', g: '플레이 성향', x: 'role', d: '골드와 킬을 받아 판을 끝냅니다' },
    { id: 'as', n: '받쳐 주는 형', g: '플레이 성향', x: 'role', d: '팀원이 크도록 받쳐 줍니다' },
    { id: 'me', n: '나한테 붙어 줘', g: '라인', x: 'help', d: '라인에 도움이 오면 크게 성장합니다' },
    { id: 'sl', n: '혼자 버틸게, 다른 데 도와줘', g: '라인', x: 'help', d: '혼자 라인을 버티고 도움은 다른 곳으로' },
    { id: 'mo', n: '분위기 메이커', g: '소통', x: 'talk', d: '팀 분위기를 띄웁니다' },
    { id: 'qt', n: '조용히 집중', g: '소통', x: 'talk', d: '말은 적고 플레이에 집중합니다' },
    { id: 'mc', n: '마이크 가능', g: '소통', d: '음성 채널에서 말할 수 있습니다' },
    { id: 'wd', n: '챔프 폭 넓음', g: '챔피언', x: 'pool', d: '여러 챔피언을 다룹니다' },
    { id: 'ot', n: '한 챔피언 장인', g: '챔피언', x: 'pool', d: '한 챔피언을 깊게 합니다' },
    { id: 'ln', n: '라인전 강함', g: '라인', d: '라인전에서 앞서갑니다' },
    { id: 'sa', n: '죽어도 이기면 됨', g: '플레이 성향', d: '내가 죽더라도 팀이 이기는 쪽을 고릅니다' },
  ];
  const REQ = 'call';   // 꼭 하나 있어야 하는 묶음(오더)
  // 배지 그림 = 32칸 · 바깥 모양(f)이 배지마다 다름 + 안쪽 기호(k 채움 · s 선) · 색은 teamtype.css(.tt-i · 오더 묶음 = .o)
  const ICO = {
    oc: '<path class="f" d="M16 2 28 6v9c0 7.5-5.2 12.6-12 15C9.2 27.6 4 22.5 4 15V6z"/><path class="s" d="M12.5 9v13"/><path class="k" d="M12.5 8.6h8.6l-2 3.4 2 3.4h-8.6z"/>',
    sb: '<path class="f" d="M16 2.5 27.7 9.25v13.5L16 29.5 4.3 22.75V9.25z"/><path class="k" d="M9.5 13.6h3.4l6.2-4v12.8l-6.2-4H9.5z"/><path class="s" d="M21.8 13.2q1.9 2.8 0 5.6"/>',
    fo: '<circle class="f" cx="16" cy="16" r="13.5"/><path class="s" d="m10 10.5 5.5 5.5-5.5 5.5M16.5 10.5 22 16l-5.5 5.5"/>',
    ca: '<path class="f" d="M16 2.5 19.9 11.7 29.8 12.5 22.3 19 24.5 28.7 16 23.6 7.5 28.7 9.7 19 2.2 12.5 12.1 11.7z"/><circle class="k" cx="16" cy="17" r="2.6"/>',
    as: '<rect class="f" x="3.5" y="3.5" width="25" height="25" rx="7"/><path class="s" d="M16 10v12M10 16h12" style="stroke-width:3.2"/>',
    me: '<path class="f" d="M16 28.5C6 21.5 3 15.8 3 11.2 3 7.1 6.1 4 9.9 4c2.7 0 4.9 1.5 6.1 3.7C17.2 5.5 19.4 4 22.1 4 25.9 4 29 7.1 29 11.2c0 4.6-3 10.3-13 17.3z"/><circle class="k" cx="13" cy="13.5" r="2.4"/><circle class="k" cx="19" cy="13.5" r="2.4"/>',
    sl: '<path class="f" d="M16 1.5 30.5 16 16 30.5 1.5 16z"/><path class="k" d="M11.5 21V12.5h2v2h1.5v-2h2v2h1.5v-2h2V21z"/>',
    mo: '<path class="f" d="M7 4.5h18a3.5 3.5 0 0 1 3.5 3.5v11a3.5 3.5 0 0 1-3.5 3.5h-9.5l-6 5v-5H7A3.5 3.5 0 0 1 3.5 19V8A3.5 3.5 0 0 1 7 4.5z"/><circle class="k" cx="12" cy="11.6" r="1.6"/><circle class="k" cx="20" cy="11.6" r="1.6"/><path class="s" d="M12 15.6q4 3.6 8 0"/>',
    qt: '<path class="f" d="M19.5 2.8A13.6 13.6 0 1 0 29.3 22 10.8 10.8 0 0 1 19.5 2.8z"/><circle class="k" cx="12.5" cy="18" r="2.2"/>',
    mc: '<rect class="f" x="8.5" y="1.5" width="15" height="29" rx="7.5"/><rect class="k" x="13.6" y="7" width="4.8" height="9.4" rx="2.4"/><path class="s" d="M11.6 14.2a4.4 4.4 0 0 0 8.8 0M16 18.8v3.6M13.4 22.6h5.2" style="stroke-width:1.9"/>',
    wd: '<path class="f" d="M16 28 2.8 10.6a17.5 17.5 0 0 1 26.4 0z"/><path class="s" d="M16 23.5 9.2 12.3M16 23.5V9.2M16 23.5l6.8-11.2"/>',
    ot: '<path class="f" d="M16 2.5 30 27.5H2z"/><path class="s" d="M16.6 13.2v9.4M14 15.2l2.6-2" style="stroke-width:2.8"/>',
    ln: '<path class="f" d="M28.9 21.4 21.4 28.9H10.6L3.1 21.4V10.6l7.5-7.5h10.8l7.5 7.5z"/><path class="s" d="m10.5 10.5 11 11M21.5 10.5l-11 11M9 19.5l3.5 3.5M23 19.5 19.5 23" style="stroke-width:2.6"/>',
    sa: '<path class="f" d="M19.5 1.5 5.5 18.2h8.3L11.6 30.5l15-17.4h-8.4z"/>',
  };
  const icon = (id, cls) => ICO[id] ? `<svg class="tt-i${BADGES.find(b => b.id === id).x === REQ ? ' o' : ''}${cls ? ' ' + cls : ''}" viewBox="0 0 32 32" aria-hidden="true">${ICO[id]}</svg>` : '';
  const BN = Object.fromEntries(BADGES.map(b => [b.id, b])), MAX = 5;

  function result(ans) {   // ans[i] = 그 문항에서 고른 값
    const sc = AX.map(() => 0), f = {};
    Q.forEach((q, i) => { const v = ans[i]; if (v == null) return; if (q.k) f[q.k] = v; else if (v === 'a') sc[q.x] += q.w || 1; });
    const t = AX.map((a, x) => sc[x] * 2 > AXMAX[x] ? a[0] : a[2]).join('');
    const p = AX.map((_, x) => Math.round(sc[x] / AXMAX[x] * 100));   // 앞 글자 쪽 %
    const rec = [];
    rec.push(sc[0] >= 4 ? 'oc' : sc[0] === 3 ? 'sb' : 'fo');
    rec.push(t[1] === 'C' ? 'ca' : 'as');
    if (f.lane === 'me' || f.lane === 'sl') rec.push(f.lane);
    rec.push(t[3] === 'M' ? 'mo' : 'qt');
    if (f.mic === 'y') rec.push('mc');
    if (f.pool === 'wd' || f.pool === 'ot') rec.push(f.pool);
    if (f.lnw === 'y') rec.push('ln');
    if (t[1] === 'A' && t[2] === 'R') rec.push('sa');
    return { t, p, sc, rec: rec.slice(0, MAX) };
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ss = { get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (_) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }, del(k) { try { sessionStorage.removeItem(k); } catch (_) {} } };

  function open(o) {
    o = o || {}; if (o.img) IMG = o.img;
    if (document.getElementById('tt')) return;
    const saved = o.resume ? ss.get(o.resume) : null;   // 닫았다 다시 열면 이어서
    const ans = Array.isArray(saved && saved.ans) ? saved.ans.slice(0, Q.length) : [];
    let i = 0; while (i < Q.length && ans[i] != null) i++;
    let res = null, picked = null;
    const keep = () => { if (o.resume) ss.set(o.resume, { ans }); };
    const box = document.createElement('div'); box.id = 'tt'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '케미태그 테스트');
    box.innerHTML = `<div class="tt-in"><div class="tt-top"><b>케미태그</b><span class="tt-n" id="tt-n"></span><button class="tt-x" id="tt-x" type="button">${o.resume ? '잠시 닫기' : '닫기'}</button></div>
      <div class="tt-bar"><i id="tt-bar"></i></div><div class="tt-body" id="tt-body"></div></div>`;
    document.body.appendChild(box); document.documentElement.classList.add('tt-lock');
    const $ = id => box.querySelector('#' + id), body = $('tt-body'), TOTAL = Q.length;
    const close = () => { removeEventListener('keydown', key); box.classList.add('out'); document.documentElement.classList.remove('tt-lock'); setTimeout(() => box.remove(), RM ? 0 : 220); if (o.onClose) o.onClose(); };
    $('tt-x').onclick = close;
    const enter = (dir) => { const c = body.firstElementChild; if (!c || RM) return; c.classList.add(dir < 0 ? 'in-back' : 'in'); };
    const prog = () => { $('tt-n').textContent = res ? '결과' : `${i + 1} / ${TOTAL}`; $('tt-bar').style.width = (res ? 100 : i / TOTAL * 100) + '%'; };

    function showQ(dir) {
      if (i >= Q.length) return showRes();
      prog();
      const q = Q[i];
      body.innerHTML = `<section class="tt-card"><div class="tt-qn">Q${i + 1}</div><h2 class="tt-q">${esc(q.q)}</h2>
        <div class="tt-opts">${q.o.map(([v, n], k) => `<button type="button" class="tt-o${ans[i] === v ? ' on' : ''}" data-v="${esc(v)}"><span class="k">${k + 1}</span>${esc(n)}</button>`).join('')}</div>
        <div class="tt-nav">${i ? '<button type="button" class="tt-back" id="tt-back">이전</button>' : ''}<span class="tt-tip">${i ? '' : '정답은 없습니다 · 평소의 나와 더 가까운 쪽을 골라 주세요'}</span></div></section>`;
      enter(dir);
      body.querySelectorAll('.tt-o').forEach(b => b.onclick = () => pick(b.dataset.v, b));
      const bk = $('tt-back'); if (bk) bk.onclick = () => { i--; showQ(-1); };
    }
    let busy = false;
    function pick(v, el) {
      if (busy) return; busy = true;
      ans[i] = v; keep(); if (el) body.querySelectorAll('.tt-o').forEach(b => b.classList.toggle('on', b === el));
      if (i === Q.length - 1) { const r0 = result(ans.map((v, k) => k === i ? v : v)); new Image().src = pic(r0.t); }
      setTimeout(() => { busy = false; i++; if (i >= Q.length) { res = result(ans); picked = new Set(res.rec); } showQ(1); }, RM ? 0 : 170);
    }
    function showRes() {
      if (!res) { res = result(ans); picked = new Set(res.rec); }
      prog();
      const [nm, line] = TYPES[res.t], call = res.t[0];
      body.innerHTML = `<section class="tt-card tt-res"><div class="tt-qn">나의 케미태그</div>
        <div class="tt-hero"><div class="tt-ch m-${MO[res.t]}"><img src="${pic(res.t)}" alt=""></div><div class="tt-hx">
        <div class="tt-cd">${[...res.t].map(ch => `<b>${ch}</b>`).join('')}</div>
        <h2 class="tt-nm">${esc(nm)}</h2><p class="tt-line">${esc(line)}</p></div></div>
        <div class="tt-tr">${[...res.t].map((ch, k) => { const a = AX[k], first = ch === a[0], pc = first ? res.p[k] : 100 - res.p[k], other = first ? a[3] : a[1], [hd, ds] = TRAIT[ch];
          const lv = pc >= 90 ? '아주 뚜렷' : pc >= 70 ? '뚜렷' : '살짝';
          return `<div class="tt-t" style="--i:${k}"><div class="tt-th"><b>${ch}</b><span><small>${esc(a[4])}</small>${esc(a[first ? 1 : 3])}</span><em class="${pc >= 70 ? 'hi' : ''}">${lv} · ${pc}%</em></div>
            <strong>${esc(hd)}</strong><p>${esc(ds)}${pc < 70 ? `<span>${esc(other)} 쪽 모습도 자주 보입니다</span>` : ''}</p>
            <div class="tt-tb"><span class="on">${esc(a[first ? 1 : 3])}</span><i><em style="width:${pc}%"></em></i><span>${esc(other)}</span></div></div>`; }).join('')}</div>
        <p class="tt-match"><b>잘 맞는 팀원</b>${call === 'L' ? '콜을 믿고 따라와 주는 팔로우(F) 유형' : '판을 짜 주는 리드(L) 유형'}${call === 'L' ? '<span>리드 유형이 한 팀에 여럿이면 메인 오더를 한 명으로 정해 주세요</span>' : ''}</p>
        <div class="tt-bh"><b>내 태그</b><span id="tt-bc"></span></div><p class="tt-bt">팀장이 선수를 고를 때 보는 정보입니다 · 오더는 꼭 하나 · 나머지는 넣고 뺄 수 있습니다(모두 ${MAX}개까지)</p>
        <div class="tt-bg" id="tt-bg"></div>
        <div class="tt-cap"><div class="tt-cap-h">팀장에게는 이렇게 보입니다</div><div class="tt-pc" id="tt-pc"></div></div>
        <div class="tt-nav"><button type="button" class="tt-back" id="tt-re">처음부터 다시</button><button type="button" class="tt-go" id="tt-save">이대로 저장</button></div></section>`;
      enter(1);
      drawBadges();
      $('tt-re').onclick = () => { ans.length = 0; keep(); res = null; i = 0; showQ(-1); };
      $('tt-save').onclick = () => { const out = { t: res.t, p: res.p, b: BADGES.map(b => b.id).filter(id => picked.has(id)), at: Date.now() }; if (o.resume) ss.del(o.resume); if (o.onSave) o.onSave(out); close(); };
    }
    function drawBadges() {
      const grp = []; for (const b of BADGES) { let g = grp.find(x => x.g === b.g); if (!g) grp.push(g = { g: b.g, L: [] }); g.L.push(b); }
      const full = picked.size >= MAX, blocked = id => { const x = BN[id].x; return x && x !== REQ && [...picked].some(p => p !== id && BN[p].x === x); };
      $('tt-bg').innerHTML = grp.map(g => `<div class="tt-gr${g.L[0].x === REQ ? ' req' : ''}"><span>${esc(g.g)}${g.L[0].x === REQ ? '<em>꼭 하나</em>' : ''}</span><div>${g.L.map(b => { const on = picked.has(b.id), req = b.x === REQ, dis = !on && !req && (full || blocked(b.id));
        return `<button type="button" class="tt-b${on ? ' on' : ''}" data-id="${b.id}"${dis ? ' disabled' : ''} title="${esc(dis && !full ? '같은 줄의 다른 태그와 함께 고를 수 없습니다' : b.d)}">${icon(b.id)}<span>${esc(b.n)}</span></button>`; }).join('')}</div></div>`).join('');
      $('tt-bc').textContent = `${picked.size} / ${MAX}`;
      $('tt-bg').querySelectorAll('.tt-b').forEach(b => b.onclick = () => {
        const id = b.dataset.id;
        if (BN[id].x === REQ) { if (picked.has(id)) return; for (const p of [...picked]) if (BN[p].x === REQ) picked.delete(p); picked.add(id); }   // 오더 = 바꾸기만
        else if (picked.has(id)) picked.delete(id); else picked.add(id);
        drawBadges();
      });
      $('tt-pc').innerHTML = card({ t: res.t, b: [...picked] });
    }
    const key = e => {
      if (e.key === 'Escape') { close(); return; }
      if (res || i >= Q.length) return;
      const n = +e.key, q = Q[i];
      if (n >= 1 && n <= q.o.length) { const v = q.o[n - 1][0]; pick(v, body.querySelector(`.tt-o[data-v="${v}"]`)); }
      else if (e.key === 'Backspace' && i > 0) { i--; showQ(-1); }
    };
    addEventListener('keydown', key);
    showQ(1);
    setTimeout(() => { const f = body.querySelector('button'); if (f) f.focus({ preventScroll: true }); }, 50);
    window.__tt = { go(n, a) { for (let k = 0; k < n; k++) ans[k] = (a && a[k]) || Q[k].o[0][0]; i = n; res = null; keep(); showQ(1); }, res(a) { a.forEach((v, k) => { ans[k] = v; }); i = Q.length; res = result(ans); picked = new Set(res.rec); showRes(); } };
  }
  // 결과 한 줄(초대장 카드·고르는 화면에서 같이 씀) · 오더 배지가 맨 앞
  const order = b => (b || []).filter(id => BN[id]).sort((a, c) => (BN[c].x === REQ) - (BN[a].x === REQ) || BADGES.indexOf(BN[a]) - BADGES.indexOf(BN[c]));
  function chips(r, n) { return order(r && r.b).slice(0, n || MAX).map(id => `<span class="tt-chip${BN[id].x === REQ ? ' o' : ''}" title="${esc(BN[id].d)}">${icon(id)}${esc(BN[id].n)}</span>`).join(''); }
  // 팀장이 보는 선수 카드(시안 · 실제 지명 화면에서도 같은 모양) = 캐릭터 · 유형 · 오더 크게 · 나머지 배지
  function card(r, who) {
    if (!r || !TYPES[r.t]) return '';
    const b = order(r.b), od = b.find(id => BN[id].x === REQ), rest = b.filter(id => id !== od);
    const ol = { oc: '오더 가능 · 메인', sb: '오더 가능 · 서브', fo: '오더는 안 함 · 콜 잘 따름' }[od] || '오더 정보 없음';
    return `<div class="tt-pcc"><img src="${pic(r.t)}" alt=""><div class="tt-pcw"><div class="tt-pcn"><b>${esc(who || '나')}</b><span>${esc(r.t)} · ${esc(TYPES[r.t][0])}</span></div>
      <div class="tt-pco${od === 'fo' ? ' no' : ''}">${od ? icon(od, 'big') : ''}<div><b>${esc(ol)}</b><small>${od ? esc(BN[od].d) : ''}</small></div></div>
      <div class="tt-pcb">${rest.map(id => `<span title="${esc(BN[id].d)}">${icon(id)}${esc(BN[id].n)}</span>`).join('')}</div></div></div>`;
  }
  window.TT = { open, result, chips, card, icon, TYPES, BADGES, AX, Q, name: t => (TYPES[t] || [''])[0], pic: t => TYPES[t] ? pic(t) : '', setImg(p) { IMG = p; } };
})();
