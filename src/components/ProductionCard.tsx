import Image from "next/image";
import type { ProductionSite } from "@/data/projects";
import CardWithDetails from "./CardDetails";
import { EmptyPreview } from "./ProjectCard";
import { ArrowUpRight } from "./icons";

/**
 * A live product. The whole card links out to it — there is no project page and
 * no embed, so nobody acts on a real business's data from the hub.
 */
export default function ProductionCard({ site }: { site: ProductionSite & { url: string } }) {
  const host = new URL(site.url).host;
  const detailsId = `production-details-${site.slug}`;

  return (
    <CardWithDetails id={detailsId} name={site.name} details={site.details}>
      <a
        href={site.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-describedby={site.details ? detailsId : undefined}
        className="group flex flex-1 flex-col bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden hover:border-accent/40 transition-all duration-300 hover:shadow-xl hover:shadow-accent/5"
      >
        <div className="aspect-video bg-zinc-800 relative overflow-hidden">
          {site.thumbnail ? (
            <Image
              src={site.thumbnail}
              alt={`${site.name} home page`}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <EmptyPreview />
          )}
          <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-zinc-950/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-accent backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            In production
          </span>
        </div>

        <div className="p-5 flex flex-col flex-1">
          <h3 className="text-zinc-100 font-semibold text-lg mb-2 group-hover:text-accent transition-colors">
            {site.name}
          </h3>

          <p className="text-zinc-400 text-sm leading-relaxed mb-5 flex-1">{site.shortDescription}</p>

          <div className="flex flex-wrap gap-1.5 mb-5">
            {site.stack.slice(0, 4).map((tech) => (
              <span
                key={tech}
                className="text-xs text-zinc-400 bg-zinc-800 border border-zinc-700 px-2 py-0.5 rounded"
              >
                {tech}
              </span>
            ))}
            {site.stack.length > 4 && (
              <span className="text-xs text-zinc-600 py-0.5 px-1">+{site.stack.length - 4} more</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-accent text-sm font-medium font-mono">
            Visit {host}
            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </div>
      </a>
    </CardWithDetails>
  );
}
