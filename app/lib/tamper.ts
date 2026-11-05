// F31 (Could), for the demo: "Simulate a server that changed one letter". The verify panel changes
// one letter of its own copy of the text, in the browser, before the hash. Nothing is sent to the
// server or to Solana; it shows that one letter is enough for ✗. Pure. Same rule as the
// prototype: the first letter becomes "a" (or "o" if it already is "a"); text without a letter
// gets a "." at the end.

export type Tampered = {
  text: string;
  /** Position of the change in the original text (UTF-16 index), and what changed. */
  at: number;
  /** The same position as a person counts it: characters (code points) from 1, for the label. */
  position: number;
  from: string;
  to: string;
};

export function tamperOneLetter(text: string): Tampered {
  const m = /\p{L}/u.exec(text);
  const position = (i: number) => [...text.slice(0, i)].length + 1;
  if (!m)
    return {
      text: text + ".",
      at: text.length,
      position: position(text.length),
      from: "",
      to: ".",
    };
  const from = m[0];
  const to = from === "a" ? "o" : "a";
  return {
    text: text.slice(0, m.index) + to + text.slice(m.index + from.length),
    at: m.index,
    position: position(m.index),
    from,
    to,
  };
}
