"use client";

import { taktZeit } from "@/lib/dance/taktuhr";
import { istChibi } from "@/lib/stage/kopf";
import { baueFigur } from "@/components/stage/figur/bau";
import { spieleBand } from "@/components/stage/figur/band";
import { bewegeCrew } from "@/components/stage/figur/crew";
import { akustikGuitarAt, akustikGuitarMeters } from "@/lib/stage/akustik-gitarre";
import { tanzUndPause, umbauFigur } from "@/lib/stage/umbaupause";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  Object3D,
  type AnimationAction,
  type Group,
  type SkinnedMesh,
} from "three";
import { neonFigures } from "./neon-figures";
import { avatarById } from "@/lib/avatars/catalog";
import { isMissing, safeLoader } from "@/lib/avatars/safe-gltf";
import { mergeClips } from "@/lib/avatars/merge-clips";
import { IDLE_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import { bandRuht, haltZeit } from "@/lib/stage/dynamik";
import { ruhigerTanz } from "@/lib/stage/zurueckhaltung";
import { forceMixerApply } from "@/lib/dance/mixer";
import { fallbackFor } from "@/lib/dance/mixamo";
import { loadedMixamo } from "@/lib/dance/mixamo-loader";
import { fuerHuefte } from "@/lib/dance/huefte";
import { mirrorClip, mirrorSkeleton } from "@/lib/dance/mirror";
import { bowAngleAt, layersAt, weightShiftAt, type Layer } from "@/lib/dance/evaluate";
import { reactionAt } from "@/lib/dance/reactions";
import { breakHoldAt } from "@/lib/dance/accents";
import { markAt, markSpin, planMarkenzeichen } from "@/lib/dance/markenzeichen";
import { leitmotivGesteAt, leitmotivGesten } from "@/lib/stage/leitmotiv";
import { styleOf, STYLES } from "@/lib/dance/style";
import { backingWindows, CLOSED, lipsyncTracks, mouthAt } from "@/lib/dance/lipsync";
import { ErrorBoundary } from "../ErrorBoundary";
import { TARGET_HEIGHT, umgebungMs } from "./types";
import { Guitar } from "@/components/stage/Guitar";
import { EigenheitTeilchen } from "@/components/stage/EigenheitTeilchen";
import { garderobeFor, leuchtenAt } from "@/lib/avatars/garderobe";
import { schwinge } from "@/components/stage/figur/schwung";
import { drehtUm, regenschirm } from "@/components/stage/figur/bild";
import { setzeStrandbrille } from "@/components/stage/Accessories";
import { einlagen } from "@/lib/stage/bild-crew";
import { loestFuesse } from "@/components/stage/figur/eigenheit";
import { eigenheitAt } from "@/lib/dance/eigenheiten";
import { Namensschild } from "@/components/stage/Namensschild";
import { gastAt, gastSpot } from "@/lib/stage/gastauftritt";
import { fanAt } from "@/lib/show/fan-geschichte";
import { okWinkAt, crashGrimaceAt, HAND_SHAKE_GRIMACE } from "@/lib/stage/musiker/becken-probe";
import { FOUNTAIN_BOW_ANGLE, SHIELD_SQUINT } from "@/lib/stage/sparks";
import { grooveAt } from "@/lib/stage/groove";
import { nameBowAt, nameCalls, singersOf } from "@/lib/stage/name-calls";
import { closeFingers } from "./pose";
import { armeAusDemKopf, zeigGesicht } from "./grosskopf";
import { micAusDemRumpf } from "./rumpf";
import { aufIhreArt, tanzAnteil, tanzartOf, tanzStaerke } from "@/lib/dance/tanzart";
import { tanzeAufIhreArt } from "@/components/stage/figur/tanzart";
import { settleFeet, type FeetState } from "./feet";
import { singAlongAt } from "@/lib/show/singalong";
import { ohohoMikroAt } from "@/lib/stage/ruf-antwort";
import { lauschtAt } from "@/lib/stage/doubletime";
import { rufAt } from "@/lib/stage/rufe";
import { expressionAt, lifeSeed } from "@/lib/dance/life";
import { atemAt, gesangsEinsaetze, gesangsFenster } from "@/lib/dance/blicke";
import { motiveFor } from "@/lib/stage/identitaet";
import { applyLookOverride, lookForAvatar, lookSeed, lookStyle } from "@/lib/avatars/looks";
import { brushesFor } from "@/lib/stage/musiker/schlagzeug";
import { GLITTER_COUNT } from "@/lib/stage/musiker/tasten";
import { sharedMicAt } from "@/lib/stage/musiker/zusammenspiel";
import type { AvatarProps } from "@/components/stage/figur/typen";
import { GROUND, bend, bendForward } from "@/components/stage/figur/haltung";
import { shapeMouth, liveliness, NO_REACTION } from "@/components/stage/figur/leben";
import { FLASCHE, DECKEL, scaleGroove, MIC_FINGERS } from "@/components/stage/figur/gesten";
import { BRUSH_HEAD } from "@/components/stage/figur/trommeln";
import {
  guestLayers,
  minus,
  bandLayers,
  akustikGuitarLayers,
  bandReturnLayers,
  offstageOf,
} from "@/components/stage/figur/ebenen";

/**
 * Reihenfolge im Bild: Regie (−1) füllt den Frame, dann die Avatare, dann alles mit 0 (u. a. die Live-Bildschirme,
 * die die Bühne abfilmen). Sonst filmten die Bildschirme die Pose des vorigen Bildes – bei angehaltener Szene (nur
 * wenige Bilder) je nach Ladezeit eine andere.
 */
const AVATAR_PRIORITY = -0.5;

/** Modell laden, ohne dass ein Ladefehler geworfen wird (lib/avatars/safe-gltf.ts) */
const useAvatarGltf = (url: string) => useGLTF(url, true, true, safeLoader);
/** Skelett-Tänze liegen in einer gemeinsamen Datei (die Figur nennt sie); ohne Verweis: alles in der Figur */
const tanzUrl = (scene: Object3D) => (typeof scene.userData.tanz === "string" ? `/avatars/${scene.userData.tanz}` : null);

/** Ein Avatar; scheitert das Laden (z. B. Netzwerk), fehlt nur dieser Tänzer – die Bühne läuft weiter. */
export function Avatar(props: AvatarProps) {
  const info = avatarById.get(props.member.avatarId);
  if (!info) return null;
  return (
    <ErrorBoundary fallback={null} label={`Avatar ${info.id}`}>
      <AvatarGate url={info.url} {...props} />
    </ErrorBoundary>
  );
}

/** Figur und Tanzdatei laden; fehlt eine davon, bleibt der Platz leer */
function AvatarGate(props: AvatarProps & { url: string }) {
  const gltf = useAvatarGltf(props.url);
  const tanz = tanzUrl(gltf.scene);
  const shared = useAvatarGltf(tanz ?? props.url);
  if (isMissing(gltf) || isMissing(shared)) return null;
  return <AvatarModel {...props} />;
}

function AvatarModel({ url, member, song, choreo, frameRef, band, guest, feet }: AvatarProps & { url: string }) {
  const { scene, animations: own } = useAvatarGltf(url);
  const tanz = tanzUrl(scene);
  const shared = useAvatarGltf(tanz ?? url);
  const animations = useMemo(() => (tanz ? mergeClips(shared.animations, own) : own), [tanz, shared, own]);
  const group = useRef<Group>(null);
  const sticks = useRef<(Mesh | null)[]>([]);
  const brushHeads = useRef<(Mesh | null)[]>([]);
  // ruhige Ballade: Besen statt Stöcke
  const brushes = band?.role === "schlagzeug" && brushesFor(choreo);
  const heldGuitar = useRef<Group>(null);
  const bassKnob = useRef<Group>(null);
  const strings = useRef<Mesh>(null);
  const pick = useRef<Mesh>(null);
  const glitter = useRef<Object3D>(null);
  // Glitzer des Keyboarders: je Flitter ein Punkt (Lage und Farbe setzt tossGlitter je Bild)
  const glitterGeo = useMemo(() => {
    if (band?.role !== "keyboard") return null;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(GLITTER_COUNT * 3), 3));
    geo.setAttribute("color", new BufferAttribute(new Float32Array(GLITTER_COUNT * 3), 3));
    return geo;
  }, [band?.role]);
  useEffect(() => () => glitterGeo?.dispose(), [glitterGeo]);
  const ledsTouched = useRef(false);
  const feetState = useRef<FeetState | null>(null);

  // Look (Zubehör, Statur): Künstler immer gleich, Crew je Song anders; Sänger halten ein Mikrofon
  const isBand = !!band;
  const look = useMemo(
    () =>
      applyLookOverride(
        lookForAvatar(
          member.avatarId,
          lookSeed({ avatarId: member.avatarId, artistId: member.artistId }, song.trackKey, isBand),
          // Crew nach Genre und Stimmung des Songs; Künstler und Band bleiben über alle Songs gleich
          member.artistId || isBand ? undefined : lookStyle(song.music.genres, song.music.mood),
        ),
        member.look,
      ),
    [member.avatarId, member.artistId, song.trackKey, isBand, member.look, song.music.genres, song.music.mood],
  );
  const sings = !isBand && !!member.artistId;
  // feste Motive des Künstlers (lib/stage/identitaet.ts): Gurt an Gitarre und Bass, Tuch am Mikrofon des Leads
  const motive = useMemo(() => motiveFor(song), [song]);
  const tuch = motive?.tuch && member.role === "lead" ? `${motive.farbe},${motive.zweit}` : "";
  const accent = song.album.palette.accent;
  const rolle = band?.role;
  const { avatarId, outfit, trim } = member;
  // Kostüm passend zum Genre (Sänger und Crew); leuchtet im Refrain im Takt
  const kostuem = useMemo(() => (isBand || guest ? null : garderobeFor(song, member)), [isBand, guest, song, member]);
  // Wandbild (lib/stage/bild-crew.ts): was die Crew in diesem Song dafür braucht
  const requisiten = useMemo(() => {
    const arten = new Set(isBand || guest ? [] : einlagen(song, choreo).map((e) => e.art));
    return { schirm: arten.has("schirm"), brille: arten.has("brille") };
  }, [song, choreo, isBand, guest]);
  const strand = requisiten.brille;
  const schirmGeo = useMemo(() => (requisiten.schirm ? regenschirm(trim ?? accent) : null), [requisiten.schirm, trim, accent]);
  useEffect(() => () => schirmGeo?.dispose(), [schirmGeo]);
  const figur = useMemo(
    () => baueFigur({ scene, avatarId, outfitId: outfit, trim, look, sings, accent, rolle, tuch, kostuem, strand }),
    [scene, avatarId, outfit, trim, look, sings, accent, rolle, tuch, kostuem, strand],
  );
  const {
    huefte,
    schwung,
    root,
    mixer,
    leds,
    dyed,
    spine,
    smile,
    mouth,
    extras,
    arms,
    hands,
    micGriff,
    grosskopf,
    neck,
    rest,
    body,
    life,
    legs,
  } = figur;
  useEffect(
    () => () => {
      extras.geometries.forEach((g) => g.dispose());
      extras.materials.forEach((m) => m.dispose());
      // geklontes Skelett: seine Knochen-Textur gehört nur dieser Figur (die Bühne behält ihren Grafikkontext über den
      // ganzen Abend – sonst blieb je Figur und Song eine liegen)
      root.traverse((o) => (o as Partial<SkinnedMesh>).skeleton?.dispose());
    },
    [extras, root],
  );
  // Lippensynchron: Mundbewegung dieses Avatars aus den Lyrics (Feature-Songs: der jeweilige Sänger)
  const lipTrack = useMemo(() => {
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined)).get(member.avatarId);
  }, [song, member.avatarId]);
  // Einsätze aller Sänger: Luft holen und Mikrofon heben (selbst), zunicken (die anderen)
  const einsaetze = useMemo(() => {
    if (isBand) return [];
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return gesangsEinsaetze(
      lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined)),
      song.cast,
      choreo.order[0],
    );
  }, [song, choreo.order, isBand]);
  const gesang = useMemo(() => gesangsFenster(lipTrack), [lipTrack]);
  // … Gitarrist und Bassist singen am gemeinsamen Mikrofon die Zeilen des Leads mit
  const micTrack = useMemo(() => {
    if (!band || (band.role !== "gitarre" && band.role !== "bass") || !song.cast[0]) return undefined;
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined)).get(song.cast[0].avatarId);
  }, [song, band]);
  // Hintergrundstimme: wann diese Figur sie singt (Geste: Hand ans Ohr bzw. Mikrofon an den Mund)
  const backing = useMemo(() => {
    const byArtist = new Map(song.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    return backingWindows(song, (a) => (a ? byArtist.get(a) : undefined)).get(member.avatarId);
  }, [song, member.avatarId]);
  useEffect(() => () => dyed.forEach((m) => m.dispose()), [dyed]);
  // Leuchtanzug-Moment: die Knochen dieser Figur als Neon-Strichfigur (NeonSuits)
  useEffect(() => {
    const entry = { key: `${member.position}:${member.avatarId}`, id: member.avatarId, root };
    neonFigures.add(entry);
    return () => void neonFigures.delete(entry);
  }, [root, member.position, member.avatarId]);
  const clipSet = useMemo(() => new Set(animations.map((a) => a.name)), [animations]);

  const actions = useRef(new Map<string, AnimationAction>());
  useEffect(() => {
    const map = actions.current;
    return () => {
      mixer.stopAllAction();
      map.clear();
    };
  }, [mixer]);

  const skeleton = useMemo(
    () =>
      mirrorSkeleton(
        root,
        rest.map((r) => ({ bone: r.bone, rest: r.q })),
      ),
    [root, rest],
  );
  const action = (name: string, mirror = false): AnimationAction | undefined => {
    const key = mirror ? `${name}:gespiegelt` : name;
    let a = actions.current.get(key);
    if (!a) {
      // eingebaut, sonst geladener Mixamo-Clip; fehlt er (noch), tanzt der Avatar den Ersatz-Clip
      const geladen = loadedMixamo(name);
      const clip = animations.find((c) => c.name === name) ?? (geladen && fuerHuefte(geladen, huefte));
      if (!clip) {
        const fb = fallbackFor(name);
        return fb ? action(fb, mirror) : undefined;
      }
      // Paare: einmal je Figur und Clip aus ihrer Ruhehaltung gespiegelt (lib/dance/mirror.ts)
      a = mixer.clipAction(mirror ? mirrorClip(clip, skeleton.bones, skeleton.base) : clip);
      a.play();
      actions.current.set(key, a);
    }
    return a;
  };

  // Clip-Ebenen aus dem Plan setzen (zustandslos: gleiche Songzeit → gleiche Pose)
  const chibi = istChibi(member.avatarId);
  const tanzart = tanzartOf(member.avatarId);
  // Körperpersönlichkeit nutzt dieselbe Identität wie der Look: Künstler stabil, Crew je Song, Band je Musiker.
  const seed = useMemo(
    () => lifeSeed(lookSeed({ avatarId: member.avatarId, artistId: member.artistId }, song.trackKey, isBand)),
    [member.avatarId, member.artistId, song.trackKey, isBand],
  );
  // Umbaupause: Wasserflasche in der linken Hand; ihre Clips laden erst, wenn jemand auf Pause drückt
  const flasche = useRef<Group>(null);
  const schirm = useRef<Group>(null);
  // Pose jedes Bildes (Priorität: nach der Regie, vor den Live-Bildschirmen – die filmen so die aktuelle Pose)
  const mirror = choreo.order.indexOf(member.avatarId) % 2 === 1;
  const rank = Math.max(0, choreo.order.indexOf(member.avatarId));
  const style = useMemo(() => styleOf(seed), [seed]);
  // Markenzeichen aller Figuren im Song (je Figur höchstens einmal)
  const marks = useMemo(() => planMarkenzeichen(choreo), [choreo]);
  const gesten = useMemo(() => leitmotivGesten(choreo), [choreo]);
  // Namensrufe im Abgang (lib/stage/name-calls.ts): wer gerufen wird, winkt zurück
  const nameCallPlan = useMemo(() => nameCalls(choreo, singersOf(song)), [choreo, song]);
  // Fußkontakt halten und Bodenausgleich (Band: ohne Ausgleich – ihr Körper wird nicht je Bild neu gesetzt)
  const planted = (g: Group, stageAngle: number, ground: boolean) => {
    const f = frameRef.current;
    if (!feetState.current || feetState.current.legs !== legs) feetState.current = { legs, ankle: body.ankle, lastT: null };
    settleFeet(feetState.current, g, root, g.getWorldPosition(GROUND).y, stageAngle, f.t, !!feet && f.playing, ground);
  };
  useFrame(() => {
    const f = frameRef.current;
    for (const r of rest) {
      r.bone.position.copy(r.p);
      r.bone.quaternion.copy(r.q);
      r.bone.scale.copy(r.s);
    }
    const gs = !guest || !f.playing ? null : guest.fan ? fanAt(choreo.fan?.buehne, f.t) : gastAt(choreo.gast, f.t);
    const leadAt = guest ? f.positions[guest.leadId] : undefined;
    const spot = gs && leadAt ? gastSpot(gs, leadAt, f.stageAngle, guest?.fan ? -1 : 1) : null;
    // Fan: zum Abschied winkt er am Platz, bevor er abgeht
    const waving = gs && "wave" in gs && gs.wave ? (choreo.fan?.buehne ?? null) : null;
    // Akustik-Moment: der Gitarrist geht mit auf die B-Bühne (lib/stage/akustik-gitarre.ts)
    const guitarOut = f.playing && band?.role === "gitarre" ? akustikGuitarAt(choreo, f.t) : null;
    // Umbaupause (lib/stage/umbaupause.ts): absetzen, trinken, plaudern, winken – aus dem Tanz heraus und wieder hinein
    const um = f.umbau && !guest ? f.umbau : null;
    const pausiert = um
      ? umbauFigur(
          um.ms,
          um.aufgaben[member.avatarId] ?? { tat: "ruhen" },
          f.positions[member.avatarId],
          (id) => f.positions[id],
          (clip) => !!loadedMixamo(clip),
        )
      : null;
    // Band: Clip-Zeit auf der Takt-Uhr, damit das Wiegen mit den Schlägen zusammenfällt
    const bandZeit = (ms: number) =>
      Math.max(0, ((ms === f.t ? f.taktMs : taktZeit(choreo, ms) - f.versatzMs) / 1000) * choreo.timeScale + (band?.offset ?? 0));
    const tanz: Layer[] =
      !f.playing && (guest || !um || um.ruhe >= 1)
        ? [{ clip: IDLE_CLIP, time: (f.umbau ? umgebungMs(f) : performance.now()) / 1000, weight: 1 }]
        : waving
          ? [{ clip: WAVE_CLIP, time: ((f.t - waving.offMs) / 1000) * choreo.timeScale, weight: 1 }]
          : guest
            ? guestLayers(
                spot,
                layersAt(choreo, guest.leadId, f.t, {
                  versatzAb: f.versatzAb,
                  dropMs: f.dropMs,
                  pause: f.pause,
                  clipsOf: () => clipSet,
                }),
              )
            : band
              ? // Band: spielt durchgehend im Songtakt (Clips sind auf 120 BPM normiert) – zum Abgang in die Reihe, zur
                // Zugabe zurück an die Instrumente; der Gitarrist geht im Akustik-Moment mit auf die B-Bühne
                guitarOut
                ? akustikGuitarLayers(
                    { clip: band.clip, time: bandZeit(f.t), weight: 1 },
                    guitarOut.u,
                    akustikGuitarMeters(band.position, guitarOut.u),
                  )
                : f.bandReturn != null && f.bandReturn < 1
                  ? bandReturnLayers(
                      f.t,
                      { clip: band.clip, time: bandZeit(f.t), weight: 1 },
                      f.bandReturn,
                      Math.abs(band.position[0] - offstageOf(band.position)[0]),
                    )
                  : bandLayers(
                      choreo,
                      f.t,
                      { clip: band.clip, time: bandZeit(f.t), weight: 1 },
                      f.bandRow?.[member.avatarId] ? (f.bandWalk ?? 0) : 0,
                      f.bandRow?.[member.avatarId] ? Math.hypot(...minus(f.bandRow[member.avatarId]!, band.position)) : 0,
                    )
              : // unsicherer Schlag: anteilig in die Ruhehaltung (lib/stage/zurueckhaltung.ts)
                ruhigerTanz(
                  layersAt(choreo, member.avatarId, f.t, {
                    versatzAb: f.versatzAb,
                    dropMs: f.dropMs,
                    pause: f.pause,
                    clipsOf: () => clipSet,
                  }),
                  // in den Tänzen der ganzen Crew muss jeder mitgehen
                  (f.ruhe ?? 0) *
                    (1 -
                      (f.kreis?.amount ?? f.polonaise?.amount ?? f.linedance ?? f.paartanz?.amount ?? f.arminarm?.amount ?? 0)),
                  { clip: IDLE_CLIP, time: f.t / 1000, weight: 1 },
                );
    // jede Figur auf ihre Art; ist der Schlag unsicher, tanzt sie eher wie aufgenommen
    const staerke = band || !f.playing ? 0 : tanzStaerke(choreo, f.t) * (1 - (f.ruhe ?? 0));
    const eigenerTanz = aufIhreArt(tanz, tanzart, staerke);
    const layers = um && pausiert ? tanzUndPause(eigenerTanz, pausiert.layers, um.ruhe) : eigenerTanz;
    for (const a of actions.current.values()) a.setEffectiveWeight(0);
    const halt = band && f.playing ? bandRuht(f.dynamik, band.role) : 0;
    const haltS = bandZeit(f.dynamik?.seitMs ?? 0);
    for (const l of layers) {
      const a = action(l.clip, !!l.mirror) ?? action(IDLE_CLIP);
      if (!a) continue;
      const d = a.getClip().duration || 1;
      a.enabled = true;
      a.setEffectiveWeight(l.weight);
      // Breakdown, A cappella: wer nicht spielt, hält in der Bewegung inne
      a.time = (halt > 0 && l.clip === band?.clip ? haltZeit(l.time, haltS, d, halt) : l.time) % d;
    }
    forceMixerApply(mixer);
    mixer.update(0);
    if (guest) {
      // Gast: nur zu sehen, solange er kommt, tanzt oder geht – Platz neben dem Lead, Namensschild darüber
      const g = group.current;
      if (g) {
        g.visible = !!spot;
        if (spot) {
          g.position.set(spot.pos[0], 0, spot.pos[1]);
          g.rotation.y = f.stageAngle + spot.heading;
          planted(g, f.stageAngle, true);
        }
      }
      if (guestTag.current) guestTag.current.style.display = spot ? "" : "none";
      return;
    }
    const reaction = f.playing && !band ? reactionAt(choreo, member.avatarId, f.t, seed) : NO_REACTION;
    // Schlagzeuger schüttelt die Hand nach dem Festhalten des Beckens aus und verzieht dabei kurz das Gesicht
    const grimace = f.playing && band?.role === "schlagzeug" ? crashGrimaceAt(choreo, f.t) : 0;
    // … und zwinkert dem Bassisten zu, während der zurücknickt
    const wink = f.playing && band?.role === "schlagzeug" ? okWinkAt(choreo, f.t) : 0;
    liveliness({
      atem: f.playing && sings && !f.pause ? atemAt(einsaetze, member.avatarId, f.songMs) : 0,
      root,
      life,
      neck,
      seed,
      f,
      mirror,
      band: !!band,
      id: member.avatarId,
      lead: choreo.order[0],
      reaction,
      lauscht: f.playing ? lauschtAt(choreo, member.avatarId, f.t) : 0,
      grimace,
      wink,
    });

    // Mitsing-Moment: der Lead hält das Mikrofon ins Publikum und schweigt – die Menge singt
    // … ebenso bei jeder Antwort im Call-and-Response (lib/stage/rufe.ts) und beim „Ohoho“ der Menge
    const sing =
      f.playing && sings && choreo.order[0] === member.avatarId
        ? Math.max(
            singAlongAt(choreo.singAlong, f.songMs, choreo.beatMs),
            rufAt(choreo.rufe, f.songMs),
            ohohoMikroAt(choreo, f.t),
          )
        : 0;
    // Lippensynchron (nach der Animation): Silben aus den Lyrics, mit Mikrofon zusätzlich nach der Lautstärke
    // Gitarrist und Bassist am gemeinsamen Mikrofon (Refrain): singen die Zeilen des Leads mit
    const atMic = band && f.playing && (band.role === "gitarre" || band.role === "bass") ? sharedMicAt(choreo, f.t) : 0;
    const lip =
      f.playing && !band && sing < 0.5
        ? mouthAt(lipTrack, f.songMs)
        : atMic > 0.5 && micTrack
          ? mouthAt(micTrack, f.songMs)
          : CLOSED;
    let open = lip.open;
    if (f.micActive) {
      const focusVocal = !f.focus || f.focus === member.avatarId ? f.vocal : f.vocal * 0.3;
      // gemessener Gesang: Silben werden lauter/leiser; ohne Silbe (z. B. Ad-libs) öffnet die Stimme allein
      open = lip.open > 0 ? lip.open * (0.5 + Math.min(focusVocal * 1.5, 1) * 0.5) : focusVocal * 0.6;
    }
    const singing = open > 0.04;
    if (singing || ledsTouched.current) {
      // Balken: Mitte am höchsten bei „a“, flacher und breiter bei „e/i“
      const mid = (leds.bars.length - 1) / 2;
      leds.bars.forEach((b, i) => {
        const centre = 1 - Math.abs(i - mid) / Math.max(mid, 1);
        b.scale.setScalar(singing ? 0.35 + open * (0.75 + 0.6 * centre * (0.4 + 0.6 * lip.round)) : 1);
      });
    }
    // LED-Gesicht: Augen leuchten im Takt (Mikrofon) und werden beim Jubeln groß
    const expression = expressionAt(seed, f.t, f.energy, reaction.jubeln, f.pause?.hold ?? 0);
    leds.eyes.forEach((e) =>
      e.scale.setScalar((f.micActive ? 1 + f.pulse * 0.35 : 1) * (1 + 0.45 * reaction.jubeln) * (0.9 + expression.widen * 0.18)),
    );
    // … und werden beim Ausweichen vor den Funken zu schmalen Strichen (zugekniffen)
    const wince = f.playing && !f.pause ? (f.shield?.[member.avatarId]?.amount ?? 0) : 0;
    if (wince > 0.001) leds.eyes.forEach((e) => (e.scale.y *= 1 - SHIELD_SQUINT * wince));
    // … und ebenso beim Ausschütteln der Hand (Schlagzeuger)
    if (grimace > 0.001) leds.eyes.forEach((e) => (e.scale.y *= 1 - HAND_SHAKE_GRIMACE * grimace));
    // … und beim Zwinkern: nur das linke Auge wird zum Strich
    if (wink > 0.001) leds.eyes.forEach((e) => e.name.includes("Left") && (e.scale.y *= 1 - 0.92 * wink));
    ledsTouched.current = singing;
    if (mouth && smile) shapeMouth(mouth, smile, singing ? open : 0, lip.round);

    if (band) {
      spieleBand({
        f,
        choreo,
        member,
        band,
        figur,
        look,
        seed,
        guitarOut,
        atMic,
        brushes,
        glitterGeo,
        planted,
        group,
        sticks,
        brushHeads,
        heldGuitar,
        bassKnob,
        strings,
        pick,
        glitter,
      });
      return;
    }
    // Verbeugung am Songende: Oberkörper nach vorn beugen (über die Grundhaltung gelegt)
    // dazu beim eigenen Namen eine kurze Verbeugung zu den Rufern
    // … und an den Funkenfontänen nach dem Zurückwinken eine kurze zum Publikum
    const fountainBow = f.playing && !f.pause ? (f.fountainBow?.[member.avatarId] ?? 0) : 0;
    const bow = f.playing
      ? bowAngleAt(choreo, f.t, { id: member.avatarId, rank: f.bowRank?.[member.avatarId] }) +
        nameBowAt(nameCallPlan, member.avatarId, f.t) +
        FOUNTAIN_BOW_ANGLE * fountainBow
      : 0;
    if (bow > 0.001) bendForward(root, spine, bow);

    // Groove über dem Tanz: im Takt federn, nicken, wiegen (nicht während der Verbeugung)
    // Grundgroove im persönlichen Tanzstil (lib/dance/style.ts); vor dem großen Einsatz halten alle inne
    // auch bei einem Break (die Musik bricht weg, lib/dance/pauses.ts): alle frieren ein
    const hold = f.playing ? Math.max(breakHoldAt(choreo, f.t), f.pause?.hold ?? 0) : 0;
    const g =
      f.playing && bow <= 0.001 && hold < 1
        ? scaleGroove(
            grooveAt(choreo, f.t, { anchorMs: f.anchorMs, chibi, mirror, style: STYLES[style], id: member.avatarId }),
            1 - hold,
          )
        : null;
    const squash = g?.squash ?? 0;
    root.scale.set(body.scale * (1 + squash / 2), body.scale * (1 - squash), body.scale * (1 + squash / 2));
    root.position.setY(-body.minY * body.scale * (1 - squash)); // Füße bleiben am Boden
    // Gewichtsverlagerung beim Clipwechsel: kurz in die Knie, Oberkörper wiegt mit
    const shift = f.playing && bow <= 0.001 ? weightShiftAt(choreo, member.avatarId, f.t) : 0;
    if (shift > 0.001) {
      root.position.setY(root.position.y - 0.03 * shift);
      bend(root, spine, "z", 0.05 * shift * (mirror ? -1 : 1));
    }
    // Sänger: der Kopf geht mit den Silben (betonte Silbe = kleines Nicken)
    if (singing && sings) bendForward(root, neck.slice(-1), 0.06 * open);
    if (g) {
      if (Math.abs(g.sway) > 0.001) bend(root, spine, "z", g.sway);
      if (g.nod > 0.001) bendForward(root, neck.slice(-1), g.nod);
    }

    // Markenzeichen der Figur (lib/dance/markenzeichen.ts): einmal je Song im freien Tanz
    const mark =
      f.playing && !f.pause && sing <= 0 && reaction.jubeln < 0.1 ? markAt(marks.get(member.avatarId), f.t, choreo.beatMs) : null;
    // Leitmotiv: die Crew zeichnet die Form des Songs mit den Händen (Refrain und Finale, lib/stage/leitmotiv.ts)
    const geste =
      f.playing && !f.pause && !isBand && sing <= 0 && reaction.jubeln < 0.1 ? leitmotivGesteAt(choreo, gesten, f.t) : null;
    // Eigenheit: was nur diese Figur kann (lib/dance/eigenheiten.ts)
    const dran = f.playing && !f.pause && !isBand ? eigenheitAt(choreo, f.t) : null;
    const eigen = dran?.id === member.avatarId ? dran : null;
    // … dabei verdeckt das Namensschild nicht den Kopf
    if (nameTag.current) nameTag.current.style.opacity = eigen ? String(1 - eigen.amount) : "";
    if (tanzart)
      tanzeAufIhreArt(figur, tanzart, {
        c: choreo,
        t: f.t,
        anchorMs: f.anchorMs,
        id: member.avatarId,
        mirror,
        staerke: bow > 0.001 || um ? 0 : staerke * tanzAnteil(tanz) * (1 - hold) * (1 - (eigen?.amount ?? 0)),
      });
    if (grosskopf && f.playing && bow <= 0.001 && !((f.lie ?? 0) > 0)) zeigGesicht(grosskopf);
    const spin = mark?.motif === "drehung" ? markSpin(mark.u) : 0;
    const p = f.positions[member.avatarId];
    bewegeCrew({
      f,
      choreo,
      member,
      group,
      flasche,
      schirm,
      figur,
      look,
      seed,
      rank,
      style,
      sings,
      p,
      bow,
      spin,
      sing,
      reaction,
      mark,
      geste,
      eigen,
      um,
      pausiert,
      gesang,
      einsaetze,
      backing,
      nameCallPlan,
    });
    if ((micGriff || grosskopf) && group.current) group.current.updateMatrixWorld(true);
    if (micGriff) micAusDemRumpf(micGriff.rumpf, micGriff.griff, micGriff.lage);
    if (grosskopf) armeAusDemKopf(grosskopf, arms);
    // die Faust bleibt um das Mikrofon geschlossen, egal was der Tanz mit den Fingern macht
    if (sings && hands.right) closeFingers(hands.right, MIC_FINGERS);
    // in der Luft bzw. auf den Händen der Menge kein Bodenkontakt
    // in der Luft (Publikumsbad) oder mitten in der Drehung des Markenzeichens: Füße nicht am Boden festhalten
    const airborne =
      (choreo.order[0] === member.avatarId && (f.lie ?? 0) > 0) ||
      (spin > 0 && spin < 2 * Math.PI) ||
      loestFuesse(eigen) ||
      drehtUm(f.bild?.einlage);
    if (group.current && !airborne) planted(group.current, f.stageAngle, true);
    // zuletzt, wenn Pose und Platz stehen: Ohren, Schweife, Umhänge, Hüte schwingen nach
    if (schwung) schwinge(schwung, root, f, eigen?.art === "feuerspeien" ? 1 + 2 * eigen.amount : 1);
    if (figur.strandbrille) setzeStrandbrille(figur.strandbrille, f.playing ? (f.bild?.brille ?? null) : null);
    figur.kostuem?.leuchte(leuchtenAt(choreo, f.t, f.anchorMs), f.t);
  }, AVATAR_PRIORITY);

  const eigenheiten = guest || isBand ? [] : (choreo.eigenheiten ?? []).filter((e) => e.id === member.avatarId);
  const nameTag = useRef<HTMLSpanElement>(null);
  const guestTag = useRef<HTMLSpanElement>(null);

  const artist = song.track.isFeature ? song.artists.find((a) => a.spotifyId === member.artistId) : undefined;

  return (
    <group ref={group}>
      <primitive object={root} />
      {/* Wasserflasche: nur in der Umbaupause zu sehen */}
      {!guest && (
        <group ref={flasche} visible={false}>
          <mesh geometry={FLASCHE}>
            <meshStandardMaterial color="#bfe6ff" roughness={0.15} metalness={0.05} emissive="#4f9fd0" emissiveIntensity={0.25} />
          </mesh>
          <mesh geometry={DECKEL}>
            <meshStandardMaterial color="#2f7de1" roughness={0.5} />
          </mesh>
        </group>
      )}
      {schirmGeo && (
        <group ref={schirm} visible={false}>
          <mesh geometry={schirmGeo}>
            <meshStandardMaterial vertexColors roughness={0.55} side={DoubleSide} emissive="#ffffff" emissiveIntensity={0.05} />
          </mesh>
        </group>
      )}
      {(band?.role === "gitarre" || band?.role === "bass") && (
        <group ref={heldGuitar}>
          <Guitar
            bass={band.role === "bass"}
            holz={band.konzertgitarre}
            knob={bassKnob}
            strings={strings}
            gurt={motive?.farbe}
            neon={choreo.leuchtanzug ? member.avatarId : undefined}
          />
        </group>
      )}
      {(band?.role === "gitarre" || band?.role === "bass") && (
        // Plektrum: nur im Wurf zum Schlussakkord zu sehen – leuchtend, damit der kleine Punkt im Flug auffällt
        <mesh ref={pick} visible={false}>
          <cylinderGeometry args={[0.06, 0.06, 0.01, 3]} />
          <meshBasicMaterial color="#ffd166" toneMapped={false} />
        </mesh>
      )}
      {glitterGeo && (
        // Glitzer: nur nach dem Wurf zum Schlussakkord zu sehen; leuchtende Punkte, kein Licht
        <points ref={glitter} geometry={glitterGeo} visible={false} frustumCulled={false}>
          <pointsMaterial
            size={0.08}
            vertexColors
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </points>
      )}
      {band?.role === "schlagzeug" &&
        [0, 1].map((i) => (
          <mesh key={i} ref={(m) => void (sticks.current[i] = m)}>
            <cylinderGeometry args={[0.008, 0.011, 1, 6]} />
            <meshStandardMaterial color={brushes ? "#3a3a40" : "#d9b27a"} roughness={0.6} />
          </mesh>
        ))}
      {band?.role === "schlagzeug" &&
        brushes &&
        [0, 1].map((i) => (
          // Besen: flacher Drahtfächer, zur Spitze hin breit
          <mesh key={`b${i}`} ref={(m) => void (brushHeads.current[i] = m)} scale={[1, 1, 0.25]}>
            <cylinderGeometry args={[0.012, 0.045, BRUSH_HEAD, 8, 1, true]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.35} side={DoubleSide} />
          </mesh>
        ))}
      {eigenheiten.map((e) => (
        <EigenheitTeilchen key={e.startMs} choreo={choreo} moment={e} frameRef={frameRef} height={TARGET_HEIGHT * look.height} />
      ))}
      {guest && (
        <Namensschild farbe={guest.color} testId="guest-tag" schildRef={guestTag} ueber={figur.schildplatz} versteckt>
          {guest.name}
        </Namensschild>
      )}
      {artist && (
        <Namensschild farbe={artist.color} testId="name-tag" schildRef={nameTag} ueber={figur.schildplatz}>
          {artist.name}
          {song.user?.artists[artist.spotifyId]?.following && <span className="ml-1">★</span>}
        </Namensschild>
      )}
    </group>
  );
}
