"use client";

import { Suspense, useEffect, useState, type ComponentType } from "react";
import { ladeBisEsKlappt, programmteil } from "@/lib/live/programmteil";
import { report } from "@/lib/live/telemetry";
import { ladeNeuWennVeraltet } from "./useNeueVersion";

/**
 * Programmteil, der erst bei Bedarf geladen wird – statt `next/dynamic`, damit ein Fehlschlag nicht für immer gilt
 * (lib/live/programmteil.ts). `unentbehrlich`: fehlt er, weil inzwischen eine neue Fassung veröffentlicht ist, lädt
 * sich die Seite sofort neu statt erst in der nächsten Pause.
 */
export function nachladbar<P extends object>(
  name: string,
  hole: () => Promise<ComponentType<P>>,
  { unentbehrlich = false }: { unentbehrlich?: boolean } = {},
) {
  const teil = programmteil(hole);
  function Nachladbar(props: P) {
    const [Teil, setTeil] = useState(teil.jetzt);
    useEffect(() => {
      if (Teil) return;
      return ladeBisEsKlappt(
        teil,
        (t) => setTeil(() => t),
        (n, e) => {
          if (n === 1) report("warnung", `Programmteil ${name}`, e instanceof Error ? e.message : String(e));
          if (unentbehrlich) ladeNeuWennVeraltet();
        },
      );
    }, [Teil]);
    return <Suspense fallback={null}>{Teil && <Teil {...props} />}</Suspense>;
  }
  return Object.assign(Nachladbar, {
    /** schon vor dem ersten Zeigen holen: was geladen ist, kann nach einer Veröffentlichung nicht mehr fehlen */
    vorladen: () =>
      ladeBisEsKlappt(teil, () => {
        // welche Teile da sind, steht am Dokument (`data-vorgeladen`) – darauf wartet betrieb.spec.ts
        const { dataset } = document.documentElement;
        dataset.vorgeladen = [...new Set([...(dataset.vorgeladen?.split(", ") ?? []), name])].join(", ");
      }),
  });
}
