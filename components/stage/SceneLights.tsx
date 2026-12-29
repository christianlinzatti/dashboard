"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, type DirectionalLight, type HemisphereLight } from "three";
import type { LightFrame } from "@/lib/stage/typen";
import { scheinOf } from "@/lib/stage/fankurve";
import { HOUSE_COLOR } from "@/lib/stage/vorspann";

/**
 * Grundlicht der Szene; dimmt im Blackout vor einem großen Einsatz fast ganz herunter. Im Gegenlicht geht das Licht von
 * vorn ganz aus: die Band steht als Silhouette vor der hellen Wand. Im Vorspann (Saallicht) wird das Grundlicht warm und
 * das Licht von vorn auf die Bühne schwach; in der Umbaupause (Arbeitslicht) bleibt es an und alles ist gut zu sehen.
 */
export function SceneLights({ lightsRef, ground }: { lightsRef: React.RefObject<LightFrame | null>; ground: string }) {
  const hemi = useRef<HemisphereLight>(null);
  const dir = useRef<DirectionalLight>(null);
  const [white, warm, schein] = useMemo(() => [new Color("#ffffff"), new Color(HOUSE_COLOR), new Color()], []);
  useFrame(() => {
    const k = 1 - 0.8 * (lightsRef.current?.blackout ?? 0);
    const back = lightsRef.current?.backlight ?? 0;
    const house = lightsRef.current?.house ?? 0;
    const arbeit = lightsRef.current?.arbeitslicht ?? 0;
    // Blitz, Feuerwerk oder Feuer auf der LED-Wand erhellt die ganze Bühne (lib/stage/bild-licht.ts), Bengalos in der Menge auch
    const bild = scheinOf(lightsRef.current);
    if (hemi.current) {
      hemi.current.intensity = 0.9 * k * (1 - 0.6 * back) * (1 + 0.15 * house + 0.9 * arbeit + 1.6 * bild.level);
      hemi.current.color.copy(white).lerp(warm, house);
      if (bild.level > 0) hemi.current.color.lerp(schein.set(bild.farbe), Math.min(1, 1.2 * bild.level));
    }
    if (dir.current) dir.current.intensity = 1.5 * k * (1 - back) * (1 - 0.7 * house * (1 - arbeit)) * (1 + 0.25 * arbeit);
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#ffffff", ground, 0.9]} />
      <directionalLight ref={dir} position={[3, 5, 4]} intensity={1.5} />
    </>
  );
}
