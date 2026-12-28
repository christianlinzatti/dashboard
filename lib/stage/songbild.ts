import { abschnitteOf } from "@/lib/song-context/abschnitte";
import type { Section } from "@/lib/song-context/basis";
import type { SongStatic } from "@/lib/song-context/schema";
import {
  HIMMEL_WORTE,
  himmelArten,
  ORT_WORTE,
  orte,
  ZEICHEN_WORTE,
  zeichenArten,
  type Himmel,
  type Ort,
  type Zeichen,
} from "./songbild-worte";
import { keywordAmount, SCHLAGWORT_TAKTE } from "./wall";

/**
 * Wandbild zum Songthema (KONZEPT Stufe 14): In Strophe, Pre-Chorus und Bridge malt die LED-Wand, wovon der Text gerade singt – ein Ort,
 * ein Himmel und ein Zeichen in den Farben des Covers. Das Bild kommt aus den Wörtern der gesungenen Zeilen, sonst aus dem Thema des
 * ganzen Songs (Titel, Text oder KI-Regie). Singt der Song von nichts, was sich malen lässt, bleibt das Künstlerfoto.
 *
 * Im Refrain kommt das Bild näher und leuchtet im Takt: wovon er selbst singt, ergänzt um das Bild der Strophe davor. Es wechselt sich
 * alle zwei Takte mit Muster und Schlagwort ab (`keywordAmount`), das Leitmotiv bleibt davor.
 */
export type Songbild = { ort: Ort; himmel: Himmel; zeichen: Zeichen };
type Teil = Songbild & {
  startMs: number;
  endMs: number;
  refrain?: true;
  /** dasselbe Bild steht schon davor bzw. noch danach: dort nicht aus- und wieder einblenden */
  nahtlos?: { vorn?: true; hinten?: true };
};
type Lied = Pick<SongStatic, "track" | "lyrics" | "memory" | "show">;

const MIT_BILD: ReadonlySet<Section["kind"]> = new Set(["verse", "prechorus", "bridge", "chorus"]);
/** so viele Zeilen gehören zusammen */
const ZEILEN = 4;
/** kürzer steht kein Bild */
const MINDESTENS_MS = 8000;
/** ein Wort im Titel zählt wie so viele im Text */
const TITEL = 3;
/** ab so vielen Treffern im ganzen Text ist etwas Thema des Songs */
const THEMA = 2;
export const BLENDE_MS = 700;
/** so schnell kommt das Bild im Refrain näher */
const NAEHER_MS = 350;

type Liste<T extends string> = { art: T; ganz: Set<string>; anfang: string[]; zeichen: string[] };
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
const liste = <T extends string>(worte: Partial<Record<T, string>>): Array<Liste<T>> =>
  (Object.entries(worte) as Array<[T, string]>).map(([art, text]) => {
    const alle = text.split(" ");
    return {
      art,
      ganz: new Set(alle.filter((w) => !w.endsWith("*") && !CJK.test(w))),
      anfang: alle.filter((w) => w.endsWith("*")).map((w) => w.slice(0, -1)),
      zeichen: alle.filter((w) => CJK.test(w)),
    };
  });
const ORTE = liste(ORT_WORTE);
const HIMMEL = liste(HIMMEL_WORTE);
const ZEICHEN = liste(ZEICHEN_WORTE);

function genaueste<T extends string>(listen: ReadonlyArray<Liste<T>>, wort: string): T | undefined {
  let laenge = 0;
  let art: T | undefined;
  for (const l of listen) {
    if (l.ganz.has(wort)) return l.art;
    for (const a of l.anfang) if (a.length > laenge && wort.startsWith(a)) [laenge, art] = [a.length, l.art];
  }
  return art;
}

function zaehle<T extends string>(listen: ReadonlyArray<Liste<T>>, texte: readonly string[]): Map<T, number> {
  const out = new Map<T, number>();
  for (const roh of texte) {
    // „lo que sea“ heißt „was auch immer“
    const text = roh
      .normalize("NFC")
      .toLowerCase()
      .replace(/\bque sean?\b/g, " ")
      // sonst wäre das japanische Feuerwerk eine Blume und ein Feuer
      .replace(/花火/g, " feuerwerk ");
    const woerter = text.match(/\p{L}+/gu) ?? [];
    // je Wort zählt nur der genaueste Treffer: „Feuerwerk“ ist kein Feuer
    const treffer = woerter.map((w) => genaueste(listen, w));
    for (const l of listen) {
      const n = treffer.filter((art) => art === l.art).length + l.zeichen.filter((z) => text.includes(z)).length;
      if (n) out.set(l.art, (out.get(l.art) ?? 0) + n);
    }
  }
  return out;
}
/** das häufigste, bei Gleichstand das zuerst genannte */
const meist = <T>(m: Map<T, number>, ab = 1): T | undefined =>
  [...m].reduce<[T, number] | undefined>((a, b) => (b[1] >= ab && (!a || b[1] > a[1]) ? b : a), undefined)?.[0];

type Fund = { ort?: Ort; himmel?: Himmel; zeichen?: Zeichen };
const finde = (texte: readonly string[], ab = 1): Fund => ({
  ort: meist(zaehle(ORTE, texte), ab),
  himmel: meist(zaehle(HIMMEL, texte), ab),
  zeichen: meist(zaehle(ZEICHEN, texte), ab),
});
const mischen = (a: Fund, b: Fund): Fund => ({
  ort: a.ort ?? b.ort,
  himmel: a.himmel ?? b.himmel,
  zeichen: a.zeichen ?? b.zeichen,
});
const leer = (f: Fund) => !f.ort && !f.himmel && !f.zeichen;

/** Thema des ganzen Songs: KI-Regie, sonst Titel und Text */
function thema(song: Lied): Fund {
  const titel = song.track.title.replace(/[([].*$/, "");
  // Wiederholte Zeilen (Refrain) zählen einmal: sonst wäre jedes Refrainwort das Thema
  const zeilen = new Set(song.lyrics?.lines.map((l) => l.text.trim()));
  const text = finde([...Array<string>(TITEL).fill(titel), ...zeilen], THEMA);
  const ki = song.show?.bild;
  return ki
    ? {
        ort: ki.ort === "huegel" ? text.ort : ki.ort,
        himmel: ki.himmel === "nacht" ? text.himmel : ki.himmel,
        zeichen: ki.zeichen === "keins" ? text.zeichen : ki.zeichen,
      }
    : text;
}

const AM_BODEN: ReadonlySet<Zeichen> = new Set(["auto", "zug", "blumen"]);

/** Fehlendes ergänzen und zusammenbringen, was zusammengehört: Schiffe brauchen Wasser, Autos eine Straße */
function fertig(f: Fund): Songbild {
  let { ort, zeichen = "keins" } = f;
  if (!ort) ort = zeichen === "schiff" ? "meer" : zeichen === "auto" ? "strasse" : "huegel";
  const wasser = ort === "meer" || ort === "strand";
  if (zeichen === "schiff" ? !wasser : AM_BODEN.has(zeichen) && (wasser || ort === "tanzflaeche")) zeichen = "keins";
  return { ort, himmel: f.himmel ?? "nacht", zeichen };
}

export const songbildId = (b: Songbild) => `${b.ort}-${b.himmel}-${b.zeichen}`;

/** Alle Bilder des Songs in zeitlicher Folge */
export function songbilder(song: Lied): Teil[] {
  const vorgabe = erzwungen();
  if (vorgabe === null) return [];
  const teile = abschnitteOf(song).filter((s) => MIT_BILD.has(s.kind) && s.endMs - s.startMs >= MINDESTENS_MS);
  const refrain = (s: Section) => (s.kind === "chorus" ? { refrain: true as const } : {});
  if (vorgabe) return nahtlos(teile.map((s) => ({ ...vorgabe, startMs: s.startMs, endMs: s.endMs, ...refrain(s) })));
  const ganz = thema(song);
  // ohne Zeiten im Text weiß niemand, welche Zeile gerade dran ist
  const zeilen = song.lyrics?.quality === "plain" ? [] : (song.lyrics?.lines ?? []);
  const out: Teil[] = [];
  for (const s of teile) {
    const hier = zeilen.filter((l) => l.startMs >= s.startMs && l.startMs < s.endMs);
    if (s.kind === "chorus") {
      // ein Bild für den ganzen Refrain; was er nicht nennt, bleibt aus der Strophe davor stehen
      const eigen = finde(hier.map((l) => l.text));
      const davor = out.at(-1) ?? ganz;
      if (!leer(eigen) || !leer(davor))
        out.push({ ...fertig(mischen(eigen, davor)), startMs: s.startMs, endMs: s.endMs, refrain: true });
      continue;
    }
    const grenzen = [s.startMs];
    for (let i = ZEILEN; i < hier.length; i += ZEILEN) {
      const ms = hier[i]!.startMs;
      if (ms - grenzen.at(-1)! >= MINDESTENS_MS && s.endMs - ms >= MINDESTENS_MS) grenzen.push(ms);
    }
    grenzen.forEach((startMs, i) => {
      const endMs = grenzen[i + 1] ?? s.endMs;
      const eigen = finde(hier.filter((l) => l.startMs >= startMs && l.startMs < endMs).map((l) => l.text));
      if (leer(eigen) && leer(ganz)) return;
      // eigenes geht vor; das Zeichen des Songs passt nicht zu jedem Ort, das regelt `fertig`
      const bild = fertig(mischen(eigen, ganz));
      const vor = out.at(-1);
      if (vor && !vor.refrain && vor.endMs === startMs && songbildId(vor) === songbildId(bild)) vor.endMs = endMs;
      else out.push({ ...bild, startMs, endMs });
    });
  }
  return nahtlos(out);
}

function nahtlos(teile: Teil[]): Teil[] {
  teile.forEach((b, i) => {
    const vor = teile[i - 1];
    if (!vor || vor.endMs !== b.startMs || songbildId(vor) !== songbildId(b)) return;
    vor.nahtlos = { ...vor.nahtlos, hinten: true };
    b.nahtlos = { vorn: true };
  });
  return teile;
}

const gemerkt = new WeakMap<object, Teil[]>();
/** alle Bilder, je Song einmal gerechnet */
export function songbildTeile(song: SongStatic): readonly Teil[] {
  let teile = gemerkt.get(song);
  if (!teile) gemerkt.set(song, (teile = songbilder(song)));
  return teile;
}
/** Bild zur Songzeit; der Teil bleibt dasselbe Objekt, solange er läuft */
export function songbildAt(song: SongStatic, t: number): Teil | null {
  return songbildTeile(song).find((b) => t >= b.startMs && t < b.endMs) ?? null;
}

/** Deckkraft 0–1, rein aus der Songzeit */
export const songbildStaerke = (b: Teil, t: number) =>
  Math.max(0, Math.min(1, b.nahtlos?.vorn ? 1 : (t - b.startMs) / BLENDE_MS, b.nahtlos?.hinten ? 1 : (b.endMs - t) / BLENDE_MS));

/** Wie viel der Wand das Bild gerade deckt (0–1): im Refrain gehören Muster und Schlagwort je zwei von vier Takten */
export function songbildDeckung(b: Teil, t: number, bpm: number): number {
  const staerke = songbildStaerke(b, t);
  if (!b.refrain || !(bpm > 0)) return staerke;
  const fenster = (60_000 / bpm) * 4 * SCHLAGWORT_TAKTE;
  const nr = Math.floor(t / fenster);
  // solange das Schlagwort steht, gehören seine Blenden zum Bild davor bzw. danach
  const bild = nr % 2 ? nr : t / fenster - nr < 0.5 ? nr - 1 : nr + 1;
  // bliebe davon am Rand des Refrains nur ein Rest, spielt dort die Wand weiter – sonst blitzte es bloß auf
  const von = Math.max(bild * fenster, b.nahtlos?.vorn ? -Infinity : b.startMs);
  const bis = Math.min((bild + 1) * fenster, b.nahtlos?.hinten ? Infinity : b.endMs);
  return bis - von < fenster / 2 ? 0 : staerke * (1 - keywordAmount(t, bpm, true));
}

/** Wie nah das Bild ist: 0 in der Strophe, 1 im Refrain */
export const songbildNaehe = (b: Teil, t: number) =>
  b.refrain ? Math.max(0, Math.min(1, (t - b.startMs) / NAEHER_MS, (b.endMs - t) / NAEHER_MS)) : 0;

/** `?songbild=meer,sonne,schiff` gibt das Bild zum Ansehen vor, `?songbild=0` schaltet es ab (null) */
function erzwungen(): Songbild | null | undefined {
  const v = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("songbild");
  if (v === null) return undefined;
  if (v === "0") return null;
  const worte = v.split(",");
  return {
    ort: orte.find((x) => worte.includes(x)) ?? "huegel",
    himmel: himmelArten.find((x) => worte.includes(x)) ?? "nacht",
    zeichen: zeichenArten.find((x) => worte.includes(x)) ?? "keins",
  };
}
