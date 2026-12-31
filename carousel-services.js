// Services carousel: swipe, arrows, dots and a slide counter.
(() => {
  const root = document.querySelector('[data-csl]');
  if (!root) return;
  const track = root.querySelector('[data-csl-track]');
  const slides = Array.from(track.querySelectorAll('[data-csl-slide]'));
  const dotsBox = root.querySelector('[data-csl-dots]');
  const counter = root.querySelector('[data-csl-cur]');
  const prevBtn = root.querySelector('[data-csl-prev]');
  const nextBtn = root.querySelector('[data-csl-next]');
  if (!slides.length) return;

  const arabic = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  let index = 0;
  let ticking = false;

  slides.forEach((slide, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'dot';
    dot.setAttribute('aria-label', 'الشريحة ' + arabic(i + 1));
    dot.addEventListener('click', () => { go(i); });
    dotsBox.appendChild(dot);
  });
  const dots = Array.from(dotsBox.children);

  function paint() {
    dots.forEach((d, i) => d.classList.toggle('is-on', i === index));
    if (counter) counter.textContent = arabic(index + 1);
  }

  // How far a slide sits from the start edge of the track (right edge in RTL).
  function offsetOf(i) {
    const box = track.getBoundingClientRect();
    const r = slides[i].getBoundingClientRect();
    return r.right - box.right;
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

  function go(i) {
    index = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollBy({ left: offsetOf(index), behavior: 'smooth' });
    paint();
  }

  function sync() {
    const n = nearest();
    if (n !== index) { index = n; paint(); }
  }

  track.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; sync(); });
  }, { passive: true });

  if (prevBtn) prevBtn.addEventListener('click', () => { go(index - 1); });
  if (nextBtn) nextBtn.addEventListener('click', () => { go(index + 1); });

  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index + 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index - 1); }
  });

  paint();
})();
