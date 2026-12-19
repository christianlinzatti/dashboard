import { create } from "zustand";

/**
 * Gäste-Handys im Publikum (KONZEPT Stufe 18): wer über `/fernbedienung` verbunden ist und sein Handylicht einschaltet,
 * steht als eigene Figur mit Handylicht vorn in der Menge, den Namen auf einem kleinen Schild. Schwenkt er das Handy
 * (Bewegungssensor), schwenkt das Licht im Takt; „Jubeln“ lässt die Figur springen; bei mehreren Gästen läuft eine
 * Lichtwelle von Gast zu Gast.
 *
 * Das Handy meldet sich per Befehl (`handylicht`, `jubeln` – lib/song-context/snapshot.ts) – sparsam: beim Ein- und
 * Ausschalten, wenn sich die Schwenk-Stufe ändert und sonst alle `GUEST_HEARTBEAT_MS`. Der Kiosk merkt sich die
 * Gäste hier (nur im Browser, nichts davon geht in den Stand an den Server).
 */

/** höchstens so viele Gäste stehen vorn (mehr passen nicht zwischen Laufsteg und Rand) */
export const GUEST_MAX = 4;
/** Name auf dem Schild: höchstens so viele Zeichen */
export const GUEST_NAME_MAX = 16;
/** das Handy meldet sich bei eingeschaltetem Licht spätestens so oft … */
export const GUEST_HEARTBEAT_MS = 60_000;
/** … ohne Meldung so lange verschwindet der Gast wieder (Seite zu, Akku leer) */
export const GUEST_TTL_MS = 150_000;
/** Schwenken in Stufen (0, 1/3, 2/3, 1): nur ein Stufenwechsel schickt einen Befehl */
export const SWING_STEPS = 3;
/** frühestens so oft schickt das Handy eine neue Schwenk-Stufe */
export const SWING_SEND_MS = 2500;
/** größter Schwenk des Lichts (rad) bei voller Stufe */
export const GUEST_SWAY_MAX = 0.55;
/** Sprung beim Jubeln: so hoch (m), so lange (ms); zweimal hintereinander */
export const GUEST_JUMP_M = 0.35;
export const GUEST_JUMP_MS = 900;
/**
 * Plätze der Gäste (x, z in m; Bühnenmitte = 0, die Menge steht bei +z): abwechselnd links und rechts des Laufstegs.
 * Links ganz vorn; rechts zwei Reihen tiefer – dort steht an der Bühnenkante die Publikumskamera, so dicht davor füllte
 * ein Gast mit Licht und Schild das halbe Bild (Test: mindestens `GUEST_CAM_GAP` Abstand).
 */
export const GUEST_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [-1.7, 5.15],
  [1.5, 6.85],
  [-3.2, 4.4],
  [3.2, 6.45],
];
export const GUEST_CAM_GAP = 3;
/** Lichtwelle: einmal je Takt von Gast zu Gast, so hell wird das Licht dabei (1 = gleich) */
export const GUEST_WAVE_BOOST = 0.9;

export type GuestLight = {
  /** Geräte-ID der Fernbedienung */
  id: string;
  name?: string;
  /** 0..1 – wie stark das Handy geschwenkt wird (Stufe) */
  swing: number;
  /** zuletzt gemeldet (ms, `Date.now()`) */
  at: number;
  /** zuletzt gejubelt (ms, `Date.now()`) */
  cheerAt?: number;
};

/** Name fürs Schild: ohne Steuerzeichen und spitze Klammern, Leerraum zusammengezogen, gekürzt; leer → kein Name */
export function cleanGuestName(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  const clean = name
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, GUEST_NAME_MAX)
    .trim();
  return clean || undefined;
}

/**
 * Muss das Handy sich melden? Beim ersten Mal, wenn sich die Schwenk-Stufe geändert hat (frühestens nach
 * `SWING_SEND_MS`) und sonst alle `GUEST_HEARTBEAT_MS` – sparsam, jeder Befehl kostet einen Lese- und Schreibzugriff.
 */
export function guestUpdateDue(last: { swing: number; at: number } | null, swing: number, now: number): boolean {
  if (!last) return true;
  if (swing !== last.swing && now - last.at >= SWING_SEND_MS) return true;
  return now - last.at >= GUEST_HEARTBEAT_MS;
}

/** Schwenk-Stufe 0..1 (in `SWING_STEPS` Stufen) */
export const swingStep = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * SWING_STEPS) / SWING_STEPS;

/**
 * Wie stark schwenkt das Handy? Aus den Drehraten der letzten Sekunden (°/s, `DeviceMotionEvent.rotationRate`):
 * Effektivwert über alle Achsen – ruhig gehalten ≈ 0, gemächlich geschwenkt ≈ 1/3, wild ≈ 1.
 */
export function swingLevel(rates: ReadonlyArray<readonly [number, number, number]>): number {
  if (!rates.length) return 0;
  let sum = 0;
  for (const [a, b, c] of rates) sum += a * a + b * b + c * c;
  const rms = Math.sqrt(sum / rates.length);
  // bis 25 °/s zittert nur die Hand; ab 245 °/s voll
  return Math.min(1, Math.max(0, (rms - 25) / 220));
}

/** Platz des i-ten Gasts (x, z) */
export function guestSlot(i: number): [number, number] {
  const [x, z] = GUEST_SPOTS[i % GUEST_SPOTS.length]!;
  return [x, z];
}

/** Schwenk des Lichts (rad, + = nach rechts): einmal hin und her je zwei Schläge, Weite aus der Stufe */
export const guestSwayAt = (swing: number, beats: number) => GUEST_SWAY_MAX * swing * Math.sin((Math.PI * beats) / 2);

/** Sprunghöhe (m) seit dem Jubeln: zwei Hüpfer, der zweite kleiner */
export function guestJumpAt(sinceMs: number): number {
  if (!(sinceMs >= 0) || sinceMs >= GUEST_JUMP_MS) return 0;
  const half = GUEST_JUMP_MS / 2;
  const k = sinceMs < half ? 1 : 0.6;
  const u = (sinceMs % half) / half;
  return GUEST_JUMP_M * k * 4 * u * (1 - u);
}

/**
 * Lichtwelle (Faktor ≥ 1): einmal je Takt (vier Schläge) läuft ein heller Puls von Gast zu Gast, jeder einen Schlag
 * später. Nur bei mehreren Gästen; die Reihenfolge geht von links nach rechts (`order` = Rang nach x).
 */
export function guestWaveAt(order: number, n: number, beats: number): number {
  if (n < 2 || !Number.isFinite(beats)) return 1;
  const phase = (((beats - order) % 4) + 4) % 4;
  return 1 + GUEST_WAVE_BOOST * Math.max(0, 1 - phase / 0.75);
}

/** Gäste, die gerade da sind (gemeldet in den letzten `GUEST_TTL_MS`), höchstens `GUEST_MAX`, in Ankunftsreihenfolge */
export function activeGuests(list: readonly GuestLight[], now: number): GuestLight[] {
  return list.filter((g) => now - g.at < GUEST_TTL_MS).slice(0, GUEST_MAX);
}

type GuestStore = {
  guests: GuestLight[];
  /** Licht an (mit Name und Schwenk-Stufe) bzw. aus */
  update: (u: { id: string; on: boolean; name?: string; swing?: number }, now?: number) => void;
  cheer: (id: string, now?: number) => void;
  reset: () => void;
};

export const guestLights = create<GuestStore>((set) => ({
  guests: [],
  update: ({ id, on, name, swing }, now = Date.now()) =>
    set((s) => {
      const alive = s.guests.filter((g) => now - g.at < GUEST_TTL_MS);
      if (!on) return { guests: alive.filter((g) => g.id !== id) };
      const old = alive.find((g) => g.id === id);
      const next: GuestLight = { id, name: cleanGuestName(name), swing: swingStep(swing ?? 0), at: now, cheerAt: old?.cheerAt };
      // bekannte Gäste behalten ihren Platz; neue kommen hinten an (wer keinen Platz mehr hat, wartet)
      return { guests: old ? alive.map((g) => (g.id === id ? next : g)) : [...alive, next] };
    }),
  cheer: (id, now = Date.now()) => set((s) => ({ guests: s.guests.map((g) => (g.id === id ? { ...g, cheerAt: now } : g)) })),
  reset: () => set({ guests: [] }),
}));

/**
 * Gäste zum Ansehen in Demos erzwingen: `?gaeste=Anna,Ben` (ohne Namen: `?gaeste=3`). Schwenken je Gast etwas anders.
 */
export function forcedGuests(search?: string): GuestLight[] {
  const raw = new URLSearchParams(search ?? (typeof location === "undefined" ? "" : location.search)).get("gaeste");
  if (!raw) return [];
  const n = Number(raw);
  const names: Array<string | undefined> =
    Number.isInteger(n) && n > 0 ? Array.from({ length: n }, () => undefined) : raw.split(",");
  return names.slice(0, GUEST_MAX).map((name, i) => ({
    id: `demo${i}`,
    name: cleanGuestName(name),
    swing: swingStep([1, 0.34, 0.67, 0][i] ?? 0),
    at: Number.MAX_SAFE_INTEGER / 2,
  }));
}
