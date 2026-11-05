// Photos of events, sessions and reviews (docs/spec.md, "Off-chain server"; Phase 3β). No `server-only`.
//
// Two steps, because a Vercel Function takes at most 4.5 MB per request and three photos can be 6 MB:
//   1. POST /api/meta/:account or POST /api/reviews checks the text + the list of photo sha256s
//      against the on-chain hash, then reserves one 'pending' row per photo (reservePhotos).
//   2. PUT /api/photos/:owner/:position (putPhoto) takes the bytes of one photo. They are kept only
//      if their sha256 equals a reservation for that slot AND that reservation belongs to the
//      owner's current on-chain hash. The database is checked before the RPC, so bytes that match
//      no reservation never cost an RPC call.
// A photo is shown only while its content_hash equals the owner's current on-chain hash.

import { type PhotoType, checkPhotoBytes } from "../photo-bytes";
import { sha256Hex } from "../hash";
import { HttpError } from "./http";

export type PhotoStatus = "pending" | "active" | "removed";

export type PhotoRow = {
  owner: string;
  content_hash: string;
  storage_key: string | null;
  sha256: string;
  position: number;
  status: PhotoStatus;
  removed_reason: string | null;
};

export type PhotoStore = {
  /** Inserts the reservations; a row that already exists for (owner, content_hash, position) stays as it is. */
  reserve(
    rows: Pick<PhotoRow, "owner" | "content_hash" | "sha256" | "position">[]
  ): Promise<void>;
  /** Rows of one slot whose sha256 is this one, any content_hash and status. */
  slotBySha(
    owner: string,
    position: number,
    sha256: string
  ): Promise<PhotoRow[]>;
  /** Sets the row active with its file (only a pending row changes). True if a row changed. */
  activate(
    owner: string,
    contentHash: string,
    position: number,
    storageKey: string
  ): Promise<boolean>;
  /** Rows of these owners, any status. */
  listByOwners(owners: string[]): Promise<PhotoRow[]>;
};

export type PhotoStorage = {
  /** Uploads without overwriting. An object already at `key` counts as success. */
  upload(key: string, bytes: Uint8Array, type: PhotoType): Promise<void>;
  publicUrl(key: string): string;
  /** Deletes these objects. A key with no object is not an error. */
  remove(keys: string[]): Promise<void>;
};

/** Step 1, after the caller checked the whole hash with these sha256s. Idempotent. */
export async function reservePhotos(
  store: PhotoStore,
  owner: string,
  contentHash: string,
  shas: string[]
): Promise<void> {
  if (shas.length === 0) return;
  await store.reserve(
    shas.map((sha256, position) => ({
      owner,
      content_hash: contentHash,
      sha256,
      position,
    }))
  );
}

export function parsePosition(raw: string): number {
  if (!/^[0-2]$/.test(raw))
    throw new HttpError(400, "position must be 0, 1 or 2");
  return Number(raw);
}

export function storageKey(
  owner: string,
  contentHash: string,
  position: number,
  type: PhotoType
): string {
  return `${owner}/${contentHash}/${position}.${type === "image/webp" ? "webp" : "jpg"}`;
}

/**
 * Step 2. Order: bytes (type, size, metadata) → sha256 against the reservations in the database
 * → only then the owner's current on-chain hash (one RPC read, via `currentHash`) → Storage.
 */
export async function putPhoto(
  input: {
    owner: string;
    position: number;
    bytes: Uint8Array;
    contentType: string | null;
    currentHash: () => Promise<string>;
  },
  store: PhotoStore,
  storage: PhotoStorage
): Promise<{ status: PhotoStatus; stored: boolean }> {
  const { owner, position, bytes } = input;
  const checked = checkPhotoBytes(bytes, input.contentType);
  if ("error" in checked) throw new HttpError(400, checked.error);

  const sha = await sha256Hex(bytes);
  const rows = await store.slotBySha(owner, position, sha);
  if (rows.length === 0)
    throw new HttpError(
      422,
      "These bytes match no reserved photo for this slot"
    );

  const onchain = await input.currentHash();
  const row = rows.find((r) => r.content_hash === onchain);
  if (!row)
    throw new HttpError(
      409,
      "The reservation belongs to a fingerprint that is no longer on-chain"
    );
  if (row.status !== "pending") return { status: row.status, stored: false };

  const key = storageKey(owner, onchain, position, checked.type);
  await storage.upload(key, bytes, checked.type);
  if (!(await store.activate(owner, onchain, position, key))) {
    // A moderator removed the photo while its bytes were on their way: delete the file just
    // uploaded, so nothing stays in the public bucket.
    await storage.remove([key]);
    return { status: "removed", stored: false };
  }
  return { status: "active", stored: true };
}

/** What the pages get for one photo of the current content. */
export type PhotoView = {
  position: number;
  sha256: string;
  /** active: url set · missing: reserved, the bytes never arrived · removed: by a moderator */
  status: "active" | "missing" | "removed";
  url: string | null;
  removedReason: string | null;
};

/** Photos of one owner for its current on-chain hash, by position. Rows of an older hash are left out. */
export function photosView(
  rows: PhotoRow[],
  owner: string,
  onchainHash: string,
  storage: Pick<PhotoStorage, "publicUrl">
): PhotoView[] {
  return rows
    .filter((r) => r.owner === owner && r.content_hash === onchainHash)
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      position: r.position,
      sha256: r.sha256,
      status:
        r.status === "active" && r.storage_key
          ? "active"
          : r.status === "removed"
            ? "removed"
            : "missing",
      url:
        r.status === "active" && r.storage_key
          ? storage.publicUrl(r.storage_key)
          : null,
      removedReason: r.status === "removed" ? r.removed_reason : null,
    }));
}

/** Explore covers: photo 1 of each event, only while it belongs to the event's current hash. */
export function coversView(
  rows: PhotoRow[],
  events: { address: string; metadataHash: string }[],
  storage: Pick<PhotoStorage, "publicUrl">
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of events) {
    const r = rows.find(
      (x) =>
        x.owner === e.address &&
        x.content_hash === e.metadataHash &&
        x.position === 0 &&
        x.status === "active" &&
        x.storage_key
    );
    if (r?.storage_key) out[e.address] = storage.publicUrl(r.storage_key);
  }
  return out;
}
