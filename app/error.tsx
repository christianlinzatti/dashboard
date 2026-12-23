"use client";

import Link from "next/link";
import { ScrollPage } from "@/components/ScrollPage";
import { useNeustart } from "@/components/useNeustart";

/** Absturz einer Seite: sagt, was los ist, und lädt von selbst neu (am Bildschirm tippt niemand) */
export default function SeitenFehler({ error }: { error: unknown }) {
  const rest = useNeustart(error);
  return (
    <ScrollPage>
      <main
        className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-5 px-6 text-center text-white"
        data-testid="seite-fehler"
      >
        <h1 className="text-3xl font-bold">Da ist etwas schiefgegangen</h1>
        <p className="text-lg text-white/70" role="status">
          Diese Seite ist abgestürzt. {rest === null ? "Sie lädt gleich neu." : `Sie lädt in ${rest}\u00a0s von selbst neu.`}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="min-h-12 rounded-full bg-white px-6 font-semibold text-black"
            onClick={() => location.reload()}
          >
            Jetzt neu laden
          </button>
          <Link href="/" className="grid min-h-12 place-items-center rounded-full bg-white/10 px-6 font-semibold">
            Zur Bühne
          </Link>
        </div>
      </main>
    </ScrollPage>
  );
}
