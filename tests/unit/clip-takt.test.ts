import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { unpackClip, type PackedClip } from "@/lib/dance/clip-pack";
import { WALK_CLIP, WALK_CLIP_SECONDS } from "@/lib/dance/evaluate";
import { MIXAMO, mixamoById, mixamoClips } from "@/lib/dance/mixamo";
import { restFromGltf, type Sampled } from "@/lib/dance/retarget";
import { aufDenSchlag, bewegungOf, groessterRuck, schlagLage, taktFps } from "@/scripts/mixamo/takt";

/**
 * Tänze auf dem Schlag (scripts/mixamo/takt.ts): bis Dezember 2026 war das Tempo beim Umwandeln verkehrt herum
 * umgerechnet – ein Tanz mit 100 BPM lief langsamer statt schneller, und fast alle Aufnahmen tanzten neben dem Takt.
 */
const datei = (id: string) =>
  JSON.parse(readFileSync(join(process.cwd(), "public/animations", `${id}.json`), "utf8")) as PackedClip;

const rest = (() => {
  const dir = join(process.cwd(), "avatars");
  const b = readFileSync(
    join(
      dir,
      readdirSync(dir).find((f) => f.endsWith(".glb"))!,
    ),
  );
  return restFromGltf(JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")));
})();

function geladen(id: string): Sampled {
  const p = datei(id);
  const clip = unpackClip(p);
  const werte = (name: string, size: number) =>
    Float32Array.from(clip.tracks.find((t) => t.name === name)!.values.slice(0, p.frames * size));
  return {
    fps: p.fps,
    frames: p.frames,
    rotations: new Map(p.bones.map((b) => [b, werte(`${b}.quaternion`, 4)])),
    hips: werte("Hips.position", 3),
  };
}

/** `mal` Durchgänge hintereinander, um `um` Bilder später begonnen */
function wiederholt(s: Sampled, mal: number, um: number): Sampled {
  const nimm = (a: Float32Array, size: number) =>
    Float32Array.from({ length: s.frames * mal * size }, (_, i) => a[(i + um * size) % (s.frames * size)]!);
  return {
    fps: s.fps,
    frames: s.frames * mal,
    rotations: new Map([...s.rotations].map(([n, a]) => [n, nimm(a, 4)])),
    hips: nimm(s.hips, 3),
  };
}

describe("Clips liegen im Raster der Bühne", () => {
  it("jeder Tanz: ein Schlag dauert genau eine halbe Sekunde", () => {
    const daneben = mixamoClips
      .map((c) => ({ id: c.id, schlagS: datei(c.id).frames / datei(c.id).fps / c.beats! }))
      .filter((c) => Math.abs(c.schlagS - 0.5) > 0.0005);
    expect(daneben).toEqual([]);
  });

  it("was nicht getanzt wird (Gehen, Reden, Stehen), läuft in der Geschwindigkeit der Aufnahme", () => {
    const andere = MIXAMO.filter((c) => c.file && c.skip && !c.id.startsWith("Eigen_"));
    expect(andere.length).toBeGreaterThan(50);
    expect(andere.filter((c) => datei(c.id).fps !== 30).map((c) => c.id)).toEqual([]);
  });

  it("Gehen: die Schrittlänge rechnet mit der Dauer aus der Datei", () => {
    const p = datei(WALK_CLIP);
    expect(WALK_CLIP_SECONDS).toBeCloseTo(p.frames / p.fps, 3);
  });

  it("Songs mit bekanntem Tempo: Thriller 118 BPM, Gangnam Style 132 BPM", () => {
    expect(Math.abs(mixamoById.get("Mixamo_ThrillerPart1")!.detectedBpm! - 118)).toBeLessThan(2);
    expect(Math.abs(mixamoById.get("Mixamo_Gangnam")!.detectedBpm! - 132)).toBeLessThan(2);
  });
});

describe("Schlag in der Bewegung finden", () => {
  it("selbst gebaute Tänze beginnen auf dem Schlag – die Messung findet ihn dort", () => {
    const lagen = mixamoClips
      .filter((c) => c.id.startsWith("Eigen_"))
      .map((c) => schlagLage(bewegungOf(geladen(c.id), rest), c.beats!))
      .filter((l) => l.deutlich >= 0.08);
    expect(lagen.length).toBeGreaterThan(60);
    expect(lagen.filter((l) => Math.abs(l.lage) <= 0.1).length / lagen.length).toBeGreaterThan(0.9);
  });

  it("falsches Tempo und falscher Einstieg werden gerichtet", () => {
    const tanz = geladen("Eigen_Boxfuss");
    // als wäre er mit 90 BPM aufgenommen, vier Durchgänge, drei Zehntel Schlag zu spät begonnen, für 100 BPM gehalten
    const aufnahme = { ...wiederholt(tanz, 4, Math.round((0.3 * tanz.frames) / 8)), fps: (tanz.fps * 90) / 120 };
    const dauer = aufnahme.frames / aufnahme.fps;
    const r = aufDenSchlag(aufnahme, Math.round((dauer * 100) / 60 / 4) * 4, rest);
    expect(r.geschnitten).toBe(true);
    expect(Math.abs(r.bpm - 90)).toBeLessThan(1);
    expect(r.beats % 4).toBe(0);
    expect(Math.abs(schlagLage(bewegungOf(r.loop, rest), r.beats).lage)).toBeLessThan(0.1);
    expect(r.loop.frames / taktFps(r.loop.frames, r.beats)).toBeCloseTo(r.beats / 2, 6);
    // von Hand eingetragenes Tempo gilt, gedreht wird trotzdem
    expect(aufDenSchlag(aufnahme, 36, rest, true)).toMatchObject({ beats: 36, geschnitten: false });
    expect(aufDenSchlag(aufnahme, 32, rest, true).versatz).not.toBe(0);
  });

  it("wer schon richtig liegt, bleibt unverändert", () => {
    const tanz = geladen("Eigen_Boxfuss");
    const r = aufDenSchlag(tanz, 8, rest);
    expect(r.loop.frames).toBe(tanz.frames);
    expect(Math.abs(r.versatz)).toBeLessThan(0.05);
  });

  it("Sprung in der Schleife: nur ein einzelner Ausreißer zählt, schnelle Bewegung nicht", () => {
    const kreis = (n: number, r: number) =>
      Array.from(
        { length: n },
        (_, i) => new Vector3(Math.cos((2 * Math.PI * i) / n) * r, Math.sin((2 * Math.PI * i) / n) * r, 0),
      );
    expect(groessterRuck([kreis(12, 1)])).toBeLessThan(0.01);
    const kaputt = kreis(60, 1).slice(0, 50);
    expect(groessterRuck([kaputt])).toBeGreaterThan(0.7);
  });
});
