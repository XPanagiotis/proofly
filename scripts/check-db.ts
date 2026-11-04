// Checks that supabase/migrations/0001_init.sql and 0002_auth_nonce_ip.sql were applied and that
// the secret key works.
// Pana runs it in his own terminal (Claude Code never loads .env.local):
//
//   npx tsx --env-file=.env.local scripts/check-db.ts
//
// Everything it writes is deleted again. It touches no keypair and no RPC, and it imports
// nothing marked `server-only`.

import { randomUUID } from "node:crypto";
import { serverEnv } from "../app/lib/server/env";
import { PHOTOS_BUCKET, createSupabaseAdmin } from "../app/lib/server/supabase";

const COLUMNS: Record<string, string> = {
  meta: "account,kind,description,status,removed_reason",
  photos:
    "id,owner,content_hash,storage_key,sha256,position,status,removed_reason",
  reviews:
    "review,session,event,author,content_hash,text,salt,status,removed_reason,created_at",
  claims: "id,session,wallet,ip,tx_signature,topped_up,created_at",
  auth_nonces: "nonce,expires_at,used_at,ip", // ip: migration 0002
};

let failures = 0;
function check(ok: boolean, label: string, detail?: string) {
  console.log(
    `${ok ? "✓" : "✗"} ${label}${!ok && detail ? `: ${detail}` : ""}`
  );
  if (!ok) failures++;
}

async function main() {
  const url = serverEnv("SUPABASE_URL");
  console.log(`Supabase: ${new URL(url).host}\n`);
  const db = createSupabaseAdmin(url, serverEnv("SUPABASE_SECRET_KEY"));
  const tag = `check-db-${randomUUID()}`;

  // 1. Every table exists with every column of the spec.
  for (const [table, cols] of Object.entries(COLUMNS)) {
    const { error } = await db.from(table).select(cols).limit(0);
    check(!error, `table ${table} has ${cols}`, error?.message);
  }

  // 2. Write, read back and delete a meta row.
  {
    const ins = await db
      .from("meta")
      .insert({ account: tag, kind: "event", description: "check" });
    check(!ins.error, "meta: insert", ins.error?.message);
    const sel = await db
      .from("meta")
      .select("status")
      .eq("account", tag)
      .single();
    check(
      sel.data?.status === "active",
      "meta: read back, status defaults to active",
      sel.error?.message
    );
    const del = await db.from("meta").delete().eq("account", tag);
    check(!del.error, "meta: delete", del.error?.message);
  }

  // 3. A nonce is consumed exactly once, with the single UPDATE of the spec.
  {
    const expires = new Date(Date.now() + 5 * 60_000).toISOString();
    const ins = await db
      .from("auth_nonces")
      .insert({ nonce: tag, expires_at: expires, ip: "192.0.2.1" }); // documentation IP
    check(!ins.error, "auth_nonces: insert with ip", ins.error?.message);
    // The per-IP count of GET /api/auth (unexpired nonces of one IP).
    const perIp = await db
      .from("auth_nonces")
      .select("nonce", { count: "exact", head: true })
      .eq("ip", "192.0.2.1")
      .gt("expires_at", new Date().toISOString());
    check(
      !perIp.error && (perIp.count ?? 0) >= 1,
      "auth_nonces: count by ip",
      perIp.error ? `HTTP ${perIp.status}` : undefined
    );
    const consume = () =>
      db
        .from("auth_nonces")
        .update({ used_at: new Date().toISOString() })
        .eq("nonce", tag)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("nonce");
    const first = await consume();
    check(
      first.data?.length === 1,
      "auth_nonces: first use accepted",
      first.error?.message
    );
    const second = await consume();
    check(
      second.data?.length === 0,
      "auth_nonces: second use rejected",
      second.error?.message
    );
    await db.from("auth_nonces").delete().eq("nonce", tag);
  }

  // 4. Storage: upload a JPEG, read it from the public URL, delete it. Plain text is refused.
  {
    const bucket = db.storage.from(PHOTOS_BUCKET);
    const key = `${tag}.jpg`;
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const up = await bucket.upload(key, jpeg, { contentType: "image/jpeg" });
    check(
      !up.error,
      `storage: upload to bucket "${PHOTOS_BUCKET}"`,
      up.error?.message
    );
    const publicUrl = bucket.getPublicUrl(key).data.publicUrl;
    const status = await fetch(publicUrl).then(
      (r) => String(r.status),
      (err: Error) => err.message
    );
    check(status === "200", "storage: public read", status);
    const rm = await bucket.remove([key]);
    check(!rm.error, "storage: delete", rm.error?.message);

    const txt = await bucket.upload(
      `${tag}.txt`,
      new TextEncoder().encode("x"),
      {
        contentType: "text/plain",
      }
    );
    // Pass only if Storage refused the file type. Any other error (bad URL, bad key, network)
    // would also make the upload fail, so it must not count as a pass.
    const e = txt.error as
      (Error & { statusCode?: string; code?: string }) | null;
    const mimeRefused =
      !!e &&
      (e.statusCode === "415" ||
        e.code === "invalid_mime_type" ||
        /mime type/i.test(e.message));
    check(
      mimeRefused,
      "storage: text/plain refused (JPEG/WebP only)",
      e
        ? `other error: ${e.message} (statusCode ${e.statusCode ?? "?"}, code ${e.code ?? "?"})`
        : "upload was accepted"
    );
    if (!txt.error) await bucket.remove([`${tag}.txt`]);
  }

  console.log(
    failures ? `\n${failures} check(s) failed.` : "\nAll checks passed."
  );
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
