/**
 * Instrumente eines Songs (KONZEPT Stufe 20): wer auf der Aufnahme spielt – rein, ohne Netz.
 *
 * Drei Quellen, die beste gewinnt:
 * - **Titel:** „(Piano Version)“, „(Acoustic)“, „Unplugged“ – dann spielt nur dieses Instrument
 * - **Credits:** Mitwirkende der Aufnahme aus MusicBrainz (über den ISRC, `lib/music/credits-service.ts`) und Discogs
 *   (über das Album, `lib/info/discogs.ts`), zusammengelegt. Oft
 *   unvollständig („Get Lucky“ nennt nur die Gitarre) – sie ergänzen die Band des Genres, statt sie zu ersetzen
 * - **Tags:** Genres wie „piano“ oder „synthpop“
 *
 * Wer daraus auf der Bühne steht, entscheidet `besetzungOf` (lib/stage/band.ts).
 */
export const INSTRUMENTE = ["klavier", "gitarre", "bass", "schlagzeug", "synth"] as const;
export type Instrument = (typeof INSTRUMENTE)[number];
export const INSTRUMENT_QUELLEN = ["titel", "credits", "tags"] as const;
export type InstrumentQuelle = (typeof INSTRUMENT_QUELLEN)[number];
export type Instrumente = { liste: Instrument[]; quelle: InstrumentQuelle };

const NAME: Record<Instrument, string> = {
  klavier: "Klavier",
  gitarre: "Gitarre",
  bass: "Bass",
  schlagzeug: "Schlagzeug",
  synth: "Synthesizer",
};
const QUELLE: Record<InstrumentQuelle, string> = { titel: "Titel", credits: "Credits", tags: "Tags" };

/** Reihenfolge zählt: „bass guitar“ und „bass drum“ vor Gitarre und Bass, „toy piano“ und „steel drums“ sind keine Band */
const CREDIT_REGELN: ReadonlyArray<readonly [RegExp, Instrument | null]> = [
  // „Drum Programming“, „Bass Vocals“, „Guitar Technician“ (Discogs): niemand spielt das Instrument
  [/programm|vocal|technician/i, null],
  [
    /toy piano|steel ?drum|steelpan|finger drum|bass (clarinet|saxophone|flute|trombone|trumpet|harmonica|recorder)|slide whistle/i,
    null,
  ],
  [/drum machine|synth|keytar|moog|mellotron|keyboard/i, "synth"],
  [/drum|membranophone/i, "schlagzeug"],
  [/bass/i, "bass"],
  [/piano|rhodes|wurlitzer|clavinet|organ\b/i, "klavier"],
  [/guitar/i, "gitarre"],
];

const geordnet = (set: ReadonlySet<Instrument>) => INSTRUMENTE.filter((i) => set.has(i));

/** Mehrere Listen zu einer: jede Quelle kennt oft nur einen Teil der Band */
export const zusammen = (...listen: ReadonlyArray<readonly Instrument[]>): Instrument[] => geordnet(new Set(listen.flat()));

/** Instrumente aus den Namen der Credits (MusicBrainz und Discogs, englisch); Unbekanntes wie „strings“ zählt nicht */
export function ausCredits(namen: readonly string[]): Instrument[] {
  const out = new Set<Instrument>();
  for (const n of namen) {
    const hit = CREDIT_REGELN.find(([re]) => re.test(n))?.[1];
    if (hit) out.add(hit);
  }
  return geordnet(out);
}

/** Zusätze eines Titels: in Klammern oder hinter „ - “ („Piano Man“ ist keine Klavierfassung) */
export const zusaetze = (title: string) => [
  ...[...title.matchAll(/[([]([^)\]]+)[)\]]/g)].map((m) => m[1]!),
  ...title.split(/\s[-–—]\s/).slice(1),
];
/** „(Piano House Remix)“ und „(feat. The Piano Guys)“ sagen nichts über die Besetzung */
const KEIN_ZUSATZ = /remix|\bmix\b|\bhouse\b|\bfeat|\bft\.|\bwith\b|\bmit\b/i;

/** Fassung laut Titel: Klavier oder Akustikgitarre allein */
export function ausTitel(title: string): Instrument | undefined {
  for (const z of zusaetze(title)) {
    if (KEIN_ZUSATZ.test(z)) continue;
    if (/\bpiano\b|\bklavier/i.test(z)) return "klavier";
    if (/\bacoustic\b|\bakustik|\bunplugged\b/i.test(z)) return "gitarre";
  }
  return undefined;
}

/** Hinweise aus Genres und Tags */
export function ausTags(genres: readonly string[]): Instrument[] {
  const out = new Set<Instrument>();
  for (const g of genres) {
    if (/\bpiano\b|klavier/i.test(g)) out.add("klavier");
    if (/guitar|gitarre|\bacoustic\b|akustik|unplugged/i.test(g)) out.add("gitarre");
    if (/synth|electro ?pop|new wave/i.test(g)) out.add("synth");
  }
  return geordnet(out);
}

/** Alle Quellen zusammen: Titel vor Credits vor Tags; undefined, wenn keine etwas weiß */
export function instrumenteVon(q: {
  title: string;
  genres: readonly string[];
  credits?: readonly Instrument[];
}): Instrumente | undefined {
  const titel = ausTitel(q.title);
  if (titel) return { liste: [titel], quelle: "titel" };
  if (q.credits?.length) return { liste: [...q.credits], quelle: "credits" };
  const tags = ausTags(q.genres);
  return tags.length ? { liste: tags, quelle: "tags" } : undefined;
}

/** Für die Diagnose: „Klavier, Gitarre (Credits)“ */
export const instrumenteText = (i: Instrumente | undefined) =>
  i ? `${i.liste.map((x) => NAME[x]).join(", ")} (${QUELLE[i.quelle]})` : undefined;

/**
 * Instrumente eines Songs. Demos haben keine – zum Ansehen `?instrumente=klavier,gitarre`; gilt wie Credits, mit `nur:`
 * davor (`?instrumente=nur:klavier`) wie eine Fassung laut Titel.
 */
export function instrumenteOf(
  song: { music: { instrumente?: Instrumente } },
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Instrumente | undefined {
  const v = search ? new URLSearchParams(search).get("instrumente") : null;
  if (v) {
    const nur = v.startsWith("nur:");
    const namen = v.slice(nur ? 4 : 0).split(",");
    const liste = INSTRUMENTE.filter((i) => namen.includes(i));
    if (liste.length) return { liste, quelle: nur ? "titel" : "credits" };
  }
  return song.music.instrumente;
}
