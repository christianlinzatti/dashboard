"use client";

import { useCallback, useEffect, useState } from "react";
import { fehlerText, statusText } from "@/lib/net/fehlertext";
import { holen } from "@/lib/net/holen";
import { FotoWeg } from "../photo/FotoWeg";
import { knopf } from "../ui/stil";
import { Fehler, Laedt } from "../Zustaende";

type Stand =
  { art: "laedt" } | { art: "weg" } | { art: "fehler"; text: string } | { art: "ok"; url: string; datei: File; teilbar: boolean };

/**
 * Seite hinter dem QR-Code. Das Video kommt einmal ganz auf das Gerät und spielt von dort: iPhones verlangen sonst
 * Teilabrufe, und zum Teilen braucht es die Datei ohnehin.
 */
export function VideoSeite({ id }: { id: string }) {
  const [stand, setStand] = useState<Stand>({ art: "laedt" });
  const [versuch, setVersuch] = useState(0);

  useEffect(() => {
    const ab = new AbortController();
    let url = "";
    (async () => {
      const r = await holen(`/api/kurzvideo/${id}`, { signal: ab.signal });
      if (r.status === 404) return setStand({ art: "weg" });
      if (!r.ok) return setStand({ art: "fehler", text: statusText(r.status) });
      const datei = new File([await r.blob()], `sonic-stage-${id.slice(0, 6)}.mp4`, { type: "video/mp4" });
      if (ab.signal.aborted) return;
      url = URL.createObjectURL(datei);
      setStand({ art: "ok", url, datei, teilbar: !!navigator.canShare?.({ files: [datei] }) });
    })().catch((e: unknown) => {
      if (!ab.signal.aborted) setStand({ art: "fehler", text: fehlerText(e) });
    });
    return () => {
      ab.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, versuch]);

  const erneut = useCallback(() => {
    setStand({ art: "laedt" });
    setVersuch((v) => v + 1);
  }, []);

  if (stand.art === "weg") return <FotoWeg was="Videos" />;
  return (
    <>
      <h1 className="text-lg font-bold">Video vom Höhepunkt</h1>
      {stand.art === "laedt" && <Laedt text="Video lädt …" />}
      {stand.art === "fehler" && <Fehler text={stand.text} erneut={erneut} />}
      {stand.art === "ok" && (
        <>
          <video
            src={stand.url}
            className="aspect-video w-full max-w-3xl rounded-xl bg-black shadow-2xl"
            controls
            autoPlay
            muted
            loop
            playsInline
            data-testid="video"
          />
          <div className="flex flex-wrap justify-center gap-3">
            {stand.teilbar && (
              <button
                type="button"
                className={knopf("haupt", "gross")}
                // abgebrochen ist kein Fehler
                onClick={() => void navigator.share({ files: [stand.datei] }).catch(() => undefined)}
                data-testid="video-teilen"
              >
                Teilen
              </button>
            )}
            <a
              href={stand.url}
              download={stand.datei.name}
              className={knopf(stand.teilbar ? "neben" : "haupt", "gross")}
              data-testid="video-speichern"
            >
              Video speichern
            </a>
          </div>
        </>
      )}
      <p className="text-sm text-white/60">Ohne Ton. Bleibt 24 Stunden abrufbar.</p>
    </>
  );
}
