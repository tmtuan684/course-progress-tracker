// nav.js - folds the header into a "Menu" button when it does not fit on one line.
// Shared by the pages that have a <nav> in the header. Without JavaScript the header simply wraps.
// Three layouts, chosen from the header's real width (not fixed breakpoints), so each page folds only when needed:
//   wide         title, page links and action buttons on one line
//   fold-actions title and page links stay; the action buttons (PDF, export, import, restart) move into the Menu
//   fold-all     title only; page links and action buttons both move into the Menu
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

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'menu-toggle';
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<span class="menu-icon" aria-hidden="true"></span><span class="menu-label">' + tr('Menu') + '</span>';
  header.insertBefore(btn, nav);
  header.classList.add('has-menu');

  const MODES = ['wide', 'fold-actions', 'fold-all'];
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
    const next = fits('wide', natural.title, natural.nav, actions ? natural.actions : natural.button) ? 'wide'
      : actions && fits('fold-actions', natural.title, natural.nav, natural.button) ? 'fold-actions'
      : 'fold-all';
    if (next === mode) return;
    mode = next;
    header.classList.remove(...MODES);
    header.classList.add(mode);
    setOpen(false);
    // keep the Menu button just before what it opens, so Tab moves from the button into the menu
    header.insertBefore(btn, mode === 'fold-actions' ? actions : nav);
    btn.setAttribute('aria-controls', mode === 'fold-actions' ? actions.id : [nav.id, actions && actions.id].filter(Boolean).join(' '));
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
