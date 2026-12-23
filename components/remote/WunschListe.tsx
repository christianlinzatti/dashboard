import type { Snapshot } from "@/lib/song-context/snapshot";

type Wuensche = NonNullable<Snapshot["wuensche"]>;

const STAND: Record<Wuensche[number]["stand"], string> = {
  laeuft: "läuft gerade",
  wartet: "in der Warteschlange",
  gespielt: "gespielt",
};

/** Wünsche des Abends für den Gastgeber: wer sich was gewünscht hat und ob es schon lief */
export function WunschListe({ wuensche }: { wuensche: Wuensche }) {
  return (
    <section
      className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4"
      aria-labelledby="wunschliste-titel"
      data-testid="remote-wunschliste"
    >
      <h2 id="wunschliste-titel" className="text-lg font-bold">
        Wünsche des Abends
      </h2>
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
            <span className="shrink-0 text-right text-sm">
              <span className="block font-semibold">{w.name ?? "Gast"}</span>
              <span className={w.stand === "laeuft" ? "text-emerald-300" : "text-white/60"}>{STAND[w.stand]}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
