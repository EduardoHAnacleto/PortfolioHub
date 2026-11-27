import { projectLinks } from "@/config/site";

export type ProjectMedia =
  | { type: "image"; src: string; alt: string; width: number; height: number; caption?: string }
  | { type: "gif"; src: string; alt: string; width: number; height: number; caption?: string }
  | { type: "video"; src: string; alt: string; poster?: string; caption?: string };

export interface Project {
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  stack: string[];

  /** Card image. Falls back to the first gallery image, then to a placeholder. */
  thumbnail?: string;

  /** Omit when the source is private — the UI says so instead of linking nowhere. */
  githubUrl?: string;
  sourcePrivate?: boolean;

  /** Demo embedded inside the hub. Omit when there is nothing to embed. */
  liveUrl?: string;
  /** The real deployment, for projects that cannot be embedded or are not public. */
  productionUrl?: string;

  highlights?: string[];
  useCases?: string[];
  /** Known limits of the hosted demo — stated up front rather than discovered. */
  restrictions?: string[];

  media?: ProjectMedia[];
}

export const projects: Project[] = [
  {
    slug: "barbershop",
    name: "BarberShop",
    shortDescription:
      "Full-stack barbershop management system with scheduling, client management, and service catalog.",
    description:
      "A complete barbershop management platform built with Clean Architecture. Includes appointment scheduling, client and barber management, and a service catalog. The backend is a .NET Web API with JWT authentication, Redis caching, and EF Core. The frontend is a Nuxt.js SPA with real-time feedback and a clean UX tailored for barbershop staff.",
    stack: ["Vue.js", "Nuxt.js", ".NET", "C#", "EF Core", "SQL Server", "Redis", "Docker"],
    githubUrl: projectLinks.barbershop.githubUrl,
    liveUrl: projectLinks.barbershop.liveUrl,
    highlights: [
      "Clean Architecture with a clear domain, application and infrastructure split",
      "JWT authentication with role separation between staff and administrators",
      "Appointment scheduling with conflict detection across barbers",
      "Redis caching on the read-heavy service and availability endpoints",
    ],
    useCases: [
      "A single barbershop managing its daily agenda and walk-ins",
      "A small chain coordinating several barbers under one service catalog",
      "A reference implementation of Clean Architecture in .NET",
    ],
    restrictions: [
      "The hosted demo runs on EF Core InMemory — data resets on every redeploy",
      "Redis is replaced by IMemoryCache in the portfolio profile to save VPS memory",
      "Seed data is shared by all visitors; treat anything you create as temporary",
    ],
  },
  {
    slug: "portfoliohub",
    name: "PortfolioHub",
    shortDescription:
      "This hub. A single place where recruiters can read about each project and test it live, with no setup.",
    description:
      "PortfolioHub is the site you are reading right now. It removes the friction between a recruiter and a portfolio: instead of cloning repositories or hunting for scattered deploys, every project gets a page with a written overview, screenshots, and — where a deployment exists — an embedded live instance running on the same VPS. Built as a Next.js App Router application, containerised with Docker, and served behind nginx with Let's Encrypt.",
    stack: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Docker", "Nginx"],
    githubUrl: "https://github.com/EduardoHAnacleto/PortfolioHub",
    thumbnail: "/media/portfoliohub/hero.png",
    highlights: [
      "Static generation for every project page via generateStaticParams",
      "Reachability pre-flight before embedding a demo, so a dead project never shows a browser error page",
      "Multi-stage Docker build on Next.js standalone output — 275MB final image",
      "Dark, keyboard-navigable media gallery supporting screenshots, GIFs and video",
    ],
    useCases: [
      "Sending one link to a recruiter instead of a list of repositories",
      "Letting someone try a project without installing anything",
      "Documenting a project's constraints before they are discovered by accident",
    ],
    restrictions: [
      "The hub does not embed itself — this project has an overview only",
      "Embedded demos must allow framing; a project sending X-Frame-Options: DENY renders blank",
    ],
    media: [
      {
        type: "gif",
        src: "/media/portfoliohub/tour.gif",
        alt: "Animated tour cycling through the PortfolioHub hero, about, projects and project pages",
        width: 800,
        height: 525,
        caption: "A pass through the hub's four main views",
      },
      {
        type: "image",
        src: "/media/portfoliohub/hero.png",
        alt: "PortfolioHub landing hero with the headline and call to action",
        width: 1280,
        height: 840,
        caption: "Landing hero",
      },
      {
        type: "image",
        src: "/media/portfoliohub/about.png",
        alt: "About section showing the developer bio and skill categories",
        width: 1280,
        height: 840,
        caption: "About and skills",
      },
      {
        type: "image",
        src: "/media/portfoliohub/projects.png",
        alt: "Project grid showing three project cards",
        width: 1280,
        height: 840,
        caption: "Project grid",
      },
      {
        type: "image",
        src: "/media/portfoliohub/project-page.png",
        alt: "A project page with the live demo window on top and the read-me below it",
        width: 1280,
        height: 840,
        caption: "Project page: live demo on top, read-me below",
      },
    ],
  },
  {
    slug: "project-two",
    name: "Project Two",
    shortDescription: "Placeholder — replace with your second project description.",
    description:
      "This is a placeholder for a second portfolio project. Replace with the real project name, description, stack, and URLs. It is wired to show the private-source and production-link states.",
    stack: ["React", "Node.js", "PostgreSQL", "Docker"],
    sourcePrivate: true,
    productionUrl: "https://placeholder-project-two.com",
    useCases: ["Placeholder use case — describe who this project is for."],
    restrictions: ["Placeholder restriction — describe what the demo cannot do."],
  },
  {
    slug: "project-three",
    name: "Project Three",
    shortDescription: "Placeholder — replace with your third project description.",
    description:
      "This is a placeholder for a third portfolio project. Replace with the real project name, description, stack, and URLs.",
    stack: ["Next.js", "TypeScript", "Tailwind CSS", "Prisma"],
    githubUrl: "https://github.com/placeholder/project-three",
  },
];
