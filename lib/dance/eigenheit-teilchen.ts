import { EIGEN_BEATS, type Eigenheit } from "./eigenheiten";

/**
 * Teilchen der Eigenheiten: reine Rechnung aus Schlag und Nummer (gleiche Songzeit → gleiches Bild), im Raum der Figur –
 * Füße im Ursprung, Blick nach +z, `h` = Größe der Figur (m). Farben 0..1; bei `leuchtet` addiert sich das Licht.
 */
export type Form = "punkt" | "stern" | "herz" | "note" | "flocke" | "fledermaus" | "wolke" | "muenze" | "platte";
type Teilchen = { x: number; y: number; z: number; r: number; g: number; b: number; a: number };

export type Schwarm = {
  form: Form;
  zahl: number;
  /** Durchmesser (m) */
  groesse: number;
  leuchtet: boolean;
  /** Teilchen i zum Schlag b nach `out` schreiben (Deckkraft 0 = unsichtbar) */
  bei: (i: number, b: number, h: number, out: Teilchen) => void;
};

const klemm = (v: number) => Math.max(0, Math.min(1, v));
/** fester Zufall 0..1 je Teilchen und Zweck */
const zufall = (i: number, k: number) => {
  const s = Math.sin(i * 12.9898 + k * 78.233 + 1.7) * 43758.5453;
  return s - Math.floor(s);
};
/** weich ein- und ausblenden über das Leben 0..1 */
const leben = (u: number) => (u <= 0 || u >= 1 ? 0 : klemm(u / 0.12) * klemm((1 - u) / 0.35));

const setze = (o: Teilchen, x: number, y: number, z: number, [r, g, b]: readonly [number, number, number], a: number) =>
  Object.assign(o, { x, y, z, r, g, b, a });

type Farbe = readonly [number, number, number];
const REGENBOGEN: readonly Farbe[] = [
  [1, 0.12, 0.15],
  [1, 0.45, 0.05],
  [1, 0.9, 0.1],
  [0.15, 0.9, 0.25],
  [0.1, 0.7, 1],
  [0.25, 0.25, 1],
  [0.75, 0.2, 1],
];
const BUNT: readonly Farbe[] = [
  [1, 0.82, 0.25],
  [1, 0.35, 0.75],
  [0.35, 0.85, 1],
  [0.6, 1, 0.5],
];
const wahl = (f: readonly Farbe[], i: number) => f[Math.floor(zufall(i, 9) * f.length)]!;

/** Wurf: ab `start` mit Tempo (m je Schlag) hinaus, Schwerkraft zieht zurück; `dauer` Schläge */
function wurf(o: Teilchen, b: number, start: number, dauer: number, ort: Farbe, tempo: Farbe, fall: number, farbe: Farbe) {
  const a = b - start;
  const licht = Math.min(1, leben(a / dauer) * 1.6);
  setze(o, ort[0] + tempo[0] * a, Math.max(0.03, ort[1] + tempo[1] * a - fall * a * a), ort[2] + tempo[2] * a, farbe, licht);
}

/** wohin der Drache das Feuer schwenkt (−1..1) und wie weit (Bogenmaß, + = links von ihm) */
export const feuerSchwenk = (b: number) => Math.sin((b - 2) * 1.35);
export const SCHWENK = 0.55;

const JE_BAND = 34;
const RINGE = 3;
const JE_RING = 36;
const MOND = 150;
/** Krater im Mond: Mitte und Radius (m) */
const KRATER = [
  [-0.12, 0.1, 0.09],
  [0.13, -0.05, 0.11],
  [-0.06, -0.18, 0.07],
] as const;
const STUFEN = 13;
const JE_STUFE = 16;

export const SCHWAERME: Record<Eigenheit, Schwarm> = {
  // Bogen aus sieben Farben: wächst von links nach rechts über die Figur und zerfällt am Ende
  regenbogen: {
    form: "punkt",
    zahl: REGENBOGEN.length * JE_BAND,
    groesse: 0.13,
    leuchtet: true,
    bei(i, b, h, o) {
      const band = Math.floor(i / JE_BAND);
      const s = ((i % JE_BAND) + 0.5) / JE_BAND;
      const weg = Math.PI * s;
      const radius = h * 0.86 - band * 0.055;
      const zerfall = klemm((b - 5.6) / 2.4) ** 2;
      const an = klemm((b - 0.8 - 2.2 * s) / 0.25) * (1 - zerfall);
      setze(
        o,
        -Math.cos(weg) * radius + (zufall(i, 1) - 0.5) * zerfall,
        Math.max(0.03, h * 0.5 + Math.sin(weg) * radius - 0.9 * zerfall * (0.4 + zufall(i, 2))),
        -0.3 + (zufall(i, 3) - 0.5) * zerfall,
        REGENBOGEN[band]!,
        an * 0.75,
      );
    },
  },
  // Schallwellen aus dem Maul: Ringe, die größer werden und auf das Publikum zulaufen
  bruellen: {
    form: "punkt",
    zahl: RINGE * JE_RING,
    groesse: 0.09,
    leuchtet: true,
    bei(i, b, h, o) {
      const u = (b - 2 - Math.floor(i / JE_RING) * 0.8) / 2;
      const w = (2 * Math.PI * (i % JE_RING)) / JE_RING;
      const radius = 0.12 + 0.75 * u;
      setze(o, Math.cos(w) * radius, h * 0.8 + Math.sin(w) * radius, 0.35 + 1.1 * u, [1, 0.65, 0.25], leben(u));
    },
  },
  // Funken sprühen in drei Schüben aus Kopf und Schultern
  kurzschluss: {
    form: "punkt",
    zahl: 120,
    groesse: 0.1,
    leuchtet: true,
    bei(i, b, h, o) {
      const schub = i % 3;
      const seite = schub === 1 ? 0.24 : schub === 2 ? -0.24 : 0;
      const [w, v] = [2 * Math.PI * zufall(i, 1), 0.25 + 0.5 * zufall(i, 2)];
      const farbe: Farbe = zufall(i, 3) < 0.35 ? [0.5, 0.8, 1] : [1, 0.85, 0.45];
      wurf(
        o,
        b,
        1 + schub * 1.7 + 0.8 * zufall(i, 4),
        1.8,
        [seite, h * (schub ? 0.78 : 0.95), 0.08],
        [Math.cos(w) * v, 0.45 + 0.4 * zufall(i, 5), Math.sin(w) * v],
        0.42,
        farbe,
      );
    },
  },
  // aus dem Umhang flattern Fledermäuse in einer Spirale nach oben
  fledermaeuse: {
    form: "fledermaus",
    zahl: 18,
    groesse: 0.3,
    leuchtet: false,
    bei(i, b, h, o) {
      const a = b - 2.8 - 0.6 * zufall(i, 1);
      const u = a / 4.4;
      const w = 2 * Math.PI * zufall(i, 2) + a * (0.7 + 0.5 * zufall(i, 3));
      const radius = 0.2 + 0.32 * Math.max(0, a);
      const flattern = 0.05 * Math.sin(a * 9 + i);
      setze(o, Math.cos(w) * radius, h * 0.6 + 0.3 * a + flattern, Math.sin(w) * radius * 0.7, [0.62, 0.42, 0.95], leben(u));
    },
  },
  // zwei Bänder aus Sternen winden sich von den Füßen um die Figur nach oben
  zauber: {
    form: "stern",
    zahl: 84,
    groesse: 0.13,
    leuchtet: true,
    bei(i, b, h, o) {
      const s = Math.floor(i / 2) / 42;
      const a = b - 0.6 - 3.4 * s;
      const w = 5 * s * Math.PI + (i % 2) * Math.PI + b * 0.9;
      const radius = 0.62 + 0.25 * klemm((b - 5.5) / 2);
      const funkeln = 0.65 + 0.35 * Math.sin(b * 7 + i * 2.4);
      setze(o, Math.cos(w) * radius, h * 1.2 * s + 0.06, Math.sin(w) * radius, wahl(BUNT, i), leben(a / 4.2) * funkeln);
    },
  },
  // Knall auf Schlag 2: dichter Rauch hüllt die Figur ein, auf Schlag 5 steht sie wieder da
  rauchbombe: {
    form: "wolke",
    zahl: 64,
    groesse: 0.85,
    leuchtet: false,
    bei(i, b, h, o) {
      const a = b - 1.7 - 0.25 * zufall(i, 1);
      const auf = 1 - Math.exp(-2.6 * Math.max(0, a));
      const w = 2 * Math.PI * zufall(i, 2);
      const radius = (0.12 + 0.45 * zufall(i, 3)) * auf + 0.05 * Math.max(0, a);
      const hell = 0.42 + 0.25 * zufall(i, 4);
      setze(
        o,
        Math.cos(w) * radius,
        0.15 + h * 0.95 * zufall(i, 5) * auf + 0.05 * Math.max(0, a),
        Math.sin(w) * radius * 0.7 + 0.15,
        [hell, hell * 0.92, hell * 1.12],
        0.62 * klemm(a / 0.2) * klemm((6 - b) / 2),
      );
    },
  },
  // beide Hände werfen Schnee hoch, er rieselt um die Figur herunter
  schneesturm: {
    form: "flocke",
    zahl: 130,
    groesse: 0.085,
    leuchtet: false,
    bei(i, b, h, o) {
      const [w, v] = [2 * Math.PI * zufall(i, 1), 0.08 + 0.3 * zufall(i, 2)];
      const start = 1.6 + 1.4 * zufall(i, 3);
      const a = Math.max(0, b - start);
      const steigt = 0.75 * (1 - Math.exp(-1.6 * a)) * (0.5 + zufall(i, 4));
      const treibt = 0.06 * Math.sin(b * 2.2 + i);
      setze(
        o,
        (i % 2 ? 0.35 : -0.35) + Math.cos(w) * v * a + treibt,
        Math.max(0.03, h * 1.02 + steigt - 0.24 * a),
        0.2 + Math.sin(w) * v * a,
        [0.92, 0.97, 1],
        leben((b - start) / 4.8),
      );
    },
  },
  // Stichflamme aus dem Kopf
  feuer: {
    form: "punkt",
    zahl: 110,
    groesse: 0.2,
    leuchtet: true,
    bei(i, b, h, o) {
      // jedes Teilchen steigt immer wieder neu auf
      const lauf = b * 1.5 + zufall(i, 1);
      const u = lauf - Math.floor(lauf);
      const w = 2 * Math.PI * zufall(i, 2);
      const breit = 0.15 * (1 - u) + 0.03;
      const kraft = klemm((b - 1.2) / 0.6) * klemm((7.4 - b) / 1);
      setze(
        o,
        Math.cos(w) * breit + 0.05 * Math.sin(b * 5 + 6 * u),
        h * 0.94 + 0.95 * u * (0.55 + 0.45 * zufall(i, 3)) * kraft,
        Math.sin(w) * breit,
        [1, 0.62 - 0.5 * u, 0.12 * (1 - u)],
        0.55 * kraft * (1 - u) * klemm(u / 0.08),
      );
    },
  },
  // Knochenstaub am Hals, während der Kopf seine Runde dreht
  kopflos: {
    form: "stern",
    zahl: 28,
    groesse: 0.12,
    leuchtet: true,
    bei(i, b, h, o) {
      const w = (2 * Math.PI * i) / 28 + b * 0.8;
      const u = (b - 1.6) / 5;
      setze(o, Math.cos(w) * 0.34, h * 0.8 + 0.05 * Math.sin(b * 3 + i), Math.sin(w) * 0.34, [0.75, 0.95, 0.8], 0.8 * leben(u));
    },
  },
  // unter den Füßen ein leuchtender Ring, Lichtpunkte steigen auf
  schweben: {
    form: "punkt",
    zahl: 90,
    groesse: 0.075,
    leuchtet: true,
    bei(i, b, h, o) {
      const an = klemm((b - 0.6) / 1) * klemm((7.6 - b) / 1);
      if (i < 40) {
        const w = (2 * Math.PI * i) / 40 + b * 0.5;
        setze(o, Math.cos(w) * 0.48, 0.02, Math.sin(w) * 0.48, [0.35, 1, 0.75], 0.9 * an);
        return;
      }
      const lauf = b * 0.3 + zufall(i, 1);
      const u = lauf - Math.floor(lauf);
      const w = 2 * Math.PI * zufall(i, 2);
      const radius = 0.3 + 0.35 * zufall(i, 3);
      setze(o, Math.cos(w) * radius, h * 1.1 * u, Math.sin(w) * radius, [0.55, 0.9, 1], an * leben(u));
    },
  },
  // goldener Glitzer fällt wie ein Vorhang um die Figur
  glitzer: {
    form: "stern",
    zahl: 140,
    groesse: 0.085,
    leuchtet: true,
    bei(i, b, h, o) {
      const start = 0.8 + 3.6 * zufall(i, 1);
      const a = b - start;
      const w = 2 * Math.PI * zufall(i, 2);
      const radius = 0.25 + 0.6 * zufall(i, 3);
      const funkeln = 0.4 + 0.6 * Math.abs(Math.sin(b * 6 + i * 1.9));
      const farbe: Farbe = zufall(i, 4) < 0.7 ? [1, 0.8, 0.3] : [1, 0.95, 0.9];
      setze(o, Math.cos(w) * radius, Math.max(0.03, h * 1.45 - 0.62 * a), Math.sin(w) * radius, farbe, leben(a / 3.6) * funkeln);
    },
  },
  // Herzen steigen aus den Händen auf
  herzen: {
    form: "herz",
    zahl: 26,
    groesse: 0.21,
    leuchtet: false,
    bei(i, b, h, o) {
      const a = b - 1.4 - 3.6 * (i / 26);
      const farbe: Farbe = zufall(i, 4) < 0.5 ? [1, 0.25, 0.5] : [1, 0.5, 0.75];
      const x = (zufall(i, 1) - 0.5) * (0.4 + 0.45 * Math.max(0, a)) + 0.07 * Math.sin(a * 2.4 + i);
      setze(o, x, h * 0.6 + 0.4 * a, 0.4 + 0.2 * zufall(i, 2), farbe, leben(a / 3));
    },
  },
  // Noten kreisen in einem Wirbel um die Figur
  noten: {
    form: "note",
    zahl: 26,
    groesse: 0.22,
    leuchtet: false,
    bei(i, b, h, o) {
      const a = b - 0.8 - 3 * (i / 26);
      const w = 2.4 * i + a * 1.3;
      const radius = 0.55 + 0.12 * Math.max(0, a);
      setze(
        o,
        Math.cos(w) * radius,
        h * (0.35 + 0.5 * zufall(i, 1)) + 0.2 * a,
        Math.sin(w) * radius,
        wahl(BUNT, i),
        leben(a / 4.2),
      );
    },
  },
  // Goldmünzen: hochgeworfen, sie prasseln rundherum auf die Bühne
  muenzen: {
    form: "muenze",
    zahl: 64,
    groesse: 0.1,
    leuchtet: false,
    bei(i, b, h, o) {
      const [w, v] = [2 * Math.PI * zufall(i, 1), 0.08 + 0.26 * zufall(i, 2)];
      const hell = 0.75 + 0.25 * Math.sin(b * 11 + i * 3);
      wurf(
        o,
        b,
        1.8 + 1.2 * zufall(i, 3),
        4.2,
        [i % 2 ? 0.3 : -0.3, h * 0.95, 0.25],
        [Math.cos(w) * v, 0.75 + 0.35 * zufall(i, 4), Math.sin(w) * v],
        0.3,
        [hell, 0.55 * hell, 0.07 * hell],
      );
    },
  },
  // Feuerstrahl aus dem Maul: wird nach vorn breiter, kühlt von Weißgelb nach Rot ab und schwenkt über die Menge
  feuerspeien: {
    form: "punkt",
    zahl: 190,
    groesse: 0.3,
    leuchtet: true,
    bei(i, b, h, o) {
      const lauf = b * 1.1 + zufall(i, 1);
      const u = lauf - Math.floor(lauf);
      // die Richtung gilt vom Augenblick an, in dem das Teilchen das Maul verlässt
      const ab = b - u / 1.1;
      const w = SCHWENK * feuerSchwenk(ab);
      const [quer, auf] = [(zufall(i, 2) - 0.5) * 0.75 * u, (zufall(i, 3) - 0.5) * 0.6 * u];
      const weit = 0.34 + 1.75 * u;
      const an = klemm((ab - 1.9) / 0.35) * klemm((6.3 - ab) / 0.5);
      setze(
        o,
        Math.sin(w) * weit + Math.cos(w) * quer,
        h * 0.8 + 0.3 * u + auf,
        Math.cos(w) * weit - Math.sin(w) * quer,
        [1, 0.75 - 0.6 * u, 0.3 * (1 - u) ** 2],
        0.5 * an * klemm(u / 0.06) * (1 - u) ** 0.7,
      );
    },
  },
  // Schallplatten steigen aus den Fangarmen und kreisen in zwei gegenläufigen Ringen
  scratchen: {
    form: "platte",
    zahl: 20,
    groesse: 0.36,
    leuchtet: false,
    bei(i, b, h, o) {
      const [oben, nr] = [i % 2, Math.floor(i / 2)];
      const a = b - 0.8 - 0.12 * nr;
      const auf = 1 - Math.exp(-1.1 * Math.max(0, a));
      const ruck = 0.12 * Math.sin(2 * Math.PI * b);
      const w = (2 * Math.PI * nr) / 10 + (oben ? -1 : 1) * (0.55 * b + ruck);
      const radius = 0.3 + (oben ? 0.55 : 0.75) * auf;
      const hoehe = oben ? 1.02 : 0.42;
      setze(
        o,
        Math.cos(w) * radius,
        h * (0.5 + (hoehe - 0.5) * auf) + 0.05 * Math.sin(Math.PI * b + nr),
        Math.sin(w) * radius,
        wahl(BUNT, i),
        klemm(a / 0.4) * klemm((7.8 - b) / 0.9),
      );
    },
  },
  // ein Hologramm-Mond geht auf, das Geheul läuft in Ringen zu ihm hinauf
  mondgeheul: {
    form: "punkt",
    zahl: MOND + 4 * JE_RING,
    groesse: 0.1,
    leuchtet: true,
    bei(i, b, h, o) {
      const [mx, my, mz] = [0.78, h * 1.12, -0.25];
      if (i < MOND) {
        // gleichmäßig auf der Scheibe verteilt, drei Krater bleiben dunkel
        const r = 0.36 * Math.sqrt((i + 0.5) / MOND);
        const w = i * 2.39996;
        const [x, y] = [Math.cos(w) * r, Math.sin(w) * r];
        const krater = KRATER.some(([kx, ky, kr]) => Math.hypot(x - kx, y - ky) < kr);
        const auf = klemm((b - 0.4) / 1.4);
        const flimmern = 0.88 + 0.12 * Math.sin(b * 9 + y * 40);
        const an = auf * klemm((7.8 - b) / 1) * flimmern;
        setze(o, mx + x, my + y - 0.3 * (1 - auf) ** 2, mz, [0.55, 0.85, 1], (krater ? 0.12 : 0.66) * an);
        return;
      }
      const k = i - MOND;
      const u = (b - 2 - Math.floor(k / JE_RING) * 0.9) / 2.2;
      const w = (2 * Math.PI * (k % JE_RING)) / JE_RING;
      const radius = 0.06 + 0.24 * Math.max(0, u);
      // Ring steht quer zum Weg von der Schnauze zum Mond
      const [vx, vy] = [0.12, h * 0.95];
      const [dx, dy] = [mx - vx, my - vy];
      const l = Math.hypot(dx, dy);
      const s = Math.max(0, Math.min(1, u)) * 0.75;
      setze(
        o,
        vx + dx * s - (dy / l) * Math.cos(w) * radius,
        vy + dy * s + (dx / l) * Math.cos(w) * radius,
        0.25 + (mz - 0.25) * s + Math.sin(w) * radius,
        [1, 0.75, 0.3],
        leben(u),
      );
    },
  },
  // goldener Sand wirbelt auf und setzt sich hinter der Figur zur Pyramide zusammen
  pyramide: {
    form: "punkt",
    zahl: STUFEN * JE_STUFE + 24,
    groesse: 0.085,
    leuchtet: true,
    bei(i, b, h, o) {
      const hoch = h * 1.2;
      const zerfall = klemm((b - 6) / 2) ** 2;
      if (i >= STUFEN * JE_STUFE) {
        // Strahlen um die Spitze
        const k = i - STUFEN * JE_STUFE;
        const w = (2 * Math.PI * (k % 8)) / 8 + 0.25 * b;
        const r = 0.1 + 0.07 * Math.floor(k / 8);
        const an = klemm((b - 3.6) / 0.6) * klemm((7 - b) / 0.9);
        setze(o, Math.cos(w) * r, hoch + 0.04 + Math.sin(w) * r, -0.55, [0.4, 1, 0.9], an);
        return;
      }
      const stufe = Math.floor(i / JE_STUFE);
      const s = (stufe + 0.5) / STUFEN;
      // jede zweite Reihe versetzt, wie gemauert
      const q = ((i % JE_STUFE) + (stufe % 2 ? 0.25 : 0.75)) / JE_STUFE;
      const [zx, zy] = [(2 * q - 1) * 1.3 * (1 - s), hoch * s];
      const da = klemm((b - 0.7 - 2.4 * s - 0.3 * zufall(i, 1)) / 1.1);
      const sitzt = da * da * (3 - 2 * da);
      const w = 2 * Math.PI * zufall(i, 2) + 1.1 * b;
      const radius = 0.7 + 0.5 * zufall(i, 3);
      const funkeln = 0.7 + 0.3 * Math.sin(b * 5 + i * 1.7);
      setze(
        o,
        Math.cos(w) * radius + (zx - Math.cos(w) * radius) * sitzt + 0.5 * (zufall(i, 4) - 0.5) * zerfall,
        Math.max(0.03, 0.05 + 0.25 * zufall(i, 5) + (zy - 0.05 - 0.25 * zufall(i, 5)) * sitzt - 0.8 * zerfall * zufall(i, 6)),
        Math.sin(w) * radius + (-0.55 - Math.sin(w) * radius) * sitzt,
        [1, 0.72, 0.22],
        klemm(b / 0.9 - 0.2) * (1 - zerfall) * (0.35 + 0.5 * sitzt) * funkeln,
      );
    },
  },
};

/** Rauchbombe: solange der Rauch am dichtesten ist, ist die Figur verschwunden */
export const verschwunden = (art: Eigenheit, b: number) => art === "rauchbombe" && b > 2.4 && b < 4.4 && b < EIGEN_BEATS;
