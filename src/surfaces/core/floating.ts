import {
  autoUpdate,
  computePosition,
  flip,
  hide,
  offset,
  shift,
  type Placement,
  type VirtualElement,
} from "@floating-ui/dom";
import { useLayoutEffect, type RefObject } from "react";

/**
 * Keep a fixed-position element next to a (virtual) reference: flips near edges, shifts
 * inside the viewport, follows scroll and resize. Positioning writes `translate`, it is not
 * an animation; the bar's own entrance animates opacity and transform.
 */
export function useFloating(
  open: boolean,
  floating: RefObject<HTMLElement | null>,
  getReference: () => VirtualElement | Element | null,
  placement: Placement = "top",
  deps: unknown[] = [],
) {
  useLayoutEffect(() => {
    const el = floating.current;
    const ref = getReference();
    if (!open || !el || !ref) return;
    const update = () =>
      computePosition(ref, el, {
        placement,
        strategy: "fixed",
        middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 }), hide()],
      }).then(({ x, y, placement: actual, middlewareData }) => {
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        el.dataset.side = actual.split("-")[0];
        el.style.visibility = middlewareData.hide?.referenceHidden ? "hidden" : "visible";
      });
    return autoUpdate(ref, el, update, { animationFrame: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, placement, ...deps]);
}
