import { byUrgency, summary, type Finding } from "@/lib/debug/diagnose";

const COLOR: Record<Finding["level"], string> = {
  ok: "text-emerald-300 border-emerald-400/40",
  info: "text-white/80 border-white/15",
  warnung: "text-amber-300 border-amber-400",
  fehler: "text-red-300 border-red-500",
};
const ICON: Record<Finding["level"], string> = { ok: "✓", info: "·", warnung: "!", fehler: "✕" };
const BADGE: Record<Finding["level"], string> = {
  ok: "bg-emerald-500/25 text-emerald-200",
  info: "bg-white/10 text-white",
  warnung: "bg-amber-400 text-black",
  fehler: "bg-red-600 text-white",
};

/**
 * Kurzdiagnose (Debug-Panel, /debug): oben die Zusammenfassung („2 Fehler · 1 Warnung“), darunter Fehler und
 * Warnungen zuerst – farbig mit Randstreifen –, was in Ordnung ist zuletzt. Hinweise zum Server-Cache klein darunter.
 */
export function Findings({ items }: { items: Finding[] }) {
  const sum = summary(items);
  return (
    <div className="font-sans text-xs" data-testid="debug-findings">
      <p
        className={`mb-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${BADGE[sum.level]}`}
        data-testid="debug-summary"
        data-level={sum.level}
      >
        {sum.text}
      </p>
      <ul className="space-y-1">
        {byUrgency(items).map((f) => (
          <li
            key={f.label}
            className={`border-l-2 pl-2 ${COLOR[f.level]} ${f.level === "fehler" ? "bg-red-500/10" : f.level === "warnung" ? "bg-amber-400/10" : ""}`}
            data-level={f.level}
          >
            <span aria-hidden className="mr-1 font-bold">
              {ICON[f.level]}
            </span>
            <span className="font-bold">{f.label}:</span> {f.value}
            {f.hint && <span className="block text-[10px] text-white/45">{f.hint}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
