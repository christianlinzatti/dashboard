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

/**
 * Wandbild zum Songthema (KONZEPT Stufe 14): In Strophe, Pre-Chorus und Bridge malt die LED-Wand, wovon der Text gerade singt – ein Ort,
 * ein Himmel und ein Zeichen in den Farben des Covers. Das Bild kommt aus den Wörtern der gesungenen Zeilen, sonst aus dem Thema des
 * ganzen Songs (Titel, Text oder KI-Regie). Singt der Song von nichts, was sich malen lässt, bleibt das Künstlerfoto.
 */
export type Songbild = { ort: Ort; himmel: Himmel; zeichen: Zeichen };
type Teil = Songbild & { startMs: number; endMs: number };
type Lied = Pick<SongStatic, "track" | "lyrics" | "memory" | "show">;

const MIT_BILD: ReadonlySet<Section["kind"]> = new Set(["verse", "prechorus", "bridge"]);
/** so viele Zeilen gehören zusammen */
const ZEILEN = 4;
/** kürzer steht kein Bild */
const MINDESTENS_MS = 8000;
/** ein Wort im Titel zählt wie so viele im Text */
const TITEL = 3;
/** ab so vielen Treffern im ganzen Text ist etwas Thema des Songs */
const THEMA = 2;
export const BLENDE_MS = 700;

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

function zaehle<T extends string>(listen: ReadonlyArray<Liste<T>>, texte: readonly string[]): Map<T, number> {
  const out = new Map<T, number>();
  for (const roh of texte) {
    // „lo que sea“ heißt „was auch immer“
    const text = roh
      .normalize("NFC")
      .toLowerCase()
      .replace(/\bque sean?\b/g, " ");
    const woerter = text.match(/\p{L}+/gu) ?? [];
    for (const l of listen) {
      const n =
        woerter.filter((w) => l.ganz.has(w) || l.anfang.some((a) => w.startsWith(a))).length +
        l.zeichen.filter((z) => text.includes(z)).length;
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

/** Fehlendes ergänzen und zusammenbringen, was zusammengehört: Schiffe brauchen Wasser, Autos eine Straße */
function fertig(f: Fund): Songbild {
  let { ort, zeichen = "keins" } = f;
  if (!ort) ort = zeichen === "schiff" ? "meer" : zeichen === "auto" ? "strasse" : "huegel";
  const wasser = ort === "meer" || ort === "strand";
  if (zeichen === "schiff" ? !wasser : wasser && (zeichen === "auto" || zeichen === "zug" || zeichen === "blumen"))
    zeichen = "keins";
  return { ort, himmel: f.himmel ?? "nacht", zeichen };
}

export const songbildId = (b: Songbild) => `${b.ort}-${b.himmel}-${b.zeichen}`;

/** Alle Bilder des Songs in zeitlicher Folge */
export function songbilder(song: Lied): Teil[] {
  const vorgabe = erzwungen();
  if (vorgabe === null) return [];
  const teile = abschnitteOf(song).filter((s) => MIT_BILD.has(s.kind) && s.endMs - s.startMs >= MINDESTENS_MS);
  if (vorgabe) return teile.map((s) => ({ ...vorgabe, startMs: s.startMs, endMs: s.endMs }));
  const ganz = thema(song);
  // ohne Zeiten im Text weiß niemand, welche Zeile gerade dran ist
  const zeilen = song.lyrics?.quality === "plain" ? [] : (song.lyrics?.lines ?? []);
  const out: Teil[] = [];
  for (const s of teile) {
    const hier = zeilen.filter((l) => l.startMs >= s.startMs && l.startMs < s.endMs);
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
      const bild = fertig({
        ort: eigen.ort ?? ganz.ort,
        himmel: eigen.himmel ?? ganz.himmel,
        zeichen: eigen.zeichen ?? ganz.zeichen,
      });
      const vor = out.at(-1);
      if (vor && vor.endMs === startMs && songbildId(vor) === songbildId(bild)) vor.endMs = endMs;
      else out.push({ ...bild, startMs, endMs });
    });
  }
  return out;
}

const gemerkt = new WeakMap<object, Teil[]>();
/** Bild zur Songzeit; der Teil bleibt dasselbe Objekt, solange er läuft */
export function songbildAt(song: SongStatic, t: number): Teil | null {
  let teile = gemerkt.get(song);
  if (!teile) gemerkt.set(song, (teile = songbilder(song)));
  return teile.find((b) => t >= b.startMs && t < b.endMs) ?? null;
}

/** Deckkraft 0–1, rein aus der Songzeit */
export const songbildStaerke = (b: Teil, t: number) =>
  Math.max(0, Math.min(1, (t - b.startMs) / BLENDE_MS, (b.endMs - t) / BLENDE_MS));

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
