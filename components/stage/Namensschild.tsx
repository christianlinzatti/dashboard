"use client";

import { useCallback, useEffect, useRef, type ReactNode, type Ref } from "react";
import { Html } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Vector3, type Camera, type Object3D } from "three";
import { amOberenRand, beiZeilen, folge, schildZeilen, weicheAus } from "@/lib/stage/schild";
import { useNameSteht } from "../show/eroeffnung-anzeige";
import { schildZiel, type Schildplatz } from "./figur/schildplatz";
import { TARGET_HEIGHT } from "./types";

const ORT = new Vector3();
const PLATZ = new Vector3();

/** Schild mit dem Namen über einer Figur: läuft mit dem Kopf mit und weicht der Schrift oben links aus (lib/stage/schild.ts) */
export function Namensschild({
  farbe,
  testId,
  versteckt,
  schildRef,
  ueber,
  children,
}: {
  farbe: string;
  testId: string;
  /** erst zeigen, wenn jemand `display` über `schildRef` einschaltet */
  versteckt?: boolean;
  schildRef?: Ref<HTMLSpanElement>;
  /** Kopf der Figur (null: das Schild bleibt über dem Standplatz) */
  ueber: Schildplatz | null;
  children: ReactNode;
}) {
  const nameSteht = useNameSteht();
  const invalidate = useThree((s) => s.invalidate);
  const huelle = useRef<HTMLDivElement>(null);
  const mass = useRef({ breite: 0, hoehe: 0 });
  // angehaltene Szene: es kommen nur einzelne Bilder, das Schild muss gleich am Ziel sein
  const steht = useThree((s) => s.frameloop === "demand");
  const lauf = useRef<{ versatz: ReturnType<typeof folge>; ms: number } | null>(null);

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

  const platz = useCallback(
    (el: Object3D, camera: Camera, size: { width: number; height: number }) => {
      const hoch = (p: Vector3) => ((1 - p.y) * size.height) / 2;
      let gelenk = -Infinity;
      ORT.setFromMatrixPosition(el.matrixWorld);
      if (ueber) {
        // gedämpft wird nur, was der Tanz tut – geht die Figur über die Bühne, geht das Schild ohne Verzug mit
        PLATZ.copy(ORT);
        schildZiel(ueber, ORT).sub(PLATZ);
        const jetzt = performance.now();
        const versatz = folge(lauf.current?.versatz ?? null, [ORT.x, ORT.y, ORT.z], jetzt - (lauf.current?.ms ?? jetzt), steht);
        lauf.current = { versatz, ms: jetzt };
        ORT.set(...versatz).add(PLATZ);
        gelenk = hoch(
          PLATZ.copy(ORT)
            .setY(ORT.y - ueber.ueber)
            .project(camera),
        );
      }
      ORT.project(camera);
      const x = ((ORT.x + 1) * size.width) / 2;
      const { y, deckkraft } = weicheAus(
        [x, amOberenRand(hoch(ORT), gelenk, mass.current.hoehe)],
        mass.current,
        schildZeilen(),
        gelenk,
      );
      if (huelle.current) huelle.current.style.opacity = String(deckkraft);
      return [x, y];
    },
    [ueber, steht],
  );

  return (
    <Html position={[0, TARGET_HEIGHT + 0.05, 0]} center zIndexRange={[10, 0]} pointerEvents="none" calculatePosition={platz}>
      <div ref={eingehaengt} className={nameSteht ? "invisible" : undefined}>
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
