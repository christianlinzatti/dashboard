import { useStore } from "zustand";
import { stilAus } from "@/lib/playlists/stil";
import { programmStore, standAus, standText } from "@/lib/playlists/programm";

/** „Song 5 von 24“ bzw. „Letzter Song“; leer ohne Programm und für Songs, die nicht dazugehören (Wünsche) */
export const useProgrammPlatz = () =>
  useStore(programmStore, (s) => {
    const stand = standAus(s);
    return stand && s.platz >= 0 && (stand.nr !== null || stand.letzter) ? standText(stand) : "";
  });

/** „Sommer 2026 · Song 5 von 24“; mit eigenem Motto steht das statt des Namens der Playlist (beim ersten Song steht es schon groß darüber) */
export const useProgrammZeile = () =>
  useStore(programmStore, (s) => {
    const stand = standAus(s);
    if (!s.programm || !stand || (s.platz < 0 && s.programm.songs.length > 0)) return "";
    const motto = s.platz >= 0 && stand.erster ? undefined : stilAus(s)?.motto;
    return [motto ?? s.programm.name, standText(stand)].filter(Boolean).join(" · ");
  });

/** Motto der Playlist beim ersten Song: dann steht es groß statt des Mottos zum Song */
export const useEroeffnungsMotto = () =>
  useStore(programmStore, (s) => (s.platz >= 0 && standAus(s)?.erster ? stilAus(s)?.motto : undefined));
