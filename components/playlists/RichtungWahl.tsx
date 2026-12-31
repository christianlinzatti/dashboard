import { RICHTUNG_NAME, RICHTUNGEN, type Richtung } from "@/lib/playlists/richtung";
import { wahl } from "../ui/stil";

/** Musikrichtungen fürs Konzert, mehrere möglich; ohne Auswahl „Alles“ (Playlist-Seite, Fernbedienung) */
export function RichtungWahl({ gewaehlt, waehle }: { gewaehlt: readonly Richtung[]; waehle: (r: readonly Richtung[]) => void }) {
  const alles = !gewaehlt.length;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Musikrichtung">
      <button type="button" className={wahl(alles, "s")} aria-pressed={alles} onClick={() => waehle([])}>
        Alles
      </button>
      {RICHTUNGEN.map((r) => {
        const an = gewaehlt.includes(r);
        return (
          <button
            key={r}
            type="button"
            className={wahl(an, "s")}
            aria-pressed={an}
            onClick={() => waehle(RICHTUNGEN.filter((x) => (x === r ? !an : gewaehlt.includes(x))))}
            data-testid={`konzert-richtung-${r}`}
          >
            {RICHTUNG_NAME[r]}
          </button>
        );
      })}
    </div>
  );
}
