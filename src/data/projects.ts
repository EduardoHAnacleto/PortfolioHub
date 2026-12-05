import { projectLinks } from "@/config/site";

/** The real pharmacy the storefront runs for: reached from its demo and from "In production". */
const farmaVilmoUrl = "https://www.farmavilmo.com";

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

  /**
   * A project still being built, with no demo yet: its card and its page say so,
   * so the missing demo reads as a stage, not as something broken.
   */
  status?: "in-development";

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
    thumbnail: "/media/barbershop/landing.png",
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
    media: [
      {
        type: "image",
        src: "/media/barbershop/landing.png",
        alt: "BarberShop landing page with the shop's open-now badge and the Book Now button",
        width: 1280,
        height: 800,
        caption: "Public landing page",
      },
      {
        type: "image",
        src: "/media/barbershop/booking.png",
        alt: "Booking flow, step one: choosing a service from the catalogue with prices and durations",
        width: 1280,
        height: 800,
        caption: "Booking flow: service, barber and time, then confirm",
      },
      {
        type: "image",
        src: "/media/barbershop/admin-dashboard.png",
        alt: "Admin dashboard with 30-day revenue, today's bookings, a 7-day chart and the services distribution",
        width: 1280,
        height: 800,
        caption: "Admin dashboard, live over SignalR",
      },
    ],
  },
  {
    slug: "pharmacy",
    name: "Pharmacy Storefront",
    shortDescription:
      "White-label promotions storefront with WhatsApp ordering and an admin panel. Runs in production at a pharmacy in Brazil.",
    description:
      "An online storefront for shops that want to show their promotions and take orders over WhatsApp — with no online payment and no customer personal data stored on the server. Nothing in the code is specific to one shop: name, branding, address, currency, language, delivery rules, opening hours and checkout fields are all data, edited from an admin screen. It runs behind Cloudflare: the Vue 3 + TypeScript storefront on Pages, images in R2, public reads cached at the edge, and an ASP.NET Core 9 API with EF Core on a small server behind a Cloudflare Tunnel, deployed continuously from CI. The demo embedded here is a sandbox copy set up as a fictional New Zealand pharmacy, so nothing you do in it reaches the real shop.",
    stack: ["Vue.js", "TypeScript", ".NET", "C#", "EF Core", "MySQL", "Cloudflare", "Docker"],
    githubUrl: "https://github.com/EduardoHAnacleto/Pharmacy-System-Demo",
    liveUrl: projectLinks.pharmacy.liveUrl,
    productionUrl: farmaVilmoUrl,
    thumbnail: "/media/pharmacy/storefront.png",
    highlights: [
      "Privacy by construction: customer details stay in the visitor's browser and the WhatsApp message, and a test fails the build if the data model gains a column for them",
      "Built for the edge: public reads cached by Cloudflare, images on R2, and an API host that only sees writes, the admin and one request per URL a minute",
      "JWT with rotating refresh tokens in an HttpOnly cookie; passwords hashed with PBKDF2-HMAC-SHA256 at 600,000 iterations",
      "Admin insights: conversion funnel, per-promotion performance, sales summary and an audit trail of every admin action",
      "Every word goes through i18n, API messages included, and the deployment picks its languages; tested against real MySQL and S3 storage with Testcontainers, plus Vitest and Playwright",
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
    media: [
      {
        type: "image",
        src: "/media/pharmacy/storefront.png",
        alt: "Harbour Lane Pharmacy storefront: the shop's banner with its delivery terms, category chips, search and the first offers",
        width: 1280,
        height: 800,
        caption: "Storefront: the shop's banner, categories and search",
      },
      {
        type: "image",
        src: "/media/pharmacy/promotions.png",
        alt: "Grid of pharmacy offers with their discount, original and promotional price, savings and days left",
        width: 1280,
        height: 800,
        caption: "Offers with their original and promotional prices",
      },
      {
        type: "image",
        src: "/media/pharmacy/admin-insights.png",
        alt: "Admin insights with operational alerts and a conversion funnel from offer views to orders",
        width: 1280,
        height: 800,
        caption: "Admin insights: alerts and the conversion funnel",
      },
    ],
  },
  {
    slug: "portfoliohub",
    name: "PortfolioHub",
    shortDescription:
      "This hub. A single place where recruiters can read about each project and test it live, with no setup.",
    description:
      "PortfolioHub is the site you are reading right now. It removes the friction between a recruiter and a portfolio: instead of cloning repositories or hunting for scattered deploys, every project gets a page with a written overview, screenshots, and — where a deployment exists — an embedded live instance of its demo. Built as a Next.js App Router application exported to static files, and published to Cloudflare's edge by a GitHub Actions pipeline that tests every change before it ships.",
    stack: [
      "Next.js",
      "React",
      "TypeScript",
      "Tailwind CSS",
      "Cloudflare",
      "GitHub Actions",
      "Playwright",
      "Docker",
    ],
    githubUrl: "https://github.com/EduardoHAnacleto/PortfolioHub",
    thumbnail: "/media/portfoliohub/hero.png",
    highlights: [
      "A static export: every page is generated at build time and served from Cloudflare's CDN, with no server to run",
      "Reachability pre-flight before embedding a demo, so a dead project never shows a browser error page",
      "CI/CD on GitHub Actions: lint, types and end-to-end tests on a desktop and two phones before every deploy, a smoke test of the live site after it, and any earlier commit redeployable by hand",
      "A 90MB Docker image serving the same static files the way production does, for running the whole portfolio locally",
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
    slug: "hospitalityapp",
    name: "HospitalityApp",
    status: "in-development",
    shortDescription:
      "Workforce platform for a hospitality staffing business in New Zealand: casual staff rostered to events, attendance and invoicing, on the web and on phones.",
    description:
      "A bespoke workforce platform for a hospitality staffing business in New Zealand, now being built. The business keeps its own pool of casual staff and rosters them to catering and banquet events, and the platform covers that cycle end to end: recruiting and onboarding workers with their credentials and right to work, clients ordering staff for an event, inviting and confirming a team that is legally eligible for every shift, attendance recorded twice — by the worker and by the client — and reconciled, then pay and an invoice per rostered hour. Its three audiences — the business's own staff, its clients and its workers — each have their own area, on a Nuxt website and in an Expo app for Android and iOS. Behind them, a .NET modular monolith runs as three API hosts, one per audience, and a Jobs host for background work, over PostgreSQL and Redis. The source is private; this page describes the idea and how it is being built.",
    stack: [
      ".NET",
      "C#",
      "Nuxt.js",
      "Expo",
      "Vue.js",
      "React Native",
      "TypeScript",
      "PostgreSQL",
      "Redis",
      "SignalR",
      "AWS",
      "Cloudflare",
    ],
    sourcePrivate: true,
    highlights: [
      "A modular monolith: one PostgreSQL schema per module, and architecture tests that fail when one module reaches into another's internals",
      "One API host per audience plus a Jobs host, so a crash or a bad deploy of one leaves the others serving; live updates over SignalR with a Redis backplane",
      "Every feature ships on the web (Nuxt) and on phones (Expo), sharing framework-agnostic TypeScript packages",
      "Attendance that keeps working offline on the phone: its local store and offline queue are built in the first milestone, not discovered late",
      "A quality gate on every push: tests with 95% coverage, mutation testing of the domain with no surviving mutants, licence and vulnerability checks",
    ],
    useCases: [
      "A staffing business rostering its casual staff to catering and banquet events",
      "A client ordering staff for an event and confirming who actually worked",
      "A worker accepting shifts, checking in and seeing the pay from a phone",
    ],
    restrictions: [
      "In development: the foundations are in place and the first features are being built, so there is no demo to test yet",
      "The source is private, as the platform is being built for one business",
    ],
  },
];

/**
 * Live products used by real people. The hub only links to them — no page, no
 * embed — so a recruiter never acts on a real business's data. A product that
 * also has a demo (the pharmacy) appears again under `projects`, as that demo.
 */
export interface ProductionSite {
  slug: string;
  name: string;
  shortDescription: string;
  stack: string[];
  /** Where the card goes. Unset hides the card, since it has nowhere else to go. */
  url?: string;
  thumbnail?: string;
}

export const productionSites: ProductionSite[] = [
  {
    slug: "kulumi",
    name: "Kulumi",
    shortDescription:
      "Community listings for migrant communities in New Zealand — services, events, jobs and businesses from your own community, in your own language.",
    stack: ["Nuxt.js", "Vue.js", ".NET", "C#", "PostgreSQL", "Redis", "Expo", "Cloudflare"],
    url: "https://kulumi.app",
    thumbnail: "/media/kulumi/home.png",
  },
  {
    slug: "pharmacy",
    name: "Pharmacy Storefront",
    shortDescription:
      "The live storefront of FarmaVilmo, a pharmacy in Brazil: offers, cart and ordering over WhatsApp. Its demo is under Development & portfolio.",
    stack: ["Vue.js", "TypeScript", ".NET", "C#", "MySQL", "Cloudflare", "Docker"],
    url: farmaVilmoUrl,
    thumbnail: "/media/farmavilmo/home.png",
  },
];
