// 🟦 2026-12-03 큐 전용 홈페이지(/queue · queue.html) — 서버 이름·소개(today/c/queue/page) · 진행 중·끝난 대회 버튼 · 입장 코드 → 초대장(/j/코드)
//   읽기 = 서버 페이지와 같은 익명 로그인 REST(servers.js tnAnon·tnGet·tnCdb) · 실시간 연결 안 씀
(() => {
  const ID = 'queue';
  const $ = id => document.getElementById(id), B = window.TN_BASE;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  const PAGES = /pages\.dev$/.test(location.hostname);
  const tourUrl = t => PAGES ? `/t/${ID}${t ? '?t=' + encodeURIComponent(t) : ''}` : `tourney.html?s=${ID}${t ? '&t=' + encodeURIComponent(t) : ''}`;
  for (const a of document.querySelectorAll('a[href="/t/queue"]')) a.href = tourUrl('');

  // 📱 휴대폰·맥 = 설치 대신 PC 안내
  const D = window.TN_DEV;
  if (D.mobile || !D.win) {
    $('pc').hidden = false;
    if (!D.mobile) { $('pc-t').textContent = 'Windows PC에서 열어 주세요'; $('pc-d').textContent = '투데이 내전은 Windows용 앱입니다 · 롤을 하는 Windows PC에서 이 주소를 열어 설치해 주세요'; }
    $('copy').onclick = async () => { let ok = false; try { await navigator.clipboard.writeText(location.href); ok = true; } catch (_) {} $('copy').textContent = ok ? '복사했습니다 · PC로 보내 주세요' : '주소창의 주소를 길게 눌러 복사해 주세요'; };
  }
  window.tnDlLinks([$('dl')]);

  // 🎟️ 입장 코드 → 초대장 페이지(코드 확인·「투데이 내전 열기」는 거기서)
  const inp = $('code');
  inp.addEventListener('input', () => {
    const c = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const v = c.length > 4 ? c.slice(0, 4) + '-' + c.slice(4) : c;
    if (inp.value !== v) inp.value = v;
    $('code-err').textContent = '';
  });
  $('code-f').addEventListener('submit', e => {
    e.preventDefault();
    const c = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 8) { $('code-err').textContent = '입장 코드는 영문·숫자 8자리입니다'; inp.focus(); return; }
    location.href = PAGES ? `/j/${c}` : `join.html?c=${c}`;
  });

  async function main() {
    window.tnLook(ID, '큐', $('logo'), true);   // 로고만(앱 금색 톤 · 큐 민트 안 씀)
    const btok = await window.tnAnon(B.key);
    const info = await window.tnGet(B.db, btok, `today/communities/${ID}`);
    if (!info || !info.name) return;
    const name = String(info.name).slice(0, 20);
    $('title').textContent = `${name} 내전`;
    document.title = `${name} 내전 · 투데이 내전`;
    const db = window.tnCdb(info), tok = db ? await window.tnAnon(db.key) : btok, url = db ? db.url : B.db;
    // 서버 소개(운영 보드 「서버 페이지」에서 고친 글)
    const pg = (await window.tnGet(url, tok, `today/c/${ID}/page`).catch(() => null)) || {};
    if (pg.tag) $('tag').textContent = String(pg.tag).slice(0, 60);
    const L = (Array.isArray(pg.links) ? pg.links : Object.values(pg.links || {})).filter(l => l && l.t && /^https:\/\/[^\s]+$/i.test(l.u || '')).slice(0, 3);
    if (pg.intro || L.length) {
      $('about').hidden = false;
      $('intro').textContent = String(pg.intro || '').slice(0, 600);
      if (L.length) { $('links').hidden = false; $('links').innerHTML = L.map(l => `<a href="${esc(l.u)}" target="_blank" rel="noopener noreferrer">${esc(String(l.t).slice(0, 16))}<small>${esc(host(l.u))}</small></a>`).join(''); }
    }
    // 🏆 진행 중 → 가장 최근 끝난 대회
    try {
      const base = `today/c/${ID}/tourneys`, r = await fetch(`${url}/${base}.json?shallow=true&auth=${tok}`), ks = r.ok ? await r.json() : null;
      const rows = await Promise.all(Object.keys(ks || {}).slice(0, 20).map(async k => ({ k, st: await window.tnGet(url, tok, `${base}/${k}/st`).catch(() => null) })));
      const open = rows.filter(x => x.st === 'live' || x.st === 'done');
      if (open.length) {
        const pick = open.find(x => x.st === 'live') || open[open.length - 1];
        const nm = await window.tnGet(url, tok, `${base}/${pick.k}/name`).catch(() => null);
        const lv = open.filter(x => x.st === 'live').length;
        $('tour-n').innerHTML = esc(String(nm || '대회').slice(0, 30)) + (pick.st === 'live' ? '<span class="live">LIVE</span>' : '');
        $('tour-s').textContent = lv > 1 ? `진행 중인 대회 ${lv}개 · 대진표 · 경기 결과 · 하이라이트` : pick.st === 'live' ? '진행 중 · 대진표 · 경기 결과 · 하이라이트' : '끝난 대회 · 대진표 · 기록';
        $('tour').href = tourUrl(pick.k);
        $('tour').hidden = false;
      }
    } catch (_) {}
  }
  main().catch(() => {});
})();
