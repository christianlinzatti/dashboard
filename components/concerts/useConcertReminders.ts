"use client";

import { useEffect } from "react";
import { todayLocal } from "@/lib/concerts/display";
import { reminderStore, remindersFrom, reminderToEvent } from "@/lib/concerts/reminders";
import { songContext } from "@/lib/song-context/store";
import { holen } from "@/lib/net/holen";

const SYNC_KEY = "ss_erinnerung_konto";

/** Erinnerungen ans Konto melden (für Push und Kalender-Abo) – nur wenn sich die Liste geändert hat */
async function syncToAccount() {
  const events = reminderStore.getState().list.map(reminderToEvent);
  const sig = events.map((e) => `${e.artistName}|${e.date}|${e.city}`).join(";");
  try {
    if (!events.length || localStorage.getItem(SYNC_KEY) === sig) return;
  } catch {
    /* privater Modus: trotzdem melden */
  }
  const res = await holen("/api/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ autoEvents: events }),
  }).catch(() => null);
  if (!res?.ok) return;
  try {
    localStorage.setItem(SYNC_KEY, sig);
  } catch {
    /* egal */
  }
}

/**
 * Merkt sich Konzerte im Umkreis von Künstlern, denen du folgst oder deren Song du magst (nur live, nicht in Demos),
 * und meldet sie dem Konto – so kommen sie auch per Push und ins Kalender-Abo. Konzerte und Likes/Follows kommen
 * getrennt an – deshalb bei jeder Änderung des Songs neu prüfen.
 */
export function useConcertReminders(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    return songContext.subscribe(
      (s) => s.song,
      (song) => {
        if (!song?.concerts?.length || !song.user) return;
        const today = todayLocal();
        const before = reminderStore.getState().list;
        reminderStore.getState().add(remindersFrom(song, today), today);
        if (reminderStore.getState().list !== before) void syncToAccount();
      },
      { fireImmediately: true },
    );
  }, [enabled]);
}
