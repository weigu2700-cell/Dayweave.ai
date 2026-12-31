"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";

type ConfirmActionProps = {
  label: string;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  onConfirm: () => void;
};

export function ConfirmAction({ label, title, description, cancelLabel, confirmLabel, onConfirm }: ConfirmActionProps) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger className="bg-transparent px-2 text-danger enabled:hover:bg-rose-50">
        {label}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-ink/40" />
        <AlertDialog.Popup className="panel fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[90%] max-w-sm -translate-1/2 overflow-auto shadow-xl sm:p-6">
          <AlertDialog.Title>{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-3 text-sm leading-relaxed wrap-anywhere text-muted">
            {description}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Close>{cancelLabel}</AlertDialog.Close>
            <AlertDialog.Close
              className="bg-danger text-white enabled:hover:bg-rose-900"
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
