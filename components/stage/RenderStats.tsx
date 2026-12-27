"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Light, Object3D, Scene, Skeleton, SkinnedMesh, WebGLRenderer } from "three";

/** Zählung über alle Durchgänge eines Bildes (Nachbearbeitung, Live-Bildschirme) statt nur des letzten */
function countWholeFrames(gl: WebGLRenderer, on: boolean) {
  gl.info.autoReset = !on;
}

/** Höchstwert in einem data-Attribut ablegen (das teuerste Bild seit dem Laden zählt) */
function keepMax(d: DOMStringMap, key: string, value: number) {
  if (value > Number(d[key] ?? 0)) d[key] = String(value);
}

/**
 * Zeichenaufrufe, Dreiecke und Partikel (Punkte) am Canvas (Leistungswächter in der CI, Debug): das teuerste Bild
 * seit dem Laden – reproduzierbar, auch wenn eine angehaltene Szene nur wenige Bilder zeichnet und Modelle erst nach
 * und nach kommen.
 */
function publish(gl: WebGLRenderer) {
  const { calls, triangles, points } = gl.info.render;
  const d = gl.domElement.dataset;
  keepMax(d, "drawcalls", calls);
  keepMax(d, "triangles", triangles);
  keepMax(d, "particles", points);
  gl.info.reset();
}

/**
 * Lichtquellen und Figuren in der Szene: Jedes Licht kostet in jedem beleuchteten Pixel (three rechnet alle Lichter im
 * Shader), jede Figur Animation und Zeichenaufrufe. Gezählt werden sichtbare Lichter und Figuren (je Skelett eine, Kostüme zählen nicht mit).
 */
function sceneCounts(scene: Object3D) {
  let lights = 0;
  const skeletons = new Set<Skeleton>();
  scene.traverseVisible((o) => {
    if ((o as Light).isLight) lights++;
    const m = o as SkinnedMesh;
    if (m.isSkinnedMesh && !m.userData.kostuem) skeletons.add(m.skeleton);
  });
  return { lights, avatars: skeletons.size };
}

/** so oft werden Lichter und Figuren gezählt (Bilder) – ein Durchlauf der Szene ist billig, aber nicht jedes Bild nötig */
const COUNT_EVERY = 30;

/**
 * Misst, was ein Bild höchstens kostet: Zeichenaufrufe, Dreiecke, Partikel, Lichter und Figuren – anders als die
 * Bildrate auf jedem Rechner gleich (auch ohne GPU in der CI) und genau das, was einen Raspberry Pi bremst.
 */
export function RenderStats() {
  const gl = useThree((s) => s.gl);
  const frame = useRef(0);
  useEffect(() => {
    countWholeFrames(gl, true);
    return () => countWholeFrames(gl, false);
  }, [gl]);
  // vor allen anderen: Werte des vorigen Bildes ablegen, dann für dieses Bild neu zählen
  useFrame(({ gl: r, scene }) => {
    publish(r);
    // anfangs jedes Bild (eine angehaltene Szene zeichnet nur wenige, Figuren kommen nach und nach), danach seltener
    const n = frame.current++;
    if (n > COUNT_EVERY && n % COUNT_EVERY !== 0) return;
    const { lights, avatars } = sceneCounts(scene as Scene);
    keepMax(r.domElement.dataset, "lights", lights);
    keepMax(r.domElement.dataset, "avatars", avatars);
  }, -1000);
  return null;
}
