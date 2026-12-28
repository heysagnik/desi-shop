import type { ReactNode } from "react";

const icon = (paths: ReactNode) =>
  function Icon({ className = "size-5" }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        {paths}
      </svg>
    );
  };

export const MicIcon = icon(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>);
export const MicOffIcon = icon(<><path d="M9 9v2a3 3 0 0 0 4.6 2.5M15 11V6a3 3 0 0 0-5.7-1.3M5.5 11.5a6.5 6.5 0 0 0 9.9 5.5M18.5 11.5c0 .9-.2 1.7-.5 2.5M12 18v3M4 4l16 16" /></>);
export const SendIcon = icon(<path d="M12 19V5M6 11l6-6 6 6" />);
export const StopIcon = icon(<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />);

/** A small gold flourish for section breaks. */
export function Ornament({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 20" className={`h-4 w-28 text-gold ${className}`} fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M2 10H42M78 10H118" />
      <path d="M60 2C65 6 65 14 60 18C55 14 55 6 60 2Z" fill="currentColor" stroke="none" />
      <path d="M52 10C49 6 46 6 44 10C46 14 49 14 52 10ZM68 10C71 6 74 6 76 10C74 14 71 14 68 10Z" />
    </svg>
  );
}
