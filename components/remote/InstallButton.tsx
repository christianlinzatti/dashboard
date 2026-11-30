"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const noSubscribe = () => () => undefined;

/**
 * Fernbedienung als App auf den Startbildschirm: Android/Chrome über die Installationsabfrage des Browsers, auf dem
 * iPhone mit Anleitung (Safari bietet keine Abfrage). Als App geöffnet verschwindet der Hinweis.
 */
export function InstallButton({ btn }: { btn: string }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [done, setDone] = useState(false);
  const standalone = useSyncExternalStore(
    noSubscribe,
    () => window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches,
    () => true,
  );
  const ios = useSyncExternalStore(
    noSubscribe,
    () => /iPhone|iPad|iPod/.test(navigator.userAgent),
    () => false,
  );

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const onInstalled = () => setDone(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone || done || (!prompt && !ios)) return null;
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4" data-testid="remote-install">
      <h2 className="text-lg font-bold">Als App aufs Handy</h2>
      {prompt ? (
        <button
          type="button"
          className={btn}
          onClick={async () => {
            await prompt.prompt();
            if ((await prompt.userChoice).outcome === "accepted") setDone(true);
            setPrompt(null);
          }}
        >
          Fernbedienung installieren
        </button>
      ) : (
        <p className="text-white/70">
          In Safari unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“ – die Fernbedienung startet dann wie eine App.
        </p>
      )}
    </section>
  );
}
