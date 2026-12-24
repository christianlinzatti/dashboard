"use client";

import { useEffect } from "react";
import { TICKER_LABEL, tickerKinds, type TickerKind } from "@/lib/info/ticker";
import { settings, useSettings } from "@/lib/settings";
import { vorschauStore } from "@/lib/vorschau";

const HINT: Record<TickerKind, string> = {
  trivia: "Hintergrund zum Song und zum Künstler",
  songwriting: "Wer produziert, mitgeschrieben und mitgespielt hat",
  samples: "Gesampelte, zitierte und gecoverte Songs",
  charts: "Aufrufe und weltweite Hörerzahlen",
};

/** Bühne nach Tageszeit (Lichttemperatur, Bühnenstil), welche Fakten der Ticker zeigt und „Neu für dich“ */
export function StageTimeTickerSection() {
  useEffect(() => settings.getState().hydrate(), []);
  const daytime = useSettings((s) => s.daytime);
  const echtesWetter = useSettings((s) => s.echtesWetter);
  const ticker = useSettings((s) => s.ticker);
  const discover = useSettings((s) => s.discover);
  const set = useSettings((s) => s.set);
  const chip = (active: boolean) =>
    `min-h-12 rounded-full px-5 text-lg font-semibold ${active ? "bg-white text-black" : "bg-white/10 text-white"}`;
  const toggle = (k: TickerKind) => {
    set({
      ticker: ticker.includes(k) ? ticker.filter((x) => x !== k) : tickerKinds.filter((x) => x === k || ticker.includes(x)),
    });
    // Vorschau: zur Einblendung springen, mit der gerade eingeschalteten Kategorie
    vorschauStore.getState().zeige("fakten", ticker.includes(k) ? undefined : k);
  };
  return (
    <section
      className="flex flex-col gap-4 rounded-2xl bg-white/5 p-5"
      aria-labelledby="tageszeit"
      data-testid="daytime-settings"
    >
      <h2 id="tageszeit" className="text-xl font-bold">
        Bühne &amp; Fakten
      </h2>
      <label className="flex items-center justify-between gap-4 text-lg">
        <span>
          Bühne nach Tageszeit
          <span className="block text-sm text-white/60">
            Tagsüber kühles Licht und offene Bühnen, abends warm, nachts Club und Weltraum. Die Show-Bühnen bleiben, wie sie sind.
          </span>
        </span>
        <input
          type="checkbox"
          className="size-7 shrink-0 accent-white"
          checked={daytime}
          onChange={(e) => set({ daytime: e.target.checked })}
          data-testid="daytime-toggle"
        />
      </label>
      <label className="flex items-center justify-between gap-4 text-lg">
        <span>
          Echtes Wetter
          <span className="block text-sm text-white/60">
            Regnet oder schneit es an deinem Heimatort, dann auch auf den Freiluftbühnen. Dafür fragt dieses Gerät Open-Meteo.com
            direkt mit dem ungefähren Ort (auf etwa 10 km), ohne Kontodaten. Wetterdaten: CC BY 4.0.
          </span>
        </span>
        <input
          type="checkbox"
          className="size-7 shrink-0 accent-white"
          checked={echtesWetter}
          onChange={(e) => set({ echtesWetter: e.target.checked })}
          data-testid="wetter-toggle"
        />
      </label>
      <h3 className="text-lg font-semibold">Fakten-Ticker</h3>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Fakten-Ticker">
        {tickerKinds.map((k) => (
          <button
            key={k}
            type="button"
            className={chip(ticker.includes(k))}
            aria-pressed={ticker.includes(k)}
            title={HINT[k]}
            onClick={() => toggle(k)}
            data-testid={`ticker-${k}`}
          >
            {TICKER_LABEL[k]}
          </button>
        ))}
      </div>
      <p className="text-sm text-white/50">
        {ticker.length
          ? tickerKinds
              .filter((k) => ticker.includes(k))
              .map((k) => HINT[k])
              .join(" · ")
          : "Ticker aus."}{" "}
        Charts kommen von Genius (Last.fm optional). Gilt auf allen Geräten.
      </p>
      <label className="flex items-center justify-between gap-4 text-lg">
        <span>
          Neu für dich
          <span className="block text-sm text-white/60">
            Am Songende bis zu drei ähnliche Künstler, die du noch nicht hörst (Deezer) – zum Folgen oder Anhören.
          </span>
        </span>
        <input
          type="checkbox"
          className="size-7 shrink-0 accent-white"
          checked={discover}
          onChange={(e) => {
            set({ discover: e.target.checked });
            vorschauStore.getState().zeige("ende");
          }}
          data-testid="discover-toggle"
        />
      </label>
    </section>
  );
}
