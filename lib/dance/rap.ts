import type { SongStatic } from "@/lib/song-context/schema";
import { songtypOf } from "@/lib/song-context/charakter";
import { crowdStyleFor } from "@/lib/stage/band";
import { mixamoById } from "./mixamo";

/**
 * Rap und Hip-Hop tanzen nur, was von der Straße oder aus dem Studio kommt: Hip-Hop, Breakdance, Popping, Locking, Robot. Im großen
 * Katalog gelten Ballett, Salsa, Charleston, Hampelmann und Ententanz sonst als „neutral“ und füllten einen guten Teil der Songs.
 */
const EINGEBAUT = new Set(
  "HipHop PopLock RobotGroove Robot Groove FluidArc LiquidWave HeelToe FestivalBounce PowerHit TurnPhrase Stomp"
    .split(" ")
    .map((n) => `Dance_${n}`),
);
/** Freie Tänze ohne eigenen Stil, die auch zu einem Rap-Beat passen */
const FREI = /^(BN_Dance|M2M_DanceBodyRoll|M2M_DanceSimple|CMU_DanceMoves|CMU_Moonwalk|Mixamo_Dancing_\d|Mixamo_Moonwalk)/;
const STRASSE = /hip.?hop|\brap\b|breakbeat/i;
/**
 * Eigene Tänze, die es nur gibt, wenn der Song als Rap gilt (`tanztRap`). Steht Hip-Hop nur weiter hinten in der Genre-Liste und ist kein
 * Songtyp bekannt, wie in der Demo „Neonlicht“, bleibt es bei der Mischung mit Rap-Geste, Two-Step und Milly Rock.
 */
export const NUR_RAP: readonly string[] =
  "Toprock Shoot Dab TrapSprung CabbagePatch FersenZehen Ansage Cruisen BBoyStand RogerRabbit DachHoch Woah HarlemShake"
    .split(" ")
    .map((n) => `Eigen_${n}`);

export function strassentanz(id: string): boolean {
  if (EINGEBAUT.has(id)) return true;
  const clip = mixamoById.get(id);
  return !!clip && (!!clip.nurStil || FREI.test(id) || clip.genres.some((g) => STRASSE.test(g)));
}

/** Rap, Hip-Hop, Trap, Drill … (auch ruhige, sobald der Songtyp bekannt ist) */
export const tanztRap = (song: SongStatic) => songtypOf(song) === "hiphop" || crowdStyleFor(song) === "rap";
