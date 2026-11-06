"use client";
// The theme switch of the header. The icon is chosen by CSS (globals.css), so it is right from the
// first paint; the label needs the theme, which is known only in the browser.

import { useEffect, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Icon } from "./ui";

const noop = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const inBrowser = useSyncExternalStore(
    noop,
    () => true,
    () => false
  );
  const light = inBrowser && resolvedTheme === "light";

  // The browser's own bar follows the page.
  useEffect(() => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
  }, [resolvedTheme]);

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
      onClick={() => setTheme(light ? "dark" : "light")}
    >
      <span className="sun">
        <Icon name="sun" />
      </span>
      <span className="moon">
        <Icon name="moon" />
      </span>
    </button>
  );
}
