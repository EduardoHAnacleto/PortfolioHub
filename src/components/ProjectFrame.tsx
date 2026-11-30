"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight } from "@/components/icons";

type FrameState = "checking" | "loading" | "ready" | "failed";

const REACH_TIMEOUT_MS = 8000;
const LOAD_TIMEOUT_MS = 20000;

const STATUS: Record<FrameState, { label: string; dot: string }> = {
  checking: { label: "Connecting", dot: "bg-amber-400 animate-pulse" },
  loading: { label: "Connecting", dot: "bg-amber-400 animate-pulse" },
  ready: { label: "Live", dot: "bg-accent" },
  failed: { label: "Offline", dot: "bg-red-500" },
};

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export default function ProjectFrame({ src, title }: { src: string; title: string }) {
  const [state, setState] = useState<FrameState>("checking");
  const [attempt, setAttempt] = useState(0);

  // Reachability pre-flight: an opaque no-cors GET resolves for any host that
  // answers and rejects when it is down or does not resolve. Without it the
  // frame would silently render the browser's own error page instead.
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REACH_TIMEOUT_MS);

    setState("checking");
    fetch(src, { mode: "no-cors", cache: "no-store", signal: controller.signal })
      .then(() => !cancelled && setState((s) => (s === "checking" ? "loading" : s)))
      .catch(() => !cancelled && setState("failed"))
      .finally(() => clearTimeout(timer));

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [src, attempt]);

  // Host answered but the page never finished rendering.
  useEffect(() => {
    if (state !== "loading") return;
    const timer = setTimeout(() => setState("failed"), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const busy = state === "checking" || state === "loading";
  const status = STATUS[state];

  return (
    <div
      data-testid="demo-window"
      data-state={state}
      className="h-full flex flex-col rounded-xl border border-zinc-800 overflow-hidden bg-zinc-950 shadow-2xl shadow-black/40"
    >
      {/* Window bar. The open link is always here: a frame refused via
          X-Frame-Options loads as a blank box we cannot detect from outside. */}
      <div className="shrink-0 flex items-center gap-3 h-10 px-4 border-b border-zinc-800 bg-zinc-900">
        <span className="flex items-center gap-2 shrink-0">
          <span className={`w-2 h-2 rounded-full ${status.dot}`} />
          <span className="font-mono text-[11px] text-zinc-400">{status.label}</span>
        </span>

        <span className="w-px h-3.5 bg-zinc-700 shrink-0" />

        <span className="font-mono text-xs text-zinc-500 truncate flex-1">{hostOf(src)}</span>

        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 font-mono text-xs text-zinc-400 hover:text-zinc-100 transition-colors shrink-0"
        >
          Open <ArrowUpRight className="w-3 h-3" />
        </a>
      </div>

      <div className="relative flex-1 min-h-0">
        {/* Mounted only after the pre-flight, never in the server HTML: an
            iframe in the static markup starts loading before hydration, and
            a fast page fires `load` before React listens — the frame would
            sit on "Connecting" until the timeout marked it offline. */}
        {(state === "loading" || state === "ready") && (
          <iframe
            key={attempt}
            src={src}
            title={title}
            onLoad={() => setState("ready")}
            onError={() => setState("failed")}
            referrerPolicy="strict-origin-when-cross-origin"
            className={`absolute inset-0 w-full h-full border-0 ${busy ? "invisible" : ""}`}
            allow="fullscreen"
          />
        )}

        {busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
            <div className="w-8 h-8 rounded-full border-2 border-zinc-800 border-t-accent animate-spin" />
            <p className="text-zinc-400 text-sm">Starting {title}…</p>
            <p className="text-zinc-600 font-mono text-xs">first load can take a few seconds</p>
          </div>
        )}

        {state === "failed" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-5 px-6">
            <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase">Demo unavailable</p>

            <div className="max-w-md">
              <h3 className="text-zinc-100 text-xl font-semibold mb-2">
                {title} isn&apos;t responding
              </h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                The project may be offline or still starting up. You can retry or open it directly
                — the read-me below covers what it does either way.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                onClick={retry}
                className="inline-flex items-center gap-2 bg-accent text-zinc-950 font-semibold px-5 py-2.5 rounded-lg hover:bg-accent/90 transition-colors text-sm"
              >
                Try again
              </button>
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 border border-zinc-700 hover:border-zinc-500 px-5 py-2.5 rounded-lg transition-colors text-sm"
              >
                Open in a new tab <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
