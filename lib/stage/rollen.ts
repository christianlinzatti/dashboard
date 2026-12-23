import { slots, type Vec2 } from "@/lib/dance/formations";
import type { Move, Phrase } from "@/lib/dance/plan";
import type { SongStatic } from "@/lib/song-context/schema";

/**
 * Rollen auf der Bühne (KONZEPT Stufe 20): wer hat wo seinen Platz, wer tanzt, wer arbeitet. Musiker plant
 * lib/stage/band.ts, den Roadie lib/stage/vorspann-show.ts; `tests/unit/dj-gruppen-rollen.test.ts` hält ihre Plätze gegen diese
 * Tabelle.
 *
 * - **Sänger:** überall, auch Laufsteg und B-Bühne
 * - **Tänzer:** die Tanzfläche vor dem Podest
 * - **Hintergrundsänger:** fester Platz am Rand vor ihrem Mikrofonständer; wiegen sich gemeinsam im Takt statt zu tanzen,
 *   klatschen nicht ab und stehen im Finale nicht in der Reihe – erst zur Verbeugung kommen sie dazu
 * - **Musiker:** hinten auf dem Podest, spielen
 * - **Roadie:** nur vor dem Einsatz auf der Bühne, tanzt nie
 */
export type Rolle = "saenger" | "taenzer" | "hintergrund" | "musiker" | "roadie";

type Bereich = { x: readonly [number, number]; z: readonly [number, number] };
export type Regel = {
  /** Platz während des Songs (Bühne, m) */
  bereich: Bereich;
  /** tanzt die Choreografie mit */
  tanzt: boolean;
  /** macht bei gemeinsamen Gesten der Crew mit (Abklatschen, Finale) */
  gesten: boolean;
};

export const ROLLEN: Record<Rolle, Regel> = {
  saenger: { bereich: { x: [-4, 4], z: [-1.6, 8] }, tanzt: true, gesten: true },
  taenzer: { bereich: { x: [-4, 4], z: [-1.6, 2] }, tanzt: true, gesten: true },
  hintergrund: { bereich: { x: [-3.6, 3.6], z: [-1.3, -0.7] }, tanzt: false, gesten: false },
  musiker: { bereich: { x: [-4, 4], z: [-3, -1.6] }, tanzt: false, gesten: false },
  roadie: { bereich: { x: [-6, 4], z: [0, 2] }, tanzt: false, gesten: false },
};

/** Steht `p` im Bereich der Rolle? */
export function imBereich(rolle: Rolle, p: Vec2): boolean {
  const { x, z } = ROLLEN[rolle].bereich;
  return p[0] >= x[0] && p[0] <= x[1] && p[1] >= z[0] && p[1] <= z[1];
}

/** Plätze der Hintergrundsänger: der erste rechts, der zweite links außen (neben, nicht vor der Band) */
export const CHOR_PLAETZE: readonly Vec2[] = [
  [2.8, -1],
  [-2.8, -1],
];
/** ab so vielen Zeilen mit Hintergrundstimme lohnt sich ein eigener Platz am Mikrofon */
export const CHOR_MIN_ZEILEN = 3;
/** ruhige Bewegung am Mikrofon, alle dieselbe; die erste, die alle können */
const CHOR_CLIPS = ["Dance_SideGlide", "Dance_HeelToe", "Dance_Groove"] as const;

export type Chor = { ids: string[]; clip: string | null };

/**
 * Wer am Rand als Hintergrundsänger steht: die äußersten Background-Tänzer, wenn der Song genug Hintergrundstimmen hat.
 * Mindestens einer tanzt weiter. Stimmen, die einem Künstler gehören, singt er selbst – die zählen nicht.
 */
export function planChor(
  song: Pick<SongStatic, "lyrics" | "cast">,
  order: readonly string[],
  available: Record<string, ReadonlySet<string>>,
  force = false,
): Chor | null {
  const zeilen = song.lyrics?.lines.filter((l) => l.background && !l.background.agent).length ?? 0;
  if (!force && zeilen < CHOR_MIN_ZEILEN) return null;
  const crew = order.filter((id) => song.cast.some((c) => c.avatarId === id && c.role === "backup" && !c.artistId));
  const n = Math.min(CHOR_PLAETZE.length, crew.length >= 3 ? 2 : crew.length - 1);
  if (n <= 0) return null;
  const ids = crew.slice(-n);
  const clip = CHOR_CLIPS.find((c) => ids.every((id) => available[id]?.has(c))) ?? null;
  return { ids, clip };
}

/** Phrase mit Hintergrundsängern: sie stehen am Rand und wiegen sich, die übrigen rücken ohne Lücke zusammen */
export function mitChor(p: Phrase, chor: Chor, order: readonly string[]): Phrase {
  const tanzend = order.filter((id) => !chor.ids.includes(id));
  const s = slots(p.formation, tanzend.length);
  const move = (m: Move): Move => (chor.clip ? { clip: chor.clip, clipStartMs: 0, offsetBeats: 0, half: true } : m);
  return {
    ...p,
    positions: Object.fromEntries(
      order.map((id) => {
        const k = chor.ids.indexOf(id);
        return [id, k >= 0 ? CHOR_PLAETZE[k]! : s[tanzend.indexOf(id)]!];
      }),
    ),
    moves: Object.fromEntries(Object.entries(p.moves).map(([id, m]) => [id, chor.ids.includes(id) ? move(m) : m])),
  };
}

/** Wer die gemeinsamen Gesten der Crew mitmacht (Abklatschen, Finale, Fontänen) */
export const mitGesten = (order: string[], chor: Chor | undefined): string[] =>
  chor && !ROLLEN.hintergrund.gesten ? order.filter((id) => !chor.ids.includes(id)) : order;

/** Demo und Sichtprüfung: ?chor=1 */
export function forcedChor(search: string | undefined = typeof location === "undefined" ? undefined : location.search): boolean {
  return !!search && new URLSearchParams(search).get("chor") === "1";
}
