import { ListPlus, X } from "lucide-react";

type Props = {
  labels: {
    add: string;
    full: string;
    item: (index: number) => string;
    remove: (index: number) => string;
  };
  steps: string[];
  limit: number;
  busy: boolean;
  change: (steps: string[]) => void;
};

export function StepEditor({ labels, limit, steps, busy, change }: Props) {
  const full = steps.length >= limit;

  return (
    <>
      <button disabled={busy || full} onClick={() => change([...steps, ""])}>
        <ListPlus size={16} aria-hidden />{full ? labels.full : labels.add}
      </button>
      {!!steps.length && (
        <div className="grid max-h-48 w-full gap-1 overflow-y-auto">
          {steps.map((title, index) => (
            <div key={index} className="flex items-center gap-2">
              <input aria-label={labels.item(index + 1)} autoFocus={!title} disabled={busy} value={title}
                className="mt-0 h-9 min-w-0 flex-1 rounded-lg border-slate-200 px-2 text-sm" placeholder={labels.item(index + 1)}
                onChange={(event) => change(steps.map((value, i) => i === index ? event.target.value : value))} />
              <button className="size-8" aria-label={labels.remove(index + 1)} disabled={busy}
                onClick={() => change(steps.filter((_, i) => i !== index))}>
                <X size={15} aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
