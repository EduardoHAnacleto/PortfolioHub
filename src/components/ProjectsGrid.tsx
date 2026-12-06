import { productionSites, projects } from "@/data/projects";
import ProductionCard from "./ProductionCard";
import ProjectCard from "./ProjectCard";
import ResaleNotice from "./ResaleNotice";

export default function ProjectsGrid() {
  // A production card with no URL has nowhere to go, so it waits for one.
  const live = productionSites.filter(
    (site): site is (typeof site & { url: string }) => site.url !== undefined,
  );
  const hasLive = live.length > 0;

  return (
    <section id="projects" className="py-24 px-6 border-t border-zinc-800/50">
      <div className="max-w-6xl mx-auto">
        <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-4">Projects</p>
        <h2 className="text-3xl font-bold text-zinc-100 mb-3">
          Pick a project and test it live
        </h2>
        <p className="text-zinc-400 mb-8 md:mb-14 max-w-xl">
          Two kinds, side by side. Live products open the real site; the portfolio projects run
          here as demos you can test.
        </p>

        {/* On a phone the groups stack, and the first could pass for all there is: both are named
            up front, with their counts, before either begins. */}
        {hasLive && (
          <nav aria-label="Project groups" className="md:hidden flex flex-wrap gap-2 mb-10">
            <GroupLink href="#projects-production" count={live.length} live>
              In production
            </GroupLink>
            <GroupLink href="#projects-portfolio" count={projects.length}>
              Development &amp; portfolio
            </GroupLink>
          </nav>
        )}

        {/* items-start: each panel as tall as its own cards. Stretched, the shorter list sat on
            a tall empty panel, which read as something missing. */}
        <div
          className={
            hasLive ? "grid gap-6 lg:gap-8 md:grid-cols-2 lg:grid-cols-3 items-start" : undefined
          }
        >
          {hasLive && (
            <Group
              id="production"
              title="In production"
              count={live.length}
              live
              intro={
                <>
                  <span className="text-zinc-300">Live with real users.</span> Each opens the real
                  site in a new tab.
                </>
              }
              grid="grid-cols-1"
            >
              {live.map((site) => (
                <ProductionCard key={site.slug} site={site} />
              ))}
            </Group>
          )}

          <Group
            id="portfolio"
            title="Development & portfolio"
            count={projects.length}
            className={hasLive ? "lg:col-span-2" : undefined}
            intro={
              <>
                <span className="text-zinc-300">Built to show the work.</span> Complete projects
                running as self-contained demos, with sample data that resets on its own. Open one
                and test it live, no installs required.
              </>
            }
            grid={hasLive ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}
            note={<ResaleNotice plural />}
          >
            {projects.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </Group>
        </div>
      </div>
    </section>
  );
}

/**
 * One group of projects, in a panel of its own: the two sit side by side from
 * tablet width, and each must read as a separate list rather than one grid.
 */
function Group({
  id,
  title,
  count,
  intro,
  grid,
  live = false,
  note,
  className,
  children,
}: {
  id: string;
  title: string;
  count: number;
  intro: React.ReactNode;
  /** The cards' own grid columns, which depend on the panel's width. */
  grid: string;
  live?: boolean;
  /** Small print under the cards, about all of them. */
  note?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const panel = live ? "border-accent/20 bg-accent/[0.03]" : "border-zinc-800 bg-zinc-900/40";

  return (
    <section
      id={`projects-${id}`}
      aria-labelledby={`projects-${id}-title`}
      className={`scroll-mt-24 rounded-2xl border p-4 sm:p-6 ${panel} ${className ?? ""}`}
    >
      <div className="flex items-center gap-3 mb-2">
        {live && <span className="h-2 w-2 rounded-full bg-accent shrink-0" aria-hidden="true" />}
        <h3 id={`projects-${id}-title`} className="text-xl font-semibold text-zinc-100">
          {title}
        </h3>
        <span className="text-zinc-500 font-mono text-xs border border-zinc-700 rounded-full px-2 py-0.5">
          {count}
        </span>
      </div>
      <p className="text-zinc-400 text-sm mb-6 max-w-2xl">{intro}</p>
      <div className={`grid gap-6 ${grid}`}>{children}</div>
      {note && <div className="mt-6 border-t border-zinc-800 pt-4">{note}</div>}
    </section>
  );
}

function GroupLink({
  href,
  count,
  live = false,
  children,
}: {
  href: string;
  count: number;
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
        live
          ? "border-accent/30 text-zinc-200 hover:border-accent/60"
          : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
      }`}
    >
      {live && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />}
      {children}
      <span className="font-mono text-xs text-zinc-500">{count}</span>
    </a>
  );
}
