"use client";

import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TipTapContentViewer } from "@/components/TipTapContentViewer";
import { cn, formatUrl } from "@/lib/utils";

const LONG_DESCRIPTION_CHARS = 1500;

export function JobDescriptionTab({
  description,
  jobUrl,
}: {
  description?: string | null;
  jobUrl?: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const text = (description ?? "").trim();
  const isLong = text.length > LONG_DESCRIPTION_CHARS;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold leading-tight">Job description</h2>
            <p className="text-xs text-muted-foreground">
              Role details from the original posting.
            </p>
          </div>
        </div>
        {jobUrl && (
          <Button variant="outline" size="sm" className="h-8" asChild>
            <a
              href={formatUrl(jobUrl)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open original posting
            </a>
          </Button>
        )}
      </div>

      {text ? (
        <>
          <div
            className={cn(
              "relative",
              isLong && !expanded && "max-h-[460px] overflow-hidden",
            )}
          >
            <div className="max-w-[85ch] text-[15px] leading-7 text-foreground/90 [&_.ProseMirror]:outline-none [&_.ProseMirror_p]:my-2 [&_.ProseMirror_ul]:my-3 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-5 [&_.ProseMirror_ol]:my-3 [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-5 [&_.ProseMirror_li]:my-0.5 [&_.ProseMirror_h1]:mt-4 [&_.ProseMirror_h1]:text-lg [&_.ProseMirror_h1]:font-semibold [&_.ProseMirror_h2]:mt-4 [&_.ProseMirror_h2]:text-base [&_.ProseMirror_h2]:font-semibold [&_.ProseMirror_h3]:mt-3 [&_.ProseMirror_h3]:font-semibold">
              <TipTapContentViewer content={description ?? ""} />
            </div>
            {isLong && !expanded && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-card via-card/85 to-transparent" />
            )}
          </div>
          {isLong && (
            <div className="flex justify-center border-t pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? "Show less" : "Show full description"}
              </Button>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          No description was saved for this job.
        </p>
      )}
    </div>
  );
}
