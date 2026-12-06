"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[80]">
          <motion.button
            aria-label="Close"
            className="absolute inset-0 bg-black/65 backdrop-blur-[6px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <div className="absolute inset-x-0 bottom-0 flex justify-center sm:inset-0 sm:items-center sm:p-6">
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ y: "100%", opacity: 0.6, scale: 1 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: "100%", opacity: 0.5 }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              className={cn(
                "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[30px] border border-white/10 bg-[#0c0e16] shadow-[0_-24px_80px_-20px_rgba(0,0,0,0.9)] sm:max-h-[90vh] sm:max-w-[460px] sm:rounded-[28px]",
                className
              )}
            >
              <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-white/15 sm:hidden" />
              <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar px-6 pb-6 pt-4 sm:p-6">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    {title ? (
                      <h2 className="display text-[22px] leading-tight text-white">{title}</h2>
                    ) : null}
                    {description ? (
                      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{description}</p>
                    ) : null}
                  </div>
                  <button
                    onClick={onClose}
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-white/5 text-muted transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Close sheet"
                  >
                    <X size={16} />
                  </button>
                </div>
                {children}
              </div>
              {footer ? (
                <div className="shrink-0 border-t border-white/[0.06] px-6 pb-[calc(var(--safe-bottom)+18px)] pt-4 sm:pb-5">{footer}</div>
              ) : null}
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
