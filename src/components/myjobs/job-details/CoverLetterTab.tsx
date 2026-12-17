"use client";

import { useState } from "react";
import { format } from "date-fns";
import { FileDown, FileText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TipTapContentViewer } from "@/components/TipTapContentViewer";
import { CoverLetterExportDialog } from "@/components/profile/CoverLetterExportDialog";
import type { ContactInfo, CoverLetter } from "@/models/profile.model";
import { JobTabEmptyState } from "./JobTabEmptyState";

const LANGUAGE_LABELS: Record<string, string> = {
  en: "English",
  uk: "Українська",
};

function languageLabel(language?: string | null): string | undefined {
  if (!language) return undefined;
  return LANGUAGE_LABELS[language.toLowerCase()] ?? language;
}

type CoverLetterTabProps = {
  letters: CoverLetter[];
  blockedReason?: string;
  onGenerate: () => void;
  contactInfo?: ContactInfo | null;
};

export function CoverLetterTab({
  letters,
  blockedReason,
  onGenerate,
  contactInfo,
}: CoverLetterTabProps) {
  const [exportLetter, setExportLetter] = useState<CoverLetter | null>(null);

  if (letters.length === 0) {
    return (
      <JobTabEmptyState
        icon={FileText}
        title="No cover letter yet"
        description="Generate a tailored English cover letter and its Ukrainian translation for this job. You can export either to PDF afterwards."
        actionLabel="Generate Cover Letter"
        onAction={onGenerate}
        actionDisabled={!!blockedReason}
        actionTitle={blockedReason}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted-foreground">
          {letters.length} cover {letters.length === 1 ? "letter" : "letters"}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto cursor-pointer"
          onClick={onGenerate}
          disabled={!!blockedReason}
          title={blockedReason}
        >
          <Sparkles className="h-4 w-4 mr-2" />
          Generate new pair
        </Button>
      </div>

      <div className="space-y-4">
        {letters.map((letter) => {
          const badge = languageLabel(letter.language);
          const generatedAt = letter.updatedAt ?? letter.createdAt;
          const key = letter.id ?? `${letter.title}-${letter.createdAt}`;
          return (
            <section
              key={key}
              className="space-y-3 rounded-lg border p-4"
              data-testid="cover-letter-card"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{letter.title}</span>
                {badge && (
                  <Badge variant={letter.language === "uk" ? "secondary" : "outline"}>
                    {badge}
                  </Badge>
                )}
                {generatedAt && (
                  <span className="text-xs text-muted-foreground">
                    Generated {format(new Date(generatedAt), "PP")}
                  </span>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-auto cursor-pointer"
                  aria-label={`Export ${letter.title} to PDF`}
                  onClick={() => setExportLetter(letter)}
                >
                  <FileDown className="h-4 w-4 mr-2" />
                  Export PDF
                </Button>
              </div>
              <TipTapContentViewer content={letter.content} />
            </section>
          );
        })}
      </div>

      {exportLetter && (
        <CoverLetterExportDialog
          open={true}
          onOpenChange={(open) => {
            if (!open) setExportLetter(null);
          }}
          letter={{ title: exportLetter.title, content: exportLetter.content }}
          contactInfo={contactInfo ?? null}
        />
      )}
    </div>
  );
}
