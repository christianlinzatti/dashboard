"use client";

import type { CSSProperties } from "react";
import { wortFarbe, wortText } from "@/lib/lyrics/rollen";
import { ROLLEN_KLASSE, type ModeProps } from "../shared";

/** Stapel: Wörter erscheinen nacheinander in unterschiedlichen Größen (Betonung = Wortlänge, letztes Wort groß). */
export function Stack({ line, wordIdx, farben, rollen }: ModeProps) {
  const words = line.words ?? line.text.split(/\s+/).map((text) => ({ text }));
  return (
    <p
      className="flex max-w-[92vw] flex-wrap items-baseline justify-center gap-x-[4.5vmin] gap-y-[0.5vmin] leading-[1.05]"
      style={{ "--c-singer": farben[0] } as CSSProperties}
      data-testid="lyrics-current"
      aria-label={line.text}
    >
      {words.map((w, i) => {
        const rolle = rollen?.[i];
        const size =
          rolle === "crew"
            ? 4
            : rolle === "menge"
              ? 9
              : i === words.length - 1
                ? 10.5
                : w.text.length >= 7
                  ? 9
                  : w.text.length <= 3
                    ? 5.5
                    : 7.5;
        const state = i < wordIdx ? "sung" : i === wordIdx ? "now" : "next";
        return (
          <span
            key={i}
            className={`stack-word lyric-glow font-black ${rolle === "crew" ? "italic" : rolle === "menge" ? ROLLEN_KLASSE.menge : ""}`}
            data-state={state}
            data-rolle={rolle}
            style={
              {
                "--c-singer": wortFarbe(farben, i, words.length, rolle),
                fontSize: `clamp(20px, ${size}vmin, ${size * 13}px)`,
                color: state === "next" ? "rgb(255 255 255 / 0.12)" : "var(--c-singer)",
              } as CSSProperties
            }
          >
            {wortText(w.text, rolle)}
          </span>
        );
      })}
    </p>
  );
}
