import { sprungTempo } from "@/lib/stage/menge-tempo";
import { planuhr } from "@/lib/dance/planuhr";
import { taktAnker, taktuhr } from "@/lib/dance/taktuhr";
import { lichtTempo } from "@/lib/stage/licht-tempo";
import { pultToene, type PultTon } from "./uebergabe";
import { tanzartText } from "@/lib/dance/tanzart";
import { einlageName } from "./bild-crew";
import { EIGENHEITEN, eigenheitAt, eigenheitenOf, type EigenMoment } from "@/lib/dance/eigenheiten";
import { garderobeText } from "@/lib/avatars/garderobe";
import { gruppentanzZeilen } from "@/lib/stage/gruppentaenze";
import { z } from "zod";
import { phraseIndexAt } from "@/lib/dance/zeit";
import type { Anschluss, Choreography } from "@/lib/dance/typen";
import type { Abgang } from "@/lib/show/auswahl";
import { geschmackFuer, neigungText } from "@/lib/show/geschmack";
import { TON_NAME, tonOf } from "@/lib/show/ton";
import { mitrufText } from "@/lib/live/mitruf";
import { raumText } from "@/lib/live/raumklang";
import { planZwischenrufe, zwischenrufAt } from "@/lib/show/zwischenrufe";
import { MOMENT_LABEL, planMomente } from "@/lib/show/momente";
import { eroeffnungsText } from "./eroeffnung";
import { albumAbend, programmStore, standAus, standText } from "@/lib/playlists/programm";
import { RICHTUNG_NAME } from "@/lib/playlists/richtung";
import { stilAus, stilText } from "@/lib/playlists/stil";
import { aufbauQuelle } from "@/lib/song-context/abschnitte";
import { djRemix } from "@/lib/song-context/remix";
import { richtungImTitel } from "@/lib/song-context/titel-richtung";
import type { Derived, Live, SongStatic } from "@/lib/song-context/schema";
import { bookletAt } from "./booklet";
import { bengaloAt, fahnenAt } from "./fankurve";
import { LASERFIGUR_NAME } from "@/lib/stage/laser-show";
import { WANDFIGUR_NAME } from "./hauswand-laser";
import { ZECHENFIGUR_NAME } from "./zechen-laser";
import { doubletimeAt } from "@/lib/stage/doubletime";
import { staubAt } from "./boxenwand";
import { stilleText } from "./stille";
import { raveAt, type RaveStand } from "./rave";
import { PIT_NAME } from "./pits";
import { songbildAt, songbildId } from "./songbild";
import type { LightFrame, ActiveCue, Cue } from "@/lib/stage/typen";
import { raumSignal } from "./raumlicht";
import type { ThemeId } from "@/lib/show/auswahl";

const KOMMT: Partial<Record<Anschluss, string>> = {
  mix: "kommt im Mix",
  cut: "kommt mit Cut",
  anzaehler: "wird eingezählt",
  drop: "kommt mit Drop",
};
const PULT: Record<PultTon["art"], string> = {
  anstieg: "Rauschen steigt an",
  wirbel: "Trommelwirbel",
  bremse: "Platte bremst",
  stoecke: "Stockschläge (nur bei sicherem Tempo)",
  scratch: "Scratch (nur bei sicherem Tempo)",
  zug: "Platte zurückgezogen",
};
const GEHT: Record<Abgang, string> = {
  mix: "geht im Mix weiter",
  cut: "endet mit Cut",
  anzaehler: "geht ohne Pause weiter",
  aufdrehen: "dreht auf zum Techno",
  wirbel: "Trommelwirbel zum Techno",
  bremse: "Platte bremst",
};

/**
 * Bühnendaten fürs Debug-Panel und /debug: Abschnitt, Kamera, Tempo, Lyrics, Licht, laufende und kommende Einsätze.
 * Director und Effekte legen je Bild nur einen Verweis ab (`buehnenBus`); gerechnet wird erst, wenn das Panel fragt.
 */
export type BuehnenStand = {
  /** Songzeit, mit der die Bühne gerade rechnet (im Nachspiel nicht die Wiedergabe) */
  t: number;
  thema: ThemeId;
  choreo: Choreography;
  cues: readonly Cue[];
  licht: LightFrame;
  /** Zurückhaltung bei unsicherem Schlag 0..1 */
  ruhe: number;
  /** Beschriftungen, die die Bühne für Tests am Canvas führt (`data-camera`, `data-zone`, …) */
  marken: Readonly<Record<string, string | undefined>>;
};

let stand: BuehnenStand | null = null;
let laufend: readonly ActiveCue[] = [];

export const buehnenBus = {
  melde(s: BuehnenStand) {
    stand = s;
  },
  effekte(aktiv: readonly ActiveCue[]) {
    laufend = aktiv;
  },
  /** Bühne abgebaut (kein Song, Lyrics-Ansicht): nichts Altes weiter anzeigen */
  weg() {
    stand = null;
    laufend = [];
  },
};

/** Takt-Uhr: wie weit dieser Teil neben dem Raster ab Songanfang liegt, wie weit der gehörte Schlag daneben und wie weit der Plan darum rückt */
function uhrText(c: Choreography, t: number): string {
  const a = taktAnker(c, t) / c.beatMs;
  const neben = Math.round((a - Math.round(a)) * c.beatMs);
  const gehoert = taktuhr.song === c.trackKey ? Math.round(taktuhr.versatzAb(t)) : 0;
  const ms = (x: number) => `${x > 0 ? "+" : "−"}${Math.abs(x)} ms`;
  const plan = planuhr.song === c.trackKey ? Math.round(planuhr.weg) : 0;
  return [
    neben ? `Teil ${ms(neben)} neben dem Songraster` : "",
    gehoert ? `gehörter Schlag ${ms(gehoert)}` : "",
    plan ? `Licht, Kamera und Rufe ${ms(plan)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Schlag aus dem Song-Gedächtnis (lib/song-memory/raster.ts): gilt er schon, und wie gut hat er getroffen? */
function gemerktText(g: Live["gemerkterSchlag"]): string {
  if (!g) return "";
  const stand = g.sicher ? "bestätigt" : "erst einmal gemessen, gilt noch nicht";
  return g.danebenMs === null ? stand : `${stand} · ${Math.abs(g.danebenMs)} ms neben dem gehörten`;
}

/** Woher die Bühne weiß, wo die Takte beginnen (lib/song-memory/einsen.ts) */
function einsText({ memory }: Pick<SongStatic, "memory">): string {
  const e = memory?.eins;
  if (!e) return "";
  return e.abMs === undefined ? `aus dem Song-Gedächtnis (${e.seen}× gehört)` : `gehört, gilt ab ${Math.round(e.abMs / 1000)} s`;
}

/** Form der Daten – zod, weil /debug auch zeigt, was ein Bildschirm mit älterem Stand geschickt hat */
export const buehneSchema = z.object({
  thema: z.string(),
  tMs: z.number(),
  dauerMs: z.number(),
  abschnitt: z.object({ art: z.string(), restMs: z.number() }).nullable(),
  /** Aufbau, nach dem die Bühne plant (gleiche Abschnitte hintereinander zusammengefasst) */
  aufbau: z.array(z.object({ art: z.string(), vonMs: z.number(), bisMs: z.number() })),
  kamera: z.string(),
  moment: z.string(),
  bereich: z.string(),
  bogen: z.string(),
  /** was gerade sonst noch läuft (Solo, Vorspann, DJ-Szene, gehörte Dynamik …) */
  besonderes: z.array(z.string()),
  publikum: z.string(),
  tempo: z.object({ bpm: z.number(), quelle: z.string(), ruhe: z.number() }),
  lyrics: z.object({ zeile: z.number(), zeilen: z.number(), quelle: z.string(), stufe: z.string() }).nullable(),
  aufbauQuelle: z.string(),
  licht: z.object({
    szene: z.string(),
    grund: z.string(),
    akzent: z.string(),
    helligkeit: z.number(),
    nebel: z.number(),
    strobo: z.number(),
    blinder: z.number(),
    blackout: z.number(),
    laser: z.boolean(),
  }),
  effekte: z.object({
    /** `nachklang`: ausgelöst wird nicht mehr, Funken oder Konfetti sind aber noch zu sehen */
    laufend: z.array(z.object({ art: z.string(), nachklang: z.boolean() })),
    geplant: z.array(z.object({ art: z.string(), ms: z.number() })),
  }),
  /** was als Nächstes kommt, nach Songzeit */
  kommt: z.array(z.object({ was: z.enum(["abschnitt", "effekt", "stelle"]), name: z.string(), ms: z.number() })),
});
export type Buehnendaten = z.infer<typeof buehneSchema>;

/** so viele kommende Ereignisse zeigt die Liste */
export const KOMMT_MAX = 6;

const albumBesonderes = () => {
  const s = programmStore.getState();
  const stand = albumAbend(s) ? standAus(s) : null;
  return stand ? standText(stand) || "läuft" : "";
};

const songbildText = (song: SongStatic, t: number) => {
  // ein Booklet-Foto geht vor
  const b = bookletAt(song, t) ? null : songbildAt(song, t);
  return b ? `${songbildId(b)}${b.refrain ? " (Refrain)" : ""}` : "";
};

const eigenText = (e: EigenMoment | null) => (e ? `${EIGENHEITEN[e.art]} (${e.id})` : "");

const raveText = (r: RaveStand | null) =>
  !r
    ? ""
    : r.decke > 0
      ? r.staebe
        ? "Lichtdecke kommt herunter"
        : `Laserdecke (${LASERFIGUR_NAME[r.figur]}, ${Math.round(100 * r.hoehe)} % hoch)`
      : r.laser > 0
        ? `Laser: ${LASERFIGUR_NAME[r.figur]}`
        : "Lichttunnel";

/** Laser der Bühnen, die im Refrain Figuren zeigen: Name im Panel und Figur */
const refrainLaser = ({ staging }: Choreography) => [
  ...(staging?.wandlaser ?? []).map((w) => ({ ...w, was: "Laser auf den Hauswänden", name: WANDFIGUR_NAME[w.figur] })),
  ...(staging?.zechenlaser ?? []).map((w) => ({ ...w, was: "Laser im Rauch", name: ZECHENFIGUR_NAME[w.figur] })),
];

/** wer hier auf seine eigene Art tanzt */
const tanzartenText = (c: Choreography) =>
  c.order.flatMap((id) => tanzartText(id) ?? []).length
    ? c.order.map((id) => `${id} ${tanzartText(id) ?? "wie aufgenommen"}`).join(", ")
    : "";

const rund = (x: number) => Math.round(x * 100) / 100;

/** Woher das Tempo stammt, nach dem getanzt wird */
export function tempoQuelle(
  song: Pick<SongStatic, "music" | "memory" | "status">,
  live: Pick<Live, "micActive" | "tempoLocked">,
) {
  if (live.micActive && live.tempoLocked) return "Mikrofon";
  const bpm = song.music.bpmHint;
  if (!bpm) return song.memory?.bpm ? "Song-Gedächtnis, einmal gemessen" : "geschätzt";
  if (song.memory?.bpm === bpm || song.memory?.dreier?.bpm === bpm) return "Song-Gedächtnis";
  return song.status.tempo?.state === "ok" ? (song.status.tempo.provider ?? "Quelle") : "Songdaten";
}

function aufbauAus(c: Choreography): Buehnendaten["aufbau"] {
  const out: Buehnendaten["aufbau"] = [];
  for (const p of c.phrases) {
    const last = out.at(-1);
    if (last?.art === p.section) last.bisMs = p.endMs;
    else out.push({ art: p.section, vonMs: p.startMs, bisMs: p.endMs });
  }
  return out;
}

export function buehneAus(
  s: BuehnenStand,
  aktiv: readonly ActiveCue[],
  { song, live, derived }: { song: SongStatic; live: Live; derived: Derived },
): Buehnendaten {
  const { choreo: c, t, licht: l, marken: m } = s;
  const aufbau = aufbauAus(c);
  const phrase = c.phrases[phraseIndexAt(c, t)];
  const raum = raumSignal(l);
  const jetzt = aufbau.findLast((a) => a.vonMs <= t);
  const ton = tonOf(song);
  const pult = pultToene(c).find((p) => t >= p.startMs && t < p.endMs);
  const besonderes = (
    [
      ["Tonfall", ton ? TON_NAME[ton] : ""],
      ["Zwischenruf", zwischenrufAt(planZwischenrufe(c, ton), t)?.text ?? ""],
      ["Menge springt", sprungTempo(c) < 1 ? "auf jeden zweiten Schlag (schneller Song)" : ""],
      ["Takt-Uhr", uhrText(c, t)],
      ["Gemerkter Schlag", gemerktText(live.gemerkterSchlag)],
      ["Eins im Takt", einsText(song)],
      ["Lichttempo", lichtTempo(c) < 1 ? "halb (schneller Song)" : ""],
      ["Doubletime", doubletimeAt(c, t) > 0 ? "alle hören zu" : ""],
      ["Stimmen der Menge", mitrufText(c.mitrufe ?? [], t)],
      ["DJ-Geräusch", pult ? PULT[pult.art] : ""],
      ["Raumklang", raumText(s.thema)],
      ["Vorspann", m.vorspann],
      ["Eröffnung", c.staging?.eroeffnung && t < c.staging.eroeffnung.endMs ? eroeffnungsText(c.staging.eroeffnung) : ""],
      ["Finale des Abends", c.staging?.finale ? `ab ${Math.round(c.staging.finale.startMs / 1000)} s` : ""],
      ["Halbzeit", c.staging?.halbzeit ? `ab ${Math.round(c.staging.halbzeit.startMs / 1000)} s` : ""],
      ["DJ-Szene", m.szene],
      ["Richtung laut Titel", richtungImTitel(song.track.title)?.join(", ") ?? ""],
      ["Band", djRemix(song) ? "DJ (Remix)" : ""],
      ["Solo", m.solo],
      ["Laufsteg", m.runway],
      ["Signature", m.signature],
      ["Drohnen", m.drones],
      ["Gehört", m.dynamik],
      ["Gäste", m.gaeste],
      ["Umbaupause", m.umbau],
      ["Eigenheit", eigenText(eigenheitAt(c, t))],
      [
        "Tanzstil",
        c.stil
          ? { walzer: `Walzer (3/4${song.memory?.dreier ? ", gehört" : ""})`, tango: "Tango", flamenco: "Flamenco" }[c.stil]
          : "",
      ],
      ["Tanzart", tanzartenText(c)],
      ["Kostüme", garderobeText(song)],
      ...gruppentanzZeilen(c, t),
      ["Fahnen", c.fankurve ? `${Math.round(100 * fahnenAt(c, t))} %` : ""],
      ["Bengalos", bengaloAt(c, t) > 0 ? "brennen" : ""],
      ["Techno", raveText(raveAt(c, t))],
      ["Stille vor dem Kick", stilleText(c, t)],
      ["Boxenwand", c.boxenwand ? (staubAt(c, t) > 0.05 ? "steht, Staub rieselt" : "steht") : ""],
      ...refrainLaser(c).flatMap((w) => (t >= w.startMs && t < w.endMs ? [[w.was, w.name] as const] : [])),
      [
        "Übergabe",
        [c.anschluss ? (KOMMT[c.anschluss] ?? "") : "", c.uebergabe?.raus ? GEHT[c.uebergabe.raus] : ""]
          .filter(Boolean)
          .join(", "),
      ],
      ["Ruhelicht", m.ruhelicht],
      ["Vorgriff auf den nächsten Song", m.vorgriff ? "läuft" : ""],
      ["Im Original von", m.original],
      // ohne Motto: /debug speichert diese Daten, und dort können Namen stehen
      ["Playlist", stilText(stilAus(programmStore.getState()), { motto: false })],
      [
        "Musikrichtung",
        programmStore
          .getState()
          .programm?.richtungen?.map((r) => RICHTUNG_NAME[r])
          .join(", "),
      ],
      ["Geschmack", neigungText(geschmackFuer(song.trackKey))],
      ["Albumabend", albumBesonderes()],
      ["Booklet", bookletAt(song, t) ? "Foto" : ""],
      ["Wandbild", songbildText(song, t)],
      ["Publikum zum Bild", m.crowdBild],
      ["Crew zum Bild", einlageName(m.crewBild)],
      ["Licht zum Bild", m.bildLicht],
      ["Tiefenschärfe", m.schaerfe === "vorn" ? "Vordergrund" : m.schaerfe ? "Hintergrund" : ""],
    ] as const
  ).flatMap(([name, wert]) => (wert && wert !== "0" ? [`${name}: ${wert}`] : []));
  // Laufende Einsätze: je Art einmal, „zündet“ schlägt „klingt nach“
  const arten = new Map<string, boolean>();
  for (const q of aktiv) arten.set(q.kind, (arten.get(q.kind) ?? true) && q.ageMs >= q.durationMs);
  const kommt: Buehnendaten["kommt"] = [
    ...aufbau.map((a) => ({ was: "abschnitt" as const, name: a.art, ms: a.vonMs })),
    ...s.cues.map((q) => ({ was: "effekt" as const, name: q.kind as string, ms: q.startMs })),
    ...c.climaxes.map((k) => ({ was: "stelle" as const, name: k.finale ? "Finale" : "Höhepunkt", ms: k.atMs })),
    ...(c.knownDrops ?? []).map((ms) => ({ was: "stelle" as const, name: "Drop", ms })),
    ...(c.knownPauses ?? []).map((p) => ({ was: "stelle" as const, name: "Break", ms: p.startMs })),
    ...eigenheitenOf(c).map((e) => ({ was: "stelle" as const, name: eigenText(e), ms: e.startMs })),
    // steht nicht unter den Momenten des Abends: die gibt es in jedem Rap- und Rocksong
    ...(c.pits ?? []).map((k) => ({ was: "stelle" as const, name: PIT_NAME[k.art], ms: k.startMs })),
    ...(c.doubletime ?? []).map((d) => ({ was: "stelle" as const, name: "Doubletime", ms: d.startMs })),
    ...(c.geldregen ? [{ was: "stelle" as const, name: "Geldregen", ms: c.geldregen.startMs }] : []),
    ...(c.fankurve?.bengalo ? [{ was: "stelle" as const, name: "Bengalos", ms: c.fankurve.bengalo.startMs }] : []),
    ...(c.rave ?? []).flatMap((r) => [
      ...(r.startMs < r.dropMs ? [{ was: "stelle" as const, name: r.staebe ? "Lichtdecke" : "Laserdecke", ms: r.startMs }] : []),
      { was: "stelle" as const, name: "Lichttunnel", ms: r.dropMs },
      { was: "stelle" as const, name: `Laser: ${LASERFIGUR_NAME[r.figur]}`, ms: (r.dropMs + r.endMs) / 2 },
    ]),
    ...refrainLaser(c).map((w) => ({ was: "stelle" as const, name: `${w.was}: ${w.name}`, ms: w.startMs })),
    ...planMomente(c).map((x) => ({ was: "stelle" as const, name: MOMENT_LABEL[x.art], ms: x.ms })),
  ]
    .filter((x) => x.ms > t)
    .sort((a, b) => a.ms - b.ms)
    // je Effekt nur der nächste Einsatz (im Refrain zünden Flammen alle zwei Sekunden), sonst nur Doppeltes weg
    .filter((x, i, all) => !all.slice(0, i).some((y) => y.name === x.name && (x.was === "effekt" || y.ms === x.ms)))
    .slice(0, KOMMT_MAX);
  const ly = song.lyrics;
  return {
    thema: s.thema,
    tMs: Math.round(t),
    dauerMs: c.durationMs,
    abschnitt: jetzt ? { art: jetzt.art, restMs: Math.max(0, Math.round(jetzt.bisMs - t)) } : null,
    aufbau,
    kamera: m.camera ?? "",
    moment: phrase?.moment ?? "",
    bereich: m.zone ?? "",
    bogen: l.arc.step,
    besonderes,
    publikum: m.crowd ?? "",
    tempo: { bpm: Math.round(c.bpm), quelle: tempoQuelle(song, live), ruhe: rund(s.ruhe) },
    lyrics: ly ? { zeile: derived.lineIdx + 1, zeilen: ly.lines.length, quelle: ly.provider, stufe: ly.quality } : null,
    aufbauQuelle: aufbauQuelle(song),
    licht: {
      szene: l.scene,
      grund: raum.base,
      akzent: raum.accent,
      helligkeit: rund(raum.brightness),
      nebel: rund(l.fog),
      strobo: rund(l.strobe),
      blinder: rund(l.blinders),
      blackout: rund(l.blackout),
      laser: l.lasers.on,
    },
    effekte: {
      laufend: [...arten].map(([art, nachklang]) => ({ art, nachklang })),
      geplant: s.cues.map((q) => ({ art: q.kind, ms: q.startMs })),
    },
    kommt,
  };
}

/** Stand von jetzt; null ohne Bühne, ohne Song oder solange noch der vorige Song auf der Bühne steht */
export function buehneJetzt(ctx: { song: SongStatic | null; live: Live; derived: Derived }): Buehnendaten | null {
  if (!stand || !ctx.song || stand.choreo.trackKey !== ctx.song.trackKey) return null;
  return buehneAus(stand, laufend, { ...ctx, song: ctx.song });
}
