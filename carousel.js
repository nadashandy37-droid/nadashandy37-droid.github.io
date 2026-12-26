// Work slider: arrows, drag, gentle autoplay, and a full-size view.
(() => {
  const root = document.querySelector('[data-slider]');
  if (!root) return;
  const track = root.querySelector('[data-track]');
  const slides = Array.from(track.querySelectorAll('.slide'));
  const dotsBox = root.querySelector('[data-dots]');
  const prevBtn = root.querySelector('[data-prev]');
  const nextBtn = root.querySelector('[data-next]');
  const lb = document.querySelector('[data-lightbox]');
  const lbImg = lb ? lb.querySelector('[data-lb-img]') : null;

  let index = 0;
  let timer = null;
  let paused = false;
  let resumeTimer = null;
  let syncing = false;
  let syncTimer = null;

  slides.forEach((slide, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'dot';
    dot.setAttribute('aria-label', 'Go to slide ' + (i + 1));
    dot.addEventListener('click', () => { go(i); hold(); });
    dotsBox.appendChild(dot);
  });
  const dots = Array.from(dotsBox.children);

  function paint() {
    dots.forEach((d, i) => d.classList.toggle('is-on', i === index));
  }

  // Distance the slide sits from the start edge of the track (right edge in RTL).
  function offsetOf(i) {
    const box = track.getBoundingClientRect();
    const r = slides[i].getBoundingClientRect();
    return r.right - box.right;
  }

  function go(i, smooth = true) {
    index = (i + slides.length) % slides.length;
    const dx = offsetOf(index);
    syncing = true;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncing = false; }, 800);
    track.scrollBy({ left: dx, behavior: smooth ? 'smooth' : 'auto' });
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

  prevBtn.addEventListener('click', () => { go(index - 1); hold(); });
  nextBtn.addEventListener('click', () => { go(index + 1); hold(); });

  function tick() {
    if (!paused) go(index + 1);
  }
  function start() {
    clearInterval(timer);
    timer = setInterval(tick, 5000);
  }
  function pause() { paused = true; }
  function resume() { paused = false; }
  function hold() {
    pause();
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(resume, 8000);
  }

  root.addEventListener('pointerenter', pause);
  root.addEventListener('pointerleave', resume);
  root.addEventListener('focusin', pause);
  root.addEventListener('focusout', resume);
  root.addEventListener('touchstart', hold, { passive: true });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { go(index + 1); hold(); }
    if (e.key === 'ArrowRight') { go(index - 1); hold(); }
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
    pause();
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
    hold();
  });

  // full size view
  function openBox(src, alt) {
    if (!lb || !lbImg) return;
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
  slides.forEach((slide) => {
    slide.addEventListener('click', () => {
      if (moved) return;
      openBox(slide.getAttribute('data-src'), slide.querySelector('img').alt);
    });
  });
  if (lb) {
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.closest('[data-lb-close]')) closeBox();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lb.hidden) closeBox();
    });
  }

  paint();
  start();
})();
