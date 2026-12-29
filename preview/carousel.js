// Work carousels: one per project, with arrows, dots, swipe and a full-size view.
(() => {
  const lb = document.querySelector('[data-lightbox]');
  const lbImg = lb ? lb.querySelector('[data-lb-img]') : null;

  function openBox(src, alt) {
    if (!lb || !lbImg || !src) return;
    lbImg.src = src;
    lbImg.alt = alt || '';
    lb.hidden = false;
    document.body.classList.add('no-scroll');
  }
  function closeBox() {
    if (!lb) return;
    lb.hidden = true;
    lbImg.removeAttribute('src');
    document.body.classList.remove('no-scroll');
  }
  if (lb) {
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.closest('[data-lb-close]')) closeBox();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lb.hidden) closeBox();
    });
  }

  document.querySelectorAll('[data-carousel]').forEach((root) => {
    const track = root.querySelector('[data-track]');
    const slides = Array.from(track.querySelectorAll('.cs-slide'));
    const dotsBox = root.parentElement.querySelector('[data-dots]');
    const prevBtn = root.querySelector('[data-prev]');
    const nextBtn = root.querySelector('[data-next]');
    if (slides.length < 2) return;

    let index = 0;
    let syncing = false;
    let syncTimer = null;

    slides.forEach((slide, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'dot';
      dot.setAttribute('aria-label', 'الشريحة ' + (i + 1));
      dot.addEventListener('click', () => { go(i); });
      if (dotsBox) dotsBox.appendChild(dot);
    });
    const dots = dotsBox ? Array.from(dotsBox.children) : [];

    function paint() {
      dots.forEach((d, i) => d.classList.toggle('is-on', i === index));
    }

    // Distance the slide sits from the start edge of the track (right edge in RTL).
    function offsetOf(i) {
      const box = track.getBoundingClientRect();
      const r = slides[i].getBoundingClientRect();
      return r.right - box.right;
    }

    function go(i) {
      index = (i + slides.length) % slides.length;
      syncing = true;
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => { syncing = false; }, 700);
      track.scrollBy({ left: offsetOf(index), behavior: 'smooth' });
      paint();
    }

    function nearest() {
      let best = 0;
      let bestD = Infinity;
      slides.forEach((slide, i) => {
        const d = Math.abs(offsetOf(i));
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    }

    let frame;
    track.addEventListener('scroll', () => {
      if (syncing) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const i = nearest();
        if (i !== index) { index = i; paint(); }
      });
    }, { passive: true });

    if (prevBtn) prevBtn.addEventListener('click', () => go(index - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => go(index + 1));

    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { go(index + 1); }
      if (e.key === 'ArrowRight') { go(index - 1); }
    });

    // drag with a mouse (touch scrolls natively)
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startScroll = 0;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startScroll = track.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) moved = true;
      track.scrollLeft = startScroll + dx;
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      go(nearest());
      setTimeout(() => { moved = false; }, 50);
    });

    slides.forEach((slide) => {
      slide.addEventListener('click', () => {
        if (moved) return;
        const img = slide.querySelector('img');
        openBox(slide.querySelector('img').getAttribute('data-full'), img.alt);
      });
    });

    paint();
  });
})();
