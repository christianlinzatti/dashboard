"use client";

import { useEffect, useRef, useState } from "react";
import { DAUER_MINUTEN, HAENGER_MS, type Aufloesung, type Geraet, type Messwert } from "@/lib/hardware/messung";
import { dauerAlsText, dauerFazit, dauerKriterien, grenzen, MINDEST_MINUTEN, type Ziel } from "@/lib/hardware/urteil";
import { qualities, type Quality } from "@/lib/stage/quality";
import { Karte, Meldung } from "../ui/bausteine";
import { knopf, wahl } from "../ui/stil";
import { Kriterien } from "./Kriterien";
import { Rahmen } from "./Rahmen";
import { Sichern, SoftwareHinweis } from "./Sichern";
import { Verlauf } from "./Verlauf";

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

type Stand = { werte: Messwert[]; geraet: Geraet | null; stufe: Quality; aufloesung: Aufloesung };

function Ergebnis({ werte, geraet, stufe, aufloesung, ziel }: Stand & { ziel: Ziel }) {
  const f = dauerFazit(werte, stufe, geraet, ziel);
  const k = dauerKriterien(werte, ziel);
  const oben = useRef<HTMLParagraphElement>(null);
  useEffect(() => oben.current?.scrollIntoView({ block: "center" }), []);
  return (
    <div className="flex flex-col gap-4" data-testid="dauer-ergebnis">
      <p ref={oben} className="text-lg font-semibold" data-art={f.art} data-testid="dauer-fazit">
        {f.text}
      </p>
      {geraet?.software && <SoftwareHinweis />}
      {!geraet?.software && <Kriterien liste={k} testId="dauer-kriterien" />}
      <div className="flex flex-col gap-3">
        <Verlauf
          titel="Bilder pro Sekunde"
          einheit="Bilder pro Sekunde"
          werte={werte.map((w) => w.fps)}
          grenze={grenzen(ziel).fps}
          testId="dauer-verlauf"
        />
        <Verlauf
          titel="Zeit je Bild in ms (95 % der Bilder sind schneller)"
          einheit="ms"
          werte={werte.map((w) => w.p95)}
          grenze={grenzen(ziel).p95}
          testId="dauer-verlauf-p95"
        />
        <Verlauf
          titel={`Hänger über ${HAENGER_MS} ms`}
          einheit="Hänger"
          werte={werte.map((w) => w.haenger)}
          balken
          testId="dauer-verlauf-haenger"
        />
        <p className="text-sm text-white/60">Jeder Punkt ist eine Minute, die gestrichelte Linie die Grenze aus den Kriterien.</p>
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer py-2">Alle Minuten</summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left">
            <thead className="text-sm text-white/60">
              <tr>
                <th className="py-1 font-semibold">Minute</th>
                <th className="font-semibold">Bilder pro Sekunde</th>
                <th className="font-semibold">schwächste Sekunde</th>
                <th className="font-semibold">95 % unter</th>
                <th className="font-semibold">Hänger</th>
                <th className="font-semibold">längstes Bild</th>
              </tr>
            </thead>
            <tbody>
              {werte.map((w, i) => (
                <tr key={i} className="border-t border-white/10">
                  <td className="py-1">{i + 1}</td>
                  <td>{w.fps}</td>
                  <td>{w.tief}</td>
                  <td>{w.p95} ms</td>
                  <td>{w.haenger}</td>
                  <td>{w.laengstes} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <Sichern
        test="dauertest"
        text={dauerAlsText(werte, stufe, aufloesung, geraet, ziel)}
        daten={{ stufe, ziel, urteil: f.art, kriterien: k, minuten: werte }}
        aufloesung={aufloesung}
        geraet={geraet}
      />
    </div>
  );
}

/** Wird das Gerät warm und dann langsamer? Spielt 20 Minuten lang dieselbe Songminute. */
export function Dauertest({ aufloesung, ziel, vorschlag }: { aufloesung: Aufloesung; ziel: Ziel; vorschlag?: Quality }) {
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
      {stand && <Ergebnis {...stand} ziel={ziel} />}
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
