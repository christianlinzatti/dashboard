import type { SongStatic } from "@/lib/song-context/schema";
import { songtypOf } from "@/lib/song-context/charakter";
import { crowdStyleFor } from "@/lib/stage/band";
import { mixamoById, nurStilClips } from "./mixamo";

/**
 * Techno tanzt nur, was auf eine Clubtanzfläche gehört. Im großen Katalog gilt vieles als „neutral“ (Ententanz, Macarena, YMCA) oder wegen
 * der Energie als passend (Hampelmann, Sprünge aus dem Stand) – gemessen füllte das zusammen mit Salsa, Swing und Breakdance einen
 * großen Teil der Technosongs.
 */
const EINGEBAUT = new Set(
  (
    "FluidArc SideGlide LiquidWave HeelToe Groove House CrossStep PivotStep Techno Shuffle RobotGroove Robot FestivalBounce " +
    "TurnPhrase PowerHit Stomp"
  )
    .split(" ")
    .map((n) => `Dance_${n}`),
);
const TURNEN = /JumpingJacks|StandingJump|JumpingTwists|^Mixamo_Jump(ing)?(_|$)/;
/** Freie Tänze ohne eigenen Stil und Schritte, die auch zu einem harten Beat passen */
const FREI =
  /^(BN_Dance|M2M_Dance(ArmPump|BodyRoll|Simple)|CMU_DanceMoves|Mixamo_Dancing_\d|Mixamo_(Arms|Slide|Snake|Step)HipHopDance|Mixamo_NorthernSoul)/;
const CLUB = /techno|house|edm|electro/i;

export function clubtanz(id: string): boolean {
  if (EINGEBAUT.has(id)) return true;
  const clip = mixamoById.get(id);
  if (!clip || TURNEN.test(id)) return false;
  // eigene Tänze kommen ohnehin nur bei ihrer Musik
  return !!clip.nurStil || FREI.test(id) || clip.genres.some((g) => CLUB.test(g));
}

/** Gewicht der eigenen Techno-Tänze: es gibt ein Dutzend, mit dem vollen `NUR_STIL_GEWICHT` verdrängten sie den Rest der Auswahl */
export const CLUB_GEWICHT = 3;

/** Techno und Verwandtes (auch House und EDM, sobald der Songtyp bekannt ist) */
export const tanztClub = (song: SongStatic) => songtypOf(song) === "techno" || crowdStyleFor(song) === "techno";

/** Die harten Richtungen: schneller und stampfender als der übrige Techno */
const HART = /tekk|schranz|gabber|frenchcore|hardstyle|rawstyle|jumpstyle|(hard|industrial|hardcore) techno|happy hardcore/;

/** Hardtekk, Schranz, Gabber, Hardstyle und Hard Techno */
export const tanztHart = (song: SongStatic, genres: readonly string[]) =>
  tanztClub(song) && genres.some((g) => HART.test(g.toLowerCase()));

/** Zu weich, zu verspielt oder aus dem Hip-Hop: Locking, Wellen, Tutting, House und fließende Schritte */
const ZU_WEICH = /HipHopDance|HouseDancing|BodyRoll|NorthernSoul|^Mixamo_(Tut|Wave)|^Dance_(FluidArc|LiquidWave|Groove|House)$/;

/** Was zu hartem Techno getanzt wird */
export const harttanz = (id: string) => clubtanz(id) && !ZU_WEICH.test(id);

/** Die harten Tänze sind nur eine Handvoll unter vierzig anderen – so füllen sie etwa die Hälfte der lauten Teile */
const HART_GEWICHT = 12;

/** Gewicht der eigenen Tänze im harten Techno: mehr für alles, was es nur dort gibt (Hakken, Jumpstyle, Tekk-Stampfen …) */
export function hartGewicht(genres: readonly string[]): (id: string) => number {
  const hart = nurStilClips([...genres]);
  for (const id of nurStilClips(["techno"])) hart.delete(id);
  return (id) => (hart.has(id) ? HART_GEWICHT : CLUB_GEWICHT);
}
