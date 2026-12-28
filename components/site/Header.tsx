interface HeaderProps {
  open: boolean;
  onTalk: () => void;
}

export default function Header({ open, onTalk }: HeaderProps) {
  return (
    <header>
      <p className="bg-maroon px-4 py-1.5 text-center text-[0.8125rem] text-ivory">Tell Meera the occasion and the budget. She does the rest.</p>
      <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-6 px-gutter">
        <a href="#meera" className="font-display text-[1.375rem] leading-11 font-medium whitespace-nowrap text-maroon">Meera Vastra Bhandar</a>
        <nav className="flex items-center gap-7 text-sm" aria-label="Shop">
          <a href="#garments" className="link hidden leading-11 md:block">Garments</a>
          <a href="#pieces" className="link hidden leading-11 md:block">All pieces</a>
          <button type="button" onClick={onTalk} className="button button-outline hidden sm:inline-flex">
            {open ? "Back to Meera" : "Talk to Meera"}
          </button>
        </nav>
      </div>
    </header>
  );
}
