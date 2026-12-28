interface Word {
  text: string;
  end: number; // seconds of audio since the session began
}

export type AsrEvent =
  | { type: "commit" | "replace"; words: Word[] }
  | { type: "partial"; open: Word[]; tail: Word[] }
  | { type: "eou"; p: number };

const spoken = (word: Word) => word.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const join = (words: Word[]) => words.map((w) => w.text).join(" ").trim();

// Allowed movement in a word's end time between revisions.
const DRIFT_S = 0.25;

/** Folds tinyasr events into the current turn. */
export function createTranscript() {
  let committed: Word[] = [];
  let pending: Word[] = [];
  let sentUntil = -Infinity;

  // Last word of a turn that was sent before the model had committed it.
  let unconfirmed = "";

  // The model repeats sent words when it commits or revises them: they must not start another turn.
  // Their timestamps can move a lot on commit, so the last sent word is matched by text too.
  const unsent = (words: Word[]) => {
    const repeated = unconfirmed ? words.findIndex((w) => spoken(w) === unconfirmed) + 1 : 0;
    return words.slice(repeated).filter((w) => w.end > sentUntil + DRIFT_S);
  };
  const endsAt = () => (pending.at(-1) ?? committed.at(-1))?.end ?? 0;

  return {
    /** Returns true when the model judged the turn finished. */
    apply(events: AsrEvent[]) {
      let ended = false;
      for (const event of events) {
        if (event.type === "partial") pending = unsent([...event.open, ...event.tail]);
        else if (event.type === "eou") ended ||= event.p > 0.5;
        else {
          committed = event.type === "commit" ? [...committed, ...unsent(event.words)] : unsent(event.words);
          pending = [];
          unconfirmed = "";
        }
      }
      return ended;
    },
    text: () => join([...committed, ...pending]),
    endsAt,
    clear() {
      const last = pending.at(-1);
      if (last) unconfirmed = spoken(last);
      sentUntil = Math.max(sentUntil, endsAt());
      committed = [];
      pending = [];
    },
  };
}
