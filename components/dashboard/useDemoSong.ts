"use client";

import { useEffect } from "react";
import { fixtures } from "@/lib/song-context/fixtures";
import { demoAnders, type DemoAnders } from "@/lib/song-context/demo-song";
import { forcedStruktur } from "@/lib/song-context/abschnitte";
import { forcedEinsen } from "@/lib/song-memory/eins-im-song";
import { songContext } from "@/lib/song-context/store";
import { applyAvatarStyle, castWith, type AvatarStyle } from "@/lib/avatars/overrides";
import { avatarById } from "@/lib/avatars/catalog";

/** Demo-Container: Song-Kontext aus einer Fixture laden; mit `t` (ms) eingefroren (Screenshots, Tests) */
export function useDemoSong(opts: DemoAnders & { demo?: string; t?: number; castIds?: string[]; avatarStyle?: AvatarStyle }) {
  const { demo, t, castIds, avatarStyle, bpm, richtung, remix, doubletime } = opts;
  useEffect(() => {
    if (!demo) return;
    const vorlage = fixtures[demo];
    if (!vorlage) return;
    const fx = demoAnders(vorlage, { bpm, richtung, remix, doubletime });
    const s = songContext.getState();
    const cast = castIds?.length ? castWith(fx, castIds, new Set(avatarById.keys())) : fx;
    s.setSong(forcedEinsen(forcedStruktur({ ...cast, ...(applyAvatarStyle(cast, avatarStyle) ?? {}) })));
    s.setFrozen(t !== undefined);
    s.setPlayback({ isPlaying: t === undefined, positionMs: t ?? 0, updatedAt: performance.now() });
    s.setLive({ bpm: fx.music.bpmHint ?? 120 });
    s.tick(performance.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Liste als Text verglichen
  }, [demo, t, castIds?.join(","), avatarStyle, bpm, richtung, remix, doubletime]);
}
