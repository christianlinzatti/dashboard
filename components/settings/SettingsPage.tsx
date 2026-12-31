"use client";

import { Fehler, Laedt } from "../Zustaende";
import { fehlerText, statusText } from "@/lib/net/fehlertext";
import { useEffect, useState } from "react";
import type { ArtistAvatars as AvatarMap, AvatarStyle } from "@/lib/avatars/overrides";
import { ArtistAvatars, type ArtistAvatarPatch } from "./ArtistAvatars";
import { AvatarStyleSection } from "./AvatarStyleSection";
import { QuietHoursSection } from "./QuietHoursSection";
import { AiSection } from "./AiSection";
import { CanvasSection } from "./CanvasSection";
import { StageTimeTickerSection } from "./StageTimeTickerSection";
import { ListenbrainzSection } from "./ListenbrainzSection";
import { GeschmackSection } from "./GeschmackSection";
import { ShowProfileSection } from "./ShowProfileSection";
import { CrowdSoundSection } from "./CrowdSoundSection";
import { DjSoundSection } from "./DjSoundSection";
import { NotificationsSection } from "./NotificationsSection";
import { PushSection } from "./PushSection";
import { VorschauPanel } from "./VorschauPanel";
import { SEITE_HEADER, useSettingsSync } from "./useSettingsSync";
import type { QuietHours } from "@/lib/live/quiet-hours";
import { Seite, Karte, Meldung, Anmelden } from "../ui/bausteine";
import { knopf, wahl, textKnopf, feld } from "../ui/stil";
import { holen } from "@/lib/net/holen";

type Area = { name: string; lat: number; lon: number; radiusKm: number; custom: boolean };
const RADII: Array<[number, string]> = [
  [50, "50 km"],
  [100, "100 km"],
  [200, "200 km"],
  [400, "400 km"],
  [20_000, "überall"],
];

/**
 * Einstellungen pro Spotify-Konto (gelten auf allen Geräten). Gedacht auch fürs Handy:
 * dieselbe Adresse öffnen, anmelden, Heimatort eintippen – der Kiosk übernimmt ihn beim nächsten Song.
 */
export function SettingsPage() {
  const [area, setArea] = useState<Area | null>(null);
  const [state, setState] = useState<"laden" | "bereit" | "login" | "speichert" | "fehler">("laden");
  const [ladeFehler, setLadeFehler] = useState("");
  const [versuch, setVersuch] = useState(0);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [place, setPlace] = useState("");
  const [artistAvatars, setArtistAvatars] = useState<AvatarMap>({});
  const [quietHours, setQuietHours] = useState<QuietHours | null>(null);
  const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>("gemischt");
  // Geräte-Einstellungen dieses Browsers mit dem Konto abgleichen (z. B. Publikumsgeräusche vom Handy aus)
  // … und dem Bildschirm Bescheid geben, damit er Änderungen gleich übernimmt
  useSettingsSync(true, true);

  useEffect(() => {
    let alive = true;
    holen("/api/prefs", { headers: SEITE_HEADER })
      .then(async (r) => {
        if (!alive) return;
        if (r.status === 401) return setState("login");
        if (!r.ok) throw new Error(statusText(r.status));
        const d = (await r.json()) as {
          area?: Area;
          artistAvatars?: AvatarMap;
          quietHours?: QuietHours | null;
          avatarStyle?: AvatarStyle;
        };
        if (!d.area) throw new Error("Unerwartete Antwort vom Server.");
        setArea(d.area);
        setAvatarStyle(d.avatarStyle ?? "gemischt");
        setArtistAvatars(d.artistAvatars ?? {});
        setQuietHours(d.quietHours ?? null);
        setState("bereit");
      })
      .catch((e) => {
        if (!alive) return;
        setLadeFehler(fehlerText(e));
        setState("fehler");
      });
    return () => {
      alive = false;
    };
  }, [versuch]);

  type Patch = {
    home?: string | null;
    radiusKm?: number | null;
    artistAvatar?: ArtistAvatarPatch["artistAvatar"];
    quietHours?: QuietHours | null;
    avatarStyle?: AvatarStyle;
  };
  const save = async (patch: Patch, done: string) => {
    setState("speichert");
    setMessage(null);
    try {
      const r = await holen("/api/prefs", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...SEITE_HEADER },
        body: JSON.stringify(patch),
      });
      const d = (await r.json()) as {
        area?: Area;
        artistAvatars?: AvatarMap;
        quietHours?: QuietHours | null;
        avatarStyle?: AvatarStyle;
        error?: string;
      };
      if (d.error) {
        // Meldung des Servers („… wurde nicht gefunden.“) steht für sich
        setMessage({ text: d.error, error: true });
        return setState("bereit");
      }
      if (!r.ok || !d.area) throw new Error(statusText(r.status));
      setAvatarStyle(d.avatarStyle ?? "gemischt");
      setArea(d.area);
      setArtistAvatars(d.artistAvatars ?? {});
      setQuietHours(d.quietHours ?? null);
      setMessage({ text: done });
      setPlace("");
    } catch (e) {
      setMessage({ text: `Nicht gespeichert: ${fehlerText(e)}`, error: true });
    }
    setState("bereit");
  };

  return (
    <Seite
      titel="Einstellungen"
      schmal
      testId="settings"
      wege={[
        { href: "/konzerte", text: "Konzerte", testId: "link-konzerte" },
        { href: "/", text: "Zum Dashboard" },
      ]}
    >
      <div className="sticky top-2 z-10 flex flex-col gap-2">
        <VorschauPanel stil={avatarStyle} />
        {message && (
          <Meldung art={message.error ? "fehler" : "gut"} testId="settings-message">
            {message.text}
          </Meldung>
        )}
      </div>

      {state === "laden" && <Laedt zeilen={3} />}
      {state === "fehler" && (
        <Fehler
          text={`Die Einstellungen aus deinem Konto lassen sich nicht laden. ${ladeFehler}`}
          erneut={() => {
            setState("laden");
            setVersuch((v) => v + 1);
          }}
        />
      )}
      {state === "login" && <Anmelden>. Die Einstellungen gelten dann auf allen Geräten mit diesem Konto.</Anmelden>}

      {area && (
        <Karte id="konzerte" titel="Konzerte in deiner Nähe">
          <p className="text-lg" data-testid="current-area">
            {area.name} · {area.radiusKm >= 5000 ? "überall" : `${area.radiusKm} km`}
            {!area.custom && <span className="text-white/50"> (Standard)</span>}
          </p>

          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (place.trim().length >= 2) void save({ home: place.trim() }, "Heimatort gespeichert.");
            }}
          >
            <label className="sr-only" htmlFor="place">
              Heimatort
            </label>
            <input
              id="place"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="Heimatort, z. B. Linz"
              className={`${feld} min-w-48 flex-1`}
              autoComplete="address-level2"
              data-testid="place-input"
            />
            <button type="submit" className={knopf()} disabled={state === "speichert" || place.trim().length < 2}>
              Übernehmen
            </button>
          </form>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Umkreis">
            {RADII.map(([km, label]) => (
              <button
                key={km}
                type="button"
                className={wahl(area.radiusKm === km)}
                aria-pressed={area.radiusKm === km}
                disabled={state === "speichert"}
                onClick={() => void save({ radiusKm: km }, `Umkreis: ${label}.`)}
              >
                {label}
              </button>
            ))}
          </div>

          {area.custom && (
            <button
              type="button"
              className={`${textKnopf} self-start`}
              disabled={state === "speichert"}
              onClick={() => void save({ home: null, radiusKm: null }, "Auf Standard zurückgesetzt.")}
            >
              Auf Standard zurücksetzen
            </button>
          )}
          <p className="text-sm text-white/50">
            Gilt auf allen Geräten mit diesem Spotify-Konto, auch für Alexa. Das Dashboard übernimmt die Änderung beim nächsten
            Song. Orte werden über OpenStreetMap gesucht.
          </p>
        </Karte>
      )}

      {area && (
        <QuietHoursSection
          key={quietHours ? `${quietHours.from}-${quietHours.to}` : "aus"}
          value={quietHours}
          busy={state === "speichert"}
          save={(p, done) => void save(p, done)}
        />
      )}

      {area && <AvatarStyleSection value={avatarStyle} busy={state === "speichert"} save={(p, done) => void save(p, done)} />}

      {area && <ArtistAvatars map={artistAvatars} busy={state === "speichert"} save={(p, done) => void save(p, done)} />}

      <ShowProfileSection />
      {area && <GeschmackSection />}
      <ListenbrainzSection />
      <StageTimeTickerSection />
      <CanvasSection />
      <AiSection />
      <CrowdSoundSection />
      <DjSoundSection />
      <PushSection />
      <NotificationsSection />
    </Seite>
  );
}
