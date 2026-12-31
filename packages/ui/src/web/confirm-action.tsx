"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";

type ConfirmActionProps = {
  destructive?: boolean;
  icon?: React.ReactNode;
  label: string;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  onConfirm: () => void;
};

export function ConfirmAction({ icon, destructive = true, label, title, description, cancelLabel, confirmLabel, onConfirm }: ConfirmActionProps) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger aria-description={title} aria-label={icon ? label : undefined}
        title={icon ? label : undefined} className={icon
        ? "grid size-9 min-h-9 place-items-center bg-transparent p-0 text-slate-500 enabled:hover:bg-rose-50 enabled:hover:text-danger"
        : destructive
        ? "min-h-9 rounded-lg bg-transparent px-2 text-danger enabled:hover:bg-rose-50"
        : "min-h-9 shrink-0 rounded-lg bg-blue-50 px-3 text-[13px] text-blue-700 outline-blue-500 enabled:hover:bg-blue-100 enabled:active:bg-blue-200"}>
        {icon ?? label}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[3px] motion-safe:transition-opacity data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(90vw,416px)] -translate-1/2 overflow-auto
          rounded-[18px] bg-white p-6 text-slate-900 shadow-2xl wrap-anywhere whitespace-pre-line
          motion-safe:transition motion-safe:data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:opacity-0">
          <AlertDialog.Title>{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-3 text-sm leading-relaxed wrap-anywhere text-muted">
            {description}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Close className="min-h-9 rounded-lg bg-slate-100 text-slate-700 outline-blue-500 enabled:hover:bg-slate-200">{cancelLabel}</AlertDialog.Close>
            <AlertDialog.Close
              className={destructive
                ? "min-h-9 rounded-lg bg-danger text-white enabled:hover:bg-rose-900"
                : "min-h-9 rounded-lg bg-blue-600 text-white enabled:hover:bg-blue-700"}
              onClick={onConfirm}
            >
              {confirmLabel}
            </AlertDialog.Close>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
