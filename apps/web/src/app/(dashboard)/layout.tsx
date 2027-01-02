import { DashboardLayout, OpeningWorkspace } from "@dayweave/workspace";
import { Suspense, type ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<OpeningWorkspace />}>
      <DashboardLayout>{children}</DashboardLayout>
    </Suspense>
  );
}
