import { useStore } from "zustand";
import { useSongContext } from "@/lib/song-context/store";
import { stageInfo } from "@/lib/stage/stage-info";

const useAbend = () => {
  const trackKey = useSongContext((s) => s.song?.trackKey);
  return useStore(stageInfo, (s) => (s.abend && s.abend.trackKey === trackKey ? s.abend : null));
};

/**
 * Steht der Name des Abends gerade auf der Rückwand (lib/stage/eroeffnung.ts, abendfinale.ts)? Dann verdeckt ihn keine Einblendung. Ab der
 * Halbzeit (halbzeit.ts) ebenso, bis zum Schluss: was als Nächstes kommt, stand dann schon auf der Wand.
 */
export function useNameSteht(): boolean {
  const a = useAbend();
  return useSongContext(
    (s) =>
      !!a &&
      ([a.eroeffnung, a.finale].some((e) => !!e && s.positionMs >= e.startMs && s.positionMs < e.endMs) ||
        (!!a.halbzeit && s.positionMs >= a.halbzeit.startMs)),
  );
}

/** Halbzeit ohne LED-Wand: den nächsten Song nennt nur die Karte „Gleich“ – sie kommt nach dem Schriftzug */
export function useGleichErlaubt(): boolean {
  const h = useAbend()?.halbzeit;
  const steht = useNameSteht();
  return useSongContext((s) => !!h && !h.wand && s.positionMs >= h.listeMs) || !steht;
}

/** Ende der Eröffnung (Songzeit); 0: keine */
export const useEroeffnungBis = () => useAbend()?.eroeffnung?.endMs ?? 0;
