import { LanguageProvider } from "@/lib/i18n";
import type { Metadata } from "next";
import { DesktopOnly } from "@/components/DesktopOnly";
import { SessionProvider } from "@/features/auth/session/SessionProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "DayWeave.ai",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>
        <LanguageProvider>
          <DesktopOnly><SessionProvider>{children}</SessionProvider></DesktopOnly>
        </LanguageProvider>
      </body>
    </html>
  );
}
