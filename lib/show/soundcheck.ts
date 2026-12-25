import { createStore } from "zustand/vanilla";

/**
 * Soundcheck im Leerlauf (KONZEPT Stufe 21): kurz nach der Musik oder nach einer Berührung lebt die leere Halle auf dem
 * Startbildschirm in 3D. Nur ein paar Minuten – danach übernimmt wieder die Fassung ohne 3D (`LeereHalle.tsx`), damit der
 * Raspberry Pi nicht stundenlang rechnet. Was auf der Bühne geschieht, steht in `lib/stage/soundcheck.ts`.
 */

/** so lange läuft er nach dem letzten Song bzw. der letzten Berührung */
export const SOUNDCHECK_MS = 3 * 60_000;
/** so lange blendet er am Ende aus (dann erst verschwindet die 3D-Szene) */
export const SOUNDCHECK_AUS_MS = 2500;

type State = {
  /** Beginn (performance.now()), null: aus */
  seit: number | null;
  /** Ende (performance.now()); jede Berührung schiebt es hinaus */
  bis: number;
  /** Musik hat den Soundcheck beendet: das Saallicht ging aus, das Bild ist dunkel, bis die Bühne steht */
  dunkel: boolean;
  beginne: (jetzt: number) => void;
  /** Musik läuft: Licht aus. Nur wenn er gerade zu sehen war, folgt das Dunkel */
  musik: () => void;
  vorbei: () => void;
  hell: () => void;
};

export const soundcheckStore = createStore<State>()((set) => ({
  seit: null,
  bis: 0,
  dunkel: false,
  // wer noch mittendrin tippt, sieht denselben Ablauf weiterlaufen; nach dem Ende beginnt er von vorn
  beginne: (jetzt) => set((s) => ({ seit: s.seit !== null && jetzt < s.bis ? s.seit : jetzt, bis: jetzt + SOUNDCHECK_MS })),
  musik: () => set((s) => (s.seit === null ? s : { seit: null, dunkel: true })),
  vorbei: () => set({ seit: null }),
  hell: () => set({ dunkel: false }),
}));

/** Zum Ansehen und für Tests: `/?soundcheck=<ms>` – der Startbildschirm mit dem Soundcheck, eingefroren an dieser Stelle */
export function forcedSoundcheck(): number | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("soundcheck");
  const ms = Number(v);
  return v && Number.isFinite(ms) && ms >= 0 ? ms : null;
}
