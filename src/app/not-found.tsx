import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center text-center px-6">
      <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-6">Error 404</p>

      <h1 className="text-4xl md:text-5xl font-bold text-zinc-100 mb-4">
        This page doesn&apos;t exist
      </h1>

      <p className="text-zinc-400 max-w-md mb-10 leading-relaxed">
        The project you&apos;re looking for may have been renamed or removed from the hub.
      </p>

      <Link
        href="/"
        className="inline-flex items-center gap-2 bg-accent text-zinc-950 font-semibold px-6 py-3 rounded-lg hover:bg-accent/90 transition-colors text-sm"
      >
        <span>←</span> Back to the hub
      </Link>
    </main>
  );
}
