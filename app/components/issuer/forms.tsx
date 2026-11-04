"use client";
// Forms of the issuer dashboard: "Become an issuer", "New event", "Add session". Each one builds
// its instructions (app/lib/issuer-tx.ts), queues the descriptions in the meta outbox before the
// transaction, and asks the wallet for one approval. The program re-checks every limit.

import { useState } from "react";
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
import { parseTransactionError } from "../../lib/errors";
import {
  dropQueuedMeta,
  queueMeta,
  sendMetaWithRetry,
} from "../../lib/client/meta-outbox";
import { useSendTransaction } from "../../lib/hooks/use-send-transaction";
import { getExplorerUrl } from "../../lib/explorer";
import { ExplorerLink } from "../ui";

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

/** Sends a description to the server after its transaction; a failure stays in the outbox. */
async function uploadMeta(account: Address, description: string) {
  if (!description) return;
  const r = await sendMetaWithRetry(account);
  if (r.result === "keep")
    toast.message(
      "The description is saved in this browser and will be sent again automatically."
    );
  else if (r.result === "drop")
    toast.error(`The server refused the description: ${r.error ?? ""}`);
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
          Your wallet stays its only authority. Deposit about 0.0015 devnet
          SOL.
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

  async function submit() {
    const errs = eventFormErrors(ev);
    const parsed = ev.recurring ? null : parseSessionForm(sf);
    if (parsed && !parsed.ok) errs.push(...parsed.errors);
    setErrors(errs);
    if (errs.length) return;
    let queued: Address[] = [];
    try {
      const eventId = await nextEventId();
      const built = await newEventIxs({
        issuer,
        authority: signer,
        eventId,
        form: ev,
        session: parsed && parsed.ok ? parsed.values : null,
      });
      // Before the transaction: the descriptions must survive a closed tab.
      queueMeta(built.event, ev.description);
      queued = [built.event];
      if (built.session && parsed?.ok) {
        queueMeta(built.session, parsed.values.description);
        queued.push(built.session);
      }
      const sig = await send({ instructions: built.instructions });
      setDone(sig);
      await uploadMeta(built.event, ev.description);
      if (built.session && parsed?.ok)
        await uploadMeta(built.session, parsed.values.description);
      toast.success(
        ev.recurring
          ? "Event created. Add its first session."
          : "Event and session created."
      );
      onDone(built.event);
    } catch (e) {
      queued.forEach(dropQueuedMeta);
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
            <span>{ev.recurring ? "Yes, several sessions" : "No, one session"}</span>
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
          Only its fingerprint goes on-chain, and it can&apos;t be changed later.
        </span>
      </div>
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
          disabled={isSending}
          onClick={submit}
        >
          {isSending ? "Waiting for the wallet…" : "Sign and create event"}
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

  async function submit() {
    const parsed = parseSessionForm(sf);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors([]);
    let queued: Address | null = null;
    try {
      const built = await newSessionIxs({
        issuer,
        event,
        authority: signer,
        sessionId: await nextSessionId(),
        values: parsed.values,
      });
      queueMeta(built.session, parsed.values.description);
      queued = built.session;
      await send({ instructions: built.instructions });
      await uploadMeta(built.session, parsed.values.description);
      toast.success("Session added.");
      onDone();
    } catch (e) {
      if (queued) dropQueuedMeta(queued);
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
          Empty: the session page shows the event&apos;s description.
        </span>
      </div>
      <Errors list={errors} />
      <div className="row">
        <button
          type="button"
          className="btn primary"
          disabled={isSending}
          onClick={submit}
        >
          {isSending ? "Waiting for the wallet…" : "Sign and add session"}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
