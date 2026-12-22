"use client";

import { useEffect, useState } from "react";
import type { CommandInput, Snapshot } from "@/lib/song-context/snapshot";
import type { EffectKind } from "@/lib/stage/themes";
import {
  gleicheNotiz,
  MAX_NOTIZEN,
  notizenSchema,
  ORT_LABEL,
  ortLabel,
  type NotizAktion,
  type NotizOrt,
  type RegieNotiz,
} from "@/lib/show/regie-notiz";

/**
 * Regie-Notizen zum laufenden Song (lib/show/regie-notiz.ts), nur mit Konto: Ort und Aktion wählen, „Merken“. Gespeichert
 * wird direkt am Konto, der Bildschirm bekommt den neuen Stand als Befehl und wendet ihn sofort an.
 */
export function NotizSection({
  snap,
  position,
  effectLabel,
  save,
  send,
  btn,
  chip,
}: {
  snap: Pick<Snapshot, "trackKey" | "title" | "stage">;
  /** Songzeit jetzt (für „hier“) */
  position: number;
  effectLabel: Record<EffectKind, string>;
  /** direkt am Konto speichern; false, wenn es nicht geklappt hat */
  save: (body: { track: string; notizen: RegieNotiz[] }, label: string) => Promise<boolean>;
  send: (c: CommandInput, label: string) => void;
  btn: string;
  chip: (active: boolean) => string;
}) {
  const { trackKey } = snap;
  // erst nach dem Laden bedienbar – sonst überschriebe die erste Notiz die gespeicherten
  const [loaded, setLoaded] = useState<{ trackKey: string; notizen: RegieNotiz[] } | null>(null);
  const [ort, setOrt] = useState<NotizOrt | null>(null);
  // „Genau hier“: die Songzeit beim Antippen, nicht erst bei der Wahl der Aktion
  const [hier, setHier] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/regie-notizen?track=${encodeURIComponent(trackKey)}`, { cache: "no-store", signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) return;
        const p = notizenSchema.safeParse(((await r.json()) as { notizen?: unknown }).notizen);
        if (p.success && !ctrl.signal.aborted) setLoaded({ trackKey, notizen: p.data });
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [trackKey]);

  if (loaded?.trackKey !== trackKey || !snap.stage) return null;
  const { notizen } = loaded;
  const orte = snap.stage.orte ?? [];
  const label = (a: NotizAktion) => (a === "dunkel" ? "Dunkel" : effectLabel[a]);

  const change = async (next: RegieNotiz[], text: string) => {
    setBusy(true);
    const ok = await save({ track: trackKey, notizen: next }, text);
    setBusy(false);
    if (!ok) return;
    setLoaded((l) => (l?.trackKey === trackKey ? { trackKey, notizen: next } : l));
    send({ type: "regie", trackKey, notizen: next }, "Regie-Notiz an den Bildschirm");
  };
  const add = (aktion: NotizAktion) => {
    if (!ort) return;
    const n: RegieNotiz = { ort, aktion, ...(ort === "stelle" ? { ms: hier } : {}) };
    setOrt(null);
    if (notizen.some((x) => gleicheNotiz(x, n))) return;
    void change([...notizen, n], `Gemerkt: ${ortLabel(n)} – ${label(aktion)}`);
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4" aria-labelledby="notizen" data-testid="remote-notizen">
      <h2 id="notizen" className="text-lg font-bold">
        Regie-Notizen
      </h2>
      <p className="text-sm text-white/60">Gelten bei jedem Abspielen von „{snap.title}“.</p>
      {notizen.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notizen.map((n) => (
            <li
              key={`${n.ort}-${n.ms ?? ""}-${n.aktion}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-white/10 py-1 pl-4 pr-1"
            >
              <span>
                {ortLabel(n)}: <b>{label(n.aktion)}</b>
                {n.aktion !== "dunkel" && !snap.stage!.effects.includes(n.aktion) && (
                  <span className="text-sm text-white/60"> (hat diese Bühne nicht)</span>
                )}
              </span>
              <button
                type="button"
                className="min-h-12 min-w-12 rounded-full text-xl disabled:opacity-40"
                disabled={busy}
                aria-label={`Notiz entfernen: ${ortLabel(n)}, ${label(n.aktion)}`}
                onClick={() =>
                  void change(
                    notizen.filter((x) => x !== n),
                    "Notiz entfernt",
                  )
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {notizen.length < MAX_NOTIZEN && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Wo im Song?">
            {[...orte, "stelle" as const].map((o) => (
              <button
                key={o}
                type="button"
                className={chip(ort === o)}
                aria-pressed={ort === o}
                disabled={busy}
                onClick={() => {
                  setHier(Math.round(position));
                  setOrt(ort === o ? null : o);
                }}
              >
                {o === "stelle" ? "Genau hier" : ORT_LABEL[o]}
              </button>
            ))}
          </div>
          {ort && (
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Was soll passieren?">
              {(["dunkel", ...snap.stage.effects] as NotizAktion[]).map((a) => (
                <button key={a} type="button" className={btn} disabled={busy} onClick={() => add(a)}>
                  {label(a)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
