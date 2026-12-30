"use client";

import { useEffect, useState } from "react";
import { aufwand, DIAGNOSE_BUEHNE, DIAGNOSE_MS, DIAGNOSE_STELLEN, FUNKTIONEN } from "@/lib/hardware/diagnose";
import {
  DAUER_VON,
  EINSCHWINGEN_MS,
  geraetAus,
  grafikchip,
  MESS_DEMO,
  MESSDAUER_MS,
  messwert,
  STELLEN,
  type Aufwand,
  type MessNachricht,
  type Messwert,
} from "@/lib/hardware/messung";
import type { ThemeId } from "@/lib/show/auswahl";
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

/**
 * Wie lange ein Bild wirklich Arbeit macht: zeichnet ohne Pause ein Bild nach dem anderen und wartet jedes Mal, bis der Grafikchip fertig ist
 * (`readPixels` kommt erst dann zurück). Sonst wäre auf schnellen Geräten alles gleich: dort begrenzt der Bildschirm auf 60 Bilder, und der
 * Grafikchip taktet herunter, sobald er Pausen hat.
 */
async function missArbeit(canvas: HTMLCanvasElement, ab: AbortSignal, dauerMs: number): Promise<number[] | null> {
  // die Bühne läuft schon, der Teil ist also geladen
  const { advance } = await import("@react-three/fiber");
  const gl = canvas.getContext("webgl2");
  if (!gl) return [];
  const pixel = new Uint8Array(4);
  const fertigGezeichnet = () => {
    const ziel = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ziel);
  };
  const out: number[] = [];
  const ende = performance.now() + dauerMs;
  while (!ab.aborted && performance.now() < ende) {
    // die Seite selbst muss weiterlaufen (Songzeit, Lyrics)
    await new Promise(requestAnimationFrame);
    if (document.hidden) return null;
    const runde = performance.now();
    fertigGezeichnet();
    do {
      const start = performance.now();
      advance(start);
      fertigGezeichnet();
      out.push(performance.now() - start);
    } while (performance.now() - runde < 16);
  }
  return out;
}

/** Springt an eine Stelle im Song und misst ab dort; war das Fenster verdeckt, zählt es nicht und läuft noch einmal */
async function messeAb<T>(vonMs: number, ab: AbortSignal, messung: () => Promise<T | null>): Promise<T | null> {
  while (!ab.aborted) {
    const s = songContext.getState();
    s.setPlayback({ isPlaying: true, positionMs: vonMs, updatedAt: performance.now() });
    s.tick(performance.now());
    await warte(EINSCHWINGEN_MS);
    const wert = ab.aborted ? null : await messung();
    if (wert && !ab.aborted) return wert;
  }
  return null;
}

const bildrate = async (dauerMs: number, ab: AbortSignal) => {
  const abstaende = await miss(ab, dauerMs);
  return abstaende && messwert(abstaende);
};

type MessArt = "stufen" | "dauer" | "diagnose";

/** Bühnenbild wechseln und warten, bis seine Shader übersetzt sind (`ShaderWarmup` schreibt es ans Canvas) */
async function wechsle(id: ThemeId, setBuehne: (id: ThemeId) => void, ab: AbortSignal) {
  setBuehne(id);
  const frist = performance.now() + STARTFRIST_MS;
  while (!buehne()?.dataset.warmup?.includes(`|${id}|`)) {
    if (ab.aborted) return false;
    if (performance.now() > frist) {
      melde({ messung: "fehler", text: "Das Bühnenbild ließ sich nicht wechseln." });
      return false;
    }
    await warte(200);
  }
  return true;
}

async function messe(art: MessArt, setBuehne: (id: ThemeId) => void, ab: AbortSignal) {
  const frist = performance.now() + STARTFRIST_MS;
  let canvas = buehne();
  while (!canvas) {
    if (ab.aborted) return;
    if (performance.now() > frist)
      return melde({ messung: "fehler", text: "Die Bühne ist nicht gestartet. Kann dieser Browser 3D (WebGL)?" });
    await warte(200);
    canvas = buehne();
  }
  // aus dem Kontext der Bühne, ein zweiter ist nicht nötig
  const gl = canvas.getContext("webgl2");
  const geraet = geraetAus(gl ? grafikchip(gl) : "unbekannt");
  if (art === "diagnose") {
    const flaeche = canvas;
    const werte: Aufwand[] = [];
    for (const [nr, { von }] of DIAGNOSE_STELLEN.entries()) {
      melde({ messung: "stelle", nr });
      const wert = await messeAb(von, ab, async () => {
        const rate = await bildrate(DIAGNOSE_MS, ab);
        const zeiten = rate && (await missArbeit(flaeche, ab, DIAGNOSE_MS));
        return zeiten && aufwand(rate.fps, zeiten);
      });
      if (!wert) return;
      werte.push(wert);
    }
    return melde({ messung: "aufwand", werte, geraet });
  }
  if (art === "dauer") {
    melde({ messung: "stelle", nr: 0 });
    // bis die Seite den Rahmen schließt
    for (;;) {
      const wert = await messeAb(DAUER_VON, ab, () => bildrate(60_000 - EINSCHWINGEN_MS, ab));
      if (!wert) return;
      melde({ messung: "minute", wert, geraet });
    }
  }
  const werte: Messwert[] = [];
  for (const [nr, { von, buehne: id }] of STELLEN.entries()) {
    melde({ messung: "stelle", nr });
    if (!(await wechsle(id, setBuehne, ab))) return;
    const wert = await messeAb(von, ab, () => bildrate(MESSDAUER_MS, ab));
    if (!wert) return;
    werte.push(wert);
  }
  melde({ messung: "fertig", werte, geraet });
}

/**
 * Bühne im Rahmen des Hardware-Tests: spielt die Stellen nacheinander und meldet die Bildraten; `dauer`: eine Minute immer wieder;
 * `diagnose`: Arbeit je Bild, auf Wunsch ohne eine Funktion (`ohne`, Kennung aus `FUNKTIONEN`)
 */
export function Messbuehne({ stufe, art, ohne, echt }: { stufe: Quality; art: MessArt; ohne?: string; echt: boolean }) {
  const [id, setId] = useState<ThemeId>(art === "diagnose" ? DIAGNOSE_BUEHNE : STELLEN[0].buehne);
  useEffect(() => {
    const ab = new AbortController();
    void messe(art, setId, ab.signal);
    return () => ab.abort();
  }, [art]);
  return (
    <Dashboard
      demo={MESS_DEMO}
      debug={false}
      quality={stufe}
      ohne={FUNKTIONEN.find((f) => f.id === ohne)?.ab}
      theme={id}
      // ein Pixel der Bühne je Pixel des gewählten Displays, auch auf einem Notebook mit hochauflösendem Bildschirm;
      // für den eigenen Bildschirm („echt“) wie im Betrieb: seine Pixeldichte, höchstens die der Stufe
      dpr={echt ? undefined : 1}
    />
  );
}
