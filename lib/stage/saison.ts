import type { SongStatic } from "@/lib/song-context/schema";
import type { ThemeId } from "@/lib/show/auswahl";
import { OPEN_AIR } from "./weather";

/**
 * Saisonale Varianten der Bühne: Deko, Farben und Form des Konfettis nach dem Datum – nur aus Datum und Bühne.
 *
 * - **weihnachten** (1.–26. Dezember): Lichterkette, zwei Tannen, Stern-Konfetti
 * - **silvester** (30. Dezember – 1. Januar): goldene Lichter und Ballons, Gold-Konfetti
 * - **karneval** (Weiberfastnacht bis Faschingsdienstag): Wimpel, bunte Ballons, runde Schnipsel
 * - **sommerfestival** (21. Juni – 31. August, nur Freiluftbühnen): Lampions, Blüten-Konfetti
 *
 * Demos haben keine Saison (feste Referenzbilder) – zum Ansehen ?saison=…
 */
const SAISONS = ["weihnachten", "silvester", "karneval", "sommerfestival"] as const;
export type Saison = (typeof SAISONS)[number];

/** Ostersonntag (gregorianisch, Gauß/Meeus) als UTC-Zeit */
export function ostern(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 19 * a + 15;
  const h = d % 30;
  const m = Math.floor((a + 11 * h) / 319);
  const r = (2 * (b % 4) + 2 * Math.floor(c / 4) - (c % 4) - h + m + 32) % 7;
  const month = Math.floor((h - m + r + 90) / 25);
  return Date.UTC(year, month - 1, (h - m + r + month + 19) % 32);
}

const DAY = 86_400_000;

/** Saison zum Datum (JJJJ-MM-TT) auf dieser Bühne */
export function saisonAt(today: string, theme: ThemeId): Saison | null {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const md = m * 100 + d;
  if (md >= 1201 && md <= 1226) return "weihnachten";
  if (md >= 1230 || md === 101) return "silvester";
  const vorOstern = Math.round((ostern(y) - Date.UTC(y, m - 1, d)) / DAY);
  if (vorOstern >= 47 && vorOstern <= 52) return "karneval";
  if (md >= 621 && md <= 831 && OPEN_AIR.has(theme)) return "sommerfestival";
  return null;
}

export const isDemo = (song: Pick<SongStatic, "trackKey">) => song.trackKey.startsWith("demo-");

export function saisonFor(song: Pick<SongStatic, "trackKey">, theme: ThemeId, today: string): Saison | null {
  return forcedSaison() ?? (isDemo(song) ? null : saisonAt(today, theme));
}

/** Demo und Sichtprüfung: ?saison=weihnachten|silvester|karneval|sommerfestival */
export function forcedSaison(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Saison | null {
  const v = search ? new URLSearchParams(search).get("saison") : null;
  return SAISONS.find((s) => s === v) ?? null;
}

/** Formen des Konfettis – Reihenfolge wie `uShape` im Shader (Effects3D.tsx) */
export const KONFETTI_FORMEN = ["schnipsel", "stern", "kreis", "bluete"] as const;

export type SaisonLook = {
  /** Farben der Lichterkette bzw. Lampions, Wimpel und Ballons */
  farben: readonly string[];
  konfetti: { form: (typeof KONFETTI_FORMEN)[number]; farben: readonly [string, string, string, string] };
  /** Durchmesser der Lichter (m) */
  licht: number;
  baeume?: boolean;
  ballons?: boolean;
  wimpel?: boolean;
};

export const SAISON_LOOK: Record<Saison, SaisonLook> = {
  weihnachten: {
    farben: ["#ffd9a0", "#ff4a3d", "#ffd9a0", "#3ddc74"],
    konfetti: { form: "stern", farben: ["#ffffff", "#ffd36b", "#d8ecff", "#e2323a"] },
    licht: 0.075,
    baeume: true,
  },
  silvester: {
    farben: ["#ffd36b", "#fff3cf"],
    konfetti: { form: "schnipsel", farben: ["#ffd36b", "#fff3cf", "#e0a93a", "#ffffff"] },
    licht: 0.07,
    ballons: true,
  },
  karneval: {
    farben: ["#ff3b4e", "#ffd23b", "#2fc46b", "#3a86ff", "#c04bff"],
    konfetti: { form: "kreis", farben: ["#ff3b4e", "#ffd23b", "#2fc46b", "#3a86ff"] },
    licht: 0.05,
    ballons: true,
    wimpel: true,
  },
  sommerfestival: {
    farben: ["#ff9f43", "#ff5d8f", "#ffe066", "#4fd1c5"],
    konfetti: { form: "bluete", farben: ["#ff9ec4", "#ffffff", "#ffe066", "#ff7a59"] },
    licht: 0.2,
  },
};
