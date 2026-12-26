import type { CommandInput } from "@/lib/song-context/snapshot";
import { gastStufen, type GastStufe } from "./stufen";

/**
 * Wer an der Fernbedienung was darf. „konto“ = mit demselben Spotify-Konto angemeldet wie der Bildschirm (alles);
 * „gast“ = über einen Gäste-Link (QR-Code) ohne eigenes Konto: je nach Stufe des Links nur mitfeiern, Songs wünschen
 * oder Musik und Effekte mitsteuern – nie Bühne, Lampen, Lyrics-Versatz, Bildschirm, Lieblingssongs oder Regie.
 */
export type RemoteRole = "konto" | "gast";

type CommandType = CommandInput["type"];

/** was jede Stufe zur vorigen dazubekommt */
const STUFE_COMMANDS: Record<GastStufe, readonly CommandType[]> = {
  mitfeiern: [
    // als Handylicht vorn in der Menge stehen und jubeln (lib/show/gaeste-lichter.ts)
    "handylicht",
    "jubeln",
    // in der Zugabe-Abstimmung mitstimmen (lib/show/zugabe-abstimmung.ts)
    "stimme",
  ],
  // Song wünschen, begrenzt je Handy (lib/live/wuensche.ts). Nicht „warteschlange“: der Befehl kennt keine Grenze.
  wuenschen: ["wunsch"],
  mitsteuern: [
    "effekt",
    "zugabe",
    "foto",
    "wiedergabe",
    "lautstaerke",
    "springen",
    // gemerkte Playlist abspielen (merken und ändern nur mit Konto auf /playlists)
    "playlist",
  ],
};

export const guestCommands = (stufe: GastStufe): CommandType[] =>
  gastStufen.slice(0, gastStufen.indexOf(stufe) + 1).flatMap((s) => STUFE_COMMANDS[s]);

/** Darf diese Rolle den Befehl schicken? Ohne bekannte Stufe gilt für Gäste die kleinste. */
export const allowed = (role: RemoteRole, type: CommandType, stufe: GastStufe = "mitfeiern") =>
  role === "konto" || guestCommands(stufe).includes(type);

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
    "programm",
    "acks",
    "vote",
    "wave",
    "gespraech",
  ];
  return Object.fromEntries(Object.entries(snapshot).filter(([k]) => keep.includes(k))) as Partial<T>;
}
