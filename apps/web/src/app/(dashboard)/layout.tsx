import { Dashboard } from "@/features/auth/components/dashboard";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <Dashboard>{children}</Dashboard>;
}
