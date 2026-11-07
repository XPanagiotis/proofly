"use client";
// Forms of the issuer dashboard: "Become an issuer", "New event", "Add session". Each one builds
// its instructions (app/lib/issuer-tx.ts), saves the photos in IndexedDB and queues the descriptions
// in the meta outbox before the transaction, and asks the wallet for one approval. The program
// re-checks every limit.

import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { Address, TransactionSigner } from "@solana/kit";
import {
  EVENT_KINDS,
  type EventForm,
  type EventKindName,
  MAX_EVENT_NAME_BYTES,
  MAX_ISSUER_NAME_BYTES,
  MAX_PARTICIPANTS,
  MAX_PLACE_BYTES,
  type SessionForm,
  byteLen,
  eventFormErrors,
  issuerNameError,
  newSessionForm,
  parseSessionForm,
  withStartsAt,
} from "../../lib/issuer-forms";
import { initIssuerIx, newEventIxs, newSessionIxs } from "../../lib/issuer-tx";
import { MAX_DESCRIPTION_CHARS, charCount } from "../../lib/text";
import { TermsNote } from "../terms-note";
import { parseTransactionError } from "../../lib/errors";
import { isWalletRejection } from "../../lib/unconfirmed";
import {
  assertMetaFree,
  dropQueuedMeta,
  markMetaUnconfirmed,
  queueMeta,
  sendMetaWithRetry,
} from "../../lib/client/meta-outbox";
import { useSendTransaction } from "../../lib/hooks/use-send-transaction";
import { getExplorerUrl } from "../../lib/explorer";
import { ExplorerLink } from "../ui";
import { type PickedPhoto, PhotoPicker } from "../photo-picker";
import { savePhotos, uploadPhotos } from "../../lib/client/photo-outbox";

/**
 * Before the transaction: the photo bytes go to IndexedDB. If this browser cannot keep them, the
 * transaction is not sent (once the fingerprint is on-chain, lost photos can never be uploaded).
 */
async function keepPhotos(owner: Address, photos: PickedPhoto[]) {
  try {
    await savePhotos(owner, photos);
  } catch {
    throw new Error(
      "This browser could not keep the photos safely (IndexedDB). Nothing was sent. Remove the photos or use another browser."
    );
  }
}

function Errors({ list }: { list: string[] }) {
  if (!list.length) return null;
  return (
    <div className="notice bad" role="alert">
      {list.map((e) => (
        <span key={e}>{e}</span>
      ))}
    </div>
  );
}

function Bytes({ value, max }: { value: string; max: number }) {
  const n = byteLen(value);
  return (
    <span className={`counter${n > max ? " bad" : ""}`}>
      {n} / {max} bytes
    </span>
  );
}

function Chars({ value }: { value: string }) {
  const n = charCount(value);
  return (
    <span className={`counter${n > MAX_DESCRIPTION_CHARS ? " bad" : ""}`}>
      {n} / {MAX_DESCRIPTION_CHARS}
    </span>
  );
}

/**
 * Sends a description and its sha256 list after the transaction, then the photo bytes. A failure
 * stays in the outbox (text) or in IndexedDB (photos) and is sent again automatically.
 */
async function uploadMeta(account: Address, description: string, photos = 0) {
  if (!description && !photos) return;
  const r = await sendMetaWithRetry(account);
  if (r.result === "keep") {
    toast.message(
      photos
        ? "The description and photos are saved in this browser and will be sent again automatically."
        : "The description is saved in this browser and will be sent again automatically."
    );
    return;
  }
  if (r.result === "drop") {
    toast.error(`The server refused the description: ${r.error ?? ""}`);
    return;
  }
  if (!photos) return;
  const p = await uploadPhotos(account);
  if (p.kept)
    toast.message(
      `${p.kept} photo${p.kept > 1 ? "s are" : " is"} saved in this browser and will be sent again automatically.`
    );
  if (p.dropped)
    toast.error(
      `The server refused ${p.dropped} photo${p.dropped > 1 ? "s" : ""}: ${p.error ?? ""}`
    );
}

export function BecomeIssuer({
  signer,
  onDone,
}: {
  signer: TransactionSigner;
  onDone: () => void;
}) {
  const { send, isSending } = useSendTransaction();
  const [name, setName] = useState("");
  const err = name ? issuerNameError(name) : null;

  async function submit() {
    if (issuerNameError(name)) return;
    try {
      const sig = await send({
        instructions: [await initIssuerIx(signer, name)],
      });
      toast.success("You are an issuer.", {
        action: { label: "Transaction", onClick: () => openTx(sig) },
      });
      onDone();
    } catch (e) {
      toast.error(parseTransactionError(e));
    }
  }

  return (
    <div className="focus">
      <div className="scr-head">
        <span className="lbl">Issuer dashboard</span>
        <h2>Become an issuer</h2>
        <p className="sub">
          One transaction creates your Issuer account on Solana (init_issuer).
          Your wallet stays its only authority. Deposit about 0.0015 devnet SOL.
        </p>
      </div>
      <div className="field">
        <label className="flabel" htmlFor="iss-name">
          Issuer name, shown on your events
        </label>
        <input
          id="iss-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="organization"
        />
        <Bytes value={name} max={MAX_ISSUER_NAME_BYTES} />
      </div>
      <Errors list={err ? [err] : []} />
      <TermsNote action="becoming an issuer" />
      <button
        type="button"
        className="btn primary wide"
        disabled={isSending || !!issuerNameError(name)}
        onClick={submit}
      >
        {isSending ? "Waiting for the wallet…" : "Sign and become an issuer"}
      </button>
    </div>
  );
}

function openTx(sig: string) {
  window.open(getExplorerUrl(`/tx/${sig}`), "_blank", "noopener,noreferrer");
}

function SessionFields({
  idp,
  form,
  setForm,
}: {
  idp: string;
  form: SessionForm;
  setForm: (f: SessionForm) => void;
}) {
  return (
    <>
      <div className="two">
        <div className="field">
          <label className="flabel" htmlFor={`${idp}-start`}>
            Date and time
          </label>
          <input
            id={`${idp}-start`}
            type="datetime-local"
            className="input"
            value={form.startsAt}
            onChange={(e) => setForm(withStartsAt(form, e.target.value))}
          />
        </div>
        <div className="field">
          <label className="flabel" htmlFor={`${idp}-max`}>
            Max participants (1–{MAX_PARTICIPANTS})
          </label>
          <input
            id={`${idp}-max`}
            className="input"
            inputMode="numeric"
            value={form.maxParticipants}
            onChange={(e) =>
              setForm({ ...form, maxParticipants: e.target.value })
            }
          />
        </div>
      </div>
      <div className="field">
        <label className="flabel" htmlFor={`${idp}-place`}>
          Place
        </label>
        <input
          id={`${idp}-place`}
          className="input"
          value={form.place}
          onChange={(e) => setForm({ ...form, place: e.target.value })}
        />
        <Bytes value={form.place} max={MAX_PLACE_BYTES} />
      </div>
      <fieldset className="field window">
        <legend className="flabel">
          Claim window · enforced on-chain, also for you
        </legend>
        <div className="two">
          <div className="field">
            <label className="flabel" htmlFor={`${idp}-cs`}>
              Claims open
            </label>
            <input
              id={`${idp}-cs`}
              type="datetime-local"
              className="input"
              value={form.claimStart}
              onChange={(e) => setForm({ ...form, claimStart: e.target.value })}
            />
          </div>
          <div className="field">
            <label className="flabel" htmlFor={`${idp}-ce`}>
              Claims close
            </label>
            <input
              id={`${idp}-ce`}
              type="datetime-local"
              className="input"
              value={form.claimEnd}
              onChange={(e) => setForm({ ...form, claimEnd: e.target.value })}
            />
          </div>
        </div>
        <span className="small muted">
          Default: 1 hour before to 24 hours after the start. At most 7 days.
          Times are in your time zone.
        </span>
      </fieldset>
    </>
  );
}

export function NewEvent({
  issuer,
  signer,
  nextEventId,
  onDone,
  onCancel,
}: {
  issuer: Address;
  signer: TransactionSigner;
  /** Reads the issuer's events fresh from the RPC and returns the next event_id. */
  nextEventId: () => Promise<bigint>;
  onDone: (event: Address) => void;
  onCancel: () => void;
}) {
  const { send, isSending } = useSendTransaction();
  const [ev, setEv] = useState<EventForm>({
    name: "",
    kind: "Workshop",
    description: "",
    recurring: false,
  });
  const [sf, setSf] = useState<SessionForm>(() => newSessionForm(Date.now()));
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [resizing, setResizing] = useState(false);
  const onBusy = useCallback((b: boolean) => setResizing(b), []);

  async function submit() {
    const errs = eventFormErrors(ev);
    const parsed = ev.recurring ? null : parseSessionForm(sf);
    if (parsed && !parsed.ok) errs.push(...parsed.errors);
    setErrors(errs);
    if (errs.length) return;
    let queued: Address[] = [];
    let sending = false;
    try {
      const eventId = await nextEventId();
      const built = await newEventIxs({
        issuer,
        authority: signer,
        eventId,
        form: ev,
        photos: photos.map((p) => p.sha256),
        session: parsed && parsed.ok ? parsed.values : null,
      });
      // Before the transaction: descriptions and photos must survive a closed tab.
      assertMetaFree(built.event);
      if (built.session) assertMetaFree(built.session);
      await keepPhotos(built.event, photos);
      queueMeta(
        built.event,
        ev.description,
        photos.map((p) => p.sha256)
      );
      queued = [built.event];
      if (built.session && parsed?.ok) {
        queueMeta(built.session, parsed.values.description);
        queued.push(built.session);
      }
      sending = true;
      const sig = await send({ instructions: built.instructions });
      sending = false;
      setDone(sig);
      await uploadMeta(built.event, ev.description, photos.length);
      if (built.session && parsed?.ok)
        await uploadMeta(built.session, parsed.values.description);
      toast.success(
        ev.recurring
          ? "Event created. Add its first session."
          : "Event and session created."
      );
      onDone(built.event);
    } catch (e) {
      // Before the wallet: nothing was signed, drop. A send() error: the transaction may still
      // land, so the description and photos stay (unconfirmed) until the chain says otherwise.
      if (sending && !isWalletRejection(e)) markMetaUnconfirmed(queued, e);
      else queued.forEach(dropQueuedMeta);
      toast.error(parseTransactionError(e));
    }
  }

  return (
    <section className="panel form" aria-labelledby="ne-h">
      <div className="scr-head">
        <span className="lbl">New event</span>
        <h3 className="h3" id="ne-h">
          {ev.recurring ? "Recurring event" : "Single event"}
        </h3>
        <p className="sub">
          {ev.recurring
            ? "Each session is reviewed on its own. Add sessions after the event exists."
            : "One session, created in the same transaction: one approval in the wallet."}
        </p>
      </div>
      <div className="field">
        <label className="flabel" htmlFor="ne-name">
          Name
        </label>
        <input
          id="ne-name"
          className="input"
          value={ev.name}
          onChange={(e) => setEv({ ...ev, name: e.target.value })}
        />
        <Bytes value={ev.name} max={MAX_EVENT_NAME_BYTES} />
      </div>
      <div className="two">
        <div className="field">
          <label className="flabel" htmlFor="ne-kind">
            Kind
          </label>
          <select
            id="ne-kind"
            className="input"
            value={ev.kind}
            onChange={(e) =>
              setEv({ ...ev, kind: e.target.value as EventKindName })
            }
          >
            {EVENT_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="flabel" id="ne-rec-l">
            Recurring
          </span>
          <label className="toggle">
            <input
              type="checkbox"
              checked={ev.recurring}
              aria-labelledby="ne-rec-l"
              onChange={(e) => setEv({ ...ev, recurring: e.target.checked })}
            />
            <span>
              {ev.recurring ? "Yes, several sessions" : "No, one session"}
            </span>
          </label>
        </div>
      </div>
      <div className="field">
        <label className="flabel" htmlFor="ne-desc">
          Description
        </label>
        <textarea
          id="ne-desc"
          className="input"
          rows={4}
          value={ev.description}
          onChange={(e) => setEv({ ...ev, description: e.target.value })}
        />
        <Chars value={ev.description} />
        <span className="small muted">
          Only its fingerprint goes on-chain, and it can&apos;t be changed
          later.
        </span>
      </div>
      <PhotoPicker
        id="ne-photos"
        value={photos}
        onChange={setPhotos}
        onBusy={onBusy}
        disabled={isSending}
      />
      {!ev.recurring && <SessionFields idp="ne" form={sf} setForm={setSf} />}
      <Errors list={errors} />
      {done && (
        <span className="small">
          <ExplorerLink path={`/tx/${done}`}>View transaction ↗</ExplorerLink>
        </span>
      )}
      <div className="row">
        <button
          type="button"
          className="btn primary"
          disabled={isSending || resizing}
          onClick={submit}
        >
          {isSending
            ? "Waiting for the wallet…"
            : resizing
              ? "Resizing photos…"
              : "Sign and create event"}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}

export function AddSession({
  issuer,
  event,
  eventName,
  signer,
  nextSessionId,
  onDone,
  onCancel,
}: {
  issuer: Address;
  event: Address;
  eventName: string;
  signer: TransactionSigner;
  nextSessionId: () => Promise<bigint>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { send, isSending } = useSendTransaction();
  const [sf, setSf] = useState<SessionForm>(() => newSessionForm(Date.now()));
  const [errors, setErrors] = useState<string[]>([]);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [resizing, setResizing] = useState(false);
  const onBusy = useCallback((b: boolean) => setResizing(b), []);

  async function submit() {
    const parsed = parseSessionForm(sf);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors([]);
    let queued: Address | null = null;
    let sending = false;
    try {
      const built = await newSessionIxs({
        issuer,
        event,
        authority: signer,
        sessionId: await nextSessionId(),
        values: parsed.values,
        photos: photos.map((p) => p.sha256),
      });
      assertMetaFree(built.session);
      await keepPhotos(built.session, photos);
      queueMeta(
        built.session,
        parsed.values.description,
        photos.map((p) => p.sha256)
      );
      queued = built.session;
      sending = true;
      await send({ instructions: built.instructions });
      sending = false;
      await uploadMeta(built.session, parsed.values.description, photos.length);
      toast.success("Session added.");
      onDone();
    } catch (e) {
      // Same rule as New event: drop only if nothing was signed.
      if (queued && sending && !isWalletRejection(e))
        markMetaUnconfirmed([queued], e);
      else if (queued) dropQueuedMeta(queued);
      toast.error(parseTransactionError(e));
    }
  }

  return (
    <section className="panel form" aria-labelledby="as-h">
      <div className="scr-head">
        <span className="lbl">Add session</span>
        <h3 className="h3" id="as-h">
          {eventName}
        </h3>
      </div>
      <SessionFields idp="as" form={sf} setForm={setSf} />
      <div className="field">
        <label className="flabel" htmlFor="as-desc">
          Session description, optional
        </label>
        <textarea
          id="as-desc"
          className="input"
          rows={3}
          value={sf.description}
          onChange={(e) => setSf({ ...sf, description: e.target.value })}
        />
        <Chars value={sf.description} />
        <span className="small muted">
          Empty, with no photos: the session page shows the event&apos;s
          description and photos.
        </span>
      </div>
      <PhotoPicker
        id="as-photos"
        value={photos}
        onChange={setPhotos}
        onBusy={onBusy}
        disabled={isSending}
      />
      <Errors list={errors} />
      <div className="row">
        <button
          type="button"
          className="btn primary"
          disabled={isSending || resizing}
          onClick={submit}
        >
          {isSending
            ? "Waiting for the wallet…"
            : resizing
              ? "Resizing photos…"
              : "Sign and add session"}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
