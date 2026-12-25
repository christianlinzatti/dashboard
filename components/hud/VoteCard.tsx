"use client";

import { useEffect, useMemo, useState } from "react";
import { forcedVote, tally, VOTE_RESULT_MS, zugabeVote } from "@/lib/show/zugabe-abstimmung";
import { useSongContext } from "@/lib/song-context/store";

/**
 * Zugabe-Abstimmung auf dem Bildschirm (lib/show/zugabe-abstimmung.ts): drei Songs mit Balken und Stimmen, Countdown,
 * danach der Sieger. Rechts am Rand – unten liegen gegen Songende schon „Neu für dich“ und die Künstler-Karte. Steht
 * der Sieger fest, schreiben die Laser seinen Titel oben auf die Rückwand (lib/stage/sieger-laser.ts): dann nur noch
 * eine schmale Zeile weiter unten, damit die Karte die Schrift nicht verdeckt.
 */
export function VoteCard() {
  const live = zugabeVote((s) => s.vote);
  const forced = useMemo(() => forcedVote(), []);
  const vote = forced ?? live;
  const accent = useSongContext((s) => s.song?.album.palette.accent) ?? "#ff3cac";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!vote) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [vote]);

  if (!vote || now > vote.endsAt + VOTE_RESULT_MS) return null;
  const counts = tally(vote);
  const total = counts.reduce((a, b) => a + b, 0);
  const left = Math.max(0, Math.ceil((vote.endsAt - now) / 1000));
  const decided = vote.winner !== undefined;

  return (
    <aside
      className={`info-in absolute right-[3vmin] ${decided ? "top-[44vh]" : "top-[18vh]"} flex w-[min(36vw,420px)] flex-col gap-[1.2vmin] rounded-2xl bg-black/70 p-[2.2vmin] shadow-2xl backdrop-blur-md`}
      data-testid="vote-card"
      data-state={decided ? "sieger" : "laeuft"}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[clamp(14px,2.6vmin,26px)] font-black">Zugabe-Abstimmung</h2>
        {!decided && (
          <span className="text-[clamp(14px,3vmin,30px)] font-black tabular-nums" data-testid="vote-countdown">
            {left} s
          </span>
        )}
      </div>
      {decided ? (
        <p className="text-[clamp(13px,2.4vmin,24px)]">
          Die Zugabe: <b>„{vote.options[vote.winner!]?.title}“</b>
          <span className="block text-[clamp(11px,1.8vmin,18px)] text-white/60">
            {vote.queued ? "kommt als Nächstes" : (vote.error ?? "wird eingereiht …")} · {counts[vote.winner!]} von {total}{" "}
            {total === 1 ? "Stimme" : "Stimmen"}
          </span>
        </p>
      ) : (
        <p className="text-[clamp(11px,1.8vmin,18px)] text-white/60">Stimmt auf der Fernbedienung ab!</p>
      )}
      {!decided && (
        <ol className="flex flex-col gap-[0.9vmin]">
          {vote.options.map((o, i) => {
            const share = total ? counts[i]! / total : 0;
            return (
              <li key={o.title} className="relative overflow-hidden rounded-xl bg-white/10">
                <div
                  className="absolute inset-y-0 left-0 opacity-60 transition-[width] duration-(--dauer-lang)"
                  style={{ width: `${Math.round(share * 100)}%`, background: accent }}
                />
                <div className="relative flex items-center justify-between gap-3 px-[1.4vmin] py-[0.9vmin] text-[clamp(12px,2.1vmin,21px)]">
                  <span className="truncate font-semibold">
                    {i + 1}. {o.title}
                  </span>
                  <span className="font-black tabular-nums">{counts[i]}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
