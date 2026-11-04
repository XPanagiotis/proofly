"use client";

import { useState, useRef, useEffect } from "react";
import { useWallet } from "../lib/wallet/context";
import { useBalance } from "../lib/hooks/use-balance";
import { lamportsToSolString } from "../lib/lamports";
import { ellipsify } from "../lib/explorer";
import { useCluster } from "./cluster-context";

export function WalletButton() {
  const { connectors, connect, disconnect, wallet, status, error } =
    useWallet();

  const { getExplorerUrl } = useCluster();
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const address = wallet?.account.address;
  const balance = useBalance(address);

  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        close();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (status !== "connected") {
    return (
      <div className="relative" ref={ref}>
        <button
          onClick={() => (isOpen ? close() : open())}
          className="h-10 cursor-pointer rounded-[10px] border border-line-strong bg-surface px-3 font-mono text-xs text-text transition hover:border-text-muted"
        >
          Connect Wallet
        </button>

        {isOpen && (
          <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-line-strong bg-surface p-3">
            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.06em] text-muted">
              Choose a wallet
            </p>
            <div className="space-y-1">
              {connectors.map((connector) => (
                <button
                  key={connector.id}
                  onClick={async () => {
                    try {
                      await connect(connector.id);
                      close();
                    } catch {
                      // connection errors are surfaced through context state
                    }
                  }}
                  disabled={status === "connecting"}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm font-medium transition hover:bg-cream disabled:opacity-50 disabled:pointer-events-none"
                >
                  {connector.icon && (
                    <img
                      src={connector.icon}
                      alt=""
                      className="h-5 w-5 rounded"
                    />
                  )}
                  <span>{connector.name}</span>
                </button>
              ))}
            </div>
            {status === "connecting" && (
              <p className="mt-2 font-mono text-xs text-muted">Connecting...</p>
            )}
            {error != null && (
              <p className="mt-2 text-xs text-destructive">
                {error instanceof Error ? error.message : String(error)}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => (isOpen ? close() : open())}
        className="flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-3 font-mono text-xs text-text transition hover:border-text-muted"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-text-muted" />
        <span className="font-mono">{ellipsify(address!, 4)}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-line-strong bg-surface p-4">
          <div className="mb-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-muted">
              Balance
            </p>
            <p className="text-[22px] font-semibold tabular-nums">
              {balance.lamports != null
                ? lamportsToSolString(balance.lamports)
                : "\u2014"}{" "}
              <span className="text-sm font-normal text-muted">SOL</span>
            </p>
          </div>

          <div className="mb-3 rounded-[10px] border border-line bg-surface-sunken px-3 py-2">
            <p className="break-all font-mono text-xs text-text-faint">
              {address}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleCopy}
              className="min-h-11 flex-1 cursor-pointer rounded-[10px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold transition hover:border-text-muted"
            >
              {copied ? "Copied!" : "Copy address"}
            </button>
            <a
              href={getExplorerUrl(`/address/${address}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-line-strong bg-surface px-3 py-2 text-center text-xs font-semibold transition hover:border-text-muted"
            >
              Explorer
            </a>
          </div>

          <button
            onClick={() => {
              disconnect();
              close();
            }}
            className="mt-2 min-h-11 w-full cursor-pointer rounded-[10px] border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-destructive transition hover:border-destructive"
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
