"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Logo } from "@/components/ui/Logo";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error("Somnia error boundary", error);
  }, [error]);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-6 text-center">
      <div className="app-bg" />
      <div className="app-noise" />
      <div className="relative max-w-md">
        <div className="flex justify-center">
          <Logo />
        </div>
        <p className="kicker mt-12">A small glitch</p>
        <h1 className="display mt-3 text-[40px] leading-[1.04] text-white">
          The night shift <span className="serif-accent text-mint-soft">paused.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-[13.5px] leading-relaxed text-muted">
          Nothing happened to your account. Try again and we will pick up where we left off.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <button onClick={reset} className="btn btn-primary h-11 px-6 text-[13px]">
            <RotateCcw size={15} /> Try again
          </button>
          <Link href="/app" className="btn btn-ghost h-11 px-6 text-[13px]">
            Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
