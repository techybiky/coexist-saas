"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "./buttonStyles";

const links = [
  { href: "/validate", label: "Validator" },
  { href: "/validate/batch", label: "Batch" },
  { href: "/pricing", label: "Pricing" },
  { href: "/message-types", label: "Message Types" },
];

export default function Nav() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 backdrop-blur bg-paper/90 border-b border-rule">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 group" onClick={() => setOpen(false)}>
          <span className="w-2 h-2 bg-copper rounded-full group-hover:scale-125 transition-transform duration-200" />
          <span className="font-display text-xl tracking-tight">Coexist</span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-sm">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="link-sweep text-ink/70 hover:text-ink transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/validate" className={buttonClass("primary", "md")}>
            Open Validator
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label="Toggle menu"
            className="md:hidden p-2 -mr-2 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm"
          >
            <div className="w-5 flex flex-col gap-1.5">
              <span className={`h-[1.5px] bg-ink transition-transform duration-200 ${open ? "translate-y-[6.5px] rotate-45" : ""}`} />
              <span className={`h-[1.5px] bg-ink transition-opacity duration-200 ${open ? "opacity-0" : ""}`} />
              <span className={`h-[1.5px] bg-ink transition-transform duration-200 ${open ? "-translate-y-[6.5px] -rotate-45" : ""}`} />
            </div>
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" className="md:hidden border-t border-rule bg-paper px-6 py-4 flex flex-col gap-4 text-sm">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="text-ink/70 hover:text-ink transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/50 rounded-sm"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
