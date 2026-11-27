import ScrollLink from "./ScrollLink";

export default function Hero() {
  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center text-center px-6 pt-14">
      {/* Subtle background grid */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(#00ff88 1px, transparent 1px), linear-gradient(90deg, #00ff88 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      <div className="relative max-w-3xl">
        <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-6">
          Portfolio Hub
        </p>

        <h1 className="text-5xl md:text-7xl font-bold text-zinc-100 leading-tight mb-6">
          All my projects,{" "}
          <span className="text-accent">live</span>{" "}
          and ready to test.
        </h1>

        <p className="text-zinc-400 text-lg md:text-xl max-w-xl mx-auto mb-10 leading-relaxed">
          No setup. No cloning. Pick a project, open it, and interact with it
          — right here.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <ScrollLink
            href="#projects"
            className="inline-flex items-center gap-2 bg-accent text-zinc-950 font-semibold px-6 py-3 rounded-lg hover:bg-accent/90 transition-colors text-sm w-full sm:w-auto justify-center"
          >
            Browse Projects
            <span>↓</span>
          </ScrollLink>
          <ScrollLink
            href="#about"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-100 border border-zinc-700 hover:border-zinc-500 px-6 py-3 rounded-lg transition-colors text-sm w-full sm:w-auto justify-center"
          >
            About me
          </ScrollLink>
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 text-zinc-600">
        <span className="font-mono text-xs">scroll</span>
        <span className="animate-bounce text-sm">↓</span>
      </div>
    </section>
  );
}
