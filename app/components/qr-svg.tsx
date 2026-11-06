// A QR code as one SVG path, from the `qrcode` library's module matrix (no innerHTML).
// Dark modules on a light tile with a 4-module quiet zone: phone cameras read light-on-dark QR
// codes badly, so this is the one light area of the dark brand (docs/brand.md, decision Β3 of 3α).
import QRCode from "qrcode";

const QUIET = 4;

export function QrSvg({ text, label }: { text: string; label: string }) {
  const { size, data } = QRCode.create(text, {
    errorCorrectionLevel: "M",
  }).modules;
  let d = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (data[y * size + x]) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
  const full = size + QUIET * 2;
  return (
    <svg
      className="qr-svg"
      viewBox={`0 0 ${full} ${full}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect className="qr-light" width={full} height={full} />
      <path className="qr-dark" d={d} />
    </svg>
  );
}
