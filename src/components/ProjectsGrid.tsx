import { productionSites, projects } from "@/data/projects";
import ProductionCard from "./ProductionCard";
import ProjectCard from "./ProjectCard";

export default function ProjectsGrid() {
  // A production card with no URL has nowhere to go, so it waits for one.
  const live = productionSites.filter(
    (site): site is (typeof site & { url: string }) => site.url !== undefined,
  );

  return (
    <section id="projects" className="py-24 px-6 border-t border-zinc-800/50">
      <div className="max-w-6xl mx-auto">
        <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-4">Projects</p>
        <h2 className="text-3xl font-bold text-zinc-100 mb-3">
          Pick a project and test it live
        </h2>
        <p className="text-zinc-400 mb-14 max-w-xl">
          Live products come first and open the real site. Then the projects built to show the
          work — each one running here as a demo you can test.
        </p>

        <div className="flex flex-col gap-16">
          {live.length > 0 && (
            <Group
              id="production"
              title="In production"
              count={live.length}
              intro={
                <>
                  <span className="text-zinc-300">Live with real users.</span> These open the real
                  site in a new tab; where one has a demo you can play with, it is under
                  Development &amp; portfolio.
                </>
              }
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
            intro={
              <>
                <span className="text-zinc-300">Built to show the work.</span> Complete projects
                running as self-contained demos, with sample data that resets on its own — open one
                and test it live, no installs required.
              </>
            }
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

function Group({
  id,
  title,
  count,
  intro,
  children,
}: {
  id: string;
  title: string;
  count: number;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={`projects-${id}`} aria-labelledby={`projects-${id}-title`} className="scroll-mt-24">
      <div className="flex items-baseline gap-3 mb-2">
        <h3 id={`projects-${id}-title`} className="text-xl font-semibold text-zinc-100">
          {title}
        </h3>
        <span className="text-zinc-600 font-mono text-xs">{count}</span>
      </div>
      <p className="text-zinc-400 text-sm mb-6 max-w-2xl">{intro}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">{children}</div>
    </section>
  );
}
