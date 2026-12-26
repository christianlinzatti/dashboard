"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useStore } from "zustand";
import { kapitelBei, type Folge } from "@/lib/gespraech/folge";
import { gespraechStore, stelleVon, type Gespraech } from "@/lib/gespraech/store";
import { displayPower } from "@/lib/live/display-power";
import { fehlerText } from "@/lib/net/fehlertext";
import { holen } from "@/lib/net/holen";
import { ErrorBoundary } from "../ErrorBoundary";
import { formatTime } from "../hud/labels";
import { nachladbar } from "../live/nachladbar";
import { POLL_NOW_EVENT } from "../spotify/useSpotifySync";

export const Gespraechsszene = nachladbar("Gesprächsbühne", () => import("./Szene").then((m) => m.default));

const RUHIGE_BEWEGUNG = "(prefers-reduced-motion: reduce)";
const wenigerBewegung = (melde: () => void) => {
  const m = window.matchMedia(RUHIGE_BEWEGUNG);
  m.addEventListener("change", melde);
  return () => m.removeEventListener("change", melde);
};

/** so viele Kapitel stehen zugleich in der Liste (auf 1024×600 passt nicht mehr) */
const SICHTBAR = 6;
const TASTEN_MS = 6000;

/** Podcast oder Hörbuch: ruhige Gesprächsbühne statt Konzert – Cover, Kapitel und Fortschritt, sonst nichts */
export function GespraechBuehne({ g }: { g: Gespraech }) {
  const { folge } = g;
  const ruhig = useSyncExternalStore(
    wenigerBewegung,
    () => window.matchMedia(RUHIGE_BEWEGUNG).matches,
    () => true,
  );
  const bildschirmAn = useStore(displayPower, (s) => s.on);
  const [bereit, setBereit] = useState(false);
  const zeit = useCallback(() => {
    const { jetzt } = gespraechStore.getState();
    return jetzt ? stelleVon(jetzt, performance.now()) : 0;
  }, []);
  // Uhr der Oberfläche: einmal je Sekunde genügt
  const [stelle, setStelle] = useState(g.positionMs);
  useEffect(() => {
    const tick = () => setStelle(zeit());
    const erste = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(erste);
      clearInterval(id);
    };
  }, [zeit, g]);
  const mitText = folge.kapitel.length > 0 || !!folge.text;
  const szene = useMemo(
    // angehalten steht die Szene ohnehin: dann kostet sie auch nichts
    () =>
      bildschirmAn && (
        <Gespraechsszene
          folge={folge}
          zeit={zeit}
          mittig={!mitText}
          still={ruhig || !g.laeuft || !!g.fest}
          onBereit={setBereit}
        />
      ),
    [bildschirmAn, folge, zeit, ruhig, g.laeuft, g.fest, mitText],
  );
  const anteil = folge.dauerMs ? Math.min(1, stelle / folge.dauerMs) : 0;
  return (
    <section
      className="absolute inset-0 isolate overflow-hidden bg-[radial-gradient(ellipse_at_35%_40%,#4a2f28_0%,#1a1011_70%)] text-white"
      data-testid="gespraech"
      data-art={folge.art}
      data-szene={bereit}
      data-laeuft={g.laeuft}
      aria-label={folge.art === "hoerbuch" ? "Hörbuch" : "Podcast"}
    >
      <div
        className="absolute inset-0 -z-10 transition-opacity duration-(--dauer-mittel)"
        style={{ opacity: bereit ? (g.laeuft ? 1 : 0.55) : 0 }}
        aria-hidden
      >
        <ErrorBoundary label="Gesprächsbühne" fallback={null} onError={() => setBereit(false)}>
          {szene}
        </ErrorBoundary>
      </div>
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(12_7_8/0.92)_0%,rgb(12_7_8/0.55)_22%,transparent_42%)]" />
      {mitText && (
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_left,rgb(12_7_8/0.8)_0%,rgb(12_7_8/0.55)_30%,transparent_48%)]" />
      )}

      <Kapitelliste folge={folge} stelle={stelle} />

      <div className="burnin-drift absolute inset-x-0 bottom-0 flex flex-col gap-[1.6vmin] px-[4vmin] pb-[3vmin]">
        <div className="max-w-[58vw]">
          <p className="text-[clamp(13px,2.2vmin,24px)] font-semibold text-amber-300" data-testid="gespraech-sendung">
            {folge.sendung}
            {folge.von && <span className="font-normal text-white/60"> · {folge.von}</span>}
          </p>
          <h1
            className="line-clamp-2 text-[clamp(20px,4.4vmin,48px)] leading-tight font-bold text-balance"
            data-testid="gespraech-titel"
          >
            {folge.titel}
          </h1>
        </div>
        <div className="flex items-center gap-[2vmin] text-[clamp(11px,1.9vmin,20px)] text-white/70 tabular-nums">
          <span data-testid="gespraech-stelle">{g.laeuft ? zeitText(stelle) : `Pause · ${zeitText(stelle)}`}</span>
          <div className="relative h-[0.9vmin] min-h-1 flex-1 rounded-full bg-white/15">
            <div className="absolute inset-0 overflow-hidden rounded-full">
              <div className="h-full origin-left rounded-full bg-amber-300" style={{ transform: `scaleX(${anteil})` }} />
            </div>
            {folge.kapitel
              .filter((k) => k.ab > 0)
              .map((k) => (
                <span
                  key={k.ab}
                  className="absolute inset-y-0 w-[2px] bg-black/60"
                  style={{ left: `${(k.ab / folge.dauerMs) * 100}%` }}
                  aria-hidden
                />
              ))}
          </div>
          <span>noch {zeitText(Math.max(0, folge.dauerMs - stelle))}</span>
        </div>
      </div>
      <Tasten g={g} zeit={zeit} />
    </section>
  );
}

/** Zeit mit Stunden, sobald es welche gibt */
function zeitText(ms: number): string {
  const h = Math.floor(ms / 3600_000);
  if (!h) return formatTime(ms);
  const m = Math.floor((ms % 3600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Kapitel rund um das laufende; ohne Kapitel der Anfang des Begleittexts */
function Kapitelliste({ folge, stelle }: { folge: Folge; stelle: number }) {
  const { kapitel, text } = folge;
  const jetzt = kapitelBei(kapitel, stelle);
  if (!kapitel.length)
    return text ? (
      <p
        className="burnin-drift absolute top-[6vmin] right-[4vmin] line-clamp-[9] w-[32vw] text-[clamp(13px,2.3vmin,25px)] leading-relaxed text-white/75"
        data-testid="gespraech-text"
      >
        {text}
      </p>
    ) : null;
  const ab = Math.max(0, Math.min(jetzt - 1, kapitel.length - SICHTBAR));
  return (
    <ol
      className="burnin-drift absolute top-[6vmin] right-[4vmin] flex w-[32vw] flex-col gap-[1.4vmin]"
      aria-label="Kapitel"
      data-testid="gespraech-kapitel"
    >
      {kapitel.slice(ab, ab + SICHTBAR).map((k, i) => {
        const nr = ab + i;
        const aktiv = nr === jetzt;
        return (
          <li
            key={k.ab}
            className={`flex gap-[1.4vmin] text-[clamp(13px,2.3vmin,25px)] leading-snug ${aktiv ? "font-bold text-white" : nr < jetzt ? "text-white/40" : "text-white/70"}`}
            aria-current={aktiv || undefined}
          >
            <span className={`w-[4.4em] shrink-0 text-right tabular-nums ${aktiv ? "text-amber-300" : ""}`}>
              {zeitText(k.ab)}
            </span>
            <span className="line-clamp-2">{k.titel}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Steuerung nach einer Berührung: 15 Sekunden zurück, Pause, 30 Sekunden vor */
function Tasten({ g, zeit }: { g: Gespraech; zeit: () => number }) {
  const [an, setAn] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const aus = useRef<ReturnType<typeof setTimeout>>(undefined);
  const weg = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const zeige = () => {
      setAn(true);
      clearTimeout(aus.current);
      aus.current = setTimeout(() => setAn(false), TASTEN_MS);
    };
    window.addEventListener("pointerdown", zeige);
    return () => {
      window.removeEventListener("pointerdown", zeige);
      clearTimeout(aus.current);
      clearTimeout(weg.current);
    };
  }, []);
  const schicke = async (aktion: string, body?: object) => {
    const text = await holen(`/api/player/${aktion}`, {
      method: "POST",
      ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    })
      .then(async (r) =>
        r.ok ? null : (((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Steuerung fehlgeschlagen."),
      )
      .catch((e: unknown) => fehlerText(e));
    if (text) {
      setMeldung(text);
      clearTimeout(weg.current);
      weg.current = setTimeout(() => setMeldung(null), 4000);
    }
    window.dispatchEvent(new Event(POLL_NOW_EVENT));
  };
  const springe = (um: number) =>
    schicke("seek", { positionMs: Math.round(Math.min(g.folge.dauerMs - 1000, Math.max(0, zeit() + um))) });
  const taste =
    "grid min-h-14 min-w-14 place-items-center rounded-full bg-black/55 px-5 text-[clamp(15px,2.6vmin,26px)] font-semibold backdrop-blur active:bg-white/25";
  return (
    <>
      {meldung && (
        <p
          role="status"
          className="absolute top-[6vmin] left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/80 px-5 py-2 text-[clamp(13px,2.2vmin,22px)]"
        >
          {meldung}
        </p>
      )}
      <div
        className={`absolute top-1/2 left-[34vw] flex -translate-1/2 gap-4 transition-opacity duration-(--dauer-mittel) ${an ? "opacity-100" : "pointer-events-none opacity-0"}`}
        aria-hidden={!an}
        data-testid="gespraech-tasten"
      >
        <button type="button" className={taste} onClick={() => void springe(-15_000)} aria-label="15 Sekunden zurück">
          −15 s
        </button>
        <button
          type="button"
          className={taste}
          onClick={() => void schicke(g.laeuft ? "pause" : "play")}
          aria-label={g.laeuft ? "Pause" : "Abspielen"}
        >
          {g.laeuft ? "⏸" : "▶"}
        </button>
        <button type="button" className={taste} onClick={() => void springe(30_000)} aria-label="30 Sekunden vor">
          +30 s
        </button>
      </div>
    </>
  );
}
