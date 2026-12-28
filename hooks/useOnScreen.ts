import { type RefObject, useEffect, useState } from "react";

/** True while the element is on screen in a visible tab. */
export function useOnScreen(target: RefObject<Element | null>) {
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    if (!target.current) return;
    let inView = true;
    const update = () => setOnScreen(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(target.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [target]);

  return onScreen;
}
