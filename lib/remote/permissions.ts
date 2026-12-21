import type { CommandInput } from "@/lib/song-context/snapshot";

/**
 * Wer an der Fernbedienung was darf. „konto“ = mit demselben Spotify-Konto angemeldet wie der Bildschirm (alles);
 * „gast“ = über einen Gäste-Link (QR-Code) ohne eigenes Konto: Musik steuern und Effekte zünden, aber nicht Bühne,
 * Lampen, Lyrics-Versatz oder Bildschirm umstellen; als Handylicht im Publikum stehen (gemerkte Playlists nur abspielen), keine Lieblingssongs ändern und keine Warteschlange lesen.
 */
export type RemoteRole = "konto" | "gast";

export const GUEST_COMMANDS: ReadonlySet<CommandInput["type"]> = new Set([
  "effekt",
  "zugabe",
  "foto",
  "wiedergabe",
  "lautstaerke",
  "springen",
  "warteschlange",
  // gemerkte Playlist abspielen (merken und ändern nur mit Konto auf /playlists)
  "playlist",
  // als Handylicht vorn in der Menge stehen und jubeln (lib/show/gaeste-lichter.ts)
  "handylicht",
  "jubeln",
  // in der Zugabe-Abstimmung mitstimmen (lib/show/zugabe-abstimmung.ts)
  "stimme",
]);

export const allowed = (role: RemoteRole, type: CommandInput["type"]) => role === "konto" || GUEST_COMMANDS.has(type);

/** Was die Fernbedienung zeigt: Gäste bekommen nur den Song und die Bühne, nichts Persönliches */
export function forRole<T extends Record<string, unknown>>(snapshot: T | null, role: RemoteRole) {
  if (!snapshot || role === "konto") return snapshot;
  const keep = [
    "trackKey",
    "title",
    "artists",
    "album",
    "isPlaying",
    "positionMs",
    "durationMs",
    "palette",
    "stage",
    "updatedAt",
    "volume",
    "upNext",
    "acks",
    "vote",
    "wave",
  ];
  return Object.fromEntries(Object.entries(snapshot).filter(([k]) => keep.includes(k))) as Partial<T>;
}
