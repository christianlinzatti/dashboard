"use client";

import type { CSSProperties } from "react";
import { wortFarbe, wortText, zeilenFarben } from "@/lib/lyrics/rollen";
import type { LyricLine } from "@/lib/song-context/schema";
import { useSongContext } from "@/lib/song-context/store";
import { BIG, ROLLEN_KLASSE, useFill, type ModeProps } from "../shared";

/**
 * Hintergrundstimme (TTML x-bg) klein und kursiv unter der Zeile, in Klammern; ihre Wörter leuchten auf, sobald sie
 * gesungen werden.
 */
function Background({ line }: { line: LyricLine }) {
  const bgIdx = useSongContext((s) => s.derived.bgIdx);
  const song = useSongContext((s) => s.song);
  const bg = line.background;
  if (!bg) return null;
  // eigener Sänger der Hintergrundstimme: in seiner Farbe
  const own = bg.agent && song?.lyrics?.singers?.[bg.agent] ? zeilenFarben(song, { agent: bg.agent })[0] : undefined;
  const words = bg.words?.length ? bg.words.map((w) => w.text) : [bg.text];
  const paren = !/^\(/.test(words[0] ?? "");
  return (
    <span className="block text-[0.6em] font-semibold italic" data-testid="lyrics-background">
      {words.map((w, i) => (
        <span key={i} className={i <= bgIdx || !bg.words?.length ? undefined : "text-white/35"}>
          {" "}
          {paren && i === 0 ? "(" : ""}
          <span style={i <= bgIdx ? { color: own ?? "var(--c-singer)" } : undefined}>{w}</span>
          {paren && i === words.length - 1 ? ")" : ""}
        </span>
      ))}
    </span>
  );
}

/** Karaoke: ganze Zeile, Wörter füllen sich nacheinander. */
export function Karaoke({ line, wordIdx, farben, rollen }: ModeProps) {
  const fill = useFill(wordIdx);
  const style = { "--c-singer": farben[0] } as CSSProperties;
  if (!line.words?.length) {
    return (
      <p className={BIG} style={style} data-testid="lyrics-current">
        <span ref={fill} className="word-fill">
          {line.text}
        </span>
        <Background line={line} />
      </p>
    );
  }
  return (
    <p className={BIG} style={style} data-testid="lyrics-current">
      {line.words.map((w, i, all) => (
        <span
          key={i}
          className={ROLLEN_KLASSE[rollen?.[i] ?? "lead"]}
          data-rolle={rollen?.[i]}
          style={{ "--c-singer": wortFarbe(farben, i, all.length, rollen?.[i]) } as CSSProperties}
        >
          {i > 0 && " "}
          {i < wordIdx ? (
            <span style={{ color: "var(--c-singer)" }}>{wortText(w.text, rollen?.[i])}</span>
          ) : i === wordIdx ? (
            <span ref={fill} className="word-fill">
              {wortText(w.text, rollen?.[i])}
            </span>
          ) : (
            <span className="text-white/35">{wortText(w.text, rollen?.[i])}</span>
          )}
        </span>
      ))}
      <Background line={line} />
    </p>
  );
}
