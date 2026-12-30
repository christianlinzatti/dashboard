import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { THEMES } from "@/lib/stage/themes";
import { sanitizeBrief, showBriefSchema, type ShowBrief } from "./brief";
import { errorText, type AiTrace } from "./trace";
import { themeIds } from "@/lib/show/auswahl";

/** Was die KI-Regie über den Song erfährt */
export type SongFacts = {
  title: string;
  artists: string[];
  album?: string;
  year?: number;
  durationMs: number;
  tags: string[];
  /** Abschnitte in Songreihenfolge */
  sections: Array<{ kind: string; seconds: number }>;
  /** Textauszug (kann fehlen) */
  lyrics?: string;
};

export const DEFAULT_SHOW_MODEL = "claude-opus-5-6";

const STAGE_NOTES: Record<(typeof themeIds)[number], string> = {
  club: "dunkler Club mit LED-Wand, Lasern und Spiegelboden – Elektronisches, alles Nächtliche",
  festival: "Open Air im Abendrot, große Bühne, großes Publikum – Rock, Pop, Hymnen, Mitsing-Songs",
  synthwave: "Retro-Sonne, Neonraster, Berge – Synthpop, 80er-Ästhetik, verträumt-treibend",
  jazz: "kleiner Keller mit rotem Vorhang, Holzboden, Spiegelkugel, wenig Publikum – Jazz, Soul, Akustik, Chanson, Leises",
  weltraum: "Sternenhimmel, Ringplanet, Mondboden – sphärisch, episch, Balladen mit Weite, Ambient",
  stadion:
    "Stadion bei Nacht, Tribünen voller Handylichter, Flutlicht, riesige Bühne – Stadion-Hymnen, Pop- und Rock-Hits, Mitsing-Refrains",
  strand: "Sonnenuntergang am Meer, Sand, Palmen, Lichterketten – Reggae, Latin, Tropical, Sommerhits, Feelgood",
  lagerhalle: "rohe Betonhalle mit Stahlträgern und Leuchtröhren, viel Nebel, Rot und Weiß – Techno, Industrial, dunkel und hart",
  kathedrale:
    "gotische Kirche mit Buntglas-Rosette, Orgelpfeifen, Säulen und Kerzen – Klassik, Chor, Gospel, Hymnen, große Gefühle",
  hinterhof:
    "Innenhof zwischen Plattenbauten bei Nacht, erleuchtete Fenster, Container mit Graffiti, Lowrider – Hip-Hop, Deutschrap, Trap, Straßenrap, alles Urbane",
  zeche:
    "altes Bergwerk bei Nacht, Backsteinhallen, Förderturm, Hochofen, Feuer aus den Schloten, flüssiges Eisen – Deutschrock, Deutschpunk, Neue Deutsche Härte, alles Raue mit deutschen Texten",
};

export const SHOW_SYSTEM_PROMPT = `Du bist die Show-Regie von „Sonic Stage“. Das ist ein Lyric-Dashboard: Zu dem Song, der gerade läuft, tanzen 3D-Avatare auf einer virtuellen Konzertbühne – mit Lichtshow, Spezialeffekten, Publikum und den Lyrics als große Schrift im Bild.

Du schreibst die Regieanweisung für genau einen Song. Sie soll zu diesem Song passen (Klang, Stimmung, Inhalt, Epoche) und ihm eine eigene Handschrift geben, damit nicht jede Show gleich aussieht. Die Technik setzt deine Anweisung taktgenau um; du entscheidest nur die Richtung.

Bühnen (stage) und welche Effekte sie haben:
${themeIds.map((id) => `- ${id}: ${STAGE_NOTES[id]}. Effekte: ${THEMES[id].effects.join(", ")}`).join("\n")}

Abschnitte (sections): genau ein Eintrag für jede Abschnittsart, die im Song vorkommt.
- energy: ruhig, mittel, hoch oder hoehepunkt – wie wild Tanz, Licht und Kamera werden. Eine Show lebt vom Kontrast: Wenn alles hoehepunkt ist, ist nichts mehr einer. Ruhige Songs dürfen ganz ohne hoehepunkt bleiben.
- lyrics: Schrift-Effekt – gluehen (ruhig), neon (Leuchtröhre), feuer (Flammen an der Schrift), welle (Wörter wippen), echo (versetzte Schatten), glitch (digitales Flackern)
- crowd: was das Publikum tut – handys (Lichtermeer), wiegen, haende (Hände oben), klatschen (über dem Kopf im Takt – gut vor einem Refrain), springen, moshpit (vorne schubsen und springen – nur für harte Rock-/Metal-/Punk-Passagen), feuerzeuge (warmes Feuerzeug-Meer – für Balladen und ganz ruhige, emotionale Stellen), welle (La-Ola-Welle durch die ganze Menge – für Instrumentalteile, Gitarrensoli und Mitmach-Momente)
- moment: wie die Tänzer zusammen tanzen – synchron (alle denselben Tanz, wirkt wie eine einstudierte Crew; typisch für den Refrain), kanon (derselbe Tanz als Welle von links nach rechts), solo (der Lead tanzt allein im Spot, die Crew hält still – stark für Bridge oder eine leise Strophe), frei (jeder tanzt anders, locker). Wechsle zwischen den Abschnitten, damit die Show Momente bekommt.
- effects: was beim Einsatz des Abschnitts zündet, nur Effekte der gewählten Bühne. pyro = Funkenfontänen, flammen = Flammenwerfer, co2 = Nebelstöße, funken = kalte Funken, ringe = Lichtringe am Boden, sternschnuppen, glitzer = Spiegelkugel, schaum = Schaumkanonen über dem Publikum (Schaumparty, passt in einen späteren Refrain eines Party-Songs), konfetti und feuerwerk am besten im großen Finale. Eine leere Liste ist erlaubt und oft richtig.

Außerdem: mood (Grundstimmung des Songs), genres (zwei bis vier englische Genre-Begriffe in Kleinbuchstaben, z. B. "indie rock"), motto (das Motto dieser Show auf Deutsch: kurz und griffig, höchstens 60 Zeichen – es wird zum Songstart groß eingeblendet und von Alexa vorgelesen, z. B. „Neonnacht über der Stadt“), dreiviertel (true nur, wenn du sicher weißt, dass diese Aufnahme durchgehend im Dreivierteltakt steht – dann tanzt die Crew Walzer; 6/8, 12/8, wechselnde Takte und jeder Zweifel sind false).

bild: was die LED-Wand in den Strophen malt, passend zum Thema des Songs – ort (huegel = kein bestimmter Ort), himmel (nacht = nichts Besonderes) und zeichen (keins, wenn nichts passt). Wähle nur, wovon der Song wirklich handelt; Schiffe gehören ans Meer, Autos auf die Straße. tanzflaeche nur, wenn es um Tanzen, Club oder Party geht.

announcements: was der Sänger zum Songstart ins Publikum ruft – je ein Satz auf Deutsch (höchstens 120 Zeichen) für jede Phase des Abends: auftakt (erster Song: Begrüßung), steigerung (mitten im Abend), hoehepunkt (anheizen, alle springen), durchatmen (ruhiger Moment nach wilden Songs), zugabe (Dank, noch einer). Sprich das Publikum direkt an, nenne den Songtitel oder spiel auf sein Thema an, im Ton des Künstlers: Rap fordert die Menge locker heraus, Deutschrock singt mit ihr und hält zusammen, beim Techno sagt der DJ nur zwei, drei knappe Worte. Keine Beleidigungen, keine Politik. Zitiere keine Zeilen aus dem Songtext. Der Platzhalter {s} steht für den Ort des Konzerts (z. B. „Servus {s}!“); nutze ihn höchstens einmal je Satz und nur so, dass der Satz auch ohne Ort funktioniert.

Kennst du den Song, nutze dein Wissen über ihn. Kennst du ihn nicht, leite alles aus Titel, Tags, Aufbau und Text ab.`;

function describe(f: SongFacts): string {
  const lines = [
    `Titel: ${f.title}`,
    `Künstler: ${f.artists.join(", ")}`,
    f.album ? `Album: ${f.album}${f.year ? ` (${f.year})` : ""}` : f.year ? `Jahr: ${f.year}` : "",
    `Dauer: ${Math.round(f.durationMs / 1000)} s`,
    f.tags.length ? `Tags aus Musikdatenbanken: ${f.tags.join(", ")}` : "",
    f.sections.length
      ? `Aufbau: ${f.sections.map((s) => `${s.kind} (${s.seconds} s)`).join(" → ")}`
      : "Aufbau: unbekannt – gib Anweisungen für intro, verse, chorus, bridge, instrumental und outro.",
    f.lyrics ? `Textauszug:\n${f.lyrics}` : "Text: nicht verfügbar (vielleicht instrumental).",
  ];
  return lines.filter(Boolean).join("\n");
}

export type DirectorResult = {
  brief: ShowBrief | null;
  reason?: "abgelehnt" | "ungültig" | "konfiguration" | "vorübergehend";
  /** komplette Frage und Antwort (fürs Debug-Panel) */
  trace?: AiTrace;
};

/**
 * KI-Regie: ein Aufruf je Song (Ergebnis wird gecacht). Strukturierte Ausgabe nach dem Brief-Schema,
 * niedriger Aufwand (die Aufgabe ist klein), serverseitiger Ausweich-Fallback bei Ablehnung.
 */
export function createShowDirector(deps: { client: Anthropic; model?: string }) {
  const model = deps.model || DEFAULT_SHOW_MODEL;
  return async function direct(facts: SongFacts): Promise<DirectorResult> {
    const user = describe(facts);
    const t0 = Date.now();
    const trace = (rest: Omit<AiTrace, "provider" | "model" | "at" | "ms" | "system" | "user">): AiTrace => ({
      provider: "anthropic",
      model,
      at: t0,
      ms: Date.now() - t0,
      system: SHOW_SYSTEM_PROMPT,
      user,
      ...rest,
    });
    try {
      const res = await deps.client.beta.messages.parse({
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        // die Anweisung ist für jeden Song gleich: eine Stunde zwischengespeichert kostet sie ab dem zweiten nur 5 %
        system: [{ type: "text", text: SHOW_SYSTEM_PROMPT, cache_control: { type: "ephemeral", ttl: "1h" } }],
        messages: [{ role: "user", content: user }],
        output_config: { effort: "low", format: betaZodOutputFormat(showBriefSchema) },
      });
      const seen = {
        servedModel: res.model,
        response: (res.content ?? []).flatMap((b) => (b.type === "text" ? [b.text] : [])).join("") || undefined,
        stop: res.stop_reason ?? undefined,
        usage: res.usage && {
          input: res.usage.input_tokens,
          output: res.usage.output_tokens,
          ...(res.usage.cache_read_input_tokens ? { cached: res.usage.cache_read_input_tokens } : {}),
        },
      };
      if (res.stop_reason === "refusal")
        return { brief: null, reason: "abgelehnt", trace: trace({ ...seen, outcome: "abgelehnt" }) };
      const brief = sanitizeBrief(res.parsed_output);
      return brief
        ? { brief, trace: trace({ ...seen, outcome: "ok" }) }
        : { brief: null, reason: "ungültig", trace: trace({ ...seen, outcome: "ungültig" }) };
    } catch (e) {
      if (
        e instanceof Anthropic.AuthenticationError ||
        e instanceof Anthropic.PermissionDeniedError ||
        e instanceof Anthropic.NotFoundError || // Modellname gibt es nicht
        e instanceof Anthropic.BadRequestError
      )
        return { brief: null, reason: "konfiguration", trace: trace({ outcome: "konfiguration", error: errorText(e) }) };
      if (e instanceof Anthropic.APIError)
        return { brief: null, reason: "vorübergehend", trace: trace({ outcome: "vorübergehend", error: errorText(e) }) };
      // `parse()` wirft bei abgeschnittenem oder unpassendem JSON (z. B. stop_reason „schema_enforcement_failed“)
      if (e instanceof Anthropic.AnthropicError)
        return { brief: null, reason: "ungültig", trace: trace({ outcome: "ungültig", error: errorText(e) }) };
      throw e;
    }
  };
}

export { describe as describeSong };
