import type { ReactNode } from "react";
import styles from "./navigation.module.css";

type Props = {
  icon: ReactNode;
  label: ReactNode;
  count?: number;
  active: boolean;
  urgent?: boolean;
  disabled?: boolean;
  choose: () => void;
};

export function ViewEntry({ icon, label, count, active, urgent, disabled, choose }: Props) {
  return (
    <button disabled={disabled} className={`${styles.entry} group`} aria-pressed={active} onClick={choose}>
      {icon}
      <span className="min-w-0 truncate">{label}</span>
      {!!count && (
        <span className={urgent
          ? "ml-auto min-w-[21px] rounded-[7px] bg-[#fff0e0] text-[12px] font-[570] text-[#aa551e]"
          : "ml-auto text-[12px] text-[#646e80] tabular-nums group-aria-pressed:text-inherit"}>
          {count}
        </span>
      )}
    </button>
  );
}
