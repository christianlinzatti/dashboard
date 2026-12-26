"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { QrCode } from "@/components/concerts/QrCode";
import { fehlerText } from "@/lib/net/fehlertext";
import { testBilder, type Auftrag, type Meldung } from "@/lib/video/aufnahme";
import { ladeHoch } from "@/lib/video/hochladen";
import { kodiererWahl, VIDEO_BREITE, VIDEO_HOEHE } from "@/lib/video/kodierer";
import { fundVon, schliesseAb, videoStore, type Fund } from "@/lib/video/store";

/**
 * „Video vom Höhepunkt“: 15 Sekunden ohne Ton, erst jetzt in der Pause gezeichnet (lib/video/moment.ts). Der Rahmen
 * bleibt klein sichtbar – man sieht dem Video beim Entstehen zu, und der Browser bremst ihn nicht als verdeckt aus.
 */
export function KurzvideoShare() {
  const beste = useStore(videoStore, (s) => s.beste);
  const phase = useStore(videoStore, (s) => s.phase);
  const id = useStore(videoStore, (s) => s.id);
  const fehler = useStore(videoStore, (s) => s.fehler);
  const [kann, setKann] = useState(false);
  useEffect(() => {
    // die Musik ist aus: der letzte Song zählt auch
    schliesseAb();
    let da = true;
    void kodiererWahl().then((w) => da && setKann(!!w));
    return () => {
      da = false;
      // es läuft wieder Musik: abbrechen, der Raspberry Pi braucht seine Grafik für die Bühne
      if (videoStore.getState().phase === "zeichnen") videoStore.getState().setze({ phase: "aus", anteil: 0 });
    };
  }, []);
  if (!beste || !kann) return null;
  const titel = beste.vorlage.song.track.title;
  if (phase === "fertig" && id) {
    const url = `${window.location.origin}/video/${id}`;
    return (
      <div className="flex items-center gap-[2vmin]" data-testid="kurzvideo" data-url={url}>
        <QrCode text={url} size="14vmin" label="QR-Code zum Video vom Höhepunkt" />
        <p className="text-[clamp(12px,2vmin,20px)] text-white/80">Scannen – 15 Sekunden „{titel}“, 24 Stunden abrufbar.</p>
      </div>
    );
  }
  if (phase === "zeichnen" || phase === "hochladen") return <Entsteht fund={beste} laedtHoch={phase === "hochladen"} />;
  return (
    <div className="flex items-center gap-[2vmin]">
      <button
        type="button"
        onClick={() => {
          // seit heute Nachmittag liegt der Bildschirm still: der Abend ist vorbei
          if (!fundVon(beste, Date.now())) return videoStore.setState({ beste: null });
          videoStore.getState().setze({ phase: "zeichnen", anteil: 0, fehler: null });
        }}
        className="rounded-full bg-white/15 px-[2.4vmin] py-[1vmin] text-[clamp(12px,2vmin,20px)] font-semibold hover:bg-white/25"
        data-testid="kurzvideo-start"
      >
        🎬 Video vom Höhepunkt
      </button>
      {phase === "fehler" && fehler && (
        <span className="text-[clamp(11px,1.8vmin,18px)] text-red-300" data-testid="kurzvideo-fehler">
          {fehler}
        </span>
      )}
    </div>
  );
}

function Entsteht({ fund, laedtHoch }: { fund: Fund; laedtHoch: boolean }) {
  const anteil = useStore(videoStore, (s) => s.anteil);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => setScale(el.clientWidth / VIDEO_BREITE));
    o.observe(el);
    return () => o.disconnect();
  }, [laedtHoch]);
  const hoeren = useCallback(
    (e: MessageEvent) => {
      const rahmen = frame.current?.contentWindow;
      if (!rahmen || e.origin !== location.origin || e.source !== rahmen) return;
      const m = e.data as Meldung;
      const { setze } = videoStore.getState();
      const scheitert = (text: string) => setze({ phase: "fehler", fehler: text });
      if (m.aufnahme === "bereit") {
        const auftrag: Auftrag = { aufnahme: "start", vorlage: fund.vorlage, vonMs: fund.vonMs, bilder: testBilder() };
        rahmen.postMessage(auftrag, location.origin);
      } else if (m.aufnahme === "anteil") setze({ anteil: m.anteil });
      else if (m.aufnahme === "fehler") scheitert(m.text);
      else if (m.aufnahme === "fertig") {
        setze({ phase: "hochladen" });
        ladeHoch(m.daten).then(
          (id) => setze({ phase: "fertig", id }),
          (err: unknown) => scheitert(fehlerText(err)),
        );
      }
    },
    [fund],
  );
  useEffect(() => {
    window.addEventListener("message", hoeren);
    return () => window.removeEventListener("message", hoeren);
  }, [hoeren]);
  const prozent = Math.round(anteil * 100);
  return (
    <div className="flex items-center gap-[2vmin]" data-testid="kurzvideo-entsteht">
      {!laedtHoch && (
        <div ref={box} className="relative aspect-video w-[24vmin] shrink-0 overflow-hidden rounded-lg bg-black">
          <iframe
            ref={frame}
            src="/aufnahme"
            title="Das Video entsteht"
            tabIndex={-1}
            className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
            style={{ width: VIDEO_BREITE, height: VIDEO_HOEHE, transform: `scale(${scale})` }}
          />
        </div>
      )}
      <div className="flex flex-col items-start gap-[0.6vmin] text-[clamp(12px,2vmin,20px)] text-white/80">
        <p role="status">
          {laedtHoch ? "Video wird hochgeladen …" : prozent ? `Video entsteht: ${prozent} %` : "Die Bühne lädt …"}
        </p>
        {!laedtHoch && (
          <button
            type="button"
            className="underline"
            onClick={() => videoStore.getState().setze({ phase: "aus", anteil: 0 })}
            data-testid="kurzvideo-abbrechen"
          >
            Abbrechen
          </button>
        )}
      </div>
    </div>
  );
}
