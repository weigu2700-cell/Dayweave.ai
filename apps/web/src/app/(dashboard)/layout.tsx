import { Dashboard } from "@/features/auth/components/Dashboard";
import { OpeningWorkspace } from "@/lib/i18n";
import { Suspense } from "react";
import { FamilyNavigation } from "@/features/families/components/workspace/FamilyNavigation";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<OpeningWorkspace />}>
      <FamilyNavigation><Dashboard>{children}</Dashboard></FamilyNavigation>
    </Suspense>
  );
}
