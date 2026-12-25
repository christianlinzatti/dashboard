import { hash } from "@/lib/avatars/casting";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import type { Choreography, Phrase } from "@/lib/dance/plan";
import { ease } from "./head-motion";
import type { HeadState, LightFrame, LightScene } from "./lights";
import { AUSKLANG_SPOT, ausklangOf, type Ausklang } from "./refrain-gesicht";
import { mixHex } from "./time-of-day";

/**
 * Licht in ruhigen Teilen (KONZEPT Stufe 22). Gemessen blieb die Lichtszene in langen Ausklängen bis zu 112 s dieselbe,
 * und kein Effekt zündete. Jetzt:
 *
 * - **Stimmungen:** In ruhigen Teilen über 30 s wechselt das Licht alle rund 20 s langsam die Stimmung (warm, kühl,
 *   Lampen einzeln, wie geplant) – zusammen mit den ruhigen Kamerafahrten (`ohneStillstand`), sonst auf der Eins.
 * - **Stille Momente** im Ausklang: Glut steigt vom Boden auf, Glühwürmchen über der Menge oder eine einzelne Lampe
 *   wandert über die Köpfe – passend zur Fassung des Ausklangs, in langen Ausklängen nacheinander.
 *
 * Reine Funktion von Choreografie und Songzeit, ohne Zufall aus dem Planer: Tänze und Effekte bleiben gleich.
 */
export const STIMMUNGEN = ["geplant", "warm", "kuehl", "einzeln"] as const;
export type Stimmung = (typeof STIMMUNGEN)[number];
export const STILLE_MOMENTE = ["glut", "gluehwuermchen", "lampe"] as const;
export type StillerMoment = (typeof STILLE_MOMENTE)[number];

export type RuheAbschnitt = {
  szene: LightScene;
  startMs: number;
  endMs: number;
  wechsel: { atMs: number; stimmung: Stimmung }[];
};
export type StillerEinsatz = { art: StillerMoment; startMs: number; endMs: number };
export type RuhePlan = { abschnitte: RuheAbschnitt[]; momente: StillerEinsatz[] };

/** erst ab dieser Länge wechselt die Stimmung – eine normale Strophe bleibt, wie sie ist */
export const RUHE_AB_MS = 30_000;
/** so lange steht eine Stimmung: frühestens, üblich, spätestens */
const HALT = { min: 14_000, soll: 20_000, max: 26_000 };
/** so lange blendet eine Stimmung in die nächste (wie die ruhige Kamerafahrt) bzw. am Ende zurück zum geplanten Licht */
const blendeMs = (barMs: number) => Math.min(3 * barMs, 6000);
const zurueckMs = (barMs: number) => Math.min(2 * barMs, 4000);
/** Stille Momente: frühestens so lange nach Beginn des Ausklangs, so lange läuft einer, so lange ist dazwischen Ruhe */
const MOMENT_NACH_MS = 14_000;
const MOMENT_MS = 32_000;
const MOMENT_MIN_MS = 12_000;
const MOMENT_LUECKE_MS = 4_000;
const MOMENT_BLENDE_MS = 4_000;

const SZENE: Partial<Record<Phrase["section"], LightScene>> = {
  intro: "intro",
  verse: "strophe",
  prechorus: "strophe",
  bridge: "bridge",
  outro: "outro",
};
const ruhigeSzene = (p: Phrase) => (p.energy <= 1 && !p.solo ? SZENE[p.section] : undefined);

const MOMENT_ZU: Record<Ausklang, StillerMoment> = { glut: "glut", spot: "gluehwuermchen", verglimmen: "lampe" };

let forced: StillerMoment | null | undefined;
/** Demos: stiller Moment aus der Adresse (`?stillermoment=glut`) */
export function forcedMoment(search?: string): StillerMoment | null {
  const lies = (s: string) => {
    const v = new URLSearchParams(s).get("stillermoment");
    return STILLE_MOMENTE.find((m) => m === v) ?? null;
  };
  if (search !== undefined) return lies(search);
  return (forced ??= typeof location === "undefined" ? null : lies(location.search));
}

type PlanInput = Pick<Choreography, "phrases" | "barMs" | "durationMs" | "trackKey">;

export function planRuhe(c: PlanInput, moment: StillerMoment | null = null): RuhePlan {
  const abgang = c.durationMs > 0 ? c.durationMs - EXIT_BARS * c.barMs : Infinity;
  const kuehlZuerst = hash(`${c.trackKey}:ruhelicht`) % 2 === 1;
  const folge: Stimmung[] = kuehlZuerst ? ["kuehl", "einzeln", "warm", "geplant"] : ["warm", "einzeln", "kuehl", "geplant"];
  const abschnitte: RuheAbschnitt[] = [];
  const momente: StillerEinsatz[] = [];
  for (let i = 0; i < c.phrases.length;) {
    const szene = ruhigeSzene(c.phrases[i]!);
    let j = i + 1;
    if (szene) while (j < c.phrases.length && ruhigeSzene(c.phrases[j]!) === szene) j++;
    const teil = c.phrases.slice(i, j);
    i = j;
    const startMs = teil[0]!.startMs;
    const endMs = Math.min(teil.at(-1)!.endMs, abgang);
    if (!szene || endMs - startMs <= RUHE_AB_MS) continue;

    // Wechsel mit der Kamera: am liebsten bei ihrer nächsten ruhigen Fahrt, sonst nach etwa 20 s auf der Eins
    const fahrten = teil.flatMap((p) => p.wechsel?.map((w) => w.atMs) ?? []);
    const wechsel: RuheAbschnitt["wechsel"] = [];
    for (let seit = startMs; ;) {
      const fahrt = fahrten.find((at) => at - seit >= HALT.min && at - seit <= HALT.max);
      seit = fahrt ?? seit + Math.max(1, Math.round(HALT.soll / c.barMs)) * c.barMs;
      // die letzte Stimmung soll noch wirken, bevor der nächste Teil kommt
      if (endMs - seit < blendeMs(c.barMs) + zurueckMs(c.barMs) + 2000) break;
      wechsel.push({ atMs: seit, stimmung: folge[wechsel.length % folge.length]! });
    }
    abschnitte.push({ szene, startMs, endMs, wechsel });

    if (szene !== "outro") continue;
    const erster = STILLE_MOMENTE.indexOf(moment ?? MOMENT_ZU[ausklangOf(c.trackKey)]);
    for (let von = startMs + MOMENT_NACH_MS, n = 0; endMs - von >= MOMENT_MIN_MS; n++) {
      // bliebe danach nur ein Rest, läuft dieser Moment bis zum Abgang
      const bis = endMs - von < MOMENT_MS + MOMENT_LUECKE_MS + MOMENT_MIN_MS ? endMs : von + MOMENT_MS;
      const art = moment ?? STILLE_MOMENTE[(erster + n) % STILLE_MOMENTE.length]!;
      momente.push({ art, startMs: von, endMs: bis });
      von = bis + MOMENT_LUECKE_MS;
    }
  }
  return { abschnitte, momente };
}

const cache = new WeakMap<readonly Phrase[], RuhePlan>();
/** Plan je Choreografie (zwischengespeichert – wird in jedem Bild gebraucht) */
export function ruhePlanOf(c: PlanInput): RuhePlan {
  let plan = cache.get(c.phrases);
  if (!plan) cache.set(c.phrases, (plan = planRuhe(c, forcedMoment())));
  return plan;
}

/** Stimmung zur Songzeit: von welcher, zu welcher und wie weit (0..1); null außerhalb langer ruhiger Teile */
export function stimmungAt(c: PlanInput, t: number): { szene: LightScene; von: Stimmung; zu: Stimmung; w: number } | null {
  const a = ruhePlanOf(c).abschnitte.find((x) => t >= x.startMs && t < x.endMs);
  if (!a) return null;
  // zum Ende zurück zum geplanten Licht: der nächste Teil blendet von dort weiter
  const zurueck = zurueckMs(c.barMs);
  const n = a.wechsel.findLastIndex((x) => x.atMs <= t);
  if (n < 0) return null;
  const jetzt = a.wechsel[n]!;
  if (t > a.endMs - zurueck)
    return { szene: a.szene, von: jetzt.stimmung, zu: "geplant", w: ease((t - a.endMs + zurueck) / zurueck) };
  return {
    szene: a.szene,
    von: a.wechsel[n - 1]?.stimmung ?? "geplant",
    zu: jetzt.stimmung,
    w: ease((t - jetzt.atMs) / blendeMs(c.barMs)),
  };
}

/** Stiller Moment zur Songzeit mit Stärke 0..1 */
export function stillerMomentAt(c: PlanInput, t: number): { art: StillerMoment; staerke: number; ageMs: number } | null {
  const m = ruhePlanOf(c).momente.find((x) => t >= x.startMs && t < x.endMs);
  if (!m) return null;
  const staerke = ease((t - m.startMs) / MOMENT_BLENDE_MS) * ease((m.endMs - t) / MOMENT_BLENDE_MS);
  return { art: m.art, staerke, ageMs: t - m.startMs };
}

const TON: Partial<Record<Stimmung, string>> = { warm: "#ffa657", kuehl: "#6fa8ff" };
const TON_ANTEIL = 0.6;
/** „einzeln“: so lange leuchtet eine Lampe, bis die nächste übernimmt (ms) */
const EINZELN_MS = 4200;

/** Farbe in einer Stimmung (`anteil`: Wand und Raumlampen ziehen schwächer mit) */
const toene = (hex: string, s: Stimmung, anteil: number) => (TON[s] ? mixHex(hex, TON[s], anteil) : hex);

/** Lampe i in einer Stimmung: bei „einzeln“ wandert das Licht von Lampe zu Lampe über die Reihe und zurück */
function kopfIn(h: HeadState, s: Stimmung, i: number, n: number, t: number, hell: number): HeadState {
  if (s !== "einzeln") return { ...h, color: toene(h.color, s, TON_ANTEIL) };
  if (n < 2) return h;
  const weg = 2 * (n - 1);
  const pos = (t / EINZELN_MS) % weg;
  const mitte = pos > n - 1 ? weg - pos : pos;
  const an = ease(1 - Math.min(1, Math.abs(i - mitte)));
  return { ...h, intensity: hell * (0.12 + 0.88 * an) };
}

/** Wandernde Lampe: Neigung über die Menge (negativ = nach vorn) und wie langsam sie schwenkt */
const LAMPE = { tilt: -1.12, weit: 0.75, periodeMs: 17_000 } as const;

/** Stimmung und wandernde Lampe auf das geplante Licht legen; außerhalb ruhiger Teile unverändert */
export function ruheLicht(lf: LightFrame, c: PlanInput, t: number): LightFrame {
  const s = stimmungAt(c, t);
  // Mikrofon-Drop, Aufbau, Blackout: der Moment geht vor
  const st = s && s.szene === lf.scene && lf.blackout === 0 ? s : null;
  const m = lf.scene === "outro" && lf.blackout === 0 ? stillerMomentAt(c, t) : null;
  const lampe = m?.art === "lampe" ? m : null;
  if (!st && !lampe) return lf;
  const n = lf.heads.length;
  const hell = Math.max(0, ...lf.heads.map((h) => h.intensity));
  const farbe = (hex: string, anteil: number) => (st ? mixHex(toene(hex, st.von, anteil), toene(hex, st.zu, anteil), st.w) : hex);
  let heads = lf.heads;
  if (st)
    heads = heads.map((h, i) => {
      const a = kopfIn(h, st.von, i, n, t, hell);
      const b = kopfIn(h, st.zu, i, n, t, hell);
      return { ...h, color: mixHex(a.color, b.color, st.w), intensity: a.intensity + (b.intensity - a.intensity) * st.w };
    });
  if (lampe) {
    const wer = Math.floor(n / 2);
    const x = Math.sin((lampe.ageMs / LAMPE.periodeMs) * Math.PI * 2);
    const k = lampe.staerke;
    heads = heads.map((h, i) =>
      i === wer
        ? {
            ...h,
            pan: h.pan + (LAMPE.weit * x - h.pan) * k,
            tilt: h.tilt + (LAMPE.tilt + 0.1 * Math.cos(lampe.ageMs / 5100) - h.tilt) * k,
            color: mixHex(h.color, AUSKLANG_SPOT, k),
            intensity: h.intensity + (0.75 - h.intensity) * k,
            // ohne Muster: ein klarer Kegel über den Köpfen
            ...(k > 0.5 && { gobo: 0 as const }),
          }
        : { ...h, intensity: h.intensity * (1 - 0.45 * k) },
    );
  }
  return {
    ...lf,
    heads,
    wall: { ...lf.wall, colorA: farbe(lf.wall.colorA, 0.3), colorB: farbe(lf.wall.colorB, 0.3) },
    signal: { ...lf.signal, base: farbe(lf.signal.base, 0.4), accent: farbe(lf.signal.accent, 0.4) },
  };
}

/** Beschriftung für Tests und Debug-Panel: `warm`, `einzeln+glut` … (leer: Licht wie geplant) */
export function ruheMarke(c: PlanInput, t: number): string {
  const s = stimmungAt(c, t);
  const m = stillerMomentAt(c, t);
  const stimmung = s && (s.w >= 0.5 ? s.zu : s.von);
  return [stimmung && stimmung !== "geplant" ? stimmung : "", m?.art ?? ""].filter(Boolean).join("+");
}
