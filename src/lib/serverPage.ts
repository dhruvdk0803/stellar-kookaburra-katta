/**
 * The hand-over between the server and the browser. The server draws a page for
 * an unknown visitor and puts the data it used inside; the browser takes over
 * from exactly that, and only then adds what it alone knows, such as the cart.
 */
export const PAGE_DATA_ID = 'page-data';
export type PageData = { key: unknown[]; data: unknown }[];

const root = typeof document === 'undefined' ? null : document.getElementById('root');
/** True on the server, and in a browser that received a page the server had drawn. */
export const drawnByServer = typeof document === 'undefined' || Boolean(root?.firstElementChild);

/** Turns true once the browser has taken over the page; until then it must draw what the server drew. */
export const handover = { done: !drawnByServer };
const waiting = new Set<() => void>();
/** Runs something only the browser can know (the saved cart) as soon as the page is taken over. */
export const afterHandover = (work: () => void): void => { if (handover.done) work(); else waiting.add(work); };
export const finishHandover = (): void => {
  handover.done = true;
  waiting.forEach((work) => work());
  waiting.clear();
};
/** The title of the page being drawn, for the server. */
export const serverHead = { title: '' };

export const readPageData = (): PageData => {
  try {
    const parsed: unknown = JSON.parse(document.getElementById(PAGE_DATA_ID)?.textContent ?? '[]');
    return Array.isArray(parsed) ? parsed as PageData : [];
  } catch { return []; }
};
