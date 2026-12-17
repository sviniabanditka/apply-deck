"use client";

import { useWatch, type UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { CreateAutomationInput } from "@/models/automation.schema";
import {
  SOURCE_LABELS,
  hasSourceChannel,
  toggleSourceChannel,
  type SourceKey,
} from "./wizardConfig";

export function StepBasics({
  form,
}: {
  form: UseFormReturn<CreateAutomationInput>;
}) {
  const sourceConfig = useWatch({ control: form.control, name: "sourceConfig" });

  const toggleChannel = (board: SourceKey, checked: boolean) => {
    const next = toggleSourceChannel(sourceConfig, board, checked);
    form.setValue("sourceConfig", next, { shouldValidate: true });
    // jobBoard stays a derived "first selected channel" for storage; the
    // runner itself uses every selected channel, order included.
    const selected = (Object.keys(SOURCE_LABELS) as SourceKey[]).filter(
      (candidate) => hasSourceChannel(next, candidate),
    );
    const primary = form.getValues("jobBoard") as SourceKey;
    if (selected.length > 0 && !selected.includes(primary)) {
      form.setValue("jobBoard", selected[0]);
    }
  };

  return (
    <>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Automation Name</FormLabel>
            <FormControl>
              <Input placeholder="e.g., Full Stack Jobs Calgary" {...field} />
            </FormControl>
            <FormDescription>
              A descriptive name to identify this automation
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid gap-2">
        <p className="text-sm font-medium">Search channels</p>
        <p className="text-xs text-muted-foreground">
          Pick every channel this automation should search. On the next step
          you will configure each selected channel — one run then searches
          them all.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(SOURCE_LABELS) as SourceKey[]).map((board) => {
            const selected = hasSourceChannel(sourceConfig, board);
            return (
              <button
                key={board}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleChannel(board, !selected)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  selected
                    ? "bg-primary text-primary-foreground"
                    : "border text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {selected ? "✓ " : ""}
                {SOURCE_LABELS[board]}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
