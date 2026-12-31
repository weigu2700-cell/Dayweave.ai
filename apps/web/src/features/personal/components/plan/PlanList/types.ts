import type { PersonalPlan, PlanSharing } from "@dayweave/contracts/personal-plans";
import type { PlanState } from "../../../hooks/usePlans";

export type ListProps = {
  daily: boolean;
  searching: boolean;
  later: () => void;
  today: string;
  groups: Map<string, PlanSharing["plans"]>;
  state: PlanState;
  open: (panel: (PersonalPlan & { moveTo?: string }) | { share: string }) => void;
};
