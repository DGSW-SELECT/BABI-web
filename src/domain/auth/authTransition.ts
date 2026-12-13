import { flushSync } from "react-dom";

let activeTransition: ReturnType<Document["startViewTransition"]> | undefined;

export function transitionAuthPage(update: () => void, direction: "forward" | "back" = "forward") {
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }

  activeTransition?.skipTransition();
  const root = document.documentElement;
  root.dataset.authTransition = direction;
  const transition = document.startViewTransition(() => flushSync(update));
  activeTransition = transition;

  void transition.finished.finally(() => {
    if (activeTransition !== transition) return;
    delete root.dataset.authTransition;
    activeTransition = undefined;
  }).catch(() => undefined);
}
