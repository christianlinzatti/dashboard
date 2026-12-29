"use client";

import { useEffect } from "react";
import {
  DAUER_VON,
  EINSCHWINGEN_MS,
  geraetAus,
  MESS_BUEHNE,
  MESS_DEMO,
  MESSDAUER_MS,
  messwert,
  STELLEN,
  type MessNachricht,
  type Messwert,
} from "@/lib/hardware/messung";
import { songContext } from "@/lib/song-context/store";
import type { Quality } from "@/lib/stage/quality";
import { Dashboard } from "../Dashboard";

const melde = (m: MessNachricht) => window.parent.postMessage(m, location.origin);
const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** ein schwacher Rechner braucht zum Übersetzen der Shader seine Zeit */
const STARTFRIST_MS = 90_000;

const buehne = () =>
  document.body.getAttribute("data-stage-ready") === "true"
    ? document.querySelector<HTMLCanvasElement>("[data-testid=stage] canvas[data-warmup]")
    : null;

/** Name des Grafikchips, aus dem Kontext der Bühne (kein zweiter nötig) */
function grafikchip(canvas: HTMLCanvasElement): string {
  const gl = canvas.getContext("webgl2");
  if (!gl) return "unbekannt";
  const mehr = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(mehr ? mehr.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** Abstände zwischen den Bildern; null, wenn das Fenster zwischendurch im Hintergrund war (dann zeichnet der Browser nicht) */
function miss(ab: AbortSignal, dauerMs: number): Promise<number[] | null> {
  return new Promise((fertig) => {
    const out: number[] = [];
    let gestoert = document.hidden;
    const weg = () => (gestoert = true);
    document.addEventListener("visibilitychange", weg);
    let start = 0;
    let vor = 0;
    const bild = (jetzt: number) => {
      if (vor) out.push(jetzt - vor);
      else start = jetzt;
      vor = jetzt;
      if (!ab.aborted && jetzt - start < dauerMs) return void requestAnimationFrame(bild);
      document.removeEventListener("visibilitychange", weg);
      fertig(gestoert ? null : out);
    };
    requestAnimationFrame(bild);
  });
}

/** Springt an eine Stelle im Song und misst ab dort; war das Fenster verdeckt, zählt es nicht und läuft noch einmal */
async function messeAb(vonMs: number, dauerMs: number, ab: AbortSignal): Promise<Messwert | null> {
  while (!ab.aborted) {
    const s = songContext.getState();
    s.setPlayback({ isPlaying: true, positionMs: vonMs, updatedAt: performance.now() });
    s.tick(performance.now());
    await warte(EINSCHWINGEN_MS);
    const abstaende = ab.aborted ? null : await miss(ab, dauerMs);
    if (abstaende && !ab.aborted) return messwert(abstaende);
  }
  return null;
}

async function messe(dauer: boolean, ab: AbortSignal) {
  const frist = performance.now() + STARTFRIST_MS;
  let canvas = buehne();
  while (!canvas) {
    if (ab.aborted) return;
    if (performance.now() > frist)
      return melde({ messung: "fehler", text: "Die Bühne ist nicht gestartet. Kann dieser Browser 3D (WebGL)?" });
    await warte(200);
    canvas = buehne();
  }
  const geraet = geraetAus(grafikchip(canvas));
  if (dauer) {
    melde({ messung: "stelle", nr: 0 });
    // bis die Seite den Rahmen schließt
    for (;;) {
      const wert = await messeAb(DAUER_VON, 60_000 - EINSCHWINGEN_MS, ab);
      if (!wert) return;
      melde({ messung: "minute", wert, geraet });
    }
  }
  const werte: Messwert[] = [];
  for (const [nr, { von }] of STELLEN.entries()) {
    melde({ messung: "stelle", nr });
    const wert = await messeAb(von, MESSDAUER_MS, ab);
    if (!wert) return;
    werte.push(wert);
  }
  melde({ messung: "fertig", werte, geraet });
}

/** Bühne im Rahmen des Hardware-Tests: spielt die Stellen nacheinander und meldet die Bildraten; `dauer`: eine Minute immer wieder */
export function Messbuehne({ stufe, dauer }: { stufe: Quality; dauer: boolean }) {
  useEffect(() => {
    const ab = new AbortController();
    void messe(dauer, ab.signal);
    return () => ab.abort();
  }, [dauer]);
  // ein Pixel der Bühne je Pixel des gewählten Displays, auch auf einem Notebook mit hochauflösendem Bildschirm
  return <Dashboard demo={MESS_DEMO} debug={false} quality={stufe} theme={MESS_BUEHNE} dpr={1} />;
}
