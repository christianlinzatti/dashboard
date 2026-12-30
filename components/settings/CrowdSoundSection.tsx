"use client";

import { useEffect, useRef, useState } from "react";
import { type Ausgang, playApplause } from "@/lib/live/crowd-sound";
import { type Gemurmel, starteGemurmel } from "@/lib/live/gemurmel";
import { probeMitruf, verstumme } from "@/lib/live/mitruf-ton";
import { raumklang, raumText } from "@/lib/live/raumklang";
import { settings, useSettings } from "@/lib/settings";
import { Karte } from "../ui/bausteine";
import { type ThemeId, themeIds } from "@/lib/show/auswahl";
import type { Ton } from "@/lib/show/ton";
import { THEMES } from "@/lib/stage/themes";
import { feld, knopf, wahl } from "../ui/stil";

/** so lange klingt das Gemurmel beim Probehören */
const PROBE_MS = 8000;

const PUBLIKUM = [
  ["rap", "Rap-Publikum"],
  ["deutschrock", "Deutschrock-Publikum"],
  ["techno", "Techno-Publikum"],
] as const;

/** Publikumsgeräusche: Applaus am Songende und Zugabe-Klatschen, Gemurmel in der Pause aus dem Browser (im Konto gespeichert) */
export function CrowdSoundSection() {
  // Geräte-Einstellungen erst laden – sonst würde „An“ die übrigen (Qualität, Strobo …) mit Standardwerten überschreiben
  useEffect(() => settings.getState().hydrate(), []);
  const on = useSettings((s) => s.crowdSound);
  const set = useSettings((s) => s.set);
  // Probehören auf einer Bühne: jede klingt anders nach
  const [buehne, setBuehne] = useState<ThemeId>("hinterhof");
  const raum = () => raumklang(buehne, THEMES[buehne].crowd);
  // ein zweiter Tipp löst den ersten ab, statt darüberzurufen
  const gerufen = useRef<Ausgang[]>([]);
  const rufen = (ton: Ton) => {
    gerufen.current.forEach(verstumme);
    gerufen.current = probeMitruf(ton, raum());
  };
  // Probehören: der Saal plaudert ein paar Sekunden
  const klang = useRef<Gemurmel | null>(null);
  const [plaudert, setPlaudert] = useState(false);
  useEffect(() => {
    if (!plaudert) return;
    klang.current = starteGemurmel({ room: raumklang(buehne, THEMES[buehne].crowd) });
    klang.current?.pegel(1);
    const ende = setTimeout(() => setPlaudert(false), PROBE_MS);
    return () => {
      clearTimeout(ende);
      klang.current?.stopp();
    };
  }, [plaudert, buehne]);
  return (
    <Karte id="publikum" titel="Publikumsgeräusche" testId="crowd-sound-settings">
      <p className="text-white/70">
        Leiser Applaus mit Jubel und Pfiffen, wenn die Band sich am Songende verbeugt, und rhythmisches Klatschen vor einer Zugabe
        – direkt aus dem Browser, Spotify bleibt unverändert. Mit Mikrofon hört die Menge nach dem Song auf euren Applaus:
        Klatscht ihr, jubelt sie mit; klatscht ihr laut weiter, ruft sie „Zugabe!“, und der nächste Song wird die Zugabe. Haltet
        ihr die Musik an, plaudert der Saal ein paar Minuten leise, bis sie weitergeht. Auch während des Songs ist sie zu hören:
        Bei Rap antwortet sie und raunt nach der Punchline, bei Deutschrock singt sie mit, bei Techno pfeift und johlt sie bis zum
        Drop. Was genau auf den Schlag kommen muss („Hey! Hey!“, „Ohoho“, Trillerpfeifen), macht sie nur mit Mikrofon. Jede Bühne
        klingt anders nach: im Hinterhof kurz zwischen den Häusern, in der Zeche lange zwischen den Hallen.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={wahl(on)}
          aria-pressed={on}
          onClick={() => set({ crowdSound: true })}
          data-testid="crowd-sound-on"
        >
          An
        </button>
        <button type="button" className={wahl(!on)} aria-pressed={!on} onClick={() => set({ crowdSound: false })}>
          Aus
        </button>
        <button type="button" className={knopf()} onClick={() => playApplause(4, { room: raum() })}>
          ▶ Applaus
        </button>
        {PUBLIKUM.map(([ton, name]) => (
          <button key={ton} type="button" className={knopf()} onClick={() => rufen(ton)} data-testid={`mitruf-probe-${ton}`}>
            ▶ {name}
          </button>
        ))}
        <button type="button" className={knopf()} onClick={() => setPlaudert((p) => !p)} data-testid="gemurmel-probe">
          {plaudert ? "■ Stopp" : "▶ Pause im Saal"}
        </button>
      </div>
      <label className="flex flex-wrap items-center gap-3 text-white/70">
        Probehören auf der Bühne
        <select
          className={feld}
          value={buehne}
          onChange={(e) => setBuehne(themeIds.find((t) => t === e.target.value) ?? "hinterhof")}
          data-testid="raumklang-buehne"
        >
          {themeIds.map((t) => (
            <option key={t} value={t}>
              {THEMES[t].label}
            </option>
          ))}
        </select>
        <span className="text-sm text-white/50" data-testid="raumklang-text">
          {raumText(buehne)}
        </span>
      </label>
      <p className="text-sm text-white/50">Gilt auf allen Geräten (im Konto gespeichert).</p>
    </Karte>
  );
}
