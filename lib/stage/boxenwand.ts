import { tanztHart } from "@/lib/dance/techno";
import type { Cam, Choreography } from "@/lib/dance/typen";
import type { ThemeId } from "@/lib/show/auswahl";
import type { SongStatic } from "@/lib/song-context/schema";
import { grid, pulse, type HeardDrums } from "./musiker/raster";
import { drumHits } from "./musiker/schlagzeug";
import { raveAt } from "./rave";
import { stampfAt } from "./stille";

/**
 * Boxenwand (KONZEPT Stufe 26, Hardtekk und Hard Techno): In der Fabrikhalle stehen links und rechts vom Pult gestapelte Boxen.
 *
 * - **Membranen** drücken mit jeder Bassdrum heraus, mit Mikrofon mit jeder gehörten. Im Breakdown stehen sie still.
 * - **Staub** rieselt in lauten Teilen bei jedem Schlag von den Stahlträgern.
 * - **Ruck:** In lauten Teilen gibt das Bild auf der Eins einen winzigen Ruck.
 *
 * Alles ist Bewegung, nichts davon wird heller: so flackert es auch bei 190 BPM nicht. Gezeichnet in components/stage/venues/Boxenwand.tsx.
 */
type Membran = { x: number; y: number; z: number; r: number };
type Gehaeuse = { x: number; y: number; z: number };

/** Ein Gehäuse (m) und die Lücke dazwischen */
export const GEHAEUSE = { breite: 0.86, hoehe: 0.8, tiefe: 0.8 };
const FUGE = 0.03;
/** Türme der rechten Seite: Mitte (x), Front (z), Fuß (y; die äußeren stehen neben dem Podest) und Zahl der Bassboxen unter dem Hochtöner */
const TUERME = [
  { x: 1.5, z: -2.05, y: 0, baesse: 2 },
  { x: 2.39, z: -2.05, y: 0, baesse: 2 },
  { x: 4.65, z: -1.7, y: -0.26, baesse: 3 },
  { x: 5.54, z: -1.7, y: -0.26, baesse: 3 },
];

/** Alle Gehäuse (Mitte der Front), Membranen und Hörner der beiden Wände */
export function boxen(): { gehaeuse: Gehaeuse[]; membranen: Membran[]; hoerner: Gehaeuse[] } {
  const gehaeuse: Gehaeuse[] = [];
  const membranen: Membran[] = [];
  const hoerner: Gehaeuse[] = [];
  for (const seite of [-1, 1])
    for (const { x: weg, z, y: fuss, baesse } of TUERME)
      for (let i = 0; i <= baesse; i++) {
        const x = seite * weg;
        const y = fuss + (i + 0.5) * (GEHAEUSE.hoehe + FUGE);
        gehaeuse.push({ x, y, z });
        if (i < baesse) membranen.push({ x, y, z, r: 0.34 });
        else {
          for (const dx of [-0.2, 0.2]) membranen.push({ x: x + dx, y: y + 0.17, z, r: 0.17 });
          hoerner.push({ x, y: y - 0.2, z });
        }
      }
  return { gehaeuse, membranen, hoerner };
}

type Laut = Pick<Choreography, "phrases" | "barMs">;
const istLaut = (p: Choreography["phrases"][number]) => p.energy >= 3;

/** Wie weit die Membranen draußen sind 0..1: mit jeder Bassdrum heraus, dann zurück */
export function stossAt(
  c: Choreography,
  t: number,
  {
    anchorMs = null,
    heard = null,
    dropMs = null,
  }: { anchorMs?: number | null; heard?: HeardDrums | null; dropMs?: number | null } = {},
): number {
  // ohne Mikrofon weiß nur der Plan, dass die Bassdrum im Breakdown fehlt
  if (!heard && (raveAt(c, t, dropMs)?.decke ?? 0) > 0) return 0;
  const kick = drumHits(c, t, anchorMs, heard).kick;
  if (heard) return kick;
  // ohne Mikrofon auf jedem Schlag, auch wo ein Schlagzeuger nur die Eins und die Drei träte: hier läuft die Bassdrum gerade durch
  const { since, phrase } = grid(c, t, anchorMs);
  return phrase && phrase.energy > 0 ? Math.max(kick, pulse(since)) : kick;
}

/** Wie viel Staub gerade rieselt 0..1: kommt mit dem lauten Teil, verweht in zwei Takten danach */
export function staubAt(c: Laut & Pick<Choreography, "rave">, t: number): number {
  let menge = 0;
  for (const p of c.phrases) {
    if (!istLaut(p) || t < p.startMs) continue;
    const auf = Math.min(1, (t - p.startMs) / (0.5 * c.barMs));
    const ab = Math.min(1, 1 - (t - p.endMs) / (2 * c.barMs));
    menge = Math.max(menge, Math.min(auf, ab));
  }
  // … und nach dem Drop am meisten
  const r = c.rave?.find((x) => t >= x.dropMs && t < x.endMs);
  const drop = r ? Math.min(1, (t - r.dropMs) / (0.5 * c.barMs), (r.endMs - t) / c.barMs) : 0;
  return menge * (0.6 + 0.4 * drop);
}

/** Der Ruck: so weit (Anteil des Abstands zum Motiv), so schnell (Hz), und so schnell klingt er ab */
const RUCK = 0.0035;
const RUCK_HZ = 9;
const RUCK_MS = 80;

/**
 * Senkrechter Versatz der Kamera (m): auf der Eins eines lauten Takts ein winziger Ruck, aus jeder Entfernung gleich groß; stampft nach
 * einer Stille die ganze Halle (lib/stage/stille.ts), auf jeder Bühne bei jedem Schlag. Sonst 0
 */
export function boxenRuckAt(c: Choreography, t: number, anchorMs: number | null, cam: Pick<Cam, "pos" | "target">): number {
  const stampft = stampfAt(c, t) > 0;
  if (!c.boxenwand && !stampft) return 0;
  const { beatInBar, since, phrase } = grid(c, t, anchorMs);
  if (!phrase || (!stampft && (beatInBar !== 0 || !istLaut(phrase) || (raveAt(c, t)?.decke ?? 0) > 0))) return 0;
  const weit = Math.hypot(...cam.pos.map((x, i) => x - cam.target[i]!));
  return since > 4 * RUCK_MS ? 0 : -RUCK * weit * Math.exp(-since / RUCK_MS) * Math.cos((2 * Math.PI * RUCK_HZ * since) / 1000);
}

/** Die Boxen stehen nur bei Hardtekk, Hard Techno und Verwandten, und nur in der Fabrikhalle */
export const hatBoxenwand = (song: SongStatic, buehne: ThemeId | undefined) =>
  buehne === "lagerhalle" && (tanztHart(song, song.music.genres) || forcedBoxenwand());

/** Demo und Sichtprüfung: ?boxen=1 – die Boxenwand bei jeder Musik in der Fabrikhalle */
export function forcedBoxenwand(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("boxen") === "1";
}
