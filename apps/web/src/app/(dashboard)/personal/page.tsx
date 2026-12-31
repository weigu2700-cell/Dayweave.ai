import { FamilyEntry } from "@/features/families/workspace/controls/family-start";
import { PersonalSpace } from "@/features/personal";

export default function PersonalPage() {
  return <PersonalSpace familyEntry={<FamilyEntry />} />;
}
