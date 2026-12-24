import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/providers/app-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "DevTrack — Developer Collaboration Platform",
  description:
    "AI-powered developer collaboration, issue tracking, and engineering delivery platform.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-canvas font-sans text-txt-primary antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
