/**
 * Startbildschirm ohne Musik: die Halle vor dem Konzert – Lampen schwenken zur Probe, ein Roadie läuft über die Bühne, das
 * Mikrofon steht bereit und die ersten Gäste warten. Bewusst nur CSS (transform, opacity) statt der 3D-Bühne: der
 * Bildschirm steht hier oft stundenlang, auch auf dem Raspberry Pi. `ruhig` hält alles an (abgedunkelt in der Nacht).
 */

/** Lampen: Platz (% der Breite), Farbe, Schwenk-Animation und Versatz (s) – jede läuft in ihrem eigenen Takt; `ruhe`: Winkel ohne Animation */
const LAMPEN = [
  { x: 14, farbe: "#e879f9", dauer: 17, start: -3, ruhe: -14 },
  { x: 32, farbe: "#22d3ee", dauer: 23, start: -11, ruhe: 8 },
  { x: 50, farbe: "#fbbf24", dauer: 19, start: -7, ruhe: 0 },
  { x: 68, farbe: "#22d3ee", dauer: 29, start: -19, ruhe: -8 },
  { x: 86, farbe: "#e879f9", dauer: 21, start: -14, ruhe: 14 },
] as const;

/** wartende Gäste: Platz, Höhe und Wiegen fest je Kopf (ohne Zufall – Server und Browser zeigen dasselbe) */
const GAESTE = Array.from({ length: 34 }, (_, i) => {
  const streu = (k: number) => (((i + 1) * k) % 101) / 101;
  return {
    x: Math.round((i + 0.5) * (1200 / 34) + (streu(37) - 0.5) * 16),
    y: Math.round(34 + streu(59) * 26),
    r: Math.round(11 + streu(23) * 4),
    dauer: 5 + streu(71) * 5,
    start: -streu(13) * 10,
  };
});

export function LeereHalle({ ruhig }: { ruhig: boolean }) {
  return (
    <div
      className="leere-halle pointer-events-none absolute -inset-[4vmin] -z-10 overflow-hidden"
      data-ruhig={ruhig || undefined}
      aria-hidden
      data-testid="leere-halle"
    >
      {LAMPEN.map((l) => (
        <span
          key={l.x}
          className="halle-lampe"
          style={{
            left: `${l.x}%`,
            transform: `rotate(${l.ruhe}deg)`,
            background: `linear-gradient(to bottom, ${l.farbe}66, ${l.farbe}1f 45%, transparent 85%)`,
            animationDuration: `${l.dauer}s, ${l.dauer / 2.5}s`,
            animationDelay: `${l.start}s, ${l.start}s`,
          }}
        />
      ))}
      {/* Traverse mit den Lampen */}
      <span className="absolute inset-x-0 top-0 h-[5vmin] border-b border-white/10 bg-black/70" />
      <svg viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[34vmin] w-full">
        {/* Bühnenboden mit Kante */}
        <path d="M0 150H1200V260H0Z" fill="#0b0912" />
        <path d="M0 150H1200" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="2" />
        <g fill="#15121f" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="1.5">
          {/* Verstärkertürme */}
          <path d="M150 62h64v88h-64zM150 104h64M986 62h64v88h-64zM986 104h64" />
          {/* Schlagzeug auf dem Podest */}
          <path d="M490 138h220v12H490z" />
          <circle cx="600" cy="110" r="29" />
          <path d="M538 92h40v24h-40zM622 92h40v24h-40zM520 118h30v20h-30zM652 118h34v20h-34z" />
          <path d="M508 74h52M640 74h52M534 74v64M666 74v64" />
        </g>
        {/* Mikrofon vorn, das Lämpchen blinkt: Soundcheck */}
        <path d="M380 150V72M362 150h36M380 72l14-9" stroke="#ffffff" strokeOpacity="0.3" strokeWidth="3" fill="none" />
        <circle cx="397" cy="61" r="5.5" fill="#ffffff" fillOpacity="0.4" />
        <circle className="halle-lampchen" cx="181" cy="76" r="3" fill="#34d399" />
        <circle className="halle-lampchen" cx="1017" cy="76" r="3" fill="#fb7185" style={{ animationDelay: "-1.3s" }} />
        {/* Roadie mit Kabelrolle */}
        <g className="halle-roadie">
          <g fill="#26213a">
            <circle cx="0" cy="74" r="9" />
            <path d="M-10 86h20l3 34h-26z" />
            <path className="halle-bein" d="M-8 118h8l-2 32h-8z" />
            <path className="halle-bein halle-bein-2" d="M0 118h8l2 32h-8z" />
            <circle cx="16" cy="112" r="8" fill="none" stroke="#26213a" strokeWidth="4" />
          </g>
        </g>
        {/* die ersten Gäste vor der Bühne */}
        <g fill="#050309">
          {GAESTE.map((g, i) => (
            <g key={i} className="halle-gast" style={{ animationDuration: `${g.dauer}s`, animationDelay: `${g.start}s` }}>
              <circle cx={g.x} cy={150 + g.y} r={g.r} />
              <rect x={g.x - g.r * 1.6} y={150 + g.y + g.r * 0.9} width={g.r * 3.2} height={120} rx={g.r} />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
