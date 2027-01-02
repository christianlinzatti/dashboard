import type { DynamikArt } from "@/lib/audio/live-dynamik";
import type { Live } from "@/lib/song-context/schema";
import { akustikAt } from "./akustik";
import { badHandsAt } from "./publikumsbad";
import type { BandRole } from "./band";
import { solistenOf } from "./band";
import type { LightFrame, CrowdFrame } from "@/lib/stage/typen";
import { kostuemDarkAt } from "./kostuem";
import { bildMal } from "./licht-momente";
import { leuchtDarkAt } from "./leuchtanzug";
import { stromausfallRest } from "./stromausfall";
import { vorspannAt } from "./vorspann";
import type { CameraPreset, Choreography } from "@/lib/dance/typen";

/**
 * Die Bühne reagiert auf die Live-Dynamik (Mikrofon, lib/audio/live-dynamik.ts), ohne dass der Plan davon wusste:
 *
 * - **Breakdown**: Licht und Wand gehen zurück, Laser und Stroboskop aus, die Crew wippt nur noch, Schlagzeug und Bass
 *   ruhen, Flammen und Konfetti bleiben aus; setzt der Groove wieder ein, blitzen die Strahler auf und die Menge jubelt
 * - **A cappella**: nur noch der Spot auf dem Sänger und die Handys der Menge, die ganze Band ruht, die Kamera geht nah heran
 * - **Solo**: der Solist der Band tritt vor (beim Schlagzeug-Solo der Schlagzeuger), Verfolger, Kamera und Blicke zu ihm
 * - **Fill**: die Band schaut zum Schlagzeuger, das Licht zieht an und schlägt mit dem Becken danach auf
 *
 * Alles rein aus dem gehörten Zustand und der Songzeit. Ohne Mikrofon (Demos) passiert nichts.
 */
type GehoerteDynamik = NonNullable<Live["dynamik"]>;

/** Gehörten Zustand fortschreiben (Songzeit `at`): neuer Abschnitt, laufender (unverändert) oder gerade beendeter */
export function dynamikSchritt(prev: GehoerteDynamik | null, art: DynamikArt | null, at: number): GehoerteDynamik | null {
  const laeuft = prev && prev.bisMs === null ? prev : null;
  if (!art) return laeuft ? { ...laeuft, bisMs: at } : prev;
  if (laeuft?.art === art) return prev;
  return { art, seitMs: at, bisMs: null, ...(laeuft && { aus: laeuft.art, vonMs: laeuft.vonMs ?? laeuft.seitMs }) };
}

/**
 * Wie stark jede Art gerade wirkt (0..1) und seit wann (Songzeit); `vonMs`: Beginn der ganzen Stelle, auch wenn sie erst
 * ein Breakdown war und dann a cappella wurde
 */
export type Dynamik = Record<DynamikArt, number> & { seitMs: number; vonMs: number };
const NICHTS = { breakdown: 0, acappella: 0, solo: 0, schlagzeugsolo: 0 };

/** Hinein über so viele Schläge (es wird ruhig bzw. einer tritt vor), hinaus schneller: der Einsatz soll knallen */
const HINEIN_BEATS = 1.5;
const HINAUS_BEATS = 0.5;

export function dynamikAt(d: GehoerteDynamik | null | undefined, t: number, beatMs: number): Dynamik | null {
  // zurückgespult: was dort zu hören war, gilt hier nicht
  if (!d || t < d.seitMs - 100) return null;
  const auf = Math.min(1, Math.max(0, t - d.seitMs) / (HINEIN_BEATS * beatMs));
  const ab = d.bisMs === null ? 1 : 1 - Math.max(0, t - d.bisMs) / (HINAUS_BEATS * beatMs);
  if (ab <= 0) return null;
  const out: Dynamik = { ...NICHTS, seitMs: d.seitMs, vonMs: d.vonMs ?? d.seitMs };
  // vom Breakdown in die A-cappella-Stelle (und zurück) ohne Aufhellen dazwischen
  if (d.aus) out[d.aus] = (1 - auf) * ab;
  out[d.art] = auf * ab;
  return out;
}

/** Eigene Momente der Show gehen vor: dort bleibt die Bühne beim Plan */
export function dynamikErlaubt(c: Choreography, t: number): boolean {
  return !(
    t >= c.durationMs - 4 * c.barMs ||
    vorspannAt(c, t) ||
    akustikAt(c, t) > 0 ||
    stromausfallRest(c, t) > 0 ||
    kostuemDarkAt(c, t) !== null ||
    leuchtDarkAt(c, t) !== null ||
    badHandsAt(c, t) > 0
  );
}

/** Ruhe der Tänzer und des Lichtpulses (wie `ruhe` in lib/stage/zurueckhaltung.ts) */
export const dynamikRuhe = (d: Dynamik | null) => (d ? Math.min(1, 0.7 * d.breakdown + d.acappella) : 0);

/** Wer von der Band gerade ruht (0..1): im Breakdown Schlagzeug und Bass, in der A-cappella-Stelle alle */
export const bandRuht = (d: Dynamik | null | undefined, role: BandRole) =>
  !d ? 0 : Math.min(1, d.acappella + (role === "schlagzeug" || role === "bass" ? d.breakdown : 0));

/**
 * Clip eines ruhenden Musikers anhalten: seine Zeit (s) zieht zur Haltung beim Beginn der Stelle (`haltS`) und bleibt
 * dort; hinein und hinaus auf dem kürzeren Weg durch die Schleife (`dauerS`), damit nichts vorspult.
 */
export function haltZeit(zeitS: number, haltS: number, dauerS: number, w: number): number {
  if (w <= 0 || dauerS <= 0) return zeitS;
  const weg = haltS - zeitS;
  const kurz = weg - Math.round(weg / dauerS) * dauerS;
  return Math.max(0, zeitS + kurz * Math.min(1, w));
}

/** Licht im Breakdown und in der A-cappella-Stelle: so viel bleibt von Strahlern bzw. Wand */
export const BREAKDOWN_KOPF = 0.45;
const BREAKDOWN_WAND = 0.6;
export const ACAPPELLA_KOPF = 0.06;
const ACAPPELLA_WAND = 0.18;
const BREAKDOWN_NEBEL = 0.7;
/** Schleier über dem Bild a cappella, wie im Akustik-Moment: der Raum versinkt, der Sänger im Spot bleibt */
const ACAPPELLA_SCHLEIER = 0.4;

/** Licht zurücknehmen – Blackout und Spannungsaufbau gehören dem Plan */
export function withDynamik(lf: LightFrame, d: Dynamik | null): LightFrame {
  const b = d?.breakdown ?? 0;
  const a = d?.acappella ?? 0;
  if (b + a <= 0 || lf.blackout > 0 || lf.scene === "aufbau") return lf;
  const kopf = 1 - (1 - BREAKDOWN_KOPF) * b - (1 - ACAPPELLA_KOPF) * a;
  const wand = 1 - (1 - BREAKDOWN_WAND) * b - (1 - ACAPPELLA_WAND) * a;
  const rest = Math.max(0, 1 - b - a);
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * kopf })),
    lasers: { ...lf.lasers, on: lf.lasers.on && rest > 0.5, intensity: lf.lasers.intensity * rest },
    strobe: 0,
    blinders: lf.blinders * rest,
    wall: { ...lf.wall, level: lf.wall.level * wand },
    ...(a > 0 && { blackout: ACAPPELLA_SCHLEIER * a }),
    fog: lf.fog + (Math.max(lf.fog, BREAKDOWN_NEBEL) - lf.fog) * b,
    signal: { ...lf.signal, brightness: lf.signal.brightness * wand, pulse: lf.signal.pulse * rest, chase: -1 },
    bild: bildMal(lf.bild, wand),
  };
}

/** Effekte (Flammen, Konfetti …): in der ruhigen Stelle zündet nichts Neues, was schon läuft, läuft aus */
export function effekteInDynamik<T extends { startMs: number }>(cues: T[], d: Dynamik | null | undefined): T[] {
  return d && d.breakdown + d.acappella > 0 ? cues.filter((c) => c.startMs < d.vonMs) : cues;
}

/** Menge: im Breakdown wiegt sie sich und wartet, in der A-cappella-Stelle leuchten nur noch die Handys */
export function crowdWithDynamik(c: CrowdFrame, d: Dynamik | null | undefined): CrowdFrame {
  const b = d?.breakdown ?? 0;
  const a = d?.acappella ?? 0;
  const w = b + a;
  if (w <= 0) return c;
  const zu = (von: number, ziel: number) => von + (ziel - von) * w;
  return {
    ...c,
    hands: c.hands + (Math.min(c.hands, 0.3) - c.hands) * b + (0.05 - c.hands) * a,
    jump: zu(c.jump, 0),
    clap: c.clap * (1 - a),
    mosh: zu(c.mosh, 0),
    circle: zu(c.circle, 0),
    wave: zu(c.wave, 0),
    balls: zu(c.balls, 0),
    surf: zu(c.surf, 0),
    sway: Math.max(c.sway, 0.8 * w),
    phones: Math.max(c.phones, 0.35 * b + 0.85 * a),
    bands: c.bands * (1 - 0.5 * b - 0.9 * a),
  };
}

/** Der Groove ist nach einer langen ruhigen Stelle zurück: wann (Songzeit) – sonst null, oder wenn dort schon ein Drop zündet */
export function rueckkehrMs(d: GehoerteDynamik | null | undefined, dropMs: number | null, barMs: number): number | null {
  if (!d || d.bisMs === null || (d.art !== "breakdown" && d.art !== "acappella")) return null;
  if (!d.aus && d.bisMs - d.seitMs < barMs) return null;
  return dropMs !== null && Math.abs(dropMs - d.bisMs) < barMs ? null : d.bisMs;
}

/** Gehörtes für dieses Bild in den Plan eintragen (ersetzt das vorige); `rollen`: wer auf der Bühne steht, `pause`: gehörter Break */
export function hoereDynamik(
  c: Choreography,
  d: Dynamik | null,
  rollen: readonly BandRole[],
  keys: boolean,
  t: number,
  pause?: Pick<Live, "pauseStartMs" | "pauseEndMs"> | null,
): void {
  c.gehoert = undefined;
  // Hardtekk (lib/stage/stille.ts): in der Stille und beim ersten Kick danach gibt es kein Solo
  const vonMs = pause?.pauseStartMs ?? pause?.pauseEndMs ?? null;
  const stille = c.stille && vonMs !== null ? { vonMs, bisMs: pause!.pauseStartMs === null ? pause!.pauseEndMs : null } : null;
  if (stille) c.gehoert = { stille };
  if (stille?.bisMs === null) return;
  if (!d) return;
  if (d.acappella > 0.5) c.gehoert = { ...c.gehoert, stimmeMs: d.seitMs };
  const w = Math.max(d.solo, d.schlagzeugsolo);
  if (w <= 0) return;
  const geplant = c.phrases.find((p) => t >= p.startMs && t < p.endMs)?.solo;
  // die Melodie kann das Mikrofon keinem Instrument zuordnen: plant die Bühne schon ein Solo, gilt der Plan
  const role =
    d.schlagzeugsolo > 0
      ? rollen.find((r) => r === "schlagzeug")
      : geplant && geplant !== "schlagzeug"
        ? undefined
        : solistenOf(rollen, keys ? "keys" : null).find((r) => r !== "schlagzeug" && r !== "dj");
  if (role && role !== geplant) c.gehoert = { ...(stille && { stille }), solo: { role, seitMs: d.seitMs, w } };
}

/** Kamera zum Gehörten: zwei Takte nah, dann zwei Takte Abstand (Solo: wie geplant; Stimme: über die Köpfe mit den Handys) */
export function gehoertShotAt(c: Pick<Choreography, "gehoert" | "barMs">, t: number): CameraPreset | null {
  const g = c.gehoert;
  const seit = g?.solo?.seitMs ?? g?.stimmeMs;
  if (!g || seit === undefined) return null;
  if (Math.floor(Math.max(0, t - seit) / (2 * c.barMs)) % 2 === 0) return "nah";
  return g.solo ? null : "ueberkopf";
}

/** Fill: so viele Schläge schaut die Band höchstens zum Schlagzeuger, wenn kein Becken folgt */
const FILL_BEATS = 3;
/** … und so viele Schläge nach dem Becken löst sie den Blick */
const FILL_LOESEN_BEATS = 1;

export type FillState = {
  /** Blick der Band zum Schlagzeuger 0..1 */
  blick: number;
  /** sein Nicken auf die „Eins“ 0..1 */
  nick: number;
  /** Aufschlag des Lichts mit dem Becken 0..1 */
  schlag: number;
};

/** Gehörter Fill (`fillMs`, Songzeit) und das Becken danach (`crashMs`) */
export function fillAt(fillMs: number | null, crashMs: number | null, t: number, beatMs: number): FillState | null {
  if (fillMs === null || t < fillMs) return null;
  const crash = crashMs !== null && crashMs >= fillMs && crashMs - fillMs <= FILL_BEATS * beatMs ? crashMs : null;
  const auf = Math.min(1, (t - fillMs) / (0.5 * beatMs));
  const seit = crash === null ? null : (t - crash) / beatMs;
  const ende = seit === null ? FILL_BEATS + FILL_LOESEN_BEATS - (t - fillMs) / beatMs : FILL_LOESEN_BEATS - seit;
  if (ende <= 0) return null;
  return {
    blick: Math.min(auf, 1, ende / FILL_LOESEN_BEATS),
    nick: seit !== null && seit >= 0 && seit < 0.6 ? Math.sin((Math.PI * seit) / 0.6) : 0,
    schlag: seit !== null && seit >= 0 ? (1 - seit / FILL_LOESEN_BEATS) ** 2 : 0,
  };
}

/** Licht zum Fill: mit dem Becken danach schlagen die Strahler auf (nie im Blackout oder Aufbau) */
export function withFill(lf: LightFrame, f: FillState | null): LightFrame {
  if (!f || f.schlag <= 0 || lf.blackout > 0 || lf.scene === "aufbau") return lf;
  return { ...lf, heads: lf.heads.map((h) => ({ ...h, intensity: Math.max(h.intensity, f.schlag) })) };
}

const ERZWINGBAR = ["breakdown", "acappella", "solo", "schlagzeugsolo", "fill"] as const;

/** Demo und Sichtprüfung: ?dynamik=breakdown|acappella|solo|schlagzeugsolo|fill (gilt, solange die Seite offen ist) */
export function forcedDynamik(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): DynamikArt | "fill" | null {
  const v = search ? new URLSearchParams(search).get("dynamik") : null;
  return ERZWINGBAR.find((art) => art === v) ?? null;
}

/** Voller Zustand für die erzwungene Art */
export const volleDynamik = (art: DynamikArt | "fill" | null): Dynamik | null =>
  art && art !== "fill"
    ? {
        breakdown: art === "breakdown" ? 1 : 0,
        acappella: art === "acappella" ? 1 : 0,
        solo: art === "solo" ? 1 : 0,
        schlagzeugsolo: art === "schlagzeugsolo" ? 1 : 0,
        seitMs: 0,
        vonMs: 0,
      }
    : null;
