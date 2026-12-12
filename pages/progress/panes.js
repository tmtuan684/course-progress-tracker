// panes.js - My progress: drag the line between two panes to make the side panes (Progress, Semester plan) wider or narrower.
// A handle sits in the gap beside each side pane while that pane is beside the course list (not when stacked on small
// screens). Keyboard: focus a handle and use the Left/Right arrow keys. Double-click (or Home) goes back to the usual width.
// The widths are remembered in this browser for every program.
(function () {
  const main = document.querySelector('main');
  const left = document.querySelector('#progress'), middle = document.querySelector('#courses'), right = document.querySelector('#plan');
  if (!main || !left || !middle || !right) return;
  const KEY = 'course-planner.pane-widths';
  const MIN = 220, MAX = 600, MIDDLE_MIN = 420, STEP = 20;
  const tr = window.tr || ((s) => s);
  let widths = {};
  try { widths = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { widths = {}; }
  main.classList.add('resizable');

  const handles = {
    left: make('left', tr('Resize the progress pane')),
    right: make('right', tr('Resize the semester plan pane')),
  };
  function make(side, label) {
    const h = document.createElement('div');
    h.className = 'pane-resizer';
    h.setAttribute('role', 'separator');
    h.setAttribute('aria-orientation', 'vertical');
    h.setAttribute('aria-label', label);
    h.setAttribute('aria-valuemin', MIN);
    h.setAttribute('aria-valuemax', MAX);
    h.tabIndex = 0;
    h.title = tr('Drag to resize. Double-click for the usual width.');
    main.appendChild(h);
    return h;
  }

  const pane = (side) => (side === 'left' ? left : right);
  const besideList = (side) => {   // the pane is in a column next to the course list, not stacked above or below it
    const p = pane(side).getBoundingClientRect(), m = middle.getBoundingClientRect();
    return p.width > 0 && (side === 'left' ? p.right <= m.left + 1 : p.left >= m.right - 1) && p.top < m.bottom && p.bottom > m.top;
  };
  function apply() {
    ['left', 'right'].forEach((side) => {
      // never more than --pane-cap of the page (style.css), so a width saved on a big screen still leaves room for the list on a smaller one
      if (widths[side]) main.style.setProperty(`--${side}-w`, `min(${widths[side]}px, var(--pane-cap))`);
      else main.style.removeProperty(`--${side}-w`);
    });
    place();
  }
  function place() {
    const mr = main.getBoundingClientRect();
    ['left', 'right'].forEach((side) => {
      const h = handles[side];
      const show = besideList(side);
      h.hidden = !show;
      if (!show) return;
      const p = pane(side).getBoundingClientRect(), m = middle.getBoundingClientRect();
      const x = side === 'left' ? (p.right + m.left) / 2 : (m.right + p.left) / 2;   // middle of the gap
      h.style.left = (x - mr.left - h.offsetWidth / 2) + 'px';
      h.setAttribute('aria-valuenow', Math.round(p.width));
    });
  }
  function limit(side, w) {
    // keep the course list at least MIDDLE_MIN wide
    const other = besideList(side === 'left' ? 'right' : 'left') ? pane(side === 'left' ? 'right' : 'left').getBoundingClientRect().width : 0;
    const gaps = main.getBoundingClientRect().width - left.getBoundingClientRect().width - middle.getBoundingClientRect().width
      - (besideList('right') ? right.getBoundingClientRect().width : 0);
    const room = main.getBoundingClientRect().width - gaps - other - MIDDLE_MIN;
    return Math.round(Math.max(MIN, Math.min(MAX, room, w)));
  }
  function set(side, w) {
    if (w === null) delete widths[side]; else widths[side] = limit(side, w);
    try { localStorage.setItem(KEY, JSON.stringify(widths)); } catch (e) { /* not remembered */ }
    apply();
  }

  Object.entries(handles).forEach(([side, h]) => {
    h.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      h.setPointerCapture(e.pointerId);
      document.documentElement.classList.add('pane-resizing');
      const startX = e.clientX, startW = pane(side).getBoundingClientRect().width;
      const move = (ev) => {
        const dx = ev.clientX - startX;
        widths[side] = limit(side, startW + (side === 'left' ? dx : -dx));
        apply();
      };
      const up = () => {
        h.removeEventListener('pointermove', move);
        document.documentElement.classList.remove('pane-resizing');
        set(side, widths[side] || startW);
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up, { once: true });
      h.addEventListener('pointercancel', up, { once: true });
    });
    h.addEventListener('dblclick', () => set(side, null));
    h.addEventListener('keydown', (e) => {
      const w = pane(side).getBoundingClientRect().width;
      const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft', shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
      if (e.key === grow) set(side, w + STEP);
      else if (e.key === shrink) set(side, w - STEP);
      else if (e.key === 'Home') set(side, null);
      else return;
      e.preventDefault();
    });
  });

  new ResizeObserver(place).observe(main);
  [left, middle, right].forEach((el) => new ResizeObserver(place).observe(el));
  window.addEventListener('resize', place);
  apply();
})();
