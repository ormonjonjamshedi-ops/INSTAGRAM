// Every request to the server goes through api(). Example: await api<{ user: Me }>('/me')

const TIME_LIMIT = 60_000; // the free server needs about a minute to wake up

/** The server said no. `code` is the reason, `fields` are the bad fields of a form. */
export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;

  constructor(status: number, code: string, fields: Record<string, string> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** `body` is an object (sent as JSON) or a file. */
type Options = { method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown };

export async function api<T = void>(path: string, { method, body }: Options = {}): Promise<T> {
  const isFile = body instanceof Blob;
  try {
    const response = await fetch(`/api${path}`, {
      method: method ?? 'GET',
      headers: body === undefined ? undefined : { 'Content-Type': isFile ? body.type : 'application/json' },
      body: body === undefined || isFile ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(TIME_LIMIT),
    });
    if (response.status === 204) return undefined as T;

    const answer = await response.json();
    if (response.ok) return answer as T;
    throw new ApiError(response.status, answer.error.code, answer.error.fields);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // No connection, no answer in time, or a page instead of JSON: our server did not answer.
    throw new ApiError(0, 'NO_ANSWER');
  }
}
