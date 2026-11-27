import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Relative OpenGraph images are resolved against this. Set NEXT_PUBLIC_SITE_URL
// to the real domain at deploy time so shared links render a preview.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "PortfolioHub",
  description: "Explore and test my projects live — no setup, no cloning.",
  openGraph: {
    title: "PortfolioHub",
    description: "Explore and test my projects live — no setup, no cloning.",
    siteName: "PortfolioHub",
    type: "website",
    locale: "en_US",
    images: [{ url: "/media/portfoliohub/hero.png", width: 1280, height: 840 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "PortfolioHub",
    description: "Explore and test my projects live — no setup, no cloning.",
    images: ["/media/portfoliohub/hero.png"],
  },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#09090b",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} bg-zinc-950 text-zinc-100 antialiased`}>
        {children}
      </body>
    </html>
  );
}
