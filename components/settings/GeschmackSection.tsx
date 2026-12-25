"use client";

import { useEffect, useState } from "react";
import { fehlerText, statusText } from "@/lib/net/fehlertext";
import { holen } from "@/lib/net/holen";
import { settings, useSettings } from "@/lib/settings";
import { geschmackSchema, geschmackWorte, type Geschmack } from "@/lib/show/geschmack";
import { Fehler, Laedt, Leer } from "../Zustaende";
import { Karte } from "../ui/bausteine";
import { textKnopf, wahl } from "../ui/stil";

async function frage(method: "GET" | "DELETE"): Promise<Geschmack> {
  const r = await holen("/api/geschmack", { method, cache: "no-store" });
  if (!r.ok) throw new Error(statusText(r.status));
  return geschmackSchema.parse(((await r.json()) as { geschmack?: unknown }).geschmack);
}

/** Regie lernt deinen Geschmack: ein/aus, was sie gelernt hat, und alles vergessen. Nur mit Anmeldung. */
export function GeschmackSection() {
  useEffect(() => settings.getState().hydrate(), []);
  const on = useSettings((s) => s.lernen);
  const set = useSettings((s) => s.set);
  const [stand, setStand] = useState<Geschmack | null>(null);
  const [fehler, setFehler] = useState("");
  const [versuch, setVersuch] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    frage("GET")
      .then((g) => {
        if (!alive) return;
        setStand(g);
        setFehler("");
      })
      .catch((e) => alive && setFehler(`Das Gelernte lässt sich nicht laden. ${fehlerText(e)}`));
    return () => {
      alive = false;
    };
  }, [versuch]);

  const vergiss = async () => {
    setBusy(true);
    try {
      setStand(await frage("DELETE"));
      setFehler("");
    } catch (e) {
      setFehler(`Nicht gelöscht. ${fehlerText(e)}`);
    }
    setBusy(false);
  };

  const worte = stand && geschmackWorte(stand);
  return (
    <Karte id="geschmack" titel="Regie lernt deinen Geschmack" testId="geschmack-settings">
      <p className="text-white/70">
        Was du likst, überspringst, von Hand umstellst oder zündest, verschiebt langsam, welche Bühnen, Kamerafahrten und Effekte
        du siehst. Was Gäste drücken, zählt nicht. Gilt ab dem nächsten Song.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={wahl(on)}
          aria-pressed={on}
          onClick={() => set({ lernen: true })}
          data-testid="geschmack-an"
        >
          An
        </button>
        <button
          type="button"
          className={wahl(!on)}
          aria-pressed={!on}
          onClick={() => set({ lernen: false })}
          data-testid="geschmack-aus"
        >
          Aus
        </button>
      </div>
      {fehler ? (
        <Fehler text={fehler} erneut={() => setVersuch((v) => v + 1)} />
      ) : !stand || !worte ? (
        <Laedt />
      ) : !worte.oefter.length && !worte.seltener.length ? (
        <Leer testId="geschmack-leer">
          {stand.songs ? "Noch keine klare Vorliebe erkannt." : "Noch nichts gelernt. Das füllt sich beim Musikhören."}
        </Leer>
      ) : (
        <dl className="flex flex-col gap-2" data-testid="geschmack-worte">
          {worte.oefter.length > 0 && (
            <div>
              <dt className="text-sm text-white/50">Kommt öfter</dt>
              <dd className="text-lg">{worte.oefter.join(" · ")}</dd>
            </div>
          )}
          {worte.seltener.length > 0 && (
            <div>
              <dt className="text-sm text-white/50">Kommt seltener</dt>
              <dd className="text-lg">{worte.seltener.join(" · ")}</dd>
            </div>
          )}
        </dl>
      )}
      {!!stand?.songs && (
        <button
          type="button"
          className={`${textKnopf} self-start`}
          disabled={busy}
          onClick={() => void vergiss()}
          data-testid="geschmack-vergessen"
        >
          Alles vergessen
        </button>
      )}
      <p className="text-sm text-white/50">
        {stand?.songs ? `Aus ${stand.songs} ${stand.songs === 1 ? "Song" : "Songs"}. ` : ""}
        Im Konto liegen nur Zähler und der zuletzt gemeldete Song.
      </p>
    </Karte>
  );
}
