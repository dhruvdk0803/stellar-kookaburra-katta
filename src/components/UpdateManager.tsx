import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { mayReload, versionIn } from '@/lib/siteVersion';

const CHECK_EVERY = 5 * 60_000;
const NOT_AGAIN_FOR = 60_000;
const RELOADED_AT = 'katta-reloaded';

/** Loads the page again, but never twice in a row: a fault must not become an endless loop. */
const reloadOnce = (): boolean => {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < NOT_AGAIN_FOR) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch { return false; }
  window.location.reload();
  return true;
};

/**
 * Moves an open tab to the newest version of the website. It looks now and
 * then, and swaps when the visitor opens another page, so nothing they are
 * reading or typing is interrupted. The cart and the way back are kept.
 */
const UpdateManager = () => {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const outdated = useRef(false);

  useEffect(() => {
    const running = versionIn(document.documentElement.outerHTML);
    // Part of a page belongs to a version that is no longer on the server.
    const onMissing = (event: Event) => { if (reloadOnce()) event.preventDefault(); };
    window.addEventListener('vite:preloadError', onMissing);
    if (!running) return () => window.removeEventListener('vite:preloadError', onMissing);

    let checkedAt = Date.now();
    const check = async () => {
      if (document.hidden || outdated.current || Date.now() - checkedAt < 30_000) return;
      checkedAt = Date.now();
      try {
        const latest = versionIn(await (await fetch('/api/version', { cache: 'no-store' })).text());
        outdated.current = Boolean(latest) && latest !== running;
      } catch { /* offline: try again later */ }
    };
    const timer = window.setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('vite:preloadError', onMissing);
    };
  }, []);

  useEffect(() => {
    if (outdated.current && type === 'PUSH' && mayReload(pathname)) reloadOnce();
  }, [key, pathname, type]);

  return null;
};

export default UpdateManager;
