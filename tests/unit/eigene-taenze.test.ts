import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { unpackClip, packClip, type PackedClip } from "@/lib/dance/clip-pack";
import { mixamoFileById, mixamoById, mixamoForEnergy, nurStilClips } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { restFromGltf } from "@/lib/dance/retarget";
import { CLIP_TRAITS } from "@/lib/dance/traits";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { berechne, BILDER_JE_SCHLAG } from "../../scripts/eigene-taenze/figur";
import { DISCOFOX, EIGENE_TAENZE, REGGAETON, SAMBA } from "../../scripts/eigene-taenze/taenze";
import { AFRO, GOSPEL, REGGAE, SKA } from "../../scripts/eigene-taenze/taenze-welt";
import { BOXFUSS, MILLY, TWOSTEP } from "../../scripts/eigene-taenze/taenze-rap-rock";
import { findSource } from "../../scripts/mixamo/convert";
import { KREIS_CLIP } from "@/lib/stage/kreistanz";
import { POLONAISE_CLIP } from "@/lib/stage/polonaise";
import { LINE_CLIP } from "@/lib/stage/linedance";
import { PAAR_CLIP, PAAR_CLIP_WEIT, TANGO_CLIPS } from "@/lib/stage/paartanz";
import { moveClips } from "@/lib/dance/bewegung";

const grundpose = () => {
  const b = readFileSync(`avatars/${readdirSync("avatars").find((f) => f.endsWith(".glb"))!}`);
  return restFromGltf(JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")));
};
const eigene = (song: SongStatic) =>
  new Set(
    planChoreography(song, song.music.bpmHint ?? 120)
      .phrases.flatMap((p) => Object.values(p.moves).flatMap(moveClips))
      .filter((c) => c.startsWith("Eigen_")),
  );

describe("selbst gebaute Tänze (scripts/eigene-taenze)", () => {
  it.each(EIGENE_TAENZE)("$id: eingecheckte Datei entspricht dem Bauplan (sonst: npm run taenze)", (t) => {
    const neu = unpackClip(packClip(t.id, berechne(grundpose(), t.schlaege, t.pose)));
    const alt = unpackClip(JSON.parse(readFileSync(`public/animations/${t.id}.json`, "utf8")) as PackedClip);
    expect(mixamoFileById.get(t.id)?.beats).toBe(t.schlaege);
    expect(alt.tracks.map((x) => x.name)).toEqual(neu.tracks.map((x) => x.name));
    alt.tracks.forEach((x, i) => {
      const groesste = x.values.reduce((m, v, k) => Math.max(m, Math.abs(v - neu.tracks[i]!.values[k]!)), 0);
      expect(groesste, x.name).toBeLessThan(0.005);
    });
  });

  it.each(EIGENE_TAENZE)("$id: springt nirgends und besteht die Messung", (t) => {
    // Kreistanz, Polonaise, Line Dance und Paartanz laufen nur auf ihrem Weg und sind darum nicht vermessen
    if (
      [KREIS_CLIP, POLONAISE_CLIP, LINE_CLIP, PAAR_CLIP, PAAR_CLIP_WEIT, ...TANGO_CLIPS.eng, ...TANGO_CLIPS.weit].includes(t.id)
    )
      expect(mixamoById.has(t.id)).toBe(false);
    else expect(CLIP_TRAITS[t.id]?.issues).toEqual([]);
    const { rotations, frames } = berechne(grundpose(), t.schlaege, t.pose);
    expect(frames).toBe(t.schlaege * BILDER_JE_SCHLAG);
    // größte Drehung eines Knochens von Bild zu Bild, auch über die Naht der Schleife
    for (const [name, q] of rotations)
      for (let f = 0; f < frames; f++) {
        const g = (f + 1) % frames;
        const dot = [0, 1, 2, 3].reduce((s, c) => s + q[f * 4 + c]! * q[g * 4 + c]!, 0);
        expect(2 * Math.acos(Math.min(1, Math.abs(dot))), `${name} Bild ${f}`).toBeLessThan(0.75);
      }
  });

  it("Discofox: auf jedem Schlag genau ein Schritt, nie zweimal derselbe Fuß ohne Tipp davor", () => {
    expect(DISCOFOX.map((s) => s.at)).toEqual([...Array(12).keys()]);
    DISCOFOX.forEach((s, i) => {
      const davor = DISCOFOX.at(i - 1)!;
      expect(s.fuss === davor.fuss, `Schritt ${i}`).toBe(!!davor.tipp);
    });
  });

  it.each([
    ["Eigen_Samba", SAMBA, 0.45],
    ["Eigen_Reggaeton", REGGAETON, 0.7],
    ["Eigen_Reggae", REGGAE, 0.7],
    ["Eigen_Ska", SKA, 0.95],
    ["Eigen_Afro", AFRO, 0.6],
    ["Eigen_Gospel", GOSPEL, 0.8],
    ["Eigen_TwoStep", TWOSTEP, 0.6],
    ["Eigen_MillyRock", MILLY, 0.5],
    ["Eigen_Boxfuss", BOXFUSS, 0.75],
  ] as const)("%s: ein Fuß steht immer, ein stehender Fuß rutscht nicht", (id, schritte, dauer) => {
    const t = EIGENE_TAENZE.find((x) => x.id === id)!;
    // unmittelbar vor der Landung noch in der Luft, danach am Platz
    for (const s of schritte) {
      const [vor, nach] = [t.pose((s.at - dauer / 2 + 8) % 8).fuesse, t.pose(s.at).fuesse];
      expect(vor[s.fuss].y! - nach[s.fuss].y!, `${s.fuss} ${s.at}`).toBeGreaterThan(0.03);
      expect(Math.hypot(nach[s.fuss].x - s.x, nach[s.fuss].z - s.z)).toBeLessThan(1e-6);
    }
    const boden = t.pose(schritte[0]!.at).fuesse[schritte[0]!.fuss].y!;
    for (let b = 0; b < 8; b += 0.05) {
      const [a, n] = [t.pose(b).fuesse, t.pose((b + 0.02) % 8).fuesse];
      const steht = (["Left", "Right"] as const).filter((s) => a[s].y! <= boden + 1e-6 && n[s].y! <= boden + 1e-6);
      for (const s of steht) expect(Math.hypot(a[s].x - n[s].x, a[s].z - n[s].z)).toBeLessThan(1e-6);
      expect(
        (["Left", "Right"] as const).some((s) => a[s].y! < boden + 0.02),
        `Schlag ${b}`,
      ).toBe(true);
    }
  });

  it("Irischer Stepptanz: der Kick ist hoch und gestreckt, danach steht der Fuß vorn gekreuzt; die Arme bleiben unten", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Irisch")!;
    for (const [at, s, v] of [
      [0, "Right", -1],
      [4, "Left", 1],
    ] as const) {
      const kick = pose(at).fuesse[s];
      expect(kick.y!).toBeGreaterThan(0.4);
      expect(kick.z).toBeGreaterThan(0.5);
      expect(pose(at + 1).fuesse[s].x * v).toBeLessThan(0);
      expect(pose(at + 1).fuesse[s].z).toBeGreaterThan(0.1);
    }
    for (let b = 0; b < 8; b += 0.25) {
      const { fuesse, haende } = pose(b);
      expect(Math.min(fuesse.Left.y!, fuesse.Right.y!), `Schlag ${b}`).toBeLessThan(0.05);
      expect(haende.Left.ort[1]).toBeLessThan(-0.4);
    }
  });

  it("Pogo: beide Füße landen auf jedem Schlag und sind dazwischen in der Luft", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Pogo")!;
    for (let b = 0; b < 8; b++)
      for (const s of ["Left", "Right"] as const) {
        expect(pose(b).fuesse[s].y!, `Schlag ${b}`).toBeLessThan(1e-6);
        expect(pose(b + 0.6).fuesse[s].y!, `nach Schlag ${b}`).toBeGreaterThan(0.15);
      }
  });

  it("Rap und Deutschrock: eigene Tänze in jeder Schreibweise", () => {
    const im = (genre: string) => [...nurStilClips([genre])].sort();
    const rap = ["Eigen_MillyRock", "Eigen_Rap", "Eigen_TwoStep"];
    for (const g of [
      "rap",
      "deutschrap",
      "hip hop",
      "Hip-Hop",
      "hiphop",
      "Hip-Hop/Rap",
      "drill",
      "uk drill",
      "grime",
      "boom bap",
    ])
      expect(im(g), g).toEqual(rap);
    expect(im("trip hop")).toEqual([]);
    // auch die Aufnahmen aus dem Katalog kommen bei anderer Schreibweise
    expect(mixamoForEnergy(2, ["drill"])).toEqual(mixamoForEnergy(2, ["hip hop"]));
    const rock = ["Eigen_Headbangen", "Eigen_Luftgitarre", "Eigen_Rockstampfer"];
    const deutsch = ["Eigen_Boxfuss", "Eigen_Headbangen", "Eigen_Hymne", "Eigen_Luftgitarre", "Eigen_Pogo", "Eigen_Rockstampfer"];
    for (const g of ["deutschrock", "German Rock", "deutschpunk"]) expect(im(g), g).toEqual(deutsch);
    // Neue Deutsche Härte ist Metal: ohne Pogo, auch unter der Abkürzung
    for (const g of ["neue deutsche härte", "ndh"])
      expect(im(g), g).toEqual(["Eigen_Boxfuss", ...rock.slice(0, 1), "Eigen_Hymne", ...rock.slice(1)]);
    expect(im("punk")).toEqual(["Eigen_Headbangen", "Eigen_Luftgitarre", "Eigen_Pogo", "Eigen_Rockstampfer"]);
    // in jeder Energie gibt es einen eigenen, auch in den ruhigen Teilen
    for (const g of ["rap", "deutschrock"])
      for (const e of [0, 1, 2, 3] as const)
        expect(
          mixamoForEnergy(e, [g]).some((c) => c.startsWith("Eigen_")),
          `${g} ${e}`,
        ).toBe(true);
  });

  it("gibt es nur zur passenden Musik", () => {
    const im = (genre: string) => [...nurStilClips([genre])].sort();
    expect(im("schlager")).toEqual(["Eigen_Discofox", "Eigen_Schunkeln"]);
    expect(im("indie rock")).toEqual(["Eigen_Headbangen", "Eigen_Luftgitarre", "Eigen_Rockstampfer"]);
    expect(im("volksmusik")).toEqual(["Eigen_Schunkeln", "Eigen_Stampfen"]);
    expect(im("samba")).toEqual(["Eigen_Samba"]);
    expect(im("reggaeton flow")).toEqual(["Eigen_Reggaeton"]);
    // ganze Wörter: Reggaeton ist kein Reggae, Skate Punk kein Ska, Dubstep kein Dub
    expect(im("roots reggae")).toEqual(["Eigen_Reggae"]);
    expect(im("dub")).toEqual(["Eigen_Reggae"]);
    expect(im("ska")).toEqual(["Eigen_Ska"]);
    expect(im("ska punk")).toContain("Eigen_Ska");
    expect(im("skate punk")).not.toContain("Eigen_Ska");
    expect(im("irish folk")).toEqual(["Eigen_Irisch", "Eigen_Stampfen"]);
    expect(im("afrobeats")).toEqual(["Eigen_Afro"]);
    expect(im("amapiano")).toEqual(["Eigen_Afro"]);
    expect(im("gospel")).toEqual(["Eigen_Gospel"]);
    for (const g of ["dubstep", "salsa", "bossa nova", "latin pop"]) expect(im(g), g).toEqual([]);
    for (const e of [0, 1, 2, 3] as const)
      expect(mixamoForEnergy(e, ["techno", "dance pop"]).filter((c) => c.startsWith("Eigen_"))).toEqual([]);
    expect(mixamoForEnergy(3, ["schlager"])).toContain("Eigen_Discofox");
  });

  it.each(["reggae", "ska", "irish folk", "afrobeats", "gospel", "deutschrap", "deutschrock"])(
    "ein Song mit %s tanzt ihn auch",
    (genre) => {
      const neu = nurStilClips([genre]);
      const songs = Object.values(fixtures).map((s) => eigene({ ...s, music: { ...s.music, genres: [genre] } }));
      expect(songs.filter((s) => [...s].some((c) => neu.has(c))).length).toBeGreaterThanOrEqual(3);
    },
  );

  it("Demos: nur der Rocksong und der deutsche Hip-Hop kennen sie; mit Songtyp Schlager wird geschunkelt oder gefoxt", () => {
    for (const [name, song] of Object.entries(fixtures))
      if (name !== "funkenflug" && name !== "neonlicht") expect([...eigene(song)], name).toEqual([]);
    const rap = nurStilClips(["hip hop"]);
    expect([...eigene(fixtures.neonlicht!)].every((c) => rap.has(c))).toBe(true);
    const schlager = Object.values(fixtures).map((s) => eigene({ ...s, music: { ...s.music, typ: "schlager" } }));
    expect(schlager.filter((s) => s.size).length).toBeGreaterThanOrEqual(3);
  });

  it("eine heruntergeladene Datei gleichen Namens überschreibt sie nicht", () => {
    expect(findSource(mixamoById.get("Eigen_Discofox")!, ["Discofox.fbx"])).toBeUndefined();
  });
});
