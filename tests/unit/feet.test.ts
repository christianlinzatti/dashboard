import { describe, expect, it } from "vitest";
import { Group, Object3D, Vector3 } from "three";
import { findLegs, MAX_PULL, settleFeet, solveKnee, type FeetState } from "@/components/stage/feet";

/** Figur mit einem Bein: Hüfte 0,9 m, Oberschenkel 0,42, Unterschenkel 0,4, Fußgelenk 0,08 über dem Boden */
function figure() {
  const group = new Group();
  const root = new Object3D();
  const hips = new Object3D();
  hips.position.set(0, 0.9, 0);
  const up = new Object3D();
  up.name = "LeftUpLeg";
  const leg = new Object3D();
  leg.name = "LeftLeg";
  leg.position.set(0, -0.42, 0.01);
  const foot = new Object3D();
  foot.name = "LeftFoot";
  foot.position.set(0, -0.4, -0.01);
  group.add(root);
  root.add(hips);
  hips.add(up);
  up.add(leg);
  leg.add(foot);
  const s: FeetState = { legs: findLegs(root), ankle: 0.08, lastT: null };
  /** wie der Mixer je Bild: Animation setzt die Gelenke neu (die IK des letzten Bildes ist weg) */
  const animate = () => [up, leg, foot].forEach((o) => o.quaternion.identity());
  return { group, root, hips, foot, s, animate };
}
const world = (o: Object3D) => o.getWorldPosition(new Vector3());

describe("Fußkontakt (components/stage/feet.ts)", () => {
  it("Knie-Lösung: Glieder behalten ihre Länge, Knie bleibt in seiner Ebene", () => {
    const hip = new Vector3(0, 0.9, 0);
    const target = new Vector3(0.15, 0.1, 0.05);
    const knee = solveKnee(hip, target, 0.42, 0.4, new Vector3(0, 0.5, 0.2));
    expect(knee.distanceTo(hip)).toBeCloseTo(0.42, 4);
    expect(knee.distanceTo(target)).toBeCloseTo(0.4, 4);
    expect(knee.z).toBeGreaterThan(0.05); // Knie zeigt weiter nach vorn (wie vorher)
  });

  it("aufgesetzter Fuß bleibt stehen, während die Hüfte weiterwandert", () => {
    const { group, root, foot, s, animate } = figure();
    settleFeet(s, group, root, 0, 0, 0, true);
    const planted = world(foot);
    for (let f = 1; f <= 6; f++) {
      animate();
      root.position.x = 0.02 * f; // Animation „auf der Stelle“: Hüfte (und mit ihr der Fuß) gleitet
      settleFeet(s, group, root, 0, 0, f * 16, true);
      expect(world(foot).distanceTo(planted)).toBeLessThan(0.01);
    }
  });

  it("lässt los, wenn das Bein sich überstrecken müsste – und setzt an der neuen Stelle wieder auf", () => {
    const { group, root, foot, s, animate } = figure();
    settleFeet(s, group, root, 0, 0, 0, true);
    root.position.x = MAX_PULL + 0.1;
    for (let t = 16; t <= 400; t += 16) {
      animate();
      settleFeet(s, group, root, 0, 0, t, true);
    }
    expect(world(foot).x).toBeCloseTo(MAX_PULL + 0.1, 2);
  });

  it("dreht mit der Drehbühne: der gehaltene Punkt wandert mit dem Podest", () => {
    const { group, root, foot, s, animate } = figure();
    group.position.set(1, 0, 0);
    settleFeet(s, group, root, 0, 0, 0, true);
    // Podest dreht um 0,2 rad: Figur samt Platz dreht mit
    const a = 0.2;
    group.position.set(Math.cos(a), 0, -Math.sin(a));
    group.rotation.y = a;
    animate();
    settleFeet(s, group, root, 0, a, 16, true);
    const want = new Vector3(Math.cos(a), 0, -Math.sin(a));
    expect(Math.hypot(world(foot).x - want.x, world(foot).z - want.z)).toBeLessThan(0.02);
  });

  it("Bodenausgleich: eingesunkene Figur wird angehoben", () => {
    const { group, root, foot, s } = figure();
    root.position.y = -0.05; // Fußgelenk 5 cm zu tief
    settleFeet(s, group, root, 0, 0, 0, false);
    expect(world(foot).y).toBeCloseTo(0.08, 3);
  });

  it("Sprung in der Songzeit (Spulen) lässt los", () => {
    const { group, root, s, animate } = figure();
    settleFeet(s, group, root, 0, 0, 1000, true);
    expect(s.legs[0]!.lock).not.toBeNull();
    settleFeet(s, group, root, 0, 0, 5000, true);
    expect(s.legs[0]!.lock).not.toBeNull(); // neu gesetzt an der aktuellen Stelle
    root.position.x = 0.1;
    animate();
    settleFeet(s, group, root, 0, 0, 9000, true);
    expect(world(s.legs[0]!.foot).x).toBeCloseTo(0.1, 3);
  });
});
