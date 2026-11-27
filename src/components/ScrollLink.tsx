"use client";

import type { AnchorHTMLAttributes } from "react";

// Slow enough that the sections in between are actually seen on the way.
const MS_PER_PX = 0.7;
const MIN_MS = 700;
const MAX_MS = 1600;

const INTERRUPT_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"] as const;

let activeFrame: number | null = null;
let stopActive: (() => void) | null = null;

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function scrollToElement(target: HTMLElement, hash: string) {
  stopActive?.();

  const start = window.scrollY;
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  // Clamp: a section near the page bottom cannot reach the top of the
  // viewport, and easing toward an unreachable point stalls at the end.
  const end = Math.min(target.getBoundingClientRect().top + start, maxScroll);
  const distance = end - start;

  const finish = () => {
    stopActive?.();
    // replaceState keeps Next's router state and avoids stacking history
    // entries on every in-page jump.
    history.replaceState(history.state, "", hash);
  };

  if (Math.abs(distance) < 2) {
    finish();
    return;
  }

  const duration = Math.min(MAX_MS, Math.max(MIN_MS, Math.abs(distance) * MS_PER_PX));
  const startedAt = performance.now();

  // The moment the visitor scrolls on their own, hand control back.
  const interrupt = () => stopActive?.();

  stopActive = () => {
    if (activeFrame !== null) cancelAnimationFrame(activeFrame);
    activeFrame = null;
    INTERRUPT_EVENTS.forEach((e) => window.removeEventListener(e, interrupt));
    stopActive = null;
  };
  INTERRUPT_EVENTS.forEach((e) => window.addEventListener(e, interrupt, { passive: true }));

  const step = (now: number) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    window.scrollTo(0, start + distance * easeInOutCubic(progress));
    if (progress < 1) {
      activeFrame = requestAnimationFrame(step);
    } else {
      finish();
    }
  };
  activeFrame = requestAnimationFrame(step);
}

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: `#${string}` };

/** In-page anchor that scrolls through the content instead of jumping over it. */
export default function ScrollLink({ href, onClick, ...rest }: Props) {
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        // Modified clicks (new tab, etc.) keep their native meaning.
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

        const target = document.getElementById(href.slice(1));
        if (!target) return;

        // Visitors who asked their OS for less motion get the native jump.
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        e.preventDefault();
        scrollToElement(target, href);
      }}
    />
  );
}
