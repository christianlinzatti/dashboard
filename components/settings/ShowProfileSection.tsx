"use client";

import { useEffect } from "react";
import { settings, useSettings } from "@/lib/settings";
import { BILDMODUS_LABEL, bildmodi, PROFIL, showProfile } from "@/lib/show/profil";

/** Show-Profil (Club, Festival, Wohnzimmer, Karaoke, Hochzeit) und Bildmodus (Lyrics, Bühne, Hintergrundshow) */
export function ShowProfileSection() {
  // Geräte-Einstellungen erst laden – sonst würde die Auswahl die übrigen mit Standardwerten überschreiben
  useEffect(() => settings.getState().hydrate(), []);
  const profil = useSettings((s) => s.profil);
  const bildmodus = useSettings((s) => s.bildmodus);
  const set = useSettings((s) => s.set);
  const chip = (active: boolean) =>
    `min-h-12 rounded-full px-5 text-lg font-semibold ${active ? "bg-white text-black" : "bg-white/10 text-white"}`;
  return (
    <section
      className="flex flex-col gap-4 rounded-2xl bg-white/5 p-5"
      aria-labelledby="show-profil"
      data-testid="profil-settings"
    >
      <h2 id="show-profil" className="text-xl font-bold">
        Show-Profil
      </h2>
      <p className="text-white/70">
        Wie der Abend inszeniert wird: Kamera, Effekte und die Stimmung im Publikum. Ohne Feuer, ohne Stroboskop oder mit dem
        großen Programm in jedem Song.
      </p>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Show-Profil">
        {showProfile.map((p) => (
          <button
            key={p}
            type="button"
            className={chip(profil === p)}
            aria-pressed={profil === p}
            title={PROFIL[p].hint}
            onClick={() => set({ profil: p })}
            data-testid={`profil-${p}`}
          >
            {PROFIL[p].label}
          </button>
        ))}
      </div>
      <p className="text-sm text-white/50">{PROFIL[profil].hint}</p>
      <h3 className="text-lg font-semibold">Bildmodus</h3>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Bildmodus">
        {bildmodi.map((m) => (
          <button
            key={m}
            type="button"
            className={chip(bildmodus === m)}
            aria-pressed={bildmodus === m}
            title={BILDMODUS_LABEL[m].hint}
            onClick={() => set({ bildmodus: m })}
            data-testid={`bildmodus-${m}`}
          >
            {BILDMODUS_LABEL[m].label}
          </button>
        ))}
      </div>
      <p className="text-sm text-white/50">
        {bildmodus === "standard" && profil !== "standard"
          ? `${BILDMODUS_LABEL[PROFIL[profil].bildmodus].label} (vom Profil). `
          : `${BILDMODUS_LABEL[bildmodus].hint}. `}
        Gilt auf allen Geräten (im Konto gespeichert).
      </p>
    </section>
  );
}
