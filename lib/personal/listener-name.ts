"use client";

import { useSyncExternalStore } from "react";
import { firstName } from "@/lib/show/widmung";

/**
 * Vorname des angemeldeten Hörers (aus der eigenen Sitzung, `/api/now-playing`) – nur im Speicher des Browsers, für
 * Widmungen des Sängers. Nicht speichern, nicht an Server oder KI weitergeben.
 */
let current: string | undefined;
const listeners = new Set<() => void>();

export function setListenerName(display: string | null | undefined): void {
  const next = firstName(display);
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

export const listenerName = (): string | undefined => current;

export function useListenerName(): string | undefined {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => current,
    () => undefined,
  );
}
