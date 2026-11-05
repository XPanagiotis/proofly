// Small helpers shared by the route handlers. Pure (no `server-only`): the route logic in
// app/lib/server/*.ts throws HttpError, and the handlers turn it into a JSON response.

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

/**
 * Runs a handler body. HttpError → its status and message; anything else → 500 with a generic
 * message (the real error is logged on the server, never sent: it may contain an RPC URL).
 */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return jsonError(e.status, e.message);
    console.error(e instanceof Error ? e.message : e);
    return jsonError(500, "Internal error");
  }
}

/**
 * The client IP for rate limits: the first x-forwarded-for entry (set by Vercel), else x-real-ip.
 * Outside Vercel these headers can be forged (open finding of Phase 2).
 */
export function clientIp(request: { headers: Headers }): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

/** Parses a JSON body or throws 400. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
}

/** Returns obj[key] if it is a string, else throws 400. */
export function stringField(body: unknown, key: string): string {
  const v =
    body && typeof body === "object"
      ? (body as Record<string, unknown>)[key]
      : undefined;
  if (typeof v !== "string") throw new HttpError(400, `Missing field ${key}`);
  return v;
}

/**
 * Reads a raw body of at most `max` bytes, or throws 413. Checks Content-Length first, then
 * counts the bytes while they arrive, so a body without (or with a false) Content-Length is
 * stopped at the limit too.
 */
export async function readBodyCapped(
  request: Request,
  max: number
): Promise<Uint8Array> {
  const tooLarge = () => new HttpError(413, `The body is over ${max} bytes`);
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > max) throw tooLarge();
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw tooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
