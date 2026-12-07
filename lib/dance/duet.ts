import type { SongStatic } from "@/lib/song-context/schema";
import type { Vec2 } from "./formations";

/**
 * Duett-Dialog bei Feature-Songs – rein aus den Lyrics (wer singt welche Zeile), ohne Zustand:
 *
 * - **Dialog**: Wechseln sich die Sänger Zeile um Zeile ab (Frage und Antwort), stehen beide vorn nebeneinander,
 *   drehen sich zueinander und singen sich an – statt bei jeder Zeile die Plätze zu tauschen.
 * - **Übergabe**: Bei jedem Sängerwechsel streckt der, der gerade fertig ist, die freie Hand zum nächsten.
 * - **Unisono**: Singen beide dieselbe Zeile – im Liedtext als Gruppe markiert (TTML-Agent type="group", z. B.
 *   v1000) oder zwei Sänger zur selben Zeit –, rücken sie Schulter an Schulter in die Mitte und singen nach vorn.
 *
 * Gilt nur, wenn der Song ein Feature ist und mindestens zwei Sänger Zeilen haben.
 */
export type DuetLine = { startMs: number; endMs: number; singer: string };

export type DuetPlan = {
  lines: DuetLine[];
  /** Abschnitte im Dialog: von der ersten bis zur letzten Zeile, mit den beiden Sängern (a steht links) */
  dialogs: { startMs: number; endMs: number; a: string; b: string }[];
  /** gemeinsam gesungene Abschnitte (zusammengefasst, wenn höchstens DIALOG_GAP_MS dazwischen liegt) */
  unisons: { startMs: number; endMs: number }[];
  /** die beiden Sänger in Reihenfolge ihres ersten Einsatzes (a links) – für Unisono außerhalb eines Dialogs */
  pair: [string, string];
};

/** Zeilen, zwischen denen höchstens so viel Pause liegt, antworten einander */
export const DIALOG_GAP_MS = 2500;
/** Übergabe nur, wenn der Nächste so bald einsetzt (sonst ist es kein Weiterreichen) */
const HANDOVER_GAP_MS = 4000;

/** Zwei Zeilen verschiedener Sänger, die sich mindestens so weit (Anteil der kürzeren) überlappen, sind gemeinsam */
export const UNISON_OVERLAP = 0.5;

export function duetPlan(song: SongStatic): DuetPlan | null {
  const singers = song.lyrics?.singers ?? {};
  const together = new Set(song.lyrics?.together ?? []);
  if (!song.track.isFeature) return null;
  const lines: DuetLine[] = [];
  const shared: { startMs: number; endMs: number }[] = [];
  for (const l of song.lyrics?.lines ?? []) {
    const singer = l.agent ? singers[l.agent] : undefined;
    if (singer) lines.push({ startMs: l.startMs, endMs: l.endMs, singer });
    else if (l.agent && together.has(l.agent)) shared.push({ startMs: l.startMs, endMs: l.endMs });
  }
  const order = [...new Set(lines.map((l) => l.singer))];
  if (order.length < 2) return null;
  // zwei Sänger zur selben Zeit (eigene Zeilen, die sich weitgehend überlappen) singen ebenfalls gemeinsam
  lines.forEach((x, i) => {
    for (const y of lines.slice(i + 1)) {
      if (y.startMs >= x.endMs) break;
      const overlap = Math.min(x.endMs, y.endMs) - Math.max(x.startMs, y.startMs);
      const shorter = Math.min(x.endMs - x.startMs, y.endMs - y.startMs);
      if (x.singer !== y.singer && shorter > 0 && overlap >= UNISON_OVERLAP * shorter)
        shared.push({ startMs: Math.min(x.startMs, y.startMs), endMs: Math.max(x.endMs, y.endMs) });
    }
  });
  const unisons: DuetPlan["unisons"] = [];
  for (const u of shared.sort((x, y) => x.startMs - y.startMs)) {
    const last = unisons.at(-1);
    if (last && u.startMs - last.endMs <= DIALOG_GAP_MS) last.endMs = Math.max(last.endMs, u.endMs);
    else unisons.push({ ...u });
  }
  // Zeile im Dialog: der Nachbar davor oder danach ist der andere Sänger, mit kurzer Pause dazwischen
  const answers = (x: DuetLine | undefined, y: DuetLine | undefined) =>
    !!x && !!y && x.singer !== y.singer && y.startMs - x.endMs <= DIALOG_GAP_MS;
  const dialogs: DuetPlan["dialogs"] = [];
  lines.forEach((l, i) => {
    if (!answers(lines[i - 1], l) && !answers(l, lines[i + 1])) return;
    // gleichzeitig gesungen ist kein Wechselgesang (das ist Unisono)
    if (unisons.some((u) => l.startMs >= u.startMs && l.endMs <= u.endMs)) return;
    const last = dialogs.at(-1);
    // zusammenhängend: schließt an den laufenden Dialog an (gleiches Paar, kurze Pause)
    if (last && l.startMs - last.endMs <= DIALOG_GAP_MS && (l.singer === last.a || l.singer === last.b)) {
      last.endMs = l.endMs;
      return;
    }
    const other = answers(lines[i - 1], l) ? lines[i - 1]!.singer : lines[i + 1]!.singer;
    // feste Seiten: wer im Song zuerst singt, steht links
    const first = lines.find((x) => x.singer === l.singer || x.singer === other)!.singer;
    dialogs.push({ startMs: l.startMs, endMs: l.endMs, a: first, b: first === l.singer ? other : l.singer });
  });
  return { lines, dialogs, unisons, pair: [order[0]!, order[1]!] };
}

export type DuetState = {
  /** 0..1: wie weit die beiden im Dialog zueinander stehen */
  dialog: number;
  /** 0..1: wie weit die beiden gemeinsam (Unisono) Schulter an Schulter nach vorn singen */
  unison?: number;
  a?: string;
  b?: string;
  /** Übergabe-Geste 0..1 vom bisherigen zum nächsten Sänger */
  handover: number;
  from?: string;
  to?: string;
};

const NONE: DuetState = { dialog: 0, handover: 0 };

const smoothstep = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

export function duetAt(plan: DuetPlan | null, t: number, beatMs: number): DuetState {
  if (!plan) return NONE;
  let out: DuetState = NONE;
  // Dialog: einen Schlag vor der ersten Zeile hinein, zwei Schläge nach der letzten wieder heraus
  const d = plan.dialogs.find((x) => t >= x.startMs - 2 * beatMs && t < x.endMs + 3 * beatMs);
  if (d) {
    const w = Math.min(
      smoothstep((t - (d.startMs - 2 * beatMs)) / (2 * beatMs)),
      smoothstep((d.endMs + 3 * beatMs - t) / (2 * beatMs)),
    );
    out = { ...out, dialog: w, a: d.a, b: d.b };
  }
  // Unisono: einen Schlag vor der Zeile zusammen, zwei Schläge danach wieder auseinander
  const u = plan.unisons.find((x) => t >= x.startMs - beatMs && t < x.endMs + 2 * beatMs);
  if (u) {
    const w = Math.min(smoothstep((t - (u.startMs - beatMs)) / beatMs), smoothstep((u.endMs + 2 * beatMs - t) / beatMs));
    out = { ...out, unison: w, a: out.a ?? plan.pair[0], b: out.b ?? plan.pair[1] };
  }
  // Übergabe: rund um den Einsatz des Nächsten (ein Schlag davor bis anderthalb danach)
  for (let i = 1; i < plan.lines.length; i++) {
    const prev = plan.lines[i - 1]!;
    const next = plan.lines[i]!;
    if (prev.singer === next.singer || next.startMs - prev.endMs > HANDOVER_GAP_MS) continue;
    const b = (t - next.startMs) / beatMs;
    if (b < -1 || b > 1.5) continue;
    const w = b < 0 ? smoothstep(b + 1) : smoothstep((1.5 - b) / 1);
    if (w > out.handover) out = { ...out, handover: w, from: prev.singer, to: next.singer };
  }
  return out;
}

/** Abstand der beiden Sänger im Dialog von der Bühnenmitte (m) und wie weit sie sich zueinander drehen (rad) */
export const DIALOG_SPREAD = 0.65;
export const DIALOG_TURN = 0.5;
/** Abstand im Unisono: Schulter an Schulter */
export const UNISON_SPREAD = 0.3;

/** Gewicht der Plätze (Dialog oder Unisono) und Abstand von der Mitte dazu */
export function duetPlacement(s: DuetState): { w: number; spread: number } {
  const u = s.unison ?? 0;
  return { w: Math.max(s.dialog, u), spread: DIALOG_SPREAD + (UNISON_SPREAD - DIALOG_SPREAD) * u };
}

/**
 * Plätze im Dialog: beide auf den Platz des Leads, links und rechts davon (a links). `base` sind die Plätze ohne
 * Sängerwechsel (Formation), `pos` die bisherigen mit Sängerwechsel – im Dialog weich überblendet.
 */
export function duetPositions(
  pos: Record<string, Vec2>,
  leadSpot: Vec2 | undefined,
  a: string | undefined,
  b: string | undefined,
  w: number,
  spread = DIALOG_SPREAD,
): Record<string, Vec2> {
  if (w <= 0 || !leadSpot || !a || !b || !pos[a] || !pos[b]) return pos;
  const to = (id: string, side: number): Vec2 => {
    const [x, z] = pos[id]!;
    const tx = leadSpot[0] + side * spread;
    return [x + (tx - x) * w, z + (leadSpot[1] - z) * w];
  };
  return { ...pos, [a]: to(a, -1), [b]: to(b, 1) };
}

/** Wie weit sich die beiden zueinander wenden – im Unisono singen sie nach vorn statt einander an */
export const facingEachOther = (s: DuetState) => s.dialog * (1 - (s.unison ?? 0));

/** Drehung zueinander (zur Blickrichtung addiert): a links dreht nach rechts, b nach links */
export function duetTurn(id: string, s: DuetState): number {
  const w = facingEachOther(s);
  if (w <= 0) return 0;
  return id === s.a ? DIALOG_TURN * w : id === s.b ? -DIALOG_TURN * w : 0;
}
