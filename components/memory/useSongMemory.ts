"use client";

import { useEffect } from "react";
import type { SongMemory } from "@/lib/song-memory/memory";
import { songContext } from "@/lib/song-context/store";
import { offsetStore } from "@/lib/lyrics/offset-store";
import { ENERGY_BIN_MS, MAX_ENERGY_BINS } from "@/lib/song-memory/energy-sections";
import { einsenImSong } from "@/lib/song-memory/eins-im-song";
import { EinsenSammler } from "@/lib/song-memory/einsen";
import { RasterSammler } from "@/lib/song-memory/raster";
import { MAX_STRUKTUR_BINS, STRUKTUR_BIN_MS, strukturAus } from "@/lib/song-memory/struktur";
import { dreierPasst, mitDreier, taktwechselAb } from "@/lib/song-memory/taktwechsel";
import { tempoVorab } from "@/lib/song-memory/tempo";
import { holen } from "@/lib/net/holen";

/** Energieverlauf nur melden, wenn so viel vom Song gemessen wurde (sonst taugt er nicht für Abschnitte) */
const MIN_ENERGY_COVERAGE = 0.6;

function energyCurve(c: { durationMs: number; sum: number[]; count: number[] }): number[] | undefined {
  const bins = Math.min(MAX_ENERGY_BINS, Math.ceil(c.durationMs / ENERGY_BIN_MS));
  if (!bins) return undefined;
  const filled = c.count.filter((n) => n > 0).length;
  if (filled < bins * MIN_ENERGY_COVERAGE) return undefined;
  // Lücken (z. B. kurz pausiert) mit dem letzten Wert füllen
  let last = 0;
  return Array.from({ length: bins }, (_, i) => {
    if (c.count[i]) last = Math.round((c.sum[i]! / c.count[i]!) * 100);
    return Math.max(0, Math.min(100, last));
  });
}

/** Auswertung am Songende: erst, wenn der Browser Luft hat, spätestens nach dieser Zeit (ms) */
const AUSWERTEN_MS = 5000;

type KlangSumme = { werte: number[]; zahl: number };

/** Klangbilder je Bin mitteln (Songzeit; Zurückspulen und doppelt Gehörtes stören so nicht) */
function klangDazu(bins: KlangSumme[], songMs: number, werte: readonly number[]) {
  const i = Math.floor(songMs / STRUKTUR_BIN_MS);
  if (i < 0 || i >= MAX_STRUKTUR_BINS) return;
  const b = bins[i];
  if (!b) bins[i] = { werte: [...werte], zahl: 1 };
  else {
    werte.forEach((v, k) => (b.werte[k]! += v));
    b.zahl++;
  }
}

/** Kürzer als das nicht melden (kurz reingehört und weitergeskippt) */
const MIN_LISTEN_MS = 45_000;

/**
 * Song-Gedächtnis im Kiosk: lädt beim Songwechsel, was das Mikrofon früher über den Song gemessen hat (Drops,
 * Tempo), und meldet nach dem Song, was diesmal gemessen wurde – nur mit Mikrofon und nur bei echtem Zuhören.
 */
export function useSongMemory(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let current: {
      trackKey: string;
      drops: number[];
      pauses: { ms: number; len: number }[];
      bpm?: number;
      since: number;
      mic: boolean;
      durationMs: number;
      /** Energie je ENERGY_BIN_MS: Summe und Zahl der Werte */
      sum: number[];
      count: number[];
      /** Töne und Klangfarbe je STRUKTUR_BIN_MS */
      klang: KlangSumme[];
      raster: RasterSammler;
      einsen: EinsenSammler;
      /** gehörter Dreiertakt: Tempo der Schläge und ab welcher Songzeit die Crew ihn tanzt (null: erst beim nächsten Mal) */
      dreier?: { bpm: number; abMs: number | null };
    } | null = null;
    let ctrl: AbortController | undefined;
    /** noch nicht gemeldeter voriger Song */
    let offen: ((jetzt: boolean) => void) | null = null;

    const flush = (beacon = false) => {
      const c = current;
      current = null;
      // Lyrics-Versatz: in diesem Abspielen sicher geschätzt?
      const m = offsetStore.getState().measured;
      const shift = c && m && m.trackKey === c.trackKey ? m.song : undefined;
      if (
        !c ||
        !c.mic ||
        (!c.drops.length && !c.pauses.length && !c.bpm && shift === undefined && !c.count.length) ||
        Date.now() - c.since < MIN_LISTEN_MS
      )
        return;
      const energy = energyCurve(c);
      const raster = c.raster.raster();
      const eins = c.dreier ? null : c.einsen.einsen();
      const melden = (jetzt: boolean) => {
        const struktur = strukturAus(
          Array.from(c.klang, (b) => b && b.werte.map((v) => v / b.zahl)),
          c.durationMs,
          // Länge eines Takts
          c.dreier ? 180_000 / c.dreier.bpm : c.bpm ? 240_000 / c.bpm : undefined,
        );
        const body = JSON.stringify({
          trackKey: c.trackKey,
          drops: c.drops.map(Math.round),
          ...(c.pauses.length ? { pauses: c.pauses } : {}),
          ...(c.bpm ? { bpm: c.bpm } : {}),
          ...(shift !== undefined ? { lyricsShiftMs: shift } : {}),
          ...(energy ? { energy } : {}),
          ...(struktur ? { struktur } : {}),
          ...(raster ? { raster } : {}),
          ...(eins ? { eins } : {}),
          ...(c.dreier ? { dreier: c.dreier.bpm } : {}),
        });
        if (jetzt && navigator.sendBeacon)
          navigator.sendBeacon("/api/song-memory", new Blob([body], { type: "application/json" }));
        else
          void holen("/api/song-memory", { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(
            () => undefined,
          );
      };
      // Der Vergleich rechnet kurz: nicht mitten in den Songwechsel legen. Wird die Seite vorher geschlossen, sofort
      if (beacon) return melden(true);
      offen?.(true);
      const leerlauf = "requestIdleCallback" in window; // Safari kennt es nicht
      let id = 0;
      const los = (jetzt: boolean) => {
        offen = null;
        if (leerlauf) cancelIdleCallback(id);
        else clearTimeout(id);
        melden(jetzt);
      };
      offen = los;
      id = leerlauf
        ? requestIdleCallback(() => los(false), { timeout: AUSWERTEN_MS })
        : window.setTimeout(() => los(false), AUSWERTEN_MS / 5);
    };

    const load = async (trackKey: string) => {
      ctrl?.abort();
      ctrl = new AbortController();
      try {
        const r = await holen(`/api/song-memory?track=${encodeURIComponent(trackKey)}`, { signal: ctrl.signal });
        if (!r.ok) return;
        const { memory } = (await r.json()) as { memory: SongMemory | null };
        const s = songContext.getState();
        if (!memory || s.song?.trackKey !== trackKey) return;
        const { hint, start } = tempoVorab(s.song.music.bpmNetz, memory);
        s.mergeSong({ memory, ...(start ? { music: { ...s.song.music, bpmHint: hint } } : {}) });
        if (start && !s.live.tempoLocked) s.setLive({ bpm: start });
      } catch {
        /* Gedächtnis ist optional */
      }
    };

    const unsubTrack = songContext.subscribe(
      (s) => s.song?.trackKey,
      (key) => {
        flush();
        if (!key) return;
        current = {
          trackKey: key,
          drops: [],
          pauses: [],
          since: Date.now(),
          mic: songContext.getState().live.micActive,
          durationMs: songContext.getState().song?.track.durationMs ?? 0,
          sum: [],
          count: [],
          klang: [],
          raster: new RasterSammler(),
          einsen: new EinsenSammler(),
        };
        void load(key);
      },
      { fireImmediately: true },
    );
    const offDrop = songContext.events.on("drop", ({ songMs }) => {
      if (current) {
        current.drops.push(songMs);
        current.mic = true;
      }
    });
    const offSchlag = songContext.events.on("schlag", ({ songMs, bpm }) => {
      if (songContext.getState().song?.trackKey === current?.trackKey) current?.raster.dazu(songMs, bpm);
    });
    // Eins gehört: ab dem nächsten Teil liegt die Bühne darauf, und nach dem Song wird sie gemerkt
    const offEins = songContext.events.on("eins", ({ songMs, bpm }) => {
      const s = songContext.getState();
      if (!current || s.song?.trackKey !== current.trackKey || !current.einsen.dazu(songMs, bpm)) return;
      const neu = current.einsen.einsen();
      const eins = neu && !current.dreier ? einsenImSong(s.song, neu, songMs) : null;
      if (eins) s.mergeSong({ memory: { drops: [], plays: 0, ...s.song.memory, eins } });
    });
    const offPause = songContext.events.on("pause", ({ startMs, endMs }) => {
      if (current && current.pauses.length < 64 && startMs >= 0) {
        current.pauses.push({ ms: Math.round(startMs), len: Math.round(endMs - startMs) });
        current.mic = true;
      }
    });
    const offTempo = songContext.events.on("tempoLocked", ({ bpm }) => {
      if (current) {
        current.bpm = Math.round(bpm * 10) / 10;
        current.mic = true;
      }
    });
    // Energieverlauf: mit Mikrofon je 2 s mitteln (für Abschnitte bei Songs ohne Lyrics)
    const offEnergy = songContext.subscribe(
      (s) => s.live.energy,
      (energy) => {
        const s = songContext.getState();
        if (!current || !s.live.micActive || !s.playback.isPlaying || s.song?.trackKey !== current.trackKey) return;
        const bin = Math.floor(s.positionMs / ENERGY_BIN_MS);
        if (bin < 0 || bin >= MAX_ENERGY_BINS) return;
        current.sum[bin] = (current.sum[bin] ?? 0) + energy;
        current.count[bin] = (current.count[bin] ?? 0) + 1;
        current.mic = true;
      },
    );
    const offKlang = songContext.events.on("klangbild", ({ songMs, werte }) => {
      if (!current || songContext.getState().song?.trackKey !== current.trackKey) return;
      klangDazu(current.klang, songMs, werte);
    });
    // Dreiertakt gehört: zum nächsten Abschnitt in den Walzer wechseln und nach dem Song merken
    const offDreier = songContext.events.on("dreiertakt", ({ bpm }) => {
      const { song, positionMs } = songContext.getState();
      if (!current || song?.trackKey !== current.trackKey || !dreierPasst(song, bpm)) return;
      const schlag = Math.round(bpm * 2) / 2;
      current.dreier = { bpm: schlag, abMs: current.dreier ? current.dreier.abMs : taktwechselAb(song, positionMs) };
    });
    const offTakt = songContext.subscribe(
      (s) => s.positionMs,
      (t) => {
        const d = current?.dreier;
        if (!d || d.abMs === null || t < d.abMs) return;
        d.abMs = null;
        const s = songContext.getState();
        if (!s.song || s.song.trackKey !== current?.trackKey) return;
        const { memory, music } = mitDreier(s.song, d.bpm, t);
        s.mergeSong({ memory, music });
        s.setLive({ bpm: d.bpm });
      },
    );
    const onHide = () => {
      offen?.(true);
      flush(true);
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      unsubTrack();
      offDrop();
      offSchlag();
      offEins();
      offPause();
      offTempo();
      offEnergy();
      offKlang();
      offDreier();
      offTakt();
      offen?.(true);
      window.removeEventListener("pagehide", onHide);
      ctrl?.abort();
    };
  }, [enabled]);
}
