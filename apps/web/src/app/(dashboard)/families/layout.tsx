import { Suspense } from "react";
import { FamilyNavigation } from "@/features/families/navigation/family-navigation";

export default function FamiliesLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p role="status">正在打开家庭空间…</p>}>
      <FamilyNavigation>{children}</FamilyNavigation>
    </Suspense>
  );
}
