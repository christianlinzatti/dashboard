"use client";

import { useState } from "react";
import { statusText } from "@/lib/net/fehlertext";
import { Fehler, Laedt } from "../Zustaende";
import { useMounted } from "../useMounted";
import { holen } from "@/lib/net/holen";

/**
 * Ein Erinnerungsfoto mit seinen Zuständen: lädt, abgelaufen (`weg`, Fotos gibt es nur 24 h) oder gerade nicht
 * erreichbar (neuer Versuch). Das Bild kommt erst nach dem Aufbau der Seite, sonst ginge ein früher Ladefehler verloren.
 */
export function Foto({
  src,
  alt,
  testId,
  lazy,
  weg,
  children,
}: {
  src: string;
  alt: string;
  testId?: string;
  lazy?: boolean;
  weg: () => void;
  /** Speichern-Knopf – erst, wenn es etwas zu speichern gibt */
  children: React.ReactNode;
}) {
  const mounted = useMounted();
  const [versuch, setVersuch] = useState(0);
  const [stand, setStand] = useState<{ art: "laedt" | "ok" } | { art: "fehler"; text: string }>({ art: "laedt" });

  // das Bild selbst verrät den Grund nicht: nachfragen, ob es das Foto noch gibt
  const gescheitert = async () => {
    const status = await holen(src, { method: "HEAD", cache: "no-store" }).then(
      (r) => r.status,
      () => undefined,
    );
    if (status === 404) return weg();
    setStand({ art: "fehler", text: status === 200 ? "Das Foto lässt sich nicht anzeigen." : statusText(status) });
  };
  const erneut = () => {
    setStand({ art: "laedt" });
    setVersuch((v) => v + 1);
  };

  return (
    <>
      {stand.art === "laedt" && <Laedt text="Foto lädt …" />}
      {stand.art === "fehler" ? (
        <Fehler text={stand.text} erneut={erneut} />
      ) : (
        mounted && (
          // eslint-disable-next-line @next/next/no-img-element -- Foto aus dem eigenen Speicher, keine Bildoptimierung nötig
          <img
            key={versuch}
            src={src}
            alt={alt}
            className="w-full max-w-3xl rounded-xl shadow-2xl"
            loading={lazy ? "lazy" : undefined}
            onLoad={() => setStand({ art: "ok" })}
            onError={() => void gescheitert()}
            data-testid={testId}
          />
        )
      )}
      {stand.art === "ok" && children}
    </>
  );
}
