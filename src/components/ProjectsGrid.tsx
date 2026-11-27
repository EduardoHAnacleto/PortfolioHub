import { projects } from "@/data/projects";
import ProjectCard from "./ProjectCard";

export default function ProjectsGrid() {
  return (
    <section id="projects" className="py-24 px-6 border-t border-zinc-800/50">
      <div className="max-w-6xl mx-auto">
        <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-4">Projects</p>
        <h2 className="text-3xl font-bold text-zinc-100 mb-3">
          Pick a project and test it live
        </h2>
        <p className="text-zinc-400 mb-12 max-w-xl">
          Each project runs in its own environment on a VPS. Click to open an interactive preview
          — no installs required.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      </div>
    </section>
  );
}
