"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AvatarStyle } from "@/lib/avatars/overrides";
import { VORSCHAU_BEREIT, VORSCHAU_MOMENTE, vorschauMomente, vorschauStore, type VorschauStand } from "@/lib/vorschau";

/** so groß rechnet die Bühne im Rahmen (Seitenverhältnis des Touchscreens), dann wird sie auf die Spalte verkleinert */
const BREITE = 960;
const HOEHE = 600;

/**
 * Vorschau der Bühne in den Einstellungen (lib/vorschau.ts): bleibt beim Scrollen oben stehen, jede Änderung ist sofort
 * zu sehen. Startet erst auf Knopfdruck – die 3D-Bühne kostet auf dem Handy Akku.
 */
export function VorschauPanel({ stil }: { stil: AvatarStyle }) {
  const an = vorschauStore((s) => s.an);
  const moment = vorschauStore((s) => s.moment);
  const fakt = vorschauStore((s) => s.fakt);
  const nr = vorschauStore((s) => s.nr);
  const { umschalten, zeige } = vorschauStore.getState();
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  const senden = useCallback(() => {
    const stand: VorschauStand = { vorschau: "stand", moment, stil, nr, ...(fakt ? { fakt } : {}) };
    frame.current?.contentWindow?.postMessage(stand, location.origin);
  }, [moment, stil, nr, fakt]);

  // bei jeder Änderung schicken – und sobald der Rahmen meldet, dass er zuhört
  useEffect(() => {
    if (!an) return;
    senden();
    const hoeren = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if ((e.data as { vorschau?: unknown } | null)?.vorschau === VORSCHAU_BEREIT.vorschau) senden();
    };
    window.addEventListener("message", hoeren);
    return () => window.removeEventListener("message", hoeren);
  }, [an, senden]);

  useEffect(() => {
    const el = box.current;
    if (!an || !el) return;
    const o = new ResizeObserver(() => setScale(el.clientWidth / BREITE));
    o.observe(el);
    return () => o.disconnect();
  }, [an]);

  // Seite verlassen: beim nächsten Mal wieder zu
  useEffect(() => () => vorschauStore.getState().umschalten(false), []);

  if (!an)
    return (
      <button
        type="button"
        className="min-h-14 rounded-2xl bg-white/10 px-5 text-lg font-semibold"
        onClick={() => umschalten(true)}
        data-testid="vorschau-start"
      >
        ▶ Vorschau der Bühne zeigen
      </button>
    );
  return (
    <section
      className="flex flex-col items-center gap-2 rounded-2xl bg-[#17171c] p-2 shadow-2xl"
      aria-label="Vorschau der Bühne"
      data-testid="vorschau"
    >
      <div
        ref={box}
        className="relative w-full max-w-[64dvh] overflow-hidden rounded-xl bg-black"
        style={{ aspectRatio: `${BREITE}/${HOEHE}` }}
      >
        <p className="absolute inset-0 grid place-items-center text-white/60">Die Bühne lädt …</p>
        <iframe
          ref={frame}
          src="/vorschau"
          title="Vorschau der Bühne"
          tabIndex={-1}
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: BREITE, height: HOEHE, transform: `scale(${scale})` }}
        />
      </div>
      <div className="flex flex-wrap justify-center gap-1" role="group" aria-label="Stelle im Song">
        {vorschauMomente.map((m) => (
          <button
            key={m}
            type="button"
            className={`min-h-10 rounded-full px-2.5 text-sm sm:px-3.5 font-semibold ${moment === m ? "bg-white text-black" : "bg-white/10 text-white"}`}
            aria-pressed={moment === m}
            onClick={() => zeige(m)}
            data-testid={`vorschau-${m}`}
          >
            {VORSCHAU_MOMENTE[m].label}
          </button>
        ))}
        <button
          type="button"
          className="min-h-10 rounded-full px-2.5 text-sm text-white/70"
          onClick={() => umschalten(false)}
          aria-label="Vorschau schließen"
          data-testid="vorschau-zu"
        >
          ✕
        </button>
      </div>
    </section>
  );
}
