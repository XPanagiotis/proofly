"use client";
// Claim from inside the app (/claim): for a participant already in Phantom's browser, who cannot
// scan a QR with the phone's camera app or paste a link into the address bar.
//   - "Scan QR": getUserMedia + the browser's BarcodeDetector, no package. Shown only when the
//     browser has both (e.g. not on iPhone); otherwise only the paste field stays.
//   - "Paste a claim link": the bare <session>.<code> or a full URL of this site.
// Both go through claimPathFromInput, so the page only ever opens /c/<session>.<code> here.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { claimPathFromInput } from "../lib/claim-token";
import { WEB_SHELL_NOTE, useIsWebShell } from "../lib/client/use-web-shell";

/** The part of the Barcode Detection API used here (not in TypeScript's DOM lib). */
type Detector = {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
};
type DetectorClass = {
  new (options?: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};

function detectorClass(): DetectorClass | undefined {
  return (window as unknown as { BarcodeDetector?: DetectorClass })
    .BarcodeDetector;
}

const noop = () => () => {};

/** true only in a browser with both getUserMedia and BarcodeDetector; false on the server. */
function useCanScan(): boolean {
  return useSyncExternalStore(
    noop,
    () =>
      !!detectorClass() &&
      typeof navigator.mediaDevices?.getUserMedia === "function",
    () => false
  );
}

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Camera access was denied. Allow the camera for this site, or paste the claim link below.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No camera found. Paste the claim link below.";
  if (name === "NotReadableError")
    return "The camera is in use by another app. Close it and try again.";
  return "The camera could not start here. Paste the claim link below.";
}

function Scanner({ onPath }: { onPath: (path: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [state, setState] = useState<"idle" | "starting" | "scanning">("idle");
  const [message, setMessage] = useState<string>();
  const [unsupported, setUnsupported] = useState(false);

  function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState("idle");
  }

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    []
  );

  async function start() {
    const Det = detectorClass();
    if (!Det) return setUnsupported(true);
    setMessage(undefined);
    setState("starting");
    try {
      const formats = (await Det.getSupportedFormats?.()) ?? ["qr_code"];
      if (!formats.includes("qr_code")) {
        setState("idle");
        return setUnsupported(true);
      }
      const detector = new Det({ formats: ["qr_code"] });
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      setState("scanning");
      let busy = false;
      timer.current = setInterval(async () => {
        if (busy || v.readyState < 2) return;
        busy = true;
        try {
          const codes = await detector.detect(v);
          for (const c of codes) {
            const r = claimPathFromInput(c.rawValue, window.location.origin);
            if (r.ok) {
              stop();
              return onPath(r.path);
            }
            setMessage(`That QR is not a Proofly claim code. ${r.error}`);
          }
        } catch {
          // a frame that fails to decode: try the next one
        } finally {
          busy = false;
        }
      }, 250);
    } catch (e) {
      stop();
      setMessage(cameraError(e));
    }
  }

  if (unsupported)
    return (
      <p className="muted small">
        This browser can&apos;t read QR codes. Paste the claim link below.
      </p>
    );

  return (
    <div className="scan">
      <video
        ref={video}
        className="scan-video"
        hidden={state !== "scanning"}
        playsInline
        muted
        aria-label="Camera preview"
      />
      {state === "scanning" ? (
        <>
          <p className="muted small" role="status">
            Point the camera at the QR on the issuer&apos;s screen.
          </p>
          <button type="button" className="btn wide" onClick={stop}>
            Stop camera
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn primary wide"
          disabled={state === "starting"}
          onClick={start}
        >
          {state === "starting" ? "Starting the camera…" : "Scan QR"}
        </button>
      )}
      {message && (
        <div className="notice bad" role="alert">
          {message}
        </div>
      )}
    </div>
  );
}

export default function ClaimEntry() {
  const router = useRouter();
  const canScan = useCanScan();
  const inShell = useIsWebShell();
  const [link, setLink] = useState("");
  const [error, setError] = useState<string>();

  function open(e: React.FormEvent) {
    e.preventDefault();
    const r = claimPathFromInput(link, window.location.origin);
    if (!r.ok) return setError(r.error);
    setError(undefined);
    router.push(r.path);
  }

  return (
    <div className="focus">
      <div className="claim-hero">
        <span className="lbl">Claim</span>
        <h2>Claim a credential</h2>
        <p className="sub">
          At the end of a session the issuer shows a QR that changes every 30
          seconds. {inShell ? "Paste" : "Scan it here, or paste"} the link under
          it.
        </p>
      </div>
      {inShell ? (
        <p className="muted small">{WEB_SHELL_NOTE}</p>
      ) : (
        canScan && <Scanner onPath={(p) => router.push(p)} />
      )}
      <form className="field" onSubmit={open} noValidate>
        <label className="flabel" htmlFor="claim-link">
          Paste a claim link
        </label>
        <input
          id="claim-link"
          className="input mono"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setError(undefined);
          }}
          placeholder="https://…/c/<session>.<code>"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="url"
          enterKeyHint="go"
          aria-invalid={!!error}
          aria-describedby={error ? "claim-link-err" : undefined}
        />
        {error && (
          <p className="bad small" id="claim-link-err" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary wide">
          Open claim
        </button>
      </form>
      <p className="muted small">
        Only Proofly claim links (…/c/&lt;session&gt;.&lt;code&gt;) open here.
        A code lasts 30–60 seconds: if it has expired, scan the current QR.
      </p>
    </div>
  );
}
