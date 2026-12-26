import { z } from "zod";

export const spotifyImageSchema = z.object({
  url: z.string(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
});

/** Größtes Cover, aber nicht unnötig riesig (≤ 640 px reicht für 10"). */
export function pickCover(images: readonly z.infer<typeof spotifyImageSchema>[]) {
  const sorted = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return (sorted.find((i) => (i.width ?? 0) <= 640) ?? sorted[0])?.url ?? "";
}
