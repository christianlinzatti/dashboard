"use client";

import { useState } from "react";
import { Hinweis } from "../ui/bausteine";
import { knopf } from "../ui/stil";

export function Kopieren({ text }: { text: string }) {
  const [stand, setStand] = useState("");
  const kopiere = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStand("Kopiert.");
    } catch {
      // ohne https (Heimnetz) gibt es keine Zwischenablage
      setStand("Kopieren ist hier nicht erlaubt.");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={knopf("neben", "s")} onClick={() => void kopiere()}>
        Ergebnis kopieren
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
