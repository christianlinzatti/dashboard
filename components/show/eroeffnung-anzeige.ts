import { useStore } from "zustand";
import { useSongContext } from "@/lib/song-context/store";
import { stageInfo } from "@/lib/stage/stage-info";

/** Solange der Name des Abends auf der Rückwand steht (lib/stage/eroeffnung.ts), verdeckt ihn keine Einblendung; null: keine Eröffnung */
export function useEroeffnung(): { laeuft: boolean; endMs: number } | null {
  const trackKey = useSongContext((s) => s.song?.trackKey);
  const e = useStore(stageInfo, (s) => (s.eroeffnung && s.eroeffnung.trackKey === trackKey ? s.eroeffnung : null));
  const laeuft = useSongContext((s) => !!e && s.positionMs >= e.startMs && s.positionMs < e.endMs);
  return e && { laeuft, endMs: e.endMs };
}
