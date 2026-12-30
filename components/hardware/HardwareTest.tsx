"use client";

import { useEffect, useRef, useState } from "react";
import {
  alsText,
  AUFLOESUNGEN,
  fazit,
  STELLEN,
  urteil,
  type Aufloesung,
  type Geraet,
  type StufenErgebnis,
} from "@/lib/hardware/messung";
import { qualities } from "@/lib/stage/quality";
import { Hinweis, Karte, Meldung, Seite } from "../ui/bausteine";
import { etikett, knopf, wahl } from "../ui/stil";
import { Dauertest } from "./Dauertest";
import { Diagnose } from "./Diagnose";
import { Kopieren, SoftwareHinweis } from "./Kopieren";
import { Rahmen } from "./Rahmen";

const TON = { flüssig: "gut", knapp: "warnung", ruckelt: "neutral" } as const;

/** Eine Stufe nach der anderen, jede frisch geladen */
function Lauf({
  aufloesung,
  onFertig,
  onAbbruch,
}: {
  aufloesung: Aufloesung;
  onFertig: (e: StufenErgebnis[], g: Geraet | null) => void;
  onAbbruch: (fehler?: string) => void;
}) {
  const [ergebnisse, setErgebnisse] = useState<StufenErgebnis[]>([]);
  const [stelle, setStelle] = useState<number | null>(null);
  const stufe = qualities[ergebnisse.length]!;
  return (
    <Rahmen
      aufloesung={aufloesung}
      stufe={stufe}
      onStumm={() => onAbbruch("Die Bühne antwortet nicht. Besteht eine Verbindung zum Internet?")}
      onNachricht={(m) => {
        if (m.messung === "stelle") return setStelle(m.nr);
        if (m.messung === "fehler") return onAbbruch(m.text);
        if (m.messung !== "fertig") return;
        const neu = [...ergebnisse, { stufe, werte: m.werte }];
        // ruckelt es schon hier, braucht man die höheren Stufen nicht mehr zu messen
        if (neu.length === qualities.length || urteil(neu.at(-1)!) === "ruckelt") return onFertig(neu, m.geraet);
        setStelle(null);
        setErgebnisse(neu);
      }}
    >
      <p role="status" data-testid="hardware-stand">
        Stufe {ergebnisse.length + 1} von {qualities.length}, „{stufe}“:{" "}
        {stelle === null ? "Die Bühne lädt …" : `${STELLEN[stelle]?.name} wird gemessen …`}
      </p>
      <button type="button" className={knopf("neben", "s")} onClick={() => onAbbruch()}>
        Abbrechen
      </button>
    </Rahmen>
  );
}

function Ergebnis({ werte, aufloesung, geraet }: { werte: StufenErgebnis[]; aufloesung: Aufloesung; geraet: Geraet | null }) {
  const f = fazit(werte, geraet);
  // das Ergebnis steht unter dem Knopf: hinscrollen
  const oben = useRef<HTMLParagraphElement>(null);
  useEffect(() => oben.current?.scrollIntoView({ block: "center" }), []);
  return (
    <Karte titel="Ergebnis" id="ergebnis" testId="hardware-ergebnis">
      <p ref={oben} className="text-lg font-semibold" data-art={f.art} data-testid="hardware-fazit">
        {f.text}
      </p>
      {geraet?.software && <SoftwareHinweis />}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-sm text-white/60">
            <tr>
              <th className="py-1 pr-3 font-semibold">Stufe</th>
              {STELLEN.map((s) => (
                <th key={s.name} className="pr-3 font-semibold">
                  {s.name}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {qualities.map((q) => {
              const e = werte.find((x) => x.stufe === q);
              return (
                <tr key={q} className="border-t border-white/10" data-testid={`hardware-${q}`}>
                  <td className="py-2 pr-3 font-semibold">{q}</td>
                  {e ? (
                    <>
                      {e.werte.map((w, i) => (
                        <td key={i} className="whitespace-nowrap pr-3">
                          {w.fps} <span className="text-sm text-white/60">(min. {w.tief})</span>
                        </td>
                      ))}
                      <td>
                        <span className={etikett(TON[urteil(e)])}>{urteil(e)}</span>
                      </td>
                    </>
                  ) : (
                    <td colSpan={STELLEN.length + 1} className="text-white/60">
                      nicht gemessen, schon die Stufe davor ruckelt
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-white/60">
        Bilder pro Sekunde bei {aufloesung.name}, in Klammern die schwächste Sekunde. Flüssig ab 28, unter 20 ruckelt es sichtbar.
        Mehr als sein Bildschirm zeigt (meist 60), schafft kein Gerät.
        {geraet && ` Grafik: ${geraet.grafik}`}
      </p>
      <Kopieren text={alsText(werte, aufloesung, geraet)} />
    </Karte>
  );
}

/** `/hardware`: Reicht dieses Gerät für die Bühne? Ohne Anmeldung, damit es auch auf einem geliehenen Gerät geht. */
export function HardwareTest() {
  const [aufloesung, setAufloesung] = useState<Aufloesung>(AUFLOESUNGEN[0]);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");
  const [ergebnis, setErgebnis] = useState<{ werte: StufenErgebnis[]; aufloesung: Aufloesung; geraet: Geraet | null } | null>(
    null,
  );
  return (
    <Seite titel="Hardware-Test" wege={[{ href: "/", text: "Dashboard" }]} testId="hardware">
      <Karte titel="Reicht dieses Gerät?" id="test">
        <p>
          Der Test spielt drei anspruchsvolle Stellen eines Demo-Songs in den Stufen „niedrig“, „mittel“ und „hoch“ und zählt die
          Bilder pro Sekunde. Das dauert zwei bis drei Minuten. Lass das Fenster so lange offen und möglichst groß und beende
          andere Programme.
        </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">Auflösung des Displays, das du verwenden willst</legend>
          <div className="flex flex-wrap gap-2">
            {AUFLOESUNGEN.map((a) => (
              <button
                key={a.id}
                type="button"
                className={wahl(a.id === aufloesung.id, "s")}
                aria-pressed={a.id === aufloesung.id}
                onClick={() => setAufloesung(a)}
              >
                {a.name} <span className="text-sm opacity-70">{a.zusatz}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <button
            type="button"
            className={knopf("spotify")}
            onClick={() => {
              setFehler("");
              setErgebnis(null);
              setLaeuft(true);
            }}
            data-testid="hardware-start"
          >
            Test starten
          </button>
        </div>
        {fehler && (
          <Meldung art="fehler" testId="hardware-fehler">
            {fehler}
          </Meldung>
        )}
      </Karte>
      {ergebnis && <Ergebnis {...ergebnis} />}
      <Dauertest aufloesung={aufloesung} vorschlag={ergebnis ? fazit(ergebnis.werte, ergebnis.geraet).stufe : undefined} />
      <Diagnose aufloesung={aufloesung} />
      <Hinweis>
        Gemessen wird immer das Gerät, auf dem diese Seite offen ist. Ein schwächeres lässt sich nicht vortäuschen: Öffne die
        Seite dafür auf genau dem Gerät, das du kaufen willst, zum Beispiel auf einem geliehenen.
      </Hinweis>
      {laeuft && (
        <Lauf
          aufloesung={aufloesung}
          onFertig={(werte, geraet) => {
            setErgebnis({ werte, aufloesung, geraet });
            setLaeuft(false);
          }}
          onAbbruch={(text) => {
            setFehler(text ?? "");
            setLaeuft(false);
          }}
        />
      )}
    </Seite>
  );
}
