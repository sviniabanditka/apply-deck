"use client";
import { useEffect, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/lib/toast";
import {
  addPrepPackQuestionsToBank,
  generateStagePrepPack,
} from "@/actions/prep.actions";
import type { JobStage } from "@/models/jobStage.model";
import { PrepPack, PrepPackSchema } from "@/models/prepPack.model";

const parsePack = (value?: string | null): PrepPack | null => {
  if (!value) return null;
  try {
    return PrepPackSchema.parse(JSON.parse(value));
  } catch {
    return null;
  }
};

const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="grid gap-2">
    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {title}
    </h4>
    {children}
  </section>
);

export function StagePrepPack({
  stage,
  onChanged,
}: {
  stage: JobStage;
  onChanged: () => void;
}) {
  const [pack, setPack] = useState<PrepPack | null>(() =>
    parsePack(stage.prepPack),
  );
  const [isGenerating, startGenerating] = useTransition();
  const [isAdding, startAdding] = useTransition();

  // Selecting another stage re-renders rather than remounts this component.
  useEffect(() => {
    setPack(parsePack(stage.prepPack));
  }, [stage.id, stage.prepPack]);

  const onGenerate = () => {
    startGenerating(async () => {
      const result = await generateStagePrepPack(stage.id);
      if (result.success && result.data) {
        setPack(result.data);
        toastSuccess("Prep pack generated.");
        onChanged();
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onAddToBank = () => {
    startAdding(async () => {
      const result = await addPrepPackQuestionsToBank(stage.id);
      if (result.success && result.data) {
        toastSuccess(
          `${result.data.created} new question(s) added, ${result.data.linked} linked to this stage.`,
        );
        onChanged();
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Generated from the posting, your submitted documents, earlier rounds
          and your candidate profile.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1"
          onClick={onGenerate}
          disabled={isGenerating}
        >
          <Sparkles className="h-3 w-3" />
          {isGenerating ? "Generating…" : pack ? "Regenerate" : "Generate pack"}
        </Button>
      </div>

      {!pack ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          No prep pack for this stage yet.
        </p>
      ) : (
        <div className="grid gap-5 rounded-lg border p-4">
          <p className="text-sm">{pack.summary}</p>

          {pack.focusAreas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pack.focusAreas.map((area) => (
                <Badge key={area} variant="secondary" className="text-[11px]">
                  {area}
                </Badge>
              ))}
            </div>
          )}

          {pack.likelyQuestions.length > 0 && (
            <Section title="Likely questions">
              <ul className="grid gap-3">
                {pack.likelyQuestions.map((question, index) => (
                  <li key={index} className="rounded-md bg-muted/50 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {question.question}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {question.category}
                      </Badge>
                    </div>
                    {question.whyAsked && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {question.whyAsked}
                      </p>
                    )}
                    {question.keyPoints.length > 0 && (
                      <ul className="mt-1.5 list-disc pl-5 text-xs">
                        {question.keyPoints.map((point, pointIndex) => (
                          <li key={pointIndex}>{point}</li>
                        ))}
                      </ul>
                    )}
                    {question.starStory && (
                      <p className="mt-1.5 text-xs">
                        <span className="font-medium">STAR: </span>
                        {question.starStory}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {pack.starStories.length > 0 && (
            <Section title="STAR stories">
              <ul className="grid gap-3">
                {pack.starStories.map((story, index) => (
                  <li key={index} className="rounded-md border p-3 text-xs">
                    <p className="text-sm font-medium">{story.title}</p>
                    <p>
                      <span className="font-medium">S: </span>
                      {story.situation}
                    </p>
                    <p>
                      <span className="font-medium">T: </span>
                      {story.task}
                    </p>
                    <p>
                      <span className="font-medium">A: </span>
                      {story.action}
                    </p>
                    <p>
                      <span className="font-medium">R: </span>
                      {story.result}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {pack.questionsToAsk.length > 0 && (
            <Section title="Questions to ask them">
              <ul className="list-disc pl-5 text-sm">
                {pack.questionsToAsk.map((question, index) => (
                  <li key={index}>{question}</li>
                ))}
              </ul>
            </Section>
          )}

          {pack.researchChecklist.length > 0 && (
            <Section title="Research checklist">
              <ul className="list-disc pl-5 text-sm">
                {pack.researchChecklist.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </Section>
          )}

          {pack.gapsToAddress.length > 0 && (
            <Section title="Gaps and bridges">
              <ul className="grid gap-2 text-sm">
                {pack.gapsToAddress.map((gap, index) => (
                  <li key={index}>
                    <span className="font-medium">{gap.gap}: </span>
                    {gap.bridge}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={onAddToBank}
              disabled={isAdding || pack.likelyQuestions.length === 0}
            >
              {isAdding
                ? "Adding…"
                : `Add ${pack.likelyQuestions.length} question(s) to the question bank`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
