export type GarmentKind = "saree" | "lehenga" | "kurta" | "suit" | "sherwani" | "dupatta";
export type Occasion = "wedding" | "festival" | "office" | "daily" | "party" | "puja";

export interface Product {
  id: string; // short slug, e.g. "banarasi-rani"
  name: string;
  kind: GarmentKind;
  for: "women" | "men";
  price: number; // INR
  occasions: Occasion[];
  fabric: string;
  colorName: string;
  base: string; // hex, garment body colour
  accent: string; // hex, border / zari colour
  motif: "buti" | "paisley" | "stripe" | "check" | "floral" | "plain";
  tags: string[]; // taste words: "bright", "subtle", "traditional", "modern", "light", "heavy"
  blurb: string; // one line, shopkeeper style
}

export type Mood = "idle" | "greeting" | "listening" | "thinking" | "talking" | "showing";

/** Mouth shape sampled every animation frame. Both values are 0..1. */
export interface MouthShape {
  open: number;
  wide: number; // 0 = rounded "oo", 1 = spread "ee"
}

export interface Speaker {
  /** Must be called from a user gesture once, to unlock audio. */
  unlock(): Promise<void>;
  /** Queue one sentence. Sentences play in order with minimal gap. */
  enqueue(text: string): void;
  /** Stop playback immediately and clear the queue (barge-in). */
  stop(): void;
  getMouth(): MouthShape;
  readonly speaking: boolean;
}

export type VoiceState = "ready" | "warming" | "unavailable";

export interface SpeakerEvents {
  /** First audible sample of a turn. Used for latency measurement. */
  onStart?: () => void;
  /** Queue drained and playback finished, also when no sentence could be spoken. */
  onIdle?: () => void;
  onVoice?: (state: VoiceState) => void;
}

export interface Listener {
  start(): Promise<void>;
  /** Releases the microphone; the model stays loaded. */
  stop(): void;
  dispose(): void;
}

export interface ListenerEvents {
  onPartial?: (text: string) => void;
  /** End of user turn. speechEndedAt is a performance.now() timestamp. */
  onFinal?: (text: string, speechEndedAt: number) => void;
  /** The recogniser died after it had started. */
  onLost?: () => void;
}

export interface AvatarProps {
  mood: Mood;
  getMouth: () => MouthShape;
}

export interface ShelfProps {
  products: Product[]; // products Meera is currently showing (0-4)
  focusId: string | null; // the one she is talking about right now
  onPick: (id: string) => void;
}
