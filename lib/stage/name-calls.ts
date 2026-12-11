/**
 * Namensrufe beim Abschied: zum Winken des Abgangs (vorletzter Takt) ruft die Menge die Vornamen der Sänger – „Mi-ra!“,
 * „Kai!“ –, und wer gerufen wird, winkt mit der freien Hand groß zurück. Ton (lib/live/crowd-sound.ts) und Bild
 * (components/stage/Avatar.tsx) rechnen aus derselben Songzeit, rein und ohne Zustand.
 */
import { EXIT_BARS } from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/plan";

export type NameVowel = "u" | "a" | "e" | "o";
export type NameSyllable = { text: string; vowel: NameVowel; atMs: number; durMs: number; last: boolean };
export type NameCall = {
  /** Avatar des gerufenen Sängers */
  id: string;
  atMs: number;
  endMs: number;
  syllables: NameSyllable[];
  /** bis hierhin winkt er zurück (vor dem Fassen der Hände zur Verbeugung) */
  waveUntilMs: number;
};

/** Artikel vor Bandnamen – gerufen wird das Wort danach („The Kooks“ → „Kooks“) */
const ARTICLES = new Set(["the", "die", "der", "das", "los", "las", "les", "la", "le", "el"]);
const VOWEL_OF: Record<string, NameVowel> = { a: "a", ä: "e", e: "e", i: "e", y: "e", o: "o", ö: "e", u: "u", ü: "e" };

/**
 * Silben, die die Menge von einem Künstlernamen ruft: der Vorname (bzw. das erste Wort nach einem Artikel), in Silben
 * aus Konsonanten und Vokalgruppe zerlegt, höchstens drei – „Mira Sol“ → „Mi-ra“, „Kai Vento“ → „Kai“
 */
export function nameSyllables(name: string): Array<{ text: string; vowel: NameVowel }> {
  const words = name
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2") // „AnnenMayKantereit“
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}]/gu, ""))
    .filter(Boolean);
  const word = words.find((w) => !ARTICLES.has(w.toLowerCase())) ?? words[0] ?? "";
  const parts = word.match(/[^aeiouyäöü]*[aeiouyäöü]+/giu) ?? [];
  if (!parts.length) return [];
  // übrige Konsonanten am Ende gehören zur letzten Silbe; von mehreren Konsonanten vor einem Vokal beginnt nur der
  // letzte die neue Silbe („An-nen“)
  parts[parts.length - 1] += word.slice(parts.join("").length);
  for (let i = 1; i < parts.length; i++) {
    const lead = parts[i]!.match(/^[^aeiouyäöü]*/iu)![0].length;
    if (lead > 1) {
      parts[i - 1] += parts[i]!.slice(0, lead - 1);
      parts[i] = parts[i]!.slice(lead - 1);
    }
  }
  return parts.slice(0, 3).map((text) => ({
    text,
    vowel: VOWEL_OF[text.match(/[aeiouyäöü]/iu)![0].toLowerCase()] ?? "a",
  }));
}

/** Sänger auf der Bühne (Lead, dann Feature) mit ihrem Künstlernamen – Backup-Tänzer werden nicht gerufen */
export function singersOf(song: {
  cast: ReadonlyArray<{ avatarId: string; artistId?: string; role: string }>;
  artists: ReadonlyArray<{ spotifyId: string; name: string; color?: string }>;
}): Array<{ id: string; name: string; color?: string }> {
  const rank = (r: string) => (r === "lead" ? 0 : r === "feature" ? 1 : 2);
  return [...song.cast]
    .filter((m) => m.role !== "backup" && m.artistId)
    .sort((a, b) => rank(a.role) - rank(b.role))
    .flatMap((m) => {
      const artist = song.artists.find((a) => a.spotifyId === m.artistId);
      return artist ? [{ id: m.avatarId, name: artist.name, ...(artist.color ? { color: artist.color } : {}) }] : [];
    });
}

/** Silbenlänge, gedehnte letzte Silbe und Luft zwischen zwei Rufen (ms) */
export const NAME_SYLLABLE_MS = 240;
export const NAME_LAST_MS = 450;
export const NAME_GAP_MS = 300;
/** Die Rufe beginnen so viele Schläge vor dem Winken (die Reihe steht dann fast) */
const NAME_LEAD_BEATS = 1;
/** Zurückwinken: setzt eine Silbe nach Rufbeginn ein, hält höchstens einen Schlag über den Ruf, je 150 ms ein und aus */
const WAVE_FADE_MS = 150;

/**
 * Namensrufe zum Winken des Abgangs (ab einem Schlag davor): höchstens zwei Sänger nacheinander (ein einzelner zweimal), bis einen Schlag vor
 * der Verbeugung – dann fassen alle die Hände. Was nicht mehr passt, fällt weg.
 */
export function nameCalls(
  c: Pick<Choreography, "durationMs" | "barMs" | "beatMs">,
  singers: ReadonlyArray<{ id: string; name: string }>,
): NameCall[] {
  if (!c.durationMs) return [];
  const bow = c.durationMs - c.barMs;
  const until = bow - c.beatMs;
  const named = singers
    .slice(0, 2)
    .map((s) => ({ id: s.id, syl: nameSyllables(s.name) }))
    .filter((s) => s.syl.length);
  const order = named.length === 1 ? [named[0]!, named[0]!] : named;
  const out: NameCall[] = [];
  let t = c.durationMs - EXIT_BARS * c.barMs - NAME_LEAD_BEATS * c.beatMs;
  for (const { id, syl } of order) {
    const length = (syl.length - 1) * NAME_SYLLABLE_MS + NAME_LAST_MS;
    if (t + length > until) break;
    const syllables = syl.map((s, i) => {
      const last = i === syl.length - 1;
      return { ...s, atMs: t + i * NAME_SYLLABLE_MS, durMs: last ? NAME_LAST_MS : NAME_SYLLABLE_MS, last };
    });
    out.push({ id, atMs: t, endMs: t + length, syllables, waveUntilMs: Math.min(t + length + c.beatMs, until) });
    t += length + NAME_GAP_MS;
  }
  return out;
}

/** „Zu-ga-be!“: Silben auf den Schlägen 1, 2 und 3 (Länge in Schlägen, das „be“ gedehnt), Schlag 4 bleibt frei */
export const ENCORE_CALL: ReadonlyArray<{ text: string; vowel: NameVowel; beats: number }> = [
  { text: "Zu", vowel: "u", beats: 0.7 },
  { text: "ga", vowel: "a", beats: 0.7 },
  { text: "be", vowel: "e", beats: 1.3 },
];

/**
 * Nach dem letzten Namen ruft die Menge „Zu-ga-be!“, bis der Vorhang fällt (Songende): ab dem nächsten Schlag nach dem
 * letzten Ruf (Raster vom Songende aus, wie die Takte des Abgangs), je Ruf vier Schläge – nur ganze Rufe, die vor dem
 * Ende fertig sind. Ohne Namensrufe nichts.
 */
export function encoreCalls(calls: readonly NameCall[], c: Pick<Choreography, "durationMs" | "beatMs">): NameSyllable[] {
  const last = calls.at(-1);
  if (!last || !c.durationMs) return [];
  const end = c.durationMs;
  // nächster Schlag (vom Songende aus gezählt) nach dem letzten Ruf und kurzer Luft
  let t = end - Math.floor((end - last.endMs - NAME_GAP_MS) / c.beatMs) * c.beatMs;
  const out: NameSyllable[] = [];
  while (t + (ENCORE_CALL.length - 1 + ENCORE_CALL.at(-1)!.beats) * c.beatMs <= end + 1e-6) {
    ENCORE_CALL.forEach((s, i) =>
      out.push({
        text: s.text,
        vowel: s.vowel,
        atMs: t + i * c.beatMs,
        durMs: s.beats * c.beatMs,
        last: i === ENCORE_CALL.length - 1,
      }),
    );
    t += 4 * c.beatMs;
  }
  return out;
}

/** Fäuste zum „Zugabe!“: so schnell (ms) sinkt die Faust nach jedem Stoß zurück, so lange blendet das Recken ein/aus */
export const FIST_DECAY_MS = 180;
export const FIST_FADE_MS = 200;

/**
 * Die Menge reckt beim „Zugabe!“ die Fäuste im Takt der Rufe: `weight` wie viele mitmachen (0..1, über die Rufe), `punch`
 * der Stoß nach oben – zu jeder Silbe 1, danach rasch zurück. Ohne Rufe 0.
 */
export function encoreFistAt(encore: readonly NameSyllable[], t: number): { weight: number; punch: number } {
  const first = encore[0];
  const last = encore.at(-1);
  if (!first || !last) return { weight: 0, punch: 0 };
  const end = last.atMs + last.durMs;
  const weight = Math.max(0, Math.min(1, (t - first.atMs + FIST_FADE_MS) / FIST_FADE_MS, (end - t) / FIST_FADE_MS));
  if (weight <= 0) return { weight: 0, punch: 0 };
  const hit = encore.findLast((s) => s.atMs <= t);
  return { weight, punch: hit ? Math.exp(-(t - hit.atMs) / FIST_DECAY_MS) : 0 };
}

/** Gemeinsamer Sprung zum letzten „be!“: so lange (ms) ist die Menge in der Luft */
export const LEAP_MS = 450;

/**
 * Zum letzten „be!“ der Zugabe-Rufe springt die ganze Menge einmal gemeinsam hoch: Höhe 0..1 (Parabel, Scheitel in der
 * Mitte des Sprungs), abgesprungen auf die Silbe. Ohne Rufe oder außerhalb des Sprungs 0.
 */
export function encoreLeapAt(encore: readonly NameSyllable[], t: number): number {
  const last = encore.at(-1);
  if (!last) return 0;
  const u = (t - last.atMs) / LEAP_MS;
  return u <= 0 || u >= 1 ? 0 : 4 * u * (1 - u);
}

/** Armbänder zum Sprung: so früh (ms) vor dem letzten „be!“ gehen sie hoch, so schnell (ms) sinken die Arme nach der Landung */
export const BANDS_RISE_MS = 200;
export const BANDS_FADE_MS = 600;

/**
 * Zum Sprung auf das letzte „be!“ recken alle das linke Handgelenk mit dem Armband hoch – die Bänder leuchten in den
 * Farben des Leads: 0..1, steigt kurz vor der Silbe an, voll während des Sprungs; nach der Landung sinken die Arme zum
 * Klatschen (die Bänder blinken dann weiter, `encoreBlinkAt`).
 * Ohne Rufe 0.
 */
export function encoreBandsAt(encore: readonly NameSyllable[], t: number): number {
  const last = encore.at(-1);
  if (!last) return 0;
  const from = last.atMs - BANDS_RISE_MS;
  const land = last.atMs + LEAP_MS;
  if (t <= from || t >= land + BANDS_FADE_MS) return 0;
  if (t < last.atMs) return (t - from) / BANDS_RISE_MS;
  return t <= land ? 1 : 1 - (t - land) / BANDS_FADE_MS;
}

/** Schild zum Schluss: in so vielen ms ab dem Sprung hochgereckt */
export const LEAD_SIGN_RISE_MS = 300;

/**
 * Zum Sprung auf das letzte „be!“ recken die Schilderträger vorn alle das Schild mit dem Namen des Leads hoch und
 * lassen es bis zum Songende im Takt der Klatscher wippen: 0..1 (in 300 ms oben). Ohne Rufe 0.
 */
export function leadSignAt(encore: readonly NameSyllable[], t: number, endMs: number): number {
  const last = encore.at(-1);
  if (!last || t <= last.atMs || t >= endMs) return 0;
  return Math.min(1, (t - last.atMs) / LEAD_SIGN_RISE_MS);
}

/** Schilder in die Luft: so lange (Schläge) fliegen sie, so hoch (m), so viele Überschläge */
export const SIGN_TOSS_BEATS = 0.8;
export const SIGN_TOSS_HEIGHT = 0.9;
export const SIGN_TOSS_FLIPS = 1;

/**
 * Zum vorletzten Klatscher (zwei Schläge vor Songende) werfen die Schilderträger ihre Schilder in die Luft und fangen sie
 * wieder: Flug 0..1 (0 = in der Hand), vor dem letzten Klatscher gefangen (`signRaiseAt`). Nur mit Zugabe-Rufen (dann
 * zeigen alle den Namen des Leads, `leadSignAt`); sonst 0.
 */
export function signTossAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length) return 0;
  const u = (t - (endMs - 2 * beatMs)) / (SIGN_TOSS_BEATS * beatMs);
  return u <= 0 || u >= 1 ? 0 : u;
}

/** Letzter Namensruf: so weit (Schläge) liegen die Silben auseinander, wenn der Name in den letzten Schlag passt */
export const FINAL_CALL_STEP_BEATS = 0.35;

/**
 * Zum Hochrecken der Schilder (letzter Klatscher, ein Schlag vor Songende, `signRaiseAt`) ruft die Menge den Namen des
 * Leads ein letztes Mal laut im Chor: seine Silben (`nameSyllables`) in diesem letzten Schlag, die letzte bis zum
 * Songende gehalten. Nur nach „Zu-ga-be!“-Rufen (`encore`); sonst leer.
 */
export function finalNameCall(
  encore: readonly NameSyllable[],
  leadName: string | undefined,
  c: Pick<Choreography, "durationMs" | "beatMs">,
): NameSyllable[] {
  const syl = leadName ? nameSyllables(leadName) : [];
  if (!encore.length || !syl.length || !c.durationMs) return [];
  const end = c.durationMs;
  const from = end - c.beatMs;
  // lange Namen enger, damit die letzte Silbe noch ein Stück klingt
  const step = Math.min(FINAL_CALL_STEP_BEATS * c.beatMs, (0.75 * c.beatMs) / syl.length);
  return syl.map((s, i) => {
    const last = i === syl.length - 1;
    const atMs = from + i * step;
    return { ...s, atMs, durMs: last ? end - atMs : step, last };
  });
}

/** Vorderste Reihe zum letzten Namensruf: bis zu diesem Abstand (m) von der Bühnenmitte springen sie, so lange (Schläge) */
export const FRONT_ROW_RADIUS = 6.2;
export const FRONT_LEAP_BEATS = 0.6;
export const FRONT_LEAP_HEIGHT = 0.38;

/**
 * Zur ersten Silbe des letzten Namensrufs (`finalNameCall`, ein Schlag vor Songende) springt die vorderste Reihe einmal
 * gemeinsam hoch: Höhe 0..1 (Parabel), gelandet gut einen halben Schlag vor dem Songende (`frontHandsAt`). Nur mit
 * Zugabe-Rufen, sonst 0.
 */
export function frontRowLeapAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = (t - (endMs - beatMs)) / (FRONT_LEAP_BEATS * beatMs);
  return u <= 0 || u >= 1 ? 0 : 4 * u * (1 - u);
}

/** Nach der Landung: so viele Schläge, bis die vorderste Reihe sich an den Händen hat, und bis die Hände oben sind */
export const FRONT_HOLD_BEATS = 0.12;
export const FRONT_UP_BEATS = 0.2;

/**
 * Nach dem Sprung (`frontRowLeapAt`) fasst sich die vorderste Reihe an den Händen (`hold` 0..1: Arme seitlich zu den
 * Nachbarn) und reißt die gefassten Hände zum Songende hoch (`up` 0..1), oben gehalten bis zum Schluss. Nur mit
 * Zugabe-Rufen, sonst 0.
 */
export function frontHandsAt(
  encore: readonly NameSyllable[],
  t: number,
  endMs: number,
  beatMs: number,
): { hold: number; up: number } {
  if (!encore.length || !endMs || t >= endMs) return { hold: 0, up: 0 };
  const land = endMs - beatMs + FRONT_LEAP_BEATS * beatMs;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const hold = ease((t - land) / (FRONT_HOLD_BEATS * beatMs));
  return { hold, up: ease((t - land - FRONT_HOLD_BEATS * beatMs) / (FRONT_UP_BEATS * beatMs)) };
}

/**
 * Dank-Folge der Schilderträger (Drehen, Verbeugen, Wippen, Daumen, Dank-Nicken, Klopfen, Lachen): beginnt so viele
 * Schläge vor Songende (der letzte Takt – in einem Schlag wäre alles nur ein Zucken); das Schild ist in so vielen
 * Schlägen einmal ganz herum (mit Halt dazwischen), das Dank-Nicken danach endet kurz vor Songende
 */
export const SIGN_CHAIN_BEATS = 4;
export const SIGN_SPIN_BEATS = SIGN_CHAIN_BEATS / 1.55;

/** Fortschritt der Dank-Folge in Drehungen des Schilds (0 = Beginn, 1 = einmal herum, 1,55 = Songende) */
function signChainU(t: number, endMs: number, beatMs: number): number {
  return (t - (endMs - SIGN_CHAIN_BEATS * beatMs)) / (SIGN_SPIN_BEATS * beatMs);
}
/** … davon diesen Anteil zur Band gedreht, dann diesen Anteil dort gehalten, im Rest weiter bis ganz herum */
export const SIGN_SPIN_TURN = 0.3;
export const SIGN_SPIN_HOLD = 0.4;

/**
 * Zum letzten Schlag (ein Schlag vor Songende, mit dem Sprung der vordersten Reihe) drehen die Schilderträger der
 * vordersten Reihe ihr Schild einmal um den Stiel: erst eine halbe Drehung, die Schrift zur Band (das Publikum sieht
 * die leere Rückseite), kurz gehalten, dann weiter herum zurück zum Publikum. Anteil einer ganzen Drehung 0..1
 * (0 davor und danach); nur mit Zugabe-Rufen.
 */
export function signSpinAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = signChainU(t, endMs, beatMs);
  if (u <= 0 || u >= 1) return 0;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const back = SIGN_SPIN_TURN + SIGN_SPIN_HOLD;
  return 0.5 * ease(u / SIGN_SPIN_TURN) + 0.5 * ease((u - back) / (1 - back));
}

/** Verbeugung der Schilder zur Band (rad): so weit kippt das Schild mit der Oberkante nach vorn */
export const SIGN_BOW = 0.5;

/**
 * Solange die Schrift zur Band zeigt (`signSpinAt`, gehalten), neigen die Schilderträger der vordersten Reihe ihr
 * Schild kurz nach vorn zur Band, wie eine kleine Verbeugung: 0..1 (hin und zurück, vor dem Weiterdrehen wieder
 * gerade); nur mit Zugabe-Rufen.
 */
export function signBowAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - SIGN_SPIN_TURN) / SIGN_SPIN_HOLD;
  return k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k) ** 2;
}

/** Dank an die klatschenden Nachbarn: so weit (rad) wippt das Schild zu jeder Seite, ab diesem Anteil des Drehens, so lange */
export const SIGN_WIGGLE = 0.3;
export const SIGN_WIGGLE_FROM = 0.5;
export const SIGN_WIGGLE_LEN = 0.4;

/**
 * Antwort der Schilderträger der vordersten Reihe auf das Klatschen der Nachbarn (zur Verbeugung, `signBowAt`): das
 * Schild wippt kurz zum einen, dann zum anderen Nachbarn – Neigung −1..1 (Anteil von `SIGN_WIGGLE`, erst links, dann
 * rechts), sonst 0; nur mit Zugabe-Rufen.
 */
export function signWiggleAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - SIGN_WIGGLE_FROM) / SIGN_WIGGLE_LEN;
  return k <= 0 || k >= 1 ? 0 : Math.sin(2 * Math.PI * k);
}

/** Daumen hoch der Nachbarn: ab diesem Anteil des Drehens (nach dem Wippen), so lange, so weit (Armwinkel) nach vorn oben */
export const THUMBS_FROM = 0.8;
export const THUMBS_LEN = 0.2;
export const THUMBS_ANGLE = 2.0;

/**
 * Nach dem Wippen des Schilds (`signWiggleAt`) recken die Nachbarn des Schilderträgers kurz den rechten Arm mit dem
 * Daumen hoch zu ihm: 0..1 (hin und zurück), vorbei, bevor die vorderste Reihe landet und sich an den Händen fasst;
 * nur mit Zugabe-Rufen.
 */
export function thumbsUpAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - THUMBS_FROM) / THUMBS_LEN;
  return k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k);
}

/** Dank der Schilderträger an die Nachbarn: ab diesem Anteil des Drehens (nach dem Daumen hoch), so lange … */
export const THANKS_FROM = 1;
export const THANKS_LEN = 0.5;
/** … so weit (rad) dreht sich der Kopf zur Seite und so weit nickt er */
export const THANKS_TURN = 0.6;
export const THANKS_NOD = 0.3;
/** … und das Schild nickt mit (der Kopf steckt von hinten oft hinter dem eigenen Schild): so weit (rad) neigt es sich zur
 * Seite des Nachbarn und nach vorn */
export const THANKS_SIGN_LEAN = 0.25;
export const THANKS_SIGN_NOD = 0.35;

/**
 * Nach dem Daumen hoch (`thumbsUpAt`) nicken die Schilderträger der vordersten Reihe den Nachbarn zum Dank kurz zu: erst
 * nach links, dann nach rechts – `look` −1..1 (Kopf zur Seite, Anteil von THANKS_TURN), `nod` 0..1 (Anteil von
 * THANKS_NOD), zwischendurch wieder geradeaus; nur mit Zugabe-Rufen, sonst null.
 */
export function signThanksAt(
  encore: readonly NameSyllable[],
  t: number,
  endMs: number,
  beatMs: number,
): { look: number; nod: number } {
  if (!encore.length || !endMs) return { look: 0, nod: 0 };
  const u = signChainU(t, endMs, beatMs);
  const k = (u - THANKS_FROM) / THANKS_LEN;
  if (k <= 0 || k >= 1) return { look: 0, nod: 0 };
  const half = k < 0.5 ? k * 2 : k * 2 - 1;
  const env = Math.sin(Math.PI * half);
  return { look: (k < 0.5 ? -1 : 1) * env, nod: env * env };
}

/** Schulterklopfen der Nachbarn: ab diesem Anteil eines Nickens setzt es ein (kurz nach dem Blick), so oft klopft die Hand */
export const PAT_FROM = 0.15;
export const PAT_TAPS = 2;
/** … Arm so weit nach vorn (Armwinkel) und so weit zur Seite gehoben (rad), die Hand federt beim Klopfen so weit (rad) */
export const PAT_ANGLE = 0.3;
export const PAT_ROLL = 1.3;
export const PAT_TAP = 0.22;
/** … und der Schilderträger federt bei jedem Klopfer so weit (m) in den Knien ein (mit seinem Schild) */
export const PAT_DIP = 0.07;
/** … das Klopfen des Nachbarn endet bei diesem Anteil eines Nickens, ab hier klopft der Schilderträger einmal zurück */
export const PAT_TO = 0.7;
export const PAT_BACK_FROM = 0.66;
/** … dabei hält er das Schild nur mit der anderen Hand: so weit (rad) kippt es zur freien Seite, so weit (m) sinkt es */
export const PAT_BACK_TILT = 0.12;
export const PAT_BACK_DROP = 0.05;
/** … und der Nachbar zieht unter dem Klaps die Schulter auf dieser Seite so weit (m) kurz hoch */
export const PAT_SHRUG = 0.07;

/**
 * Zum Dank-Nicken (`signThanksAt`) klopft der Nachbar, dem der Schilderträger gerade zunickt, ihm kurz auf die Schulter:
 * er lässt den Ellbogen los, hebt den Arm auf dessen Seite seitlich hoch und klopft PAT_TAPS-mal. `side` ist die Seite
 * (wie `gElbow` im Shader), auf der der Schilderträger vom klopfenden Nachbarn aus steht – nickt er nach links, klopft
 * der Nachbar links von ihm, der ihn rechts neben sich hat (+1), danach umgekehrt (−1). `reach` 0..1 (Arm oben), `tap`
 * 0..1 (Hand unten auf der Schulter bei 1); nur mit Zugabe-Rufen, sonst null.
 */
export function shoulderPatAt(
  encore: readonly NameSyllable[],
  t: number,
  endMs: number,
  beatMs: number,
): { side: number; reach: number; tap: number } | null {
  if (!encore.length || !endMs) return null;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - THANKS_FROM) / THANKS_LEN;
  if (k <= 0 || k >= 1) return null;
  const half = k < 0.5 ? k * 2 : k * 2 - 1;
  const h = (half - PAT_FROM) / (PAT_TO - PAT_FROM);
  if (h <= 0 || h >= 1) return null;
  return { side: k < 0.5 ? 1 : -1, reach: Math.sin(Math.PI * h), tap: Math.sin(Math.PI * PAT_TAPS * h) ** 2 };
}

/**
 * Nach dem Schulterklopfen (`shoulderPatAt`) klopft der Schilderträger dem Nachbarn einmal kurz zurück: er nimmt die
 * Hand auf dessen Seite vom Stiel, hebt den Arm seitlich zu dessen Schulter und klopft einmal. `side` wie bei
 * `shoulderPatAt` (aus Sicht des Nachbarn) – der Schilderträger nimmt also den Arm `-side`. `reach` 0..1, `tap` 0..1
 * (Hand unten bei 1); nur mit Zugabe-Rufen, sonst null.
 */
export function patBackAt(
  encore: readonly NameSyllable[],
  t: number,
  endMs: number,
  beatMs: number,
): { side: number; reach: number; tap: number } | null {
  if (!encore.length || !endMs) return null;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - THANKS_FROM) / THANKS_LEN;
  if (k <= 0 || k >= 1) return null;
  const half = k < 0.5 ? k * 2 : k * 2 - 1;
  const h = (half - PAT_BACK_FROM) / (1 - PAT_BACK_FROM);
  if (h <= 0 || h >= 1) return null;
  return { side: k < 0.5 ? 1 : -1, reach: Math.sin(Math.PI * h), tap: Math.sin(Math.PI * h) ** 4 };
}

/** Lachen des Schilderträgers beim Zurückklopfen: so weit (rad) legt er den Kopf in den Nacken, so oft gluckst er dabei
 * (kleine Nicker), so viel davon; sein Schild kippt so weit (rad) mit nach hinten (der Kopf steckt oft dahinter) */
export const LAUGH_BACK = 0.35;
export const LAUGH_CHUCKLES = 3;
export const LAUGH_CHUCKLE = 0.3;
export const LAUGH_SIGN_TILT = 0.15;

/**
 * Beim Zurückklopfen (`patBackAt`) lacht der Schilderträger dem Nachbarn zu: Kopf zurück in den Nacken, mit ein paar
 * kleinen Gluckser-Nickern – 0..1 (Anteil von LAUGH_BACK); sonst 0.
 */
export function signLaughAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - THANKS_FROM) / THANKS_LEN;
  if (k <= 0 || k >= 1) return 0;
  const half = k < 0.5 ? k * 2 : k * 2 - 1;
  const h = (half - PAT_BACK_FROM) / (1 - PAT_BACK_FROM);
  if (h <= 0 || h >= 1) return 0;
  const env = Math.sin(Math.PI * h);
  return env * (1 - LAUGH_CHUCKLE + LAUGH_CHUCKLE * Math.abs(Math.sin(Math.PI * LAUGH_CHUCKLES * h)));
}

/** Der Nachbar lacht zurück: so viel (Anteil des Zurückklopfens) nach dem Schilderträger setzt er ein, so weit (Anteil von
 * LAUGH_BACK) legt er den Kopf in den Nacken */
export const LAUGH_REPLY_LAG = 0.3;
export const LAUGH_REPLY = 0.8;

/**
 * Der Nachbar, dem der Schilderträger zurückklopft (`patBackAt`), lacht kurz danach mit: Kopf in den Nacken, gluckst
 * dabei – 0..1 (Anteil von LAUGH_BACK, höchstens LAUGH_REPLY); sonst 0.
 */
export function neighborLaughAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || !endMs) return 0;
  const u = signChainU(t, endMs, beatMs);
  const k = (u - THANKS_FROM) / THANKS_LEN;
  if (k <= 0 || k >= 1) return 0;
  const half = k < 0.5 ? k * 2 : k * 2 - 1;
  const h = ((half - PAT_BACK_FROM) / (1 - PAT_BACK_FROM) - LAUGH_REPLY_LAG) / (1 - LAUGH_REPLY_LAG);
  if (h <= 0 || h >= 1) return 0;
  const env = Math.sin(Math.PI * h);
  return LAUGH_REPLY * env * (1 - LAUGH_CHUCKLE + LAUGH_CHUCKLE * Math.abs(Math.sin(Math.PI * LAUGH_CHUCKLES * h)));
}

/** Schilder zum Schlussakkord: so hoch (m) recken sie alle, in so vielen Schlägen sind sie oben */
export const SIGN_RAISE_HEIGHT = 0.35;
export const SIGN_RAISE_BEATS = 0.25;

/**
 * Nach dem Fangen: zum letzten Klatscher (ein Schlag vor Songende) recken alle Schilderträger ihre Schilder gleichzeitig
 * noch einmal nach oben (0..1, weich) und halten sie dort bis zum Songende; nur mit Zugabe-Rufen, sonst 0
 */
export function signRaiseAt(encore: readonly NameSyllable[], t: number, endMs: number, beatMs: number): number {
  if (!encore.length || t >= endMs) return 0;
  const k = Math.max(0, Math.min(1, (t - (endMs - beatMs)) / (SIGN_RAISE_BEATS * beatMs)));
  return k * k * (3 - 2 * k);
}

/** Blinken im Applaus: in so vielen ms nach der Landung voll */
export const BLINK_RISE_MS = 150;

/**
 * Nach der Landung klatscht die Menge – die Armbänder bleiben in den Farben des Leads und blinken noch einmal im Takt
 * der klatschenden Hände (der Shader blitzt sie auf jedem Schlag auf): 0..1, ab der Landung bis zum Songende (`endMs`).
 * Ohne Rufe 0.
 */
export function encoreBlinkAt(encore: readonly NameSyllable[], t: number, endMs: number): number {
  const last = encore.at(-1);
  if (!last) return 0;
  const land = last.atMs + LEAP_MS;
  if (t <= land || t >= endMs) return 0;
  return Math.min(1, (t - land) / BLINK_RISE_MS);
}

/** Ab hier winkt der Gerufene zurück: mit der zweiten Silbe seines Namens (bei einer Silbe kurz nach ihrem Beginn) */
export const waveFromMs = (call: NameCall) => call.atMs + Math.min(NAME_SYLLABLE_MS, call.endMs - call.atMs - WAVE_FADE_MS);

/**
 * Winkt der Lead (`leadId`, der Erstgenannte in `singersOf`) zurück, johlt die Menge lauter: Zeitfenster (Songzeit) vom
 * ersten Zurückwinken des Leads bis zum Ende dieses Winkens, sonst null
 */
export function leadCheerWindow(
  calls: readonly NameCall[],
  leadId: string | undefined,
): { fromMs: number; untilMs: number } | null {
  const call = calls.find((c) => c.id === leadId);
  return call ? { fromMs: waveFromMs(call), untilMs: call.waveUntilMs } : null;
}

/** Wie weit der Sänger `id` zur Zeit t zurückwinkt (0..1) – ab der zweiten Silbe seines Namens */
export function waveBackAt(calls: readonly NameCall[], id: string, t: number): number {
  let w = 0;
  for (const call of calls) {
    if (call.id !== id) continue;
    const from = waveFromMs(call);
    if (t <= from || t >= call.waveUntilMs) continue;
    w = Math.max(w, Math.min(1, (t - from) / WAVE_FADE_MS, (call.waveUntilMs - t) / WAVE_FADE_MS));
  }
  return w;
}

/**
 * Wie weit der Sänger `id` zur Zeit t die Mikrofonhand aufs Herz legt (0..1): schon mit der ersten Silbe seines Namens,
 * bis er zu Ende gewunken hat – die freie Hand winkt derweil.
 */
export function heartAt(calls: readonly NameCall[], id: string, t: number): number {
  let w = 0;
  for (const call of calls) {
    if (call.id !== id || t <= call.atMs || t >= call.waveUntilMs) continue;
    w = Math.max(w, Math.min(1, (t - call.atMs) / WAVE_FADE_MS, (call.waveUntilMs - t) / WAVE_FADE_MS));
  }
  return w;
}

/** Hand aufs Herz: so weit links der Körpermitte, auf dieser Höhe (Anteil der Größe) und so weit vor der Brust (m) */
export const HEART_SIDE = 0.07;
export const HEART_HEIGHT = 0.72;
export const HEART_FRONT = 0.13;

/** Verbeugung beim eigenen Namen: so tief (Rad) und so lange (ms), ab der gedehnten letzten Silbe */
export const NAME_BOW = 0.35;
export const NAME_BOW_MS = 600;
/** Dort stehen die Rufer (Mitte des Publikums vor der Bühne, x/z in m) */
export const CALLERS_AT = [0, 6] as const;

/** Kurze Verbeugung des Gerufenen (Rad) zur gedehnten letzten Silbe seines Namens: hin und zurück */
export function nameBowAt(calls: readonly NameCall[], id: string, t: number): number {
  for (const call of calls) {
    if (call.id !== id) continue;
    const u = (t - (call.endMs - NAME_LAST_MS)) / NAME_BOW_MS;
    if (u > 0 && u < 1) return NAME_BOW * Math.sin(Math.PI * u);
  }
  return 0;
}

/** Der Gerufene wendet sich den Rufern zu (Drehung in Rad, gewichtet wie die Hand aufs Herz), sonst 0 */
export function callerTurn(
  calls: readonly NameCall[],
  id: string,
  positions: Record<string, readonly [number, number]>,
  t: number,
): number {
  const w = heartAt(calls, id, t);
  const me = positions[id];
  if (w <= 0 || !me) return 0;
  return Math.atan2(CALLERS_AT[0] - me[0], CALLERS_AT[1] - me[1]) * w;
}

/** Zurückwinken: die Hand schwingt so oft hin und her (je Sekunde) und so weit (m) */
export const WAVE_HZ = 2.5;
export const WAVE_SWING = 0.14;

/** Die übrigen auf der Bühne drehen sich zum Gerufenen – so weit (Anteil des Winkels, offen zum Publikum) */
export const CHEER_TURN = 0.6;
/** … und klatschen ihm zu: so oft je Schlag (schneller Applaus, nicht im Takt des Songs) */
export const CHEER_CLAPS_PER_BEAT = 2;

/**
 * Wem `id` zur Zeit t zujubelt: dem gerufenen Sänger, solange sein Name gerufen wird und er zurückwinkt (`w` 0..1, mit
 * kurzer Rampe) – nie sich selbst. Sonst null.
 */
export function cheerFor(calls: readonly NameCall[], id: string, t: number): { to: string; w: number } | null {
  for (const call of calls) {
    if (call.id === id || t <= call.atMs || t >= call.waveUntilMs) continue;
    return { to: call.id, w: Math.min(1, (t - call.atMs) / WAVE_FADE_MS, (call.waveUntilMs - t) / WAVE_FADE_MS) };
  }
  return null;
}

/** Drehung (rad, 0 = Publikum) zum Gerufenen, aus den Plätzen auf der Bühne; 0, wenn niemand gerufen wird */
export function cheerTurn(
  calls: readonly NameCall[],
  id: string,
  positions: Record<string, readonly [number, number]>,
  t: number,
): number {
  const c = cheerFor(calls, id, t);
  const me = positions[id];
  const to = c ? positions[c.to] : undefined;
  if (!c || !me || !to) return 0;
  return Math.atan2(to[0] - me[0], to[1] - me[1]) * CHEER_TURN * c.w;
}

/** Zuklatschen: Abstand der Hände 0 (zusammen) … 1 (auseinander), zweimal je Schlag zusammen */
export function cheerClapAt(t: number, beatMs: number): number {
  const u = ((t / beatMs) * CHEER_CLAPS_PER_BEAT) % 1;
  return Math.sin(Math.PI * u);
}
