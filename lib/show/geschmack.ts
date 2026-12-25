import { z } from "zod";
import { createStore } from "zustand/vanilla";
import type { Choreography } from "@/lib/dance/plan";
import { rng } from "@/lib/dance/rng";
import type { Cue } from "@/lib/stage/effects";
import { EFFECT_LABEL } from "@/lib/stage/effect-labels";
import { HANDSCHRIFTEN, type Handschrift } from "@/lib/stage/handschrift";
import { manualCue } from "@/lib/stage/manual-cues";
import { blocksOf } from "@/lib/stage/show-arc";
import { effectKinds, themeIds, THEMES, type EffectKind, type ThemeId } from "@/lib/stage/themes";

/**
 * Die Regie lernt deinen Geschmack (KONZEPT Stufe 21): Was du likst, überspringst, von Hand umstellst oder zündest,
 * verschiebt langsam, welche Bühne, welche Handschrift (Kamera und Licht) und welche Effekte du siehst. Gespeichert werden
 * nur Zähler je Konto (`lib/server/geschmack-store.ts`), sichtbar und löschbar auf /einstellungen.
 *
 * - Der Bildschirm meldet je Song einen `Bericht`; was Gäste auslösen, zählt nicht.
 * - Likes zählen je gezeigtem Song: sonst gewönne immer die Bühne, die ohnehin am häufigsten steht.
 * - Ein Song behält, womit er begonnen hat (`geschmackFuer`): Lernen baut die Bühne nie mitten im Song um.
 * - Demos bleiben unberührt; ansehen mit `?geschmack=strand:1,wild:1,feuerwerk:1`.
 */

const teil = <K extends string>(keys: readonly [K, ...K[]], wert: z.ZodNumber) => z.partialRecord(z.enum(keys), wert);
const punkte = z.number().min(-1000).max(1000);
const gezeigt = z.number().min(0).max(1000);

export const geschmackSchema = z.object({
  buehnen: teil(themeIds, punkte).default({}),
  buehnenGezeigt: teil(themeIds, gezeigt).default({}),
  handschriften: teil(HANDSCHRIFTEN, punkte).default({}),
  handschriftenGezeigt: teil(HANDSCHRIFTEN, gezeigt).default({}),
  effekte: teil(effectKinds, punkte).default({}),
  /** ausgewertete Songs (für die Anzeige) */
  songs: z.number().int().min(0).default(0),
  /** letzte Meldung: zwei Bildschirme mit demselben Konto melden denselben Song nur einmal */
  zuletzt: z.object({ trackKey: z.string().max(200), at: z.number() }).optional(),
});
export type Geschmack = z.infer<typeof geschmackSchema>;
export const leererGeschmack = (): Geschmack => geschmackSchema.parse({});

/** Effekt auf Knopfdruck: mehr als so oft je Song zählt nicht (Dauerdrücken) */
export const MAX_EFFEKT_JE_SONG = 2;

export const berichtSchema = z.object({
  trackKey: z.string().min(1).max(200),
  /** automatisch gewählte Bühne; fehlt, wenn du oder die Playlist sie festgelegt hatten */
  buehne: z.enum(themeIds).optional(),
  handschrift: z.enum(HANDSCHRIFTEN).optional(),
  gemocht: z.boolean().optional(),
  /** Like zurückgenommen */
  entliked: z.boolean().optional(),
  /** Moment von Hand markiert */
  markiert: z.boolean().optional(),
  uebersprungen: z.boolean().optional(),
  /** während des Songs von Hand gewählt */
  gewaehlt: z.enum(themeIds).optional(),
  effekte: teil(effectKinds, z.number().int().min(1).max(MAX_EFFEKT_JE_SONG)).optional(),
});
export type Bericht = z.infer<typeof berichtSchema>;

const PUNKTE = {
  like: 1,
  markiert: 0.5,
  /** Überspringen gilt meist dem Song, nicht der Show: wiegt nur halb */
  skip: -0.5,
  gewaehlt: 2,
  abgewaehlt: -1,
} as const;
/** Je Song verblasst das Alte ein wenig – der Geschmack folgt etwa den letzten fünfzig Songs */
export const VERBLASSEN = 0.98;
/** So viele gedachte neutrale Songs: ein einzelnes Like bewegt wenig */
const VORSICHT = 5;
const EFFEKT_VORSICHT = 6;
/** Dieselbe Meldung kurz danach noch einmal: zweiter Bildschirm */
export const DOPPELT_MS = 90_000;

const rund = (x: number) => Math.round(x * 1000) / 1000;
const mal = <K extends string>(m: Partial<Record<K, number>>) =>
  Object.fromEntries(
    Object.entries<number | undefined>(m).flatMap(([k, v]) => {
      const w = rund((v ?? 0) * VERBLASSEN);
      return Math.abs(w) >= 0.01 ? [[k, w]] : [];
    }),
  ) as Partial<Record<K, number>>;
const plus = <K extends string>(m: Partial<Record<K, number>>, k: K, d: number) => (m[k] = rund((m[k] ?? 0) + d));

/** Bericht eines Songs einrechnen */
export function lerne(alt: Geschmack, b: Bericht, now: number): Geschmack {
  if (alt.zuletzt?.trackKey === b.trackKey && now - alt.zuletzt.at < DOPPELT_MS) return alt;
  const g: Geschmack = {
    buehnen: mal(alt.buehnen),
    buehnenGezeigt: mal(alt.buehnenGezeigt),
    handschriften: mal(alt.handschriften),
    handschriftenGezeigt: mal(alt.handschriftenGezeigt),
    effekte: mal(alt.effekte),
    songs: alt.songs + 1,
    zuletzt: { trackKey: b.trackKey, at: now },
  };
  const note =
    (b.gemocht ? PUNKTE.like : 0) +
    (b.entliked ? -PUNKTE.like : 0) +
    (b.markiert ? PUNKTE.markiert : 0) +
    (b.uebersprungen ? PUNKTE.skip : 0);
  if (b.buehne) {
    plus(g.buehnenGezeigt, b.buehne, 1);
    const weg = b.gewaehlt && b.gewaehlt !== b.buehne ? PUNKTE.abgewaehlt : 0;
    if (note + weg) plus(g.buehnen, b.buehne, note + weg);
  }
  if (b.gewaehlt && b.gewaehlt !== b.buehne) plus(g.buehnen, b.gewaehlt, PUNKTE.gewaehlt);
  if (b.handschrift) {
    plus(g.handschriftenGezeigt, b.handschrift, 1);
    if (note) plus(g.handschriften, b.handschrift, note);
  }
  for (const [k, n] of Object.entries(b.effekte ?? {})) plus(g.effekte, k as EffectKind, n);
  return g;
}

/** Neigung je Bühne, Handschrift und Effekt: −1 (mag ich nicht) bis 1 (mag ich sehr); ohne Eintrag 0 */
export type Neigung = {
  buehnen: Partial<Record<ThemeId, number>>;
  handschriften: Partial<Record<Handschrift, number>>;
  effekte: Partial<Record<EffectKind, number>>;
};

const klemme = (x: number) => Math.max(-1, Math.min(1, x));
const jeGezeigt = <K extends string>(p: Partial<Record<K, number>>, n: Partial<Record<K, number>>) =>
  Object.fromEntries((Object.keys(p) as K[]).map((k) => [k, klemme((p[k] ?? 0) / ((n[k] ?? 0) + VORSICHT))])) as Partial<
    Record<K, number>
  >;

export function neigungAus(g: Geschmack): Neigung {
  return {
    buehnen: jeGezeigt(g.buehnen, g.buehnenGezeigt),
    handschriften: jeGezeigt(g.handschriften, g.handschriftenGezeigt),
    effekte: Object.fromEntries(
      Object.entries(g.effekte).map(([k, p]) => [k, klemme(Math.max(0, p) / (Math.max(0, p) + EFFEKT_VORSICHT))]),
    ),
  };
}

/** Handschrift: Faktor auf das Gewicht, mit dem der Planer sie wählt (¼ bis 4) */
export const handschriftFaktor = (n: Neigung | null, h: Handschrift) => 4 ** (n?.handschriften[h] ?? 0);

/** Ab hier gilt ein Effekt als Liebling (rund zweimal gezündet) */
export const LIEBLING_AB = 0.2;
/** Ein Lieblingseffekt kommt nicht, wenn derselbe so viele Takte davor oder danach ohnehin zündet */
const ABSTAND_BARS = 4;

/**
 * Lieblingseffekte: was du oft von Hand zündest, kommt öfter von selbst – zum Anfang eines Refrains, nur auf Bühnen, die es
 * haben, höchstens einer je Refrain. Der letzte Refrain bleibt dem Finale, und die geplanten Einsätze ändern sich nicht.
 */
export function mitLieblingen(
  cues: Cue[],
  n: Neigung | null,
  c: Pick<Choreography, "trackKey" | "phrases" | "barMs" | "beatMs">,
  effects: readonly EffectKind[],
): Cue[] {
  const lieblinge = effectKinds.filter((k) => effects.includes(k) && (n?.effekte[k] ?? 0) >= LIEBLING_AB);
  if (!n || !lieblinge.length) return cues;
  const r = rng(`${c.trackKey}:geschmack`);
  const extra: Cue[] = [];
  for (const b of blocksOf(c)
    .filter((x) => x.section === "chorus")
    .slice(0, -1)) {
    // die KI-Regie will hier ausdrücklich nichts
    if (c.phrases.some((p) => p.startMs === b.startMs && p.effects?.length === 0)) continue;
    const kind = r.weighted(lieblinge.map((k) => [k, n.effekte[k]!] as const));
    if (r.next() >= n.effekte[kind]!) continue;
    if (cues.some((q) => q.kind === kind && Math.abs(q.startMs - b.startMs) < ABSTAND_BARS * c.barMs)) continue;
    extra.push(manualCue(kind, b.startMs, c));
  }
  return extra.length ? [...cues, ...extra].sort((a, b) => a.startMs - b.startMs) : cues;
}

/** Ab hier steht etwas in der Anzeige */
const SICHTBAR_AB = 0.12;
export const HANDSCHRIFT_LABEL: Record<Handschrift, string> = {
  ruhig: "Ruhige Kamera",
  dokumentarisch: "Kamera aus dem Publikum",
  wild: "Wilde Kamera",
};

/** In Worten, was gelernt ist: die stärksten Vorlieben zuerst */
export function geschmackWorte(g: Geschmack): { oefter: string[]; seltener: string[] } {
  const n = neigungAus(g);
  const alle: [string, number][] = [
    ...Object.entries(n.buehnen).map(([k, v]) => [`Bühne ${THEMES[k as ThemeId].label}`, v] as [string, number]),
    ...Object.entries(n.handschriften).map(([k, v]) => [HANDSCHRIFT_LABEL[k as Handschrift], v] as [string, number]),
    // Effekte wirken erst als Liebling
    ...Object.entries(n.effekte).flatMap(([k, v]) =>
      v >= LIEBLING_AB ? [[EFFECT_LABEL[k as EffectKind], v] as [string, number]] : [],
    ),
  ];
  const sortiert = alle.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return {
    oefter: sortiert.filter(([, v]) => v >= SICHTBAR_AB).map(([w]) => w),
    seltener: sortiert.filter(([, v]) => v <= -SICHTBAR_AB).map(([w]) => w),
  };
}

/** Fürs Debug-Panel: womit dieser Song geplant ist */
export const neigungText = (n: Neigung | null) =>
  Object.entries({ ...n?.buehnen, ...n?.handschriften, ...n?.effekte })
    .filter(([, v]) => Math.abs(v) >= SICHTBAR_AB)
    .map(([k, v]) => `${k} ${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1).replace(".", ",")}`)
    .join(", ");

/** Zum Ansehen in Demos: `?geschmack=strand:1,wild:0.5,feuerwerk:1` (Werte −1..1) */
export function forcedGeschmack(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Neigung | null {
  const raw = search && new URLSearchParams(search).get("geschmack");
  if (!raw) return null;
  const werte = new Map(
    raw.split(",").map((x) => {
      const [k = "", w] = x.split(":");
      return [k, klemme(Number(w ?? 1) || 0)] as const;
    }),
  );
  // die Schlüssel kommen aus den eigenen Listen, nie aus der Adresse
  const aus = <K extends string>(keys: readonly K[]) =>
    Object.fromEntries(keys.flatMap((k) => (werte.has(k) ? [[k, werte.get(k)!]] : []))) as Partial<Record<K, number>>;
  return { buehnen: aus(themeIds), handschriften: aus(HANDSCHRIFTEN), effekte: aus(effectKinds) };
}

/** Laufender Song im Kiosk: was für seinen Bericht gesammelt ist */
type Sammlung = Bericht & {
  /** Ende sagt nichts über den Geschmack (Gast hat weitergeschaltet, zurück, andere Playlist gestartet) */
  ohneSkip?: boolean;
};

/** Kiosk: Stand des Kontos (null: aus oder noch nicht geladen) und die Sammlung zum laufenden Song */
export const geschmackStore = createStore<{
  stand: Geschmack | null;
  laufend: Sammlung | null;
  setStand: (g: Geschmack | null) => void;
  beginne: (trackKey: string) => void;
  /** Ergänzen – nur zum laufenden Song */
  notiere: (trackKey: string | undefined, f: (s: Sammlung) => Partial<Sammlung>) => void;
  /** Sammlung abholen (danach leer) */
  hole: () => Sammlung | null;
}>()((set, get) => ({
  stand: null,
  laufend: null,
  setStand: (stand) => set({ stand }),
  beginne: (trackKey) => set({ laufend: { trackKey } }),
  notiere: (trackKey, f) =>
    set((s) => (s.laufend && s.laufend.trackKey === trackKey ? { laufend: { ...s.laufend, ...f(s.laufend) } } : s)),
  hole: () => {
    const l = get().laufend;
    set({ laufend: null });
    return l;
  },
}));

/** Effekt auf Knopfdruck festhalten */
export const notiereEffekt = (trackKey: string, kind: EffectKind) =>
  geschmackStore.getState().notiere(trackKey, (s) => ({
    effekte: { ...s.effekte, [kind]: Math.min(MAX_EFFEKT_JE_SONG, (s.effekte?.[kind] ?? 0) + 1) },
  }));

/**
 * Die Bühne steht. `auto`: selbst gewählt – sonst von dir oder der Playlist. Eine erst automatische Bühne bleibt im Bericht,
 * wenn du sie währenddessen ersetzt (dann zählt sie als abgewählt).
 */
export const notiereBuehne = (trackKey: string, buehne: ThemeId, auto: boolean, handschrift: Handschrift | undefined) =>
  geschmackStore.getState().notiere(trackKey, () => ({ ...(auto ? { buehne } : {}), handschrift }));

/** Bericht zum Songende; null, wenn es nichts zu lernen gibt */
export function berichtAus(s: Sammlung, ende: { uebersprungen: boolean; gehoertMs: number }): Bericht | null {
  const { ohneSkip, ...b } = s;
  const signal = !!(b.gemocht || b.entliked || b.markiert || b.gewaehlt || b.effekte);
  // nur durchgeblättert: sagt nichts über die Show
  if (!signal && ende.gehoertMs < MIN_GEHOERT_MS) return null;
  return { ...b, ...(ende.uebersprungen && !ohneSkip && ende.gehoertMs >= MIN_GEHOERT_MS ? { uebersprungen: true } : {}) };
}
export const MIN_GEHOERT_MS = 10_000;
/** Danach gewechselt gilt nicht als übersprungen */
export const SKIP_BIS = 0.6;

let gilt: { trackKey: string; neigung: Neigung | null } | null = null;

/**
 * Neigung für einen Song, festgehalten beim ersten Fragen: Bühne, Planer und Lyrics sehen dasselbe, und ein Like
 * mittendrin baut nichts um. Demos: nur der Schalter in der Adresse.
 */
export function geschmackFuer(trackKey: string | undefined): Neigung | null {
  if (!trackKey) return null;
  if (trackKey.startsWith("demo-")) return forcedGeschmack();
  if (gilt?.trackKey !== trackKey) {
    const { stand } = geschmackStore.getState();
    gilt = { trackKey, neigung: stand && neigungAus(stand) };
  }
  return gilt.neigung;
}
