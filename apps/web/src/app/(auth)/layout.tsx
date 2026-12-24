import { ArrowRight, Terminal } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-txt-primary">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-primary text-white">
            <Terminal className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="text-[18px] font-semibold tracking-tight">DevTrack</span>
        </Link>

        <Link
          href="/demo"
          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-[11px] font-medium text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary"
        >
          <span>Explore Demo</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="w-full max-w-md rounded-[20px] border border-border-subtle bg-surface p-7">
        {children}
      </div>
    </div>
  );
}
