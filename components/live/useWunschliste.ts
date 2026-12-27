"use client";

import { useEffect } from "react";
import { wunschStore, zurueckgehalten } from "@/lib/live/wuensche";
import { holen } from "@/lib/net/holen";
import { istFaellig } from "@/lib/playlists/einreihen";
import { programmStore } from "@/lib/playlists/programm";
import { songContext } from "@/lib/song-context/store";

/** so oft nachsehen, ob ein zurückgehaltener Wunsch dran ist (beim Songwechsel sofort) … */
const NACHSEHEN_MS = 5000;
/** … und nach einem Fehlschlag so lange warten */
const NOCHMAL_MS = 30_000;
/** so lange ohne das Konzert, bis es als beendet gilt (nach einem Neustart lädt es erst) – dann kommen die Wünsche gleich */
const KONZERT_WEG_MS = 20_000;

/**
 * Wunschliste des Abends (lib/live/wuensche.ts): nach einem Neustart laden, und beginnt ein gewünschter Song, abhaken.
 * Wünsche im geplanten Konzert hängt sie an, sobald der Song vor ihrer Stelle läuft (lib/playlists/einreihen.ts).
 */
export function useWunschliste(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    wunschStore.getState().hydrate();
    let stopped = false;
    let laeuft = false;
    let wiederAb = 0;
    /** je Wunsch: seit wann seine Stelle in keinem laufenden Konzert liegt */
    const ohneKonzert = new Map<number, number>();

    const anhaengen = async () => {
      if (laeuft || Date.now() < wiederAb) return;
      laeuft = true;
      try {
        for (const { e, uri, stelle } of zurueckgehalten(wunschStore.getState().liste)) {
          const { song, playback } = songContext.getState();
          if (stopped || !song || !playback.isPlaying) return;
          const faellig = istFaellig(stelle, programmStore.getState());
          const seit = ohneKonzert.get(e.at) ?? Date.now();
          if (faellig === null) ohneKonzert.set(e.at, seit);
          else ohneKonzert.delete(e.at);
          if (!(faellig ?? Date.now() - seit >= KONZERT_WEG_MS)) continue;
          const res = await holen("/api/player/queue", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ uri }),
          });
          if (!res.ok) throw new Error(`Warteschlange ${res.status}`);
          wunschStore.getState().angehaengt(e);
        }
      } catch {
        // Spotify gerade nicht erreichbar: der Wunsch bleibt stehen, gleich noch einmal
        wiederAb = Date.now() + NOCHMAL_MS;
      } finally {
        laeuft = false;
      }
    };

    const abhaken = () => {
      const { song } = songContext.getState();
      if (song) wunschStore.getState().gestartet(song);
    };
    abhaken();
    const timer = setInterval(() => void anhaengen(), NACHSEHEN_MS);
    const offs = [
      songContext.events.on("trackChanged", abhaken),
      programmStore.subscribe((s, prev) => {
        if (s.trackKey !== prev.trackKey) void anhaengen();
      }),
    ];
    return () => {
      stopped = true;
      clearInterval(timer);
      offs.forEach((off) => off());
    };
  }, [enabled]);
}
