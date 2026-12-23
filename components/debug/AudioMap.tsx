"use client";

import { useEffect, useState } from "react";
import type { DynamikArt } from "@/lib/audio/live-dynamik";
import { aufbauQuelle } from "@/lib/song-context/abschnitte";
import { songContext } from "@/lib/song-context/store";
import { AUDIO_ROUTES, audioDrive, type AudioDrive } from "@/lib/stage/audio-map";

const BAND_NAMES = ["Sub", "Bass", "Low-Mid", "Mid", "High", "Air"];

/** Live-Dynamik (lib/audio/live-dynamik.ts) */
const DYNAMIK_NAMEN: Record<DynamikArt, string> = {
  breakdown: "Breakdown",
  acappella: "A cappella",
  solo: "Solo",
  schlagzeugsolo: "Schlagzeug-Solo",
};

/** Balken 0..1 (Klangfarbe −1..1 als Abweichung von der Mitte) */
function Bar({ value, signed = false }: { value: number; signed?: boolean }) {
  const v = Math.max(signed ? -1 : 0, Math.min(1, value));
  const left = signed ? 50 + Math.min(0, v) * 50 : 0;
  const width = signed ? Math.abs(v) * 50 : v * 100;
  return (
    <span className="relative inline-block h-2 w-24 rounded bg-white/10 align-middle">
      <span className="absolute top-0 h-2 rounded bg-emerald-400" style={{ left: `${left}%`, width: `${width}%` }} />
    </span>
  );
}

/**
 * Drilldown „Audio → Bühne“: was das Mikrofon gerade hört (Bänder, Schläge, Gesang) und was es auf der Bühne steuert
 * (lib/stage/audio-map.ts). Ohne Mikrofon läuft die Bühne nach Plan – dann steht das hier.
 */
export function AudioMap() {
  const [state, setState] = useState<{
    d: AudioDrive;
    bands: number[];
    bpm: number;
    locked: boolean;
    dynamik: string;
    aufbau: string;
  } | null>(null);
  useEffect(() => {
    const read = () => {
      const { live, positionMs, song } = songContext.getState();
      setState({
        d: audioDrive(live, positionMs),
        bands: live.bands,
        bpm: live.bpm,
        locked: live.tempoLocked,
        aufbau: song ? aufbauQuelle(song) : "–",
        dynamik: live.dynamik?.bisMs === null ? DYNAMIK_NAMEN[live.dynamik.art] : "Groove",
      });
    };
    read();
    const id = setInterval(read, 100);
    return () => clearInterval(id);
  }, []);
  if (!state) return null;
  const { d, bands, bpm, locked, dynamik, aufbau } = state;
  return (
    <section className="mb-3 font-sans text-xs text-white" data-testid="debug-audio">
      <h2 className="mb-1 text-sm font-bold">Audio → Bühne</h2>
      <p data-testid="debug-aufbau">Aufbau des Songs aus: {aufbau}</p>
      {!d.active ? (
        <p data-testid="debug-audio-off">Mikrofon aus – die Bühne folgt dem geplanten Ablauf (Songzeit).</p>
      ) : (
        <>
          <p className="mb-1">
            Tempo {Math.round(bpm)} BPM{locked ? " (eingerastet)" : ""} · {dynamik}
          </p>
          <div className="mb-2 grid grid-cols-[4.5rem_auto] gap-x-2 gap-y-0.5">
            {BAND_NAMES.map((n, i) => (
              <div key={n} className="contents">
                <span>{n}</span>
                <Bar value={bands[i] ?? 0} />
              </div>
            ))}
          </div>
          <table className="w-full" data-testid="debug-audio-routes">
            <thead>
              <tr className="text-left text-white/60">
                <th className="font-normal">Klang</th>
                <th className="font-normal">jetzt</th>
                <th className="font-normal">steuert</th>
              </tr>
            </thead>
            <tbody>
              {AUDIO_ROUTES.map((r) => (
                <tr key={r.key}>
                  <td className="pr-2">{r.label}</td>
                  <td className="pr-2">
                    <Bar value={d[r.key] as number} signed={r.key === "brightness"} />
                  </td>
                  <td className="text-white/80">{r.drives}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
