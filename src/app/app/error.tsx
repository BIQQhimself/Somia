"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error("Somnia app error", error);
  }, [error]);

  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div className="max-w-sm">
        <p className="kicker">Signal interrupted</p>
        <h1 className="display mt-3 text-[30px] text-white">We lost the thread.</h1>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Your bots keep running. Reload this view to reconnect.
        </p>
        <button onClick={reset} className="btn btn-primary mt-6 h-11 px-6 text-[13px]">
          <RotateCcw size={15} /> Reconnect
        </button>
      </div>
    </div>
  );
}
