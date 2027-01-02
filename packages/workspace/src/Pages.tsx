"use client";

import { DesktopOnly } from "@/components/DesktopOnly";
import { LanguageProvider } from "@/lib/i18n";
import type { ReactNode } from "react";
import { Login } from "@/features/auth";
import { Dashboard } from "@/features/auth/components/Dashboard";
import { SessionProvider } from "@/features/auth/session/SessionProvider";
import { FamilyOverview } from "@/features/families";
import { FamilyEntry } from "@/features/families/components/workspace/FamilyEntry";
import { FamilyNavigation } from "@/features/families/components/workspace/FamilyNavigation";
import { FamilyInvitations } from "@/features/families/pages/FamilyInvitations";
import { FamilyMembers } from "@/features/families/pages/FamilyMembers";
import { PersonalSpace } from "@/features/personal";

export { AccountProvider } from "@/components/AccountPanel";
export { default as RouteError } from "./components/RouteError";
export { OpeningWorkspace } from "@/lib/i18n";
export { Login, FamilyOverview, FamilyInvitations, FamilyMembers, SessionProvider };

export function PersonalPage() {
  return <PersonalSpace familyEntry={<FamilyEntry />} />;
}

export function DashboardLayout({ children }: { children: ReactNode }) {
  return <FamilyNavigation><Dashboard>{children}</Dashboard></FamilyNavigation>;
}

export function WorkspaceRoot({ children }: { children: ReactNode }) {
  return <LanguageProvider><DesktopOnly>{children}</DesktopOnly></LanguageProvider>;
}
