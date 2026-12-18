import type { EveningPhase } from "./evening";
import { planGast, type Gast, type GastState } from "@/lib/stage/gastauftritt";
import type { SectionKind } from "@/lib/song-context/schema";

/**
 * Eine Geschichte im Publikum (KONZEPT Stufe 18): Ab dem zweiten Song des Abends hält ein Fan ein Schild hoch („DARF ICH
 * MITTANZEN?“). Song für Song steht er eine Reihe weiter vorn – er arbeitet sich durch die Menge. Zur Zugabe holt ihn der
 * Sänger auf die Bühne: Er kommt über die Seitentreppe, tanzt den letzten Refrain mit und geht winkend ab. Danach
 * beginnt (ein paar Songs später) die Geschichte eines neuen Fans.
 *
 * Rein aus dem Abend-Gedächtnis (`lib/stage/setlist.ts`): kein Zufall, Demos (nur der eigene Song im Gedächtnis) bleiben
 * unverändert.
 */
export type FanStory = {
  /** 1 = ganz hinten bei den Schilderträgern … FAN_STEPS = vorderste Reihe */
  step: number;
  /** Zugabe: er kommt auf die Bühne */
  buehne: boolean;
};

/** Schild des Fans (höchstens 22 Zeichen, lib/stage/fan-signs.ts) */
export const FAN_SIGN = "DARF ICH MITTANZEN?";
/** so viele Songs braucht er nach vorn */
export const FAN_STEPS = 5;
/** Namensschild und Leuchtstreifen auf der Bühne */
export const FAN_NAME = "♥ Fan";
export const FAN_COLOR = "#7cf29a";

type Entry = { fanOnStage?: boolean };

/**
 * Stand der Geschichte für diesen Song aus den Songs davor: so viele Songs, seit der Abend begann bzw. seit der letzte
 * Fan auf der Bühne war. Der erste Song des Abends (und der direkt nach dem Bühnenbesuch) hat keinen.
 */
export function fanStoryFor(before: readonly Entry[], phase: EveningPhase): FanStory | null {
  if (phase === "auftakt") return null;
  let last = -1;
  for (let i = before.length - 1; i >= 0; i--)
    if (before[i]!.fanOnStage) {
      last = i;
      break;
    }
  const since = before.length - 1 - last;
  if (since < 1) return null;
  return { step: Math.min(since, FAN_STEPS), buehne: phase === "zugabe" };
}

/** Demo und Sichtprüfung: ?fan=1…5 (Stufe) bzw. ?fan=zugabe (auf die Bühne) */
export function forcedFanStory(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): FanStory | null {
  const v = search ? new URLSearchParams(search).get("fan") : null;
  if (!v) return null;
  if (v === "zugabe") return { step: FAN_STEPS, buehne: true };
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? { step: Math.min(n, FAN_STEPS), buehne: false } : null;
}

/**
 * Welcher der Schilderträger der Fan ist: je Stufe einer näher an der Bühne (`dist` = Abstand jedes Trägers, nur die
 * ersten `count` stehen im Publikum). Auf der Bühne-Stufe der vorderste.
 */
export function fanHolder(dist: readonly number[], count: number, story: FanStory): number {
  const n = Math.min(count, dist.length);
  if (n <= 0) return -1;
  const byDist = Array.from({ length: n }, (_, i) => i).sort((a, b) => dist[b]! - dist[a]! || a - b);
  const rank = story.buehne ? n - 1 : Math.round(((story.step - 1) / (FAN_STEPS - 1)) * (n - 1));
  return byDist[rank]!;
}

export type FanBuehne = Gast & {
  /** bis hier winkt er am Platz, danach geht er ab */
  waveMs: number;
};

type PhraseLike = { section: SectionKind; startMs: number; endMs: number };

/**
 * Zeitfenster auf der Bühne (Zugabe): wie der Gastauftritt im letzten Refrain, danach ein Takt Winken am Platz und ein
 * Takt Abgang. Null, wenn der Song keinen langen letzten Refrain hat.
 */
export function planFanBuehne(phrases: readonly PhraseLike[], barMs: number, durationMs: number): FanBuehne | null {
  const g = planGast(phrases, barMs, durationMs, { roll: 0, feature: false, force: true });
  if (!g || g.outMs + barMs > durationMs - 3 * barMs) return null;
  return { ...g, waveMs: g.offMs + barMs, outMs: g.outMs + barMs };
}

/** Zustand auf der Bühne zur Songzeit t (wie beim Gast, dazu `wave`: winkt am Platz zum Abschied); null außerhalb */
export function fanAt(b: FanBuehne | null | undefined, t: number): (GastState & { wave?: boolean }) | null {
  if (!b || t < b.inMs || t >= b.outMs) return null;
  if (t < b.onMs) return { phase: "kommt", u: (t - b.inMs) / (b.onMs - b.inMs) };
  if (t < b.offMs) return { phase: "da", u: 1 };
  if (t < b.waveMs) return { phase: "da", u: 1, wave: true };
  return { phase: "geht", u: (t - b.waveMs) / (b.outMs - b.waveMs) };
}

/** ms seit dem Einsatz des Fans auf der Bühne (Blitz und Jubel, `withSurgeFlash`), sonst null */
export function fanArrivedMs(c: { fan?: { buehne?: FanBuehne } | null }, t: number): number | null {
  const b = c.fan?.buehne;
  return b && t >= b.onMs ? t - b.onMs : null;
}

/** Figuren für den Fan: Leute in Alltagskleidung (keine Kostüme) */
export const FAN_FIGURES = ["mann-laessig", "frau-laessig", "mann-laessig2", "figur-alex", "figur-pia", "figur-lukas"];

/** Figur des Fans: je Song fest aus FAN_FIGURES, nie eine, die schon auf der Bühne steht */
export function fanFigure(trackKey: string, taken: ReadonlySet<string>): string {
  const free = FAN_FIGURES.filter((id) => !taken.has(id));
  const pool = free.length ? free : FAN_FIGURES;
  let h = 0;
  for (const ch of trackKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length]!;
}

/** Ansage zum Songstart der Zugabe */
export const FAN_LINE = "Du da vorne mit dem Schild – gleich holen wir dich rauf!";
