"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import type { AvatarProps, Mood } from "@/lib/types";

const MeeraAvatar = dynamic(() => import("@/components/avatar/MeeraAvatar"), { ssr: false });

const DOING: Record<Mood, string> = {
  idle: "",
  greeting: "Namaste",
  listening: "Listening",
  thinking: "Thinking",
  talking: "Speaking",
  showing: "Showing you",
};

function Unavailable() {
  return (
    <p className="absolute inset-x-6 bottom-1/3 text-center text-sm">
      This browser cannot draw Meera, but you can still talk to her.
    </p>
  );
}

/** Meera in her shop, with a calm loading state until she is ready. */
export default function Scene({ mood, getMouth }: AvatarProps) {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  return (
    <div className="scene">
      <div className="scene-avatar" data-ready={ready}>
        <MeeraAvatar mood={mood} getMouth={getMouth} onReady={onReady} fallback={<Unavailable />} />
      </div>
      {!ready && (
        <div className="scene-loading" role="status">
          <p className="font-display text-xl italic">Meera is coming to the counter</p>
          <span className="loading-thread" />
        </div>
      )}
      {DOING[mood] && <p className="scene-mood" data-mood={mood} aria-live="polite">{DOING[mood]}</p>}
    </div>
  );
}
