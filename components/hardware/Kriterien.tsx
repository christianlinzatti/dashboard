import type { Kriterium, Urteil } from "@/lib/hardware/urteil";
import { etikett } from "../ui/stil";

const TON = { stabil: "gut", grenzwertig: "warnung", "nicht stabil": "neutral" } as const;
const ZEICHEN = { stabil: "✓", grenzwertig: "!", "nicht stabil": "✕" } as const;

export const UrteilMarke = ({ urteil }: { urteil: Urteil }) => (
  <span className={etikett(TON[urteil])}>
    <span aria-hidden>{ZEICHEN[urteil]} </span>
    {urteil}
  </span>
);

/** Woran das Urteil hängt: jedes Kriterium mit Soll und Ist */
export function Kriterien({ liste, testId }: { liste: readonly Kriterium[]; testId: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left" data-testid={testId}>
        <thead className="text-sm text-white/60">
          <tr>
            <th className="py-1 pr-3 font-semibold">Kriterium</th>
            <th className="pr-3 font-semibold">gemessen</th>
            <th className="font-semibold">nötig</th>
          </tr>
        </thead>
        <tbody>
          {liste.map((k) => (
            <tr key={k.name} className="border-t border-white/10 align-top" data-ok={k.ok}>
              <td className="py-2 pr-3">
                <span aria-hidden className={k.ok ? "text-emerald-300" : "text-amber-300"}>
                  {k.ok ? "✓" : "!"}{" "}
                </span>
                <span className="sr-only">{k.ok ? "erfüllt:" : "verfehlt:"} </span>
                {k.name}
              </td>
              <td className={`py-2 pr-3 ${k.ok ? "" : "font-semibold"}`}>{k.ist}</td>
              <td className="py-2 text-white/60">{k.soll}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
