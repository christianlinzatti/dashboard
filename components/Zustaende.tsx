"use client";

import { OFFLINE_TEXT } from "@/lib/net/fehlertext";
import { useNachOnline, useOnline } from "./useOnline";
import { knopf } from "./ui/stil";

/**
 * Zustände, die jede Seite kennt: lädt, leer, Fehler, offline – überall gleich benannt und gestaltet. Neue Seiten nehmen
 * diese Bausteine statt eigener „Lädt …“-Zeilen.
 */

/** Lädt noch; `zeilen` zeichnet Platzhalter in der Größe der späteren Liste */
export function Laedt({ text = "Lädt …", zeilen = 0 }: { text?: string; zeilen?: number }) {
  return (
    <div role="status" className="flex flex-col gap-2" data-testid="zustand-laedt">
      <p className="text-white/60">{text}</p>
      {Array.from({ length: zeilen }, (_, i) => (
        <div key={i} className="h-16 rounded-xl bg-white/5 motion-safe:animate-pulse" aria-hidden />
      ))}
    </div>
  );
}

/** Nichts da – mit einem Satz, wie es weitergeht */
export function Leer({ children, testId = "zustand-leer" }: { children: React.ReactNode; testId?: string }) {
  return (
    <p className="rounded-xl bg-white/5 p-4 text-white/70" data-testid={testId}>
      {children}
    </p>
  );
}

/** Laden gescheitert: Grund, Knopf für einen neuen Versuch – und von selbst, sobald das Netz wieder da ist */
export function Fehler({ text, erneut }: { text: string; erneut?: () => void }) {
  useNachOnline(erneut);
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl bg-red-950/70 p-4 ring-1 ring-red-400/40"
      data-testid="zustand-fehler"
    >
      <p className="min-w-0 flex-1 basis-48">{text}</p>
      {erneut && (
        <button type="button" className={knopf("neben", "s")} onClick={erneut}>
          Erneut versuchen
        </button>
      )}
    </div>
  );
}

/** Leiste am unteren Rand, solange das Gerät kein Netz hat */
export function OfflineHinweis() {
  if (useOnline()) return null;
  return (
    <p
      role="status"
      className="fixed inset-x-0 bottom-0 z-30 bg-amber-400 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center font-semibold text-black"
      data-testid="offline-hinweis"
    >
      {OFFLINE_TEXT}
    </p>
  );
}
