// Opens one panel at a time based on the URL hash (#about, #research, ...).
// Works with back/forward, deep links, and Escape to close. No libraries.
(() => {
  const panels = [...document.querySelectorAll('.panel')];
  const ids = new Set(panels.map(p => p.id));

  panels.forEach(p => {
    const btn = document.createElement('button');
    btn.className = 'close';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Close');
    btn.textContent = '×';
    btn.addEventListener('click', close);
    p.prepend(btn);
  });

  // "← Previous · Next →" links at the bottom of each section, in menu order.
  const order = [...document.querySelectorAll('nav a[href^="#"]')]
    .map(a => ({ id: a.hash.slice(1), label: a.textContent.trim() }))
    .filter(s => ids.has(s.id));
  order.forEach((s, i) => {
    const pager = document.createElement('div');
    pager.className = 'pager';
    const link = (t, cls, text) => {
      const a = document.createElement('a');
      a.href = '#' + t.id; a.className = cls; a.textContent = text;
      pager.append(a);
    };
    if (order[i - 1]) link(order[i - 1], 'prev', '← ' + order[i - 1].label);
    if (order[i + 1]) link(order[i + 1], 'next', order[i + 1].label + ' →');
    document.getElementById(s.id).append(pager);
  });

  let current = '';   // id of the open panel, '' on the homepage
  let last = '';      // last panel shown, so focus can return to its menu item
  let depth0 = 0;     // sections stepped through since the homepage (0 = unknown)
  let closing = false; // ignore a second × click / Escape while history is stepping back

  function show(e) {
    closing = false;
    const id = location.hash.slice(1);
    const open = ids.has(id);
    // Remember how many sections were opened since leaving the homepage
    // (via the menu, then the prev/next links), so × can step all the way
    // back in history instead of leaving those sections behind the Back button.
    if (open && e && !history.state) {
      const depth = current === '' ? 1 : depth0 && depth0 + 1;
      if (depth) history.replaceState({ fromHome: true, depth }, '', location.href);
    }
    depth0 = history.state?.depth || 0;
    document.body.classList.toggle('is-open', open);
    panels.forEach(p => { p.hidden = p.id !== id; });
    if (open) {
      window.scrollTo(0, 0);
      document.getElementById(id).querySelector('h2').focus({ preventScroll: true });
      last = id;
    } else if (current) {
      (document.querySelector(`nav a[href="#${last}"], .mark-link[href="#${last}"]`) || document.querySelector('nav a'))?.focus();
    }
    current = open ? id : '';
  }

  function close() {
    if (closing || !ids.has(location.hash.slice(1))) return;
    if (history.state?.fromHome) {
      closing = true;
      history.go(-(history.state.depth || 1));
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      show();
    }
  }

  // Photo lightbox: opens the large image only when a thumbnail is clicked.
  const box = document.getElementById('lightbox');
  const boxImg = box.querySelector('img');
  const boxCap = box.querySelector('p');
  const galleryLinks = [...document.querySelectorAll('.gallery a')];
  let at = -1;   // index in the gallery of the photo shown, -1 if not from the gallery
  function openPhoto(a) {
    const thumb = a.querySelector('img');
    boxImg.src = a.getAttribute('href');
    boxImg.alt = thumb.alt;
    boxCap.textContent = a.dataset.caption || a.parentElement.querySelector('span, figcaption')?.textContent || '';
    at = galleryLinks.indexOf(a);
    box.classList.toggle('stepping', at >= 0);   // arrows only for gallery photos
    if (!box.open) { box.showModal(); box.focus(); }   // focus the viewer, not the ×
  }
  const step = d => { if (at >= 0) openPhoto(galleryLinks[(at + d + galleryLinks.length) % galleryLinks.length]); };
  box.querySelector('.prev').addEventListener('click', () => step(-1));
  box.querySelector('.next').addEventListener('click', () => step(1));
  document.querySelectorAll('.gallery a, a.zoom').forEach(a => {
    a.addEventListener('click', e => { e.preventDefault(); openPhoto(a); });
  });
  // Left/right arrow keys step through the gallery photos.
  box.addEventListener('keydown', e => {
    if (at < 0 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  });
  box.querySelector('.close').addEventListener('click', () => box.close());
  box.addEventListener('click', e => { if (e.target === box) box.close(); });
  box.addEventListener('close', () => { boxImg.removeAttribute('src'); });

  panels.forEach(p => p.querySelector('h2').setAttribute('tabindex', '-1'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.repeat && !box.open) close(); });
  document.addEventListener('click', e => {
    if (box.open) return;
    if (document.body.classList.contains('is-open') && !e.target.closest('.panel, nav, dialog, .foot')) close();
  });
  window.addEventListener('hashchange', show);

  // Links to other sites, and PDFs, open in a new tab.
  document.querySelectorAll('a[href]').forEach(a => {
    if ((a.protocol.startsWith('http') && a.host !== location.host) || /\.pdf$/i.test(a.pathname)) {
      a.target = '_blank'; a.rel = 'noopener';
    }
  });

  // Start the homepage line animation only once the font and the two
  // homepage images are ready, so it plays smoothly in a fresh tab too.
  const decode = src => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); };
  Promise.race([
    Promise.all([
      document.fonts ? document.fonts.ready : null,
      document.querySelector('.mark')?.decode().catch(() => {}),
      decode('img/bg-kmarxianus.webp'),
    ]),
    new Promise(r => setTimeout(r, 1000)),
  ]).then(() => {
    requestAnimationFrame(() => requestAnimationFrame(() =>
      document.documentElement.classList.remove('loading')));
    // Prepare the gel background behind the sections ahead of the first opening
    setTimeout(() => decode('img/bg-gel.webp'), 1800);
  });

  // Section images are lazy, so they would pop in when a section opens.
  // Once the homepage intro has finished, fetch them quietly in the
  // background; gallery thumbnails are fetched when the portrait is pointed at.
  const warm = sel => document.querySelectorAll(sel).forEach(i => { i.loading = 'eager'; });
  if (!navigator.connection?.saveData) {   // skip when the visitor has data saver on
    window.addEventListener('load', () => setTimeout(() =>
      (window.requestIdleCallback || setTimeout)(() => warm('.panel:not(#gallery) img[loading="lazy"]')), 1800));
  }
  const mark = document.querySelector('.mark-link');
  ['pointerenter', 'focus', 'touchstart'].forEach(ev =>
    mark?.addEventListener(ev, () => warm('#gallery img[loading="lazy"]'), { once: true, passive: true }));

  // Clicking the portrait: a short pulse while the first gallery thumbnails
  // finish loading (at least 0.35 s, at most 0.8 s), then the gallery opens.
  mark?.addEventListener('click', e => {
    if (location.hash === '#gallery' || mark.classList.contains('opening')) return;
    e.preventDefault();
    warm('#gallery img[loading="lazy"]');
    mark.classList.add('opening');
    const first = [...document.querySelectorAll('#gallery img')].slice(0, 9);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    Promise.all([
      wait(350),
      Promise.race([Promise.all(first.map(i => i.decode().catch(() => {}))), wait(800)]),
    ]).then(() => {
      mark.classList.remove('opening');
      location.hash = 'gallery';
    });
  });

  // Printing: open every fold-out and load every image, then put the
  // fold-outs back as they were afterwards.
  let reopened = [];
  window.addEventListener('beforeprint', () => {
    reopened = [...document.querySelectorAll('details:not([open])')];
    reopened.forEach(d => { d.open = true; });
    warm('img[loading="lazy"]');
  });
  window.addEventListener('afterprint', () => { reopened.forEach(d => { d.open = false; }); reopened = []; });

  show();
})();
