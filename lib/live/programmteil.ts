/**
 * Nachgeladene Programmteile (3D-Bühne, Soundcheck): Nach einer Veröffentlichung gibt es die Dateien der alten Fassung
 * nicht mehr auf dem Server. `React.lazy` und `next/dynamic` merken sich einen Fehlschlag für immer – die Bühne bliebe
 * bis zum Neuladen schwarz, auch wenn nur kurz das WLAN weg war. Hier zählt nur der Erfolg; ein Fehler wird neu versucht.
 */
export type Programmteil<T> = {
  /** schon geladen? */
  jetzt: () => T | null;
  laden: () => Promise<T>;
};

export function programmteil<T>(hole: () => Promise<T>): Programmteil<T> {
  let fertig: T | null = null;
  let laeuft: Promise<T> | null = null;
  return {
    jetzt: () => fertig,
    laden: () =>
      (laeuft ??= hole().then(
        (t) => (fertig = t),
        (e: unknown) => {
          laeuft = null;
          throw e;
        },
      )),
  };
}

const WARTEN_MS = [2_000, 5_000, 15_000, 30_000];
/** Pause nach dem `n`-ten Fehlschlag (ab 1) */
export const warteMs = (n: number) => WARTEN_MS[Math.min(n, WARTEN_MS.length) - 1]!;

/** Lädt, bis es klappt; `fehlschlag` bekommt die Zahl der Fehlschläge. Gibt eine Funktion zum Abbrechen zurück. */
export function ladeBisEsKlappt<T>(
  teil: Programmteil<T>,
  fertig: (t: T) => void,
  fehlschlag: (n: number, fehler: unknown) => void = () => undefined,
): () => void {
  let aus = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const versuch = (n: number) => {
    teil.laden().then(
      (t) => {
        if (!aus) fertig(t);
      },
      (e: unknown) => {
        if (aus) return;
        fehlschlag(n, e);
        timer = setTimeout(() => versuch(n + 1), warteMs(n));
      },
    );
  };
  versuch(1);
  return () => {
    aus = true;
    clearTimeout(timer);
  };
}
