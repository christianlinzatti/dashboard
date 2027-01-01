import { taktVon } from "@/lib/dance/zeit";
import type { Choreography } from "@/lib/dance/typen";

/**
 * Wie schnell die Menge mitkommt. Große Gruppen springen nur bis etwa 2,8-mal je Sekunde gemeinsam (Baustatik, Littler 2003), das sind
 * 168 Schläge je Minute; in schnelleren Songs springen sie auf jeden zweiten Schlag. Geklatscht wird schon ab 150 im halben
 * Tempo, wie man es auch hört (`clapBpm` in lib/live/crowd-sound.ts).
 */
const SPRUNG_BIS = 168;
const KLATSCHEN_BIS = 150;

type Tempo = Pick<Choreography, "bpm" | "barMs" | "beatMs">;

// Im Walzer liefe das halbe Tempo über den Takt hinweg – dort wird ohnehin gewiegt, nicht gesprungen
const jeSchlag = (c: Tempo, bis: number): 1 | 0.5 => (taktVon(c) === 4 && c.bpm > bis ? 0.5 : 1);

/** Hüpfer, Armstöße und Nicken je Schlag */
export const sprungTempo = (c: Tempo) => jeSchlag(c, SPRUNG_BIS);

/** Klatscher je Schlag (0,5 = auf 2 und 4) */
export const klatschTempo = (c: Tempo) => jeSchlag(c, KLATSCHEN_BIS);
