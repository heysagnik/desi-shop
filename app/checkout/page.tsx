import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "@/data/catalog";
import { describe, formatPrice } from "@/lib/product";

export const metadata: Metadata = { title: "Your receipt · Meera Vastra Bhandar" };

export default async function Checkout({ searchParams }: PageProps<"/checkout">) {
  const { items } = await searchParams;
  const ids = new Set(String(items ?? "").split(","));
  // Names and prices come from the catalogue, never from the address.
  const bought = CATALOG.filter((p) => ids.has(p.id));
  const total = bought.reduce((sum, p) => sum + p.price, 0);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <section className="border border-line bg-shell p-6" aria-labelledby="receipt">
        <p className="text-center text-sm text-ink-soft">Meera Vastra Bhandar</p>
        <h1 id="receipt" className="font-display text-center text-4xl">Your receipt</h1>
        {bought.length ? (
          <>
            <ul className="mt-6 divide-y divide-line border-y border-line">
              {bought.map((p) => (
                <li key={p.id} className="flex justify-between gap-4 py-3">
                  <span>
                    {p.name}
                    <span className="block text-sm text-ink-soft">{describe(p)} · {p.colorName}</span>
                  </span>
                  <span className="tabular-nums">{formatPrice(p.price)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between pt-3 text-lg font-medium">
              Total <span className="tabular-nums">{formatPrice(total)}</span>
            </p>
            <p className="mt-6 text-center text-sm text-ink-soft">Please pay at the counter. This is a demo, so nothing is charged.</p>
          </>
        ) : (
          <p className="mt-6 text-center">There is nothing in your bag yet.</p>
        )}
      </section>
      <Link href="/" className="button button-solid">Back to the shop</Link>
    </main>
  );
}
