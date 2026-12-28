const wordsOf = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** True when the mic is most likely hearing Meera's own voice. */
export function isEcho(heard: string, saying: string) {
  const words = wordsOf(heard);
  if (words.length < 2) return true;
  const own = new Set(wordsOf(saying));
  return words.filter((w) => own.has(w)).length / words.length > 0.6;
}
