"use client";

import type { BuehnenWetter } from "@/lib/stage/weather";
import { useStore } from "zustand";
import { settings } from "@/lib/settings";
import type { EveningPhase } from "@/lib/show/evening";
import type { Handschrift } from "@/lib/dance/typen";
import type { DayPhase } from "@/lib/stage/daylight";
import type { Quality, QualityPreset } from "@/lib/stage/quality";
import type { ThemeId } from "@/lib/show/auswahl";
import { useCanvas } from "../canvas/useCanvas";
import { CanvasBackground } from "../canvas/CanvasBackground";
import { nachladbar } from "../live/nachladbar";
import { Feature } from "./Feature";
import { useShowProfil } from "@/lib/show/use-profil";

export const Stage = nachladbar("Bühne", () => import("../stage/Stage").then((m) => m.Stage), { unentbehrlich: true });

type StageOptions = {
  quality?: Quality;
  dpr?: number;
  ohne?: Partial<QualityPreset>;
  theme?: ThemeId;
  weather?: BuehnenWetter | "aus";
  daylight?: DayPhase;
  evening?: EveningPhase;
  handschrift?: Handschrift;
  stimmung?: number;
  stromausfall?: boolean;
  kostuem?: boolean;
  gast?: boolean;
  publikumsbad?: boolean;
  akustik?: boolean;
  /** Demo: Canvas-Vorschau ohne Spotify, ggf. auf der LED-Wand */
  canvasDemo?: string;
  canvasDemoOnStage?: boolean;
};

/**
 * Bühnen-Container: 3D-Bühne oder – je nach Einstellung – Spotify Canvas als Vollbild bzw. auf der LED-Wand, dazu
 * die Verläufe für die Lesbarkeit der Lyrics. Eigene Fehlergrenze (die Bühne selbst fängt Grafikfehler zusätzlich ab).
 */
export function StageArea({ live, options }: { live: boolean; options: StageOptions }) {
  const { canvasDemo, canvasDemoOnStage } = options;
  // „vollbild“ ersetzt die Bühne, „buehne“ zeigt es auf der LED-Wand (nur bei echter Wiedergabe)
  const canvasMode = useStore(settings, (st) => st.canvas);
  const liveCanvas = useCanvas(canvasMode !== "aus" && live);
  const anyCanvas = canvasDemo
    ? ({ url: canvasDemo, kind: /\.(mp4|webm)$/i.test(canvasDemo) ? "video" : "image" } as const)
    : liveCanvas;
  const onStage = canvasDemo ? !!canvasDemoOnStage : canvasMode === "buehne";
  const canvas = onStage ? null : anyCanvas;
  const wallCanvas = onStage ? anyCanvas : null;
  // Bildmodus: Lyrics im Vordergrund – die Bühne tritt zurück (dunkler); die Bühne im Vordergrund mit schwächerem Verlauf
  const { bildmodus } = useShowProfil();
  return (
    <>
      <Feature name="buehne">
        {canvas ? (
          <CanvasBackground canvas={canvas} />
        ) : (
          <div className="absolute inset-0">
            <Stage
              forceQuality={options.quality}
              forceDpr={options.dpr}
              forceOhne={options.ohne}
              forceTheme={options.theme}
              forceWeather={options.weather}
              forceDaylight={options.daylight}
              wallCanvas={wallCanvas}
              forceEvening={options.evening}
              forceHandschrift={options.handschrift}
              forceStimmung={options.stimmung}
              forceStromausfall={options.stromausfall}
              forceKostuem={options.kostuem}
              forceGast={options.gast}
              forcePublikumsbad={options.publikumsbad}
              forceAkustik={options.akustik}
            />
          </div>
        )}
      </Feature>
      {/* Verlauf für Lesbarkeit der Lyrics vor der 3D-Szene */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgb(0_0_0/0.55)_100%)]" />
      {bildmodus === "lyrics" && (
        <div className="pointer-events-none absolute inset-0 bg-black/35" data-testid="bildmodus-schleier" />
      )}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent ${bildmodus === "buehne" || bildmodus === "hintergrund" ? "h-1/4" : "h-3/5"}`}
      />
    </>
  );
}
