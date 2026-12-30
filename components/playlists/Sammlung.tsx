import { karte, knopf } from "../ui/stil";
import { KonzertPlaner, type Quelle } from "./KonzertPlaner";

/** Songs ohne eigene Playlist (Lieblingssongs, Meistgehörtes): nur als Konzert, nicht zum Merken oder Abspielen am Stück */
export function Sammlung({
  quelle,
  zeichen,
  titel,
  text,
  laeuft,
  offen,
  klappen,
  say,
  testId,
}: {
  quelle: Quelle;
  zeichen: string;
  titel: string;
  text: string;
  laeuft: boolean;
  offen: boolean;
  klappen: () => void;
  say: (r: { ok: boolean; text: string }, titel: string) => void;
  testId: string;
}) {
  return (
    <div className={karte(true)} data-testid={testId} data-laeuft={laeuft || undefined}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-white/10 text-2xl text-spotify" aria-hidden>
          {zeichen}
        </span>
        <div className="min-w-48 flex-1">
          <h3 className="text-lg font-bold leading-snug">{titel}</h3>
          {laeuft ? (
            <p className="text-sm font-semibold text-spotify">♪ Läuft gerade</p>
          ) : (
            <p className="text-sm text-white/60">{text}</p>
          )}
        </div>
        <button
          type="button"
          className={knopf("neben", "klein")}
          aria-expanded={offen}
          onClick={klappen}
          data-testid={`${testId}-konzert`}
        >
          🎤 Als Konzert
        </button>
      </div>
      {offen && <KonzertPlaner listen={[quelle]} say={(r) => say(r, `„${quelle.name}“ als Konzert`)} />}
    </div>
  );
}
