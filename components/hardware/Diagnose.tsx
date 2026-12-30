"use client";

import { useEffect, useRef, useState } from "react";
import { DIAGNOSE_STELLEN, diagnoseAlsText, diagnoseFazit, LAEUFE, msText, werteAus } from "@/lib/hardware/diagnose";
import type { Aufloesung, Aufwand, Geraet } from "@/lib/hardware/messung";
import { UNGUELTIG, type Ziel } from "@/lib/hardware/urteil";
import { Karte, Meldung } from "../ui/bausteine";
import { knopf } from "../ui/stil";
import { Rahmen } from "./Rahmen";
import { Sichern, SoftwareHinweis } from "./Sichern";

type Stand = { ergebnisse: Aufwand[][]; geraet: Geraet; aufloesung: Aufloesung };

/** Ein Lauf nach dem anderen, jeder mit frisch geladener Bühne */
function Lauf({
  aufloesung,
  onFertig,
  onAbbruch,
}: {
  aufloesung: Aufloesung;
  onFertig: (s: Stand) => void;
  onAbbruch: (fehler?: string) => void;
}) {
  const [ergebnisse, setErgebnisse] = useState<Aufwand[][]>([]);
  const [stelle, setStelle] = useState<number | null>(null);
  const nr = ergebnisse.length;
  const ohne = LAEUFE[nr];
  return (
    <Rahmen
      aufloesung={aufloesung}
      stufe="hoch"
      art={`&diagnose=1${ohne ? `&ohne=${ohne.id}` : ""}`}
      lauf={nr}
      onStumm={() => onAbbruch("Die Bühne antwortet nicht. Besteht eine Verbindung zum Internet?")}
      onNachricht={(m) => {
        if (m.messung === "stelle") return setStelle(m.nr);
        if (m.messung === "fehler") return onAbbruch(m.text);
        if (m.messung !== "aufwand") return;
        const neu = [...ergebnisse, m.werte];
        // rechnet der Prozessor die Bilder, sagt auch der Rest nichts: nicht minutenlang weitermessen
        if (neu.length === LAEUFE.length || m.geraet.software) return onFertig({ ergebnisse: neu, geraet: m.geraet, aufloesung });
        setStelle(null);
        setErgebnisse(neu);
      }}
    >
      <p role="status" data-testid="diagnose-stand">
        Lauf {nr + 1} von {LAEUFE.length}, {ohne ? `ohne „${ohne.name}“` : "alles an"}:{" "}
        {stelle === null ? "Die Bühne lädt …" : `${DIAGNOSE_STELLEN[stelle]?.name} wird gemessen …`}
      </p>
      <button type="button" className={knopf("neben", "s")} onClick={() => onAbbruch()}>
        Abbrechen
      </button>
    </Rahmen>
  );
}

function Ergebnis({ ergebnisse, geraet, aufloesung, ziel }: Stand & { ziel: Ziel }) {
  const oben = useRef<HTMLParagraphElement>(null);
  useEffect(() => oben.current?.scrollIntoView({ block: "center" }), []);
  if (geraet.software)
    return (
      <div className="flex flex-col gap-4" data-testid="diagnose-ergebnis">
        <p ref={oben} className="text-lg font-semibold" data-testid="diagnose-fazit">
          {UNGUELTIG.text}
        </p>
        <SoftwareHinweis />
      </div>
    );
  const a = werteAus(ergebnisse);
  const groesste = Math.max(a.rauschen, ...a.zeilen.map((z) => z.max));
  return (
    <div className="flex flex-col gap-4" data-testid="diagnose-ergebnis">
      <p ref={oben} className="text-lg font-semibold" data-testid="diagnose-fazit">
        {diagnoseFazit(a, ziel)}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-sm text-white/60">
            <tr>
              <th className="py-1 pr-3 font-semibold">Spart ohne</th>
              {DIAGNOSE_STELLEN.map((s) => (
                <th key={s.name} className="pr-3 font-semibold">
                  {s.name}
                </th>
              ))}
              <th className="font-semibold">Bilder/s im Refrain</th>
            </tr>
          </thead>
          <tbody>
            {a.zeilen.map((z) => (
              <tr key={z.id} className="border-t border-white/10 align-top" data-testid={`diagnose-${z.id}`}>
                <td className="w-2/5 py-2 pr-3">
                  <span className={z.sicher ? "font-semibold" : "text-white/60"}>{z.name}</span>
                  {z.sicher ? (
                    <span
                      aria-hidden
                      className="mt-1 block h-2 rounded-r-sm bg-emerald-300"
                      style={{ width: `${(z.max / groesste) * 100}%` }}
                    />
                  ) : (
                    <span className="block text-sm text-white/60">nicht messbar</span>
                  )}
                </td>
                {z.spart.map((ms, i) => (
                  <td key={i} className={`whitespace-nowrap py-2 pr-3 ${ms > a.rauschen ? "" : "text-white/60"}`}>
                    {msText(ms)}
                  </td>
                ))}
                <td className="whitespace-nowrap py-2">
                  {a.voll.at(-1)!.fps} → {z.fps.at(-1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-white/60">
        Alles an:{" "}
        {DIAGNOSE_STELLEN.map((s, i) => `${s.name} ${msText(a.voll[i]!.ms)} je Bild (95 % unter ${msText(a.voll[i]!.p95)})`).join(
          ", ",
        )}
        . Genauigkeit: ± {msText(a.rauschen)}. Die Bildrate endet bei dem, was der Bildschirm zeigt (meist 60); darum zählen die
        Millisekunden. Grafik: {geraet.grafik}
      </p>
      <Sichern
        test="diagnose"
        text={diagnoseAlsText(a, aufloesung, geraet, ziel)}
        daten={{ stufe: "hoch", ziel, ...a }}
        aufloesung={aufloesung}
        geraet={geraet}
      />
    </div>
  );
}

/** Was kostet „hoch“? Misst die Stufe immer wieder, jedes Mal ohne eine andere Funktion */
export function Diagnose({ aufloesung, ziel }: { aufloesung: Aufloesung; ziel: Ziel }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");
  const [stand, setStand] = useState<Stand | null>(null);
  return (
    <Karte titel="Was kostet „hoch“?" id="diagnose">
      <p>
        Die Diagnose schaltet Bloom, Spiegelung, Publikum und die anderen Funktionen von „hoch“ nacheinander einzeln ab und misst,
        wie viel Zeit je Bild das spart. Gemessen wird in {aufloesung.name} auf der Bühne „Club“, nur sie hat einen spiegelnden
        Boden. Das dauert etwa sechs Minuten; das Gerät arbeitet dabei an seiner Grenze und wird warm.
      </p>
      <div>
        <button
          type="button"
          className={knopf("neben")}
          onClick={() => {
            setFehler("");
            setStand(null);
            setLaeuft(true);
          }}
          data-testid="diagnose-start"
        >
          Diagnose starten
        </button>
      </div>
      {fehler && (
        <Meldung art="fehler" testId="diagnose-fehler">
          {fehler}
        </Meldung>
      )}
      {stand && <Ergebnis {...stand} ziel={ziel} />}
      {laeuft && (
        <Lauf
          aufloesung={aufloesung}
          onFertig={(s) => {
            setStand(s);
            setLaeuft(false);
          }}
          onAbbruch={(text) => {
            setFehler(text ?? "");
            setLaeuft(false);
          }}
        />
      )}
    </Karte>
  );
}
