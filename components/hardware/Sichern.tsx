"use client";

import { useState } from "react";
import type { Aufloesung, Geraet } from "@/lib/hardware/messung";
import { Hinweis } from "../ui/bausteine";
import { knopf } from "../ui/stil";

/**
 * Ergebnis kopieren oder als Datei speichern, um Geräte zu vergleichen. Alles bleibt auf dem Gerät. Die Datei geht auch dort, wo der
 * Browser die Zwischenablage sperrt (ohne https, im Heimnetz).
 */
export function Sichern({
  test,
  text,
  daten,
  aufloesung,
  geraet,
}: {
  /** Name im Dateinamen, z. B. „dauertest“ */
  test: string;
  text: string;
  daten: Record<string, unknown>;
  aufloesung: Aufloesung;
  geraet: Geraet | null;
}) {
  const [stand, setStand] = useState("");
  const system = () => ({
    browser: navigator.userAgent,
    kerne: navigator.hardwareConcurrency,
    // gemessen wird sonst mit einem Pixel je Punkt
    pixeldichte: aufloesung.echt ? window.devicePixelRatio : 1,
  });
  const alles = () => {
    const s = system();
    return `${text}\nBrowser: ${s.browser}\nProzessorkerne: ${s.kerne}, Pixeldichte: ${s.pixeldichte}\n`;
  };
  const kopiere = async () => {
    try {
      await navigator.clipboard.writeText(alles());
      setStand("Kopiert.");
    } catch {
      setStand("Kopieren ist hier nicht erlaubt. Speichere stattdessen eine Datei.");
    }
  };
  const speichere = (art: "txt" | "json") => {
    const jetzt = new Date();
    const inhalt =
      art === "txt"
        ? alles()
        : JSON.stringify(
            {
              test,
              datum: jetzt.toISOString(),
              aufloesung: { breite: aufloesung.breite, hoehe: aufloesung.hoehe },
              ...system(),
              grafik: geraet?.grafik,
              ...daten,
            },
            null,
            2,
          );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([inhalt], { type: art === "txt" ? "text/plain;charset=utf-8" : "application/json" }));
    a.download = `sonic-stage-${test}-${aufloesung.breite}x${aufloesung.hoehe}-${jetzt.toISOString().slice(0, 10)}.${art}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setStand("Gespeichert.");
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={knopf("neben", "s")} onClick={() => void kopiere()}>
        Ergebnis kopieren
      </button>
      <button type="button" className={knopf("neben", "s")} onClick={() => speichere("txt")}>
        Als Text speichern
      </button>
      <button type="button" className={knopf("neben", "s")} onClick={() => speichere("json")}>
        Als JSON speichern
      </button>
      <span role="status">{stand}</span>
    </div>
  );
}

export const SoftwareHinweis = () => (
  <Hinweis testId="hardware-software">
    Schalte sie in den Einstellungen des Browsers ein (Chrome: „System“, „Grafikbeschleunigung verwenden“) und miss noch einmal.
  </Hinweis>
);
