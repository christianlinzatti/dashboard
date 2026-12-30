/** Qualitätsstufen der Bühne – Pi 4 → niedrig, Pi 5 → mittel, Mini-PC (N100) → hoch. */
export const qualities = ["niedrig", "mittel", "hoch"] as const;
export type Quality = (typeof qualities)[number];

export type QualityPreset = {
  /** Anzahl Moving Heads (Lichtkegel) */
  heads: number;
  /** davon mit echtem Three.js-Spotlight (teuer) – Rest nur sichtbare Kegel */
  realLights: number;
  bloom: boolean;
  /** Hintergrund in Nahaufnahmen unscharf, aus der Menge der Vordergrund (lib/stage/tiefenschaerfe.ts); braucht den Bloom-Durchgang */
  tiefenschaerfe: boolean;
  /** spiegelnder Boden */
  reflector: boolean;
  fog: boolean;
  /** Rauchteilchen am Boden und je Stoß (der Pi 5 auf „mittel“ kommt mit wenigen großen gut aus) */
  rauch: { ground: number; burst: number };
  lasers: number;
  dpr: [number, number];
  /** Anteil der Partikel bei Spezialeffekten (Pyro, Konfetti, Feuerwerk …) */
  particles: number;
  /** Publikum: höchste Zahl an Silhouetten (× Dichte der Bühne) */
  crowd: number;
  /** Live-Bildschirme an der LED-Wand: Bildbreite der zweiten Kamera und jedes wievielte Bild neu gefilmt wird (null = aus) */
  liveScreens: { width: number; every: number } | null;
  /**
   * Höchstzahl Figuren auf der Bühne (Besetzung + Band). Die Besetzung (bis 5, alle Künstler eines Feature-Songs)
   * hat Vorrang; die Band füllt nur auf, was frei bleibt.
   */
  avatars: number;
  /** Band hinter den Tänzern (Schlagzeug, Gitarre, Keyboard …) */
  band: boolean;
  /**
   * Blinder werfen beim Höhepunkt auch echtes Licht von vorn auf die Tänzer. Jedes Licht kostet in jedem beleuchteten
   * Pixel – auch mit Stärke 0 (three rechnet alle Lichter im Shader). Ohne: nur die leuchtenden Lampen.
   */
  blinderLight: boolean;
  /**
   * Fußkontakt der Tänzer halten (Bein-IK, components/stage/feet.ts): Füße gleiten beim Aufsetzen nicht. Gemessen
   * (Chromium ohne GPU, Neonlicht-Demo): ~30 µs je Figur und Bild nur mit Bodenausgleich, ~47 µs mit Halten – bei fünf
   * Figuren gut 0,2 ms je Bild, auch auf dem Pi ein kleiner Bruchteil des Bildbudgets. Deshalb überall an; der
   * Schalter bleibt, falls ein schwächeres Gerät es braucht.
   */
  footLock: boolean;
};

export const PRESETS: Record<Quality, QualityPreset> = {
  niedrig: {
    heads: 2,
    realLights: 0,
    bloom: false,
    tiefenschaerfe: false,
    reflector: false,
    fog: false,
    rauch: { ground: 0, burst: 0 },
    lasers: 4,
    dpr: [1, 1],
    particles: 0.35,
    crowd: 140,
    liveScreens: null,
    avatars: 5,
    band: false,
    blinderLight: false,
    footLock: true,
  },
  mittel: {
    heads: 4,
    realLights: 2,
    bloom: true,
    tiefenschaerfe: false,
    reflector: false,
    fog: true,
    rauch: { ground: 22, burst: 14 },
    lasers: 6,
    dpr: [1, 1.25],
    particles: 0.65,
    crowd: 300,
    liveScreens: { width: 384, every: 3 },
    avatars: 8,
    band: true,
    blinderLight: true,
    footLock: true,
  },
  hoch: {
    heads: 6,
    realLights: 4,
    bloom: true,
    tiefenschaerfe: true,
    reflector: true,
    fog: true,
    rauch: { ground: 36, burst: 24 },
    lasers: 10,
    dpr: [1, 1.5],
    particles: 1,
    crowd: 520,
    liveScreens: { width: 512, every: 2 },
    avatars: 8,
    band: true,
    blinderLight: true,
    footLock: true,
  },
};

export function stepQuality(q: Quality, dir: 1 | -1): Quality {
  const i = qualities.indexOf(q) + dir;
  return qualities[Math.min(Math.max(i, 0), qualities.length - 1)]!;
}

/** Band, wie sie auf die Bühne passt: nur wo die Stufe eine Band vorsieht, und höchstens bis zur Figurenzahl der Stufe */
export function stageBand<B extends { members: readonly unknown[] }>(
  band: B | null,
  castCount: number,
  preset: Pick<QualityPreset, "avatars" | "band">,
): B | null {
  if (!band || !preset.band) return null;
  const slots = preset.avatars - castCount;
  if (slots <= 0) return null;
  return band.members.length <= slots ? band : { ...band, members: band.members.slice(0, slots) };
}
