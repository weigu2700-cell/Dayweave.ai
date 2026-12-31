import { FamilyEntry } from "@/features/families/workspace/controls/family-start";
import { PersonalSpace } from "@/features/personal/personal-space";

export default function PersonalPage() {
  return <PersonalSpace familyEntry={<FamilyEntry />} />;
}
