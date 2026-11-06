// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { DARK, LIGHT, type Token } from "./brand-tokens";
import { contrast } from "./contrast";

const TEXT = 4.5;
const ICON = 3;

/** Every text color on every background it is used on (docs/brand.md and app/globals.css). */
const TEXT_PAIRS: [Token, Token][] = [
  ["text", "bg"],
  ["text", "surface"],
  ["text", "surface-sunken"],
  ["text-body", "bg"],
  ["text-body", "surface"],
  ["text-body", "surface-sunken"],
  ["text-muted", "bg"],
  ["text-muted", "surface"],
  ["text-muted", "surface-sunken"],
  ["text-faint", "bg"],
  ["text-faint", "surface"],
  ["text-faint", "surface-sunken"],
  ["on-accent", "accent"],
  ["accent-soft-text", "accent-soft-bg"],
  ["accent-soft-text", "bg"],
  ["accent-soft-text", "surface"],
  ["accent-soft-text", "surface-sunken"],
  ["verified", "bg"], // DEVNET
  ["verified", "surface"], // chain card status
  ["verified", "surface-sunken"], // 5/5 PASS
  ["verified", "verified-bg"], // status chip of the verify panel
  ["verified-text", "verified-bg"],
  ["warn-text", "warn-bg"],
  ["error", "bg"], // error text
  ["error", "surface"],
  ["error", "surface-sunken"],
  ["error", "error-bg"], // status chip of the verify panel
  ["error-text", "error-bg"],
];

/** Icons and stars. */
const ICON_PAIRS: [Token, Token][] = [
  ["warn", "bg"],
  ["warn", "surface"], // stars
  ["warn", "surface-sunken"], // ⚠ and the chain card's stars
  ["warn", "warn-bg"],
  ["verified", "verified-bg"], // ✓ in a chip
  ["verified", "surface-sunken"], // ✓ in the verify panel
  ["verified", "bg"], // the dot of the mark
  ["error", "error-bg"],
  ["error", "surface-sunken"], // ✗
  ["accent", "bg"], // the frame of the mark
  ["text-faint", "surface-sunken"], // the "not applicable" icon
];

for (const [name, tokens] of [
  ["dark", DARK],
  ["light", LIGHT],
] as const) {
  for (const [pairs, min, what] of [
    [TEXT_PAIRS, TEXT, "text"],
    [ICON_PAIRS, ICON, "icon"],
  ] as const)
    test(`${name}: every ${what} pair reaches ${min}:1`, () => {
      const failing = pairs
        .map(([fg, bg]) => ({ fg, bg, ratio: contrast(tokens[fg], tokens[bg]) }))
        .filter((p) => p.ratio < min)
        .map((p) => `--${p.fg} on --${p.bg}: ${p.ratio.toFixed(2)}`);
      assert.deepEqual(failing, []);
    });
}

test("contrast: black on white is 21:1", () => {
  assert.equal(Math.round(contrast("#000000", "#FFFFFF")), 21);
  assert.equal(contrast("#123456", "#123456"), 1);
});

const css = readFileSync("app/globals.css", "utf8");

/** The declarations of the first rule whose selector is exactly `selector`. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, selector);
  return css.slice(start, css.indexOf("}", start));
}

function tokensIn(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of text.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6});/g))
    out[m[1]] = m[2].toUpperCase();
  return out;
}

test("globals.css has the same tokens as brand-tokens.ts", () => {
  const dark = tokensIn(block(":root,\n.qr-stage"));
  const light = tokensIn(block(".light"));
  for (const [t, value] of Object.entries(DARK)) assert.equal(dark[t], value, t);
  for (const [t, value] of Object.entries(LIGHT)) assert.equal(light[t], value, t);
});

test("docs/brand.md has every value of both themes", () => {
  const brand = readFileSync("docs/brand.md", "utf8").toUpperCase();
  for (const value of [...Object.values(DARK), ...Object.values(LIGHT)])
    assert.ok(brand.includes(value), value);
});

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === "generated" ? [] : sources(path);
    return e.name.endsWith(".tsx") ? [path] : [];
  });
}

test("no hex color in a component: only tokens", () => {
  const found = sources("app").filter((f) =>
    /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/.test(readFileSync(f, "utf8"))
  );
  assert.deepEqual(found, []);
});

test("no hex color in globals.css outside the token blocks", () => {
  const rest = css
    .replace(block(":root,\n.qr-stage"), "")
    .replace(block(".light"), "")
    .replace(/--qr-(light|dark):\s*#[0-9a-fA-F]{6};/g, "");
  assert.deepEqual(rest.match(/#[0-9a-fA-F]{6}\b/g), null);
});
