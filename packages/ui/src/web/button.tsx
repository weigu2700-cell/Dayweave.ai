import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & { busy?: boolean };

// 提交必须显式指定。等待期间保留原生禁用语义并向读屏报告进度。
export function Button({ type = "button", busy, disabled, ...props }: Props) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      {...props}
    />
  );
}
