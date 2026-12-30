import { HAENGER_MS, messwert } from "@/lib/hardware/messung";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Hänger im laufenden Betrieb: einzelne Bilder, die viel länger dauern als die davor. `fpsFrom` rechnet sie bewusst heraus, hier werden sie
 * gesammelt – mit Songstelle und mit dem, was den Browser so lange aufgehalten hat. Nur während Musik läuft; alles bleibt im Browser, bis das
 * Debug-Panel fragt oder die Leistungsprobe (`lib/live/perf-samples.ts`) die längsten mitnimmt.
 *
 * Die Zeit eines Hängers zerfällt in drei Teile, der größte gibt den Ausschlag:
 * - `buehne`: Rechenzeit der Bühne, je Bild selbst gemessen (`FpsMeter`). Muss der Grafikchip dabei neue Shader oder Texturen annehmen, wartet
 *   das Skript darauf; das zählt mit, und was neu war, steht dabei.
 * - `skript`: anderes JavaScript, aus den langen Aufgaben (`longtask`) ohne Bühnenbild und aus der Frame-Schleife der Oberfläche
 * - `grafik`: der Rest. Der Browser hatte nichts zu rechnen oder wartete beim Übergeben des Bilds – der Grafikchip kam nicht nach.
 *   Auch hier steht dabei, was neu war.
 */
export type Ursache = "buehne" | "skript" | "grafik" | "unbekannt";
export type Umstand = "start" | "songwechsel" | "buehnenwechsel" | "stufenwechsel";

/** was auf der Bühne neu dazukam (Zahl der Shader, Texturen, Modelle) */
export type Neu = { shader: number; texturen: number; modelle: number };

export type Lage = {
  trackKey: string;
  titel: string;
  positionMs: number;
  abschnitt: SectionKind | null;
  buehne: string;
  stufe: string;
};

export type Haenger = Omit<Lage, "trackKey"> & {
  /** Uhrzeit */
  at: number;
  ms: number;
  ursache: Ursache;
  /** Aufteilung der Zeit in ms */
  teile: { buehne: number; skript: number; grafik: number };
  umstand?: Umstand;
  /** welches Skript, soweit der Browser es verrät */
  wer?: string;
  quelle?: string;
  neu?: Neu;
};

/** erst ab dem Zweieinhalbfachen des Üblichen: läuft alles gleichmäßig langsam, sagt das schon die Bildrate */
const DEUTLICH = 2.5;
const UEBLICH_AUS = 60;
/** so lange nach einem Wechsel hängt ein Hänger wohl damit zusammen */
const NACHWIRKUNG_MS = 8000;
/** lange Aufgaben meldet der Browser etwas später */
const NACHLIEFERUNG_MS = 1500;
const AUFHEBEN_MS = 5 * 60_000;
const MAX_LISTE = 60;

type Block = { von: number; bis: number };
type Skript = Block & { wer: string; quelle?: string };
type BuehnenBild = Block & { neu: Neu };
type Offen = Block & { lage: Lage; umstand?: Umstand };

const ueberlappt = (a: Block, b: Block) => Math.max(0, Math.min(a.bis, b.bis) - Math.max(a.von, b.von));

export function createHaenger(uhr: () => number = Date.now) {
  /** Abstände zwischen den Bildern, höchstens `AUFHEBEN_MS` */
  const abstaende: number[] = [];
  let summe = 0;
  let zuletzt: { t: number; lage: Lage } | null = null;
  let beginn: number | null = null;
  const wechsel: Partial<Record<Umstand, number>> = {};
  let aufgaben: Block[] = [];
  let oberflaeche: Block[] = [];
  let skripte: Skript[] = [];
  let bilder: BuehnenBild[] = [];
  const offen: Offen[] = [];
  let liste: Haenger[] = [];
  let aufgeraeumt = 0;
  /** seit der letzten Leistungsprobe */
  let neue: Haenger[] = [];
  /** meldet dieser Browser lange Aufgaben? Sonst lässt sich nur die Bühne sicher benennen */
  let kenntAufgaben = false;

  function werteAus(o: Offen): Haenger {
    const ms = o.bis - o.von;
    const meine = bilder.filter((b) => ueberlappt(b, o) > 0);
    const buehne = Math.min(
      ms,
      meine.reduce((s, b) => s + ueberlappt(b, o), 0),
    );
    // in der Aufgabe, die das Bild zeichnet, folgt auf die Bühne nur noch das Übergeben an den Grafikchip
    const andere = aufgaben.filter((a) => !meine.some((b) => (b.von + b.bis) / 2 >= a.von && (b.von + b.bis) / 2 <= a.bis));
    const kleine = oberflaeche.filter((x) => !andere.some((a) => ueberlappt(a, x) > 0));
    const skript = Math.min(
      ms - buehne,
      [...andere, ...kleine].reduce((s, a) => s + ueberlappt(a, o), 0),
    );
    const teile = { buehne, skript, grafik: ms - buehne - skript };
    const groesster = (["buehne", "skript", "grafik"] as const).reduce((a, b) => (teile[b] > teile[a] ? b : a));
    const ursache = groesster === "grafik" && !kenntAufgaben ? "unbekannt" : groesster;
    const s = skripte.filter((x) => ueberlappt(x, o) > 0).sort((a, b) => ueberlappt(b, o) - ueberlappt(a, o))[0];
    const neu = meine.reduce(
      (n, b) => ({ shader: n.shader + b.neu.shader, texturen: n.texturen + b.neu.texturen, modelle: n.modelle + b.neu.modelle }),
      { shader: 0, texturen: 0, modelle: 0 },
    );
    const { titel, positionMs, abschnitt, buehne: thema, stufe } = o.lage;
    return {
      at: Math.round(uhr() - (zuletzt ? zuletzt.t - o.bis : 0)),
      ms: Math.round(ms),
      ursache,
      teile: { buehne: Math.round(buehne), skript: Math.round(skript), grafik: Math.round(teile.grafik) },
      umstand: o.umstand,
      ...(ursache === "skript" && { wer: s?.wer ?? "Oberfläche", quelle: s?.quelle }),
      ...(ursache !== "skript" && neu.shader + neu.texturen + neu.modelle > 0 && { neu }),
      titel,
      positionMs: Math.round(positionMs),
      abschnitt,
      buehne: thema,
      stufe,
    };
  }

  /** Zeit je Bild rund um den Hänger; die Bilder danach zählen mit, sonst gäbe es gleich nach dem Start keinen Vergleich */
  function ueblich() {
    const letzte = abstaende.slice(-UEBLICH_AUS).sort((a, b) => a - b);
    return letzte[Math.floor(letzte.length / 2)] ?? 0;
  }

  function schliesseAb(jetzt: number) {
    while (offen[0] && offen[0].bis < jetzt - NACHLIEFERUNG_MS) {
      const o = offen.shift()!;
      if (o.bis - o.von <= ueblich() * DEUTLICH) continue;
      const h = werteAus(o);
      liste = [...liste, h].slice(-MAX_LISTE);
      neue = [...neue, h].slice(-MAX_LISTE);
    }
    // einmal je Sekunde wegräumen, was zu keinem offenen Hänger mehr gehören kann
    if (jetzt < aufgeraeumt + 1000) return;
    aufgeraeumt = jetzt;
    const ab = (offen[0]?.von ?? jetzt) - NACHLIEFERUNG_MS;
    const frisch = (b: Block) => b.bis >= ab;
    aufgaben = aufgaben.filter(frisch);
    oberflaeche = oberflaeche.filter(frisch);
    skripte = skripte.filter(frisch);
    bilder = bilder.filter(frisch);
  }

  function umstandBei(t: number): Umstand | undefined {
    const arten = ["start", "songwechsel", "buehnenwechsel", "stufenwechsel"] as const;
    return arten.find((a) => wechsel[a] !== undefined && t - wechsel[a] < NACHWIRKUNG_MS);
  }

  return {
    /** Ein neues Bild; `lage` ist null, solange keine Musik läuft oder die Demo angehalten ist */
    bild(t: number, lage: Lage | null) {
      if (!lage) {
        zuletzt = null;
        return;
      }
      if (beginn === null) wechsel.start = beginn = t;
      const vorher = zuletzt;
      zuletzt = { t, lage };
      if (!vorher) return;
      const neuerSong = vorher.lage.trackKey !== lage.trackKey;
      if (neuerSong) wechsel.songwechsel = t;
      else if (vorher.lage.buehne !== lage.buehne) wechsel.buehnenwechsel = t;
      else if (vorher.lage.stufe !== lage.stufe) wechsel.stufenwechsel = t;
      const ms = t - vorher.t;
      if (ms > HAENGER_MS) offen.push({ von: vorher.t, bis: t, lage: neuerSong ? lage : vorher.lage, umstand: umstandBei(t) });
      abstaende.push(ms);
      summe += ms;
      while (summe > AUFHEBEN_MS && abstaende.length > 1) summe -= abstaende.shift()!;
      schliesseAb(t);
    },
    /** Fenster war im Hintergrund: die Lücke ist kein Hänger */
    unterbrochen() {
      zuletzt = null;
    },
    buehnenbild(von: number, bis: number, neu: Neu) {
      bilder.push({ von, bis, neu });
    },
    /** Frame-Schleife der Oberfläche samt dem, was React danach sofort neu zeichnet */
    oberflaeche(von: number, bis: number) {
      if (bis - von > 4) oberflaeche.push({ von, bis });
    },
    aufgabe(von: number, dauer: number) {
      aufgaben.push({ von, bis: von + dauer });
    },
    skript(von: number, dauer: number, wer: string, quelle?: string) {
      skripte.push({ von, bis: von + dauer, wer, quelle });
    },
    kenntAufgaben() {
      kenntAufgaben = true;
    },
    /** Die letzte Minute und die letzten Hänger, neueste zuerst */
    stand() {
      const minute: number[] = [];
      for (let i = abstaende.length - 1, s = 0; i >= 0 && s < 60_000; i--) {
        minute.push(abstaende[i]!);
        s += abstaende[i]!;
      }
      const { p95, laengstes } = messwert(minute);
      return { gemessen: minute.length > 0, p95, laengstes, liste: [...liste].reverse() };
    },
    /** Für die Leistungsprobe (alle 5 Minuten): die Hänger seit der letzten, längste zuerst */
    probe() {
      const p = { p95: messwert(abstaende).p95, haenger: neue.sort((a, b) => b.ms - a.ms) };
      neue = [];
      return p;
    },
  };
}
export type HaengerStand = ReturnType<ReturnType<typeof createHaenger>["stand"]>;

export const haenger = createHaenger();

/** Eintrag aus „long-animation-frame“; TypeScript kennt ihn noch nicht */
type SkriptEintrag = {
  startTime: number;
  duration: number;
  invokerType: string;
  invoker: string;
  sourceURL: string;
  sourceCharPosition: number;
};

/** Wer hat das Skript gestartet? Die Namen im Programm sind verkürzt, der Anlass sagt mehr */
export function skriptName({ invokerType, invoker }: Pick<SkriptEintrag, "invokerType" | "invoker">): string {
  if (invokerType.endsWith("-script")) return "Programmteil gestartet";
  if (invokerType.endsWith("-promise")) return "Daten verarbeitet";
  if (invoker === "MessagePort.onmessage") return "React baut die Oberfläche um";
  if (invoker.startsWith("Worker.")) return "Ergebnis eines Hintergrundprogramms";
  if (invoker.startsWith("TimerHandler")) return "Zeitgeber";
  return invoker.slice(0, 60);
}

/** Lange Aufgaben und ihre Skripte mitschreiben, soweit der Browser sie meldet (Chromium) */
export function beobachteHaenger(): () => void {
  const alle: PerformanceObserver[] = [];
  const beobachte = (type: string, lies: (e: PerformanceEntry) => void) => {
    if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes(type)) return false;
    const o = new PerformanceObserver((l) => l.getEntries().forEach(lies));
    o.observe({ type });
    alle.push(o);
    return true;
  };
  if (beobachte("longtask", (e) => haenger.aufgabe(e.startTime, e.duration))) haenger.kenntAufgaben();
  beobachte("long-animation-frame", (e) => {
    for (const s of (e as PerformanceEntry & { scripts?: SkriptEintrag[] }).scripts ?? []) {
      // das sind die Frame-Schleifen, die messen wir selbst
      if (s.invoker === "FrameRequestCallback") continue;
      const datei = s.sourceURL.split("/").pop()?.split("?")[0];
      haenger.skript(s.startTime, s.duration, skriptName(s), datei ? `${datei}:${s.sourceCharPosition}` : undefined);
    }
  });
  const sichtbar = () => haenger.unterbrochen();
  document.addEventListener("visibilitychange", sichtbar);
  return () => {
    alle.forEach((o) => o.disconnect());
    document.removeEventListener("visibilitychange", sichtbar);
  };
}

export const URSACHE_TEXT: Record<Ursache, string> = {
  buehne: "Bühne rechnet",
  skript: "anderes JavaScript",
  grafik: "Grafikchip",
  unbekannt: "Ursache unbekannt",
};
export const UMSTAND_TEXT: Record<Umstand, string> = {
  start: "nach dem Start",
  songwechsel: "Songwechsel",
  buehnenwechsel: "Bühnenwechsel",
  stufenwechsel: "Qualitätswechsel",
};
export function neuText(n: Neu): string {
  const teil = (zahl: number, einzahl: string, mehrzahl: string) =>
    zahl > 0 ? [`${zahl} ${zahl === 1 ? einzahl : mehrzahl}`] : [];
  return `neu: ${[...teil(n.shader, "Shader", "Shader"), ...teil(n.texturen, "Textur", "Texturen"), ...teil(n.modelle, "Modell", "Modelle")].join(", ")}`;
}
