// Small progressive enhancements: scroll reveal, HUD clock, footer year.
(() => {
  const els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.15 });
    els.forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); });
  } else {
    els.forEach((el) => el.classList.add('in'));
  }

  const clock = document.getElementById('clock');
  if (clock) {
    const tick = () => { clock.textContent = new Date().toTimeString().slice(0, 8); };
    tick(); setInterval(tick, 1000);
  }

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
