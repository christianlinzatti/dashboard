import { rng } from "@/lib/dance/rng";
import { ohneDoppelzaehlung } from "@/lib/music/reccobeats";
import type { EveningPhase } from "@/lib/show/evening";
import type { Klang } from "@/lib/song-context/basis";
import { halbzeitPlatz, KONZERT_MAX, KONZERT_MIN, type PlaylistTrack } from "./schema";

/**
 * „Als Konzert“ (KONZEPT Stufe 22): aus einer Playlist wird eine Setlist mit Spannungsbogen – ein starker Auftakt, die
 * Steigerung zum ersten Höhepunkt, Durchatmen, das Finale und eine Zugabe. Rein und deterministisch: gleiche Songs,
 * gleicher `seed`, gleiche Reihenfolge; ein anderer `seed` mischt den Abend neu.
 *
 * Grundlage ist die gemessene Energie der Songs (ReccoBeats). Der Bogen gibt je Platz ein Ziel vor; die Songs werden
 * der Reihe nach auf die Plätze verteilt (der wildeste auf den Höhepunkt), danach tauschen Nachbarn, bis nicht derselbe
 * Künstler zweimal hintereinander steht und das Tempo nicht unnötig springt.
 */

/** Song ohne bekannte Dauer (ms) */
const DAUER_UNBEKANNT = 210_000;

export type KlangWerte = { klang: Klang | null; bpm: number | null };
/** `quelle`: aus welcher der gewählten Playlists (Nummer) */
export type KonzertSong = PlaylistTrack & Partial<KlangWerte> & { quelle?: number };
type KonzertPlatz = PlaylistTrack & {
  phase: EveningPhase;
  /** Energie 0..1 (gemessen; ohne Messung die Mitte der Playlist) */
  energie: number;
  gemessen: boolean;
  quelle?: number;
};
export type KonzertPlan = {
  songs: KonzertPlatz[];
  dauerMs: number;
  /** Anteil der Songs mit gemessener Energie 0..1 – ohne Messungen ist der Bogen nur geraten */
  gemessen: number;
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Energie auf der Bühne: vor allem die gemessene, dazu wie schnell und wie wenig akustisch der Song ist */
export function energieOf({ klang, bpm }: Partial<KlangWerte>): number | null {
  if (!klang) return null;
  const echt = bpm ? ohneDoppelzaehlung(bpm, klang) : null;
  const tempo = echt ? clamp((echt - 70) / 90) : klang.energie;
  return Math.round(clamp(0.7 * klang.energie + 0.15 * tempo + 0.15 * (1 - klang.akustisch)) * 1000) / 1000;
}

/** Abendphase je Platz: Auftakt, erster Höhepunkt zur Halbzeit, gleich danach Durchatmen, Finale, Zugabe */
export function phasenFor(n: number): EveningPhase[] {
  const out = Array.from({ length: n }, (): EveningPhase => "steigerung");
  // Platz ab 1 = der Song danach ab 0
  const ruhe = Math.max(halbzeitPlatz(n), Math.round(0.55 * (n - 1)));
  if (halbzeitPlatz(n)) out[halbzeitPlatz(n) - 1] = "hoehepunkt";
  if (n >= 5) out[ruhe] = "durchatmen";
  if (n >= 14) out[ruhe + 1] = "durchatmen";
  if (n >= 12) out[n - 3] = "hoehepunkt";
  if (n >= 3) out[n - 2] = "hoehepunkt";
  if (n >= 2) out[n - 1] = "zugabe";
  if (n >= 1) out[0] = "auftakt";
  return out;
}

const ZIEL: Record<Exclude<EveningPhase, "steigerung">, number> = {
  auftakt: 0.72,
  hoehepunkt: 1,
  durchatmen: 0.05,
  zugabe: 0.9,
};

/** Ziel-Energie je Platz 0..1: zwischen zwei Marken steigt sie an (nach dem Auftakt und dem Durchatmen von unten) */
export function bogenFor(phasen: readonly EveningPhase[]): number[] {
  const out: number[] = [];
  let i = 0;
  while (i < phasen.length) {
    const p = phasen[i]!;
    if (p !== "steigerung") {
      out.push(ZIEL[p]);
      i++;
      continue;
    }
    let ende = i;
    while (ende < phasen.length && phasen[ende] === "steigerung") ende++;
    const lang = ende - i;
    const naechste = phasen[ende];
    // vor dem Durchatmen klingt es aus, sonst geht es auf den nächsten Höhepunkt zu
    const [von, bis] = naechste === "durchatmen" ? [0.75, 0.35] : [phasen[i - 1] === "durchatmen" ? 0.25 : 0.45, 0.88];
    for (let k = 0; k < lang; k++) out.push(lang === 1 ? (von + bis) / 2 : von + ((bis - von) * k) / (lang - 1));
    i = ende;
  }
  return out;
}

type Kandidat = { song: KonzertSong; e: number; gemessen: boolean; artist: string; bpm: number | null; wuerfel: number };

const ersterKuenstler = (artist: string) => artist.split(",")[0]!.trim().toLowerCase();
/** Tempo-Abstand in Oktaven (halbes und doppeltes Tempo passen zusammen) 0..0,5 */
function tempoAbstand(a: number | null, b: number | null): number {
  if (!a || !b) return 0;
  const o = Math.abs(Math.log2(a / b)) % 1;
  return Math.min(o, 1 - o);
}

/** wie stark ein Künstler zweimal hintereinander (bzw. mit nur einem Song dazwischen) stört */
const GLEICHER_DANEBEN = 0.6;
const GLEICHER_FAST = 0.12;
const TEMPO_SPRUNG = 0.12;

const nachbarKosten = (l: readonly Kandidat[], i: number) => {
  const a = l[i];
  if (!a) return 0;
  const [b, c] = [l[i + 1], l[i + 2]];
  return (
    (b && b.artist === a.artist ? GLEICHER_DANEBEN : 0) +
    (c && c.artist === a.artist ? GLEICHER_FAST : 0) +
    (b ? TEMPO_SPRUNG * tempoAbstand(a.bpm, b.bpm) : 0)
  );
};

/** Plätze tauschen, solange es besser wird (höchstens ein paar Runden – 100 Songs bleiben im Millisekunden-Bereich) */
function feilen(list: Kandidat[], ziel: readonly number[]) {
  const platz = (i: number) => Math.abs(list[i]!.e - ziel[i]!);
  // nur die Stellen neu rechnen, an denen sich durch den Tausch etwas ändert
  const lokal = (i: number, j: number) => {
    let sum = platz(i) + platz(j);
    const stellen = new Set([i - 2, i - 1, i, j - 2, j - 1, j]);
    for (const k of stellen) if (k >= 0) sum += nachbarKosten(list, k);
    return sum;
  };
  for (let runde = 0; runde < 6; runde++) {
    let besser = false;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const vorher = lokal(i, j);
        [list[i], list[j]] = [list[j]!, list[i]!];
        if (lokal(i, j) < vorher - 1e-6) besser = true;
        else [list[i], list[j]] = [list[j]!, list[i]!];
      }
    if (!besser) return;
  }
}

/** Auswahl für eine kürzere Dauer: quer durch alle Energien, möglichst jeder Künstler einmal */
function auswahl(alle: Kandidat[], anzahl: number): Kandidat[] {
  if (anzahl >= alle.length) return alle;
  const sortiert = [...alle].sort((a, b) => a.e - b.e || a.wuerfel - b.wuerfel);
  const da = new Set<string>();
  return Array.from({ length: anzahl }, (_, k) => {
    const fach = sortiert.slice(Math.floor((k * alle.length) / anzahl), Math.floor(((k + 1) * alle.length) / anzahl));
    const best = fach.reduce((x, y) => (Number(da.has(x.artist)) + x.wuerfel <= Number(da.has(y.artist)) + y.wuerfel ? x : y));
    da.add(best.artist);
    return best;
  });
}

/**
 * Mehrere Playlists: von jeder gleich viele Songs, auch wenn eine zehnmal so lang ist – hat eine zu wenige, füllen die
 * anderen auf.
 */
export function anteile(groessen: readonly number[], anzahl: number): number[] {
  const out = groessen.map(() => 0);
  let rest = Math.min(
    anzahl,
    groessen.reduce((a, b) => a + b, 0),
  );
  while (rest > 0)
    for (let i = 0; i < groessen.length && rest > 0; i++)
      if (out[i]! < groessen[i]!) {
        out[i]!++;
        rest--;
      }
  return out;
}

function gerechteAuswahl(alle: Kandidat[], anzahl: number): Kandidat[] {
  const quellen = [...new Set(alle.map((k) => k.song.quelle))].map((q) => alle.filter((k) => k.song.quelle === q));
  if (quellen.length < 2 || anzahl >= alle.length) return auswahl(alle, anzahl);
  const zahl = anteile(
    quellen.map((l) => l.length),
    anzahl,
  );
  return quellen.flatMap((l, i) => auswahl(l, zahl[i]!));
}

const dauerOf = (s: PlaylistTrack) => s.durationMs || DAUER_UNBEKANNT;

/** unter dieser Energie ist ein Song kein Höhepunkt, darüber keine Atempause (Playlist nur mit Balladen bzw. Techno) */
const HOEHEPUNKT_AB = 0.35;
const RUHE_BIS = 0.6;

export function planeKonzert(
  songs: readonly KonzertSong[],
  { minuten = 0, seed }: { minuten?: number; seed: string },
): KonzertPlan {
  const zufall = rng(`konzert:${seed}`);
  // jeder Song einmal (Playlists enthalten oft Doppelte, mehrere zusammen erst recht)
  const gesehen = new Set<string>();
  const einmal = songs.filter((s) => {
    const key = `${s.title}|${ersterKuenstler(s.artist)}`.toLowerCase();
    if (gesehen.has(key) || (s.uri && gesehen.has(s.uri))) return false;
    gesehen.add(key);
    if (s.uri) gesehen.add(s.uri);
    return true;
  });
  const messungen = einmal.map(energieOf);
  const bekannt = messungen.filter((e): e is number => e !== null).sort((a, b) => a - b);
  const mitte = bekannt[Math.floor(bekannt.length / 2)] ?? 0.5;
  let list: Kandidat[] = einmal.map((song, i) => ({
    song,
    e: messungen[i] ?? mitte,
    gemessen: messungen[i] !== null,
    artist: ersterKuenstler(song.artist),
    bpm: song.bpm ? ohneDoppelzaehlung(song.bpm, song.klang ?? null) : null,
    wuerfel: zufall.next(),
  }));

  const mittlereDauer = list.reduce((s, k) => s + dauerOf(k.song), 0) / Math.max(1, list.length);
  const wunsch = minuten > 0 ? Math.round((minuten * 60_000) / mittlereDauer) : list.length;
  list = gerechteAuswahl(list, Math.min(KONZERT_MAX, Math.max(KONZERT_MIN, wunsch)));

  const n = list.length;
  const phasen = phasenFor(n);
  const bogen = bogenFor(phasen);
  // die Songs der Reihe nach: der k-leiseste kommt auf den k-leisesten Platz; der Würfel entscheidet nur bei fast
  // gleicher Energie – so bleibt der Bogen, aber jeder Abend läuft etwas anders
  const nachEnergie = [...list].sort((a, b) => a.e + 0.08 * a.wuerfel - (b.e + 0.08 * b.wuerfel));
  const plaetze = bogen.map((z, i) => ({ z, i })).sort((a, b) => a.z - b.z || a.i - b.i);
  const reihe = new Array<Kandidat>(n);
  const ziel = new Array<number>(n);
  plaetze.forEach(({ i }, k) => {
    reihe[i] = nachEnergie[k]!;
    ziel[i] = nachEnergie[k]!.e;
  });
  feilen(reihe, ziel);

  return {
    songs: reihe.map(({ song, e, gemessen }, i) => {
      const track: KonzertSong = { ...song };
      delete track.klang;
      delete track.bpm;
      let phase = phasen[i]!;
      if (phase === "hoehepunkt" && e < HOEHEPUNKT_AB) phase = "steigerung";
      if (phase === "durchatmen" && e > RUHE_BIS) phase = "steigerung";
      return { ...track, phase, energie: Math.round(e * 100) / 100, gemessen };
    }),
    dauerMs: reihe.reduce((s, k) => s + dauerOf(k.song), 0),
    gemessen: n ? Math.round((reihe.filter((k) => k.gemessen).length / n) * 100) / 100 : 0,
  };
}
