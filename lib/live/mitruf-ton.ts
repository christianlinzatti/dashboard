import { CROWD_VOLUME, crowdAusgang, playSurgeCheer, sounding, VOWELS, type Ausgang } from "./crowd-sound";
import type { Raumklang } from "./raumklang";
import type { Mitruf } from "@/lib/dance/typen";
import { planuhr } from "@/lib/dance/planuhr";
import { heyZeiten, tonZeiten } from "./mitruf";
import type { Ton } from "@/lib/show/ton";
import { spannung, trillern } from "./pfeife";

/**
 * Klang zu `mitruf.ts`: viele Stimmen, die grölen statt singen. Welche Töne der Song gerade spielt, weiß hier niemand – darum liegen die
 * Stimmen auf krummen Höhen, und die Hälfte des Klangs ist Hauch. So reibt sich kein Akkord mit der Musik, die Silben bleiben zu erkennen.
 */
type Klang = {
  stimmen: number;
  /** Tonhöhen (Hz) von … bis */
  hoehe: readonly [number, number];
  /** Anteil des Rauschens */
  hauch: number;
  laut: number;
  /** Anstieg jeder Silbe (s) */
  ansatz: number;
};
const KLANG: Record<"hey" | "ruf" | "chor" | "oho" | "reaktion", Klang> = {
  hey: { stimmen: 9, hoehe: [150, 330], hauch: 0.9, laut: 1.2, ansatz: 0.025 },
  ruf: { stimmen: 9, hoehe: [130, 300], hauch: 0.7, laut: 1.3, ansatz: 0.03 },
  // viele tiefe Kehlen
  oho: { stimmen: 16, hoehe: [72, 165], hauch: 0.3, laut: 1.4, ansatz: 0.07 },
  // nur ein paar Leute vorn
  reaktion: { stimmen: 5, hoehe: [140, 340], hauch: 0.8, laut: 0.6, ansatz: 0.03 },
  chor: { stimmen: 10, hoehe: [100, 240], hauch: 0.6, laut: 1.1, ansatz: 0.06 },
};
/** Güte der Vokalfilter */
const GUETE = 4;
/** die rechte Hälfte der Menge ist etwas später dran (s) */
const VERSATZ_S = 0.035;
/** so schnell verstummt sie, wenn die Musik anhält (Zeitkonstante, s) */
const STILL_S = 0.06;
const HEY_S = 0.24;

type Laut = {
  at: number;
  dur: number;
  vowel: keyof typeof VOWELS;
  /** Tonhöhe gegenüber der eigenen Stimmlage */ hoehe?: number;
};
/** „Ohoho“: jeder in seiner Lage, aber alle gehen zusammen hinauf und wieder hinunter – so hört man eine Melodie, ohne die Tonart zu kennen */
const OHO_HOEHE = [1, 1.12, 1.26, 1.12, 1, 0.89] as const;
/** lange Trillerpfeife zum Drop (s) */
const TRILLER = [{ at: 0.05, dur: 0.75 }];

function stimmen(laute: readonly Laut[], art: keyof typeof KLANG, volume: number, room?: Raumklang): Ausgang | undefined {
  const letzter = laute.at(-1);
  if (!letzter) return;
  const k = KLANG[art];
  const r = crowdAusgang(volume * k.laut, room);
  if (!r) return;
  const { a, master, t0, rauschen } = r;
  const ende = letzter.at + letzter.dur;
  sounding(ende, room);

  // links gleich, rechts einen Moment später
  const huelle = a.createGain();
  huelle.gain.value = 0;
  const spaeter = a.createDelay(0.1);
  spaeter.delayTime.value = VERSATZ_S;
  huelle.connect(spaeter);
  for (const [quelle, seite] of [
    [huelle, -0.6],
    [spaeter, 0.6],
  ] as const) {
    if (typeof a.createStereoPanner !== "function") {
      quelle.connect(master);
      continue;
    }
    const p = a.createStereoPanner();
    p.pan.value = seite;
    quelle.connect(p).connect(master);
  }
  const formanten = [0, 1].map((i) => {
    const f = a.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = GUETE;
    f.frequency.value = VOWELS[laute[0]!.vowel][i]!;
    f.connect(huelle);
    return f;
  });
  const [tief, hoch] = k.hoehe;
  const kehlen = Array.from({ length: k.stimmen }, () => {
    const o = a.createOscillator();
    o.type = "sawtooth";
    const f = tief * (hoch / tief) ** Math.random();
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.value = 1 / k.stimmen;
    o.connect(g);
    for (const x of formanten) g.connect(x);
    o.start(t0);
    o.stop(t0 + ende + 0.2);
    return { o, f };
  });
  const hauch = a.createBufferSource();
  hauch.buffer = rauschen;
  hauch.loop = true;
  const hg = a.createGain();
  hg.gain.value = k.hauch;
  hauch.connect(hg);
  for (const x of formanten) hg.connect(x);
  hauch.start(t0);
  hauch.stop(t0 + ende + 0.2);

  let steht = false;
  laute.forEach((l, i) => {
    const at = t0 + l.at;
    const bis = at + l.dur;
    formanten.forEach((x, n) => x.frequency.setTargetAtTime(VOWELS[l.vowel][n]!, at - 0.02, 0.025));
    // gerufen wird mit einem Schwung nach unten
    for (const { o, f: lage } of kehlen) {
      const f = lage * (l.hoehe ?? 1);
      o.frequency.setValueAtTime(f * (1.04 + 0.08 * Math.random()), at);
      o.frequency.linearRampToValueAtTime(f, bis);
    }
    // zwischen zwei Silben derselben Zeile bleibt etwas stehen, sonst klänge es abgehackt
    const naechster = laute[i + 1];
    const rest = naechster && naechster.at - (l.at + l.dur) < 0.08 ? 0.3 : 0;
    if (!steht) huelle.gain.setValueAtTime(0, at);
    steht = rest > 0;
    const ansatz = Math.min(k.ansatz, l.dur / 3);
    huelle.gain.linearRampToValueAtTime(1, at + ansatz);
    huelle.gain.setValueAtTime(1, Math.max(at + ansatz, bis - l.dur * 0.35));
    huelle.gain.linearRampToValueAtTime(rest, bis);
  });
  return r;
}

type Zeit = { at: number; dur: number };
const ohoho = (zeiten: readonly Zeit[], volume: number, room?: Raumklang) =>
  stimmen(
    zeiten.map((z, i) => ({ ...z, vowel: "o" as const, hoehe: OHO_HOEHE[i % OHO_HOEHE.length] })),
    "oho",
    volume,
    room,
  );

function pfeifen(zeiten: readonly Zeit[], volume: number, room?: Raumklang) {
  const r = crowdAusgang(volume, room);
  const letzter = zeiten.at(-1);
  if (!r || !letzter) return;
  sounding(letzter.at + letzter.dur, room);
  trillern(r, r.t0, zeiten);
  return r;
}

/** gehörtes Schlag-Raster (Songzeit) */
export type Raster = { schlagMs: number; ankerMs: number };

export type Lage = {
  /** Songzeit jetzt (ms) */
  positionMs: number;
  /** Verschiebung der Lyrics (ms) */
  offsetMs: number;
  /** ohne sicheres Tempo null – dann ruft niemand „Hey!“, daneben wäre schlimmer als nichts */
  raster: Raster | null;
  volume?: number;
  room?: Raumklang;
};

/** Folgt dem Songtext, nicht dem Schlag */
const ZUM_TEXT: ReadonlySet<Mitruf["art"]> = new Set(["ruf", "chor", "reaktion"]);

/** Beginn eines Einsatzes in Songzeit */
export const beginntMs = (m: Mitruf, offsetMs: number) => m.startMs + (ZUM_TEXT.has(m.art) ? offsetMs : 0);

/** Derselbe Einsatz, wo ihn die Bühne mit Mikrofon wirklich bringt: auf dem gehörten Schlag (lib/dance/planuhr.ts) */
export const aufDemSchlag = (m: Mitruf): Mitruf =>
  ZUM_TEXT.has(m.art)
    ? m
    : ({ ...m, startMs: planuhr.echt(m.startMs), ...("endMs" in m && { endMs: planuhr.echt(m.endMs) }) } as Mitruf);

/** läuft die Songzeit so viel anders als die Uhr, ist jemand im Song gesprungen (ms) */
const SPRUNG_MS = 1500;
type Stand = { positionMs: number; uhrMs: number };

/** Sprung im Song? Hängt nur das Bild, ist auf der Uhr genauso viel Zeit vergangen – dann singt die Menge weiter. */
export const istSprung = (vorher: Stand, jetzt: Stand) =>
  Math.abs(jetzt.positionMs - vorher.positionMs - (jetzt.uhrMs - vorher.uhrMs)) > SPRUNG_MS;

/** so weit vorher wird ein Einsatz eingeplant (ms) */
const VORLAUF_MS = 400;
/** so viel Zeile muss noch übrig sein, damit sich das Einsteigen lohnt (ms) */
const REST_MS = 500;

/**
 * Jetzt einplanen? Der Chor steigt auch verspätet ein: hängt das Bild gerade einen Moment, bliebe er sonst die ganze Zeile stumm. Alles
 * andere ist kurz oder gehört auf den Schlag – zu spät wäre dort schlimmer als gar nicht.
 */
export function istDran(m: Mitruf, positionMs: number, offsetMs: number): boolean {
  const inMs = beginntMs(m, offsetMs) - positionMs;
  if (inMs > VORLAUF_MS) return false;
  return inMs >= 0 || (m.art === "chor" && m.endMs + offsetMs - positionMs >= REST_MS);
}

/** Spielt einen Einsatz ab jetzt; was schon vorbei ist, fällt weg. Der Rückgabewert lässt sich mit `verstumme` abbrechen. */
export function spieleMitruf(m: Mitruf, l: Lage): Ausgang | undefined {
  const { volume = CROWD_VOLUME, room } = l;
  const inS = (ms: number) => (ms - l.positionMs) / 1000;
  if (m.art === "jubel") {
    const offsetS = Math.max(0, inS(m.startMs));
    const r = playSurgeCheer({ volume, room, offsetS });
    if (r && m.triller) trillern(r, r.t0 + offsetS, TRILLER);
    return r;
  }
  if (m.art === "spannung") {
    const r = crowdAusgang(volume, room);
    const ab = Math.max(0, inS(m.startMs));
    const dauer = inS(m.endMs) - ab;
    if (!r || dauer <= 0) return;
    sounding(ab + dauer, room);
    spannung(r, r.t0 + ab, dauer);
    return r;
  }
  if (m.art === "oho" || m.art === "pfeife") {
    const toene = l.raster ? tonZeiten(m, l.raster.schlagMs, l.raster.ankerMs) : [];
    const zeiten = toene.map((t) => ({ at: inS(t.ms), dur: t.durMs / 1000 }));
    if (!zeiten.length || zeiten[0]!.at < 0) return;
    return m.art === "oho" ? ohoho(zeiten, volume, room) : pfeifen(zeiten, volume, room);
  }
  if (m.art === "reaktion") {
    const laut = { at: Math.max(0, inS(m.startMs + l.offsetMs)), dur: (m.endMs - m.startMs) / 1000, vowel: m.vowel };
    return stimmen([laut], "reaktion", volume, room);
  }
  if (m.art === "hey") {
    if (!l.raster) return;
    const laute = heyZeiten(m, l.raster.schlagMs, l.raster.ankerMs).map((ms) => ({
      at: inS(ms),
      dur: Math.min(HEY_S, l.raster!.schlagMs / 1600),
      vowel: "e" as const,
    }));
    return stimmen(
      laute.filter((x) => x.at >= 0),
      "hey",
      volume,
      room,
    );
  }
  const laute = m.silben.map((s) => ({ at: inS(s.startMs + l.offsetMs), dur: Math.max(0.09, s.durMs / 1000), vowel: s.vowel }));
  return stimmen(
    laute.filter((x) => x.at >= 0),
    m.art,
    volume,
    room,
  );
}

/** Die Musik hält an oder springt: die Menge bricht sofort ab */
export function verstumme(r: Ausgang) {
  r.master.gain.setTargetAtTime(0, r.a.currentTime, STILL_S);
}

/** Probehören in den Einstellungen: was das Publikum dieser Musikrichtung während des Songs hören lässt */
export function probeMitruf(ton: Ton, room?: Raumklang): Ausgang[] {
  const volume = CROWD_VOLUME;
  const spiele = (m: Mitruf, schlagMs: number) =>
    spieleMitruf(m, { positionMs: 0, offsetMs: 0, raster: { schlagMs, ankerMs: 0 }, volume, room });
  const alle: Array<Ausgang | undefined> = [];
  if (ton === "techno") {
    const schlag = 60_000 / 130;
    const drop = 8 * schlag;
    alle.push(
      spiele({ art: "spannung", startMs: 0, endMs: drop }, schlag),
      spiele({ art: "jubel", startMs: drop, triller: true }, schlag),
      ...[2, 4].map((t) => spiele({ art: "pfeife", startMs: drop + 4 * t * schlag, endMs: drop + 4 * (t + 1) * schlag }, schlag)),
    );
  } else if (ton === "rap") {
    const schlag = 600;
    alle.push(spiele({ art: "hey", startMs: 0, endMs: 4 * schlag, jeden: 1 }, schlag));
    (["o", "e", "u"] as const).forEach((vowel, i) => {
      const startMs = 3000 + i * 1100;
      alle.push(spiele({ art: "reaktion", startMs, endMs: startMs + (vowel === "e" ? 240 : 480), vowel }, schlag));
    });
  } else {
    const schlag = 460;
    alle.push(...[0, 8].map((s) => spiele({ art: "oho", startMs: s * schlag, endMs: (s + 8) * schlag }, schlag)));
  }
  return alle.flatMap((r) => r ?? []);
}
