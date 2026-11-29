// 📜 v0.1.303 이용 약관 동의 창 — 글은 terms-text.js(window.TN_TERMS) · 답 = window.api.termsAnswer(true|false) → main termsGate
(function () {
  const T = window.TN_TERMS, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const [y, m, d] = T.ver.slice(0, 10).split('-').map(Number);
  $('t-title').textContent = T.title;
  $('t-lead').textContent = `${T.lead} (시행일 ${y}년 ${m}월 ${d}일)`;
  $('t-body').innerHTML = T.sections.map(s => `<h2>${esc(s.h)}</h2>` + (s.p || []).map(x => `<p>${esc(x)}</p>`).join('') + (s.ol ? `<ol>${s.ol.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '') + (s.p2 || []).map(x => `<p>${esc(x)}</p>`).join('')).join('')
    + `<p class="legal">${esc(T.legal)}</p>`;
  const api = window.api || {};
  $('t-ok').onchange = () => { $('t-yes').disabled = !$('t-ok').checked; };
  $('t-yes').onclick = () => { if ($('t-ok').checked && api.termsAnswer) api.termsAnswer(true); };
  $('t-no').onclick = () => { if (api.termsAnswer) api.termsAnswer(false); };
  $('t-web').onclick = () => { if (api.openTerms) api.openTerms(); };
  $('t-priv').onclick = () => { if (api.openPrivacy) api.openPrivacy(); };
})();
