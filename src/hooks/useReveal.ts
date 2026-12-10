'use client';

import { useEffect } from 'react';

/** Bo'limlar ekranga kirganda silliq paydo bo'lishi (.rv -> .rv.vis) */
export default function useReveal() {
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const els = document.querySelectorAll<HTMLElement>(
      'main section .card, main section h2, .step, .plan, .wc, .stats>div, .hero > *'
    );
    const io = new IntersectionObserver(
      (es) => {
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('vis');
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    els.forEach((el, i) => {
      el.classList.add('rv');
      el.style.transitionDelay = (i % 4) * 70 + 'ms';
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
}
