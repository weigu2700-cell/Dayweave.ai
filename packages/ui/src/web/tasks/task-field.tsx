import type { ComponentProps, ReactNode } from "react";

export const control = [
  "mt-0 h-9 w-full min-w-0 max-w-none rounded-lg border border-[#e1e5ec] bg-white px-2 text-[13px] font-medium tabular-nums",
  "transition-colors enabled:hover:border-slate-300 focus:border-blue-400 disabled:bg-slate-50 disabled:text-slate-400",
].join(" ");

const picker = [
  "[&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:p-0",
  "[&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-60",
].join(" ");

export function TaskInput(props: Omit<ComponentProps<"input">, "className">) {
  return <input {...props} className={`${control} ${picker}`} />;
}

export function TaskField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="relative min-w-0">
      <span className="mb-1.5 block text-xs text-slate-500">{label}</span>
      {children}
    </label>
  );
}
