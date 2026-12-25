import { z } from "zod";

/** Wer einen gecoverten Song ursprünglich gespielt hat; `titel` nur, wenn er dort anders heißt */
export const originalSchema = z.object({
  kuenstler: z.string().min(1).max(200),
  jahr: z.number().int().min(1800).max(2200).optional(),
  titel: z.string().min(1).max(200).optional(),
});
export type Original = z.infer<typeof originalSchema>;

/** Fakt für Ticker und Alexa */
export const originalText = (o: Original) =>
  `Coverversion – im Original von ${o.kuenstler}${o.titel ? `: „${o.titel}“` : ""}${o.jahr ? ` (${o.jahr})` : ""}`;
