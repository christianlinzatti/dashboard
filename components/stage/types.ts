import type { Schaerfe } from "@/lib/stage/tiefenschaerfe";
import type { Vector3 } from "three";
import type { Aufgabe, Umbau } from "@/lib/stage/umbaupause";
import type { LaufendeEinlage } from "@/lib/stage/bild-crew";
import type { Live } from "@/lib/song-context/schema";
import type { Vec2 } from "@/lib/dance/formations";
import type { DuetState } from "@/lib/dance/duet";
import type { FinaleKind, HighFive } from "@/lib/dance/gestures";
import type { PauseState } from "@/lib/dance/pauses";
import type { Dynamik, FillState } from "@/lib/stage/dynamik";

/** Pro Frame berechnete Bühnenwerte, geteilt zwischen Director und Avataren (ohne React-State). */
export type Frame = {
  /** Planzeit (ms, lib/dance/planuhr.ts): mit Mikrofon so verschoben, dass jeder Teil auf dem gehörten Schlag beginnt; sonst gleich `songMs` */
  t: number;
  /** Songzeit (ms): für alles, was dem Songtext folgt (Mund, Mitsingen, Antworten) */
  songMs: number;
  /** letzte gehörte Schläge je Trommel in Planzeit */
  drums?: Live["drums"];
  playing: boolean;
  /** Umbaupause (lib/stage/umbaupause.ts): Dauer, wie weit die Figuren und die Bühne darin sind, und wer was tut */
  umbau?: Umbau & { aufgaben: Record<string, Aufgabe> };
  /** nach dem Song in Ruhe (lib/stage/nachspiel.ts): die Band bleibt in der Reihe der Crew, statt zurück an die Instrumente */
  after?: boolean;
  positions: Record<string, Vec2>;
  focus?: string;
  /** Anker der Takt-Uhr (lib/dance/taktuhr.ts): eine Eins, von der aus alle ihre Schläge zählen */
  anchorMs: number | null;
  /** mit Mikrofon: so viel später (ms, gegenüber `t`) kommt der gehörte Schlag */
  versatzMs: number;
  /** derselbe Versatz für etwas, das schon zu dieser Songzeit begann (ein Tanz über mehrere Phrasen) */
  versatzAb: (abMs: number) => number;
  /** Takt-Uhr ohne Sprung an den Phrasen – für alles, was über viele Schläge wiegt (die Menge); die Eins kennt nur `anchorMs` */
  taktMs: number;
  dropMs: number | null;
  /** derselbe Drop in Songzeit */
  dropSongMs: number | null;
  /** Zurückhaltung bei unsicherem Schlag 0..1 (lib/stage/zurueckhaltung.ts): Tänzer gehen anteilig in die Ruhehaltung */
  ruhe?: number;
  /** gehörte Live-Dynamik (lib/stage/dynamik.ts): Breakdown, A cappella, Solo – Menge und Band richten sich danach */
  dynamik?: Dynamik;
  /** gehörter Fill: Blick der Band zum Schlagzeuger und sein Nicken */
  fill?: FillState;
  /** Break: die Musik ist weg, alle frieren ein (bekannt aus dem Gedächtnis oder gerade gehört) */
  pause: PauseState | null;
  /** wohin Crew und Band gerade schauen können (lib/dance/blicke.ts): Schlagzeuger und Solist (x/z), falls es sie gibt */
  blick?: { schlagzeug?: Vec2; solo?: { at: Vec2; avatarId: string } };
  /** im Outro kündigt sich der nächste Song an (lib/stage/vorgriff.ts): die Band schaut auf die Setliste */
  vorgriff?: boolean;
  /** Coverversion: Beginn der Tafel „Im Original von …“ (lib/stage/original.ts) – die Band verneigt sich */
  originalMs?: number;
  /** Duett-Dialog (Avatar-IDs): wer mit wem im Dialog steht, wer gerade an wen übergibt */
  duet?: DuetState;
  /** Abklatschen am Refrainende (lib/dance/gestures.ts): je Tänzer Partner und Stärke */
  highFive?: Record<string, HighFive>;
  /** Kreistanz (lib/stage/kreistanz.ts): Hände zu den Nachbarn 0..1, wie weit sie oben sind 0..1, Nachbarn links/rechts, wer sein Mikrofon am Mund hat 0..1 */
  kreis?: { amount: number; hoch: number; nachbarn: Record<string, readonly [string, string]>; mikro: Record<string, number> };
  /** Polonaise (lib/stage/polonaise.ts): Hände auf den Schultern 0..1, wer vor wem geht, Drehung der Figuren, wer sein Mikrofon am Mund hat 0..1 */
  polonaise?: { amount: number; vor: Record<string, string>; mikro: Record<string, number>; schultern: Schultern };
  /** Line Dance (lib/stage/linedance.ts) oder Rudern (rudern.ts): wie weit die gemeinsamen Schritte laufen 0..1 */
  linedance?: number;
  /** Arm in Arm (lib/stage/arminarm.ts): wie weit die Arme liegen 0..1 und wer sein Mikrofon am Mund hat */
  arminarm?: { amount: number; mikro: Record<string, number> };
  /** Paartanz (lib/stage/paartanz.ts): wie weit sich die Paare halten 0..1, Partner, ob sie sich vorn an beiden Händen fassen oder nur an einer (offen), wie weit die gefassten Hände hinausgehen (Ausfallschritt) und wie hoch sie über dem Kopf des Partners sind (Drehung) 0..1, wer sein Mikrofon am Mund hat 0..1, Schultern */
  paartanz?: {
    amount: number;
    partner: Record<string, { mit: string; fuehrt: boolean }>;
    weit?: true;
    offen?: true;
    tief: number;
    bogen: number;
    mikro: Record<string, number>;
    schultern: Schultern;
  };
  /** Einlage der Crew zum Wandbild und wo ihre Sonnenbrille sitzt (lib/stage/bild-crew.ts) */
  bild?: { einlage: LaufendeEinlage | null; brille: number | null };
  /** Abgang: Hände der Nachbarn in der Reihe gefasst (lib/dance/gestures.ts, `curtainCallAt`) */
  curtain?: Record<string, HighFive>;
  /** Abgang: Platz in der Reihe (0 = links … 1 = rechts) – für die Verbeugung als Welle (`bowAngleAt`) */
  bowRank?: Record<string, number>;
  /** Abgang: Plätze der Band in der Reihe (Welt) und wie weit sie schon dort ist (0..1, anfangs: Instrument ablegen) */
  bandRow?: Record<string, readonly [number, number]>;
  bandWalk?: number;
  /** Abgang: die Band geht mit in die Reihe (sonst verbeugt sie sich am Platz) */
  bandJoins?: boolean;
  /** die Crew klatscht zur Hintergrundstimme (0..1, einen Schlag zurück) – das Publikum klatscht mit */
  crewClap?: number;
  /** das Publikum singt die Hintergrundstimme mit (0..1) */
  crowdBacking?: number;
  /** Gedächtnis der leisen Stelle (Mikrofon, lib/stage/audio-map.ts) – für den Wiedereinsatz danach */
  quietMemory?: number;
  /** Zugabe: wie weit die Band zurück an den Instrumenten ist (0..1; null = keine Zugabe) */
  bandReturn?: number | null;
  /** Finale-Pose der beiden Hauptfiguren (lib/dance/gestures.ts): links/rechts und wie weit sie steht */
  finale?: { kind: FinaleKind; ids: string[]; pose: number } | null;
  /** Funkenbrunnen: wer ausweicht, hebt den Arm zur Kanone (x/z) schützend vors Gesicht (lib/stage/sparks.ts) */
  shield?: Record<string, { amount: number; from: [number, number] }>;
  /** … und schüttelt danach kurz den Kopf (-1..1, Seite und Stärke; lib/stage/sparks.ts `fountainShakeAt`) */
  shake?: Record<string, number>;
  /** … und wischt sich danach über die Stirn: Hand auf der Seite der Kanone, `across` 0..1 quer (`fountainWipeAt`) */
  wipe?: { across: number; by: Record<string, { amount: number; from: [number, number] }> };
  /** … danach klopft ein Nachbar auf die Schulter: Klopfender → Hand hin (`amount`), angehoben (`tap`), zu wem (x/z) */
  pat?: Record<string, { amount: number; tap: number; to: readonly [number, number] }>;
  /** … und der Geklopfte nickt ihm danach dankbar zu: Kopf zu ihm (`turn` 0..1, x/z `to`), Nicken (`nod` 0..1) */
  thanks?: Record<string, { turn: number; nod: number; to: readonly [number, number] }>;
  /** … und beide stoßen danach die Faust in die Luft (`amount` 0..1, `pump` 0..1; lib/stage/sparks.ts `fountainFistAt`) */
  fist?: Record<string, { amount: number; pump: number }>;
  /** … danach klatscht das Publikum vor den Fontänen den Tänzern zu (0..1; lib/stage/sparks.ts `fountainClapAt`) */
  fountainClap?: number;
  /** … und die Tänzer, die dort die Faust gestoßen haben, winken zurück (0..1 je Tänzer; dieselbe Hüllkurve) */
  fountainWave?: Record<string, number>;
  /** … und verbeugen sich danach kurz zum Publikum (0..1 je Tänzer; lib/stage/sparks.ts `fountainBowAt`) */
  fountainBow?: Record<string, number>;
  /** … und werfen danach eine Kusshand (`amount` 0..1, `toss` 0..1; lib/stage/sparks.ts `fountainKissAt`) */
  fountainKiss?: Record<string, { amount: number; toss: number }>;
  /** … und formen danach mit beiden Händen ein Herz (0..1 je Tänzer; lib/stage/sparks.ts `fountainHeartAt`) */
  fountainHeart?: Record<string, number>;
  /** Licht-/LED-Puls 0..1 (fällt nach jedem Schlag ab) */
  pulse: number;
  vocal: number;
  energy: number;
  micActive: boolean;
  /** Drehbühne: aktueller Drehwinkel (Rad) */
  stageAngle: number;
  /** Blickrichtung je Tänzer (Rad; Auftritt: in Gehrichtung) */
  headings: Record<string, number>;
  /** Höhe je Tänzer über dem Bühnenboden (Hubpodest: der Lead kommt von unten) */
  lifts: Record<string, number>;
  /** Publikumsbad (lib/stage/publikumsbad.ts): der Lead liegt rücklings auf den Händen der Menge 0..1 */
  lie?: number;
  /** Kamera (Position und Einstellung) – Figuren bemerken die Nahaufnahme und schauen hinein */
  camPos?: [number, number, number];
  shot?: string;
  /** Tiefenschärfe zur Kamera (lib/stage/tiefenschaerfe.ts) */
  schaerfe?: Schaerfe;
};

/** Uhr der Umgebung (Menge, Fahnen, Rauch): läuft in der Pause weiter, während die Songzeit steht */
export const umgebungMs = (f: Pick<Frame, "t" | "umbau">) => f.t + (f.umbau?.ms ?? 0);

export const initialFrame: Frame = {
  t: 0,
  songMs: 0,
  playing: false,
  positions: {},
  anchorMs: null,
  versatzMs: 0,
  versatzAb: () => 0,
  taktMs: 0,
  dropMs: null,
  dropSongMs: null,
  pause: null,
  pulse: 0,
  vocal: 0,
  energy: 0,
  micActive: false,
  stageAngle: 0,
  headings: {},
  lifts: {},
};

/** Schultern je Figur (Welt, links und rechts): jede trägt ihre ein, der Hintermann legt die Hände darauf – bleibt über die Bilder bestehen */
export type Schultern = Record<string, Record<"links" | "rechts", Vector3>>;

export const TARGET_HEIGHT = 1.8;
