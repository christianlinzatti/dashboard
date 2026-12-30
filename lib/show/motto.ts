import { hash } from "@/lib/avatars/casting";
import type { SongStatic } from "@/lib/song-context/schema";
import { tonOf, type Ton } from "./ton";

/**
 * Motto der Show: ein kurzer Satz zum Songstart (Einblendung, Übergang, Alexa). Die KI-Regie schreibt es passend zum
 * Song; ohne KI entsteht eins aus Stimmung und Titel (stabil je Song und Tagesform).
 */
const TEMPLATES: Record<"energetisch" | "ruhig" | "mittel", string[]> = {
  energetisch: [
    "Alle Hände hoch für „{t}“",
    "Heute Nacht wird gefeiert: „{t}“",
    "Volle Energie – „{t}“",
    "Die Bühne bebt: „{t}“",
    "Lauter, höher, „{t}“",
  ],
  ruhig: ["Lichter an, Herzen auf: „{t}“", "Ganz nah dran – „{t}“", "Ein leiser Moment: „{t}“", "Tausend Lichter für „{t}“"],
  mittel: ["Bühne frei für „{t}“", "Auf geht's: „{t}“", "Jetzt kommt „{t}“", "Mitsingen erlaubt: „{t}“"],
};

/** … und in deinen Richtungen klingt es danach (ruhige Songs behalten die leisen Worte) */
const TON_TEMPLATES: Record<Ton, string[]> = {
  rap: ["Mikro an, Bass rein: „{t}“", "Die ganze Crew ist da: „{t}“", "Köpfe nicken, Hände hoch: „{t}“", "Beat ab: „{t}“"],
  deutschrock: ["Aus voller Kehle: „{t}“", "Arm in Arm: „{t}“", "Laut und ehrlich: „{t}“", "Gitarren an: „{t}“"],
  techno: ["Licht aus, Bass an: „{t}“", "Nur noch der Beat: „{t}“", "Bis es hell wird: „{t}“", "Vier Viertel, kein Ende: „{t}“"],
};

type MottoSong = Pick<SongStatic, "trackKey" | "track" | "music" | "artists"> & Partial<Pick<SongStatic, "show" | "variant">>;

export function mottoFor(song: MottoSong): string {
  const ai = song.show?.motto?.trim();
  if (ai) return ai;
  const mood = song.show?.mood ?? song.music.mood ?? "mittel";
  const ton = mood === "ruhig" ? null : tonOf(song);
  const list = ton ? TON_TEMPLATES[ton] : TEMPLATES[mood];
  const title = song.track.title.replace(/\s*[([].*?(remaster|version|edit|mix|live|feat).*?[)\]]/gi, "").trim();
  return list[hash(`${song.trackKey}:motto:${song.variant ?? ""}`) % list.length]!.replace("{t}", title || song.track.title);
}
