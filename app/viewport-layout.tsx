"use client";

import { useEffect } from "react";

export default function ViewportLayout() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let frame = 0;
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!viewport || viewport.scale !== 1) return;
        root.style.setProperty("--visual-height", viewport.height + "px");
        root.style.setProperty("--visual-top", viewport.offsetTop + "px");
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused.matches("input, textarea, select")) {
          const rect = focused.getBoundingClientRect();
          if (rect.bottom > viewport.offsetTop + viewport.height || rect.top < viewport.offsetTop) {
            focused.scrollIntoView({ block: "nearest" });
          }
        }
      });
    }
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
      root.style.removeProperty("--visual-height");
      root.style.removeProperty("--visual-top");
    };
  }, []);
  return null;
}
