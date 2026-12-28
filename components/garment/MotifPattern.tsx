import type { Product } from "@/lib/types";

const TILE: Record<Product["motif"], number> = { buti: 18, paisley: 30, stripe: 12, check: 16, floral: 26, plain: 8 };

const PAISLEY = "M0 -8C5 -8 7.5 -3 6 2C4.6 6.6 -1 8.4 -4 5C-6.6 2 -4.6 -2.4 -1.4 -2.4C1 -2.4 1.8 0 .6 1.6";

function Motif({ motif, colour }: { motif: Product["motif"]; colour: string }) {
  switch (motif) {
    case "buti":
      return (
        <g fill={colour}>
          {[[4.5, 4.5], [13.5, 13.5]].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M0 -2.6C1.1 -1.2 1.1 .2 0 1C-1.1 .2 -1.1 -1.2 0 -2.6Z" />
              <circle cx="-1.7" cy=".9" r=".55" />
              <circle cx="1.7" cy=".9" r=".55" />
            </g>
          ))}
        </g>
      );
    case "paisley":
      return (
        <g fill="none" stroke={colour} strokeWidth="1" strokeLinecap="round">
          <path d={PAISLEY} transform="translate(8 9) scale(.72)" />
          <path d={PAISLEY} transform="translate(22 23) scale(-.72 .72)" />
          <circle cx="22" cy="7" r=".8" fill={colour} stroke="none" />
          <circle cx="8" cy="22" r=".8" fill={colour} stroke="none" />
        </g>
      );
    case "stripe":
      return (
        <g fill={colour}>
          <rect width="1.3" height="12" />
          <rect x="3" width=".5" height="12" opacity=".7" />
        </g>
      );
    case "check":
      return (
        <g stroke={colour} strokeWidth=".7">
          <path d="M0 4H16M4 0V16" />
          <path d="M0 6H16M6 0V16" opacity=".45" />
        </g>
      );
    case "floral":
      return (
        <g fill={colour}>
          {[[7, 7, 1], [20, 20, 0.8]].map(([x, y, scale]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
              {[0, 72, 144, 216, 288].map((turn) => (
                <ellipse key={turn} cy="-2.5" rx="1.25" ry="2.1" transform={`rotate(${turn})`} />
              ))}
              <path d="M2.6 3.4C4.6 4 5.6 5.6 5.4 7.4C3.6 7 2.6 5.4 2.6 3.4Z" opacity=".6" />
            </g>
          ))}
        </g>
      );
    case "plain":
      return <path d="M0 4H8" stroke={colour} strokeWidth=".3" opacity=".5" />;
  }
}

export function MotifPattern({ id, motif, colour }: { id: string; motif: Product["motif"]; colour: string }) {
  const size = TILE[motif];
  return (
    <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
      <Motif motif={motif} colour={colour} />
    </pattern>
  );
}
