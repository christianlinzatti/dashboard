"use client";

import { istGemeinsam } from "@/lib/lyrics/rollen";
import type { SecondLine } from "@/lib/lyrics/second-line";
import type { LyricLine, SongStatic } from "@/lib/song-context/schema";
import type { ModeProps } from "../shared";
import { Karaoke } from "./Karaoke";
import { SecondLineView } from "./SecondLineView";

const LINE = "[&>p]:text-[clamp(24px,5.6vmin,72px)]";

/**
 * Duett: Sänger links/rechts in ihren Farben; der gerade Singende ist hell, der andere zeigt seine letzte Zeile.
 * Singen beide zusammen, leuchten beide Namen und die Zeile steht in der Mitte (Farbverlauf von einem zum anderen) –
 * ebenso Zeilen, die keinem der beiden gehören.
 */
export function Duet({
  song,
  lines,
  lineIdx,
  view,
  gap,
  second,
}: {
  song: SongStatic;
  lines: LyricLine[];
  lineIdx: number;
  view: ModeProps | null;
  gap: React.ReactNode;
  second: SecondLine | null;
}) {
  const singers = song.lyrics?.singers ?? {};
  const agents = [...new Set(lines.map((l) => l.agent).filter((a): a is string => !!a && !!singers[a]))].slice(0, 2);
  // nur bereits begonnene Zeilen (vor der ersten Zeile: nichts)
  const lastOf = (agent: string) => [...lines.slice(0, lineIdx + 1)].reverse().find((l) => l.agent === agent);
  const together = !!view && istGemeinsam(song, view.line);
  const middle = !!view && !agents.includes(view.line.agent ?? "");
  const current = view && (
    <div className={LINE}>
      <Karaoke {...view} />
      {second && <SecondLineView line={view.line} second={second} color={view.farben[0]!} />}
    </div>
  );
  return (
    <div className="grid w-full grid-cols-2 items-end gap-[4vmin]" data-testid="lyrics-duet">
      {agents.map((agent, side) => {
        const artist = song.artists.find((a) => a.spotifyId === singers[agent]);
        const active = view?.line.agent === agent;
        return (
          <div
            key={agent}
            className={`flex flex-col gap-[1vmin] ${side === 0 ? "items-start text-left" : "items-end text-right"}`}
          >
            <span
              className="rounded-full px-3 py-0.5 text-[clamp(11px,1.9vmin,20px)] font-bold text-black"
              style={{ background: artist?.color, opacity: active || together ? 1 : 0.4 }}
              data-active={active || together ? "true" : "false"}
            >
              {artist?.name}
            </span>
            {active
              ? current
              : !middle && (
                  <p className="text-[clamp(16px,3.4vmin,40px)] font-semibold text-white/30">{lastOf(agent)?.text ?? ""}</p>
                )}
          </div>
        );
      })}
      {middle && (
        <div className="col-span-2" data-testid="lyrics-together">
          {current}
        </div>
      )}
      {!view && <div className="col-span-2">{gap}</div>}
    </div>
  );
}
