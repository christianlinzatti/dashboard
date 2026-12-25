"use client";

import { useState, useSyncExternalStore } from "react";
import { Karte } from "../ui/bausteine";
import { knopf } from "../ui/stil";

type Perm = NotificationPermission | "nicht-verfuegbar";
const noSubscribe = () => () => undefined;

/**
 * Benachrichtigungen bei Verbindungsproblemen (Netz, Server, Spotify, Lampen-Bridge): nur dieses Gerät, nur wenn das
 * Dashboard im Hintergrund läuft und das Problem länger als 30 s anhält. Der Browser fragt erst nach einem Tippen.
 */
export function NotificationsSection() {
  // Stand des Browsers (auf dem Server unbekannt → „default“); nach dem Erlauben gilt die Antwort
  const browser = useSyncExternalStore<Perm>(
    noSubscribe,
    () => (typeof Notification === "undefined" ? "nicht-verfuegbar" : Notification.permission),
    () => "default",
  );
  const [answered, setPerm] = useState<Perm | null>(null);
  const perm = answered ?? browser;
  const text: Record<Perm, string> = {
    granted: "An – dieses Gerät meldet sich, wenn das Dashboard im Hintergrund die Verbindung verliert.",
    default: "Aus – noch nicht erlaubt.",
    denied: "Im Browser blockiert – über das Schloss-Symbol in der Adresszeile wieder erlauben.",
    "nicht-verfuegbar": "Dieser Browser kann keine Benachrichtigungen anzeigen (oder die Seite läuft ohne https).",
  };
  return (
    <Karte id="benachrichtigungen" titel="Benachrichtigungen bei Verbindungsproblemen" testId="notify-settings">
      <p className="text-lg" data-testid="notify-state" data-permission={perm}>
        {text[perm]}
      </p>
      <p className="text-sm text-white/60">
        Auch ohne Benachrichtigung zeigen Seitentitel und Tab-Symbol (⚠, roter bzw. gelber Punkt), wenn Netz, Server, Spotify oder
        die Lampen-Bridge gestört sind.
      </p>
      {perm === "default" && (
        <button
          type="button"
          className={`${knopf("haupt")} self-start`}
          onClick={() => void Notification.requestPermission().then(setPerm)}
          data-testid="notify-allow"
        >
          Erlauben
        </button>
      )}
    </Karte>
  );
}
