import { useMemo } from "react";
import { gesangsFenster, mikroAt } from "@/lib/dance/blicke";
import { lipsyncTracks } from "@/lib/dance/lipsync";
import type { Choreography } from "@/lib/dance/typen";
import type { SongStatic } from "@/lib/song-context/schema";
import { armInArmAt } from "@/lib/stage/arminarm";
import { kreisAt, kreisNachbarn } from "@/lib/stage/kreistanz";
import { lineDanceAt } from "@/lib/stage/linedance";
import { paarAt, paarPartner } from "@/lib/stage/paartanz";
import { rudernAt } from "@/lib/stage/rudern";
import { polonaiseAt, vordermann } from "@/lib/stage/polonaise";
import type { Frame } from "./types";

/** Kreistanz, Polonaise, Line Dance, Paartanz und Arm in Arm fürs Bild: wer wen anfasst und wer gerade sein Mikrofon am Mund hat */
export function useGruppentanz(
  song: SongStatic,
  choreo: Choreography,
  avatarOf: (artistId: string | undefined) => string | undefined,
): (t: number, playing: boolean) => Pick<Frame, "kreis" | "polonaise" | "linedance" | "paartanz" | "arminarm"> {
  return useMemo(() => {
    const { kreistanz, polonaise, paartanz } = choreo;
    const nachbarn = kreistanz && kreisNachbarn(kreistanz);
    // die Schultern trägt jede Figur selbst ein, sie bleiben über die Bilder bestehen
    const zug = polonaise && { vor: vordermann(polonaise), schultern: {} };
    const paare = paartanz && { partner: paarPartner(paartanz), weit: paartanz.weit, schultern: {} };
    const gesang =
      nachbarn || zug || paare || choreo.arminarm
        ? [...lipsyncTracks(song, avatarOf)].map(([id, spur]) => [id, gesangsFenster(spur)] as const)
        : [];
    return (t, playing) => {
      if (!playing) return {};
      const mikro = () => Object.fromEntries(gesang.map(([id, g]) => [id, mikroAt(g, t)]));
      const kreis = kreisAt(choreo, t);
      if (nachbarn && kreis?.tanz) return { kreis: { amount: kreis.tanz, hoch: kreis.hoch, nachbarn, mikro: mikro() } };
      const schlange = polonaiseAt(choreo, t);
      if (zug && schlange?.tanz) return { polonaise: { amount: schlange.tanz, mikro: mikro(), ...zug } };
      const paar = paarAt(choreo, t);
      if (paare && paar?.tanz)
        return {
          paartanz: { amount: paar.tanz, tief: paar.tief, bogen: paar.bogen, offen: paar.offen, mikro: mikro(), ...paare },
        };
      const arm = armInArmAt(choreo, t);
      if (arm?.tanz) return { arminarm: { amount: arm.tanz, mikro: mikro() } };
      // beim Rudern gilt dasselbe wie im Line Dance: alle halten die Arme gleich, keine Einzelgesten
      const boot = rudernAt(choreo, t);
      return { linedance: lineDanceAt(choreo, t)?.tanz || boot?.crew || undefined };
    };
  }, [song, choreo, avatarOf]);
}
