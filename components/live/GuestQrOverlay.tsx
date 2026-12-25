"use client";

import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { QrCode } from "@/components/concerts/QrCode";
import { guestQr } from "@/lib/live/guest-qr";
import { STUFEN } from "@/lib/remote/stufen";
import { holen } from "@/lib/net/holen";

/**
 * Gäste-QR-Code auf dem Bildschirm (Befehl „Gäste einladen“ von der Fernbedienung): holt einen frischen Gäste-Link
 * und zeigt ihn zwei Minuten lang groß an. Antippen blendet ihn aus.
 */
export function GuestQrOverlay() {
  const until = useStore(guestQr, (s) => s.until);
  const stufe = useStore(guestQr, (s) => s.stufe);
  const [url, setUrl] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const active = until > now;

  useEffect(() => {
    if (!until) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    let alive = true;
    void holen("/api/remote/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stufe }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ url: string }>) : null))
      .then((d) => alive && setUrl(d?.url ?? null))
      .catch(() => undefined);
    return () => {
      alive = false;
      clearInterval(tick);
    };
  }, [until, stufe]);

  if (!active || !url) return null;
  return (
    <button
      type="button"
      className="pointer-events-auto absolute inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-black/80 text-white backdrop-blur"
      onClick={(e) => {
        e.stopPropagation();
        guestQr.getState().set(false);
      }}
      data-testid="guest-qr"
      data-stufe={stufe}
    >
      <p className="text-3xl font-bold">{STUFEN[stufe].frage}</p>
      <QrCode text={url} size="min(52vmin, 460px)" label="QR-Code: Fernbedienung für Gäste" />
      <p className="max-w-[70vw] text-center text-xl text-white/80">{STUFEN[stufe].qr} Ohne Anmeldung, gilt heute Abend.</p>
      <p className="text-sm text-white/50">Antippen zum Schließen · noch {Math.ceil((until - now) / 1000)} s</p>
    </button>
  );
}
