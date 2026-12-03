import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { MotionProvider } from "@/components/motion-provider";
import "./globals.css";

const instrumentSerif = localFont({
  src: [
    { path: "./fonts/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "ScholarForge — High school transcripts and résumés",
    template: "%s · ScholarForge",
  },
  description:
    "Build professional high school transcripts and résumés that capture everything you've accomplished. Accurate GPA calculation, print-ready PDFs, and an assistant that never invents achievements.",
  applicationName: "ScholarForge",
  keywords: ["high school transcript", "homeschool transcript", "student résumé", "GPA calculator", "college application"],
  openGraph: {
    type: "website",
    siteName: "ScholarForge",
    title: "ScholarForge — Your achievements. Your future.",
    description: "Professional high school transcripts and résumés for homeschool, private, public and co-op students.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${instrumentSerif.variable}`}>
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
