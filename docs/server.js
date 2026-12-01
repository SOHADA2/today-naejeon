// 🖧 v0.1.308 서버 페이지(/s/{서버} · server.html?s={서버}) — 기본 서버 today/communities/{서버}(이름·전용 서버) → 그 서버 today/c/{서버}/page
//   page = {tag 한 줄 소개 ≤60, intro 소개 ≤600, links: [{t 이름 ≤16, u https 주소}] 3개까지, at, by} · 그 서버 운영진이 운영 보드 「회원」 탭 → 서버 페이지에서 고침 · 없으면 기본 글
(() => {
  const $ = id => document.getElementById(id), B = window.TN_BASE;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pm = location.pathname.match(/\/s\/([a-z0-9_-]{2,24})\/?$/i);
  const id = ((pm && pm[1]) || new URLSearchParams(location.search).get('s') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  const fail = (t, m) => { $('title').textContent = t; $('tag').textContent = ''; const s = $('state'); s.hidden = false; s.innerHTML = `<b>${esc(t)}</b>${esc(m)}`; };
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  async function main() {
    if (!id || id.length < 2) { fail('서버 주소가 올바르지 않습니다', '받은 서버 페이지 링크를 그대로 열어 주세요.'); return; }
    try {
      const btok = await window.tnAnon(B.key);
      const info = await window.tnGet(B.db, btok, `today/communities/${id}`);
      if (!info || !info.name) { fail('없는 서버입니다', '서버 주소를 다시 확인해 주세요.'); return; }
      const name = String(info.name).slice(0, 20);
      window.tnLook(id, name, $('logo'));
      document.title = `${name} 서버 · 투데이 내전`;
      $('title').textContent = `${name} 서버`;
      const db = window.tnCdb(info), tok = db ? await window.tnAnon(db.key) : btok;
      const pg = (await window.tnGet(db ? db.url : B.db, tok, `today/c/${id}/page`).catch(() => null)) || {};
      $('tag').textContent = String(pg.tag || '투데이 내전 · 커뮤니티 내전 서버').slice(0, 60);
      $('intro').textContent = String(pg.intro || `${name} 서버는 투데이 내전 앱으로 리그 오브 레전드 내전을 엽니다.\n운영진에게 입장 코드(초대장)를 받아 참가할 수 있습니다.`).slice(0, 600);
      const L = (Array.isArray(pg.links) ? pg.links : Object.values(pg.links || {})).filter(l => l && l.t && /^https:\/\/[^\s]+$/i.test(l.u || '')).slice(0, 3);
      if (L.length) { $('links').hidden = false; $('links').innerHTML = L.map(l => `<a href="${esc(l.u)}" target="_blank" rel="noopener noreferrer">${esc(String(l.t).slice(0, 16))}<small>${esc(host(l.u))}</small></a>`).join(''); $('s1').textContent = '위 링크(커뮤니티)에서 운영진에게 입장 코드(초대장 링크)를 받습니다'; }
      if (window.TN_DEV.mobile || !window.TN_DEV.win) { $('dl').hidden = true; $('note').textContent = window.TN_DEV.mobile ? '투데이 내전은 Windows PC용 앱입니다 · 롤을 하는 PC에서 이 페이지를 열어 설치해 주세요' : '투데이 내전은 Windows용 앱입니다 · 롤을 하는 Windows PC에서 설치해 주세요'; }
      else window.tnDlLinks([$('dl')]);
      // 🏆 2026-12-02 진행 중·끝난 대회가 있으면 대회 페이지(/t/{서버}) 버튼 · 공개 = 처리방침 2026-12-09 시행부터
      if (Date.now() >= Date.parse('2026-12-09T00:00:00+09:00')) try {
        const base = `today/c/${id}/tourneys`, r = await fetch(`${db ? db.url : B.db}/${base}.json?shallow=true&auth=${tok}`), ks = r.ok ? await r.json() : null;
        const sts = await Promise.all(Object.keys(ks || {}).slice(0, 20).map(async k => [k, await window.tnGet(db ? db.url : B.db, tok, `${base}/${k}/st`).catch(() => null)]));
        const open = sts.filter(([, st]) => st === 'live' || st === 'done');
        if (open.length) { const lv = open.filter(([, st]) => st === 'live').length, a = $('tour'); a.href = pm ? `/t/${id}` : `tourney.html?s=${encodeURIComponent(id)}`; $('tour-n').textContent = lv ? `진행 중인 대회 ${lv}개` : '대회 기록'; a.hidden = false; }
      } catch (_) {}
      $('ok').hidden = false;
    } catch (e) { fail('서버를 불러오지 못했습니다', '인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요. (' + (e && e.message || '오류') + ')'); }
  }
  main();
})();
