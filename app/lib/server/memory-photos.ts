// In-memory PhotoStore and PhotoStorage for the tests (npm test, no network).
import type { PhotoRow, PhotoStorage, PhotoStore } from "./photos";

export function memoryPhotoStore(): PhotoStore & { rows: PhotoRow[] } {
  const rows: PhotoRow[] = [];
  return {
    rows,
    async reserve(list) {
      for (const r of list)
        if (
          !rows.some(
            (x) =>
              x.owner === r.owner &&
              x.content_hash === r.content_hash &&
              x.position === r.position
          )
        )
          rows.push({
            ...r,
            storage_key: null,
            status: "pending",
            removed_reason: null,
          });
    },
    async slotBySha(owner, position, sha256) {
      return rows.filter(
        (x) =>
          x.owner === owner && x.position === position && x.sha256 === sha256
      );
    },
    async activate(owner, contentHash, position, key) {
      for (const x of rows)
        if (
          x.owner === owner &&
          x.content_hash === contentHash &&
          x.position === position &&
          x.status === "pending"
        ) {
          x.status = "active";
          x.storage_key = key;
        }
    },
    async listByOwners(owners) {
      return rows.filter((x) => owners.includes(x.owner));
    },
  };
}

export function memoryStorage(): PhotoStorage & {
  files: Map<string, Uint8Array>;
} {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    async upload(key, bytes) {
      if (!files.has(key)) files.set(key, bytes);
    },
    publicUrl: (key) => `https://cdn.test/photos/${key}`,
  };
}
