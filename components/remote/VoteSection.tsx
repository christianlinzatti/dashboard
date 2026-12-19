"use client";

import { useState } from "react";
import type { CommandInput, Snapshot } from "@/lib/song-context/snapshot";
import { VOTE_RESULT_MS } from "@/lib/show/zugabe-abstimmung";

/**
 * Zugabe-Abstimmung auf der Fernbedienung (lib/show/zugabe-abstimmung.ts): solange der Bildschirm abstimmen lässt, je
 * Song ein Knopf mit den bisherigen Stimmen; die eigene Wahl ist markiert und lässt sich bis zum Ende ändern.
 */
export function VoteSection({
  vote,
  now,
  send,
  device,
}: {
  vote: NonNullable<Snapshot["vote"]>;
  now: number;
  send: (c: CommandInput, label: string) => void;
  device: () => string;
}) {
  const [mine, setMine] = useState<{ id: string; option: number } | null>(null);
  if (now > vote.endsAt + VOTE_RESULT_MS) return null;
  const open = vote.winner === undefined && now <= vote.endsAt;
  const left = Math.max(0, Math.ceil((vote.endsAt - now) / 1000));
  const chosen = mine?.id === vote.id ? mine.option : null;

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/10 p-4" aria-label="Zugabe-Abstimmung" data-testid="remote-vote">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Welcher Song wird die Zugabe?</h2>
        {open && <span className="font-black tabular-nums">{left} s</span>}
      </div>
      {vote.winner !== undefined && (
        <p className="text-white/80">
          Gewonnen hat <b>„{vote.options[vote.winner]?.title}“</b>.
        </p>
      )}
      {vote.options.map((o, i) => (
        <button
          key={o.title}
          type="button"
          disabled={!open}
          aria-pressed={chosen === i}
          className={`flex min-h-14 items-center justify-between gap-3 rounded-xl px-4 text-left text-lg font-semibold ${
            chosen === i || vote.winner === i ? "bg-white text-black" : "bg-white/10"
          } disabled:opacity-70`}
          onClick={() => {
            setMine({ id: vote.id, option: i });
            send({ type: "stimme", abstimmung: vote.id, wahl: i, geraet: device() }, `Deine Stimme: „${o.title}“`);
          }}
          data-testid={`remote-vote-${i}`}
        >
          <span className="truncate">{o.title}</span>
          <span className="tabular-nums">{vote.counts[i] ?? 0}</span>
        </button>
      ))}
    </section>
  );
}
