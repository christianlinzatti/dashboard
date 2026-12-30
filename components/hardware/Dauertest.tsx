"use client";

import { useEffect, useRef, useState } from "react";
import {
  dauerAlsText,
  dauerFazit,
  DAUER_MINUTEN,
  MINDEST_MINUTEN,
  type Aufloesung,
  type Geraet,
  type Messwert,
} from "@/lib/hardware/messung";
import { qualities, type Quality } from "@/lib/stage/quality";
import { Karte, Meldung } from "../ui/bausteine";
import { knopf, wahl } from "../ui/stil";
import { Kopieren, SoftwareHinweis } from "./Kopieren";
import { Rahmen } from "./Rahmen";

function Lauf({
  aufloesung,
  stufe,
  onEnde,
}: {
  aufloesung: Aufloesung;
  stufe: Quality;
  onEnde: (werte: Messwert[], geraet: Geraet | null, fehler?: string) => void;
}) {
  const [werte, setWerte] = useState<Messwert[]>([]);
  // gesammelt wird neben dem Rendern: zwei Meldungen kurz nacheinander dürfen sich nicht überschreiben
  const alle = useRef<Messwert[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [geraet, setGeraet] = useState<Geraet | null>(null);
  const genug = werte.length >= MINDEST_MINUTEN;
  return (
    <Rahmen
      aufloesung={aufloesung}
      stufe={stufe}
      art="&dauer=1"
      onStumm={() => onEnde(werte, geraet, "Die Bühne antwortet nicht mehr.")}
      onNachricht={(m) => {
        if (m.messung === "fehler") return onEnde(werte, geraet, m.text);
        setLaedt(false);
        if (m.messung !== "minute") return;
        const neu = (alle.current = [...alle.current, m.wert]);
        if (neu.length >= DAUER_MINUTEN) return onEnde(neu, m.geraet);
        setWerte(neu);
        setGeraet(m.geraet);
      }}
    >
      <p role="status" data-testid="dauer-stand">
        {laedt
          ? "Die Bühne lädt …"
          : `Minute ${werte.length + 1} von ${DAUER_MINUTEN}, „${stufe}“${werte.length ? `, zuletzt ${werte.at(-1)!.fps} Bilder pro Sekunde` : ""}`}
      </p>
      <button type="button" className={knopf("neben", "s")} onClick={() => onEnde(genug ? werte : [], geraet)}>
        {genug ? "Beenden und auswerten" : "Abbrechen"}
      </button>
    </Rahmen>
  );
}

const B = 440;
const H = 160;
const RAND = 34;

/** Bildrate je Minute; Anfang und Ende stehen dran, die übrigen Werte beim Zeigen und in der Tabelle */
function Verlauf({ werte }: { werte: readonly Messwert[] }) {
  const max = Math.max(40, ...werte.map((w) => w.fps)) + 6;
  const x = (i: number) => RAND + (i / Math.max(1, werte.length - 1)) * (B - 2 * RAND);
  const y = (fps: number) => H - 20 - (fps / max) * (H - 30);
  const breite = (B - 2 * RAND) / Math.max(1, werte.length - 1);
  return (
    <svg
      viewBox={`0 0 ${B} ${H}`}
      className="w-full"
      role="img"
      aria-label="Bilder pro Sekunde je Minute"
      data-testid="dauer-verlauf"
    >
      {[20, 28].map((f) => (
        <g key={f}>
          <line x1={RAND} x2={B - RAND} y1={y(f)} y2={y(f)} stroke="white" strokeOpacity={0.2} />
          <text x={RAND - 6} y={y(f) + 4} fill="white" fillOpacity={0.6} fontSize={14} textAnchor="end">
            {f}
          </text>
        </g>
      ))}
      <polyline points={werte.map((w, i) => `${x(i)},${y(w.fps)}`).join(" ")} fill="none" stroke="#6ee7b7" strokeWidth={2} />
      {werte.map((w, i) => (
        <g key={i} className="group">
          <circle cx={x(i)} cy={y(w.fps)} r={4} fill="#6ee7b7" stroke="#111116" strokeWidth={2} />
          <text
            x={x(i)}
            y={y(w.fps) - 9}
            fill="white"
            fontSize={14}
            textAnchor="middle"
            className={i === 0 || i === werte.length - 1 ? "" : "opacity-0 group-hover:opacity-100"}
          >
            {w.fps}
          </text>
          <rect x={x(i) - breite / 2} y={0} width={breite} height={H} fill="transparent">
            <title>{`Minute ${i + 1}: ${w.fps} Bilder pro Sekunde (min. ${w.tief})`}</title>
          </rect>
        </g>
      ))}
      <text x={RAND} y={H - 4} fill="white" fillOpacity={0.6} fontSize={14}>
        Minute 1
      </text>
      <text x={B - RAND} y={H - 4} fill="white" fillOpacity={0.6} fontSize={14} textAnchor="end">
        Minute {werte.length}
      </text>
    </svg>
  );
}

type Stand = { werte: Messwert[]; geraet: Geraet | null; stufe: Quality; aufloesung: Aufloesung };

function Ergebnis({ werte, geraet, stufe, aufloesung }: Stand) {
  const f = dauerFazit(werte, stufe, geraet);
  const oben = useRef<HTMLParagraphElement>(null);
  useEffect(() => oben.current?.scrollIntoView({ block: "center" }), []);
  return (
    <div className="flex flex-col gap-4" data-testid="dauer-ergebnis">
      <p ref={oben} className="text-lg font-semibold" data-art={f.art} data-testid="dauer-fazit">
        {f.text}
      </p>
      {geraet?.software && <SoftwareHinweis />}
      <div>
        <Verlauf werte={werte} />
        <p className="text-sm text-white/60">Bilder pro Sekunde je Minute. Flüssig ab 28, unter 20 ruckelt es sichtbar.</p>
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer py-2">Alle Minuten</summary>
        <table className="w-full text-left">
          <thead className="text-sm text-white/60">
            <tr>
              <th className="py-1 font-semibold">Minute</th>
              <th className="font-semibold">Bilder pro Sekunde</th>
              <th className="font-semibold">schwächste Sekunde</th>
            </tr>
          </thead>
          <tbody>
            {werte.map((w, i) => (
              <tr key={i} className="border-t border-white/10">
                <td className="py-1">{i + 1}</td>
                <td>{w.fps}</td>
                <td>{w.tief}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <Kopieren text={dauerAlsText(werte, stufe, aufloesung, geraet)} />
    </div>
  );
}

/** Wird das Gerät warm und dann langsamer? Spielt 20 Minuten lang dieselbe Songminute. */
export function Dauertest({ aufloesung, vorschlag }: { aufloesung: Aufloesung; vorschlag?: Quality }) {
  const [gewaehlt, setGewaehlt] = useState<Quality | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");
  const [stand, setStand] = useState<Stand | null>(null);
  const stufe = gewaehlt ?? vorschlag ?? "mittel";
  return (
    <Karte titel="Dauertest" id="dauertest">
      <p>
        Kleine Rechner werden oft erst nach einigen Minuten warm und dann langsamer. Der Dauertest spielt {DAUER_MINUTEN} Minuten
        lang dieselbe Minute des Demo-Songs in {aufloesung.name} und zeigt, ob die Bildrate einbricht. Lass das Fenster so lange
        offen und das Gerät am Netzteil.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Qualitätsstufe">
        {qualities.map((q) => (
          <button
            key={q}
            type="button"
            className={wahl(q === stufe, "s")}
            aria-pressed={q === stufe}
            onClick={() => setGewaehlt(q)}
          >
            {q}
          </button>
        ))}
      </div>
      <div>
        <button
          type="button"
          className={knopf("neben")}
          onClick={() => {
            setFehler("");
            setStand(null);
            setLaeuft(true);
          }}
          data-testid="dauer-start"
        >
          Dauertest starten
        </button>
      </div>
      {fehler && (
        <Meldung art="fehler" testId="dauer-fehler">
          {fehler}
        </Meldung>
      )}
      {stand && <Ergebnis {...stand} />}
      {laeuft && (
        <Lauf
          aufloesung={aufloesung}
          stufe={stufe}
          onEnde={(werte, geraet, text) => {
            setLaeuft(false);
            setFehler(text ?? "");
            // auch nach einem Abbruch zählt, was schon gemessen ist
            if (werte.length >= MINDEST_MINUTEN) setStand({ werte, geraet, stufe, aufloesung });
          }}
        />
      )}
    </Karte>
  );
}
