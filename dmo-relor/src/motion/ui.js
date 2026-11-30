import { MOTION } from '../config.js';

const { gsap, ScrollTrigger } = window;

// Entrance spec: 0.6s fade + 0.4s upward motion, staggered.
export function enter(els, opts = {}) {
  const tl = gsap.timeline(opts);
  tl.fromTo(els, { opacity: 0 }, { opacity: 1, duration: MOTION.fade, ease: 'power1.out', stagger: MOTION.stagger }, 0)
    .fromTo(els, { y: MOTION.riseDistance }, { y: 0, duration: MOTION.rise, ease: 'power2.out', stagger: MOTION.stagger }, 0);
  return tl;
}

// Side panels: 0.6s fade while sliding in from the left or right.
export function slideIn(el, fromX, opts = {}) {
  // Phones: rise instead of sliding sideways, so nothing ever sits outside the viewport and causes sideways scroll.
  const from = window.innerWidth < 768 ? { opacity: 0, y: MOTION.riseDistance } : { opacity: 0, x: fromX };
  return gsap.fromTo(el, from, { opacity: 1, x: 0, y: 0, duration: MOTION.fade, ease: 'power3.out', ...opts });
}

export function wireEntrances(sections) {
  sections.forEach((sec, i) => {
    const els = sec.querySelectorAll('[data-enter]');
    if (els.length) {
      if (i === 0) enter(els, { delay: 0.35 });
      else enter(els, { scrollTrigger: { trigger: sec, start: 'top 55%', toggleActions: 'play none none reverse' } });
    }
    sec.querySelectorAll('[data-slide]').forEach((el, k) => {
      slideIn(el, el.dataset.slide === 'right' ? 80 : -80, { delay: k * 0.15, scrollTrigger: { trigger: sec, start: 'top 45%', toggleActions: 'play none none reverse' } });
    });
  });
  // Hero CTA drifts upward as the visitor starts to scroll.
  gsap.to('#cta-wrap', { y: -110, ease: 'none', scrollTrigger: { trigger: sections[0], start: 'top top', end: 'bottom top', scrub: true } });
  ScrollTrigger.refresh();
}
