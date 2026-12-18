"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type Color, type MeshBasicMaterial, SRGBColorSpace } from "three";
import type { Choreography } from "@/lib/dance/plan";
import { songContext } from "@/lib/song-context/store";
import type { SongStatic } from "@/lib/song-context/schema";
import { tafelAt, type Tafel } from "@/lib/stage/tafel";
import { TRUSS_Z } from "./layout";

/** Farbe der Antwort (wie in der Leuchtschrift) */
const ANSWER_COLOR = "#ffc94d";

/** Zeichnet die Tafel: dunkle Fläche mit Rahmen in der Akzentfarbe, große Schrift in der Mitte (dort, wo jeder Bildschirm sie zeigt) */
function drawTafel(canvas: HTMLCanvasElement, t: Tafel, accent: string) {
  const g = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  g.fillStyle = "rgba(4,4,10,0.93)";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = accent;
  g.lineWidth = 10;
  g.strokeRect(w * 0.2, h * 0.1, w * 0.6, h * 0.8);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const fit = (text: string, start: number, maxW: number) => {
    let size = start;
    g.font = `900 ${size}px system-ui, sans-serif`;
    const tw = g.measureText(text).width;
    if (tw > maxW) size = Math.floor((size * maxW) / tw);
    g.font = `900 ${size}px system-ui, sans-serif`;
    return size;
  };
  const color = t.kind === "ruf" ? ANSWER_COLOR : t.kind === "countdown" ? accent : "#fff";
  if (t.sub) {
    fit(t.sub, 56, w * 0.5);
    g.fillStyle = accent;
    g.fillText(t.sub, w / 2, h * 0.3);
    fit(t.text, 130, w * 0.52);
    g.fillStyle = color;
    g.fillText(t.text, w / 2, h * 0.58);
  } else {
    fit(t.text, t.kind === "countdown" ? 300 : 170, w * 0.52);
    g.fillStyle = color;
    g.fillText(t.text, w / 2, h / 2);
  }
}

/**
 * Stadion-Tafel vor dem Wandbild (Foto, Logo, Canvas): Sprechchor, Titel, Countdown und Antworten groß auf der
 * LED-Wand (lib/stage/tafel.ts). Ein Canvas, neu gezeichnet nur, wenn sich der Text ändert.
 */
export function StadionTafel({
  choreo,
  song,
  accent,
}: {
  choreo: Choreography | null;
  song: Pick<SongStatic, "artists" | "track" | "lyrics">;
  accent: string;
}) {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 450;
    return c;
  }, []);
  const tex = useMemo(() => {
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [canvas]);
  useEffect(() => () => tex.dispose(), [tex]);
  const mat = useRef<MeshBasicMaterial>(null);
  const drawn = useRef("");
  useFrame(() => {
    const m = mat.current;
    if (!m) return;
    const t = choreo ? tafelAt(choreo, song, songContext.getState().positionMs) : null;
    m.visible = !!t && t.amount > 0;
    if (!t || !m.visible) return;
    const key = `${t.kind}|${t.text}|${t.sub ?? ""}|${accent}`;
    if (key !== drawn.current) {
      drawn.current = key;
      drawTafel(canvas, t, accent);
      if (m.map) m.map.needsUpdate = true;
    }
    m.opacity = t.amount;
    // auf dem Schlag heller (über 1 → leuchtet im Nachglühen)
    (m.color as Color).setScalar(1 + 0.6 * t.pulse);
  });
  return (
    <mesh position={[0, 2.3, TRUSS_Z - 0.46]} renderOrder={2}>
      <planeGeometry args={[10, 4.4]} />
      <meshBasicMaterial ref={mat} map={tex} transparent depthWrite={false} toneMapped={false} fog={false} visible={false} />
    </mesh>
  );
}
