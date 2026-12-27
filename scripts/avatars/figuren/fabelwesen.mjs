// Siebte Runde (Stufe 23): Drache, Kraken-DJ, Roboterhund, Pharao – jede Figur mit eigener Eigenheit
import { smoothstep, vec } from "../geometry.mjs";
import { arms, comicFace, feet, hands, L, ledFace, legs, R, ring, schultern, skirt, torsoSkin } from "../parts.mjs";

const comicMaterials = {
  Ink: { color: "#120c0a", rough: 0.25 },
  "Eye sparkle": { color: "#ffffff", emissive: 0.8 },
};

/** Ein Flügel: Arm vom Rücken nach außen oben, von dort drei Finger, dazwischen Haut mit eingebuchtetem Rand */
function fluegel(b, s) {
  const wurzel = [0.07 * s, 0.33, -0.16];
  const knick = [0.36 * s, 0.74, -0.27];
  const finger = [
    [0.82 * s, 0.66, -0.36],
    [0.76 * s, 0.24, -0.34],
    [0.5 * s, -0.04, -0.3],
    [0.1 * s, 0.0, -0.2],
  ];
  b.lose("fluegel", "Chest", [wurzel, [0.42 * s, 0.4, -0.27], finger[0]], () => {
    b.tube("Scale stage suit", [wurzel, vec.lerp(wurzel, knick, 0.5), knick], (t) => 0.034 - 0.012 * t, "Chest", { seg: 10 });
    for (const f of finger.slice(0, 3)) b.tube("Scale stage suit", [knick, vec.lerp(knick, f, 0.5), f], (t) => 0.02 * (1 - t) + 0.004, "Chest", { seg: 8 });
    b.cone("Horn armor", knick, vec.add(knick, [0.02 * s, 0.1, 0.02]), 0.02, "Chest");
    for (let k = 0; k < 3; k++) {
      const [von, bis] = [finger[k], finger[k + 1]];
      const ansatz = k === 2 ? wurzel : knick;
      b.grid(
        "Wing luminous trim",
        9,
        9,
        (r, c) => {
          const [u, w] = [r / 8, c / 8];
          // am Rand zieht sich die Haut zwischen den Fingern zurück
          const rand = vec.lerp(von, bis, w);
          const innen = vec.lerp(knick, ansatz, w);
          return vec.lerp(innen, rand, u * (1 - 0.3 * Math.sin(Math.PI * w) * u));
        },
        "Chest",
        false,
      );
    }
  });
}

const figuren = {
  "drache-drago": {
    base: "rio-carnival",
    title: "Drache Drago",
    materials: {
      ...comicMaterials,
      "Scale stage suit": { color: "#c4232b", rough: 0.5 },
      "Horn armor": { color: "#f3d58a", rough: 0.5 },
      "Wing luminous trim": { color: "#ffb52a", emissive: 0.3, rough: 0.6, double: true },
      Teeth: { color: "#fffdf2", rough: 0.4 },
      Mouth: { color: "#5d1420", rough: 0.6 },
      "Eye white": { color: "#b9ff6b", emissive: 0.35, rough: 0.4 },
    },
    shift: {
      FaceEyeLeft: [0.03, 0.055, 0.03],
      FaceEyeRight: [-0.03, 0.055, 0.03],
      FaceBrowLeft: [0.03, 0.06, 0.04],
      FaceBrowRight: [-0.03, 0.06, 0.04],
      FaceSmile: [0, -0.035, 0.155],
    },
    body(b, J, F) {
      // Kopf mit kantiger Schnauze, Nüstern, Reißzähnen und schrägen Schlangenaugen
      b.blob("Scale stage suit", [0, 0.77, -0.01], [0.17, 0.165, 0.17], "Head", { seg: 26 });
      b.blob("Scale stage suit", [0, 0.7, 0.16], [0.115, 0.075, 0.145], "Head", { exp: [0.65, 0.8], seg: 24 });
      b.blob("Horn armor", [0, 0.635, 0.13], [0.1, 0.035, 0.13], "Head", { exp: [0.7, 0.9], seg: 20 });
      b.blob("Mouth", [0, 0.657, 0.16], [0.108, 0.01, 0.135], "Head", { exp: [0.7, 1] });
      for (const s of [1, -1]) {
        b.blob("Scale stage suit", [0.05 * s, 0.765, 0.27], [0.032, 0.024, 0.03], "Head", { seg: 14 });
        b.blob("Ink", [0.054 * s, 0.77, 0.296], [0.012, 0.009, 0.008], "Head", { seg: 10 });
        b.cone("Teeth", [0.075 * s, 0.668, 0.262], [0.077 * s, 0.622, 0.268], 0.014, "Head", 8);
        b.cone("Teeth", [0.1 * s, 0.665, 0.2], [0.103 * s, 0.635, 0.203], 0.011, "Head", 8);
      }
      for (const [side, s] of [L, R]) {
        const e = F[`FaceEye${side}`];
        b.blob("Scale stage suit", vec.add(e, [0.002 * s, 0.026, -0.012]), [0.05, 0.02, 0.036], "Head", { rot: [0, 0, 0.35 * s], seg: 16 });
        b.blob("Eye white", vec.add(e, [0, 0, -0.008]), [0.038, 0.034, 0.02], `FaceEye${side}`, { seg: 16 });
      }
      comicFace(b, F, { eye: [0.012, 0.028, 0.014], brow: false, smile: [0.06, 0.006, 0.005] });
      // geschwungene Hörner, Ohrfächer, Zackenkamm von der Stirn bis zum Schwanz
      for (const s of [1, -1]) {
        b.tube("Horn armor", [[0.085 * s, 0.88, -0.03], [0.13 * s, 0.99, -0.09], [0.15 * s, 1.08, -0.2], [0.12 * s, 1.15, -0.29]], (t) => 0.036 * (1 - t) + 0.004, "Head", { seg: 12 });
        b.lose("ohr", "Head", [[0.14 * s, 0.79, -0.04], [0.3 * s, 0.87, -0.12]], () => {
          for (const [y, z] of [[0.95, -0.12], [0.87, -0.14], [0.79, -0.13]])
            b.cone("Wing luminous trim", [0.14 * s, 0.79, -0.04], [0.29 * s, y, z], 0.03, "Head", 8);
        });
      }
      for (let k = 0; k < 7; k++) {
        const y = 0.93 - k * 0.115;
        const z = k < 2 ? -0.1 - k * 0.06 : -0.17;
        b.cone("Wing luminous trim", [0, y, z], [0, y + 0.05, z - 0.09], 0.034, k < 3 ? "Head" : torsoSkin, 8);
      }
      // Rumpf mit Bauchplatten, kräftiger Hals
      b.blob("Scale stage suit", [0, 0.17, -0.01], [0.225, 0.32, 0.185], torsoSkin, { seg: 28 });
      for (let k = 0; k < 6; k++) b.blob("Horn armor", [0, 0.4 - k * 0.092, 0.085 + 0.016 * Math.sin((k / 5) * Math.PI)], [0.115 + 0.03 * Math.sin((k / 5) * Math.PI), 0.052, 0.1], torsoSkin, { seg: 18 });
      schultern(b, J, "Scale stage suit", { hals: "Scale stage suit", r: 0.1, breit: 0.22, tief: 0.17 });
      for (const [, s] of [L, R]) fluegel(b, s);
      // Schwanz mit Pfeilspitze
      const schwanz = [[0, -0.05, -0.14], [0, -0.28, -0.34], [0, -0.52, -0.5], [0, -0.6, -0.72]];
      b.lose("echsenschwanz", "Hips", schwanz, () => {
        b.tube("Scale stage suit", schwanz, (t) => 0.105 * (1 - t) + 0.018, "Hips", { seg: 14 });
        for (const s of [1, -1]) b.cone("Wing luminous trim", [0, -0.6, -0.7], [0.1 * s, -0.57, -0.76], 0.035, "Hips", 8);
        b.cone("Wing luminous trim", [0, -0.6, -0.7], [0, -0.62, -0.88], 0.05, "Hips", 10);
      });
      // Arme und Beine mit Krallen
      arms(b, J, "Scale stage suit", { upper: [0.062, 0.054], lower: [0.054, 0.046], shoulder: 0.076 });
      hands(b, J, "Scale stage suit", { r: [0.046, 0.055, 0.042], drop: 0.045 });
      for (const [side, s] of [L, R])
        for (const dz of [-0.024, 0.008, 0.04]) {
          const h = vec.add(J[`${side}Hand`], [0.01 * s, 0, dz]);
          b.cone("Horn armor", vec.add(h, [0, -0.085, 0]), vec.add(h, [0, -0.13, 0.012]), 0.012, `${side}Hand`, 8);
        }
      legs(b, J, "Scale stage suit", { upper: [0.105, 0.08], lower: [0.072, 0.06] });
      feet(b, J, "Scale stage suit", { r: [0.08, 0.058, 0.14], forward: 0.045, exp: 0.8 });
      for (const [side] of [L, R])
        for (const dx of [-0.042, 0, 0.042]) {
          const f = J[`${side}Foot`];
          b.cone("Horn armor", [f[0] + dx, -0.958, f[2] + 0.155], [f[0] + dx, -0.975, f[2] + 0.225], 0.018, `${side}Foot`, 8);
        }
    },
  },

  "kraken-dj": {
    base: "rio-carnival",
    title: "Kraken DJ",
    materials: {
      ...comicMaterials,
      "Octopus stage suit": { color: "#e0457b", rough: 0.4, double: true },
      "Sucker armor": { color: "#ffd3c4", rough: 0.5 },
      "Spot luminous trim": { color: "#4df3ff", emissive: 0.7 },
      "Eye white": { color: "#ffffff", rough: 0.3 },
    },
    shift: {
      FaceEyeLeft: [0.053, 0.025, 0.085],
      FaceEyeRight: [-0.053, 0.025, 0.085],
      FaceBrowLeft: [0.053, 0.06, 0.085],
      FaceBrowRight: [-0.053, 0.06, 0.085],
      FaceSmile: [0, -0.012, 0.067],
    },
    body(b, J, F) {
      const haut = "Octopus stage suit";
      // großer Mantel als Kopf (kippt nach hinten), Glubschaugen, Leuchtflecken
      b.blob(haut, [0, 0.73, 0.0], [0.215, 0.175, 0.19], "Head", { seg: 28 });
      b.blob(haut, [0, 0.94, -0.05], [0.245, 0.24, 0.23], "Head", { seg: 32, rot: [-0.25, 0, 0] });
      for (const [side] of [L, R]) {
        const e = F[`FaceEye${side}`];
        b.blob(haut, vec.add(e, [0, 0.004, -0.028]), [0.086, 0.084, 0.062], "Head", { seg: 20 });
        b.blob("Eye white", vec.add(e, [0, 0, 0.0]), [0.064, 0.064, 0.05], `FaceEye${side}`, { seg: 18 });
      }
      // liegende Pupillen wie beim echten Kraken
      for (const [side] of [L, R]) {
        const e = vec.add(F[`FaceEye${side}`], [0, 0, 0.042]);
        b.blob("Ink", e, [0.04, 0.021, 0.014], `FaceEye${side}`, { exp: 0.5, seg: 14 });
        b.blob("Eye sparkle", vec.add(e, [0.016, 0.02, 0.008]), [0.012, 0.012, 0.006], `FaceEye${side}`, { seg: 8 });
      }
      b.arc("Ink", F.FaceSmile, 0.06, 0.026, 0.009, "FaceSmile", { z: 0 });
      for (const [x, y, r] of [[0.1, 1.06, 0.03], [0.03, 1.11, 0.02], [-0.08, 1.05, 0.036], [-0.14, 0.95, 0.022], [0.16, 0.97, 0.02], [0, 1.0, 0.024]]) {
        // auf der Oberfläche des Mantels
        const [dx, dy] = [x / 0.235, (y - 0.94) / 0.24];
        b.blob("Spot luminous trim", [x, y, -0.05 + 0.228 * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) + 0.055 * dy], [r, r, 0.012], "Head", { seg: 14, rot: [-0.9 * dy, 0.9 * dx, 0] });
      }
      // schmaler Rumpf
      b.blob(haut, [0, 0.2, 0], [0.19, 0.3, 0.155], torsoSkin, { seg: 26 });
      b.blob("Sucker armor", [0, 0.2, 0.075], [0.12, 0.22, 0.09], torsoSkin, { seg: 20 });
      schultern(b, J, haut, { hals: haut, r: 0.105, breit: 0.19, tief: 0.15 });
      /** Saugnäpfe entlang eines Wegs, `nach` = Richtung, in die sie zeigen */
      const naepfe = (punkte, nach, skin, gross = 0.017) =>
        punkte.forEach((p, i) => b.blob("Sucker armor", vec.add(p, vec.mul(nach, 1)), vec.mul([1, 1, 1], gross * (1 - (0.5 * i) / punkte.length)), skin, { seg: 8 }));
      // Arme: Fangarme, die an der Hand in eine Spirale auslaufen
      arms(b, J, haut, { upper: [0.072, 0.058], lower: [0.058, 0.044], shoulder: 0.08 });
      for (const [side, s] of [L, R]) {
        const h = J[`${side}Hand`];
        const spirale = Array.from({ length: 15 }, (_, i) => {
          const w = -0.4 + (i / 14) * 5.2;
          const r = 0.058 * (1 - (0.62 * i) / 14);
          return vec.add(h, [0.006 * s, -0.072 + r * Math.cos(w) + 0.02, 0.005 + r * Math.sin(w) - 0.005]);
        });
        b.tube(haut, [h, ...spirale], (t) => 0.043 * (1 - t) + 0.014, `${side}Hand`, { seg: 12 });
        for (const [von, bis, n] of [[`${side}Arm`, `${side}ForeArm`, 5], [`${side}ForeArm`, `${side}Hand`, 5]])
          naepfe(Array.from({ length: n }, (_, i) => vec.lerp(J[von], J[bis], (i + 0.6) / n)), [0.0, 0, 0.056], von, 0.019);
      }
      // zwei Fangarme als Beine, die Spitzen rollen sich nach vorn ein
      legs(b, J, haut, { upper: [0.105, 0.082], lower: [0.08, 0.066] });
      for (const [side, s] of [L, R]) {
        const f = J[`${side}Foot`];
        b.tube(haut, [vec.add(f, [0, 0.03, -0.01]), [f[0], -0.945, 0.03], [f[0] + 0.02 * s, -0.955, 0.13], [f[0] + 0.05 * s, -0.94, 0.2], [f[0] + 0.07 * s, -0.89, 0.215], [f[0] + 0.065 * s, -0.865, 0.18]], (t) => 0.066 * (1 - t) + 0.016, `${side}Foot`, { seg: 12 });
        naepfe(Array.from({ length: 5 }, (_, i) => vec.lerp(J[`${side}Leg`], f, (i + 0.4) / 5)), [0, 0, 0.066], `${side}Leg`, 0.019);
      }
      // Haut zwischen den Fangarmen, dann vier lose rings um die Hüfte (mit Armen und Beinen acht)
      skirt(b, haut, { top: 0.08, bottom: -0.34, r0: [0.17, 0.14], r1: [0.27, 0.23] });
      for (const w of [1.15, 2.45, -1.15, -2.45]) {
        const [x, z] = [Math.sin(w), Math.cos(w)];
        const weg = [[0.1, -0.02], [0.24, -0.2], [0.33, -0.46], [0.4, -0.7], [0.52, -0.78], [0.58, -0.68]].map(([r, y]) => [r * x, y, r * z * 0.85]);
        b.lose("tentakel", "Hips", weg.slice(0, 5), () => {
          b.tube(haut, weg, (t) => 0.086 * (1 - t) + 0.016, "Hips", { seg: 12 });
          naepfe([0.4, 0.8, 1.2, 1.6, 2, 2.4, 2.8, 3.2].map((k) => vec.lerp(weg[Math.floor(k)], weg[Math.floor(k) + 1], k % 1)), [0.05 * x, 0.03, 0.05 * z], "Hips", 0.021);
        });
      }
    },
  },

  "roboterhund-rex": {
    base: "atlas-prism",
    title: "Roboterhund Rex",
    materials: {
      "Chrome stage suit": { color: "#dfe5ee", metal: 0.55, rough: 0.28 },
      "Joint armor": { color: "#38a7f0", metal: 0.35, rough: 0.35 },
      "Screen glass": { color: "#05080f", metal: 0.3, rough: 0.12 },
      "LED display": { color: "#6ff7ff", emissive: 1 },
      "Paw luminous trim": { color: "#ffb52e", emissive: 0.8 },
      "Dark joint": { color: "#23262e", metal: 0.4, rough: 0.5 },
      "Eye shine": { color: "#ffffff", emissive: 0.6 },
    },
    shift: {
      ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`FaceLedBar${i}`, [0, -0.022, 0.186]])),
      FaceLedEyeLeft: [0.012, 0.035, 0.012],
      FaceLedEyeRight: [-0.012, 0.035, 0.012],
      ChromeAntenna: [0, 0.02, 0],
    },
    body(b, J, F) {
      const chrom = "Chrome stage suit";
      // Kopf: runder Kasten mit Visier, abgesetzte Schnauze mit Nase und Lautsprecher-Maul
      b.blob(chrom, [0, 0.77, -0.01], [0.185, 0.155, 0.155], "Head", { exp: 0.45, seg: 28 });
      b.blob("Screen glass", [0, 0.805, 0.118], [0.15, 0.062, 0.035], "Head", { exp: 0.4, seg: 24 });
      ledFace(b, F, { bar: [0.007, 0.013, 0.005], eye: [0.036, 0.034, 0.006] });
      b.blob(chrom, [0, 0.695, 0.16], [0.105, 0.07, 0.15], "Head", { exp: 0.55, seg: 26 });
      b.blob("Joint armor", [0, 0.752, 0.14], [0.05, 0.026, 0.14], "Head", { exp: 0.6, seg: 20 });
      b.blob("Screen glass", [0, 0.65, 0.29], [0.075, 0.024, 0.034], "Head", { exp: 0.5, seg: 20 });
      b.blob("Dark joint", [0, 0.742, 0.306], [0.044, 0.032, 0.03], "Head", { seg: 16 });
      b.blob("Eye shine", [0.012, 0.756, 0.33], [0.012, 0.007, 0.006], "Head", { seg: 8 });
      // Schlappohren aus Blech an Scharnieren, Antenne
      for (const s of [1, -1]) {
        b.tube("Dark joint", [[0.16 * s, 0.875, -0.02], [0.215 * s, 0.875, -0.02]], 0.024, "Head", { seg: 12 });
        // breite Schlappohren aus zwei Blechen
        b.lose("schlappohr", "Head", [[0.2 * s, 0.88, -0.02], [0.27 * s, 0.76, -0.01], [0.275 * s, 0.58, 0.01]], () => {
          b.blob("Joint armor", [0.238 * s, 0.81, -0.015], [0.022, 0.095, 0.078], "Head", { exp: 0.6, seg: 20, rot: [0, 0, 0.38 * s] });
          b.blob("Joint armor", [0.274 * s, 0.665, 0.0], [0.022, 0.105, 0.088], "Head", { exp: 0.8, seg: 22, rot: [0, 0, 0.05 * s] });
        });
      }
      const a = F.ChromeAntenna;
      b.tube("Dark joint", [[0, 0.9, -0.03], vec.add(a, [0, 0.09, -0.03])], 0.008, "ChromeAntenna", { seg: 8 });
      b.blob("Paw luminous trim", vec.add(a, [0, 0.105, -0.03]), [0.024, 0.024, 0.024], "ChromeAntenna", { seg: 14 });
      // Hals aus Ringen, Halsband mit Knochen-Marke
      for (const y of [0.49, 0.53, 0.57]) ring(b, "Dark joint", [0, y, -0.005], 0.062, 0.062, 0.02, "Neck", 16);
      b.limb("Dark joint", [0, 0.42, 0], [0, 0.64, 0], 0.055, 0.055, "Neck", "Head", { caps: false });
      ring(b, "Paw luminous trim", [0, 0.465, 0.0], 0.1, 0.1, 0.02, "Neck", 22);
      for (const s of [1, -1]) for (const h of [1, -1]) b.blob("Paw luminous trim", [0.034 * s, 0.385 + 0.013 * h, 0.19], [0.02, 0.02, 0.01], "Chest", { seg: 12 });
      b.blob("Paw luminous trim", [0, 0.385, 0.19], [0.038, 0.014, 0.009], "Chest", { exp: 0.5, seg: 12 });
      // Rumpf: Brustkasten, Bauchgelenk, Hüfte
      b.blob(chrom, [0, 0.285, 0], [0.24, 0.185, 0.18], torsoSkin, { exp: 0.5, seg: 28 });
      b.blob("Joint armor", [0, 0.245, 0.148], [0.12, 0.07, 0.045], "Chest", { exp: 0.5, seg: 22 });
      for (let k = 0; k < 3; k++) b.blob("LED display", [-0.055 + 0.055 * k, 0.245, 0.192], [0.016, 0.016, 0.006], "Chest", { seg: 12 });
      for (const y of [0.02, 0.06, 0.1, 0.14]) ring(b, "Dark joint", [0, y, 0], 0.125, 0.1, 0.022, torsoSkin, 20);
      b.tube("Dark joint", [[0, -0.02, 0], [0, 0.08, 0], [0, 0.17, 0]], [0.125, 0.1], torsoSkin, { seg: 18, caps: false });
      b.blob(chrom, [0, -0.055, 0], [0.17, 0.085, 0.135], "Hips", { exp: 0.5, seg: 24 });
      // Schwanz: Kabel mit leuchtender Spitze, wedelt von selbst
      const schwanz = [[0, -0.02, -0.12], [0, 0.06, -0.24], [0, 0.2, -0.32], [0, 0.33, -0.31]];
      b.lose("wedel", "Hips", schwanz, () => {
        b.tube("Dark joint", schwanz, 0.018, "Hips", { seg: 10 });
        [0.35, 0.85, 1.35, 1.85, 2.35].forEach((k) => b.blob("Joint armor", vec.lerp(schwanz[Math.floor(k)], schwanz[Math.floor(k) + 1], k % 1), [0.03, 0.03, 0.03], "Hips", { seg: 12 }));
        b.blob("Paw luminous trim", schwanz[3], [0.036, 0.036, 0.036], "Hips", { seg: 14 });
      });
      // Glieder: Rohre, Gelenkkugeln, dicke Pfoten mit leuchtenden Ballen
      for (const [side, s] of [L, R]) {
        b.tube("Dark joint", [[0.17 * s, 0.42, 0], J[`${side}Arm`]], 0.04, () => [["Chest", 0.6], [`${side}Shoulder`, 0.4]], { seg: 14 });
        b.blob("Joint armor", J[`${side}Arm`], [0.075, 0.075, 0.075], `${side}Arm`, { seg: 18 });
        b.blob("Dark joint", J[`${side}ForeArm`], [0.05, 0.05, 0.05], () => [[`${side}Arm`, 0.5], [`${side}ForeArm`, 0.5]], { seg: 14 });
        b.blob("Dark joint", J[`${side}Leg`], [0.062, 0.062, 0.062], () => [[`${side}UpLeg`, 0.5], [`${side}Leg`, 0.5]], { seg: 14 });
        const h = J[`${side}Hand`];
        b.limb("Joint armor", vec.lerp(J[`${side}ForeArm`], h, 0.45), h, 0.052, 0.058, `${side}ForeArm`, null, { caps: false });
        b.blob("Paw luminous trim", vec.add(h, [-0.03 * s, -0.055, 0.004]), [0.014, 0.022, 0.02], `${side}Hand`, { seg: 12 });
        for (const dz of [-0.028, 0.004, 0.036]) b.blob("Dark joint", vec.add(h, [0.008 * s, -0.103, dz]), [0.022, 0.02, 0.016], `${side}Hand`, { seg: 10 });
        const f = J[`${side}Foot`];
        for (const dx of [-0.045, 0, 0.045]) b.blob("Dark joint", [f[0] + dx, -0.95, f[2] + 0.155], [0.024, 0.026, 0.028], `${side}Foot`, { seg: 10 });
        b.limb("Joint armor", vec.lerp(J[`${side}Leg`], f, 0.5), f, 0.066, 0.076, `${side}Leg`, `${side}Foot`, { caps: false });
      }
      arms(b, J, chrom, { upper: [0.052, 0.048], lower: [0.046, 0.048], shoulder: 0.001 });
      hands(b, J, chrom, { r: [0.06, 0.066, 0.064], drop: 0.05 });
      legs(b, J, chrom, { upper: [0.085, 0.064], lower: [0.058, 0.06] });
      feet(b, J, chrom, { r: [0.1, 0.066, 0.135], forward: 0.035, exp: 0.6 });
    },
  },

  "pharao-ramses": {
    base: "rio-carnival",
    title: "Pharao Ramses",
    materials: {
      ...comicMaterials,
      Skin: { color: "#b9784a", rough: 0.6 },
      "Lapis stage suit": { color: "#1f4fb5", rough: 0.5, double: true },
      "Gold armor": { color: "#f0b93a", metal: 0.85, rough: 0.25 },
      "Turquoise luminous trim": { color: "#25e0c8", emissive: 0.6 },
      Linen: { color: "#f6efdd", rough: 0.85, double: true },
      Carnelian: { color: "#c8402b", rough: 0.4 },
    },
    shift: {
      FaceEyeLeft: [0.004, -0.008, 0.035],
      FaceEyeRight: [-0.004, -0.008, 0.035],
      FaceBrowLeft: [0.004, -0.008, 0.037],
      FaceBrowRight: [-0.004, -0.008, 0.037],
      FaceSmile: [0, -0.012, 0.04],
    },
    body(b, J, F) {
      // Gesicht mit Lidstrich
      b.blob("Skin", [0, 0.73, 0], [0.155, 0.18, 0.16], "Head", { seg: 26 });
      comicFace(b, F, { eye: [0.021, 0.025, 0.01], smile: [0.035, 0.012, 0.007] });
      for (const [side, s] of [L, R]) {
        const e = F[`FaceEye${side}`];
        b.tube("Ink", [vec.add(e, [-0.024 * s, 0.006, -0.002]), vec.add(e, [0, 0.027, 0.0]), vec.add(e, [0.028 * s, 0.01, -0.01]), vec.add(e, [0.058 * s, 0.012, -0.034])], 0.005, `Head`, { seg: 6 });
        b.blob("Skin", [0.155 * s, 0.73, 0.0], [0.02, 0.035, 0.024], "Head", { seg: 12 });
      }
      // Königsbart
      b.lose("bart", "Head", [[0, 0.565, 0.12], [0, 0.42, 0.155]], () => {
        b.tube("Lapis stage suit", [[0, 0.575, 0.115], [0, 0.5, 0.135], [0, 0.42, 0.155]], (t) => 0.021 + 0.009 * t, "Head", { seg: 12 });
        for (const t of [0.15, 0.4, 0.65, 0.9]) {
          const p = vec.lerp([0, 0.575, 0.115], [0, 0.42, 0.155], t);
          ring(b, "Gold armor", p, 0.024 + 0.009 * t, 0.024 + 0.009 * t, 0.006, "Head", 14);
        }
      });
      // Nemes-Kopftuch: gestreifte Haube, die zu den Seiten breit ausläuft
      const haube = 13;
      for (let k = 0; k < haube; k++) {
        const mat = k % 2 ? "Gold armor" : "Lapis stage suit";
        const lage = (t) => {
          // t 0 = Scheitel, 1 = Unterkante auf der Schulter
          const y = 0.935 - 0.395 * t;
          const breit = t < 0.35 ? 0.19 * Math.sqrt(1 - (1 - t / 0.35) ** 2) : 0.19 + 0.085 * ((t - 0.35) / 0.65) ** 0.8;
          return [y, Math.max(breit, 0.004), t < 0.35 ? breit * 0.95 : 0.18 - 0.05 * ((t - 0.35) / 0.65)];
        };
        const [t0, t1] = [k / haube, (k + 1) / haube];
        // vorn offen für das Gesicht: unterhalb der Stirn nur seitlich und hinten
        const offen = t0 > 0.29;
        const [u0, u1] = offen ? [0.86, 2 * Math.PI - 0.86] : [0, 2 * Math.PI];
        b.grid(
          mat,
          3,
          33,
          (r, c) => {
            const t = t0 + ((t1 - t0) * r) / 2;
            const [y, rx, rz] = lage(t);
            const w = u1 + ((u0 - u1) * c) / 32;
            const wulst = 1 + 0.018 * Math.sin((Math.PI * r) / 2);
            return [rx * wulst * Math.sin(w), y, -0.02 + rz * wulst * Math.cos(w)];
          },
          "Head",
          false,
        );
      }
      // Stirnband, Kobra, zwei Tuchbahnen auf der Brust, Zopf hinten
      b.tube("Gold armor", Array.from({ length: 21 }, (_, i) => {
        const w = -1.75 + (3.5 * i) / 20;
        return [0.176 * Math.sin(w), 0.822 - 0.012 * Math.abs(w), -0.012 + 0.182 * Math.cos(w)];
      }), 0.014, "Head", { seg: 10 });
      b.tube("Gold armor", [[0, 0.82, 0.172], [0, 0.87, 0.2], [0, 0.92, 0.185], [0, 0.965, 0.195], [0, 0.975, 0.225]], (t) => 0.014 + 0.006 * Math.sin(t * Math.PI), "Head", { seg: 10 });
      b.blob("Gold armor", [0, 0.935, 0.186], [0.034, 0.036, 0.012], "Head", { seg: 14 });
      b.blob("Turquoise luminous trim", [0, 0.935, 0.2], [0.014, 0.02, 0.006], "Head", { seg: 10 });
      for (const s of [1, -1]) {
        const bahn = [[0.17 * s, 0.6, 0.075], [0.155 * s, 0.47, 0.135], [0.135 * s, 0.34, 0.172], [0.125 * s, 0.22, 0.182]];
        b.lose("schal", "Head", bahn, () => {
          for (let k = 0; k < 9; k++) {
            const punkt = (t) => {
              const i = Math.min(2, Math.floor(t * 3));
              return vec.lerp(bahn[i], bahn[i + 1], t * 3 - i);
            };
            b.tube(k % 2 ? "Gold armor" : "Lapis stage suit", [punkt(k / 9), punkt((k + 0.5) / 9), punkt((k + 1) / 9)], [0.048 - 0.0015 * k, 0.013], "Head", { seg: 12, caps: false });
          }
          b.blob("Gold armor", bahn[3], [0.036, 0.012, 0.014], "Head", { seg: 12 });
        });
      }
      // Oberkörper mit breitem Perlenkragen
      b.blob("Skin", [0, 0.2, 0], [0.19, 0.29, 0.15], torsoSkin, { seg: 26 });
      schultern(b, J, "Skin", { hals: "Skin", r: 0.06, breit: 0.19, tief: 0.15 });
      [["Gold armor", 0.1], ["Turquoise luminous trim", 0.128], ["Lapis stage suit", 0.156], ["Carnelian", 0.184], ["Gold armor", 0.212]].forEach(([mat, r], k) => {
        const y = 0.5 - k * 0.022;
        b.tube(
          mat,
          Array.from({ length: 33 }, (_, i) => {
            const w = (2 * Math.PI * i) / 32;
            return [r * 1.02 * Math.sin(w), y - 0.03 * (r / 0.21) * Math.max(0, Math.cos(w)), 0.0 + (0.085 + (r - 0.1) * 0.75) * Math.cos(w)];
          }),
          0.018,
          "Chest",
          { seg: 8, caps: false },
        );
      });
      // Schurz mit goldenem Gürtel und Vorderstück
      // (kurz und eng: folgt den Oberschenkeln stärker als `skirt`, sonst stechen sie beim Knieheben durch)
      const stoff = (p) => {
        const w = 0.92 * smoothstep(0.02, -0.16, p[1]) * smoothstep(0.0, 0.13, Math.abs(p[0]));
        return w > 0.001 ? [["Hips", 1 - w], [p[0] > 0 ? "LeftUpLeg" : "RightUpLeg", w]] : [["Hips", 1]];
      };
      const saum = [0.325, 0.27];
      b.tube(
        "Linen",
        Array.from({ length: 13 }, (_, i) => [0, 0.05 - (0.47 * i) / 12, 0]),
        (t) => [0.195 + (saum[0] - 0.195) * t, 0.16 + (saum[1] - 0.16) * t],
        stoff,
        { seg: 32, caps: false },
      );
      b.tube("Gold armor", Array.from({ length: 33 }, (_, i) => [saum[0] * Math.sin((Math.PI * i) / 16), -0.42, saum[1] * Math.cos((Math.PI * i) / 16)]), 0.011, stoff, { seg: 6, caps: false });
      ring(b, "Gold armor", [0, 0.045, 0], 0.188, 0.153, 0.026, "Hips");
      b.blob("Turquoise luminous trim", [0, 0.045, 0.176], [0.035, 0.026, 0.012], "Hips", { seg: 14 });
      const schurz = [[0, 0.02, 0.182], [0, -0.2, 0.235], [0, -0.42, 0.288]];
      b.lose("schoss", "Hips", schurz, () => {
        for (let k = 0; k < 7; k++) {
          const p = (t) => vec.lerp(schurz[0], schurz[2], t);
          b.tube(k % 2 ? "Gold armor" : "Lapis stage suit", [p(k / 7), p((k + 0.5) / 7), p((k + 1) / 7)], [0.045 + 0.005 * k, 0.01], "Hips", { seg: 12, caps: false });
        }
      });
      // Arme mit Reifen, Beine mit Sandalen
      arms(b, J, "Skin", { upper: [0.054, 0.046], lower: [0.045, 0.038], shoulder: 0.066 });
      hands(b, J, "Skin", { r: [0.036, 0.05, 0.032], drop: 0.045 });
      for (const [side] of [L, R]) {
        const [a, e, h] = [J[`${side}Arm`], J[`${side}ForeArm`], J[`${side}Hand`]];
        b.limb("Gold armor", vec.lerp(a, e, 0.42), vec.lerp(a, e, 0.58), 0.059, 0.057, `${side}Arm`, null, { steps: 2, caps: false });
        b.limb("Gold armor", vec.lerp(e, h, 0.58), vec.lerp(e, h, 0.94), 0.05, 0.048, `${side}ForeArm`, null, { steps: 3, caps: false });
        b.limb("Turquoise luminous trim", vec.lerp(e, h, 0.72), vec.lerp(e, h, 0.8), 0.053, 0.053, `${side}ForeArm`, null, { steps: 2, caps: false });
      }
      legs(b, J, "Skin", { upper: [0.068, 0.058], lower: [0.056, 0.044] });
      feet(b, J, "Skin", { r: [0.056, 0.04, 0.105], forward: 0.045, exp: 0.9 });
      for (const [side] of [L, R]) {
        const f = J[`${side}Foot`];
        b.blob("Gold armor", [f[0], -0.982, f[2] + 0.045], [0.068, 0.016, 0.125], `${side}Foot`, { exp: [0.8, 0.5], seg: 20 });
        b.tube("Gold armor", [[f[0] - 0.056, -0.965, f[2] + 0.06], [f[0], -0.915, f[2] + 0.075], [f[0] + 0.056, -0.965, f[2] + 0.06]], 0.011, `${side}Foot`, { seg: 8 });
        b.limb("Gold armor", [f[0], -0.8, 0], [f[0], -0.85, 0], 0.052, 0.052, `${side}Leg`, null, { steps: 2, caps: false });
      }
    },
  },
};

export default figuren;
