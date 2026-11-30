"use client";

import { useEffect } from "react";

/**
 * Meldet den Service Worker an (public/sw.js): Startseite, Einstellungen und die zuletzt geladenen Songdaten bleiben
 * bei Verbindungsproblemen verfügbar. Nur im fertigen Build (beim Entwickeln stören zwischengespeicherte Seiten) und
 * nur in sicherer Umgebung (https oder localhost). `?sw=aus` meldet ihn ab und leert seine Caches.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !window.isSecureContext) return;
    if (new URLSearchParams(location.search).get("sw") === "aus") {
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
      void caches.keys().then((ks) => ks.filter((k) => k.startsWith("ss-")).forEach((k) => void caches.delete(k)));
      return;
    }
    // nach dem Laden, damit der Start der Bühne nicht warten muss
    const register = () => void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
