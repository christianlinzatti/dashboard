"use client";

import { useState } from "react";
import { QrCode } from "@/components/concerts/QrCode";
import { gastStufen, STANDARD_STUFE, STUFEN, type GastStufe } from "@/lib/remote/stufen";
import { Karte } from "../ui/bausteine";
import { knopf, wahl, textKnopf } from "../ui/stil";
import { holen } from "@/lib/net/holen";

/**
 * Gäste einladen (nur mit Konto): wählen, was der Link erlaubt, ihn mit QR-Code erzeugen, teilen, auf dem Bildschirm
 * zeigen – und alle Gäste-Links wieder ungültig machen. Die Stufe steckt im Link: wer mehr darf, bekommt einen
 * anderen. Gäste brauchen kein Spotify-Konto; ihre Befehle führt der Bildschirm aus.
 */
export function GuestSection({ onShowOnScreen }: { onShowOnScreen: (stufe: GastStufe) => void }) {
  const [stufe, setStufe] = useState<GastStufe>(STANDARD_STUFE);
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const create = async () => {
    const r = await holen("/api/remote/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stufe }),
    }).catch(() => null);
    if (!r?.ok) return setNote("Gäste-Link konnte nicht erzeugt werden.");
    setLink((await r.json()) as { url: string; expiresAt: number });
    setNote(null);
  };

  const share = async () => {
    if (!link) return;
    try {
      if (navigator.share) await navigator.share({ title: "Sonic Stage – Fernbedienung", url: link.url });
      else {
        await navigator.clipboard.writeText(link.url);
        setNote("Link kopiert ✓");
      }
    } catch {
      /* Teilen abgebrochen */
    }
  };

  const revoke = async () => {
    if (!confirm("Alle bisherigen Gäste-Links ungültig machen? Gäste müssen dann einen neuen QR-Code scannen.")) return;
    const r = await holen("/api/remote/guest", { method: "DELETE" }).catch(() => null);
    setLink(null);
    setNote(r?.ok ? "Alle Gäste-Links sind ungültig." : "Zurücksetzen fehlgeschlagen.");
  };

  return (
    <Karte id="gaeste" titel="Gäste einladen" dicht testId="remote-guests">
      <p className="text-white/70">Gäste machen ohne Spotify-Konto mit. Was darf, wer diesen Link öffnet? Er gilt 12 Stunden.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Was Gäste dürfen">
        {gastStufen.map((s) => (
          <button
            key={s}
            type="button"
            className={wahl(s === stufe, "s")}
            aria-pressed={s === stufe}
            onClick={() => {
              setStufe(s);
              // der gezeigte Link trägt noch die alte Stufe
              setLink(null);
            }}
            data-testid={`guest-stufe-${s}`}
          >
            {STUFEN[s].label}
          </button>
        ))}
      </div>
      <p className="text-sm text-white/60" aria-live="polite" data-testid="guest-darf">
        {STUFEN[stufe].darf}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={knopf("neben", "gross")} onClick={() => void create()} data-testid="guest-create">
          Link + QR-Code
        </button>
        <button
          type="button"
          className={knopf("neben", "gross")}
          onClick={() => onShowOnScreen(stufe)}
          data-testid="guest-on-screen"
        >
          QR auf dem Bildschirm
        </button>
      </div>
      {link && (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-white/5 p-3" data-testid="guest-link">
          <QrCode text={link.url} size="min(70vw, 260px)" label="QR-Code: Fernbedienung für Gäste" />
          <p className="text-sm text-white/60">
            {STUFEN[stufe].label} · gültig bis{" "}
            {new Date(link.expiresAt).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })} Uhr
          </p>
          <button type="button" className={knopf("neben", "gross")} onClick={() => void share()}>
            Link teilen
          </button>
        </div>
      )}
      {note && (
        <p role="status" className="text-sm text-white/80">
          {note}
        </p>
      )}
      <button
        type="button"
        className={`${textKnopf} self-start text-sm`}
        onClick={() => void revoke()}
        data-testid="guest-revoke"
      >
        Alle Gäste-Links ungültig machen
      </button>
    </Karte>
  );
}
