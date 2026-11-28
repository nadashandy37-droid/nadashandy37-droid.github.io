// Easter egg: tap the logo 5 times quickly to open the hidden game page.
(() => {
  const logo = document.getElementById('logo');
  let taps = 0, timer;
  logo.addEventListener('click', () => {
    taps++;
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 1500);
    if (taps >= 5) { taps = 0; location.href = 'fannan.html'; }
  });
})();
