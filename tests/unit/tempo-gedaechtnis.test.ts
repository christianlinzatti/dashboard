import { describe, expect, it } from "vitest";
import { resolveOctave } from "@/lib/audio/lock";
import { memorySchema, mergeObservation, type SongMemory } from "@/lib/song-memory/memory";
import { tempoVorab } from "@/lib/song-memory/tempo";

const gehoert = (...bpm: number[]) => bpm.reduce<SongMemory | null>((m, b) => mergeObservation(m, { drops: [], bpm: b }), null)!;

describe("Tempo im Song-Gedächtnis", () => {
  it("gleiche Messungen bestätigen einander, ein Ausrutscher wirft ein bestätigtes Tempo nicht um", () => {
    expect(gehoert(128)).toMatchObject({ bpm: 128, bpmSeen: 1 });
    expect(gehoert(128, 128.5)).toMatchObject({ bpm: 128.3, bpmSeen: 2 });
    expect(gehoert(128, 128, 85.5)).toMatchObject({ bpm: 128, bpmSeen: 1 });
    // einmal falsch gemessen: die nächste, andere Messung gilt
    expect(gehoert(119.5, 180)).toMatchObject({ bpm: 180, bpmSeen: 1 });
    // Abspielen ohne erkanntes Tempo ändert nichts
    expect(mergeObservation(gehoert(128, 128), { drops: [] })).toMatchObject({ bpm: 128, bpmSeen: 2 });
    expect(memorySchema.parse(gehoert(128, 128)).bpmSeen).toBe(2);
  });

  it("ohne Quelle: eine einzelne Messung ist nur der Startwert, erst die zweite gilt als bekannt", () => {
    expect(tempoVorab(undefined, undefined)).toEqual({ hint: undefined, start: undefined });
    expect(tempoVorab(undefined, gehoert(119.5))).toEqual({ hint: undefined, start: 119.5 });
    expect(tempoVorab(undefined, gehoert(180, 180))).toEqual({ hint: 180, start: 180 });
    // Einträge von früher (ohne Zahl) gelten als eine Messung
    expect(tempoVorab(undefined, { bpm: 128 })).toEqual({ hint: undefined, start: 128 });
  });

  it("mit Quelle: eine passende Messung ist genauer, eine unpassende gilt erst bestätigt", () => {
    expect(tempoVorab(128, undefined).hint).toBe(128);
    expect(tempoVorab(128, gehoert(127.5)).hint).toBe(127.5);
    // halbes Tempo und zwei Drittel sind derselbe Song
    expect(tempoVorab(180, gehoert(90)).hint).toBe(180);
    expect(tempoVorab(180, gehoert(119.5, 119.5)).hint).toBeCloseTo(179.3, 0);
    expect(tempoVorab(100, gehoert(128)).hint).toBe(100);
    expect(tempoVorab(100, gehoert(128, 128)).hint).toBe(128);
  });

  it("ein falsch gemessenes Tempo zieht die nächste Messung nicht mehr zu sich hin", () => {
    // echt 180, beim ersten Mal bei zwei Dritteln eingerastet; beim zweiten Mal hört das Mikrofon richtig
    const erste = gehoert(119.5);
    const zweite = resolveOctave(180, tempoVorab(undefined, erste).hint);
    expect(zweite).toBe(180);
    expect(mergeObservation(erste, { drops: [], bpm: zweite }).bpm).toBe(180);
  });
});
