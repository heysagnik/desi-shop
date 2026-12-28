import { Badge } from "@/components/catalog/ProductCard";
import GarmentArt from "@/components/garment/GarmentArt";
import { describe, formatPrice } from "@/lib/product";
import type { ShelfProps } from "@/lib/types";

/** What Meera is holding up right now, with the rest of her picks beside it. */
export default function Showing({ products, focusId, onPick }: ShelfProps) {
  const focused = products.find((p) => p.id === focusId) ?? products[0];
  if (!focused) return <p className="showing showing-empty">What Meera picks for you will be laid out here.</p>;

  return (
    <aside className="showing" aria-label="Meera is showing">
      <button key={focused.id} type="button" className="showing-focus" onClick={() => onPick(focused.id)} aria-label={`Ask more about the ${focused.name}, ${formatPrice(focused.price)}`}>
        <span className="showing-art backdrop">
          <span className="max-lg:hidden"><Badge product={focused} /></span>
          <GarmentArt product={focused} className="h-full w-full" />
        </span>
        <span className="min-w-0">
          <span className="block text-[0.8125rem] text-maroon">{describe(focused)}</span>
          <span className="block font-display text-lg leading-tight lg:mt-0.5 lg:text-[1.625rem]">{focused.name}</span>
          <span className="mt-1 block font-medium tabular-nums">{formatPrice(focused.price)}</span>
          <span className="mt-1.5 text-sm leading-snug text-ink-soft max-lg:hidden lg:block">{focused.fabric}, {focused.colorName}. {focused.blurb}</span>
        </span>
      </button>
      {products.length > 1 && (
        <ul className="showing-more">
          {products.map((product) => (
            <li key={product.id}>
              <button type="button" className="showing-thumb backdrop" aria-pressed={product.id === focused.id} onClick={() => onPick(product.id)} aria-label={`${product.name}, ${formatPrice(product.price)}`}>
                <GarmentArt product={product} className="h-full w-full" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
