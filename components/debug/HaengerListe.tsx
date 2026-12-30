import { neuText, UMSTAND_TEXT, URSACHE_TEXT, type HaengerStand, type Ursache } from "@/lib/stage/haenger";
import { formatTime, sectionLabel } from "../hud/labels";

const FARBE = { buehne: "bg-emerald-400", skript: "bg-amber-300", grafik: "bg-sky-400" } as const;
const TEILE = ["buehne", "skript", "grafik"] as const satisfies readonly Ursache[];
/** so viele passen ins Panel; alle stehen beim Kopieren dabei */
const ZEIGE = 6;

/** Einzelne Bilder, die viel zu lange dauerten: wo im Song und was den Browser aufhielt (lib/stage/haenger.ts) */
export function HaengerListe({ stand: s }: { stand: HaengerStand }) {
  return (
    <section className="mb-3 font-sans text-xs text-white" data-testid="debug-haenger">
      <h2 className="mb-1 text-sm font-bold">Hänger</h2>
      {s.gemessen ? (
        <p>
          Letzte Minute: 95 % der Bilder unter {s.p95} ms, das längste {s.laengstes} ms
        </p>
      ) : (
        <p>Gemessen wird nur, während Musik läuft.</p>
      )}
      {s.gemessen && s.liste.length === 0 && <p className="text-white/60">Bisher kein Hänger.</p>}
      {s.liste.length > 0 && (
        <>
          <ul className="mt-1 space-y-1.5">
            {s.liste.slice(0, ZEIGE).map((h) => (
              <li key={`${h.at}-${h.ms}`} data-ursache={h.ursache}>
                <span className="font-bold tabular-nums">{h.ms} ms</span> · {URSACHE_TEXT[h.ursache]}
                {h.neu ? ` (${neuText(h.neu)})` : ""}
                {h.wer ? ` (${h.wer})` : ""}
                {h.umstand ? ` · ${UMSTAND_TEXT[h.umstand]}` : ""}
                <span className="block text-white/60">
                  {h.titel} {formatTime(h.positionMs)}
                  {h.abschnitt ? `, ${sectionLabel[h.abschnitt]}` : ""} ·{" "}
                  {new Date(h.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
                <span
                  className="mt-0.5 flex h-1 gap-0.5"
                  title={TEILE.map((t) => `${URSACHE_TEXT[t]} ${h.teile[t]} ms`).join(", ")}
                >
                  {TEILE.map((t) => h.teile[t] > 0 && <span key={t} className={FARBE[t]} style={{ flexGrow: h.teile[t] }} />)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 flex flex-wrap gap-x-3 text-white/60">
            {TEILE.map((t) => (
              <span key={t}>
                <span aria-hidden className={`mr-1 inline-block size-2 ${FARBE[t]}`} />
                {URSACHE_TEXT[t]}
              </span>
            ))}
          </p>
        </>
      )}
    </section>
  );
}
