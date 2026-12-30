import type { Choreography, RefrainLaser, Zechenfigur } from "@/lib/dance/typen";
import { puls, RUHE, satz, type Punkt, type Strahl } from "@/lib/stage/laser-show";
import { TRUSS_Y, TRUSS_Z } from "@/lib/stage/masse";
import { planRefrainLaser } from "@/lib/stage/refrain-laser";
import type { LightFrame } from "@/lib/stage/typen";

/**
 * Laser in der Zeche (KONZEPT Stufe 24): Im Refrain schneiden rote und orange Strahlen durch den Rauch über der Menge. Zwischen zwei Strahlen
 * spannt sich eine Lichtfläche, in der man den Rauch ziehen sieht.
 *
 * - **Schlägel und Eisen**: zwei Bündel kreuzen sich über der Menge und schlagen im Wechsel auf jeden Schlag nieder
 * - **Förderkorb**: links und rechts je ein Boden aus Licht; fährt der eine mit jedem Schlag eine Sohle hoch, fährt der andere hinab
 * - **Seilscheiben**: zwei Räder aus Strahlen drehen gegeneinander, mit jedem Schlag eine halbe Speiche weiter
 */
export const ZECHENFIGUREN: readonly Zechenfigur[] = ["schlaegel", "korb", "rad"];
export const ZECHENFIGUR_NAME: Record<Zechenfigur, string> = {
  schlaegel: "Schlägel und Eisen",
  korb: "Förderkorb",
  rad: "Seilscheiben",
};
/** Rot und Orange wie die Glut, nicht aus dem Cover */
export const GLUT_FARBEN = ["#ff2a14", "#ffc23c"] as const;

export const planZechenlaser = (
  c: Pick<Choreography, "phrases" | "barMs" | "trackKey">,
  immer: Zechenfigur | undefined = forcedZechenfigur(),
): RefrainLaser<Zechenfigur>[] => planRefrainLaser(c, ZECHENFIGUREN, "zechenlaser", immer);

/** Wie weit das Licht der Bühne an ist: im Dunkel (Countdown, Stromausfall, Kostümwechsel) sind auch die Laser aus */
export const lichtFuerLaser = (l: Pick<LightFrame, "blackout" | "signal"> | null): number =>
  l ? (1 - l.blackout) * Math.max(0, Math.min(1, (l.signal.brightness - 0.05) / 0.25)) : 0;

const JE_SEITE = 8;
export const ZECHENSTRAHLEN = 2 * JE_SEITE;
const LAENGE = 26;
/** tiefer zeigt kein Strahl (rad): er bleibt über den Köpfen */
const TIEF = -0.06;
/** Sohlen, zwischen denen die Körbe fahren, und wie steil es bis zur obersten hinaufgeht (rad) */
const SOHLEN = 4;
const KORB_HOCH = 0.42;
/** Schläge zwischen zwei Hieben derselben Seite */
const HIEB = 2;

/** Hammer: 0 = unten (auf dem Schlag), 1 = ausgeholt; schnell herunter, federnd wieder hoch */
function hammer(schlag: number): number {
  const u = (((schlag % HIEB) + HIEB) % HIEB) / HIEB;
  return u < 0.78 ? Math.sin((Math.PI / 2) * (u / 0.78)) : 1 - ((u - 0.78) / 0.22) ** 2;
}

/** Der Korb fährt je Schlag eine Sohle: hinauf bis zur obersten, dann wieder hinab (0..1) */
const korbHoehe = (schlag: number) => {
  const u = satz(schlag) % (2 * SOHLEN);
  return (u < SOHLEN ? u : 2 * SOHLEN - u) / SOHLEN;
};

/** Strahlen `schlag` Schläge nach Beginn der Figur: erst die acht der linken Seite, dann die der rechten */
export function zechenstrahlenAt(figur: Zechenfigur, schlag: number): Strahl[] {
  const s = Math.max(0, schlag);
  return Array.from({ length: ZECHENSTRAHLEN }, (_, i) => {
    const seite = i < JE_SEITE ? 0 : 1;
    const r = seite ? -1 : 1;
    const k = i % JE_SEITE;
    const u = k / (JE_SEITE - 1) - 0.5;
    let von: Punkt = [-4.8 * r, TRUSS_Y - 0.2, TRUSS_Z + 0.2];
    let quer: number;
    let hoch: number;
    let hell = puls(s);
    let farbe: 0 | 1 = seite;
    if (figur === "schlaegel") {
      const h = hammer(s + seite);
      quer = r * (0.85 + 0.36 * u);
      hoch = 0.02 + 0.36 * h;
      // nur wer gerade zuschlägt, leuchtet auf
      hell = Math.floor(s + seite) % HIEB === 0 ? puls(s) : RUHE;
    } else if (figur === "korb") {
      von = [r * (-0.5 - 0.75 * k), TRUSS_Y - 0.3, TRUSS_Z + 0.2];
      quer = -r * (0.05 + 0.055 * k);
      hoch = TIEF + KORB_HOCH * (seite ? 1 - korbHoehe(s) : korbHoehe(s));
    } else {
      const w = r * ((2 * Math.PI) / JE_SEITE) * (k + satz(s) / 2);
      quer = r * 0.2 + 0.42 * Math.sin(w);
      hoch = 0.37 + 0.42 * Math.cos(w);
      farbe = (k % 2) as 0 | 1;
    }
    const flach = LAENGE * Math.cos(hoch);
    return {
      von,
      bis: [von[0] + flach * Math.sin(quer), von[1] + LAENGE * Math.sin(hoch), von[2] + flach * Math.cos(quer)],
      hell,
      seite: farbe,
    };
  });
}

/** Lichtflächen zwischen Nachbarstrahlen: Nummern der beiden Strahlen. Die Räder sind rundum geschlossen, jede zweite Lücke bleibt frei. */
const FLAECHEN = {
  offen: [0, 1].flatMap((s) => Array.from({ length: JE_SEITE - 1 }, (_, k) => [s * JE_SEITE + k, s * JE_SEITE + k + 1] as const)),
  rad: [0, 1].flatMap((s) => [0, 2, 4, 6].map((k) => [s * JE_SEITE + k, s * JE_SEITE + k + 1] as const)),
};
export const MAX_FLAECHEN = FLAECHEN.offen.length;
export const flaechenVon = (figur: Zechenfigur) => (figur === "rad" ? FLAECHEN.rad : FLAECHEN.offen);

/** Demo und Sichtprüfung: ?laser=schlaegel|korb|rad – dieselbe Figur in jedem Refrain */
export function forcedZechenfigur(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Zechenfigur | undefined {
  const name = search ? new URLSearchParams(search).get("laser") : null;
  return ZECHENFIGUREN.find((f) => f === name);
}
