// Instructions of the issuer dashboard, built from the Codama client. Pure (PDAs are derived
// locally, no network) and tested. The wallet signs them as one transaction each.

import type { Address, Instruction, TransactionSigner } from "@solana/kit";
import {
  EventKind,
  findEventPda,
  findIssuerPda,
  findSessionPda,
  getCreateEventInstructionAsync,
  getCreateSessionInstructionAsync,
  getInitIssuerInstructionAsync,
  getRevokeCredentialInstruction,
  getSetClaimSignerInstruction,
} from "../generated/reviews";
import { contentHashFromDigests, fromHex } from "./hash";

/** metadata_hash of a description with its photos (sha256 hex, in order): no salt. */
export function metaHashWithPhotos(
  description: string,
  photos: string[] = []
): Promise<Uint8Array> {
  return contentHashFromDigests(
    new Uint8Array(0),
    description,
    photos.map(fromHex)
  );
}
import type { EventForm, SessionValues } from "./issuer-forms";

export async function issuerAddress(creator: Address): Promise<Address> {
  return (await findIssuerPda({ creator }))[0];
}

export async function initIssuerIx(
  creator: TransactionSigner,
  name: string
): Promise<Instruction> {
  return getInitIssuerInstructionAsync({ creator, name });
}

/** "Turn on QR claims" with the server's key, or "Turn off" with null. */
export function setClaimSignerIx(
  issuer: Address,
  authority: TransactionSigner,
  claimSigner: Address | null
): Instruction {
  return getSetClaimSignerInstruction({ issuer, authority, claimSigner });
}

/**
 * "Revoke" (F09): revoke_credential, signed by the authority. The program sets revoked = true and
 * revoked_at = now once (a second revoke fails with CredentialRevoked); issued_count stays.
 */
export function revokeCredentialIx(
  issuer: Address,
  authority: TransactionSigner,
  credential: Address
): Instruction {
  return getRevokeCredentialInstruction({ issuer, credential, authority });
}

export type NewEvent = {
  event: Address;
  /** Set for a non-recurring event: its only session, created in the same transaction. */
  session: Address | null;
  instructions: Instruction[];
};

/**
 * create_event, and for a non-recurring event also create_session with session_id = 1 in the
 * same transaction (spec Β1: one approval in the wallet). A recurring event gets its sessions later
 * with "Add session".
 */
export async function newEventIxs(input: {
  issuer: Address;
  authority: TransactionSigner;
  eventId: bigint;
  form: EventForm;
  /** sha256 hex of the event's photos, in order. */
  photos?: string[];
  session: SessionValues | null;
}): Promise<NewEvent> {
  const { issuer, authority, eventId, form } = input;
  if (!form.recurring && !input.session)
    throw new Error("A non-recurring event needs its session details");
  const [event] = await findEventPda({ issuer, eventId });
  const instructions: Instruction[] = [
    await getCreateEventInstructionAsync({
      issuer,
      event,
      authority,
      eventId,
      kind: EventKind[form.kind],
      name: form.name,
      metadataHash: await metaHashWithPhotos(form.description, input.photos),
      recurring: form.recurring,
    }),
  ];
  let session: Address | null = null;
  if (!form.recurring && input.session) {
    const s = await newSessionIxs({
      issuer,
      event,
      authority,
      sessionId: 1n,
      values: input.session,
    });
    session = s.session;
    instructions.push(...s.instructions);
  }
  return { event, session, instructions };
}

export async function newSessionIxs(input: {
  issuer: Address;
  event: Address;
  authority: TransactionSigner;
  sessionId: bigint;
  values: SessionValues;
  /** sha256 hex of the session's own photos, in order. */
  photos?: string[];
}): Promise<{ session: Address; instructions: Instruction[] }> {
  const { issuer, event, authority, sessionId, values: v } = input;
  const [session] = await findSessionPda({ event, sessionId });
  return {
    session,
    instructions: [
      await getCreateSessionInstructionAsync({
        issuer,
        event,
        session,
        authority,
        sessionId,
        startsAt: BigInt(v.startsAt),
        place: v.place,
        metadataHash: await metaHashWithPhotos(v.description, input.photos),
        claimStart: BigInt(v.claimStart),
        claimEnd: BigInt(v.claimEnd),
        maxParticipants: v.maxParticipants,
      }),
    ],
  };
}
