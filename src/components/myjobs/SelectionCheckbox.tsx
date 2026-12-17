"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// A native checkbox with proper indeterminate support (the header of a
// partially-selected list).
export function SelectionCheckbox({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={ariaLabel}
      className={cn(
        "h-4 w-4 cursor-pointer accent-primary align-middle",
        className,
      )}
      onClick={(event) => event.stopPropagation()}
    />
  );
}
