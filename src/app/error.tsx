"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center text-center px-6">
      <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-6">
        Something broke
      </p>

      <h1 className="text-4xl md:text-5xl font-bold text-zinc-100 mb-4">
        This page failed to load
      </h1>

      <p className="text-zinc-400 max-w-md mb-10 leading-relaxed">
        An unexpected error stopped the page from rendering. Try again, or head back to the hub.
      </p>

      <div className="flex flex-col sm:flex-row items-center gap-3">
        <button
          onClick={reset}
          className="inline-flex items-center gap-2 bg-accent text-zinc-950 font-semibold px-6 py-3 rounded-lg hover:bg-accent/90 transition-colors text-sm"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-100 border border-zinc-700 hover:border-zinc-500 px-6 py-3 rounded-lg transition-colors text-sm"
        >
          Back to the hub
        </Link>
      </div>

      {error.digest && (
        <p className="mt-10 font-mono text-xs text-zinc-600">digest: {error.digest}</p>
      )}
    </main>
  );
}
