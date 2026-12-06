import { owner } from "@/config/site";

/**
 * Every page's footer: the copyright line and nothing else. The year is the
 * build's, as the pages are static; each deploy brings it up to date.
 */
export default function Footer() {
  return (
    <footer className="border-t border-zinc-800/50 py-8 px-6 text-center text-zinc-600 font-mono text-xs">
      <p>
        © {new Date().getFullYear()} {owner.name}. All rights reserved.
      </p>
    </footer>
  );
}
