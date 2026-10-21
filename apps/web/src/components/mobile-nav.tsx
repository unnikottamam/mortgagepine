"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, X, TreePine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "@/components/sidebar-nav";

export function MobileNav({ platform = false }: { platform?: boolean }) {
  const [open, setOpen] = useState(false);

  // Close on Escape; lock body scroll while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Portal to <body> so the overlay isn't trapped by the header's backdrop-blur
  // containing block (which breaks position: fixed).
  const drawer =
    open && typeof document !== "undefined"
      ? createPortal(
          <div className="fixed inset-0 z-[100] md:hidden">
            <div
              className="absolute inset-0 bg-black/50"
              aria-hidden="true"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              className="bg-sidebar absolute top-0 left-0 flex h-full w-72 max-w-[80%] flex-col p-4 shadow-xl"
            >
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="bg-primary text-primary-foreground flex h-8 w-8 items-center justify-center rounded-lg">
                    <TreePine className="h-5 w-5" />
                  </div>
                  <span className="text-sidebar-foreground font-semibold">MortgagePine</span>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label="Close menu" onClick={() => setOpen(false)}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
              {/* Clicking any nav link dismisses the drawer. */}
              <div onClick={() => setOpen(false)}>
                <SidebarNav platform={platform} />
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Open navigation menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu className="h-5 w-5" />
      </Button>
      {drawer}
    </>
  );
}
