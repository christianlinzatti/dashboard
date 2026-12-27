import { Bone, BufferAttribute, BufferGeometry, Group, MeshStandardMaterial, Skeleton, SkinnedMesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { legeGarderobeAn } from "@/components/stage/figur/garderobe";
import { schwungVon } from "@/components/stage/figur/schwung";
import { rumpfVon } from "@/components/stage/rumpf";
import { avatars } from "@/lib/avatars/catalog";
import { garderobeFor, garderobeText, leuchtenAt } from "@/lib/avatars/garderobe";
import { kostuemStuecke } from "@/lib/avatars/look-override";
import { mergeSkinnedParts } from "@/lib/avatars/merge-parts";
import type { Choreography } from "@/lib/dance/typen";

const song = (genres: string[], mood: "ruhig" | "energetisch" = "energetisch", trackKey = "spotify:x") => ({
  trackKey,
  music: { genres, mood },
});
const saenger = { avatarId: "figur-alex", artistId: "k1" };
const crew = { avatarId: "figur-klara" };

describe("Kostüm passend zum Genre", () => {
  it("wählt nach Genre, Crew einheitlich", () => {
    expect(garderobeFor(song(["german hip hop"]), saenger, "")).toEqual({ stueck: "goldkette", schuhe: true });
    expect(garderobeFor(song(["country"]), crew, "")).toEqual({ stueck: "halstuch", schuhe: false });
    expect(garderobeFor(song(["techno"]), crew, "")?.stueck).toBe("leuchtstreifen");
    expect(garderobeFor(song(["dance pop"]), crew, "")?.stueck).toBe("glitzerjacke");
    expect(garderobeFor(song(["metal"]), crew, "")).toEqual({ schuhe: true });
    expect(garderobeFor(song(["pop"], "ruhig"), crew, "")).toBeNull();
  });

  it("Künstler tragen immer dasselbe, verschiedene Künstler Verschiedenes", () => {
    const von = (id: string) => garderobeFor(song(["indie rock"]), { ...saenger, artistId: id }, "")?.stueck;
    expect(von("a")).toBe(von("a"));
    expect(new Set(Array.from({ length: 20 }, (_, i) => von(`k${i}`)))).toEqual(new Set(["schal", "umhang"]));
  });

  it("Demos bleiben ohne Kostüm, außer man verlangt es", () => {
    const demo = song(["dance pop"], "energetisch", "demo-neonlicht");
    expect(garderobeFor(demo, saenger, "?demo=neonlicht")).toBeNull();
    expect(garderobeFor(demo, saenger, "?garderobe=1")?.stueck).toBe("glitzerjacke");
    expect(garderobeFor(demo, saenger, "?garderobe=umhang")?.stueck).toBe("umhang");
    expect(garderobeFor(demo, saenger, "?garderobe=quatsch")).toBeNull();
  });

  it("nichts über ein volles Kostüm oder einen belegten Hals", () => {
    expect(garderobeFor(song(["jazz"]), { ...saenger, avatarId: "vampir-vlad" }, "")).toBeNull();
    expect(garderobeFor(song(["pop"]), { avatarId: "astro-nova" }, "")).toEqual({ schuhe: true });
    expect(garderobeFor(song(["hip hop"]), { avatarId: "mc-flow" }, "")).toEqual({ schuhe: true });
    expect(garderobeFor(song(["pop"]), { avatarId: "mc-flow" }, "")?.stueck).toBe("glitzerjacke");
  });

  it("der Wunsch aus dem Baukasten gewinnt – auch auf einer Figur mit eigenem Kostüm", () => {
    const mit = (kostuem: "keins" | "schal") => ({ ...saenger, avatarId: "vampir-vlad", look: { kostuem } });
    expect(garderobeFor(song(["pop"]), mit("keins"), "")).toBeNull();
    expect(garderobeFor(song(["pop"]), mit("schal"), "")?.stueck).toBe("schal");
  });

  it("die Ausnahmen nennen nur Figuren, die es gibt", () => {
    const ohne = avatars.filter((a) => !garderobeFor(song(["country"]), { avatarId: a.id }, ""));
    expect(ohne.length).toBe(23);
  });

  it("Debug-Zeile nennt Figur und Stück", () => {
    const s = { ...song(["hip hop"]), cast: [{ ...saenger, role: "lead", position: 0 }] };
    expect(garderobeText(s as unknown as Parameters<typeof garderobeText>[0], "")).toBe("figur-alex Goldkette + Leuchtschuhe");
  });
});

describe("Leuchten im Takt", () => {
  const choreo = (beatMs: number) =>
    ({
      beatMs,
      phrases: [
        { section: "verse", startMs: 0, endMs: 8000, energy: 1 },
        { section: "chorus", startMs: 8000, endMs: 16000, energy: 3 },
      ],
    }) as unknown as Pick<Choreography, "phrases" | "beatMs">;
  it("im Refrain hell auf dem Schlag, in der Strophe nur ein Glimmen", () => {
    const c = choreo(500);
    expect(leuchtenAt(c, 8000, 0)).toBe(1);
    expect(leuchtenAt(c, 8490, 0)).toBeLessThan(0.4);
    expect(leuchtenAt(c, 4000, 0)).toBeLessThan(0.2);
  });
  it("folgt dem gehörten Schlag und flackert bei schnellen Songs nicht", () => {
    expect(leuchtenAt(choreo(500), 8120, 120)).toBe(1);
    // 200 BPM: nur jeder zweite Schlag
    expect(leuchtenAt(choreo(300), 9000 - 300, 0)).toBeLessThan(0.6);
    expect(leuchtenAt(choreo(300), 9000, 0)).toBe(1);
  });
});

/** Einfache Figur: Rumpf und Arme als Röhren aus Eckpunkten, je Teil ein Knochen */
function figur() {
  const root = new Group();
  const bone = (name: string, y: number, x = 0, z = 0) => {
    const b = new Bone();
    b.name = name;
    b.position.set(x, y, z);
    root.add(b);
    return b;
  };
  const bones = [
    bone("Hips", 0.95),
    bone("Chest", 1.25),
    bone("Neck", 1.5),
    bone("LeftArm", 1.42, 0.2),
    bone("LeftHand", 0.9, 0.3),
    bone("LeftFoot", 0.08, 0.1),
  ];
  const teile: Array<[number, number, number, number, number]> = [
    // Knochen, von, bis, Radius, x
    [0, 0.8, 1.05, 0.15, 0],
    [1, 1.05, 1.45, 0.16, 0],
    [2, 1.5, 1.6, 0.06, 0],
    [3, 1.0, 1.4, 0.04, 0.25],
    [4, 0.85, 0.95, 0.04, 0.3],
    [5, 0, 0.1, 0.05, 0.1],
  ];
  const pos: number[] = [];
  const si: number[] = [];
  const sw: number[] = [];
  for (const [b, von, bis, r, x] of teile)
    for (let y = von; y <= bis + 1e-6; y += 0.025)
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        pos.push(x + r * Math.cos(a), y, r * Math.sin(a));
        si.push(b, 0, 0, 0);
        sw.push(1, 0, 0, 0);
      }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("normal", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(si), 4));
  geo.setAttribute("skinWeight", new BufferAttribute(new Float32Array(sw), 4));
  const mesh = new SkinnedMesh(geo, new MeshStandardMaterial({ name: "Test stage suit" }));
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  mergeSkinnedParts(root, (n) => /stage suit/.test(n));
  root.scale.setScalar(1.1);
  root.updateMatrixWorld(true);
  return root;
}

const FORMEN = kostuemStuecke.filter((s) => s !== "glitzerjacke" && s !== "leuchtstreifen");

describe("Kostüm anlegen", () => {
  const anlegen = (stueck: (typeof kostuemStuecke)[number]) => {
    const root = figur();
    const extras = { geometries: [], materials: [] };
    legeGarderobeAn(root, { stueck, schuhe: true }, { rumpf: rumpfVon(root), farbe: "#ff0000", zweit: "#000000" }, extras);
    root.updateMatrixWorld(true);
    return { root, extras, teil: root.getObjectByName("Kostüm") as SkinnedMesh | undefined };
  };

  it.each(FORMEN)("%s: ein Teil, liegt in der Grundhaltung am Körper, folgt der Brust und schwingt", (stueck) => {
    const { root, extras, teil } = anlegen(stueck);
    expect(extras.geometries).toHaveLength(1);
    expect(extras.materials).toHaveLength(1);
    const p = teil!.geometry.getAttribute("position");
    const ort = (i: number) => teil!.getVertexPosition(i, new Vector3()).applyMatrix4(teil!.matrixWorld);
    // Grundhaltung: gebunden genau dort, wo es geschneidert wurde
    let abstand = 0;
    for (let i = 0; i < p.count; i += 7) {
      const v = ort(i);
      abstand = Math.max(abstand, v.distanceTo(new Vector3().fromBufferAttribute(p, i)));
      expect(Math.hypot(v.x, v.z)).toBeLessThan(0.6);
    }
    expect(abstand).toBeLessThan(1e-4);
    const vorher = ort(0);
    root.getObjectByName("Chest")!.position.y += 0.1;
    root.updateMatrixWorld(true);
    expect(ort(0).y - vorher.y).toBeCloseTo(0.11, 4);
    expect(schwungVon(root)).not.toBeNull();
  });

  it("Glitzer nur an Oberkörper und Armen, Leuchten nur an der Sohle", () => {
    const { root, teil } = anlegen("glitzerjacke");
    expect(teil).toBeUndefined();
    let m!: SkinnedMesh;
    root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) m = o as SkinnedMesh;
    });
    const { _ko: ko, _kp: kp, skinIndex } = m.geometry.attributes;
    const knochen = (i: number) => m.skeleton.bones[skinIndex!.getX(i)]!.name;
    const stoff = new Set<string>();
    const sohle = new Set<string>();
    for (let i = 0; i < ko!.count; i++) {
      if (ko!.getX(i)) stoff.add(knochen(i));
      if (ko!.getY(i)) {
        sohle.add(knochen(i));
        expect(kp!.getY(i)).toBeLessThan(0.05);
      }
    }
    expect(stoff).toEqual(new Set(["Chest", "LeftArm"]));
    expect(sohle).toEqual(new Set(["LeftFoot"]));
  });
});
