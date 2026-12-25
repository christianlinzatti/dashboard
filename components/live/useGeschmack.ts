"use client";

import { useEffect } from "react";
import { holen } from "@/lib/net/holen";
import { settings, useSettings } from "@/lib/settings";
import { berichtAus, geschmackSchema, geschmackStore, SKIP_BIS } from "@/lib/show/geschmack";
import { songContext } from "@/lib/song-context/store";
import { EINSTELLUNGEN_EVENT } from "../settings/useSettingsSync";

/** Lief so lange nichts mehr, war der Wechsel kein Überspringen, sondern ein neuer Anfang */
const PAUSE_MS = 15_000;

/**
 * Regie lernt deinen Geschmack (lib/show/geschmack.ts): lädt den Stand des Kontos und meldet nach jedem Song, was gefallen
 * hat. Wirkt ab dem nächsten Song. Ausgeschaltet: weder laden noch melden.
 */
export function useGeschmack(enabled: boolean) {
  const an = useSettings((s) => s.lernen) && enabled;
  useEffect(() => {
    if (!an) return;
    let alive = true;
    const { setStand, beginne, notiere, hole } = geschmackStore.getState();
    const frage = async (init: RequestInit) => {
      try {
        const r = await holen("/api/geschmack", { cache: "no-store", ...init });
        if (!r.ok) return;
        const p = geschmackSchema.safeParse(((await r.json()) as { geschmack?: unknown }).geschmack);
        if (p.success && alive) setStand(p.data);
      } catch {
        /* Gelerntes ist optional */
      }
    };
    const laden = () => void frage({});
    laden();

    const beginn = Date.now();
    let seit = beginn;
    let position = 0;
    let dauer = 0;
    /** zuletzt Musik gehört (Uhrzeit) */
    let gespielt = 0;
    const melde = (gewechselt: boolean, beacon = false) => {
      const s = hole();
      if (!s) return;
      const uebersprungen = gewechselt && dauer > 0 && position < SKIP_BIS * dauer && Date.now() - gespielt < PAUSE_MS;
      const b = berichtAus(s, { uebersprungen, gehoertMs: gespielt ? gespielt - seit : 0 });
      if (!b) return;
      const body = JSON.stringify(b);
      if (beacon) navigator.sendBeacon("/api/geschmack", new Blob([body], { type: "application/json" }));
      else void frage({ method: "POST", headers: { "Content-Type": "application/json" }, body });
    };
    const offSong = songContext.subscribe((s) => {
      const song = s.song;
      if (!song || s.frozen || song.trackKey.startsWith("demo-")) return;
      if (geschmackStore.getState().laufend?.trackKey !== song.trackKey) {
        melde(true);
        beginne(song.trackKey);
        seit = Date.now();
        gespielt = 0;
      }
      position = s.positionMs;
      dauer = song.track.durationMs;
      if (s.playback.isPlaying) gespielt = Date.now();
    });
    // Bühne von Hand (Steuerleiste, Handy, Alexa, /einstellungen): es zählt, was am Songende steht
    const offWahl = settings.subscribe((s, prev) => {
      if (s.stage === prev.stage || s.changedAt <= beginn) return;
      const gewaehlt = s.stage === "auto" ? undefined : s.stage;
      notiere(songContext.getState().song?.trackKey, () => ({ gewaehlt }));
    });
    const weg = () => melde(false, true);
    window.addEventListener("pagehide", weg);
    window.addEventListener(EINSTELLUNGEN_EVENT, laden);
    return () => {
      alive = false;
      offSong();
      offWahl();
      window.removeEventListener("pagehide", weg);
      window.removeEventListener(EINSTELLUNGEN_EVENT, laden);
      hole();
      setStand(null);
    };
  }, [an]);
}
