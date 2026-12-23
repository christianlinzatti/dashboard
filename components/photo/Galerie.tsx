"use client";

import { useState } from "react";
import { Foto } from "./Foto";
import { FotoWeg } from "./FotoWeg";

/** Fotos des Abends; abgelaufene (nach 24 h) verschwinden still, sind alle weg, steht da warum */
export function Galerie({ ids }: { ids: readonly string[] }) {
  const [weg, setWeg] = useState<ReadonlySet<string>>(new Set());
  const da = ids.filter((id) => !weg.has(id));
  if (!da.length) return <FotoWeg />;
  return (
    <>
      <h1 className="text-lg font-bold">Fotos des Abends ({da.length})</h1>
      <ul className="grid w-full max-w-3xl gap-4" data-testid="gallery">
        {ids.map((id, i) => {
          const src = `/api/photo/${id}`;
          return (
            !weg.has(id) && (
              <li key={id} className="flex flex-col items-center gap-2" data-testid="gallery-photo">
                <Foto src={src} alt={`Foto ${i + 1}`} lazy={i > 0} weg={() => setWeg((w) => new Set(w).add(id))}>
                  <a
                    href={src}
                    download={`sonic-stage-${i + 1}-${id.slice(0, 6)}.jpg`}
                    className="rounded-full bg-fuchsia-600 px-5 py-2 text-sm font-bold"
                  >
                    Foto {i + 1} speichern
                  </a>
                </Foto>
              </li>
            )
          );
        })}
      </ul>
      <p className="text-sm text-white/60">Bleibt 24 Stunden ab dem jeweiligen Foto abrufbar.</p>
    </>
  );
}
