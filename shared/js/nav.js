// nav.js - folds the header into a "Menu" button when it does not fit on one line.
// Shared by the pages that have a <nav> in the header. Without JavaScript the header simply wraps.
// Four layouts. From tablet width (768px) up the page links always stay in the header; the layout is chosen from
// the header's real width, so each page changes layout only when needed:
//   wide         title, page links and action buttons on one line
//   fold-actions title and page links stay; the action buttons (PDF, export, import, restart) move into the Menu
//   icons        as fold-actions, but the page links show as icons; the name appears on hover or keyboard focus
//   fold-all     phones (under 768px): title only; page links and action buttons both move into the Menu
(function () {
  const header = document.querySelector('header');
  const nav = header && header.querySelector('nav');
  if (!nav) return;
  if (!nav.id) nav.id = 'site-menu';
  const actions = header.querySelector('.actions');
  if (actions && !actions.id) actions.id = 'site-actions';
  const title = header.firstElementChild;
  const lang = header.querySelector('.lang-switch');   // EN | VI, always visible in the top right corner
  // the header stays at the top while scrolling: share its height so the student bar and side panes stick just below it
  new ResizeObserver(() => document.documentElement.style.setProperty('--head-h', header.offsetHeight + 'px')).observe(header);
  const tr = window.tr || ((s) => s);
  if (!actions) header.classList.add('no-actions');

  // an icon for each page link; the link text becomes its label (hidden in the icons layout, shown on hover)
  const ICONS = {
    programs: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
    transcript: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h7"/>',
    progress: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    courses: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
    sequence: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h7a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h7"/>',
    guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.2v.1"/>',
  };
  nav.querySelectorAll('a').forEach((a) => {
    const page = (a.getAttribute('href') || '').replace(/\.html.*$/, '');
    const label = document.createElement('span');
    label.className = 'nav-label';
    label.append(...a.childNodes);
    a.innerHTML = ICONS[page] ? '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[page] + '</svg>' : '';
    a.append(label);
  });

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'menu-toggle';
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<span class="menu-icon" aria-hidden="true"></span><span class="menu-label">' + tr('Menu') + '</span>';
  header.insertBefore(btn, nav);
  header.classList.add('has-menu');

  const MODES = ['wide', 'fold-actions', 'icons', 'fold-all'];
  const TABLET = 768;   // from this width up the page links stay in the header (as icons when the words do not fit)
  const TITLE_MIN = 240;   // the title may be cut with "…" down to this width to keep the page links as words
  let mode = '';
  let natural = null;   // widths of the title column, links, buttons and Menu button when laid out on one line

  const setOpen = (open) => {
    header.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('.menu-label').textContent = tr(open ? 'Close' : 'Menu');
  };

  // Lay everything out on one line once (no paint happens in between) and remember the widths.
  function measure() {
    header.classList.remove(...MODES);
    header.classList.add('measuring');
    natural = {
      title: title.getBoundingClientRect().width,
      nav: nav.getBoundingClientRect().width,
      actions: actions ? actions.getBoundingClientRect().width : 0,
      button: btn.getBoundingClientRect().width,
      lang: lang ? lang.getBoundingClientRect().width : 0,
    };
    header.classList.remove('measuring');
    mode = '';
  }

  function layout() {
    if (!natural) measure();
    const cs = getComputedStyle(header);
    const gap = 24;   // column gap of the header grid
    const room = header.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (lang ? natural.lang + gap : 0);
    // Hysteresis: unfolding needs a little spare room, so a width right at the limit does not flip between layouts.
    const SPARE = 32;
    const rank = MODES.indexOf(mode);
    const fits = (to, ...w) => w.reduce((a, b) => a + b, 0) + gap * (w.length - 1) + (rank >= 0 && MODES.indexOf(to) < rank ? SPARE : 0) <= room;
    // a page without action buttons still keeps room for a Menu button, so every page shows or folds its links at the same width
    const title = Math.min(natural.title, TITLE_MIN);
    const next = window.innerWidth < TABLET ? 'fold-all'
      : fits('wide', title, natural.nav, actions ? natural.actions : natural.button) ? 'wide'
      : actions && fits('fold-actions', title, natural.nav, natural.button) ? 'fold-actions'
      : 'icons';
    if (next === mode) return;
    mode = next;
    header.classList.remove(...MODES);
    header.classList.add(mode);
    setOpen(false);
    // keep the Menu button just before what it opens, so Tab moves from the button into the menu
    const onlyActions = mode === 'fold-actions' || mode === 'icons';
    header.insertBefore(btn, onlyActions && actions ? actions : nav);
    btn.setAttribute('aria-controls', onlyActions ? (actions ? actions.id : '') : [nav.id, actions && actions.id].filter(Boolean).join(' '));
  }

  btn.addEventListener('click', () => setOpen(!header.classList.contains('menu-open')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && header.classList.contains('menu-open')) { setOpen(false); btn.focus(); }
  });
  document.addEventListener('click', (e) => { if (header.classList.contains('menu-open') && !header.contains(e.target)) setOpen(false); });
  // close after choosing an action (print, export, restart...) so the page is visible again
  if (actions) actions.addEventListener('click', (e) => { if (e.target.closest('button')) setOpen(false); });

  // Re-check right away: the resize event fires before the next paint, so the header never shows a frame
  // in the old layout at the new width (waiting for requestAnimationFrame caused a one-frame flash).
  window.addEventListener('resize', layout);
  // and once the new width has been laid out (the resize event can come before it, e.g. when a tablet turns)
  let lastW = 0;
  new ResizeObserver(() => { if (header.clientWidth !== lastW) { lastW = header.clientWidth; if (natural) layout(); } }).observe(header);
  // While the window is being resized, pause transitions so nothing animates between the steps.
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    document.documentElement.classList.add('resizing');
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => document.documentElement.classList.remove('resizing'), 200);
  });
  layout();
  // the brand font changes the widths once it has loaded
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); layout(); });
})();
