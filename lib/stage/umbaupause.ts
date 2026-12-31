import type { Layer } from "@/lib/dance/evaluate";
import type { Cam } from "@/lib/dance/typen";
import { PUBLIKUM_CAM } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { rng } from "@/lib/dance/rng";
import { PAUSE_AB_MS } from "@/lib/show/pause";
import type { LightFrame, CrowdFrame } from "@/lib/stage/typen";
import { HOUSE_COLOR } from "./vorspann";

/**
 * Umbaupause (KONZEPT Stufe 22): Ist die Musik angehalten, stand die Bühne bisher still wie ein Foto. Jetzt läuft dort
 * weiter Leben: die Crew setzt ab, trinkt einen Schluck, plaudert, lacht, winkt und dehnt sich, das Saallicht geht an,
 * die Lampen werden probiert, die Menge wiegt sich, macht eine La-Ola und klatscht nach einer Weile ungeduldig, und die
 * Kamera wandert langsam um die Bühne. Kommt die Musik zurück, ist in einer knappen Sekunde alles wieder an seinem Platz.
 *
 * Alles zustandslos aus der Dauer der Pause (`ms`) und dem Song: gleiche Zeit → gleiches Bild (`?pause=<ms>`).
 */

/** so lange dauert ein Abschnitt (eine Tätigkeit je Figur) */
export const TAT_MS = 12_000;
/** Wechsel zwischen zwei Tätigkeiten */
const BLENDE_MS = 800;
/** höchstens so weit dreht sich, wer mit dem Nachbarn redet (Rad) – das Gesicht bleibt zu sehen */
const REDE_DREHUNG = 1;

type Tat = "ruhen" | "hoeren" | "schauen" | "dehnen" | "winken" | "trinken" | "reden" | "lachen";

/** Clip je Tätigkeit; mit `dauerS` läuft er einmal, danach steht die Figur wieder ruhig */
const CLIPS: Record<Tat, { clip: string; dauerS?: number }> = {
  ruhen: { clip: "Mixamo_Idle_2" },
  hoeren: { clip: "Mixamo_StandingIdle03" },
  schauen: { clip: "Mixamo_Looking", dauerS: 8.6 },
  dehnen: { clip: "Mixamo_ArmStretching", dauerS: 8.6 },
  winken: { clip: "Mixamo_WavingGesture", dauerS: 5.7 },
  trinken: { clip: "Mixamo_Idle_2" },
  reden: { clip: "Mixamo_Talking" },
  lachen: { clip: "Mixamo_Laughing", dauerS: 8.6 },
};
/** Diese Clips braucht die Pause (sie laden erst, wenn jemand auf Pause drückt) */
export const UMBAU_CLIPS = [...new Set(Object.values(CLIPS).map((c) => c.clip))];

const CREW_ALLEIN: readonly Tat[] = ["trinken", "winken", "schauen", "dehnen", "ruhen"];
const BAND_ALLEIN: readonly Tat[] = ["ruhen", "trinken", "schauen", "lachen", "ruhen", "winken"];

export type Aufgabe = { tat: Tat; mit?: string };

/**
 * Wer tut was im Abschnitt `nr`? Zwei Nachbarn unterhalten sich über zwei Abschnitte (erst erzählt der eine, dann der
 * andere – und der Zuhörer lacht), die übrigen sind für sich. Ganz am Anfang trinkt der Lead einen Schluck.
 */
export function aufgabenAt(
  trackKey: string,
  nr: number,
  crew: readonly string[],
  xOf: (id: string) => number,
): Record<string, Aufgabe> {
  const out: Record<string, Aufgabe> = {};
  crew.forEach((id, i) => {
    out[id] = { tat: CREW_ALLEIN[(nr + 2 * i) % CREW_ALLEIN.length]! };
  });
  const runde = Math.floor(nr / 2);
  // zu zweit wechseln sich Gespräch und eigene Dinge ab, ab drei redet immer jemand (zuerst ohne den Lead: der trinkt)
  const reihe = crew.filter((id, i) => runde > 0 || i > 0).sort((a, b) => xOf(a) - xOf(b));
  if (reihe.length < 2 || (crew.length === 2 && runde % 2 === 0)) return out;
  const wahl = Math.min(reihe.length - 2, Math.floor(rng(`${trackKey}:umbau:${runde}`).next() * (reihe.length - 1)));
  const [a, b] = [reihe[wahl]!, reihe[wahl + 1]!];
  const [redet, hoert] = nr % 2 === 0 ? [a, b] : [b, a];
  out[redet] = { tat: "reden", mit: hoert };
  out[hoert] = { tat: nr % 2 === 0 ? "hoeren" : "lachen", mit: redet };
  return out;
}

export const bandAufgabe = (index: number, nr: number): Aufgabe => ({ tat: BAND_ALLEIN[(nr + 2 * index) % BAND_ALLEIN.length]! });

const ramp = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

/** Schluck aus der Flasche über einen Abschnitt: Hand vor den Bauch, zweimal an den Mund, wieder weg (je 0..1) */
export function schluckAt(ms: number): { hand: number; mund: number } {
  const hand = ramp((ms - 300) / 900) * (1 - ramp((ms - 10_400) / 900));
  const zug = (von: number, bis: number) => ramp((ms - von) / 800) * (1 - ramp((ms - bis) / 700));
  return { hand, mund: Math.max(zug(1700, 4300), zug(7000, 9000)) };
}

type UmbauFigur = {
  tat: Tat;
  layers: Layer[];
  /** Drehung zum Gesprächspartner (Rad, auf die Blickrichtung) */
  dreh: number;
  schluck: { hand: number; mund: number };
};

const KEIN_SCHLUCK = { hand: 0, mund: 0 };

/** der wievielte Abschnitt läuft (−1: die ersten Sekunden, alle setzen nur ab) */
export const abschnittNr = (ms: number) => (ms < PAUSE_AB_MS ? -1 : Math.floor((ms - PAUSE_AB_MS) / TAT_MS));

/**
 * Haltung einer Figur nach `ms` Pause mit ihrer Aufgabe im laufenden Abschnitt. `hat`: ist der Clip schon geladen?
 * (sonst ruht sie im eingebauten)
 */
export function umbauFigur(
  ms: number,
  aufgabe: Aufgabe,
  hier: Vec2 | undefined,
  positionOf: (id: string) => Vec2 | undefined,
  hat: (clip: string) => boolean,
): UmbauFigur {
  const ruhig = (clip: string, zeitMs: number, weight: number): Layer =>
    hat(clip) ? { clip, time: zeitMs / 1000, weight } : { clip: IDLE_CLIP, time: ms / 1000, weight };
  const ruhe = CLIPS.ruhen.clip;
  const nr = abschnittNr(ms);
  if (nr < 0) return { tat: "ruhen", layers: [ruhig(ruhe, ms, 1)], dreh: 0, schluck: KEIN_SCHLUCK };
  const drin = ms - PAUSE_AB_MS - nr * TAT_MS;
  const { tat, mit } = aufgabe;
  const c = CLIPS[tat];
  // Tätigkeit blendet aus der Ruhe ein und wieder dorthin zurück – so passt jeder Abschnitt an jeden
  const bis = Math.min(TAT_MS, c.dauerS ? c.dauerS * 1000 : TAT_MS);
  const w = c.clip === ruhe ? 0 : ramp(drin / BLENDE_MS) * (1 - ramp((drin - bis + BLENDE_MS) / BLENDE_MS));
  const layers = verbunden([ruhig(ruhe, ms, 1 - w), ...(w > 0 ? [ruhig(c.clip, drin, w)] : [])]);
  const dort = mit ? positionOf(mit) : undefined;
  let dreh = 0;
  if (dort && hier) {
    const ziel = Math.atan2(dort[0] - hier[0], dort[1] - hier[1]);
    dreh = Math.max(-REDE_DREHUNG, Math.min(REDE_DREHUNG, ziel)) * ramp(drin / 1200) * (1 - ramp((drin - TAT_MS + 1200) / 1200));
  }
  return { tat, layers, dreh, schluck: tat === "trinken" ? schluckAt(drin) : KEIN_SCHLUCK };
}

/** Ebenen mit demselben Clip zusammenfassen (zwei Ebenen eines Clips setzten einander außer Kraft) */
function verbunden(layers: Layer[]): Layer[] {
  const out: Layer[] = [];
  for (const l of layers) {
    if (l.weight <= 0) continue;
    const same = out.find((o) => o.clip === l.clip && !!o.mirror === !!l.mirror);
    if (same) same.weight += l.weight;
    else out.push({ ...l });
  }
  return out;
}

/** Tanz und Pause überblenden: `w` 0 = Tanz, 1 = Pause */
export const tanzUndPause = (tanz: Layer[], pause: Layer[], w: number): Layer[] =>
  verbunden([...tanz.map((l) => ({ ...l, weight: l.weight * (1 - w) })), ...pause.map((l) => ({ ...l, weight: l.weight * w }))]);

/** Stand der Pause für die Bühne; `ruhe` = wie weit die Figuren aus dem Tanz sind, `w` = Saallicht, Kamera, Menge */
export type Umbau = { ms: number; ruhe: number; w: number };

/** so schnell setzen die Figuren ab bzw. stehen wieder im Tanz, so schnell gehen Saallicht und Kamera mit (s) */
const RUHE_S = 0.9;
const AN_S = 3;
const AUS_S = 0.9;

/** Ein Bild weiter: `seitMs` = Dauer der Pause (null: Musik läuft), `fest` = eingefroren zum Ansehen (?pause=<ms>) */
export function umbauNach(prev: Umbau | null, seitMs: number | null, dtS: number, fest = false): Umbau | null {
  if (seitMs !== null) {
    if (fest) return { ms: seitMs, ruhe: 1, w: seitMs >= PAUSE_AB_MS ? 1 : 0 };
    const w = prev?.w ?? 0;
    return {
      ms: seitMs,
      ruhe: Math.min(1, (prev?.ruhe ?? 0) + dtS / RUHE_S),
      w: seitMs >= PAUSE_AB_MS ? Math.min(1, w + dtS / AN_S) : w,
    };
  }
  if (!prev) return null;
  const ruhe = Math.max(0, prev.ruhe - dtS / RUHE_S);
  const w = Math.max(0, prev.w - dtS / AUS_S);
  return ruhe <= 0 && w <= 0 ? null : { ms: prev.ms + dtS * 1000, ruhe, w };
}

/** eine La-Ola alle 50 s, nach gut einer Minute klatscht die Menge zwischendurch ungeduldig */
export function umbauMenge(ms: number, frame: CrowdFrame): CrowdFrame {
  const s = Math.max(0, ms - PAUSE_AB_MS) / 1000;
  const im = (periode: number, von: number, laenge: number) => {
    const x = s - von;
    if (x < 0) return 0;
    const p = x % periode;
    return ramp(p) * (1 - ramp(p - laenge));
  };
  return {
    ...frame,
    sway: 0.45,
    phones: 0.1,
    wave: im(50, 18, 9),
    clap: 0.55 * im(50, 62, 10),
    hands: 0,
    jump: 0,
  };
}

/** Lichtprobe: alle paar Sekunden gehen zwei Lampen kurz auf (0..1 je Lampe) */
export function probeAt(ms: number, i: number, n: number): number {
  const s = Math.max(0, ms - PAUSE_AB_MS) / 1000;
  const paar = Math.floor(s / 3.5) % Math.max(1, Math.ceil(n / 2));
  const dran = Math.min(i, n - 1 - i) === paar;
  const p = s % 3.5;
  return dran ? ramp(p / 0.5) * (1 - ramp((p - 2.6) / 0.8)) : 0;
}

/** Saallicht an, Show-Licht aus, die Lampen werden der Reihe nach probiert */
export function umbauLicht(lf: LightFrame, u: Umbau | null): LightFrame {
  if (!u || u.w <= 0) return lf;
  const w = u.w;
  const mix = (a: number, b: number) => a + (b - a) * w;
  const n = lf.heads.length;
  return {
    ...lf,
    house: Math.max(lf.house ?? 0, 0.8 * w),
    arbeitslicht: w,
    heads: lf.heads.map((h, i) => ({ ...h, intensity: mix(h.intensity, 0.45 * probeAt(u.ms, i, n)) })),
    lasers: w > 0.5 ? { ...lf.lasers, on: false, intensity: 0, figure: null, title: null } : lf.lasers,
    strobe: lf.strobe * (1 - w),
    blinders: lf.blinders * (1 - w),
    blackout: lf.blackout * (1 - w),
    countdown: w > 0.5 ? null : lf.countdown,
    wall: { ...lf.wall, level: mix(lf.wall.level, 0.45) },
    fog: lf.fog * (1 - 0.5 * w),
    signal: w > 0.5 ? { base: HOUSE_COLOR, accent: HOUSE_COLOR, brightness: 0.35, pulse: 0, chase: -1 } : lf.signal,
  };
}

/** so lange steht eine Einstellung der wandernden Kamera */
export const UMBAU_SCHNITT_MS = 13_000;
type Einstellung = "weit" | "gespraech" | "menge" | "lead" | "seite";
const FOLGE: readonly Einstellung[] = ["weit", "gespraech", "lead", "menge", "seite"];

/** Kamera in der Pause: ruhige Fahrten, je Einstellung eine; zwischen ihnen wird geschnitten */
export function umbauKamera(
  ms: number,
  lead: Vec2 | undefined,
  paar: readonly [Vec2, Vec2] | null,
): { cam: Cam; art: Einstellung } {
  const s = Math.max(0, ms - PAUSE_AB_MS);
  const nr = Math.floor(s / UMBAU_SCHNITT_MS);
  const u = (s - nr * UMBAU_SCHNITT_MS) / UMBAU_SCHNITT_MS;
  let art = FOLGE[nr % FOLGE.length]!;
  if (art === "gespraech" && !paar) art = "lead";
  // jede zweite Runde fährt sie andersherum
  const x = (Math.floor(nr / FOLGE.length) % 2 === 0 ? 1 : -1) * (2 * u - 1);
  switch (art) {
    case "weit":
      return { art, cam: { pos: [2.2 * x, 2.1, 8.6], target: [0, 1, -0.4], fov: 32 } };
    case "gespraech": {
      const [a, b] = paar!;
      const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      // so weit weg, dass beide links neben der Setlist Platz haben – auch wenn einer am anderen Ende der Bühne steht
      const weg = 1.8 + 1.7 * Math.hypot(a[0] - b[0], a[1] - b[1]);
      return { art, cam: { pos: [mx * 0.7 + 0.5 * x, 1.5, mz + Math.max(3.6, weg)], target: [mx, 1.05, mz], fov: 34 } };
    }
    case "lead": {
      const [lx, lz] = lead ?? [0, 0];
      return { art, cam: { pos: [lx + 0.9 + 0.5 * x, 1.35, lz + 3.1], target: [lx, 1.15, lz], fov: 34 } };
    }
    case "menge":
      return {
        art,
        cam: {
          ...PUBLIKUM_CAM,
          pos: [PUBLIKUM_CAM.pos[0] - 0.8 * x, PUBLIKUM_CAM.pos[1], PUBLIKUM_CAM.pos[2]],
          target: [PUBLIKUM_CAM.target[0] + 1.2 * x, PUBLIKUM_CAM.target[1], PUBLIKUM_CAM.target[2]],
        },
      };
    case "seite":
      return { art, cam: { pos: [-4.4, 1.5 + 0.3 * u, 5.2 + 0.6 * x], target: [0.4, 0.95, -0.6], fov: 36 } };
  }
}

/** so weit rückt die Bühne in der Pause nach links (Anteil der halben Bildbreite): rechts hängt die Setlist */
const PLATZ_FUER_SETLIST = 0.32;

/** Kamera ein Stück nach rechts versetzen, damit die Setlist niemanden verdeckt (hochkant steht sie über der Bühne) */
export function nebenSetlist(cam: Cam, aspect: number): Cam {
  if (aspect < 1.2) return cam;
  const [dx, dy, dz] = [cam.target[0] - cam.pos[0], cam.target[1] - cam.pos[1], cam.target[2] - cam.pos[2]];
  const flach = Math.hypot(dx, dz) || 1;
  const weit = PLATZ_FUER_SETLIST * Math.hypot(flach, dy) * Math.tan((cam.fov * Math.PI) / 360) * aspect;
  const [rx, rz] = [(-dz / flach) * weit, (dx / flach) * weit];
  return {
    ...cam,
    pos: [cam.pos[0] + rx, cam.pos[1], cam.pos[2] + rz],
    target: [cam.target[0] + rx, cam.target[1], cam.target[2] + rz],
  };
}

/** Zwei Kameras überblenden (Wechsel in die Pause und zurück) */
export function kameraMix(a: Cam, b: Cam, w: number): Cam {
  if (w <= 0) return a;
  if (w >= 1) return b;
  const k = ramp(w);
  const m = (p: readonly [number, number, number], q: readonly [number, number, number]): [number, number, number] => [
    p[0] + (q[0] - p[0]) * k,
    p[1] + (q[1] - p[1]) * k,
    p[2] + (q[2] - p[2]) * k,
  ];
  return { pos: m(a.pos, b.pos), target: m(a.target, b.target), fov: a.fov + (b.fov - a.fov) * k };
}
