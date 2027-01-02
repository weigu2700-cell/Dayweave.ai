export function GoalMeter({ title, percent }: { title: string; percent: number }) {
  return (
    <span role="progressbar" aria-label={title} aria-valuenow={percent} className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
      <span className={`block h-full rounded-full ${percent < 100 ? "bg-desk-blue" : "bg-emerald-500"}`} style={{ width: percent + "%" }} />
    </span>
  );
}
