import { TRUSS_Z } from "@/lib/stage/masse";

/**
 * Laserfiguren im Techno (KONZEPT Stufe 24): Jeder Drop eines Songs hat eine andere. Vor dem Drop formt sie die Laserdecke, in seiner zweiten
 * Hälfte schießen Strahlen in derselben Figur über die Menge (`raveAt` in lib/stage/rave.ts, gezeichnet in components/stage/crowd/Laserfiguren.tsx).
 *
 * - **Fächer**: zwei Fächer von den Enden der Traverse gehen im Wechsel auf und zu
 * - **Welle**: eine Reihe von Strahlen hebt und senkt sich nacheinander
 * - **Gitter**: von beiden Seiten der Bühne kreuzen sich Strahlen zu Rauten, die mit jedem Schlag weiterrücken
 *
 * Kein Stroboskop: ein Strahl leuchtet höchstens einmal je Schlag auf und geht nie ganz aus.
 */
export const LASERFIGUREN = ["faecher", "welle", "gitter"] as const;
export type Laserfigur = (typeof LASERFIGUREN)[number];
export const LASERFIGUR_NAME: Record<Laserfigur, string> = { faecher: "Fächer", welle: "Welle", gitter: "Gitter" };

export const STRAHLEN = 16;
export type Punkt = [x: number, y: number, z: number];
/** `seite`: 0 in der ersten, 1 in der zweiten Farbe des Covers */
export type Strahl = { von: Punkt; bis: Punkt; hell: number; seite: 0 | 1 };

const LAENGE = 24;
/** Helligkeit zwischen zwei Schlägen */
export const RUHE = 0.35;

/** Zeit, die auf jedem Schlag einen Satz macht und dazwischen fast steht */
export const satz = (schlag: number) => {
  const u = schlag - Math.floor(schlag);
  return Math.floor(schlag) + 1 - (1 - u) ** 4;
};
export const puls = (schlag: number) => RUHE + (1 - RUHE) * (1 - (schlag - Math.floor(schlag))) ** 1.5;

/** Strahl ab `von`: `quer` nach rechts, `hoch` nach oben (rad), sonst nach vorn über die Menge */
function strahl(von: Punkt, quer: number, hoch: number, hell: number, seite: 0 | 1): Strahl {
  const vorn = Math.cos(hoch) * Math.cos(quer);
  return {
    von,
    bis: [von[0] + LAENGE * Math.cos(hoch) * Math.sin(quer), von[1] + LAENGE * Math.sin(hoch), von[2] + LAENGE * vorn],
    hell,
    seite,
  };
}

/** Alle Strahlen `schlag` Schläge nach Beginn der Figur */
export function strahlenAt(figur: Laserfigur, schlag: number): Strahl[] {
  const s = Math.max(0, schlag);
  const z = TRUSS_Z + 0.3;
  const halb = STRAHLEN / 2;
  return Array.from({ length: STRAHLEN }, (_, i) => {
    if (figur === "welle") {
      const u = i / (STRAHLEN - 1) - 0.5;
      const w = 1.5 * Math.PI * 2 * u - (Math.PI / 2) * s;
      const kamm = 0.5 + 0.5 * Math.sin(w);
      return strahl([9 * u, 4, z], 0.9 * u, -0.09 + 0.3 * kamm, RUHE + (1 - RUHE) * kamm ** 2, i % 2 ? 1 : 0);
    }
    const seite = i < halb ? 0 : 1;
    const k = seite ? i - halb : i;
    const richtung = seite ? -1 : 1;
    // die beiden Seiten wechseln sich ab
    const dran = Math.floor(s) % 2 === seite;
    const hell = dran ? puls(s) : RUHE;
    const u = k / (halb - 1);
    if (figur === "faecher") {
      const offen = 0.5 - 0.5 * Math.cos((Math.PI / 4) * satz(s) + (seite ? Math.PI : 0));
      const mitte = richtung * 0.3;
      return strahl([-4.6 * richtung, 4.1, z], mitte + (u - 0.5) * (0.35 + 1.35 * offen), -0.09 + 0.17 * offen, hell, seite);
    }
    // Gitter: Fächer quer über die Bühne, die Strahlen rücken je Schlag um einen halben Platz weiter
    const platz = (k + satz(s) / 2) % halb;
    // am Rand des Fächers kommen und gehen sie, ohne zu springen
    const rand = Math.min(1, platz, halb - platz);
    const hoch = 0.03 + (0.95 * platz) / halb;
    return strahl([-6.4 * richtung, 2.4, 0.6], richtung * 1.15, hoch, hell * rand, seite);
  });
}

/** Demo und Sichtprüfung: ?laser=faecher|welle|gitter – dieselbe Figur in jedem Drop */
export function forcedLaserfigur(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Laserfigur | undefined {
  const name = search ? new URLSearchParams(search).get("laser") : null;
  return LASERFIGUREN.find((f) => f === name);
}
