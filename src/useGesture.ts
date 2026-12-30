import { useEffect, type RefObject } from "react";
import { mobile } from "./domain";
import { set, close } from "./store";

type Drag = {
  x: number;
  y: number;
  time: number;
  height: number;
  distance: number;
  active?: boolean;
};
// Use native non-passive listeners so scrolling and sheet drags share the surface.
export function useGesture(
  ref: RefObject<HTMLElement | null>,
  mode: "open" | "close" | "dialog",
) {
  useEffect(() => {
    const surface = ref.current!;
    const opening = mode === "open",
      dialog = mode === "dialog";
    const panel = opening ? document.querySelector("aside")! : surface;
    const shade = dialog ? surface : document.getElementById("shade")!;
    const controller = new AbortController(),
      { signal } = controller;
    let drag: Drag | null = null;
    function begin(e: Event, point: Touch | PointerEvent) {
      const target = e.target as HTMLElement;
      if (
        !mobile.matches ||
        panel.classList.contains("closing") ||
        target.closest("input, textarea, select") ||
        (target.closest("#list,#panel")?.scrollTop ?? 0) > 0
      )
        return;
      if (dialog && point.clientY < panel.getBoundingClientRect().top) return;
      drag = {
        x: point.clientX,
        y: point.clientY,
        time: e.timeStamp,
        height: panel.offsetHeight,
        distance: 0,
      };
    }
    function move(e: TouchEvent | PointerEvent, point: Touch | PointerEvent) {
      if (!drag) return;
      const dy = (point.clientY - drag.y) * (opening ? -1 : 1);
      if (!drag.active) {
        if (Math.abs(dy) < 5) return;
        if (dy < 0 || dy < Math.abs(point.clientX - drag.x)) {
          drag = null;
          return;
        }
        drag.active = true;
        panel.classList.add("dragging");
        if (e instanceof PointerEvent) surface.setPointerCapture(e.pointerId);
      }
      if (e.cancelable) e.preventDefault();
      drag.distance = Math.min(drag.height, Math.max(0, dy));
      const offset = opening ? drag.height - drag.distance : drag.distance;
      panel.style.transform = "translateY(" + offset + "px)";
      shade.style.setProperty("--dim", String(1 - offset / drag.height));
    }
    function end(e: Event, cancelled = false) {
      const d = drag;
      drag = null;
      if (!d?.active) return;
      if (e.cancelable) e.preventDefault();
      const commit =
        !cancelled &&
        (d.distance > Math.min(110, d.height * 0.28) ||
          (d.distance > 32 && d.distance / (e.timeStamp - d.time) > 0.45));
      void panel.offsetWidth;
      panel.classList.remove("dragging");
      panel.style.removeProperty("transform");
      shade.style.removeProperty("--dim");
      if (commit) {
        if (dialog) close();
        else set({ sheet: opening });
      }
      if (e instanceof PointerEvent) {
        const block = (event: Event) => event.stopImmediatePropagation();
        window.addEventListener("click", block, {
          capture: true,
          once: true,
          signal,
        });
        setTimeout(() => window.removeEventListener("click", block, true), 100);
      }
    }
    surface.addEventListener(
      "touchstart",
      (e) => (e.touches.length === 1 ? begin(e, e.touches[0]) : end(e, true)),
      { signal, passive: true },
    );
    surface.addEventListener("touchmove", (e) => move(e, e.touches[0]), {
      signal,
      passive: false,
    });
    surface.addEventListener("touchend", (e) => end(e), {
      signal,
      passive: false,
    });
    surface.addEventListener("touchcancel", (e) => end(e, true), { signal });
    surface.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType === "mouse" && e.button === 0) begin(e, e);
      },
      { signal },
    );
    surface.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType === "mouse" && e.buttons === 1) move(e, e);
      },
      { signal },
    );
    surface.addEventListener(
      "pointerup",
      (e) => {
        if (e.pointerType === "mouse") end(e);
      },
      { signal },
    );
    surface.addEventListener(
      "pointercancel",
      (e) => {
        if (e.pointerType === "mouse") end(e, true);
      },
      { signal },
    );
    return () => controller.abort();
  }, [ref, mode]);
}
