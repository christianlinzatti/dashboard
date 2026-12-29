import { kanonSchritt, phrasenWerkzeug } from "@/lib/dance/plan-phrase";
import { avatarById, timeScaleFor } from "@/lib/avatars/catalog";
import type { SongStatic } from "@/lib/song-context/schema";
import { contiguous } from "@/lib/song-context/sections";
import { istWeihnachtslied } from "@/lib/song-context/weihnachtslied";

import {
  ENERGY_CLIPS,
  ENTRANCE_CLIPS,
  FAREWELL_CLIP,
  FAREWELL_CLIPS,
  IDLE_CLIP,
  WAVE_CLIP,
  genreBias,
  type Energy,
} from "./clips";
import { tanzauswahl } from "./auswahl";
import { mixamoClips, mixamoForEnergy, mixamoGenreBias, mixamoOffStyle, nurStilClips } from "./mixamo";
import { briefFor } from "@/lib/show/brief";
import { sectionEnergy } from "@/lib/show/energie";
import { slots, type Formation } from "./formations";
import { planVorspann } from "@/lib/stage/vorspann";
import { planEinrichten } from "@/lib/stage/einrichten";
import type { SeltenerMoment } from "@/lib/show/protokoll";
import { planStromausfall } from "@/lib/stage/stromausfall";
import { planKostuem } from "@/lib/stage/kostuem";
import { planPublikumsbad } from "@/lib/stage/publikumsbad";
import { planRufe } from "@/lib/stage/rufe";
import { planLive, type LiveWissen } from "@/lib/show/live-wissen";
import { planLeuchtanzug } from "@/lib/stage/leuchtanzug";
import { planDuell } from "@/lib/stage/duell";
import { djModus, planKarussell } from "@/lib/stage/dj-modus";
import { planGruppen } from "@/lib/stage/gruppen";
import { planKreistanz } from "@/lib/stage/kreistanz";
import { planPolonaise } from "@/lib/stage/polonaise";
import { planArmInArm } from "@/lib/stage/arminarm";
import { istDeutschrock, planFankurve } from "@/lib/stage/fankurve";
import { planRave } from "@/lib/stage/rave";
import { planPits, wallPasst, type Pit } from "@/lib/stage/pits";
import { planLineDance } from "@/lib/stage/linedance";
import { paarArtOf, planPaartanz, type PaarArt } from "@/lib/stage/paartanz";
import { planEigenheiten } from "@/lib/dance/eigenheiten";
import { mitChor, mitGesten, planChor } from "@/lib/stage/rollen";
import { planGast } from "@/lib/stage/gastauftritt";
import { planFanBuehne, type FanStory } from "@/lib/show/fan-geschichte";
import { planClimaxes } from "@/lib/stage/climax";
import { songtypOf, TYP } from "@/lib/song-context/charakter";
import { djRemix, REMIX_GENRES } from "@/lib/song-context/remix";
import { taktOf } from "@/lib/song-context/takt";
import { tanzstilOf } from "@/lib/song-context/tanzstil";
import { bandKindOf, besetzungOf, crowdStyleFor, solistenOf, songGenres } from "@/lib/stage/band";
import { rng } from "./rng";
import { CLIP_TRAITS } from "./traits";
import { bestEntry } from "./poses";
import { lifeSeed } from "./life";
import { planSingAlong } from "@/lib/show/singalong";
import { countdownPhase, type EveningPhase } from "@/lib/show/evening";
import { trustedDrops, trustedPauses } from "@/lib/song-memory/memory";
import { abschnitteOf } from "@/lib/song-context/abschnitte";
import { sectionsFromEnergy } from "@/lib/song-memory/energy-sections";
import { CUT_FROM_ENERGY, HANDSCHRIFT_CAMERAS, UEBERKOPF_CHANCE, chooseHandschrift } from "@/lib/stage/handschrift";
import { handschriftPasst } from "@/lib/stage/licht-stil";
import type { Ritual } from "@/lib/show/ritual";
import { crowdShots, ohneStillstand } from "./schnitt";
import type { Section, SectionKind } from "@/lib/song-context/basis";
import {
  BOW_STYLES,
  QUIET_CUES,
  HANDSCHRIFTEN,
  type Anschluss,
  type Handschrift,
  type CameraPreset,
  type Moment,
  type Move,
  type BowStyle,
  type FinaleKind,
  type Phrase,
  type Choreography,
} from "@/lib/dance/typen";
import { biggest, rankOf, sectionFit, clipSize, rampFit } from "@/lib/dance/clip-wahl";
import { farewell, fanShots, waveShots, momentFor, directives } from "@/lib/dance/plan-regeln";
import { clipBeatAt, withSide, lastPart, moveClips } from "@/lib/dance/bewegung";

/**
 * Thema mit Variation: der wievielte Refrain (ab 0) die Routine seitenverkehrt tanzt – nur, wenn danach noch ein
 * Schlussrefrain kommt (der hat seine eigene Steigerung)
 */
export const MIRRORED_CHORUS = 1;

/** Refrain-Variation: jede Hälfte der Refrain-Phrase mindestens so viele Takte */
export const THEME_MIN_BARS = 3;

/** Einstellungen, die stehen (kein Fahrt) – nur zwischen diesen wird geschnitten */
const STATIC_SHOTS: CameraPreset[] = ["totale", "halbnah", "untersicht", "seite", "vogel", "ueberkopf"];

const FORMATIONS: Record<SectionKind, Formation[]> = {
  intro: ["halbkreis", "linie"],
  verse: ["v", "spotlight", "v"],
  prechorus: ["v", "linie"],
  chorus: ["linie", "halbkreis"],
  bridge: ["spotlight", "halbkreis"],
  instrumental: ["halbkreis", "linie", "v"],
  outro: ["linie"],
};

const CAMERAS: Record<SectionKind, CameraPreset[]> = {
  intro: ["zoom", "totale"],
  verse: ["halbnah", "nah", "totale", "seite", "nah"],
  prechorus: ["halbnah", "seite", "zoom"],
  chorus: ["untersicht", "totale", "kreisfahrt", "vogel", "kran"],
  bridge: ["nah", "seite", "kreisfahrt"],
  instrumental: ["totale", "seite", "untersicht", "kreisfahrt", "vogel", "kran"],
  outro: ["totale"],
};

/**
 * Vorrefrain: die letzten so vielen Takte werden zum Anlauf – Aufstellung, Kamera und Moment bleiben, die Tänzer
 * wechseln aber in größere Bewegungen (rampFit). Nur wenn die letzte Phrase des Vorrefrains mindestens doppelt so lang ist.
 */
export const ANLAUF_BARS = 4;

/** Abschnitte, in denen sich die Drehbühne drehen darf (Anteil der Phrasen) */
const TURN_CHANCE: Partial<Record<SectionKind, number>> = { chorus: 0.4, instrumental: 0.5, bridge: 0.35 };

/** Ohne Lyrics: Abschnitte aus der Songdauer schätzen (Intro, Wechsel mittel/hoch, Outro). */
export function fallbackSections(durationMs: number, barMs: number): Section[] {
  const out: Section[] = [];
  const intro = Math.min(8 * barMs, durationMs * 0.15);
  const outro = Math.max(durationMs - 16 * barMs, intro);
  out.push({ kind: "intro", startMs: 0, endMs: intro });
  let t = intro;
  let i = 0;
  while (t < outro) {
    const end = Math.min(t + 16 * barMs, outro);
    out.push({ kind: i++ % 2 === 0 ? "verse" : "instrumental", startMs: t, endMs: end });
    t = end;
  }
  if (outro < durationMs) out.push({ kind: "outro", startMs: outro, endMs: durationMs });
  return out;
}

/**
 * Plant die Choreografie eines Songs: Phrasen von 8/16 Takten (und an jedem Abschnittswechsel),
 * Clip pro Tänzer mit Wiederholungssperre, Refrains synchron, sonst Varianten mit Kanon,
 * wechselnde Formationen und Kameraeinstellungen. Deterministisch pro Track.
 */
export function planChoreography(
  song: SongStatic,
  bpm: number,
  opts: {
    /** Tänze der letzten Songs des Abends – werden seltener gewählt (Abwechslung über die Setlist) */
    avoidClips?: ReadonlySet<string>;
    /**
     * Abendphase (lib/show/evening.ts): der Countdown vor dem Refrain ist ein Abend-Moment – nur beim Opener, auf dem
     * Höhepunkt und bei der Zugabe (`countdownPhase`); ohne Angabe wie beim ersten Song
     */
    phase?: EveningPhase;
    /** Mitsing-Moment erlaubt (Abend-Budget, `singAlongDue` in lib/show/evening.ts); ohne Angabe ja */
    singAlong?: boolean;
    /** Übergang vom vorigen Song (lib/show/anschluss.ts) – nur angehängt, verbraucht keinen Zufall */
    anschluss?: Anschluss;
    /** Auftritte der letzten Songs (ENTRANCE_CLIPS) – dieser Song beginnt mit einer anderen Fassung */
    avoidEntrances?: ReadonlySet<string>;
    /** Abgänge der letzten Songs (FAREWELL_CLIPS) – dieser Song endet mit einer anderen Geste */
    avoidFarewells?: ReadonlySet<string>;
    /** Verbeugungen der letzten Songs – dieser Song verbeugt sich anders (bei drei Fassungen: reihum) */
    avoidBows?: ReadonlySet<string>;
    /** Einsätze ohne Countdown der letzten Songs (QUIET_CUES) – dieser Song bereitet seinen Refrain anders vor */
    avoidCues?: ReadonlySet<string>;
    /** Handschriften der letzten Songs (lib/stage/handschrift.ts) – dieser Song filmt und leuchtet anders */
    avoidHandschriften?: ReadonlySet<string>;
    /** seltene Momente, die an diesem Abend schon liefen (lib/show/momente.ts) */
    gelaufen?: readonly SeltenerMoment[];
    /** Faktor je Handschrift nach dem gelernten Geschmack */
    handschriftGewicht?: Record<Handschrift, number>;
    /** Handschrift vorgeben (Demos: ?handschrift=wild) */
    handschrift?: Handschrift;
    /** Stromausfall erzwingen (Demos: ?stromausfall=1), sonst selten in Steigerung und Höhepunkt */
    stromausfall?: boolean;
    /** Kostümwechsel erzwingen (Demos: ?kostuem=1), sonst selten in Steigerung und Höhepunkt */
    kostuem?: boolean;
    /** Publikumsbad erzwingen (Demos: ?publikumsbad=1), sonst selten in Steigerung und Höhepunkt */
    publikumsbad?: boolean;
    /** Gastauftritt erzwingen (Demos: ?gast=1), sonst selten in Steigerung und Höhepunkt */
    gast?: boolean;
    /** Finale der letzten Songs (FINALE_KINDS) – dieser Song kommt anders zusammen */
    avoidFinales?: ReadonlySet<string>;
    /** Live-Wissen aus setlist.fm (lib/show/live-wissen.ts) – ohne Zufall, nur angehängt */
    live?: LiveWissen | null;
    /** Leuchtanzug erzwingen (Demos: ?leuchtanzug=1), sonst selten in Steigerung und Höhepunkt */
    leuchtanzug?: boolean;
    /** Duell erzwingen (Demos: ?duell=1), sonst oft ab dem zweiten Song, wenn eine Rock-Band ein Solo hat */
    duell?: boolean;
    /** Geschichte im Publikum aus dem Abend-Gedächtnis (lib/show/fan-geschichte.ts) – ohne Zufall, nur angehängt */
    fan?: FanStory | null;
    /** Zuschauergruppen erzwingen (Demos: ?gruppen=1), sonst in gut der Hälfte der Songs */
    gruppen?: boolean;
    /** Kreistanz erzwingen (Demos: ?kreistanz=1; nicht im Walzer), sonst in den meisten Folk-Songs */
    kreistanz?: boolean;
    /** Polonaise erzwingen (Demos: ?polonaise=1), sonst in gut der Hälfte der Schlager */
    polonaise?: boolean;
    /** Moshkreis, Wall of Death oder Circle Pit erzwingen (Demos: ?pit=…), sonst nur bei Rap und Rock */
    pit?: Pit["art"];
    /** Line Dance erzwingen (Demos: ?linedance=1), sonst in den meisten Countrysongs */
    linedance?: boolean;
    /** Fahnen, Bengalos und Arm in Arm erzwingen (Demos: ?deutschrock=1), sonst im Deutschrock */
    deutschrock?: boolean;
    /** Laserdecke und Lichttunnel erzwingen (Demos: ?rave=1), sonst im Techno */
    rave?: boolean;
    /** Paartanz erzwingen (Demos: ?paartanz=1 mit ?takt=3, ?tanzstil=tango oder ?typ=schlager; ?paartanz=rocknroll), sonst nach Musikrichtung und Zufall */
    paartanz?: boolean | PaarArt;
    /** Tour-Ritual eines vertrauten Künstlers (lib/show/ritual.ts): feste Gesten statt Abwechslung – ohne Zufall */
    ritual?: Ritual | null;
    /** Hintergrundsänger erzwingen (Demos: ?chor=1), sonst bei Songs mit Hintergrundstimmen */
    chor?: boolean;
  } = {},
): Choreography {
  // Walzer: drei Schläge je Takt, eigene Tänze, keine halbe Geschwindigkeit
  const takt = taktOf(song);
  // Walzer und Tango: nur die eigenen Tänze, keine anderen und keine Gruppentänze (nur den Paartanz)
  const stil = tanzstilOf(song);
  const timeScale = timeScaleFor(bpm, takt);
  const beatMs = 500 / timeScale; // ein Tanz-Schlag (Clips: 1 Schlag = 0,5 s bei 120 BPM)
  const barMs = beatMs * takt;
  // Tagesform (variant): gleicher Song, an einem anderen Tag andere Auswahl
  const variant = song.variant ? `:${song.variant}` : "";
  const r = rng(`${song.trackKey}:${Math.round(bpm)}${variant}`);
  // eigener Zufall für die Drehbühne – ändert die übrige Choreografie nicht
  const rTurn = rng(`${song.trackKey}:drehbuehne${variant}`);
  // eigener Zufall für die Momente (synchron/Kanon/Solo/frei)
  const rMoment = rng(`${song.trackKey}:moment${variant}`);
  // eigener Zufall für Schnitte und Publikumsperspektive (ändert sonst nichts)
  const rCam = rng(`${song.trackKey}:schnitt${variant}`);
  // Handschrift je Song (lib/stage/handschrift.ts): eigener Zufall, ohne Handschrift bleibt alles wie bisher
  const fit = handschriftPasst(song);
  // gelernter Geschmack (lib/show/geschmack.ts): was gefiel, kommt öfter
  if (opts.handschriftGewicht) for (const h of HANDSCHRIFTEN) fit[h] *= opts.handschriftGewicht[h];
  const handschrift =
    opts.handschrift ??
    chooseHandschrift(
      (opts.phase ?? "auftakt") === "auftakt",
      opts.avoidHandschriften,
      rng(`${song.trackKey}:handschrift${variant}`),
      fit,
    );
  const rHand = rng(`${song.trackKey}:handschrift-kamera${variant}`);
  // eigener Zufall für den Anlauf im Vorrefrain (ändert die übrige Choreografie nicht)
  const rRamp = rng(`${song.trackKey}:anlauf${variant}`);
  // eigener Zufall für die Variation der Refrain-Routine (ändert die übrige Choreografie nicht)
  const rTheme = rng(`${song.trackKey}:thema${variant}`);
  const avoid = opts.avoidClips;
  // Auftritt: der Opener (und Demos ohne Gedächtnis) winkt, später eine Fassung, die die letzten Songs nicht hatten
  const entranceOptions = ENTRANCE_CLIPS.filter((c) => !opts.avoidEntrances?.has(c));
  const entrance: string =
    opts.ritual?.entrance ??
    ((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidEntrances?.size
      ? WAVE_CLIP
      : rng(`${song.trackKey}:auftritt${variant}`).pick(entranceOptions.length ? entranceOptions : ENTRANCE_CLIPS));
  // Abgang: Winken ohne Gedächtnis, beim Opener und bei der Zugabe (Abschied vom Abend); sonst eine andere Geste als
  // die letzten Songs und als der eigene Auftritt
  const exitOptions = FAREWELL_CLIPS.filter((c) => c !== entrance && !opts.avoidFarewells?.has(c));
  const exitGesture: string =
    opts.ritual?.farewell ??
    (((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidFarewells?.size) || opts.phase === "zugabe"
      ? FAREWELL_CLIP
      : rng(`${song.trackKey}:abgang${variant}`).pick(exitOptions.length ? exitOptions : [FAREWELL_CLIP]));
  // Verbeugung: gemeinsam ohne Gedächtnis, beim Opener und bei der Zugabe; sonst anders als die letzten Songs
  const bowOptions = BOW_STYLES.filter((b) => !opts.avoidBows?.has(b));
  const bow: BowStyle =
    opts.ritual?.bow ??
    (((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidBows?.size) || opts.phase === "zugabe"
      ? "gemeinsam"
      : rng(`${song.trackKey}:verbeugung${variant}`).pick(bowOptions.length ? bowOptions : BOW_STYLES));
  // der Songtyp zählt bei der Wahl der Tänze wie ein Genre; zum Remix tanzt die Crew House statt des Originals
  const typ = songtypOf(song);
  const weihnachten = istWeihnachtslied({ title: song.track.title, genres: songGenres(song) });
  const genres = djRemix(song)
    ? REMIX_GENRES
    : [...(typ ? [TYP[typ].genre] : []), ...(weihnachten ? ["christmas"] : []), ...songGenres(song)];
  const bias = genreBias(genres);
  mixamoGenreBias(genres).forEach((c) => bias.add(c));
  // passender Stil doppelt so oft, fremder Stil (z. B. Breakdance bei Swing) seltener
  const offStyle = mixamoOffStyle(genres);
  const eigene = nurStilClips(genres);
  const auswahl = tanzauswahl(song, genres);
  const weightOf = (c: string, kind?: SectionKind) =>
    (eigene.has(c) ? auswahl.eigene : bias.has(c) ? 2 : offStyle.has(c) ? 0.35 : 1) *
    (avoid?.has(c) ? 0.25 : 1) *
    (kind ? sectionFit(c, kind, genres) : 1);
  // Mixamo-Tänze passen auf alle Avatare (gemeinsames Skelett) und kommen zu den eingebauten Clips dazu
  const clipsFor = (e: Energy) => {
    if (stil) return mixamoForEnergy(e, genres, stil);
    const alle = [...ENERGY_CLIPS[e], ...mixamoForEnergy(e, genres)];
    return alle.filter(auswahl.passt);
  };
  const einstieg = (alt: string, beatOld: number, neu: string) => bestEntry(alt, beatOld, neu, takt === 3 ? 3 : 2);

  const cast = [...song.cast].sort((a, b) => rankOf(a) - rankOf(b) || Math.abs(a.position) - Math.abs(b.position));
  const order = cast.map((c) => c.avatarId);
  const clipsOf = (id: string) => new Set([...(avatarById.get(id)?.clips ?? []), ...mixamoClips.map((c) => c.id)]);
  const available = Object.fromEntries(order.map((id) => [id, clipsOf(id)]));
  const recent: Record<string, string[]> = Object.fromEntries(order.map((id) => [id, []]));

  const bekannt = abschnitteOf(song);
  const sections = bekannt.length
    ? contiguous(bekannt, song.track.durationMs)
    : // weder Lyrics noch Wiederholungen im Klang: aus dem Energieverlauf (Song-Gedächtnis), sonst nach der Länge geschätzt
      (song.memory?.energy && sectionsFromEnergy(song.memory.energy, song.track.durationMs, barMs)) ||
      fallbackSections(song.track.durationMs, barMs);

  const phrases: Phrase[] = [];
  let prevFormation: Formation | undefined;
  // endete die letzte Phrase im Gleichtakt (alle dieselbe Bewegung auf denselben Schlag)?
  let inUnison = false;
  // Band (nach Genre und Credits): Instrumentalteile mit Schwung werden zum Solo eines Musikers
  const rollen = besetzungOf(song);
  const solisten = solistenOf(rollen, bandKindOf(song));
  // wer das erste Solo bekommt, gehört zum Ritual
  let solos = opts.ritual?.solo ?? 0;

  const { rampPhrase, addAnswer, callAndResponse, pairUp, breakLoops, limitUnison } = phrasenWerkzeug({
    song,
    cast,
    order,
    available,
    genres,
    variant,
    beatMs,
    barMs,
    timeScale,
    takt,
    einstieg,
    clipsFor,
    weightOf,
    rRamp,
  });

  // Schlussrefrain als Höhepunkt; der Refrain hat eine feste Routine (Wiedererkennung wie bei echten Shows)
  const lastChorus = sections.map((x) => x.kind).lastIndexOf("chorus");
  const finalChorus = (i: number) => i === lastChorus && sections.filter((x) => x.kind === "chorus").length > 1;
  let chorusRoutine: string | undefined;
  // Thema mit Variation: die zweite Hälfte jeder Refrain-Phrase antwortet mit einem verwandten Clip (fest je Song, damit
  // der Refrain erkennbar bleibt); im Schlussrefrain mit einem größeren als die Antwort davor (die Routine ist oft schon
  // der größte Clip)
  let chorusAnswer: string | undefined;
  const answerFor = (routine: string, common: string[], final: boolean) => {
    const from = clipSize(routine);
    const others = common.filter((c) => c !== routine);
    if (final) {
      const base = chorusAnswer ? clipSize(chorusAnswer) : from;
      const fresh = others.filter((c) => c !== chorusAnswer);
      // größer – ist die Antwort schon ganz groß, mindestens gleich groß, aber eine andere
      const larger = fresh.filter((c) => clipSize(c) > base);
      const bigger = larger.length ? larger : fresh.filter((c) => clipSize(c) >= base);
      if (bigger.length) return rTheme.weighted(bigger.map((c) => [c, weightOf(c) * rampFit(c, base, genres)] as const));
    }
    if (chorusAnswer && others.includes(chorusAnswer)) return chorusAnswer;
    if (!others.length) return undefined;
    // verwandt: ähnlich groß wie die Routine, passend zum Refrain
    const picked = rTheme.weighted(
      others.map((c) => [c, weightOf(c, "chorus") / (1 + 4 * Math.abs(clipSize(c) - from))] as const),
    );
    if (!final) chorusAnswer = picked;
    return picked;
  };
  for (const [secIndex, sec] of sections.entries()) {
    const chorusNo = sections.slice(0, secIndex).filter((x) => x.kind === "chorus").length;
    let t = sec.startMs;
    let inSection = 0;
    while (t < sec.endMs - 1) {
      const bars = r.weighted([
        [8, 2],
        [16, 1],
      ] as const);
      let end = Math.min(t + bars * barMs, sec.endMs);
      if (sec.endMs - end < 4 * barMs) end = sec.endMs; // kurze Reste anhängen
      // Vorrefrain: die letzten Takte als Anlauf abtrennen (alle Entscheidungen dieser Phrase bleiben wie ohne)
      const rampFrom =
        sec.kind === "prechorus" && end === sec.endMs && end - t >= 2 * ANLAUF_BARS * barMs
          ? end - ANLAUF_BARS * barMs
          : undefined;
      const energy = sectionEnergy(sections, secIndex, song);
      const isFirst = phrases.length === 0;
      const planned =
        isFirst && sec.kind === "intro"
          ? "frei"
          : momentFor(sec.kind, energy, inSection, rMoment, briefFor(song.show, sec.kind)?.moment);
      // Gleichtakt höchstens UNISON_MAX_BARS am Stück: endete die Phrase davor im selben Abschnitt im Gleichtakt, beginnt
      // diese als Kanon (ein neuer Abschnitt – z. B. der Refrain-Einsatz – steigt wieder gemeinsam ein)
      const moment: Moment = planned === "synchron" && inUnison && inSection > 0 ? "kanon" : planned;
      inSection++;
      const sync: boolean = moment === "synchron";
      // Halftime: in der Bridge tanzt die Gruppe ihre Clips auf halber Geschwindigkeit (nicht im Solo – die Crew hält still)
      const halftime = sec.kind === "bridge" && moment !== "solo" && takt === 4;
      // Thema mit Variation: im zweiten Refrain tanzt die Gruppe die Routine (samt Antwort) seitenverkehrt
      const mirrored =
        sec.kind === "chorus" && chorusNo === MIRRORED_CHORUS && !finalChorus(secIndex) && (sync || moment === "kanon");
      const formationOptions = FORMATIONS[sec.kind].filter((f) => f !== prevFormation || FORMATIONS[sec.kind].length === 1);
      let formation = r.pick(formationOptions);
      let camera = r.pick(CAMERAS[sec.kind]);
      // Handschrift: aus denselben Einstellungen des Abschnitts, aber nach dem Stil des Songs gewichtet
      if (handschrift) {
        const w = HANDSCHRIFT_CAMERAS[handschrift];
        camera = rHand.weighted(CAMERAS[sec.kind].map((c) => [c, w[c] ?? 1] as const));
      }
      if (moment === "solo") {
        // Solo: Lead vorne im Spot, Kamera bleibt nah dran
        formation = "spotlight";
        if (!["nah", "halbnah", "zoom"].includes(camera)) camera = rMoment.pick(["nah", "halbnah"] as const);
      }
      prevFormation = formation;
      const solo =
        sec.kind === "instrumental" && energy >= 2 && solisten.length ? solisten[solos++ % solisten.length] : undefined;
      if (solo) camera = "solo"; // auf den Solisten (Director richtet sie auf ihn aus)
      // Aus dem Publikum: manchmal statt der Totale über die Köpfe filmen
      if (
        camera === "totale" &&
        (sec.kind === "chorus" || sec.kind === "instrumental") &&
        rCam.next() < (handschrift ? UEBERKOPF_CHANCE[handschrift] : 0.4)
      )
        camera = "ueberkopf";
      // nicht zusammen mit Kreisfahrt (hebt sich auf) oder Nahaufnahme (Sänger dreht sich weg)
      const turn =
        moment !== "solo" &&
        rTurn.next() < (TURN_CHANCE[sec.kind] ?? 0) &&
        camera !== "kreisfahrt" &&
        camera !== "kran" &&
        camera !== "nah" &&
        camera !== "solo" &&
        end - t >= 4 * barMs;

      const pool = (id: string, avoid: string[]) => {
        const all = clipsFor(energy).filter((c) => available[id]!.has(c));
        const fresh = all.filter((c) => !avoid.includes(c));
        return (fresh.length ? fresh : all).map((c) => [c, weightOf(c, sec.kind)] as const);
      };

      const moves: Record<string, string> = {};
      let answer: { clip: string; atMs: number } | undefined;
      if (moment === "synchron" || moment === "kanon") {
        // gemeinsam getanzt: keine Bodenakrobatik (die Gruppe läge sonst am Boden)
        const common = clipsFor(energy).filter((c) => order.every((id) => available[id]!.has(c)) && !CLIP_TRAITS[c]?.tags.floor);
        const lead = order[0]!;
        const fresh = common.filter((c) => !recent[lead]!.includes(c));
        const picked = r.weighted((fresh.length ? fresh : common).map((c) => [c, weightOf(c, sec.kind)] as const));
        // Refrain: dieselbe Routine in jedem Refrain (solange alle sie haben)
        const clip =
          sec.kind === "chorus" && chorusRoutine && order.every((id) => available[id]!.has(chorusRoutine!))
            ? chorusRoutine
            : picked;
        if (sec.kind === "chorus" && !chorusRoutine) chorusRoutine = clip;
        order.forEach((id) => (moves[id] = clip));
        const phraseBars = Math.round(((rampFrom ?? end) - t) / barMs);
        const half = Math.floor(phraseBars / 2);
        if (sec.kind === "chorus" && clip === chorusRoutine && half >= THEME_MIN_BARS) {
          const b = answerFor(clip, common, finalChorus(secIndex));
          if (b) answer = { clip: b, atMs: t + (phraseBars - half) * barMs };
        }
      } else if (moment === "solo") {
        // Lead tanzt, die Crew hält still (atmet nur)
        order.forEach((id, i) => {
          if (i > 0) return (moves[id] = available[id]!.has(IDLE_CLIP) ? IDLE_CLIP : (pool(id, [])[0]?.[0] ?? IDLE_CLIP));
          const opts = pool(id, recent[id]!);
          moves[id] = opts.length ? r.weighted(opts) : IDLE_CLIP;
        });
      } else {
        const used = new Set<string>();
        order.forEach((id, i) => {
          // Beim Songstart grüßen der Lead und alle Artists, denen du folgst (Auftritt in einer Fassung des Abends)
          const followed = !!song.user?.artists[cast[i]?.artistId ?? ""]?.following;
          if ((i === 0 || followed) && phrases.length === 0 && sec.kind === "intro") {
            const greet = [entrance, WAVE_CLIP].find((c) => available[id]!.has(c));
            if (greet) return (moves[id] = greet);
          }
          // Nebenfiguren möglichst andere Variante als die anderen
          const opts = pool(id, [...recent[id]!, ...used]);
          const drawn = opts.length ? r.weighted(opts) : IDLE_CLIP;
          // Kontrast: der Lead nimmt die größte Figur aus seiner Auswahl (Zufall verbraucht wie im freien Tanz)
          const clip = moment === "kontrast" && i === 0 && opts.length ? biggest(opts.map(([c]) => c)) : drawn;
          used.add(clip);
          moves[id] = clip;
        });
      }

      const prev = phrases.at(-1);
      const s = slots(formation, order.length);
      // Kanon: Welle von links nach rechts – je Platz einen Schlag später
      const leftToRight = order.map((_, i) => i).sort((a, b) => s[a]![0] - s[b]![0]);
      const kanonBeats = (i: number) => leftToRight.indexOf(i) * kanonSchritt(takt);
      phrases.push({
        startMs: t,
        endMs: rampFrom ?? end,
        section: sec.kind,
        energy,
        sync,
        moment,
        formation,
        camera,
        // Schnitte: bei hoher Energie, stehender Einstellung und ohne Drehbühne eine zweite Einstellung
        ...(energy >= (handschrift ? CUT_FROM_ENERGY[handschrift] : 2) &&
        !turn &&
        moment !== "solo" &&
        STATIC_SHOTS.includes(camera) &&
        end - t >= 8 * barMs
          ? { cut: rCam.pick(STATIC_SHOTS.filter((x) => x !== camera && x !== "vogel")) }
          : {}),
        turn,
        ...(solo ? { solo } : {}),
        ...directives(song, sec.kind),
        moves: Object.fromEntries(
          order.map((id, i) => {
            const clip = moves[id]!;
            // Zufallsfolge wie bisher verbrauchen (früher: zufälliger Versatz 0/2/4) – sonst verschieben sich alle
            // späteren Entscheidungen (Formation, Kamera) jedes Songs
            if (!(moment === "kanon" || sync || moment === "solo" || i === 0)) r.pick([0, 2, 4]);
            const beforeMove = prev?.moves[id];
            const before = beforeMove && lastPart(beforeMove);
            // Kontrast: die Crew tanzt auf halber Geschwindigkeit, der Lead in vollem Tempo
            const half = halftime || (moment === "kontrast" && i > 0 && takt === 4);
            // läuft der Clip weiter, bleibt alles, wie es ist
            if (
              before?.clip === clip &&
              !!before.mirror === mirrored &&
              !!before.half === half &&
              (moment !== "kanon" || before.offsetBeats === kanonBeats(i))
            )
              return [id, { ...before }];
            // Einstieg: die Phase des neuen Clips, deren Pose an die des alten in diesem Moment anschließt; im Gleichtakt
            // und Kanon bestimmt der Lead die Phase für alle (sonst liefen sie auseinander)
            const entryOf = (who: string) => {
              const pm = prev?.moves[who];
              const m = pm && lastPart(pm);
              if (!m) return 0;
              const beatOld = clipBeatAt(m, t, timeScale);
              return einstieg(m.clip, beatOld, moves[who]!);
            };
            const together = sync || moment === "kanon";
            const entry = together ? entryOf(order[0]!) : entryOf(id);
            const offsetBeats = entry + (moment === "kanon" ? kanonBeats(i) : 0);
            // im Gleichtakt: jede Figur ein wenig anders spät (fest je Figur, 0–80 ms), der Lead genau auf dem Schlag
            const lagMs = sync && i > 0 ? Math.round(lifeSeed(id) * 80) : 0;
            // Lead beginnt die neue gemeinsame Bewegung, die Gruppe folgt einen oder zwei Schläge später (fest je Figur)
            const followBeats = sync && i > 0 && before && before.clip !== clip ? 1 + Math.round(lifeSeed(id)) : 0;
            return [
              id,
              {
                clip,
                offsetBeats,
                clipStartMs: t,
                ...(lagMs ? { lagMs } : {}),
                ...(followBeats ? { followBeats } : {}),
                ...(half ? { half: true as const } : {}),
              },
            ];
          }),
        ),
        positions: Object.fromEntries(order.map((id, i) => [id, s[i]!])),
      });

      if (answer) addAnswer(phrases.at(-1)!, answer, kanonBeats);
      if (moment === "frage") callAndResponse(phrases.at(-1)!);
      if (moment === "paare") pairUp(phrases.at(-1)!);
      // ohne Paar (z. B. nur singende Gäste am Rand): die Phrase tanzt frei – so heißt sie dann auch
      if (moment === "paare" && !Object.values(phrases.at(-1)!.moves).some((m) => m.mirror)) phrases.at(-1)!.moment = "frei";
      breakLoops(phrases.at(-1)!);
      inUnison = sync && !limitUnison(phrases.at(-1)!, kanonBeats);
      // die ganze Bewegung kippt: was schon gespiegelt war (Wiederholung auf der anderen Seite), läuft wieder normal
      if (mirrored)
        for (const m of Object.values(phrases.at(-1)!.moves)) {
          m.mirror = true;
          m.then = m.then?.map((x) => withSide(x, !x.mirror));
        }

      order.forEach((id) => {
        const list = recent[id]!;
        for (const c of moveClips(phrases.at(-1)!.moves[id]!)) if (list.at(-1) !== c) list.push(c);
        while (list.length > 4) list.shift();
      });
      if (rampFrom !== undefined) {
        phrases.push(rampPhrase(phrases.at(-1)!, rampFrom, end));
        breakLoops(phrases.at(-1)!);
      }
      t = end;
    }
  }

  // Einsatz: der Countdown gehört dem Opener, dem Höhepunkt und der Zugabe; sonst eine stille Fassung, reihum
  const countdowns = countdownPhase(opts.phase ?? "auftakt");
  const cueOptions = QUIET_CUES.filter((q) => !opts.avoidCues?.has(q));
  const cue = countdowns
    ? undefined
    : rng(`${song.trackKey}:einsatz${variant}`).pick(cueOptions.length ? cueOptions : QUIET_CUES);
  const climaxes = planClimaxes(phrases, barMs, countdowns, cue, takt);
  // Finale: ohne Gedächtnis, beim Opener und bei der Zugabe nach Energie (Rücken an Rücken oder Umarmung); sonst die
  // Reihe Arm in Arm oder die zur Energie passende Fassung des Paars – nie wie in den letzten zwei Songs
  const calm = (phrases.findLast((p) => p.section === "chorus")?.energy ?? 2) <= 1;
  const finaleOptions = (["reihe", calm ? "umarmen" : "ruecken"] satisfies FinaleKind[]).filter(
    (k) => !opts.avoidFinales?.has(k),
  );
  const finale =
    ((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidFinales?.size) || opts.phase === "zugabe"
      ? undefined
      : rng(`${song.trackKey}:finale${variant}`).pick<FinaleKind>(finaleOptions.length ? finaleOptions : ["reihe"]);
  // eigene Zufallsfolge: die Handkamera ändert nichts an den übrigen Entscheidungen
  const rFan = rng(`${song.trackKey}:fan`);
  const crowdStyle = crowdStyleFor(song);
  // Vorspann (erster Song des Abends): das Intro beginnt mit Saallicht und Warten – die Band ruht bis zum Einsatz
  const intro = sections[0]?.kind === "intro" ? sections[0] : undefined;
  const vorspann = (opts.phase ?? "auftakt") === "auftakt" && intro ? planVorspann(intro.endMs, barMs) : null;
  // Handkamera und Abschied wie ohne Vorspann (gleiche Zufallsfolge), die Ruhe-Phrase kommt erst danach dazu
  // Winkel aus der Menge zuletzt, mit eigener Zufallsfolge; bei der La-Ola bleibt die weite Einstellung
  const rCrowd = rng(`${song.trackKey}:publikumswinkel`);
  // Rollen: bei Songs mit Hintergrundstimmen stehen Hintergrundsänger am Rand statt zu tanzen
  const chor = planChor(song, order, available, opts.chor);
  const shown = phrases.map((p, i) => {
    // Rap und Techno haben keine La-Ola; geschnitten wird wie im Pop
    const wave = waveShots(p, crowdStyle === "rock" || crowdStyle === "ballade" ? crowdStyle : null);
    const cut = farewell(fanShots(wave, barMs, rFan, handschrift), i === phrases.length - 1);
    const p2 = wave === p ? crowdShots(cut, rCrowd, handschrift) : cut;
    return chor ? mitChor(p2, chor, order) : p2;
  });
  if (vorspann) withVorspann(shown, vorspann.einsatzMs, available);
  // fließender Übergang: die Traverse bleibt unten (kein Aufbau im Intro)
  const einrichten = opts.anschluss === "fliessend" ? null : planEinrichten(opts.phase, intro?.endMs, barMs);
  // eigene Zufallsfolge: ändert nichts an den übrigen Entscheidungen
  // … und was heute schon in einem anderen Song lief, kommt an diesem Abend nicht noch einmal (Zufall auf 1 = nie)
  const heute = (art: SeltenerMoment, roll: number) => (opts.gelaufen?.includes(art) ? 1 : roll);
  const stromausfall = planStromausfall(phrases, barMs, song.lyrics, {
    phase: opts.phase,
    roll: heute("stromausfall", rng(`${song.trackKey}:stromausfall`).next()),
    force: opts.stromausfall,
  });
  const rKostuem = rng(`${song.trackKey}:kostuem`);
  const kostuem = planKostuem(phrases, barMs, (song.cast.find((c) => c.role === "lead") ?? song.cast[0])?.outfit, {
    phase: opts.phase,
    roll: heute("kostuem", rKostuem.next()),
    pick: rKostuem.next(),
    force: opts.kostuem,
  });
  const gast = planGast(phrases, barMs, song.track.durationMs, {
    phase: opts.phase,
    roll: heute("gast", rng(`${song.trackKey}:gast`).next()),
    feature: song.track.isFeature || song.cast.some((c) => c.role === "feature"),
    force: opts.gast,
  });
  const singAlong = opts.singAlong === false ? null : planSingAlong(phrases, climaxes, barMs, song.lyrics);
  const publikumsbad = planPublikumsbad(phrases, barMs, beatMs, {
    phase: opts.phase,
    roll: heute("publikumsbad", rng(`${song.trackKey}:publikumsbad`).next()),
    feature: song.track.isFeature || song.cast.some((c) => c.role === "feature"),
    busy: [singAlong, kostuem],
    force: opts.publikumsbad,
  });
  // Leuchtanzug im zweiten Refrain: eigene Zufallsfolge, nie zugleich mit einem anderen Moment
  const leuchtanzug = planLeuchtanzug(phrases, barMs, {
    phase: opts.phase,
    roll: heute("leuchtanzug", rng(`${song.trackKey}:leuchtanzug`).next()),
    force: opts.leuchtanzug,
    busy: [stromausfall, kostuem, singAlong, publikumsbad, gast && { startMs: gast.inMs, endMs: gast.outMs }],
  });
  // Duell im ersten Band-Solo: eigene Zufallsfolge, nie zugleich mit einem anderen Moment
  const duell = planDuell(phrases, barMs, {
    band: rollen.includes("gitarre") && rollen.includes("bass") ? "rock" : null,
    phase: opts.phase,
    roll: heute("duell", rng(`${song.trackKey}:duell`).next()),
    force: opts.duell,
    busy: [stromausfall, kostuem, publikumsbad, gast && { startMs: gast.inMs, endMs: gast.outMs }],
  });
  // DJ-Modus: Karussell aus Szenen, wenn der Song keine Liedstruktur hat (eigene Zufallsfolge)
  const karussell = djModus(song) ? planKarussell(phrases, barMs, rng(`${song.trackKey}:karussell${variant}`)) : null;
  // Kreistanz in Folk-Songs, Polonaise in Schlagern: eigene Zufallsfolgen, nie zugleich mit einem anderen Moment
  const momente = [
    vorspann && { startMs: 0, endMs: vorspann.einsatzMs },
    stromausfall,
    kostuem,
    singAlong,
    publikumsbad,
    leuchtanzug,
    duell,
    gast && { startMs: gast.inMs, endMs: gast.outMs },
  ];
  const gruppentanz = {
    ids: mitGesten(order, chor ?? undefined),
    ruhig: crowdStyle === "ballade" || opts.phase === "durchatmen",
    busy: [
      ...momente,
      // Innehalten vor dem großen Einsatz: der Kreis stünde mitten im Aufstellen still
      ...climaxes.filter((k) => k.countdown).map((k) => ({ startMs: k.atMs - barMs, endMs: k.atMs })),
    ],
  };
  const kreistanz = stil
    ? null
    : planKreistanz(phrases, barMs, {
        ...gruppentanz,
        genres: songGenres(song),
        roll: rng(`${song.trackKey}:kreistanz`).next(),
        force: opts.kreistanz,
      });
  // Polonaise in Schlagern (auch nach dem Songtyp), wenn sie nicht schon im Kreis tanzen
  const polonaise =
    // zum Ansehen des Paartanzes
    kreistanz || stil || (opts.paartanz && !opts.polonaise)
      ? null
      : planPolonaise(phrases, barMs, {
          ...gruppentanz,
          genres,
          roll: rng(`${song.trackKey}:polonaise`).next(),
          force: opts.polonaise,
        });
  // Line Dance in Countrysongs
  const linedance =
    kreistanz || polonaise || stil
      ? null
      : planLineDance(phrases, barMs, {
          ...gruppentanz,
          genres: songGenres(song),
          roll: rng(`${song.trackKey}:linedance`).next(),
          force: opts.linedance,
        });
  // Paartanz im Walzer und im Tango, auch in ruhigen – und Discofox im Schlager, Rock’n’Roll in seinem Genre, wenn die Crew dort nichts
  // anderes tanzt
  const paarArt =
    stil === "tango" ? "tango" : typeof opts.paartanz === "string" ? opts.paartanz : paarArtOf(genres, barMs, gruppentanz.ruhig);
  const paartanz =
    stil === "walzer" || stil === "tango" || (!stil && paarArt && !kreistanz && !polonaise && !linedance)
      ? planPaartanz(phrases, barMs, {
          ...gruppentanz,
          art: stil === "walzer" ? undefined : paarArt,
          // mitten im Song in den Walzer gewechselt: davor ist es zu spät, und gleich danach stünde das Paar schon auf seinem Platz
          busy: [...gruppentanz.busy, { startMs: 0, endMs: song.memory?.dreier?.abMs ?? 0 }],
          roll: rng(`${song.trackKey}:paartanz`).next(),
          force: !!opts.paartanz,
        })
      : null;
  // Deutschrock: ein Refrain Arm in Arm (auch in Balladen), dazu Fahnen und Bengalos in der Menge
  const deutschrock = !stil && (opts.deutschrock || istDeutschrock(genres));
  const arminarm =
    deutschrock && !kreistanz && !polonaise && !linedance && !paartanz
      ? planArmInArm(phrases, barMs, {
          ids: gruppentanz.ids,
          busy: gruppentanz.busy,
          roll: rng(`${song.trackKey}:arminarm`).next(),
          force: opts.deutschrock,
        })
      : null;
  const fankurve = deutschrock
    ? planFankurve(phrases, barMs, {
        ruhig: gruppentanz.ruhig,
        roll: rng(`${song.trackKey}:bengalo`).next(),
        force: opts.deutschrock,
        busy: [stromausfall, kostuem, leuchtanzug, publikumsbad],
      })
    : null;
  // Techno: Laserdecke und Lichttunnel rund um den Drop
  const rave =
    (crowdStyle === "techno" && opts.phase !== "durchatmen") || opts.rave
      ? planRave(phrases, climaxes, trustedDrops(song.memory), barMs, [stromausfall, kostuem, leuchtanzug, publikumsbad])
      : undefined;
  // Zuschauergruppen: eigene Zufallsfolge, nie zugleich mit einem anderen Moment
  // beim Durchatmen holt die Menge die Feuerzeuge raus – dort nicht
  const gruppen = planGruppen(phrases, barMs, {
    style: opts.phase === "durchatmen" ? "ballade" : crowdStyle,
    ohneStruktur: !!karussell,
    roll: rng(`${song.trackKey}:gruppen`).next(),
    force: opts.gruppen,
    busy: [
      vorspann && { startMs: 0, endMs: vorspann.einsatzMs },
      stromausfall,
      kostuem,
      singAlong,
      publikumsbad,
      leuchtanzug,
      duell,
      kreistanz,
      polonaise,
      linedance,
      paartanz,
      arminarm,
      gast && { startMs: gast.inMs, endMs: gast.outMs },
    ],
  });
  // Rap und Rock: vor dem Refrain macht die Menge Platz (auch vor dem großen Einsatz: genau dann geht es los)
  const pits =
    ((crowdStyle === "rap" || crowdStyle === "rock") && !stil && opts.phase !== "durchatmen") || opts.pit
      ? planPits(phrases, barMs, {
          busy: [...momente, gruppen, kreistanz, polonaise, linedance, paartanz, arminarm],
          wall: crowdStyle === "rock" ? wallPasst(genres) : rng(`${song.trackKey}:wall`).next() < 0.5,
          circle: crowdStyle === "rock",
          nur: opts.pit,
        })
      : [];
  // Eigenheiten der Figuren: eigene Zufallsfolge, nie neben einem anderen Moment und nicht, während die Figur singt
  const eigenheiten = planEigenheiten(phrases, {
    barMs,
    order,
    singt: (id) => {
      const wer = song.cast.find((c) => c.avatarId === id && c.role !== "backup")?.artistId;
      const zeilen = wer && song.lyrics && song.lyrics.quality !== "plain" ? song.lyrics.lines : [];
      return zeilen.filter((l) => !l.agent || !song.lyrics?.singers?.[l.agent] || song.lyrics.singers[l.agent] === wer);
    },
    busy: [
      ...gruppentanz.busy,
      ...[kreistanz, polonaise, linedance, paartanz, arminarm, gruppen],
      ...(karussell?.szenen.filter((s) => s.art === "pult") ?? []),
    ],
    seed: song.trackKey,
  });
  // Fan mit Schild: zur Zugabe im letzten Refrain auf der Bühne (nicht neben einem Gast)
  const fanBuehne = opts.fan?.buehne && !gast ? planFanBuehne(phrases, barMs, song.track.durationMs) : null;
  const fan = opts.fan ? { step: opts.fan.step, ...(fanBuehne && { buehne: fanBuehne }) } : null;
  // Call-and-Response: aus den Lyrics (ohne Zufall)
  const chorusSecs = sections.filter((s) => s.kind === "chorus");
  const rufe =
    song.lyrics && song.lyrics.quality !== "plain"
      ? planRufe(song.lyrics.lines, (ms) => chorusSecs.some((s) => s.startMs <= ms && ms < s.endMs))
      : [];
  const live = planLive(opts.live, {
    lines: song.lyrics && song.lyrics.quality !== "plain" ? song.lyrics.lines : undefined,
    firstChorusMs: chorusSecs[0]?.startMs,
    einsatzMs: vorspann?.einsatzMs ?? 0,
    barMs,
  });
  return {
    trackKey: song.trackKey,
    entrance,
    farewell: exitGesture,
    bow,
    ...(cue && { cue }),
    ...(finale && { finale }),
    ...(handschrift && { handschrift }),
    ...(vorspann && { vorspann }),
    ...(einrichten && { einrichten }),
    ...(opts.anschluss && { anschluss: opts.anschluss }),
    ...(stromausfall && { stromausfall }),
    ...(kostuem && { kostuem }),
    ...(gast && { gast }),
    ...(publikumsbad && { publikumsbad }),
    ...(rufe.length && { rufe }),
    ...(live && { live }),
    ...(leuchtanzug && { leuchtanzug }),
    ...(duell && { duell }),
    ...(gruppen && { gruppen }),
    ...(pits.length && { pits }),
    ...(kreistanz && { kreistanz }),
    ...(polonaise && { polonaise }),
    ...(linedance && { linedance }),
    ...(paartanz && { paartanz }),
    ...(arminarm && { arminarm }),
    ...(fankurve && { fankurve }),
    ...(rave && { rave }),
    ...(eigenheiten.length && { eigenheiten }),
    ...(karussell && { karussell }),
    ...(chor && { chor }),
    ...(fan && { fan }),
    bpm,
    beatMs,
    barMs,
    timeScale,
    phrases: ohneStillstand(shown, barMs, handschrift),
    order,
    climaxes,
    durationMs: song.track.durationMs,
    crowdStyle,
    ...(stil && { stil }),
    singAlong,
    knownDrops: trustedDrops(song.memory),
    knownPauses: trustedPauses(song.memory),
  };
}

/**
 * Vorspann: vor dem Einsatz eine eigene Phrase, in der alle ruhen (die Crew steht noch hinter der Bühne, der Lead im
 * Hubpodest). Die Clips der Intro-Phrase laufen ab Songbeginn weiter (Anschlüsse an spätere Phrasen bleiben, wie sie
 * geplant sind). Ändert keine Zufallsfolge des Planers.
 */
function withVorspann(phrases: Phrase[], einsatzMs: number, available: Record<string, Set<string>>) {
  const first = phrases[0];
  if (!first || first.endMs <= einsatzMs) return;
  const rest = (id: string, m: Move): Move => ({
    clip: available[id]?.has(IDLE_CLIP) ? IDLE_CLIP : m.clip,
    clipStartMs: 0,
    offsetBeats: 0,
  });
  const idle: Phrase = {
    ...first,
    endMs: einsatzMs,
    moment: "frei",
    sync: false,
    camera: "totale",
    cut: undefined,
    turn: false,
    moves: Object.fromEntries(Object.entries(first.moves).map(([id, m]) => [id, rest(id, m)])),
  };
  first.startMs = einsatzMs;
  phrases.unshift(idle);
}
