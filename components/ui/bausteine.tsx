import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ScrollPage } from "../ScrollPage";
import { karte, linkKnopf, spotifyLink } from "./stil";

/** Gerüst einer Bedienseite: scrollt, eine Spalte, oben Titel und Wege zu anderen Seiten */
export function Seite({
  titel,
  wege = [],
  kopf,
  schmal,
  breit,
  testId,
  children,
  ...rest
}: {
  /** ohne Titel (Künstler: der Name steht mit Bild im Inhalt) nur die Wege */
  titel?: ReactNode;
  wege?: ReadonlyArray<{ href: string; text: string; testId?: string }>;
  /** rechts im Kopf, z. B. Etiketten zum Verbindungsstand */
  kopf?: ReactNode;
  schmal?: boolean;
  /** Seiten mit Kacheln nebeneinander (Playlists) */
  breit?: boolean;
  testId: string;
} & Omit<ComponentProps<"main">, "className">) {
  return (
    <ScrollPage>
      <main
        className={`mx-auto flex min-h-dvh flex-col gap-6 px-4 py-8 text-white ${schmal ? "max-w-xl" : breit ? "max-w-5xl" : "max-w-2xl"}`}
        data-testid={testId}
        {...rest}
      >
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          {titel && <h1 className="text-3xl font-bold">{titel}</h1>}
          {kopf}
          {wege.length > 0 && (
            <nav className="flex flex-wrap gap-2">
              {wege.map((w) => (
                <Link key={w.href} href={w.href} className={linkKnopf()} data-testid={w.testId}>
                  {w.text}
                </Link>
              ))}
            </nav>
          )}
        </header>
        {children}
      </main>
    </ScrollPage>
  );
}

/** Karte mit Überschrift – ein Thema auf einer Bedienseite. `dicht` für die Fernbedienung (viele Karten, kleines Handy) */
export function Karte({
  titel,
  id,
  dicht,
  rechts,
  testId,
  children,
}: {
  titel: ReactNode;
  /** verbindet Karte und Überschrift, auch Sprungziel */
  id: string;
  dicht?: boolean;
  /** neben der Überschrift, z. B. ein Link „verwalten“ */
  rechts?: ReactNode;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <section className={karte(dicht)} aria-labelledby={id} data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className={`font-bold ${dicht ? "text-lg" : "text-xl"}`}>
          {titel}
        </h2>
        {rechts}
      </div>
      {children}
    </section>
  );
}

const MELDUNG = { info: "bg-slate-700/95", gut: "bg-emerald-700/95", fehler: "bg-red-700/95" } as const;

/** Rückmeldung auf eine Aktion („Gespeichert.“); Ladefehler mit neuem Versuch: `Fehler` aus `components/Zustaende.tsx` */
export function Meldung({
  art,
  als: Tag = "p",
  testId,
  children,
  ...rest
}: { art: keyof typeof MELDUNG; als?: "p" | "li"; testId?: string; children: ReactNode } & { "data-state"?: string }) {
  return (
    <Tag role="status" className={`rounded-xl p-3 shadow-lg transition ${MELDUNG[art]}`} data-testid={testId} {...rest}>
      {children}
    </Tag>
  );
}

/** Hinweis statt Inhalt, z. B. weil etwas fehlt oder zuerst passieren muss */
export function Hinweis({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <p className="rounded-xl bg-white/10 p-4" data-testid={testId}>
      {children}
    </p>
  );
}

/** ohne Konto geht es nicht: „Für den Kalender mit Spotify anmelden. …“ */
export function Anmelden({
  zweck = "Bitte zuerst",
  testId,
  children,
}: {
  zweck?: string;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <Hinweis testId={testId}>
      {zweck}{" "}
      <a href="/api/auth/login" className={spotifyLink}>
        mit Spotify anmelden
      </a>
      {children ?? "."}
    </Hinweis>
  );
}
