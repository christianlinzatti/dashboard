import type { ThemeId } from "@/lib/show/auswahl";
import type { DayPhase } from "@/lib/stage/daylight";
import type { SongStatic } from "@/lib/song-context/schema";
import type { BildSchein, Rakete } from "@/lib/stage/typen";
import { songbildTeile } from "./songbild";
import type { Himmel } from "./songbild-worte";
import { OPEN_AIR } from "./weather";

/**
 * Freiluftbühnen: Gewitter und Feuerwerk aus dem Wandbild (lib/stage/songbild.ts) stehen auch am Himmel über Bühne und Publikum. Strand und
 * Synthwave haben keine LED-Wand, dort zeigt sie nur der Himmel. Blitze und Raketen sind dieselben wie auf der Wand
 * (lib/stage/bild-licht.ts): gleicher Moment, gleiche Farbe, gleiche Seite – so passt auch der Schein auf der Bühne.
 *
 * Gemalt in components/stage/HimmelBild.tsx.
 */

/** Wo das Bild zum Song zu sehen ist: auf der LED-Wand und (nur diese Arten) am Himmel */
export type Bildflaeche = { wand: boolean; himmel: readonly Himmel[] };

const ABENDS: readonly Himmel[] = ["gewitter", "feuerwerk"];
const TAGS: readonly Himmel[] = ["gewitter"];
const DRINNEN: readonly Himmel[] = [];

/** Bei Tageslicht sähe man kein Feuerwerk, Gewitterwolken aber schon */
export const himmelFlaeche = (theme: ThemeId, daylight?: DayPhase): readonly Himmel[] =>
  !OPEN_AIR.has(theme) ? DRINNEN : daylight === "tag" ? TAGS : ABENDS;

/** Kommt im Song etwas davon vor? Sonst wird der Himmel gar nicht erst eingehängt. */
export const hatHimmelsbild = (song: SongStatic, arten: readonly Himmel[]) =>
  songbildTeile(song).some((b) => arten.includes(b.himmel));

/**
 * Richtung am Himmel in Rad: `az` seitlich von der Bühnenmitte (− links), `el` über dem Horizont. In der Mitte steht die Bühne davor, darum
 * beginnt alles erst daneben.
 */
const NEBEN = 0.3;
const WEITE = 0.42;
const seitlich = (x: number) => (x < 0 ? -1 : 1) * (NEBEN + WEITE * Math.min(1, Math.abs(x)));

/** `x` wie im Schein der Bühne (−1 links … 1 rechts) */
export const blitzRichtung = (b: NonNullable<BildSchein["blitz"]>) => seitlich((b.x - 0.5) * 2);

/** Mitte der Wand und Höhe des Horizonts in den Maßen der Raketen */
const WAND_MITTE = 1.136;
const WAND_HORIZONT = 0.351;
export const raketeRichtung = (r: Rakete) => ({
  az: seitlich(((r.x - WAND_MITTE) / WAND_MITTE) * 1.8),
  el: 0.04 + 0.42 * (r.y - WAND_HORIZONT),
  weite: 0.8 * r.weite,
});
