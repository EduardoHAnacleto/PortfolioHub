import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { projects } from "@/data/projects";
import ProjectFrame from "@/components/ProjectFrame";
import ProjectReadme from "@/components/ProjectReadme";
import Footer from "@/components/Footer";
import { ArrowUpRight } from "@/components/icons";
import { site } from "@/config/site";

type Props = { params: Promise<{ slug: string }> };

// A static export has no server to render an unknown slug: every page is built
// from generateStaticParams, and any other path is the 404 page.
export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) return {};

  const preview = project.thumbnail ?? project.media?.find((m) => m.type === "image")?.src;

  return {
    title: `${project.name} | ${site.title}`,
    description: project.shortDescription,
    openGraph: {
      title: `${project.name} | ${site.title}`,
      description: project.shortDescription,
      type: "article",
      ...(preview ? { images: [{ url: preview }] } : {}),
    },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();

  return (
    <div className="min-h-screen bg-zinc-950">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
        <Link
          href="/"
          className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition-colors text-sm font-mono shrink-0"
        >
          ← Hub
        </Link>

        <div className="w-px h-4 bg-zinc-700 shrink-0" />

        <h1 className="text-zinc-100 font-semibold text-sm truncate flex-1">{project.name}</h1>

        {/* Stack (desktop only) */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          {project.stack.slice(0, 4).map((tech) => (
            <span
              key={tech}
              className="text-xs text-zinc-400 bg-zinc-800 border border-zinc-700 px-2 py-0.5 rounded"
            >
              {tech}
            </span>
          ))}
          {project.stack.length > 4 && (
            <span className="text-xs text-zinc-600">+{project.stack.length - 4}</span>
          )}
        </div>

        {project.productionUrl && (
          <a
            href={project.productionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center gap-1.5 text-sm text-zinc-950 bg-accent hover:bg-accent/90 font-semibold px-3 py-1.5 rounded-lg transition-colors shrink-0"
          >
            Production <ArrowUpRight />
          </a>
        )}

        {project.githubUrl && (
          <a
            href={project.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-100 border border-zinc-700 hover:border-zinc-500 px-3 py-1.5 rounded-lg transition-colors shrink-0"
          >
            GitHub <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600" />
          </a>
        )}
      </header>

      <main>
        {project.liveUrl && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10">
            <p className="text-accent font-mono text-xs tracking-[0.3em] uppercase mb-5">
              Live demo
            </p>
            <div className="h-[72vh] min-h-[420px]">
              <ProjectFrame src={project.liveUrl} title={project.name} />
            </div>
          </section>
        )}

        <ProjectReadme project={project} />
      </main>
      <Footer />
    </div>
  );
}
