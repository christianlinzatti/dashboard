"use client";

import { useState } from "react";
import { normalizeLine } from "@/lib/lyrics/text";
import type { PlaylistRef } from "@/lib/playlists/schema";
import { Leer } from "../Zustaende";
import { DRUCK, feld, knopf, wahl } from "../ui/stil";
import { Cover, meta } from "./teile";

/** so viele stehen gleich da – die ganze Bibliothek schöbe alles darunter weit weg */
const ZUERST = 8;
/** ab so vielen Playlists lohnt ein Suchfeld */
const SUCHE_AB = 8;
/** mehr holt der Server nicht aus der Bibliothek (`libraryPlaylists`) */
const HOECHSTENS = 100;

type Herkunft = "alle" | "eigene" | "gefolgte";
const HERKUNFT: Record<Herkunft, { text: string; passt: (p: PlaylistRef) => boolean }> = {
  alle: { text: "Alle", passt: () => true },
  eigene: { text: "Eigene", passt: (p) => p.readable !== false },
  gefolgte: { text: "Gefolgte", passt: (p) => p.readable === false },
};
const ARTEN = Object.keys(HERKUNFT) as Herkunft[];

/** Klammern weg, ihren Inhalt behalten: „Tour (2026)“ soll man über das Jahr finden */
const suchform = (text: string) => normalizeLine(text.replace(/[()]/g, " "));

type Aktionen = {
  gesperrt: boolean;
  gemerkt: (id: string) => boolean;
  merken: (p: PlaylistRef) => void;
  spielen: (p: PlaylistRef) => void;
};

/** Playlists zum Aussuchen: Antippen spielt sie ab, der runde Knopf merkt sie. Namen brechen um (bis drei Zeilen), statt abgeschnitten zu werden. */
export function AuswahlListe({
  liste,
  testId,
  ohneQuelle,
  alle,
  gesperrt,
  gemerkt,
  merken,
  spielen,
}: { liste: readonly PlaylistRef[]; testId: string; ohneQuelle?: boolean; alle?: boolean } & Aktionen) {
  const [offen, setOffen] = useState(false);
  const zeigen = alle || offen ? liste : liste.slice(0, ZUERST);
  return (
    <>
      <ul className="-mx-2 grid grid-cols-1 gap-x-4 gap-y-1 md:grid-cols-2">
        {zeigen.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5" data-testid={testId}>
            <button
              type="button"
              className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg text-left ${DRUCK}`}
              onClick={() => spielen(p)}
              aria-label={`${p.name} abspielen`}
              data-testid={`${testId}-play`}
            >
              <Cover {...p} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-3 font-semibold leading-snug wrap-break-word">{p.name}</span>
                <span className="line-clamp-2 text-sm text-white/60 wrap-break-word">{meta(p, ohneQuelle)}</span>
              </span>
            </button>
            <button
              type="button"
              className={knopf(gemerkt(p.id) ? "favorit" : "neben", "rund")}
              disabled={gesperrt}
              onClick={() => merken(p)}
              aria-pressed={gemerkt(p.id)}
              aria-label={`${p.name} merken`}
              data-testid={`${testId}-merken`}
            >
              {gemerkt(p.id) ? "✓" : "+"}
            </button>
          </li>
        ))}
      </ul>
      {zeigen.length < liste.length && (
        <button
          type="button"
          className={`self-center ${knopf("neben", "klein")}`}
          onClick={() => setOffen(true)}
          data-testid={`${testId}-mehr`}
        >
          Alle {liste.length} zeigen
        </button>
      )}
    </>
  );
}

/** Die eigene Spotify-Bibliothek: durchsuchen, nach eigenen und gefolgten trennen */
export function Bibliothek({ liste, ...aktionen }: { liste: readonly PlaylistRef[] } & Aktionen) {
  const [suche, setSuche] = useState("");
  const [herkunft, setHerkunft] = useState<Herkunft>("alle");
  const q = suchform(suche);
  const anzahl = (h: Herkunft) => liste.filter(HERKUNFT[h].passt).length;
  const gemischt = anzahl("eigene") > 0 && anzahl("gefolgte") > 0;
  const treffer = liste.filter(
    (p) => (!gemischt || HERKUNFT[herkunft].passt(p)) && (!q || suchform(`${p.name} ${p.owner ?? ""}`).includes(q)),
  );

  if (!liste.length) return <Leer>Keine Playlists in deiner Bibliothek.</Leer>;
  return (
    <>
      <p className="text-white/70">Antippen spielt ab, + merkt sie in deiner Auswahl.</p>
      {liste.length > SUCHE_AB && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder="Playlist suchen"
            aria-label="In deiner Bibliothek suchen"
            className={`${feld} min-w-0 flex-1 basis-60`}
            data-testid="bibliothek-suche"
          />
          {gemischt && (
            <div role="group" aria-label="Welche Playlists" className="flex flex-wrap gap-2">
              {ARTEN.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={wahl(h === herkunft, "klein")}
                  aria-pressed={h === herkunft}
                  onClick={() => setHerkunft(h)}
                  data-testid={`bibliothek-${h}`}
                >
                  {HERKUNFT[h].text} {anzahl(h)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {treffer.length ? (
        <AuswahlListe liste={treffer} testId="playlist-library" ohneQuelle alle={!!q} {...aktionen} />
      ) : (
        <Leer>
          Keine Playlist passt zu „{suche}“.
          {liste.length >= HOECHSTENS && ` Durchsucht sind die ersten ${HOECHSTENS} – andere gehen oben per Link.`}
        </Leer>
      )}
    </>
  );
}
