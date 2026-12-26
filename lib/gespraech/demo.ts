import type { Folge } from "./folge";

/** Zum Ansehen und für Tests: `/?gespraech=podcast|hoerbuch&t=<ms>` */
const DEMOS: Record<Folge["art"], Folge> = {
  podcast: {
    id: "demo-podcast",
    art: "podcast",
    titel: "Folge 42: Wie klingt eine leere Halle?",
    sendung: "Hinter der Bühne",
    von: "Mira & Kai",
    coverUrl: "/demo/abendrot.svg",
    dauerMs: 52 * 60_000,
    kapitel: [
      { ab: 0, titel: "Begrüßung" },
      { ab: 4 * 60_000, titel: "Der erste Soundcheck" },
      { ab: 13 * 60_000, titel: "Warum Hallen ohne Publikum anders klingen" },
      { ab: 24 * 60_000, titel: "Pannen, die niemand bemerkt hat" },
      { ab: 38 * 60_000, titel: "Fragen aus dem Publikum" },
      { ab: 49 * 60_000, titel: "Ausblick" },
    ],
  },
  hoerbuch: {
    id: "demo-hoerbuch",
    art: "hoerbuch",
    titel: "Kapitel 7",
    sendung: "Die Nacht der Laternen",
    von: "Lena Morgenrot",
    coverUrl: "/demo/neonlicht.svg",
    dauerMs: 31 * 60_000,
    kapitel: [],
  },
};

/** Demo aus der Adresse; null im normalen Betrieb */
export function gespraechDemo(suche: string): { folge: Folge; t: number } | null {
  const q = new URLSearchParams(suche);
  const art = q.get("gespraech");
  const folge = art === "podcast" ? DEMOS.podcast : art === "hoerbuch" ? DEMOS.hoerbuch : null;
  const t = Number(q.get("t") ?? 14 * 60_000);
  return folge && { folge, t: Number.isFinite(t) && t >= 0 ? t : 0 };
}
