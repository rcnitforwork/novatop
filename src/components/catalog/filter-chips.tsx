"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { useId } from "react";

interface FilterChipsProps<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly names: Readonly<Record<T, string>>;
  readonly selected: readonly T[];
  readonly onToggle: (option: T) => void;
  readonly className?: string;
}

export function FilterChips<T extends string>({
  label,
  options,
  names,
  selected,
  onToggle,
  className,
}: FilterChipsProps<T>) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className={className}>
      <span id={labelId} className="text-small font-medium">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(option)}
              className={clsx(
                "flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-small",
                active
                  ? "border-brand-primary bg-brand-primary-subtle font-semibold text-brand-primary"
                  : "border-strong bg-surface hover:bg-subtle",
              )}
            >
              {active && <Check aria-hidden className="size-4" />}
              {names[option]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
