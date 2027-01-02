"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ankerNachWechsel, neben, rasterMs, resolveOctave, TempoLock, updateAnchor } from "@/lib/audio/lock";
import { HAT_OPEN_CHECK_S, NO_ROLL, rollStartOf, snareRollStep, type SnareRoll } from "@/lib/audio/drums";
import { ApplauseMeter } from "@/lib/audio/applause";
import { startMic, type MicHandle, type MicKontext } from "@/lib/audio/mic";
import { LIVE_DETECT_MS } from "@/lib/dance/pauses";
import { hatStille } from "@/lib/stage/stille";
import { positionAt } from "@/lib/song-context/derive";
import type { Live, MicState, SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { gemerkterSchlag, SchlagWahl } from "@/lib/song-memory/raster";
import { taktOf } from "@/lib/song-context/takt";
import { dynamikSchritt } from "@/lib/stage/dynamik";

const PREF_KEY = "ss_mic";
/** Verzögerung Lautsprecher → Mikro → Analyse (ms), wird von der Beat-Zeit abgezogen */
const LATENCY_MS = 40;
/** so lange nach einer Zeile gilt noch als gesungen (ms): kurze Pausen zwischen den Zeilen sind kein Instrumentalteil */
const GESANG_NACH_MS = 1500;
/** so lange auf den Start der Tonverarbeitung warten, bevor das Mikro trotzdem als an gilt */
const RESUME_WAIT_MS = 1500;

/** Angehaltene Tonverarbeitung bei der nächsten Berührung oder Taste starten (Autoplay-Regeln des Browsers) */
function resumeOnGesture(h: MicHandle) {
  const go = () => {
    void h.resume().catch(() => undefined);
    window.removeEventListener("pointerdown", go);
    window.removeEventListener("keydown", go);
  };
  window.addEventListener("pointerdown", go);
  window.addEventListener("keydown", go);
}

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "an";
  } catch {
    return false;
  }
}
function writePref(on: boolean) {
  try {
    localStorage.setItem(PREF_KEY, on ? "an" : "aus");
  } catch {
    /* privater Modus */
  }
}

/**
 * Mikrofon-Analyse → Song-Kontext (live): Tempo (eingerastet), Beat-Raster in Songzeit,
 * Energie, Bänder, Stimme, Drops, Live-Dynamik. Startet automatisch, wenn es zuletzt an war
 * oder die Berechtigung schon erteilt ist.
 */
export function useMicAnalysis(enabled: boolean) {
  const [state, setState] = useState<MicState>("aus");
  const handle = useRef<MicHandle | null>(null);

  const setMic = (micState: MicState) => {
    setState(micState);
    songContext.getState().setLive({ micState, micActive: micState === "aktiv" });
  };

  const stop = useCallback(() => {
    handle.current?.stop();
    handle.current = null;
    setMic("aus");
  }, []);

  const starting = useRef(false);
  const start = useCallback(async () => {
    if (handle.current || starting.current) return;
    starting.current = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      starting.current = false;
      return setMic("nicht-verfuegbar");
    }
    setMic("startet");
    const lock = new TempoLock();
    let anchor: number | null = null;
    /** Tempo (ganze BPM), zu dem das Raster gehört */
    let rasterBpm = 0;
    const wahl = new SchlagWahl();
    let roll: SnareRoll = NO_ROLL;
    let frame = 0;
    // letzte Songzeit mit Gesang (aus den synchronen Lyrics)
    let gesungenMs: number | null = null;
    // Beginn des laufenden Breaks (Songzeit)
    let pauseVon: number | null = null;
    // Hardtekk? steht fest, solange der Song derselbe ist
    let hart: { song: SongStatic | null; ist: boolean } = { song: null, ist: false };
    // Applaus im Raum: die Stille nur lernen, solange keine Musik läuft
    const applause = new ApplauseMeter();

    // Bei Songwechsel: Tempo und Raster neu bestimmen
    const unsub = songContext.events.on("trackChanged", () => {
      lock.reset();
      anchor = null;
      wahl.neuerSong();
      roll = NO_ROLL;
      gesungenMs = null;
      handle.current?.neuerSong();
      const hint = songContext.getState().song?.music.bpmHint;
      songContext.getState().setLive({
        bpm: hint ?? 120,
        tempoLocked: false,
        gridAnchorMs: null,
        gemerkterSchlag: null,
        lastDropMs: null,
        pauseStartMs: null,
        pauseEndMs: null,
        dynamik: null,
        fillMs: null,
        drums: { kick: null, snare: null, hat: null, tom: null, floor: null, ride: null, crash: null, hatOpen: null },
      });
    });

    // Was die Lyrics über den Gesang wissen, hilft beim Erkennen von Solo und A cappella (nur mit Zeitstempeln)
    const kontext = (): MicKontext => {
      const { song, derived, live, playback, positionMs, frozen } = songContext.getState();
      const bekannt = live.tempoLocked || !!(song?.music.bpmHint ?? song?.memory?.bpm);
      const t = frozen ? positionMs : positionAt(playback, performance.now(), song?.track.durationMs);
      const synchron = !!song?.lyrics?.lines.length && song.lyrics.quality !== "plain";
      if (derived.lineActive) gesungenMs = t;
      if (hart.song !== song) hart = { song, ist: !!song && hatStille(song) };
      const nach = gesungenMs !== null && t >= gesungenMs && t - gesungenMs < GESANG_NACH_MS;
      return {
        gesang: synchron ? derived.lineActive || nach : null,
        beatS: 60 / live.bpm,
        bpm: bekannt && (frozen || playback.isPlaying) ? Math.round(live.bpm) : null,
        songMs: t,
        hart: hart.ist,
      };
    };

    try {
      const h = await startMic((f) => {
        const s = songContext.getState();
        const playing = !!s.song && (s.frozen || s.playback.isPlaying);
        const songMs = s.frozen ? s.positionMs : positionAt(s.playback, performance.now(), s.song?.track.durationMs);
        const bs = f.beatState;
        const patch: Partial<Live> = {
          bpmMeasured: bs.bpm,
          bpmConfidence: bs.confidence,
          horcht: bs.horcht,
          beatPhase: bs.phase,
          beatCount: bs.beatCount,
          energy: f.energy,
          bands: f.bands,
          vocal: f.vocal,
          klang: f.klang,
          roomApplause: applause.push(f.applause.db, f.applause.flatness, f.dt, !s.playback.isPlaying && !s.frozen),
        };

        // Startwert (Deezer) löst Oktavfehler auf (85 statt 170 BPM gemessen → 170) und bestätigt eine unsichere Messung
        const hint = s.song?.music.bpmHint;
        const locked = lock.push(resolveOctave(bs.bpm, hint), bs.confidence, f.dt, hint);
        if (locked !== null) {
          patch.bpm = locked;
          patch.tempoLocked = true;
          songContext.events.emit("tempoLocked", { bpm: locked });
        }

        // Raster: sobald das Tempo bekannt ist, zählt der gehörte Schlag – auch bevor das Mikrofon das Tempo selbst kennt
        const bpm = Math.round(patch.bpm ?? s.live.bpm);
        const takt = s.song ? taktOf(s.song) : 4;
        if (anchor !== null && bpm !== rasterBpm)
          patch.gridAnchorMs = anchor = ankerNachWechsel(anchor, rasterBpm, bpm, songMs, takt);
        const gehoert = f.schlag === null || !playing || locked !== null ? null : songMs - (f.t - f.schlag) * 1000 - LATENCY_MS;
        const gemerkt = playing && !s.frozen ? gemerkterSchlag(s.song?.memory?.raster, songMs, bpm) : null;
        const schlagMs = wahl.push(gehoert, gemerkt, songMs, 60_000 / bpm);
        if (schlagMs !== null) {
          const neu = updateAnchor(anchor, schlagMs, 60_000 / bpm, rasterMs(bpm, takt));
          // der gemerkte kommt in jedem Bild: nur melden, was sich ändert
          if (gehoert !== null || anchor === null || Math.abs(neu - anchor) > 1) patch.gridAnchorMs = anchor = neu;
        }
        if (gemerkt && (gehoert !== null || !s.live.gemerkterSchlag))
          patch.gemerkterSchlag = {
            sicher: gemerkt.sicher,
            danebenMs: gehoert === null ? null : Math.round(neben(gemerkt.ms, gehoert, 60_000 / bpm)),
          };
        if (gehoert !== null && !s.frozen) songContext.events.emit("schlag", { songMs: gehoert, bpm });
        if (f.eins !== null && playing && !s.frozen)
          songContext.events.emit("eins", { songMs: songMs - (f.t - f.eins) * 1000 - LATENCY_MS, bpm });
        rasterBpm = bpm;
        if (f.beat && playing) songContext.events.emit("beat", { count: bs.beatCount });
        if (
          playing &&
          (f.drums.kick ||
            f.drums.snare ||
            f.drums.hat ||
            f.drums.tom ||
            f.drums.floor ||
            f.drums.ride ||
            f.drums.crash ||
            f.drums.hatOpen)
        ) {
          const at = songMs - LATENCY_MS;
          const d = s.live.drums;
          if (f.drums.snare) roll = snareRollStep(roll, at);
          patch.drums = {
            kick: f.drums.kick ? at : d.kick,
            snare: f.drums.snare ? at : d.snare,
            hat: f.drums.hat ? at : d.hat,
            tom: f.drums.tom ? at : d.tom,
            floor: f.drums.floor ? at : d.floor,
            ride: f.drums.ride ? at : d.ride,
            crash: f.drums.crash ? at : d.crash,
            // offene Hi-Hat: erst nach dem Nachhören entschieden – zurück auf den Schlag datiert
            hatOpen: f.drums.hatOpen ? at - HAT_OPEN_CHECK_S * 1000 : d.hatOpen,
            // Snare-Wirbel: viele Schläge dicht hintereinander (die Kamera geht im Solo nah auf die Snare)
            snareRoll: rollStartOf(roll) ?? d.snareRoll ?? null,
          };
        }
        // Break: Beginn sofort an die Bühne (rückgerechnet um die Erkennungsdauer), Ende ins Song-Gedächtnis
        // (fehlt nur die Bassdrum, steht ihr Beginn fest – die Bühne friert trotzdem erst jetzt ein, sonst spränge die Pose zurück)
        if (f.pause.start !== undefined && playing) {
          patch.pauseStartMs = songMs - LIVE_DETECT_MS;
          pauseVon = f.pause.kick ? songMs - (f.t - f.pause.start) * 1000 - LATENCY_MS : patch.pauseStartMs;
        }
        if (f.pause.end || f.pause.cancel) {
          patch.pauseStartMs = null;
          if (f.pause.end && s.live.pauseStartMs !== null && pauseVon !== null && playing) {
            patch.pauseEndMs = songMs - LATENCY_MS;
            songContext.events.emit("pause", { startMs: pauseVon, endMs: patch.pauseEndMs });
          }
        }
        // Live-Dynamik: Breakdown, A cappella und Solo mit Beginn und Ende, Fills als Zeitpunkt
        const dynamik = playing ? dynamikSchritt(s.live.dynamik, f.dynamik.art, songMs) : null;
        if (dynamik !== s.live.dynamik) patch.dynamik = dynamik;
        if (f.dynamik.fill && playing) patch.fillMs = songMs - LATENCY_MS;
        if (f.drop && playing) {
          patch.lastDropMs = songMs;
          songContext.events.emit("drop", { songMs });
        }

        if (f.dreier && playing && !s.frozen) songContext.events.emit("dreiertakt", { bpm: f.dreier });

        // Songstruktur: das Klangbild gilt für die Mitte seines Fensters
        if (f.klangbild && playing && !s.frozen)
          songContext.events.emit("klangbild", {
            songMs: songMs - LATENCY_MS - f.klangbild.fensterMs / 2,
            werte: f.klangbild.werte,
          });

        // Store mit ~50 Hz aktualisieren (Ereignisse sofort)
        if (
          ++frame % 2 === 0 ||
          f.beat ||
          patch.gridAnchorMs !== undefined ||
          patch.gemerkterSchlag ||
          f.drop ||
          f.pause.start !== undefined ||
          f.pause.end ||
          f.pause.cancel ||
          patch.drums ||
          patch.dynamik !== undefined ||
          patch.fillMs !== undefined ||
          locked !== null
        )
          s.setLive(patch);
      }, kontext);
      handle.current = h;
      const origStop = h.stop;
      h.stop = () => {
        unsub();
        origStop();
      };
      // Der Browser kann den Ton bis zur ersten Berührung anhalten (Autoplay-Regeln): nicht ewig warten – das Mikro gilt
      // als an, und die nächste Berührung bzw. Taste startet die Auswertung
      if (h.context.state !== "running") {
        await Promise.race([h.resume().catch(() => undefined), new Promise((r) => setTimeout(r, RESUME_WAIT_MS))]);
        // (state ändert sich durch das await – TypeScript verengt den Typ trotzdem)
        if ((h.context.state as AudioContextState) !== "running") resumeOnGesture(h);
      }
      setMic("aktiv");
      writePref(true);
    } catch (e) {
      unsub();
      const name = (e as Error).name;
      setMic(
        name === "NotAllowedError" || name === "SecurityError"
          ? "verweigert"
          : name === "NotFoundError"
            ? "nicht-verfuegbar"
            : "fehler",
      );
    } finally {
      starting.current = false;
    }
  }, []);

  const toggle = useCallback(() => {
    if (starting.current) return;
    if (handle.current) {
      stop();
      writePref(false);
    } else void start();
  }, [start, stop]);

  // Autostart: wenn zuletzt an oder Berechtigung bereits erteilt
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      let granted = false;
      try {
        granted = (await navigator.permissions?.query({ name: "microphone" as PermissionName }))?.state === "granted";
      } catch {
        /* Permissions-API nicht verfügbar */
      }
      if (!cancelled && (readPref() || granted)) void start();
    })();
    // AudioContext braucht ggf. eine Nutzer-Geste (ohne Kiosk-Flag)
    const resume = () => void handle.current?.resume();
    window.addEventListener("pointerdown", resume);
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", resume);
      handle.current?.stop();
      handle.current = null;
    };
  }, [enabled, start]);

  return { state, toggle };
}
