"use client";

import { useEffect } from "react";
import { api } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { fixtures } from "@/lib/song-context/fixtures";
import { songContext } from "@/lib/song-context/store";
import { programmStore } from "@/lib/playlists/programm";
import type { Programm } from "@/lib/playlists/schema";

/** so lange nach dem Songwechsel fragen: Spotify braucht einen Moment, bis die Warteschlange stimmt */
const NACH_WECHSEL_MS = 1500;
/** gehörte Songs des Programms (überlebt einen Neustart des Kiosks mitten im Abend) */
const MERKER = "ss_programm";
const MERKER_GILT_MS = 6 * 3600_000;

type Merker = { id: string; art: string; gehoert: number[]; at: number };
function lies(): Merker | null {
  try {
    const m = JSON.parse(localStorage.getItem(MERKER) ?? "null") as Merker | null;
    return m && Array.isArray(m.gehoert) && Date.now() - m.at < MERKER_GILT_MS ? m : null;
  } catch {
    return null;
  }
}

/**
 * Lädt das Programm zum laufenden Song: je Songwechsel (und wenn die Playlist wechselt) einmal – so stimmen auch
 * Zufallswiedergabe und Warteschlange. Demos kennen kein Programm; `?programm=1` zeigt eins aus den Demo-Songs, in dem
 * der Song der `n`-te ist (`?programm=letzter`: der letzte).
 */
export function useProgramm({ live, demo }: { live: boolean; demo?: string }) {
  useEffect(() => {
    if (!live) {
      const p = demo ? demoProgramm(demo) : null;
      if (p) programmStore.getState().lade(p);
      return () => programmStore.getState().leeren();
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gefragt = "";

    const lade = async (trackKey: string, kontext: string | undefined) => {
      const r = await callApi(api.playlistProgramm, { source: "programm", query: { kontext } });
      // inzwischen läuft ein anderer Song: dessen Abfrage ist schon unterwegs
      if (stopped || !r.ok || songContext.getState().song?.trackKey !== trackKey) return;
      const { programm, gemischt, naechste } = r.data;
      const merker = lies();
      const s = programmStore.getState();
      s.lade(programm, {
        gemischt,
        naechste,
        ...(programm && merker?.id === programm.id && merker.art === programm.art ? { gehoert: merker.gehoert } : {}),
      });
      // zuletzt gestartetes Konzert, aber jemand spielt längst einzelne andere Songs
      const { platz, gehoert } = programmStore.getState();
      if (programm && !kontext && platz < 0 && !gehoert.length) s.lade(null, { naechste });
    };

    const pruefe = () => {
      const { song, playback } = songContext.getState();
      if (!song) {
        gefragt = "";
        return;
      }
      const jetzt = `${song.trackKey}|${playback.kontext ?? ""}`;
      if (jetzt === gefragt) return;
      gefragt = jetzt;
      clearTimeout(timer);
      timer = setTimeout(() => void lade(song.trackKey, playback.kontext), NACH_WECHSEL_MS);
    };
    pruefe();
    const offs = [
      songContext.subscribe(pruefe),
      programmStore.subscribe((s, prev) => {
        if (!s.programm || s.gehoert === prev.gehoert) return;
        const { id, art } = s.programm;
        try {
          localStorage.setItem(MERKER, JSON.stringify({ id, art, gehoert: s.gehoert, at: Date.now() } satisfies Merker));
        } catch {
          /* privater Modus: dann nur im Speicher */
        }
      }),
    ];
    return () => {
      stopped = true;
      clearTimeout(timer);
      offs.forEach((off) => off());
    };
  }, [live, demo]);
}

/** Demos: Programm aus den Demo-Songs (`?programm=1`, `?programm=letzter`), sonst keins */
function demoProgramm(demo: string): Programm | null {
  const wunsch = new URLSearchParams(window.location.search).get("programm");
  const fx = fixtures[demo];
  if (!wunsch || !fx) return null;
  const songs = Object.values(fixtures).map((s) => ({
    uri: `spotify:track:${s.trackKey}`,
    title: s.track.title,
    artist: s.artists.map((a) => a.name).join(", "),
    ...(s.album.coverUrl.startsWith("https://") ? { imageUrl: s.album.coverUrl } : {}),
    durationMs: s.track.durationMs,
  }));
  const at = songs.findIndex((s) => s.uri.endsWith(`:${fx.trackKey}`));
  const [dieser] = songs.splice(at, 1);
  songs.splice(wunsch === "letzter" ? songs.length : 1, 0, dieser!);
  return { id: `spotify:playlist:${"0".repeat(22)}`, art: "playlist", name: "Sommer 2026", total: songs.length, songs };
}
