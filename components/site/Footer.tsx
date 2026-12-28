export default function Footer() {
  return (
    <footer className="-mt-px bg-maroon px-gutter pb-10 text-[0.8125rem] text-ivory/80">
      <div className="mx-auto flex max-w-page flex-col gap-3 border-t border-ivory/20 pt-6 sm:flex-row sm:items-baseline sm:justify-between">
        <p className="font-display text-lg font-medium text-ivory">Meera Vastra Bhandar</p>
        <p>A voice shopping demo. The shop, its pieces and its prices are made up.</p>
        <p>
          Avatar built from{" "}
          <a href="https://github.com/microsoft/Microsoft-Rocketbox" className="inline-block leading-11 underline underline-offset-4">Microsoft Rocketbox</a>
        </p>
      </div>
    </footer>
  );
}
