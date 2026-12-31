"use client";

import { useCallback, useEffect, useRef, type ReactNode, type Ref } from "react";
import { Html } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Vector3, type Camera, type Object3D } from "three";
import { beiZeilen, schildZeilen, weicheAus } from "@/lib/stage/schild";
import { useEroeffnung } from "../show/eroeffnung-anzeige";
import { TARGET_HEIGHT } from "./types";

const ORT = new Vector3();

/** Schild mit dem Namen über einer Figur; weicht der Schrift oben links aus (lib/stage/schild.ts) */
export function Namensschild({
  farbe,
  testId,
  versteckt,
  schildRef,
  children,
}: {
  farbe: string;
  testId: string;
  /** erst zeigen, wenn jemand `display` über `schildRef` einschaltet */
  versteckt?: boolean;
  schildRef?: Ref<HTMLSpanElement>;
  children: ReactNode;
}) {
  const eroeffnung = useEroeffnung()?.laeuft;
  const invalidate = useThree((s) => s.invalidate);
  const huelle = useRef<HTMLDivElement>(null);
  const mass = useRef({ breite: 0, hoehe: 0 });

  // das Schild hängt erst nach dem Rendern ein – bei angehaltener Szene käme danach kein Bild mehr, das es zeigt
  const eingehaengt = useCallback(
    (el: HTMLDivElement | null) => {
      huelle.current = el;
      if (!el) return;
      const waechter = new ResizeObserver(() => {
        mass.current = { breite: el.offsetWidth, hoehe: el.offsetHeight };
        invalidate();
      });
      waechter.observe(el);
      return () => waechter.disconnect();
    },
    [invalidate],
  );
  useEffect(() => beiZeilen(() => invalidate()), [invalidate]);

  const platz = useCallback((el: Object3D, camera: Camera, size: { width: number; height: number }) => {
    ORT.setFromMatrixPosition(el.matrixWorld).project(camera);
    const x = ((ORT.x + 1) * size.width) / 2;
    const { y, deckkraft } = weicheAus([x, ((1 - ORT.y) * size.height) / 2], mass.current, schildZeilen());
    if (huelle.current) huelle.current.style.opacity = String(deckkraft);
    return [x, y];
  }, []);

  return (
    <Html position={[0, TARGET_HEIGHT + 0.05, 0]} center zIndexRange={[10, 0]} pointerEvents="none" calculatePosition={platz}>
      <div ref={eingehaengt} className={eroeffnung ? "invisible" : undefined}>
        <span
          ref={schildRef}
          className="block whitespace-nowrap rounded-full px-3 py-1 text-[clamp(11px,1.8vmin,18px)] font-bold text-black shadow"
          style={{ background: farbe, ...(versteckt && { display: "none" }) }}
          data-testid={testId}
        >
          {children}
        </span>
      </div>
    </Html>
  );
}
