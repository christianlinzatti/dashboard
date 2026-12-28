"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type InstancedMesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { songContext, useSongContext } from "@/lib/song-context/store";
import { anlaesse, ballonAt, BALLONS, bildPublikumAt } from "@/lib/stage/bild-publikum";
import { flamingoAt, FLAMINGOS } from "@/lib/stage/crowd-props";
import type { Frame } from "../types";

const HIDDEN = new Matrix4().makeScale(0, 0, 0);

function farbig(g: BufferGeometry, farbe: string) {
  const c = new Color(farbe);
  const n = g.getAttribute("position").count;
  g.setAttribute(
    "color",
    new BufferAttribute(
      Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!),
      3,
    ),
  );
  return g;
}

/** Schwimmring-Flamingo, schaut nach +z */
function flamingoGeometry() {
  const rosa = "#ff6fa8";
  return mergeGeometries([
    farbig(new TorusGeometry(0.4, 0.17, 8, 20).rotateX(Math.PI / 2), rosa),
    // Hals: S aus zwei halben Ringen, oben der Kopf mit Schnabel
    farbig(
      new TorusGeometry(0.2, 0.075, 6, 10, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateY(-Math.PI / 2)
        .translate(0, 0.3, 0.42),
      rosa,
    ),
    farbig(new TorusGeometry(0.16, 0.07, 6, 10, Math.PI).rotateY(-Math.PI / 2).translate(0, 0.5, 0.58), rosa),
    farbig(new SphereGeometry(0.12, 10, 8).translate(0, 0.5, 0.75), rosa),
    farbig(new ConeGeometry(0.07, 0.2, 8).rotateX(Math.PI * 0.8).translate(0, 0.4, 0.88), "#1c1720"),
    farbig(new ConeGeometry(0.13, 0.32, 6).rotateX(-Math.PI * 0.3).translate(0, 0.22, -0.5), "#ffb3d0"),
  ])!;
}

/** Luftballon mit Schnur */
const ballonGeometry = () =>
  mergeGeometries([
    farbig(new SphereGeometry(0.17, 12, 10).scale(1, 1.2, 1), "#ffffff"),
    farbig(new CylinderGeometry(0.004, 0.004, 0.5, 3).translate(0, -0.45, 0), "#888888"),
  ])!;

/** Was die Menge zu einem Wandbild steigen lässt (Luftballons) bzw. über den Köpfen trägt (Flamingos am Strand); je ein Zeichenaufruf, nur wenn es vorkommt. */
export function BildProps({ frameRef, accent }: { frameRef: React.RefObject<Frame>; accent: string }) {
  const strand = useSongContext((s) => !!s.song && anlaesse(s.song).strand.length > 0);
  const ballons = useSongContext((s) => !!s.song && anlaesse(s.song).ballons.length > 0);
  return (
    <>
      {strand && <Flamingos frameRef={frameRef} />}
      {ballons && <Ballons frameRef={frameRef} accent={accent} />}
    </>
  );
}

function Flamingos({ frameRef }: { frameRef: React.RefObject<Frame> }) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => flamingoGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const o = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const m = mesh.current;
    const f = frameRef.current;
    const { song } = songContext.getState();
    if (!m) return;
    const da = song && f.playing ? bildPublikumAt(song, f.t).strand : 0;
    m.visible = da > 0.02;
    if (!m.visible) return;
    for (let i = 0; i < FLAMINGOS; i++) {
      const { pos, dreh, kipp } = flamingoAt(i, f.t);
      o.position.set(...pos);
      o.rotation.set(kipp, dreh, kipp * 0.7, "YXZ");
      o.scale.setScalar(da);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, FLAMINGOS]} frustumCulled={false} visible={false}>
      <meshStandardMaterial vertexColors roughness={0.35} emissive="#ff6fa8" emissiveIntensity={0.12} />
    </instancedMesh>
  );
}

function Ballons({ frameRef, accent }: { frameRef: React.RefObject<Frame>; accent: string }) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => ballonGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const o = useMemo(() => new Object3D(), []);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const farben = [accent, "#e8343a", "#ffd23f", "#f5f5f5", "#2f7de1"].map((c) => new Color(c));
    for (let i = 0; i < BALLONS; i++) m.setColorAt(i, farben[i % farben.length]!);
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [accent]);
  useFrame(() => {
    const m = mesh.current;
    const f = frameRef.current;
    const { song } = songContext.getState();
    if (!m) return;
    const strecken = song && f.playing ? anlaesse(song).ballons : [];
    let sichtbar = false;
    for (let i = 0; i < BALLONS; i++) {
      const b = ballonAt(i, f.t, strecken);
      if (!b) {
        m.setMatrixAt(i, HIDDEN);
        continue;
      }
      sichtbar = true;
      o.position.set(...b.pos);
      o.rotation.set(0.12 * Math.sin(f.t / 700 + i), 0, 0.12 * Math.sin(f.t / 900 + i * 2));
      o.scale.setScalar(b.groesse);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.visible = sichtbar;
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, BALLONS]} frustumCulled={false} visible={false}>
      <meshStandardMaterial vertexColors roughness={0.3} emissive="#ffffff" emissiveIntensity={0.06} />
    </instancedMesh>
  );
}
