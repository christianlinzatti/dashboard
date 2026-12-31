"use client";

import { useEffect, useState } from "react";
import { neuerSeed, spieleKonzert, type KonzertAntwort } from "@/lib/playlists/client";
import { RICHTUNG_NAME, RICHTUNGEN, type Richtung } from "@/lib/playlists/richtung";
import { KONZERT_LAENGEN, KONZERT_MAX, KONZERT_MIN, LIEBLINGE, MEISTGEHOERT, type QuelleId } from "@/lib/playlists/schema";
import type { EveningPhase } from "@/lib/show/evening";
import { Fehler, Laedt } from "../Zustaende";
import { knopf, wahl } from "../ui/stil";
import { planen } from "./planen";
import { Cover, dauer, songs } from "./teile";
import { Zuordnen } from "./Zuordnen";

const PHASE: Record<EveningPhase, { name: string; text: string }> = {
  auftakt: { name: "Auftakt", text: "die Band kommt auf die Bühne" },
  steigerung: { name: "Steigerung", text: "es wird wärmer" },
  durchatmen: { name: "Durchatmen", text: "Feuerzeuge raus" },
  hoehepunkt: { name: "Höhepunkt", text: "volle Show" },
  zugabe: { name: "Zugabe", text: "alle rufen noch einmal" },
};
type Phase = KonzertAntwort["songs"][number]["phase"];
/** darunter ist der Bogen eher geraten als gemessen – dann sagt die Seite das */
const GEMESSEN_GUT = 0.5;

const SAMMLUNG: Partial<Record<QuelleId, string>> = {
  [LIEBLINGE.id]: "deinen Lieblingssongs",
  [MEISTGEHOERT.id]: "deinen meistgehörten Songs",
};

/** woraus das Konzert entsteht */
export type Quelle = { id: QuelleId; name: string };

const NICHT_ERREICHBAR = "Die Musikrichtungen lassen sich gerade nicht nachschlagen.";
const zuWenig = (n: number, richtungen: readonly Richtung[]) =>
  `${n ? `Nur ${songs(n)}` : "Kein Song"} aus ${richtungen.map((r) => RICHTUNG_NAME[r]).join(" und ")} gefunden, es braucht mindestens drei.`;

/** aufeinanderfolgende Songs derselben Phase */
function abschnitte(liste: KonzertAntwort["songs"]) {
  const out: { phase: Phase; songs: { s: KonzertAntwort["songs"][number]; nr: number }[] }[] = [];
  liste.forEach((s, i) => {
    const last = out.at(-1);
    if (last && last.phase === s.phase) last.songs.push({ s, nr: i + 1 });
    else out.push({ phase: s.phase, songs: [{ s, nr: i + 1 }] });
  });
  return out;
}

/**
 * Playlist – oder mehrere zusammen – als Konzert: Das Dashboard stellt aus den Songs eine Setlist mit Spannungsbogen zusammen (nach Energie und
 * Tempo, lib/playlists/konzert.ts) und zeigt sie, bevor sie läuft. Auf der Bühne folgt die Show dann diesem Bogen.
 */
export function KonzertPlaner({
  listen,
  say,
}: {
  /** gewählte Playlists (oder die Lieblingssongs) in ihrer Reihenfolge, mindestens eine */
  listen: readonly Quelle[];
  say: (r: { ok: boolean; text: string }, titel: string) => void;
}) {
  const [minuten, setMinuten] = useState<number>(KONZERT_LAENGEN[1]);
  const [seed, setSeed] = useState(neuerSeed);
  const [versuch, setVersuch] = useState(0);
  const [richtungen, setRichtungen] = useState<readonly Richtung[]>([]);
  /** `sucht`: so viele Künstler schlägt der Server noch nach, solange wächst die Setlist */
  const [stand, setStand] = useState<{
    frage: string;
    plan?: KonzertAntwort;
    fehler?: string;
    sucht?: number;
    kuenstler?: KonzertAntwort["kuenstler"];
  } | null>(null);
  const [startet, setStartet] = useState(false);
  const ids = listen.map((p) => p.id).join(",");
  const nur = richtungen.join(",");
  const frage = `${ids}|${minuten}|${seed}|${versuch}|${nur}`;
  useEffect(() => {
    const ctrl = new AbortController();
    const wunsch = { minuten, seed, richtungen: nur ? (nur.split(",") as Richtung[]) : [] };
    void (async () => {
      let vorher = Infinity;
      for (;;) {
        const r = await planen(ids.split(",") as QuelleId[], wunsch, ctrl.signal);
        if (ctrl.signal.aborted) return;
        if (!r.ok) return setStand({ frage, fehler: r.error });
        // fehlen noch Musikrichtungen, gleich weiterfragen – aber nur, solange es vorangeht
        const offen = r.data.offen ?? 0;
        const weiter = offen > 0 && offen < vorher;
        const { songs: gefunden, kuenstler } = r.data;
        if (gefunden.length >= KONZERT_MIN) setStand({ frage, plan: r.data, sucht: weiter ? offen : 0, kuenstler });
        else if (weiter) setStand({ frage, sucht: offen });
        else
          return setStand({ frage, kuenstler, fehler: offen ? NICHT_ERREICHBAR : zuWenig(gefunden.length, wunsch.richtungen) });
        if (!weiter) return;
        vorher = offen;
      }
    })();
    return () => ctrl.abort();
  }, [ids, minuten, seed, nur, frage]);
  const laedt = stand?.frage !== frage;
  const plan = stand?.plan;
  const sucht = laedt ? 0 : (stand?.sucht ?? 0);
  const mehrere = listen.length > 1;
  // die ganze Sammlung passt meist nicht in einen Abend
  const mitLieblingen = listen.some((p) => p.id === LIEBLINGE.id);
  const nameOf = (id: string) => listen.find((p) => p.id === id)?.name;
  const fehlend = plan?.quellen.filter((q) => !q.songs).flatMap((q) => nameOf(q.id) ?? []) ?? [];
  const teile = plan ? abschnitte(plan.songs) : [];

  return (
    <div className="flex flex-col gap-4" data-testid="konzert-planer" aria-busy={laedt}>
      <p className="text-white/70">
        Aus {mehrere ? "der Auswahl" : (SAMMLUNG[listen[0]!.id] ?? "der Playlist")} wird ein Konzert: Auftakt mit Schwung,
        Höhepunkt, Verschnaufpause, großes Finale und Zugabe – die Bühne geht mit.
      </p>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Länge des Konzerts">
        {KONZERT_LAENGEN.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={minuten === m}
            className={wahl(minuten === m, "s")}
            onClick={() => setMinuten(m)}
          >
            {m ? `${m} Min.` : mitLieblingen ? `Bis ${KONZERT_MAX} Songs` : "Alle Songs"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Musikrichtung">
        <button type="button" className={wahl(!nur, "s")} aria-pressed={!nur} onClick={() => setRichtungen([])}>
          Alles
        </button>
        {RICHTUNGEN.map((r) => {
          const an = richtungen.includes(r);
          return (
            <button
              key={r}
              type="button"
              className={wahl(an, "s")}
              aria-pressed={an}
              onClick={() => setRichtungen(RICHTUNGEN.filter((x) => (x === r ? !an : richtungen.includes(x))))}
              data-testid={`konzert-richtung-${r}`}
            >
              {RICHTUNG_NAME[r]}
            </button>
          );
        })}
      </div>
      {laedt && !plan && <Laedt text="Songs ansehen und Setlist planen …" zeilen={3} />}
      {sucht > 0 && (
        <p className="text-sm text-white/70" role="status" data-testid="konzert-sucht">
          Musikrichtung von noch {sucht === 1 ? "einem Künstler" : `${sucht} Künstlern`} nachschlagen – die Setlist wächst mit.
        </p>
      )}
      {!laedt && stand?.fehler && (
        <Fehler text={`Das Konzert lässt sich nicht planen. ${stand.fehler}`} erneut={() => setVersuch((v) => v + 1)} />
      )}
      {!sucht && nur && !!stand?.kuenstler?.length && (
        <Zuordnen kuenstler={stand.kuenstler} gewaehlt={richtungen} geaendert={() => setVersuch((v) => v + 1)} />
      )}
      {plan && (
        <div className={`flex flex-col gap-4 transition-opacity ${laedt ? "opacity-50" : ""}`}>
          <p className="font-semibold" data-testid="konzert-umfang">
            {songs(plan.songs.length)} · {dauer(plan.dauerMs)}
          </p>
          {mehrere && (
            <p className="-mt-3 text-sm text-white/70" data-testid="konzert-quellen">
              {plan.quellen
                .filter((q) => q.songs > 0 && nameOf(q.id))
                .map((q) => `${q.songs} aus „${nameOf(q.id)}“`)
                .join(" · ")}
              {fehlend.length > 0 &&
                ` – von ${fehlend.map((n) => `„${n}“`).join(" und ")} ist nichts dabei (Songs nicht abrufbar oder doppelt).`}
            </p>
          )}
          {/* Spannungsbogen: ein Balken je Song (Höhe = Energie), nach Phasen getrennt; die Liste darunter nennt alle Songs */}
          <div
            className="flex h-32 items-stretch gap-3 overflow-hidden"
            role="img"
            aria-label={`Spannungsbogen: ${teile.map((t) => `${PHASE[t.phase ?? "steigerung"].name}, ${songs(t.songs.length)}`).join("; ")}`}
            data-testid="konzert-bogen"
          >
            {teile.map((t) => (
              <div
                key={t.songs[0]!.nr}
                className="flex min-w-0 flex-col gap-1.5"
                style={{ flexGrow: t.songs.length, flexBasis: 0, maxWidth: `max(5rem, ${t.songs.length * 1.65}rem)` }}
              >
                <div className="flex min-h-0 flex-1 items-end gap-0.5 border-b border-white/20">
                  {t.songs.map(({ s, nr }) => (
                    <span
                      key={nr}
                      title={`${nr}. ${s.title} – ${s.artist} · Energie ${Math.round(s.energie * 100)} %${s.gemessen ? "" : " (geschätzt)"}`}
                      className="group flex h-full max-w-6 min-w-0 flex-1 items-end"
                    >
                      <span
                        className={`w-full rounded-t transition-[height] duration-(--dauer-mittel) group-hover:brightness-125 ${s.gemessen ? "bg-spotify" : "bg-spotify/45"}`}
                        style={{ height: `${Math.max(6, s.energie * 100)}%` }}
                      />
                    </span>
                  ))}
                </div>
                <span className="hidden truncate text-xs text-white/60 sm:block">{PHASE[t.phase ?? "steigerung"].name}</span>
              </div>
            ))}
          </div>
          {plan.gemessen < 1 && plan.gemessen >= GEMESSEN_GUT && (
            <p className="text-xs text-white/50">Höhe: Energie des Songs · blass: geschätzt</p>
          )}
          {plan.gemessen < GEMESSEN_GUT && (
            <p className="text-sm text-white/60" data-testid="konzert-geschaetzt">
              {plan.gemessen === 0 ? "Für diese Songs" : "Für viele dieser Songs"} gibt es keine Angaben zu Energie und Tempo (oft
              bei ganz neuen) – der Bogen ist dort nur geschätzt.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={knopf("spotify", "s")}
              disabled={laedt || startet}
              onClick={() => {
                setStartet(true);
                void spieleKonzert(plan).then((r) => {
                  setStartet(false);
                  say(r, plan.name);
                });
              }}
              data-testid="konzert-start"
            >
              ▶ Konzert starten
            </button>
            <button
              type="button"
              className={knopf("neben", "s")}
              disabled={laedt || startet}
              onClick={() => setSeed(neuerSeed())}
              data-testid="konzert-neu"
            >
              Andere Reihenfolge
            </button>
          </div>
          <ol className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            {teile.map((t) => (
              <li key={t.songs[0]!.nr}>
                <h4 className="mb-1 text-sm font-bold">
                  {PHASE[t.phase ?? "steigerung"].name}{" "}
                  <span className="font-normal text-white/50">– {PHASE[t.phase ?? "steigerung"].text}</span>
                </h4>
                <ol className="flex flex-col">
                  {t.songs.map(({ s, nr }) => (
                    <li key={nr} className="flex items-center gap-3 px-2 py-1 text-sm" data-testid="konzert-song">
                      <span className="w-6 shrink-0 text-right tabular-nums text-white/40">{nr}</span>
                      <Cover name={s.title} imageUrl={s.imageUrl} size="size-9" />
                      <span className="min-w-0 flex-1 truncate">
                        <b>{s.title}</b> <span className="text-white/60">– {s.artist}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
