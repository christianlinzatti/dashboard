const B = 440;
const H = 130;
const RAND = 34;
const FARBE = "#6ee7b7";

/**
 * Ein Wert je Minute: als Linie (Bildrate, Zeit je Bild) oder als Balken (Zahl der Hänger). Jede Größe bekommt ihr eigenes Diagramm, nie zwei
 * Achsen in einem. Anfang und Ende (bei Balken der höchste) stehen dran, die übrigen Werte beim Zeigen und in der Tabelle.
 */
export function Verlauf({
  titel,
  einheit,
  werte,
  grenze,
  balken,
  testId,
}: {
  titel: string;
  einheit: string;
  werte: readonly number[];
  /** Soll als gestrichelte Linie */
  grenze?: number;
  balken?: boolean;
  testId: string;
}) {
  const n = werte.length;
  const hoechster = werte.indexOf(Math.max(...werte));
  const max = Math.max(...werte, (grenze ?? 0) * 1.25, 4) * 1.15;
  const schritt = (B - 2 * RAND) / Math.max(1, balken ? n : n - 1);
  const x = (i: number) => RAND + (balken ? i + 0.5 : i) * schritt;
  const y = (v: number) => H - 20 - (v / max) * (H - 30);
  const breite = Math.min(14, schritt - 2);
  return (
    <figure>
      <figcaption className="text-sm font-semibold">{titel}</figcaption>
      <svg viewBox={`0 0 ${B} ${H}`} className="w-full" role="img" aria-label={`${titel} je Minute`} data-testid={testId}>
        <line x1={RAND} x2={B - RAND} y1={y(0)} y2={y(0)} stroke="white" strokeOpacity={0.2} />
        {grenze !== undefined && (
          <>
            <line
              x1={RAND}
              x2={B - RAND}
              y1={y(grenze)}
              y2={y(grenze)}
              stroke="white"
              strokeOpacity={0.4}
              strokeDasharray="4 4"
            />
            <text x={RAND - 6} y={y(grenze) + 4} fill="white" fillOpacity={0.6} fontSize={12} textAnchor="end">
              {grenze}
            </text>
          </>
        )}
        {!balken && (
          <polyline points={werte.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={FARBE} strokeWidth={2} />
        )}
        {werte.map((v, i) => (
          <g key={i} className="group">
            {!balken ? (
              <circle cx={x(i)} cy={y(v)} r={4} fill={FARBE} stroke="#111116" strokeWidth={2} />
            ) : (
              v > 0 && <rect x={x(i) - breite / 2} y={y(v)} width={breite} height={y(0) - y(v)} rx={2} fill={FARBE} />
            )}
            <text
              x={x(i)}
              y={y(v) - 8}
              fill="white"
              fontSize={13}
              textAnchor="middle"
              className={(balken ? v > 0 && i === hoechster : i === 0 || i === n - 1) ? "" : "opacity-0 group-hover:opacity-100"}
            >
              {v}
            </text>
            <rect x={x(i) - schritt / 2} y={0} width={schritt} height={H} fill="transparent">
              <title>{`Minute ${i + 1}: ${v} ${einheit}`}</title>
            </rect>
          </g>
        ))}
        <text x={RAND} y={H - 4} fill="white" fillOpacity={0.6} fontSize={12}>
          Minute 1
        </text>
        <text x={B - RAND} y={H - 4} fill="white" fillOpacity={0.6} fontSize={12} textAnchor="end">
          Minute {n}
        </text>
      </svg>
    </figure>
  );
}
