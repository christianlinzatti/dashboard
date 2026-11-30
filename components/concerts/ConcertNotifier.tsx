"use client";

import { useEffect } from "react";
import { dueNotifications, pruneSent } from "@/lib/concerts/calendar";
import { todayLocal } from "@/lib/concerts/display";
import { reminderStore } from "@/lib/concerts/reminders";
import { localFavoriteEvents } from "@/lib/favorites-store";

const SENT_KEY = "ss_konzert_benachrichtigt";
const CHECK_MS = 60_000;

function readSent(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function show(title: string, body: string, tag: string) {
  try {
    new Notification(title, { body, tag, icon: "/icon-192.png" });
  } catch {
    // manche Browser (Android) zeigen Benachrichtigungen nur über den Service Worker
    void navigator.serviceWorker?.ready.then((r) => r.showNotification(title, { body, tag, icon: "/icon-192.png" }));
  }
}

/**
 * Benachrichtigung kurz vor angekündigten Terminen: gemerkte Konzerte (Favoriten) und die automatischen
 * Konzert-Erinnerungen im Umkreis – am Vortag und rund drei Stunden vorher, je Termin und Stufe einmal (auch über
 * Neuladen hinweg). Nur wenn der Browser Benachrichtigungen erlaubt hat (Einstellungen → Benachrichtigungen).
 */
export function ConcertNotifier() {
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    reminderStore.getState().hydrate(todayLocal());
    const check = () => {
      if (Notification.permission !== "granted") return;
      const events = [...localFavoriteEvents(), ...reminderStore.getState().list];
      const sent = readSent();
      for (const n of dueNotifications(events, Date.now(), sent)) {
        show(n.title, n.body, n.tag);
        sent.add(n.key);
      }
      try {
        localStorage.setItem(SENT_KEY, JSON.stringify(pruneSent(sent, events)));
      } catch {
        /* privater Modus: ggf. erneut */
      }
    };
    check();
    const id = setInterval(check, CHECK_MS);
    return () => clearInterval(id);
  }, []);
  return null;
}
