"use client";

import { useEffect } from "react";
import { setHomePlace } from "@/lib/stage/daylight";
import { settings } from "@/lib/settings";
import { deviceSettingsSchema, sharedOf } from "@/lib/settings-sync";
import { holen } from "@/lib/net/holen";

/** so oft holt ein Gerät den Stand aus dem Konto (Änderungen vom Handy erreichen den Kiosk) */
export const SYNC_POLL_MS = 120_000;
/** eigene Änderungen gesammelt hochladen (mehrere Klicks hintereinander = ein Aufruf) */
const UPLOAD_DELAY_MS = 1500;
/** … von der Einstellungsseite schneller: dort schaut man auf den Bildschirm */
const UPLOAD_SEITE_MS = 400;
/** Anfragen der Einstellungsseite: der Server gibt dem Bildschirm Bescheid (Befehl „einstellungen“) */
export const SEITE_HEADER = { "x-ss-seite": "einstellungen" };
/** Der Bildschirm soll den Stand gleich neu holen (Befehl „einstellungen“) */
export const EINSTELLUNGEN_EVENT = "ss:einstellungen";

/**
 * Geräte-Einstellungen mit dem Konto abgleichen: beim Start und alle zwei Minuten (und wenn die Seite wieder sichtbar
 * wird) den Stand holen und übernehmen, wenn er jünger ist; eigene Änderungen kurz danach hochladen. Ohne Anmeldung
 * (401) oder ohne Netz bleibt alles lokal wie bisher. `seite`: Aufruf von der Einstellungsseite – der Bildschirm
 * übernimmt die Änderung dann in ein, zwei Sekunden.
 */
export function useSettingsSync(enabled: boolean, seite = false) {
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    /** jüngster Stand, den das Konto kennt (eigener Upload oder gelesen) */
    let known = 0;
    let upload: ReturnType<typeof setTimeout> | undefined;

    const pull = async () => {
      try {
        const r = await holen("/api/prefs", { cache: "no-store" });
        if (!r.ok || !alive) return;
        const body = (await r.json()) as { device?: unknown; area?: { lat?: unknown; lon?: unknown } };
        // Heimatort für die Sonnenzeiten der Bühne (Tageszeit genau für diesen Ort)
        if (typeof body.area?.lat === "number" && typeof body.area.lon === "number")
          setHomePlace({ lat: body.area.lat, lon: body.area.lon });
        const d = deviceSettingsSchema.safeParse(body.device);
        if (!d.success) return;
        known = Math.max(known, d.data.at);
        settings.getState().applyRemote(d.data.settings, d.data.at);
      } catch {
        /* offline: lokal weiter */
      }
    };
    const push = async () => {
      const s = settings.getState();
      if (s.changedAt <= known) return;
      const at = s.changedAt;
      try {
        const r = await holen("/api/prefs", {
          method: "PUT",
          headers: { "content-type": "application/json", ...(seite ? SEITE_HEADER : {}) },
          body: JSON.stringify({ device: { settings: sharedOf(s), at } }),
        });
        if (r.ok) known = Math.max(known, at);
      } catch {
        /* nächster Versuch bei der nächsten Änderung oder dem nächsten Abgleich */
      }
    };

    // erst holen, dann eigene (jüngere) Änderungen hochladen
    void pull().then(push);
    const unsub = settings.subscribe((s, prev) => {
      if (s.changedAt === prev.changedAt || s.changedAt <= known) return;
      clearTimeout(upload);
      upload = setTimeout(() => void push(), seite ? UPLOAD_SEITE_MS : UPLOAD_DELAY_MS);
    });
    const poll = setInterval(() => void pull().then(push), SYNC_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    document.addEventListener("visibilitychange", onVisible);
    const onBescheid = () => void pull();
    window.addEventListener(EINSTELLUNGEN_EVENT, onBescheid);
    return () => {
      alive = false;
      unsub();
      clearInterval(poll);
      clearTimeout(upload);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(EINSTELLUNGEN_EVENT, onBescheid);
    };
  }, [enabled, seite]);
}
