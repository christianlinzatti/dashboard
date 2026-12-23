/**
 * Neustart nach einem Absturz: Am Bildschirm im Wohnzimmer tippt niemand auf „Neu laden“, darum lädt die Fehlerseite
 * von selbst neu. Stürzt die Seite gleich wieder ab, wartet sie jedes Mal doppelt so lange (höchstens 10 Minuten).
 */
export const NEUSTART_S = 30;
export const NEUSTART_MAX_S = 600;
/** so lange ohne Absturz, dann zählt wieder von vorn */
export const RUHE_MS = 30 * 60_000;

const KEY = "ss_abstuerze";
type Stand = { n: number; at: number };

export function wartezeitS(n: number): number {
  return Math.min(NEUSTART_MAX_S, NEUSTART_S * 2 ** Math.max(0, n - 1));
}

/** Absturz merken; gibt die Wartezeit bis zum Neustart zurück */
export function merkeAbsturz(now = Date.now(), speicher: Pick<Storage, "getItem" | "setItem"> | null = sitzung()): number {
  let alt: Stand | null = null;
  try {
    const s = JSON.parse(speicher?.getItem(KEY) ?? "null") as Partial<Stand> | null;
    if (typeof s?.n === "number" && typeof s.at === "number") alt = { n: s.n, at: s.at };
  } catch {
    /* unlesbar: von vorn */
  }
  const n = alt && now - alt.at < RUHE_MS ? alt.n + 1 : 1;
  try {
    speicher?.setItem(KEY, JSON.stringify({ n, at: now } satisfies Stand));
  } catch {
    /* privater Modus */
  }
  return wartezeitS(n);
}

function sitzung(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}
