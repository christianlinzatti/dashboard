/**
 * Alexa-Skill: nimmt eine geprüfte Anfrage entgegen und verteilt sie auf die Antworten (./answers) oder auf Befehle an
 * die Bühne. Das Anfrage-Schema steht in ./request, die Signaturprüfung in ./verify.
 */
import type { CommandInput, Snapshot } from "@/lib/song-context/snapshot";
import { isThemeChoice, THEMES } from "@/lib/stage/themes";
import {
  EFFECT_NAMES,
  aboutAnswer,
  artistsText,
  concertAnswer,
  eveningAnswer,
  gespraechAnswer,
  likeAnswer,
  onOff,
  playsAnswer,
  programmAnswer,
  similarAnswer,
  discoveredAnswer,
  todayVienna,
  triviaAnswer,
} from "./answers";
import { slot, slotRaw, speak, type AlexaRequest } from "./request";
import { gesagteRichtung, RICHTUNG_NAME, type Richtung } from "@/lib/playlists/richtung";
import { findPlaylistByName, LIEBLINGE, MEISTGEHOERT, playlistIdSchema } from "@/lib/playlists/schema";
import { SNAPSHOT_STALE_MS as STALE_MS } from "@/lib/cache-policy";
import { effectKinds, type EffectKind } from "@/lib/show/auswahl";

export { alexaRequestSchema, speak, type AlexaRequest } from "./request";
export { eveningAnswer, similarAnswer, spokenDate, todayVienna } from "./answers";
export { SNAPSHOT_STALE_MS as STALE_MS } from "@/lib/cache-policy";

type HandlerDeps = {
  getSnapshot: () => Promise<Snapshot | null>;
  pushCommand: (c: CommandInput) => Promise<unknown>;
  /** gemerkte Playlists des Kontos; `readable: false`: Spotify gibt die Songs nicht heraus (nur abspielen) */
  getPlaylists?: () => Promise<readonly { id: string; name: string; readable?: boolean }[]>;
  /** ist ein ListenBrainz-Name eingetragen? Nur dann gibt es „Meistgehört“ */
  hatMeistgehoert?: () => Promise<boolean>;
  now?: () => number;
};

/**
 * Alexa legt „Sommer als Konzert“ manchmal ganz in den Namen; „Sommer als Techno-Konzert“ geht nur so (neben einem freien
 * Namen erlaubt das Sprachmodell keinen zweiten Platzhalter).
 */
function nameUndKonzert(gesagt: string | undefined): { name?: string; konzert: boolean; richtungen: readonly Richtung[] } {
  const worte = gesagt?.split(/\s+/) ?? [];
  const als = worte.findLastIndex((w) => w.toLowerCase() === "als");
  const art = worte
    .slice(als + 1)
    .join("")
    .toLowerCase();
  if (als > 0 && worte.length - als <= 5 && art.endsWith("konzert")) {
    const richtung = art.slice(0, -"konzert".length);
    const richtungen = richtung ? gesagteRichtung(richtung) : [];
    if (richtungen) return { name: worte.slice(0, als).join(" "), konzert: true, richtungen };
  }
  return { name: gesagt, konzert: false, richtungen: [] };
}

const undListe = (namen: readonly string[]) =>
  namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen.at(-1)}` : (namen[0] ?? "");
const konzertName = (richtungen: readonly Richtung[]) =>
  richtungen.length === 1
    ? `ein ${RICHTUNG_NAME[richtungen[0]!]}-Konzert`
    : `ein Konzert${richtungen.length ? ` mit ${undListe(richtungen.map((r) => RICHTUNG_NAME[r]))}` : ""}`;

/** Fragen und Befehle, die einen laufenden Song brauchen – beim Podcast eine ehrliche Antwort statt einer falschen */
const NUR_MIT_SONG = new Set([
  "WerSingtIntent",
  "MottoIntent",
  "MerkenIntent",
  "NichtMerkenIntent",
  "ErscheinungsjahrIntent",
  "KonzertIntent",
  "GehoertIntent",
  "MagIchIntent",
  "SongTriviaIntent",
  "SampleIntent",
  "BandInfoIntent",
  "FotoIntent",
  "EffektIntent",
]);

export async function handleAlexa(req: AlexaRequest, deps: HandlerDeps) {
  const now = deps.now?.() ?? Date.now();
  const type = req.request.type;
  if (type === "LaunchRequest") return speak("Sonic Stage ist bereit. Frag mich zum Beispiel, welcher Song gerade läuft.", false);
  if (type === "SessionEndedRequest") return { version: "1.0", response: {} };
  if (type !== "IntentRequest") return speak("Das habe ich nicht verstanden.");

  const intent = req.request.intent?.name;
  const live = async () => {
    const s = await deps.getSnapshot();
    return s && now - s.updatedAt < STALE_MS ? s : null;
  };

  if (intent && NUR_MIT_SONG.has(intent)) {
    const g = (await live())?.gespraech;
    if (g) return speak(`Gerade läuft ${g.art === "hoerbuch" ? "ein Hörbuch" : "ein Podcast"} – das geht nur bei Musik.`);
  }

  switch (intent) {
    case "WelcherSongIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      if (s.gespraech) return speak(gespraechAnswer(s, now));
      if (!s.isPlaying) return speak(`Pausiert: ${s.title} von ${artistsText(s)}.`);
      return speak(`Gerade läuft ${s.title} von ${artistsText(s)}.`);
    }
    case "WerSingtIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      if (s.activeSinger) return speak(`Gerade singt ${s.activeSinger}.`);
      return speak(`Das ist ${s.title} von ${artistsText(s)}.`);
    }
    case "MottoIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      return speak(s.motto ? `Das Motto zu ${s.title}: ${s.motto}` : `Zu ${s.title} gibt es gerade kein Motto.`);
    }
    case "LampenIntent": {
      const on = onOff(slot(req, "zustand"));
      if (on === undefined) return speak("Soll ich die Lampen an- oder ausschalten?", false);
      await deps.pushCommand({ type: "lampen", on });
      return speak(on ? "Die Lampen tanzen wieder mit." : "Die Lampen sind aus.");
    }
    case "StroboIntent": {
      const on = onOff(slot(req, "zustand"));
      if (on === undefined) return speak("Soll ich das Stroboskop an- oder ausschalten?", false);
      await deps.pushCommand({ type: "strobo", on });
      return speak(on ? "Stroboskop an." : "Stroboskop aus.");
    }
    case "QualitaetIntent": {
      const v = slot(req, "stufe");
      const value = v === "automatisch" ? "auto" : v;
      if (value !== "auto" && value !== "niedrig" && value !== "mittel" && value !== "hoch") {
        return speak("Welche Qualität? Niedrig, mittel, hoch oder automatisch.", false);
      }
      await deps.pushCommand({ type: "qualitaet", value });
      return speak(`Bühnenqualität ${v}.`);
    }
    case "BuehneIntent": {
      const v = slot(req, "buehne");
      const value = v === "automatisch" ? "auto" : v;
      if (!isThemeChoice(value))
        return speak(
          "Welche Bühne? Club, Festival, Synthwave, Jazz, Weltraum, Stadion, Strand, Lagerhalle oder Kathedrale.",
          false,
        );
      await deps.pushCommand({ type: "buehne", value });
      return speak(value === "auto" ? "Die Bühne passt sich wieder dem Song an." : `Bühne ${THEMES[value].label}.`);
    }
    case "MerkenIntent":
    case "NichtMerkenIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      const on = intent === "MerkenIntent";
      if (s.user?.trackSaved === on)
        return speak(on ? `${s.title} ist schon in deinen Lieblingssongs.` : `${s.title} ist nicht in deinen Lieblingssongs.`);
      await deps.pushCommand({ type: "merken", on, trackKey: s.trackKey });
      return speak(
        on ? `Ich speichere ${s.title} in deinen Lieblingssongs.` : `Ich entferne ${s.title} aus deinen Lieblingssongs.`,
      );
    }
    case "ErscheinungsjahrIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      const album = s.album ? `, auf dem Album ${s.album}` : "";
      return speak(
        s.releaseYear
          ? `${s.title} ist ${s.releaseYear} erschienen${album}.`
          : `Das Erscheinungsjahr von ${s.title} kenne ich nicht.`,
      );
    }
    case "KonzertIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      return speak(concertAnswer(s, slotRaw(req, "kuenstler"), todayVienna(now)));
    }
    case "GehoertIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      return speak(playsAnswer(s));
    }
    case "MagIchIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      return speak(likeAnswer(s, slotRaw(req, "kuenstler")));
    }
    case "SongTriviaIntent":
    case "SampleIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      return speak(triviaAnswer(s, intent === "SampleIntent"));
    }
    case "BandInfoIntent": {
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      return speak(aboutAnswer(s, slotRaw(req, "kuenstler")));
    }
    case "AbendIntent":
      // auch nach der Musik: der letzte Stand (bis zu zwei Stunden alt) enthält den Rückblick
      return speak(eveningAnswer(await deps.getSnapshot()));
    case "AehnlichIntent": {
      // läuft nichts mehr, helfen die Tipps aus dem Rückblick (letzter Stand)
      const s = (await live()) ?? (await deps.getSnapshot());
      return speak(similarAnswer(s));
    }
    case "EntdecktIntent":
      // auch nach der Musik: der letzte Stand enthält den Rückblick
      return speak(discoveredAnswer((await live()) ?? (await deps.getSnapshot())));
    case "BildschirmIntent": {
      const on = onOff(slot(req, "zustand"));
      if (on === undefined) return speak("Soll ich den Bildschirm an- oder ausschalten?", false);
      await deps.pushCommand({ type: "bildschirm", on });
      return speak(on ? "Bildschirm an." : "Bildschirm aus. Antippen oder sag Bildschirm an, dann ist er wieder da.");
    }
    case "FotoIntent": {
      if (!(await live())) return speak("Das Dashboard ist gerade nicht aktiv.");
      await deps.pushCommand({ type: "foto" });
      return speak("Bitte lächeln! Das Foto erscheint gleich mit QR-Code auf dem Bildschirm.");
    }
    case "LyricsVersatzIntent": {
      const r = slot(req, "richtung");
      const deltaMs = r === "spaeter" ? 200 : r === "frueher" ? -200 : 0;
      if (!deltaMs) return speak("Sollen die Lyrics früher oder später kommen?", false);
      await deps.pushCommand({ type: "versatz", deltaMs });
      return speak(deltaMs > 0 ? "Die Lyrics kommen etwas später." : "Die Lyrics kommen etwas früher.");
    }
    case "EffektIntent": {
      const v = slot(req, "effekt");
      const kind = (effectKinds as readonly string[]).includes(v ?? "") ? (v as EffectKind) : undefined;
      if (!kind) return speak("Welcher Effekt? Konfetti, Feuerwerk, Flammen, Schaum oder Nebel.", false);
      const s = await live();
      if (!s) return speak("Das Dashboard ist gerade nicht aktiv.");
      if (s.stage && !s.stage.effects.includes(kind))
        return speak(`Auf der Bühne ${THEMES[s.stage.id].label} gibt es kein ${EFFECT_NAMES[kind] ?? kind}.`);
      await deps.pushCommand({ type: "effekt", kind });
      return speak(`${EFFECT_NAMES[kind] ?? kind}!`);
    }
    case "AbspannIntent": {
      // läuft nichts mehr, ist der letzte Stand der Rückblick des Abends
      const s = await deps.getSnapshot();
      const playing = !!(await live())?.isPlaying;
      if (!s?.evening?.songs) return speak("Heute lief noch nichts – ohne Abend kein Abspann.");
      await deps.pushCommand({ type: "abspann" });
      return speak(
        playing ? "Der Abspann läuft, sobald die Musik aufhört." : "Vorhang auf für den Abspann! Danke für diesen Abend.",
      );
    }
    case "ZugabeIntent": {
      if (!(await deps.getSnapshot())) return speak("Heute lief noch nichts – wofür soll es eine Zugabe geben?");
      await deps.pushCommand({ type: "zugabe" });
      return speak("Zugabe! Zugabe! Der nächste Song wird die Zugabe – mit allem, was die Bühne hat.");
    }
    case "ProgrammIntent": {
      const s = await live();
      if (s?.gespraech) return speak(gespraechAnswer(s, now));
      return speak(s ? programmAnswer(s) : "Das Dashboard ist gerade nicht aktiv.");
    }
    case "PlaylistIntent":
    case "PlaylistKonzertIntent":
    case "PlaylistsIntent": {
      const list = (await deps.getPlaylists?.()) ?? [];
      if (!list.length) return speak("Du hast noch keine Playlist gemerkt. Das geht auf der Seite Playlists im Dashboard.");
      const names = list.slice(0, 5).map((p) => p.name);
      const listed = undListe(names);
      const {
        name: spoken,
        konzert,
        richtungen,
      } = nameUndKonzert(intent === "PlaylistsIntent" ? undefined : slotRaw(req, "name"));
      if (!spoken) return speak(`Deine Playlists: ${listed}. Welche soll ich spielen?`, false);
      const alsKonzert = intent === "PlaylistKonzertIntent" || konzert;
      const hit = findPlaylistByName(list, spoken);
      const id = hit ? playlistIdSchema.safeParse(hit.id) : null;
      if (!hit || !id?.success) return speak(`Die Playlist ${spoken} kenne ich nicht. Gemerkt sind: ${listed}.`, false);
      const planbar = alsKonzert && hit.readable !== false;
      await deps.pushCommand({
        type: "playlist",
        playlistId: id.data,
        ...(planbar ? { konzert: true, ...(richtungen.length ? { richtungen: [...richtungen] } : {}) } : {}),
      });
      // erreicht den Kiosk mit seiner nächsten Meldung (beim Abspielen ≤ 15 s, sonst ≤ 1 min)
      if (planbar) return speak(`Vorhang auf! Das Dashboard macht aus ${hit.name} gleich ${konzertName(richtungen)}.`);
      return speak(
        alsKonzert
          ? `Spotify verrät mir die Songs von ${hit.name} nicht, ein Konzert kann ich daraus nicht planen. Das Dashboard spielt die Playlist gleich ganz normal.`
          : `Das Dashboard startet gleich ${hit.name}.`,
      );
    }
    case "SammlungKonzertIntent": {
      const gesagt = [slot(req, "richtung"), slot(req, "zweite")].filter((x) => x !== undefined);
      const gefunden = gesagt.map(gesagteRichtung);
      if (gefunden.includes(null))
        return speak(`Das kenne ich nicht. Zur Wahl stehen ${undListe(Object.values(RICHTUNG_NAME))}.`, false);
      const richtungen = [...new Set(gefunden.flatMap((r) => r ?? []))];
      const meist = slot(req, "quelle") === "meistgehoert";
      if (meist && !(await deps.hatMeistgehoert?.()))
        return speak(
          "Deine meistgehörten Songs kenne ich nur über ListenBrainz. Trag deinen Namen dort in den Einstellungen ein. Ein Konzert aus deinen Lieblingssongs geht auch so.",
        );
      await deps.pushCommand({
        type: "konzert",
        aus: meist ? MEISTGEHOERT.id : LIEBLINGE.id,
        ...(richtungen.length ? { richtungen } : {}),
      });
      return speak(
        `Vorhang auf! Das Dashboard macht aus deinen ${meist ? "meistgehörten Songs" : "Lieblingssongs"} gleich ${konzertName(richtungen)}.${richtungen.length ? " Beim ersten Mal kann das eine Minute dauern." : ""}`,
      );
    }
    case "AMAZON.HelpIntent":
      return speak(
        "Du kannst fragen: Welcher Song läuft? Wer singt gerade? Wann spielen die in der Nähe? Erzähl mir was über die Band. Wie war der Abend? Was klingt ähnlich? Wer war der Tipp vorhin? Welche Playlists habe ich? Wie viele Songs kommen noch? Oder sagen: spiel meine Playlist Neuheiten, spiel die Playlist Neuheiten als Konzert, spiel ein Techno Konzert aus meinen Lieblingssongs, Konfetti, Luftschlangen, mach ein Foto, Zugabe, starte den Abspann, Lyrics später, Bildschirm aus, Bühne Weltraum.",
        false,
      );
    case "AMAZON.StopIntent":
    case "AMAZON.CancelIntent":
    case "AMAZON.NavigateHomeIntent":
      return speak("Tschüss!");
    default:
      return speak("Das kann ich noch nicht. Sag Hilfe für Beispiele.");
  }
}

export function applicationIdOf(req: AlexaRequest) {
  return req.context?.System.application.applicationId ?? req.session?.application?.applicationId;
}
