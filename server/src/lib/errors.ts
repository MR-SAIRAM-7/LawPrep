/** An error with an HTTP status, safe to show to API clients. */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly code = 'error',
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`, 'not_found');
export const badRequest = (message: string) => new HttpError(400, message, 'bad_request');
export const conflict = (message: string) => new HttpError(409, message, 'conflict');

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));
