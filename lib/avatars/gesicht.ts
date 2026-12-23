/**
 * Gesicht der importierten Figuren: Mund und Augen als Abstand vom Kopfknochen (Einheiten des Modells, y hoch, z vorn).
 * Diese Figuren tragen das Skelett des Spenders samt dessen Gesichtsknochen – die saßen an der Stelle des Spenders, also
 * je nach Größe auf der Stirn oder vor der Brust (Singmund, Brille, Mikrofon). Gemessen an den Gittern je Familie.
 */
export type Gesicht = {
  mund: readonly [y: number, z: number];
  /** Augenabstand (halb), Höhe, Tiefe */
  augen: readonly [x: number, y: number, z: number];
};

const FAMILIEN: ReadonlyArray<readonly [RegExp, Gesicht]> = [
  [/^frau-/, { mund: [0.018, 0.1], augen: [0.036, 0.112, 0.1] }],
  [/^mann-/, { mund: [0.022, 0.108], augen: [0.036, 0.112, 0.11] }],
  [/^figur-/, { mund: [0, 0.168], augen: [0.038, 0.117, 0.166] }],
  [/^held(in)?-/, { mund: [0.042, 0.095], augen: [0.034, 0.12, 0.08] }],
  [/^roboter-rob$/, { mund: [0.09, 0.82], augen: [0.25, 0.45, 0.76] }],
];

/** Gesicht einer importierten Figur; null bei eigenen Figuren (deren Gesichtsknochen stimmen) */
export const gesichtOf = (avatarId: string): Gesicht | null => FAMILIEN.find(([re]) => re.test(avatarId))?.[1] ?? null;
