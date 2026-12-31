import { useState } from "react";
import { api } from "@/lib/api/contracts";
import { send } from "@/lib/playlists/client";
import { RICHTUNG_NAME, RICHTUNGEN, ZUORDNUNGEN, type KuenstlerRichtung, type Richtung } from "@/lib/playlists/richtung";
import { Meldung } from "../ui/bausteine";
import { feld, textKnopf } from "../ui/stil";
import { songs } from "./teile";

/**
 * Musikrichtung einzelner Künstler von Hand setzen, wenn Deezer sie anders einordnet („Westernhagen“ steht dort unter Pop).
 * Zuerst, wer im Konzert fehlt – dort sucht man meistens.
 */
export function Zuordnen({
  kuenstler,
  gewaehlt,
  geaendert,
}: {
  kuenstler: readonly KuenstlerRichtung[];
  gewaehlt: readonly Richtung[];
  /** gespeichert – das Konzert neu planen */
  geaendert: () => void;
}) {
  const [offen, setOffen] = useState(false);
  const [speichert, setSpeichert] = useState<string | null>(null);
  /** gerade geändert: gleich zeigen, das neu geplante Konzert kommt etwas später */
  const [neu, setNeu] = useState<ReadonlyMap<string, string>>(new Map());
  const [fehler, setFehler] = useState<string | null>(null);
  const dabei = (k: KuenstlerRichtung) => gewaehlt.some((r) => r === (k.eigen ?? k.automatisch));
  const gruppen = [
    { titel: "Nicht dabei", liste: kuenstler.filter((k) => !dabei(k)) },
    { titel: "Dabei", liste: kuenstler.filter(dabei) },
  ].filter((g) => g.liste.length);

  const setze = async (name: string, wert: string) => {
    setSpeichert(name);
    setNeu(new Map(neu).set(name, wert));
    const r = await send(api.playlistRichtung, { name, richtung: ZUORDNUNGEN.find((z) => z === wert) ?? null });
    setSpeichert(null);
    setFehler(r.ok ? null : r.error);
    if (r.ok) geaendert();
    else setNeu(neu);
  };

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        className={`self-start ${textKnopf}`}
        aria-expanded={offen}
        onClick={() => setOffen((o) => !o)}
        data-testid="konzert-zuordnen"
      >
        Falsch einsortiert? Künstler zuordnen
      </button>
      {fehler && <Meldung art="fehler">Nicht gespeichert: {fehler}</Meldung>}
      {offen && (
        <div className="flex max-h-96 flex-col gap-4 overflow-y-auto" data-testid="konzert-kuenstler">
          <p className="text-sm text-white/60">Gilt für alle Konzerte und bleibt in deinem Konto gespeichert.</p>
          {gruppen.map((g) => (
            <section key={g.titel} aria-label={g.titel}>
              <h4 className="mb-1 text-sm font-bold">{g.titel}</h4>
              <ul className="flex flex-col gap-1">
                {g.liste.map((k) => (
                  <li key={k.name}>
                    <label className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
                      <span className="min-w-40 flex-1">
                        <b>{k.name}</b> <span className="text-sm text-white/50">{songs(k.songs)}</span>
                      </span>
                      <select
                        className={`${feld} w-72 max-w-full`}
                        value={neu.get(k.name) ?? k.eigen ?? ""}
                        disabled={speichert !== null}
                        onChange={(e) => void setze(k.name, e.target.value)}
                      >
                        <option value="">Automatisch: {k.automatisch ? RICHTUNG_NAME[k.automatisch] : "keine davon"}</option>
                        {RICHTUNGEN.map((r) => (
                          <option key={r} value={r}>
                            {RICHTUNG_NAME[r]}
                          </option>
                        ))}
                        <option value="keine">Keine davon</option>
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
