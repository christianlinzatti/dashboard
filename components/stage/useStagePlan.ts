"use client";

import type { EveningPhase } from "@/lib/show/evening";
import { HANDSCHRIFTEN, type Handschrift } from "@/lib/dance/typen";
import { geschmackFuer, handschriftFaktor, mitLieblingen, notiereBuehne, type Neigung } from "@/lib/show/geschmack";
import { chantName, micCheckOf, vorspannChant } from "@/lib/stage/vorspann-show";
import { useEffect, useMemo } from "react";
import { avatars } from "@/lib/avatars/catalog";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { forcedPause } from "@/lib/show/pause";
import { UMBAU_CLIPS } from "@/lib/stage/umbaupause";
import { planChoreography } from "@/lib/dance/plan";
import { useSettings } from "@/lib/settings";
import { bigNightEarned } from "@/lib/show/stimmung";
import { PROFIL, profilEffects, profilHandschrift, profilStimmung } from "@/lib/show/profil";
import { useShowProfil } from "@/lib/show/use-profil";
import { programmStore } from "@/lib/playlists/programm";
import { useBuehnenWahl } from "@/lib/playlists/stil";
import { albumFinale } from "@/lib/stage/albumabend";
import { abschnitteOf } from "@/lib/song-context/abschnitte";
import { useSongContext } from "@/lib/song-context/store";
import { planBand } from "@/lib/stage/band";
import { planEffects } from "@/lib/stage/effects";
import { encoreCalls, nameCalls, singersOf } from "@/lib/stage/name-calls";
import { forcedWidmung, widmungFor, widmungSign } from "@/lib/show/widmung";
import { forcedLiveWissen, liveWissenFor } from "@/lib/show/live-wissen";
import { forcedLeuchtanzug } from "@/lib/stage/leuchtanzug";
import { forcedDuell } from "@/lib/stage/duell";
import { forcedGruppen } from "@/lib/stage/gruppen";
import { forcedPit } from "@/lib/stage/pits";
import { forcedKreistanz } from "@/lib/stage/kreistanz";
import { forcedPolonaise } from "@/lib/stage/polonaise";
import { forcedDeutschrock } from "@/lib/stage/fankurve";
import { forcedRap } from "@/lib/stage/geldregen";
import { forcedLaserfigur } from "@/lib/stage/laser-show";
import { hatBoxenwand } from "@/lib/stage/boxenwand";
import { forcedLichtdecke, mitLichtdecke } from "@/lib/stage/lichtdecke";
import { forcedRave } from "@/lib/stage/rave";
import { forcedLineDance } from "@/lib/stage/linedance";
import { forcedPaartanz } from "@/lib/stage/paartanz";
import { ritualFor } from "@/lib/show/ritual";
import { forcedChor } from "@/lib/stage/rollen";
import { forcedAbgang, mitUebergabe, nahtlosNach } from "@/lib/show/dj-set";
import { upNextStore } from "@/lib/show/up-next";
import { forcedAnschluss } from "@/lib/show/anschluss";
import { anschlussOf, transitionStore } from "@/lib/show/transition";
import { useStore } from "zustand";
import { FAN_SIGN, forcedFanStory, type FanStory } from "@/lib/show/fan-geschichte";
import {
  forcedNotizen,
  mitNotizCues,
  notizDunkel,
  notizStore,
  orteIn,
  type AblaufOrt,
  type RegieNotiz,
} from "@/lib/show/regie-notiz";
import { gelaufeneMomente } from "@/lib/show/momente";
import { currentEvening, recapStore } from "@/lib/show/recap";
import { useListenerName } from "@/lib/personal/listener-name";
import { signTexts } from "@/lib/stage/fan-signs";
import { planMitrufe } from "@/lib/live/mitruf";
import { forcedRudern } from "@/lib/stage/rudern";
import { planDoubletime } from "@/lib/show/doubletime";
import { tonOf } from "@/lib/show/ton";
import {
  setlistStore,
  useEveningPhase,
  useFanStoryKey,
  useStimmung,
  usePreviousTheme,
  useRecentClipsKey,
  useRecentGesturesKey,
  useSingAlongDue,
  useSet,
  useTourTheme,
} from "@/lib/stage/setlist";
import { stageInfo } from "@/lib/stage/stage-info";
import { pultToene } from "@/lib/stage/uebergabe";
import { dayPhaseHere } from "@/lib/stage/daylight";
import { aufnahmeStore } from "@/lib/video/aufnahme";
import { djRemix } from "@/lib/song-context/remix";
import { richtungImTitel } from "@/lib/song-context/titel-richtung";
import { tanzstilOf } from "@/lib/song-context/tanzstil";
import { THEMES, themedPalette, themeFor, type Theme } from "@/lib/stage/themes";
import type { ThemeId } from "@/lib/show/auswahl";
import type { SeltenerMoment } from "@/lib/show/protokoll";
import { moveClips } from "@/lib/dance/bewegung";

const gewichte = (n: Neigung) =>
  Object.fromEntries(HANDSCHRIFTEN.map((h) => [h, handschriftFaktor(n, h)])) as Record<Handschrift, number>;

const KEINE_NOTIZEN: RegieNotiz[] = [];

/**
 * Was auf der Bühne passiert, bevor gerendert wird: Bühne (Thema, Tour-Look), Choreografie, Abendphase, Band,
 * Fan-Schilder, Spezialeffekte – und das Gedächtnis des Abends (Setlist) sowie die Bühnen-Info für die Fernbedienung.
 */
export function useStagePlan(
  forceTheme?: ThemeId,
  forceEvening?: EveningPhase,
  forceHandschrift?: Handschrift,
  forceStimmung?: number,
  forceStromausfall?: boolean,
  forceKostuem?: boolean,
  forceGast?: boolean,
  forcePublikumsbad?: boolean,
) {
  const raw = useSongContext((s) => s.song);
  // Kurzvideo (components/video): der Auftritt von vorhin noch einmal, mit demselben Plan
  const fest = useStore(aufnahmeStore, (s) => s.vorlage);
  // Bühnen-Thema: URL > Einstellung > Genre/Track; die Cover-Palette wird in Richtung Thema verschoben
  const themeChoice = useBuehnenWahl();
  // Gedächtnis des Abends: Bühne des vorigen Songs meiden, Tänze der letzten Songs seltener
  const prevTheme = usePreviousTheme(raw?.trackKey);
  const recentKey = useRecentClipsKey(raw?.trackKey);
  const tour = useTourTheme(raw?.artists[0]?.spotifyId, raw?.trackKey);
  // Bühnenstil nach Tageszeit (Einstellung): nur live – Demos und Screenshots wählen wie bisher
  const daytime = useSettings((s) => s.daytime);
  const frozenNow = useSongContext((s) => s.frozen);
  // je Song festgelegt: wechselt die Tageszeit mitten im Song, bleibt die Bühne bis zum nächsten
  const trackKey = raw?.trackKey;
  const dayPhase = useMemo(
    () => (daytime && !frozenNow && trackKey ? dayPhaseHere() : undefined),
    [daytime, frozenNow, trackKey],
  );
  // gelernter Geschmack, für diesen Song festgehalten; Demos nur mit ?geschmack=…
  const neigung = useMemo(() => geschmackFuer(trackKey), [trackKey]);
  // DJ-Set (lib/show/dj-set.ts): Bühne und DJ bleiben stehen
  const set = useSet(raw?.trackKey);
  const setBuehne = themeChoice === "auto" ? set.theme : undefined;
  const theme: Theme | null = raw
    ? THEMES[forceTheme ?? setBuehne ?? themeFor(raw, themeChoice, prevTheme, tour, dayPhase, neigung?.buehnen)]
    : null;
  // Palette nur neu berechnen, wenn sich Cover-Palette oder Bühne ändern – nicht bei jeder Ergänzung des Songs (Infos,
  // Konzerte …): Effekte und Publikum bauen ihre Materialien an der Palette, ein neues Objekt hieße neue Shader
  const basePalette = raw?.album.palette;
  const tinted = useMemo(
    () => (basePalette && theme?.tint ? themedPalette(basePalette, theme) : undefined),
    [basePalette, theme],
  );
  const song = useMemo(() => (raw && tinted ? { ...raw, album: { ...raw.album, palette: tinted } } : raw), [raw, tinted]);
  const bpm = useSongContext((s) => Math.round(s.live.bpm));
  const frozen = useSongContext((s) => s.frozen);
  const dark = song?.album.palette.dark ?? "#0b0712";

  // Neu planen nur, wenn sich Song, Abschnitte, Besetzung oder Tempo ändern
  // … und die Zahl der Hintergrundstimmen (Hintergrundsänger, lib/stage/rollen.ts)
  const sectionsKey = `${abschnitteOf(song)
    .map((s) => `${s.kind}${s.startMs}`)
    .join()}|${song?.lyrics?.lines.filter((l) => l.background).length ?? 0}`;
  // gefolgte Artists winken beim Songstart – die Daten kommen kurz nach dem Songwechsel
  const followKey = Object.entries(song?.user?.artists ?? {})
    .filter(([, a]) => a.following)
    .map(([id]) => id)
    .join();
  // Regie (Genres, Stimmung, KI-Brief, Tagesform) kommt kurz nach dem Songwechsel
  const showKey = `${raw?.variant}|${raw?.music.mood}|${raw?.music.typ}|${raw?.music.instrumente?.liste.join()}|${raw?.music.instrumente?.quelle}|${raw?.music.genres.join()}|${raw?.show?.motto}|${raw ? tanzstilOf(raw) : ""}|${raw?.memory?.drops.map((d) => d.ms).join()}|${raw?.memory?.energySeen ?? 0}|${raw?.memory?.eins?.abMs}|${raw?.memory?.eins?.stellen.join()}`;
  // Spannungsbogen des Abends (aufgezeichnet von useEveningTracker im Dashboard – auch ohne 3D-Szene)
  const tracked = useEveningPhase(raw?.trackKey, raw?.show?.mood ?? raw?.music.mood);
  // Demos und Screenshots können die Abendphase vorgeben (?abend=zugabe)
  const phase = forceEvening ?? tracked;
  // Stimmungspegel des Publikums (lib/show/stimmung.ts); Demos können ihn vorgeben (?stimmung=0.2)
  const trackedStimmung = useStimmung(raw?.trackKey);
  // Show-Profil (lib/show/profil.ts): Kamera- und Lichtstil, Stimmung der Menge, Effekte; Standard ändert nichts
  const { profil, bildmodus } = useShowProfil();
  const stimmung = forceStimmung ?? profilStimmung(profil, trackedStimmung);
  const handschrift = forceHandschrift ?? profilHandschrift(profil, bildmodus);
  // Mitsing-Moment höchstens jeden dritten Song (Zugabe immer)
  const singAlong = useSingAlongDue(raw?.trackKey, phase);
  // Auftritt, Abgang, Verbeugung, Einsatz und Finale: eine andere Fassung als die letzten Songs
  const entrancesKey = useRecentGesturesKey(raw?.trackKey, "entrance");
  const farewellsKey = useRecentGesturesKey(raw?.trackKey, "farewell");
  const bowsKey = useRecentGesturesKey(raw?.trackKey, "bow");
  const cuesKey = useRecentGesturesKey(raw?.trackKey, "cue");
  const finalesKey = useRecentGesturesKey(raw?.trackKey, "finale");
  const handKey = useRecentGesturesKey(raw?.trackKey, "handschrift");
  // Live-Wissen aus setlist.fm (Finale-Song, Fan-Liebling, Rarität) – die Statistik kommt mit den Konzerten nach
  const live = useMemo(() => (raw ? (forcedLiveWissen() ?? liveWissenFor(raw)) : null), [raw]);
  const liveKey = live ? `${live.kind}:${live.played}/${live.shows}` : "";
  // Geschichte im Publikum: Fan mit Schild rückt Song für Song vor, zur Zugabe auf die Bühne (?fan=3 / ?fan=zugabe)
  const trackedFanKey = useFanStoryKey(raw?.trackKey, phase);
  const fan = useMemo<FanStory | null>(() => {
    const forced = forcedFanStory();
    if (forced) return forced;
    if (!trackedFanKey) return null;
    const [step, buehne] = trackedFanKey.split(":");
    return { step: Number(step), buehne: buehne === "1" };
  }, [trackedFanKey]);
  const fanKey = fan ? `${fan.step}:${fan.buehne ? 1 : 0}` : "";
  // Übergang vom vorigen Song ohne Umbau (lib/show/anschluss.ts, gesetzt vom Abend-Tracker); Demos: ?anschluss=hoch
  const trackedAnschluss = useStore(transitionStore, (t) => anschlussOf(t, raw?.trackKey));
  const anschluss = forcedAnschluss() ?? trackedAnschluss;
  // seltene Momente, die heute schon in einem anderen Song liefen (als Text: ändert sich nur, wenn einer dazukommt)
  const gelaufenKey = useStore(recapStore, (r) =>
    trackKey && !frozenNow ? gelaufeneMomente(currentEvening(r.log, Date.now()), trackKey).join() : "",
  );
  // Tour-Ritual: vertraute Künstler begrüßen und verabschieden sich immer gleich (die Hörzahlen kommen nach)
  const ritual = raw ? ritualFor(raw) : null;
  const ritualKey = ritual ? Object.values(ritual).join() : "";
  const getanzt = useMemo(
    () =>
      fest
        ? fest.choreo
        : raw
          ? planChoreography(raw, bpm, {
              live,
              leuchtanzug: forcedLeuchtanzug() || undefined,
              duell: forcedDuell() || undefined,
              gruppen: forcedGruppen() || undefined,
              pit: forcedPit(),
              kreistanz: forcedKreistanz() || undefined,
              polonaise: forcedPolonaise() || undefined,
              linedance: forcedLineDance() || undefined,
              deutschrock: forcedDeutschrock() || undefined,
              rap: forcedRap() || undefined,
              rudern: forcedRudern() || undefined,
              rave: forcedRave() || undefined,
              lichtdecke: forcedLichtdecke() || undefined,
              laser: forcedLaserfigur(),
              paartanz: forcedPaartanz() || undefined,
              chor: forcedChor() || undefined,
              ritual,
              fan,
              avoidClips: new Set(recentKey ? recentKey.split(",") : []),
              phase,
              singAlong,
              anschluss,
              avoidEntrances: new Set(entrancesKey ? entrancesKey.split(",") : []),
              avoidFarewells: new Set(farewellsKey ? farewellsKey.split(",") : []),
              avoidBows: new Set(bowsKey ? bowsKey.split(",") : []),
              avoidCues: new Set(cuesKey ? cuesKey.split(",") : []),
              avoidFinales: new Set(finalesKey ? finalesKey.split(",") : []),
              avoidHandschriften: new Set(handKey ? handKey.split(",") : []),
              handschrift,
              handschriftGewicht: neigung ? gewichte(neigung) : undefined,
              gelaufen: gelaufenKey ? (gelaufenKey.split(",") as SeltenerMoment[]) : undefined,
              stromausfall: forceStromausfall,
              kostuem: forceKostuem,
              gast: forceGast,
              publikumsbad: forcePublikumsbad,
            })
          : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bewusst nur bei inhaltlichen Änderungen
    [
      fest,
      raw?.trackKey,
      sectionsKey,
      bpm,
      raw?.cast,
      followKey,
      showKey,
      recentKey,
      phase,
      singAlong,
      entrancesKey,
      farewellsKey,
      bowsKey,
      cuesKey,
      finalesKey,
      handKey,
      handschrift,
      neigung,
      forceStromausfall,
      forceKostuem,
      forceGast,
      forcePublikumsbad,
      liveKey,
      fanKey,
      anschluss,
      gelaufenKey,
      ritualKey,
    ],
  );
  // … dazu, was die Menge ruft: neu, sobald Songtext oder Musikrichtung nachkommen, ohne den Tanz neu zu planen
  const ton = raw ? tonOf(raw) : null;
  const lyrics = raw?.lyrics;
  const cast = raw?.cast;
  const offsetMs = useSongContext((s) => s.playback.offsetMs);
  const geplant = useMemo(() => {
    if (!getanzt || !cast) return getanzt;
    const schnell = planDoubletime(getanzt, { lyrics, cast }, ton, offsetMs);
    const doubletime = schnell.length ? schnell : undefined;
    const mitrufe = planMitrufe({ ...getanzt, doubletime }, { lyrics }, ton);
    return mitrufe.length || doubletime ? { ...getanzt, mitrufe, doubletime } : getanzt;
  }, [getanzt, lyrics, ton, cast, offsetMs]);
  // Regie-Notizen des Kontos zu diesem Song (?notiz=bridge:dunkel): kommen nur dazu, der Plan bleibt derselbe
  const gespeichert = useStore(notizStore, (n) => (n.trackKey === trackKey ? n.notizen : KEINE_NOTIZEN));
  const notizen = useMemo(() => forcedNotizen() ?? gespeichert, [gespeichert]);
  // steht erst kurz vor Schluss fest
  const geplanteUebergabe = useStore(upNextStore, (s) => nahtlosNach(s, trackKey));
  const raus = forcedAbgang() ?? geplanteUebergabe?.raus;
  const buehne = theme?.id;
  const boxenwand = (raw && hatBoxenwand(raw, buehne)) || undefined;
  const choreo = useMemo(() => {
    const dunkel = geplant ? notizDunkel(notizen, geplant) : [];
    if (!geplant) return geplant;
    const halle = mitLichtdecke(geplant, buehne);
    const c = boxenwand ? { ...halle, boxenwand } : halle;
    return mitUebergabe(dunkel.length ? { ...c, notizDunkel: dunkel } : c, c.anschluss, raus);
  }, [geplant, notizen, raus, buehne, boxenwand]);
  // Bühne und getanzte Clips dieses Songs fürs Gedächtnis des Abends ergänzen
  useEffect(() => {
    if (!choreo || !theme || fest) return;
    programmStore.getState().steht(choreo.trackKey, theme.id);
    notiereBuehne(choreo.trackKey, theme.id, !forceTheme && themeChoice === "auto", choreo.handschrift);
    const clips = [...new Set(choreo.phrases.flatMap((p) => Object.values(p.moves).flatMap(moveClips)))];
    setlistStore.getState().record({
      trackKey: choreo.trackKey,
      theme: theme.id,
      clips,
      // ein Remix im Club legt die Tour des Künstlers nicht fest
      artistId: raw && !djRemix(raw) && !richtungImTitel(raw.track.title) ? raw.artists[0]?.spotifyId : undefined,
      singAlong: !!choreo.singAlong,
      entrance: choreo.entrance,
      farewell: choreo.farewell,
      bow: choreo.bow,
      cue: choreo.cue,
      finale: choreo.finale,
      handschrift: choreo.handschrift,
      fanOnStage: choreo.fan?.buehne ? true : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Künstler gehört zum Song (choreo)
  }, [choreo, theme, fest]);
  // Durchatmen nach mehreren wilden Songs: das Publikum holt die Feuerzeuge raus
  const shown = useMemo(
    () => (choreo && phase === "durchatmen" ? { ...choreo, crowdStyle: "ballade" as const } : choreo),
    [choreo, phase],
  );
  // Band hinten (DJ / Rock / Keys nach Genre) – nicht auf der niedrigsten Qualitätsstufe
  const band = useMemo(
    () =>
      raw
        ? planBand(
            raw,
            avatars.map((a) => a.id),
            set.dj,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Song, Besetzung oder Regie neu
    [raw?.trackKey, raw?.cast, showKey, set.dj],
  );
  const dj = band?.members.find((m) => m.role === "dj")?.avatarId;
  useEffect(() => {
    if (trackKey && dj && !fest) setlistStore.getState().record({ trackKey, dj });
  }, [trackKey, dj, fest]);
  // Fan-Schilder (Künstler, Titel, Heimatort …) – nur Texte; neu bei neuem Song oder Heimatort
  // Widmung bei einem persönlichen Meilenstein: ein Schild mit deinem Namen (nur im Browser, lib/show/widmung.ts)
  const listener = useListenerName();
  const widmung = useMemo(() => (raw ? (forcedWidmung() ?? widmungFor(raw)) : null), [raw]);
  const fanOn = !!fan;
  const signs = useMemo(
    () =>
      raw ? signTexts(raw, widmung ? widmungSign(widmung, listener) : undefined, fanOn ? FAN_SIGN : undefined, tonOf(raw)) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Song, Heimatort, Widmung oder Fan neu
    [raw?.trackKey, raw?.concertArea?.name, widmung?.kind, widmung?.nth, listener, fanOn],
  );
  const mixamoIds = useMemo(
    () => [
      ...new Set([
        ...(choreo ? mixamoIdsIn(choreo) : []),
        ...(band?.members.map((m) => m.clip).filter((c) => c.startsWith("Mixamo_")) ?? []),
        // zum Ansehen eingefrorene Pause: ihre Clips gehören zum Bild (live laden sie erst, wenn jemand pausiert)
        ...(choreo && forcedPause() !== null ? UMBAU_CLIPS : []),
      ]),
    ],
    [choreo, band],
  );
  // letzter Song eines Albumabends: großes Programm
  const finaleDesAlbums = useStore(programmStore, (s) => albumFinale(s, trackKey));
  const geplanteCues = useMemo(
    () =>
      choreo && theme
        ? planEffects(choreo, profil === "standard" ? theme : { ...theme, effects: profilEffects(profil, theme.effects) }, {
            // Finale-Song laut setlist.fm: großes Programm wie auf dem Höhepunkt; das Festival-Profil immer
            bigNight:
              bigNightEarned(phase, stimmung) || finaleDesAlbums || choreo.live?.kind === "finale" || !!PROFIL[profil].bigNight,
            encore: song ? encoreCalls(nameCalls(choreo, singersOf(song)), choreo) : [],
            leadColor: song ? singersOf(song)[0]?.color : undefined,
          })
        : [],
    [choreo, theme, phase, song, stimmung, profil, finaleDesAlbums],
  );
  // ausdrücklich gewünscht: auch wenn das Show-Profil den Effekt sonst weglässt (wie auf Knopfdruck)
  const cues = useMemo(() => {
    if (!choreo || !theme) return geplanteCues;
    const erlaubt = profil === "standard" ? theme.effects : profilEffects(profil, theme.effects);
    return mitNotizCues(mitLieblingen(geplanteCues, neigung, choreo, erlaubt), notizen, choreo, theme.effects);
  }, [geplanteCues, notizen, choreo, theme, neigung, profil]);
  // Fernbedienung: welche Bühne steht, welche Effekte sie hat und welche Stellen der Song (Regie-Notizen)
  const orteKey = choreo ? orteIn(choreo).join() : "";
  useEffect(() => {
    stageInfo
      .getState()
      .set(theme ? { id: theme.id, effects: theme.effects, orte: orteKey ? (orteKey.split(",") as AblaufOrt[]) : [] } : null);
  }, [theme, orteKey]);
  // Ton der Menge: Sprechchor und Mikrofon-Check des Roadies im Vorspann (lib/live/crowd-sound.ts)
  useEffect(() => {
    const chant = choreo && song ? vorspannChant(choreo, chantName(song)) : [];
    const micCheck = choreo ? micCheckOf(choreo) : null;
    stageInfo.getState().setOpening(choreo && (chant.length || micCheck) ? { trackKey: choreo.trackKey, chant, micCheck } : null);
    // … und was sie während des Songs ruft und singt
    stageInfo
      .getState()
      .setMitrufe(choreo ? { trackKey: choreo.trackKey, plan: choreo.mitrufe ?? [], pult: pultToene(choreo) } : null);
  }, [choreo, song]);
  useEffect(
    () => () => {
      stageInfo.getState().set(null);
      stageInfo.getState().setOpening(null);
      stageInfo.getState().setMitrufe(null);
    },
    [],
  );
  return {
    raw,
    theme: theme as Theme | null,
    song,
    choreo,
    phase,
    stimmung,
    shown,
    band,
    signs: fest?.signs ?? signs,
    mixamoIds,
    cues: fest?.cues ?? cues,
    frozen,
    dark,
    profil,
  };
}
