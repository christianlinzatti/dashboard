"use client";

import { useState } from "react";
import { buildIcs } from "@/lib/concerts/ics";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";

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
  const btn = "min-h-11 rounded-full px-4 font-semibold disabled:opacity-50";
  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5"
      aria-labelledby="kalender-abo"
      data-testid="calendar-export"
    >
      <h2 id="kalender-abo" className="text-xl font-bold">
        Im eigenen Kalender
      </h2>
      <p className="text-white/70">
        Gemerkte Konzerte ({events.length}) mit Ort, Ticket-Link und Erinnerung am Vortag und 3 Stunden vorher.
      </p>
      {url ? (
        <>
          <div className="flex flex-wrap gap-2">
            <a
              href={url.replace(/^https?:/, "webcal:")}
              className={`${btn} flex items-center bg-white text-black`}
              data-testid="feed-subscribe"
            >
              Im Kalender abonnieren
            </a>
            <button
              type="button"
              className={`${btn} bg-white/10`}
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
            className={`${btn} bg-white text-black`}
            disabled={busy}
            onClick={() => void run("an")}
            data-testid="feed-on"
          >
            Abo-Link erstellen
          </button>
          <button
            type="button"
            className={`${btn} bg-white/10`}
            disabled={!events.length}
            onClick={download}
            data-testid="ics-download"
          >
            Als Datei (.ics)
          </button>
        </div>
      )}
    </section>
  );
}
