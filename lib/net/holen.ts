/**
 * Abfragen aus dem Browser mit Frist. Ohne Frist wartet `fetch` nach einem WLAN-Abriss beliebig lange auf eine Antwort,
 * die nie kommt – eine Abfrageschleife, die auf das Ergebnis der letzten wartet, bleibt dann für immer stehen (der
 * Bildschirm zeigte bis zum Neuladen den alten Song). Alle Abfragen in `components/` laufen darum über `holen`
 * (`tests/unit/holen.test.ts` prüft das).
 */

/** Standard-Frist: etwas länger als die längste Laufzeit einer Route auf dem Server (`maxDuration = 60`) */
export const FRIST_MS = 70_000;
/**
 * Frist für schnelle Abfragen in einer Schleife (laufender Song, Befehle). Länger als der Server im schlimmsten Fall
 * braucht (Spotify-Token erneuern und abfragen, je höchstens 10 s): bräche der Browser vorher ab, ginge das Cookie mit
 * dem erneuerten Token verloren – und damit die Anmeldung.
 */
export const FRIST_SCHLEIFE_MS = 30_000;

const zeitUm = () => new DOMException("Keine Antwort innerhalb der Frist", "TimeoutError");

/** Signal, das nach `ms` abbricht („TimeoutError“) oder wenn der Aufrufer abbricht – was zuerst kommt */
export function mitFrist(signal?: AbortSignal | null, ms = FRIST_MS): AbortSignal {
  // von Hand statt AbortSignal.any/timeout: Handys der Gäste können ältere Browser haben
  const ctrl = new AbortController();
  if (signal?.aborted) {
    ctrl.abort(signal.reason);
    return ctrl.signal;
  }
  const timer = setTimeout(() => ctrl.abort(zeitUm()), ms);
  signal?.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      ctrl.abort(signal.reason);
    },
    { once: true },
  );
  return ctrl.signal;
}

/** `fetch` mit Frist (sonst gleich); die Frist gilt auch für das Lesen der Antwort */
export function holen(url: RequestInfo | URL, init: RequestInit & { fristMs?: number } = {}): Promise<Response> {
  const { fristMs, ...rest } = init;
  return fetch(url, { ...rest, signal: mitFrist(rest.signal, fristMs) });
}
