import { useCallback, useState } from "react";
import { CATALOG } from "@/data/catalog";
import type { Product } from "@/lib/types";

const SHELF_SIZE = 4;
const findProduct = (id: string) => CATALOG.find((p) => p.id === id);

export function useShelf() {
  const [products, setProducts] = useState<Product[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);

  /** Returns false when none of the ids are in stock. */
  const show = useCallback((ids: string[]) => {
    const found = ids.map(findProduct).filter((p) => p !== undefined);
    if (!found.length) return false;
    setProducts(found.slice(0, SHELF_SIZE));
    setFocusId(found[0].id);
    return true;
  }, []);

  const focus = useCallback((id: string) => {
    const item = findProduct(id);
    if (!item) return undefined;
    setProducts((list) => (list.some((p) => p.id === id) ? list : [item, ...list].slice(0, SHELF_SIZE)));
    setFocusId(id);
    return item;
  }, []);

  return { products, focusId, show, focus };
}
