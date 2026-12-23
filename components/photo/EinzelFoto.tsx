"use client";

import { useState } from "react";
import { Foto } from "./Foto";
import { FotoWeg } from "./FotoWeg";

/** Ein Erinnerungsfoto mit Speichern-Knopf (Seite hinter dem QR-Code) */
export function EinzelFoto({ id }: { id: string }) {
  const [weg, setWeg] = useState(false);
  if (weg) return <FotoWeg />;
  const src = `/api/photo/${id}`;
  return (
    <>
      <h1 className="text-lg font-bold">Erinnerungsfoto</h1>
      <Foto src={src} alt="Bühne mit Songzeile" testId="photo" weg={() => setWeg(true)}>
        <a
          href={src}
          download={`sonic-stage-${id.slice(0, 6)}.jpg`}
          className="rounded-full bg-fuchsia-600 px-6 py-3 font-bold"
          data-testid="photo-download"
        >
          Foto speichern
        </a>
      </Foto>
      <p className="text-sm text-white/60">Bleibt 24 Stunden abrufbar.</p>
    </>
  );
}
