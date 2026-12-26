import type { Choreography } from "@/lib/dance/typen";
import type { EveningPhase } from "@/lib/show/evening";
import { planMomente } from "@/lib/show/momente";
import type { SongStatic } from "@/lib/song-context/schema";
import type { DayPhase } from "@/lib/stage/daylight";
import type { Cue } from "@/lib/stage/typen";
import type { Quality } from "@/lib/stage/quality";
import type { ThemeId } from "@/lib/show/auswahl";
import type { BuehnenWetter } from "@/lib/stage/weather";
import type { LogMoment } from "@/lib/show/protokoll";

/**
 * Kurzvideo vom Höhepunkt (KONZEPT Stufe 20): Die Bühne ist je Songzeit reproduzierbar. Darum merkt sich der Kiosk nur
 * den fertigen Plan des besten Songs und zeichnet die 15 Sekunden erst in der Pause, Bild für Bild (components/video) –
 * während der Show kostet das nichts.
 */
export const VIDEO_MS = 15_000;
/** so lange vor dem Einsatz beginnt das Video: man sieht ihn kommen */
const VORLAUF_MS = 4000;
/** wer einen Moment markiert, hat ihn gerade gesehen: das Video zeigt vor allem, was davor war */
const VORLAUF_MARKIERT_MS = 10_000;

/** alles, was die Bühne braucht, um diesen Auftritt noch einmal zu zeigen */
export type Vorlage = {
  song: SongStatic;
  choreo: Choreography;
  cues: Cue[];
  signs: string[];
  theme: ThemeId;
  phase: EveningPhase;
  stimmung: number;
  wetter: BuehnenWetter | "aus";
  tageszeit?: DayPhase;
  qualitaet: Quality;
  bpm: number;
};

export type Stelle = { vonMs: number; punkte: number };

const PHASE_PUNKTE: Partial<Record<EveningPhase, number>> = { zugabe: 3, hoehepunkt: 2, auftakt: 1 };

/**
 * Die besten 15 Sekunden eines Songs: von Hand markiert vor selten vor großem Einsatz – aber nur, was wirklich zu sehen
 * war (`gehoertBis`). Songs in Zugabe und Höhepunkt zählen mehr. Null: nichts Sehenswertes gehört.
 */
export function besteStelle(
  v: Pick<Vorlage, "choreo" | "phase">,
  gehoertBis: number,
  log: { momente?: readonly LogMoment[]; liked?: boolean } | undefined,
): Stelle | null {
  const { choreo } = v;
  const spaetestens = choreo.durationMs - VIDEO_MS;
  if (spaetestens < 0) return null;
  const ab = (ms: number) => Math.min(spaetestens, Math.max(0, Math.round(ms)));
  const grund = (PHASE_PUNKTE[v.phase] ?? 0) + (log?.liked ? 1 : 0);
  const markiert = (log?.momente ?? []).filter((m) => m.art === "markiert").map((m) => m.ms);
  const kandidaten: Stelle[] = [
    ...markiert.map((ms) => ({ vonMs: ab(ms - VORLAUF_MARKIERT_MS), punkte: 20 + grund })),
    ...planMomente(choreo).map((m) => ({ vonMs: ab(m.ms - VORLAUF_MS), punkte: 10 + grund })),
    // das Finale vor den Refrains davor
    ...(choreo.climaxes ?? []).map((k) => ({ vonMs: ab(k.atMs - VORLAUF_MS), punkte: (k.finale ? 2 : 1) + grund })),
  ];
  return kandidaten
    .filter((k) => k.vonMs + VIDEO_MS <= gehoertBis + 1000)
    .reduce<Stelle | null>((best, k) => (!best || k.punkte >= best.punkte ? k : best), null);
}
