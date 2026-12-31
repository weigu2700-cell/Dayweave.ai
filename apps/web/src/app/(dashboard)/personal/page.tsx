import { FamilyEntry } from "@/features/families/components/FamilyEntry";
import { PersonalSpace } from "@/features/personal";

export default function PersonalPage() {
  return <PersonalSpace familyEntry={<FamilyEntry />} />;
}
