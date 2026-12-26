/**
 * Wo Trommeln und Becken stehen und wo die Stöcke sie treffen.
 */

/**
 * Schlagzeug-Aufbau im Raum des Schlagzeugers (m; er sitzt im Ursprung und schaut nach +z). Geteilt mit dem Kit in
 * components/stage/Band.tsx, damit die Stöcke genau die Felle treffen: Mitte und Radius jedes Fells, Höhe der
 * Schlagfläche.
 */
export const KIT = {
  // Snare links neben Tom 1 (nicht dahinter), damit man sie – und die Besen-Spur – von vorn sieht
  snare: { x: -0.44, y: 0.62, z: 0.5, r: 0.17, h: 0.12 },
  tom1: { x: -0.12, y: 0.82, z: 0.6, r: 0.13, h: 0.14 },
  tom2: { x: 0.14, y: 0.82, z: 0.6, r: 0.14, h: 0.15 },
  floor: { x: 0.42, y: 0.42, z: 0.35, r: 0.2, h: 0.36 },
  crash: { x: -0.55, y: 1.0, z: 0.62, r: 0.24, h: 0 },
  ride: { x: 0.6, y: 1.05, z: 0.72, r: 0.24, h: 0 },
  // Hi-Hat über dem linken Fuß des Schlagzeugers (+x), der ihr Pedal tritt
  hihat: { x: 0.8, y: 0.84, z: 0.28, r: 0.16, h: 0 },
} as const;

export type KitPiece = keyof typeof KIT;

/** Höhe des Band-Podests: die Band schaut über die Schultern der Tänzer */
export const RISER = 0.42;

/**
 * Crash, Ride und Snare-Fell in Weltkoordinaten für ein Schlagzeug am Bodenplatz `pos` (Ziele der Schnitte im
 * Schlagzeug-Solo)
 */
export function drumCymbals([x, z]: readonly [number, number]): {
  crash: [number, number, number];
  ride: [number, number, number];
  snare: [number, number, number];
} {
  const at = (k: "crash" | "ride" | "snare"): [number, number, number] => [
    x + KIT[k].x,
    RISER + KIT[k].y + KIT[k].h / 2,
    z + KIT[k].z,
  ];
  return { crash: at("crash"), ride: at("ride"), snare: at("snare") };
}

/** Schlagpunkt: etwas zum Schlagzeuger hin versetzt (Becken: am Rand), auf der Oberfläche */
export function strikePoint(piece: KitPiece): [number, number, number] {
  const k = KIT[piece];
  const toward = k.h === 0 ? 0.75 : 0.3;
  return [k.x * (1 - (k.h === 0 ? 0.25 : 0)), k.y + k.h / 2, k.z - k.r * toward];
}
