"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  alsText,
  AUFLOESUNGEN,
  fazit,
  STELLEN,
  urteil,
  type Aufloesung,
  type Geraet,
  type MessNachricht,
  type StufenErgebnis,
} from "@/lib/hardware/messung";
import { qualities } from "@/lib/stage/quality";
import { Hinweis, Karte, Meldung, Seite } from "../ui/bausteine";
import { etikett, knopf, wahl } from "../ui/stil";

/** so lange darf der Rahmen schweigen; länger als seine eigene Frist (Messbuehne.tsx) */
const STILLE_MS = 120_000;
const TON = { flüssig: "gut", knapp: "warnung", ruckelt: "neutral" } as const;

/** Rahmen mit der Bühne in der gewählten Auflösung, verkleinert, falls das Fenster kleiner ist */
function Lauf({
  aufloesung,
  onFertig,
  onAbbruch,
}: {
  aufloesung: Aufloesung;
  onFertig: (e: StufenErgebnis[], g: Geraet | null) => void;
  onAbbruch: (fehler?: string) => void;
}) {
  const { breite, hoehe } = aufloesung;
  const frame = useRef<HTMLIFrameElement>(null);
  const [ergebnisse, setErgebnisse] = useState<StufenErgebnis[]>([]);
  const [stelle, setStelle] = useState<number | null>(null);
  const [scale, setScale] = useState(0);
  const stufe = qualities[ergebnisse.length]!;

  useEffect(() => {
    const passend = () => setScale(Math.min(1, window.innerWidth / breite, window.innerHeight / hoehe));
    passend();
    window.addEventListener("resize", passend);
    return () => window.removeEventListener("resize", passend);
  }, [breite, hoehe]);

  // der Bildschirm soll in den gut zwei Minuten nicht ausgehen; wer das nicht kann, misst trotzdem
  useEffect(() => {
    const sperre = navigator.wakeLock?.request("screen").catch(() => undefined);
    return () => void sperre?.then((s) => s?.release());
  }, []);

  useEffect(() => {
    const stumm = () => onAbbruch("Die Bühne antwortet nicht. Besteht eine Verbindung zum Internet?");
    let wache = setTimeout(stumm, STILLE_MS);
    const hoeren = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as MessNachricht | null;
      if (!m?.messung) return;
      clearTimeout(wache);
      wache = setTimeout(stumm, STILLE_MS);
      if (m.messung === "stelle") return setStelle(m.nr);
      if (m.messung === "fehler") return onAbbruch(m.text);
      const neu = [...ergebnisse, { stufe, werte: m.werte }];
      // ruckelt es schon hier, braucht man die höheren Stufen nicht mehr zu messen
      if (neu.length === qualities.length || urteil(neu.at(-1)!) === "ruckelt") return onFertig(neu, m.geraet);
      setStelle(null);
      setErgebnisse(neu);
    };
    window.addEventListener("message", hoeren);
    return () => {
      clearTimeout(wache);
      window.removeEventListener("message", hoeren);
    };
  }, [ergebnisse, stufe, onFertig, onAbbruch]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-black" data-testid="hardware-lauf">
      <div style={{ width: breite * scale, height: hoehe * scale }}>
        <iframe
          key={stufe}
          ref={frame}
          src={`/messung?stufe=${stufe}`}
          title="Bühne des Hardware-Tests"
          tabIndex={-1}
          className="pointer-events-none origin-top-left border-0"
          style={{ width: breite, height: hoehe, transform: `scale(${scale})` }}
        />
      </div>
      <div className="fixed inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-3 bg-black p-3 text-white">
        <p role="status" data-testid="hardware-stand">
          Stufe {ergebnisse.length + 1} von {qualities.length}, „{stufe}“:{" "}
          {stelle === null ? "Die Bühne lädt …" : `${STELLEN[stelle]?.name} wird gemessen …`}
        </p>
        <button type="button" className={knopf("neben", "s")} onClick={() => onAbbruch()}>
          Abbrechen
        </button>
      </div>
    </div>
  );
}

function Ergebnis({ werte, aufloesung, geraet }: { werte: StufenErgebnis[]; aufloesung: Aufloesung; geraet: Geraet | null }) {
  const [kopiert, setKopiert] = useState("");
  const f = fazit(werte, geraet);
  // das Ergebnis steht unter dem Knopf: hinscrollen
  const oben = useRef<HTMLParagraphElement>(null);
  useEffect(() => oben.current?.scrollIntoView({ block: "center" }), []);
  const kopiere = () =>
    navigator.clipboard?.writeText(alsText(werte, aufloesung, geraet)).then(
      () => setKopiert("Kopiert."),
      () => setKopiert("Kopieren ist hier nicht erlaubt."),
    ) ?? setKopiert("Kopieren ist hier nicht erlaubt.");
  return (
    <Karte titel="Ergebnis" id="ergebnis" testId="hardware-ergebnis">
      <p ref={oben} className="text-lg font-semibold" data-art={f.art} data-testid="hardware-fazit">
        {f.text}
      </p>
      {geraet?.software && (
        <Hinweis testId="hardware-software">
          Schalte sie in den Einstellungen des Browsers ein (Chrome: „System“, „Grafikbeschleunigung verwenden“) und miss noch
          einmal.
        </Hinweis>
      )}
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
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={knopf("neben", "s")} onClick={() => void kopiere()}>
          Ergebnis kopieren
        </button>
        <span role="status">{kopiert}</span>
      </div>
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
  // feste Funktionen: der Lauf hängt sie in einen Effekt mit Frist
  const onFertig = useCallback(
    (werte: StufenErgebnis[], geraet: Geraet | null) => {
      setErgebnis({ werte, aufloesung, geraet });
      setLaeuft(false);
    },
    [aufloesung],
  );
  const onAbbruch = useCallback((text?: string) => {
    setFehler(text ?? "");
    setLaeuft(false);
  }, []);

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
      <Hinweis>
        Gemessen wird immer das Gerät, auf dem diese Seite offen ist. Ein schwächeres lässt sich nicht vortäuschen: Öffne die
        Seite dafür auf genau dem Gerät, das du kaufen willst, zum Beispiel auf einem geliehenen. Kleine Rechner werden bei Hitze
        langsamer, also ruhig nach einer halben Stunde noch einmal messen.
      </Hinweis>
      {laeuft && <Lauf aufloesung={aufloesung} onFertig={onFertig} onAbbruch={onAbbruch} />}
    </Seite>
  );
}
