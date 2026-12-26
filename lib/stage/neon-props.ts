import { KIT } from "@/lib/stage/musiker/schlagzeug-teile";

/**
 * Neon-Umrisse der Instrumente im Leuchtanzug-Moment (lib/stage/leuchtanzug.ts): Linienzüge im eigenen Raum des
 * Instruments (Maße wie in components/stage/Band.tsx). `NeonSuits` projiziert sie wie die Knochen der Figuren und
 * zeichnet sie in der Farbe des Musikers.
 */
export type Vec3 = readonly [number, number, number];
export type NeonShape = { pts: readonly Vec3[]; closed?: boolean };

const RING_STEPS = 20;

/** waagerechter Kreis (Fell, Becken, Plattenteller) */
export function neonRing(cx: number, y: number, cz: number, r: number): NeonShape {
  const pts: Vec3[] = [];
  for (let i = 0; i < RING_STEPS; i++) {
    const a = (i / RING_STEPS) * Math.PI * 2;
    pts.push([cx + Math.sin(a) * r, y, cz + Math.cos(a) * r]);
  }
  return { pts, closed: true };
}

/** senkrechter Kreis zum Publikum (Fell der Bassdrum) */
function neonDisc(cx: number, cy: number, z: number, r: number): NeonShape {
  const pts: Vec3[] = [];
  for (let i = 0; i < RING_STEPS; i++) {
    const a = (i / RING_STEPS) * Math.PI * 2;
    pts.push([cx + Math.sin(a) * r, cy + Math.cos(a) * r, z]);
  }
  return { pts, closed: true };
}

/** Rechteck in der Ebene x/y (Vorderseite) */
function frontRect(cx: number, cy: number, z: number, w: number, h: number): NeonShape {
  const [x0, x1, y0, y1] = [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2];
  return {
    pts: [
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
    ],
    closed: true,
  };
}

/** Rechteck in der Ebene x/z (Oberseite) */
function topRect(cx: number, y: number, cz: number, w: number, d: number): NeonShape {
  const [x0, x1, z0, z1] = [cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2];
  return {
    pts: [
      [x0, y, z0],
      [x1, y, z0],
      [x1, y, z1],
      [x0, y, z1],
    ],
    closed: true,
  };
}

/** Schlagzeug: Ober- und Unterkante jeder Trommel, die Becken, das Fell der Bassdrum */
export const NEON_KIT: readonly NeonShape[] = [
  ...(["snare", "tom1", "tom2", "floor"] as const).flatMap((k) => {
    const d = KIT[k];
    return [neonRing(d.x, d.y + d.h / 2, d.z, d.r), neonRing(d.x, d.y - d.h / 2, d.z, d.r)];
  }),
  ...(["crash", "ride", "hihat"] as const).map((k) => neonRing(KIT[k].x, KIT[k].y, KIT[k].z, KIT[k].r)),
  // Bassdrum (Band.tsx: Mitte [0, 0.3, 0.62], Radius 0.3, Tiefe 0.36): Fell vorn und hinten
  neonDisc(0, 0.3, 0.62 + 0.18, 0.3),
  neonDisc(0, 0.3, 0.62 - 0.18, 0.3),
];

/** Gitarre bzw. Bass (Raum von <Guitar>): Korpus, Hals, Kopf */
export function neonGuitar(bass: boolean): NeonShape[] {
  const neck = bass ? 0.7 : 0.55;
  return [
    frontRect(0, 0, 0.03, bass ? 0.38 : 0.36, bass ? 0.46 : 0.42),
    {
      pts: [
        [0, 0.2, 0.03],
        [0, 0.2 + neck, 0.03],
      ],
    },
    frontRect(0, 0.26 + neck, 0.03, 0.09, 0.12),
  ];
}

/** Keyboard (Raum der Keyboard-Gruppe): Gehäuse oben und die Tastatur-Kante zum Publikum */
export const NEON_KEYS: readonly NeonShape[] = [
  topRect(0, 0.945, 0, 1.25, 0.36),
  {
    pts: [
      [-0.6, 0.91, 0.181],
      [0.6, 0.91, 0.181],
    ],
  },
];

/** DJ-Pult (Raum der Pult-Gruppe): Front und Oberkante des Pults, zwei Plattenteller */
export const NEON_DJ: readonly NeonShape[] = [
  frontRect(0, 0.52, 0.31, 1.7, 1.04),
  topRect(0, 1.04, 0, 1.7, 0.62),
  neonRing(-0.5, 1.08, 0, 0.2),
  neonRing(0.5, 1.08, 0, 0.2),
];
