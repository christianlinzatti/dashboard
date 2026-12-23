import type { Metadata } from "next";
import Link from "next/link";
import { ScrollPage } from "@/components/ScrollPage";

export const metadata: Metadata = { title: "Nicht gefunden – Sonic Stage" };

const link = "grid min-h-12 place-items-center rounded-full bg-white/10 px-6 font-semibold";

export default function NichtGefunden() {
  return (
    <ScrollPage>
      <main
        className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-5 px-6 text-center text-white"
        data-testid="seite-nicht-gefunden"
      >
        <h1 className="text-3xl font-bold">Diese Seite gibt es nicht</h1>
        <p className="text-lg text-white/70">Vielleicht ein Tippfehler in der Adresse oder ein alter Link.</p>
        <nav className="flex flex-wrap justify-center gap-3">
          <Link href="/" className={link}>
            Zur Bühne
          </Link>
          <Link href="/fernbedienung" className={link}>
            Fernbedienung
          </Link>
          <Link href="/einstellungen" className={link}>
            Einstellungen
          </Link>
        </nav>
      </main>
    </ScrollPage>
  );
}
