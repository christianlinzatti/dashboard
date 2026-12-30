"use client";

import { useEffect } from "react";
import { rasterMs } from "@/lib/audio/lock";
import type { Ausgang } from "@/lib/live/crowd-sound";
import { beginntMs, spieleMitruf, verstumme } from "@/lib/live/mitruf-ton";
import { settings } from "@/lib/settings";
import { taktOf } from "@/lib/song-context/takt";
import { songContext } from "@/lib/song-context/store";
import { stageInfo } from "@/lib/stage/stage-info";
import { roomFor, volumeFor } from "./useCrowdSound";

/** so weit vorher wird ein Einsatz eingeplant (geprüft wird alle 100 ms Songzeit) */
const VORLAUF_MS = 400;
const SCHRITT_MS = 100;
/** springt die Songzeit weiter als das, war es ein Sprung im Song */
const SPRUNG_MS = 1500;
/** der Song bleibt die Hauptsache: währenddessen ist die Menge leiser als beim Applaus danach */
const ANTEIL = 0.8;

/**
 * Die Menge antwortet, ruft „Hey!“ und singt mit (lib/live/mitruf.ts): nur live und nur mit „Publikumsgeräusche“. Hält die Musik an,
 * wechselt der Song oder springt jemand darin, verstummt sie sofort.
 */
export function useMitruf(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let klingt: Ausgang[] = [];
    // nach Art und Beginn: ein neu gerechneter Tanzplan bringt dieselben Einsätze noch einmal
    const gespielt = new Set<string>();
    let zuletzt = 0;
    const still = () => {
      klingt.forEach(verstumme);
      klingt = [];
      gespielt.clear();
    };
    const offZeit = songContext.subscribe(
      (s) => Math.floor(s.positionMs / SCHRITT_MS),
      () => {
        const { song, positionMs, playback, live } = songContext.getState();
        if (Math.abs(positionMs - zuletzt) > SPRUNG_MS) still();
        zuletzt = positionMs;
        const plan = stageInfo.getState().mitrufe;
        if (!song || !playback.isPlaying || plan?.trackKey !== song.trackKey || !settings.getState().crowdSound) return;
        const raster =
          live.tempoLocked && live.gridAnchorMs !== null
            ? { schlagMs: rasterMs(live.bpm, taktOf(song)), ankerMs: live.gridAnchorMs }
            : null;
        for (const m of plan.plan) {
          const key = `${m.art}:${Math.round(m.startMs)}`;
          const inMs = beginntMs(m, playback.offsetMs) - positionMs;
          if (inMs < 0 || inMs > VORLAUF_MS || gespielt.has(key)) continue;
          gespielt.add(key);
          const r = spieleMitruf(m, {
            positionMs,
            offsetMs: playback.offsetMs,
            raster,
            volume: ANTEIL * volumeFor(song.trackKey),
            room: roomFor(song.trackKey),
          });
          // die letzten paar reichen: was davor war, ist verklungen
          if (r) klingt = [...klingt.slice(-5), r];
        }
      },
    );
    const offSpielt = songContext.subscribe(
      (s) => s.playback.isPlaying && s.song?.trackKey,
      () => still(),
    );
    const offSchalter = settings.subscribe((s) => {
      if (!s.crowdSound && klingt.length) still();
    });
    return () => {
      offZeit();
      offSpielt();
      offSchalter();
      still();
    };
  }, [enabled]);
}
