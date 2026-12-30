import type { Metadata } from "next";
import { SessionProvider } from "@/features/auth/session/session-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "DayWeave.ai",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
