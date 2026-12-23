import { z } from "zod";
import { TOENE } from "@/lib/audio/klangbild";
import type { Section, SectionKind } from "@/lib/song-context/schema";

/**
 * Songstruktur ohne Lyrics: Das Mikrofon hört mit, welche Töne und Klangfarben wann klingen (`lib/audio/klangbild.ts`).
 * Nach dem Song wird verglichen, welche Stellen sich wiederholen:
 *
 * 1. Grenzen: Wo ändert sich, womit eine Stelle übereinstimmt, und wo springen Klangfarbe und Lautstärke?
 * 2. Gruppen: Teile mit gleicher Harmoniefolge und gleichem Klang gehören zusammen (auch ein, zwei Halbtöne höher).
 * 3. Namen: Der Refrain ist laut, kommt fast gleich wieder, auch spät im Song, und setzt mit einem Sprung ein. Alles
 *    andere ergibt sich aus der Lage zum Refrain.
 *
 * Nur ein sicher gefundener Refrain zählt (`null` sonst) – dann bleibt es bei Energieverlauf oder Schätzung.
 */

/** Ein Klangbild je so vielen ms (der Kiosk mittelt darüber) */
export const STRUKTUR_BIN_MS = 500;
/** höchstens so viele (10 min) – der Vergleich wächst mit dem Quadrat der Länge */
export const MAX_STRUKTUR_BINS = 1200;
/** So viel vom Song muss gemessen sein */
const MIN_GEMESSEN = 0.85;
/** Kürzere Songs haben keinen erkennbaren Aufbau (ms) */
const MIN_SONG_MS = 60_000;

/** Ähnlichkeit wird über so viele Bins je Seite gemittelt (≈ 3 s): ein einzelner Akkord gleicht vielen */
const DIAGONALE = 6;
/** Klangfarbe davor gegen danach: so viele Bins je Seite */
const KERN = 12;
/** Kürzester Teil und Abstand der Grenzen zu Anfang und Ende (Bins) */
const MIN_TEIL = 16;
const MIN_RAND = 8;
/** So weit (Bins) rückt eine Grenze auf den nächsten Sprung der Lautstärke, wenn der mindestens so groß ist (dB) */
const NAH = 3;
const MIN_SPRUNG_DB = 3;
/** Ab dieser Neuheit (0..1) gilt eine Spitze als Grenze */
const MIN_NEUHEIT = 0.28;

/** Teile vergleichen: so viel Unterschied der Harmonien bzw. des Klangs (dB) zählt je als Abstand 1 */
const TON_SKALA = 0.4;
const KLANG_SKALA = 5;
/** Versetzte Tonart (Rückung) passt nur, wenn sie deutlich besser passt */
const RUECKUNG_ABZUG = 0.12;
/** Weiter auseinander wird nie zusammengefasst */
const MAX_ABSTAND = 1.4;
/** Abstand, der als „ganz anders“ gilt (Güte der Aufteilung) */
const FERN = 3;
/** Eine Gruppe, die mehr als diesen Anteil ausmacht, trennt nichts */
const MAX_GRUPPE = 0.45;

/** Refrain: so viel des Songs macht er aus, so laut (dB über dem Mittel) ist er mindestens, so klar vor dem Zweiten */
const REFRAIN_ANTEIL = [0.1, 0.65] as const;
const REFRAIN_LAUT_DB = 0.5;
const REFRAIN_VORSPRUNG = 0.2;
/** Leiser als das (dB unter dem Mittel) ist ein Anfang ein Intro und ein Ende ein Outro */
const LEISE_DB = -3;
/** Längster Vorrefrain und längstes Intro bzw. Outro bei normaler Lautstärke (ms) */
const MAX_VORREFRAIN_MS = 22_000;
const MAX_RAND_MS = 22_000;

export const strukturSchema = z.object({
  sections: z
    .array(
      z.object({
        // wie `sectionKinds` (lib/song-context/schema.ts liest dieses Schema, darum hier ausgeschrieben)
        kind: z.enum(["intro", "verse", "prechorus", "chorus", "bridge", "instrumental", "outro"]),
        startMs: z.number().nonnegative(),
        endMs: z.number().nonnegative(),
      }),
    )
    .min(2)
    .max(64),
  /** wie klar der Aufbau zu hören war – von mehreren Messungen gilt die klarste */
  sicher: z.number().min(0).max(10),
});
export type Struktur = z.infer<typeof strukturSchema>;

const mittel = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

type Teil = { von: number; bis: number };
type Klang = {
  n: number;
  /** Tonklassen je Bin, ohne Mittelwert, Länge 1 */
  ton: Float32Array[];
  /** Pegel der Bänder gegen den ganzen Song (dB) */
  pegel: number[][];
  /** … über ≈ 3 s geglättet */
  glatt: number[][];
};

function aufbereiten(bins: readonly (readonly number[] | null)[]): Klang {
  const n = bins.length;
  const ton: Float32Array[] = [];
  const band: number[][] = [];
  // Lücken (kurz pausiert) mit dem letzten Wert füllen
  let letzter = bins.find((b) => b)!;
  for (const b of bins) {
    letzter = b ?? letzter;
    const x = Float32Array.from({ length: TOENE }, (_, k) => Math.sqrt(letzter[k]!));
    const m = x.reduce((a, c) => a + c, 0) / TOENE;
    let q = 0;
    for (let k = 0; k < TOENE; k++) q += (x[k]! -= m) ** 2;
    q = Math.sqrt(q);
    if (q > 1e-9) for (let k = 0; k < TOENE; k++) x[k]! /= q;
    ton.push(x);
    band.push(letzter.slice(TOENE));
  }
  const normal = band[0]!.map((_, k) => mittel(band.map((b) => b[k]!)));
  const pegel = band.map((b) => b.map((v, k) => Math.max(-18, Math.min(12, v - normal[k]!))));
  const glatt = pegel.map((_, i) => {
    const nah = pegel.slice(Math.max(0, i - 3), i + 4);
    return normal.map((_, k) => mittel(nah.map((p) => p[k]!)));
  });
  return { n, ton, pegel, glatt };
}

/**
 * Je Abstand (lag) L: laufende Summe, wie sehr Stelle i der Stelle i + L gleicht. Der Mittelwert über jede Strecke
 * ergibt sich daraus mit einer Subtraktion.
 */
function wiederholungen({ n, ton }: Klang): Float32Array[] {
  return Array.from({ length: n }, (_, L) => {
    const summe = new Float32Array(n - L + 1);
    let s = 0;
    for (let i = 0; i < n - L; i++) {
      const a = ton[i]!;
      const b = ton[i + L]!;
      for (let k = 0; k < TOENE; k++) s += a[k]! * b[k]!;
      summe[i + 1] = s;
    }
    return summe;
  });
}

/** Auf 0..1, die höchsten 2 % sind 1 */
function normiert(xs: Float64Array): Float64Array {
  const q = Float64Array.from(xs).sort()[Math.floor(0.98 * (xs.length - 1))]! || 1;
  return xs.map((v) => Math.min(1, v / q));
}

/** Grenzen zwischen den Teilen (Bins, mit 0 und n) */
function grenzenOf({ n, pegel }: Klang, w: readonly Float32Array[]): number[] {
  // womit stimmt diese Stelle überein – 2 s davor und 2 s danach verglichen
  const h = 4;
  const aufbau = new Float64Array(n);
  for (let L = 12; L < n - 2 * h; L++) {
    const summe = w[L]!;
    const len = n - L;
    // Ähnlichkeit um Stelle i, entlang der Zeit gemittelt
    const gleich = (i: number) => {
      const von = Math.max(0, i - DIAGONALE);
      const bis = Math.min(len, i + DIAGONALE + 1);
      return Math.max(0, (summe[bis]! - summe[von]!) / (bis - von));
    };
    for (let i = h; i < len - h; i++) {
      const vor = gleich(i - h);
      const nach = gleich(i + h);
      const d = (nach * nach - vor * vor) ** 2;
      // gilt für beide Stellen des Paars
      aufbau[i]! += d;
      aufbau[i + L]! += d;
    }
  }
  for (let i = 0; i < n; i++) aufbau[i] = Math.sqrt(aufbau[i]! / n);
  const klang = new Float64Array(n);
  for (let i = h; i < n - h; i++) {
    const vor = pegel.slice(Math.max(0, i - KERN), i);
    const nach = pegel.slice(i, i + KERN);
    klang[i] = Math.sqrt(mittel(pegel[i]!.map((_, b) => (mittel(vor.map((p) => p[b]!)) - mittel(nach.map((p) => p[b]!))) ** 2)));
  }
  const a = normiert(aufbau);
  // bleibt der Klang gleich, sind auch seine größten Sprünge keine Grenzen
  const b = normiert(klang).map((v, i) => v * Math.min(1, klang[i]! / 3));
  const neu = a.map((v, i) => (v + b[i]!) / 2);
  const spitzen = [...neu.keys()]
    .filter((i) => {
      if (neu[i]! <= MIN_NEUHEIT) return false;
      for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++)
        if (neu[j]! > neu[i]! || (neu[j] === neu[i] && j < i)) return false;
      return true;
    })
    .sort((x, y) => neu[y]! - neu[x]!);
  const out: number[] = [];
  for (const s of spitzen) if (s >= MIN_RAND && s <= n - MIN_RAND && out.every((g) => Math.abs(g - s) >= MIN_TEIL)) out.push(s);
  // Der lange Vergleich ist unscharf: auf den deutlichsten Sprung (1 s davor gegen 1 s danach) in der Nähe setzen
  const sprung = (i: number) => {
    const a = pegel.slice(i - 2, i);
    const b = pegel.slice(i, i + 2);
    return Math.sqrt(mittel(pegel[i]!.map((_, k) => (mittel(a.map((p) => p[k]!)) - mittel(b.map((p) => p[k]!))) ** 2)));
  };
  const genau = out.map((g) => {
    let best = g;
    for (let i = g - NAH; i <= g + NAH; i++) if (sprung(i) > Math.max(MIN_SPRUNG_DB, sprung(best))) best = i;
    return best;
  });
  return [0, ...genau.sort((x, y) => x - y), n];
}

/** Abstand zweier Teile: Harmonien an der am besten passenden Lage, dort auch der Klang */
function abstandOf({ ton, glatt }: Klang, w: readonly Float32Array[], x: Teil, y: Teil): number {
  const [a, b] = x.bis - x.von <= y.bis - y.von ? [x, y] : [y, x];
  const la = a.bis - a.von;
  const lb = b.bis - b.von;
  let best = -1;
  let lage = 0;
  for (let o = -4; o <= lb - la + 4; o++) {
    const von = Math.max(0, -o);
    const bis = Math.min(la, lb - o);
    if (bis - von < 0.6 * la) continue;
    for (const r of o >= -2 && o <= 2 ? [0, 1, 2, 10, 11] : [0]) {
      let s = 0;
      if (r === 0) {
        const p = a.von;
        const q = b.von + o;
        const summe = w[Math.abs(p - q)]!;
        s = summe[Math.min(p, q) + bis]! - summe[Math.min(p, q) + von]!;
      } else
        for (let i = von; i < bis; i++) {
          const p = ton[a.von + i]!;
          const q = ton[b.von + o + i]!;
          for (let k = 0; k < TOENE; k++) s += p[k]! * q[(k + r) % TOENE]!;
        }
      const v = s / (bis - von) - (r ? RUECKUNG_ABZUG : 0);
      if (v > best) {
        best = v;
        lage = o;
      }
    }
  }
  const diff: number[] = [];
  for (let i = Math.max(0, -lage); i < Math.min(la, lb - lage); i++)
    glatt[a.von + i]!.forEach((v, k) => diff.push((v - glatt[b.von + lage + i]![k]!) ** 2));
  return (1 - best) / TON_SKALA + Math.sqrt(mittel(diff)) / KLANG_SKALA;
}

/**
 * Teile zu Gruppen: Schritt für Schritt die beiden ähnlichsten zusammenfassen und die Aufteilung nehmen, die am besten
 * trennt (Silhouette, nach Länge gewichtet). Ergebnis: Gruppe je Teil.
 */
function gruppenOf(teile: readonly Teil[], D: readonly number[][]): number[] {
  const len = teile.map((t) => t.bis - t.von);
  const gesamt = len.reduce((a, b) => a + b, 0);
  let gruppen = teile.map((_, i) => [i]);
  let bestes = teile.map((_, i) => i);
  let guete = -Infinity;
  const fern = (xs: readonly number[], ys: readonly number[]) => mittel(xs.flatMap((x) => ys.map((y) => D[x]![y]!)));
  for (;;) {
    let nah = MAX_ABSTAND;
    let paar: [number, number] | null = null;
    for (let i = 0; i < gruppen.length; i++)
      for (let j = i + 1; j < gruppen.length; j++) {
        const d = fern(gruppen[i]!, gruppen[j]!);
        if (d < nah) {
          nah = d;
          paar = [i, j];
        }
      }
    if (!paar) return bestes;
    const [i, j] = paar;
    gruppen[i] = [...gruppen[i]!, ...gruppen[j]!];
    gruppen = gruppen.filter((_, k) => k !== j);
    if (gruppen.length < 2) return bestes;
    let s = 0;
    for (const xs of gruppen) {
      if (xs.length < 2) continue; // allein: weder gut noch schlecht
      for (const x of xs) {
        const innen = fern(
          [x],
          xs.filter((y) => y !== x),
        );
        const aussen = Math.min(FERN, ...gruppen.filter((ys) => ys !== xs).map((ys) => fern([x], ys)));
        s += (len[x]! * (aussen - innen)) / Math.max(aussen, innen, 1e-6);
      }
    }
    const groesste = Math.max(...gruppen.map((xs) => xs.reduce((q, x) => q + len[x]!, 0))) / gesamt;
    const v = s / gesamt - Math.max(0, groesste - MAX_GRUPPE);
    if (v > guete) {
      guete = v;
      bestes = teile.map((_, x) => gruppen.findIndex((xs) => xs.includes(x)));
    }
  }
}

type Gruppiert = Teil & { g: number };

/** Hälften desselben Teils (b folgt immer auf a, a steht immer vor b, gleich laut) und gleiche Nachbarn zusammenlegen */
function zusammenlegen(teile: readonly Gruppiert[], laut: (t: Teil) => number): Gruppiert[] {
  let L = [...teile];
  const suche = () => {
    for (const g of new Set(L.map((t) => t.g))) {
      const xs = L.flatMap((t, i) => (t.g === g ? [i] : []));
      const h = L[xs[0]! + 1]?.g;
      if (xs.length < 2 || h === undefined || h === g) continue;
      const ys = L.filter((t) => t.g === h);
      if (ys.length !== xs.length || !xs.every((i) => L[i + 1]?.g === h)) continue;
      const sprung = mittel(ys.map(laut)) - mittel(xs.map((i) => laut(L[i]!)));
      if (Math.abs(sprung) > 1.5 || mittel(xs.map((i) => L[i + 1]!.bis - L[i]!.von)) > 80) continue;
      return { g, h };
    }
    return null;
  };
  for (let p = suche(); p; p = suche()) {
    const { g, h } = p;
    L = L.flatMap((t, i) => (t.g === g ? [{ ...t, bis: L[i + 1]!.bis }] : t.g === h ? [] : [t]));
  }
  const out: Gruppiert[] = [];
  for (const t of L) {
    const v = out.at(-1);
    if (v && v.g === t.g) v.bis = t.bis;
    else out.push({ ...t });
  }
  return out;
}

/** Welche Gruppe ist der Refrain, und wie klar? null = keiner sicher */
function refrainOf(
  L: readonly Gruppiert[],
  roh: readonly Gruppiert[],
  D: readonly number[][],
  laut: (t: Teil) => number,
  n: number,
): { g: number; sicher: number } | null {
  const ids = [...new Set(L.map((t) => t.g))];
  const pegel = new Map(ids.map((g) => [g, mittel(L.filter((t) => t.g === g).map(laut))]));
  const leise = Math.min(...pegel.values());
  const spanne = Math.max(3, Math.max(...pegel.values()) - leise);
  const kandidaten = ids
    .map((g) => {
      const orte = L.filter((t) => t.g === g);
      const teile = roh.flatMap((t, i) => (t.g === g ? [i] : []));
      const paare = teile.flatMap((x, i) => teile.slice(i + 1).map((y) => D[x]![y]!));
      const anteil = orte.reduce((s, t) => s + t.bis - t.von, 0) / n;
      const sprung = mittel(
        orte
          .filter((t) => t.von > MIN_RAND)
          .map((t) => laut({ von: t.von + 1, bis: Math.min(t.bis, t.von + 9) }) - laut({ von: t.von - 9, bis: t.von - 1 })),
      );
      const wert =
        (pegel.get(g)! - leise) / spanne +
        0.5 * (paare.length ? 1 - mittel(paare) : 0) +
        0.7 * Math.min(1, anteil / 0.35) +
        (orte.at(-1)!.bis > 0.7 * n ? 0.4 : 0) +
        0.5 * Math.max(-1, Math.min(1, sprung / 3));
      return { g, zahl: orte.length, anteil, wert };
    })
    .filter((k) => k.zahl >= 2)
    .sort((x, y) => y.wert - x.wert);
  const erster = kandidaten[0];
  if (!erster) return null;
  const vorsprung = erster.wert - (kandidaten[1]?.wert ?? 0);
  if (erster.anteil < REFRAIN_ANTEIL[0] || erster.anteil > REFRAIN_ANTEIL[1]) return null;
  if (pegel.get(erster.g)! < REFRAIN_LAUT_DB || vorsprung < REFRAIN_VORSPRUNG) return null;
  return { g: erster.g, sicher: Math.min(10, vorsprung) };
}

/** Namen aus der Lage zum Refrain */
function benennen(L: readonly Gruppiert[], refrain: number, laut: (t: Teil) => number): SectionKind[] {
  const ms = (t: Teil) => (t.bis - t.von) * STRUKTUR_BIN_MS;
  const istRefrain = L.map((t) => t.g === refrain);
  const erster = istRefrain.indexOf(true);
  const letzter = istRefrain.lastIndexOf(true);
  const zahl = (g: number) => L.filter((t) => t.g === g).length;
  // steht (fast) immer direkt vor einem Refrain und nicht selbst am Anfang: Vorrefrain
  const istVor = (i: number) => {
    const orte = L.flatMap((t, k) => (t.g === L[i]!.g ? [k] : []));
    return (
      orte.length >= 2 &&
      ms(L[i]!) <= MAX_VORREFRAIN_MS &&
      istRefrain[i + 1] === true &&
      orte.filter((k) => istRefrain[k + 1] && k > 0 && !istRefrain[k - 1]).length >= 2
    );
  };
  const kinds = L.map((t, i): SectionKind => {
    if (istRefrain[i]) return "chorus";
    if (i === 0 && (laut(t) < LEISE_DB || (ms(t) <= MAX_RAND_MS && erster > 1))) return "intro";
    if (i === L.length - 1 && i > letzter && (laut(t) < LEISE_DB || ms(t) <= MAX_RAND_MS)) return "outro";
    if (i > 0 && istVor(i)) return "prechorus";
    // nach zwei Refrains etwas Einmaliges, danach noch ein Refrain: Bridge
    if (zahl(t.g) === 1 && i < letzter && istRefrain.slice(0, i).filter(Boolean).length >= 2) return "bridge";
    return "verse";
  });
  // ruhiger Anfang und ruhiges Ende können aus mehreren Teilen bestehen
  for (let i = 1; i < erster && kinds[i - 1] === "intro" && laut(L[i]!) < LEISE_DB; i++) kinds[i] = "intro";
  for (let i = L.length - 2; i > letzter && kinds[i + 1] === "outro" && laut(L[i]!) < LEISE_DB; i--) kinds[i] = "outro";
  return kinds;
}

/**
 * Grenzen aufs Taktraster: Die Teile beginnen auf Takten, einzeln liegen die Messungen aber bis zu einer Sekunde
 * daneben. Gemeinsam verraten sie, wo die Takte liegen.
 */
export function aufTakte(grenzen: readonly number[], barMs: number): number[] {
  if (grenzen.length < 3 || !(barMs > 0)) return [...grenzen];
  let re = 0;
  let im = 0;
  for (const g of grenzen) {
    re += Math.cos((2 * Math.PI * g) / barMs);
    im += Math.sin((2 * Math.PI * g) / barMs);
  }
  // kein gemeinsames Raster zu erkennen (Tempo falsch oder schwankend): lassen
  if (Math.hypot(re, im) / grenzen.length < 0.5) return [...grenzen];
  const phase = (Math.atan2(im, re) / (2 * Math.PI)) * barMs;
  return grenzen.map((g) => phase + Math.round((g - phase) / barMs) * barMs);
}

/**
 * Aufbau des Songs aus den Klangbildern je `STRUKTUR_BIN_MS` (null = nicht gemessen); null, wenn zu wenig gemessen wurde
 * oder kein Refrain sicher zu erkennen ist.
 */
export function strukturAus(
  bins: readonly (readonly number[] | null | undefined)[],
  durationMs: number,
  barMs?: number,
): Struktur | null {
  const soll = Math.ceil(durationMs / STRUKTUR_BIN_MS);
  if (durationMs < MIN_SONG_MS || soll > MAX_STRUKTUR_BINS) return null;
  const da = Array.from({ length: Math.min(soll, bins.length) }, (_, i) => bins[i] ?? null);
  if (da.filter(Boolean).length < MIN_GEMESSEN * soll) return null;
  const k = aufbereiten(da);
  const w = wiederholungen(k);
  const g = grenzenOf(k, w);
  const teile = g.slice(0, -1).map((von, i) => ({ von, bis: g[i + 1]! }));
  if (teile.length < 3) return null;
  const D = teile.map(() => teile.map(() => 0));
  teile.forEach((x, i) => {
    for (let j = 0; j < i; j++) D[i]![j] = D[j]![i] = abstandOf(k, w, x, teile[j]!);
  });
  const nr = gruppenOf(teile, D);
  const roh = teile.map((t, i) => ({ ...t, g: nr[i]! }));
  const pegel = k.glatt.map(mittel);
  const laut = (t: Teil) => mittel(pegel.slice(t.von, t.bis));
  const L = zusammenlegen(roh, laut);
  const refrain = refrainOf(L, roh, D, laut, k.n);
  if (!refrain) return null;
  const kinds = benennen(L, refrain.g, laut);
  const starts = aufTakte(
    L.slice(1).map((t) => t.von * STRUKTUR_BIN_MS),
    barMs ?? 0,
  );
  const sections: Section[] = [];
  L.forEach((_, i) => {
    const startMs = i ? Math.round(starts[i - 1]!) : 0;
    const endMs = i < L.length - 1 ? Math.round(starts[i]!) : Math.round(durationMs);
    const v = sections.at(-1);
    // gleiche Namen nebeneinander (Strophe, Strophe) sind für die Bühne ein Abschnitt
    if (v && v.kind === kinds[i]) v.endMs = endMs;
    else sections.push({ kind: kinds[i]!, startMs, endMs });
  });
  const p = strukturSchema.safeParse({ sections, sicher: refrain.sicher });
  return p.success ? p.data : null;
}

/** Mehrere Abspielungen: die klarste Messung gilt; bei fast gleicher bleibt die alte (die Show soll nicht wandern) */
export function mergeStruktur(alt: Struktur | undefined, neu: Struktur | undefined): Struktur | undefined {
  if (!alt || !neu) return alt ?? neu;
  // andere Länge: eine andere Version des Songs
  if (Math.abs(alt.sections.at(-1)!.endMs - neu.sections.at(-1)!.endMs) > 3000) return neu;
  return neu.sicher > alt.sicher + 0.3 ? neu : alt;
}
