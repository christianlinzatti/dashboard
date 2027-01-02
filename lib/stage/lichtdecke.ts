import { easeInOut } from "@/lib/dance/formations";
import type { Choreography } from "@/lib/dance/typen";
import type { ThemeId } from "@/lib/show/auswahl";
import { roehreAn } from "./abendfinale";
import type { Dynamik } from "./dynamik";
import { lichtTempo } from "./licht-tempo";
import { raveAt } from "./rave";

/**
 * Bewegliche Lichtdecke (KONZEPT Stufe 26, Techno): In der Fabrikhalle hängen Leuchtstäbe in Waben an Seilen über Bühne und Menge.
 *
 * - **Sonst:** hoch unter dem Dach, eine flache Welle läuft durch die Halle; je lauter der Teil, desto heller ihr Kamm.
 * - **Breakdown** (bei jedem zweiten Drop statt der Laserdecke, `Rave.staebe`): Sie senken sich bis knapp über die Köpfe und laufen als
 *   große Welle von der Bühne nach hinten. Im letzten Takt stehen alle still auf einer Höhe, dann ein Atemzug Dunkel.
 * - **Drop:** Alle schnellen nach oben, danach läuft das Licht mit jedem Schlag durch die Halle.
 * - **Mit Mikrofon:** auch ein gehörter Breakdown zieht sie herunter, und ein gehörter Drop schickt sie hoch.
 *
 * Jeder Stab wird höchstens ein Mal je Schlag heller (über 168 BPM jeden zweiten). Gezeichnet in components/stage/venues/Lichtdecke.tsx.
 */
type MitDecke = Pick<Choreography, "rave" | "barMs" | "beatMs" | "bpm" | "phrases" | "staging">;

/** so lang ist ein Stab (m), und so hoch hängt das Dach */
export const STAB = 0.8;
export const DACH = 6;
/** Höhe der Mitte eines Stabs: unter dem Dach, tief über der Bühne (die Crew steht höher) und tief über der Menge */
const OBEN = 5;
const TIEF_BUEHNE = 3.1;
const TIEF_MENGE = 2;
/** Abstand der Waben, Ränder der Decke; hinten hängt von der Tiefe der Halle ab */
const WABE = 1.2;
const BREITE = 4.9;
const VORN = 0.5;
/** von Kamm zu Kamm (m) */
const WELLE = 8.5;

const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** Aufhängungen (x, z): Waben von der Vorderkante der Bühne bis hinter die Menge */
export function lichtdeckePlaetze(depth: number): [number, number][] {
  const out: [number, number][] = [];
  const hinten = 4.9 + 8.5 * depth;
  for (let r = 0, z = VORN; z <= hinten; r++, z += WABE * 0.866)
    for (let x = (r % 2 ? 0.5 : 0) * WABE - WABE * 4; x <= BREITE; x += WABE) out.push([x, z]);
  return out;
}

type LichtdeckeStand = {
  /** wie weit unten sie hängen 0..1 und wie hoch die Welle geht 0..1 */
  tief: number;
  welle: number;
  /** Ort der Welle: ganze Zahlen sind Durchläufe */
  lauf: number;
  /** Grundhelligkeit, dazu der Kamm der Welle */
  grund: number;
  kamm: number;
  /** ab dem Drop: Schläge seitdem (null: kein Drop) und wie stark das Licht durch die Halle läuft */
  schlag: number | null;
  puls: number;
};

/** Stand zur Zeit t; `taktMs`: Takt-Uhr ohne Sprünge, `anchorMs`: die Eins */
export function lichtdeckeAt(
  c: MitDecke,
  t: number,
  {
    taktMs = t,
    anchorMs = 0,
    dropMs = null,
    dynamik,
  }: { taktMs?: number; anchorMs?: number; dropMs?: number | null; dynamik?: Dynamik | null } = {},
): LichtdeckeStand {
  const r = raveAt(c, t, dropMs);
  const energie = c.phrases.find((p) => t >= p.startMs && t < p.endMs)?.energy ?? 0;
  const ruhe = {
    tief: 0,
    welle: 0.5,
    lauf: taktMs / (4 * c.barMs),
    grund: 0.1,
    kamm: 0.12 + 0.13 * energie,
    schlag: null,
    puls: 0,
  };
  const gehoert = Math.max(dynamik?.breakdown ?? 0, dynamik?.acappella ?? 0);
  if (r && t < r.abMs) {
    // die Laserdecke gehört den Lasern
    if (!r.staebe) return { ...ruhe, grund: ruhe.grund * (1 - r.decke), kamm: ruhe.kamm * (1 - r.decke) };
    const seit = (t - r.vonMs) / c.barMs;
    const bis = (r.abMs - t) / c.barMs;
    return {
      tief: mix(ruhe.tief, 1, weich(seit / 2)),
      welle: mix(ruhe.welle, 1, weich(seit - 1)) * weich(1.5 * (bis - 1)),
      // von Takt zu Takt derselbe Gang, am Ende steht sie still
      lauf: ruhe.lauf + (seit * seit) / (16 * Math.max(1, (r.abMs - r.vonMs) / c.barMs)),
      // im letzten Takt sammelt sich das Licht, dann reißt es ab
      grund: (0.16 + 0.5 * weich(1.2 - bis)) * r.decke,
      kamm: 0.75 * weich(1.5 * (bis - 1)) * r.decke,
      schlag: null,
      puls: 0,
    };
  }
  if (r) {
    const schlag = Math.max(0, (t - anchorMs) / c.beatMs - Math.round((r.abMs - anchorMs) / c.beatMs));
    const hoch = weich(schlag / 0.75);
    // im letzten Takt zurück zur ruhigen Welle
    const ruhig = weich((t - r.endMs) / c.barMs + 1);
    return {
      ...ruhe,
      tief: Math.max(r.staebe ? 1 - hoch : 0, 0.9 * gehoert),
      welle: ruhe.welle * hoch,
      grund: mix(0.07, ruhe.grund, ruhig),
      kamm: ruhe.kamm * ruhig,
      schlag: schlag * lichtTempo(c),
      // mit den Lasern darunter halten sie sich zurück
      puls: Math.max(r.tunnel, 0.3 * r.laser),
    };
  }
  return {
    ...ruhe,
    tief: 0.9 * gehoert,
    welle: mix(ruhe.welle, 0.8, gehoert),
    kamm: mix(ruhe.kamm, 0.65, gehoert),
  };
}

/** Ein Stab an (x, z): Höhe seiner Mitte, Helligkeit 0..1 und wie weiß er leuchtet 0..1. `tiefe`: z der hintersten Reihe */
export function stabAt(s: LichtdeckeStand, x: number, z: number, tiefe: number): { y: number; hell: number; weiss: number } {
  const u = (z - VORN) / Math.max(1, tiefe - VORN);
  // die Welle läuft nach hinten und an den Seiten etwas nach: ein Bogen, keine Wand
  const sinus = Math.sin(2 * Math.PI * (s.lauf - Math.hypot(0.55 * x, z) / WELLE));
  const unten = mix(TIEF_BUEHNE, TIEF_MENGE, weich((z - 3.2) / 2.4));
  // die Welle hebt nur an: tiefer als bis knapp über die Köpfe geht es nicht
  const y = mix(OBEN, unten, s.tief) + s.welle * (0.5 + 0.5 * sinus) * mix(0.6, 1.5, s.tief);
  const k = (0.5 + 0.5 * sinus) ** 3;
  let hell = s.grund + s.kamm * k;
  let weiss = 0.5 * k;
  if (s.schlag !== null) {
    // mit dem Drop alle auf einmal, danach läuft es mit jedem Schlag von der Bühne durch die Halle
    const knall = s.schlag < 1 ? (1 - s.schlag) ** 1.5 : 0;
    const seit = s.schlag - 0.8 * u;
    const welle = seit < 1 ? 0 : (1 - (seit % 1)) ** 2.6;
    const an = Math.max(knall, welle) * s.puls;
    hell = Math.max(hell, an);
    weiss = an;
  }
  return { y: Math.min(DACH - STAB / 2, y), hell, weiss };
}

/** Im Finale des Abends erlöschen sie mit den letzten Röhren an der Wand (lib/stage/abendfinale.ts) */
export const lichtdeckeAn = (c: Pick<Choreography, "staging" | "beatMs">, t: number) => roehreAn(c, t, 0, 2);

/** Die Stäbe hängen nur in der Fabrikhalle: auf jeder anderen Bühne kommt vor jedem Drop die Laserdecke */
export const mitLichtdecke = <C extends Pick<Choreography, "rave">>(c: C, buehne: ThemeId | undefined): C =>
  buehne !== "lagerhalle" && c.rave?.some((r) => r.staebe) ? { ...c, rave: c.rave.map((r) => ({ ...r, staebe: false })) } : c;

/** Demo und Sichtprüfung: ?lichtdecke=1 – vor jedem Drop die Stäbe statt der Laserdecke */
export function forcedLichtdecke(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("lichtdecke") === "1";
}
