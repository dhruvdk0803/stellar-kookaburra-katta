/** Requests to our own server. The sign-in cookie travels along by itself. */
export class ApiError extends Error {
  status: number;
  body: Record<string, unknown>;
  constructor(status: number, message: string, body: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON, except FormData, which is sent as it is. */
  body?: unknown;
}

const NO_CONNECTION = 'We couldn’t reach the shop. Check your internet connection and try again.';

export async function api<T>(path: string, { method = 'GET', body }: ApiOptions = {}): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined || isForm ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, NO_CONNECTION);
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data !== null) return data as T;
  const message = data && typeof data.error === 'string' ? data.error : 'Something went wrong on our side. Please try again.';
  throw new ApiError(response.status, message, data ?? {});
}
