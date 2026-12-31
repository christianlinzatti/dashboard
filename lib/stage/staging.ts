import { gruppentanzOf } from "@/lib/stage/gruppentaenze";
import { easeInOut, type Vec2 } from "@/lib/dance/formations";
import type { EveningPhase } from "@/lib/show/evening";
import { SLOWMO_BARS } from "./climax";
import { showTime } from "./vorspann";
import { OUTDOOR_SKIES, type DayPhase } from "./daylight";
import { blocksOf } from "./show-arc";
import { akustikFor, planAkustik } from "./akustik";
import { anstiege } from "./dj-modus";
import { planWandlaser } from "@/lib/stage/hauswand-laser";
import { planZechenlaser } from "@/lib/stage/zechen-laser";
import { eroeffnungsSignature, planEroeffnung } from "./eroeffnung";
import { finaleSignature, planAbendfinale, vorDemFinale } from "./abendfinale";
import { halbzeitSignature, planHalbzeit } from "./halbzeit";
import { planSignatures, type BusyWindow } from "./signature";
import type { Theme } from "./themes";
import type { ThemeId } from "@/lib/show/auswahl";
import type { Signature, Choreography, RunwayPlan, Lift, BuildUp, DroneShow, Staging } from "@/lib/dance/typen";

/**
 * Bühnenbau und große Auftritte (zustandslos aus Songzeit und Plan – gleiche Songzeit, gleiches Bild):
 *
 * - Laufsteg mit B-Bühne mitten im Publikum (Club, Festival, Stadion, Lagerhalle): im letzten Refrain geht der Lead
 *   während des Kameraflugs hinaus, singt draußen mit der Menge und kehrt vor dem Refrainende zurück
 * - Hubpodest: zum ersten Song des Abends fährt der Lead aus dem Boden hoch, am Ende der Zugabe versinkt er wieder
 * - Spannungsaufbau: vier Takte vor einem großen Einsatz (Countdown) bzw. einem bekannten Drop zieht sich alles
 *   zusammen – Licht, Kamera, Publikum
 * - Drohnen-Show: auf Freiluftbühnen bei Dunkelheit im Outro (Herz, dann das Refrain-Wort)
 */

/** Maße: Laufsteg von der Bühnenkante bis zur runden B-Bühne */
export const RUNWAY_FROM_Z = 4.2;
export const B_STAGE_Z = 6.6;
export const B_STAGE_R = 0.9;
export const RUNWAY_HALF_W = 0.7;
/** Wegpunkt auf der Bühne: erst zur Mitte, dann geradeaus auf den Steg */
const RUNWAY_ENTRY: Vec2 = [0, 3.4];

/**
 * Mischpult-Turm (FOH) hinter der Menge (components/stage/Hinterland.tsx, nur auf Bühnen mit Laufsteg): Mitte, halbe
 * Breite und Tiefe des Dachs und Höhe der Dachoberkante. Kamerafahrten führen darüber hinweg, nie hindurch.
 */
export const FOH = { x: 0, z: 14.2, halfX: 1.65, halfZ: 1.35, roofY: 3.45, top: 3.51 } as const;
/** so hoch über dem Dach bleibt die Kamera … */
const FOH_CLEARANCE = 0.9;
/** … und so weit um den Turm herum wird sie weich angehoben */
const FOH_MARGIN = 1.5;

/**
 * Kameraposition, die nicht durch den Mischpult-Turm fährt: in seiner Nähe (weicher Rand) wird sie bis über das Dach
 * angehoben. Stetig – keine Sprünge in Fahrten –, weit weg unverändert.
 */
export function clearOfFoh(pos: readonly [number, number, number]): [number, number, number] {
  const [x, y, z] = pos;
  const dx = Math.max(0, Math.abs(x - FOH.x) - FOH.halfX);
  const dz = Math.max(0, Math.abs(z - FOH.z) - FOH.halfZ);
  const d = Math.hypot(dx, dz);
  const floor = FOH.top + FOH_CLEARANCE;
  if (d >= FOH_MARGIN || y >= floor) return [x, y, z];
  const u = 1 - d / FOH_MARGIN;
  const k = u * u * (3 - 2 * u);
  return [x, y + (floor - y) * k, z];
}

/** Bühnen mit Laufsteg (große Hallen und Open Airs) */
export const RUNWAY_THEMES: readonly ThemeId[] = ["club", "festival", "stadion", "lagerhalle", "hinterhof", "zeche"];

/** so viele Takte dauert der Weg hinaus bzw. zurück */
const RUNWAY_WALK_BARS = 2;
/** so viele Takte fährt das Hubpodest */
const LIFT_BARS = 2;
/** so tief unter dem Boden startet bzw. endet der Lead im Hubpodest */
export const LIFT_DEPTH = 2.3;
/** so viele Takte baut sich die Spannung vor einem großen Einsatz auf */
export const BUILD_BARS = 4;

export const NO_STAGING: Staging = {
  runway: null,
  instrumentalRunway: null,
  lift: null,
  builds: [],
  drones: null,
  signatures: [],
};

/** Ende des Abschnitts, der bei `atMs` beginnt (gleiche Abschnittsart) */
function sectionEnd(c: Choreography, atMs: number): number {
  const i = c.phrases.findIndex((p) => p.startMs <= atMs && atMs < p.endMs);
  if (i < 0) return atMs;
  const kind = c.phrases[i]!.section;
  let end = c.phrases[i]!.endMs;
  for (let k = i + 1; k < c.phrases.length && c.phrases[k]!.section === kind; k++) end = c.phrases[k]!.endMs;
  return end;
}

/** Abgang (Winken, Verbeugung) beginnt hier */
const exitStart = (c: Choreography) => c.durationMs - 2 * c.barMs;

/** Laufsteg: hinaus beim Einsatz des letzten Refrains (zum Kameraflug), zurück zwei Takte vor dessen Ende */
export function planRunway(c: Choreography, themeId: ThemeId): RunwayPlan | null {
  if (!RUNWAY_THEMES.includes(themeId)) return null;
  const finale = c.climaxes.find((k) => k.finale);
  if (!finale) return null;
  const walk = RUNWAY_WALK_BARS * c.barMs;
  const outStartMs = finale.atMs;
  const outEndMs = outStartMs + walk;
  const backEndMs = Math.min(sectionEnd(c, finale.atMs), exitStart(c));
  const backStartMs = backEndMs - walk;
  // draußen mindestens so lange wie der Kameraflug, sonst lohnt der Weg nicht
  if (backStartMs - outEndMs < SLOWMO_BARS * c.barMs) return null;
  return { outStartMs, outEndMs, backStartMs, backEndMs };
}

/**
 * Laufsteg im Instrumental: im ersten energiegeladenen Instrumentalteil ohne Band-Solo (das gehört dem Bandpodest)
 * geht der Lead hinaus und kehrt zwei Takte vor dessen Ende zurück. Nicht im Finale (das hat seinen eigenen Gang).
 */
export function planInstrumentalRunway(c: Choreography, themeId: ThemeId): RunwayPlan | null {
  if (!RUNWAY_THEMES.includes(themeId)) return null;
  const finale = c.climaxes.find((k) => k.finale);
  const walk = RUNWAY_WALK_BARS * c.barMs;
  const b = blocksOf(c).find(
    (x) =>
      x.section === "instrumental" &&
      x.energy >= 2 &&
      !x.solo &&
      !(finale && finale.atMs >= x.startMs && finale.atMs < x.endMs) &&
      x.startMs >= 4 * c.barMs,
  );
  if (!b) return null;
  const backEndMs = Math.min(b.endMs, exitStart(c));
  const outEndMs = b.startMs + walk;
  const backStartMs = backEndMs - walk;
  if (backStartMs - outEndMs < 2 * c.barMs) return null;
  return { outStartMs: b.startMs, outEndMs, backStartMs, backEndMs };
}

/** Laufsteg-Gang, der zur Songzeit t läuft (Finale oder Instrumental) */
export function runwayPlanAt(
  st: Pick<Staging, "runway" | "instrumentalRunway" | "akustik"> | undefined,
  t: number,
): RunwayPlan | null {
  for (const r of [st?.runway, st?.instrumentalRunway, st?.akustik]) if (r && t >= r.outStartMs && t < r.backEndMs) return r;
  return null;
}

export type RunwayState = {
  /** 0 = auf der Bühne, 1 = auf der B-Bühne */
  u: number;
  phase: "hin" | "draussen" | "zurueck";
};

export function runwayAt(r: RunwayPlan | null | undefined, t: number): RunwayState | null {
  if (!r || t < r.outStartMs || t >= r.backEndMs) return null;
  if (t < r.outEndMs) return { u: easeInOut((t - r.outStartMs) / (r.outEndMs - r.outStartMs)), phase: "hin" };
  if (t < r.backStartMs) return { u: 1, phase: "draussen" };
  return { u: 1 - easeInOut((t - r.backStartMs) / (r.backEndMs - r.backStartMs)), phase: "zurueck" };
}

/** Weg vom Platz auf der Bühne über die Bühnenmitte auf die B-Bühne (u = 0..1) */
export function runwayPoint(from: Vec2, u: number): Vec2 {
  const k = 0.35; // Anteil des Wegs bis zum Steg
  if (u <= k) {
    const w = u / k;
    return [from[0] + (RUNWAY_ENTRY[0] - from[0]) * w, from[1] + (RUNWAY_ENTRY[1] - from[1]) * w];
  }
  const w = (u - k) / (1 - k);
  return [RUNWAY_ENTRY[0], RUNWAY_ENTRY[1] + (B_STAGE_Z - RUNWAY_ENTRY[1]) * w];
}

/** Zurückgelegter Weg (m) auf dem Laufsteg-Pfad bis `u` (gleiche Abschnitte wie `runwayPoint`) */
export function runwayDistance(from: Vec2, u: number): number {
  const k = 0.35;
  const d1 = Math.hypot(RUNWAY_ENTRY[0] - from[0], RUNWAY_ENTRY[1] - from[1]);
  const d2 = Math.abs(B_STAGE_Z - RUNWAY_ENTRY[1]);
  const v = Math.min(1, Math.max(0, u));
  return v <= k ? (d1 * v) / k : d1 + (d2 * (v - k)) / (1 - k);
}

/** Hubpodest: erster Song des Abends hoch, Zugabe am Ende hinab */
export function liftFor(phase: EveningPhase | null | undefined): Lift | null {
  return phase === "auftakt" ? "hoch" : phase === "zugabe" ? "runter" : null;
}

/** Höhe des Leads über dem Bühnenboden (negativ = noch bzw. wieder im Podest) */
export function liftHeightAt(c: Choreography, lift: Lift | null | undefined, t: number): number {
  if (lift === "hoch") {
    const u = showTime(c, t) / (LIFT_BARS * c.barMs);
    return u >= 1 ? 0 : -LIFT_DEPTH * (1 - easeOutCubic(Math.max(u, 0)));
  }
  if (lift === "runter") {
    // in der Verbeugung (letzter Takt) langsam hinab
    const start = c.durationMs - c.barMs;
    if (t < start) return 0;
    const u = Math.min((t - start) / c.barMs, 1);
    return -LIFT_DEPTH * u * u;
  }
  return 0;
}

const easeOutCubic = (u: number) => 1 - Math.pow(1 - Math.min(u, 1), 3);

/** Vier Takte Aufbau vor jedem großen Einsatz mit Countdown (endet mit dem Blackout), vor bekannten Drops und im DJ-Modus vor jedem Anstieg */
export function planBuilds(c: Choreography): BuildUp[] {
  const len = BUILD_BARS * c.barMs;
  const ends = [
    ...c.climaxes.filter((k) => k.countdown).map((k) => k.atMs - c.barMs),
    ...(c.knownDrops ?? []).map((ms) => ms),
    // DJ-Modus: vor jedem Anstieg der Energie (es gibt keinen Refrain mit Countdown)
    ...anstiege(c),
  ].sort((a, b) => a - b);
  const out: BuildUp[] = [];
  for (const endMs of ends) {
    const startMs = endMs - len;
    if (startMs < 2 * c.barMs) continue;
    // nicht zweimal denselben Einsatz und nicht über den vorigen Einsatz hinweg
    const prev = out.at(-1);
    if (prev && startMs < prev.endMs + 2 * c.barMs) continue;
    out.push({ startMs, endMs });
  }
  return out;
}

/** Fortschritt des Aufbaus 0..1 (0 = kein Aufbau) */
export function buildAt(c: Pick<Choreography, "staging">, t: number): number {
  for (const b of c.staging?.builds ?? []) if (t >= b.startMs && t < b.endMs) return (t - b.startMs) / (b.endMs - b.startMs);
  return 0;
}

/** Drohnen nur draußen und bei Dunkelheit (gestalteter Abendhimmel zählt dazu) */
export function dronesFit(theme: Pick<Theme, "sky">, daylight: DayPhase | undefined): boolean {
  return (OUTDOOR_SKIES as readonly string[]).includes(theme.sky) && daylight !== "tag";
}

/** so lange dauert die Drohnen-Show höchstens */
export const DRONE_BARS = 16;

/** Drohnen-Show: ab dem Outro (sonst die letzten acht Takte vor dem Abgang), höchstens 16 Takte, mindestens vier */
export function planDrones(c: Choreography): DroneShow | null {
  const exit = exitStart(c);
  const outro = c.phrases.find((p, i) => p.section === "outro" && c.phrases.slice(i).every((q) => q.section === "outro"));
  const finale = c.climaxes.find((k) => k.finale);
  const startMs = outro ? outro.startMs : Math.max(exit - 8 * c.barMs, finale ? finale.atMs + 4 * c.barMs : 0);
  const endMs = Math.min(exit, startMs + DRONE_BARS * c.barMs);
  return endMs - startMs >= 4 * c.barMs ? { startMs, endMs } : null;
}

/** Kamera in den Himmel: während Schwarm und Herz, kurz zurück auf die Bühne, dann zum Wort wieder hoch */
export function droneShotAt(d: DroneShow | null | undefined, t: number): boolean {
  if (!d || t < d.startMs || t >= d.endMs) return false;
  const u = (t - d.startMs) / (d.endMs - d.startMs);
  return u < 0.42 || (u >= 0.56 && u < 0.95);
}

type DroneFormation = "schwarm" | "herz" | "wort" | "aus";

/** Was die Drohnen gerade zeigen und wie weit der Übergang dorthin ist (0..1) */
export function dronesAt(d: DroneShow | null | undefined, t: number): { formation: DroneFormation; w: number; level: number } {
  if (!d || t < d.startMs) return { formation: "aus", w: 0, level: 0 };
  const u = (t - d.startMs) / (d.endMs - d.startMs);
  // nach dem Ende verblassen sie über zwei Sekunden
  const level = u < 0.08 ? u / 0.08 : u <= 1 ? 1 : Math.max(0, 1 - (t - d.endMs) / 2000);
  if (u < 0.2) return { formation: "schwarm", w: u / 0.2, level };
  if (u < 0.55) return { formation: "herz", w: Math.min((u - 0.2) / 0.1, 1), level };
  return { formation: "wort", w: Math.min((u - 0.55) / 0.1, 1), level };
}

/** Herzkurve (Einheitsgröße, Mitte bei 0): Punkt i von n auf dem Umriss */
export function heartPoint(i: number, n: number): Vec2 {
  const a = (i / n) * Math.PI * 2;
  const x = 16 * Math.pow(Math.sin(a), 3);
  const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
  return [x / 17, y / 17];
}

/**
 * Die großen Auftritte nutzen sich ab, wenn sie bei jedem Song kommen: der Laufsteg-Gang gehört zum Höhepunkt und zur
 * Zugabe, die Drohnen-Show zur Zugabe (Abschluss des Abends). Hubpodest: Auftakt und Zugabe; Spannungsaufbau immer.
 */
export const runwayFor = (phase: EveningPhase | null | undefined) => phase === "hoehepunkt" || phase === "zugabe";
/** Der kurze Gang im Instrumental gehört zum normalen Lauf – nicht zum Durchatmen */
const instrumentalRunwayFor = (phase: EveningPhase | null | undefined) => phase !== "durchatmen";
export const dronesFor = (phase: EveningPhase | null | undefined) => phase === "zugabe";

/** Alles zusammen für einen Song auf einer Bühne */
export function planStaging(
  c: Choreography,
  theme: Pick<Theme, "id" | "sky" | "lasers" | "wall">,
  phase: EveningPhase | null | undefined,
  daylight: DayPhase | undefined,
  {
    akustik: forceAkustik,
    ruhig,
    abend = "",
    finale: abschied = "",
    halbzeit: mitte = "",
  }: { akustik?: boolean; ruhig?: boolean; abend?: string; finale?: string; halbzeit?: string } = {},
): Staging {
  const builds = planBuilds(c);
  // Kreistanz, Polonaise, Line Dance: der Lead tanzt mit, statt auf den Laufsteg zu gehen
  const kreis = gruppentanzOf(c);
  const nebenKreis = (r: RunwayPlan | null) =>
    r && kreis && r.outStartMs < kreis.endMs + c.barMs && r.backEndMs > kreis.startMs - c.barMs ? null : r;
  const drones = dronesFor(phase) && dronesFit(theme, daylight) ? planDrones(c) : null;
  // Akustik-Moment: Balladen auf Bühnen mit Laufsteg, nicht im Opener (erzwingen: ?akustik=1); nicht unter den Drohnen.
  // Ballade: ruhiges Publikum oder ein ruhiger Song – auch die Rock-Ballade, dann kommt der Gitarrist mit hinaus
  const ak =
    RUNWAY_THEMES.includes(theme.id) && (forceAkustik || (akustikFor(phase) && (c.crowdStyle === "ballade" || !!ruhig)))
      ? nebenKreis(planAkustik(c, RUNWAY_WALK_BARS, exitStart(c)))
      : null;
  const akustik = ak && !(drones && drones.startMs < ak.backEndMs && drones.endMs > ak.outStartMs) ? ak : null;
  const eroeffnung = planEroeffnung(c, theme, abend);
  const auftakt = eroeffnungsSignature(c, eroeffnung);
  const finale = planAbendfinale(c, theme, abschied);
  const busy = bigMoments(c, akustik, drones);
  const halbzeit = planHalbzeit(c, theme, mitte, busy);
  return {
    runway: runwayFor(phase) ? nebenKreis(planRunway(c, theme.id)) : null,
    instrumentalRunway: instrumentalRunwayFor(phase) ? nebenKreis(planInstrumentalRunway(c, theme.id)) : null,
    lift: liftFor(phase),
    builds,
    drones,
    ...(akustik && { akustik }),
    signatures: [
      ...auftakt,
      ...vorDemFinale(clipShots(planSignatures(c, theme.id, [...auftakt, ...busy]), builds), finale ?? halbzeit, c.barMs),
      ...halbzeitSignature(c, halbzeit),
      ...finaleSignature(finale),
    ],
    // Laser im Refrain: im Hinterhof auf den Hauswänden, in der Zeche durch den Rauch; nicht in ruhigen Songs
    ...(theme.id === "hinterhof" && !ruhig && { wandlaser: planWandlaser(c) }),
    ...(theme.id === "zeche" && !ruhig && { zechenlaser: planZechenlaser(c) }),
    encore: phase === "zugabe",
    ...(eroeffnung && { eroeffnung }),
    ...(finale && { finale }),
    ...(halbzeit && { halbzeit }),
  };
}

/**
 * Große Momente, mit denen sich ein Signature-Moment nie überschneidet: die seltenen Momente aus dem Plan (Stromausfall,
 * Kostümwechsel, Publikumsbad, Gast, Fan auf der Bühne, Leuchtanzug, Duell), der Tanz der ganzen Crew, die Eigenheiten der Figuren, der Akustik-Moment und die Drohnen-Show.
 */
function bigMoments(c: Choreography, akustik: RunwayPlan | null, drones: DroneShow | null): BusyWindow[] {
  const visit = (g: { inMs: number; outMs: number } | null | undefined) => g && { startMs: g.inMs, endMs: g.outMs };
  return [
    c.stromausfall,
    c.kostuem,
    c.publikumsbad,
    visit(c.gast),
    visit(c.fan?.buehne),
    c.leuchtanzug,
    c.duell,
    gruppentanzOf(c),
    ...(c.eigenheiten ?? []),
    akustik && { startMs: akustik.outStartMs, endMs: akustik.backEndMs },
    drones,
  ].flatMap((w) => (w ? [{ startMs: w.startMs, endMs: w.endMs }] : []));
}

/**
 * Die Kamera eines Signature-Moments endet, wo ein Spannungsaufbau beginnt (der hat seine eigene Fahrt auf den
 * Sänger). Die Traverse gehört selbst zum Aufbau und bleibt.
 */
function clipShots(list: Signature[], builds: readonly BuildUp[]): Signature[] {
  return list.map((s) => {
    if (s.kind === "traverse") return s;
    const b = builds.find((x) => x.startMs < s.shot.endMs && x.endMs > s.shot.startMs);
    if (!b) return s;
    const endMs = Math.max(s.shot.startMs, b.startMs);
    return { ...s, shot: { ...s.shot, endMs } };
  });
}

/** Mitte und Größe des Drohnen-Bilds am Himmel (hinter und hoch über der Bühne, über Dach und Traverse) */
export const DRONE_CENTER: [number, number, number] = [0, 22, -20];
export const DRONE_SIZE = 5;

/** Lichtsäule des Hubpodests 0..1: während der Fahrt voll, danach über einen Takt aus */
export function liftGlowAt(c: Choreography, lift: Lift | null | undefined, t: number): number {
  if (lift === "hoch") {
    const end = LIFT_BARS * c.barMs;
    const s = showTime(c, t);
    return s < 0 ? 0 : s < end ? 1 : Math.max(0, 1 - (s - end) / c.barMs);
  }
  if (lift === "runter") {
    const start = c.durationMs - c.barMs;
    return t < start ? 0 : Math.min(1, (t - start) / (c.barMs / 4));
  }
  return 0;
}
