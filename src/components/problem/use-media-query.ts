"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * `matchMedia(query).matches`, or `null` on the server and during hydration
 * (the viewport is unknown there; render a CSS-only fallback for `null`).
 */
export function useMediaQuery(query: string): boolean | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => null,
  );
}

/**
 * The workspace breakpoint (DESIGN.md §8): split panes from 961px, tabs and the
 * fixed Run/Submit bar up to 960px. Same edge as Tailwind's `min-[961px]:`.
 */
export const DESKTOP_QUERY = "(min-width: 961px)";
