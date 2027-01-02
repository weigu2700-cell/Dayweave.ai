import type { PropsWithChildren } from "react";

type Props = PropsWithChildren<{ standalone?: boolean; title: string; onClose?: () => void }>;

// 首次设置直接展示表单，家庭管理菜单内保留原来的折叠交互。
export function FormSection({ standalone, title, onClose, children }: Props) {
  return standalone ? children : (
    <details className="panel" onToggle={(event) => {
      if (onClose && !event.currentTarget.open) {
        event.currentTarget.querySelector("form")?.reset();
        onClose();
      }
    }}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
