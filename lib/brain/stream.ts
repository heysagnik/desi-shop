// Splits Meera's token stream into spoken sentences and screen commands.

export interface StreamHandlers {
  onSentence: (sentence: string) => void;
  onShow: (ids: string[]) => void;
  onFocus: (id: string) => void;
  onCheckout: (ids: string[]) => void;
}

const TAG = /\[\[\s*(show|focus|checkout)\s*:\s*([^\]]*)\]\]/i;

export function createReplyParser({ onSentence, onShow, onFocus, onCheckout }: StreamHandlers) {
  let raw = "";
  let speech = "";
  let spoken = 0;

  const emit = (text: string) => {
    const clean = text.replace(/[*_#`]/g, "").replace(/\s+/g, " ").trim();
    if (!/[a-z0-9]/i.test(clean)) return;
    spoken++;
    onSentence(clean);
  };

  const flushSentences = () => {
    for (;;) {
      let m = speech.match(/^[\s\S]*?[.!?](?=\s)/);
      // Speak the first clause early to cut time-to-first-audio.
      if (!m && spoken === 0 && speech.length > 45) m = speech.match(/^[\s\S]{20,}?[,;:](?=\s)/);
      if (!m) return;
      speech = speech.slice(m[0].length);
      emit(m[0]);
    }
  };

  const consumeTags = () => {
    for (let m = raw.match(TAG); m; m = raw.match(TAG)) {
      speech += raw.slice(0, m.index);
      raw = raw.slice(m.index! + m[0].length);
      const ids = m[2].split(",").map((s) => s.trim()).filter(Boolean);
      const command = m[1].toLowerCase();
      if (command === "show") onShow(ids);
      else if (command === "checkout") onCheckout(ids);
      else if (ids[0]) onFocus(ids[0]);
    }
    // Hold back a possibly unfinished tag.
    const open = raw.indexOf("[");
    speech += open === -1 ? raw : raw.slice(0, open);
    raw = open === -1 ? "" : raw.slice(open);
    flushSentences();
  };

  return {
    push(chunk: string) {
      raw += chunk;
      consumeTags();
    },
    end() {
      consumeTags();
      emit(speech);
      raw = speech = "";
    },
  };
}

export const stripTags = (text: string) => text.replace(/\[\[[^\]]*(\]\]|$)/g, "").replace(/\s+/g, " ").trim();
