import Link from "next/link";
import { ArrowUpRight, EmailIcon, GitHubIcon, LinkedInIcon } from "@/components/icons";
import ScrollLink from "./ScrollLink";
import { owner } from "@/config/site";

export default function Navbar() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-zinc-800/60 bg-zinc-950/80 backdrop-blur-sm">
      {/* The text is in the system's font, so its width depends on the visitor's
          platform: Linux's (as on CI) runs about a fifth wider than Windows'.
          On a phone (below 400px) the margins, the gaps and the name tighten so
          that even that one fits, About included from 360px; gap-2 keeps the
          name off the links at any width. */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 max-[399px]:px-3 flex items-center justify-between gap-2 h-14">
        {/* The owner's name over the site's, as in the hero. Stacked, it fits a
            360 px phone beside the links, where one line would not. */}
        <Link
          href="/"
          aria-label={`${owner.name} Portfolio Hub`}
          className="flex shrink-0 flex-col whitespace-nowrap leading-tight"
        >
          <span className="text-sm max-[399px]:text-[13px] font-semibold text-zinc-100">{owner.name}</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">
            Portfolio Hub
          </span>
        </Link>

        <nav className="flex items-center gap-3 sm:gap-6 max-[399px]:gap-2 text-sm text-zinc-400">
          {/* Below 360px the logo and five links do not fit; About gives way, as its
              section starts right under the hero anyway. */}
          <ScrollLink
            href="#about"
            className="max-[359px]:hidden hover:text-zinc-100 transition-colors"
          >
            About
          </ScrollLink>
          <ScrollLink href="#projects" className="hover:text-zinc-100 transition-colors">
            Projects
          </ScrollLink>
          {owner.githubUrl && (
            <ProfileLink href={owner.githubUrl} label="GitHub" icon={<GitHubIcon />} />
          )}
          {owner.linkedinUrl && (
            <ProfileLink href={owner.linkedinUrl} label="LinkedIn" icon={<LinkedInIcon />} />
          )}
          {owner.email && (
            <ProfileLink
              href={`mailto:${owner.email}`}
              label="Email"
              icon={<EmailIcon />}
              title={owner.email}
            />
          )}
        </nav>
      </div>
    </header>
  );
}

/**
 * A way to reach the owner: a profile elsewhere, in a new tab, or a mailto
 * link, which opens the mail app instead and so gets no new-tab arrow. On a
 * phone only the mark shows, as the names would not fit beside About and
 * Projects; the name stays the link's accessible name at every width.
 */
function ProfileLink({
  href,
  label,
  icon,
  title,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  title?: string;
}) {
  const external = !href.startsWith("mailto:");

  return (
    <a
      href={href}
      title={title}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex items-center gap-1.5 hover:text-zinc-100 transition-colors"
    >
      <span className="sm:hidden">{icon}</span>
      <span className="sr-only sm:not-sr-only">{label}</span>
      {external && <ArrowUpRight className="hidden sm:block w-3.5 h-3.5 text-zinc-600" />}
    </a>
  );
}
