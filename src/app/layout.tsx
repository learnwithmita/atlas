import type { Metadata, Viewport } from "next";
import { Source_Serif_4 } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { ServiceWorker } from "@/components/app/ServiceWorker";

// Academic serif for headings only — gives Atlas the voice of real study
// material (not a generic AI sans). Self-hosted by next/font, headings-only,
// so body stays system-fast.
const serif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Atlas — Your G3 Biology & Chemistry Tutor",
  description:
    "A Biology & Chemistry revision companion built on the G3 syllabus. Every question, flashcard and note is reviewed by an experienced tutor — AI-assisted, never AI-alone — and marks your answers against the mark scheme.",
  metadataBase: new URL("https://atlas.sg"),
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Atlas",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e12" },
  ],
};

// Apply persisted / system theme before paint to avoid a flash.
const themeScript = `
(function () {
  try {
    var t = localStorage.getItem('atlas-theme');
    var dark = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`h-full ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col antialiased">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
