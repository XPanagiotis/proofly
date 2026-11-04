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
