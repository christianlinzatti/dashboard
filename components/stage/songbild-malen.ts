import { rng } from "@/lib/dance/rng";
import type { Songbild } from "@/lib/stage/songbild";

/**
 * Zeichnet die Teile eines Wandbilds (lib/stage/songbild.ts) als Masken; Farben, Himmel, Wasser und Bewegung macht der Shader
 * (SongbildWall.tsx). Landschaft: Rot = ferne Umrisse, Grün = nahe Umrisse, Blau = Lichter. Zeichen: Rot = Umriss, Blau = Licht.
 */
const B = 1024;
const H = 450;
/** Horizont von oben – darunter stehen Band und Tänzer davor */
const BODEN = 292;
const FERN = "#f00";
const NAH = "#0f0";
const LICHT = "#00f";

type G = CanvasRenderingContext2D;
type Punkte = ReadonlyArray<readonly [number, number]>;

function leinwand(b: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement("canvas");
  c.width = b;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, b, h);
  // die Masken liegen in eigenen Farbkanälen und dürfen sich überlappen
  g.globalCompositeOperation = "lighter";
  g.lineCap = g.lineJoin = "round";
  return [c, g];
}
function flaeche(g: G, farbe: string, p: Punkte) {
  g.fillStyle = farbe;
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
}
function kreis(g: G, farbe: string, x: number, y: number, r: number, ry = r) {
  g.fillStyle = farbe;
  g.beginPath();
  g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  g.fill();
}
/** Hügelkette: Summe zweier Sinuswellen */
function huegel(g: G, farbe: string, y: number, hoehe: number, phase: number, weite = 260) {
  const p: Array<[number, number]> = [[0, H]];
  for (let x = 0; x <= B; x += 16)
    p.push([x, y - hoehe * (0.5 + 0.35 * Math.sin(x / weite + phase) + 0.15 * Math.sin(x / (weite * 0.37) + phase * 2.3))]);
  p.push([B, H]);
  flaeche(g, farbe, p);
}
function palme(g: G, x: number, y: number, h: number, neigung: number) {
  g.strokeStyle = NAH;
  g.lineWidth = h * 0.05;
  const kx = x + neigung * h;
  const ky = y - h;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + neigung * h * 0.2, y - h * 0.6, kx, ky);
  g.stroke();
  for (const [dx, dy] of [
    [-0.5, 0.1],
    [-0.42, -0.14],
    [-0.14, -0.26],
    [0.2, -0.24],
    [0.46, -0.1],
    [0.5, 0.14],
  ] as const) {
    g.fillStyle = NAH;
    g.beginPath();
    g.moveTo(kx, ky);
    g.quadraticCurveTo(kx + dx * h * 0.6, ky + (dy - 0.22) * h, kx + dx * h, ky + (dy + 0.12) * h);
    g.quadraticCurveTo(kx + dx * h * 0.5, ky + (dy - 0.06) * h, kx, ky + h * 0.03);
    g.fill();
  }
}
function tanne(g: G, farbe: string, x: number, y: number, h: number) {
  for (let i = 0; i < 4; i++) {
    const oben = y - h + (i * h) / 5;
    const b = h * (0.12 + i * 0.075);
    flaeche(g, farbe, [
      [x, oben],
      [x + b, oben + h * 0.38],
      [x - b, oben + h * 0.38],
    ]);
  }
  g.fillRect(x - h * 0.025, y - h * 0.2, h * 0.05, h * 0.3);
}

const MALE: Record<Songbild["ort"], (g: G, r: ReturnType<typeof rng>) => void> = {
  huegel(g) {
    huegel(g, FERN, BODEN + 10, 90, 0.6);
    huegel(g, NAH, BODEN + 60, 70, 2.4, 330);
  },
  // Wasser malt der Shader; ferne Küste links und ein Leuchtturm
  meer(g) {
    flaeche(g, FERN, [
      [0, BODEN],
      [0, BODEN - 46],
      [90, BODEN - 38],
      [170, BODEN - 16],
      [300, BODEN],
    ]);
    flaeche(g, NAH, [
      [622, BODEN + 6],
      [660, BODEN - 22],
      [750, BODEN - 26],
      [800, BODEN + 6],
    ]);
    flaeche(g, NAH, [
      [692, BODEN - 20],
      [700, BODEN - 118],
      [722, BODEN - 118],
      [730, BODEN - 20],
    ]);
    g.fillRect(695, BODEN - 142, 32, 6);
    flaeche(g, NAH, [
      [696, BODEN - 142],
      [711, BODEN - 160],
      [726, BODEN - 142],
    ]);
    g.fillStyle = LICHT;
    g.fillRect(701, BODEN - 137, 20, 18);
  },
  strand(g) {
    flaeche(g, FERN, [
      [560, BODEN],
      [660, BODEN - 34],
      [760, BODEN - 40],
      [880, BODEN],
    ]);
    flaeche(g, NAH, [
      [0, H],
      [0, BODEN + 16],
      [220, BODEN + 30],
      [400, BODEN + 84],
      [470, H],
    ]);
    palme(g, 190, BODEN + 40, 250, 0.22);
    palme(g, 120, BODEN + 30, 180, -0.16);
    palme(g, 960, BODEN + 60, 270, -0.24);
    flaeche(g, NAH, [
      [B, H],
      [B, BODEN + 30],
      [900, BODEN + 50],
      [820, H],
    ]);
  },
  stadt(g, r) {
    for (let x = 0; x < B;) {
      const b = 34 + r.next() * 46;
      g.fillStyle = FERN;
      g.fillRect(x, BODEN - 70 - r.next() * 130, b, H);
      x += b + 2;
    }
    for (let x = -10; x < B;) {
      const b = 56 + r.next() * 60;
      // in der Mitte niedriger: dort bleibt der Himmel frei
      const mitte = Math.abs(x + b / 2 - B / 2) / (B / 2);
      const h = 40 + 150 * mitte * (0.6 + 0.6 * r.next()) + 40 * r.next();
      g.fillStyle = NAH;
      g.fillRect(x, BODEN + 20 - h, b, H);
      if (r.next() > 0.6) g.fillRect(x + b / 2 - 2, BODEN - 12 - h, 4, 40);
      for (let wx = x + 9; wx < x + b - 12; wx += 15)
        for (let wy = BODEN + 32 - h; wy < H - 20; wy += 20)
          if (r.next() > 0.52) {
            g.fillStyle = r.next() > 0.4 ? LICHT : "#008";
            g.fillRect(wx, wy, 7, 10);
          }
      x += b + 6;
    }
  },
  berge(g, r) {
    const kette = (farbe: string, y: number, hoehe: number, n: number) => {
      const p: Array<[number, number]> = [[-40, H]];
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * (B + 80) - 40;
        p.push([x, y - (i % 2 ? hoehe * (0.65 + 0.35 * r.next()) : hoehe * 0.25 * r.next())]);
      }
      p.push([B + 40, H]);
      flaeche(g, farbe, p);
      return p;
    };
    // beleuchtete Schneekappen
    for (const [x, y] of kette(FERN, BODEN + 10, 220, 8).filter(([, y]) => y < BODEN - 110))
      flaeche(g, "#00a", [
        [x, y + 4],
        [x + 26, y + 52],
        [x + 8, y + 40],
        [x - 4, y + 58],
        [x - 14, y + 38],
        [x - 26, y + 50],
      ]);
    kette(NAH, BODEN + 60, 110, 10);
  },
  wald(g, r) {
    for (let x = -10; x < B; x += 24 + r.next() * 22) tanne(g, FERN, x, BODEN + 30, 90 + r.next() * 70);
    g.fillStyle = FERN;
    g.fillRect(0, BODEN + 10, B, H);
    for (let x = 0; x < B; x += 60 + r.next() * 40) {
      const rand = Math.abs(x - B / 2) / (B / 2);
      tanne(g, NAH, x, BODEN + 80, 90 + 220 * rand * (0.7 + 0.4 * r.next()));
    }
    g.fillStyle = NAH;
    g.fillRect(0, BODEN + 70, B, H);
  },
  wueste(g) {
    huegel(g, FERN, BODEN + 16, 60, 1.2, 190);
    huegel(g, NAH, BODEN + 70, 70, 3.6, 300);
    g.strokeStyle = NAH;
    for (const [x, y, h] of [
      [330, BODEN + 60, 170],
      [716, BODEN + 50, 200],
    ] as const) {
      g.lineWidth = h * 0.13;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - h);
      g.moveTo(x, y - h * 0.4);
      g.lineTo(x - h * 0.28, y - h * 0.4);
      g.lineTo(x - h * 0.28, y - h * 0.68);
      g.moveTo(x, y - h * 0.52);
      g.lineTo(x + h * 0.28, y - h * 0.52);
      g.lineTo(x + h * 0.28, y - h * 0.86);
      g.stroke();
    }
  },
  // die Fahrbahn selbst malt der Shader
  strasse(g) {
    g.save();
    g.beginPath();
    g.rect(0, 0, B, BODEN + 1);
    g.clip();
    huegel(g, FERN, BODEN + 4, 70, 4.2, 210);
    g.restore();
    g.strokeStyle = NAH;
    // Laternen werden zum Horizont hin kleiner
    for (const n of [1, 0.62, 0.38, 0.24])
      for (const s of [-1, 1]) {
        const x = B / 2 + s * (40 + 400 * n);
        const y = BODEN + 130 * n;
        const h = 260 * n;
        g.lineWidth = Math.max(2, 9 * n);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, y - h);
        g.lineTo(x - s * 60 * n, y - h - 8 * n);
        g.stroke();
        kreis(g, LICHT, x - s * 60 * n, y - h + 2 * n, 13 * n, 7 * n);
      }
  },
  haus(g) {
    huegel(g, FERN, BODEN + 6, 80, 5.1);
    huegel(g, NAH, BODEN + 50, 34, 0.2, 360);
    const [x, y] = [590, BODEN + 40];
    g.fillStyle = NAH;
    g.fillRect(x, y - 96, 170, 120);
    flaeche(g, NAH, [
      [x - 20, y - 94],
      [x + 85, y - 168],
      [x + 190, y - 94],
    ]);
    g.fillRect(x + 126, y - 172, 20, 50);
    g.fillStyle = LICHT;
    g.fillRect(x + 24, y - 72, 36, 36);
    g.fillRect(x + 108, y - 72, 36, 36);
    kreis(g, "#00a", x + 85, y - 118, 12);
    // ein Baum daneben
    g.fillStyle = NAH;
    g.fillRect(338, y - 90, 14, 120);
    kreis(g, NAH, 345, y - 118, 56, 48);
  },
  // Kacheln und Discokugel malt der Shader; hier die Tanzenden und zwei Boxentürme
  tanzflaeche(g, r) {
    for (let x = 330; x < 700; x += 26 + r.next() * 20) {
      const s = 0.8 + 0.35 * r.next();
      const y = BODEN + 14;
      kreis(g, FERN, x, y - 62 * s, 8 * s);
      flaeche(g, FERN, [
        [x - 10 * s, y - 52 * s],
        [x + 10 * s, y - 52 * s],
        [x + 8 * s, y],
        [x - 8 * s, y],
      ]);
      g.strokeStyle = FERN;
      g.lineWidth = 5 * s;
      for (const seite of [-1, 1]) {
        const hoch = r.next() > 0.4;
        g.beginPath();
        g.moveTo(x + seite * 8 * s, y - 48 * s);
        g.lineTo(x + seite * 17 * s, y - (hoch ? 66 : 34) * s);
        g.lineTo(x + seite * 15 * s, y - (hoch ? 86 : 22) * s);
        g.stroke();
      }
    }
    for (const x of [272, 752]) {
      g.fillStyle = NAH;
      g.fillRect(x - 36, BODEN - 118, 72, 150);
      for (const [dy, rad] of [
        [-86, 15],
        [-34, 25],
      ] as const) {
        g.strokeStyle = LICHT;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, BODEN + dy, rad, 0, Math.PI * 2);
        g.stroke();
        kreis(g, "#009", x, BODEN + dy, rad * 0.35);
      }
    }
  },
};

export function maleLandschaft(ort: Songbild["ort"]): HTMLCanvasElement {
  const [c, g] = leinwand(B, H);
  MALE[ort](g, rng(`songbild:${ort}`));
  return c;
}

const ZB = 256;
const ZH = 128;
function herzPfad(g: G, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.9, y - s * 1.1, x, y - s * 0.4);
  g.bezierCurveTo(x + s * 0.9, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
}
const MALE_ZEICHEN: Record<Songbild["zeichen"], (g: G) => void> = {
  keins() {},
  herz(g) {
    g.fillStyle = "#006";
    herzPfad(g, 128, 64, 50);
    g.fill();
    g.strokeStyle = LICHT;
    g.lineWidth = 7;
    g.stroke();
  },
  voegel(g) {
    g.strokeStyle = FERN;
    g.lineWidth = 6;
    for (const [x, y, s] of [
      [60, 70, 26],
      [112, 40, 20],
      [128, 92, 18],
      [178, 58, 24],
      [220, 30, 15],
    ] as const) {
      g.beginPath();
      g.moveTo(x - s, y - s * 0.35);
      g.quadraticCurveTo(x - s * 0.45, y - s * 0.7, x, y);
      g.quadraticCurveTo(x + s * 0.45, y - s * 0.7, x + s, y - s * 0.35);
      g.stroke();
    }
  },
  blumen(g) {
    for (const [x, h, s] of [
      [34, 66, 15],
      [84, 88, 19],
      [132, 60, 14],
      [180, 92, 20],
      [228, 70, 15],
    ] as const) {
      g.strokeStyle = FERN;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x, 128);
      g.quadraticCurveTo(x + 7, 128 - h / 2, x, 128 - h);
      g.stroke();
      kreis(g, FERN, x + 10, 128 - h * 0.4, 10, 4);
      kreis(g, LICHT, x, 128 - h, s * 0.3);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        kreis(g, "#007", x + Math.cos(a) * s * 0.72, 128 - h + Math.sin(a) * s * 0.72, s * 0.4);
      }
    }
  },
  flugzeug(g) {
    kreis(g, FERN, 128, 66, 78, 11);
    flaeche(g, FERN, [
      [118, 66],
      [84, 112],
      [100, 112],
      [156, 66],
    ]);
    flaeche(g, FERN, [
      [120, 62],
      [100, 34],
      [111, 34],
      [148, 62],
    ]);
    flaeche(g, FERN, [
      [56, 62],
      [38, 30],
      [54, 30],
      [80, 60],
    ]);
    g.fillStyle = LICHT;
    for (let x = 84; x < 186; x += 12) g.fillRect(x, 60, 5, 5);
    kreis(g, LICHT, 206, 66, 5);
  },
  zug(g) {
    g.fillStyle = FERN;
    for (const x of [4, 84]) g.fillRect(x, 66, 76, 46);
    g.fillRect(164, 72, 62, 40);
    g.fillRect(164, 52, 26, 40);
    g.fillRect(208, 50, 10, 26);
    flaeche(g, FERN, [
      [224, 92],
      [250, 114],
      [224, 114],
    ]);
    g.fillStyle = LICHT;
    for (const x of [12, 34, 56, 92, 114, 136]) g.fillRect(x, 76, 15, 14);
    g.fillRect(170, 60, 14, 12);
    kreis(g, LICHT, 228, 80, 6);
    for (const x of [20, 62, 100, 142, 176, 204]) kreis(g, FERN, x, 115, 10);
  },
  schiff(g) {
    flaeche(g, FERN, [
      [54, 98],
      [202, 98],
      [178, 122],
      [82, 122],
    ]);
    g.fillRect(124, 8, 5, 92);
    flaeche(g, FERN, [
      [134, 12],
      [194, 90],
      [134, 90],
    ]);
    flaeche(g, "#00a", [
      [119, 22],
      [119, 90],
      [68, 90],
    ]);
    kreis(g, LICHT, 126, 8, 5);
  },
  auto(g) {
    flaeche(g, FERN, [
      [46, 92],
      [50, 72],
      [88, 66],
      [108, 44],
      [158, 44],
      [180, 66],
      [212, 72],
      [214, 92],
    ]);
    kreis(g, FERN, 86, 94, 15);
    kreis(g, FERN, 178, 94, 15);
    g.fillStyle = "#009";
    g.fillRect(112, 50, 20, 14);
    g.fillRect(138, 50, 20, 14);
    kreis(g, LICHT, 208, 78, 7);
    kreis(g, "#00a", 52, 78, 5);
  },
  paar(g) {
    for (const [x, s] of [
      [104, 1],
      [152, 0.92],
    ] as const) {
      const y = 128;
      kreis(g, FERN, x, y - 104 * s, 12);
      flaeche(g, FERN, [
        [x - 13, y - 90 * s],
        [x + 13, y - 90 * s],
        [x + 10, y - 44],
        [x + 12, y],
        [x + 2, y],
        [x, y - 38],
        [x - 2, y],
        [x - 12, y],
        [x - 10, y - 44],
      ]);
    }
    g.strokeStyle = FERN;
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(114, 46);
    g.lineTo(128, 74);
    g.lineTo(143, 50);
    g.stroke();
  },
  // die Zeiger laufen im Shader
  uhr(g) {
    kreis(g, "#003", 128, 64, 56);
    g.strokeStyle = LICHT;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(128, 64, 56, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const lang = i % 3 ? 5 : 11;
      g.lineWidth = i % 3 ? 3 : 5;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 47, 64 + Math.sin(a) * 47);
      g.lineTo(128 + Math.cos(a) * (47 - lang), 64 + Math.sin(a) * (47 - lang));
      g.stroke();
    }
  },
  telefon(g) {
    // Hörer, daneben klingelt es
    g.save();
    g.translate(128, 66);
    g.rotate(-0.6);
    g.strokeStyle = LICHT;
    g.lineWidth = 17;
    g.beginPath();
    g.moveTo(-36, 6);
    g.quadraticCurveTo(0, -26, 36, 6);
    g.stroke();
    g.fillStyle = LICHT;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.roundRect(s * 38 - 14, -2, 28, 26, 7);
      g.fill();
    }
    g.restore();
    g.strokeStyle = "#00a";
    g.lineWidth = 5;
    for (const rad of [26, 40, 54])
      for (const [x, y, a] of [
        [172, 34, -0.6],
        [84, 94, Math.PI - 0.6],
      ] as const) {
        g.beginPath();
        g.arc(x, y, rad, a - 0.55, a + 0.55);
        g.stroke();
      }
  },
  krone(g) {
    const umriss: Punkte = [
      [72, 98],
      [60, 40],
      [94, 66],
      [128, 22],
      [162, 66],
      [196, 40],
      [184, 98],
    ];
    flaeche(g, "#006", umriss);
    g.strokeStyle = LICHT;
    g.lineWidth = 6;
    g.beginPath();
    umriss.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(74, 112);
    g.lineTo(182, 112);
    g.stroke();
    for (const [x, y] of [
      [60, 34],
      [128, 15],
      [196, 34],
    ] as const)
      kreis(g, LICHT, x, y, 8);
    for (const x of [100, 128, 156]) kreis(g, LICHT, x, 84, 5);
  },
  ballons(g) {
    for (const [x, y, s] of [
      [92, 40, 1],
      [132, 28, 1.1],
      [168, 48, 0.95],
    ] as const) {
      g.strokeStyle = "#006";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y + 24 * s);
      g.quadraticCurveTo(x + 6, 96, 130, 127);
      g.stroke();
      kreis(g, "#00a", x, y, 20 * s, 24 * s);
      kreis(g, "#005", x - 7 * s, y - 9 * s, 5 * s, 7 * s);
      flaeche(g, "#00a", [
        [x - 5, y + 29 * s],
        [x, y + 23 * s],
        [x + 5, y + 29 * s],
      ]);
    }
  },
  diamant(g) {
    const oben = 26;
    const kante = 54;
    flaeche(g, "#004", [
      [92, oben],
      [164, oben],
      [190, kante],
      [128, 118],
      [66, kante],
    ]);
    flaeche(g, "#005", [
      [106, kante],
      [150, kante],
      [128, 118],
    ]);
    g.strokeStyle = LICHT;
    g.lineWidth = 4;
    for (const linie of [
      [92, oben, 164, oben, 190, kante, 128, 118, 66, kante, 92, oben],
      [66, kante, 190, kante],
      [92, oben, 106, kante, 128, 118, 150, kante, 164, oben],
      [106, kante, 128, oben, 150, kante],
    ]) {
      g.beginPath();
      for (let i = 0; i < linie.length; i += 2) g.lineTo(linie[i]!, linie[i + 1]!);
      g.stroke();
    }
  },
  glaeser(g) {
    // zwei Gläser stoßen an
    for (const s of [-1, 1]) {
      g.save();
      g.translate(128 + s * 36, 66);
      g.rotate(-s * 0.3);
      flaeche(g, "#008", [
        [-17, -20],
        [17, -20],
        [6, 12],
        [-6, 12],
      ]);
      g.strokeStyle = LICHT;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-22, -38);
      g.quadraticCurveTo(-18, 6, 0, 14);
      g.quadraticCurveTo(18, 6, 22, -38);
      g.moveTo(0, 14);
      g.lineTo(0, 46);
      g.moveTo(-15, 47);
      g.lineTo(15, 47);
      g.stroke();
      g.restore();
    }
    g.strokeStyle = LICHT;
    g.lineWidth = 4;
    for (const [dx, dy] of [
      [0, -1],
      [-0.6, -0.8],
      [0.6, -0.8],
    ] as const) {
      g.beginPath();
      g.moveTo(128 + dx * 10, 22 + dy * 6);
      g.lineTo(128 + dx * 24, 22 + dy * 18);
      g.stroke();
    }
  },
  schmetterling(g) {
    for (const s of [-1, 1]) {
      g.fillStyle = "#008";
      g.strokeStyle = LICHT;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(128 + s * 3, 62);
      g.bezierCurveTo(128 + s * 26, 4, 128 + s * 84, 4, 128 + s * 70, 46);
      g.bezierCurveTo(128 + s * 62, 66, 128 + s * 26, 66, 128 + s * 3, 64);
      g.moveTo(128 + s * 3, 68);
      g.bezierCurveTo(128 + s * 40, 66, 128 + s * 68, 84, 128 + s * 46, 108);
      g.bezierCurveTo(128 + s * 26, 118, 128 + s * 8, 92, 128 + s * 3, 72);
      g.fill();
      g.stroke();
      kreis(g, LICHT, 128 + s * 50, 34, 6);
      g.strokeStyle = FERN;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(128, 44);
      g.quadraticCurveTo(128 + s * 4, 26, 128 + s * 16, 16);
      g.stroke();
    }
    kreis(g, FERN, 128, 70, 5, 30);
  },
};

export function maleZeichen(zeichen: Songbild["zeichen"]): HTMLCanvasElement {
  const [c, g] = leinwand(ZB, ZH);
  MALE_ZEICHEN[zeichen](g);
  return c;
}
