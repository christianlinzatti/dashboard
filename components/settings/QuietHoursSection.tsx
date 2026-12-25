"use client";

import { useState } from "react";
import type { QuietHours } from "@/lib/live/quiet-hours";
import { Karte } from "../ui/bausteine";
import { knopf, textKnopf, feld } from "../ui/stil";

type Save = (patch: { quietHours: QuietHours | null }, done: string) => void;

/** Display-Zeitplan: Bildschirm nachts schwarz, solange keine Musik läuft */
export function QuietHoursSection({ value, busy, save }: { value: QuietHours | null; busy: boolean; save: Save }) {
  const [from, setFrom] = useState(value?.from ?? "23:00");
  const [to, setTo] = useState(value?.to ?? "07:00");
  return (
    <Karte id="ruhezeit" titel="Bildschirm nachts aus" testId="quiet-hours-settings">
      <p className="text-lg" data-testid="quiet-hours-current">
        {value ? `Ruhezeit ${value.from}–${value.to} Uhr` : "Aus – der Bildschirm bleibt immer an"}
      </p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (from !== to) save({ quietHours: { from, to } }, `Ruhezeit ${from}–${to} Uhr gespeichert.`);
        }}
      >
        <label className="flex flex-col gap-1 text-sm text-white/70">
          von
          <input
            type="time"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={feld}
            data-testid="quiet-from"
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/70">
          bis
          <input
            type="time"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={feld}
            data-testid="quiet-to"
            required
          />
        </label>
        <button type="submit" className={knopf()} disabled={busy || from === to} data-testid="quiet-save">
          {value ? "Ändern" : "Einschalten"}
        </button>
        {value && (
          <button
            type="button"
            className={`${textKnopf} px-2`}
            disabled={busy}
            onClick={() => save({ quietHours: null }, "Ruhezeit ausgeschaltet.")}
            data-testid="quiet-off"
          >
            Ausschalten
          </button>
        )}
      </form>
      <p className="text-sm text-white/50">
        In der Ruhezeit wird der Bildschirm schwarz, solange keine Musik läuft – läuft ein Song, gibt es die Show wie immer.
        Antippen weckt ihn für fünf Minuten. Gilt auf allen Bildschirmen mit diesem Spotify-Konto.
      </p>
    </Karte>
  );
}
