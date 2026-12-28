"use client";

import { useState } from "react";
import { CATALOG } from "@/data/catalog";
import type { Occasion } from "@/lib/types";
import ProductCard from "./ProductCard";

const TABS: (Occasion | "all")[] = ["all", "wedding", "festival", "party", "office", "daily", "puja"];
const FIRST_LOOK = 8;

export default function Pieces({ onPick }: { onPick: (id: string) => void }) {
  const [tab, setTab] = useState<Occasion | "all">("all");
  const [showAll, setShowAll] = useState(false);
  const pieces = CATALOG.filter((p) => tab === "all" || p.occasions.includes(tab));
  const visible = showAll ? pieces : pieces.slice(0, FIRST_LOOK);

  const choose = (next: Occasion | "all") => {
    setTab(next);
    setShowAll(false);
  };

  return (
    <section id="pieces" className="mx-auto max-w-page px-gutter pt-24">
      <h2 className="heading">Everything on<br />the shelves today</h2>
      <div className="mt-8 flex flex-wrap justify-center gap-2" role="group" aria-label="Filter by occasion">
        {TABS.map((name) => (
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => choose(name)} className="pill capitalize">
            {name}
          </button>
        ))}
      </div>
      <div className="mt-10 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4">
        {visible.map((product) => (
          <ProductCard key={product.id} product={product} onPick={onPick} />
        ))}
      </div>
      {visible.length < pieces.length && (
        <div className="mt-10 flex items-center gap-5">
          <span className="h-px flex-1 bg-line" />
          <button type="button" onClick={() => setShowAll(true)} className="link min-h-11 text-sm font-medium">View all {pieces.length}</button>
        </div>
      )}
    </section>
  );
}
