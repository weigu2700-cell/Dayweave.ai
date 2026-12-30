"use client";

import { Checkbox } from "@base-ui/react/checkbox";
import { Check } from "lucide-react";

export function Tick({ title, done, busy, toggle, className }: {
  className?: string;
  title: string;
  done: boolean;
  busy: boolean;
  toggle: (checked: boolean) => void;
}) {
  return (
    <Checkbox.Root aria-label={title} checked={done} disabled={busy} onCheckedChange={toggle}
      className={`grid size-4 flex-none place-items-center ${className ?? ""}`}
    >
      <Checkbox.Indicator><Check size={12} aria-hidden /></Checkbox.Indicator>
    </Checkbox.Root>
  );
}
