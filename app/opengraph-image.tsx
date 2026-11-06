// The link preview of Proofly, built with next/og, which ships with Next: no new package. Static, in
// the dark theme's colors whatever the visitor's theme: next/og cannot read CSS variables, so they
// come as data. next/og's own default font, because a brand font would have to be fetched.
import { ImageResponse } from "next/og";
import { DARK } from "./lib/brand-tokens";

export const alt = "Proofly: reviews only from people who were there.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: DARK.bg,
        color: DARK.text,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <svg width="72" height="72" viewBox="0 0 32 32">
          <rect
            x="2"
            y="2"
            width="28"
            height="28"
            rx="8"
            fill="none"
            stroke={DARK.accent}
            strokeWidth="1.8"
          />
          <path
            d="M11 23V9h6.2a4.4 4.4 0 0 1 0 8.8H11"
            fill="none"
            stroke={DARK.text}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22.5" cy="22.5" r="2.6" fill={DARK.verified} />
        </svg>
        <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: "-0.01em" }}>
          proofly
        </div>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 76,
          lineHeight: 1.05,
          fontWeight: 600,
          letterSpacing: "-0.03em",
          maxWidth: 960,
        }}
      >
        Reviews only from people who were there.
      </div>
      <div style={{ display: "flex", fontSize: 28, color: DARK["text-muted"] }}>
        Verified provenance, not verified truth · Solana devnet
      </div>
    </div>,
    size
  );
}
