"use client";

import { ArrowRight, Terminal } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/providers/app-providers";

const LANDING_LINKS = [
  { href: "/#hero", label: "Overview" },
  { href: "/#capabilities", label: "Features" },
  { href: "/#pillars", label: "Workflow" },
  { href: "/demo", label: "Interactive Demo" },
] as const;

export function PublicNavbar() {
  const pathname = usePathname();
  const { status } = useAuth();
  const isAuthenticated = status === "authenticated";

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle/80 bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-black">
            <Terminal className="h-4 w-4" strokeWidth={2.25} />
          </span>
          <span className="text-[17px] font-semibold tracking-tight text-txt-primary">
            DevTrack
          </span>
        </Link>

        <nav
          aria-label="Public showcase navigation"
          className="hidden items-center gap-1 rounded-full border border-border-subtle bg-surface p-1 md:flex"
        >
          {LANDING_LINKS.map((item) => {
            const active =
              item.href === "/demo"
                ? pathname === "/demo"
                : pathname === "/" && item.href === "/#hero";

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active ? "bg-white text-black" : "text-txt-secondary hover:text-txt-primary"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-black transition-opacity hover:opacity-90"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center px-3 text-xs font-medium text-txt-secondary transition-colors hover:text-txt-primary"
              >
                Log In
              </Link>
              <Link
                href="/register"
                className="hidden h-9 items-center rounded-full border border-border-strong px-4 text-xs font-medium text-txt-primary transition-colors hover:bg-surface sm:inline-flex"
              >
                Sign Up
              </Link>
              <Link
                href="/demo"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-black transition-opacity hover:opacity-90"
              >
                <span>Launch Demo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
