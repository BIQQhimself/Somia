"use client";

import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "ghost" | "danger" | "quiet";
type Size = "sm" | "md" | "lg";

export function Button({
  children,
  className,
  variant = "primary",
  size = "md",
  loading,
  icon,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}) {
  const sizes = {
    sm: "h-9 px-4 text-[13px]",
    md: "h-12 px-6 text-[14.5px]",
    lg: "h-[54px] px-7 text-[15.5px]",
  };
  const variants = {
    primary: "btn-primary",
    ghost: "btn-ghost",
    danger: "btn-danger",
    quiet: "text-muted hover:text-white",
  };
  return (
    <button
      className={cn("btn", sizes[size], variants[variant], className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 size={17} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}
