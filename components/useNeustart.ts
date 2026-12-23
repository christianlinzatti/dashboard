"use client";

import { useEffect, useState } from "react";
import { meldeAbsturz } from "@/lib/live/telemetry";
import { merkeAbsturz } from "@/lib/neustart";

/** Fehlerseite: Absturz ins Protokoll, dann von selbst neu laden. Gibt die Sekunden bis dahin zurück. */
export function useNeustart(error: unknown): number | null {
  const [rest, setRest] = useState<number | null>(null);
  useEffect(() => {
    meldeAbsturz(error instanceof Error ? error.message : String(error));
    const ende = Date.now() + merkeAbsturz() * 1000;
    const tick = () => {
      const s = Math.ceil((ende - Date.now()) / 1000);
      if (s <= 0) location.reload();
      else setRest(s);
    };
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [error]);
  return rest;
}
