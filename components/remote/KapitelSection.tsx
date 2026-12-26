"use client";

import { kapitelBei, zeitText, type Kapitel } from "@/lib/gespraech/folge";
import { Karte } from "../ui/bausteine";

/** Kapitel der laufenden Podcast-Folge: das laufende ist markiert, ein Tipp springt hin (wenn man steuern darf) */
export function KapitelSection({
  kapitel,
  stelle,
  springe,
}: {
  kapitel: readonly Kapitel[];
  stelle: number;
  springe?: (ms: number) => void;
}) {
  const jetzt = kapitelBei(kapitel, stelle);
  return (
    <Karte id="kapitel" titel="Kapitel" dicht>
      <ol className="flex max-h-72 flex-col overflow-y-auto" data-testid="remote-kapitel">
        {kapitel.map((k, i) => (
          <li key={k.ab} aria-current={i === jetzt || undefined}>
            <button
              type="button"
              disabled={!springe}
              onClick={() => springe?.(k.ab)}
              className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left enabled:active:bg-white/10 ${i === jetzt ? "bg-white/10 font-bold" : "text-white/70"}`}
            >
              <span className="w-[4.4em] shrink-0 text-right text-sm tabular-nums">{zeitText(k.ab)}</span>
              <span className="min-w-0">{k.titel}</span>
            </button>
          </li>
        ))}
      </ol>
    </Karte>
  );
}
