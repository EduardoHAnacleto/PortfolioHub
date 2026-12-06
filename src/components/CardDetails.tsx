"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CardDetails } from "@/data/projects";

/** A pointer only crossing the grid opens nothing. */
const OPEN_DELAY_MS = 200;
/** Time to cross from the card to its panel without it closing. */
const CLOSE_DELAY_MS = 150;
/** Between the card and the panel. */
const GAP_PX = 8;
/** The panel keeps this far from the window's edges. */
const MARGIN_PX = 12;
/** The panel's width, when the window has room for it (36rem). */
const PANEL_WIDTH_PX = 576;
/** Narrower than this beside the card, the panel gets too tall to be worth it. */
const MIN_SIDE_WIDTH_PX = 420;

type Placement = { top: number; left: number; width: number; overCard: boolean };

/**
 * The floating panel is for a mouse: the same query as the `hoverable` variant
 * in tailwind.config.ts. A tap can arrive as a mouse event too (emulators, some
 * hybrids); on a touch screen it must still open the panel in place, not float.
 */
const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/**
 * A project card with its dropdown: the whole stack, layer by layer, and what
 * is worth knowing about how the project is built and where it runs.
 *
 * With a mouse the panel opens on hover (or keyboard focus), wider than the
 * card so it stays short, and always inside the window: the page can't be
 * scrolled to it without the pointer leaving the card. It drops down from the
 * card when there's room, else opens above it, else beside it (see place()).
 * The pointer may move onto it, and Escape closes it (WCAG 1.4.13). A touch
 * screen has no hover: there a button under the card opens it in place.
 *
 * The card's link should point at the panel with aria-describedby={id}, so a
 * screen reader hears it either way.
 */
export default function CardWithDetails({
  id,
  name,
  details,
  children,
}: {
  id: string;
  /** The project's name, heading the panel: beside the card, it says whose it is. */
  name: string;
  details?: CardDetails;
  /** The card itself: one link, filling the height it is given. */
  children: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  /** Mouse and keyboard: the floating panel. */
  const [shown, setShown] = useState(false);
  /** Touch: the panel in place, under its button. */
  const [expanded, setExpanded] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);

  const showAfter = (show: boolean, delay: number) => {
    if (show && !canHover()) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(show), delay);
  };

  const place = useCallback(() => {
    const root = rootRef.current;
    const panel = panelRef.current;
    if (!root || !panel) return;

    const card = root.getBoundingClientRect();
    const windowWidth = document.documentElement.clientWidth;
    const windowHeight = window.innerHeight;
    // The fixed header covers the top of the window: the panel starts below it.
    const windowTop = (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0) + MARGIN_PX;
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
    // The panel's height depends on its width: set one, read the other.
    const heightAt = (width: number) => {
      panel.style.width = `${width}px`;
      return panel.offsetHeight;
    };

    // 1. A dropdown: below the card, or above it when there's no room below,
    //    centred on it and kept inside the window.
    const fullWidth = Math.min(PANEL_WIDTH_PX, windowWidth - 2 * MARGIN_PX);
    const centred = clamp(
      card.left + card.width / 2 - fullWidth / 2,
      MARGIN_PX,
      windowWidth - MARGIN_PX - fullWidth,
    );
    let height = heightAt(fullWidth);
    if (card.bottom + GAP_PX + height <= windowHeight - MARGIN_PX) {
      return setPlacement({ top: card.bottom + GAP_PX, left: centred, width: fullWidth, overCard: false });
    }
    if (card.top - GAP_PX - height >= windowTop) {
      return setPlacement({ top: card.top - GAP_PX - height, left: centred, width: fullWidth, overCard: false });
    }

    // 2. Beside the card, over its neighbour: right if there's room, else left.
    //    With the card in the middle of the window, as it usually is, this is it.
    const roomRight = windowWidth - MARGIN_PX - (card.right + GAP_PX);
    const roomLeft = card.left - GAP_PX - MARGIN_PX;
    const toRight = roomRight >= MIN_SIDE_WIDTH_PX;
    const sideWidth = Math.min(PANEL_WIDTH_PX, toRight ? roomRight : roomLeft);
    if (sideWidth >= MIN_SIDE_WIDTH_PX) {
      height = heightAt(sideWidth);
      if (height <= windowHeight - MARGIN_PX - windowTop) {
        return setPlacement({
          top: clamp(card.top, windowTop, windowHeight - MARGIN_PX - height),
          left: toRight ? card.right + GAP_PX : card.left - GAP_PX - sideWidth,
          width: sideWidth,
          overCard: false,
        });
      }
    }

    // 3. A narrow, short window: over the card itself, as low as it fits.
    height = heightAt(fullWidth);
    setPlacement({
      top: Math.max(windowTop, windowHeight - MARGIN_PX - height),
      left: centred,
      width: fullWidth,
      overCard: true,
    });
  }, []);

  // Placed before it paints, then kept in place while the page scrolls.
  useLayoutEffect(() => {
    if (shown) place();
  }, [shown, place]);

  useEffect(() => {
    if (!shown) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShown(false);
    };
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    document.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      document.removeEventListener("keydown", close);
    };
  }, [shown, place]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!details) return <div className="flex flex-col">{children}</div>;

  const floating = shown && placement !== null;

  return (
    <div
      ref={rootRef}
      className="flex flex-col"
      onPointerEnter={(event) => event.pointerType === "mouse" && showAfter(true, OPEN_DELAY_MS)}
      onPointerLeave={(event) => event.pointerType === "mouse" && showAfter(false, CLOSE_DELAY_MS)}
      // Keyboard focus only: a click also focuses the link, and the panel would
      // stay open after the pointer had gone.
      onFocus={(event) => event.target.matches(":focus-visible") && showAfter(true, 0)}
      onBlur={() => showAfter(false, 0)}
    >
      {children}

      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((wasExpanded) => !wasExpanded)}
        className="hoverable:hidden mt-2 flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-4 py-2.5 font-mono text-xs text-zinc-400 transition-colors active:text-zinc-200"
      >
        Stack &amp; details
        <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>

      <div
        ref={panelRef}
        id={id}
        data-card-details
        style={
          placement ? { top: placement.top, left: placement.left, width: placement.width } : undefined
        }
        className={[
          // Touch: in the flow, under its button, while open.
          expanded ? "mt-2" : "hidden",
          // Mouse: floating over the page, placed by place().
          "hoverable:block hoverable:fixed hoverable:z-40 hoverable:w-[min(36rem,calc(100vw-1.5rem))]",
          "hoverable:transition-[opacity,transform,visibility] hoverable:duration-150",
          floating
            ? "hoverable:visible hoverable:opacity-100 hoverable:translate-y-0"
            : "hoverable:invisible hoverable:opacity-0 hoverable:translate-y-1 hoverable:pointer-events-none",
          // Over the card, the pointer goes through to it: the card stays one click away.
          placement?.overCard ? "hoverable:pointer-events-none" : "",
        ].join(" ")}
      >
        <div className="rounded-xl border border-zinc-700 bg-zinc-950 p-4 shadow-2xl shadow-black/60">
          <p className="mb-3 font-mono text-[10px] uppercase tracking-widest text-accent">
            {name} · Stack &amp; details
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
            {details.layers.map(({ layer, items }) => (
              <div key={layer} className="contents">
                <dt className="pt-1 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  {layer}
                </dt>
                <dd className="flex flex-wrap gap-1">
                  {items.map((item) => (
                    <span
                      key={item}
                      className="rounded border border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 text-zinc-300"
                    >
                      {item}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>

          <ul className="mt-4 space-y-1.5 border-t border-zinc-800 pt-3 text-xs leading-relaxed text-zinc-400">
            {details.points.map((point) => (
              <li key={point} className="flex gap-2">
                <span className="text-accent" aria-hidden="true">
                  ›
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function ChevronDown({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      className={className}
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
    </svg>
  );
}
