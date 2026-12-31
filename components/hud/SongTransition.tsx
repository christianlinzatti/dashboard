"use client";

import { useEffect } from "react";
import { useStore } from "zustand";
import { mottoFor } from "@/lib/show/motto";
import { useSongContext } from "@/lib/song-context/store";
import { transitionStore, type TransitionKind } from "@/lib/show/transition";
import { uebergaben } from "@/lib/show/auswahl";
import { artistLine } from "./labels";
import { useRichtungswechsel } from "@/lib/stage/setlist";
import { useProgrammPlatz } from "../show/programm-anzeige";

export type { TransitionKind } from "@/lib/show/transition";

/** Mindestdauer (die neue Bühne kann schneller bereit sein) und Höchstdauer (falls sie nie meldet) */
const MIN_MS: Record<TransitionKind, number> = {
  umbau: 2400,
  zugabe: 4200,
  fliessend: 1200,
  runter: 2400,
  hoch: 2400,
  mix: 1400,
  cut: 1400,
  anzaehler: 1400,
  drop: 1400,
};
/** Überblenden des Schleiers (ms): runter dimmt das Licht langsam über */
const FADE_MS: Record<TransitionKind, number> = {
  umbau: 900,
  zugabe: 900,
  fliessend: 600,
  runter: 2000,
  hoch: 600,
  mix: 900,
  cut: 300,
  anzaehler: 600,
  drop: 400,
};
/** Zeile über dem Titel (Zugabe und „hoch“ rufen stattdessen) */
const LINE: Partial<Record<TransitionKind, string>> = {
  umbau: "Umbau · gleich geht's weiter",
  fliessend: "Ohne Pause weiter",
  runter: "Etwas ruhiger jetzt",
  mix: "Im Mix",
  cut: "Cut!",
  anzaehler: "Gleich weiter",
};
/** … wenn dabei die Richtung wechselt */
const JETZT: Partial<Record<TransitionKind, string>> = { drop: "Jetzt Techno", cut: "Jetzt Rap", anzaehler: "Jetzt Rock" };
/** neue Richtung, neue Bühne: der Schleier bleibt etwas länger */
const WECHSEL_MIN_MS = 1800;
/** Rufe der Menge: Zugabe, bzw. ungeduldig vor einem wilderen Song */
const CHANT: Partial<Record<TransitionKind, { text: string; beatS: number }>> = {
  zugabe: { text: "Zugabe! Zugabe!", beatS: 1.1 },
  hoch: { text: "Weiter! Weiter!", beatS: 0.6 },
};
const MAX_MS = 9000;

/** Handylichter: Höhe einer Rasterzeile (vmin), Zeilen je Streifen und Deckkraft der Streifen von hinten nach vorn */
const CELL_H = 2.8;
const ROWS_PER_STRIP = 3;
const PHONE_ROWS = [0.08, 0.2, 0.38, 0.6, 0.85, 1];

/** Bühnenbereitschaft (ReadySignal setzt das Attribut, sobald die neue Szene gerendert ist) */
const stageReady = () => document.body.getAttribute("data-stage-ready") === "true";

/**
 * Umbau zwischen zwei Songs: Licht aus, Nebel zieht, Lichtkegel suchen die Bühne ab, dazu der nächste Song mit Motto.
 * Nach einem ausgespielten Höhepunkt oder Lieblingssong ruft das Publikum „Zugabe!“ und hält die Handys hoch.
 * Folgt der Song ohne lange Pause (lib/show/anschluss.ts), gibt es keinen Umbau: fließend nur ein kurzer, lichter
 * Schleier, runter dimmt das Licht langsam über (Handys im Publikum), hoch ruft die Menge ungeduldig „Weiter!“, bei einer
 * Übergabe (lib/show/dj-set.ts) steht nur der Titel über der laufenden Bühne.
 * Blendet aus, sobald die neue Bühne steht (und die Mindestdauer um ist) – die Crew läuft dann gerade ein.
 * `force` zeigt den Übergang dauerhaft (Demo/Screenshots: ?uebergang=umbau|zugabe|fliessend|runter|hoch|mix|cut|anzaehler|drop).
 */
export function SongTransition({ force }: { force?: TransitionKind }) {
  const song = useSongContext((s) => s.song);
  // nur der Übergang zum aktuellen Song zählt (einfache Werte auswählen – neue Objekte je Aufruf lösen Endlos-Renders aus)
  const storeKey = useStore(transitionStore, (s) => s.key);
  const storeKind = useStore(transitionStore, (s) => s.kind);
  const hidden = useStore(transitionStore, (s) => s.hidden);
  const activeKey = storeKey && storeKey === song?.trackKey ? storeKey : undefined;
  const activeKind = activeKey ? (storeKind ?? undefined) : undefined;

  // andere Richtung als eben (lib/show/dj-set.ts): die Bühne baut sich hinter dem Schleier neu auf
  const wechselt = !!useRichtungswechsel(song?.trackKey) && uebergaben.some((u) => u === activeKind);

  useEffect(() => {
    if (!activeKey || !activeKind || force) return;
    let minOver = false;
    const done = () => transitionStore.getState().hide(activeKey);
    const check = () => {
      if (minOver && stageReady()) done();
    };
    const tMin = setTimeout(
      () => {
        minOver = true;
        check();
      },
      wechselt ? WECHSEL_MIN_MS : MIN_MS[activeKind],
    );
    const tMax = setTimeout(done, MAX_MS);
    const mo = new MutationObserver(check);
    mo.observe(document.body, { attributes: true, attributeFilter: ["data-stage-ready"] });
    return () => {
      clearTimeout(tMin);
      clearTimeout(tMax);
      mo.disconnect();
    };
  }, [activeKey, activeKind, force, wechselt]);

  const platz = useProgrammPlatz();

  const kind = force ?? activeKind;
  if (!song || !kind) return null;
  const visible = !!force || (!!activeKey && hidden !== activeKey);
  const zugabe = kind === "zugabe";
  const chant = CHANT[kind];
  // ohne Umbau ist der Schleier lichter: die Bühne dahinter bleibt zu ahnen
  const jetzt = wechselt || kind === "drop" ? JETZT[kind] : undefined;
  const mix = !jetzt && uebergaben.some((u) => u === kind);
  const veil = mix ? "bg-black/40" : kind === "fliessend" || kind === "hoch" || jetzt ? "bg-black/70" : "bg-black/90";
  const slow = kind === "runter" ? 2 : 1;

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-30 overflow-hidden ${veil} transition-opacity`}
      style={{ opacity: visible ? 1 : 0, transitionDuration: `${FADE_MS[kind]}ms` }}
      data-testid="song-transition"
      data-kind={kind}
      data-visible={visible}
      aria-hidden={!visible}
    >
      {/* Nebel: weiche Verläufe statt Unschärfe-Filter (Filter sind ohne GPU – Pi, CI – sehr teuer) */}
      {(mix ? [] : [0, 1]).map((i) => (
        <div
          key={i}
          className="transition-anim absolute -inset-[20%]"
          style={{
            background: `radial-gradient(ellipse 45% 30% at ${30 + i * 40}% ${70 - i * 15}%, color-mix(in srgb, var(--c-accent, #ff4fd8) 22%, transparent), transparent 70%)`,
            animation: `haze-drift ${(9 + i * 4) * slow}s ease-in-out ${i * -3}s infinite alternate`,
          }}
        />
      ))}
      {/* zwei Lichtkegel von oben, die die dunkle Bühne absuchen */}
      {(mix
        ? []
        : [
            { left: "22%", from: "-30deg", to: "18deg", dur: 3.4 },
            { left: "72%", from: "26deg", to: "-20deg", dur: 2.9 },
          ]
      ).map((b) => (
        <div
          key={b.left}
          className="transition-anim absolute top-[-10%] h-[130%] w-[22vmin] origin-top"
          style={
            {
              left: b.left,
              // Kegel: nach unten ausblendender Verlauf, als Trapez zugeschnitten (ohne Filter – billig auch ohne GPU)
              background: `linear-gradient(to bottom, color-mix(in srgb, var(--c-light, #fff) 40%, transparent), transparent 85%)`,
              clipPath: "polygon(40% 0, 60% 0, 100% 100%, 0 100%)",
              animation: `beam-sweep ${b.dur * slow}s ease-in-out infinite alternate`,
              "--from": b.from,
              "--to": b.to,
            } as React.CSSProperties
          }
        />
      ))}
      {/* Zugabe: Handylichter im Publikum – nach hinten (oben) immer weniger. Streifen mit steigender Deckkraft statt
          Maske oder schwarzem Verlauf: Masken sind ohne GPU teuer, ein Verlauf deckt die Lichtkegel ab (sichtbare Kante).
          Jeder Streifen ist ein Vielfaches einer Rasterzeile hoch, damit die Punkte über die Streifen hinweg fluchten. */}
      {(zugabe || kind === "runter") && (
        <div
          className="transition-anim absolute inset-x-[-5%] bottom-0"
          style={{
            height: `${PHONE_ROWS.length * ROWS_PER_STRIP * CELL_H}vmin`,
            animation: "phones-sway 2.2s ease-in-out infinite alternate",
          }}
          data-testid="phones"
        >
          {PHONE_ROWS.map((opacity, i) => (
            <div
              key={i}
              className="absolute inset-x-0"
              style={{
                top: `${i * ROWS_PER_STRIP * CELL_H}vmin`,
                height: `${ROWS_PER_STRIP * CELL_H}vmin`,
                // runter: nur ein Teil hebt das Handy, die Menge wiegt sich
                opacity: zugabe ? opacity : opacity * 0.55,
                backgroundImage: "radial-gradient(circle, rgb(240 246 255 / 0.95) 0 1.5px, transparent 3px)",
                backgroundSize: `3.4vmin ${CELL_H}vmin`,
              }}
            />
          ))}
        </div>
      )}
      <div
        // unter dem DJ bzw. Schlagzeuger, sonst läge der Titel auf seinem Gesicht
        className={`absolute inset-0 flex flex-col items-center px-[6vmin] text-center ${mix ? "justify-end pb-[24vmin]" : "justify-center"}`}
      >
        {chant ? (
          <div
            className="transition-anim text-[clamp(28px,9vmin,120px)] font-black uppercase leading-none tracking-wide"
            style={{
              color: "var(--c-accent, #ff4fd8)",
              textShadow: "0 0 0.4em var(--c-accent, #ff4fd8)",
              animation: `chant ${chant.beatS}s ease-out infinite`,
            }}
            data-testid={zugabe ? "zugabe" : "ruf"}
          >
            {chant.text}
          </div>
        ) : (
          <div className="text-b-neben font-semibold uppercase tracking-[0.45em] text-white/55">{jetzt ?? LINE[kind]}</div>
        )}
        <div className="mt-[3vmin] text-b-neben uppercase tracking-[0.3em] text-white/50">
          {zugabe ? "Als Zugabe" : platz || (mix ? "" : "Als Nächstes")}
        </div>
        <div className="mt-[1vmin] max-w-[85%] text-balance text-[clamp(24px,6vmin,72px)] font-black leading-tight text-white">
          {song.track.title}
        </div>
        <div className="mt-[0.8vmin] text-b-titel text-white/70">{artistLine(song)}</div>
        {!mix && (
          <div
            className="mt-[2.5vmin] max-w-[80%] text-balance text-b-gross font-bold"
            style={{ color: "var(--c-light, #fff)", textShadow: "0 0 0.5em var(--c-accent, #ff4fd8)" }}
          >
            {mottoFor(song)}
          </div>
        )}
      </div>
    </div>
  );
}
