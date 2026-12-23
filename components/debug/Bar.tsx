/** Balken 0..1 (Klangfarbe −1..1 als Abweichung von der Mitte) */
export function Bar({ value, signed = false }: { value: number; signed?: boolean }) {
  const v = Math.max(signed ? -1 : 0, Math.min(1, value));
  const left = signed ? 50 + Math.min(0, v) * 50 : 0;
  const width = signed ? Math.abs(v) * 50 : v * 100;
  return (
    <span className="relative inline-block h-2 w-24 rounded bg-white/10 align-middle">
      <span className="absolute top-0 h-2 rounded bg-emerald-400" style={{ left: `${left}%`, width: `${width}%` }} />
    </span>
  );
}
