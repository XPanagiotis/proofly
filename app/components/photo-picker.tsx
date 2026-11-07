"use client";
// "Photos, optional (up to 3)" in the New event, Add session and review forms. Each picked file is
// shrunk in this browser (app/lib/client/photo-encode.ts); the order on screen is the order in
// the fingerprint. On a phone, the file input also offers the camera.

import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { MAX_PHOTOS } from "../lib/photo-bytes";
import { type PreparedPhoto, preparePhoto } from "../lib/client/photo-encode";
import { WEB_SHELL_NOTE, useIsWebShell } from "../lib/client/use-web-shell";

export type PickedPhoto = PreparedPhoto & { id: string; preview: string };

function kb(n: number) {
  return n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(n / 1024)} KB`;
}

export function PhotoPicker({
  id,
  value,
  onChange,
  onBusy,
  disabled,
}: {
  id: string;
  value: PickedPhoto[];
  /** A state setter: photos are added one by one as they finish resizing. */
  onChange: Dispatch<SetStateAction<PickedPhoto[]>>;
  /** True while photos are being shrunk: the form waits before it signs. */
  onBusy?: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const inShell = useIsWebShell();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(0);

  useEffect(() => onBusy?.(busy > 0), [busy, onBusy]);
  // Object URLs of the previews are freed when the form goes away.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const set = urls.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - value.length - busy;
    const list = Array.from(files).slice(0, room);
    if (files.length > room)
      setError(
        `Up to ${MAX_PHOTOS} photos. Only the first ${room} were added.`
      );
    setBusy((b) => b + list.length);
    for (const f of list) {
      try {
        const p = await preparePhoto(f);
        const preview = URL.createObjectURL(p.blob);
        urls.current.add(preview);
        const id = `photo-${nextId.current++}`;
        onChange((prev) =>
          [...prev, { ...p, id, preview }].slice(0, MAX_PHOTOS)
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not read the photo");
      } finally {
        setBusy((b) => b - 1);
      }
    }
  }

  function remove(pid: string) {
    const gone = value.find((p) => p.id === pid);
    if (gone) {
      URL.revokeObjectURL(gone.preview);
      urls.current.delete(gone.preview);
    }
    onChange((prev) => prev.filter((p) => p.id !== pid));
  }

  if (inShell) return <p className="muted small">{WEB_SHELL_NOTE}</p>;

  const full = value.length + busy >= MAX_PHOTOS;
  return (
    <div className="field">
      <span className="flabel" id={`${id}-l`}>
        Photos, optional (up to {MAX_PHOTOS})
      </span>
      {(value.length > 0 || busy > 0) && (
        <ol className="pick-grid" aria-labelledby={`${id}-l`}>
          {value.map((p, i) => (
            <li key={p.id} className="pick">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview */}
              <img src={p.preview} alt={`Photo ${i + 1}`} />
              <span className="pick-meta">
                <span>{i + 1}</span>
                <span>{kb(p.blob.size)}</span>
              </span>
              <button
                type="button"
                className="pick-x"
                aria-label={`Remove photo ${i + 1}`}
                disabled={disabled}
                onClick={() => remove(p.id)}
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
          {Array.from({ length: busy }, (_, i) => (
            <li key={`busy-${i}`} className="pick pick-busy" aria-live="polite">
              Resizing…
            </li>
          ))}
        </ol>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void pick(e.target.files);
          e.target.value = ""; // the same file can be picked again after a removal
        }}
      />
      <button
        type="button"
        className="btn"
        disabled={disabled || full}
        onClick={() => input.current?.click()}
      >
        {value.length ? "Add more photos" : "Add photos"}
      </button>
      <span className="small muted">
        Shrunk in this browser to 1,600 px, without location or camera data.
        Their fingerprints are part of the fingerprint on Solana, so they
        can&apos;t be changed later.
      </span>
      {error && (
        <span className="small bad" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
