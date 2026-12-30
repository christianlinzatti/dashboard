import { spokenTitle } from "@/lib/show/announce";
import type { Ton } from "@/lib/show/ton";
import type { SongStatic } from "@/lib/song-context/schema";

/** höchstens so viele verschiedene Schilder (Kacheln in der Textur) */
export const SIGN_TILES = 8;
/** längere Texte passen nicht lesbar aufs Schild */
const MAX_LEN = 22;

/** Was am Ende des Abends auf den Schildern steht – je Musikrichtung */
const RUFE: Record<Ton | "sonst", readonly [string, string]> = {
  rap: ["ZUGABE!", "MACHT LÄRM!"],
  deutschrock: ["ZUGABE!", "AUS VOLLER KEHLE!"],
  techno: ["EINEN NOCH!", "BIS ES HELL WIRD"],
  sonst: ["ZUGABE!", "BESTER ABEND!"],
};

/**
 * Was die Fans auf ihre Schilder schreiben: Künstlername mit Herz, Songtitel, Heimatort ♥ Künstler, „ZUGABE!“ …
 * Je Song gleich (Reihenfolge fest), höchstens acht verschiedene.
 */
export function signTexts(
  song: Pick<SongStatic, "artists" | "track"> & Partial<Pick<SongStatic, "concertArea">>,
  /** Schild zur Widmung („Für Alex ♥“, lib/show/widmung.ts) – steht dann vorn */
  widmung?: string,
  /** Schild des Fans aus der Geschichte im Publikum (lib/show/fan-geschichte.ts) – steht danach; nur er trägt es */
  fan?: string,
  ton?: Ton | null,
): string[] {
  const lead = song.artists[0]?.name;
  if (!lead) return [];
  const feature = song.artists.find((a) => a.role === "feature")?.name;
  const title = spokenTitle(song.track.title);
  const city = song.concertArea?.name;
  const [zugabe, spruch] = RUFE[ton ?? "sonst"];
  const all = [
    ...(widmung ? [widmung] : []),
    ...(fan ? [fan] : []),
    `♥ ${lead} ♥`,
    lead.toUpperCase(),
    `„${title}“`,
    city ? `${city} ♥ ${lead}` : `Wir ♥ ${lead}`,
    zugabe,
    feature ? `${feature} ♥` : "♥ ♥ ♥",
    spruch,
    "♥",
  ];
  return [...new Set(all.filter((t) => t.length <= MAX_LEN))].slice(0, SIGN_TILES);
}

/**
 * Schild mit dem Namen des Leads (für das Finale): der Name in Großbuchstaben, sonst das erste Schild, auf dem er
 * steht, sonst das erste überhaupt – Index in `texts`
 */
export function leadSignTile(texts: readonly string[], lead: string | undefined): number {
  if (!lead) return 0;
  const exact = texts.indexOf(lead.toUpperCase());
  if (exact >= 0) return exact;
  return Math.max(
    0,
    texts.findIndex((t) => t.includes(lead)),
  );
}

/**
 * Kachel je Träger: reihum über die Texte; mit Fan trägt nur er seine Kachel, die anderen reihum die übrigen
 * (ohne Fan wie bisher)
 */
export function signTiles(count: number, texts: number, fan?: { holder: number; tile: number }): Float32Array {
  const n = Math.max(texts, 1);
  if (!fan || fan.tile < 0 || n < 2) return Float32Array.from({ length: count }, (_, i) => i % n);
  const others = Array.from({ length: n }, (_, k) => k).filter((k) => k !== fan.tile);
  let j = 0;
  return Float32Array.from({ length: count }, (_, i) => (i === fan.holder ? fan.tile : others[j++ % others.length]!));
}
