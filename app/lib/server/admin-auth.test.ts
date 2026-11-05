// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminTokenFrom,
  readAdminCookie,
  requireAdmin,
  requireSameOrigin,
  signAdminCookie,
  tokenMatches,
} from "./admin-auth";
import { HttpError } from "./http";

const TOKEN = "t".repeat(40);
const NOW = Date.parse("2026-11-05T15:00:00Z");

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof HttpError);
    return e.status;
  }
  return 200;
};

function req(
  headers: Record<string, string>,
  cookie?: string,
  url = "https://proofly.test/api/admin/content/x"
) {
  return {
    url,
    headers: new Headers(headers),
    cookies: {
      get: (name: string) =>
        name === ADMIN_COOKIE && cookie !== undefined
          ? { value: cookie }
          : undefined,
    },
  };
}
const SAME = { origin: "https://proofly.test", host: "proofly.test" };

test("a missing or short ADMIN_TOKEN is 503 (fail closed)", () => {
  assert.equal(
    status(() => adminTokenFrom(undefined)),
    503
  );
  assert.equal(
    status(() => adminTokenFrom("")),
    503
  );
  assert.equal(
    status(() => adminTokenFrom("x".repeat(31))),
    503
  );
  assert.equal(adminTokenFrom(TOKEN), TOKEN);
});

test("the token matches only itself, whatever the length of the guess", () => {
  assert.equal(tokenMatches(TOKEN, TOKEN), true);
  assert.equal(tokenMatches(TOKEN, TOKEN + " "), false);
  assert.equal(tokenMatches(TOKEN, TOKEN.slice(1)), false);
  assert.equal(tokenMatches(TOKEN, ""), false);
});

test("a fresh cookie is valid for 1 hour", () => {
  const c = signAdminCookie(TOKEN, NOW);
  assert.equal(
    readAdminCookie(TOKEN, c, NOW)?.expiresAt,
    new Date(NOW + 3600_000).toISOString()
  );
  assert.equal(readAdminCookie(TOKEN, c, NOW + 3600_000 - 1000) !== null, true);
  assert.equal(readAdminCookie(TOKEN, c, NOW + 3600_000), null);
});

test("a tampered cookie, a cookie of another token or garbage is rejected", () => {
  const c = signAdminCookie(TOKEN, NOW);
  const [exp, tag] = c.split(".");
  assert.equal(
    readAdminCookie(TOKEN, `${Number(exp) + 3600}.${tag}`, NOW),
    null
  );
  assert.equal(readAdminCookie("u".repeat(40), c, NOW), null); // token changed
  assert.equal(readAdminCookie(TOKEN, undefined, NOW), null);
  assert.equal(readAdminCookie(TOKEN, "abc", NOW), null);
  assert.equal(readAdminCookie(TOKEN, `${exp}.${tag}.x`, NOW), null);
});

test("the cookie is HttpOnly, SameSite=Strict, scoped to /api/admin, 1 hour", () => {
  assert.deepEqual(adminCookieOptions(true), {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/api/admin",
    maxAge: 3600,
  });
});

test("Origin must equal the request's own scheme + host", () => {
  assert.equal(
    status(() => requireSameOrigin(req(SAME))),
    200
  );
  assert.equal(
    status(() => requireSameOrigin(req({ host: "proofly.test" }))),
    403
  );
  assert.equal(
    status(() =>
      requireSameOrigin(
        req({ origin: "https://evil.test", host: "proofly.test" })
      )
    ),
    403
  );
  assert.equal(
    status(() =>
      requireSameOrigin(
        req({ origin: "http://proofly.test", host: "proofly.test" })
      )
    ),
    403
  );
});

test("requireAdmin: 403 cross-origin, 401 without a valid cookie, else passes", () => {
  const c = signAdminCookie(TOKEN, NOW);
  assert.equal(
    status(() => requireAdmin(TOKEN, req(SAME, c), NOW)),
    200
  );
  assert.equal(
    status(() => requireAdmin(TOKEN, req(SAME), NOW)),
    401
  );
  assert.equal(
    status(() => requireAdmin(TOKEN, req(SAME, c), NOW + 3600_000)),
    401
  );
  assert.equal(
    status(() =>
      requireAdmin(
        TOKEN,
        req({ origin: "https://evil.test", host: "proofly.test" }, c),
        NOW
      )
    ),
    403
  );
});
