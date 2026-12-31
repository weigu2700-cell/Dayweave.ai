import { OpeningWorkspace } from "@/lib/i18n/language";
import { Suspense } from "react";
import { FamilyNavigation } from "@/features/families/navigation/family-navigation";

export default function FamiliesLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<OpeningWorkspace />}>
      <FamilyNavigation>{children}</FamilyNavigation>
    </Suspense>
  );
}
