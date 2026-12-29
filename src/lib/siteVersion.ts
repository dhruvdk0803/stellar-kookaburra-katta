/**
 * Spots that a newer version of the website has been published. A tab can stay
 * open for days, and until it is loaded again it keeps running the old one.
 */

/** The main script's fingerprinted name, which changes with every version. */
export const versionIn = (html: string): string | null => /\/assets\/(index-[\w-]+\.js)/.exec(html)?.[1] ?? null;

/** Pages where a reload could interrupt something. */
const BUSY = /^\/(checkout|payment-status|confirm-email|reset-password)(\/|$)/;
export const mayReload = (path: string): boolean => !BUSY.test(path);
