import type { Uebergabe } from "./auswahl";
import type { Mood } from "./brief";

/**
 * Spannungsbogen über den Abend: Jeder Song bekommt eine Phase aus dem, was vorher lief – wie bei einem echten
 * Konzert, das sich steigert, durchatmet und mit einer Zugabe endet. Rein und deterministisch (aus der Setlist).
 *
 * - auftakt: erster Song des Abends
 * - steigerung: der normale Lauf
 * - hoehepunkt: der dritte energiegeladene Song in Folge – volles Programm (Konfetti/Feuerwerk schon beim ersten Refrain)
 * - durchatmen: ein ruhiger Song nach mehreren wilden – Feuerzeuge, sanfteres Licht
 * - zugabe: nach einem ausgespielten Höhepunkt oder Lieblingssong ruft das Publikum nach mehr; der nächste Song ist die
 *   Zugabe (Zugabe-Rufe im Übergang, großes Programm). Nie zwei Zugaben hintereinander.
 */
export const eveningPhases = ["auftakt", "steigerung", "hoehepunkt", "durchatmen", "zugabe"] as const;
export type EveningPhase = (typeof eveningPhases)[number];

/** Was der Abend von einem gespielten Song wissen muss */
export type EveningEntry = {
  mood?: Mood;
  liked?: boolean;
  phase?: EveningPhase;
  /** bis (fast) zum Ende gespielt – sonst wurde geskippt und es gibt keine Zugabe */
  finished?: boolean;
  /** jemand hat nach einer Zugabe gerufen („Alexa, Zugabe!“, Fernbedienung) – der nächste Song ist sie */
  encoreAsked?: boolean;
  /** der Song hatte einen Mitsing-Moment (lib/show/singalong.ts) */
  singAlong?: boolean;
  /** ein Lieblingskünstler singt (Favoriten, lib/favorites.ts) */
  favorite?: boolean;
  /** Geräte, die während des Songs per Fernbedienung gejubelt haben (je Gerät einmal, nur im Speicher) */
  cheeredBy?: string[];
  /** Runden Applaus, die das Mikrofon nach dem Song im Raum gehört hat (lib/live/raum-jubel.ts) */
  roomRounds?: number;
  /** Pause nach dem Song, bis der nächste lief (ms) */
  pauseAfterMs?: number;
  /** ging ohne Abgang in den nächsten über (lib/show/dj-set.ts) */
  uebergabe?: Uebergabe;
  /** Tempo (Schläge je Minute, Hinweis aus den Songdaten) – für den Übergang zum nächsten (lib/show/anschluss.ts) */
  bpm?: number;
};

/** Wie viele energiegeladene Songs in Folge zum Höhepunkt führen (der aktuelle mitgezählt) */
const PEAK_STREAK = 3;

export function eveningPhase(before: readonly EveningEntry[], mood: Mood | undefined): EveningPhase {
  const last = before.at(-1);
  if (!last) return "auftakt";
  if (last.encoreAsked && last.phase !== "zugabe") return "zugabe";
  // mitten im DJ-Set ruft niemand nach einer Zugabe
  if (last.finished && !last.uebergabe && last.phase !== "zugabe" && (last.liked || last.phase === "hoehepunkt")) return "zugabe";
  let streak = 0;
  for (let i = before.length - 1; i >= 0 && before[i]!.mood === "energetisch"; i--) streak++;
  // … und das Set läuft in Wellen: erst jeder dritte Song ist wieder ein Höhepunkt
  if (mood === "energetisch" && (last.uebergabe ? (streak + 1) % PEAK_STREAK === 0 : streak + 1 >= PEAK_STREAK))
    return "hoehepunkt";
  if (mood === "ruhig" && streak >= 2) return "durchatmen";
  return "steigerung";
}

/**
 * Abend-Budget für den Countdown mit Blackout vor dem Refrain (KONZEPT Stufe 19, „Show-Momente als Repertoire“): nur
 * beim ersten Song, auf dem Höhepunkt und bei der Zugabe – vorher kam er in jedem Song zweimal
 */
export const countdownPhase = (p: EveningPhase) => p === "auftakt" || p === "hoehepunkt" || p === "zugabe";

/** Mitsing-Moment höchstens jeden dritten Song: so viele Songs davor ohne */
const SINGALONG_GAP = 2;

/**
 * Abend-Budget für den Mitsing-Moment (KONZEPT Stufe 19): nur wenn keiner der letzten SINGALONG_GAP Songs einen hatte –
 * bei der Zugabe immer (gemeinsames Singen zum Schluss)
 */
export function singAlongDue(before: readonly EveningEntry[], phase: EveningPhase): boolean {
  return phase === "zugabe" || !before.slice(-SINGALONG_GAP).some((e) => e.singAlong);
}

/** Großes Programm (Konfetti/Feuerwerk schon beim ersten großen Einsatz) */
export const isBigNight = (p: EveningPhase) => p === "hoehepunkt" || p === "zugabe";
