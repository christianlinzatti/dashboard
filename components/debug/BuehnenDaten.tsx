import { EFFECT_LABEL } from "@/lib/stage/effect-labels";
import type { Buehnendaten } from "@/lib/stage/buehnendaten";
import { THEMES } from "@/lib/stage/themes";
import { formatTime, sectionLabel } from "../hud/labels";
import { Bar } from "./Bar";

/** Kennung → Text; Unbekanntes (anderer Programmstand) steht so da, wie es kam */
const name = (map: Record<string, string>, key: string) => map[key] ?? key;
const sekunden = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

const STUFE: Record<string, string> = {
  word: "Wort-Sync",
  "word-estimated": "Wort-Sync (geschätzt)",
  line: "Zeilen-Sync",
  plain: "ohne Timing",
};

/** Verlauf des Songs: Abschnitte, darunter ein Strich je geplantem Effekt, darüber die aktuelle Stelle */
function Verlauf({ d }: { d: Buehnendaten }) {
  const pos = (ms: number) => `${Math.min(100, Math.max(0, (ms / d.dauerMs) * 100))}%`;
  return (
    <div className="relative mb-2 h-7" data-testid="debug-buehne-verlauf">
      {d.aufbau.map((a) => {
        const jetzt = d.tMs >= a.vonMs && d.tMs < a.bisMs;
        return (
          <span
            key={a.vonMs}
            title={`${name(sectionLabel, a.art)} ${formatTime(a.vonMs)}–${formatTime(a.bisMs)}`}
            className={`absolute top-0 h-5 overflow-hidden rounded-sm border-r border-black px-0.5 text-[9px] leading-5 whitespace-nowrap ${
              jetzt ? "bg-emerald-500/60 text-white" : "bg-white/15 text-white/70"
            }`}
            style={{ left: pos(a.vonMs), width: `calc(${pos(a.bisMs)} - ${pos(a.vonMs)})` }}
          >
            {name(sectionLabel, a.art)}
          </span>
        );
      })}
      {d.effekte.geplant.map((q, i) => (
        <span
          key={i}
          title={`${name(EFFECT_LABEL, q.art)} ${formatTime(q.ms)}`}
          className="absolute bottom-0 h-1.5 w-px bg-amber-300"
          style={{ left: pos(q.ms) }}
        />
      ))}
      <span className="absolute -top-0.5 bottom-0 w-0.5 bg-white" style={{ left: pos(d.tMs) }} />
    </div>
  );
}

/**
 * Was die Bühne gerade tut und als Nächstes vorhat (lib/stage/buehnendaten.ts): Verlauf, Abschnitt, Kamera, Tempo,
 * Lyrics, Licht, Effekte. Im Debug-Panel laufend, unter /debug der gesendete Stand.
 */
export function BuehnenDaten({ daten: d }: { daten: Buehnendaten | null }) {
  if (!d)
    return (
      <section className="mb-3 font-sans text-xs text-white" data-testid="debug-buehne">
        <h2 className="mb-1 text-sm font-bold">Bühne</h2>
        <p>Keine 3D-Bühne aktiv (kein Song, noch am Laden oder andere Ansicht).</p>
      </section>
    );
  const l = d.licht;
  const zeilen: Array<[string, React.ReactNode]> = [
    [
      "Abschnitt",
      d.abschnitt
        ? `${name(sectionLabel, d.abschnitt.art)}, noch ${sekunden(d.abschnitt.restMs)} · Bogen ${d.bogen} · Aufbau aus: ${d.aufbauQuelle}`
        : "–",
    ],
    ["Kamera", `${d.kamera || "–"} · Bereich ${d.bereich || "–"}`],
    ["Tanz", `${d.moment || "–"}${d.publikum ? ` · Publikum ${d.publikum}` : ""}`],
    [
      "Tempo",
      `${d.tempo.bpm} BPM (${d.tempo.quelle})${d.tempo.ruhe > 0 ? ` · Zurückhaltung ${Math.round(d.tempo.ruhe * 100)} %` : ""}`,
    ],
    [
      "Lyrics",
      d.lyrics ? `Zeile ${d.lyrics.zeile}/${d.lyrics.zeilen} · ${name(STUFE, d.lyrics.stufe)} von ${d.lyrics.quelle}` : "keine",
    ],
    ...(d.besonderes.length ? [["Dazu", d.besonderes.join(" · ")] as [string, string]] : []),
    [
      "Effekte",
      d.effekte.laufend.length
        ? d.effekte.laufend.map((e) => `${name(EFFECT_LABEL, e.art)}${e.nachklang ? " (klingt aus)" : ""}`).join(" · ")
        : "keiner aktiv",
    ],
    [
      "Licht",
      <>
        {l.szene}
        {[l.grund, l.akzent].map((farbe, i) => (
          <span
            key={i}
            title={farbe}
            className="ml-1.5 inline-block size-3 rounded-sm border border-white/40 align-middle"
            style={{ background: farbe }}
          />
        ))}
        {l.laser ? " · Laser an" : ""}
      </>,
    ],
  ];
  const pegel: Array<[string, number]> = [
    ["Helligkeit", l.helligkeit],
    ["Nebel", l.nebel],
    ["Stroboskop", l.strobo],
    ["Blinder", l.blinder],
    ["Blackout", l.blackout],
  ];
  return (
    <section className="mb-3 font-sans text-xs text-white" data-testid="debug-buehne">
      <h2 className="mb-1 text-sm font-bold">
        Bühne: {(THEMES as Record<string, { label: string } | undefined>)[d.thema]?.label ?? d.thema}{" "}
        <span className="font-normal text-white/60">
          {formatTime(d.tMs)} / {formatTime(d.dauerMs)}
        </span>
      </h2>
      <Verlauf d={d} />
      <dl className="mb-2 grid grid-cols-[4.5rem_1fr] gap-x-2 gap-y-0.5">
        {zeilen.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/60">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        {pegel.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/60">{k}</dt>
            <dd>
              <Bar value={v} /> <span className="text-white/60">{Math.round(v * 100)} %</span>
            </dd>
          </div>
        ))}
      </dl>
      <h3 className="font-bold">Als Nächstes</h3>
      <ul data-testid="debug-buehne-kommt">
        {d.kommt.length === 0 && <li className="text-white/60">nichts mehr geplant</li>}
        {d.kommt.map((k) => (
          <li key={`${k.name}-${k.ms}`}>
            <span className="inline-block w-14 text-white/60 tabular-nums">in {sekunden(k.ms - d.tMs)}</span>{" "}
            {k.was === "abschnitt" ? name(sectionLabel, k.name) : k.was === "effekt" ? name(EFFECT_LABEL, k.name) : k.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
