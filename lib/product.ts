import type { GarmentKind, Product } from "@/lib/types";

export const KINDS: { kind: GarmentKind; label: string }[] = [
  { kind: "saree", label: "Sarees" },
  { kind: "lehenga", label: "Lehengas" },
  { kind: "suit", label: "Suits" },
  { kind: "kurta", label: "Kurtas" },
  { kind: "dupatta", label: "Dupattas" },
  { kind: "sherwani", label: "Sherwanis" },
];

const BUDGET = 2000;

export const formatPrice = (price: number) => `₹${price.toLocaleString("en-IN")}`;

export const describe = ({ for: wearer, kind }: Product) => `${wearer === "men" ? "Men’s" : "Women’s"} ${kind}`;

/** The one catalogue fact worth pinning to the corner of a card. */
export function badgeOf({ price, tags, occasions }: Product) {
  if (tags.includes("royal")) return { text: "Royal", gold: true };
  if (price < BUDGET) return { text: `Under ${formatPrice(BUDGET)}`, gold: false };
  return { text: occasions[0], gold: false };
}
