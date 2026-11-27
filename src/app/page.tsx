import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import About from "@/components/About";
import ProjectsGrid from "@/components/ProjectsGrid";

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <About />
        <ProjectsGrid />
      </main>
      <footer className="border-t border-zinc-800/50 py-8 px-6 text-center text-zinc-600 font-mono text-xs">
        <p>Built with Next.js · Hosted on Hetzner VPS</p>
      </footer>
    </>
  );
}
