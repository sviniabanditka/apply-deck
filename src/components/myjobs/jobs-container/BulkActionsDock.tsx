"use client";
import { useState } from "react";
import { Loader2, Tags, Trash2, X } from "lucide-react";
import { Button } from "../../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu";
import { DeleteAlertDialog } from "../../DeleteAlertDialog";
import type { JobStatus } from "@/models/job.model";

interface BulkActionsDockProps {
  count: number;
  statuses: JobStatus[];
  isPending: boolean;
  onChangeStatus: (status: JobStatus) => void;
  onDelete: () => void;
  onClear: () => void;
}

// Floating bottom action bar shown while one or more jobs are selected.
export function BulkActionsDock({
  count,
  statuses,
  isPending,
  onChangeStatus,
  onDelete,
  onClear,
}: BulkActionsDockProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  if (count === 0) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
        <div
          role="toolbar"
          aria-label="Bulk job actions"
          className="pointer-events-auto flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-center gap-1.5 rounded-2xl border bg-card/95 px-3 py-2 shadow-xl ring-1 ring-black/5 backdrop-blur supports-[backdrop-filter]:bg-card/85"
        >
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-sm font-semibold text-primary whitespace-nowrap">
            {count} selected
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8" disabled={isPending}>
                <Tags className="h-4 w-4" />
                Change status
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="w-[190px]">
              <DropdownMenuLabel>Set status for {count} jobs</DropdownMenuLabel>
              {statuses.map((status) => (
                <DropdownMenuItem
                  key={status.id}
                  className="cursor-pointer"
                  onSelect={() => onChangeStatus(status)}
                >
                  {status.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={isPending}
            onClick={() => setDeleteOpen(true)}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete
          </Button>
          <div className="mx-0.5 h-5 w-px bg-border" aria-hidden />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            aria-label="Clear selection"
            title="Clear selection (Esc)"
            onClick={onClear}
            disabled={isPending}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <DeleteAlertDialog
        pageTitle="selected jobs"
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDelete={onDelete}
        alertTitle={`Delete ${count} selected ${count === 1 ? "job" : "jobs"}?`}
        alertDescription="This permanently deletes the selected job applications, their stages and notes. This action cannot be undone."
      />
    </>
  );
}
