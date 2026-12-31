import { api } from "@/lib/api/contracts";
import { listenbrainzKonto, meistgehoert } from "@/lib/personal/listenbrainz-konto";
import { frage, neuerSeed, send, spieleKonzert, type Gespielt, type KonzertAntwort } from "./client";
import { KONZERT_MIN, MEISTGEHOERT, MEISTGEHOERT_MAX, type QuelleId } from "./schema";
import { RICHTUNG_NAME, type Richtung } from "./richtung";
import { holen } from "@/lib/net/holen";
import { settings } from "@/lib/settings";

type Wunsch = { minuten: number; seed: string; richtungen: readonly Richtung[] };

/**
 * Setlist planen lassen. Sind deine meistgehörten Songs dabei, holt sie der Browser bei ListenBrainz und schickt Titel und
 * Künstler mit (nicht den Benutzernamen). Fehlen sie, entsteht ein gemeinsames Konzert aus den übrigen Quellen.
 */
async function planen(ids: readonly QuelleId[], opts: Wunsch, signal: AbortSignal, fetchImpl: typeof fetch) {
  const { richtungen, ...rest } = opts;

  const nurLesen = ([id, ...mit]: readonly QuelleId[]) =>
    frage(
      api.playlistKonzert,
      {
        id: id!,
        ...(mit.length ? { mit: mit.join(",") } : {}),
        ...(richtungen.length ? { richtungen: richtungen.join(",") } : {}),
        ...rest,
      },
      { signal, fetch: fetchImpl },
    );
  if (!ids.includes(MEISTGEHOERT.id)) return nurLesen(ids);

  const konto = await listenbrainzKonto(settings.getState().listenbrainz);
  const songs = konto ? meistgehoert(konto, MEISTGEHOERT_MAX) : [];
  const andere = ids.filter((id) => id !== MEISTGEHOERT.id);
  if (songs.length >= KONZERT_MIN)
    return send(
      api.playlistKonzertMeistgehoert,
      { ids: [...ids], ...rest, richtungen: [...richtungen], meistgehoert: songs },
      fetchImpl,
    );
  if (!andere.length)
    return {
      ok: false as const,
      error: konto
        ? "ListenBrainz kennt noch zu wenige Songs, die du mehrmals gehört hast."
        : "ListenBrainz antwortet gerade nicht – versuch es in ein paar Minuten noch einmal.",
    };
  const r = await nurLesen(andere);
  return r.ok ? { ...r, data: { ...r.data, quellen: [...r.data.quellen, { id: MEISTGEHOERT.id, songs: 0 }] } } : r;
}

const NICHT_ERREICHBAR = "Die Musikrichtungen lassen sich gerade nicht nachschlagen.";
const zuWenig = (n: number, richtungen: readonly Richtung[]) =>
  `${n ? `Nur ${n === 1 ? "1 Song" : `${n} Songs`}` : "Kein Song"} aus ${richtungen.map((r) => RICHTUNG_NAME[r]).join(" und ")} gefunden, es braucht mindestens drei.`;

/** Zwischenstand: `sucht` = so viele Künstler schlägt der Server noch nach, solange wächst die Setlist */
export type SetlistStand = {
  plan?: KonzertAntwort;
  sucht?: number;
  fehler?: string;
  kuenstler?: KonzertAntwort["kuenstler"];
};

/** planen, bis alle Musikrichtungen bekannt sind: Der Server schafft je Anfrage nur einen Teil der Künstler */
export async function* setlist(
  ids: readonly QuelleId[],
  wunsch: Wunsch,
  signal: AbortSignal,
  fetchImpl: typeof fetch = holen,
): AsyncGenerator<SetlistStand, void, void> {
  let vorher = Infinity;
  for (;;) {
    const r = await planen(ids, wunsch, signal, fetchImpl);
    if (signal.aborted) return;
    if (!r.ok) return yield { fehler: r.error };
    // gleich weiterfragen – aber nur, solange es vorangeht
    const offen = r.data.offen ?? 0;
    const weiter = offen > 0 && offen < vorher;
    const { songs, kuenstler } = r.data;
    if (songs.length >= KONZERT_MIN) yield { plan: r.data, sucht: weiter ? offen : 0, kuenstler };
    else if (weiter) yield { sucht: offen };
    else yield { kuenstler, fehler: offen ? NICHT_ERREICHBAR : zuWenig(songs.length, wunsch.richtungen) };
    if (!weiter) return;
    vorher = offen;
  }
}

/** so lange schlägt der Bildschirm Musikrichtungen nach, dann beginnt das Konzert mit dem, was da ist */
const SUCHE_MAX_MS = 45_000;

/**
 * Konzert ohne Ansehen planen und gleich spielen (Fernbedienung, Alexa). Ist die gewünschte Länge erreicht, wartet
 * niemand auf die übrigen Künstler. Abgebrochen (`signal`) wird nichts gespielt.
 */
export async function konzertStarten(
  id: QuelleId,
  { minuten, richtungen = [] }: { minuten: number; richtungen?: readonly Richtung[] },
  signal: AbortSignal,
  fetchImpl: typeof fetch = holen,
): Promise<Gespielt> {
  const ende = Date.now() + SUCHE_MAX_MS;
  let stand: SetlistStand = {};
  for await (stand of setlist([id], { minuten, seed: neuerSeed(), richtungen }, signal, fetchImpl)) {
    const voll = minuten > 0 && !!stand.plan && stand.plan.dauerMs >= minuten * 60_000 * 0.9;
    if (voll || Date.now() > ende) break;
  }
  if (signal.aborted) return { ok: false, text: "Inzwischen wurde etwas anderes gestartet." };
  if (stand.plan) return spieleKonzert(stand.plan, fetchImpl);
  return { ok: false, text: stand.fehler ?? "Das Nachschlagen dauert noch – gleich noch einmal versuchen." };
}
