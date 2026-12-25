"use client";

import { useState } from "react";
import { buildIcs } from "@/lib/concerts/ics";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";
import { Karte } from "../ui/bausteine";
import { knopf, linkKnopf } from "../ui/stil";

/**
 * Gemerkte Konzerte im eigenen Kalender: als Abo (geheimer Link, aktualisiert sich selbst – Google, Apple, Outlook)
 * oder einmalig als Datei.
 */
export function CalendarExport() {
  const token = useFavorites((s) => s.calendarToken);
  const events = useFavorites((s) => s.fav.events);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const url = token && typeof location !== "undefined" ? `${location.origin}/api/kalender/${token}.ics` : null;
  const run = async (mode: "an" | "neu" | "aus") => {
    setBusy(true);
    setCopied(false);
    await favoritesStore.getState().setFeed(mode);
    setBusy(false);
  };
  const download = () => {
    const blob = new Blob([buildIcs(events)], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sonic-stage-konzerte.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <Karte id="kalender-abo" titel="Im eigenen Kalender" testId="calendar-export">
      <p className="text-white/70">
        Gemerkte Konzerte ({events.length}) mit Ort, Ticket-Link und Erinnerung am Vortag und 3 Stunden vorher.
      </p>
      {url ? (
        <>
          <div className="flex flex-wrap gap-2">
            <a href={url.replace(/^https?:/, "webcal:")} className={linkKnopf("haupt")} data-testid="feed-subscribe">
              Im Kalender abonnieren
            </a>
            <button
              type="button"
              className={knopf("neben", "s")}
              onClick={() =>
                void navigator.clipboard
                  ?.writeText(url)
                  .then(() => setCopied(true))
                  .catch(() => undefined)
              }
            >
              {copied ? "Kopiert ✓" : "Link kopieren"}
            </button>
          </div>
          <p className="break-all text-sm text-white/50" data-testid="feed-url">
            {url}
          </p>
          <p className="text-sm text-white/60">
            Der Link ist geheim – wer ihn hat, sieht deine gemerkten Konzerte.{" "}
            <button type="button" className="underline" disabled={busy} onClick={() => void run("neu")}>
              Neuer Link
            </button>{" "}
            ·{" "}
            <button type="button" className="underline" disabled={busy} onClick={() => void run("aus")} data-testid="feed-off">
              Abo ausschalten
            </button>
          </p>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={knopf("haupt", "s")}
            disabled={busy}
            onClick={() => void run("an")}
            data-testid="feed-on"
          >
            Abo-Link erstellen
          </button>
          <button
            type="button"
            className={knopf("neben", "s")}
            disabled={!events.length}
            onClick={download}
            data-testid="ics-download"
          >
            Als Datei (.ics)
          </button>
        </div>
      )}
    </Karte>
  );
}
