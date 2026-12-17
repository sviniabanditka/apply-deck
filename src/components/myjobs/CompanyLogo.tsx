"use client";

import { useEffect, useState } from "react";
import { Briefcase } from "lucide-react";
import { cn } from "@/lib/utils";

// Deterministic monogram colours. Real logos show when a company has a
// logoUrl; otherwise the initials + hue derived from the company name give
// every company a distinct, stable mark instead of the same app icon.
const MONOGRAM_COLORS = [
  "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200",
  "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-200",
  "bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-200",
  "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/70 dark:text-fuchsia-200",
  "bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-200",
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200",
  "bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-200",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-200",
];

function initialsFor(name?: string | null): string {
  // Parentheticals like "(via MoldStud)" are not part of the company name.
  const clean = (name ?? "").replace(/\([^)]*\)/g, " ").trim();
  if (!clean) return "";
  const words = clean.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) {
    return Array.from(words[0]).slice(0, 2).join("").toUpperCase();
  }
  return (
    (Array.from(words[0])[0] ?? "") + (Array.from(words[1])[0] ?? "")
  ).toUpperCase();
}

function colorFor(name?: string | null): string {
  let hash = 0;
  for (const char of (name ?? "?").toLowerCase()) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return MONOGRAM_COLORS[hash % MONOGRAM_COLORS.length];
}

function monogramSizeClass(className?: string): string {
  const classes = className ?? "";
  if (/\b(?:h|w)-1[2-9]\b/.test(classes)) return "text-sm";
  if (/\b(?:h|w)-1[01]\b/.test(classes)) return "text-[13px]";
  return "text-[11px]";
}

export function CompanyLogo({
  logoUrl,
  name,
  className,
}: {
  logoUrl?: string | null;
  /** Used for the initials fallback and accessibility label. */
  name?: string | null;
  className?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [logoUrl]);

  const label = name ? `${name} logo` : "Company logo";

  if (logoUrl && !imageFailed) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 overflow-hidden rounded-md bg-muted",
          className,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt={label}
          className="h-full w-full object-cover"
          src={logoUrl}
          onError={() => setImageFailed(true)}
        />
      </span>
    );
  }

  const initials = initialsFor(name);
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-md font-semibold leading-none",
        initials
          ? cn(colorFor(name), monogramSizeClass(className))
          : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {initials || <Briefcase className="h-1/2 w-1/2" aria-hidden />}
    </span>
  );
}
