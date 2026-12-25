/** An error whose message is safe and useful to show to the customer. */
export class HttpError extends Error {
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} was not found.`);

const DATABASE_MESSAGES: Record<string, (error: { message: string; constraint?: string; detail?: string }) => HttpError> = {
  // Raised on purpose by our own rules, so the wording is already for people.
  P0001: (error) => new HttpError(400, error.message),
  P0002: (error) => new HttpError(404, error.message),
  PT409: (error) => new HttpError(409, error.message),
  '23505': (error) => new HttpError(409, /slug/.test(error.constraint ?? '') ? 'That web address is already used.' : /name/.test(error.constraint ?? '') ? 'That name is already used.' : 'That already exists.'),
  '23503': () => new HttpError(409, 'Something else still uses this, or it no longer exists.'),
  '23514': (error) => new HttpError(400, error.constraint ? 'One of the values is not allowed.' : error.message),
  '22P02': () => new HttpError(400, 'That id is not valid.'),
};

/** Turns a database refusal into a clear answer; anything unexpected stays unexpected. */
export const fromDatabase = (error: unknown): unknown => {
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
  return DATABASE_MESSAGES[code]?.(error as { message: string }) ?? error;
};
