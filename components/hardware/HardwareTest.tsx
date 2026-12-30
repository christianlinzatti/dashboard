"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AUFLOESUNGEN,
  eigenerBildschirm,
  geraetAus,
  grafikchip,
  STELLEN,
  type Aufloesung,
  type Geraet,
} from "@/lib/hardware/messung";
import { alsText, fazit, kriterien, MINDEST_ZIEL, urteil, ZIELE, type StufenErgebnis, type Ziel } from "@/lib/hardware/urteil";
import { qualities } from "@/lib/stage/quality";
import { Hinweis, Karte, Meldung, Seite } from "../ui/bausteine";
import { knopf, wahl } from "../ui/stil";
import { Dauertest } from "./Dauertest";
import { Diagnose } from "./Diagnose";
import { Kriterien, UrteilMarke } from "./Kriterien";
import { Rahmen } from "./Rahmen";
import { Sichern, SoftwareHinweis } from "./Sichern";

const nie = () => () => undefined;

let eigen: Aufloesung | undefined;
/** einmal je Seite: die Größe des Bildschirms, nicht des Fensters */
const meinBildschirm = () => (eigen ??= eigenerBildschirm(screen.width, screen.height, window.devicePixelRatio || 1));

let gefunden: Geraet | null | undefined;
/** Welcher Grafikchip zeichnet hier? Einmal je Seite, der Kontext wird gleich wieder frei; null: der Browser kann kein WebGL */
function meineGrafik(): Geraet | null {
  if (gefunden !== undefined) return gefunden;
  const gl = document.createElement("canvas").getContext("webgl2");
  gefunden = gl && geraetAus(grafikchip(gl));
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gefunden;
}

/** Vor dem Test: Ohne Grafikbeschleunigung wäre jede Messung umsonst */
function GrafikPruefung() {
  const g = useSyncExternalStore(nie, meineGrafik, () => undefined);
  if (g === undefined) return null;
  if (g && !g.software)
    return (
      <p className="text-sm text-white/60" data-testid="hardware-grafik" data-art="gut">
        Grafik: {g.grafik}
      </p>
    );
  return (
    <Hinweis testId="hardware-grafik">
      {g
        ? `Die Grafikbeschleunigung ist in diesem Browser aus, die Bilder rechnet der Prozessor (${g.grafik}). Ein Test sagt so nichts über das Gerät. Schalte sie in den Einstellungen des Browsers ein (Chrome: „System“, „Grafikbeschleunigung verwenden“) und lade die Seite neu.`
        : "Dieser Browser kann kein 3D (WebGL 2). Die Bühne läuft hier nicht, ein Test ist nicht möglich."}
    </Hinweis>
  );
}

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
        if (neu.length === qualities.length || urteil(neu.at(-1)!, MINDEST_ZIEL) === "nicht stabil")
          return onFertig(neu, m.geraet);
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

type Stand = { werte: StufenErgebnis[]; aufloesung: Aufloesung; geraet: Geraet | null };

function Ergebnis({ werte, aufloesung, geraet, ziel }: Stand & { ziel: Ziel }) {
  const f = fazit(werte, geraet, ziel);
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
              <th className="pr-3 font-semibold">Urteil</th>
              {STELLEN.map((s) => (
                <th key={s.name} className="pr-3 font-semibold">
                  {s.name}
                </th>
              ))}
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
                      <td className="pr-3">
                        <UrteilMarke urteil={urteil(e, ziel)} />
                      </td>
                      {e.werte.map((w, i) => (
                        <td key={i} className="whitespace-nowrap pr-3">
                          {w.fps} <span className="text-sm text-white/60">(min. {w.tief})</span>
                        </td>
                      ))}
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
        Bilder pro Sekunde bei {aufloesung.name}, in Klammern die schwächste Sekunde. „Club“ hat als einzige Bühne einen
        spiegelnden Boden. Mehr als sein Bildschirm zeigt (meist 60), schafft kein Gerät.
        {geraet && ` Grafik: ${geraet.grafik}`}
      </p>
      {!geraet?.software &&
        werte.map((e) => (
          <details key={e.stufe} open={e.stufe === (f.stufe ?? "niedrig")}>
            <summary className="min-h-11 cursor-pointer py-2">
              „{e.stufe}“ läuft {urteil(e, ziel)}: die Kriterien
            </summary>
            <Kriterien liste={kriterien(e, ziel)} testId={`hardware-kriterien-${e.stufe}`} />
          </details>
        ))}
      <Sichern
        test="hardware-test"
        text={alsText(werte, aufloesung, geraet, ziel)}
        daten={{
          ziel,
          stufen: werte.map((e) => ({
            stufe: e.stufe,
            urteil: geraet?.software ? "ungültig" : urteil(e, ziel),
            kriterien: kriterien(e, ziel),
            stellen: e.werte.map((w, i) => ({ stelle: STELLEN[i]?.name, ...w })),
          })),
        }}
        aufloesung={aufloesung}
        geraet={geraet}
      />
    </Karte>
  );
}

/** `/hardware`: Reicht dieses Gerät für die Bühne? Ohne Anmeldung, damit es auch auf einem geliehenen Gerät geht. */
export function HardwareTest() {
  const [aufloesung, setAufloesung] = useState<Aufloesung>(AUFLOESUNGEN[0]!);
  const [ziel, setZiel] = useState<Ziel>(30);
  const bildschirm = useSyncExternalStore(nie, meinBildschirm, () => null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");
  const [ergebnis, setErgebnis] = useState<Stand | null>(null);
  return (
    <Seite titel="Hardware-Test" wege={[{ href: "/", text: "Dashboard" }]} testId="hardware">
      <Karte titel="Was willst du messen?" id="wahl">
        <GrafikPruefung />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">Auflösung des Displays, das du verwenden willst</legend>
          <div className="flex flex-wrap gap-2">
            {[...AUFLOESUNGEN, ...(bildschirm ? [bildschirm] : [])].map((a) => (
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
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">So viele Bilder pro Sekunde soll das Gerät halten</legend>
          <div className="flex flex-wrap gap-2">
            {ZIELE.map((z) => (
              <button
                key={z.fps}
                type="button"
                className={wahl(z.fps === ziel, "s")}
                aria-pressed={z.fps === ziel}
                onClick={() => setZiel(z.fps)}
              >
                {z.name} <span className="text-sm opacity-70">{z.zusatz}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-white/60">
          Gilt für alle drei Tests auf dieser Seite. Ein anderes Ziel bewertet ein fertiges Ergebnis neu, ohne noch einmal zu
          messen.
        </p>
      </Karte>
      <Karte titel="Reicht dieses Gerät?" id="test">
        <p>
          Der Test spielt vier anspruchsvolle Stellen eines Demo-Songs in den Stufen „niedrig“, „mittel“ und „hoch“ und zählt die
          Bilder pro Sekunde. Das dauert etwa drei Minuten. Lass das Fenster so lange offen und möglichst groß und beende andere
          Programme.
        </p>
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
      {ergebnis && <Ergebnis {...ergebnis} ziel={ziel} />}
      <Dauertest
        aufloesung={aufloesung}
        ziel={ziel}
        vorschlag={ergebnis ? fazit(ergebnis.werte, ergebnis.geraet, ziel).stufe : undefined}
      />
      <Diagnose aufloesung={aufloesung} ziel={ziel} />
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
