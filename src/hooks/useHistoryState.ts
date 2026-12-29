import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { historyMemory } from '@/lib/historyMemory';
import { handover } from '@/lib/serverPage';

/**
 * Like useState, but the value belongs to this step in the browser history:
 * leave the page and press Back, and it is as you left it. A fresh visit, or a
 * new filter in the address, starts from `initial`.
 */
export function useHistoryState<T>(name: string, initial: T): [T, (value: T | ((current: T) => T)) => void] {
  const { key, pathname, search, hash } = useLocation();
  const page = pathname + search;
  const id = `${key}|${name}|${page}`;
  // After a reload the server has drawn the page without this, so it is filled in right after the first drawing.
  const [late] = useState(() => !handover.done);
  const [held, setHeld] = useState(() => ({ id, page, value: (late ? undefined : historyMemory.get<T>(id)) ?? initial }));
  useEffect(() => {
    const saved = late ? historyMemory.get<T>(id) : undefined;
    if (saved !== undefined) setHeld({ id, page, value: saved });
    // Only for the first drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Jumping to a part of the same page (#reviews) is a new step, but nothing the visitor chose has changed.
  const carried = held.id !== id && held.page === page && Boolean(hash);
  const value = held.id === id || carried ? held.value : historyMemory.get<T>(id) ?? initial;

  const set = useCallback((next: T | ((current: T) => T)) => {
    setHeld((current) => {
      const before = current.id === id ? current.value : historyMemory.get<T>(id) ?? initial;
      const after = typeof next === 'function' ? (next as (current: T) => T)(before) : next;
      historyMemory.set(id, after);
      return { id, page, value: after };
    });
  }, [id, page, initial]);
  useEffect(() => { if (carried) set(value); }, [carried, set, value]);
  return [value, set];
}
