// tips.js - the (i) buttons that hold the notes and instructions, so the page itself shows content.
// Markup (written in the HTML, or made with infoTip() in the page scripts):
//   <span class="info-tip"><button type="button" class="info-btn" aria-expanded="false" aria-label="Instructions">i</button>
//     <span class="info-pop" role="note" hidden>…text…</span></span>
// A click (or Enter / Space) opens the note under its button; a second click, a click elsewhere or Esc closes it.
// Only one note is open at a time. The note is kept inside the window on narrow screens.
(function () {
  const tr = window.tr || ((s) => s);
  // HTML for a tip; parts are the paragraphs of the note (already escaped / translated HTML)
  window.infoTip = function (parts, label) {
    const body = (Array.isArray(parts) ? parts : [parts]).filter(Boolean).map((p) => `<span class="info-p">${p}</span>`).join('');
    const name = label || tr('Instructions');
    return `<span class="info-tip"><button type="button" class="info-btn" aria-expanded="false" aria-label="${name}" title="${name}">i</button>`
      + `<span class="info-pop" role="note" hidden>${body}</span></span>`;
  };

  let open = null;
  function close() {
    if (!open) return;
    open.querySelector('.info-btn').setAttribute('aria-expanded', 'false');
    open.querySelector('.info-pop').hidden = true;
    open = null;
  }
  function show(tip) {
    close();
    const btn = tip.querySelector('.info-btn'), pop = tip.querySelector('.info-pop');
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    open = tip;
    // under the button, moved left if it would run off the right edge of the window
    pop.style.left = '0px';
    const r = pop.getBoundingClientRect(), room = document.documentElement.clientWidth - 8;
    if (r.right > room) pop.style.left = Math.max(8 - tip.getBoundingClientRect().left, room - r.right) + 'px';
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.info-btn');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();   // a tip inside a <summary> or a clickable row does not also fold or select it
      const tip = btn.closest('.info-tip');
      if (open === tip) close(); else show(tip);
      return;
    }
    if (open && !open.contains(e.target)) close();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) { const b = open.querySelector('.info-btn'); close(); b.focus(); }
  });
  window.addEventListener('resize', close);
})();
