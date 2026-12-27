"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  NormalBlending,
  SRGBColorSpace,
  type Points,
} from "three";
import type { Frame } from "@/components/stage/types";
import { SCHWAERME, type Form } from "@/lib/dance/eigenheit-teilchen";
import type { Choreography } from "@/lib/dance/typen";
import { eigenheitAt, type EigenMoment } from "@/lib/dance/eigenheiten";

/** Formen in Weiß auf durchsichtigem Grund, 64 × 64 – die Farbe kommt je Teilchen dazu */
const MALE: Record<Form, (c: CanvasRenderingContext2D) => void> = {
  punkt: (c) => verlauf(c, [1, 0.55, 0]),
  wolke: (c) => verlauf(c, [0.75, 0.4, 0]),
  stern: (c) => {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const [r, w] = [i % 2 ? 7 : 30, (i * Math.PI) / 4];
      c.lineTo(32 + r * Math.sin(w), 32 - r * Math.cos(w));
    }
    c.fill();
  },
  herz: (c) => {
    c.beginPath();
    c.moveTo(32, 56);
    c.bezierCurveTo(-8, 28, 12, 2, 32, 19);
    c.bezierCurveTo(52, 2, 72, 28, 32, 56);
    c.fill();
  },
  note: (c) => {
    c.beginPath();
    c.ellipse(18, 50, 9, 7, -0.4, 0, 7);
    c.ellipse(46, 44, 9, 7, -0.4, 0, 7);
    c.fill();
    c.fillRect(23, 12, 4, 38);
    c.fillRect(51, 6, 4, 38);
    c.beginPath();
    c.moveTo(23, 12);
    c.lineTo(55, 5);
    c.lineTo(55, 15);
    c.lineTo(23, 22);
    c.fill();
  },
  flocke: (c) => {
    c.lineWidth = 5;
    c.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const w = (i * Math.PI) / 3;
      c.beginPath();
      c.moveTo(32 - 25 * Math.sin(w), 32 - 25 * Math.cos(w));
      c.lineTo(32 + 25 * Math.sin(w), 32 + 25 * Math.cos(w));
      c.stroke();
    }
  },
  fledermaus: (c) => {
    c.beginPath();
    c.moveTo(32, 26);
    for (const s of [1, -1]) {
      const x = (v: number) => 32 + s * v;
      c.moveTo(32, 46);
      c.lineTo(x(0), 24);
      c.lineTo(x(3), 24);
      c.lineTo(x(5), 17);
      c.lineTo(x(7), 26);
      c.quadraticCurveTo(x(18), 12, x(31), 18);
      c.quadraticCurveTo(x(26), 28, x(27), 38);
      c.quadraticCurveTo(x(19), 31, x(16), 41);
      c.quadraticCurveTo(x(9), 35, x(0), 48);
    }
    c.fill();
  },
  muenze: (c) => {
    c.beginPath();
    c.arc(32, 32, 28, 0, 7);
    c.fill();
    c.globalCompositeOperation = "source-atop";
    c.strokeStyle = "rgb(150 150 150)";
    c.lineWidth = 4;
    c.beginPath();
    c.arc(32, 32, 20, 0, 7);
    c.stroke();
  },
  // schwarze Scheibe mit Rillen, das Etikett trägt die Farbe
  platte: (c) => {
    c.fillStyle = "rgb(26 26 30)";
    c.beginPath();
    c.arc(32, 32, 31, 0, 7);
    c.fill();
    c.strokeStyle = "rgb(92 92 104)";
    c.lineWidth = 1.2;
    for (const r of [17, 21, 25, 29]) {
      c.beginPath();
      c.arc(32, 32, r, 0, 7);
      c.stroke();
    }
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(32, 32, 12, 0, 7);
    c.fill();
    c.fillStyle = "rgb(26 26 30)";
    c.beginPath();
    c.arc(32, 32, 2.5, 0, 7);
    c.fill();
  },
};

function verlauf(c: CanvasRenderingContext2D, stufen: readonly [number, number, number]) {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  stufen.forEach((a, i) => g.addColorStop(i / 2, `rgb(255 255 255 / ${a})`));
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
}

function textur(form: Form) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d");
  if (c) {
    c.fillStyle = c.strokeStyle = "#fff";
    MALE[form](c);
  }
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** three rechnet die Punktgröße ohne Bildwinkel: bei den Brennweiten der Bühne (≈ 36°) ist ein Punkt so viel zu klein */
const PUNKT_MASS = 1 / Math.tan((18 * Math.PI) / 180);

/** Teilchen einer Eigenheit im Raum der Figur; außerhalb des Moments unsichtbar (kein Zeichenaufruf), kein Licht */
export function EigenheitTeilchen({
  choreo,
  moment,
  frameRef,
  height,
}: {
  choreo: Choreography;
  moment: EigenMoment;
  frameRef: RefObject<Frame>;
  height: number;
}) {
  const schwarm = SCHWAERME[moment.art];
  const punkte = useRef<Points>(null);
  const geo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(schwarm.zahl * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(schwarm.zahl * 4), 4));
    return g;
  }, [schwarm]);
  const map = useMemo(() => textur(schwarm.form), [schwarm]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => map.dispose(), [map]);
  const einer = useMemo(() => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, a: 0 }), []);

  useFrame(() => {
    const [p, f] = [punkte.current, frameRef.current];
    if (!p) return;
    const e = f.playing && !f.pause ? eigenheitAt(choreo, f.t) : null;
    p.visible = e?.startMs === moment.startMs;
    if (!e || !p.visible) return;
    const [ort, farbe] = [p.geometry.getAttribute("position"), p.geometry.getAttribute("color")];
    for (let i = 0; i < schwarm.zahl; i++) {
      schwarm.bei(i, e.b, height, einer);
      ort.setXYZ(i, einer.x, einer.y, einer.z);
      farbe.setXYZW(i, einer.r, einer.g, einer.b, einer.a);
    }
    ort.needsUpdate = farbe.needsUpdate = true;
  }, -0.5);

  return (
    <points ref={punkte} geometry={geo} visible={false} frustumCulled={false}>
      <pointsMaterial
        map={map}
        size={schwarm.groesse * PUNKT_MASS}
        vertexColors
        transparent
        depthWrite={false}
        blending={schwarm.leuchtet ? AdditiveBlending : NormalBlending}
        toneMapped={false}
      />
    </points>
  );
}
