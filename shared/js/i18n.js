// i18n.js - English / Vietnamese. Load it first on every page (before the data, logic and page scripts).
// The English text in the code is the key: tr('Core courses') returns the Vietnamese from VI when the page is in
// Vietnamese, and the English itself otherwise (so a missing entry simply stays in English).
// Placeholders: tr('{n} course(s)', { n: 3 }). The fixed text of the HTML pages is translated by matching it here too.
// Course codes, course names and the names of majors and minors stay in English, as in the RMIT handbook.
(function () {
  const KEY = 'course-planner.lang';
  let lang = null;
  try { lang = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
  if (lang !== 'en' && lang !== 'vi') lang = /^vi\b/i.test(navigator.language || '') ? 'vi' : 'en';

  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  const fill = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)) : s);
  const VI = window.I18N_VI || {};
  function tr(s, p) {
    if (s === null || s === undefined) return '';
    s = String(s);
    const v = lang === 'vi' ? VI[norm(s)] : undefined;
    if (v === undefined) return fill(s, p);
    return fill(s.match(/^\s*/)[0] + v + s.match(/\s*$/)[0], p);     // keep the spaces around the key, as in ' and '
  }

  // Fixed text in the page: text nodes, plus placeholder / title / aria-label attributes.
  function translateDom(root) {
    if (lang === 'en' || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && /^(SCRIPT|STYLE)$/.test(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      const key = norm(n.nodeValue);
      if (!key || VI[key] === undefined) return;
      const lead = n.nodeValue.match(/^\s*/)[0], tail = n.nodeValue.match(/\s*$/)[0];
      n.nodeValue = lead + VI[key] + tail;
    });
    root.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => {
      ['placeholder', 'title', 'aria-label'].forEach((a) => {
        const v = el.getAttribute(a);
        if (v && VI[norm(v)] !== undefined) el.setAttribute(a, VI[norm(v)]);
      });
    });
  }

  function setLang(next) {
    try { localStorage.setItem(KEY, next); } catch (e) { /* only this page view changes */ }
    location.reload();          // every page draws itself from the saved progress, so a reload redraws it in the new language
  }

  // EN | VI switch at the end of the header's title block
  function addSwitch() {
    const box = document.querySelector('header');          // last item of the header: the top right corner
    if (!box || box.querySelector('.lang-switch')) return;
    const sw = document.createElement('div');
    sw.className = 'lang-switch';
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', lang === 'vi' ? 'Ngôn ngữ' : 'Language');
    sw.innerHTML = [['en', 'EN', 'English'], ['vi', 'VI', 'Tiếng Việt']].map(([code, short, name]) =>
      `<button type="button" lang="${code}" data-lang="${code}" title="${name}" aria-pressed="${code === lang}">${short}</button>`).join('');
    sw.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lang]');
      if (b && b.dataset.lang !== lang) setLang(b.dataset.lang);
    });
    box.appendChild(sw);
  }

  document.documentElement.lang = lang;
  window.I18N = { lang, tr, translateDom, setLang, locale: lang === 'vi' ? 'vi-VN' : 'en-AU' };
  window.tr = tr;

  // The page's fixed HTML is already parsed when this script runs (scripts sit at the end of <body>).
  if (lang === 'vi' && VI[norm(document.title)] !== undefined) document.title = VI[norm(document.title)];
  translateDom(document.body);
  addSwitch();
})();
