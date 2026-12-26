import { z } from "zod";

/**
 * Grundbausteine des Song-Kontexts ohne eigene Abhängigkeiten: Abschnitte, Songtypen, Klangmerkmale. Das Schema
 * (schema.ts), das Song-Gedächtnis und die Songtypen bauen darauf auf, ohne einander zu brauchen.
 */

const sectionKinds = ["intro", "verse", "prechorus", "chorus", "bridge", "instrumental", "outro"] as const;

export type SectionKind = (typeof sectionKinds)[number];

export const sectionSchema = z.object({
  kind: z.enum(sectionKinds),
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
});

export type Section = z.infer<typeof sectionSchema>;

/**
 * Gemessener Klang der Aufnahme (0..1, von ReccoBeats): wie energisch, wie akustisch, wie heiter. „Heiter“ steht hier
 * für die Tonart – es misst direkt, was Dur und Moll nur andeuten.
 */
export const klangSchema = z.object({
  energie: z.number().min(0).max(1),
  akustisch: z.number().min(0).max(1),
  heiter: z.number().min(0).max(1),
});

export type Klang = z.infer<typeof klangSchema>;

export const SONGTYPEN = ["ballade", "schlager", "disco", "metal", "latin", "hiphop", "akustik", "techno"] as const;

export type Songtyp = (typeof SONGTYPEN)[number];
