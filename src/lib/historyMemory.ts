/**
 * Remembers small things about each step in the browser history (how far the
 * page was scrolled, how many products were showing), so Back returns people to
 * exactly where they were. Kept for this tab only, and it survives a reload.
 */
const STORAGE_KEY = 'katta-history';
const MAX_ENTRIES = 300;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export class HistoryMemory {
  private entries: Map<string, unknown>;
  private storage: Store | null;

  constructor(storage: Store | null) {
    this.storage = storage;
    let saved: unknown = null;
    try { saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null'); } catch { /* unreadable: start fresh */ }
    this.entries = new Map(Array.isArray(saved) ? saved.filter((row): row is [string, unknown] => Array.isArray(row) && typeof row[0] === 'string') : []);
  }

  get<T>(id: string): T | undefined {
    return this.entries.get(id) as T | undefined;
  }

  set(id: string, value: unknown): void {
    // Written last means kept longest.
    this.entries.delete(id);
    this.entries.set(id, value);
    if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
  }

  /** Forgets everything about one history step. */
  forget(key: string): void {
    for (const id of [...this.entries.keys()]) if (id.startsWith(`${key}|`)) this.entries.delete(id);
  }

  save(): void {
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify([...this.entries])); } catch { /* private browsing or full */ }
  }
}

const storage = (() => { try { return typeof window === 'undefined' ? null : window.sessionStorage; } catch { return null; } })();
export const historyMemory = new HistoryMemory(storage);

if (typeof window !== 'undefined') {
  // Typing an address or opening a link starts afresh. Only a reload, or coming back
  // from another website, continues an earlier step. "default" is the router's name for the first step.
  const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (entry?.type === 'navigate' && !window.history.state?.key) historyMemory.forget('default');
  window.addEventListener('pagehide', () => historyMemory.save());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') historyMemory.save(); });
}
