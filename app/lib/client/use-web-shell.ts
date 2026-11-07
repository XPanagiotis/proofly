"use client";

import { useSyncExternalStore } from "react";
import { isWebShell } from "../phantom";

const noop = () => () => {};

/** The dApp Store's WebView shell has no file chooser and no camera, so photos and QR scanning stay out. */
export const WEB_SHELL_NOTE =
  "Photos and QR scanning work in your phone's browser";

/** True inside the shell; false on the server and during hydration. */
export function useIsWebShell(): boolean {
  return useSyncExternalStore(
    noop,
    () => isWebShell(navigator.userAgent),
    () => false
  );
}
