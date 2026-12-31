import { FamilyEntry } from "@/features/families/components/workspace/FamilyEntry";
import { PersonalSpace } from "@/features/personal";

export default function PersonalPage() {
  return <PersonalSpace familyEntry={<FamilyEntry />} />;
}
