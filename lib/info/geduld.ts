/** Pausen zwischen den Versuchen: MusicBrainz ist für Rechenzentren oft minutenlang „busy“ */
const PAUSEN_MS = [2000, 4000, 8000, 12_000];
/** danach ist Schluss (die Routen dürfen 60 s laufen) */
export const HOECHSTENS_MS = 45_000;

export type Schlaf = (ms: number) => Promise<void>;
export const schlafen: Schlaf = (ms) => new Promise<void>((r) => setTimeout(r, ms));

/** Wiederholt `f` bei Fehlern mit wachsenden Pausen; wirft den letzten Fehler, wenn nichts mehr hilft oder die Zeit um ist */
export async function mitGeduld<T>(f: () => Promise<T>, signal: AbortSignal, sleep: Schlaf = schlafen): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      if (i >= PAUSEN_MS.length || signal.aborted) throw e;
      await sleep(PAUSEN_MS[i]!);
    }
  }
}
