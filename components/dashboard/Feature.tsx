"use client";

import { Profiler, type ReactNode } from "react";
import { ErrorBoundary } from "../ErrorBoundary";
import { featureHealth } from "@/lib/live/feature-health";
import { useSongContext } from "@/lib/song-context/store";

/**
 * Grenze um einen Bereich der Oberfläche: Ein Fehler darin legt nur diesen Bereich still (die Bühne, die Lyrics und
 * alles andere laufen weiter) und wird mit dem nächsten Song neu versucht; Renderzeiten misst React je Bereich
 * (Entwicklung, Tests, Profiling-Build). Beides steht im Debug-Panel unter „Bereiche“.
 */
export function Feature({ name, children, fallback = null }: { name: string; children: ReactNode; fallback?: ReactNode }) {
  const trackKey = useSongContext((s) => s.song?.trackKey);
  return (
    <ErrorBoundary
      label={`Bereich ${name}`}
      fallback={fallback}
      resetKey={trackKey}
      onError={(e) => featureHealth.error(name, e.message)}
    >
      <Profiler id={name} onRender={(_id, _phase, actualMs) => featureHealth.render(name, actualMs)}>
        {children}
      </Profiler>
    </ErrorBoundary>
  );
}
