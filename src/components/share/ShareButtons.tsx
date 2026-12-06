"use client";

import { useEffect, useState } from "react";
import { Check, Link2, MessageCircle, Send, Share2 } from "lucide-react";

export function ShareButtons({
  sharePath,
  text,
  compact = false,
}: {
  sharePath: string;
  text: string;
  compact?: boolean;
}) {
  const [url, setUrl] = useState(sharePath);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setUrl(new URL(sharePath, window.location.origin).toString());
    setCanNativeShare(typeof navigator.share === "function");
  }, [sharePath]);

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(text);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  async function nativeShare() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: "Somnia trade result", text, url });
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "AbortError") await copy();
    }
  }

  const items = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodedText}%20${encodedUrl}`,
      icon: <MessageCircle size={15} />,
    },
    {
      label: "X",
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      icon: <span className="text-[12px] font-semibold leading-none">X</span>,
    },
    {
      label: "Telegram",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      icon: <Send size={14} />,
    },
  ];

  return (
    <div className={compact ? "flex flex-wrap items-center gap-2" : "flex flex-wrap items-center justify-center gap-2"}>
      {items.map((item) => (
        <a
          key={item.label}
          href={item.href}
          target="_blank"
          rel="noreferrer noopener"
          className="btn btn-ghost h-10 gap-2 px-3.5 text-[11.5px]"
        >
          {item.icon}
          {item.label}
        </a>
      ))}
      <button type="button" onClick={copy} className="btn btn-ghost h-10 gap-2 px-3.5 text-[11.5px]">
        {copied ? <Check size={14} className="text-mint" /> : <Link2 size={14} />}
        {copied ? "Copied" : "Copy link"}
      </button>
      {canNativeShare ? (
        <button type="button" onClick={nativeShare} className="btn btn-primary h-10 gap-2 px-3.5 text-[11.5px]">
          <Share2 size={14} />
          Share
        </button>
      ) : null}
    </div>
  );
}
