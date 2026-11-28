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
      "A complete barbershop management platform built with Clean Architecture. Includes appointment scheduling, client and barber management, a service catalog, and separate areas for administrators, barbers and clients. The backend is a .NET Web API with JWT authentication, Redis caching, SignalR and EF Core. The frontend is a Nuxt.js app that updates in real time as bookings change.",
    stack: ["Vue.js", "Nuxt.js", ".NET", "C#", "EF Core", "SQL Server", "Redis", "SignalR", "Docker"],
    githubUrl: "https://github.com/EduardoHAnacleto/BarberShop-Demo",
    liveUrl: projectLinks.barbershop.liveUrl,
    highlights: [
      "Clean Architecture with a clear domain, application and infrastructure split",
      "JWT authentication with separate roles for administrators, barbers and clients",
      "Appointment scheduling with conflict detection across barbers",
      "Redis caching on the read-heavy service and availability endpoints",
      "SignalR hubs push changes to appointments, schedules and the catalog to every open screen",
    ],
    useCases: [
      "A single barbershop managing its daily agenda and walk-ins",
      "A small chain coordinating several barbers under one service catalog",
      "A reference implementation of Clean Architecture in .NET",
    ],
    restrictions: [
      "The hosted demo runs on EF Core InMemory with seeded data that resets every 6 hours",
      "The demo logins (admin, barber, client) are shared by every visitor, so they can't be edited, deleted or locked out",
      "Accounts you register yourself are removed at the next reset",
      "Emails are logged instead of sent, and Google sign-in is turned off",
    ],
  },
  {
    slug: "pharmacy",
    name: "Pharmacy Storefront",
    shortDescription:
      "White-label promotions storefront with WhatsApp ordering and an admin panel. Runs in production at a pharmacy in Brazil.",
    description:
      "An online storefront for shops that want to show their promotions and take orders over WhatsApp — with no online payment and no customer personal data stored on the server. Nothing in the code is specific to one shop: name, branding, address, currency, language, delivery rules, opening hours and checkout fields are all data, edited from an admin screen. The backend is an ASP.NET Core 9 API with EF Core, SignalR and Redis; the frontend is a Vue 3 + TypeScript SPA. The demo here is a fictional New Zealand pharmacy.",
    stack: ["Vue.js", "TypeScript", ".NET", "C#", "EF Core", "MySQL", "Redis", "SignalR", "Docker"],
    githubUrl: "https://github.com/EduardoHAnacleto/Pharmacy-System-Demo",
    liveUrl: projectLinks.pharmacy.liveUrl,
    highlights: [
      "Privacy by construction: customer details stay in the visitor's browser and the WhatsApp message, and a test fails the build if the data model gains a column for them",
      "Live promotion grid over SignalR, with infinite scroll, search, filters and five sort orders",
      "JWT with rotating refresh tokens in an HttpOnly cookie; passwords hashed with PBKDF2-HMAC-SHA256 at 600,000 iterations",
      "Admin insights: conversion funnel, per-promotion performance, sales summary and an audit trail of every admin action",
      "Integration tests against real MySQL and Redis with Testcontainers; Vitest and Playwright on the frontend",
    ],
    useCases: [
      "A local pharmacy or shop publishing its promotions and taking orders over WhatsApp",
      "A business that wants online orders without handling payments or storing customer data",
      "Rebranding the whole storefront for another shop from the admin screen, with no code changes",
    ],
    restrictions: [
      "The hosted demo runs on EF Core InMemory and resets every 6 hours to a seeded fictional shop",
      "The admin login is public (demo / portfolio-demo) — everything you change is undone at the next reset",
      "A reset can sign the admin out; sign in again with the same login",
      "Checkout shows the WhatsApp message instead of opening WhatsApp; the shop's number is fictional",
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
    slug: "project-three",
    name: "Project Three",
    shortDescription: "Placeholder — replace with your third project description.",
    description:
      "This is a placeholder for a third portfolio project. Replace with the real project name, description, stack, and URLs.",
    stack: ["Next.js", "TypeScript", "Tailwind CSS", "Prisma"],
    githubUrl: "https://github.com/placeholder/project-three",
  },
];
