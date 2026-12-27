import type { Snapshot } from "@/lib/song-context/snapshot";
import { Karte } from "../ui/bausteine";

type Wuensche = NonNullable<Snapshot["wuensche"]>;

const STAND: Record<Wuensche[number]["stand"], string> = {
  laeuft: "läuft gerade",
  wartet: "in der Warteschlange",
  gespielt: "gespielt",
};

/** Wünsche des Abends für den Gastgeber: wer sich was gewünscht hat und ob es schon lief */
export function WunschListe({ wuensche }: { wuensche: Wuensche }) {
  return (
    <Karte id="wunschliste-titel" titel="Wünsche des Abends" dicht testId="remote-wunschliste">
      <ul className="flex flex-col divide-y divide-white/10">
        {wuensche.map((w) => (
          <li
            key={`${w.at}-${w.title}`}
            className={`flex items-center gap-3 py-2 ${w.stand === "gespielt" ? "opacity-60" : ""}`}
            data-stand={w.stand}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{w.title}</span>
              <span className="block truncate text-sm text-white/60">{w.artist}</span>
            </span>
            <span className="max-w-[45%] shrink-0 text-right text-sm">
              <span className="block font-semibold">{w.name ?? "Gast"}</span>
              <span className={w.stand === "laeuft" ? "text-emerald-300" : "text-white/60"}>
                {w.stand === "wartet" && w.nach ? `kommt nach „${w.nach}“` : STAND[w.stand]}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Karte>
  );
}
