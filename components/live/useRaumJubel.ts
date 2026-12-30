"use client";

import { useEffect } from "react";
import { crowdQuietAt, CROWD_VOLUME, eveningWarmth, playApplause, playEncoreClapping } from "@/lib/live/crowd-sound";
import { raumklang } from "@/lib/live/raumklang";
import { RAUM_START, raumListening, raumStep, type RaumState } from "@/lib/live/raum-jubel";
import { settings } from "@/lib/settings";
import { crowdStyleFor } from "@/lib/stage/band";
import { before, setlistStore, stimmungFor } from "@/lib/stage/setlist";
import { THEMES } from "@/lib/stage/themes";
import { cheerGain } from "@/lib/show/stimmung";
import { nachspiel } from "@/lib/stage/nachspiel";
import { songContext } from "@/lib/song-context/store";

/** so oft (ms) wird der gehörte Applaus ausgewertet */
const TICK_MS = 100;
/** so nah am Songende gilt die Musik als aus, auch wenn Spotify noch „spielt“ meldet */
const END_MARGIN_MS = 300;

/**
 * Der Raum jubelt mit (lib/live/raum-jubel.ts): nach dem Song hört das Mikrofon auf Applaus im Raum. Die Menge
 * antwortet darauf (nur mit „Publikumsgeräusche“), hält er an, ruft sie „Zugabe!“ – und der nächste Song wird die
 * Zugabe (auch ohne Publikumsgeräusche). Die Bühne verbeugt sich zu jeder Runde noch einmal (lib/stage/nachspiel.ts).
 * Nur live, nur mit Mikrofon.
 */
export function useRaumJubel(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let state: RaumState = RAUM_START;
    let stoppedAt: number | null = null;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      const { song, playback, positionMs, frozen, live } = songContext.getState();
      if (!song || frozen || song.trackKey.startsWith("demo-")) return;
      const music = playback.isPlaying && positionMs < song.track.durationMs - END_MARGIN_MS;
      if (music) {
        // neue Pause, neues Spiel
        stoppedAt = null;
        state = RAUM_START;
        nachspiel.getState().reset();
        return;
      }
      stoppedAt ??= now;
      const played = setlistStore.getState().played;
      const mine = played.at(-1);
      const finished = mine?.trackKey === song.trackKey && !!mine.finished;
      if (!raumListening({ micActive: live.micActive, finished, stoppedAt, now, quietAt: crowdQuietAt() })) return;
      const step = raumStep(state, live.roomApplause, dt);
      state = step.state;
      if (step.encore) setlistStore.getState().askEncore();
      // die Bühne verbeugt sich noch einmal (zur Zugabe: der ganze Abgang) – auch ohne Publikumsgeräusche
      if (step.answer) {
        nachspiel.getState().round(song.trackKey, !!step.encore, now);
        // Applaus im Raum hebt die Stimmung für die nächsten Songs (lib/show/stimmung.ts)
        setlistStore.getState().note(song.trackKey, { roomRounds: step.answer.round });
      }
      if (!settings.getState().crowdSound || !step.answer) return;
      const volume = CROWD_VOLUME * cheerGain(stimmungFor(played, song.trackKey));
      const room = raumklang(mine?.theme, mine?.theme ? THEMES[mine.theme].crowd : undefined);
      // die Menge antwortet: lauter und länger, je mehr der Raum klatscht – ruft sie „Zugabe!“, klatscht sie im Takt
      if (step.encore) {
        const bpm = live.bpm > 0 ? live.bpm : (song.music.bpmHint ?? 120);
        playEncoreClapping(step.answer.durationS * 2, { bpm, volume: volume * step.answer.gain, room });
      } else
        playApplause(step.answer.durationS, {
          volume: volume * step.answer.gain,
          style: crowdStyleFor(song),
          warmth: eveningWarmth(before(played, song.trackKey).filter((p) => p.finished).length + 1),
          room,
        });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [enabled]);
}
