import { abschnitteOf } from "@/lib/song-context/abschnitte";
import type { BookletBild, SongStatic } from "@/lib/song-context/schema";
import type { Section } from "@/lib/song-context/basis";

/** so lange steht ein Bild in ruhigen Teilen */
const BOOKLET_MS = 10_000;
/** jeder dritte Platz gehört dem Künstlerlogo (mit dem Künstlerfoto dahinter), der erste des Songs auch */
const LOGO_ALLE = 3;
const RUHIG: ReadonlySet<Section["kind"]> = new Set(["intro", "instrumental", "bridge", "outro"]);

type Lied = Pick<SongStatic, "lyrics" | "memory" | "track" | "booklet">;

/** Beispielbilder für `?booklet=1` – Demos haben sonst kein Booklet */
const BEISPIEL: BookletBild[] = ["/demo/mira-sol.svg", "/demo/kai-vento.svg"].map((url) => ({
  url,
  ausschnitt: { x: 0, y: 0.1, b: 1, h: 0.44 },
}));
const erzwungen = () =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("booklet") === "1" ? BEISPIEL : undefined;

/** Bildnachweis unter der Bühne; Beispielbilder (lokale Pfade) brauchen keinen */
export const bookletCredit = (b: BookletBild, album = ""): string | null =>
  b.url.startsWith("/") ? null : `Bild: Booklet${album ? ` „${album}“` : ""} · Cover Art Archive`;

/** Plätze eines ruhigen Teils: je 10 s, ein kurzer Rest gehört zum letzten */
const plaetze = (s: { startMs: number; endMs: number }) => Math.max(1, Math.round((s.endMs - s.startMs) / BOOKLET_MS));

/**
 * Foto aus dem Booklet auf der LED-Wand: nur in ruhigen Teilen (Intro, Instrumental, Bridge, Outro), im Wechsel mit dem
 * Künstlerlogo. In Strophe und Refrain bleibt es beim Künstlerfoto. Ohne bekannten Aufbau wechseln
 * sie sich den ganzen Song über ab.
 */
export function bookletAt(song: Lied, t: number): { bild: BookletBild; danach: BookletBild } | null {
  const bilder = song.booklet?.length ? song.booklet : erzwungen();
  if (!bilder?.length || t < 0 || t > song.track.durationMs) return null;
  const teile = abschnitteOf(song);
  let platz = 0;
  if (teile.length) {
    const ruhig = teile.filter((s) => RUHIG.has(s.kind));
    const i = ruhig.findIndex((s) => s.startMs <= t && t < s.endMs);
    if (i < 0) return null;
    const imTeil = Math.min(plaetze(ruhig[i]!) - 1, Math.floor((t - ruhig[i]!.startMs) / BOOKLET_MS));
    platz = ruhig.slice(0, i).reduce((n, s) => n + plaetze(s), 0) + imTeil;
  } else platz = Math.floor(t / BOOKLET_MS);
  if (platz % LOGO_ALLE === 0) return null;
  // laufende Nummer ohne die Logo-Plätze
  const nr = platz - Math.floor(platz / LOGO_ALLE) - 1;
  return { bild: bilder[nr % bilder.length]!, danach: bilder[(nr + 1) % bilder.length]! };
}
