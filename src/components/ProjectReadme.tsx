import MediaGallery from "./MediaGallery";
import ResaleNotice from "./ResaleNotice";
import { InDevelopmentBadge } from "./ProjectCard";
import type { Project } from "@/data/projects";
import { ArrowUpRight } from "@/components/icons";

export default function ProjectReadme({ project }: { project: Project }) {
  const { media, highlights, useCases, restrictions, productionUrl, githubUrl, sourcePrivate } =
    project;

  return (
    <article className="max-w-6xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-14">
      {/* Overview */}
      <section>
        <Kicker>Read me</Kicker>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
          <h2 className="text-3xl font-bold text-zinc-100">{project.name}</h2>
          {project.status === "in-development" && <InDevelopmentBadge />}
        </div>
        <p className="text-zinc-400 leading-relaxed max-w-3xl">{project.description}</p>
      </section>

      {media && media.length > 0 && (
        <section>
          <Kicker>Screenshots</Kicker>
          <MediaGallery media={media} />
        </section>
      )}

      {highlights && highlights.length > 0 && (
        <section>
          <Kicker>What it does</Kicker>
          <ul className="flex flex-col gap-3 max-w-3xl">
            {highlights.map((item) => (
              <li key={item} className="flex gap-3 text-zinc-300 text-sm leading-relaxed">
                <span className="text-accent shrink-0 mt-0.5">▸</span>
                {item}
              </li>
            ))}
          </ul>
        </section>
      )}

      {useCases && useCases.length > 0 && (
        <section>
          <Kicker>Use cases</Kicker>
          <div className="grid sm:grid-cols-2 gap-3 max-w-4xl">
            {useCases.map((item) => (
              <div
                key={item}
                className="text-zinc-300 text-sm leading-relaxed bg-zinc-900 border border-zinc-800 rounded-lg p-4"
              >
                {item}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Stack */}
      <section>
        <Kicker>Technologies</Kicker>
        <div className="flex flex-wrap gap-2">
          {project.stack.map((tech) => (
            <span
              key={tech}
              className="text-sm text-zinc-300 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg hover:border-accent/40 transition-colors"
            >
              {tech}
            </span>
          ))}
        </div>
      </section>

      {restrictions && restrictions.length > 0 && (
        <section>
          <Kicker>Restrictions</Kicker>
          {/* Amber, not accent green: these are caveats, not features. */}
          <ul className="flex flex-col gap-3 max-w-3xl border-l-2 border-amber-500/40 pl-5">
            {restrictions.map((item) => (
              <li key={item} className="text-zinc-400 text-sm leading-relaxed">
                {item}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Links */}
      <section>
        <Kicker>Links</Kicker>
        <div className="flex flex-wrap gap-3">
          {productionUrl && (
            <a
              href={productionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-accent text-zinc-950 font-semibold px-5 py-2.5 rounded-lg hover:bg-accent/90 transition-colors text-sm"
            >
              Check out in production <ArrowUpRight />
            </a>
          )}

          {githubUrl ? (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-100 border border-zinc-700 hover:border-zinc-500 px-5 py-2.5 rounded-lg transition-colors text-sm"
            >
              Source on GitHub <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600" />
            </a>
          ) : (
            sourcePrivate && (
              <span className="inline-flex items-center gap-2 text-zinc-500 border border-dashed border-zinc-700 px-5 py-2.5 rounded-lg text-sm">
                <LockIcon /> Source is private
              </span>
            )
          )}
        </div>
        <ResaleNotice className="mt-5 max-w-3xl" />
      </section>
    </article>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-5">{children}</p>
  );
}

function LockIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
      />
    </svg>
  );
}
