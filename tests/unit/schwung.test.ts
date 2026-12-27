import { readdirSync, readFileSync } from "node:fs";
import { Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { schwinge, schwungHut, schwungVon } from "@/components/stage/figur/schwung";
// @ts-expect-error Bauskript ohne Typen
import { Builder } from "../../scripts/avatars/geometry.mjs";

/** Figur mit einer Kette am Kopf: hängt 0,4 m nach unten, zwei Glieder */
function figur(art = "zopf") {
  const root = new Object3D();
  const kopf = new Object3D();
  kopf.position.y = 1.5;
  root.add(kopf);
  let davor = kopf;
  for (let i = 0; i < 3; i++) {
    const b = new Object3D();
    b.name = `Schwung_${art}_0_${i}`;
    b.position.set(i ? 0 : 0.2, i ? -0.2 : 0, 0);
    davor.add(b);
    davor = b;
  }
  const schwung = schwungVon(root)!;
  const spitze = () => {
    root.updateMatrixWorld(true);
    return davor.getWorldPosition(new Vector3()).sub(kopf.getWorldPosition(new Vector3()));
  };
  /** n Bilder zu 60 je Sekunde ab `ms` */
  const lauf = (ms: number, n: number, bewege: (i: number) => void = () => {}) => {
    const wege: number[] = [];
    for (let i = 0; i < n; i++) {
      bewege(i);
      schwinge(schwung, root, { t: ms + (i * 1000) / 60, playing: true });
      wege.push(spitze().distanceTo(new Vector3(0.2, -0.4, 0)));
    }
    return wege;
  };
  return { root, kopf, schwung, spitze, lauf };
}

describe("Lose Teile schwingen nach", () => {
  it("ohne lose Teile gibt es nichts zu tun", () => {
    expect(schwungVon(new Object3D())).toBeNull();
  });

  it("nach einem Ruck schwingt der Zopf aus und kommt zur Ruhe", () => {
    const f = figur();
    expect(Math.max(...f.lauf(0, 30))).toBeLessThan(1e-6);
    // 20 cm zur Seite in einer Zehntelsekunde
    const wege = f.lauf(500, 400, (i) => (f.root.position.x = Math.min(i / 6, 1) * 0.2));
    expect(Math.max(...wege)).toBeGreaterThan(0.08);
    expect(Math.max(...wege.slice(-30))).toBeLessThan(0.005);
  });

  it("steht die Songzeit oder springt sie, sitzt alles in der Ruhelage", () => {
    const f = figur();
    f.lauf(0, 30, (i) => (f.root.position.x = i * 0.02));
    expect(f.spitze().distanceTo(new Vector3(0.2, -0.4, 0))).toBeGreaterThan(0.02);
    for (const t of [90_000, 90_000, 90_000]) {
      f.root.position.x += 0.1;
      schwinge(f.schwung, f.root, { t, playing: true });
      expect(f.spitze().distanceTo(new Vector3(0.2, -0.4, 0))).toBeLessThan(1e-6);
    }
  });

  it("bleibt auch bei wilden Bewegungen und ruckelnder Bildrate im Rahmen", () => {
    const f = figur("umhang");
    let t = 0;
    for (let i = 0; i < 300; i++) {
      t += i % 7 ? 16 : 180;
      f.root.position.set(Math.sin(i) * 0.25, 0, Math.cos(i * 1.7) * 0.25);
      schwinge(f.schwung, f.root, { t, playing: true });
      const s = f.spitze();
      expect(s.y).toBeLessThan(0);
      // nie durch den Körper nach vorn
      expect(s.z).toBeLessThan(1e-6);
    }
  });

  it("hängt nach unten, wenn sich der Kopf neigt", () => {
    const f = figur();
    f.kopf.rotation.x = 0.8;
    f.lauf(0, 1);
    const starr = new Vector3(0.2, -0.4, 0).applyEuler(f.kopf.rotation);
    expect(f.spitze().y).toBeLessThan(starr.y - 0.05);
  });

  it("der Hut wackelt nur ein wenig", () => {
    const root = new Object3D();
    const hut = new Object3D();
    hut.position.y = 1.8;
    const gelenk = schwungHut(hut, new Vector3(0, 1.7, 0), 0.15);
    root.add(gelenk);
    const schwung = schwungVon(root)!;
    let groesster = 0;
    for (let i = 0; i < 60; i++) {
      root.position.x = i % 20 < 10 ? 0.1 : 0;
      schwinge(schwung, root, { t: (i * 1000) / 60, playing: true });
      groesster = Math.max(groesster, 2 * Math.acos(Math.min(1, Math.abs(gelenk.quaternion.w))));
    }
    expect(groesster).toBeGreaterThan(0.03);
    expect(groesster).toBeLessThan(0.13);
  });
});

describe("Flügel und Schwanz bewegen sich von selbst", () => {
  /** Kette `art` waagrecht nach links und nach rechts am Körper; liefert den Weg der Spitzen über drei Sekunden */
  function wege(art: string, kraft?: number) {
    const root = new Object3D();
    const spitzen = [1, -1].map((seite, nr) => {
      const [ansatz, spitze] = [0, 1].map((i) => {
        const b = new Object3D();
        b.name = `Schwung_${art}_${nr}_${i}`;
        b.position.set(i ? 0.4 * seite : 0.1 * seite, i ? 0 : 1, 0);
        return b;
      }) as [Object3D, Object3D];
      root.add(ansatz);
      ansatz.add(spitze);
      return spitze;
    });
    const s = schwungVon(root)!;
    return Array.from({ length: 180 }, (_, i) => {
      schwinge(s, root, { t: (i * 1000) / 60, playing: true }, kraft);
      root.updateMatrixWorld(true);
      return spitzen.map((x) => x.getWorldPosition(new Vector3()));
    });
  }
  const hub = (w: Vector3[][]) => Math.max(...w.map(([l]) => l!.y)) - Math.min(...w.map(([l]) => l!.y));

  it("beide Flügel schlagen gleichzeitig auf und ab, mit mehr Kraft weiter", () => {
    const w = wege("fluegel");
    expect(hub(w)).toBeGreaterThan(0.1);
    for (const [l, r] of w) expect(l!.y).toBeCloseTo(r!.y, 5);
    expect(hub(wege("fluegel", 2.5))).toBeGreaterThan(1.8 * hub(w));
  });

  it("der Roboterhund wedelt zur Seite, nicht nach oben", () => {
    const w = wege("wedel");
    const z = w.map(([l]) => l!.z);
    expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(0.2);
    expect(hub(w)).toBeLessThan(0.02);
  });
});

describe("Lose Teile bauen (scripts/avatars/geometry.mjs)", () => {
  it("bindet den Ansatz an den Körper und die Spitze an die Kette", () => {
    const b = new Builder();
    b.lose(
      "schweif",
      "Hips",
      [
        [0, 0, 0],
        [0, -0.2, 0],
        [0, -0.4, 0],
      ],
      () =>
        // prettier-ignore
        b.tube("Fell", [[0, 0, 0], [0, -0.2, 0], [0, -0.4, 0]], 0.02, "Hips", { caps: false }),
    );
    b.blob("Fell", [0, 1, 0], [0.1, 0.1, 0.1], "Head");
    expect(b.ketten).toEqual([{ art: "schweif", parent: "Hips", points: [[0, 0, 0], [0, -0.2, 0], [0, -0.4, 0]] }]); // prettier-ignore
    const { positions, skins } = b.parts.get("Fell") as { positions: number[]; skins: Array<Array<[string, number]>> };
    skins.forEach((s) => expect(s.reduce((x, [, w]) => x + w, 0)).toBeCloseTo(1));
    const bei = (y: number) => skins.find((_, i) => Math.abs(positions[i * 3 + 1]! - y) < 1e-6)!;
    expect(bei(0)).toEqual([["Hips", 1]]);
    expect(bei(-0.4)).toEqual([["Schwung_schweif_0_1", 1]]);
    // nach dem losen Teil gilt wieder der genannte Knochen
    expect(skins.at(-1)).toEqual([["Head", 1]]);
  });

  it("die Bühne kennt jede Art, die eine Figur benutzt", () => {
    const quellen = ["scripts/avatars/chibi.mjs", "scripts/avatars/parts.mjs"].concat(
      readdirSync("scripts/avatars/figuren").map((d) => `scripts/avatars/figuren/${d}`),
    );
    const arten = new Set(
      quellen.flatMap((q) => [...readFileSync(q, "utf8").matchAll(/(?:lose\(|art[:=]?\s*=?\s*)"([a-z]+)"/g)].map((m) => m[1]!)),
    );
    expect(arten.size).toBeGreaterThan(10);
    for (const art of arten) expect(figur(art).schwung, art).not.toBeNull();
  });
});
