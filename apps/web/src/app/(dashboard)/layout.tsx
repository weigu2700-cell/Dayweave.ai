import { DashboardLayout } from "@dayweave/workspace";
import { OpeningWorkspace } from "@/lib/i18n";
import { Suspense, type ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<OpeningWorkspace />}>
      <DashboardLayout>{children}</DashboardLayout>
    </Suspense>
  );
}
