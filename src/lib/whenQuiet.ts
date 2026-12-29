/**
 * Runs something useful but not urgent once the page and its photos have
 * arrived and the browser has a free moment. Returns a function that calls it off.
 */
export const whenQuiet = (work: () => void): (() => void) => {
  let off = false;
  const once = () => { if (!off) { off = true; work(); } };
  const go = () => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(once, { timeout: 2000 });
    else window.setTimeout(once, 300);
  };
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  // A photo that never finishes must not hold everything up.
  const latest = window.setTimeout(once, 8000);
  return () => { off = true; window.clearTimeout(latest); window.removeEventListener('load', go); };
};
