export default function Welcome({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="flex flex-col items-start gap-5">
      <h1 className="font-display text-[2.625rem] leading-[1.04] text-balance sm:text-6xl xl:text-7xl">Shop by simply talking.</h1>
      <p className="max-w-[38ch] text-base leading-relaxed text-ink-soft">
        Meera asks what the day is, listens to your budget and lays out sarees, lehengas and kurtas that fit both.
      </p>
      <button type="button" className="button button-solid" onClick={onEnter}>Enter the shop</button>
      <p className="text-[0.8125rem] text-ink-soft">She will ask for your microphone. Typing works too.</p>
    </div>
  );
}
