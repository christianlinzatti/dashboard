/**
 * Genre-Namen, die ihr Genre nicht im Klartext nennen: „Deutschrap“, „Boom Bap“, „Neue Deutsche Härte“, „Schranz“. Last.fm und
 * ListenBrainz liefern oft nur sie – Band, Bühne, Licht, Kostüme und Tänze suchen aber nach „hip hop“, „metal“ und „techno“.
 * Darum bekommt die Liste den Oberbegriff dazu, gleich hinter dem Namen und nur, wenn er noch fehlt.
 */
const OBERBEGRIFFE: ReadonlyArray<{ name: RegExp; dazu: string; schon: RegExp }> = [
  {
    // „Deutschrap“, „Straßenrap“, „Gangstarap“ … aber nicht „Trap“ allein, das kennen alle Regeln schon
    name: /[a-zäöüß]{2,}rap\b|boom.?bap|\bturntablism\b|\bcrunk\b|\bg-?funk\b|\bgangsta\b/i,
    dazu: "hip hop",
    schon: /hip.?hop|\brap\b/i,
  },
  { name: /neue deutsche h(ä|ae?)rte|\bndh\b/i, dazu: "metal", schon: /metal/i },
  // andere Schreibweisen derselben Szene; die Tänze kennen „Hardtekk“ und „Gabber“
  { name: /\btekkno\b|\bhard[ -]?tek(no|kno)?\b/i, dazu: "hardtekk", schon: /tekk\b/i },
  { name: /\buptempo[ -]hardcore\b/i, dazu: "gabber", schon: /gabber/i },
  {
    name: /schranz|\b(hard)?tekk\b|\btekno\b|gabber|frenchcore|jumpstyle|\bhakken\b|\brave\b|\bacid\b(?! (jazz|rock|folk))/i,
    dazu: "techno",
    schon: /techno/i,
  },
];

export function mitOberbegriff(genres: readonly string[]): string[] {
  const out = [...genres];
  for (const { name, dazu, schon } of OBERBEGRIFFE) {
    const i = out.findIndex((g) => name.test(g));
    if (i >= 0 && !out.some((g) => schon.test(g))) out.splice(i + 1, 0, dazu);
  }
  return out;
}

/** Deutschrock, Deutschpunk, Neue Deutsche Härte */
const DEUTSCHROCK = /deutsch.?(rock|punk)|german\b.*\b(rock|punk|metal|hardcore)|neue deutsche h(ä|ae?)rte|\bndh\b|onkelz/i;
export const istDeutschrock = (genres: readonly string[]) => genres.some((g) => DEUTSCHROCK.test(g));
