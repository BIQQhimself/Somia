"use client";

import { useEffect } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __somniaInstallPrompt?: InstallPromptEvent;
    __somniaInstalled?: boolean;
  }
}

export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const register = () => {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      };
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      window.__somniaInstallPrompt = event as InstallPromptEvent;
      window.dispatchEvent(new CustomEvent("somnia:installable"));
    };
    const onInstalled = () => {
      window.__somniaInstalled = true;
      window.__somniaInstallPrompt = undefined;
      window.dispatchEvent(new CustomEvent("somnia:installed"));
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return null;
}
