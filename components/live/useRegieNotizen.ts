"use client";

import { useEffect } from "react";
import { notizenSchema, notizStore } from "@/lib/show/regie-notiz";
import { songContext } from "@/lib/song-context/store";
import { holen } from "@/lib/net/holen";

/** Lädt beim Songwechsel die Regie-Notizen des Kontos (lib/show/regie-notiz.ts); Änderungen kommen als Befehl. */
export function useRegieNotizen(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let ctrl: AbortController | undefined;
    const load = async (trackKey: string) => {
      ctrl?.abort();
      const mine = (ctrl = new AbortController());
      try {
        const r = await holen(`/api/regie-notizen?track=${encodeURIComponent(trackKey)}`, { signal: mine.signal });
        if (!r.ok) return;
        const p = notizenSchema.safeParse(((await r.json()) as { notizen?: unknown }).notizen);
        // inzwischen per Befehl geändert: der neuere Stand bleibt
        if (p.success && !mine.signal.aborted && notizStore.getState().trackKey !== trackKey)
          notizStore.getState().set(trackKey, p.data);
      } catch {
        /* Notizen sind optional */
      }
    };
    const off = songContext.subscribe(
      (s) => s.song?.trackKey,
      (key) => key && !key.startsWith("demo-") && void load(key),
      { fireImmediately: true },
    );
    return () => {
      ctrl?.abort();
      off();
    };
  }, [enabled]);
}
