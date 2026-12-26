import { hash } from "@/lib/avatars/casting";
import type { SongStatic } from "@/lib/song-context/schema";
import type { LightFrame } from "@/lib/stage/typen";
import type { Tafel } from "./tafel";

/** Was als Künstlerlogo auf der LED-Wand steht: ein echtes Logo (Bild) oder ein gezeichneter Schriftzug */
export type WandLogo = { url: string } | { name: string; stil: SchriftStil } | null;

/** Machart des Schriftzugs – fest je Künstler, damit er bei jedem Song gleich aussieht */
const SCHRIFT_STILE = ["block", "kontur", "schwung"] as const;
export type SchriftStil = (typeof SCHRIFT_STILE)[number];

/** `?logo=1` (Beispielbild) bzw. `?logo=block|kontur|schwung` (Schriftzug) – Demos haben sonst kein Logo */
export function logoParam(search: string): "bild" | SchriftStil | undefined {
  const v = new URLSearchParams(search).get("logo");
  return v === "1" ? "bild" : SCHRIFT_STILE.find((s) => s === v);
}

export const forcedLogo = () => (typeof window === "undefined" ? undefined : logoParam(window.location.search));

/** Schriftzüge über dieser Länge wären auf der Wand nur noch eine dünne Zeile */
const MAX_NAME = 32;

/**
 * Logo des Leads: das echte (TheAudioDB), sonst sein Name als Schriftzug. Der kommt erst, wenn die Band-Infos da sind –
 * sonst stünde kurz der Schriftzug und würde dann vom Logo ersetzt. Demos bleiben ohne (Referenzbilder).
 */
export function wandLogo(song: Pick<SongStatic, "artists" | "info" | "status">, erzwungen?: "bild" | SchriftStil): WandLogo {
  const lead = song.artists[0];
  if (!lead) return null;
  if (erzwungen === "bild") return { url: "/demo/test-logo.svg" };
  if (erzwungen) return { name: lead.name, stil: erzwungen };
  const url = song.info?.artists[lead.spotifyId]?.logo;
  if (url) return { url };
  const st = song.status?.info?.state;
  const fertig = st === "ok" || st === "missing" || st === "error";
  const name = lead.name.trim();
  if (!fertig || lead.spotifyId.startsWith("demo-") || !name || name.length > MAX_NAME) return null;
  return { name, stil: SCHRIFT_STILE[hash(`${name}:schriftzug`) % SCHRIFT_STILE.length]! };
}

/**
 * Ist die Wand frei fürs Logo? Nicht, solange die Laser dort schreiben oder zeichnen (Name zum Schlussakkord, Ziffern,
 * Titel) oder die Stadion-Tafel etwas zeigt – beides liegt an derselben Stelle.
 */
export const wandFrei = (lasers: Pick<LightFrame["lasers"], "on" | "figure" | "title">, tafel: Tafel | null) =>
  !(lasers.on && (lasers.figure || lasers.title)) && !(tafel && tafel.amount > 0);

/** Name in eine oder zwei ähnlich lange Zeilen (ab 14 Zeichen, nur zwischen Wörtern) */
export function zeilen(name: string): string[] {
  const w = name.split(/\s+/).filter(Boolean);
  if (name.length < 14 || w.length < 2) return [w.join(" ")];
  let best = 1;
  const diff = (i: number) => Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length);
  for (let i = 2; i < w.length; i++) if (diff(i) < diff(best)) best = i;
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")];
}
