"use client";

import { useEffect, useState } from "react";
import { istKontoName } from "@/lib/personal/konto-name";
import { pruefeKonto } from "@/lib/personal/listenbrainz-konto";
import { settings, useSettings } from "@/lib/settings";
import { Karte, Meldung } from "../ui/bausteine";
import { feld, knopf, textKnopf } from "../ui/stil";

type Stand = { art: "gut" | "fehler"; text: string } | null;

const songs = (n: number) => `${n.toLocaleString("de-DE")} ${n === 1 ? "Song" : "Songs"}`;

/** ListenBrainz-Konto verbinden: Benutzername eintippen, prüfen, merken (gilt auf allen Geräten) */
export function ListenbrainzSection() {
  useEffect(() => settings.getState().hydrate(), []);
  const name = useSettings((s) => s.listenbrainz);
  const set = useSettings((s) => s.set);
  const [eingabe, setEingabe] = useState("");
  const [busy, setBusy] = useState(false);
  const [stand, setStand] = useState<Stand>(null);

  const uebernehmen = async () => {
    const neu = eingabe.trim();
    if (!neu || !istKontoName(neu)) return setStand({ art: "fehler", text: "Das ist kein Benutzername von ListenBrainz." });
    setBusy(true);
    setStand(null);
    const r = await pruefeKonto(neu);
    setBusy(false);
    if (!r.ok && r.status === 404)
      return setStand({ art: "fehler", text: `ListenBrainz kennt „${neu}“ nicht. Stimmt die Schreibweise?` });
    set({ listenbrainz: neu });
    setEingabe("");
    setStand({
      art: "gut",
      text: !r.ok
        ? "Gespeichert. ListenBrainz antwortet gerade nicht, der Bildschirm versucht es beim nächsten Song wieder."
        : r.data
          ? `Verbunden: ${songs(r.data)} in deinem Verlauf.`
          : "Verbunden, aber dein Verlauf ist noch leer. Ist Spotify bei ListenBrainz verknüpft?",
    });
  };

  return (
    <Karte id="listenbrainz" titel="Dein ListenBrainz-Konto" testId="listenbrainz-settings">
      <p className="text-white/70">
        Zeigt, wie oft du einen Song schon gehört hast, deine Herzen, deine Woche und zuletzt Gehörtes, auch von anderen Geräten.
        Songs, die du auswendig kennst, bekommen Mitsing-Hinweise, und runde Zahlen eine Widmung.
      </p>
      {name && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 text-lg" data-testid="listenbrainz-name">
          <span>
            Verbunden mit <b>{name}</b>
          </span>
          <button
            type="button"
            className={textKnopf}
            onClick={() => {
              set({ listenbrainz: "" });
              setStand(null);
            }}
          >
            Trennen
          </button>
        </p>
      )}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void uebernehmen();
        }}
      >
        <label className="sr-only" htmlFor="listenbrainz">
          Benutzername bei ListenBrainz
        </label>
        <input
          id="listenbrainz"
          value={eingabe}
          onChange={(e) => setEingabe(e.target.value)}
          placeholder={name ? "Anderer Benutzername" : "Benutzername"}
          className={`${feld} min-w-48 flex-1`}
          maxLength={64}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          data-testid="listenbrainz-input"
        />
        <button type="submit" className={knopf()} disabled={busy || !eingabe.trim()}>
          {busy ? "Prüft …" : "Verbinden"}
        </button>
      </form>
      {stand && (
        <Meldung art={stand.art} testId="listenbrainz-meldung">
          {stand.text}
        </Meldung>
      )}
      <p className="text-sm text-white/50">
        Ein Passwort oder Schlüssel ist nicht nötig, dein Verlauf ist bei ListenBrainz öffentlich. Die Geräte fragen dort direkt
        und nur mit dem Benutzernamen. Damit ListenBrainz mitzählt, verknüpfe dort Spotify unter „Connect services“. Gilt auf
        allen Geräten ab dem nächsten Song.
      </p>
    </Karte>
  );
}
