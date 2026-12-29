import { useEffect, useId, useRef } from 'react';

/**
 * While a photo or editor covers the page, Back closes it instead of leaving
 * the page. It adds one step to the browser history without changing the
 * address, and takes it away again when the cover is closed another way.
 */
export function useBackToClose(open: boolean, onClose: () => void) {
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const arm = () => window.history.pushState({ ...window.history.state, overlay: id }, '');
    const onBack = () => {
      if (window.history.state?.overlay === id) return;
      // Armed again first: an editor may ask about unsaved changes and stay open.
      arm();
      close.current();
    };
    arm();
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
      if (window.history.state?.overlay === id) window.history.back();
    };
  }, [open, id]);
}
