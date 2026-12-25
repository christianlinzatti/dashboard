import { useStore } from "zustand";
import { programmStore, standAus, standText } from "@/lib/playlists/programm";

/** „Song 5 von 24“ bzw. „Letzter Song“; leer ohne Programm und für Songs, die nicht dazugehören (Wünsche) */
export const useProgrammPlatz = () =>
  useStore(programmStore, (s) => {
    const stand = standAus(s);
    return stand && s.platz >= 0 && (stand.nr !== null || stand.letzter) ? standText(stand) : "";
  });

/** „Sommer 2026 · Song 5 von 24“ */
export const useProgrammZeile = () =>
  useStore(programmStore, (s) => {
    const stand = standAus(s);
    if (!s.programm || !stand || (s.platz < 0 && s.programm.songs.length > 0)) return "";
    return [s.programm.name, standText(stand)].filter(Boolean).join(" · ");
  });
