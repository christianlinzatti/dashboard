import type { DayPhase } from "./daylight";
import type { ThemeId } from "@/lib/show/auswahl";

/**
 * Szenen nach Tageszeit (Einstellung „Bühne nach Tageszeit“): Die Lichttemperatur folgt dem Tag – kühles Tageslicht,
 * goldene Stunde am Abend, Dämmerung, neutrales Mondlicht in der Nacht – und bei automatischer Bühne bevorzugt die Wahl
 * Bühnen, die zur Tageszeit passen (Open Air am Tag, Club und Weltraum in der Nacht). Das Genre bleibt maßgeblich: Es
 * wird nur zwischen verwandten Bühnen gewählt. Rein und deterministisch; Demos und Screenshots nutzen es nicht.
 */
export const LIGHT_KELVIN: Record<DayPhase, number> = { tag: 6500, abend: 2700, daemmerung: 3600, nacht: 4800 };

/** Wie stark die Tageszeit die Lichtfarben färbt (0 = gar nicht, 1 = ganz) */
const DAYTIME_TINT = 0.3;

/** Bühnen, die zur Tageszeit passen (Reihenfolge = Vorliebe) */
export const THEMES_BY_PHASE: Record<DayPhase, readonly ThemeId[]> = {
  tag: ["festival", "strand", "stadion", "jazz", "hinterhof", "zeche"],
  abend: ["strand", "festival", "synthwave", "stadion", "hinterhof", "zeche"],
  // die Fabrikhalle auch hier: Techno bleibt zu jeder Uhrzeit dort (vom Nutzer so gewünscht), tags und abends passt ohnehin keine verwandte Bühne
  daemmerung: ["synthwave", "kathedrale", "jazz", "weltraum", "lagerhalle", "hinterhof", "zeche"],
  nacht: ["club", "weltraum", "lagerhalle", "kathedrale", "hinterhof", "zeche"],
};

/** Farbe einer Lichttemperatur (Näherung nach Tanner Helland, 1000–40000 K) */
export function kelvinToHex(kelvin: number): string {
  const t = Math.min(Math.max(kelvin, 1000), 40000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) =>
    Math.round(Math.min(Math.max(v, 0), 255))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** zwei Farben mischen (w = Anteil von b) */
export function mixHex(a: string, b: string, w: number): string {
  const p = (h: string) => {
    const s = h.replace("#", "");
    const full = s.length === 3 ? [...s].map((ch) => ch + ch).join("") : s.slice(0, 6);
    const n = parseInt(full, 16);
    return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [x, y] = [p(a), p(b)];
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i]! - v) * w)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Lichtfarbe zur Tageszeit getönt (ohne Phase unverändert) */
export const daytimeTint = (color: string, phase: DayPhase | undefined, amount = DAYTIME_TINT) =>
  phase ? mixHex(color, kelvinToHex(LIGHT_KELVIN[phase]), amount) : color;

/**
 * Bühne zur Tageszeit: aus der Bühne des Genres und ihren Verwandten die erste, die zur Tageszeit passt; ohne Treffer
 * bleibt es bei der Genre-Bühne.
 */
export function themeForPhase(genreTheme: ThemeId, related: readonly ThemeId[], phase: DayPhase): ThemeId {
  const fits = THEMES_BY_PHASE[phase];
  if (fits.includes(genreTheme)) return genreTheme;
  return related.find((t) => fits.includes(t)) ?? genreTheme;
}
