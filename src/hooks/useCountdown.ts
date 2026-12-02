"use client";

import { useEffect, useState } from "react";

export function useCountdown(initial: number) {
  const [seconds, setSeconds] = useState(initial);

  useEffect(() => {
    setSeconds(initial);
    if (initial <= 0) return;
    const id = setInterval(() => setSeconds((current) => Math.max(0, current - 1)), 1000);
    return () => clearInterval(id);
  }, [initial]);

  return seconds;
}
