"use client";

import { useEffect, useState } from "react";
import { settings } from "@/lib/settings";
import { songContext } from "@/lib/song-context/store";
import { aufnahmeStore, type Auftrag, type Meldung } from "@/lib/video/aufnahme";
import { Stage } from "../dashboard/StageArea";
import { zeichne } from "./zeichne";

const melde = (m: Meldung, transfer: Transferable[] = []) => window.parent.postMessage(m, location.origin, transfer);

/** Bühne im Rahmen: bekommt den fertigen Plan des Songs, zeichnet ihn Bild für Bild und schickt die Datei zurück */
export function Aufnahme() {
  const [auftrag, setAuftrag] = useState<Auftrag | null>(null);

  useEffect(() => {
    if (window.parent === window) return;
    const hoeren = (e: MessageEvent) => {
      const d = e.data as Auftrag | null;
      if (e.origin !== location.origin || e.source !== window.parent || d?.aufnahme !== "start") return;
      settings.getState().hydrate();
      // kein Stroboskop, auch nicht im Licht: wer das Video bekommt, konnte es nicht abschalten (nur in diesem Rahmen)
      settings.setState({ strobe: false });
      aufnahmeStore.setState({ vorlage: d.vorlage });
      const s = songContext.getState();
      s.setSong(d.vorlage.song);
      s.setFrozen(true);
      s.setPlayback({ isPlaying: true, positionMs: d.vonMs, updatedAt: performance.now() });
      s.setLive({ bpm: d.vorlage.bpm });
      s.tick(performance.now());
      setAuftrag(d);
    };
    window.addEventListener("message", hoeren);
    melde({ aufnahme: "bereit" });
    return () => window.removeEventListener("message", hoeren);
  }, []);

  useEffect(() => {
    if (!auftrag) return;
    const ab = new AbortController();
    zeichne(auftrag, (anteil) => melde({ aufnahme: "anteil", anteil }), ab.signal).then(
      (d) => melde({ aufnahme: "fertig", daten: d.buffer }, [d.buffer]),
      (e: unknown) => {
        if (!ab.signal.aborted) melde({ aufnahme: "fehler", text: e instanceof Error ? e.message : "Aufnahme fehlgeschlagen" });
      },
    );
    return () => ab.abort();
  }, [auftrag]);

  const v = auftrag?.vorlage;
  return (
    <main className="fixed inset-0 overflow-hidden bg-black">
      {v && (
        <Stage
          forceQuality={v.qualitaet}
          forceTheme={v.theme}
          forceWeather={v.wetter}
          forceDaylight={v.tageszeit}
          forceEvening={v.phase}
          forceStimmung={v.stimmung}
        />
      )}
    </main>
  );
}
