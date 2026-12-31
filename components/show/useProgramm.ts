"use client";

import { useEffect } from "react";
import { api } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { fixtures } from "@/lib/song-context/fixtures";
import { songContext } from "@/lib/song-context/store";
import { settings } from "@/lib/settings";
import { isShowProfil } from "@/lib/show/profil";
import { isThemeChoice } from "@/lib/stage/themes";
import { RICHTUNGEN } from "@/lib/playlists/richtung";
import { platzIn, programmStore } from "@/lib/playlists/programm";
import type { SongStatic } from "@/lib/song-context/schema";
import { halbzeitPlatz, programmKennung, type PlaylistStil, type Programm } from "@/lib/playlists/schema";

/** so lange nach dem Songwechsel fragen: Spotify braucht einen Moment, bis die Warteschlange stimmt */
const NACH_WECHSEL_MS = 1500;
/** gehörte Songs des Programms (überlebt einen Neustart des Kiosks mitten im Abend) */
const MERKER = "ss_programm";
const MERKER_GILT_MS = 6 * 3600_000;

type Merker = { kennung: string; gehoert: number[]; at: number };
function lies(): Merker | null {
  try {
    const m = JSON.parse(localStorage.getItem(MERKER) ?? "null") as Merker | null;
    return m && Array.isArray(m.gehoert) && Date.now() - m.at < MERKER_GILT_MS ? m : null;
  } catch {
    return null;
  }
}

const gehoertDazu = (song: SongStatic) => {
  const { programm } = programmStore.getState();
  const [title, artist] = [song.track.title, song.artists[0]?.name ?? ""];
  return !!programm && platzIn(programm, { trackKey: song.trackKey, title, artist }) >= 0;
};

/**
 * Lädt das Programm zum laufenden Song: je Songwechsel (und wenn die Playlist wechselt) einmal – so stimmen auch
 * Zufallswiedergabe und Warteschlange. Demos kennen kein Programm; `?programm=1` zeigt eins aus den Demo-Songs, in dem
 * der Song der `n`-te ist (`?programm=letzter`: der letzte).
 */
export function useProgramm({ live, demo }: { live: boolean; demo?: string }) {
  useEffect(() => {
    if (!live) {
      const p = demo ? demoProgramm(demo) : null;
      // Album: die Songs davor liefen schon (Albumabend)
      const davor = p?.art === "album" ? p.songs.findIndex((s) => s.uri.endsWith(`:${fixtures[demo!]?.trackKey}`)) : 0;
      if (p) programmStore.getState().lade(p, { stil: demoStil(), gehoert: Array.from({ length: davor }, (_, i) => i) });
      return () => programmStore.getState().leeren();
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gefragt = "";
    let kontext: string | undefined;

    const lade = async (trackKey: string, kontext: string | undefined) => {
      const r = await callApi(api.playlistProgramm, { source: "programm", query: { kontext } });
      // inzwischen läuft ein anderer Song: dessen Abfrage ist schon unterwegs
      if (stopped || !r.ok || songContext.getState().song?.trackKey !== trackKey) return;
      const { programm, gemischt, naechste, stil } = r.data;
      const merker = lies();
      const s = programmStore.getState();
      s.lade(programm, {
        gemischt,
        naechste,
        stil,
        ...(programm && merker?.kennung === programmKennung(programm) ? { gehoert: merker.gehoert } : {}),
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
      // andere Playlist: gleich nachsehen – ihre Handschrift (Bühne, Profil) soll stehen, bevor der Song richtig losgeht
      if (kontext === undefined || kontext !== (playback.kontext ?? "")) {
        if (kontext !== undefined) programmStore.getState().stilWeg();
        kontext = playback.kontext ?? "";
        void lade(song.trackKey, playback.kontext);
      } else if (!kontext && !gehoertDazu(song)) {
        // ein Konzert beginnt, während schon einzelne Songs liefen: Spotify nennt dazu nichts. Seine Bühne und die Eröffnung
        // (lib/stage/eroeffnung.ts) sollen trotzdem von Anfang an stehen
        void lade(song.trackKey, undefined);
      }
      timer = setTimeout(() => void lade(song.trackKey, playback.kontext), NACH_WECHSEL_MS);
    };
    pruefe();
    // wer von Hand umstellt (hier oder am Handy), meint es so: das geht der Handschrift der Playlist vor. Beim Start
    // geladene ältere Einstellungen zählen nicht (`changedAt` von früher)
    const beginn = Date.now();
    let { stage, profil } = settings.getState();
    const offs = [
      songContext.subscribe(pruefe),
      settings.subscribe((s, prev) => {
        if (s.changedAt === prev.changedAt) return;
        if (s.changedAt > beginn && s.stage !== stage) programmStore.getState().umgestellt("buehne");
        if (s.changedAt > beginn && s.profil !== profil) programmStore.getState().umgestellt("profil");
        ({ stage, profil } = s);
      }),
      programmStore.subscribe((s, prev) => {
        if (!s.programm || s.gehoert === prev.gehoert) return;
        const kennung = programmKennung(s.programm);
        try {
          localStorage.setItem(MERKER, JSON.stringify({ kennung, gehoert: s.gehoert, at: Date.now() } satisfies Merker));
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

/** Demos: Handschrift der Playlist, `?programm=1&stil=festival,karaoke,Omas 80.` (Bühne, Profil, Motto – leer lassen geht) */
function demoStil(): PlaylistStil | null {
  const [buehne, profil, motto] = (new URLSearchParams(window.location.search).get("stil") ?? "").split(",");
  return {
    ...(isThemeChoice(buehne) && buehne !== "auto" ? { buehne } : {}),
    ...(isShowProfil(profil) ? { profil } : {}),
    ...(motto ? { motto } : {}),
  };
}

/**
 * Demos: Programm aus den Demo-Songs (`?programm=1`, `erster`, `letzter`, Konzert: `halbzeit`; Albumabend: `album`, `albumende`), sonst keins;
 * `&richtungen=techno` macht daraus einen Abend in dieser Musikrichtung
 */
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
  // für eine Halbzeit reichen fünf Demo-Songs nicht: einer kommt zweimal
  if (wunsch === "halbzeit") songs.push(songs[0]!);
  const halbzeit = Math.max(0, halbzeitPlatz(songs.length + 1) - 1);
  const stelle = { erster: 0, halbzeit, album: 2, letzter: songs.length, albumende: songs.length }[wunsch] ?? 1;
  songs.splice(stelle, 0, dieser!);
  if (wunsch.startsWith("album"))
    return { id: `spotify:album:${"0".repeat(22)}`, art: "album", name: "Nachtschicht", total: songs.length, songs };
  const gewollt = new URLSearchParams(window.location.search).get("richtungen")?.split(",") ?? [];
  const richtungen = RICHTUNGEN.filter((r) => gewollt.includes(r));
  const abend = { id: `spotify:playlist:${"0".repeat(22)}`, name: "Sommer 2026", total: songs.length, songs };
  if (wunsch === "halbzeit") return { ...abend, art: "konzert", ...(richtungen.length && { richtungen }) };
  return richtungen.length ? { ...abend, art: "konzert", richtungen } : { ...abend, art: "playlist" };
}
