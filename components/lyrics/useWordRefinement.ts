"use client";

import { useEffect } from "react";
import { VOCAL_ONSET_BIAS_MS } from "@/lib/lyrics/auto-offset";
import { offsetStore, totalOffset } from "@/lib/lyrics/offset-store";
import {
  applyRefinements,
  goodEnough,
  loadRefinements,
  refineStarts,
  saveRefinement,
  SyllableOnsets,
} from "@/lib/lyrics/word-refine";
import { songContext } from "@/lib/song-context/store";

/** Verzögerung Lautsprecher → Mikrofon → Analyse (wie beim automatischen Versatz) */
const MIC_LATENCY_MS = 40;

/**
 * Geschätzte Wort-Timings mit dem Mikrofon verfeinern (lib/lyrics/word-refine.ts): gemerkte Wortanfänge beim
 * Songstart anwenden, während des Songs neue Einsätze sammeln und je beendeter Zeile speichern.
 */
export function useWordRefinement(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let applied: string | null = null;
    let onsets: number[] = [];
    let detector = new SyllableOnsets();
    let currentLine = -1;
    // Wortanfänge, wie sie vor der Anwendung gemerkter Werte geschätzt waren (Messung immer gegen die Schätzung)
    let estimated: Array<Array<{ startMs: number; endMs: number }>> = [];

    const offSong = songContext.subscribe(
      (s) => `${s.song?.trackKey ?? ""}|${s.song?.lyrics?.quality ?? ""}|${s.song?.lyrics?.lines.length ?? 0}`,
      () => {
        const song = songContext.getState().song;
        onsets = [];
        detector = new SyllableOnsets();
        currentLine = -1;
        const lyrics = song?.lyrics;
        if (!song || !lyrics || lyrics.quality !== "word-estimated") {
          estimated = [];
          return;
        }
        if (applied === song.trackKey) return;
        applied = song.trackKey;
        estimated = lyrics.lines.map((l) => (l.words ?? []).map((w) => ({ startMs: w.startMs, endMs: w.endMs })));
        const refined = loadRefinements(song.trackKey);
        if (Object.keys(refined).length)
          songContext.getState().mergeSong({ lyrics: { ...lyrics, lines: applyRefinements(lyrics.lines, refined) } });
      },
      { fireImmediately: true },
    );

    const finishLine = (idx: number) => {
      const s = songContext.getState();
      const line = s.song?.lyrics?.lines[idx];
      const words = estimated[idx];
      if (!s.song || !line || !words?.length) return;
      const inLine = onsets.filter((o) => o >= line.startMs - 150 && o <= line.endMs + 150);
      const r = refineStarts(words, inLine);
      if (goodEnough(r.matched, words.length)) saveRefinement(s.song.trackKey, idx, r.starts);
    };

    const offLive = songContext.subscribe(
      (s) => s.live.vocal,
      (vocal) => {
        const s = songContext.getState();
        if (!estimated.length || !s.live.micActive || !s.playback.isPlaying || s.frozen) return;
        if (detector.push(vocal, s.positionMs)) {
          onsets = [...onsets, s.positionMs - MIC_LATENCY_MS - VOCAL_ONSET_BIAS_MS - totalOffset(offsetStore.getState())].slice(
            -200,
          );
        }
        const idx = s.derived.lineIdx;
        if (idx !== currentLine) {
          if (currentLine >= 0) finishLine(currentLine);
          currentLine = idx;
        }
      },
    );
    return () => {
      offSong();
      offLive();
    };
  }, [enabled]);
}
