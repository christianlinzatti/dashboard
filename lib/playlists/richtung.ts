import { normalizeLine } from "@/lib/lyrics/text";

/**
 * Musikrichtung eines Künstlers für einen Abend in einer Richtung („nur Techno“). Grundlage ist, wie Deezer seine Alben
 * und Singles einordnet: Rap, Elektro und Rock trennt das fast fehlerfrei. Ob jemand auf Deutsch singt, verraten die Titel;
 * wo beides nicht reicht, entscheiden die verwandten Künstler.
 *
 * Eingestellt an 156 Künstlern, geprüft an frischen (Zahlen in docs/KONZEPT.md). Rein, ohne Abfragen.
 */
export const RICHTUNGEN = ["techno", "deutschrap", "hiphop", "deutschrock"] as const;
export type Richtung = (typeof RICHTUNGEN)[number];

/** von Hand zugeordnet: eine der Richtungen oder ausdrücklich keine */
export const ZUORDNUNGEN = [...RICHTUNGEN, "keine"] as const;
export type Zuordnung = (typeof ZUORDNUNGEN)[number];

/** Künstler im Konzert mit der gefundenen Richtung und, falls du sie geändert hast, deiner */
export type KuenstlerRichtung = { name: string; songs: number; automatisch: Richtung | null; eigen?: Zuordnung };

/** derselbe Künstler, egal wie er geschrieben ist */
export const kuenstlerKennung = (name: string) => normalizeLine(name) || name.toLowerCase();

export const RICHTUNG_NAME: Record<Richtung, string> = {
  techno: "Techno",
  deutschrap: "Deutschrap",
  hiphop: "Hip-Hop",
  deutschrock: "Deutschrock",
};

const GESAGT = new Map<string, readonly Richtung[]>([
  ["techno", ["techno"]],
  ["deutschrap", ["deutschrap"]],
  ["deutscherrap", ["deutschrap"]],
  ["hiphop", ["hiphop"]],
  ["deutschrock", ["deutschrock"]],
  ["deutscherrock", ["deutschrock"]],
  // nur „Rap“: deutsch oder nicht bleibt offen, also beides
  ["rap", ["deutschrap", "hiphop"]],
]);
/** gesprochene Musikrichtung („Hip Hop“, „Rap“) */
export const gesagteRichtung = (s: string) => GESAGT.get(s.toLowerCase().replace(/[^a-z]/g, "")) ?? null;

/** Zusatz im Namen des Konzerts: „Meistgehört: Techno und Deutschrap“ */
export function mitRichtung(name: string, richtungen: readonly Richtung[]): string {
  if (!richtungen.length) return name;
  const zusatz = `: ${richtungen.map((r) => RICHTUNG_NAME[r]).join(" und ")}`;
  return `${name.slice(0, 200 - zusatz.length)}${zusatz}`;
}

/** ein Album oder eine Single: Genre-Nummer bei Deezer und Titel */
export type Werk = { genre: number; titel: string };

const RAP = [116];
const ELEKTRO = [106, 113];
const ROCK = [152, 85, 464];
const POP = [132];

/** häufige deutsche Wörter, die es im Englischen nicht gibt – nicht „die“, „was“, „am“, „war“, „in“ („Ready to Die“) */
const DEUTSCH = new Set(
  (
    "der das den dem ein eine einen einem einer eines und oder ich sie wir ihr mich dich mir dir uns euch mein meine meinen " +
    "dein deine nicht kein keine ist bin bist sind wird mit für von vom zu zum zur auf aus im ins bei nach über unter ohne " +
    "gegen wenn wie wer wo warum alles nichts immer nie noch nur auch schon mehr jeder jede liebe leben nacht welt zeit herz " +
    "geld frau kinder stadt straße deutsch deutschland neue neuer beste besten durch bis bruder digga"
  ).split(" "),
);
const istDeutsch = (titel: string) => {
  const t = titel.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, " ");
  return /[äöüß]/.test(t) || (t.match(/[a-z]+/g) ?? []).some((w) => DEUTSCH.has(w));
};

/** stehen zwei davon unter den verwandten Künstlern, gehört man dazu (Pop-Bands haben öfter einen als Nachbarn) */
const DEUTSCHROCKER = [
  "böhse onkelz",
  "die toten hosen",
  "die ärzte",
  "rammstein",
  "broilers",
  "kärbholz",
  "betontod",
  "udo lindenberg",
  "kraftklub",
];
/** hier genügt einer: internationale Rapper haben keinen davon als Nachbarn */
const DEUTSCHRAPPER = [
  "bushido",
  "sido",
  "kontra k",
  "capital bra",
  "raf camora",
  "bonez mc",
  "kollegah",
  "haftbefehl",
  "gzuz",
  "samra",
  "apache 207",
  "ufo361",
];

/**
 * Richtung aus den Werken; null = keine der vier. `nachfrage`: nur mit den verwandten Künstlern zu entscheiden (`verwandt`
 * fehlt noch) – das spart bei den meisten eine Abfrage.
 */
export function richtungAus(werke: readonly Werk[], verwandt?: readonly string[]): Richtung | null | "nachfrage" {
  if (!werke.length) return null;
  const anteil = (passt: (w: Werk) => boolean) => werke.filter(passt).length / werke.length;
  const genre = (nummern: readonly number[]) => anteil((w) => nummern.includes(w.genre));
  const deutsch = anteil((w) => istDeutsch(w.titel));
  const nahe = (namen: readonly string[], mindestens: number) =>
    verwandt ? verwandt.filter((v) => namen.includes(v.toLowerCase())).length >= mindestens : null;

  if (genre(ELEKTRO) >= 0.5) return "techno";
  if (genre(RAP) >= 0.4) {
    // manche deutsche Rapper geben ihren Songs nur englische Namen
    if (deutsch >= 0.1) return "deutschrap";
    const nah = nahe(DEUTSCHRAPPER, 1);
    return nah === null ? "nachfrage" : nah ? "deutschrap" : "hiphop";
  }
  if (deutsch < 0.2) return null;
  if (genre(ROCK) >= 0.15) return "deutschrock";
  // viele Deutschrock-Alben stehen bei Deezer unter Pop (Frei.Wild, Knorkator)
  if (genre(POP) < 0.5) return null;
  const nah = nahe(DEUTSCHROCKER, 2);
  return nah === null ? "nachfrage" : nah ? "deutschrock" : null;
}

/** Künstler, nach dem sich die Richtung eines Songs richtet: der erste („Tyler, The Creator“ ist einer) */
export const hauptKuenstler = (artist: string) => /^[^,]+(?:, the [^,]+)?/i.exec(artist)?.[0].trim() ?? artist;
