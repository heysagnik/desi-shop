import type { Ref } from "react";
import type { Conversation as Talk } from "@/hooks/useConversation";
import Conversation from "./Conversation";
import Scene from "./Scene";
import Showing from "./Showing";
import Welcome from "./Welcome";

interface StageProps {
  conversation: Talk;
  onEnter: () => void;
  onPick: (id: string) => void;
  ref: Ref<HTMLElement>;
}

/** The counter: Meera in the middle, the conversation on one side and what she shows on the other. */
export default function Stage({ conversation, onEnter, onPick, ref }: StageProps) {
  const { open, mood, getMouth, shelf } = conversation;
  
  return (
    <section ref={ref} id="meera" className="stage" data-open={open} aria-label="Meera at the counter">
      <Scene mood={mood} getMouth={getMouth} />
      <div className="stage-talk">{open ? <Conversation conversation={conversation} /> : <Welcome onEnter={onEnter} />}</div>
      {open && <Showing products={shelf.products} focusId={shelf.focusId} onPick={onPick} />}
    </section>
  );
}
