import { hash } from "@/lib/avatars/casting";
import { easeInOut } from "@/lib/dance/formations";
import type { Choreography } from "@/lib/dance/typen";
import type { CrowdFrame } from "@/lib/stage/typen";

/**
 * Die Rufe der Menge (lib/live/mitruf.ts) sind auch zu sehen (KONZEPT Stufe 24) – ob „Publikumsgeräusche“ an ist, spielt keine Rolle:
 *
 * - **„Ohoho“:** alle schwenken beide Arme gemeinsam von Seite zu Seite
 * - **Vor dem Drop:** immer mehr Hände gehen hoch und zappeln
 * - **Punchline:** in den vorderen Reihen reißt jedes Mal ein anderer Teil die Arme hoch
 */
type MitRufen = Pick<Choreography, "barMs" | "beatMs" | "mitrufe">;

/** so lange nach der Punchline sind die Arme oben (ms), in diesem Anteil gehen sie hoch */
const REAKTION_MS = 1100;
const REAKTION_HOCH = 0.16;

const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

/** „Ohoho“: mehrere hintereinander gelten als ein Stück */
export function ohohoStueck(c: MitRufen, t: number): { startMs: number; endMs: number } | null {
  const alle = c.mitrufe?.filter((m) => m.art === "oho") ?? [];
  let bis = alle.findIndex((m) => t >= m.startMs && t < m.endMs);
  if (bis < 0) return null;
  let von = bis;
  while (von > 0 && Math.abs(alle[von - 1]!.endMs - alle[von]!.startMs) < 1) von--;
  while (bis < alle.length - 1 && Math.abs(alle[bis + 1]!.startMs - alle[bis]!.endMs) < 1) bis++;
  return { startMs: alle[von]!.startMs, endMs: alle[bis]!.endMs };
}

/** … wie weit alle mitschwenken (0..1) */
export function ohohoAt(c: MitRufen, t: number): number {
  const s = ohohoStueck(c, t);
  return s ? Math.min(weich((t - s.startMs) / (2 * c.beatMs)), weich((s.endMs - t) / (2 * c.beatMs))) : 0;
}

/** … und die Kamera: zwei Takte über die Köpfe, zwei Takte von vorn auf die Menge, danach wie sonst */
export function ohohoShotAt(c: MitRufen, t: number): "ueberkopf" | "publikum" | null {
  const s = ohohoStueck(c, t);
  const bars = s ? (t - s.startMs) / c.barMs : 4;
  return bars < 2 ? "ueberkopf" : bars < 4 ? "publikum" : null;
}

/** Vor dem Drop: 0 → 1, mit dem Drop schlagartig vorbei */
export function spannungAt(c: MitRufen, t: number): number {
  for (const m of c.mitrufe ?? [])
    if (m.art === "spannung" && t >= m.startMs && t < m.endMs) return (t - m.startMs) / (m.endMs - m.startMs);
  return 0;
}

/**
 * Punchline: `arme` = wie weit sie oben sind, `sprung` = Hüpfer (je 0..1), `nr` = Zahl 0..1, aus der der Shader die Leute auslost.
 * `t` in Lyrics-Zeit (Songzeit minus `playback.offsetMs`).
 */
export function reaktionAt(c: MitRufen, t: number): { arme: number; sprung: number; nr: number } | null {
  const m = c.mitrufe?.find((x) => x.art === "reaktion" && t >= x.startMs && t < x.startMs + REAKTION_MS);
  if (!m) return null;
  const u = (t - m.startMs) / REAKTION_MS;
  const v = u / 0.45;
  return {
    arme: weich(u / REAKTION_HOCH) * (1 - weich((u - 0.5) / 0.5)),
    sprung: v < 1 ? 4 * v * (1 - v) : 0,
    nr: (hash(`reaktion:${Math.round(m.startMs)}`) % 97) / 97,
  };
}

/** Haltung der Menge dazu (crowdAt): „Ohoho“ mit beiden Armen, vor dem Drop eine Hand nach der anderen */
export function rufeCrowd(c: MitRufen, t: number, f: CrowdFrame): CrowdFrame {
  const oho = ohohoAt(c, t);
  const span = spannungAt(c, t);
  if (oho <= 0 && span <= 0) return f;
  const zu = (a: number, b: number, w: number) => a + (b - a) * w;
  const still = { jump: 0, mosh: 0, circle: 0, clap: 0, wave: 0, surf: 0, balls: 0 } as const;
  const out = { ...f, hands: Math.max(f.hands, 0.95 * span) };
  if (oho > 0) {
    for (const k of Object.keys(still) as Array<keyof typeof still>) out[k] = zu(f[k], still[k], oho);
    out.hands = zu(f.hands, 0.95, oho);
    out.phones = zu(f.phones, 0.08, oho);
    out.sway = zu(f.sway, 1, oho);
  }
  return out;
}
