import { LogoMark } from "@/components/ui/Logo";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="mb-6 opacity-90">
        <LogoMark size={56} />
      </div>
      <p className="kicker mb-3">No connection</p>
      <h1 className="display text-3xl text-white">Your bots are still on watch.</h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
        We can&apos;t reach the network right now, but your bots keep running on our servers.
        Reconnect and everything will sync automatically.
      </p>
      <p className="mt-8 text-[11px] text-faint">Somnia · the night shift for your money</p>
    </main>
  );
}
