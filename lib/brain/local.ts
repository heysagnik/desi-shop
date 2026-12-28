// Rule-based Meera, used when no LLM key is set or every provider fails.
import type { Occasion, Product } from "@/lib/types";

const OCCASION_WORDS: [Occasion, RegExp][] = [
  ["wedding", /wedding|shaadi|shadi|marriage|reception|sangeet/],
  ["festival", /festival|diwali|holi|eid|navratri|rakhi|pongal|onam/],
  ["office", /office|work|interview|formal/],
  ["puja", /puja|pooja|temple|mandir/],
  ["party", /party|birthday|date|function/],
  ["daily", /daily|casual|everyday|regular|home/],
];

function parseBudget(text: string): number | null {
  const t = text.toLowerCase().replace(/(\d),(?=\d)/g, "$1");
  const matches = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(k\b|thousand|hazaar|hazar)?/g)];
  const values = matches.map((m) => Number(m[1]) * (m[2] ? 1000 : 1)).filter((n) => n >= 200);
  return values.length ? values[values.length - 1] : null;
}

export function localReply(userTurns: string[], catalog: Product[]): string {
  const said = userTurns.join(" . ").toLowerCase();
  // Latest mention wins, so the customer can change their mind.
  const newestFirst = [...userTurns].reverse().map((s) => s.toLowerCase());
  const latest = <T,>(read: (s: string) => T | null | undefined) => {
    for (const turn of newestFirst) {
      const value = read(turn);
      if (value != null) return value;
    }
    return null;
  };
  const occasion = latest((s) => OCCASION_WORDS.find(([, re]) => re.test(s))?.[0]);
  const budget = latest(parseBudget);
  const gender = latest((s) =>
    /\b(men|man|groom|husband|father|papa|brother|bhai|him|sherwani)\b/.test(s) ? "men"
      : /\b(women|woman|wife|mother|mummy|sister|didi|her|saree|sari|lehenga)\b/.test(s) ? "women" : null);

  if (!occasion) return "Welcome! What's the occasion?";
  if (!budget) return `Lovely. What budget should I keep in mind?`;

  const taste = (p: Product) =>
    [...p.tags, ...p.colorName.toLowerCase().split(" "), p.kind, p.fabric.toLowerCase()].filter((w) => said.includes(w)).length;
  const pool = catalog.filter((p) => !gender || p.for === gender);
  const within = pool.filter((p) => p.price <= budget);
  const picks = (within.length ? within : [...pool].sort((a, b) => a.price - b.price))
    .map((p) => ({ p, score: taste(p) * 3 + (p.occasions.includes(occasion) ? 5 : 0) + p.price / budget }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.p);
  const best = picks[0];
  const opener = within.length ? "I have just the thing." : "That's a little tight, but these are closest.";
  return `${opener} [[show:${picks.map((p) => p.id).join(",")}]] [[focus:${best.id}]] This ${best.name} is ${best.price.toLocaleString("en-IN")} rupees. Like it?`;
}
