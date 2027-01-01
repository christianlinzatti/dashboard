"use client";

import { useEffect } from "react";
import { rasterMs } from "@/lib/audio/lock";
import type { Ausgang } from "@/lib/live/crowd-sound";
import { aufDemSchlag, istDran, istSprung, spieleMitruf, verstumme } from "@/lib/live/mitruf-ton";
import { planuhr } from "@/lib/dance/planuhr";
import { pultDran, spielePult } from "@/lib/live/pult-ton";
import { settings } from "@/lib/settings";
import { taktOf } from "@/lib/song-context/takt";
import { songContext } from "@/lib/song-context/store";
import { stageInfo } from "@/lib/stage/stage-info";
import { roomFor, volumeFor } from "./useCrowdSound";

/** so oft wird nach Einsätzen gesehen (Songzeit) */
const SCHRITT_MS = 100;
/** der Song bleibt die Hauptsache: währenddessen ist die Menge leiser als beim Applaus danach */
const ANTEIL = 0.8;

/** Was gerade klingt: jeder Einsatz einmal, und alles verstummt auf einmal */
function spieler() {
  let klingt: Ausgang[] = [];
  // nach Art und Beginn: ein neu gerechneter Tanzplan bringt dieselben Einsätze noch einmal
  const gespielt = new Set<string>();
  return {
    still() {
      klingt.forEach(verstumme);
      klingt = [];
      gespielt.clear();
    },
    spiele(m: { art: string; startMs: number }, ton: () => Ausgang | undefined) {
      const key = `${m.art}:${Math.round(m.startMs)}`;
      if (gespielt.has(key)) return;
      gespielt.add(key);
      const r = ton();
      // die letzten paar reichen: was davor war, ist verklungen
      if (r) klingt = [...klingt.slice(-5), r];
    },
  };
}

/**
 * Die Menge antwortet, ruft „Hey!“ und singt mit (lib/live/mitruf.ts, nur mit „Publikumsgeräusche“), und der DJ scratcht, rauscht oder bremst
 * zwischen zwei Songs (lib/live/pult-ton.ts, nur mit „DJ-Geräusche“). Nur live. Hält die Musik an, wechselt der Song oder springt jemand darin,
 * verstummt alles sofort.
 */
export function useMitruf(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const menge = spieler();
    const pult = spieler();
    const still = () => {
      menge.still();
      pult.still();
    };
    let zuletzt = { positionMs: 0, uhrMs: 0 };
    const offZeit = songContext.subscribe(
      (s) => Math.floor(s.positionMs / SCHRITT_MS),
      () => {
        const { song, positionMs, playback, live } = songContext.getState();
        const jetzt = { positionMs, uhrMs: performance.now() };
        if (istSprung(zuletzt, jetzt)) still();
        zuletzt = jetzt;
        const plan = stageInfo.getState().mitrufe;
        if (!song || !playback.isPlaying || plan?.trackKey !== song.trackKey) return;
        const { crowdSound, djSound } = settings.getState();
        const raster =
          live.tempoLocked && live.gridAnchorMs !== null
            ? { schlagMs: rasterMs(live.bpm, taktOf(song)), ankerMs: live.gridAnchorMs }
            : null;
        if (djSound)
          for (const geplant of plan.pult) {
            const p = { ...geplant, startMs: planuhr.echt(geplant.startMs), endMs: planuhr.echt(geplant.endMs) };
            if (pultDran(p, positionMs, raster))
              pult.spiele(geplant, () => spielePult(p, { positionMs, raster, room: roomFor(song.trackKey) }));
          }
        if (!crowdSound) return;
        for (const geplant of plan.plan) {
          const m = aufDemSchlag(geplant);
          if (istDran(m, positionMs, playback.offsetMs))
            menge.spiele(geplant, () =>
              spieleMitruf(m, {
                positionMs,
                offsetMs: playback.offsetMs,
                raster,
                volume: ANTEIL * volumeFor(song.trackKey),
                room: roomFor(song.trackKey),
              }),
            );
        }
      },
    );
    const offSpielt = songContext.subscribe(
      (s) => s.playback.isPlaying && s.song?.trackKey,
      () => still(),
    );
    const offSchalter = settings.subscribe((s, vorher) => {
      if (!s.crowdSound && vorher.crowdSound) menge.still();
      if (!s.djSound && vorher.djSound) pult.still();
    });
    return () => {
      offZeit();
      offSpielt();
      offSchalter();
      still();
    };
  }, [enabled]);
}
