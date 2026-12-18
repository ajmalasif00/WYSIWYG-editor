"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { prefersReducedMotion } from "@/motion";

/* Environment the AI beams react to: tab visibility, reduced motion and the theme class. */

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
/** False while the tab is hidden, so beams pause (DESIGN.md "Motion"). */
export const useTabVisible = () =>
  useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );

const subscribeMotion = (cb: () => void) => {
  const mq = matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
export const useReducedMotion = () =>
  useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false);

const subscribeTheme = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
};
/** Follows the `.dark` class the host (or the dev toggle) puts on <html>. */
export const useDarkTheme = () =>
  useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );

/**
 * True from the first key pressed in `el` until `restMs` after the last one, so decoration can
 * stay off the typing path (CLAUDE.md hard rule 6). It changes state twice per burst of typing,
 * not on every key.
 */
export function useTyping(el: HTMLElement | null, restMs = 1200) {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = false;
    const onKey = () => {
      if (!on) {
        on = true;
        setTyping(true);
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        on = false;
        setTyping(false);
      }, restMs);
    };
    el.addEventListener("keydown", onKey);
    el.addEventListener("beforeinput", onKey);
    return () => {
      el.removeEventListener("keydown", onKey);
      el.removeEventListener("beforeinput", onKey);
      clearTimeout(timer);
    };
  }, [el, restMs]);
  return typing;
}
