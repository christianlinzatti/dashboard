import type { EveningPhase } from "@/lib/show/evening";
import type { SeltenerMoment } from "@/lib/show/protokoll";
import type { SongStatic } from "@/lib/song-context/schema";
import type { Tanzstil } from "@/lib/song-context/tanzstil";
import { planArmInArm } from "@/lib/stage/arminarm";
import { songGenres } from "@/lib/stage/band";
import { planCypher } from "@/lib/stage/cypher";
import { istDeutschrock } from "@/lib/song-context/genres";
import { planKreistanz } from "@/lib/stage/kreistanz";
import { planLineDance } from "@/lib/stage/linedance";
import { paarArtOf, planPaartanz, type PaarArt } from "@/lib/stage/paartanz";
import { planRudern } from "@/lib/stage/rudern";
import { planPolonaise } from "@/lib/stage/polonaise";
import { rng } from "./rng";
import type { Phrase } from "./typen";

/**
 * Was die ganze Crew zusammen tanzt: Kreistanz in Folk-Songs, Polonaise in Schlagern, Line Dance in Countrysongs, Paartanz, Arm in Arm im
 * Deutschrock oder Rudern, Cypher im Rap. Je Song höchstens eins davon, jedes mit eigener Zufallsfolge.
 */
export function planTaenze(
  song: SongStatic,
  phrases: readonly Phrase[],
  {
    barMs,
    ids,
    ruhig,
    busy,
    genres,
    stil,
    rap,
    phase,
    heute,
    force,
  }: {
    barMs: number;
    /** wer mittanzt, der Lead zuerst */
    ids: string[];
    ruhig: boolean;
    busy: ReadonlyArray<{ startMs: number; endMs: number } | null | undefined | false>;
    genres: string[];
    /** Walzer oder Tango: die Crew tanzt nur das */
    stil: Tanzstil | null | undefined;
    rap: boolean;
    phase: EveningPhase | undefined;
    /** seltene Momente: was heute schon lief, kommt nicht noch einmal (Zufall auf 1) */
    heute: (art: SeltenerMoment, roll: number) => number;
    /** zum Ansehen (Demos) */
    force: {
      kreistanz?: boolean;
      polonaise?: boolean;
      linedance?: boolean;
      paartanz?: boolean | PaarArt;
      deutschrock?: boolean;
      rap?: boolean;
      rudern?: boolean;
    };
  },
) {
  const gruppe = { ids, ruhig, busy };
  const wuerfel = (name: string) => rng(`${song.trackKey}:${name}`);
  const kreistanz = stil
    ? null
    : planKreistanz(phrases, barMs, {
        ...gruppe,
        genres: songGenres(song),
        roll: wuerfel("kreistanz").next(),
        force: force.kreistanz,
      });
  // Polonaise in Schlagern (auch nach dem Songtyp), wenn sie nicht schon im Kreis tanzen
  const polonaise =
    // zum Ansehen des Paartanzes
    kreistanz || stil || (force.paartanz && !force.polonaise)
      ? null
      : planPolonaise(phrases, barMs, { ...gruppe, genres, roll: wuerfel("polonaise").next(), force: force.polonaise });
  const linedance =
    kreistanz || polonaise || stil
      ? null
      : planLineDance(phrases, barMs, {
          ...gruppe,
          genres: songGenres(song),
          roll: wuerfel("linedance").next(),
          force: force.linedance,
        });
  // Paartanz im Walzer und im Tango, auch in ruhigen – und Discofox im Schlager, Rock’n’Roll in seinem Genre, wenn die Crew dort nichts
  // anderes tanzt
  const paarArt =
    stil === "tango" ? "tango" : typeof force.paartanz === "string" ? force.paartanz : paarArtOf(genres, barMs, ruhig);
  const paartanz =
    stil === "walzer" || stil === "tango" || (!stil && paarArt && !kreistanz && !polonaise && !linedance)
      ? planPaartanz(phrases, barMs, {
          ...gruppe,
          art: stil === "walzer" ? undefined : paarArt,
          // mitten im Song in den Walzer gewechselt: davor ist es zu spät, und gleich danach stünde das Paar schon auf seinem Platz
          busy: [...busy, { startMs: 0, endMs: song.memory?.dreier?.abMs ?? 0 }],
          roll: wuerfel("paartanz").next(),
          force: !!force.paartanz,
        })
      : null;
  const nichts = !stil && !kreistanz && !polonaise && !linedance && !paartanz;
  const deutschrock = !stil && (force.deutschrock || istDeutschrock(genres));
  // … ein Mal am Abend setzen sich alle hin und rudern
  const rudern =
    (deutschrock || force.rudern) && nichts
      ? planRudern(phrases, barMs, {
          ...gruppe,
          phase,
          zeilen: song.lyrics && song.lyrics.quality !== "plain" ? song.lyrics.lines : [],
          roll: heute("rudern", wuerfel("rudern").next()),
          force: force.rudern,
        })
      : null;
  // … sonst ein Refrain Arm in Arm (auch in Balladen)
  const arminarm =
    deutschrock && nichts && !rudern
      ? planArmInArm(phrases, barMs, { ids, busy, roll: wuerfel("arminarm").next(), force: force.deutschrock })
      : null;
  // Rap: einer nach dem anderen in die Mitte
  const cypher =
    ((rap && !ruhig) || force.rap) && nichts && !arminarm && !rudern
      ? planCypher(phrases, barMs, { ids, busy, zufall: wuerfel("cypher"), force: force.rap })
      : null;
  return { deutschrock, kreistanz, polonaise, linedance, paartanz, arminarm, cypher, rudern };
}
