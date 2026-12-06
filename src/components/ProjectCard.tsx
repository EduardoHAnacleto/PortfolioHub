import Image from "next/image";
import Link from "next/link";
import type { Project } from "@/data/projects";
import CardWithDetails from "./CardDetails";

export default function ProjectCard({ project }: { project: Project }) {
  // Explicit thumbnail wins; otherwise borrow the first still from the gallery.
  const preview =
    project.thumbnail ?? project.media?.find((m) => m.type === "image" || m.type === "gif")?.src;

  const detailsId = `project-details-${project.slug}`;

  return (
    <CardWithDetails id={detailsId} name={project.name} details={project.details}>
      <Link
        href={`/projects/${project.slug}`}
        aria-describedby={project.details ? detailsId : undefined}
        className="group flex flex-1 flex-col bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden hover:border-accent/40 transition-all duration-300 hover:shadow-xl hover:shadow-accent/5"
      >
        <div className="aspect-video bg-zinc-800 relative overflow-hidden">
          {preview ? (
            <Image
              src={preview}
              alt={`${project.name} preview`}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <EmptyPreview />
          )}
          {project.status === "in-development" && (
            <InDevelopmentBadge className="absolute top-3 left-3 bg-zinc-950/85 backdrop-blur-sm" />
          )}
          <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>

        <div className="p-5 flex flex-col flex-1">
          <h3 className="text-zinc-100 font-semibold text-lg mb-2 group-hover:text-accent transition-colors">
            {project.name}
          </h3>

          <p className="text-zinc-400 text-sm leading-relaxed mb-5 flex-1">
            {project.shortDescription}
          </p>

          <div className="flex flex-wrap gap-1.5 mb-5">
            {project.stack.slice(0, 4).map((tech) => (
              <span
                key={tech}
                className="text-xs text-zinc-400 bg-zinc-800 border border-zinc-700 px-2 py-0.5 rounded"
              >
                {tech}
              </span>
            ))}
            {project.stack.length > 4 && (
              <span className="text-xs text-zinc-600 py-0.5 px-1">
                +{project.stack.length - 4} more
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-accent text-sm font-medium font-mono">
            View project
            <span className="group-hover:translate-x-1 transition-transform inline-block">→</span>
          </div>
        </div>
      </Link>
    </CardWithDetails>
  );
}

/**
 * A project still being built. Amber, like the read-me's restrictions: a stage
 * to know about, kept apart from the accent green of what is live.
 */
export function InDevelopmentBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-amber-300 ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
      In development
    </span>
  );
}

/** Deliberate empty state — echoes the hero grid so it reads as design, not a broken image. */
export function EmptyPreview() {
  return (
    <div className="absolute inset-0 bg-gradient-to-br from-zinc-800 to-zinc-900 flex items-center justify-center">
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(#00ff88 1px, transparent 1px), linear-gradient(90deg, #00ff88 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />
      <span className="relative font-mono text-xs text-zinc-500 uppercase tracking-widest">
        No preview yet
      </span>
    </div>
  );
}
