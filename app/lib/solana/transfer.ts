// System Program transfer, shared by the scripts and the server (claim top-up).
// Encoded by hand (instruction index 2) to avoid an extra dependency. Pure module.

import {
  AccountRole,
  type Address,
  type Instruction,
  type TransactionSigner,
  getStructEncoder,
  getU32Encoder,
  getU64Encoder,
} from "@solana/kit";

export const SYSTEM_PROGRAM = "11111111111111111111111111111111" as Address;
export const TOP_UP_LAMPORTS = 10_000_000n; // 0.01 SOL

export function transferSol(
  from: TransactionSigner,
  to: Address,
  lamports: bigint
): Instruction {
  const data = getStructEncoder([
    ["index", getU32Encoder()],
    ["lamports", getU64Encoder()],
  ]).encode({ index: 2, lamports });
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      {
        address: from.address,
        role: AccountRole.WRITABLE_SIGNER,
        signer: from,
      },
      { address: to, role: AccountRole.WRITABLE },
    ],
    data,
  } as Instruction;
}
