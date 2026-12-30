"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Aufloesung, MessNachricht } from "@/lib/hardware/messung";
import type { Quality } from "@/lib/stage/quality";

/** so lange darf der Rahmen schweigen; länger als seine eigene Frist (Messbuehne.tsx) und als eine Minute im Dauertest */
const STILLE_MS = 120_000;

/** Bühne in der gewählten Auflösung über der ganzen Seite, verkleinert, falls das Fenster kleiner ist; unten der Stand */
export function Rahmen({
  aufloesung: { breite, hoehe, echt },
  stufe,
  art = "",
  lauf = 0,
  onNachricht,
  onStumm,
  children,
}: {
  aufloesung: Aufloesung;
  stufe: Quality;
  /** weitere Angaben für den Rahmen, z. B. `&dauer=1` */
  art?: string;
  /** jeder Lauf lädt die Bühne frisch, auch mit denselben Angaben */
  lauf?: number;
  onNachricht: (m: MessNachricht) => void;
  onStumm: () => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0);
  // immer die neueste Fassung, ohne die Frist bei jedem Rendern neu zu stellen
  const melde = useRef({ onNachricht, onStumm });
  useEffect(() => {
    melde.current = { onNachricht, onStumm };
  });

  useEffect(() => {
    const passend = () => setScale(Math.min(1, window.innerWidth / breite, window.innerHeight / hoehe));
    passend();
    window.addEventListener("resize", passend);
    return () => window.removeEventListener("resize", passend);
  }, [breite, hoehe]);

  useEffect(() => {
    let wache: ReturnType<typeof setTimeout>;
    // im Hintergrund zeichnet der Browser nicht: dann ist Stille richtig
    const stelle = () => {
      clearTimeout(wache);
      wache = setTimeout(() => (document.hidden ? stelle() : melde.current.onStumm()), STILLE_MS);
    };
    // der Bildschirm soll nicht ausgehen; der Browser gibt die Sperre frei, sobald das Fenster verdeckt ist
    let sperre: Promise<WakeLockSentinel | undefined> | undefined;
    const wach = () => {
      if (document.hidden) return;
      stelle();
      sperre = navigator.wakeLock?.request("screen").catch(() => undefined);
    };
    const hoeren = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as MessNachricht | null;
      if (!m?.messung) return;
      stelle();
      melde.current.onNachricht(m);
    };
    stelle();
    wach();
    document.addEventListener("visibilitychange", wach);
    window.addEventListener("message", hoeren);
    return () => {
      clearTimeout(wache);
      document.removeEventListener("visibilitychange", wach);
      window.removeEventListener("message", hoeren);
      void sperre?.then((s) => s?.release());
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-black" data-testid="hardware-lauf">
      <div style={{ width: breite * scale, height: hoehe * scale }}>
        <iframe
          key={`${stufe}${art}${lauf}`}
          ref={frame}
          src={`/messung?stufe=${stufe}${art}${echt ? "&dpr=echt" : ""}`}
          title="Bühne des Hardware-Tests"
          tabIndex={-1}
          className="pointer-events-none origin-top-left border-0"
          style={{ width: breite, height: hoehe, transform: `scale(${scale})` }}
        />
      </div>
      <div className="fixed inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-3 bg-black p-3 text-white">
        {children}
      </div>
    </div>
  );
}
