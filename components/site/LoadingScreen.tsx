/** Covers the page until Meera can hear. */
export default function LoadingScreen() {
  return (
    <div className="loading-screen" role="status">
      <p className="font-display text-3xl italic">Meera is opening the shop</p>
      <span className="loading-thread" />
      <p className="text-[0.8125rem] text-ink-soft">Loading speech recognition, about 35 MB on your first visit.</p>
    </div>
  );
}
