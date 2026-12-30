"use client";

import type { Choreography } from "@/lib/dance/typen";
import { STRAHLEN, strahlenAt } from "@/lib/stage/laser-show";
import { raveAt } from "@/lib/stage/rave";
import { Laserstrahlen, schlaegeSeit, zweiFarben } from "../Laserstrahlen";
import type { Frame } from "../types";

/** Techno: Laserstrahlen im Drop (lib/stage/laser-show.ts) */
export function Laserfiguren({
  choreo,
  farben,
  frameRef,
}: {
  choreo: Choreography;
  farben: readonly [string, string];
  frameRef: React.RefObject<Frame>;
}) {
  return (
    <Laserstrahlen
      anzahl={STRAHLEN}
      farben={zweiFarben(...farben)}
      standAt={() => {
        const f = frameRef.current;
        const stand = f.playing ? raveAt(choreo, f.t, f.dropMs) : null;
        if (!stand?.laser) return null;
        return {
          hell: stand.laser,
          strahlen: strahlenAt(stand.figur, schlaegeSeit(f, stand.laserAbMs, choreo.beatMs)),
          zeit: f.t / 1000,
        };
      }}
    />
  );
}
