"use client";
// /admin: moderation (docs/spec.md flow ΣΤ, F16, F28). Removes review texts, descriptions and
// photos, always with a reason. Nothing changes on-chain.
//
// Sign-in: the ADMIN_TOKEN is typed into a password field and sent once in a POST body
// (/api/admin/session). The field is cleared right after; the server answers with an HttpOnly
// cookie the page never sees. The token is never in a URL, so never in the history.
// Content comes from the public endpoints: the moderator sees what a reader sees.

import { useEffect, useMemo, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import type { Address } from "@solana/kit";
import {
  ApiError,
  type MetaView,
  api,
  useIndex,
  useMeta,
  useReviews,
} from "../lib/client/api";
import { findInIndex } from "../lib/admin-find";
import type { IndexData } from "../lib/server/index-data";
import type { PhotoView } from "../lib/server/photos";
import type { ReviewView } from "../lib/server/reviews";
import {
  formatTime,
  newestFirst,
  plural,
  sessionLabel,
  sessionsOf,
  short,
} from "../lib/view";
import { AddrLink, LoadError, Loading, Stars } from "../components/ui";

type AdminSession = { signedIn: boolean; expiresAt: string | null };
const SESSION_KEY = "/api/admin/session";
const QUICK_REASONS = ["Spam", "Personal data", "Offensive", "Off-topic"];

export default function AdminPage() {
  const session = useSWR<AdminSession>(SESSION_KEY, api, {
    shouldRetryOnError: false,
  });

  if (session.error instanceof ApiError && session.error.status === 503)
    return (
      <div className="notice bad" role="alert">
        Moderation is not configured on this server: ADMIN_TOKEN is missing.
      </div>
    );
  if (session.error && !session.data)
    return <LoadError error={session.error} />;
  if (!session.data) return <Loading what="moderation" />;
  if (!session.data.signedIn)
    return <SignIn onDone={(s) => session.mutate(s, { revalidate: false })} />;
  return (
    <Moderation
      expiresAt={session.data.expiresAt}
      onSignOut={async () => {
        await api(SESSION_KEY, { method: "DELETE" }).catch(() => {});
        await session.mutate(
          { signedIn: false, expiresAt: null },
          {
            revalidate: false,
          }
        );
      }}
    />
  );
}

function SignIn({ onDone }: { onDone: (s: AdminSession) => void }) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = token;
    setToken(""); // the token does not stay in the page
    setBusy(true);
    setError(null);
    try {
      onDone(
        await api<AdminSession>(SESSION_KEY, {
          method: "POST",
          body: JSON.stringify({ token: value }),
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="focus">
      <div className="scr-head">
        <h2>Moderation</h2>
        <p className="sub">
          Remove review texts, descriptions and photos, with a reason. Nothing
          changes on Solana.
        </p>
      </div>
      <form className="field" onSubmit={submit} method="post" action="">
        <label className="flabel" htmlFor="admin-token">
          Admin token
        </label>
        <input
          id="admin-token"
          className="input"
          type="password"
          name="password"
          autoComplete="current-password"
          autoCapitalize="off"
          spellCheck={false}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          required
        />
        {error && (
          <div className="notice bad" role="alert">
            {error}
          </div>
        )}
        <button
          type="submit"
          className="btn primary wide"
          disabled={busy || !token}
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

function Moderation({
  expiresAt,
  onSignOut,
}: {
  expiresAt: string | null;
  onSignOut: () => void;
}) {
  const index = useIndex();
  const [eventId, setEventId] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [find, setFind] = useState("");
  const [findError, setFindError] = useState<string | null>(null);

  // after "Find", scroll to the item once it is on screen
  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => {
      document
        .getElementById(`mod-${target}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 300);
    return () => clearTimeout(t);
  }, [target, eventId]);

  if (index.error && !index.data) return <LoadError error={index.error} />;
  if (!index.data) return <Loading what="events" />;
  const data = index.data;
  const q = query.trim().toLowerCase();
  const events = data.events.filter(
    (e) => !q || e.name.toLowerCase().includes(q)
  );
  const current = data.events.find((e) => e.address === eventId) ?? null;

  function onFind(e: React.FormEvent) {
    e.preventDefault();
    const hit = findInIndex(find, data);
    if (!hit) {
      setFindError(
        "No event, session or review at that link or address. A new one can take a few seconds to appear."
      );
      return;
    }
    setFindError(null);
    setEventId(hit.event);
    setTarget(hit.target);
  }

  return (
    <>
      <div className="page-hero">
        <div className="row between">
          <div className="scr-head">
            <h2>Moderation</h2>
            <p className="sub">
              Signed in
              {expiresAt
                ? ` until ${new Date(expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : ""}
              . Removing content changes nothing on Solana: the author, the
              credential, the rating and the fingerprint stay, and the rating
              still counts.
            </p>
          </div>
          <button type="button" className="btn small" onClick={onSignOut}>
            Sign out
          </button>
        </div>
        <form className="field" onSubmit={onFind}>
          <label className="flabel" htmlFor="mod-find">
            Paste a link or address
          </label>
          <div className="mod-find">
            <input
              id="mod-find"
              className="input"
              placeholder="/e/…/s/… or a review address"
              autoCapitalize="off"
              spellCheck={false}
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
            <button type="submit" className="btn" disabled={!find.trim()}>
              Find
            </button>
          </div>
          {findError && <p className="small bad">{findError}</p>}
        </form>
      </div>

      <div className="split">
        <aside className="split-side">
          <div className="section">
            <label className="flabel" htmlFor="mod-search">
              Events · {data.events.length}
            </label>
            <input
              id="mod-search"
              className="input"
              placeholder="Search by name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="chips mod-events" role="group" aria-label="Events">
              {events.map((e) => (
                <button
                  type="button"
                  key={e.address}
                  className="chip"
                  aria-pressed={e.address === eventId}
                  onClick={() => {
                    setEventId(e.address);
                    setTarget(null);
                  }}
                >
                  {e.name}
                </button>
              ))}
              {events.length === 0 && <p className="empty">No match.</p>}
            </div>
          </div>
        </aside>
        <div className="split-main">
          {current ? (
            <EventContent key={current.address} event={current} index={data} />
          ) : (
            <p className="empty">
              Pick an event, or paste a link to an event, a session or a review.
            </p>
          )}
        </div>
      </div>
    </>
  );
}

function EventContent({
  event,
  index,
}: {
  event: IndexData["events"][number];
  index: IndexData;
}) {
  const sessions = sessionsOf(index, event.address);
  const { reviews, error } = useReviews({ event: event.address });
  const label = useMemo(
    () =>
      new Map(
        sessions.map((s) => [s.address, sessionLabel(s, event.recurring)])
      ),
    [sessions, event.recurring]
  );
  const list = reviews ? newestFirst(reviews) : [];

  return (
    <div className="mod-content">
      <MetaItem account={event.address} title={`Event · ${event.name}`} />
      {sessions.map((s) => (
        <MetaItem
          key={s.address}
          account={s.address}
          title={`Session · ${label.get(s.address)}`}
        />
      ))}
      <h3 className="h3">Reviews{reviews ? ` · ${list.length}` : ""}</h3>
      {error && !reviews && <LoadError error={error} />}
      {!reviews && !error && <Loading what="reviews" />}
      {reviews && list.length === 0 && <p className="empty">No reviews yet.</p>}
      {list.map((r) => (
        <ReviewItem
          key={r.address}
          review={r}
          sessionText={event.recurring ? label.get(r.session) : undefined}
        />
      ))}
    </div>
  );
}

/** DELETE /api/admin/content/:id. */
function removeContent(
  id: string,
  body: {
    what: "review" | "description" | "photo";
    sha256?: string;
    reason: string;
  }
) {
  return api<{ reason: string }>(`/api/admin/content/${id}`, {
    method: "DELETE",
    body: JSON.stringify(body),
  });
}

function MetaItem({ account, title }: { account: string; title: string }) {
  const meta = useMeta(account);
  const m = meta.data;
  const setMeta = (next: MetaView) => meta.mutate(next, { revalidate: false });

  return (
    <section className="rev" id={`mod-${account}`} aria-label={title}>
      <div className="rev-top">
        <span className="lbl">{title}</span>
        <span className="mono muted" title={account}>
          {short(account)}
        </span>
      </div>
      {!m && !meta.error && <Loading what="description" />}
      {meta.error && !m && <LoadError error={meta.error} />}
      {m && m.status === "active" && (
        <>
          {m.description ? (
            <p className="rev-text">{m.description}</p>
          ) : (
            <p className="empty">No description.</p>
          )}
          {m.description && (
            <RemoveControl
              label="Remove description"
              onRemove={async (reason) => {
                const out = await removeContent(account, {
                  what: "description",
                  reason,
                });
                await setMeta({
                  ...m,
                  status: "removed",
                  description: null,
                  removedReason: out.reason,
                });
              }}
            />
          )}
        </>
      )}
      {m && m.status === "removed" && (
        <Removed what="Description" reason={m.removedReason} />
      )}
      {m && m.status === "missing" && (
        <p className="empty">The description never reached the server.</p>
      )}
      {m && (
        <ModPhotos
          owner={account}
          photos={m.photos ?? []}
          onRemoved={(sha, reason) =>
            setMeta({
              ...m,
              photos: (m.photos ?? []).map((p) =>
                p.sha256 === sha
                  ? {
                      ...p,
                      status: "removed",
                      url: null,
                      removedReason: reason,
                    }
                  : p
              ),
            })
          }
        />
      )}
    </section>
  );
}

function ReviewItem({
  review: r,
  sessionText,
}: {
  review: ReviewView;
  sessionText?: string;
}) {
  const { mutate } = useSWRConfig();

  // The list is cached for 10 s on the CDN: update the cached copy instead of asking again.
  async function updated(next: ReviewView) {
    await mutate(
      `/api/reviews?event=${r.event}`,
      (cur?: { reviews: ReviewView[] }) =>
        cur && {
          reviews: cur.reviews.map((x) =>
            x.address === next.address ? next : x
          ),
        },
      { revalidate: false }
    );
  }

  return (
    <article className="rev" id={`mod-${r.address}`}>
      <div className="rev-top">
        <AddrLink address={r.author as Address} />
        <Stars value={r.rating} />
        <span className="rev-date">{formatTime(r.createdAt)}</span>
      </div>
      {sessionText && <span className="sess-tag">{sessionText}</span>}
      {r.status === "active" && (
        <>
          <p className="rev-text">{r.text}</p>
          <ModPhotos
            owner={r.address}
            photos={r.photos}
            onRemoved={(sha, reason) =>
              updated({
                ...r,
                photos: r.photos.map((p) =>
                  p.sha256 === sha
                    ? {
                        ...p,
                        status: "removed",
                        url: null,
                        removedReason: reason,
                      }
                    : p
                ),
              })
            }
          />
          <RemoveControl
            label={
              r.photos.length
                ? `Remove text and ${plural(r.photos.length, "photo")}`
                : "Remove text"
            }
            onRemove={async (reason) => {
              const out = await removeContent(r.address, {
                what: "review",
                reason,
              });
              await updated({
                ...r,
                status: "removed",
                text: null,
                salt: null,
                removedReason: out.reason,
                photos: [],
              });
            }}
          />
        </>
      )}
      {r.status === "removed" && (
        <Removed what="Text" reason={r.removedReason} />
      )}
      {r.status === "missing" && (
        <p className="empty">No text on the server for this review.</p>
      )}
      <span className="mono muted small" title={r.address}>
        Review {short(r.address)} · rating still counts
      </span>
    </article>
  );
}

function ModPhotos({
  owner,
  photos,
  onRemoved,
}: {
  owner: string;
  photos: PhotoView[];
  onRemoved: (sha256: string, reason: string) => void;
}) {
  if (photos.length === 0) return null;
  return (
    <ul className="mod-photos" aria-label="Photos">
      {photos.map((p, i) => (
        <li key={p.position} className="mod-photo">
          {p.status === "active" && p.url ? (
            <a href={p.url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- the exact bytes from Storage */}
              <img
                src={p.url}
                alt={`Photo ${i + 1}`}
                loading="lazy"
                decoding="async"
              />
            </a>
          ) : (
            <span className="ph-note">
              {p.status === "removed"
                ? `Photo removed by moderator${p.removedReason ? `. Reason: ${p.removedReason}` : ""}`
                : "Photo not uploaded"}
            </span>
          )}
          {p.status !== "removed" && (
            <RemoveControl
              label={`Remove photo ${i + 1}`}
              onRemove={async (reason) => {
                const out = await removeContent(owner, {
                  what: "photo",
                  sha256: p.sha256,
                  reason,
                });
                onRemoved(p.sha256, out.reason);
              }}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function Removed({ what, reason }: { what: string; reason: string | null }) {
  return (
    <div className="removed">
      <b>{what} removed by moderator.</b>
      {reason ? ` Reason: ${reason}.` : ""}
    </div>
  );
}

/** "Remove" → a reason (quick picks or free text, 3–200 characters) → confirm. */
function RemoveControl({
  label,
  onRemove,
}: {
  label: string;
  onRemove: (reason: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = [...reason.trim()].length;
  const ok = n >= 3 && n <= 200;

  if (!open)
    return (
      <div className="rev-actions">
        <button
          type="button"
          className="btn small"
          onClick={() => setOpen(true)}
        >
          {label}
        </button>
      </div>
    );

  return (
    <form
      className="mod-remove"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ok) return;
        setBusy(true);
        setError(null);
        try {
          await onRemove(reason.trim());
          setOpen(false);
          setReason("");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Removal failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <span className="flabel">Reason, shown to readers</span>
      <div className="chips" role="group" aria-label="Quick reasons">
        {QUICK_REASONS.map((q) => (
          <button
            type="button"
            key={q}
            className="chip"
            aria-pressed={reason === q}
            onClick={() => setReason(q)}
          >
            {q}
          </button>
        ))}
      </div>
      <input
        className="input"
        aria-label="Reason"
        maxLength={400}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Or write your own"
      />
      <span className="counter">{n} / 200</span>
      {error && (
        <div className="notice bad" role="alert">
          {error}
        </div>
      )}
      <div className="rev-actions">
        <button
          type="submit"
          className="btn danger small"
          disabled={!ok || busy}
        >
          {busy ? "Removing…" : label}
        </button>
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
