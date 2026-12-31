import { hash } from "@/lib/avatars/casting";
import type { SongStatic } from "@/lib/song-context/schema";
import { LINES, PROGRAMM, TON_LINES, WECHSEL_LINES } from "./ansagen";
import type { Uebergabe } from "./auswahl";
import type { EveningPhase } from "./evening";
import type { Ton } from "./ton";

/**
 * Ansage des Sängers zum Songstart – wie auf einem echten Konzert: Begrüßung beim ersten Song, Anheizen beim
 * Höhepunkt, ruhige Worte vor einer Ballade, Dank bei der Zugabe. Feste Vorlagen (sofort, ohne KI), je Song eine
 * andere, aber für denselben Song immer dieselbe (`ansagen.ts`; Rap, Deutschrock und Techno haben ihre eigenen, `ton.ts`).
 */
type AnnounceInput = {
  trackKey: string;
  title: string;
  phase: EveningPhase;
  /** Song in den Lieblingssongs (Spotify/Last.fm) */
  liked?: boolean;
  /** Heimatort aus den Einstellungen */
  city?: string;
  /** Tonfall der Musikrichtung (lib/show/ton.ts); ohne: die allgemeinen Worte */
  ton?: Ton | null;
  /** laufende Playlist, Album oder Konzert, wenn dieser Song sie eröffnet oder beendet (lib/playlists/programm.ts) */
  programm?: { name: string; stelle: "erster" | "letzter" };
  /** Ansagen der KI-Regie für diesen Song (je Abendphase) – haben Vorrang vor den Vorlagen */
  ai?: Partial<Record<EveningPhase, string>>;
};

/** `{s}` durch den Ort ersetzen – ohne Ort samt Komma/Leerzeichen streichen („Servus {s}!“ → „Servus!“) */
export function fillCity(line: string, city: string | undefined): string {
  if (city) return line.replaceAll("{s}", city);
  return line
    .replace(/,?\s*\{s\}\s*,?/g, " ")
    .replace(/\s+([!?.,…])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Titel ohne Zusätze („– Remastered 2011“, „(feat. …)“), damit die Ansage natürlich klingt */
export function spokenTitle(title: string): string {
  return (
    title
      .replace(/\s*[([][^)\]]*[)\]]\s*$/, "")
      .replace(/\s+[-–]\s+.*(remaster|version|edit|mix|live).*$/i, "")
      .trim() || title
  );
}

/** längere Namen sprengen die Sprechblase (und klingen angesagt seltsam) */
const PROGRAMM_NAME_MAX = 40;

export function announcementFor(i: AnnounceInput): string {
  // Anfang und Ende des Programms gehen vor: das weiß nur die Bühne, nicht die KI-Regie zum einzelnen Song
  if (i.programm && (i.programm.stelle === "letzter" || i.programm.name.length <= PROGRAMM_NAME_MAX)) {
    const lines = PROGRAMM[i.programm.stelle];
    const pool = i.city ? lines.mitStadt : lines.ohne;
    const line = pool[hash(`${i.trackKey}:programm`) % pool.length]!;
    return fillCity(line.replaceAll("{t}", spokenTitle(i.title)).replaceAll("{p}", i.programm.name), i.city);
  }
  const ai = i.ai?.[i.phase];
  if (ai) return fillCity(ai, i.city);
  // Lieblingssong (außer bei Auftakt/Zugabe, die haben ihre eigenen Worte): jeder zweite bekommt den Mitsing-Aufruf
  const key =
    i.liked && i.phase !== "auftakt" && i.phase !== "zugabe" && hash(`${i.trackKey}:lieb`) % 2 === 0 ? "lieblingssong" : i.phase;
  const lines = (i.ton ? TON_LINES[i.ton] : LINES)[key];
  const pool = i.city ? lines.mitStadt : lines.ohne;
  const line = pool[hash(`${i.trackKey}:ansage`) % pool.length]!;
  return fillCity(line.replaceAll("{t}", spokenTitle(i.title)), i.city);
}

/** Ansage zum ersten Song einer neuen Richtung */
export function wechselLine(rein: Uebergabe, trackKey: string, title: string): string {
  const pool = WECHSEL_LINES[rein];
  return pool ? pool[hash(`${trackKey}:wechsel`) % pool.length]!.replaceAll("{t}", spokenTitle(title)) : "";
}

/**
 * Tour-Banner über dem Motto: „Wanda · Tourname“ (setlist.fm kennt die aktuelle Tour), sonst „Wanda · Live in Wien“
 * (Heimatort) bzw. „Wanda · Live“.
 */
export function tourLine(song: Pick<SongStatic, "artists"> & Partial<Pick<SongStatic, "setlists" | "concertArea">>): string {
  const lead = song.artists[0];
  if (!lead) return "Live";
  const tour = song.setlists?.[lead.spotifyId]?.tour?.trim();
  const city = song.concertArea?.name;
  return `${lead.name} · ${tour && tour.length <= 40 ? tour : city ? `Live in ${city}` : "Live"}`;
}
