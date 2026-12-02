import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Logo } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-6 text-center">
      <div className="app-bg" />
      <div className="app-noise" />
      <div className="relative max-w-md">
        <div className="flex justify-center">
          <Logo />
        </div>
        <p className="kicker mt-12">404 · off the grid</p>
        <h1 className="display mt-3 text-[42px] leading-[1.02] text-white">
          This page took the <span className="serif-accent text-mint-soft">night off.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-[13.5px] leading-relaxed text-muted">
          The link is broken or the page moved. Your bots are still on watch.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/app" className="btn btn-primary h-11 px-6 text-[13px]">
            <Sparkles size={15} /> Back to dashboard
          </Link>
          <Link href="/" className="btn btn-ghost h-11 px-6 text-[13px]">
            <ArrowLeft size={14} /> Home
          </Link>
        </div>
      </div>
    </main>
  );
}
