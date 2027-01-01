"use client";

import { useEffect } from "react";
import {
  CROWD_VOLUME,
  cheerAtS,
  countdownStarts,
  eveningWarmth,
  FAREWELL_AFTER_S,
  FAREWELL_APPLAUSE_S,
  nextBeatS,
  playApplause,
  playCountdown,
  playEncoreClapping,
  playNameCalls,
  playSurgeCheer,
  playVorspann,
} from "@/lib/live/crowd-sound";
import { raumklang } from "@/lib/live/raumklang";
import { timeScaleFor } from "@/lib/avatars/catalog";
import { taktOf } from "@/lib/song-context/takt";
import { lightBus } from "@/lib/stage/light-bus";
import { encoreCalls, finalNameCall, leadCheerWindow, nameCalls, singersOf } from "@/lib/stage/name-calls";
import { trustedPauses } from "@/lib/song-memory/memory";
import { planuhr } from "@/lib/dance/planuhr";
import { settings } from "@/lib/settings";
import { crowdStyleFor } from "@/lib/stage/band";
import { THEMES } from "@/lib/stage/themes";
import { before, phaseJetzt, setlistStore, stimmungFor } from "@/lib/stage/setlist";
import { nahtlosNach } from "@/lib/show/dj-set";
import { upNextStore } from "@/lib/show/up-next";
import { cheerGain } from "@/lib/show/stimmung";
import { songContext } from "@/lib/song-context/store";
import { stageInfo } from "@/lib/stage/stage-info";

/** Applaus setzt so kurz vor Songende ein (Band winkt und verbeugt sich) */
const APPLAUSE_BEFORE_END_MS = 4500;
/** Der Countdown wird so weit vorher eingeplant (die Abfrage läuft alle 250 ms Songzeit) */
const COUNTDOWN_LEAD_MS = 600;

/**
 * Publikumsgeräusche (Einstellung „Publikumsgeräusche“, Standard aus; nur live): Applaus zum Songende, rhythmisches
 * Klatschen zu Beginn einer Zugabe (je Song höchstens einmal), Jubel beim Wiedereinsatz nach einer leisen Stelle, Countdown vor dem Ende eines bekannten Breaks.
 */
export function useCrowdSound(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const applauded = new Set<string>();
    const encored = new Set<string>();
    const counted = new Set<string>();
    const named = new Set<string>();
    const opened = new Set<string>();
    const gefeiert = new Set<string>();
    // Wiedereinsatz nach einer leisen Stelle (Mikrofon): die Menge jubelt auf, sobald die Strahler blitzen – je Einsatz
    // einmal (der Blitz klingt ab, erst ein neuer Einsatz zählt wieder)
    let surging = false;
    const offSurge = lightBus.subscribe((f) => {
      const on = (f.surge ?? 0) > 0;
      if (on && !surging && settings.getState().crowdSound) {
        const { song, playback } = songContext.getState();
        if (song && playback.isPlaying) playSurgeCheer({ room: roomFor(song.trackKey), volume: volumeFor(song.trackKey) });
      }
      surging = on;
    });
    const offSong = songContext.subscribe(
      (s) => Math.floor(s.positionMs / 250),
      () => {
        if (!settings.getState().crowdSound) return;
        const { song, positionMs, playback, live } = songContext.getState();
        if (!song || !playback.isPlaying) return;
        // Halbzeit des Konzerts (lib/stage/halbzeit.ts): Jubel zum Knall
        const { abend } = stageInfo.getState();
        const knall =
          abend?.trackKey === song.trackKey && abend.halbzeit?.art ? planuhr.echt(abend.halbzeit.fertigMs) - positionMs : -1;
        if (knall >= 0 && knall <= COUNTDOWN_LEAD_MS && !gefeiert.has(song.trackKey)) {
          gefeiert.add(song.trackKey);
          playSurgeCheer({ offsetS: knall / 1000, room: roomFor(song.trackKey), volume: volumeFor(song.trackKey) });
        }
        // mitten im DJ-Set kein Applaus und keine Namensrufe
        if (nahtlosNach(upNextStore.getState(), song.trackKey)) return;
        const left = song.track.durationMs - positionMs;
        const bpm = live.bpm > 0 ? live.bpm : (song.music.bpmHint ?? 120);
        if (left > 0 && left <= APPLAUSE_BEFORE_END_MS && !applauded.has(song.trackKey)) {
          applauded.add(song.trackKey);
          // der Jubel brandet zum letzten Schlag auf (wenn die Reihe die Hände hochreißt, s. curtainRaiseAt)
          // Ballade leiser und wärmer, Rock lauter mit mehr Pfiffen – wie das Publikum auf der Bühne
          // je weiter der Abend, desto lauter und mit mehr Rufen
          const { played } = setlistStore.getState();
          const songsBefore = before(played, song.trackKey).filter((p) => p.finished).length;
          // der Applaus klingt im Raum der Bühne nach – je größer das Publikum, desto länger
          // nach dem Jubel ebbt er ab und flammt noch einmal auf, wenn die Band winkend abgeht
          const cheer = cheerAtS(left, 60000 / bpm);
          playApplause(FAREWELL_APPLAUSE_S, {
            cheerAtS: cheer,
            farewellAtS: cheer + FAREWELL_AFTER_S,
            style: crowdStyleFor(song),
            warmth: eveningWarmth(songsBefore),
            room: roomFor(song.trackKey),
            volume: volumeFor(song.trackKey),
          });
        }
        // Abgang: im Winken ruft die Menge die Namen der Sänger – im Takt der Bühne (dasselbe Raster wie planChoreography)
        if (!named.has(song.trackKey)) {
          const takt = taktOf(song);
          const beatMs = 500 / timeScaleFor(Math.round(live.bpm), takt);
          const grid = { durationMs: song.track.durationMs, beatMs, barMs: takt * beatMs };
          const calls = nameCalls(grid, singersOf(song));
          const first = calls[0];
          if (first && first.atMs >= positionMs && first.atMs - positionMs <= COUNTDOWN_LEAD_MS) {
            named.add(song.trackKey);
            // winkt der Lead zurück, johlt die Menge lauter
            const cheer = leadCheerWindow(calls, singersOf(song)[0]?.id);
            // nach dem letzten Namen ruft sie „Zugabe!“, bis der Vorhang fällt
            // … und zum Schluss den Namen des Leads ein letztes Mal, laut im Chor
            const encore = encoreCalls(calls, grid);
            const finale = finalNameCall(encore, singersOf(song)[0]?.name, grid);
            // die Bühne zählt in Planzeit: so kommen Ruf und Geste zugleich
            playNameCalls(calls, positionMs - planuhr.weg, {
              room: roomFor(song.trackKey),
              volume: volumeFor(song.trackKey),
              cheer,
              encore,
              finale,
            });
          }
        }
        // bekannter Break (Gedächtnis): die Menge zählt den Wiedereinsatz mit – „Drei, zwei, eins!“ bis zum Einsatz
        for (const at of countdownStarts(trustedPauses(song.memory), 60000 / bpm)) {
          const key = `${song.trackKey}:${at}`;
          if (at < positionMs || at - positionMs > COUNTDOWN_LEAD_MS || counted.has(key)) continue;
          counted.add(key);
          playCountdown({
            bpm,
            offsetS: (at - positionMs) / 1000,
            room: roomFor(song.trackKey),
            volume: volumeFor(song.trackKey),
          });
        }
        // Vorspann (erster Song): Mikrofon-Check des Roadies und Sprechchor mit dem Künstlernamen – einmal je Song,
        // sobald die Bühne ihn geplant hat
        const opening = stageInfo.getState().opening;
        if (opening?.trackKey === song.trackKey && !opened.has(song.trackKey)) {
          opened.add(song.trackKey);
          playVorspann(opening.chant, opening.micCheck, positionMs, {
            room: roomFor(song.trackKey),
            volume: volumeFor(song.trackKey),
          });
        }
        if (positionMs < 3000 && !encored.has(song.trackKey)) {
          encored.add(song.trackKey);
          const phase = phaseJetzt(song.trackKey, song.music.mood);
          // im Tempo der Zugabe, auf ihren Schlag (Raster vom Mikrofon, sonst ab Songbeginn)
          if (phase === "zugabe")
            playEncoreClapping(6, {
              bpm,
              offsetS: nextBeatS(positionMs, bpm, live.gridAnchorMs ?? 0),
              room: roomFor(song.trackKey),
              volume: volumeFor(song.trackKey),
            });
        }
      },
    );
    return () => {
      offSurge();
      offSong();
    };
  }, [enabled]);
}

/** Lautstärke der Menge: je besser die Stimmung des Abends, desto lauter (lib/show/stimmung.ts) */
export function volumeFor(trackKey: string) {
  return CROWD_VOLUME * cheerGain(stimmungFor(setlistStore.getState().played, trackKey));
}

/** Raum der Bühne dieses Songs (aus dem Gedächtnis des Abends) – je größer das Publikum, desto länger der Nachhall */
export function roomFor(trackKey: string) {
  const theme = setlistStore.getState().played.findLast((p) => p.trackKey === trackKey)?.theme;
  return raumklang(theme, theme ? THEMES[theme].crowd : undefined);
}
