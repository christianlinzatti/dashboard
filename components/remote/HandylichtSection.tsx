"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CommandInput, Snapshot } from "@/lib/song-context/snapshot";
import {
  cleanGuestName,
  GUEST_NAME_MAX,
  guestTag,
  guestUpdateDue,
  phoneWaveAt,
  swingLevel,
  swingStep,
} from "@/lib/show/gaeste-lichter";

const NAME_KEY = "ss_gast_name";
/** so lange (ms) Drehraten sammeln, so oft (ms) auswerten */
const WINDOW_MS = 1500;
const TICK_MS = 500;
/** in der Lichtwelle: so hell bleibt der Bildschirm zwischen den Blitzen (Anteil) */
const WAVE_REST = 0.45;

type Motion = "aus" | "an" | "verweigert" | "fehlt";
type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

function readName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Dein Handylicht im Publikum (lib/show/gaeste-lichter.ts): Licht an, und du stehst als Figur mit Handylicht vorn in der
 * Menge, dein Name auf dem Schild. Schwenk das Handy (Bewegungssensor; auf dem iPhone nach Freigabe), und das Licht
 * schwenkt mit; „Jubeln!“ lässt deine Figur springen. Der Bildschirm des Handys leuchtet dabei selbst – und blitzt auf,
 * wenn die Lichtwelle (ab zwei Gästen) bei dir ankommt, im selben Takt wie dein Licht auf der Bühne.
 */
export function HandylichtSection({
  btn,
  send,
  device,
  headers,
  accent,
  wave,
  timing,
}: {
  btn: string;
  /** Befehl mit Meldung (an/aus, Jubeln) */
  send: (c: CommandInput, label: string) => void;
  device: () => string;
  headers: () => Record<string, string>;
  accent?: string;
  /** Lichtwelle aus dem Schnappschuss (Reihenfolge der Gäste, Takt) */
  wave?: Snapshot["wave"];
  /** Songzeit aus dem Schnappschuss (zum Weiterzählen zwischen den Meldungen) */
  timing?: Pick<Snapshot, "positionMs" | "isPlaying" | "updatedAt"> | null;
}) {
  const [on, setOn] = useState(false);
  const [name, setName] = useState("");
  const [motion, setMotion] = useState<Motion>("aus");
  const [swing, setSwing] = useState(0);
  const rates = useRef<Array<{ at: number; r: [number, number, number] }>>([]);
  const last = useRef<{ swing: number; at: number } | null>(null);
  const glow = useRef<HTMLDivElement>(null);
  const [tag, setTag] = useState("");
  const slot = wave && tag ? wave.slots.indexOf(tag) : -1;

  // gemerkten Namen und Geräte-Kennung erst nach dem Rendern lesen (kein localStorage auf dem Server)
  useEffect(() => {
    const t = setTimeout(() => {
      setName(readName());
      setTag(guestTag(device()));
    }, 0);
    return () => clearTimeout(t);
  }, [device]);

  // Lichtwelle: je Bild ausrechnen, wann sie bei diesem Handy ist (ohne React-Rendern)
  useEffect(() => {
    const el = glow.current;
    if (!on || slot < 0 || !wave || !timing || !el) return;
    let raf = 0;
    const frame = () => {
      const songMs = timing.positionMs + (timing.isPlaying ? Date.now() - timing.updatedAt : 0);
      const flash = phoneWaveAt(wave, tag, songMs) ?? 1;
      el.style.filter = `brightness(${(WAVE_REST + (1 - WAVE_REST) * flash).toFixed(3)})`;
      el.style.transform = `scale(${(1 + 0.04 * flash).toFixed(3)})`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      el.style.filter = "";
      el.style.transform = "";
    };
  }, [on, slot, wave, timing, tag]);

  /** leise melden (Schwenken, Lebenszeichen): ohne Meldung auf der Fernbedienung */
  const quiet = useCallback(
    (cmd: CommandInput) =>
      void fetch("/api/remote", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers() },
        body: JSON.stringify({ command: cmd }),
      }).catch(() => undefined),
    [headers],
  );

  const lightCmd = useCallback(
    (lit: boolean, s = 0): CommandInput => ({
      type: "handylicht",
      geraet: device(),
      on: lit,
      ...(lit && cleanGuestName(name) ? { name: cleanGuestName(name) } : {}),
      ...(lit ? { swing: s } : {}),
    }),
    [device, name],
  );

  // Licht an: Schwenk-Stufe auswerten und sparsam melden (Stufenwechsel, sonst jede Minute)
  useEffect(() => {
    if (!on) return;
    const listen = (e: DeviceMotionEvent) => {
      const r = e.rotationRate;
      if (!r) return;
      const now = Date.now();
      rates.current.push({ at: now, r: [r.alpha ?? 0, r.beta ?? 0, r.gamma ?? 0] });
      while (rates.current.length && now - rates.current[0]!.at > WINDOW_MS) rates.current.shift();
    };
    if (motion === "an") window.addEventListener("devicemotion", listen);
    const tick = setInterval(() => {
      const now = Date.now();
      const s = motion === "an" ? swingStep(swingLevel(rates.current.map((x) => x.r))) : 0;
      setSwing(s);
      if (guestUpdateDue(last.current, s, now)) {
        last.current = { swing: s, at: now };
        quiet(lightCmd(true, s));
      }
    }, TICK_MS);
    return () => {
      window.removeEventListener("devicemotion", listen);
      clearInterval(tick);
    };
  }, [on, motion, quiet, lightCmd]);

  const start = async () => {
    // Bewegungssensor: das iPhone fragt nur nach einer Berührung (darum hier, im Klick)
    const perm = (typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent : undefined) as MotionPermission | undefined;
    let m: Motion = typeof DeviceMotionEvent === "undefined" ? "fehlt" : "an";
    if (perm?.requestPermission) {
      try {
        m = (await perm.requestPermission()) === "granted" ? "an" : "verweigert";
      } catch {
        m = "verweigert";
      }
    }
    setMotion(m);
    setOn(true);
    last.current = { swing: 0, at: Date.now() };
    send(lightCmd(true, 0), "Dein Handylicht steht jetzt vorn in der Menge");
  };

  const stop = () => {
    setOn(false);
    setSwing(0);
    rates.current = [];
    last.current = null;
    send(lightCmd(false), "Handylicht aus");
  };

  const saveName = (v: string) => {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {
      /* privater Modus */
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4" aria-label="Dein Handylicht" data-testid="handylicht">
      <h2 className="text-lg font-bold">Dein Handylicht</h2>
      <p className="text-sm text-white/60">
        Stell dich mit deinem Handylicht vorn in die Menge – dein Name steht auf dem Schild. Schwenk das Handy, und das Licht
        schwenkt mit.
      </p>
      <label className="flex flex-col gap-1 text-sm text-white/70">
        Name fürs Schild (freiwillig)
        <input
          className="min-h-12 rounded-xl bg-white/10 px-4 text-lg text-white"
          value={name}
          maxLength={GUEST_NAME_MAX}
          onChange={(e) => saveName(e.target.value)}
          onBlur={() => on && quiet(lightCmd(true, swing))}
          data-testid="handylicht-name"
        />
      </label>
      {on ? (
        <>
          {/* das Handy leuchtet selbst: hell in der Farbe der Bühne, heller beim Schwenken */}
          <div
            ref={glow}
            className="flex h-40 flex-col items-center justify-center gap-1 rounded-2xl text-2xl font-black text-black transition-[box-shadow]"
            style={{ background: "#fffdf2", boxShadow: `0 0 ${24 + 60 * swing}px ${8 + 24 * swing}px ${accent ?? "#ffffff"}` }}
            data-testid="handylicht-an"
            data-welle={slot >= 0 ? `${slot + 1}/${wave!.slots.length}` : undefined}
          >
            {motion === "an" ? (swing > 0 ? "Schwenken! ✨" : "Schwenk dein Handy!") : "Licht an"}
            {slot >= 0 && (
              <span className="text-base font-semibold">
                🌊 Lichtwelle: du bist {slot + 1} von {wave!.slots.length}
              </span>
            )}
          </div>
          {motion === "verweigert" && (
            <p className="text-sm text-white/60">Ohne Bewegungssensor leuchtet dein Licht, schwenkt aber nicht mit.</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={btn} onClick={() => send({ type: "jubeln", geraet: device() }, "Du jubelst!")}>
              🙌 Jubeln!
            </button>
            <button type="button" className={btn} onClick={stop}>
              Licht aus
            </button>
          </div>
        </>
      ) : (
        <button type="button" className={btn} onClick={() => void start()} data-testid="handylicht-start">
          🔦 Handylicht an
        </button>
      )}
    </section>
  );
}
