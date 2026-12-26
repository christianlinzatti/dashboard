"use client";

import { useState } from "react";
import { MOTTO_MAX, type PlaylistRef, type PlaylistStil } from "@/lib/playlists/schema";
import { PROFIL, showProfile } from "@/lib/show/profil";
import { THEMES } from "@/lib/stage/themes";
import { feld, knopf, textKnopf, wahl } from "../ui/stil";
import { themeIds } from "@/lib/show/auswahl";

/** Auswahl in einer Reihe; ganz vorn „Wie eingestellt“ (nichts Eigenes) */
function Reihe<T extends string>({
  titel,
  werte,
  gewaehlt,
  waehle,
  gesperrt,
  testId,
}: {
  titel: string;
  werte: readonly { id: T; label: string; hint?: string }[];
  gewaehlt: T | undefined;
  waehle: (id: T | undefined) => void;
  gesperrt: boolean;
  testId: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">{titel}</h4>
      <div className="flex flex-wrap gap-2" role="group" aria-label={titel}>
        {[{ id: undefined, label: "Wie eingestellt", hint: undefined }, ...werte].map((w) => (
          <button
            key={w.id ?? "auto"}
            type="button"
            className={wahl(gewaehlt === w.id, "klein")}
            aria-pressed={gewaehlt === w.id}
            title={w.hint}
            disabled={gesperrt}
            onClick={() => waehle(w.id)}
            data-testid={`${testId}-${w.id ?? "auto"}`}
          >
            {w.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const BUEHNEN = themeIds.map((id) => ({ id, label: THEMES[id].label }));
const PROFILE = showProfile.map((id) => ({ id, label: PROFIL[id].label, hint: PROFIL[id].hint }));

/** Eigene Handschrift einer gemerkten Playlist (lib/playlists/stil.ts): Bühne, Show-Profil und Motto des Abends */
export function StilWahl({
  p,
  gesperrt,
  speichere,
}: {
  p: PlaylistRef;
  gesperrt: boolean;
  speichere: (stil: PlaylistStil) => Promise<boolean>;
}) {
  const stil = p.stil ?? {};
  const [motto, setMotto] = useState(stil.motto ?? "");
  const neu = motto.trim();
  return (
    <div className="flex flex-col gap-4" data-testid="stil-wahl">
      <p className="text-white/70">
        Gilt, solange diese Playlist läuft (auch als Konzert), spätestens ab dem nächsten Song. Stellst du dabei die Bühne oder
        das Show-Profil von Hand um, gilt deine Wahl.
      </p>
      <Reihe
        titel="Bühne"
        werte={BUEHNEN}
        gewaehlt={stil.buehne}
        waehle={(buehne) => void speichere({ ...stil, buehne })}
        gesperrt={gesperrt}
        testId="stil-buehne"
      />
      <Reihe
        titel="Show-Profil"
        werte={PROFILE}
        gewaehlt={stil.profil}
        waehle={(profil) => void speichere({ ...stil, profil })}
        gesperrt={gesperrt}
        testId="stil-profil"
      />
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void speichere({ ...stil, motto: neu || undefined });
        }}
      >
        <label className="font-semibold" htmlFor={`motto-${p.id}`}>
          Motto
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={`motto-${p.id}`}
            value={motto}
            maxLength={MOTTO_MAX}
            onChange={(e) => setMotto(e.target.value)}
            placeholder="z. B. Omas 80. Geburtstag"
            className={`${feld} min-w-0 flex-1`}
            data-testid="stil-motto"
          />
          <button
            type="submit"
            className={knopf("neben", "s")}
            disabled={gesperrt || neu === (stil.motto ?? "")}
            data-testid="stil-motto-ok"
          >
            Speichern
          </button>
        </div>
        <p className="text-sm text-white/50">
          Steht beim ersten Song groß auf der Bühne, danach und in der Pause statt des Namens der Playlist. Nur auf dem Bildschirm
          – KI und Alexa erfahren es nicht.
        </p>
      </form>
      {p.stil && (
        <button
          type="button"
          className={`${textKnopf} self-start`}
          disabled={gesperrt}
          onClick={() => {
            setMotto("");
            void speichere({});
          }}
          data-testid="stil-weg"
        >
          Handschrift entfernen
        </button>
      )}
    </div>
  );
}
