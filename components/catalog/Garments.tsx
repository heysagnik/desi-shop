import GarmentArt from "@/components/garment/GarmentArt";
import { CATALOG } from "@/data/catalog";
import { KINDS } from "@/lib/product";

const ARCHES = KINDS.map(({ kind, label }) => {
  const pieces = CATALOG.filter((p) => p.kind === kind);
  return { label, count: pieces.length, sample: pieces[0], wedding: pieces.every((p) => p.occasions.includes("wedding")) };
});

/** Six arches, one per garment. Each asks Meera to bring that kind out. */
export default function Garments({ onAsk }: { onAsk: (text: string) => void }) {
  return (
    <section id="garments" className="mx-auto max-w-page px-gutter pt-20 sm:pt-24">
      <h2 className="heading">What shall Meera<br />bring out for you?</h2>
      <ul className="mt-10 grid grid-cols-3 gap-x-2 gap-y-7 lg:grid-cols-6">
        {ARCHES.map(({ label, count, sample, wedding }) => (
          <li key={label}>
            <button type="button" onClick={() => onAsk(`Show me your ${label.toLowerCase()}.`)} className="group block w-full text-center">
              <span className="relative block">
                {wedding && <Ribbon text="Wedding wear" />}
                <span className="backdrop block overflow-hidden rounded-t-full px-[12%] pt-[18%] pb-[6%]">
                  <GarmentArt product={sample} className="w-full transition-transform duration-500 ease-out group-hover:-translate-y-1.5" />
                </span>
              </span>
              <span className="mt-3 block text-sm font-medium group-hover:text-maroon">{label}</span>
              <span className="block text-[0.8125rem] text-ink-soft">{count} pieces</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Ribbon({ text }: { text: string }) {
  return (
    <svg viewBox="0 0 200 100" className="absolute inset-x-0 -top-[7%] z-10 w-full overflow-visible" aria-hidden="true">
      <path id="ribbon" d="M34 44C66 1 134 1 166 44" fill="none" stroke="var(--color-gold)" strokeWidth="21" />
      <text className="fill-maroon-deep text-[13px] font-medium" dy="4.5">
        <textPath href="#ribbon" startOffset="50%" textAnchor="middle">{text}</textPath>
      </text>
    </svg>
  );
}
