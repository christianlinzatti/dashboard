"use client";

import { useEffect } from "react";
import { settings } from "@/lib/settings";
import { startSourceLoader, type SourceDef } from "@/lib/song-context/source-loader";
import { songContext } from "@/lib/song-context/store";
import { homePlace } from "@/lib/stage/daylight";
import { openMeteo } from "@/lib/weather/open-meteo";
import { wetterText, type EchtesWetter } from "@/lib/weather/schema";

/** Der Heimatort kommt beim allerersten Start erst mit den Einstellungen aus dem Konto (danach steht er im Browser) */
async function heimatort(signal: AbortSignal) {
  for (let i = 0; i < 10 && !homePlace() && !signal.aborted; i++) await new Promise((r) => setTimeout(r, 500));
  return homePlace();
}

/**
 * Echtes Wetter am Heimatort als Quelle: einmal je Song, damit es nicht mitten im Song anfängt oder aufhört. Darum auch
 * kein neuer Versuch nach einem Fehler – dann gilt für diesen Song die Regel aus Song und Datum.
 */
export const wetterSource: SourceDef<EchtesWetter | null> = {
  status: "wetter",
  label: "Wetterdienst",
  needed: (song) => settings.getState().echtesWetter && !song.wetter,
  load: async (_song, signal) => {
    const ort = await heimatort(signal);
    return ort ? openMeteo(ort, { signal }) : { ok: true, data: null, status: 200 };
  },
  apply: (wetter) =>
    wetter
      ? { state: "ok", provider: "open-meteo", detail: wetterText(wetter), patch: { wetter } }
      : { state: "missing", detail: "Heimatort unbekannt" },
};

export function useWetterLoader(enabled: boolean) {
  useEffect(() => (enabled ? startSourceLoader(songContext, wetterSource) : undefined), [enabled]);
}
