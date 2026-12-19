/**
 * Der Raum jubelt mit: nach dem Song hört das Mikrofon in die Stille. Klatschen und Jubeln die Leute im Raum
 * (`Live.roomApplause`, lib/audio/applause.ts), antwortet die Menge der Bühne lauter und länger; hält der Applaus nach
 * ihrer Antwort an, ruft sie „Zugabe!“, und der nächste Song wird zur Zugabe – wie per Alexa oder Fernbedienung.
 *
 * Gemessen wird nur in der Pause: Musik aus, die Lautsprecher ausgeklungen (`RAUM_DELAY_MS`) und keine eigenen
 * Publikumsgeräusche (sonst hörte das Mikrofon die eigene Menge als Applaus). Rein und testbar; das Abspielen steht in
 * `components/live/useRaumJubel.ts`.
 */

/** so lange nach dem Ende der Musik erst zuhören (Nachklang der Lautsprecher klingt ähnlich wie Rauschen) */
export const RAUM_DELAY_MS = 800;
/** so lange nach dem Ende der Musik hört das Mikrofon auf Applaus */
export const RAUM_WINDOW_MS = 30_000;
/** ab diesem Pegel (0..1) zählt es als Applaus */
export const RAUM_HEARD = 0.3;
/** so lange muss der Applaus anhalten, bis die Menge antwortet (eine Runde) */
export const RAUM_ROUND_MS = 1200;
/** so lange darf er zwischendurch absetzen, ohne dass die Runde von vorn beginnt */
export const RAUM_GAP_MS = 600;
/** nach so vielen Runden ruft die Menge „Zugabe!“ (die erste ist ihre Antwort, die zweite der anhaltende Applaus) */
export const RAUM_ENCORE_ROUNDS = 2;
/** … und nur, wenn es so laut war (Spitze der Runde) – leises Klatschen reicht für eine Antwort, nicht für die Zugabe */
export const RAUM_ENCORE_LEVEL = 0.5;
/** Antwort der Menge: Dauer (s) der ersten Runde, jede weitere länger; Lautstärke wächst mit dem gehörten Applaus */
export const RAUM_ANSWER_S = 3;
export const RAUM_ANSWER_GROW = 0.5;
export const RAUM_ANSWER_GAIN = 0.8;

export type RaumState = {
  /** beantwortete Runden in dieser Pause */
  rounds: number;
  /** so lange hält der Applaus der laufenden Runde schon an (ms) */
  heardMs: number;
  /** so lange ist er gerade abgesetzt (ms) */
  gapMs: number;
  /** lautester Pegel der laufenden Runde */
  peak: number;
  /** „Zugabe!“ schon gerufen (je Pause einmal) */
  encore: boolean;
};

export const RAUM_START: RaumState = { rounds: 0, heardMs: 0, gapMs: 0, peak: 0, encore: false };

export type RaumAnswer = { round: number; durationS: number; gain: number };
export type RaumStep = { state: RaumState; answer?: RaumAnswer; encore?: true };

/** Ein Schritt: `level` = gehörter Applaus (0..1), `dtMs` seit dem letzten Schritt (nur während des Zuhörens aufrufen) */
export function raumStep(s: RaumState, level: number, dtMs: number): RaumStep {
  if (level < RAUM_HEARD) {
    const gapMs = s.gapMs + dtMs;
    return { state: gapMs > RAUM_GAP_MS ? { ...s, heardMs: 0, gapMs: 0, peak: 0 } : { ...s, gapMs } };
  }
  const heardMs = s.heardMs + dtMs;
  const peak = Math.max(s.peak, level);
  if (heardMs < RAUM_ROUND_MS) return { state: { ...s, heardMs, gapMs: 0, peak } };
  const round = s.rounds + 1;
  const next: RaumState = { ...s, rounds: round, heardMs: 0, gapMs: 0, peak: 0 };
  const answer: RaumAnswer = {
    round,
    durationS: RAUM_ANSWER_S * (1 + RAUM_ANSWER_GROW * (round - 1)),
    gain: 1 + RAUM_ANSWER_GAIN * peak,
  };
  if (!s.encore && round >= RAUM_ENCORE_ROUNDS && peak >= RAUM_ENCORE_LEVEL)
    return { state: { ...next, encore: true }, answer, encore: true };
  return { state: next, answer };
}

/**
 * Hört das Mikrofon gerade auf Applaus? Nur nach einem ausgespielten Song (`finished`), wenn die Musik seit
 * `stoppedAt` aus ist (kurz gewartet, nicht zu lange her) und die eigenen Publikumsgeräusche verklungen sind
 * (`quietAt`). Alle Zeiten in ms derselben Uhr (`performance.now()`).
 */
export function raumListening(o: {
  micActive: boolean;
  finished: boolean;
  stoppedAt: number | null;
  now: number;
  quietAt: number;
}): boolean {
  if (!o.micActive || !o.finished || o.stoppedAt === null) return false;
  const since = o.now - o.stoppedAt;
  return since >= RAUM_DELAY_MS && since <= RAUM_WINDOW_MS && o.now >= o.quietAt;
}
