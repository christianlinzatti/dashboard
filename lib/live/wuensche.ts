import type { CommandInput } from "@/lib/song-context/snapshot";
import { normalizeLine } from "@/lib/lyrics/text";

/**
 * Songwünsche der Gäste (Befehl „wunsch“): Spotify lässt Apps nichts aus der Warteschlange entfernen, darum begrenzt
 * der Bildschirm, wie viel hineinkommt – je Handy, insgesamt, und denselben Song nicht gleich noch mal. Der Zähler lebt
 * nur im Browser des Bildschirms: alle Gäste-Befehle laufen über ihn, und nur er weiß, ob ein Wunsch geklappt hat.
 */
export const WUNSCH_FENSTER_MS = 10 * 60_000;
export const WUNSCH_JE_HANDY = 3;
/** Geräte-IDs kommen vom Handy und lassen sich neu würfeln – diese Grenze gilt für alle zusammen */
export const WUNSCH_GESAMT = 15;
export const WUNSCH_GLEICH_MS = 60 * 60_000;

export type Wunsch = Omit<Extract<CommandInput, { type: "wunsch" }>, "type">;
export type WunschEintrag = { geraet: string; song: string; at: number };

const songKey = (w: Pick<Wunsch, "title" | "artist">) => `${normalizeLine(w.title)}|${normalizeLine(w.artist)}`;

const minuten = (ms: number) => {
  const n = Math.max(1, Math.ceil(ms / 60_000));
  return n === 1 ? "einer Minute" : `${n} Minuten`;
};

/** Warum der Wunsch gerade nicht geht (null = geht) */
export function wunschGrund(liste: readonly WunschEintrag[], w: Wunsch, now: number): string | null {
  const song = songKey(w);
  if (liste.some((e) => e.song === song && now - e.at < WUNSCH_GLEICH_MS)) return "Der Song ist schon gewünscht.";
  const neu = liste.filter((e) => now - e.at < WUNSCH_FENSTER_MS);
  const frei = (l: readonly WunschEintrag[], max: number) => minuten(l[l.length - max]!.at + WUNSCH_FENSTER_MS - now);
  const eigene = neu.filter((e) => e.geraet === w.geraet);
  if (eigene.length >= WUNSCH_JE_HANDY) return `Der nächste Wunsch geht in ${frei(eigene, WUNSCH_JE_HANDY)}.`;
  if (neu.length >= WUNSCH_GESAMT) return `Gerade gibt es sehr viele Wünsche – versuch es in ${frei(neu, WUNSCH_GESAMT)}.`;
  return null;
}

let liste: WunschEintrag[] = [];

/**
 * Wunsch eintragen, bevor er zu Spotify geht (zwei schnelle Tipps zählen sonst nicht mit). Schlägt er fehl, nimmt
 * `zurueck` ihn wieder heraus.
 */
export function wunschEintragen(w: Wunsch, now = Date.now()): { grund: string } | { zurueck: () => void } {
  const grund = wunschGrund(liste, w, now);
  if (grund) return { grund };
  const e: WunschEintrag = { geraet: w.geraet, song: songKey(w), at: now };
  liste = [...liste.filter((x) => now - x.at < WUNSCH_GLEICH_MS), e];
  return { zurueck: () => void (liste = liste.filter((x) => x !== e)) };
}
