import { z } from "zod";
import { spotifyImageSchema } from "@/lib/spotify/types";
import { pickCover } from "@/lib/spotify/map";

/**
 * Podcast-Folge oder Hörbuch-Kapitel (KONZEPT Stufe 21, „Gesprächsbühne“). Kapitel nennt Spotify nicht – viele Folgen
 * führen sie aber mit Zeitmarken im Begleittext, daraus liest sie `kapitelAus`.
 */
export const folgeSchema = z.object({
  id: z.string().max(200),
  art: z.enum(["podcast", "hoerbuch"]),
  titel: z.string().max(300),
  /** Name des Podcasts bzw. des Hörbuchs */
  sendung: z.string().max(300),
  /** Anbieter des Podcasts bzw. Autoren */
  von: z.string().max(300).optional(),
  coverUrl: z.string().max(500),
  dauerMs: z.number().nonnegative(),
  kapitel: z.array(z.object({ ab: z.number().nonnegative(), titel: z.string().max(120) })).max(80),
  /** Anfang des Begleittexts, wenn es keine Kapitel gibt */
  text: z.string().max(400).optional(),
});
export type Folge = z.infer<typeof folgeSchema>;
export type Kapitel = Folge["kapitel"][number];

const sendungSchema = z.object({
  name: z.string(),
  publisher: z.string().nullish(),
  authors: z.array(z.object({ name: z.string() })).nullish(),
  images: z.array(spotifyImageSchema).nullish(),
});

/** Was Spotify unter `item` schickt, wenn eine Folge läuft (nur, was wir brauchen) */
const itemSchema = z.object({
  id: z.string(),
  type: z.string(),
  name: z.string(),
  duration_ms: z.number(),
  description: z.string().nullish(),
  html_description: z.string().nullish(),
  images: z.array(spotifyImageSchema).nullish(),
  show: sendungSchema.nullish(),
  audiobook: sendungSchema.nullish(),
});

const ZEICHEN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };

/** Begleittext ohne Auszeichnung; Absätze und Listenpunkte werden zu Zeilen */
export function klartext(html: string): string {
  let text = html.replace(/<(?:br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, "\n");
  // wiederholen: aus „<<b>script>“ entstünde sonst nach einem Durchgang ein neues Tag
  for (let vorher = ""; vorher !== text;) {
    vorher = text;
    text = text.replace(/<[^<>]*>/g, "");
  }
  return text
    .replace(/&(#39|[a-z]+);/gi, (ganz, name: string) => ZEICHEN[name.toLowerCase()] ?? ganz)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .trim();
}

const MARKE = /[([]?(?<![\d:.,])(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?![\d:])[)\]]?/g;
/** Trennzeichen zwischen Zeitmarke und Titel */
const RAND = /^[\s\-–—:|·•.,)\]]+|[\s\-–—:|·•,([]+$/g;
/** weniger sind eher Uhrzeiten im Fließtext („um 20:15“) als Kapitel */
const MIN_KAPITEL = 3;

const kurz = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Kapitel aus Zeitmarken im Begleittext („(12:34) Thema“ oder „Thema 12:34“); leer, wenn sie nicht zusammenpassen */
export function kapitelAus(text: string, dauerMs: number): Kapitel[] {
  const marken = [...text.matchAll(MARKE)].map((m) => ({
    von: m.index,
    bis: m.index + m[0].length,
    ab: (Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000,
  }));
  if (marken.length < MIN_KAPITEL) return [];
  if (marken.some((m, i) => m.ab >= dauerMs || (i > 0 && m.ab <= marken[i - 1]!.ab))) return [];
  const danach = marken.map((m, i) => text.slice(m.bis, marken[i + 1]?.von ?? text.length).split("\n")[0]!);
  const davor = marken.map((m, i) =>
    text
      .slice(marken[i - 1]?.bis ?? 0, m.von)
      .split("\n")
      .at(-1)!,
  );
  for (const titel of [danach, davor]) {
    const sauber = titel.map((t) => kurz(t.replace(RAND, ""), 120));
    if (sauber.every(Boolean)) return marken.slice(0, 80).map((m, i) => ({ ab: m.ab, titel: sauber[i]! }));
  }
  return [];
}

/** Spotify-`item` → Folge; null, wenn es keine ist (Werbung, Unbekanntes) */
export function folgeAus(item: unknown): Folge | null {
  const p = itemSchema.safeParse(item);
  if (!p.success) return null;
  const { data: d } = p;
  const buch = d.audiobook ?? null;
  const sendung = buch ?? d.show ?? null;
  if (!sendung) return null;
  const text = klartext(d.html_description || d.description || "");
  const kapitel = kapitelAus(text, d.duration_ms);
  const von = buch ? buch.authors?.map((a) => a.name).join(", ") : sendung.publisher;
  const anfang = kurz(text.replace(/\s+/g, " "), 320);
  return {
    id: d.id,
    art: buch ? "hoerbuch" : "podcast",
    titel: kurz(d.name, 300),
    sendung: kurz(sendung.name, 300),
    ...(von && von !== sendung.name ? { von: kurz(von, 300) } : {}),
    coverUrl: pickCover((d.images?.length ? d.images : sendung.images) ?? []),
    dauerMs: d.duration_ms,
    kapitel,
    ...(!kapitel.length && anfang ? { text: anfang } : {}),
  };
}

/** Kapitel, das zur Stelle läuft (Platz in der Liste); −1 vor dem ersten */
export const kapitelBei = (kapitel: readonly Kapitel[], ms: number) => kapitel.findLastIndex((k) => k.ab <= ms);

/** Zeit als „m:ss“, ab einer Stunde „h:mm:ss“ */
export function zeitText(ms: number): string {
  const s = Math.floor(ms / 1000);
  const zwei = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${zwei(Math.floor((s % 3600) / 60))}:${zwei(s % 60)}` : `${Math.floor(s / 60)}:${zwei(s % 60)}`;
}
