import Link from "next/link";
import { ArrowUpRight } from "@/components/icons";
import ScrollLink from "./ScrollLink";
import { owner } from "@/config/site";

export default function Navbar() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-zinc-800/60 bg-zinc-950/80 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 flex items-center justify-between h-14">
        <Link href="/" className="font-mono text-sm font-semibold tracking-wider">
          <span className="text-accent">portfolio</span>
          <span className="text-zinc-100">.hub</span>
        </Link>

        <nav className="flex items-center gap-4 sm:gap-6 text-sm text-zinc-400">
          <ScrollLink href="#about" className="hover:text-zinc-100 transition-colors">
            About
          </ScrollLink>
          <ScrollLink href="#projects" className="hover:text-zinc-100 transition-colors">
            Projects
          </ScrollLink>
          {owner.githubUrl && (
            <a
              href={owner.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 hover:text-zinc-100 transition-colors"
            >
              GitHub
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600" />
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
