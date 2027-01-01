import { z } from "zod";
import { MAX_ENERGY_BINS, mergeEnergy } from "./energy-sections";
import { einsenSchema, gemerkteEinsenSchema, mergeEinsen } from "./einsen";
import { gemerktesRasterSchema, mergeRaster, rasterSchema } from "./raster";
import { mergeStruktur, strukturSchema } from "./struktur";

/**
 * Song-Gedächtnis: Was das Mikrofon über einen Song gemessen hat – Drops (Songzeit) und das sicher eingerastete
 * Tempo. Beim nächsten Abspielen sind die Drops vorab bekannt: Effekte zünden punktgenau statt eine Messung zu
 * spät, auch ganz ohne Mikrofon. Mehrere Abspielungen bestätigen einander (gezählt je Drop).
 */
export const memorySchema = z.object({
  /** Drops: Songzeit (ms) und wie oft gemessen */
  drops: z.array(z.object({ ms: z.number().nonnegative(), seen: z.number().int().positive() })).max(64),
  /** Breaks (Energie bricht mitten im Song weg): Beginn und Länge (ms), wie oft gemessen */
  pauses: z
    .array(
      z.object({
        ms: z.number().nonnegative(),
        len: z.number().positive().max(10_000),
        seen: z.number().int().positive(),
      }),
    )
    .max(64)
    .optional(),
  /** gemessenes Tempo und wie viele Messungen dafür sprechen (`mergeTempo`; ältere Einträge ohne Zahl gelten als eine) */
  bpm: z.number().min(40).max(250).optional(),
  bpmSeen: z.number().int().positive().optional(),
  /** wie oft der Song mit Mikrofon gehört wurde */
  plays: z.number().int().nonnegative(),
  /** songeigene Verschiebung der Lyrics (ms, + = später), z. B. andere Version mit längerem Intro */
  lyricsShiftMs: z.number().min(-15_000).max(15_000).optional(),
  /** Energieverlauf (0..100 je ENERGY_BIN_MS) – daraus Abschnitte für Songs ohne Lyrics; gemittelt über `energySeen` */
  energy: z.array(z.number().min(0).max(100)).max(MAX_ENERGY_BINS).optional(),
  energySeen: z.number().int().positive().optional(),
  /** Aufbau aus Wiederholungen im Klang (Strophe, Refrain …) – nur, wenn ein Refrain sicher zu hören war */
  struktur: strukturSchema.optional(),
  /** wo der Schlag am Songanfang liegt (lib/song-memory/raster.ts) */
  raster: gemerktesRasterSchema.optional(),
  /** wo die Takte beginnen (lib/song-memory/einsen.ts) */
  eins: gemerkteEinsenSchema.optional(),
  /**
   * Dreiertakt gehört (lib/audio/dreier.ts): Tempo der Schläge und wie sicher (`mergeDreier`). `abMs` nur im laufenden Song
   * (nie gespeichert): erst dort hat die Crew in den Walzer gewechselt
   */
  dreier: z
    .object({ bpm: z.number().min(40).max(250), seen: z.number().int().positive(), abMs: z.number().optional() })
    .optional(),
});
export type SongMemory = z.infer<typeof memorySchema>;

/** Was der Kiosk nach einem Song meldet */
export const observationSchema = z.object({
  trackKey: z.string().min(1).max(200),
  drops: z
    .array(
      z
        .number()
        .nonnegative()
        .max(4 * 3600_000),
    )
    .max(64),
  pauses: z
    .array(
      z.object({
        ms: z
          .number()
          .nonnegative()
          .max(4 * 3600_000),
        len: z.number().positive().max(10_000),
      }),
    )
    .max(64)
    .optional(),
  bpm: z.number().min(40).max(250).optional(),
  lyricsShiftMs: z.number().min(-15_000).max(15_000).optional(),
  energy: z.array(z.number().min(0).max(100)).max(MAX_ENERGY_BINS).optional(),
  struktur: strukturSchema.optional(),
  raster: rasterSchema.optional(),
  eins: einsenSchema.optional(),
  dreier: z.number().min(40).max(250).optional(),
});
export type Observation = z.infer<typeof observationSchema>;

/** Zwei Messungen näher als das gehören zum selben Drop (Mikrofon-Latenz, Erkennung schwankt um einige Schläge) */
const DROP_TOLERANCE_MS = 1200;
const MAX_DROPS = 64;

/** Neue Messung einrechnen: nahe Drops zusammenfassen (gewichteter Mittelwert), neue anhängen */
export function mergeObservation(
  mem: SongMemory | null,
  obs: Pick<Observation, "drops" | "bpm" | "lyricsShiftMs" | "energy" | "pauses" | "struktur" | "raster" | "eins" | "dreier">,
): SongMemory {
  const drops = (mem?.drops ?? []).map((d) => ({ ...d }));
  for (const ms of obs.drops) {
    const near = drops.find((d) => Math.abs(d.ms - ms) <= DROP_TOLERANCE_MS);
    if (near) {
      near.ms = (near.ms * near.seen + ms) / (near.seen + 1);
      near.seen++;
    } else drops.push({ ms, seen: 1 });
  }
  drops.sort((a, b) => a.ms - b.ms);
  const pauses = mergePauses(mem?.pauses ?? [], obs.pauses ?? []);
  const struktur = mergeStruktur(mem?.struktur, obs.struktur);
  const raster = mergeRaster(mem?.raster, obs.raster);
  const eins = mergeEinsen(mem?.eins, obs.eins);
  const dreier = mergeDreier(mem?.dreier, obs);
  return {
    drops: drops.slice(0, MAX_DROPS).map((d) => ({ ms: Math.round(d.ms), seen: d.seen })),
    ...(pauses.length ? { pauses } : {}),
    ...mergeTempo(mem, obs.bpm),
    plays: (mem?.plays ?? 0) + 1,
    // jüngste Messung gilt (auch 0: der Song ist doch nicht verschoben)
    ...((obs.lyricsShiftMs ?? mem?.lyricsShiftMs) !== undefined
      ? { lyricsShiftMs: obs.lyricsShiftMs ?? mem?.lyricsShiftMs }
      : {}),
    // Energieverlauf über mehrere Abspielungen mitteln
    ...(obs.energy?.length
      ? { energy: mergeEnergy(mem?.energy, mem?.energySeen ?? 0, obs.energy), energySeen: (mem?.energySeen ?? 0) + 1 }
      : mem?.energy
        ? { energy: mem.energy, energySeen: mem.energySeen ?? 1 }
        : {}),
    ...(struktur ? { struktur } : {}),
    ...(raster ? { raster } : {}),
    ...(eins ? { eins } : {}),
    ...(dreier ? { dreier } : {}),
  };
}

/** Mehr als so viele Stimmen sammelt der Dreiertakt nicht */
const DREIER_MAX = 6;

/**
 * Dreiertakt einrechnen: Gehört zählt doppelt, überhört nimmt eine Stimme weg – das Ohr überhört ihn oft, irrt sich aber
 * selten. Als überhört gilt nur ein Song, der weitgehend gemessen wurde (mit Energieverlauf).
 */
function mergeDreier(alt: SongMemory["dreier"], obs: Pick<Observation, "dreier" | "energy">): SongMemory["dreier"] {
  if (obs.dreier) return { bpm: obs.dreier, seen: Math.min(DREIER_MAX, (alt?.seen ?? 0) + 2) };
  if (!alt || !obs.energy?.length) return alt;
  return alt.seen > 1 ? { ...alt, seen: alt.seen - 1 } : undefined;
}

/** Messungen, die so nah beieinanderliegen, sind dasselbe Tempo (eingerastet wird auf halbe BPM) */
const TEMPO_TOLERANZ = 0.03;

/**
 * Tempo einrechnen: gleiche Messungen bestätigen einander (gemittelt), eine abweichende nimmt eine Stimme weg. Erst wenn
 * keine mehr übrig ist, gilt die neue – ein Ausrutscher wirft ein oft bestätigtes Tempo nicht um.
 */
function mergeTempo(mem: SongMemory | null, bpm: number | undefined): Pick<SongMemory, "bpm" | "bpmSeen"> {
  const seen = mem?.bpmSeen ?? 1;
  if (!mem?.bpm) return bpm ? { bpm, bpmSeen: 1 } : {};
  if (!bpm) return { bpm: mem.bpm, bpmSeen: seen };
  if (Math.abs(bpm / mem.bpm - 1) <= TEMPO_TOLERANZ)
    return { bpm: Math.round(((mem.bpm * seen + bpm) / (seen + 1)) * 10) / 10, bpmSeen: seen + 1 };
  return seen > 1 ? { bpm: mem.bpm, bpmSeen: seen - 1 } : { bpm, bpmSeen: 1 };
}

/**
 * Drops, denen man vorab trauen kann: bei nur einer Abspielung alle (besser als nichts), sonst nur die, die
 * mindestens zweimal gemessen wurden (Fehlalarme fallen so heraus).
 */
export function trustedDrops(mem: SongMemory | null | undefined): number[] {
  if (!mem?.drops.length) return [];
  const min = mem.plays >= 2 ? 2 : 1;
  return mem.drops.filter((d) => d.seen >= min).map((d) => d.ms);
}

/** Letzter bekannter Drop bis zur Songzeit t (für Effekte und Publikum wie bei einem live gemessenen Drop) */
export function lastDropBefore(drops: readonly number[], t: number): number | null {
  let out: number | null = null;
  for (const d of drops) if (d <= t && (out === null || d > out)) out = d;
  return out;
}

/** Bekannter (a) und live gemessener Drop (b): derselbe Drop (knapp danach gemessen) zählt nur einmal, sonst der jüngere */
export const latestDrop = (a: number | null, b: number | null) =>
  a === null ? b : b === null ? a : Math.abs(a - b) <= DROP_TOLERANCE_MS ? a : Math.max(a, b);

/** Zwei gemessene Breaks, deren Beginn so nah beieinander liegt, sind derselbe (Erkennung schwankt um Bruchteile) */
const PAUSE_TOLERANCE_MS = 600;

type Pause = NonNullable<SongMemory["pauses"]>[number];

function mergePauses(known: readonly Pause[], seen: readonly { ms: number; len: number }[]): Pause[] {
  const out = known.map((p) => ({ ...p }));
  for (const o of seen) {
    const near = out.find((p) => Math.abs(p.ms - o.ms) <= PAUSE_TOLERANCE_MS);
    if (near) {
      near.ms = (near.ms * near.seen + o.ms) / (near.seen + 1);
      near.len = (near.len * near.seen + o.len) / (near.seen + 1);
      near.seen++;
    } else out.push({ ...o, seen: 1 });
  }
  return out
    .sort((a, b) => a.ms - b.ms)
    .slice(0, MAX_DROPS)
    .map((p) => ({ ms: Math.round(p.ms), len: Math.round(p.len), seen: p.seen }));
}

/**
 * Breaks, die die Bühne vorab kennt (wie bei den Drops: ab zwei Abspielungen nur bestätigte) – als Songzeit von
 * Beginn und Ende.
 */
export function trustedPauses(mem: SongMemory | null | undefined): { startMs: number; endMs: number }[] {
  if (!mem?.pauses?.length) return [];
  const min = mem.plays >= 2 ? 2 : 1;
  return mem.pauses.filter((p) => p.seen >= min).map((p) => ({ startMs: p.ms, endMs: p.ms + p.len }));
}
