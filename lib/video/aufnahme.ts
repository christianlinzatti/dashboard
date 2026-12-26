import { createStore } from "zustand/vanilla";
import type { Lyrics } from "@/lib/song-context/schema";
import type { Vorlage } from "./moment";

/**
 * Nachrichten zwischen dem Startbildschirm und dem Rahmen `/aufnahme`, der das Kurzvideo zeichnet (nur eigene Adresse).
 * Der Rahmen hat seinen eigenen Song-Kontext – Musik, Rückblick und Einstellungen des Bildschirms bleiben unberührt.
 */
export type Auftrag = {
  aufnahme: "start";
  vorlage: Vorlage;
  vonMs: number;
  /** nur für Tests: kürzer als 15 Sekunden */ bilder?: number;
};
export type Meldung =
  | { aufnahme: "bereit" }
  | { aufnahme: "anteil"; anteil: number }
  | { aufnahme: "fertig"; daten: ArrayBuffer }
  | { aufnahme: "fehler"; text: string };

/** nur im Rahmen gesetzt: die Bühne spielt diesen fertigen Plan, statt neu zu planen, und schreibt nichts ins Gedächtnis */
export const aufnahmeStore = createStore<{
  vorlage: Vorlage | null;
  /** es wird aufgenommen: die Bühne zeichnet nur noch, wenn `zeichne` es sagt, und rechnet mit dessen Uhr */
  takt: boolean;
}>()(() => ({ vorlage: null, takt: false }));

/** Songtext, den die Bühne anschreiben darf: im Video keiner – es wird weitergegeben (Rechte, wie der Ton) */
export const zumAnschreiben = (lyrics: Lyrics | undefined): Lyrics | undefined =>
  aufnahmeStore.getState().vorlage ? undefined : lyrics;

/** `/?videobilder=20`: kurzes Video für Tests und zum Ausprobieren */
export function testBilder(): number | undefined {
  const n = Number(new URLSearchParams(window.location.search).get("videobilder"));
  return Number.isInteger(n) && n > 0 && n <= 450 ? n : undefined;
}
