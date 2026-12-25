"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { FRIST_SCHLEIFE_MS, holen } from "@/lib/net/holen";

type Jetzt = Extract<ResponseOf<typeof api.nowPlaying>, { state: "playing" | "paused" }>;
export type Laeuft = { jetzt: Jetzt; programm: ResponseOf<typeof api.playlistProgramm> | null };

/** so oft nachsehen, was gerade läuft (die Seite ist offen und sichtbar) */
const ALLE_MS = 10_000;
/** nach einem Tipp auf „Abspielen“ braucht Spotify einen Moment */
const NACH_START_MS = 1500;

/**
 * Was gerade bei Spotify läuft, für die Playlist-Seite: der Song und – einmal je Song – das Programm dazu (Playlist,
 * Platz, nächste Songs). Ohne Antwort bleibt der Bereich einfach weg: die Seite ist auch ohne ihn vollständig.
 */
export function useLaeuft(an: boolean): { laeuft: Laeuft | null; gleich: () => void } {
  const [laeuft, setLaeuft] = useState<Laeuft | null>(null);
  const jetztFragen = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!an) return;
    let stopped = false;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let programm: { fuer: string; daten: Laeuft["programm"] } | null = null;

    const frage = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        if (document.visibilityState !== "visible") return;
        const r = await callApi(api.nowPlaying, {
          source: "playlists",
          init: { cache: "no-store" },
          fetch: (url, init) => holen(url, { ...init, fristMs: FRIST_SCHLEIFE_MS }),
        });
        if (stopped || !r.ok) return;
        const jetzt = r.data;
        if (jetzt.state !== "playing" && jetzt.state !== "paused") return setLaeuft(null);
        const fuer = `${jetzt.track.id}|${jetzt.kontext ?? ""}`;
        if (programm?.fuer !== fuer) {
          const p = await callApi(api.playlistProgramm, { source: "playlists", query: { kontext: jetzt.kontext } });
          if (stopped) return;
          programm = { fuer, daten: p.ok ? p.data : null };
        }
        setLaeuft({ jetzt, programm: programm.daten });
      } finally {
        busy = false;
        clearTimeout(timer);
        if (!stopped) timer = setTimeout(() => void frage(), ALLE_MS);
      }
    };
    void frage();
    const sichtbar = () => document.visibilityState === "visible" && void frage();
    document.addEventListener("visibilitychange", sichtbar);
    jetztFragen.current = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void frage(), NACH_START_MS);
    };
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sichtbar);
    };
  }, [an]);
  return { laeuft, gleich: useCallback(() => jetztFragen.current(), []) };
}
