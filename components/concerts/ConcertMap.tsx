"use client";

import { radarPoint, radarRings } from "@/lib/concerts/calendar";
import type { Area } from "@/lib/favorites-store";
import type { Concert } from "@/lib/song-context/schema";

/**
 * Umgebungskarte ohne Kartendienst: Heimatort in der Mitte, Ringe für die Entfernung, jedes Konzert ein Punkt in
 * seiner Himmelsrichtung. Orte außerhalb des Umkreises sitzen blass am Rand. Antippen wählt den Termin in der Liste.
 */
export function ConcertMap({
  area,
  concerts,
  selected,
  onSelect,
}: {
  area: Area;
  concerts: readonly Concert[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const placed = concerts.flatMap((c) =>
    c.lat !== undefined && c.lon !== undefined
      ? [{ c, key: `${c.artistName}|${c.date}|${c.city}`, ...radarPoint(area, { lat: c.lat, lon: c.lon }, area.radiusKm) }]
      : [],
  );
  // gleicher Ort: Punkte leicht im Kreis versetzen, damit alle antippbar bleiben
  const seen = new Map<string, number>();
  const pts = placed.map((p) => {
    const k = `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    const a = n * 2.4;
    return { ...p, x: p.x + (n ? Math.cos(a) * 0.035 * Math.sqrt(n) : 0), y: p.y + (n ? Math.sin(a) * 0.035 * Math.sqrt(n) : 0) };
  });
  const rings = radarRings(area.radiusKm);
  const missing = concerts.length - placed.length;
  return (
    <figure className="flex flex-col gap-2" data-testid="concert-map">
      <svg
        viewBox="-1.15 -1.15 2.3 2.3"
        className="aspect-square w-full max-w-md self-center"
        role="img"
        aria-label={`Konzerte rund um ${area.name}`}
      >
        <circle cx={0} cy={0} r={1} fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.35)" strokeWidth={0.008} />
        {rings.slice(0, -1).map((km) => (
          <circle
            key={km}
            cx={0}
            cy={0}
            r={km / area.radiusKm}
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth={0.006}
            strokeDasharray="0.02 0.02"
          />
        ))}
        {rings.map((km) => (
          <text key={`t${km}`} x={0.02} y={-km / area.radiusKm - 0.015} fontSize={0.055} fill="rgba(255,255,255,0.55)">
            {km} km
          </text>
        ))}
        <line x1={0} y1={-1.1} x2={0} y2={1.1} stroke="rgba(255,255,255,0.08)" strokeWidth={0.005} />
        <line x1={-1.1} y1={0} x2={1.1} y2={0} stroke="rgba(255,255,255,0.08)" strokeWidth={0.005} />
        <text x={0} y={-1.06} fontSize={0.07} fill="white" textAnchor="middle" fontWeight="bold">
          N
        </text>
        <circle cx={0} cy={0} r={0.03} fill="var(--color-spotify)" />
        <text x={0} y={0.1} fontSize={0.06} fill="var(--color-spotify)" textAnchor="middle">
          {area.name}
        </text>
        {pts.map((p) => {
          const on = selected === p.key;
          return (
            <g
              key={p.key}
              role="button"
              tabIndex={0}
              aria-label={`${p.c.artistName}, ${p.c.city}, ${p.km} km`}
              onClick={() => onSelect(p.key)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(p.key)}
              className="cursor-pointer outline-none"
              data-testid="map-point"
            >
              <circle cx={p.x} cy={p.y} r={0.07} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={on ? 0.045 : 0.03}
                fill={p.outside ? "rgba(255,157,230,0.35)" : "var(--color-neu)"}
                stroke={on ? "white" : "none"}
                strokeWidth={0.012}
              />
              {on && (
                <text x={p.x} y={p.y - 0.06} fontSize={0.06} fill="white" textAnchor="middle" fontWeight="bold">
                  {p.c.city}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-center text-sm text-white/50">
        Umkreis {area.radiusKm} km um {area.name}
        {missing > 0 ? ` · ${missing} Termin${missing === 1 ? "" : "e"} ohne Ortsangabe` : ""}
      </figcaption>
    </figure>
  );
}
