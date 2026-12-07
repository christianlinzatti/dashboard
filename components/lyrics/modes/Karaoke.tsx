"use client";

import type { CSSProperties } from "react";
import { markBackground } from "@/lib/lyrics/director";
import type { LyricLine } from "@/lib/song-context/schema";
import { useSongContext } from "@/lib/song-context/store";
import { BIG, singerColor, useFill, type ModeProps } from "../shared";

/**
 * Hintergrundstimme (TTML x-bg) klein und kursiv hinter der Zeile, in Klammern; ihre Wörter leuchten auf, sobald sie
 * gesungen werden.
 */
function Background({ line }: { line: LyricLine }) {
  const bgIdx = useSongContext((s) => s.derived.bgIdx);
  const song = useSongContext((s) => s.song);
  const bg = line.background;
  if (!bg) return null;
  // eigener Sänger der Hintergrundstimme: in seiner Farbe
  const own = bg.agent && song?.lyrics?.singers?.[bg.agent] ? singerColor(song, { ...line, agent: bg.agent }) : undefined;
  const words = bg.words?.length ? bg.words.map((w) => w.text) : [bg.text];
  const paren = !/^\(/.test(words[0] ?? "");
  return (
    <span className="text-[0.6em] font-semibold italic" data-testid="lyrics-background">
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
export function Karaoke({ line, wordIdx, color }: ModeProps) {
  const fill = useFill(wordIdx);
  const style = { "--c-singer": color } as CSSProperties;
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
      {markBackground(line.words).map((w, i) => (
        <span key={i} className={w.bg ? "text-[0.6em] font-semibold italic" : undefined}>
          {i > 0 && " "}
          {i < wordIdx ? (
            <span style={{ color: "var(--c-singer)" }}>{w.text}</span>
          ) : i === wordIdx ? (
            <span ref={fill} className="word-fill">
              {w.text}
            </span>
          ) : (
            <span className="text-white/35">{w.text}</span>
          )}
        </span>
      ))}
      <Background line={line} />
    </p>
  );
}
