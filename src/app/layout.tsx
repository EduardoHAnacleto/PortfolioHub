import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import "./globals.css";
import { site } from "@/config/site";

// The one webfont: font-mono (tailwind.config.ts) - labels, tags, the footer.
// Body text is in the visitor's system font, Tailwind's default sans stack.
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description = "Explore and test my projects live: no setup, no cloning.";

export const metadata: Metadata = {
  // Relative OpenGraph images resolve against this — see NEXT_PUBLIC_SITE_URL.
  metadataBase: new URL(site.url),
  title: site.title,
  description,
  openGraph: {
    title: site.title,
    description,
    siteName: site.title,
    type: "website",
    locale: "en_US",
    images: [{ url: "/media/portfoliohub/hero.png", width: 1280, height: 840 }],
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description,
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
      <body className={`${geistMono.variable} bg-zinc-950 text-zinc-100 antialiased`}>
        {children}
      </body>
    </html>
  );
}
