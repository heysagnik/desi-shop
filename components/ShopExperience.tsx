"use client";

import { useEffect, useRef } from "react";
import Garments from "@/components/catalog/Garments";
import Pieces from "@/components/catalog/Pieces";
import Footer from "@/components/site/Footer";
import Header from "@/components/site/Header";
import LoadingScreen from "@/components/site/LoadingScreen";
import Invitation from "@/components/site/Invitation";
import Stage from "@/components/stage/Stage";
import { useConversation } from "@/hooks/useConversation";

export default function ShopExperience() {
  const conversation = useConversation();
  const { loadingEars, open, enter, pick, askFor } = conversation;
  const stage = useRef<HTMLElement>(null);

  const toStage = () => stage.current?.scrollIntoView({ block: "start" });

  useEffect(() => {
    if (open) toStage();
  }, [open]);

  const talk = () => {
    if (!open) void enter();
    toStage();
  };

  return (
    <>
      {loadingEars && <LoadingScreen />}
      <div data-open={open} className="shop" inert={loadingEars}>
        <Header open={open} onTalk={talk} />
        <main>
          <Stage ref={stage} conversation={conversation} onEnter={() => void enter()} onPick={pick} />
          <Garments onAsk={(text) => { askFor(text); toStage(); }} />
          <Pieces onPick={(id) => { pick(id); toStage(); }} />
          <Invitation open={open} onTalk={talk} />
        </main>
        <Footer />
      </div>
    </>
  );
}
