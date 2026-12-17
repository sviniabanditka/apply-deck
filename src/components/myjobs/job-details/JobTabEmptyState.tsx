"use client";

import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

type JobTabEmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  actionTitle?: string;
  actionTestId?: string;
};

export function JobTabEmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  actionDisabled,
  actionTitle,
  actionTestId,
}: JobTabEmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-muted/15 px-6 py-10 text-center">
      <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold">{title}</p>
      <p className="max-w-[46ch] text-sm text-muted-foreground">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button
          className="mt-1 cursor-pointer"
          onClick={onAction}
          disabled={actionDisabled}
          title={actionTitle}
          data-testid={actionTestId}
        >
          <Icon className="h-4 w-4 mr-2" />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
