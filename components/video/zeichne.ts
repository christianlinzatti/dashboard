import { advance } from "@react-three/fiber";
import { songContext } from "@/lib/song-context/store";
import { aufnahmeStore, type Auftrag } from "@/lib/video/aufnahme";
import { kodierer, kodiererWahl, VIDEO_BREITE, VIDEO_FPS, VIDEO_HOEHE } from "@/lib/video/kodierer";
import { VIDEO_MS } from "@/lib/video/moment";

const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** so lange darf die Bühne zum Laden brauchen (Pi mit kaltem Speicher) */
const LADEN_MS = 90_000;
/** nachdem die Figuren stehen: Zeit für Wandbilder und Shader */
const EINSCHWINGEN_MS = 2000;

/**
 * Zeichnet die 15 Sekunden Bild für Bild: Songzeit setzen, die Bühne genau einmal zeichnen lassen, Bild an den Kodierer.
 * Wie lange das dauert, ist egal – das Video läuft trotzdem mit 30 Bildern je Sekunde. Der Blitz (Stroboskop) bleibt weg:
 * wer das Video bekommt, konnte ihn nicht abschalten.
 */
export async function zeichne(
  { vorlage, vonMs, bilder: kurz }: Auftrag,
  fortschritt: (anteil: number) => void,
  signal: AbortSignal,
) {
  const wahl = await kodiererWahl();
  if (!wahl) throw new Error("Dieser Browser kann keine Videos schreiben.");
  const ende = Date.now() + LADEN_MS;
  while (document.body.getAttribute("data-stage-ready") !== "true") {
    if (signal.aborted) throw new Error("abgebrochen");
    if (Date.now() > ende) throw new Error("Die Bühne ist nicht rechtzeitig fertig geworden.");
    await warte(100);
  }
  await warte(EINSCHWINGEN_MS);
  // ab jetzt nur noch unsere Bilder und unsere Uhr: Übergänge laufen im Video so schnell wie auf der Bühne, egal wie
  // lange ein Bild zum Zeichnen braucht – und zwei Aufnahmen derselben Stelle sind gleich
  aufnahmeStore.setState({ takt: true });
  await warte(50);

  const ziel = document.createElement("canvas");
  ziel.width = VIDEO_BREITE;
  ziel.height = VIDEO_HOEHE;
  const ctx = ziel.getContext("2d", { alpha: false })!;
  const { track, artists } = vorlage.song;
  const zeile = `${track.title} · ${artists.map((a) => a.name).join(", ")}`;
  const bilder = kurz ?? Math.round((VIDEO_MS / 1000) * VIDEO_FPS);
  const enc = kodierer(wahl);
  try {
    for (let i = 0; i < bilder; i++) {
      if (signal.aborted) throw new Error("abgebrochen");
      const s = songContext.getState();
      s.setPlayback({ positionMs: vonMs + (i * 1000) / VIDEO_FPS });
      s.tick(performance.now());
      // React übernimmt, was sich mit der Songzeit ändert (Abschnitt, Wandbild), erst danach wird gezeichnet
      await warte(0);
      const buehne = document.querySelector<HTMLCanvasElement>('[data-testid="stage"] canvas');
      if (!buehne) throw new Error("Die 3D-Bühne ist nicht da.");
      advance((i + 1) / VIDEO_FPS);
      ctx.drawImage(buehne, 0, 0, VIDEO_BREITE, VIDEO_HOEHE);
      ebenen(ctx);
      beschrifte(ctx, zeile);
      await enc.bild(ziel);
      if (i % 5 === 0) fortschritt(i / bilder);
    }
    return await enc.fertig();
  } finally {
    enc.ab();
  }
}

/** Was auf dem Bildschirm über der 3D-Bühne liegt (StageOverlays): Dunkel vor dem Einsatz, Leuchtanzüge */
function ebenen(ctx: CanvasRenderingContext2D) {
  const dunkel = Number(document.querySelector<HTMLElement>("[data-ebene=blackout]")?.style.opacity || 0);
  if (dunkel > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, dunkel);
    // wie der Verlauf dort: Ellipse 38 % × 55 % um die Bühnenmitte
    ctx.translate(VIDEO_BREITE * 0.5, VIDEO_HOEHE * 0.52);
    ctx.scale(VIDEO_BREITE * 0.38, VIDEO_HOEHE * 0.55);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, "rgba(0,0,0,0.25)");
    g.addColorStop(0.75, "rgba(0,0,0,0.92)");
    ctx.fillStyle = g;
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
  const neon = document.querySelector<HTMLCanvasElement>("[data-ebene=neon]");
  if (neon?.width && neon.height) ctx.drawImage(neon, 0, 0, VIDEO_BREITE, VIDEO_HOEHE);
}

/** Titel und Künstler klein am unteren Rand; der Bildnachweis des Wandfotos gehört dazu, sobald es zu sehen ist */
function beschrifte(ctx: CanvasRenderingContext2D, zeile: string) {
  const g = ctx.createLinearGradient(0, VIDEO_HOEHE * 0.82, 0, VIDEO_HOEHE);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.7)");
  ctx.fillStyle = g;
  ctx.fillRect(0, VIDEO_HOEHE * 0.82, VIDEO_BREITE, VIDEO_HOEHE * 0.18);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = "600 26px system-ui, sans-serif";
  ctx.fillText(zeile, 40, VIDEO_HOEHE - 34, VIDEO_BREITE - 280);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText("Sonic Stage", VIDEO_BREITE - 40, VIDEO_HOEHE - 34);
  const nachweis = document.querySelector('[data-testid="wall-photo-credit"]')?.textContent;
  if (!nachweis) return;
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText(nachweis, VIDEO_BREITE - 40, VIDEO_HOEHE - 66, VIDEO_BREITE * 0.6);
}
