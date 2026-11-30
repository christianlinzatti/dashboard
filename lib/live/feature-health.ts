import { createStore } from "zustand/vanilla";

/**
 * Zustand je Bereich der Oberfläche (Bühne, Lyrics, Infokarte …): Fehler, die seine Fehlergrenze abgefangen hat, und
 * – wo React misst (Entwicklung, Tests, Profiling-Build) – Renderzeiten. Die Messwerte stehen in einem einfachen
 * Objekt (kein Neuzeichnen pro Messung); das Debug-Panel liest sie regelmäßig.
 */
export type FeatureStats = {
  renders: number;
  /** Renderzeit in ms: Summe, Maximum, Anzahl über einem Bild (16 ms) */
  totalMs: number;
  maxMs: number;
  slow: number;
  errors: number;
  lastError?: { message: string; at: number };
};

/** über diesem Wert gilt ein Rendern als langsam (ein Bild bei 60 fps) */
export const SLOW_RENDER_MS = 16;

const stats = new Map<string, FeatureStats>();
const get = (name: string) => {
  let s = stats.get(name);
  if (!s) stats.set(name, (s = { renders: 0, totalMs: 0, maxMs: 0, slow: 0, errors: 0 }));
  return s;
};

export const featureHealth = {
  render(name: string, ms: number) {
    const s = get(name);
    s.renders++;
    s.totalMs += ms;
    if (ms > s.maxMs) s.maxMs = ms;
    if (ms > SLOW_RENDER_MS) s.slow++;
  },
  error(name: string, message: string) {
    const s = get(name);
    s.errors++;
    s.lastError = { message: message.slice(0, 200), at: Date.now() };
    errorsChanged.setState({ n: errorsChanged.getState().n + 1 });
  },
  snapshot(): Record<string, FeatureStats> {
    return Object.fromEntries(
      [...stats].map(([k, v]) => [k, { ...v, totalMs: Math.round(v.totalMs), maxMs: Math.round(v.maxMs) }]),
    );
  },
  reset: () => stats.clear(),
};

/** zählt Fehler (für Anzeigen, die darauf reagieren wollen) */
export const errorsChanged = createStore<{ n: number }>()(() => ({ n: 0 }));
