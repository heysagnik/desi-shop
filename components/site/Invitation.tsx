import { Ornament } from "@/components/icons";

interface InvitationProps {
  open: boolean;
  onTalk: () => void;
}

/** The maroon closing block, with Meera's own words. */
export default function Invitation({ open, onTalk }: InvitationProps) {
  return (
    <section className="scalloped mt-24 bg-maroon px-gutter pt-12 pb-20 text-ivory sm:pb-24">
      <div className="notched mx-auto flex max-w-4xl flex-col items-center gap-8 bg-ivory px-6 py-16 text-center text-maroon sm:px-16 sm:py-20">
        <Ornament />
        <blockquote className="font-display text-[1.75rem] leading-[1.25] text-balance italic sm:text-[2.5rem]">
          Tell me the day, the budget and the colour you love. I will open the right bundle.
        </blockquote>
        <p className="text-sm text-ink-soft">Meera, at the counter</p>
        <button type="button" onClick={onTalk} className="button button-solid">{open ? "Back to Meera" : "Talk to Meera"}</button>
      </div>
    </section>
  );
}
