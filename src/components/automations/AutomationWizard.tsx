"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import type { CreateAutomationInput } from "@/models/automation.schema";
import { toastError } from "@/lib/toast";
import {
  buildIncompleteResumeHint,
  hasMinResumeSections,
} from "@/lib/resumeSections";
import type { AutomationWithResume } from "@/models/automation.model";
import { CompanyPicker } from "./ats-search-step/CompanyPicker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_CONSTANTS } from "@/lib/constants";
import { isPortalBoard } from "@/models/automation.model";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DEFAULT_SHARED_OPTIONS,
  STEPS,
  SOURCE_LABELS,
  buildSharedSourceConfig,
  configuredSourceBoards,
  deriveSharedOptions,
  hasSourceChannel,
  summarizeSources,
  type SharedSearchOptions,
  type SourceKey,
  type WizardResume,
} from "./automation-wizard/wizardConfig";
import { useWizardForm } from "./automation-wizard/useWizardForm";
import { StepBasics } from "./automation-wizard/StepBasics";
import { StepResume } from "./automation-wizard/StepResume";
import { StepMatching } from "./automation-wizard/StepMatching";
import { StepSchedule } from "./automation-wizard/StepSchedule";
import { StepReview } from "./automation-wizard/StepReview";

interface AutomationWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resumes: WizardResume[];
  automations: AutomationWithResume[];
  onSuccess: () => void;
  editAutomation?: AutomationWithResume | null;
}

export function AutomationWizard({
  open,
  onOpenChange,
  resumes,
  automations,
  onSuccess,
  editAutomation,
}: AutomationWizardProps) {
  const {
    form,
    formValues,
    step,
    isSubmitting,
    sourceKey,
    isPortal,
    atsConfig,
    portalConfig,
    takenHours,
    canGoNext,
    nextStep,
    prevStep,
    handleClose,
    onSubmit,
  } = useWizardForm({
    open,
    onOpenChange,
    automations,
    onSuccess,
    editAutomation,
  });

  const selectedResume = resumes.find((r) => r.id === formValues.resumeId);

  const [shared, setShared] = useState<SharedSearchOptions>(
    DEFAULT_SHARED_OPTIONS,
  );
  const [phraseInput, setPhraseInput] = useState("");

  useEffect(() => {
    if (open) {
      setShared(deriveSharedOptions(form.getValues("sourceConfig")));
      setPhraseInput("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const syncShared = (next: SharedSearchOptions) => {
    setShared(next);
    const built = buildSharedSourceConfig(
      form.getValues("sourceConfig"),
      next,
    );
    form.setValue("sourceConfig", built, { shouldValidate: true });
    form.setValue("location", next.location || "", {
      shouldValidate: false,
    });
  };

  const addPhrase = () => {
    const phrase = phraseInput.trim();
    if (!phrase || shared.phrases.includes(phrase)) return;
    syncShared({ ...shared, phrases: [...shared.phrases, phrase] });
    setPhraseInput("");
  };

  const selectedChannels = (Object.keys(SOURCE_LABELS) as SourceKey[]).filter(
    (board) => hasSourceChannel(formValues.sourceConfig, board),
  );
  const selectedAtsBoards = selectedChannels.filter(
    (board) => !isPortalBoard(board),
  );

  const companiesFor = (board: SourceKey) =>
    ((formValues.sourceConfig as any)?.[board]?.companies ?? []) as {
      token: string;
    }[];

  const setCompanies = (board: SourceKey, companies: unknown[]) => {
    const current = form.getValues("sourceConfig") ?? {};
    form.setValue(
      "sourceConfig",
      {
        ...current,
        [board]: { ...((current as any)[board] ?? {}), companies },
      } as CreateAutomationInput["sourceConfig"],
      { shouldValidate: true },
    );
  };

  const addCompanyFor = (board: SourceKey) => (company: { token: string }) => {
    const companies = companiesFor(board) as any[];
    if (companies.some((c) => c.token === company.token)) return;
    if (companies.length >= APP_CONSTANTS.ATS_MAX_COMPANIES) return;
    setCompanies(board, [...companies, company]);
  };

  const addManyCompaniesFor =
    (board: SourceKey) =>
    (boards: { token: string }[]): number => {
      const companies = companiesFor(board) as any[];
      const seen = new Set(companies.map((c) => c.token));
      const fresh = boards.filter((b) => !seen.has(b.token));
      const room = Math.max(0, APP_CONSTANTS.ATS_MAX_COMPANIES - companies.length);
      const added = fresh.slice(0, room);
      if (added.length > 0) setCompanies(board, [...companies, ...added]);
      return fresh.length - added.length;
    };

  const removeCompanyFor = (board: SourceKey) => (token: string) =>
    setCompanies(
      board,
      companiesFor(board).filter((c) => c.token !== token),
    );
  const configuredBoards = configuredSourceBoards(formValues.sourceConfig);
  const sourcesSummary =
    configuredBoards.length > 1
      ? summarizeSources(formValues.sourceConfig)
      : undefined;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editAutomation ? "Edit Automation" : "Create Automation"}
          </DialogTitle>
          <DialogDescription>
            Step {step + 1} of {STEPS.length}: {STEPS[step].description}
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-center gap-1 mb-4">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`h-1 w-8 rounded-full ${
                i <= step ? "bg-primary" : "bg-muted"
              }`}
            />
          ))}
        </div>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((data) => {
              if (
                selectedResume &&
                !hasMinResumeSections(selectedResume.sectionCount)
              ) {
                toastError(buildIncompleteResumeHint());
                return;
              }
              return onSubmit(data);
            }, (errors) => {
              const firstError = Object.values(errors)[0];
              if (firstError?.message) {
                toastError(firstError.message as string, "Validation Error");
              }
            })}
          >
            {/* Every step stays mounted — hiding rather than unmounting keeps
                each step's field state alive while navigating. */}
            <div className="py-4">
              <div className={step === 0 ? "space-y-4" : "hidden"}>
                <StepBasics form={form} />
              </div>

              <div className={step === 1 ? "space-y-4" : "hidden"}>
                <div className="grid gap-3 rounded-md border p-3">
                  <p className="text-sm font-medium">Search phrases</p>
                  <p className="text-xs text-muted-foreground">
                    Entered once and used by every selected channel: each
                    phrase becomes a search query on portals and a ranking
                    signal on company boards.
                  </p>
                  {shared.phrases.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {shared.phrases.map((phrase) => (
                        <span
                          key={phrase}
                          className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium"
                        >
                          {phrase}
                          <button
                            type="button"
                            aria-label={`Remove ${phrase}`}
                            onClick={() =>
                              syncShared({
                                ...shared,
                                phrases: shared.phrases.filter(
                                  (entry) => entry !== phrase,
                                ),
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Input
                      placeholder="e.g., PHP Laravel"
                      value={phraseInput}
                      onChange={(event) => setPhraseInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addPhrase();
                        }
                      }}
                    />
                    <Button type="button" variant="outline" onClick={addPhrase}>
                      Add
                    </Button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor="shared-location">Location (optional)</Label>
                      <Input
                        id="shared-location"
                        placeholder="e.g., Ukraine, Remote"
                        value={shared.location}
                        onChange={(event) =>
                          syncShared({ ...shared, location: event.target.value })
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="shared-remote">Workplace</Label>
                      <select
                        id="shared-remote"
                        className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        value={shared.remote ?? ""}
                        onChange={(event) =>
                          syncShared({
                            ...shared,
                            remote:
                              (event.target.value || undefined) as
                                | "remote"
                                | "hybrid"
                                | "onsite"
                                | undefined,
                          })
                        }
                      >
                        <option value="">Any</option>
                        <option value="remote">Remote</option>
                        <option value="hybrid">Hybrid</option>
                        <option value="onsite">On-site</option>
                      </select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="shared-limit">Max results per channel</Label>
                      <Input
                        id="shared-limit"
                        type="number"
                        min={1}
                        max={100}
                        value={shared.limit ?? 10}
                        onChange={(event) =>
                          syncShared({
                            ...shared,
                            limit: Number(event.target.value) || undefined,
                          })
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="shared-age">Posted within (days)</Label>
                      <Input
                        id="shared-age"
                        type="number"
                        min={1}
                        max={365}
                        value={shared.jobageDays ?? 30}
                        onChange={(event) =>
                          syncShared({
                            ...shared,
                            jobageDays: Number(event.target.value) || undefined,
                          })
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="shared-topk">Jobs analyzed per run</Label>
                      <Input
                        id="shared-topk"
                        type="number"
                        min={1}
                        value={shared.topK}
                        onChange={(event) =>
                          syncShared({
                            ...shared,
                            topK: Number(event.target.value) || 1,
                          })
                        }
                      />
                    </div>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm">
                      <input
                        type="checkbox"
                        checked={shared.saveUnanalyzed}
                        onChange={(event) =>
                          syncShared({
                            ...shared,
                            saveUnanalyzed: event.target.checked,
                          })
                        }
                      />
                      Save additional listings
                    </label>
                  </div>
                </div>

                {selectedAtsBoards.map((board) => (
                  <div key={board} className="grid gap-2 rounded-md border p-3">
                    <p className="text-sm font-medium">
                      {SOURCE_LABELS[board]} companies
                    </p>
                    <CompanyPicker
                      provider={board}
                      companies={companiesFor(board) as any}
                      onAdd={addCompanyFor(board)}
                      onAddMany={addManyCompaniesFor(board)}
                      onRemove={removeCompanyFor(board)}
                    />
                  </div>
                ))}

                {selectedChannels.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No channels selected — go back to Basics and pick at
                    least one.
                  </p>
                )}
              </div>

              <div className={step === 2 ? "space-y-4" : "hidden"}>
                <StepResume form={form} resumes={resumes} />
              </div>

              <div className={step === 3 ? "space-y-4" : "hidden"}>
                <StepMatching form={form} />
              </div>

              <div className={step === 4 ? "space-y-4" : "hidden"}>
                <StepSchedule form={form} takenHours={takenHours} />
              </div>

              <div className={step === 5 ? "space-y-4" : "hidden"}>
                <StepReview
                  formValues={formValues}
                  atsConfig={atsConfig}
                  portalConfig={isPortal ? portalConfig : undefined}
                  sourcesSummary={sourcesSummary}
                  selectedResume={selectedResume}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              {step > 0 && (
                <Button type="button" variant="outline" onClick={prevStep}>
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
              )}
              {step < STEPS.length - 1 ? (
                <Button
                  type="button"
                  onClick={nextStep}
                  disabled={!canGoNext()}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              ) : (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  )}
                  {editAutomation ? "Update" : "Create"} Automation
                </Button>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
