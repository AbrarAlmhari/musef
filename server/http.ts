/** Shared request helpers. Nothing here logs request bodies: they can hold photos or health details. */

export type ErrorCode =
  | 'bad_request'
  | 'too_large'
  | 'wrong_site'
  | 'access_needed'
  | 'wrong_code'
  | 'visitor_limit'
  | 'daily_limit'
  | 'ai_busy'
  | 'ai_unavailable'
  | 'not_configured';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly retryAfter?: number,
  ) {
    super(code);
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
}

/** Turns any thrown error into a safe answer. Only our own short codes ever reach the browser. */
export function route(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      return await handler(req);
    } catch (error) {
      if (error instanceof HttpError) {
        const headers: Record<string, string> = error.retryAfter ? { 'retry-after': String(error.retryAfter) } : {};
        return json({ error: error.code }, error.status, headers);
      }
      console.error('Unexpected server error:', error instanceof Error ? error.name : 'unknown');
      return json({ error: 'ai_unavailable' }, 500);
    }
  };
}

/** Browsers always send Origin on POST, and pages on other sites cannot fake it. */
export function requireSameSite(req: Request): void {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host;
  let originHost = '';
  try {
    originHost = origin ? new URL(origin).host : '';
  } catch {
    // handled below: an unreadable origin never matches
  }
  if (!originHost || originHost !== host) throw new HttpError(403, 'wrong_site');
}

/** Reads JSON but stops as soon as the body passes the limit, whatever content-length claims. */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new HttpError(415, 'bad_request');
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) throw new HttpError(413, 'too_large');
  if (!req.body) throw new HttpError(400, 'bad_request');

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, 'too_large');
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'bad_request');
  }
}

export function clientIp(req: Request): string {
  return req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
}

/** Only `npm run dev` sets this. Anywhere else the strict online rules apply. */
export const isLocal = () => process.env.MUSEF_LOCAL === '1' && !process.env.VERCEL;
