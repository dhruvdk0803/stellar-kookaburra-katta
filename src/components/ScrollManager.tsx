import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { historyMemory } from '@/lib/historyMemory';

// Long enough for the product list to arrive on a slow mobile connection.
const GIVE_UP_AFTER = 20_000;
// A swipe back on a phone or touchpad goes on for a moment after the page has changed.
const GESTURE_TAIL = 500;
// Safari moves the page itself shortly after a swipe, so the place is held a little longer than it takes to get there.
const HOLD_CHECKS = 10;

/** Scrolls to `target` as soon as the page is tall enough, unless the visitor starts scrolling first. */
const returnTo = (target: number, onDone: () => void): (() => void) => {
  const started = performance.now();
  let timer = 0;
  let steady = 0;
  const signals = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
  const finish = () => {
    window.clearTimeout(timer);
    signals.forEach((name) => window.removeEventListener(name, onSignal));
    onDone();
  };
  const onSignal = () => { if (performance.now() - started > GESTURE_TAIL) finish(); };
  const attempt = () => {
    const reachable = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.min(target, Math.max(0, reachable)));
    // Products may still be arriving and move things about, so it has to hold still first.
    const settled = reachable >= target - 2 && !document.querySelector('main [aria-busy="true"]');
    steady = settled ? steady + 1 : 0;
    if (steady >= HOLD_CHECKS || performance.now() - started > GIVE_UP_AFTER) finish();
    else timer = window.setTimeout(attempt, 60);
  };
  signals.forEach((name) => window.addEventListener(name, onSignal, { passive: true }));
  attempt();
  return finish;
};

/**
 * Where the page is scrolled to after each step: a new page starts at the top,
 * Back and Forward return to where the visitor was. A link or filter that must
 * not move the page passes `state: { keepScroll: true }`.
 */
const ScrollManager = () => {
  const location = useLocation();
  const type = useNavigationType();
  const page = location.pathname + location.search;
  const id = `${location.key}|scroll|${page}${location.hash}`;
  const current = useRef<{ id: string; page: string; hash: string } | null>(null);
  const cancel = useRef<(() => void) | null>(null);

  useEffect(() => {
    // The browser's own version runs before the products have loaded and lands in the wrong place.
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const remember = () => { if (current.current && !cancel.current) historyMemory.set(current.current.id, Math.round(window.scrollY)); };
    window.addEventListener('scroll', remember, { passive: true });
    // Scroll events can lag behind on a busy phone, so the place is also noted just before leaving.
    window.addEventListener('click', remember, true);
    window.addEventListener('popstate', remember, true);
    window.addEventListener('pagehide', remember, true);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('click', remember, true);
      window.removeEventListener('popstate', remember, true);
      window.removeEventListener('pagehide', remember, true);
    };
  }, []);

  useLayoutEffect(() => {
    const last = current.current;
    if (last?.id === id) return;
    cancel.current?.();
    current.current = { id, page, hash: location.hash };
    // A link to a part of this same page: the browser has already moved there.
    if (last && last.page === page && type === 'POP' && location.hash && location.hash !== last.hash) return;

    if (type === 'POP') {
      const target = historyMemory.get<number>(id) ?? 0;
      if (target > 0) {
        let done = false;
        const stop = returnTo(target, () => { done = true; cancel.current = null; });
        cancel.current = done ? null : stop;
      } else if (last) window.scrollTo(0, 0);
    } else if ((location.state as { keepScroll?: boolean } | null)?.keepScroll) {
      historyMemory.set(id, Math.round(window.scrollY));
    } else {
      window.scrollTo(0, 0);
    }
  }, [id, page, type, location.hash, location.state]);

  return null;
};

export default ScrollManager;
