import GarmentArt from "@/components/garment/GarmentArt";
import { badgeOf, describe, formatPrice } from "@/lib/product";
import type { Product } from "@/lib/types";

export function Badge({ product }: { product: Product }) {
  const { text, gold } = badgeOf(product);
  return <span className={`absolute top-2 left-2 px-2 py-0.5 text-xs capitalize ${gold ? "bg-gold text-maroon-deep" : "bg-ivory text-ink"}`}>{text}</span>;
}

export default function ProductCard({ product, onPick }: { product: Product; onPick: (id: string) => void }) {
  return (
    <article className="flex flex-col">
      <div className="backdrop relative px-[14%] pt-[14%] pb-[7%]">
        <Badge product={product} />
        <GarmentArt product={product} className="w-full" />
      </div>
      <p className="mt-3 text-[0.8125rem] text-maroon">{describe(product)}</p>
      <h3 className="mt-0.5 text-[0.9375rem] leading-snug">{product.name}</h3>
      <p className="mt-1 mb-3 font-medium tabular-nums">{formatPrice(product.price)}</p>
      <button type="button" onClick={() => onPick(product.id)} className="button button-outline mt-auto w-full" aria-label={`Ask Meera about the ${product.name}`}>
        Ask Meera
      </button>
    </article>
  );
}
