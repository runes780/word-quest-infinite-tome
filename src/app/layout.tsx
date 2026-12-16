import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Word Quest: Infinite Tome",
  description: "An AI-assisted, game-based vocabulary learning system with SRS, mastery analytics, and guardian-facing learning evidence.",
  // Installable offline PWA (Classroom Ecosystem V4 / R01). The manifest itself is served from
  // `src/app/manifest.ts` and linked automatically by the Next.js file convention.
  applicationName: "Word Quest: Infinite Tome",
  appleWebApp: {
    capable: true,
    title: "Word Quest",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      {
        url: "/icons/icon.svg",
        type: "image/svg+xml",
        sizes: "any",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
