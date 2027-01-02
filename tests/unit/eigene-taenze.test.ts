import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { unpackClip, packClip, type PackedClip } from "@/lib/dance/clip-pack";
import { mixamoFileById, mixamoById, mixamoForEnergy, mixamoGenreBias, nurStilClips } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { restFromGltf } from "@/lib/dance/retarget";
import { CLIP_TRAITS } from "@/lib/dance/traits";
import { fixtures } from "@/lib/song-context/fixtures";
import { istWeihnachtslied } from "@/lib/song-context/weihnachtslied";
import type { SongStatic } from "@/lib/song-context/schema";
import { berechne, BILDER_JE_SCHLAG } from "../../scripts/eigene-taenze/figur";
import { DISCOFOX, EIGENE_TAENZE, REGGAETON, SAMBA } from "../../scripts/eigene-taenze/taenze";
import { DISCO, DNB, ROCKNROLL, WIEGEN } from "../../scripts/eigene-taenze/taenze-club";
import { GOTHIC, INDIE, INDUSTRIAL } from "../../scripts/eigene-taenze/taenze-dunkel";
import { DIRIGENT, HULA, MARSCH, MUSICAL, WEIHNACHT } from "../../scripts/eigene-taenze/taenze-schau";
import { BHANGRA, COUNTRY, SEEMANN, SIRTAKI } from "../../scripts/eigene-taenze/taenze-regionen";
import { AFRO, GOSPEL, REGGAE, SKA } from "../../scripts/eigene-taenze/taenze-welt";
import { BOXFUSS, MILLY, TWOSTEP } from "../../scripts/eigene-taenze/taenze-rap-rock";
import { CLUBSCHRITT, LICHTFENSTER, PROPELLER, RAVEBOXEN } from "../../scripts/eigene-taenze/taenze-rave";
import { ELLBOGEN, HACKENSPITZE, TEKKSTAMPFEN, TEKKWIPPEN } from "../../scripts/eigene-taenze/taenze-hardtekk";
import { ANSAGE, CABBAGE, DAB, TOPROCK } from "../../scripts/eigene-taenze/taenze-rap";
import { BASSLAUF, KLATSCHEN, MIKROSTAENDER, MOSHEN } from "../../scripts/eigene-taenze/taenze-deutschrock";
import { DACH, ROGER, WOAH } from "../../scripts/eigene-taenze/taenze-rap-refrain";
import { dreherWinkel, FAEUSTE, HAEMMERN, SEITKICK, SPRUNG_LANDUNG } from "../../scripts/eigene-taenze/taenze-refrain";
import { NUR_RAP } from "@/lib/dance/rap";
import { RAVE, RAVEHAENDE, RAVEWIEGEN } from "../../scripts/eigene-taenze/taenze-techno";
import { findSource } from "../../scripts/mixamo/convert";
import { KREIS_CLIP } from "@/lib/stage/kreistanz";
import { POLONAISE_CLIP } from "@/lib/stage/polonaise";
import { RAND_CLIP } from "@/lib/stage/cypher";
import { RUNTER_CLIP } from "@/lib/stage/pits";
import { RUDER_CLIP } from "@/lib/stage/rudern";
import { LINE_CLIP } from "@/lib/stage/linedance";
import { PAAR_CLIPS } from "@/lib/stage/paartanz";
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
    // Kreistanz, Polonaise, Line Dance, Paartanz, Cypher-Rand und „Alle runter“ laufen nur auf ihrem Weg und sind darum nicht vermessen
    if ([KREIS_CLIP, POLONAISE_CLIP, LINE_CLIP, RAND_CLIP, RUNTER_CLIP, RUDER_CLIP, ...PAAR_CLIPS].includes(t.id))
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
    ["Eigen_Sirtaki", SIRTAKI, 0.72],
    ["Eigen_Seemann", SEEMANN, 0.75],
    ["Eigen_Bhangra", BHANGRA, 0.72],
    ["Eigen_Country", COUNTRY, 0.7],
    ["Eigen_RockNRoll", ROCKNROLL, 0.72],
    ["Eigen_Disco", DISCO, 0.68],
    ["Eigen_DrumAndBass", DNB, 0.42],
    ["Eigen_Wiegen", WIEGEN, 1],
    ["Eigen_Weihnacht", WEIHNACHT, 0.7],
    ["Eigen_Dirigent", DIRIGENT, 1],
    ["Eigen_Musical", MUSICAL, 0.72],
    ["Eigen_Marsch", MARSCH, 0.95],
    ["Eigen_Hula", HULA, 0.6],
    ["Eigen_Gothic", GOTHIC, 0.75],
    ["Eigen_Industrial", INDUSTRIAL, 0.62],
    ["Eigen_Indie", INDIE, 0.65],
    ["Eigen_Toprock", TOPROCK, 0.62],
    ["Eigen_Dab", DAB, 0.6],
    ["Eigen_CabbagePatch", CABBAGE, 0.6],
    ["Eigen_Ansage", ANSAGE, 0.75],
    ["Eigen_RogerRabbit", ROGER, 0.62],
    ["Eigen_DachHoch", DACH, 0.6],
    ["Eigen_Woah", WOAH, 0.6],
    ["Eigen_Haemmern", HAEMMERN, 0.6],
    ["Eigen_FaeusteHoch", FAEUSTE, 0.6],
    ["Eigen_Basslauf", BASSLAUF, 0.72],
    ["Eigen_Klatschen", KLATSCHEN, 0.7],
    ["Eigen_Moshen", MOSHEN, 0.8],
    ["Eigen_Rave", RAVE, 0.78],
    ["Eigen_RaveHaende", RAVEHAENDE, 0.78],
    ["Eigen_RaveWiegen", RAVEWIEGEN, 0.8],
    ["Eigen_RaveBoxen", RAVEBOXEN, 0.62],
    ["Eigen_Clubschritt", CLUBSCHRITT, 0.7],
    ["Eigen_Propeller", PROPELLER, 0.72],
    ["Eigen_Lichtfenster", LICHTFENSTER, 0.7],
    ["Eigen_TekkStampfen", TEKKSTAMPFEN, 0.46],
    ["Eigen_EllbogenPumpen", ELLBOGEN, 0.55],
    ["Eigen_TekkWippen", TEKKWIPPEN, 0.6],
  ] as const)("%s: ein Fuß steht immer, ein stehender Fuß rutscht nicht", (id, schritte, dauer) => {
    const t = EIGENE_TAENZE.find((x) => x.id === id)!;
    // unmittelbar vor der Landung noch in der Luft, danach am Platz
    for (const s of schritte) {
      const [vor, nach] = [t.pose((s.at - (s.dauer ?? dauer) / 2 + 8) % 8).fuesse, t.pose(s.at).fuesse];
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

  it("Jumpstyle: auf jedem Schlag trägt genau ein Bein, das andere schwingt; dazwischen sind beide in der Luft", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Jumpstyle")!;
    for (let b = 0; b < 8; b++) {
      const [unten, oben] = [pose(b).fuesse.Left, pose(b).fuesse.Right].sort((a, c) => a.y! - c.y!);
      expect(unten!.y!, `Schlag ${b}`).toBeLessThan(1e-6);
      expect(oben!.y!, `Schlag ${b}`).toBeGreaterThan(0.25);
      expect(Math.abs(oben!.z), `Schlag ${b}`).toBeGreaterThan(0.4);
      expect(Math.min(pose(b + 0.6).fuesse.Left.y!, pose(b + 0.6).fuesse.Right.y!), `nach Schlag ${b}`).toBeGreaterThan(0.05);
    }
  });

  it("Tekk-Stampfen: drei schnelle Tritte auf drei und sieben, danach beginnt der andere Fuß", () => {
    expect(TEKKSTAMPFEN.map((s) => s.at)).toEqual([0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7]);
    TEKKSTAMPFEN.forEach((s, i) => expect(s.fuss === TEKKSTAMPFEN.at(i - 1)!.fuss, `Tritt ${i}`).toBe(false));
  });

  it("Hacken-Spitze: Ferse vorn auf dem Schlag, Spitze hinten – erst im Schlag, dann im halben; ein Bein trägt immer", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_HackenSpitze")!;
    for (const s of ["Left", "Right"] as const)
      for (const [at, stelle] of HACKENSPITZE[s]) {
        const f = pose(at).fuesse[s];
        if (stelle === "H") expect([at % 1, f.z > 0.3, f.spitze! < -0.4], `${s} ${at}`).toEqual([0, true, true]);
        if (stelle === "S") expect([f.z < -0.25, f.spitze! > 0.8], `${s} ${at}`).toEqual([true, true]);
      }
    expect([1, 3, 4.5, 6.5].map((b) => Math.min(pose(b).fuesse.Left.z, pose(b).fuesse.Right.z) < -0.25)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    for (let b = 0; b < 8; b += 0.05) {
      const { Left, Right } = pose(b).fuesse;
      expect(Math.min(Math.hypot(Left.z, Left.y!), Math.hypot(Right.z, Right.y!)), `Schlag ${b}`).toBeLessThan(0.01);
    }
  });

  it("Doppelkick: zweimal dasselbe Bein nach vorn, dann ein Tritt, dann das andere; das Standbein bleibt am Boden", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Doppelkick")!;
    for (const [v, kickt, steht] of [
      [0, "Right", "Left"],
      [2, "Left", "Right"],
      [4, "Right", "Left"],
      [6, "Left", "Right"],
    ] as const) {
      for (const at of [v, v + 0.5]) {
        expect(pose(at).fuesse[kickt].z, `Kick ${at}`).toBeGreaterThan(0.4);
        expect(pose(at).fuesse[steht].y!, `Standbein ${at}`).toBeLessThan(0.01);
      }
      // dazwischen zieht das Knie zurück, auf dem nächsten Schlag stehen beide
      expect(pose(v + 0.25).fuesse[kickt].z).toBeLessThan(pose(v).fuesse[kickt].z - 0.1);
      for (const s of [kickt, steht]) expect(pose(v + 1).fuesse[s].y!, `Tritt ${v + 1}`).toBeLessThan(0.01);
    }
  });

  it("Hardtekk-Tänze: eng am Körper und auch bei 200 BPM nicht gehetzt (Hände und Füße höchstens so schnell wie beim Hakken)", () => {
    const schnellste = (id: string, wo: "fuesse" | "haende") => {
      const { pose } = EIGENE_TAENZE.find((x) => x.id === id)!;
      const ort = (b: number, s: "Left" | "Right") => {
        const p = pose(b % 8);
        return wo === "fuesse" ? [p.fuesse[s].x, p.fuesse[s].y ?? 0, p.fuesse[s].z] : [...p.haende[s].ort];
      };
      let max = 0;
      for (let i = 0; i < 120; i++)
        for (const s of ["Left", "Right"] as const)
          max = Math.max(max, Math.hypot(...ort(i / 15, s).map((a, c) => a - ort((i + 1) / 15, s)[c]!)));
      return max;
    };
    const fuss = schnellste("Eigen_Hakken", "fuesse");
    for (const id of ["TekkStampfen", "HackenSpitze", "Doppelkick", "EllbogenPumpen", "TekkWippen"].map((n) => `Eigen_${n}`)) {
      expect(schnellste(id, "fuesse"), id).toBeLessThan(fuss);
      // 0,16 m je Fünfzehntelschlag sind bei 200 BPM 8 m/s
      expect(schnellste(id, "haende"), id).toBeLessThan(0.16);
      const { pose } = EIGENE_TAENZE.find((x) => x.id === id)!;
      for (let b = 0; b < 8; b += 0.1)
        for (const h of Object.values(pose(b).haende))
          expect([h.raum, Math.abs(h.ort[0]) < 0.42, h.ort[1] < 0.42], `${id} ${b}`).toEqual(["brust", true, true]);
    }
  });

  it("Hakken: auf jedem Schlag ein gestreckter Kick im Wechsel, das andere Bein trägt", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Hakken")!;
    for (let b = 0; b < 8; b++) {
      const { fuesse } = pose(b);
      const [kick, traegt] = b % 2 ? [fuesse.Left, fuesse.Right] : [fuesse.Right, fuesse.Left];
      expect(kick.z, `Schlag ${b}`).toBeGreaterThan(0.45);
      expect(traegt.y!, `Schlag ${b}`).toBeLessThan(1e-6);
      // zum halben Schlag steht der Kickfuß wieder
      expect((b % 2 ? pose(b + 0.5).fuesse.Left : pose(b + 0.5).fuesse.Right).y!).toBeLessThan(1e-6);
    }
  });

  it("Running Man: vorn aufsetzen, am Boden zurückgleiten, dann Knie hoch; ein Fuß ist immer unten", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_RunningMan")!;
    for (let b = 0; b < 8; b++) {
      const [vorn, hinten] = b % 2 ? (["Left", "Right"] as const) : (["Right", "Left"] as const);
      expect(pose(b).fuesse[vorn].z, `Schlag ${b}`).toBeGreaterThan(0.2);
      expect(pose(b + 0.95).fuesse[vorn].z, `Schlag ${b}`).toBeLessThan(-0.15);
      expect(pose(b + 0.5).fuesse[vorn].y!, `Schlag ${b}`).toBe(0);
      expect(pose(b + 0.5).fuesse[hinten].y!, `Schlag ${b}`).toBeGreaterThan(0.25);
    }
  });

  it("T-Step: wandert vier Schläge nach rechts und vier zurück, der freie Fuß tippt auf jedem Schlag neben dem Standbein auf", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_TStep")!;
    expect(pose(0).huefte.x - pose(4).huefte.x).toBeGreaterThan(0.5);
    for (let b = 0; b < 8; b++) {
      const { Left, Right } = pose(b).fuesse;
      expect(Math.max(Left.y!, Right.y!), `Schlag ${b}`).toBeLessThan(1e-6);
      expect(Left.x - Right.x, `Schlag ${b}`).toBeCloseTo(0.3, 6);
      expect((b < 4 ? pose(b + 0.5).fuesse.Left : pose(b + 0.5).fuesse.Right).y!, `Schlag ${b}`).toBeGreaterThan(0.25);
    }
  });

  it("Boxen: auf jedem Schlag eine Faust, erst nach vorn, dann nach oben", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_RaveBoxen")!;
    for (let b = 0; b < 8; b++) {
      const h = pose(b).haende;
      const [faust, deckung] = b % 2 ? [h.Left.ort, h.Right.ort] : [h.Right.ort, h.Left.ort];
      if (b >= 1 && b <= 3) expect(faust[2] - deckung[2], `Schlag ${b}`).toBeGreaterThan(0.2);
      if (b >= 5 && b <= 6) expect(faust[1] - deckung[1], `Schlag ${b}`).toBeGreaterThan(0.25);
    }
  });

  it("Shoot: drei Kicks rechts, landen, drei Kicks links, landen; Trap-Sprung: beide Füße landen auf jedem Schlag", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Shoot")!;
    for (const [s, schlaege] of [
      ["Right", [1, 2, 3]],
      ["Left", [5, 6, 7]],
    ] as const)
      for (const b of schlaege) {
        const { fuesse } = pose(b);
        expect(fuesse[s].z, `Schlag ${b}`).toBeGreaterThan(0.45);
        expect(fuesse[s === "Right" ? "Left" : "Right"].y!, `Schlag ${b}`).toBeLessThan(1e-6);
      }
    for (const b of [0, 4]) expect(Math.max(pose(b).fuesse.Left.y!, pose(b).fuesse.Right.y!), `Schlag ${b}`).toBeLessThan(1e-6);
    const sprung = EIGENE_TAENZE.find((x) => x.id === "Eigen_TrapSprung")!;
    for (let b = 0; b < 8; b++) {
      expect(Math.max(sprung.pose(b).fuesse.Left.y!, sprung.pose(b).fuesse.Right.y!), `Schlag ${b}`).toBeLessThan(1e-6);
      expect(Math.min(sprung.pose(b + 0.6).fuesse.Left.y!, sprung.pose(b + 0.6).fuesse.Right.y!)).toBeGreaterThan(0.15);
    }
  });

  it("Dab: die Pose steht auf der Vier nach links, auf der Acht nach rechts; B-Boy-Stand: die Arme sind verschränkt", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Dab")!;
    const [links, rechts] = [pose(3).haende, pose(7).haende];
    // beide Hände auf derselben Seite, die gestreckte weit außen
    expect(links.Left.ort[0]).toBeGreaterThan(0.5);
    expect(links.Right.ort[0]).toBeGreaterThan(0.1);
    expect(rechts.Right.ort[0]).toBeLessThan(-0.5);
    expect(rechts.Left.ort[0]).toBeLessThan(-0.1);
    const stand = EIGENE_TAENZE.find((x) => x.id === "Eigen_BBoyStand")!.pose(2).haende;
    expect(stand.Left.ort[0]).toBeLessThan(0);
    expect(stand.Right.ort[0]).toBeGreaterThan(0);
  });

  it("Raise the Roof: auf jedem Schlag schieben beide Hände hoch; Woah: rollt und steht auf drei und sieben still; Harlem Shake: im Wechsel", () => {
    const pose = (id: string) => EIGENE_TAENZE.find((x) => x.id === `Eigen_${id}`)!.pose;
    const weg = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));
    for (let b = 0; b < 8; b++) {
      const [auf, zwischen] = [pose("DachHoch")(b).haende, pose("DachHoch")(b + 0.5).haende];
      for (const s of ["Left", "Right"] as const) {
        expect(auf[s].ort[1] - zwischen[s].ort[1], `Schlag ${b}`).toBeGreaterThan(0.15);
        // gebeugt und neben dem Kopf, nie gestreckt
        expect(auf[s].ort[1]).toBeLessThan(0.65);
      }
      // der Oberkörper liegt auf jedem Schlag auf der anderen Seite
      expect(pose("HarlemShake")(b).brust[2] * (b % 2 ? 1 : -1), `Schlag ${b}`).toBeGreaterThan(0.1);
    }
    for (const b of [2.4, 6.4]) {
      const rollt = weg(pose("Woah")(b - 1).haende.Left.ort, pose("Woah")(b - 0.8).haende.Left.ort);
      const steht = weg(pose("Woah")(b).haende.Left.ort, pose("Woah")(b + 0.2).haende.Left.ort);
      expect(rollt, `vor ${b}`).toBeGreaterThan(4 * steht);
    }
  });

  it("Kreuzsprung: auf jedem Schlag gelandet, im Wechsel breit und überkreuz; Seitkick: ein Bein trägt, das andere kickt zur Seite", () => {
    const pose = (id: string) => EIGENE_TAENZE.find((x) => x.id === `Eigen_${id}`)!.pose;
    for (let b = 0; b < 8; b++) {
      const { Left, Right } = pose("KreuzSprung")(b).fuesse;
      expect(Math.max(Left.y!, Right.y!), `Schlag ${b}`).toBeLessThan(1e-6);
      if (b % 2) expect(Left.x, `Schlag ${b}`).toBeLessThan(Right.x - 0.1);
      else expect(Left.x, `Schlag ${b}`).toBeGreaterThan(Right.x + 0.4);
      // gekreuzt steht immer ein Fuß klar vor dem anderen, abwechselnd
      if (b % 2) expect((Right.z - Left.z) * (b % 4 === 1 ? 1 : -1)).toBeGreaterThan(0.2);
      const kick = pose("Seitkick")(b).fuesse;
      const [frei, traegt] = SEITKICK[b] === "Left" ? [kick.Left, kick.Right] : [kick.Right, kick.Left];
      expect(traegt.y!, `Schlag ${b}`).toBeLessThan(1e-6);
      expect(frei.y!, `Schlag ${b}`).toBeGreaterThan(0.2);
      expect(Math.abs(frei.x), `Schlag ${b}`).toBeGreaterThan(0.5);
    }
  });

  it("Hämmern: auf dem Schlag ist die Faust unten; Fäuste hoch: immer beide Arme zusammen und steil, nie einer allein", () => {
    const pose = (id: string) => EIGENE_TAENZE.find((x) => x.id === `Eigen_${id}`)!.pose;
    for (let b = 0; b < 8; b++) {
      const { haende } = pose("Haemmern")(b);
      expect(Math.min(haende.Left.ort[1], haende.Right.ort[1]), `Schlag ${b}`).toBeLessThan(0);
      if (b >= 5 && b < 7) expect(Math.max(haende.Left.ort[1], haende.Right.ort[1]), `Schlag ${b}`).toBeLessThan(0);
    }
    for (let b = 0; b < 8; b += 0.1) {
      const { Left, Right } = pose("FaeusteHoch")(b).haende;
      expect(Left.ort[1]).toBeCloseTo(Right.ort[1], 6);
      // wer oben ist, ist steil oben: kaum noch nach vorn
      if (Left.ort[1] > 0.55) expect(Left.ort[2], `Schlag ${b}`).toBeLessThan(0.27);
    }
    for (const b of [0, 2, 4, 6, 7]) expect(pose("FaeusteHoch")(b).haende.Left.ort[1], `Schlag ${b}`).toBeGreaterThan(0.6);
  });

  it("Gitarrensprung: landet auf eins und fünf, kurz davor sind beide Füße hoch in der Luft; Gitarrendreher: einmal ganz herum", () => {
    const sprung = EIGENE_TAENZE.find((x) => x.id === "Eigen_Gitarrensprung")!.pose;
    for (const at of SPRUNG_LANDUNG) {
      expect(Math.max(sprung(at).fuesse.Left.y!, sprung(at).fuesse.Right.y!), `Schlag ${at}`).toBeLessThan(1e-6);
      const luft = sprung((at + 7.4) % 8).fuesse;
      expect(Math.min(luft.Left.y!, luft.Right.y!), `vor ${at}`).toBeGreaterThan(0.3);
      // die Beine sind dabei weit auseinander
      expect(Math.abs(luft.Left.z - luft.Right.z), `vor ${at}`).toBeGreaterThan(0.3);
    }
    expect(dreherWinkel(3)).toBe(0);
    expect(dreherWinkel(7.5)).toBeCloseTo(2 * Math.PI, 6);
  });

  it("Kniefall: unten ruht das rechte Knie tief am Boden, das Becken weit unter dem Stand; Windmühle: die Hand schlägt unten in die Saiten", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Kniefall")!;
    for (const b of [2, 3, 4, 5]) {
      expect(pose(b).huefte.y, `Schlag ${b}`).toBeLessThan(0.62);
      expect(pose(b).fuesse.Right.z).toBeCloseTo(-0.5);
    }
    expect(pose(0).huefte.y).toBeGreaterThan(0.84);
    const muehle = EIGENE_TAENZE.find((x) => x.id === "Eigen_Windmuehle")!.pose;
    for (const b of [0, 2, 4, 5, 6]) expect(muehle(b).haende.Right.ort[1], `Schlag ${b}`).toBeCloseTo(-0.24);
    for (const b of [1, 3, 4.5, 5.5, 7]) expect(muehle(b).haende.Right.ort[1], `Schlag ${b}`).toBeCloseTo(0.56);
  });

  it("Mikroständer: ein Fuß steht immer flach, die Hände halten den Ständer übereinander", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Mikrostaender")!;
    for (const s of MIKROSTAENDER) expect(pose(s.at).fuesse[s.fuss].z, `Schlag ${s.at}`).toBeCloseTo(s.z);
    for (let b = 0; b < 8; b += 0.1)
      expect(Math.min(pose(b).fuesse.Left.y!, pose(b).fuesse.Right.y!), `Schlag ${b}`).toBeLessThan(0.02);
    const { Left, Right } = pose(1).haende;
    expect(Math.abs(Left.ort[0] - Right.ort[0])).toBeLessThan(0.1);
    expect(Right.ort[1] - Left.ort[1]).toBeGreaterThan(0.1);
  });

  it("Klatschen: die Hände treffen sich auf zwei und vier über dem Kopf, dazwischen sind sie weit auseinander", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Klatschen")!;
    const weit = (b: number) => pose(b).haende.Left.ort[0] - pose(b).haende.Right.ort[0];
    for (const b of [1, 3, 5, 7]) expect(weit(b), `Schlag ${b}`).toBeLessThan(0.1);
    for (const b of [0, 2, 4, 6]) expect(weit(b), `Schlag ${b}`).toBeGreaterThan(0.8);
  });

  it("Polka: hüpft nach jedem dritten Schritt mit hohem Knie und wandert dabei hin und her", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Polka")!;
    for (const [at, frei, traegt, seite] of [
      [1.5, "Right", "Left", 1],
      [3.5, "Left", "Right", -1],
    ] as const)
      for (const b of [at, at + 4]) {
        expect(pose(b).fuesse[traegt].y!, `Schlag ${b}`).toBeGreaterThan(0.05);
        expect(pose(b).fuesse[frei].y!, `Schlag ${b}`).toBeGreaterThan(0.2);
        expect(pose(b).huefte.x * seite, `Schlag ${b}`).toBeGreaterThan(0.1);
      }
    // sonst steht immer ein Fuß
    for (const b of [0, 0.5, 1, 2, 2.5, 3]) expect(Math.min(pose(b).fuesse.Left.y!, pose(b).fuesse.Right.y!)).toBeLessThan(0.01);
  });

  it.each([
    ["Eigen_Polka", ["polka", "oberkrainer", "Volkstümliche Musik", "kölsch", "klezmer"]],
    ["Eigen_Sirtaki", ["greek pop", "laiko", "balkan brass", "Turkish Pop", "klezmer"]],
    ["Eigen_Seemann", ["sea shanty", "shanties", "pirate metal"]],
    ["Eigen_Bhangra", ["bhangra", "bollywood", "punjabi pop", "hindi"]],
    ["Eigen_Country", ["country", "bluegrass", "americana", "honky-tonk"]],
    ["Eigen_RockNRoll", ["rock'n'roll", "Rock ’n’ Roll", "rock-n-roll", "Rock & Roll", "rockabilly", "boogie woogie", "doo-wop"]],
    ["Eigen_Disco", ["disco", "nu-disco", "italo disco"]],
    ["Eigen_DrumAndBass", ["drum and bass", "Drum & Bass", "drum'n'bass", "dnb", "liquid dnb", "jungle"]],
    ["Eigen_Jumpstyle", ["hardstyle", "gabber", "hands up", "hardtekk"]],
    ["Eigen_Wiegen", ["blues", "acoustic", "singer-songwriter", "chanson", "bossa nova", "lo-fi"]],
  ] as const)("%s in jeder Schreibweise seiner Musik, sonst nicht", (id, genres) => {
    for (const g of genres) expect([...nurStilClips([g])], g).toContain(id);
    for (const g of ["pop", "rock", "indie rock", "schlager", "discofox", "jazz", "soul", "techno", "hip hop", "j-pop", "house"])
      expect([...nurStilClips([g])], g).not.toContain(id);
  });

  // gezählt: zu diesen Musikrichtungen fand der Katalog früher keinen einzigen passenden Tanz
  it("kein Genre ohne passenden Tanz", () => {
    const genres =
      "polka|oberkrainer|volkstümliche musik|kölsch|balkan|klezmer|greek|gypsy|bollywood|bhangra|punjabi|hindi|sea shanty|shanty|" +
      "bluegrass|americana|blues|acoustic|singer-songwriter|chanson|bossa nova|lo-fi|boogie woogie|doo-wop|motown|big band|charleston|" +
      "drum and bass|dnb|jungle|dubstep|trance|psytrance|hardstyle|hands up|new wave|neue deutsche welle|ndw|darkwave|" +
      "cha cha|mambo|merengue|kizomba|zouk|soca|calypso|kuduro|opera|children's music|kinderlieder|" +
      "christmas|weihnachtslieder|soundtrack|filmmusik|musical|marching band|hawaiian|mpb|gothic|industrial|ambient|alternative|80s";
    const ohne = genres
      .split("|")
      .filter(
        (g) => !mixamoGenreBias([g]).some((id) => mixamoForEnergy(2, [g]).includes(id) || mixamoForEnergy(1, [g]).includes(id)),
      );
    expect(ohne).toEqual([]);
  });

  it("Rap und Deutschrock: eigene Tänze in jeder Schreibweise", () => {
    const im = (genre: string) => [...nurStilClips([genre])].sort();
    const rap = [...NUR_RAP, "Eigen_MillyRock", "Eigen_Rap", "Eigen_TwoStep"].sort();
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
    const neu =
      "Basslauf FaeusteHoch Gitarrendreher Gitarrensprung Guertel Klatschen Kniefall Luftschlagzeug Mikrostaender Moshen Schal Windmuehle"
        .split(" ")
        .map((n) => `Eigen_${n}`);
    const haerte = [...neu, ...rock, "Eigen_Boxfuss", "Eigen_Hymne"].sort();
    const deutsch = [...haerte, "Eigen_Pogo"].sort();
    for (const g of ["deutschrock", "German Rock", "deutschpunk", "german alternative rock", "german pop punk"])
      expect(im(g), g).toEqual(deutsch);
    // Neue Deutsche Härte ist Metal: ohne Pogo, auch unter der Abkürzung
    for (const g of ["neue deutsche härte", "ndh", "german metal"]) expect(im(g), g).toEqual(haerte);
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
    expect(im("volksmusik")).toEqual(["Eigen_Polka", "Eigen_Schunkeln", "Eigen_Stampfen"]);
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
    for (const g of ["dubstep", "salsa", "mambo", "latin pop"]) expect(im(g), g).toEqual([]);
    for (const e of [0, 1, 2, 3] as const)
      expect(mixamoForEnergy(e, ["house", "dance pop"]).filter((c) => c.startsWith("Eigen_"))).toEqual([]);
    expect(mixamoForEnergy(3, ["schlager"])).toContain("Eigen_Discofox");
  });

  it("Filmmusik: die rechte Hand schlägt den Vierertakt – ab, zur Mitte, nach außen, auf; die linke hebt die Streicher", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Dirigent")!;
    const [ab, mitte, aussen, auf] = [0, 1, 2, 3].map((b) => pose(b).haende.Right.ort);
    expect(Math.min(mitte![1], aussen![1], auf![1])).toBeGreaterThan(ab![1] + 0.1);
    expect(mitte![0]).toBeGreaterThan(ab![0] + 0.1);
    expect(aussen![0]).toBeLessThan(ab![0] - 0.2);
    expect(auf![1]).toBeGreaterThan(aussen![1] + 0.3);
    // zweiter Takt wie der erste
    for (let b = 0; b < 4; b += 0.25)
      pose(b).haende.Right.ort.forEach((v, i) => expect(pose(b + 4).haende.Right.ort[i]).toBeCloseTo(v, 9));
    expect(pose(6.5).haende.Left.ort[1]).toBeGreaterThan(pose(1).haende.Left.ort[1] + 0.6);
  });

  it("Musical: zwei hohe Kicks auf eins und drei; Marsch: auf jedem halben Schlag ist ein Knie oben", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Musical")!;
    for (const [b, s] of [
      [0, "Right"],
      [2, "Left"],
    ] as const) {
      expect(pose(b).fuesse[s].y!, s).toBeGreaterThan(0.4);
      expect(pose(b).fuesse[s].z, s).toBeGreaterThan(0.6);
    }
    const m = EIGENE_TAENZE.find((x) => x.id === "Eigen_Marsch")!;
    for (let b = 0; b < 8; b++) expect(m.pose(b + 0.5).fuesse[b % 2 ? "Left" : "Right"].y!, `Schlag ${b}`).toBeGreaterThan(0.24);
  });

  it("Ambient: beide Füße bleiben stehen, eine Hand steigt, während die andere sinkt", () => {
    const { pose } = EIGENE_TAENZE.find((x) => x.id === "Eigen_Schweben")!;
    const mitte = pose(1).haende;
    for (let b = 0; b < 8; b += 0.25) {
      const { fuesse, haende } = pose(b);
      expect(fuesse).toEqual(pose(0).fuesse);
      expect(haende.Left.ort[1] + haende.Right.ort[1]).toBeCloseTo(mitte.Left.ort[1] + mitte.Right.ort[1], 9);
    }
  });

  it("Weihnachten, Filmmusik, Gothic und die übrigen: nur bei ihrer Musik", () => {
    const im = (genre: string) => [...nurStilClips([genre])].sort();
    for (const [id, namen] of [
      ["Weihnacht", "christmas|Christmas Music|weihnachtslieder|xmas"],
      ["Dirigent", "soundtrack|Movie Soundtrack|filmmusik|film score"],
      ["Musical", "musical|Broadway|show tunes"],
      ["Marsch", "marching band|marschmusik|brass band"],
      ["Hula", "hawaiian|hula"],
      ["Gothic", "gothic|goth|darkwave|dark wave"],
      ["Industrial", "industrial|EBM|aggrotech"],
      ["Schweben", "ambient|dark ambient|new age"],
      ["Indie", "alternative|Alternative & Indie|indie pop|shoegaze"],
      ["Wiegen", "mpb"],
    ] as const)
      for (const g of namen.split("|")) expect(im(g), g).toEqual([`Eigen_${id}`]);
    expect(im("alternative rock")).toEqual(["Eigen_Headbangen", "Eigen_Indie", "Eigen_Luftgitarre", "Eigen_Rockstampfer"]);
    // tanzen wie ihre große Schwester
    expect(im("alternative hip hop")).toEqual(im("hip hop"));
    expect(im("alternative metal")).toEqual(im("metal"));
    expect(im("filmi")).toEqual(im("bollywood"));
    expect(mixamoGenreBias(["80s"])).toEqual(mixamoGenreBias(["synth"]));
  });

  it("Weihnachtslieder zählen auch am Titel, wenn die Quelle nur Pop nennt", () => {
    for (const title of [
      "Last Christmas",
      "Santa Tell Me",
      "Santa’s Coming for Us",
      "Stille Nacht",
      "Let It Snow!",
      "Feliz Navidad",
    ])
      expect(istWeihnachtslied({ title, genres: ["pop"] }), title).toBe(true);
    for (const title of [
      "Santa Maria",
      "Santa Fe",
      "Santa Monica Dream",
      "Smooth (Santana)",
      "Snow (Hey Oh)",
      "Königin der Nacht",
    ])
      expect(istWeihnachtslied({ title, genres: ["pop"] }), title).toBe(false);
    const pop = Object.values(fixtures).map((s) => ({ ...s, music: { ...s.music, genres: ["pop"] } }));
    const mit = (title: string) => pop.map((s) => eigene({ ...s, track: { ...s.track, title } }));
    expect(mit("Last Christmas").filter((s) => s.has("Eigen_Weihnacht")).length).toBeGreaterThanOrEqual(3);
    expect(mit("Santa Maria").some((s) => s.has("Eigen_Weihnacht"))).toBe(false);
  });

  it.each([
    ..."reggae|ska|irish folk|afrobeats|gospel|deutschrap|deutschrock".split("|").map((g) => [g, 3] as const),
    ..."polka|greek|sea shanty|country|rockabilly|disco|dnb|blues".split("|").map((g) => [g, 3] as const),
    ..."christmas|soundtrack|musical|marching band|hawaiian|gothic|industrial|ambient|alternative"
      .split("|")
      .map((g) => [g, 3] as const),
    // nur in den lauten Teilen, neben vielen anderen passenden Tänzen
    ["bollywood", 2],
    ["hardstyle", 2],
  ] as const)("ein Song mit %s tanzt ihn auch", (genre, mindestens) => {
    const neu = nurStilClips([genre]);
    const songs = Object.values(fixtures).map((s) => eigene({ ...s, music: { ...s.music, genres: [genre] } }));
    expect(songs.filter((s) => [...s].some((c) => neu.has(c))).length).toBeGreaterThanOrEqual(mindestens);
  });

  it("Demos: nur Rock, deutscher Hip-Hop und Techno kennen sie; mit Songtyp Schlager wird geschunkelt oder gefoxt", () => {
    for (const [name, song] of Object.entries(fixtures))
      if (!["funkenflug", "neonlicht", "instrumental"].includes(name)) expect([...eigene(song)], name).toEqual([]);
    const techno = nurStilClips(["techno"]);
    expect([...eigene(fixtures.instrumental!)].every((c) => techno.has(c))).toBe(true);
    const rap = nurStilClips(["hip hop"]);
    expect([...eigene(fixtures.neonlicht!)].every((c) => rap.has(c))).toBe(true);
    const schlager = Object.values(fixtures).map((s) => eigene({ ...s, music: { ...s.music, typ: "schlager" } }));
    expect(schlager.filter((s) => s.size).length).toBeGreaterThanOrEqual(3);
  });

  it("eine heruntergeladene Datei gleichen Namens überschreibt sie nicht", () => {
    expect(findSource(mixamoById.get("Eigen_Discofox")!, ["Discofox.fbx"])).toBeUndefined();
  });
});
