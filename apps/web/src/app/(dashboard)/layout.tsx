import { Dashboard } from "@/features/auth/components/dashboard";
import { OpeningWorkspace } from "@/lib/i18n/language";
import { Suspense } from "react";
import { FamilyNavigation } from "@/features/families/navigation/family-navigation";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<OpeningWorkspace />}>
      <FamilyNavigation><Dashboard>{children}</Dashboard></FamilyNavigation>
    </Suspense>
  );
}
