import { useId } from "react";
import type { Product } from "@/lib/types";
import { cutOf } from "./cuts";
import { MotifPattern } from "./MotifPattern";

const IVORY = "#f3ead9";

interface GarmentArtProps {
  product: Pick<Product, "kind" | "for" | "base" | "accent" | "motif" | "name">;
  className?: string;
}

/** A drawing of one garment on a brass hanger, in the product's own colours and motif. */
export default function GarmentArt({ product, className }: GarmentArtProps) {
  const id = useId();
  const [motif, drape] = [`${id}motif`, `${id}drape`];
  const { pieces, borders, folds, buttons } = cutOf(product);
  const colours = { base: product.base, accent: product.accent, ivory: IVORY };
  const flat = product.kind === "dupatta";

  return (
    <svg viewBox="0 0 200 264" className={className} role="img" aria-label={product.name}>
      <defs>
        <MotifPattern id={motif} motif={product.motif} colour={product.accent} />
        <linearGradient id={drape}>
          <stop offset="0" stopColor="#1a0d08" stopOpacity=".34" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".55" stopColor="#1a0d08" stopOpacity=".04" />
          <stop offset=".74" stopColor="#fff" stopOpacity=".1" />
          <stop offset="1" stopColor="#1a0d08" stopOpacity=".38" />
        </linearGradient>
      </defs>

      <ellipse cx="100" cy="252" rx="62" ry="6" fill="#3a2418" opacity=".16" />
      <g fill="none" stroke="#a57c3a" strokeWidth="2" strokeLinecap="round">
        <path d={`M100 ${flat ? 44 : 26}V18C100 13 107 13 107 8C107 3 99 2 97 7`} />
        <path d={flat ? "M34 44H166" : "M70 46C84 34 92 28 100 26C108 28 116 34 130 46"} />
      </g>

      {pieces.map(({ d, cloth, printed, sheer }) => (
        <g key={d} opacity={sheer ? 0.78 : 1}>
          <path d={d} fill={colours[cloth]} />
          {printed && <path d={d} fill={`url(#${motif})`} opacity=".8" />}
          <path d={d} fill={`url(#${drape})`} />
        </g>
      ))}

      <g fill="none" strokeLinecap="round">
        {folds.map((d) => (
          <g key={d}>
            <path d={d} stroke="#1a0d08" strokeOpacity=".2" strokeWidth="1.8" />
            <path d={d} stroke="#fff" strokeOpacity=".14" strokeWidth="1" transform="translate(1.8 0)" />
          </g>
        ))}
      </g>
      <g fill="none">
        {borders.map((d) => (
          <g key={d}>
            <path d={d} stroke={product.accent} strokeWidth="6.5" />
            <path d={d} stroke={product.base} strokeWidth=".9" strokeDasharray="1.6 1.6" />
          </g>
        ))}
      </g>
      {buttons && <Buttons at={buttons} fill={product.accent} />}
    </svg>
  );
}

function Buttons({ at: [x, from, to, count], fill }: { at: [number, number, number, number]; fill: string }) {
  return (
    <g fill={fill} stroke="#1a0d08" strokeOpacity=".35" strokeWidth=".5">
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={x} cy={from + ((to - from) * i) / (count - 1)} r="1.9" />
      ))}
    </g>
  );
}
